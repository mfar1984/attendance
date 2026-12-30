/**
 * Unpaid leave deducted from pay, for leave types where finance has turned it on.
 *
 * ## Counted from attendance, so a day is never docked twice
 *
 * The absence deduction reads `absent` records. A whole day on approved leave is written as
 * `on_leave` instead, so the two can never both take it. A half day is one record carrying
 * `leaveHalf`: its leave half is counted here as 0.5, and the absence deduction only ever sees the
 * other half (`summarise` counts a missed half day as 0.5 absent). So a day costs at most one day
 * across both, whichever way it was spent.
 *
 * Only days that have been computed count, like absences: a period run before its last days have
 * happened deducts those days on no side.
 *
 * ## The rate
 *
 * basic salary / the payroll day divisor x days: the same day rate as the absence deduction
 * (`attendanceDeduction`), so the two read the same on one payslip.
 */
import { db } from '../db.js';
import type { Period } from '../reports/aggregate.js';
import { dateOnlyKey } from '../time.js';
import { toSen } from './money.js';

/** Statuses a half day keeps when the other half is worked or missed. Matches `summarise`. */
const HALF_DAY_STATUSES = new Set(['on_time', 'late', 'early_leave', 'incomplete', 'absent']);

export interface UnpaidLeaveRecord {
  staffId: number;
  /** `YYYY-MM-DD` */
  workDate: string;
  status: string;
  leaveHalf: string | null;
}

export interface UnpaidLeaveRequest {
  staffId: number;
  /** `YYYY-MM-DD` */
  fromDate: string;
  toDate: string;
  halfDay: string | null;
}

/**
 * Days to dock per person, to the half day, from computed records and the approved requests of
 * types that deduct pay.
 *
 * A whole day counts when its record is `on_leave` and a whole-day request of such a type covers
 * it. A half day counts 0.5 when its record carries `leaveHalf` and a half-day request of such a
 * type is for that date. Anything else — an absence, a rest day, a holiday, a day on a type that
 * does not deduct — counts nothing here.
 */
export function countUnpaidLeaveDays(
  records: readonly UnpaidLeaveRecord[],
  requests: readonly UnpaidLeaveRequest[],
): Map<number, number> {
  const result = new Map<number, number>();
  for (const record of records) {
    let days = 0;
    if (record.leaveHalf === null && record.status === 'on_leave') {
      const covered = requests.some(
        (request) =>
          request.staffId === record.staffId &&
          request.halfDay === null &&
          request.fromDate <= record.workDate &&
          request.toDate >= record.workDate,
      );
      if (covered) days = 1;
    } else if (record.leaveHalf !== null && HALF_DAY_STATUSES.has(record.status)) {
      const covered = requests.some(
        (request) =>
          request.staffId === record.staffId &&
          request.halfDay !== null &&
          request.fromDate === record.workDate,
      );
      if (covered) days = 0.5;
    }
    if (days > 0) result.set(record.staffId, (result.get(record.staffId) ?? 0) + days);
  }
  return result;
}

/**
 * What the days cost: basic / divisor x days, never more than what is left of basic after the
 * other attendance deductions.
 */
export function unpaidLeaveAmount(
  basicSalary: number,
  days: number,
  dayDivisor: number,
  alreadyDocked = 0,
): number {
  const basic = Number.isFinite(basicSalary) && basicSalary > 0 ? basicSalary : 0;
  const count = Number.isFinite(days) && days > 0 ? days : 0;
  if (count === 0 || basic === 0 || !(dayDivisor > 0)) return 0;
  const left = Math.max(0, basic - (Number.isFinite(alreadyDocked) ? alreadyDocked : 0));
  return toSen(Math.min(left, (basic / dayDivisor) * count));
}

/** The day rate, for the payslip line and the screen that shows the formula. */
export function unpaidLeaveDayRate(basicSalary: number, dayDivisor: number): number {
  const basic = Number.isFinite(basicSalary) && basicSalary > 0 ? basicSalary : 0;
  return dayDivisor > 0 ? toSen(basic / dayDivisor) : 0;
}

/** Days to dock per person in a period. Empty when no type deducts pay. */
export async function unpaidLeaveDays(
  staffIds: number[],
  period: Period,
): Promise<Map<number, number>> {
  if (staffIds.length === 0) return new Map();
  const prisma = db();
  const types = await prisma.leaveType.findMany({
    where: { deductPay: true, paid: false },
    select: { id: true },
  });
  if (types.length === 0) return new Map();

  const requests = await prisma.leaveRequest.findMany({
    where: {
      staffId: { in: staffIds },
      status: 'approved',
      leaveTypeId: { in: types.map((row) => row.id) },
      fromDate: { lte: period.to },
      toDate: { gte: period.from },
    },
    select: { staffId: true, fromDate: true, toDate: true, halfDay: true },
  });
  if (requests.length === 0) return new Map();

  const people = [...new Set(requests.map((row) => row.staffId))];
  const records = await prisma.attendanceRecord.findMany({
    where: {
      staffId: { in: people },
      workDate: { gte: period.from, lte: period.to },
      OR: [{ status: 'on_leave' }, { leaveHalf: { not: null } }],
    },
    select: { staffId: true, workDate: true, status: true, leaveHalf: true },
  });

  return countUnpaidLeaveDays(
    records.map((row) => ({
      staffId: row.staffId,
      workDate: dateOnlyKey(row.workDate),
      status: row.status,
      leaveHalf: row.leaveHalf,
    })),
    requests.map((row) => ({
      staffId: row.staffId,
      fromDate: dateOnlyKey(row.fromDate),
      toDate: dateOnlyKey(row.toDate),
      halfDay: row.halfDay,
    })),
  );
}
