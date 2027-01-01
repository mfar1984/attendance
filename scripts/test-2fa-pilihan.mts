/**
 * 2FA as a policy: required (as before) or optional.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-2fa-pilihan.mts
 *
 * Checked, with test accounts whose passwords and authenticator secrets are made up here and
 * never printed:
 *
 *   - With no row the deploy-time REQUIRE_ADMIN_2FA decides, as before.
 *   - Required: an admin without 2FA is refused, an enrolled one without a code is refused, a
 *     wrong code counts towards the lockout, the right code signs in, a staff account needs none.
 *   - Optional: an admin without 2FA signs in with the password alone; an enrolled one is still
 *     challenged; the failed-attempt lockout still locks.
 *   - Only `settings.security` edit changes it; an admin without 2FA cannot make it required
 *     (they could not sign in again); the generic settings route cannot write it.
 *   - Turning one's own 2FA off needs the current password (a wrong one counts towards the
 *     lockout), is refused while 2FA is required, and is refused on a locked account.
 *   - An admin resets another user's 2FA with `reset`, never their own through that route.
 *   - Every change of the policy and every 2FA turned off or reset is in the audit log.
 *
 * The policy row is put back exactly as it was, and everything created is removed.
 */
import { randomBytes } from 'node:crypto';

import Fastify from 'fastify';
import { generateSync } from 'otplib';

let failures = 0;
let passes = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes += 1;
  else failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}
function section(title: string): void {
  console.log(`\n${title}`);
}

const { LABELS } = await import('@attendance/shared');
const EN_SETS = await import('./translations/en.js');
const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_SETS));
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { createTotpSecret, hashPassword, login } = await import('../apps/server/src/auth/service.js');
const { TWO_FACTOR_SETTING_KEY, invalidatePolicy, securityPolicy, twoFactorPolicy } = await import(
  '../apps/server/src/security/policy.js'
);
const { apiAdminRoutes } = await import('../apps/server/src/routes/api-admin.js');
const { profileRoutes } = await import('../apps/server/src/routes/profile.js');
const { settingsRoutes } = await import('../apps/server/src/routes/settings.js');

const prisma = db();
const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const secret = () => randomBytes(18).toString('base64url');

// ---------------------------------------------------------------------------
section('Label (tulen)');
const newKeys = Object.keys(LABELS).filter(
  (key) =>
    key.startsWith('security.twoFactor') ||
    key.startsWith('profile.twoFactor.') ||
    key.startsWith('users.twoFactor.re') ||
    key.startsWith('error.login.totp') ||
    key === 'security.group.twoFactor' ||
    key === 'security.group.twoFactor.subtitle' ||
    key === 'profile.group.twoFactor',
);
check('label baharu ada (sekurang-kurangnya 30)', newKeys.length >= 30, true);
check('setiap label baharu ada teks Inggeris yang lain daripada Melayu', newKeys.filter((key) => !(EN[key] && EN[key] !== (LABELS as Record<string, string>)[key])), []);

// ---------------------------------------------------------------------------
section('Akaun ujian');
const saved = await prisma.setting.findUnique({ where: { key: TWO_FACTOR_SETTING_KEY } });
const roleDefs = {
  SEC: { 'settings.security': ['view', 'edit'], 'settings.users.admin': ['view', 'reset'] },
  VIEW: { 'settings.security': ['view'], 'settings.users.admin': ['view'] },
  NONE: {} as Record<string, string[]>,
};
type RoleName = keyof typeof roleDefs;
type Who = 'E' | 'E2' | 'N' | 'V' | 'S';
const plan: Record<Who, { role: RoleName; accountType: 'admin' | 'staff'; enrolled: boolean }> = {
  E: { role: 'SEC', accountType: 'admin', enrolled: true },
  E2: { role: 'VIEW', accountType: 'admin', enrolled: true },
  N: { role: 'SEC', accountType: 'admin', enrolled: false },
  V: { role: 'VIEW', accountType: 'admin', enrolled: false },
  S: { role: 'NONE', accountType: 'staff', enrolled: false },
};
const users = {} as Record<
  Who,
  { accountId: number; staffId: number; roleId: number; email: string; password: string; totpSecret: string | null; fullName: string }
>;
const created = { roles: [] as number[], staff: [] as number[] };
const roleIds = {} as Record<RoleName, number>;

