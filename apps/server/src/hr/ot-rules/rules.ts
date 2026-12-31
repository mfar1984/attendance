/**
 * Overtime rules: how many approved minutes are counted for pay, and what they come to.
 *
 * Import-free apart from the money rounding, so every rule here runs without a database.
 *
 * ## Where these rules sit
 *
 * Overtime is still claimed and approved exactly as before: the engine measures it from scans, a
 * claim may not exceed what was measured, and the approver picks the rate. These rules act on the
 * *approved* minutes of each day when the payroll run (or its preview) prices them, and only when
 * the administrator has turned them on. Off, every day is paid the amount stored at approval,
 * to the sen, with no step recorded.
 *
 * ## The order, and why
 *
 *   1. place    the approved minutes on the clock: from the end of the shift onward, then (when
 *               early overtime is on) the time just before the shift started
 *   2. dinner   the break comes out of the configured window, when the overtime covers all of it
 *   3. late     the day's late minutes come off the earliest overtime minutes: the first minutes
 *               after the shift make up for the time missed at its start
 *   4. minimum  a day below the minimum counts as none
 *   5. round    to the configured block
 *   6. day cap  at most so many minutes counted for one day
 *   7. period   at most so many minutes counted across the payroll period, in date order
 *   8. price    the counted minutes; with the after-midnight rate on, the minutes after 00:00 at
 *               that multiplier when it is higher than the one the claim was approved at
 *
 * Deductions for time not worked (dinner, lateness) come before anything that shapes the figure
 * (minimum, rounding, caps), so rounding is applied to time actually worked: "rounding after the
 * lateness offset after the dinner break".
 *
 * Each step that moves anything records itself with the minutes it moved, so the preview can say
 * why a figure is what it is.
 *
 * The minimum is checked on the minutes actually worked (after the deductions), before rounding:
 * "45 minutes of overtime" meets a 40-minute minimum even if the block rounds it down to 30. The
 * day cap applies after rounding, so a capped day is never rounded below its cap.
 */
import { toSen } from '../money.js';
import type { OtRuleSettings } from './settings.js';
import {
  FLOATING_START,
  NEXT_MIDNIGHT,
  clockMinutes,
  clockText,
  covers,
  extendEnd,
  minutesFrom,
  normalise,
  removeFirst,
  removeLast,
  removeRange,
  takeFirst,
  takeLast,
  total,
  type Interval,
} from './timeline.js';

/** One person's approved overtime on one day, with where it sits on the clock. */
export interface OvertimeDayFacts {
  staffId: number;
  /** `YYYY-MM-DD` */
  workDate: string;
  /** Approved minutes for the day (every approved claim on it, summed). */
  approvedMinutes: number;
  /** What approval stored for those minutes, in ringgit. */
  approvedAmount: number;
  /** The hourly rate frozen at submission; null when the day's claims disagree on it. */
  hourlyRate: number | null;
  /**
   * The multiplier the stored amount was priced at, or null when it cannot be relied on (no rate
   * recorded, the rate edited since, or claims on the day priced differently). Null makes the
   * rules price proportionally from the stored amount instead.
   */
  multiplier: number | null;
  lateMinutes: number;
  /** Overtime the engine measured after the end of the shift, minutes from local midnight. */
  afterShift: Interval[];
  /** Time before the start of the shift, when the person checked in early. */
  early: Interval | null;
  /** Where approved minutes past the measured ones continue from; null when no time is known. */
  anchor: number | null;
}

export type OtStepCode =
  | 'early'
  | 'beyondRecord'
  | 'noTimes'
  | 'dinner'
  | 'late'
  | 'belowMinimum'
  | 'round'
  | 'roundUpCapped'
  | 'dailyCap'
  | 'periodCap'
  | 'midnight'
  | 'midnightNotHigher'
  | 'rateUnknown';

export interface OtStep {
  code: OtStepCode;
  /**
   * Minutes the step moved: negative when it took minutes off, positive when it added. The
   * placement steps (`early`, `beyondRecord`, `noTimes`) carry the minutes placed there instead.
   */
  minutes: number;
  vars?: Record<string, string | number>;
}

