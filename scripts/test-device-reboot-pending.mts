/**
 * A restart that was queued and not sent, exercised through the real route stack.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-device-reboot-pending.mts
 *
 * Uses `app.inject()` rather than a listening server, so this needs no port, no `npm run dev` and
 * no admin password — the same pattern as `test-device-capabilities.mts` and
 * `test-staff-sync-pending.mts`.
 *
 * ## Why this has to be run and not merely compiled
 *
 * `POST /api/devices/:id/terminal/reboot` answers `pending: !ack.confirmed`, and the device editor
 * used to type the reply as `{ ok, connectionDropped }` — so the field was dropped and the notice
 * said the unit was restarting on a terminal where `AgentProxyDriver.lifecycle.reboot()` had merely
 * enqueued a command. Nothing throws when an unlisted field goes missing: `result.pending` is
 * simply `undefined`, the queued case reads as done, and `tsc` has nothing to say about it. The
 * same defect class as `DeviceSyncOutcome.pending`, on a path that fix did not touch.
 *
 * So the field is proved present, proved `true` for a connector terminal, and proved to survive
 * serialisation — the assertion on the raw body is there because `jsonSafe` walks the whole reply
 * and a `pending` lost on the way out would leave every parsed check passing against an object the
 * browser never receives.
 *
 * ## What makes the route reachable without hardware
 *
 * The route probes `driver.identity.read()` first and 409s when the unit cannot be contacted, which
 * is right in production and would stop this script at the door. `AgentProxyDriver` answers that
 * read from `device_snapshots`, so a seeded `identity` row is enough: the probe passes, and nothing
 * on a network is touched.
 *
 * ## What is also checked, and why
 *
 * That `pending` is not cosmetic. A queued reboot leaves a `pending` row in `device_commands` for
 * the connector to collect, and the device keeps its status because it has not restarted yet. If `pending`
 * ever disagreed with the command row, the flag would be the thing that is wrong rather than the
 * screen. The permission gate is injected too: a restart is under `terminal` alongside remote door
 * open, not under the `edit` somebody was granted to fix a typo in an address.
 *
 * Every row is prefixed `ujian-reboot-` and removed at the end.
 */
import { DeviceProtocol, DeviceStatus, DeviceVendor, SnapshotKind } from '@attendance/shared';

import { buildApp } from '../apps/server/src/app.js';
import { encryptSecret, hashSessionToken, newSessionToken } from '../apps/server/src/crypto.js';
import { db, disconnectDb } from '../apps/server/src/db.js';

let failures = 0;

