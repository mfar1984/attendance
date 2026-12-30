/**
 * The overtime rules and automatic allowances for one payroll period, read from the database.
 *
 * One computation serves both callers, so what the preview shows is what the payslip gets:
 *
 *   - `computeOtAllowance`, which the preview calls with every rule forced on, to show the effect
 *     before an administrator turns anything on;
 *   - `withOtAllowance`, which the payroll run calls, and which returns its input untouched unless
 *     a master switch is on.
 *
 * Nothing here writes. The payroll run only reaches this for a draft period (`runPeriod` is
 * refused for any other status), so a locked, approved or paid payslip is never rebuilt with it.
 */
import { db } from '../../db.js';
import { loadEnv } from '../../env.js';
import type { Period } from '../../reports/aggregate.js';
import { dateOnlyFromKey, dateOnlyKey, timeOnDateOnly } from '../../time.js';
import { toSen } from '../money.js';
import { overtimeAmount, type OvertimeDayType } from '../overtime.js';
import { unpaidLeaveDays } from '../unpaid-leave.js';
import {
  evaluateAllowances,
  type AllowanceDay,
  type AllowanceKind,
  type AllowanceLine,
  type AllowanceMiss,
  type AllowanceRule,
} from './allowances.js';
import { dayTimeline } from './facts.js';
import {
  changedByRules,
  overtimeForPeriod,
  overtimeTotals,
  type OvertimeDayFacts,
  type OvertimeDayResult,
} from './rules.js';
import type { OtAllowSettings } from './settings.js';
import { loadOtAllowSettings } from './store.js';

export interface StaffOtAllowance {
  staffId: number;
  overtime: { days: OvertimeDayResult[]; totals: ReturnType<typeof overtimeTotals> };
  allowances: AllowanceLine[];
  misses: AllowanceMiss[];
}

/** The rules as the evaluator takes them. */
export async function loadAllowanceRules(activeOnly: boolean): Promise<AllowanceRule[]> {
  const rows = await db().attendanceAllowanceRule.findMany({
    where: activeOnly ? { active: true } : {},
    orderBy: [{ kind: 'asc' }, { code: 'asc' }],
  });
  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    kind: row.kind as AllowanceKind,
    amount: Number(row.amount),
    shiftId: row.shiftId,
    minOtMinutes: row.minOtMinutes,
    onWeekday: row.onWeekday,
    onRestDay: row.onRestDay,
    onHoliday: row.onHoliday,
    epfLiable: row.epfLiable,
  }));
}

const dayKey = (staffId: number, workDate: string): string => `${String(staffId)}:${workDate}`;

/**
 * The approved claims of the period, one entry per person and day.
 *
 * The multiplier is taken from the claim's rate only when it reproduces the stored amount to the
 * sen; anything else (no rate, the rate edited since approval, two claims priced differently on
 * one day) leaves it null and the rules scale the stored amount instead of repricing it.
 */
async function approvedDays(
  staffIds: number[],
  range: Period,
): Promise<Map<string, Omit<OvertimeDayFacts, 'lateMinutes' | 'afterShift' | 'early' | 'anchor'>>> {
  const rows = await db().overtimeRequest.findMany({
    where: {
      staffId: { in: staffIds },
      status: 'approved',
      // Calendar bounds for the calendar column, exactly as `approvedOvertime` reads them.
      workDate: { gte: range.from, lte: range.to },
    },
    orderBy: [{ staffId: 'asc' }, { workDate: 'asc' }, { id: 'asc' }],
    select: {
      staffId: true,
      workDate: true,
      requestedMinutes: true,
      hourlyRate: true,
      amount: true,
      rate: { select: { multiplier: true } },
    },
  });

  const result = new Map<string, Omit<OvertimeDayFacts, 'lateMinutes' | 'afterShift' | 'early' | 'anchor'>>();
  for (const row of rows) {
    const workDate = dateOnlyKey(row.workDate);
    const key = dayKey(row.staffId, workDate);
    const hourly = Number(row.hourlyRate);
    const stored = toSen(Number(row.amount));
    const rate = row.rate === null ? null : Number(row.rate.multiplier);
    const trusted =
      rate !== null && overtimeAmount(hourly, rate, row.requestedMinutes) === stored ? rate : null;
    const existing = result.get(key);
    if (existing === undefined) {
      result.set(key, {
        staffId: row.staffId,
        workDate,
        approvedMinutes: row.requestedMinutes,
        approvedAmount: stored,
        hourlyRate: hourly,
        multiplier: trusted,
      });
      continue;
    }
    const same = existing.hourlyRate === hourly && existing.multiplier !== null && existing.multiplier === trusted;
    result.set(key, {
      ...existing,
      approvedMinutes: existing.approvedMinutes + row.requestedMinutes,
      approvedAmount: toSen(existing.approvedAmount + stored),
      hourlyRate: same ? hourly : null,
      multiplier: same ? trusted : null,
    });
  }
  return result;
}