export interface OvertimeDayResult {
  staffId: number;
  workDate: string;
  approvedMinutes: number;
  approvedAmount: number;
  /** After every daily rule, before the period cap. The meal allowance reads this. */
  dailyMinutes: number;
  /** Counted for pay. */
  countedMinutes: number;
  /** Of the counted minutes, those paid at the after-midnight multiplier. */
  midnightMinutes: number;
  /** The part of `amount` those minutes come to. */
  midnightAmount: number;
  amount: number;
  steps: OtStep[];
}

/** A day as the rules were never applied: the approved minutes at the approved amount. */
function asApproved(facts: OvertimeDayFacts): OvertimeDayResult {
  const minutes = Math.max(0, Math.floor(facts.approvedMinutes));
  return {
    staffId: facts.staffId,
    workDate: facts.workDate,
    approvedMinutes: minutes,
    approvedAmount: facts.approvedAmount,
    dailyMinutes: minutes,
    countedMinutes: minutes,
    midnightMinutes: 0,
    midnightAmount: 0,
    amount: facts.approvedAmount,
    steps: [],
  };
}

/**
 * Step 1: the approved minutes as time on the clock.
 *
 * From the end of the shift onward, through the overtime the engine measured. Then, with early
 * overtime on, the time just before the shift started — after-shift minutes first, so a claim
 * filed before early overtime existed is placed exactly where it always was. Approved minutes
 * beyond what the record now shows (it was recomputed after approval) continue straight after
 * the shift's overtime; with no time to continue from they are kept, but out of reach of every
 * clock-window rule.
 */
function place(facts: OvertimeDayFacts, settings: OtRuleSettings, steps: OtStep[]): Interval[] {
  const approved = Math.max(0, Math.floor(facts.approvedMinutes));
  let after = takeFirst(facts.afterShift, approved);
  let left = approved - total(after);
  let early: Interval[] = [];
  if (left > 0 && settings.earlyEnabled && facts.early !== null) {
    early = takeLast([facts.early], left);
    left -= total(early);
    if (early.length > 0) steps.push({ code: 'early', minutes: total(early) });
  }
  const floating: Interval[] = [];
  if (left > 0) {
    const anchor = after.at(-1)?.[1] ?? facts.anchor;
    if (anchor === null) {
      floating.push([FLOATING_START, FLOATING_START + left]);
      steps.push({ code: 'noTimes', minutes: left });
    } else {
      after = extendEnd(after, left, anchor);
      steps.push({ code: 'beyondRecord', minutes: left });
    }
  }
  return normalise([...early, ...after, ...floating]);
}

/**
 * Step 2: the dinner break.
 *
 * Taken only when the overtime covers the whole window, and taken from the start of the window,
 * so it is always time that was really inside the overtime. The window is checked on the work
 * date and again on the next day, so a supper window after midnight applies to a night shift's
 * overtime. An administrator who wants "30 minutes off once overtime runs past 19:30" sets the
 * window to 19:00–19:30.
 */
function dinner(remaining: Interval[], settings: OtRuleSettings, steps: OtStep[]): Interval[] {
  const from = clockMinutes(settings.dinnerFrom);
  const to = clockMinutes(settings.dinnerTo);
  if (!settings.dinnerEnabled || from === null || to === null || settings.dinnerMinutes <= 0) {
    return remaining;
  }
  let result = remaining;
  for (const offset of [0, NEXT_MIDNIGHT]) {
    const start = from + offset;
    if (!covers(result, start, to + offset)) continue;
    const before = total(result);
    result = removeRange(result, start, start + Math.min(settings.dinnerMinutes, to - from));
    steps.push({
      code: 'dinner',
      minutes: total(result) - before,
      vars: { from: clockText(from), to: clockText(to) },
    });
  }
  return result;
}