function check(label: string, passed: boolean): void {
  if (passed) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}`);
}

function section(name: string): void {
  console.log(`\n=== ${name} ===`);
}

const stamp = Date.now();
const app = await buildApp();

const roles: number[] = [];
const staffIds: number[] = [];
const devices: number[] = [];
const agents: number[] = [];

/** The reply, typed loosely so a missing field is a failed check and not a crash. */
interface RebootReply {
  ok?: unknown;
  connectionDropped?: unknown;
  pending?: unknown;
}

/**
 * A session holding exactly one set of device actions.
 *
 * Two are made: one with `terminal`, which is what the restart is gated on, and one with `edit`,
 * which must not be enough.
 */
async function session(label: string, actions: string[]): Promise<string> {
  const role = await db().role.create({
    data: {
      name: `ujian-reboot-${label}-${String(stamp)}`,
      permissions: { 'settings.devices': actions },
    },
  });
  roles.push(role.id);

  const staff = await db().staff.create({
    data: {
      // Short on purpose: `staff.employeeNo` is a VarChar(32) and a longer stamped prefix is
      // refused outright, which fails before the first assertion.
      employeeNo: `UJR-${label}-${String(stamp)}`,
      fullName: `Ujian Reboot ${label}`,
    },
  });
  staffIds.push(staff.id);

  const account = await db().userAccount.create({
    data: {
      staffId: staff.id,
      accountType: 'admin',
      status: 'active',
      email: `ujian-reboot-${label}-${String(stamp)}@contoh.local`,
      roleId: role.id,
    },
  });

  const token = newSessionToken();
  await db().session.create({
    data: {
      tokenHash: hashSessionToken(token),
      accountId: account.id,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });

  return `attendance_session=${token}`;
}

try {
  const permitted = await session('terminal', ['view', 'terminal']);
  const editorOnly = await session('edit', ['view', 'edit']);

  const agent = await db().deviceAgent.create({
    data: {
      name: `ujian-reboot-connector-${String(stamp)}`,
      agentKey: `hka_ujian_reboot_${String(stamp)}`,
      status: 'active',
      lanHost: '192.168.1.87',
      lanPort: 8080,
    },
  });
  agents.push(agent.id);

  /*
    An ISAPI terminal assigned to that connector, which is the case the screen was wrong about.

    `build()` in `registry.ts` routes any non-taPush device with an `agentId` to `AgentProxyDriver`,
    whose `lifecycle.reboot()` only enqueues — so `ack.confirmed` is false and nothing has reached
    the unit. The credential is stored because a connector-assigned ISAPI row carries one in
    production; the host is in a range nothing routes to, and nothing here opens a socket.
  */
  const device = await db().device.create({
    data: {
      name: `ujian-reboot-hik-${String(stamp)}`,
      vendor: DeviceVendor.hikvision,
      protocol: DeviceProtocol.isapi,
      host: `10.252.0.${String((stamp % 200) + 1)}`,
      serialNumber: `UJIANREBOOT-HIK-${String(stamp)}`,
      status: DeviceStatus.online,
      active: true,
      agentId: agent.id,
      username: 'admin',
      passwordEncrypted: encryptSecret('ujian-reboot'),
    },
  });
  devices.push(device.id);

  /*
    The reachability probe's answer, from cache.

    `AgentProxyDriver.identity.read()` reads this row and picks `payload.identity`, refusing when
    there is no snapshot at all. Seeding one is what lets the route past its own 409 without a
    terminal on the other end.
  */
  await db().deviceSnapshot.create({
    data: {
      deviceId: device.id,
      kind: SnapshotKind.identity,
      payload: JSON.stringify({
        identity: {
          name: 'ujian',
          model: null,
          serialNumber: null,
          macAddress: null,
          firmware: null,
        },
      }),
      readAt: new Date(),
    },
  });

  // -------------------------------------------------------------------------
  section('restarting a terminal reached through a connector');

  const rebooted = await app.inject({
    method: 'POST',
    url: `/api/devices/${String(device.id)}/terminal/reboot`,
    headers: { cookie: permitted },
  });
  check('the restart answers 200', rebooted.statusCode === 200);

  const reply = rebooted.json() as RebootReply;
  check('the command is accepted', reply.ok === true);
  /*
    The assertion this whole script exists for. `ok` alone is what the editor used to read, and on
    this path it means "queued here", not "the terminal is restarting".
  */
  check('and reported as not yet sent to the terminal', reply.pending === true);
  check(
    'the `pending` key is present, not merely absent',
    'pending' in reply,
  );

  // -------------------------------------------------------------------------
  section('nothing collapses it on the way out');

  check('the reply body literally carries `"pending":true`', rebooted.body.includes('"pending":true'));

  // -------------------------------------------------------------------------
  section('the server records the same thing beside the flag');

  const queued = await db().deviceCommand.findFirst({
    where: { deviceId: device.id, kind: 'reboot' },
    select: { status: true },
  });
  check('a reboot command is queued for the connector to collect', queued !== null);
  check(
    'with status pending, which is what `pending: true` is asserting',
    queued?.status === 'pending',
  );

  const after = await db().device.findUnique({
    where: { id: device.id },
    select: { status: true },
  });
  /*
    Left as it was, deliberately: a queued restart has not happened yet. The unit collects it on
    its next poll and keeps answering until then, so marking it offline now would have the
    dashboard report a door as down while it is still recording scans. The route marks a
    terminal offline only when the restart was actually delivered.
  */
  check(
    'the terminal still reads online, because nothing has restarted yet',
    after?.status === DeviceStatus.online,
  );

  // -------------------------------------------------------------------------
  section('the permission gate, which is `terminal` and not `edit`');

  const refused = await app.inject({
    method: 'POST',
    url: `/api/devices/${String(device.id)}/terminal/reboot`,
    headers: { cookie: editorOnly },
  });
  check('a role with only `edit` is refused with 403', refused.statusCode === 403);
} finally {
  await app.close();

  /** Cleanup reports what it could not remove, so a leftover row is not a later investigation. */
  const sweep = async (what: string, run: () => Promise<unknown>): Promise<void> => {
    try {
      await run();
    } catch (error) {
      failures += 1;
      console.log(`  FAIL cleanup: ${what} — ${error instanceof Error ? error.message : 'ralat'}`);
    }
  };

  const prisma = db();
  if (devices.length > 0) {
    await sweep('queued commands', () =>
      prisma.deviceCommand.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    await sweep('snapshots', () =>
      prisma.deviceSnapshot.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    await sweep('devices', () => prisma.device.deleteMany({ where: { id: { in: devices } } }));
  }
  if (agents.length > 0) {
    await sweep('connectors', () => prisma.deviceAgent.deleteMany({ where: { id: { in: agents } } }));
  }
  if (staffIds.length > 0) {
    // Accounts, sessions and audit rows cascade from the staff row.
    await sweep('staff', () => prisma.staff.deleteMany({ where: { id: { in: staffIds } } }));
  }
  if (roles.length > 0) {
    await sweep('roles', () => prisma.role.deleteMany({ where: { id: { in: roles } } }));
  }

  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua lulus' : `\n${String(failures)} semakan GAGAL`);
process.exit(failures === 0 ? 0 : 1);
