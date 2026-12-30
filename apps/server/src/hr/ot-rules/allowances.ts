/**
 * Allowances worked out from attendance, by rules an administrator writes.
 *
 * Import-free apart from the money rounding.
 *
 * Three kinds, each with the kinds of day it applies on (normal day, rostered rest day, public
 * holiday) and an amount entered by the administrator — nothing here assumes a figure:
 *
 *   shift           per day worked on the rule's shift (e.g. a night-shift allowance)
 *   meal            per day whose counted overtime reaches the rule's minutes
 *   fullAttendance  once per payroll period with no lateness, no absence and no unpaid leave
 *
 * "Worked" means a computed record of `on_time`, `late` or `early_leave`. A record left
 * `incomplete` (no check-out) earns no shift allowance: there is no evidence the shift was
 * finished, and the fix is to correct the record, after which the next run picks it up.
 *
 * Day types follow the overtime rate's: rest day from the person's roster, public holiday from the
 * holiday calendar (`resolveOvertimeDay`). A public holiday on a rest day qualifies when the rule
 * allows either.
 */
import { ratedAmount, toSen } from '../money.js';
import type { OvertimeDayType } from '../overtime.js';

export const ALLOWANCE_KINDS = ['shift', 'meal', 'fullAttendance'] as const;
export type AllowanceKind = (typeof ALLOWANCE_KINDS)[number];

export interface AllowanceRule {
  id: number;
  code: string;
  name: string;
  kind: AllowanceKind;
  /** Ringgit per qualifying day (`shift`, `meal`) or per period (`fullAttendance`). */
  amount: number;
  shiftId: number | null;
  minOtMinutes: number | null;
  onWeekday: boolean;
  onRestDay: boolean;
  onHoliday: boolean;
  epfLiable: boolean;
}

export interface AllowanceDay {
  /** `YYYY-MM-DD` */
  workDate: string;
  dayType: OvertimeDayType;
  status: string;
  shiftId: number | null;
  lateMinutes: number;
  /** Counted overtime for the day (after the daily overtime rules when they are on). */
  otMinutes: number;
}

export interface AllowanceFacts {
  staffId: number;
  days: AllowanceDay[];
  /** Days on leave types that deduct pay in the period, as `unpaidLeaveDays` counts them. */
  unpaidLeaveDays: number;
}

export interface AllowanceLine {
  ruleId: number;
  code: string;
  name: string;
  kind: AllowanceKind;
  unitAmount: number;
  count: number;
  amount: number;
  /** The days that earned it (`shift`, `meal`); empty for `fullAttendance`. */
  dates: string[];
  epfLiable: boolean;
  /** The payslip line, in source words: kept as the record, never translated afterwards. */
  label: string;
}

/** Why a full-attendance rule paid nothing, with how many days or how much caused it. */
export interface AllowanceMiss {
  ruleId: number;
  code: string;
  name: string;
  reason: 'absent' | 'late' | 'unpaidLeave' | 'noWorkedDays';
  count: number;
}

const WORKED = new Set(['on_time', 'late', 'early_leave']);
/** Present in some form: counts as a day attended for full attendance, not as an absence. */
const ATTENDED = new Set(['on_time', 'late', 'early_leave', 'incomplete']);

export function dayTypeAllowed(
  rule: Pick<AllowanceRule, 'onWeekday' | 'onRestDay' | 'onHoliday'>,
  dayType: OvertimeDayType,
): boolean {
  switch (dayType) {
    case 'weekday':
      return rule.onWeekday;
    case 'restDay':
      return rule.onRestDay;
    case 'holiday':
      return rule.onHoliday;
    case 'holidayRestDay':
      return rule.onHoliday || rule.onRestDay;
    default:
      return false;
  }
}

/** `Elaun Syif Malam (5 hari × RM20.00)`, cut to the payslip line's 190 characters. */
export function allowanceLabel(rule: Pick<AllowanceRule, 'name' | 'kind' | 'amount'>, count: number): string {
  const text =
    rule.kind === 'fullAttendance'
      ? rule.name
      : `${rule.name} (${String(count)} hari × RM${toSen(rule.amount).toFixed(2)})`;
  return text.slice(0, 190);
}

function line(rule: AllowanceRule, count: number, dates: string[]): AllowanceLine {
  return {
    ruleId: rule.id,
    code: rule.code,
    name: rule.name,
    kind: rule.kind,
    unitAmount: toSen(rule.amount),
    count,
    amount: ratedAmount(count, toSen(rule.amount)),
    dates,
    epfLiable: rule.epfLiable,
    label: allowanceLabel(rule, count),
  };
}

/** What every active rule pays one person for one period, and why a full-attendance rule did not. */
export function evaluateAllowances(
  rules: readonly AllowanceRule[],
  facts: AllowanceFacts,
): { lines: AllowanceLine[]; misses: AllowanceMiss[] } {
  const lines: AllowanceLine[] = [];
  const misses: AllowanceMiss[] = [];
  const days = [...facts.days].sort((a, b) => a.workDate.localeCompare(b.workDate));

  for (const rule of rules) {
    if (!(rule.amount > 0)) continue;
    const allowed = days.filter((day) => dayTypeAllowed(rule, day.dayType));

    if (rule.kind === 'shift') {
      if (rule.shiftId === null) continue;
      const dates = allowed
        .filter((day) => day.shiftId === rule.shiftId && WORKED.has(day.status))
        .map((day) => day.workDate);
      if (dates.length > 0) lines.push(line(rule, dates.length, dates));
      continue;
    }

    if (rule.kind === 'meal') {
      const minimum = rule.minOtMinutes ?? 0;
      if (minimum <= 0) continue;
      const dates = allowed.filter((day) => day.otMinutes >= minimum).map((day) => day.workDate);
      if (dates.length > 0) lines.push(line(rule, dates.length, dates));
      continue;
    }

    // fullAttendance
    const absent = allowed.filter((day) => day.status === 'absent').length;
    const late = allowed.filter((day) => day.status === 'late' || day.lateMinutes > 0).length;
    const attended = allowed.filter((day) => ATTENDED.has(day.status)).length;
    const unpaid = Number.isFinite(facts.unpaidLeaveDays) ? facts.unpaidLeaveDays : 0;
    const miss = (reason: AllowanceMiss['reason'], count: number): void => {
      misses.push({ ruleId: rule.id, code: rule.code, name: rule.name, reason, count });
    };
    if (absent > 0) miss('absent', absent);
    if (late > 0) miss('late', late);
    if (unpaid > 0) miss('unpaidLeave', unpaid);
    if (attended === 0) miss('noWorkedDays', 0);
    if (absent === 0 && late === 0 && unpaid <= 0 && attended > 0) lines.push(line(rule, 1, []));
  }

  return { lines, misses };
}
