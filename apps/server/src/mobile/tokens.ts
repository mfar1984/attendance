import { createHash, randomBytes } from 'node:crypto';

import type { FastifyRequest } from 'fastify';

import {
  registerFailedLogin,
  toAuthenticatedUser,
  verifyPassword,
  hashPassword,
  type AuthenticatedUser,
} from '../auth/service.js';
import { needsRehash } from '../auth/password.js';
import { db } from '../db.js';
import { HttpError, unauthorized } from '../http.js';
import { logger } from '../logger.js';
import { recordActivity } from '../logging/activity.js';
import { mobileSettings, type MobileSettings } from './settings.js';
import { ensureStoreApp } from './store-app.js';
import { perTenant } from '../tenant/context.js';

/**
 * Sign-in for the phone app: short access tokens, rotating refresh tokens, one bound installation.
 *
 * ## What the app client proves, and what it does not
 *
 * `AppClient.clientId` identifies the build and lets an administrator force an update (`minVersion`)
 * or stop a build (`status`). It proves nothing: anything compiled into an app can be extracted by
 * whoever downloads it. The credential is the person's password plus the installation the account is
 * bound to, and the client secret is therefore not asked for.
 *
 * ## Why the checks run on every use, not only when something changes
 *
 * A token is refused the moment its account is suspended, its password changes, or its device
 * binding is reset — whichever screen or script made that change. The token row carries a stamp of
 * the password hash and the installation it was issued to, and both are compared on each use. That
 * covers the Users screen, the profile password change, a rehash and anything added later, without
 * a hook in each of them that somebody could forget.
 */

export const ACCESS_PREFIX = 'hkm_';
export const REFRESH_PREFIX = 'hkr_';
const TOKEN_BYTES = 32;

/** Paths an app token may reach. The app is the staff app: its own records, nothing else. */
const APP_PATH_PREFIXES = ['/api/saya/', '/api/app/'];
const APP_PATHS = new Set(['/api/profile', '/api/auth/me']);
const APP_PATH_PREFIXES_EXTRA = ['/api/profile/'];

export interface AppIdentity {
  tokenId: number;
  installationId: string;
  platform: string;
  appClientId: number | null;
  appVersion: string | null;
}

declare module 'fastify' {
  interface FastifyRequest {
    /** Set when `request.user` came from a phone app token rather than a session cookie. */
    appAuth?: AppIdentity;
  }
}

export function newAppToken(prefix: string): string {
  return `${prefix}${randomBytes(TOKEN_BYTES).toString('base64url')}`;
}

/** SHA-256, as for sessions: the value is 256 random bits, so a slow hash would buy nothing. */
export function hashAppToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Ties a token to the password it was issued under. Never the hash itself. */
export function passwordStamp(passwordHash: string | null): string {
  return createHash('sha256').update(passwordHash ?? '', 'utf8').digest('hex').slice(0, 16);
}

/** Whether an app token may be used on this path. */
export function appPathAllowed(url: string): boolean {
  const path = url.split('?')[0] ?? '';
  return (
    APP_PATHS.has(path) ||
    APP_PATH_PREFIXES.some((prefix) => path.startsWith(prefix)) ||
    APP_PATH_PREFIXES_EXTRA.some((prefix) => path.startsWith(prefix))
  );
}

/** The bearer value of an app access token, or null for anything else (cookie, API token, none). */
export function readAppBearer(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  const value = match?.[1];
  if (value === undefined || !value.startsWith(ACCESS_PREFIX) || value.length > 200) return null;
  return value;
}

/**
 * Numeric comparison of dotted versions: `1.2.10` is newer than `1.2.9`.
 *
 * Anything after a `+` or `-` (build or pre-release suffix) is ignored, and a missing segment counts
 * as zero, so `1.2` equals `1.2.0`.
 */
