import { db } from '../db.js';
import { perTenant } from '../tenant/context.js';

/**
 * Organisation settings for the phone app.
 *
 * Stored in `hr_module_settings` under module `mobile`, one row per key, text values with `'1'` and
 * `'0'` for booleans. A missing row is the default, and every default is the safe one: the app is
 * off, selfies are off, push is off. An installation that never opens the screen issues no token
 * and accepts no punch.
 *
 * Numbers are clamped on read as well as on write, so a value typed straight into the database
 * cannot set a fifty-year refresh token or a zero-metre accuracy limit.
 */

export const MOBILE_MODULE = 'mobile';

export interface MobileSettings {
  /** Master switch. Off: no token is issued or accepted, no punch, no selfie, no push. */
  enabled: boolean;
  /** Access token lifetime. */
  accessTtlMinutes: number;
  /** Refresh token lifetime. Each refresh starts a new one. */
  refreshTtlDays: number;
  /** A GPS fix less accurate than this raises `gps_low_accuracy`. */
  minAccuracyM: number;
  /** A queued punch older than this when it arrives raises `app_time_suspect`. */
  offlineMaxAgeHours: number;
  /** How far ahead of the server a punch time may be before it counts as "in the future". */
  futureToleranceSeconds: number;
  /** Phone clock off by more than this raises `app_time_suspect`. */
  clockDriftWarnSeconds: number;
  /** Faster than this between two punches raises `fake_gps` (impossible travel). */
  maxSpeedKmh: number;
  /** Optional selfie with each punch. */
  selfieEnabled: boolean;
  /** Selfies are deleted this many days after they were taken. */
  selfieRetentionDays: number;
  /** Push notifications to the app. Each provider also has its own switch and credentials. */
  pushEnabled: boolean;
}

interface NumberRule {
  min: number;
  max: number;
  fallback: number;
}

export const NUMBER_RULES: Record<
  Exclude<keyof MobileSettings, 'enabled' | 'selfieEnabled' | 'pushEnabled'>,
  NumberRule
> = {
  accessTtlMinutes: { min: 5, max: 60, fallback: 15 },
  refreshTtlDays: { min: 1, max: 90, fallback: 30 },
  minAccuracyM: { min: 10, max: 1000, fallback: 100 },
  offlineMaxAgeHours: { min: 1, max: 720, fallback: 72 },
  futureToleranceSeconds: { min: 30, max: 3600, fallback: 120 },
  clockDriftWarnSeconds: { min: 60, max: 86_400, fallback: 300 },
  maxSpeedKmh: { min: 50, max: 1000, fallback: 200 },
  selfieRetentionDays: { min: 7, max: 365, fallback: 90 },
};

const BOOLEAN_KEYS = ['enabled', 'selfieEnabled', 'pushEnabled'] as const;

export const DEFAULT_MOBILE_SETTINGS: MobileSettings = {
  enabled: false,
  selfieEnabled: false,
  pushEnabled: false,
  accessTtlMinutes: NUMBER_RULES.accessTtlMinutes.fallback,
  refreshTtlDays: NUMBER_RULES.refreshTtlDays.fallback,
  minAccuracyM: NUMBER_RULES.minAccuracyM.fallback,
  offlineMaxAgeHours: NUMBER_RULES.offlineMaxAgeHours.fallback,
  futureToleranceSeconds: NUMBER_RULES.futureToleranceSeconds.fallback,
  clockDriftWarnSeconds: NUMBER_RULES.clockDriftWarnSeconds.fallback,
  maxSpeedKmh: NUMBER_RULES.maxSpeedKmh.fallback,
  selfieRetentionDays: NUMBER_RULES.selfieRetentionDays.fallback,
};

/** Reads stored text over the defaults. Pure, so the clamping is testable without a database. */
export function parseMobileSettings(rows: Array<{ key: string; value: string }>): MobileSettings {
  const result: MobileSettings = { ...DEFAULT_MOBILE_SETTINGS };
  const stored = new Map(rows.map((row) => [row.key, row.value]));

  for (const key of BOOLEAN_KEYS) {
    result[key] = stored.get(key) === '1';
  }
  for (const [key, rule] of Object.entries(NUMBER_RULES) as Array<[keyof typeof NUMBER_RULES, NumberRule]>) {
    const raw = stored.get(key);
    const value = raw === undefined ? Number.NaN : Number(raw);
    result[key] = Number.isInteger(value) && value >= rule.min && value <= rule.max ? value : rule.fallback;
  }
  return result;
}

/**
 * Cached for two seconds.
 *
 * Read on every request that carries an app token, so a database round trip each time would be the
 * dearest part of authenticating. Two seconds is short enough that switching the app off takes
 * effect while the operator is still looking at the screen.
 */
const memory = perTenant(() => ({
  cache: null as { at: number; value: MobileSettings } | null,
}));

export function invalidateMobileSettings(): void {
  memory.cache = null;
}

export async function mobileSettings(): Promise<MobileSettings> {
  if (memory.cache !== null && Date.now() - memory.cache.at < 2000) return memory.cache.value;
  const rows = await db().hrModuleSetting.findMany({
    where: { module: MOBILE_MODULE },
    select: { key: true, value: true },
  });
  const value = parseMobileSettings(rows);
  memory.cache = { at: Date.now(), value };
  return value;
}

/** Writes the keys given, as text, and drops the cache. Unknown keys are ignored. */
export async function saveMobileSettings(
  changes: Partial<MobileSettings>,
  accountId: number,
): Promise<string[]> {
  const written: string[] = [];
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) continue;
    let text: string;
    if ((BOOLEAN_KEYS as readonly string[]).includes(key)) {
      text = value === true ? '1' : '0';
    } else if (key in NUMBER_RULES) {
      const rule = NUMBER_RULES[key as keyof typeof NUMBER_RULES];
      if (typeof value !== 'number' || !Number.isInteger(value) || value < rule.min || value > rule.max) continue;
      text = String(value);
    } else {
      continue;
    }
    await db().hrModuleSetting.upsert({
      where: { module_key: { module: MOBILE_MODULE, key } },
      create: { module: MOBILE_MODULE, key, value: text, updatedBy: accountId },
      update: { value: text, updatedBy: accountId },
    });
    written.push(key);
  }
  invalidateMobileSettings();
  return written;
}
