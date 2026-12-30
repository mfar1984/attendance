/**
 * Flexible working hours: an arrival window, core hours and a daily total.
 *
 * A rule belongs to one work pattern with exactly one block that does not cross midnight. With the
 * rule applied, a day is measured like this:
 *
 *   - late: arriving after the end of the arrival window (`flexStartTo`), by the minutes after it;
 *   - the day's expected end: the later of the core end and the effective start plus the required
 *     minutes plus the pattern's break, where the effective start is the arrival held inside the
 *     window (arriving before it earns nothing; arriving after it is already counted as late);
 *   - early leave: leaving before that expected end, by the minutes short of it — so a short day
 *     shows as early leave, and leaving before core hours end is early leave whatever was worked;
 *   - overtime: only after both the pattern's own end and the expected end, so flexible hours can
 *     never produce more overtime than the fixed pattern would.
 *
 * Pure apart from `flexiForDay`, which reads the switch, the rule and the payroll lock.
 */
import { addMinutes, minutesBetween, timeOnDateOnly } from '../../time.js';
import { appliesOn, flexiRules, isLockedDay, shiftLeaveSettings, type StoredFlexiRule } from './settings.js';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface FlexiRuleInput {
  flexStartFrom: string;
  flexStartTo: string;
  coreStart: string;
  coreEnd: string;
  requiredMinutes: number;
}

/** The rule as instants on one day. */
export interface FlexiDay {
  earliest: Date;
  latest: Date;
  coreStart: Date;
  coreEnd: Date;
  requiredMinutes: number;
}

export type FlexiRefusal =
  | 'badTime'
  | 'windowOrder'
  | 'coreOrder'
  | 'requiredRange'
  | 'oneBlock'
  | 'crossesMidnight';

function minutesOf(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
}

/**
 * Why a rule cannot be saved for a pattern, or null.
 *
 * `flexStartFrom <= flexStartTo <= coreStart < coreEnd`, all on one day; 1 to 16 hours required; a
 * pattern of one block that ends the same day. Split shifts and night shifts are left on fixed
 * rules: a flexible start on a block that ends tomorrow has no clear meaning.
 */
export function flexiRefusal(
  rule: FlexiRuleInput,
  blocks: Array<{ endsNextDay: boolean; startTime: string; endTime: string }>,
): FlexiRefusal | null {
  const times = [rule.flexStartFrom, rule.flexStartTo, rule.coreStart, rule.coreEnd];
  if (!times.every((time) => HHMM.test(time))) return 'badTime';
  if (minutesOf(rule.flexStartFrom) > minutesOf(rule.flexStartTo)) return 'windowOrder';
  if (minutesOf(rule.flexStartTo) > minutesOf(rule.coreStart) || minutesOf(rule.coreStart) >= minutesOf(rule.coreEnd)) {
    return 'coreOrder';
  }
  if (!Number.isInteger(rule.requiredMinutes) || rule.requiredMinutes < 60 || rule.requiredMinutes > 960) {
    return 'requiredRange';
  }
  if (blocks.length !== 1) return 'oneBlock';
  const block = blocks[0]!;
  if (block.endsNextDay || minutesOf(block.endTime) <= minutesOf(block.startTime)) return 'crossesMidnight';
  return null;
}

export function flexiOnDay(day: Date, rule: FlexiRuleInput, timeZone: string): FlexiDay {
  return {
    earliest: timeOnDateOnly(day, rule.flexStartFrom, timeZone),
    latest: timeOnDateOnly(day, rule.flexStartTo, timeZone),
    coreStart: timeOnDateOnly(day, rule.coreStart, timeZone),
    coreEnd: timeOnDateOnly(day, rule.coreEnd, timeZone),
    requiredMinutes: rule.requiredMinutes,
  };
}

export interface FlexiMeasure {
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number;
  /** Required minutes not worked. Shown beside the record; the record carries it as early leave. */
  shortMinutes: number;
  expectedEnd: Date | null;
}

