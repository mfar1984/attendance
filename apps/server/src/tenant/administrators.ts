import { LABELS } from '@attendance/shared';

import { createTotpSecret, hashPassword, verifyPassword, verifyTotp, type AuthenticatedUser } from '../auth/service.js';
import { fullPermissions } from '../auth/permissions.js';
import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { HttpError, conflict, forbidden, unauthorized } from '../http.js';
import { controlRows, controlRun, controlTransaction, findTenant, hashToken, isDuplicate, newToken, type TenantRecord } from './control.js';

/**
 * Administrators: the people who look after every tenant.
 *
 * They are not staff of any tenant, so their accounts are in the central database. Entering a
 * tenant is a visit: it is opened on the session, shown on every screen while it lasts, and kept
 * in the access log with the number of changes made.
 */
export interface Administrator {
  id: number;
  name: string;
  email: string;
}

export interface AdministratorSession {
  administrator: Administrator;
  tokenHash: string;
  visitId: number | null;
  /** The tenant being managed, null on the administrator's own screens. */
  tenant: TenantRecord | null;
}

interface AdministratorRow {
  id: number;
  email: string;
  name: string;
  password_hash: string;
  totp_secret_encrypted: string | null;
  active: number;
  failed_login_count: number;
  locked_until: Date | null;
}

/** The same numbers a tenant starts with. Not adjustable: there is no screen that could do it. */
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

export async function findAdministrator(email: string): Promise<AdministratorRow | null> {
  const [row] = await controlRows<AdministratorRow>('SELECT * FROM administrators WHERE email = ?', [
    email.trim().toLowerCase(),
  ]);
  return row ?? null;
}

async function failed(row: AdministratorRow): Promise<void> {
  // Counted in the statement, so parallel guesses cannot all read the same number.
  await controlRun(
    `UPDATE administrators
       SET locked_until = IF(failed_login_count + 1 >= ?, ?, locked_until),
           failed_login_count = IF(failed_login_count + 1 >= ?, 0, failed_login_count + 1)
     WHERE id = ?`,
    [MAX_FAILED, new Date(Date.now() + LOCK_MINUTES * 60_000), MAX_FAILED, row.id],
  );
}

export async function administratorLogin(
  row: AdministratorRow,
  input: { password: string; totp?: string | undefined },
): Promise<{ token: string; expiresAt: Date; administrator: Administrator }> {
  const refused = unauthorized('Emel atau kata laluan tidak betul');
  if (row.active !== 1) throw refused;
  if (row.locked_until !== null && row.locked_until > new Date()) {
    const seconds = Math.ceil((row.locked_until.getTime() - Date.now()) / 1000);
    throw forbidden(`Akaun dikunci sementara. Cuba lagi dalam ${String(seconds)}s.`);
  }
  if (!(await verifyPassword(row.password_hash, input.password))) {
    await failed(row);
    throw refused;
  }
  if (row.totp_secret_encrypted !== null) {
    if (!input.totp) {
      throw new HttpError(401, LABELS['error.login.totpRequired'], 'totp_required', 'error.login.totpRequired');
    }
    if (!verifyTotp(row.totp_secret_encrypted, input.totp)) {
      await failed(row);
      throw new HttpError(401, LABELS['error.login.totpInvalid'], 'unauthorized', 'error.login.totpInvalid');
    }
  }

  const token = newToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + loadEnv().SESSION_TTL_HOURS * 3_600_000);
  await controlTransaction(async (connection) => {
    await connection.query('DELETE FROM administrator_sessions WHERE expires_at < ?', [now]);
    await connection.query(
      'INSERT INTO administrator_sessions (token_hash, administrator_id, expires_at, created_at) VALUES (?, ?, ?, ?)',
      [hashToken(token), row.id, expiresAt, now],
    );
    await connection.query(
      'UPDATE administrators SET failed_login_count = 0, locked_until = NULL, last_login_at = ? WHERE id = ?',
      [now, row.id],
    );
  });
  return { token, expiresAt, administrator: { id: row.id, name: row.name, email: row.email } };
}

export async function resolveAdministrator(token: string): Promise<AdministratorSession | null> {
  const tokenHash = hashToken(token);
  const [row] = await controlRows<{
    id: number;
    name: string;
    email: string;
    visit_id: number | null;
    tenant_id: number | null;
    last_seen_at: Date | null;
  }>(
    `SELECT a.id, a.name, a.email, s.visit_id, v.tenant_id, v.last_seen_at
       FROM administrator_sessions s
       JOIN administrators a ON a.id = s.administrator_id AND a.active = 1
       LEFT JOIN access_visits v ON v.id = s.visit_id AND v.left_at IS NULL
      WHERE s.token_hash = ? AND s.expires_at > ?`,
    [tokenHash, new Date()],
  );
  if (row === undefined) return null;

  const tenant = row.tenant_id === null ? null : await findTenant(row.tenant_id);
  if (tenant !== null && row.last_seen_at !== null && Date.now() - row.last_seen_at.getTime() > 60_000) {
    await controlRun('UPDATE access_visits SET last_seen_at = ? WHERE id = ?', [new Date(), row.visit_id]);
  }
  return {
    administrator: { id: row.id, name: row.name, email: row.email },
    tokenHash,
    visitId: tenant === null ? null : row.visit_id,
    tenant,
  };
}

// ---------------------------------------------------------------------------
// Visits
// ---------------------------------------------------------------------------

