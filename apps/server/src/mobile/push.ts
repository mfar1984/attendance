import { createHash, createSign } from 'node:crypto';
import { connect } from 'node:http2';

import { z } from 'zod';

import { decryptSecret, encryptSecret } from '../crypto.js';
import { db } from '../db.js';
import { HttpError } from '../http.js';
import { logger } from '../logger.js';
import { mobileSettings } from './settings.js';
import { perTenant } from '../tenant/context.js';

/**
 * Push notifications to the phone app: the foundation, switched off.
 *
 * Three providers, because the app runs on three kinds of phone: Firebase Cloud Messaging (Android
 * with Google services), Apple Push Notification service (iPhone), and Huawei Push Kit (Huawei
 * phones without Google services). Each is off and holds no credentials until an administrator
 * enters them; the app setting `pushEnabled` is off as well. Nothing is sent unless all three of
 * app, push and provider are on.
 *
 * ## What a push says
 *
 * Almost nothing. A push is shown on a locked screen and passes through Google's, Apple's or
 * Huawei's servers, so it never carries a name, an amount, a salary figure or a reason: only that
 * there is something to look at, and the trigger key so the app can open the right screen. The
 * details are fetched by the app over its own authenticated connection.
 *
 * ## Who receives it
 *
 * Only the person the event is about (`recipientStaffId`), only on the installation their account
 * is bound to, and only while the account is active. A token the provider says is no longer valid
 * is deleted at once.
 *
 * ## Protocols, from each provider's own documentation
 *
 * - FCM HTTP v1: `POST https://fcm.googleapis.com/v1/projects/{projectId}/messages:send` with an
 *   OAuth 2.0 token from a service account (RS256 JWT to `https://oauth2.googleapis.com/token`,
 *   scope `https://www.googleapis.com/auth/firebase.messaging`). `UNREGISTERED` means the token is
 *   gone.
 * - APNs: HTTP/2 `POST /3/device/{token}` to `api.push.apple.com` (or `api.sandbox.push.apple.com`),
 *   with a provider token (ES256 JWT, `iss` team id, `kid` key id), `apns-topic` the bundle id and
 *   `apns-push-type: alert`. 410, `BadDeviceToken` and `DeviceTokenNotForTopic` mean the token is
 *   gone.
 * - Huawei Push Kit: client-credentials token from `https://oauth-login.cloud.huawei.com/oauth2/v3/token`,
 *   then `POST https://push-api.cloud.huawei.com/v1/{appId}/messages:send`. Result `80000000` is
 *   success, `80300007` an invalid token, and `80100000` lists the illegal tokens.
 */

export const PUSH_PROVIDERS = ['fcm', 'apns', 'hms'] as const;
export type PushProviderKey = (typeof PUSH_PROVIDERS)[number];

// ---------------------------------------------------------------------------
// Provider settings
// ---------------------------------------------------------------------------

/** Field lists: which are secrets (never returned, kept when left empty) and which are not. */
export const PROVIDER_FIELDS: Record<PushProviderKey, { plain: string[]; secret: string[] }> = {
  fcm: { plain: ['projectId', 'clientEmail'], secret: ['privateKey'] },
  apns: { plain: ['teamId', 'keyId', 'bundleId', 'sandbox'], secret: ['privateKey'] },
  hms: { plain: ['appId'], secret: ['clientSecret'] },
};

const pem = z
  .string()
  .trim()
  .max(8_000)
  .regex(/^-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+-----END [A-Z ]*PRIVATE KEY-----$/, 'Kunci peribadi mesti dalam format PEM');

/**
 * A pasted private key, put back into the shape OpenSSL reads: a one-line password field drops the
 * line breaks, and a key copied out of a Firebase service-account JSON file carries them as `\n`.
 */
