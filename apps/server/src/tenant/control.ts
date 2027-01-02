import { createHash, createHmac, randomBytes } from 'node:crypto';

import { LABELS, type LabelKey } from '@attendance/shared';
import { createPool, type Pool, type PoolConnection, type UpsertResult } from 'mariadb';

import { isLoopback } from '../db.js';
import { loadEnv, parseDatabaseUrl } from '../env.js';
import { HttpError } from '../http.js';
import { logger } from '../logger.js';
import { zoneOffsetMinutes } from '../time.js';
import { currentTenant, forgetTenantState, type Tenant, type TenantStatus } from './context.js';

/**
 * The central database: which tenants exist, who the administrators are, and which tenant an
 * email belongs to.
 *
 * It holds nothing from inside a tenant. A few small tables read with plain SQL, because a second
 * Prisma schema would mean a second generated client for the sake of a handful of statements.
 */
const TABLES = [
  `CREATE TABLE IF NOT EXISTS tenants (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    slug VARCHAR(48) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL UNIQUE,
    type VARCHAR(16) NOT NULL,
    registration_no VARCHAR(64) NULL,
    locale VARCHAR(8) NOT NULL,
    database_name VARCHAR(64) NULL UNIQUE,
    status VARCHAR(16) NOT NULL DEFAULT 'pending',
    ready TINYINT(1) NOT NULL DEFAULT 0,
    owner_name VARCHAR(160) NOT NULL,
    owner_email VARCHAR(190) NOT NULL,
    created_at DATETIME NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS administrators (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(190) NOT NULL UNIQUE,
    name VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    totp_secret_encrypted TEXT NULL,
    active TINYINT(1) NOT NULL DEFAULT 1,
    failed_login_count INT NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    last_login_at DATETIME NULL,
    created_at DATETIME NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS tenant_emails (
    email VARCHAR(190) NOT NULL PRIMARY KEY,
    tenant_id INT UNSIGNED NOT NULL,
    KEY tenant_emails_tenant (tenant_id)
  )`,
  `CREATE TABLE IF NOT EXISTS access_visits (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    administrator_id INT UNSIGNED NOT NULL,
    administrator_name VARCHAR(160) NOT NULL,
    tenant_id INT UNSIGNED NOT NULL,
    entered_at DATETIME NOT NULL,
    last_seen_at DATETIME NOT NULL,
    left_at DATETIME NULL,
    changes INT UNSIGNED NOT NULL DEFAULT 0,
    ip_address VARCHAR(64) NULL,
    KEY access_visits_tenant (tenant_id, entered_at),
    KEY access_visits_entered (entered_at)
  )`,
  `CREATE TABLE IF NOT EXISTS administrator_sessions (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    administrator_id INT UNSIGNED NOT NULL,
    visit_id INT UNSIGNED NULL,
    expires_at DATETIME NOT NULL,
    created_at DATETIME NOT NULL,
    KEY administrator_sessions_visit (visit_id)
  )`,
  `CREATE TABLE IF NOT EXISTS tenant_invitations (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    tenant_id INT UNSIGNED NOT NULL,
    email VARCHAR(190) NOT NULL,
    expires_at DATETIME NOT NULL,
    KEY tenant_invitations_tenant (tenant_id)
  )`,
  `CREATE TABLE IF NOT EXISTS tenant_letters (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    tenant_id INT UNSIGNED NOT NULL,
    kind VARCHAR(16) NOT NULL,
    reference_no VARCHAR(120) NULL,
    letter_date CHAR(10) NULL,
    stored_name VARCHAR(64) NOT NULL,
    mime VARCHAR(64) NOT NULL,
    bytes INT UNSIGNED NOT NULL,
    added_by VARCHAR(160) NOT NULL,
    added_at DATETIME NOT NULL,
    KEY tenant_letters_tenant (tenant_id)
  )`,
  `CREATE TABLE IF NOT EXISTS administrator_invitations (
    token_hash CHAR(64) NOT NULL PRIMARY KEY,
    administrator_id INT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    KEY administrator_invitations_administrator (administrator_id)
  )`,
  `CREATE TABLE IF NOT EXISTS administrator_actions (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    administrator_id INT UNSIGNED NOT NULL,
    administrator_name VARCHAR(160) NOT NULL,
    action VARCHAR(40) NOT NULL,
    subject VARCHAR(190) NULL,
    at DATETIME NOT NULL,
    ip_address VARCHAR(64) NULL,
    KEY administrator_actions_at (at)
  )`,
  `CREATE TABLE IF NOT EXISTS control_settings (
    name VARCHAR(40) NOT NULL PRIMARY KEY,
    value TEXT NOT NULL
  )`,
];