/** Steps 2 to 6: one day's minutes after the daily rules. */
function daily(facts: OvertimeDayFacts, settings: OtRuleSettings, steps: OtStep[]): Interval[] {
  let remaining = dinner(place(facts, settings, steps), settings, steps);

  const late = Math.max(0, Math.floor(facts.lateMinutes));
  if (settings.lateOffsetEnabled && late > 0 && total(remaining) > 0) {
    const taken = Math.min(late, total(remaining));
    remaining = removeFirst(remaining, taken);
    steps.push({ code: 'late', minutes: -taken, vars: { late } });
  }

  const worked = total(remaining);
  if (settings.minDailyMinutes > 0 && worked > 0 && worked < settings.minDailyMinutes) {
    steps.push({ code: 'belowMinimum', minutes: -worked, vars: { min: settings.minDailyMinutes } });
    remaining = [];
  }

  const block = settings.roundBlock;
  const counted = total(remaining);
  if (block > 1 && counted > 0) {
    const over = counted % block;
    if (over > 0) {
      const up = settings.roundMode === 'up' || (settings.roundMode === 'nearest' && over * 2 >= block);
      if (up) {
        /*
         * Never past what was approved (F9): rounding up pays the minutes a deduction above took
         * off, never time nobody approved. A day already at its approved minutes stays there.
         */
        const approved = Math.max(0, Math.floor(facts.approvedMinutes));
        const added = Math.min(block - over, Math.max(0, approved - counted));
        if (added > 0) {
          remaining = extendEnd(remaining, added, remaining.at(-1)?.[1] ?? 0);
          steps.push({ code: 'round', minutes: added, vars: { block, mode: settings.roundMode } });
        }
        if (added < block - over) steps.push({ code: 'roundUpCapped', minutes: 0, vars: { approved } });
      } else {
        remaining = removeLast(remaining, over);
        steps.push({ code: 'round', minutes: -over, vars: { block, mode: settings.roundMode } });
      }
    }
  }

  const rounded = total(remaining);
  if (settings.maxDailyMinutes > 0 && rounded > settings.maxDailyMinutes) {
    remaining = removeLast(remaining, rounded - settings.maxDailyMinutes);
    steps.push({
      code: 'dailyCap',
      minutes: settings.maxDailyMinutes - rounded,
      vars: { cap: settings.maxDailyMinutes },
    });
  }
  return remaining;
}

/**
 * Step 8: what the counted minutes come to.
 *
 * Unchanged minutes are paid the stored amount itself, so a day no rule touched is paid exactly
 * what was approved. Otherwise the stored hourly rate × the approved multiplier × the counted
 * hours, rounded once. When the multiplier cannot be relied on, the stored amount is scaled to
 * the counted minutes instead — never repriced at a rate somebody edited after approval.
 *
 * ## After midnight
 *
 * The minutes from 00:00 to 06:00 after the work date (`MIDNIGHT_WINDOW_MINUTES`) are paid at the
 * administrator's after-midnight multiplier. The window ends at 06:00 so that a night shift's
 * overtime after it finishes in the morning is paid at the approved rate, not the night rate.
 * The night rate is used only when it is higher than the multiplier the approver chose for the
 * claim. A lower figure is ignored and the preview says so: this rule exists to pay night work
 * more, and it must never pay below the rate the approver signed (or below an Employment Act
 * floor that rate met).
 */
export const MIDNIGHT_WINDOW_MINUTES = 360;