export function normalisePem(value: string): string {
  const text = value.replace(/\\n/g, '\n').trim();
  const match = /^(-----BEGIN [A-Z ]*PRIVATE KEY-----)([\s\S]+?)(-----END [A-Z ]*PRIVATE KEY-----)$/.exec(text);
  if (match === null) return text;
  const body = match[2]!.replace(/\s+/g, '');
  return `${match[1]!}\n${body.match(/.{1,64}/g)?.join('\n') ?? ''}\n${match[3]!}`;
}

const COMPLETE = {
  fcm: z.object({
    projectId: z.string().trim().regex(/^[a-z0-9-]{4,64}$/, 'projectId Firebase tidak sah'),
    clientEmail: z.email().max(190),
    privateKey: pem,
  }),
  apns: z.object({
    teamId: z.string().trim().regex(/^[A-Z0-9]{10}$/, 'Team ID Apple ialah 10 aksara'),
    keyId: z.string().trim().regex(/^[A-Z0-9]{10}$/, 'Key ID Apple ialah 10 aksara'),
    bundleId: z.string().trim().regex(/^[A-Za-z0-9.-]{3,155}$/, 'Bundle ID tidak sah'),
    sandbox: z.boolean(),
    privateKey: pem,
  }),
  hms: z.object({
    appId: z.string().trim().regex(/^[0-9]{4,32}$/, 'App ID Huawei ialah nombor'),
    clientSecret: z.string().trim().min(8).max(256),
  }),
} as const;

export type FcmConfig = z.infer<typeof COMPLETE.fcm>;
export type ApnsConfig = z.infer<typeof COMPLETE.apns>;
export type HmsConfig = z.infer<typeof COMPLETE.hms>;

interface ProviderRow {
  provider: PushProviderKey;
  enabled: boolean;
  config: Record<string, unknown>;
}

async function readProvider(provider: PushProviderKey): Promise<ProviderRow> {
  const row = await db().pushProvider.findUnique({ where: { provider } });
  let config: Record<string, unknown> = {};
  if (row?.configEncrypted) {
    try {
      config = JSON.parse(decryptSecret(row.configEncrypted)) as Record<string, unknown>;
    } catch (error) {
      logger().error({ err: error, provider }, 'Push provider settings could not be read');
    }
  }
  return { provider, enabled: row?.enabled ?? false, config };
}

/** For the settings screen: which fields are filled, never what the secrets are. */
export async function describeProviders(): Promise<
  Array<{ provider: PushProviderKey; enabled: boolean; complete: boolean; values: Record<string, unknown>; secretsSet: Record<string, boolean> }>
> {
  const out = [];
  for (const provider of PUSH_PROVIDERS) {
    const row = await readProvider(provider);
    const fields = PROVIDER_FIELDS[provider];
    out.push({
      provider,
      enabled: row.enabled,
      complete: COMPLETE[provider].safeParse(row.config).success,
      values: Object.fromEntries(fields.plain.map((key) => [key, row.config[key] ?? null])),
      secretsSet: Object.fromEntries(fields.secret.map((key) => [key, typeof row.config[key] === 'string' && row.config[key] !== ''])),
    });
  }
  return out;
}

/**
 * Saves a provider. A secret left out or empty keeps the stored one; a provider can only be switched
 * on with every field filled. Returns the names of the fields that changed, for the audit log.
 */
