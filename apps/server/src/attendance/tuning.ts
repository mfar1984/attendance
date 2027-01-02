import { DEFAULT_DEDUP_WINDOW_SECONDS } from '@attendance/shared';

import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { perTenant } from '../tenant/context.js';

/**
 * The two attendance thresholds an administrator can set on the General settings screen.
 *
 * Both were accepted, validated and stored, and then nothing read them: the clock-drift warning
 * came from the environment and the duplicate-scan window from a constant. Changing either on
 * the screen saved successfully and changed nothing, which is the worst kind of setting.
 *
 * The stored value wins. The environment and the constant are what applies while nobody has
 * saved one, so an installation that never opened the screen behaves exactly as before.
 *
 * Cached briefly because the duplicate window is read once per scan, and a query per scan for a
 * value that changes once a year is a cost with no return. `forgetTuning()` drops the cache
 * when the settings are saved, so the saving process sees its own change at once; any other
 * process catches up within the cache's lifetime.
 */
export interface AttendanceTuning {
  /** Seconds a terminal clock may differ from this server before it is warned about. */
  driftWarnSeconds: number;
  /** Seconds within which a second scan by the same person is kept but not counted. */
  dedupWindowSeconds: number;
}

const DRIFT_KEY = 'attendance.driftWarnSeconds';
const DEDUP_KEY = 'attendance.dedupWindowSeconds';
const CACHE_MS = 30_000;

const memory = perTenant(() => ({
  cached: null as { at: number; value: AttendanceTuning } | null,
}));

/** A stored number, or null when the row is absent or holds something that is not one. */
function asNumber(value: unknown, minimum: number): number | null {
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof parsed !== 'number' || !Number.isFinite(parsed)) return null;
  return parsed >= minimum ? Math.floor(parsed) : null;
}

export async function attendanceTuning(): Promise<AttendanceTuning> {
  if (memory.cached !== null && Date.now() - memory.cached.at < CACHE_MS) return memory.cached.value;

  const rows = await db().setting.findMany({
    where: { key: { in: [DRIFT_KEY, DEDUP_KEY] } },
    select: { key: true, value: true },
  });
  const stored = new Map<string, unknown>(rows.map((row) => [row.key, row.value]));

  const value: AttendanceTuning = {
    // At least one second: a threshold of zero would warn about every terminal, always.
    driftWarnSeconds: asNumber(stored.get(DRIFT_KEY), 1) ?? loadEnv().CLOCK_DRIFT_WARN_SECONDS,
    // Zero is meaningful here — it switches suppression off.
    dedupWindowSeconds: asNumber(stored.get(DEDUP_KEY), 0) ?? DEFAULT_DEDUP_WINDOW_SECONDS,
  };

  memory.cached = { at: Date.now(), value };
  return value;
}

export function forgetTuning(): void {
  memory.cached = null;
}