/** Measures one day's single block under a flexible rule. */
export function measureFlexi(input: {
  checkIn: Date | null;
  checkOut: Date | null;
  breakMinutes: number;
  /**
   * Where overtime counted from before: the block's own overtime start, or its end. Overtime under
   * the rule never starts earlier than this, so the rule never pays more overtime than the pattern.
   */
  nominalEnd: Date;
  flexi: FlexiDay;
}): FlexiMeasure {
  const { checkIn, checkOut, breakMinutes, nominalEnd, flexi } = input;
  if (checkIn === null) {
    return { lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, workedMinutes: 0, shortMinutes: 0, expectedEnd: null };
  }

  const lateMinutes = checkIn > flexi.latest ? minutesBetween(flexi.latest, checkIn) : 0;
  const effectiveStart = checkIn < flexi.earliest ? flexi.earliest : checkIn > flexi.latest ? flexi.latest : checkIn;
  const byHours = addMinutes(effectiveStart, flexi.requiredMinutes + breakMinutes);
  const expectedEnd = byHours > flexi.coreEnd ? byHours : flexi.coreEnd;

  if (checkOut === null) {
    return { lateMinutes, earlyLeaveMinutes: 0, overtimeMinutes: 0, workedMinutes: 0, shortMinutes: 0, expectedEnd };
  }

  const earlyLeaveMinutes = checkOut < expectedEnd ? minutesBetween(checkOut, expectedEnd) : 0;
  const overtimeFrom = nominalEnd > expectedEnd ? nominalEnd : expectedEnd;
  const overtimeMinutes = checkOut > overtimeFrom ? minutesBetween(overtimeFrom, checkOut) : 0;
  const workedMinutes = Math.max(0, minutesBetween(checkIn, checkOut) - breakMinutes);
  const shortMinutes = Math.max(0, flexi.requiredMinutes - workedMinutes);
  return { lateMinutes, earlyLeaveMinutes, overtimeMinutes, workedMinutes, shortMinutes, expectedEnd };
}

/**
 * Widens the block's scan window so an arrival at the start of the flexible window, and a departure
 * at the latest possible expected end, are both found. Never narrows it.
 */
export function widenForFlexi<T extends { start: Date; end: Date; breakMinutes: number; graceBefore: number; graceAfter: number }>(
  block: T,
  flexi: FlexiDay,
): T {
  const opens = addMinutes(block.start, -block.graceBefore);
  const wantOpen = addMinutes(flexi.earliest, -block.graceBefore);
  const latestByHours = addMinutes(flexi.latest, flexi.requiredMinutes + block.breakMinutes);
  const latestEnd = latestByHours > flexi.coreEnd ? latestByHours : flexi.coreEnd;
  const closes = addMinutes(block.end, block.graceAfter);
  const wantClose = addMinutes(latestEnd, block.graceAfter);
  return {
    ...block,
    graceBefore: wantOpen < opens ? minutesBetween(wantOpen, block.start) : block.graceBefore,
    graceAfter: wantClose > closes ? minutesBetween(block.end, wantClose) : block.graceAfter,
  };
}

/**
 * The flexible rule for a pattern on a day, or null when the engine should use the fixed rules.
 *
 * Null when the switch is off or the day is before its start date (no query beyond the cached
 * settings), when the pattern has no enabled rule or no longer has a single same-day block, and
 * for a day inside a locked payroll period.
 */
export async function flexiForDay(
  pattern: { id: number; timeBlocks: Array<{ endsNextDay: boolean; startTime: string; endTime: string }> },
  day: Date,
  timeZone: string,
): Promise<FlexiDay | null> {
  const settings = await shiftLeaveSettings();
  if (!appliesOn(settings.flexiEnabled, settings.flexiFrom, day)) return null;
  const rule: StoredFlexiRule | undefined = (await flexiRules()).get(pattern.id);
  if (!rule || !rule.enabled) return null;
  if (flexiRefusal(rule, pattern.timeBlocks) !== null) return null;
  if (await isLockedDay(day)) return null;
  return flexiOnDay(day, rule, timeZone);
}