export async function saveProvider(
  provider: PushProviderKey,
  change: { enabled?: boolean; values?: Record<string, unknown> },
  accountId: number,
): Promise<{ changed: string[]; enabled: boolean }> {
  const current = await readProvider(provider);
  const fields = PROVIDER_FIELDS[provider];
  const next: Record<string, unknown> = { ...current.config };
  const changed: string[] = [];
  for (const [key, value] of Object.entries(change.values ?? {})) {
    if (!fields.plain.includes(key) && !fields.secret.includes(key)) {
      throw new HttpError(400, `Medan "${key}" tidak dikenali untuk ${provider}`, 'bad_field');
    }
    if (fields.secret.includes(key) && (value === '' || value === null || value === undefined)) continue;
    const clean = key === 'privateKey' && typeof value === 'string' ? normalisePem(value) : typeof value === 'string' ? value.trim() : value;
    if (JSON.stringify(next[key]) !== JSON.stringify(clean)) changed.push(key);
    next[key] = clean;
  }
  const enabled = change.enabled ?? current.enabled;
  if (enabled) {
    const parsed = COMPLETE[provider].safeParse(next);
    if (!parsed.success) {
      throw new HttpError(400, `Tetapan ${provider} belum lengkap: ${parsed.error.issues[0]?.message ?? 'medan tiada'}`, 'provider_incomplete');
    }
  }
  if (enabled !== current.enabled) changed.push('enabled');

  await db().pushProvider.upsert({
    where: { provider },
    create: { provider, enabled, configEncrypted: encryptSecret(JSON.stringify(next)), updatedBy: accountId },
    update: { enabled, configEncrypted: encryptSecret(JSON.stringify(next)), updatedBy: accountId },
  });
  forgetAccessTokens(provider);
  return { changed, enabled };
}

// ---------------------------------------------------------------------------
// Transport: replaced by a recorder in tests, so nothing leaves the machine there.
// ---------------------------------------------------------------------------

export interface PushRequest {
  url: string;
  method: 'POST';
  headers: Record<string, string>;
  body: string;
  /** APNs accepts HTTP/2 only. */
  http2: boolean;
}
export interface PushResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}
export type PushTransport = (request: PushRequest) => Promise<PushResponse>;

const TIMEOUT_MS = 10_000;

const defaultTransport: PushTransport = async (request) => {
  if (request.http2) return http2Request(request);
  const response = await fetch(request.url, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: response.status, headers: Object.fromEntries(response.headers.entries()), body: await response.text() };
};

function http2Request(request: PushRequest): Promise<PushResponse> {
  const url = new URL(request.url);
  return new Promise((resolve, reject) => {
    const session = connect(url.origin);
    const timer = setTimeout(() => {
      session.destroy(new Error('Push request timed out'));
    }, TIMEOUT_MS);
    session.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    const stream = session.request({ ':method': request.method, ':path': url.pathname, ...request.headers });
    let status = 0;
    const headers: Record<string, string> = {};
    const chunks: Buffer[] = [];
    stream.on('response', (incoming) => {
      status = Number(incoming[':status'] ?? 0);
      for (const [key, value] of Object.entries(incoming)) {
        if (!key.startsWith(':') && value !== undefined) headers[key] = String(value);
      }
    });
    stream.on('data', (chunk: Buffer) => chunks.push(chunk));
    stream.on('end', () => {
      clearTimeout(timer);
      session.close();
      resolve({ status, headers, body: Buffer.concat(chunks).toString('utf8') });
    });
    stream.on('error', (error) => {
      clearTimeout(timer);
      session.destroy();
      reject(error);
    });
    stream.end(request.body);
  });
}

let transport: PushTransport = defaultTransport;

/** Tests only: route every provider request to a recorder. Returns the previous transport. */
export function setPushTransport(next: PushTransport | null): PushTransport {
  const previous = transport;
  transport = next ?? defaultTransport;
  return previous;
}

// ---------------------------------------------------------------------------
// Signing and provider access tokens
// ---------------------------------------------------------------------------

const base64url = (input: Buffer | string): string => Buffer.from(input).toString('base64url');

/** A compact JWS. ES256 signatures are the raw r||s pair (IEEE P1363), as JOSE requires. */
export function signJwt(header: Record<string, unknown>, claims: Record<string, unknown>, privateKey: string): string {
  const input = `${base64url(JSON.stringify(header))}.${base64url(JSON.stringify(claims))}`;
  const signer = createSign('SHA256');
  signer.update(input);
  const signature =
    header.alg === 'ES256'
      ? signer.sign({ key: privateKey, dsaEncoding: 'ieee-p1363' })
      : signer.sign(privateKey);
  return `${input}.${base64url(signature)}`;
}

