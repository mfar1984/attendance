import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { logger } from '../logger.js';
import { addDateOnlyDays, dateOnlyKey, zonedDateOnly } from '../time.js';
import { recomputeRange } from './engine.js';
import { perTenant } from '../tenant/context.js';

/**
 * Keeps attendance records in step with the scans, without anybody pressing a button.
 *
 * The engine could always rebuild a day from its punches, but nothing called it when a punch
 * arrived: only a roster save, a leave decision, or the recompute button under Maintenance. So
 * the dashboard, Rekod Kehadiran, the monthly report and payroll all read a table that stayed
 * empty until an operator knew to go and fill it.
 *
 * Two passes, both safe to run from the long-lived server and from the one-shot cron job:
 *
 *   - `recomputeFromNewPunches` follows a cursor over `punches.id`, so every punch that exists
 *     is accounted for exactly once however it got there: a push, a reconcile pull, a
 *     connector batch, or the backfill that runs when a terminal identifier is finally mapped.
 *   - `closeFinishedDays` rebuilds the days that have ended for everybody, which is the only
 *     way an absence can be recorded. Somebody who never scanned produced no punch to follow.
 *
 * State lives in `settings` rather than in memory because under cron there is no memory: each
 * run is a new process.
 */

const CURSOR_KEY = 'attendance.auto.punchCursor';
const CLOSED_KEY = 'attendance.auto.closedThrough';

/** Punches taken per pass. A morning rush drains over a few passes instead of one long one. */
const BATCH_SIZE = 2000;

/** How far back the very first pass looks, on an installation that has never had a cursor. */
const FIRST_RUN_DAYS = 7;

/**
 * Days rebuilt by each close.
 *
 * Two rather than one: a night shift that starts on a date ends on the next, so the day
 * before yesterday is the most recent one whose every block is certain to be over.
 */
const CLOSE_DAYS = 2;

/** Quiet period after a scan before the in-process pass runs, so a burst is one pass. */
const DEBOUNCE_MS = 2000;

export interface AutoRecomputeSummary {
  punches: number;
  staff: number;
  recordsWritten: number;
}

interface PunchRef {
  staffId: number;
  punchAt: Date;
}

export interface DayRange {
  from: Date;
  to: Date;
}

/**
 * The days each person needs rebuilt for a set of punches, as runs of consecutive dates.
 *
 * Each punch touches its own day and the one before: a scan at 06:00 is as likely to be the
 * end of last night's shift as the start of today's, and only the engine, holding the roster,
 * can tell which.
 *
 * Days are kept separate rather than widened into one span from the earliest to the latest.
 * A terminal with a wrong clock stamps a scan years in the past, and a single span would then
 * write an absence for every day in between.
 */
export function rangesToRecompute(punches: PunchRef[], timeZone: string): Map<number, DayRange[]> {
  const days = new Map<number, Set<number>>();

  for (const punch of punches) {
    const day = zonedDateOnly(punch.punchAt, timeZone);
    const touched = days.get(punch.staffId) ?? new Set<number>();
    touched.add(addDateOnlyDays(day, -1).getTime());
    touched.add(day.getTime());
    days.set(punch.staffId, touched);
  }

  const ranges = new Map<number, DayRange[]>();

  for (const [staffId, touched] of days) {
    const runs: DayRange[] = [];

    for (const time of [...touched].sort((a, b) => a - b)) {
      const day = new Date(time);
      const last = runs.at(-1);

      if (last && addDateOnlyDays(last.to, 1).getTime() === time) {
        last.to = day;
      } else {
        runs.push({ from: day, to: day });
      }
    }

    ranges.set(staffId, runs);
  }

  return ranges;
}

async function readSetting(key: string): Promise<unknown> {
  const row = await db().setting.findUnique({ where: { key }, select: { value: true } });
  return row?.value ?? null;
}

/**
 * Moves a setting from one value to another only if nobody else moved it first.
 *
 * The server and the cron job are separate processes and both run these passes. Without a
 * claim, two of them rebuild the same day at the same moment: each clears the open exceptions
 * and each raises them again, leaving every finding in the queue twice.
 */
