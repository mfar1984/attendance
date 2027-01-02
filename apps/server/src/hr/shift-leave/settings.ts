/**
 * The switches for flexible hours, automatic shift detection and the leave calendar.
 *
 * Stored in `hr_module_settings` under the module `shiftLeave`, one row per key, the way the other
 * modules keep theirs. A missing row is the default, and every default that changes an attendance
 * result is off: an installation that never opens the screen computes exactly what it did before.
 *
 * Read by the engine on every recomputed day, so the values are cached for thirty seconds. The
 * save route calls `forgetShiftLeaveSettings()`, so the process that saved sees its change at once.
 */
import { db } from '../../db.js';
import { loadEnv } from '../../env.js';
import { dateOnlyFromKey, zonedDateOnly } from '../../time.js';
import { perTenant } from '../../tenant/context.js';

export const SHIFT_LEAVE_MODULE = 'shiftLeave';

export const SHIFT_LEAVE_DEFAULTS = {
  /** Measure lateness and early leave against the flexible-hours rule of a pattern. Off. */
  flexiEnabled: '0',
  /** First day the flexible rules apply, `YYYY-MM-DD`. Earlier days keep the fixed rules. */
  flexiFrom: '',
  /** Choose the shift by first scan for staff in a detection group. Off. */
  autoShiftEnabled: '0',
  autoShiftFrom: '',
  /**
   * Others in the same department on leave on one day, at or above which the approver is warned.
   * Informational only. Zero turns the warning off.
   */
  clashWarnCount: '3',
  /** Count pending requests as well as approved ones in that warning. */
  clashIncludePending: '1',
  /**
   * Show staff, in Saya, who in their own department is on leave this month. Off: it is a
   * disclosure about colleagues, and a hospital may prefer not to make it.
   */
  staffCalendarEnabled: '0',
} as const;

export type ShiftLeaveSettingKey = keyof typeof SHIFT_LEAVE_DEFAULTS;
export const SHIFT_LEAVE_KEYS = Object.keys(SHIFT_LEAVE_DEFAULTS) as ShiftLeaveSettingKey[];
export type ShiftLeaveSettings = Record<ShiftLeaveSettingKey, string>;

const CACHE_MS = 30_000;
const memory = perTenant(() => ({
  cached: null as { at: number; value: ShiftLeaveSettings } | null,
  ruleCache: null as { at: number; value: Map<number, StoredFlexiRule> } | null,
}));

export async function shiftLeaveSettings(): Promise<ShiftLeaveSettings> {
  if (memory.cached !== null && Date.now() - memory.cached.at < CACHE_MS) return memory.cached.value;
  const rows = await db().hrModuleSetting.findMany({ where: { module: SHIFT_LEAVE_MODULE } });
  const value: ShiftLeaveSettings = { ...SHIFT_LEAVE_DEFAULTS };
  for (const row of rows) {
    if ((SHIFT_LEAVE_KEYS as string[]).includes(row.key)) value[row.key as ShiftLeaveSettingKey] = row.value;
  }
  memory.cached = { at: Date.now(), value };
  return value;
}

export function forgetShiftLeaveSettings(): void {
  memory.cached = null;
  memory.ruleCache = null;
}

export async function saveShiftLeaveSettings(
  values: Partial<ShiftLeaveSettings>,
  accountId: number | null,
): Promise<ShiftLeaveSettings> {
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue;
    await db().hrModuleSetting.upsert({
      where: { module_key: { module: SHIFT_LEAVE_MODULE, key } },
      create: { module: SHIFT_LEAVE_MODULE, key, value, updatedBy: accountId },
      update: { value, updatedBy: accountId },
    });
  }
  forgetShiftLeaveSettings();
  return shiftLeaveSettings();
}

/** A stored `YYYY-MM-DD`, or null for blank or malformed. */
export function parseDayKey(value: string): Date | null {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? dateOnlyFromKey(value) : null;
}

/** Whole number in a range, or the fallback. */
export function parseCount(value: string | undefined, fallback: number, max = 999): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= max ? parsed : fallback;
}

/**
 * Whether a switch applies to a calendar day: on, and the day is on or after its start date.
 *
 * A switch that is on with no start date applies from nothing — the save route always writes one,
 * so a blank date only happens if somebody edited the table by hand, and then the safe reading is
 * "not yet".
 */
export function appliesOn(enabled: string, from: string, day: Date): boolean {
  if (enabled !== '1') return false;
  const start = parseDayKey(from);
  return start !== null && day.getTime() >= start.getTime();
}

export function todayInZone(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

// ---------------------------------------------------------------------------
// Locked payroll periods
// ---------------------------------------------------------------------------

/** Payroll states after which the attendance behind a payslip must stop moving (as corrections). */
export const LOCKED_PAYROLL = ['approved', 'paid', 'closed'];

/**
 * Whether a day sits inside an approved, paid or closed payroll period.
 *
 * The new rules never apply to such a day, so recomputing it gives what it gave when the period
 * was approved — switching flexible hours on in March does not rewrite January.
 */
export async function isLockedDay(day: Date): Promise<boolean> {
  const locked = await db().payrollPeriod.findFirst({
    where: { status: { in: LOCKED_PAYROLL }, fromDate: { lte: day }, toDate: { gte: day } },
    select: { id: true },
  });
  return locked !== null;
}

// ---------------------------------------------------------------------------
// Cached flexi rules, cleared with the settings
// ---------------------------------------------------------------------------

export interface StoredFlexiRule {
  workPatternId: number;
  enabled: boolean;
  flexStartFrom: string;
  flexStartTo: string;
  coreStart: string;
  coreEnd: string;
  requiredMinutes: number;
}


export async function flexiRules(): Promise<Map<number, StoredFlexiRule>> {
  if (memory.ruleCache !== null && Date.now() - memory.ruleCache.at < CACHE_MS) return memory.ruleCache.value;
  const rows = await db().shiftFlexiRule.findMany();
  const value = new Map(rows.map((row) => [row.workPatternId, row]));
  memory.ruleCache = { at: Date.now(), value };
  return value;
}