const accessTokens = perTenant(() => new Map<PushProviderKey, { token: string; expiresAt: number }>());

function forgetAccessTokens(provider?: PushProviderKey): void {
  if (provider === undefined) accessTokens.clear();
  else accessTokens.delete(provider);
}

/** Tests only. */
export function resetPushState(): void {
  forgetAccessTokens();
}

class ProviderFailure extends Error {
  constructor(
    message: string,
    readonly invalidToken: boolean,
  ) {
    super(message);
  }
}

async function oauthToken(provider: 'fcm' | 'hms', fetchToken: () => Promise<PushResponse>): Promise<string> {
  const cached = accessTokens.get(provider);
  if (cached !== undefined && cached.expiresAt > Date.now()) return cached.token;
  const response = await fetchToken();
  let parsed: { access_token?: unknown; expires_in?: unknown } = {};
  try {
    parsed = JSON.parse(response.body) as typeof parsed;
  } catch {
    // Handled below.
  }
  if (response.status !== 200 || typeof parsed.access_token !== 'string') {
    throw new ProviderFailure(`${provider}: token akses ditolak (HTTP ${String(response.status)})`, false);
  }
  const lifetime = typeof parsed.expires_in === 'number' ? parsed.expires_in : 3600;
  // Renewed a minute early, so a token never expires between being read and being used.
  accessTokens.set(provider, { token: parsed.access_token, expiresAt: Date.now() + Math.max(60, lifetime - 60) * 1000 });
  return parsed.access_token;
}

// ---------------------------------------------------------------------------
// Adapters
// ---------------------------------------------------------------------------

export interface PushMessage {
  title: string;
  body: string;
  /** String values only: every provider carries data as strings. */
  data: Record<string, string>;
}

export const FCM_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
export const HMS_TOKEN_URL = 'https://oauth-login.cloud.huawei.com/oauth2/v3/token';

async function sendFcm(config: FcmConfig, token: string, message: PushMessage): Promise<void> {
  const access = await oauthToken('fcm', () => {
    const now = Math.floor(Date.now() / 1000);
    const assertion = signJwt(
      { alg: 'RS256', typ: 'JWT' },
      { iss: config.clientEmail, scope: FCM_SCOPE, aud: FCM_TOKEN_URL, iat: now, exp: now + 3600 },
      config.privateKey,
    );
    return transport({
      url: FCM_TOKEN_URL,
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
      http2: false,
    });
  });
  const response = await transport({
    url: `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`,
    method: 'POST',
    headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ message: { token, notification: { title: message.title, body: message.body }, data: message.data } }),
    http2: false,
  });
  if (response.status === 200) return;
  if (response.status === 401) forgetAccessTokens('fcm');
  const unregistered = /"errorCode"\s*:\s*"UNREGISTERED"/.test(response.body) || (response.status === 404 && response.body.includes('UNREGISTERED'));
  throw new ProviderFailure(`fcm: HTTP ${String(response.status)}${unregistered ? ' UNREGISTERED' : ''}`, unregistered);
}

const memory = perTenant(() => ({
  apnsJwt: null as { key: string; token: string; at: number } | null,
}));