export async function enterTenant(
  session: AdministratorSession,
  tenant: TenantRecord,
  ipAddress: string | null,
): Promise<void> {
  await leaveTenant(session);
  const now = new Date();
  await controlTransaction(async (connection) => {
    const visit = await connection.query<{ insertId: number }>(
      `INSERT INTO access_visits (administrator_id, administrator_name, tenant_id, entered_at, last_seen_at, ip_address)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [session.administrator.id, session.administrator.name, tenant.id, now, now, ipAddress],
    );
    await connection.query('UPDATE administrator_sessions SET visit_id = ? WHERE token_hash = ?', [
      visit.insertId,
      session.tokenHash,
    ]);
  });
}

export async function leaveTenant(session: AdministratorSession): Promise<void> {
  if (session.visitId === null) return;
  await controlRun('UPDATE access_visits SET left_at = ? WHERE id = ? AND left_at IS NULL', [
    new Date(),
    session.visitId,
  ]);
  await controlRun('UPDATE administrator_sessions SET visit_id = NULL WHERE token_hash = ?', [session.tokenHash]);
}

export async function endAdministratorSession(session: AdministratorSession): Promise<void> {
  await leaveTenant(session);
  await controlRun('DELETE FROM administrator_sessions WHERE token_hash = ?', [session.tokenHash]);
}

export async function countChange(visitId: number): Promise<void> {
  await controlRun('UPDATE access_visits SET changes = changes + 1 WHERE id = ?', [visitId]);
}

// ---------------------------------------------------------------------------
// The account a visit acts through
// ---------------------------------------------------------------------------

/**
 * Every tenant holds one account that visits act through.
 *
 * The tenant's own tables record who did a thing by account, and an administrator has none there.
 * This row fills that place. It is suspended, has no password, belongs to an inactive staff
 * record, and is left out of the user and staff lists, so it is never counted, paid or signed in
 * to. The log keeps the administrator's own name beside it.
 */
export const SUPPORT_EMPLOYEE_NO = 'PINTAMS-ADMIN';
export const SUPPORT_EMAIL = 'support@pintams.invalid';

export async function ensureSupportAccount(): Promise<{ id: number; staffId: number; roleId: number }> {
  const prisma = db();
  const select = { id: true, staffId: true, roleId: true } as const;
  const existing = await prisma.userAccount.findUnique({ where: { email: SUPPORT_EMAIL }, select });
  if (existing !== null) return existing;

  const role =
    (await prisma.role.findUnique({ where: { name: 'Super Admin' }, select: { id: true } })) ??
    (await prisma.role.findFirstOrThrow({ orderBy: { id: 'asc' }, select: { id: true } }));
  const staff = await prisma.staff.upsert({
    where: { employeeNo: SUPPORT_EMPLOYEE_NO },
    create: { employeeNo: SUPPORT_EMPLOYEE_NO, fullName: 'Pin TAMs Administrator', active: false },
    update: {},
  });
  return prisma.userAccount.upsert({
    where: { email: SUPPORT_EMAIL },
    create: { staffId: staff.id, email: SUPPORT_EMAIL, accountType: 'admin', status: 'suspended', roleId: role.id },
    update: {},
    select,
  });
}

/** Call inside the tenant. */
export async function visitingUser(administrator: Administrator): Promise<AuthenticatedUser> {
  const account = await ensureSupportAccount();
  const permissions = { ...fullPermissions() };
  // Confidential complaints stay with the handlers the tenant appointed, and so does appointing them.
  delete permissions['staff.complaints'];
  delete permissions['staff.complaintSettings'];
  return {
    accountId: account.id,
    staffId: account.staffId,
    employeeNo: SUPPORT_EMPLOYEE_NO,
    fullName: `${administrator.name} (Administrator)`,
    email: administrator.email,
    accountType: 'admin',
    roleName: 'Administrator',
    roleId: account.roleId,
    permissions,
    locale: null,
  };
}

// ---------------------------------------------------------------------------
// Creating one. From the command line only: see `cli.ts`.
// ---------------------------------------------------------------------------

export async function createAdministrator(input: {
  name: string;
  email: string;
  password: string;
  twoFactor: boolean;
}): Promise<{ totpKey: string | null }> {
  const email = input.email.trim().toLowerCase();
  const [used] = await controlRows('SELECT email FROM tenant_emails WHERE email = ?', [email]);
  if (used !== undefined) throw conflict('Emel ini sudah digunakan dalam satu tenant', 'email_used');
  const totp = input.twoFactor ? createTotpSecret(email) : null;
  try {
    await controlRun(
      `INSERT INTO administrators (email, name, password_hash, totp_secret_encrypted, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [
        email,
        input.name.trim(),
        await hashPassword(input.password),
        totp?.encrypted ?? null,
        new Date(),
      ],
    );
  } catch (error) {
    if (isDuplicate(error)) throw conflict('Administrator dengan emel ini sudah ada', 'email_used');
    throw error;
  }
  return { totpKey: totp?.secret ?? null };
}

export async function resetAdministrator(email: string, password: string): Promise<boolean> {
  const row = await findAdministrator(email);
  if (row === null) return false;
  await controlRun(
    'UPDATE administrators SET password_hash = ?, failed_login_count = 0, locked_until = NULL WHERE id = ?',
    [await hashPassword(password), row.id],
  );
  await controlRun('DELETE FROM administrator_sessions WHERE administrator_id = ?', [row.id]);
  return true;
}
