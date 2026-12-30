/**
 * Leave arithmetic shared by the server and the screens: half days, prorated entitlement, and the
 * exact day counts on a payslip.
 *
 * Pure on purpose. A balance computed one way on the server and another on a form is two answers
 * to "how much leave is left", and the person filing will believe the form.
 */

/** A half-day request covers the morning (`am`) or the afternoon (`pm`) of one date. */
export const HALF_DAY_VALUES = ['am', 'pm'] as const;
export type HalfDay = (typeof HALF_DAY_VALUES)[number];

export function isHalfDay(value: unknown): value is HalfDay {
  return value === 'am' || value === 'pm';
}

/**
 * Days a request charges against the balance.
 *
 * `days` is stored as whole days and stays an integer; a half-day request stores 0 there and sets
 * `halfDay`, so the half is added here. Every reader of a request's size goes through this, so a
 * half day is never read as nothing.
 */
export function leaveDaysCharged(row: { days: number; halfDay: string | null }): number {
  const whole = Number.isFinite(row.days) && row.days > 0 ? row.days : 0;
  return whole + (isHalfDay(row.halfDay) ? 0.5 : 0);
}

/**
 * Completed months of service left in `year` for somebody hired on `hireDate`.
 *
 * Counted from the hire date to the end of the year, whole months only: hired on 1 March gives 10,
 * hired on 15 March gives 9 (15 March to 14 December; the rest of December is not a completed
 * month). 12 for anybody hired before the year started, 0 for a year before they were hired.
 *
 * The UTC getters, because `hireDate` is a date-only column stored as midnight UTC of the day meant.
 */
export function completedMonthsInYear(hireDate: Date, year: number): number {
  const hiredYear = hireDate.getUTCFullYear();
  if (hiredYear < year) return 12;
  if (hiredYear > year) return 0;
  const monthIndex = hireDate.getUTCMonth();
  const startsOnFirst = hireDate.getUTCDate() === 1;
  return Math.max(0, 12 - monthIndex - (startsOnFirst ? 0 : 1));
}

/**
 * The entitlement for the year somebody joins, in proportion to the completed months they serve in
 * it.
 *
 * Rounded the way the Employment Act rounds a prorated annual leave entitlement (s.60E): a fraction
 * of a day under one half is disregarded, one half or more counts as a whole day. So 8 days for
 * somebody hired on 15 March (9 months) is 6, and for somebody hired on 1 June (7 months) 4.67 → 5.
 *
 * With no hire date recorded the full entitlement stands: nothing is taken off a balance on the
 * strength of a date nobody entered. Zero stays zero, which on a leave type means unlimited.
 */
export function proratedEntitlement(base: number, hireDate: Date | null, year: number): number {
  if (!Number.isFinite(base) || base <= 0) return 0;
  if (hireDate === null) return base;
  const months = completedMonthsInYear(hireDate, year);
  if (months >= 12) return base;
  return Math.floor((base * months) / 12 + 0.5);
}

/**
 * The exact day counts on a payslip.
 *
 * The four day columns hold whole days. A day with half of it on leave is counted beside them:
 * `halfDayLeaves` is how many such days there were, and `halfDayAbsences` how many of those the
 * other half was not worked either. Each of those days is half leave, and half present or half
 * absent, and half scheduled (a full leave day is not scheduled, as before).
 */
export function payslipDays(row: {
  scheduledDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  halfDayLeaves: number;
  halfDayAbsences: number;
}): { scheduled: number; present: number; absent: number; leave: number } {
  const halves = Math.max(0, row.halfDayLeaves);
  const absentHalves = Math.min(halves, Math.max(0, row.halfDayAbsences));
  return {
    scheduled: row.scheduledDays + halves / 2,
    present: row.presentDays + (halves - absentHalves) / 2,
    absent: row.absentDays + absentHalves / 2,
    leave: row.leaveDays + halves / 2,
  };
}