async function sendApns(config: ApnsConfig, token: string, message: PushMessage): Promise<void> {
  // Apple refuses a provider token older than an hour and too many new ones: reuse for 50 minutes.
  const cacheKey = `${config.teamId}:${config.keyId}`;
  if (memory.apnsJwt === null || memory.apnsJwt.key !== cacheKey || Date.now() - memory.apnsJwt.at > 50 * 60_000) {
    memory.apnsJwt = {
      key: cacheKey,
      at: Date.now(),
      token: signJwt({ alg: 'ES256', kid: config.keyId }, { iss: config.teamId, iat: Math.floor(Date.now() / 1000) }, config.privateKey),
    };
  }
  const host = config.sandbox ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com';
  const response = await transport({
    url: `${host}/3/device/${encodeURIComponent(token)}`,
    method: 'POST',
    headers: {
      authorization: `bearer ${memory.apnsJwt.token}`,
      'apns-topic': config.bundleId,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ aps: { alert: { title: message.title, body: message.body } }, ...message.data }),
    http2: true,
  });
  if (response.status === 200) return;
  let reason = '';
  try {
    reason = String((JSON.parse(response.body) as { reason?: unknown }).reason ?? '');
  } catch {
    // An empty or unreadable body has no reason to report.
  }
  if (response.status === 403 && reason === 'ExpiredProviderToken') memory.apnsJwt = null;
  const gone = response.status === 410 || reason === 'BadDeviceToken' || reason === 'DeviceTokenNotForTopic';
  throw new ProviderFailure(`apns: HTTP ${String(response.status)} ${reason}`.trim(), gone);
}

async function sendHms(config: HmsConfig, token: string, message: PushMessage): Promise<void> {
  const access = await oauthToken('hms', () =>
    transport({
      url: HMS_TOKEN_URL,
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: config.appId, client_secret: config.clientSecret }).toString(),
      http2: false,
    }),
  );
  const response = await transport({
    url: `https://push-api.cloud.huawei.com/v1/${encodeURIComponent(config.appId)}/messages:send`,
    method: 'POST',
    headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      validate_only: false,
      message: {
        notification: { title: message.title, body: message.body },
        data: JSON.stringify(message.data),
        // Type 3 opens the app itself, which then asks the server for the details.
        android: { notification: { title: message.title, body: message.body, click_action: { type: 3 } } },
        token: [token],
      },
    }),
    http2: false,
  });
  let result: { code?: unknown; msg?: unknown } = {};
  try {
    result = JSON.parse(response.body) as typeof result;
  } catch {
    // Reported below with the HTTP status.
  }
  const code = String(result.code ?? '');
  if (response.status === 200 && code === '80000000') return;
  if (code === '80200003' || code === '80200001') forgetAccessTokens('hms');
  let illegal = code === '80300007';
  if (code === '80100000' && typeof result.msg === 'string') {
    try {
      const detail = JSON.parse(result.msg) as { illegal_tokens?: unknown };
      illegal = Array.isArray(detail.illegal_tokens) && detail.illegal_tokens.includes(token);
    } catch {
      illegal = false;
    }
    if (!illegal) return;
  }
  throw new ProviderFailure(`hms: HTTP ${String(response.status)} ${code}`.trim(), illegal);
}

// ---------------------------------------------------------------------------
// Device tokens from the app
// ---------------------------------------------------------------------------

export function pushTokenHash(provider: PushProviderKey, token: string): string {
  return createHash('sha256').update(`${provider}:${token}`).digest('hex');
}

/** One token per bound installation; a token seen on another account moves to this one. */
export async function registerPushToken(input: {
  accountId: number;
  installationId: string;
  provider: PushProviderKey;
  token: string;
}): Promise<void> {
  const tokenHash = pushTokenHash(input.provider, input.token);
  await db().$transaction(async (tx) => {
    await tx.pushDevice.deleteMany({
      where: { tokenHash, NOT: { accountId: input.accountId, installationId: input.installationId } },
    });
    await tx.pushDevice.upsert({
      where: { accountId_installationId: { accountId: input.accountId, installationId: input.installationId } },
      create: {
        accountId: input.accountId,
        installationId: input.installationId,
        provider: input.provider,
        tokenEncrypted: encryptSecret(input.token),
        tokenHash,
      },
      update: { provider: input.provider, tokenEncrypted: encryptSecret(input.token), tokenHash, lastError: null },
    });
  });
}