/** Columns added since the tables above were first made. Dates are kept as `YYYY-MM-DD`. */
const ADDED_COLUMNS = [
  ['tenants', 'starts_on', 'CHAR(10) NULL'],
  ['tenants', 'ends_on', 'CHAR(10) NULL'],
] as const;

async function addColumns(): Promise<void> {
  const present = await controlPool().query<Array<{ t: string; c: string }>>(
    'SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = DATABASE()',
  );
  for (const [table, column, definition] of ADDED_COLUMNS) {
    if (present.some((row) => row.t === table && row.c === column)) continue;
    await controlPool()
      .query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
      .catch((error: unknown) => {
        // Another process starting at the same moment added it first.
        if ((error as { errno?: number }).errno !== 1060) throw error;
      });
  }
}

let pool: Pool | null = null;
let prepared: Promise<void> | null = null;

function controlUrl(): string {
  const url = loadEnv().CONTROL_DATABASE_URL;
  if (url === undefined) throw new Error('CONTROL_DATABASE_URL is not set');
  return url;
}

export function controlPool(): Pool {
  if (pool !== null) return pool;
  const connection = parseDatabaseUrl(controlUrl());
  pool = createPool({
    ...connection,
    connectionLimit: 5,
    minimumIdle: 1,
    idleTimeout: 60,
    allowPublicKeyRetrieval: isLoopback(connection.host),
    timezone: 'Z',
    insertIdAsNumber: true,
    bigIntAsNumber: true,
    decimalAsNumber: true,
    charset: 'utf8mb4',
  });
  return pool;
}

