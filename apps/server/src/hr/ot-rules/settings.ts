/**
 * The overtime-rule and automatic-allowance settings: their defaults, how stored text is read, and
 * what an administrator may save.
 *
 * Import-free. Stored as rows of `hr_module_settings` under module `otAllow`, text like every
 * other module setting (`'1'` and `'0'` for booleans).
 *
 * ## Off means exactly as before
 *
 * Every default is "off" or "none". With no row stored the payroll run pays approved overtime at
 * the amount fixed when it was approved, and pays no automatic allowance. A stored value that does
 * not parse is read as off too: a rule that cannot be read is a rule that must not move money.
 */
import { clockMinutes } from './timeline.js';

export const OT_ALLOW_MODULE = 'otAllow';

export const ROUND_MODES = ['down', 'nearest', 'up'] as const;
export type RoundMode = (typeof ROUND_MODES)[number];

/** Longest overtime a day can hold: a shift plus a working day, as `MAX_CLAIM_MINUTES`. */
export const MAX_DAY_MINUTES = 16 * 60;
/** Employment (Limitation of Overtime Work) Regulations 1980, reg. 2: 104 hours a month. */
export const MAX_PERIOD_MINUTES = 104 * 60;
export const MAX_ROUND_BLOCK = 240;

export interface OtRuleSettings {
  /** The master switch. Off: none of the rules below is applied anywhere. */
  enabled: boolean;
  /** Minutes to round counted overtime to; 0 or 1 is no rounding. */
  roundBlock: number;
  roundMode: RoundMode;
  /** A day's overtime below this counts as none; 0 is no minimum. */
  minDailyMinutes: number;
  /** Most overtime counted for one day; 0 is no cap. */
  maxDailyMinutes: number;
  /** Most overtime counted in one payroll period; 0 is no cap. */
  maxPeriodMinutes: number;
  /** Time worked before the shift starts may be claimed as overtime. */
  earlyEnabled: boolean;
  /** Early time counts only when it reaches this many minutes; 0 is any. */
  earlyMinMinutes: number;
  /** The day's late minutes are taken off that day's overtime. */
  lateOffsetEnabled: boolean;
  /** Minutes after 00:00 are paid at `midnightMultiplier` when that is higher. */
  midnightEnabled: boolean;
  midnightMultiplier: number | null;
  /** `dinnerMinutes` come off overtime that covers the whole `dinnerFrom`–`dinnerTo` window. */
  dinnerEnabled: boolean;
  dinnerFrom: string;
  dinnerTo: string;
  dinnerMinutes: number;
}

export interface OtAllowSettings {
  ot: OtRuleSettings;
  /** The master switch for automatic allowances. Off: no rule pays anything. */
  allowancesEnabled: boolean;
}

export const OT_RULE_DEFAULTS: OtRuleSettings = {
  enabled: false,
  roundBlock: 0,
  roundMode: 'down',
  minDailyMinutes: 0,
  maxDailyMinutes: 0,
  maxPeriodMinutes: 0,
  earlyEnabled: false,
  earlyMinMinutes: 0,
  lateOffsetEnabled: false,
  midnightEnabled: false,
  midnightMultiplier: null,
  dinnerEnabled: false,
  dinnerFrom: '',
  dinnerTo: '',
  dinnerMinutes: 0,
};

export const OT_ALLOW_DEFAULTS: OtAllowSettings = { ot: OT_RULE_DEFAULTS, allowancesEnabled: false };

/** The stored key for each setting. Short enough for the 48-character column. */
export const OT_SETTING_KEYS: Record<keyof OtRuleSettings, string> = {
  enabled: 'otRulesEnabled',
  roundBlock: 'otRoundBlock',
  roundMode: 'otRoundMode',
  minDailyMinutes: 'otMinDaily',
  maxDailyMinutes: 'otMaxDaily',
  maxPeriodMinutes: 'otMaxPeriod',
  earlyEnabled: 'otEarly',
  earlyMinMinutes: 'otEarlyMin',
  lateOffsetEnabled: 'otLateOffset',
  midnightEnabled: 'otMidnight',
  midnightMultiplier: 'otMidnightMultiplier',
  dinnerEnabled: 'otDinner',
  dinnerFrom: 'otDinnerFrom',
  dinnerTo: 'otDinnerTo',
  dinnerMinutes: 'otDinnerMinutes',
};

export const ALLOWANCES_ENABLED_KEY = 'allowancesEnabled';