export function compareVersions(a: string, b: string): number {
  const parts = (value: string): number[] =>
    (value.split(/[+-]/)[0] ?? '').split('.').map((segment) => {
      const n = Number.parseInt(segment, 10);
      return Number.isFinite(n) ? n : 0;
    });
  const left = parts(a);
  const right = parts(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/** True when a build is older than the client's minimum. No minimum, never outdated. */
export function versionBelow(version: string | null | undefined, minimum: string | null): boolean {
  if (minimum === null || minimum.trim() === '') return false;
  if (version === null || version === undefined || version.trim() === '') return true;
  return compareVersions(version, minimum) < 0;
}

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

export const mobileDisabled = (): HttpError =>
  new HttpError(403, 'Aplikasi telefon belum dihidupkan oleh organisasi ini.', 'mobile_disabled');

const clientInactive = (): HttpError =>
  new HttpError(403, 'Aplikasi ini tidak dikenali atau telah digantung oleh pentadbir.', 'client_inactive');

const appOutdated = (minimum: string): HttpError =>
  new HttpError(426, `Versi aplikasi ini terlalu lama. Kemas kini ke versi ${minimum} atau lebih baharu.`, 'app_outdated');

export const deviceMismatch = (): HttpError =>
  new HttpError(
    409,
    'Akaun ini diikat pada telefon lain. Minta pentadbir set semula ikatan peranti.',
    'device_mismatch',
  );

// ---------------------------------------------------------------------------
// App clients, cached briefly
// ---------------------------------------------------------------------------

interface ClientRow {
  id: number;
  status: string;
  platform: string;
  minVersion: string | null;
}

const memory = perTenant(() => ({
  clientCache: null as { at: number; rows: Map<number, ClientRow> } | null,
}));

export function invalidateAppClients(): void {
  memory.clientCache = null;
}

async function appClientById(id: number): Promise<ClientRow | null> {
  if (memory.clientCache === null || Date.now() - memory.clientCache.at > 2000) {
    const rows = await db().appClient.findMany({
      select: { id: true, status: true, platform: true, minVersion: true },
    });
    memory.clientCache = { at: Date.now(), rows: new Map(rows.map((row) => [row.id, row])) };
  }
  return memory.clientCache.rows.get(id) ?? null;
}

// ---------------------------------------------------------------------------
// Holder checks, shared by every use of an access or refresh token
// ---------------------------------------------------------------------------

interface HolderAccount {
  id: number;
  status: string;
  accountType: string;
  passwordHash: string | null;
  totpSecretEncrypted: string | null;
  boundDeviceId: string | null;
  role: { status: string };
}

interface HolderToken {
  installationId: string;
  passwordStamp: string;
  appClientId: number | null;
}

export type HolderVerdict =
  | { ok: true }
  | { ok: false; code: string; message: string; status: number; revoke: string | null };

/**
 * Whether the account behind a token may still use it.
 *
 * `revoke` names the reason to record when the refusal is permanent (the token must never work
 * again); null when it is a state that can be undone (the app switched off, a client suspended, a
 * role deactivated), where the token is refused but kept.
 */
export async function checkHolder(
  token: HolderToken,
  account: HolderAccount,
  settings: MobileSettings,
): Promise<HolderVerdict> {
  if (!settings.enabled) {
    return { ok: false, status: 403, code: 'mobile_disabled', message: mobileDisabled().message, revoke: null };
  }
  if (account.status === 'suspended') {
    return { ok: false, status: 403, code: 'account_suspended', message: 'Akaun digantung', revoke: 'suspended' };
  }
  if (account.status !== 'active') {
    return { ok: false, status: 403, code: 'account_inactive', message: 'Akaun tidak aktif', revoke: 'suspended' };
  }
  if (account.role.status !== 'active') {
    return { ok: false, status: 403, code: 'role_inactive', message: 'Peranan akaun ini telah dinyahaktifkan', revoke: null };
  }
  if (account.accountType === 'admin' || account.totpSecretEncrypted !== null) {
    return {
      ok: false,
      status: 403,
      code: 'admin_not_allowed',
      message: 'Akaun pentadbir tidak boleh menggunakan aplikasi telefon.',
      revoke: 'admin',
    };
  }
  if (account.boundDeviceId !== token.installationId) {
    return { ok: false, status: 401, code: 'device_reset', message: 'Ikatan peranti telah diset semula. Log masuk semula.', revoke: 'device_reset' };
  }
  if (passwordStamp(account.passwordHash) !== token.passwordStamp) {
    return { ok: false, status: 401, code: 'password_changed', message: 'Kata laluan telah ditukar. Log masuk semula.', revoke: 'password_changed' };
  }
  if (token.appClientId !== null) {
    const client = await appClientById(token.appClientId);
    if (client === null || client.status !== 'active') {
      return { ok: false, status: 403, code: 'client_inactive', message: clientInactive().message, revoke: null };
    }
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Access tokens, on every request
// ---------------------------------------------------------------------------

const ACCOUNT_INCLUDE = { role: true, staff: true } as const;

/**
 * Resolves an access token to the same user a session would give, or null.
 *
 * Never throws: it runs in the request hook, where a failure must leave the request unauthenticated
 * (and so answered 401 by `requireAuth`) rather than turn into a 500.
 */
export async function resolveAppAccessToken(
  token: string,
): Promise<{ user: AuthenticatedUser; app: AppIdentity } | null> {
  try {
    const settings = await mobileSettings();
    if (!settings.enabled) return null;

    const prisma = db();
    const row = await prisma.appToken.findUnique({
      where: { accessTokenHash: hashAppToken(token) },
      include: { account: { include: ACCOUNT_INCLUDE } },
    });
    if (row === null || row.revokedAt !== null || row.rotatedAt !== null) return null;
    if (row.accessExpiresAt <= new Date()) return null;

    const verdict = await checkHolder(row, row.account, settings);
    if (!verdict.ok) {
      if (verdict.revoke !== null) await revokeInstallation(row.accountId, row.installationId, verdict.revoke);
      return null;
    }

    // Throttled, and a compare-and-swap for the same reason as `resolveSession`.
    const staleBefore = new Date(Date.now() - 60_000);
    if (row.lastSeenAt < staleBefore) {
      await prisma.appToken
        .updateMany({ where: { id: row.id, lastSeenAt: { lt: staleBefore } }, data: { lastSeenAt: new Date() } })
        .catch(() => undefined);
    }

    return {
      user: toAuthenticatedUser(row.account),
      app: {
        tokenId: row.id,
        installationId: row.installationId,
        platform: row.platform,
        appClientId: row.appClientId,
        appVersion: row.appVersion,
      },
    };
  } catch (error) {
    logger().warn({ err: error }, 'App access token could not be resolved');
    return null;
  }
}

/**
 * The request hook's bearer branch.
 *
 * Only reached when the request carries no session cookie. Only an app access token (`hkm_…`) is
 * looked at, so a public API token (`hka_…`) on its own routes costs nothing here, and only on the
 * staff app's own paths.
 */
export async function attachAppUser(request: FastifyRequest): Promise<void> {
  const token = readAppBearer(request.headers.authorization);
  if (token === null) return;
  if (!appPathAllowed(request.url)) return;
  const resolved = await resolveAppAccessToken(token);
  if (resolved === null) return;
  request.user = resolved.user;
  request.appAuth = resolved.app;
}

// ---------------------------------------------------------------------------
// Issue, rotate, revoke
// ---------------------------------------------------------------------------

export interface TokenPair {
  tokenType: 'Bearer';
  accessToken: string;
  accessExpiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
}

interface IssueInput {
  accountId: number;
  appClientId: number | null;
  installationId: string;
  deviceName: string | null;
  platform: string;
  appVersion: string | null;
  passwordHash: string | null;
  ipAddress: string | null;
}

type Writer = Pick<ReturnType<typeof db>, 'appToken'>;

async function issuePair(input: IssueInput, settings: MobileSettings, writer: Writer = db()): Promise<TokenPair> {
  const accessToken = newAppToken(ACCESS_PREFIX);
  const refreshToken = newAppToken(REFRESH_PREFIX);
  const now = Date.now();
  const accessExpiresAt = new Date(now + settings.accessTtlMinutes * 60_000);
  const refreshExpiresAt = new Date(now + settings.refreshTtlDays * 86_400_000);

  await writer.appToken.create({
    data: {
      accountId: input.accountId,
      appClientId: input.appClientId,
      installationId: input.installationId,
      deviceName: input.deviceName,
      platform: input.platform,
      appVersion: input.appVersion,
      accessTokenHash: hashAppToken(accessToken),
      accessExpiresAt,
      refreshTokenHash: hashAppToken(refreshToken),
      refreshExpiresAt,
      passwordStamp: passwordStamp(input.passwordHash),
      ipAddress: input.ipAddress,
    },
  });

  return {
    tokenType: 'Bearer',
    accessToken,
    accessExpiresAt: accessExpiresAt.toISOString(),
    refreshToken,
    refreshExpiresAt: refreshExpiresAt.toISOString(),
  };
}

/** Ends every live token of one account on one installation. */
export async function revokeInstallation(
  accountId: number,
  installationId: string,
  reason: string,
): Promise<number> {
  const result = await db().appToken.updateMany({
    where: { accountId, installationId, revokedAt: null },
    data: { revokedAt: new Date(), revokeReason: reason },
  });
  return result.count;
}

/** Ends every live token of one account, whatever the installation. */
export async function revokeAccountTokens(accountId: number, reason: string): Promise<number> {
  const result = await db().appToken.updateMany({
    where: { accountId, revokedAt: null },
    data: { revokedAt: new Date(), revokeReason: reason },
  });
  return result.count;
}

export interface AppLoginInput {
  clientId: string;
  email: string;
  password: string;
  installationId: string;
  deviceName: string | null;
  platform: 'android' | 'ios';
  appVersion: string;
  ipAddress: string | null;
}

export interface AppLoginResult extends TokenPair {
  user: {
    staffId: number;
    employeeNo: string;
    fullName: string;
    email: string;
    locale: string | null;
    allowAppCheckIn: boolean;
  };
}

/**
 * Signs a person in from the app.
 *
 * Same order and same counters as the web login (`auth/service.ts`): unknown address and wrong
 * password answer the same generic message, a lock is reported with its remaining time, and a wrong
 * password counts towards the one lockout both share. Then the app-only rules: an administrator
 * account is refused (it needs a second factor this phase does not offer), and the account is bound
 * to this installation if it is not bound yet, or refused if it is bound to another.
 */
export async function appLogin(input: AppLoginInput): Promise<AppLoginResult> {
  const settings = await mobileSettings();
  if (!settings.enabled) throw mobileDisabled();

  const prisma = db();
  await ensureStoreApp(input.clientId);
  const client = await prisma.appClient.findUnique({ where: { clientId: input.clientId } });
  if (client === null || client.status !== 'active') throw clientInactive();
  if (client.platform !== input.platform) throw clientInactive();
  if (versionBelow(input.appVersion, client.minVersion)) throw appOutdated(client.minVersion ?? '');

  const account = await prisma.userAccount.findUnique({
    where: { email: input.email.toLowerCase() },
    include: ACCOUNT_INCLUDE,
  });
  const genericFailure = unauthorized('Emel atau kata laluan tidak betul');
  if (account === null || account.passwordHash === null) throw genericFailure;

  if (account.lockedUntil !== null && account.lockedUntil > new Date()) {
    const seconds = Math.ceil((account.lockedUntil.getTime() - Date.now()) / 1000);
    throw new HttpError(403, `Akaun dikunci sementara. Cuba lagi dalam ${String(seconds)}s.`, 'account_locked');
  }
  if (account.status === 'suspended') throw new HttpError(403, 'Akaun digantung', 'account_suspended');
  if (account.status === 'pending') {
    throw new HttpError(403, 'Akaun belum diaktifkan. Sahkan melalui emel jemputan.', 'account_pending');
  }
  if (account.role.status !== 'active') {
    throw new HttpError(403, `Peranan "${account.role.name}" telah dinyahaktifkan. Hubungi pentadbir.`, 'role_inactive');
  }

  if (!(await verifyPassword(account.passwordHash, input.password))) {
    await registerFailedLogin(account.id, account.failedLoginCount, {
      label: account.staff.fullName,
      ...(input.ipAddress === null ? {} : { ipAddress: input.ipAddress }),
      reason: 'Kata laluan salah (aplikasi telefon)',
      source: 'app',
    });
    throw genericFailure;
  }

  if (account.accountType === 'admin' || account.totpSecretEncrypted !== null) {
    throw new HttpError(403, 'Akaun pentadbir tidak boleh menggunakan aplikasi telefon.', 'admin_not_allowed');
  }

  // Same rehash as the web login, before the stamp is taken so the pair matches the stored hash.
  let passwordHash = account.passwordHash;
  if (needsRehash(passwordHash)) {
    try {
      passwordHash = await hashPassword(input.password);
      await prisma.userAccount.update({ where: { id: account.id }, data: { passwordHash } });
    } catch (error) {
      passwordHash = account.passwordHash;
      logger().warn({ err: error, accountId: account.id }, 'Could not upgrade a password hash');
    }
  }

  // Bound with a compare-and-swap, so two phones signing in at the same moment cannot both win.
  if (account.boundDeviceId === null) {
    await prisma.userAccount.updateMany({
      where: { id: account.id, boundDeviceId: null },
      data: { boundDeviceId: input.installationId, boundDeviceAt: new Date() },
    });
  }
  const bound = await prisma.userAccount.findUnique({
    where: { id: account.id },
    select: { boundDeviceId: true },
  });
  if (bound?.boundDeviceId !== input.installationId) {
    await recordActivity({
      action: 'mobile.device_refused',
      category: 'auth',
      level: 'warn',
      source: 'app',
      accountId: account.id,
      actorLabel: account.staff.fullName,
      detail: `Log masuk dari peranti lain ditolak (${input.deviceName ?? input.platform})`,
    });
    throw deviceMismatch();
  }

  // One live pair per installation: signing in again ends the previous one.
  await revokeInstallation(account.id, input.installationId, 'relogin');

  const pair = await issuePair(
    {
      accountId: account.id,
      appClientId: client.id,
      installationId: input.installationId,
      deviceName: input.deviceName,
      platform: input.platform,
      appVersion: input.appVersion,
      passwordHash,
      ipAddress: input.ipAddress,
    },
    settings,
  );

  await prisma.userAccount.update({
    where: { id: account.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await recordActivity({
    action: 'mobile.login',
    category: 'auth',
    source: 'app',
    accountId: account.id,
    actorLabel: account.staff.fullName,
    detail: `${input.platform} ${input.appVersion} · ${input.deviceName ?? 'peranti'}`,
  });

  return {
    ...pair,
    user: {
      staffId: account.staff.id,
      employeeNo: account.staff.employeeNo,
      fullName: account.staff.fullName,
      email: account.email,
      locale: account.locale,
      allowAppCheckIn: account.allowAppCheckIn,
    },
  };
}

const refreshInvalid = (): HttpError =>
  new HttpError(401, 'Token segar semula tidak sah atau telah tamat. Log masuk semula.', 'refresh_invalid');

const refreshReused = (): HttpError =>
  new HttpError(
    401,
    'Token segar semula ini sudah digunakan. Semua token telefon ini dibatalkan; log masuk semula.',
    'refresh_reused',
  );

/**
 * Exchanges a refresh token for a new pair, and retires the old pair.
 *
 * A refresh token is good once. Seeing one again means two parties hold it — the phone and whoever
 * copied it — and the server cannot tell which is which, so every token of that installation ends
 * and the person signs in again. A phone whose response was lost in transit lands here too: the
 * cost is one sign-in, and the alternative is a window in which a stolen token keeps working.
 */
export async function refreshAppTokens(input: {
  refreshToken: string;
  appVersion: string | null;
  ipAddress: string | null;
}): Promise<TokenPair> {
  const settings = await mobileSettings();
  if (!settings.enabled) throw mobileDisabled();
  if (!input.refreshToken.startsWith(REFRESH_PREFIX)) throw refreshInvalid();

  const prisma = db();
  const row = await prisma.appToken.findUnique({
    where: { refreshTokenHash: hashAppToken(input.refreshToken) },
    include: { account: { include: ACCOUNT_INCLUDE } },
  });
  if (row === null) throw refreshInvalid();

  if (row.rotatedAt !== null) {
    await reportReuse(row.accountId, row.installationId, row.account.staff.fullName, input.ipAddress);
    throw refreshReused();
  }
  if (row.revokedAt !== null || row.refreshExpiresAt <= new Date()) throw refreshInvalid();

  const verdict = await checkHolder(row, row.account, settings);
  if (!verdict.ok) {
    if (verdict.revoke !== null) await revokeInstallation(row.accountId, row.installationId, verdict.revoke);
    throw new HttpError(verdict.status, verdict.message, verdict.code);
  }

  const appVersion = input.appVersion ?? row.appVersion;
  if (row.appClientId !== null) {
    const client = await appClientById(row.appClientId);
    if (client !== null && versionBelow(appVersion, client.minVersion)) throw appOutdated(client.minVersion ?? '');
  }

  /*
    The old row is locked, retired and replaced in one transaction. Of two refreshes racing with one
    token, the second waits on the lock until the first has committed its new pair, then finds the
    row rotated and reports reuse — which ends the new pair too. Without the lock the loser could
    revoke the installation in the gap before the winner's pair existed, and that pair would survive.
  */
  const issued = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ rotatedAt: Date | null; revokedAt: Date | null }>>`
      SELECT rotatedAt, revokedAt FROM app_tokens WHERE id = ${row.id} FOR UPDATE`;
    const current = locked[0];
    if (current === undefined || current.rotatedAt !== null || current.revokedAt !== null) return null;

    await tx.appToken.update({
      where: { id: row.id },
      data: { rotatedAt: new Date(), revokedAt: new Date(), revokeReason: 'rotated' },
    });
    return issuePair(
      {
        accountId: row.accountId,
        appClientId: row.appClientId,
        installationId: row.installationId,
        deviceName: row.deviceName,
        platform: row.platform,
        appVersion,
        passwordHash: row.account.passwordHash,
        ipAddress: input.ipAddress,
      },
      settings,
      tx,
    );
  });
  if (issued === null) {
    await reportReuse(row.accountId, row.installationId, row.account.staff.fullName, input.ipAddress);
    throw refreshReused();
  }
  return issued;
}

async function reportReuse(
  accountId: number,
  installationId: string,
  label: string,
  ipAddress: string | null,
): Promise<void> {
  const revoked = await revokeInstallation(accountId, installationId, 'refresh_reuse');
  await recordActivity({
    action: 'mobile.refresh_reused',
    category: 'auth',
    level: 'error',
    source: 'app',
    accountId,
    actorLabel: label,
    detail: `Token segar semula diguna semula${ipAddress === null ? '' : ` dari ${ipAddress}`}; ${String(revoked)} token dibatalkan`,
  });
}

/** Ends the pair the app is holding, by its access or its refresh token. */
export async function logoutApp(identity: { accountId: number; installationId: string }): Promise<number> {
  return revokeInstallation(identity.accountId, identity.installationId, 'logout');
}

/** Finds the installation behind a refresh token, for a logout sent with an expired access token. */
export async function installationOfRefreshToken(
  refreshToken: string,
): Promise<{ accountId: number; installationId: string } | null> {
  if (!refreshToken.startsWith(REFRESH_PREFIX)) return null;
  const row = await db().appToken.findUnique({
    where: { refreshTokenHash: hashAppToken(refreshToken) },
    select: { accountId: true, installationId: true, revokedAt: true },
  });
  if (row === null || row.revokedAt !== null) return null;
  return { accountId: row.accountId, installationId: row.installationId };
}
