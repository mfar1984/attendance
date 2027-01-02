/**
 * Keeps attendance inside locked payroll periods still once flexible hours or automatic shift
 * detection have been set up.
 *
 * Both features return null for a day inside an approved, paid or closed payroll period, so the
 * engine measures that day under the fixed pattern. A record first measured under a flexi rule
 * would therefore change when the day is recomputed after the period is locked: 07:00 to 16:00
 * under a 07:00 to 10:00 flexi start is on time, and the same punches against a fixed 09:00 start
 * are 420 minutes late (the independent review's probe). The same happens when either switch is
 * turned off later.
 *
 * The rule here is the one corrections already follow (`attendance/corrections.ts`): a record in a
 * locked period is not changed. It applies only once the organisation has configured either
 * feature (a flexi rule or a detection group exists). An installation that never uses them
 * recomputes exactly as before.
 */
import { db } from '../../db.js';
import { LOCKED_PAYROLL } from './settings.js';
import { perTenant } from '../../tenant/context.js';

const CACHE_MS = 30_000;

const memory = perTenant(() => ({
  configured: null as { at: number; value: boolean } | null,
  locked: null as { at: number; value: Array<{ from: number; to: number }> } | null,
}));

/** Whether either Wave 1 attendance feature has ever been set up here. Cached for thirty seconds. */
async function shiftRulesConfigured(): Promise<boolean> {
  if (memory.configured !== null && Date.now() - memory.configured.at < CACHE_MS) return memory.configured.value;
  const prisma = db();
  const [rules, groups] = await Promise.all([prisma.shiftFlexiRule.count(), prisma.shiftDetectGroup.count()]);
  memory.configured = { at: Date.now(), value: rules > 0 || groups > 0 };
  return memory.configured.value;
}

/** Date ranges of approved, paid and closed payroll periods. Cached for thirty seconds. */
async function lockedRanges(): Promise<Array<{ from: number; to: number }>> {
  if (memory.locked !== null && Date.now() - memory.locked.at < CACHE_MS) return memory.locked.value;
  const rows = await db().payrollPeriod.findMany({
    where: { status: { in: LOCKED_PAYROLL } },
    select: { fromDate: true, toDate: true },
  });
  memory.locked = { at: Date.now(), value: rows.map((row) => ({ from: row.fromDate.getTime(), to: row.toDate.getTime() })) };
  return memory.locked.value;
}

/** Clears both caches: for tests, and for a route that has just locked or reopened a period. */
export function forgetLockGuard(): void {
  memory.configured = null;
  memory.locked = null;
}

/**
 * True when the engine must leave this staff member's record for this day as it is: the features
 * are configured, the day sits inside a locked payroll period, and a record already exists.
 * A day with no record yet is computed normally, since there is nothing settled to protect.
 */
export async function keepLockedRecord(staffId: number, day: Date): Promise<boolean> {
  if (!(await shiftRulesConfigured())) return false;
  const time = day.getTime();
  if (!(await lockedRanges()).some((range) => time >= range.from && time <= range.to)) return false;
  const record = await db().attendanceRecord.findUnique({
    where: { staffId_workDate: { staffId, workDate: day } },
    select: { id: true },
  });
  return record !== null;
}