function flag(value: string | undefined): boolean {
  return value === '1';
}

/** A whole number in range, or the fallback. */
function whole(value: string | undefined, max: number, fallback = 0): number {
  if (value === undefined || value.trim() === '') return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= max ? parsed : fallback;
}

/** A multiplier to two decimals, above zero and at most 10 (the rate column's own bound). */
function multiplier(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10) return null;
  return Math.round(parsed * 100) / 100;
}

/**
 * Stored rows to settings.
 *
 * Tolerant: a value that does not parse falls back to off/none, and a rule whose parts do not fit
 * together (a dinner window that ends before it starts, an after-midnight rate with no
 * multiplier) is read as off rather than half-applied.
 */
export function parseOtAllowSettings(raw: Record<string, string | undefined>): OtAllowSettings {
  const get = (key: keyof OtRuleSettings): string | undefined => raw[OT_SETTING_KEYS[key]];
  const mode = get('roundMode');
  const ot: OtRuleSettings = {
    enabled: flag(get('enabled')),
    roundBlock: whole(get('roundBlock'), MAX_ROUND_BLOCK),
    roundMode: (ROUND_MODES as readonly string[]).includes(mode ?? '') ? (mode as RoundMode) : 'down',
    minDailyMinutes: whole(get('minDailyMinutes'), MAX_DAY_MINUTES),
    maxDailyMinutes: whole(get('maxDailyMinutes'), MAX_DAY_MINUTES),
    maxPeriodMinutes: whole(get('maxPeriodMinutes'), MAX_PERIOD_MINUTES),
    earlyEnabled: flag(get('earlyEnabled')),
    earlyMinMinutes: whole(get('earlyMinMinutes'), MAX_DAY_MINUTES),
    lateOffsetEnabled: flag(get('lateOffsetEnabled')),
    midnightEnabled: flag(get('midnightEnabled')),
    midnightMultiplier: multiplier(get('midnightMultiplier')),
    dinnerEnabled: flag(get('dinnerEnabled')),
    dinnerFrom: clockMinutes(get('dinnerFrom')) === null ? '' : (get('dinnerFrom') ?? '').trim(),
    dinnerTo: clockMinutes(get('dinnerTo')) === null ? '' : (get('dinnerTo') ?? '').trim(),
    dinnerMinutes: whole(get('dinnerMinutes'), MAX_DAY_MINUTES),
  };
  if (ot.midnightMultiplier === null) ot.midnightEnabled = false;
  if (dinnerRefusal(ot) !== null) ot.dinnerEnabled = false;
  return { ot, allowancesEnabled: flag(raw[ALLOWANCES_ENABLED_KEY]) };
}

/** Settings to the rows that store them. */
export function otSettingsRows(ot: OtRuleSettings): Record<string, string> {
  const rows: Record<string, string> = {};
  for (const [field, key] of Object.entries(OT_SETTING_KEYS) as Array<[keyof OtRuleSettings, string]>) {
    const value = ot[field];
    rows[key] = typeof value === 'boolean' ? (value ? '1' : '0') : value === null ? '' : String(value);
  }
  return rows;
}

/** Why a dinner window cannot be used, or null. Only checked when the rule is on. */
function dinnerRefusal(ot: OtRuleSettings): string | null {
  if (!ot.dinnerEnabled) return null;
  const from = clockMinutes(ot.dinnerFrom);
  const to = clockMinutes(ot.dinnerTo);
  if (from === null || to === null) return 'dinnerTime';
  if (to <= from) return 'dinnerOrder';
  if (ot.dinnerMinutes <= 0 || ot.dinnerMinutes > to - from) return 'dinnerMinutes';
  return null;
}

/**
 * Why these settings cannot be saved, as a refusal code, or null.
 *
 * The route turns the code into a sentence. Bounds on single numbers are the schema's job; this
 * checks the parts that only make sense together.
 */
export function otSettingsRefusal(ot: OtRuleSettings): string | null {
  if (ot.minDailyMinutes > 0 && ot.maxDailyMinutes > 0 && ot.minDailyMinutes > ot.maxDailyMinutes) {
    return 'minAboveMax';
  }
  if (ot.maxDailyMinutes > 0 && ot.maxPeriodMinutes > 0 && ot.maxDailyMinutes > ot.maxPeriodMinutes) {
    return 'dayAbovePeriod';
  }
  if (ot.midnightEnabled && ot.midnightMultiplier === null) return 'midnightRate';
  return dinnerRefusal(ot);
}