async function claimSetting(key: string, previous: unknown, next: number | string): Promise<boolean> {
  const prisma = db();

  if (previous === null) {
    try {
      await prisma.setting.create({ data: { key, value: next } });
      return true;
    } catch (error) {
      if (isUniqueViolation(error)) return false;
      throw error;
    }
  }

  const moved = await prisma.setting.updateMany({
    where: { key, value: { equals: previous as number | string } },
    data: { value: next },
  });
  return moved.count === 1;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/** Rebuilds the days touched by punches that arrived since the last pass. */
export async function recomputeFromNewPunches(): Promise<AutoRecomputeSummary> {
  const prisma = db();
  const timeZone = loadEnv().ORG_TIMEZONE;
  const summary: AutoRecomputeSummary = { punches: 0, staff: 0, recordsWritten: 0 };

  const stored = await readSetting(CURSOR_KEY);
  const cursor = typeof stored === 'number' ? stored : null;

  /**
   * With no cursor yet, start a week back rather than at the first punch ever stored.
   *
   * Rebuilding years of history the first time this runs would be a long, unannounced write
   * across every past payroll period. A week covers what the dashboard and the open period
   * need; anything older stays with the recompute button, where a person chooses the range.
   */
  const since =
    cursor === null ? new Date(Date.now() - FIRST_RUN_DAYS * 86_400_000) : null;

  const punches = await prisma.punch.findMany({
    where: cursor === null ? { punchAt: { gte: since! } } : { id: { gt: cursor } },
    orderBy: { id: 'asc' },
    take: BATCH_SIZE,
    select: { id: true, staffId: true, punchAt: true },
  });

  let next: number;
  if (punches.length > 0) {
    next = punches.at(-1)!.id;
  } else if (cursor === null) {
    // Nothing recent, so the cursor starts at the newest punch there is and follows from there.
    const newest = await prisma.punch.findFirst({ orderBy: { id: 'desc' }, select: { id: true } });
    next = newest?.id ?? 0;
  } else {
    return summary;
  }

  // Claimed before the work, so a second process skips this batch instead of repeating it.
  if (!(await claimSetting(CURSOR_KEY, stored, next))) return summary;
  if (punches.length === 0) return summary;

  try {
    const ranges = rangesToRecompute(punches, timeZone);
    summary.punches = punches.length;
    summary.staff = ranges.size;

    for (const [staffId, runs] of ranges) {
      for (const run of runs) {
        const result = await recomputeRange(run.from, run.to, [staffId]);
        summary.recordsWritten += result.recordsWritten;
      }
    }
  } catch (error) {
    /**
     * Hand the batch back, if the cursor is still where this pass left it.
     *
     * If another pass has already moved on, these days are left to the nightly close, which
     * rebuilds them for everybody regardless of any cursor.
     */
    if (cursor !== null) {
      await prisma.setting.updateMany({
        where: { key: CURSOR_KEY, value: { equals: next } },
        data: { value: cursor },
      });
    }
    throw error;
  }

  logger().info(summary, 'Attendance rebuilt from new scans');
  return summary;
}

/**
 * Rebuilds the days that have ended, once per day, for every active staff member.
 *
 * This is what records an absence, raises a missing check-out for a shift that is now over,
 * and repairs anything the scan-driven pass missed.
 */
export async function closeFinishedDays(now: Date = new Date()): Promise<boolean> {
  const timeZone = loadEnv().ORG_TIMEZONE;
  const yesterday = addDateOnlyDays(zonedDateOnly(now, timeZone), -1);
  const target = dateOnlyKey(yesterday);

  const stored = await readSetting(CLOSED_KEY);
  if (typeof stored === 'string' && stored >= target) return false;

  if (!(await claimSetting(CLOSED_KEY, stored, target))) return false;

  try {
    const summary = await recomputeRange(addDateOnlyDays(yesterday, -(CLOSE_DAYS - 1)), yesterday);
    logger().info({ ...summary, through: target }, 'Finished days closed');
    return true;
  } catch (error) {
    // Released so the next pass tries again; an unclosed day is a day with no absences on it.
    if (typeof stored === 'string') {
      await db().setting.updateMany({
        where: { key: CLOSED_KEY, value: { equals: target } },
        data: { value: stored },
      });
    } else {
      await db().setting.deleteMany({ where: { key: CLOSED_KEY, value: { equals: target } } });
    }
    throw error;
  }
}

/** Both passes, with failures logged rather than thrown: this runs beside unrelated work. */
export async function runAutoRecompute(): Promise<void> {
  try {
    await recomputeFromNewPunches();
  } catch (error) {
    logger().error({ err: error }, 'Rebuilding attendance from new scans failed');
  }
  try {
    await closeFinishedDays();
  } catch (error) {
    logger().error({ err: error }, 'Closing finished days failed');
  }
}

const memory = perTenant(() => ({
  pending: null as NodeJS.Timeout | null,
  running: false,
  again: false,
}));

/**
 * Asks for a pass shortly, from the process that just stored a punch.
 *
 * This is what makes a scan show on the dashboard within seconds instead of at the next
 * minute's sweep. It is only a prompt: the cursor decides what is rebuilt, so a request lost
 * to a restart costs a delay and never a record.
 */
export function scheduleAutoRecompute(): void {
  if (memory.running) {
    memory.again = true;
    return;
  }
  if (memory.pending) return;

  memory.pending = setTimeout(() => {
    memory.pending = null;
    memory.running = true;
    void recomputeFromNewPunches()
      .catch((error: unknown) => {
        logger().error({ err: error }, 'Rebuilding attendance from new scans failed');
      })
      .finally(() => {
        memory.running = false;
        if (memory.again) {
          memory.again = false;
          scheduleAutoRecompute();
        }
      });
  }, DEBOUNCE_MS);
  // A pending pass must not hold a one-shot script open after its work is done.
  memory.pending.unref();
}
