import { LABELS } from '@attendance/shared';

import { createTotpSecret, hashPassword, verifyPassword, verifyTotp, type AuthenticatedUser } from '../auth/service.js';
import { fullPermissions } from '../auth/permissions.js';
import { decryptSecret, encryptSecret } from '../crypto.js';
import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { HttpError, conflict, unauthorized } from '../http.js';
import { controlRows, controlRun, controlTransaction, emailUsed, findTenant, hashToken, isDuplicate, newToken, refusal, type TenantRecord } from './control.js';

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
  last_login_at: Date | null;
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

interface Credentials {
  password: string;
  totp?: string | undefined;
}

async function checkCredentials(row: AdministratorRow, input: Credentials): Promise<void> {
  const refused = unauthorized('Emel atau kata laluan tidak betul');
  if (row.active !== 1) throw refused;
  if (row.locked_until !== null && row.locked_until > new Date()) {
    const seconds = Math.ceil((row.locked_until.getTime() - Date.now()) / 1000);
    throw refusal(403, 'error.admin.locked', 'account_locked', { seconds: String(seconds) });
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

}

export async function administratorLogin(
  row: AdministratorRow,
  input: Credentials,
): Promise<{ token: string; expiresAt: Date; administrator: Administrator }> {
  await checkCredentials(row, input);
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

/**
 * Asks the person at the keyboard to prove who they are again, before what cannot be undone or
 * what gives somebody else access to every tenant. A session left open is not enough for those.
 */
export async function confirmAdministrator(session: AdministratorSession, input: Credentials): Promise<void> {
  const row = await findAdministrator(session.administrator.email);
  if (row === null) throw unauthorized();
  try {
    await checkCredentials(row, input);
  } catch (error) {
    // Not 401: the session itself is good, and the screen would take that for having ended.
    if (error instanceof HttpError && error.status === 401) throw refusal(403, 'error.admin.confirm', 'not_confirmed');
    throw error;
  }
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
// Creating one from the server itself: see `cli.ts`. This is how the first is made.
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

/**
 * A new password from the server itself, for when no administrator can sign in.
 *
 * The account works again whatever state it was in. One without a second factor is given one.
 */
export async function resetAdministrator(email: string, password: string): Promise<{ totpKey: string | null } | null> {
  const row = await findAdministrator(email);
  if (row === null) return null;
  const totp = row.totp_secret_encrypted === null ? createTotpSecret(row.email) : null;
  await controlRun(
    `UPDATE administrators
        SET password_hash = ?, totp_secret_encrypted = COALESCE(totp_secret_encrypted, ?),
            active = 1, failed_login_count = 0, locked_until = NULL
      WHERE id = ?`,
    [await hashPassword(password), totp?.encrypted ?? null, row.id],
  );
  await endEverySession(row.id);
  await controlRun('DELETE FROM administrator_invitations WHERE administrator_id = ?', [row.id]);
  return { totpKey: totp?.secret ?? null };
}

// ---------------------------------------------------------------------------
// From the screen: invited, set up by the person themselves, and switched off
// ---------------------------------------------------------------------------

/** `invited` has no password yet and `off` was deactivated. Neither can sign in. */
export type AdministratorStatus = 'active' | 'invited' | 'off';

export async function listAdministrators(): Promise<
  Array<Administrator & { twoFactor: boolean; lastLoginAt: Date | null; status: AdministratorStatus }>
> {
  const rows = await controlRows<{
    id: number;
    name: string;
    email: string;
    two_factor: number;
    last_login_at: Date | null;
    active: number;
    has_password: number;
  }>(
    `SELECT id, name, email, totp_secret_encrypted IS NOT NULL AS two_factor, last_login_at, active,
            password_hash <> '' AS has_password
       FROM administrators ORDER BY name`,
  );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    twoFactor: row.two_factor === 1,
    lastLoginAt: row.last_login_at,
    status: row.active === 1 ? 'active' : row.has_password === 1 ? 'off' : 'invited',
  }));
}

const INVITATION_DAYS = 7;