try {
  for (const name of Object.keys(roleDefs) as RoleName[]) {
    const role = await prisma.role.create({ data: { name: `Ujian 2FA ${name} ${stamp}`, permissions: roleDefs[name] } });
    created.roles.push(role.id);
    roleIds[name] = role.id;
  }
  for (const who of Object.keys(plan) as Who[]) {
    const p = plan[who];
    const staff = await prisma.staff.create({ data: { employeeNo: `2FA-${who}-${stamp}`, fullName: `Ujian 2FA ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const email = `ujian-2fa-${who.toLowerCase()}-${stamp}@ujian.invalid`;
    const password = secret();
    const totp = p.enrolled ? createTotpSecret(email) : null;
    const account = await prisma.userAccount.create({
      data: {
        staffId: staff.id,
        email,
        roleId: roleIds[p.role],
        accountType: p.accountType,
        status: 'active',
        passwordHash: await hashPassword(password),
        totpSecretEncrypted: totp?.encrypted ?? null,
        totpConfirmedAt: totp ? new Date() : null,
      },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: roleIds[p.role], email, password, totpSecret: totp?.secret ?? null, fullName: staff.fullName };
  }
  check('lima akaun ujian dicipta', Object.keys(users).length, 5);

  const app = Fastify();
  app.decorateRequest('user', undefined);
  app.addHook('onRequest', async (request) => {
    const who = request.headers['x-as'] as Who | undefined;
    if (who === undefined) return;
    const u = users[who];
    (request as unknown as { user: unknown }).user = {
      accountId: u.accountId,
      staffId: u.staffId,
      employeeNo: `2FA-${who}-${stamp}`,
      fullName: u.fullName,
      email: u.email,
      accountType: plan[who].accountType,
      roleName: 'ujian',
      roleId: u.roleId,
      permissions: roleDefs[plan[who].role],
      locale: null,
    };
  });
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError
      ? sendError(reply, error)
      : reply.status((error as { statusCode?: number }).statusCode ?? 500).send({ error: String(error) }),
  );
  await app.register(apiAdminRoutes);
  await app.register(profileRoutes);
  await app.register(settingsRoutes);
  await app.ready();

  type Reply = { status: number; body: Record<string, any> };
  const call = async (who: Who, method: 'PUT' | 'POST' | 'PATCH' | 'GET', url: string, payload?: Record<string, unknown>): Promise<Reply> => {
    const response = await app.inject({ method, url, headers: { 'x-as': who }, ...(payload === undefined ? {} : { payload }) });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body };
  };
  const setMode = (who: Who, mode: string) => call(who, 'PUT', '/api/security-config/two-factor', { mode });

  /** A login attempt, reduced to what a test compares: ok, or status and code. */
  const attempt = async (who: Who, totp?: string): Promise<unknown> => {
    try {
      const result = await login({ email: users[who].email, password: users[who].password, ...(totp === undefined ? {} : { totp }) });
      await prisma.session.deleteMany({ where: { accountId: users[who].accountId } });
      return result.token.length > 20 ? 'ok' : 'tiada token';
    } catch (error) {
      return error instanceof HttpError ? [error.status, error.code] : String(error);
    }
  };
  const code = (who: Who) => generateSync({ secret: users[who].totpSecret ?? '' });
  // Every digit moved by five: never the current code.
  const wrongCode = (who: Who) => code(who).split('').map((digit) => String((Number(digit) + 5) % 10)).join('');
  const failures_ = async (who: Who) => (await prisma.userAccount.findUnique({ where: { id: users[who].accountId } }))?.failedLoginCount;
  const clearLock = (who: Who) => prisma.userAccount.update({ where: { id: users[who].accountId }, data: { failedLoginCount: 0, lockedUntil: null } });

  // ------------------------------------------------------------------ default
  section('Lalai: tiada baris, fail persekitaran memutuskan');
  await prisma.setting.deleteMany({ where: { key: TWO_FACTOR_SETTING_KEY } });
  invalidatePolicy();
  const envMode = loadEnv().REQUIRE_ADMIN_2FA ? 'required' : 'optional';
  const none = await twoFactorPolicy();
  check(`tanpa baris: mod ikut REQUIRE_ADMIN_2FA (${envMode}), sumber environment`, [none.mode, none.source], [envMode, 'environment']);

  // ------------------------------------------------------------------ permissions
  section('Siapa boleh mengubah tetapan');
  check('tanpa kebenaran edit (V): 403', (await setMode('V', 'optional')).status, 403);
  const selfLock = await setMode('N', 'required');
  check('admin tanpa 2FA menjadikannya Wajib: ditolak 409 (akan terkunci sendiri)', [selfLock.status, selfLock.body.code, selfLock.body.messageKey], [409, 'two_factor_self_lockout', 'security.twoFactor.refuse.selfLockout']);
  invalidatePolicy();
  check('tetapan tidak berubah selepas penolakan', (await twoFactorPolicy()).source, 'environment');
  const viaGeneric = await call('E', 'PUT', '/api/settings', { values: { [TWO_FACTOR_SETTING_KEY]: 'optional' } });
  check('laluan tetapan umum tidak boleh menulisnya: 409', viaGeneric.status, 409);
  check('nilai tidak sah ditolak 400', (await setMode('E', 'mati')).status, 400);
  const toRequired = await setMode('E', 'required');
  check('admin ber-2FA dengan kebenaran: Wajib disimpan', [toRequired.status, toRequired.body.twoFactor?.mode, toRequired.body.twoFactor?.source], [200, 'required', 'setting']);

  // ------------------------------------------------------------------ required
  section('Wajib');
  check('admin tanpa 2FA: 403 totp_setup_required', await attempt('N'), [403, 'totp_setup_required']);
  check('admin ber-2FA tanpa kod: 401 totp_required', await attempt('E'), [401, 'totp_required']);
  const before = await failures_('E');
  check('admin ber-2FA kod salah: 401', await attempt('E', wrongCode('E')), [401, 'unauthorized']);
  check('kod salah dikira dalam had cubaan', await failures_('E'), (before ?? 0) + 1);
  check('admin ber-2FA kod betul: log masuk', await attempt('E', code('E')), 'ok');
  check('akaun staf tanpa 2FA: log masuk', await attempt('S'), 'ok');
  const disableRequired = await call('E', 'POST', '/api/profile/two-factor/disable', { password: users.E.password });
  check('mematikan 2FA sendiri semasa Wajib: 409', [disableRequired.status, disableRequired.body.code], [409, 'two_factor_required']);

  // ------------------------------------------------------------------ optional
  section('Pilihan');
  const toOptional = await setMode('N', 'optional');
  check('admin tanpa 2FA boleh memilih Pilihan', [toOptional.status, toOptional.body.twoFactor?.mode], [200, 'optional']);
  const audits = await prisma.auditLog.findMany({
    where: { entityType: 'SecurityConfig', entityId: TWO_FACTOR_SETTING_KEY, createdAt: { gte: startedAt } },
    orderBy: { id: 'asc' },
    select: { accountId: true, changes: true },
  });
  check(
    'dua perubahan dicatat dalam log audit, dengan sebelum dan selepas',
    audits.map((row) => [row.accountId, (row.changes as { twoFactorMode: { before: string; after: string } }).twoFactorMode.after]),
    [[users.E.accountId, 'required'], [users.N.accountId, 'optional']],
  );
  check('admin tanpa 2FA: log masuk dengan kata laluan sahaja', await attempt('N'), 'ok');
  check('admin ber-2FA tanpa kod: masih dicabar 401', await attempt('E'), [401, 'totp_required']);
  check('admin ber-2FA kod betul: log masuk', await attempt('E', code('E')), 'ok');
  check('kata laluan salah masih ditolak', await (async () => {
    try {
      await login({ email: users.N.email, password: 'bukan-kata-laluan' });
      return 'masuk';
    } catch (error) {
      return error instanceof HttpError ? error.status : String(error);
    }
  })(), 401);

  const { maxFailedLogins } = await securityPolicy();
  await clearLock('N');
  for (let i = 0; i < maxFailedLogins; i += 1) {
    try {
      await login({ email: users.N.email, password: 'bukan-kata-laluan' });
    } catch {
      // expected
    }
  }
  check(`selepas ${String(maxFailedLogins)} cubaan salah: akaun dikunci, kata laluan betul pun ditolak 403`, await attempt('N'), [403, 'forbidden']);
  await clearLock('N');

  // ------------------------------------------------------------------ profile disable
  section('Mematikan 2FA sendiri di Profil');
  await clearLock('E');
  const wrong = await call('E', 'POST', '/api/profile/two-factor/disable', { password: 'bukan-kata-laluan' });
  check('kata laluan salah: 409 wrong_password', [wrong.status, wrong.body.code], [409, 'wrong_password']);
  check('cubaan salah dikira dalam had log masuk', await failures_('E'), 1);
  check('2FA kekal selepas kata laluan salah', (await prisma.userAccount.findUnique({ where: { id: users.E.accountId } }))?.totpSecretEncrypted !== null, true);
  check('tanpa kata laluan: 400', (await call('E', 'POST', '/api/profile/two-factor/disable', {})).status, 400);
  await prisma.userAccount.update({ where: { id: users.E.accountId }, data: { lockedUntil: new Date(Date.now() + 60_000) } });
  check('akaun dikunci: 403 walaupun kata laluan betul', (await call('E', 'POST', '/api/profile/two-factor/disable', { password: users.E.password })).body.code, 'account_locked');
  await clearLock('E');
  const off = await call('E', 'POST', '/api/profile/two-factor/disable', { password: users.E.password });
  check('kata laluan betul: 2FA dimatikan', off.status, 200);
  const eRow = await prisma.userAccount.findUnique({ where: { id: users.E.accountId } });
  check('rahsia dan tarikh sah dipadam', [eRow?.totpSecretEncrypted, eRow?.totpConfirmedAt], [null, null]);
  check('log audit: 2FA dimatikan sendiri', await prisma.auditLog.count({ where: { entityType: 'UserAccount', entityId: String(users.E.accountId), createdAt: { gte: startedAt } } }), 1);
  check('selepas dimatikan: log masuk dengan kata laluan sahaja', await attempt('E'), 'ok');
  check('mematikan lagi: 409 tiada 2FA', (await call('E', 'POST', '/api/profile/two-factor/disable', { password: users.E.password })).body.code, 'two_factor_none');
  const profile = await call('E', 'GET', '/api/profile');
  check('Profil melaporkan 2FA tiada', profile.body.twoFactor, { mode: 'optional', enrolled: false, mayDisable: false });

  // ------------------------------------------------------------------ admin reset
  section('Admin menetapkan semula 2FA pengguna lain');
  check('tanpa kebenaran reset (V): 403', (await call('V', 'PATCH', `/api/users/${String(users.E2.accountId)}`, { resetTwoFactor: true })).status, 403);
  check('E2 masih ber-2FA selepas penolakan', (await prisma.userAccount.findUnique({ where: { id: users.E2.accountId } }))?.totpSecretEncrypted !== null, true);
  const reset = await call('N', 'PATCH', `/api/users/${String(users.E2.accountId)}`, { resetTwoFactor: true });
  check('dengan kebenaran reset: 200', reset.status, 200);
  check('rahsia E2 dipadam', (await prisma.userAccount.findUnique({ where: { id: users.E2.accountId } }))?.totpSecretEncrypted, null);
  const resetAudit = await prisma.auditLog.findFirst({ where: { entityType: 'UserAccount', entityId: String(users.E2.accountId), createdAt: { gte: startedAt } }, select: { accountId: true, changes: true } });
  const resetChange = (resetAudit?.changes as { twoFactor?: { before?: string; after?: string } } | undefined)?.twoFactor;
  check('log audit: ditetapkan semula oleh N', [resetAudit?.accountId, resetChange?.before, resetChange?.after], [users.N.accountId, 'on', 'reset']);
  check('set semula lagi: 409 tiada 2FA', (await call('N', 'PATCH', `/api/users/${String(users.E2.accountId)}`, { resetTwoFactor: true })).body.code, 'two_factor_none');
  // Own account through the admin route: refused, so it cannot stand in for the password check.
  const totp = createTotpSecret(users.N.email);
  await prisma.userAccount.update({ where: { id: users.N.accountId }, data: { totpSecretEncrypted: totp.encrypted, totpConfirmedAt: new Date() } });
  const ownReset = await call('N', 'PATCH', `/api/users/${String(users.N.accountId)}`, { resetTwoFactor: true });
  check('set semula 2FA sendiri melalui laluan admin: 409', [ownReset.status, ownReset.body.code], [409, 'two_factor_reset_self']);
  check('2FA N kekal', (await prisma.userAccount.findUnique({ where: { id: users.N.accountId } }))?.totpSecretEncrypted !== null, true);

  await app.close();
} finally {
  // The policy row exactly as it was.
  await prisma.setting.deleteMany({ where: { key: TWO_FACTOR_SETTING_KEY } });
  if (saved !== null) {
    await prisma.setting.create({
      data: { key: saved.key, value: saved.value as never, secret: saved.secret, updatedBy: saved.updatedBy },
    });
  }
  invalidatePolicy();
  const staffIds = created.staff;
  const accounts = await prisma.userAccount.findMany({ where: { staffId: { in: staffIds } }, select: { id: true } });
  const accountIds = accounts.map((row) => row.id);
  await prisma.session.deleteMany({ where: { accountId: { in: accountIds } } });
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  const after = await prisma.setting.findUnique({ where: { key: TWO_FACTOR_SETTING_KEY } });
  check('baris dasar 2FA dipulihkan seperti asal', after === null ? null : after.value, saved === null ? null : saved.value);
  check('akaun ujian dibuang', await prisma.staff.count({ where: { id: { in: staffIds } } }), 0);
  await disconnectDb();
}

console.log(`\n${passes} lulus, ${failures} gagal`);
process.exit(failures === 0 ? 0 : 1);
