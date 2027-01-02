import { mkdir, readdir, rename } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { LABELS, type StateCode } from '@attendance/shared';
import { createConnection, type Connection } from 'mariadb';
import type { PrismaClient } from '@prisma/client';

import { hashPassword } from '../auth/service.js';
import { db, isLoopback } from '../db.js';
import { loadEnv, parseDatabaseUrl } from '../env.js';
import { HttpError, notFound } from '../http.js';
import { logger } from '../logger.js';
import { FILE_PATTERN } from '../routes/backup.js';
import { ensureSource, syncLabels } from '../routes/translations.js';
import { gazettedHolidays } from '../schedule/gazette.js';
import { TWO_FACTOR_SETTING_KEY, assertPasswordAcceptable, securityPolicy } from '../security/policy.js';
import { installDefaultPattern, installLeaveTypes, installStartingData } from '../starting-data.js';
import { ensureSupportAccount } from './administrators.js';
import { englishLabels, migrations, schemaSql } from './assets.js';
import { backupPath, forgetTenantState, runInTenant, storagePath, type Tenant } from './context.js';
import {
  controlPool,
  controlRows,
  controlRun,
  controlTransaction,
  emailUsed,
  hashToken,
  invalidateTenants,
  isDuplicate,
  newToken,
  quoteName,
  refusal,
  tenantOrFail,
  type TenantRecord,
  type TenantType,
} from './control.js';
import { CENTRAL_FOLDER } from './letters.js';
import { sendMail } from './mail.js';

export interface NewTenant {
  name: string;
  type: TenantType;
  registrationNo: string | null;
  locale: 'ms' | 'en';
  ownerName: string;
  ownerEmail: string;
  leaveTypes: boolean;
  /** The state whose public holidays to start with. Null for none. */
  holidayState: StateCode | null;
  startsOn: string | null;
  endsOn: string | null;
}

/**
 * Creates a tenant: its row, its database, the rows every organisation starts with, and its owner.
 *
 * The row comes first and is marked ready last, so a tenant that is half made is never served. If
 * any step fails, everything this call created is removed and nothing else is touched.
 */
export async function createTenant(input: NewTenant): Promise<TenantRecord> {
  const email = input.ownerEmail.trim().toLowerCase();
  // Found out before a database is created rather than after.
  await schemaSql();
  await englishLabels();

  const id = await reserveTenant(input, email);
  const database = `${parseDatabaseUrl(loadEnv().CONTROL_DATABASE_URL ?? '').database}_t${String(id)}`;
  const tenant: Tenant = { id, slug: slugOf(id, input.name), name: input.name, status: 'pending', databaseName: database };
  let created = false;

  try {
    await controlRun('UPDATE tenants SET database_name = ?, slug = ? WHERE id = ?', [database, tenant.slug, id]);
    // No IF NOT EXISTS: a database already there is somebody's, and must not be built over.
    await controlPool().query(
      `CREATE DATABASE ${quoteName(database)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    created = true;
    await withDatabase(database, async (connection) => {
      await connection.query(await schemaSql());
      for (const { sql } of await migrations()) await connection.query(sql);
    });
    await runInTenant(tenant, () => fill(input, email));
    await controlRun('UPDATE tenants SET ready = 1 WHERE id = ?', [id]);
  } catch (error) {
    logger().error({ err: error, tenant: id }, 'Creating a tenant failed; removing what was made');
    if (created) await controlPool().query(`DROP DATABASE ${quoteName(database)}`).catch(() => undefined);
    await controlRun('DELETE FROM tenant_emails WHERE tenant_id = ?', [id]);
    await controlRun('DELETE FROM tenants WHERE id = ? AND ready = 0', [id]);
    throw error;
  }
  invalidateTenants();
  return tenantOrFail(id);
}

const nameUsed = (): HttpError =>
  new HttpError(409, LABELS['error.tenant.name'], 'name_used', 'error.tenant.name');

async function reserveTenant(input: NewTenant, email: string): Promise<number> {
  const [administrator] = await controlRows('SELECT id FROM administrators WHERE email = ?', [email]);
  const [used] = await controlRows('SELECT email FROM tenant_emails WHERE email = ?', [email]);
  if (administrator !== undefined || used !== undefined) throw emailUsed();
  const [named] = await controlRows('SELECT id FROM tenants WHERE name = ?', [input.name]);
  if (named !== undefined) throw nameUsed();
  try {
    return await controlTransaction(async (connection) => {
      const row = await connection.query<{ insertId: number }>(
        `INSERT INTO tenants (slug, name, type, registration_no, locale, owner_name, owner_email, created_at, starts_on, ends_on)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [newToken(), input.name, input.type, input.registrationNo, input.locale, input.ownerName, email, new Date(), input.startsOn, input.endsOn],
      );
      await connection.query('INSERT INTO tenant_emails (email, tenant_id) VALUES (?, ?)', [email, row.insertId]);
      return row.insertId;
    });
  } catch (error) {
    // Two administrators at the same moment; the checks above answer everybody else.
    if (isDuplicate(error)) throw nameUsed();
    throw error;
  }
}