export async function forgetPushToken(accountId: number, installationId: string): Promise<number> {
  const removed = await db().pushDevice.deleteMany({ where: { accountId, installationId } });
  return removed.count;
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

/**
 * What the phone shows. Deliberately the same few words for every decision: "approved" or
 * "rejected" on a locked screen is already a personal detail.
 */
const TEXTS: Record<string, string> = {
  'leave.approved': 'Ada kemas kini pada permohonan cuti anda.',
  'leave.rejected': 'Ada kemas kini pada permohonan cuti anda.',
  'claim.approved': 'Ada kemas kini pada tuntutan anda.',
  'claim.rejected': 'Ada kemas kini pada tuntutan anda.',
  'overtime.approved': 'Ada kemas kini pada permohonan lebih masa anda.',
  'overtime.rejected': 'Ada kemas kini pada permohonan lebih masa anda.',
  'expense.approved': 'Ada kemas kini pada tuntutan perbelanjaan anda.',
  'expense.rejected': 'Ada kemas kini pada tuntutan perbelanjaan anda.',
  'justification.decided': 'Ada kemas kini pada justifikasi kehadiran anda.',
};
const FALLBACK_TEXT = 'Ada makluman baharu untuk anda.';

export function pushMessageFor(trigger: string): PushMessage {
  return { title: 'Makluman HR', body: `${TEXTS[trigger] ?? FALLBACK_TEXT} Buka aplikasi untuk butiran.`, data: { trigger } };
}

export interface PushEvent {
  trigger: string;
  recipientStaffId?: number | null;
}

/**
 * Sends one event's push to the person it is about. Never throws: a push is a courtesy, and the
 * decision that raised it has already been saved.
 */
export async function dispatchPush(event: PushEvent): Promise<{ sent: number; removed: number; failed: number }> {
  const outcome = { sent: 0, removed: 0, failed: 0 };
  if (event.recipientStaffId == null) return outcome;
  try {
    const settings = await mobileSettings();
    if (!settings.enabled || !settings.pushEnabled) return outcome;

    const accounts = await db().userAccount.findMany({
      where: { staffId: event.recipientStaffId, status: 'active', boundDeviceId: { not: null } },
      select: { boundDeviceId: true, pushDevices: true },
    });
    const message = pushMessageFor(event.trigger);
    const providers = new Map<PushProviderKey, ProviderRow>();

    for (const account of accounts) {
      for (const device of account.pushDevices) {
        // Only the phone the account is bound to now: a token from a released phone stays silent.
        if (device.installationId !== account.boundDeviceId) continue;
        const provider = device.provider as PushProviderKey;
        if (!PUSH_PROVIDERS.includes(provider)) continue;
        if (!providers.has(provider)) providers.set(provider, await readProvider(provider));
        const row = providers.get(provider)!;
        const config = COMPLETE[provider].safeParse(row.config);
        if (!row.enabled || !config.success) continue;

        try {
          const token = decryptSecret(device.tokenEncrypted);
          if (provider === 'fcm') await sendFcm(config.data as FcmConfig, token, message);
          else if (provider === 'apns') await sendApns(config.data as ApnsConfig, token, message);
          else await sendHms(config.data as HmsConfig, token, message);
          await db().pushDevice.update({ where: { id: device.id }, data: { lastSentAt: new Date(), lastError: null } });
          outcome.sent += 1;
        } catch (error) {
          const failure = error instanceof ProviderFailure ? error : null;
          if (failure?.invalidToken) {
            await db().pushDevice.deleteMany({ where: { id: device.id } });
            outcome.removed += 1;
            logger().info({ provider, deviceId: device.id }, 'Push token no longer valid; removed');
          } else {
            const text = failure?.message ?? (error instanceof Error ? error.message : String(error));
            await db().pushDevice.updateMany({ where: { id: device.id }, data: { lastError: text.slice(0, 255) } });
            outcome.failed += 1;
            logger().warn({ provider, deviceId: device.id, error: text }, 'Push failed');
          }
        }
      }
    }
  } catch (error) {
    logger().error({ err: error, trigger: event.trigger }, 'Push dispatch crashed');
  }
  return outcome;
}