/** Another administrator than the one asking: nobody can lock themselves out, so one is always left. */
async function otherAdministrator(session: AdministratorSession, id: number): Promise<AdministratorRow> {
  const [row] = await controlRows<AdministratorRow>('SELECT * FROM administrators WHERE id = ?', [id]);
  if (row === undefined) throw refusal(404, 'error.admin.missing', 'not_found');
  if (row.id === session.administrator.id) throw refusal(409, 'error.admin.self', 'conflict');
  return row;
}

const endEverySession = (id: number, except = ''): Promise<unknown> =>
  controlRun('DELETE FROM administrator_sessions WHERE administrator_id = ? AND token_hash <> ?', [id, except]);

async function newInvitation(id: number): Promise<string> {
  const token = newToken();
  await controlTransaction(async (connection) => {
    await connection.query('DELETE FROM administrator_invitations WHERE administrator_id = ?', [id]);
    await connection.query(
      'INSERT INTO administrator_invitations (token_hash, administrator_id, expires_at) VALUES (?, ?, ?)',
      [hashToken(token), id, new Date(Date.now() + INVITATION_DAYS * 86_400_000)],
    );
  });
  return token;
}

export async function addAdministrator(input: { name: string; email: string }): Promise<{ person: Administrator; token: string }> {
  const email = input.email.trim().toLowerCase();
  const [used] = await controlRows('SELECT email FROM tenant_emails WHERE email = ?', [email]);
  if (used !== undefined) throw emailUsed();
  try {
    const { insertId } = await controlRun(
      "INSERT INTO administrators (email, name, password_hash, active, created_at) VALUES (?, ?, '', 0, ?)",
      [email, input.name, new Date()],
    );
    const id = Number(insertId);
    return { person: { id, name: input.name, email }, token: await newInvitation(id) };
  } catch (error) {
    if (isDuplicate(error)) throw emailUsed();
    throw error;
  }
}

/**
 * A new link, for an invitation that ran out, a lost phone, or somebody coming back.
 *
 * The old password and second factor stop working at once: whoever holds them may not be the
 * person they were given to, which is the reason for asking.
 */
export async function inviteAgain(
  session: AdministratorSession,
  id: number,
): Promise<{ person: Administrator; token: string }> {
  const row = await otherAdministrator(session, id);
  await controlRun(
    `UPDATE administrators SET password_hash = '', totp_secret_encrypted = NULL, active = 0,
            failed_login_count = 0, locked_until = NULL WHERE id = ?`,
    [id],
  );
  await endEverySession(id);
  return { person: { id, name: row.name, email: row.email }, token: await newInvitation(id) };
}

/** Switches one off. One who never accepted has nothing to keep and is removed. */
export async function deactivateAdministrator(session: AdministratorSession, id: number): Promise<Administrator> {
  const row = await otherAdministrator(session, id);
  await controlRun('DELETE FROM administrator_invitations WHERE administrator_id = ?', [id]);
  if (row.active === 0 && row.password_hash === '' && row.last_login_at === null) {
    await controlRun('DELETE FROM administrators WHERE id = ?', [id]);
  } else {
    // Any password: what was reset and never set again stays unusable and reads as switched off.
    await controlRun("UPDATE administrators SET active = 0, password_hash = IF(password_hash = '', '-', password_hash) WHERE id = ?", [id]);
    await endEverySession(id);
  }
  return { id, name: row.name, email: row.email };
}

export const ADMINISTRATOR_PASSWORD_MIN = 12;
const SETUP_MINUTES = 30;

interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
  /** The same secret, sealed by this server for this person. Comes back with the first code. */
  setup: string;
}

export function startTwoFactor(person: Administrator): TwoFactorSetup {
  const { secret, otpauthUrl } = createTotpSecret(person.email);
  const setup = encryptSecret(JSON.stringify({ id: person.id, secret, until: Date.now() + SETUP_MINUTES * 60_000 }));
  return { secret, otpauthUrl, setup };
}