function price(
  facts: OvertimeDayFacts,
  remaining: Interval[],
  settings: OtRuleSettings,
  steps: OtStep[],
): { counted: number; midnight: number; midnightAmount: number; amount: number } {
  const counted = total(remaining);
  const approved = Math.max(0, Math.floor(facts.approvedMinutes));
  const night =
    settings.midnightEnabled && settings.midnightMultiplier !== null
      ? minutesFrom(remaining, NEXT_MIDNIGHT) - minutesFrom(remaining, NEXT_MIDNIGHT + MIDNIGHT_WINDOW_MINUTES)
      : 0;

  if (facts.multiplier === null || facts.hourlyRate === null) {
    if (night > 0) steps.push({ code: 'rateUnknown', minutes: night });
    const amount =
      counted === approved
        ? facts.approvedAmount
        : approved > 0
          ? toSen((facts.approvedAmount * counted) / approved)
          : 0;
    return { counted, midnight: 0, midnightAmount: 0, amount };
  }

  const nightRate = settings.midnightMultiplier ?? 0;
  if (night > 0 && nightRate <= facts.multiplier) {
    steps.push({
      code: 'midnightNotHigher',
      minutes: night,
      vars: { rate: nightRate, base: facts.multiplier },
    });
  }
  if (night === 0 || nightRate <= facts.multiplier) {
    const amount =
      counted === approved
        ? facts.approvedAmount
        : toSen(facts.hourlyRate * facts.multiplier * (counted / 60));
    return { counted, midnight: 0, midnightAmount: 0, amount };
  }

  const normal = counted - night;
  steps.push({ code: 'midnight', minutes: night, vars: { rate: nightRate, base: facts.multiplier } });
  return {
    counted,
    midnight: night,
    midnightAmount: toSen(facts.hourlyRate * nightRate * (night / 60)),
    amount: toSen(
      facts.hourlyRate * facts.multiplier * (normal / 60) + facts.hourlyRate * nightRate * (night / 60),
    ),
  };
}

/**
 * Every day of a payroll period through the rules, in date order per person.
 *
 * With the master switch off every day comes back as approved, with no step.
 */
export function overtimeForPeriod(
  days: readonly OvertimeDayFacts[],
  settings: OtRuleSettings,
): OvertimeDayResult[] {
  const sorted = [...days].sort((a, b) =>
    a.staffId === b.staffId ? a.workDate.localeCompare(b.workDate) : a.staffId - b.staffId,
  );
  if (!settings.enabled) return sorted.map(asApproved);

  const used = new Map<number, number>();
  return sorted.map((facts) => {
    const steps: OtStep[] = [];
    let remaining = daily(facts, settings, steps);
    const dailyMinutes = total(remaining);

    if (settings.maxPeriodMinutes > 0) {
      const before = used.get(facts.staffId) ?? 0;
      const room = Math.max(0, settings.maxPeriodMinutes - before);
      if (dailyMinutes > room) {
        remaining = removeLast(remaining, dailyMinutes - room);
        steps.push({
          code: 'periodCap',
          minutes: room - dailyMinutes,
          vars: { cap: settings.maxPeriodMinutes },
        });
      }
      used.set(facts.staffId, before + total(remaining));
    }

    const priced = price(facts, remaining, settings, steps);
    return {
      staffId: facts.staffId,
      workDate: facts.workDate,
      approvedMinutes: Math.max(0, Math.floor(facts.approvedMinutes)),
      approvedAmount: facts.approvedAmount,
      dailyMinutes,
      countedMinutes: priced.counted,
      midnightMinutes: priced.midnight,
      midnightAmount: priced.midnightAmount,
      amount: priced.amount,
      steps,
    };
  });
}

/** One person's days added up. Ringgit summed through `toSen` at each step, like the payslip. */
export function overtimeTotals(days: readonly OvertimeDayResult[]): {
  approvedMinutes: number;
  approvedAmount: number;
  countedMinutes: number;
  midnightMinutes: number;
  midnightAmount: number;
  amount: number;
} {
  return days.reduce(
    (sum, day) => ({
      approvedMinutes: sum.approvedMinutes + day.approvedMinutes,
      approvedAmount: toSen(sum.approvedAmount + day.approvedAmount),
      countedMinutes: sum.countedMinutes + day.countedMinutes,
      midnightMinutes: sum.midnightMinutes + day.midnightMinutes,
      midnightAmount: toSen(sum.midnightAmount + day.midnightAmount),
      amount: toSen(sum.amount + day.amount),
    }),
    {
      approvedMinutes: 0,
      approvedAmount: 0,
      countedMinutes: 0,
      midnightMinutes: 0,
      midnightAmount: 0,
      amount: 0,
    },
  );
}

/** Whether a day's result differs from what approval stored. */
export function changedByRules(day: OvertimeDayResult): boolean {
  return (
    day.countedMinutes !== day.approvedMinutes ||
    day.amount !== day.approvedAmount ||
    day.midnightMinutes > 0
  );
}