/** Creates the central tables where they are missing. Safe to run at every start. */
export function prepareControl(): Promise<void> {
  prepared ??= (async () => {
    for (const table of TABLES) {
      await controlPool().query(`${table} ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    }
    await addColumns();
  })().catch((error: unknown) => {
    prepared = null;
    throw error;
  });
  return prepared;
}

export async function closeControl(): Promise<void> {
  const open = pool;
  pool = null;
  prepared = null;
  await open?.end();
}

export async function controlRows<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  await prepareControl();
  return controlPool().query<T[]>(sql, values);
}

export async function controlRun(sql: string, values: unknown[] = []): Promise<UpsertResult> {
  await prepareControl();
  return controlPool().query<UpsertResult>(sql, values);
}

export async function controlTransaction<T>(work: (connection: PoolConnection) => Promise<T>): Promise<T> {
  await prepareControl();
  const connection = await controlPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback().catch(() => undefined);
    throw error;
  } finally {
    await connection.release();
  }
}

export function isDuplicate(error: unknown): boolean {
  return (error as { errno?: number } | null)?.errno === 1062;
}

// ---------------------------------------------------------------------------
// Tenants
// ---------------------------------------------------------------------------

export const TENANT_TYPES = ['company', 'ngo', 'ministry', 'agency'] as const;
export type TenantType = (typeof TENANT_TYPES)[number];

export interface TenantRecord extends Tenant {
  type: TenantType;
  registrationNo: string | null;
  locale: string;
  ownerName: string;
  ownerEmail: string;
  createdAt: Date;
  /** First and last day the tenant may be used, both included. Null is no limit on that side. */
  startsOn: string | null;
  endsOn: string | null;
}

interface TenantRow {
  id: number;
  slug: string;
  name: string;
  type: TenantType;
  registration_no: string | null;
  locale: string;
  database_name: string;
  status: TenantStatus;
  owner_name: string;
  owner_email: string;
  created_at: Date;
  starts_on: string | null;
  ends_on: string | null;
}

/** Read on every request, so held briefly. A suspension made on this process applies at once. */
const CACHE_MS = 5_000;
let cache: { at: number; rows: TenantRecord[] } | null = null;

/** Every tenant whose database is complete. One still being created is not here yet. */
export async function listTenants(): Promise<TenantRecord[]> {
  if (cache !== null && Date.now() - cache.at < CACHE_MS) return cache.rows;
  const rows = await controlRows<TenantRow>('SELECT * FROM tenants WHERE ready = 1 ORDER BY name');
  const value = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    type: row.type,
    registrationNo: row.registration_no,
    locale: row.locale,
    databaseName: row.database_name,
    status: row.status,
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    createdAt: row.created_at,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
  }));
  cache = { at: Date.now(), rows: value };
  return value;
}

export function invalidateTenants(): void {
  cache = null;
  located.clear();
}

export async function findTenant(id: number): Promise<TenantRecord | null> {
  return (await listTenants()).find((tenant) => tenant.id === id) ?? null;
}

export async function tenantOrFail(id: number): Promise<TenantRecord> {
  const tenant = await findTenant(id);
  if (tenant === null) {
    throw new HttpError(404, LABELS['error.tenant.missing'], 'not_found', 'error.tenant.missing');
  }
  return tenant;
}

/** Today where the organisations are, as `YYYY-MM-DD`. */
export function today(): string {
  return new Date(Date.now() + zoneOffsetMinutes(new Date(), loadEnv().ORG_TIMEZONE) * 60_000).toISOString().slice(0, 10);
}

/**
 * Why nobody may sign in to this tenant at the moment, or null if they may.
 *
 * Worked out from the dates on every request rather than stored, so a period starts and ends at
 * midnight with no job that has to run, and a new end date applies at once.
 */
export function closedBecause(tenant: TenantRecord): 'suspended' | 'scheduled' | 'expired' | null {
  if (tenant.status === 'suspended') return 'suspended';
  const day = today();
  if (tenant.endsOn !== null && day > tenant.endsOn) return 'expired';
  if (tenant.startsOn !== null && day < tenant.startsOn) return 'scheduled';
  return null;
}

/** An error the administrator's screens show in the reader's own language. */
export function refusal(
  status: number,
  key: LabelKey,
  code: string,
  params?: Record<string, string>,
): HttpError {
  const text = Object.entries(params ?? {}).reduce<string>(
    (sentence, [slot, value]) => sentence.replaceAll(`{${slot}}`, value),
    LABELS[key],
  );
  return new HttpError(status, text, code, key, params);
}

export async function setTenantStatus(id: number, status: TenantStatus): Promise<void> {
  await controlRun('UPDATE tenants SET status = ? WHERE id = ?', [status, id]);
  invalidateTenants();
  forgetTenantState(id);
}

// ---------------------------------------------------------------------------
// Emails
// ---------------------------------------------------------------------------

export const emailUsed = (): HttpError =>
  new HttpError(409, LABELS['error.tenant.email'], 'email_used', 'error.tenant.email');

export async function tenantForEmail(email: string): Promise<TenantRecord | null> {
  const [row] = await controlRows<{ tenant_id: number }>(
    'SELECT tenant_id FROM tenant_emails WHERE email = ?',
    [email.trim().toLowerCase()],
  );
  return row === undefined ? null : findTenant(row.tenant_id);
}

/**
 * Claims an email for a tenant, or refuses.
 *
 * One sign-in page serves everybody and the email alone says which tenant, so an address belongs
 * to one tenant only. The refusal does not say where it is used: that would tell one organisation
 * who works for another.
 */
export async function reserveEmail(tenantId: number, email: string): Promise<void> {
  const address = email.trim().toLowerCase();
  const [administrator] = await controlRows('SELECT id FROM administrators WHERE email = ?', [address]);
  if (administrator !== undefined) throw emailUsed();
  try {
    await controlRun('INSERT INTO tenant_emails (email, tenant_id) VALUES (?, ?)', [address, tenantId]);
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    const [owner] = await controlRows<{ tenant_id: number }>(
      'SELECT tenant_id FROM tenant_emails WHERE email = ?',
      [address],
    );
    if (owner?.tenant_id !== tenantId) throw emailUsed();
  }
}

export async function releaseEmail(tenantId: number, email: string): Promise<void> {
  await controlRun('DELETE FROM tenant_emails WHERE email = ? AND tenant_id = ?', [
    email.trim().toLowerCase(),
    tenantId,
  ]);
}

// ---------------------------------------------------------------------------
// Finding the tenant behind a credential
// ---------------------------------------------------------------------------

/** Where each kind of credential that arrives without a session is stored. Never user input. */
const PLACES = {
  apiToken: ['api_tokens', 'tokenHash'],
  appAccess: ['app_tokens', 'accessTokenHash'],
  appRefresh: ['app_tokens', 'refreshTokenHash'],
  agentSecret: ['device_agents', 'secretHash'],
  agentEnrol: ['device_agents', 'enrolTokenHash'],
  offerLink: ['offer_letters', 'tokenHash'],
  appClient: ['app_clients', 'clientId'],
  terminalSerial: ['devices', 'serialNumber'],
} as const;

export type CredentialKind = keyof typeof PLACES;

const LOCATE_MS = 60_000;
const LOCATED_MAX = 20_000;
const located = new Map<string, { at: number; tenantId: number }>();

/**
 * The one tenant whose database holds this value.
 *
 * Asked of every tenant in a single statement rather than kept in a central index, so there is no
 * second copy to fall out of step when a token is revoked or a terminal is moved. Hits are held
 * for a minute; what the tenant's own code then does with the value is unchanged, so a revoked
 * token is still refused at once.
 *
 * A value found in two tenants belongs to neither: a terminal registered twice would otherwise
 * send one organisation's scans to whichever came first.
 */
export async function locate(kind: CredentialKind, value: string): Promise<TenantRecord | null> {
  const key = `${kind}:${value}`;
  const held = located.get(key);
  if (held !== undefined && Date.now() - held.at < LOCATE_MS) return findTenant(held.tenantId);

  const tenants = await listTenants();
  if (tenants.length === 0) return null;
  const [table, column] = PLACES[kind];
  const active = kind === 'terminalSerial' ? ' AND active = 1' : '';
  const sql = tenants
    .map(
      (tenant) =>
        `(SELECT ${String(tenant.id)} AS id FROM ${quoteName(tenant.databaseName)}.${table} WHERE ${column} = ?${active} LIMIT 1)`,
    )
    .join(' UNION ALL ');
  const rows = await controlRows<{ id: number }>(sql, tenants.map(() => value));

  if (rows.length > 1) {
    logger().error({ kind, tenants: rows.map((row) => row.id) }, 'Credential found in more than one tenant; refused');
    return null;
  }
  const [row] = rows;
  if (row === undefined) return null;
  if (located.size >= LOCATED_MAX) located.clear();
  located.set(key, { at: Date.now(), tenantId: row.id });
  return findTenant(row.id);
}

/** Whether another tenant has an active terminal with this serial. Always no on a single installation. */
export async function serialUsedElsewhere(serialNumber: string): Promise<boolean> {
  const own = currentTenant();
  if (own === null) return false;
  const others = (await listTenants()).filter((tenant) => tenant.id !== own.id);
  if (others.length === 0) return false;
  const rows = await controlRows(
    others
      .map((tenant) => `(SELECT 1 FROM ${quoteName(tenant.databaseName)}.devices WHERE serialNumber = ? AND active = 1 LIMIT 1)`)
      .join(' UNION ALL '),
    others.map(() => serialNumber),
  );
  return rows.length > 0;
}

export function quoteName(name: string): string {
  if (!/^[A-Za-z0-9_$-]{1,64}$/.test(name)) throw new Error(`Refusing database name ${JSON.stringify(name)}`);
  return `\`${name}\``;
}

/** SHA-256, as for sessions: the values are random, so a slow hash would buy nothing. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function newToken(): string {
  return randomBytes(32).toString('base64url');
}

// ---------------------------------------------------------------------------
// Push credentials of Hikvision terminals
// ---------------------------------------------------------------------------

/**
 * The sign-in a tenant's terminals post their scans with.
 *
 * One pair for the whole server would let any tenant that reads it off its own terminal post
 * scans as another's. The username names the tenant, so the request is placed before its body is
 * read, and the password is derived rather than stored: sixteen characters, the firmware's limit.
 */
export function ingestCredentials(tenant: Pick<Tenant, 'id' | 'databaseName'>): {
  username: string;
  password: string;
} {
  const env = loadEnv();
  if (isOriginal(tenant.databaseName)) {
    return { username: env.INGEST_USERNAME, password: env.INGEST_PASSWORD };
  }
  return {
    username: `${env.INGEST_USERNAME}-t${String(tenant.id)}`,
    password: createHmac('sha256', Buffer.from(env.ENCRYPTION_KEY, 'hex'))
      .update(`ingest:${String(tenant.id)}`)
      .digest('base64url')
      .replace(/[-_]/g, 'x')
      .slice(0, 16),
  };
}

/** The tenant a push says it is from. The password still has to be that tenant's. */
export async function tenantOfDigest(header: string | undefined): Promise<TenantRecord | null> {
  const username = /\busername="([^"]*)"/i.exec(header ?? '')?.[1];
  if (username === undefined) return null;
  if (username === loadEnv().INGEST_USERNAME) {
    return (await listTenants()).find((tenant) => isOriginal(tenant.databaseName)) ?? null;
  }
  const id = /-t(\d{1,9})$/.exec(username)?.[1];
  return id === undefined ? null : findTenant(Number(id));
}

/**
 * Whether this is the organisation the installation served before there were tenants: the one in
 * `DATABASE_URL`. Its terminals were given the server's own credentials, and go on using them.
 */
export function isOriginal(databaseName: string): boolean {
  return parseDatabaseUrl(loadEnv().DATABASE_URL).database === databaseName;
}