/** Opens what `startTwoFactor` sealed and checks the code made with it. Returns what to store. */
function finishTwoFactor(id: number, setup: string, code: string): string {
  let sealed: { id?: unknown; secret?: unknown; until?: unknown };
  try {
    sealed = JSON.parse(decryptSecret(setup)) as typeof sealed;
  } catch {
    throw refusal(400, 'error.admin.setup', 'setup_ended');
  }
  if (sealed.id !== id || typeof sealed.secret !== 'string' || Number(sealed.until) < Date.now()) {
    throw refusal(400, 'error.admin.setup', 'setup_ended');
  }
  const encrypted = encryptSecret(sealed.secret);
  if (!verifyTotp(encrypted, code)) throw refusal(400, 'error.login.totpInvalid', 'totp_invalid');
  return encrypted;
}

export async function findAdministratorInvitation(token: string): Promise<Administrator> {
  const [row] = await controlRows<Administrator>(
    `SELECT a.id, a.name, a.email FROM administrator_invitations i JOIN administrators a ON a.id = i.administrator_id
      WHERE i.token_hash = ? AND i.expires_at > ?`,
    [hashToken(token), new Date()],
  );
  if (row === undefined) throw refusal(404, 'invite.invalid', 'not_found');
  return { id: row.id, name: row.name, email: row.email };
}

export async function acceptAdministratorInvitation(
  token: string,
  input: { password: string; setup: string; code: string },
): Promise<void> {
  const person = await findAdministratorInvitation(token);
  const totp = finishTwoFactor(person.id, input.setup, input.code);
  const passwordHash = await hashPassword(input.password);
  await controlTransaction(async (connection) => {
    // Taken first: of two people holding the link, one succeeds.
    const taken = await connection.query<{ affectedRows: number }>(
      'DELETE FROM administrator_invitations WHERE token_hash = ?',
      [hashToken(token)],
    );
    if (taken.affectedRows !== 1) throw refusal(404, 'invite.invalid', 'not_found');
    await connection.query(
      'UPDATE administrators SET password_hash = ?, totp_secret_encrypted = ?, active = 1 WHERE id = ?',
      [passwordHash, totp, person.id],
    );
  });
}

// ---------------------------------------------------------------------------
// The administrator's own account. Each of these ends every other session of theirs.
// ---------------------------------------------------------------------------

export async function renameAdministrator(session: AdministratorSession, name: string): Promise<void> {
  await controlRun('UPDATE administrators SET name = ? WHERE id = ?', [name, session.administrator.id]);
}

export async function changeOwnPassword(session: AdministratorSession, password: string): Promise<void> {
  const { id } = session.administrator;
  await controlRun('UPDATE administrators SET password_hash = ? WHERE id = ?', [await hashPassword(password), id]);
  await endEverySession(id, session.tokenHash);
}

export async function changeOwnTwoFactor(session: AdministratorSession, setup: string, code: string): Promise<void> {
  const { id } = session.administrator;
  const encrypted = finishTwoFactor(id, setup, code);
  await controlRun('UPDATE administrators SET totp_secret_encrypted = ? WHERE id = ?', [encrypted, id]);
  await endEverySession(id, session.tokenHash);
}

// ---------------------------------------------------------------------------
// What administrators did, over the tenants rather than inside one
// ---------------------------------------------------------------------------

export type AdministratorAction =
  | 'tenant.create'
  | 'tenant.edit'
  | 'tenant.invite'
  | 'tenant.suspend'
  | 'tenant.restore'
  | 'tenant.delete'
  | 'letter.add'
  | 'letter.remove'
  | 'administrator.invite'
  | 'administrator.off'
  | 'mail.change'
  | 'account.password'
  | 'account.twoFactor';

export async function recordAction(
  session: AdministratorSession,
  action: AdministratorAction,
  subject: string | null,
  ipAddress: string | null,
): Promise<void> {
  await controlRun(
    `INSERT INTO administrator_actions (administrator_id, administrator_name, action, subject, at, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [session.administrator.id, session.administrator.name, action, subject?.slice(0, 190) ?? null, new Date(), ipAddress],
  );
}