export interface TenantChanges {
  name: string;
  type: TenantType;
  registrationNo: string | null;
  startsOn: string | null;
  endsOn: string | null;
  /** Only until the invitation is accepted. After that the person is the tenant's own to change. */
  owner: { name: string; email: string } | null;
}

/** Returns whether the owner's email changed, which ends the invitation sent to the old one. */
export async function editTenant(tenant: TenantRecord, input: TenantChanges): Promise<boolean> {
  const email = input.owner?.email.trim().toLowerCase() ?? tenant.ownerEmail;
  const moves = email !== tenant.ownerEmail;
  if (input.owner !== null && tenant.status !== 'pending') throw refusal(409, 'error.tenant.accepted', 'conflict');
  const [named] = await controlRows('SELECT id FROM tenants WHERE name = ? AND id <> ?', [input.name, tenant.id]);
  if (named !== undefined) throw nameUsed();
  if (moves) {
    const [administrator] = await controlRows('SELECT id FROM administrators WHERE email = ?', [email]);
    const [used] = await controlRows('SELECT email FROM tenant_emails WHERE email = ?', [email]);
    if (administrator !== undefined || used !== undefined) throw emailUsed();
  }
  const own = quoteName(tenant.databaseName);
  await controlTransaction(async (connection) => {
    await connection.query(
      `UPDATE tenants SET name = ?, type = ?, registration_no = ?, starts_on = ?, ends_on = ?, owner_name = ?, owner_email = ?
        WHERE id = ?`,
      [input.name, input.type, input.registrationNo, input.startsOn, input.endsOn, input.owner?.name ?? tenant.ownerName, email, tenant.id],
    );
    if (input.owner !== null) {
      // In the tenant's database on the same connection, so the two never say different things.
      const changed = await connection.query<{ affectedRows: number }>(
        `UPDATE ${own}.user_accounts a JOIN ${own}.staff s ON s.id = a.staffId
            SET a.email = ?, s.email = ?, s.fullName = ? WHERE a.email = ? AND a.passwordHash IS NULL`,
        [email, email, input.owner.name, tenant.ownerEmail],
      );
      if (moves && changed.affectedRows === 0) throw refusal(409, 'error.tenant.accepted', 'conflict');
    }
    if (moves) {
      await connection.query('UPDATE tenant_emails SET email = ? WHERE email = ? AND tenant_id = ?', [email, tenant.ownerEmail, tenant.id]);
      await connection.query('DELETE FROM tenant_invitations WHERE tenant_id = ?', [tenant.id]);
    }
  });
  invalidateTenants();
  // What the organisation calls itself follows along, unless it has chosen something else since.
  await runInTenant(tenant, () =>
    db().setting.updateMany({
      where: { key: 'organisation.name', value: { equals: tenant.name } },
      data: { value: input.name },
    }),
  );
  forgetTenantState(tenant.id);
  return moves;
}

/** Names the tenant's folder. The number keeps it unique and the name keeps it readable. */
function slugOf(id: number, name: string): string {
  const words = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
  return `t${String(id)}${words === '' ? '' : `-${words}`}`;
}

async function withDatabase(database: string, work: (connection: Connection) => Promise<void>): Promise<void> {
  const server = parseDatabaseUrl(loadEnv().CONTROL_DATABASE_URL ?? '');
  const connection = await createConnection({
    ...server,
    database,
    allowPublicKeyRetrieval: isLoopback(server.host),
    multipleStatements: true,
    charset: 'utf8mb4',
  });
  try {
    await work(connection);
  } finally {
    await connection.end();
  }
}

/** Brings one tenant's database up to this version. Every migration is safe to run again. */
export async function migrateTenant(tenant: Tenant): Promise<void> {
  await withDatabase(tenant.databaseName, async (connection) => {
    for (const { name, sql } of await migrations()) {
      await connection.query(sql).catch((error: unknown) => {
        throw new Error(`${tenant.slug}: ${name} failed`, { cause: error });
      });
    }
  });
  await runInTenant(tenant, async () => {
    await syncLabels();
    await addMissingEnglish();
  });
}

