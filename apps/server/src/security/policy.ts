import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { conflict } from '../http.js';
import { perTenant } from '../tenant/context.js';

/**
 * Authentication policy the operator controls.
 *
 * These were constants in the code. They are configurable because the numbers a hospital
 * wants are a policy decision, and because opening a public API makes the login surface
 * worth tightening rather than leaving at whatever the first developer typed.
 *
 * The defaults are the values those constants held, so an installation that never touches
 * this screen behaves exactly as before.
 */

export interface SecurityPolicy {
  maxFailedLogins: number;
  lockoutMinutes: number;
  passwordMinLength: number;
  tokenDefaultDays: number;
  rotationGraceHours: number;
}

export const DEFAULT_POLICY: SecurityPolicy = {
  maxFailedLogins: 5,
  lockoutMinutes: 15,
  passwordMinLength: 12,
  tokenDefaultDays: 90,
  rotationGraceHours: 24,
};

/**
 * Cached briefly.
 *
 * Read on every login and every password change, so a database round trip per call would
 * put the policy lookup on the critical path of authentication. Five seconds is short
 * enough that a change takes effect while the operator is still on the screen.
 */
const memory = perTenant(() => ({
  cache: null as { at: number; value: SecurityPolicy } | null,
  twoFactorCache: null as { at: number; value: TwoFactorPolicy } | null,
}));

export function invalidatePolicy(): void {
  memory.cache = null;
  memory.twoFactorCache = null;
}

/**
 * Whether an administrator account must have a second factor to sign in.
 *
 * `required` is what the system has always done: an admin with no authenticator is refused. In
 * `optional`, an admin who never set one up signs in with the password alone, and nobody is made
 * to set one up. An account that has one is asked for its code in both modes — a second factor
 * somebody set up is not switched off behind their back by a policy change; they can turn it off
 * themselves from their profile, with their password.
 *
 * Stored as a row in `settings` rather than a column of `security_config`, so no migration is
 * needed. With no row the deploy-time `REQUIRE_ADMIN_2FA` decides, exactly as before, so an
 * installation behaves the same until somebody changes this on the Security screen.
 */
export type TwoFactorMode = 'required' | 'optional';
export const TWO_FACTOR_MODES = ['required', 'optional'] as const;
export const TWO_FACTOR_SETTING_KEY = 'security.twoFactorMode';

export interface TwoFactorPolicy {
  mode: TwoFactorMode;
  /** `setting` once chosen on the screen; `environment` while the deploy-time value decides. */
  source: 'setting' | 'environment';
  /** What the deploy-time value alone would give. */
  environmentMode: TwoFactorMode;
}


export async function twoFactorPolicy(): Promise<TwoFactorPolicy> {
  if (memory.twoFactorCache !== null && Date.now() - memory.twoFactorCache.at < 5000) return memory.twoFactorCache.value;

  const environmentMode: TwoFactorMode = loadEnv().REQUIRE_ADMIN_2FA ? 'required' : 'optional';
  const row = await db().setting.findUnique({ where: { key: TWO_FACTOR_SETTING_KEY } });
  const stored = row?.value;
  const value: TwoFactorPolicy =
    stored === 'required' || stored === 'optional'
      ? { mode: stored, source: 'setting', environmentMode }
      : { mode: environmentMode, source: 'environment', environmentMode };

  memory.twoFactorCache = { at: Date.now(), value };
  return value;
}

export async function securityPolicy(): Promise<SecurityPolicy> {
  if (memory.cache !== null && Date.now() - memory.cache.at < 5000) return memory.cache.value;

  const row = await db().securityConfig.findUnique({ where: { id: 1 } });
  const value: SecurityPolicy =
    row === null
      ? DEFAULT_POLICY
      : {
          maxFailedLogins: row.maxFailedLogins,
          lockoutMinutes: row.lockoutMinutes,
          passwordMinLength: row.passwordMinLength,
          tokenDefaultDays: row.tokenDefaultDays,
          rotationGraceHours: row.rotationGraceHours,
        };

  memory.cache = { at: Date.now(), value };
  return value;
}

/**
 * Checks a password against the configured minimum.
 *
 * Length only. Composition rules — a digit, a symbol, mixed case — push people towards
 * `Password1!` and towards writing it on a monitor, and the length is what actually
 * resists guessing.
 */
export async function assertPasswordAcceptable(password: string): Promise<void> {
  const { passwordMinLength } = await securityPolicy();
  if (password.length < passwordMinLength) {
    throw conflict(`Kata laluan mesti sekurang-kurangnya ${String(passwordMinLength)} aksara.`);
  }
}
