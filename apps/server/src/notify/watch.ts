import { attendanceTuning } from '../attendance/tuning.js';
import { db } from '../db.js';
import { logger } from '../logger.js';
import { demoStaffIds } from './demo-recipients.js';
import { notify } from './dispatch.js';

/**
 * Announces the things nobody did: a terminal that stopped answering, a terminal whose clock
 * wandered, and attendance exceptions the engine raised.
 *
 * Every other notification is sent from the route where somebody pressed a button. These three
 * have no button — they are noticed, not done — which is why their switches existed on the
 * channel screens for so long with nothing behind them.
 *
 * Run after each sync pass, from both the in-process timer and the cron entry point, so it
 * works in either deployment shape. It compares what is true now with what it last announced,
 * and that is deliberate: a terminal's status is written from five different places (the health
 * probe, the sync worker, the connector heartbeat, the connector-silence sweep and the restart
 * route), and a call in each would be five places to forget the sixth.
 *
 * Only a change is announced. A terminal that is still offline an hour later says nothing
 * more, because the second message tells nobody anything and the tenth gets the channel muted.
 */

const DEVICE_STATE_KEY = 'notify.deviceWatch';
const EXCEPTION_CURSOR_KEY = 'notify.exceptionCursor';

/** How many names a message carries before it says "and N more". */
const NAMES_SHOWN = 5;

interface DeviceWatchState {
  offline: number[];
  drifting: number[];
}

function readState(value: unknown): DeviceWatchState | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as Record<string, unknown>;
  const ids = (entry: unknown): number[] =>
    Array.isArray(entry) ? entry.filter((id): id is number => typeof id === 'number') : [];
  return { offline: ids(record.offline), drifting: ids(record.drifting) };
}

function listNames(names: string[]): string {
  if (names.length <= NAMES_SHOWN) return names.join(', ');
  return `${names.slice(0, NAMES_SHOWN).join(', ')} dan ${String(names.length - NAMES_SHOWN)} lagi`;
}

export async function announceDeviceChanges(): Promise<void> {
  const prisma = db();
  const { driftWarnSeconds } = await attendanceTuning();

  const devices = await prisma.device.findMany({
    where: { active: true },
    select: { id: true, name: true, status: true, clockDriftS: true, lastError: true },
  });

  const offline = devices.filter((device) => device.status === 'offline');
  const drifting = devices.filter(
    (device) => device.clockDriftS !== null && Math.abs(device.clockDriftS) > driftWarnSeconds,
  );

  const next: DeviceWatchState = {
    offline: offline.map((device) => device.id).sort((a, b) => a - b),
    drifting: drifting.map((device) => device.id).sort((a, b) => a - b),
  };

  const row = await prisma.setting.findUnique({
    where: { key: DEVICE_STATE_KEY },
    select: { value: true },
  });
  const previous = readState(row?.value);

  if (previous !== null && JSON.stringify(previous) === JSON.stringify(next)) return;

  /*
   * Written before anything is sent. If two passes overlap, the second finds the state already
   * moved and stays quiet, so the worst case is one message rather than two — and a crash
   * between the write and the send loses a message instead of repeating it on every pass.
   */
  await prisma.setting.upsert({
    where: { key: DEVICE_STATE_KEY },
    create: { key: DEVICE_STATE_KEY, value: { ...next } },
    update: { value: { ...next } },
  });

  /*
   * The first pass only records. Announcing everything that happens to be offline on the day
   * this is deployed would open with a burst about terminals that have been down for months.
   */
  if (previous === null) return;

  const newlyOffline = offline.filter((device) => !previous.offline.includes(device.id));
  if (newlyOffline.length > 0) {
    notify({
      trigger: 'device.offline',
      summary:
        `Terminal tidak dapat dihubungi: ${listNames(newlyOffline.map((device) => device.name))}. ` +
        'Scan semasa tidak diterima sehingga sambungan kembali.',
      lines: newlyOffline
        .filter((device) => device.lastError !== null)
        .slice(0, NAMES_SHOWN)
        .map((device) => `${device.name}: ${device.lastError ?? ''}`),
      data: {
        devices: newlyOffline.map((device) => ({
          id: device.id,
          name: device.name,
          lastError: device.lastError,
        })),
      },
    });
  }

  const newlyDrifting = drifting.filter((device) => !previous.drifting.includes(device.id));
  if (newlyDrifting.length > 0) {
    notify({
      trigger: 'device.clockDrift',
      summary:
        `Jam terminal lari melebihi ${String(driftWarnSeconds)} saat: ` +
        `${listNames(newlyDrifting.map((device) => `${device.name} (${String(device.clockDriftS)}s)`))}. ` +
        'Masa scan dari terminal ini tidak boleh dipercayai sehingga jamnya dibetulkan.',
      data: {
        thresholdSeconds: driftWarnSeconds,
        devices: newlyDrifting.map((device) => ({
          id: device.id,
          name: device.name,
          driftSeconds: device.clockDriftS,
        })),
      },
    });
  }
}

/**
 * One message for the exceptions raised since the last pass, not one each.
 *
 * Closing a day for a whole hospital can raise dozens at once. Dozens of messages is a channel
 * somebody mutes by the second morning, so this says how many and of which kinds, and the
 * screen is where they are worked through.
 */
export async function announceNewExceptions(): Promise<void> {
  const prisma = db();

  const row = await prisma.setting.findUnique({
    where: { key: EXCEPTION_CURSOR_KEY },
    select: { value: true },
  });
  const cursor = typeof row?.value === 'number' ? row.value : null;

  const newest = await prisma.attendanceException.findFirst({
    orderBy: { id: 'desc' },
    select: { id: true },
  });
  const head = newest?.id ?? 0;

  if (cursor !== null && head <= cursor) return;

  // Moved first, for the same reason as the device state above.
  await prisma.setting.upsert({
    where: { key: EXCEPTION_CURSOR_KEY },
    create: { key: EXCEPTION_CURSOR_KEY, value: head },
    update: { value: head },
  });

  // First pass: start from here. The existing backlog is already on the screen.
  if (cursor === null) return;

  /*
   * Demo staff are left out of the count (see `demo-recipients.ts`): the nightly close marks their
   * days absent like anybody's, and a summary of made-up absences is not news to anybody.
   */
  const demo = await demoStaffIds();
  const groups = await prisma.attendanceException.groupBy({
    by: ['kind'],
    where: {
      id: { gt: cursor, lte: head },
      resolvedAt: null,
      ...(demo.length > 0 ? { OR: [{ staffId: null }, { staffId: { notIn: demo } }] } : {}),
    },
    _count: { _all: true },
  });
  const total = groups.reduce((sum, group) => sum + group._count._all, 0);
  if (total === 0) return;

  notify({
    trigger: 'attendance.exception',
    summary: `${String(total)} pengecualian kehadiran baharu perlu disemak.`,
    lines: groups
      .sort((a, b) => b._count._all - a._count._all)
      .map((group) => `${group.kind}: ${String(group._count._all)}`),
    data: {
      total,
      byKind: Object.fromEntries(groups.map((group) => [group.kind, group._count._all])),
    },
  });
}

/** Both, each on its own: one failing must not silence the other. Never throws. */
export async function runWatch(): Promise<void> {
  try {
    await announceDeviceChanges();
  } catch (error) {
    logger().error({ err: error }, 'Announcing terminal state changes failed');
  }
  try {
    await announceNewExceptions();
  } catch (error) {
    logger().error({ err: error }, 'Announcing new attendance exceptions failed');
  }
}