/** Rest days from the roster and the public holidays, as the overtime rate reads them. */
async function dayTypes(staffIds: number[], range: Period): Promise<(staffId: number, workDate: string) => OvertimeDayType> {
  const [rest, holidays] = await Promise.all([
    db().rosterEntry.findMany({
      where: { staffId: { in: staffIds }, workDate: { gte: range.from, lte: range.to }, entryType: 'rest' },
      select: { staffId: true, workDate: true },
    }),
    db().holiday.findMany({ where: { date: { gte: range.from, lte: range.to } }, select: { date: true } }),
  ]);
  const restKeys = new Set(rest.map((row) => dayKey(row.staffId, dateOnlyKey(row.workDate))));
  const holidayKeys = new Set(holidays.map((row) => dateOnlyKey(row.date)));
  return (staffId, workDate) => {
    const isRest = restKeys.has(dayKey(staffId, workDate));
    const isHoliday = holidayKeys.has(workDate);
    return isHoliday && isRest ? 'holidayRestDay' : isHoliday ? 'holiday' : isRest ? 'restDay' : 'weekday';
  };
}

/**
 * Overtime after the rules and the automatic allowances, per person, for a period.
 *
 * `settings` is what to apply: the payroll run passes the stored settings, the preview passes them
 * with the master switches forced on. `rules` are the allowance rules to evaluate (none: no
 * allowance is worked out).
 */
export async function computeOtAllowance(
  staffIds: number[],
  range: Period,
  settings: OtAllowSettings,
  rules: readonly AllowanceRule[],
): Promise<Map<number, StaffOtAllowance>> {
  const result = new Map<number, StaffOtAllowance>();
  if (staffIds.length === 0) return result;
  const prisma = db();
  const timeZone = loadEnv().ORG_TIMEZONE;

  const approved = await approvedDays(staffIds, range);

  // The clock positions are only needed when the rules will be applied.
  const timelines = new Map<string, ReturnType<typeof dayTimeline>>();
  if (settings.ot.enabled && approved.size > 0) {
    const claimStaff = [...new Set([...approved.values()].map((row) => row.staffId))];
    const claimDates = [...new Set([...approved.values()].map((row) => row.workDate))].map(dateOnlyFromKey);
    const records = await prisma.attendanceRecord.findMany({
      where: { staffId: { in: claimStaff }, workDate: { in: claimDates } },
      select: {
        staffId: true,
        workDate: true,
        lateMinutes: true,
        scheduledEnd: true,
        checkOutAt: true,
        blocks: {
          select: {
            blockOrder: true,
            scheduledStart: true,
            scheduledEnd: true,
            checkInAt: true,
            checkOutAt: true,
            overtimeMinutes: true,
          },
        },
      },
    });
    for (const record of records) {
      const workDate = dateOnlyKey(record.workDate);
      const key = dayKey(record.staffId, workDate);
      if (!approved.has(key)) continue;
      const midnight = timeOnDateOnly(record.workDate, '00:00', timeZone);
      timelines.set(key, dayTimeline(record, midnight, settings.ot.earlyMinMinutes));
    }
  }

  const facts: OvertimeDayFacts[] = [...approved.entries()].map(([key, row]) => {
    const timeline = timelines.get(key) ?? dayTimeline(null, new Date(0), 0);
    return {
      ...row,
      lateMinutes: timeline.lateMinutes,
      afterShift: timeline.afterShift,
      early: timeline.early,
      anchor: timeline.anchor,
    };
  });
  const overtime = overtimeForPeriod(facts, settings.ot);
  const otByDay = new Map(overtime.map((day) => [dayKey(day.staffId, day.workDate), day]));

  for (const staffId of staffIds) {
    const days = overtime.filter((day) => day.staffId === staffId);
    result.set(staffId, {
      staffId,
      overtime: { days, totals: overtimeTotals(days) },
      allowances: [],
      misses: [],
    });
  }

  if (rules.length === 0) return result;

  const [records, typeOf, unpaid] = await Promise.all([
    prisma.attendanceRecord.findMany({
      where: { staffId: { in: staffIds }, workDate: { gte: range.from, lte: range.to } },
      select: { staffId: true, workDate: true, status: true, shiftId: true, lateMinutes: true },
    }),
    dayTypes(staffIds, range),
    rules.some((rule) => rule.kind === 'fullAttendance')
      ? unpaidLeaveDays(staffIds, range)
      : Promise.resolve(new Map<number, number>()),
  ]);
  const daysByStaff = new Map<number, AllowanceDay[]>();
  for (const record of records) {
    const workDate = dateOnlyKey(record.workDate);
    const list = daysByStaff.get(record.staffId) ?? [];
    list.push({
      workDate,
      dayType: typeOf(record.staffId, workDate),
      status: record.status,
      shiftId: record.shiftId,
      lateMinutes: record.lateMinutes,
      // The day's figure before the period cap: the cap limits pay, not whether the meal was had.
      otMinutes: otByDay.get(dayKey(record.staffId, workDate))?.dailyMinutes ?? 0,
    });
    daysByStaff.set(record.staffId, list);
  }

  for (const staffId of staffIds) {
    const evaluated = evaluateAllowances(rules, {
      staffId,
      days: daysByStaff.get(staffId) ?? [],
      unpaidLeaveDays: unpaid.get(staffId) ?? 0,
    });
    const entry = result.get(staffId);
    if (entry !== undefined) {
      entry.allowances = evaluated.lines;
      entry.misses = evaluated.misses;
    }
  }
  return result;
}