async function fill(input: NewTenant, email: string): Promise<void> {
  const prisma = db();
  await installStartingData();
  if (input.leaveTypes) await installLeaveTypes();
  const workPatternId = await installDefaultPattern();
  await installWording(prisma, input.locale);

  const settings: Record<string, string | string[]> = {
    'organisation.name': input.name,
    // There is no screen to set a second factor up on, so requiring one would lock the owner out.
    [TWO_FACTOR_SETTING_KEY]: 'optional',
    ...(input.holidayState === null ? {} : { 'integration.holidays.includeStates': [input.holidayState] }),
  };
  await prisma.setting.createMany({
    data: Object.entries(settings).map(([key, value]) => ({ key, value, secret: false })),
  });
  if (input.holidayState !== null) {
    const year = new Date().getFullYear();
    const days = [year, year + 1].flatMap((each) => gazettedHolidays(each, [input.holidayState as StateCode]));
    await prisma.holiday.createMany({
      data: days.map((day) => ({ ...day, companyDeclared: false })),
      skipDuplicates: true,
    });
  }

  const role = await prisma.role.findUniqueOrThrow({ where: { name: 'Super Admin' } });
  await prisma.staff.create({
    data: {
      employeeNo: '1',
      fullName: input.ownerName,
      email,
      workPatternId,
      active: true,
      // No password until the invitation is accepted, and a pending account cannot sign in.
      account: { create: { email, accountType: 'admin', status: 'pending', roleId: role.id } },
    },
  });
  await ensureSupportAccount();
}

/** Adds the English this version has and the tenant does not. Words the tenant changed are kept. */
async function addMissingEnglish(): Promise<void> {
  const prisma = db();
  if ((await prisma.translationLocale.findUnique({ where: { code: 'en' } })) === null) return;
  const words = await englishLabels();
  const labels = await prisma.translationLabel.findMany({ select: { id: true, key: true } });
  await prisma.translationValue.createMany({
    data: labels.flatMap(({ id, key }) => {
      const text = words[key]?.trim();
      return text ? [{ labelId: id, locale: 'en', text }] : [];
    }),
    skipDuplicates: true,
  });
}

async function installWording(prisma: PrismaClient, locale: 'ms' | 'en'): Promise<void> {
  await ensureSource();
  await syncLabels();
  await prisma.translationLocale.create({ data: { code: 'en', name: 'English', active: true } });
  await addMissingEnglish();
  if (locale === 'en') {
    await prisma.translationLocale.updateMany({ data: { isDefault: false } });
    await prisma.translationLocale.update({ where: { code: 'en' }, data: { isDefault: true } });
  }
}

/**
 * Makes the organisation this installation already serves its first tenant.
 *
 * Its database stays where it is and nothing in it is changed but the account visits act through.
 * Its stored files and backups move into the tenant's own folder. Run with the service stopped.
 */
export async function adoptExisting(input: {
  name: string;
  type: TenantType;
  ownerEmail: string;
}): Promise<TenantRecord> {
  const database = parseDatabaseUrl(loadEnv().DATABASE_URL).database;
  const ownerEmail = input.ownerEmail.trim().toLowerCase();
  const source = quoteName(database);
  const [owner] = await controlRows<{ fullName: string }>(
    `SELECT s.fullName FROM ${source}.user_accounts a JOIN ${source}.staff s ON s.id = a.staffId WHERE a.email = ?`,
    [ownerEmail],
  );
  if (owner === undefined) throw notFound(`Tiada akaun ${ownerEmail} dalam ${database}`);
  const [locale] = await controlRows<{ code: string }>(
    `SELECT code FROM ${source}.translation_locales WHERE isDefault = 1`,
  );

  const id = await controlTransaction(async (connection) => {
    const row = await connection.query<{ insertId: number }>(
      `INSERT INTO tenants (slug, name, type, locale, database_name, status, ready, owner_name, owner_email, created_at)
       VALUES (?, ?, ?, ?, ?, 'active', 1, ?, ?, ?)`,
      [newToken(), input.name, input.type, locale?.code === 'en' ? 'en' : 'ms', database, owner.fullName, ownerEmail, new Date()],
    );
    await connection.query('UPDATE tenants SET slug = ? WHERE id = ?', [slugOf(row.insertId, input.name), row.insertId]);
    const administrators = await connection.query<unknown[]>(
      `SELECT d.id FROM administrators d JOIN ${source}.user_accounts a ON LOWER(a.email) = d.email LIMIT 1`,
    );
    if (administrators.length > 0) throw emailUsed();
    // Fails on an email another tenant has, and then none of this has happened.
    await connection.query(`INSERT INTO tenant_emails (email, tenant_id) SELECT LOWER(email), ? FROM ${source}.user_accounts`, [
      row.insertId,
    ]);
    return row.insertId;
  });
  invalidateTenants();
  const tenant = await tenantOrFail(id);
  await runInTenant(tenant, async () => {
    await ensureSupportAccount();
    await syncLabels();
    await addMissingEnglish();
    await moveInto(resolve(loadEnv().STORAGE_DIR), storagePath(), () => true);
    // Only the system's own: the server may keep other files beside them.
    await moveInto(
      resolve(loadEnv().BACKUP_DIR),
      backupPath(),
      (name) => FILE_PATTERN.test(name) && name.startsWith(`${database}-`),
    );
  });
  return tenant;
}