/** Overtime as the payslip takes it, with its own lines when the rules changed anything. */
export function payrollOvertime(
  entry: StaffOtAllowance,
  midnightMultiplier: number | null,
): { minutes: number; amount: number; lines?: Array<{ label: string; amount: number }> } {
  const totals = entry.overtime.totals;
  if (!entry.overtime.days.some(changedByRules)) {
    return { minutes: totals.approvedMinutes, amount: totals.approvedAmount };
  }
  const hours = (minutes: number): string => (minutes / 60).toFixed(2);
  const normal = toSen(totals.amount - totals.midnightAmount);
  const lines: Array<{ label: string; amount: number }> = [];
  if (normal > 0) {
    lines.push({
      label:
        `Kerja lebih masa diluluskan (${hours(totals.countedMinutes - totals.midnightMinutes)} jam ` +
        `ikut peraturan; ${hours(totals.approvedMinutes)} jam diluluskan)`,
      amount: normal,
    });
  }
  if (totals.midnightAmount > 0) {
    lines.push({
      label:
        `Kerja lebih masa selepas tengah malam (${hours(totals.midnightMinutes)} jam` +
        (midnightMultiplier === null ? ')' : `, ${String(midnightMultiplier)}×)`),
      amount: totals.midnightAmount,
    });
  }
  return { minutes: totals.countedMinutes, amount: totals.amount, lines };
}

/** The payroll run's view of overtime and allowances, as `payroll-run.ts` gathers them. */
export interface PayrollOtAllowanceInput {
  staffId: number;
  overtime: { minutes: number; amount: number; lines?: Array<{ label: string; amount: number }> };
  allowances: Array<{ id: number; label: string; amount: number; epfLiable: boolean; source?: string }>;
}

/**
 * The payroll run's hook. Untouched input unless a master switch is on.
 *
 * With the overtime rules on, each person's overtime is replaced by the counted figure; with
 * automatic allowances on, the active rules' lines are added beside the standing allowances, as
 * `autoAllowance` lines. A person the rules give nothing keeps exactly what they had.
 */
export async function withOtAllowance<T extends PayrollOtAllowanceInput>(
  inputs: T[],
  range: Period,
): Promise<T[]> {
  const settings = await loadOtAllowSettings();
  const rules = settings.allowancesEnabled ? await loadAllowanceRules(true) : [];
  if (!settings.ot.enabled && rules.length === 0) return inputs;

  const results = await computeOtAllowance(
    inputs.map((input) => input.staffId),
    range,
    settings,
    rules,
  );
  return inputs.map((input) => {
    const entry = results.get(input.staffId);
    if (entry === undefined) return input;
    let next: T = input;
    if (settings.ot.enabled) {
      next = { ...next, overtime: payrollOvertime(entry, settings.ot.midnightMultiplier) };
    }
    if (entry.allowances.length > 0) {
      next = {
        ...next,
        allowances: [
          ...next.allowances,
          ...entry.allowances.map((line) => ({
            id: line.ruleId,
            label: line.label,
            amount: line.amount,
            epfLiable: line.epfLiable,
            source: 'autoAllowance',
          })),
        ],
      };
    }
    return next;
  });
}