/** What belongs to the organisation, never the tenants' own folders. Undone by moving it back. */
async function moveInto(from: string, to: string, belongs: (name: string) => boolean): Promise<void> {
  const names = await readdir(from).catch(() => []);
  await mkdir(to, { recursive: true });
  for (const name of names) {
    if (name !== 'tenants' && name !== CENTRAL_FOLDER && belongs(name)) await rename(join(from, name), join(to, name));
  }
}

// ---------------------------------------------------------------------------
// The owner's invitation
// ---------------------------------------------------------------------------

const INVITATION_DAYS = 7;

/** Makes a new link, which ends any earlier one. Sent by mail where the server has mail set up. */
export async function inviteOwner(tenant: TenantRecord, origin: string): Promise<{ link: string; sent: boolean }> {
  if (tenant.status !== 'pending') throw refusal(409, 'error.tenant.accepted', 'conflict');
  const token = newToken();
  await controlTransaction(async (connection) => {
    await connection.query('DELETE FROM tenant_invitations WHERE tenant_id = ?', [tenant.id]);
    await connection.query(
      'INSERT INTO tenant_invitations (token_hash, tenant_id, email, expires_at) VALUES (?, ?, ?, ?)',
      [hashToken(token), tenant.id, tenant.ownerEmail, new Date(Date.now() + INVITATION_DAYS * 86_400_000)],
    );
  });
  const link = `${origin}/jemputan/${token}`;
  return { link, sent: await sendInvitation(tenant, link) };
}

async function sendInvitation(tenant: TenantRecord, link: string): Promise<boolean> {
  const malay = tenant.locale === 'ms';
  return sendMail({
    to: { name: tenant.ownerName, address: tenant.ownerEmail },
    subject: malay ? `Jemputan ke Pin TAMs: ${tenant.name}` : `Your Pin TAMs invitation: ${tenant.name}`,
    text: malay
      ? `Akaun ${tenant.name} dalam Pin TAMs telah dibuka untuk anda.\n\nTetapkan kata laluan anda di sini:\n${link}\n\nPautan ini sah selama ${String(INVITATION_DAYS)} hari.`
      : `A Pin TAMs account for ${tenant.name} has been opened for you.\n\nSet your password here:\n${link}\n\nThis link works for ${String(INVITATION_DAYS)} days.`,
  });
}

interface Invitation {
  tenant: TenantRecord;
  email: string;
  passwordMinLength: number;
}

export async function findInvitation(token: string): Promise<Invitation> {
  const [row] = await controlRows<{ tenant_id: number; email: string }>(
    'SELECT tenant_id, email FROM tenant_invitations WHERE token_hash = ? AND expires_at > ?',
    [hashToken(token), new Date()],
  );
  if (row === undefined) throw refusal(404, 'invite.invalid', 'not_found');
  const tenant = await tenantOrFail(row.tenant_id);
  const { passwordMinLength } = await runInTenant(tenant, securityPolicy);
  return { tenant, email: row.email, passwordMinLength };
}

export async function acceptInvitation(token: string, password: string): Promise<void> {
  const { tenant, email } = await findInvitation(token);
  await runInTenant(tenant, () => assertPasswordAcceptable(password));
  const passwordHash = await hashPassword(password);
  // Taken before the password is set: of two people holding the link, one succeeds.
  const taken = await controlRun('DELETE FROM tenant_invitations WHERE token_hash = ?', [hashToken(token)]);
  if (taken.affectedRows !== 1) throw refusal(404, 'invite.invalid', 'not_found');
  await runInTenant(tenant, () =>
    db().userAccount.update({ where: { email }, data: { passwordHash, status: 'active' } }),
  );
  // Only from pending: accepting does not lift a suspension made in the meantime.
  await controlRun("UPDATE tenants SET status = 'active' WHERE id = ? AND status = 'pending'", [tenant.id]);
  invalidateTenants();
}
