/**
 * Sign-in in two steps: email and password first, the 2FA code only when the server asks for it.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-login-dua-langkah.mts
 *   node node_modules/tsx/dist/cli.mjs scripts/test-login-dua-langkah.mts --tanpa-db
 *
 * `--tanpa-db` runs only the parts that need no database: the page's step logic, the labels, and
 * what the page's source does and does not contain. The full run also checks, against the real
 * `login()` with test accounts whose passwords and authenticator secrets are made up here and never
 * printed, in both policies:
 *
 *   - A wrong password NEVER answers `totp_required`, for an account with 2FA or without, nor for
 *     an email that has no account, and it still counts towards the lockout.
 *   - The right password on an account with 2FA answers `totp_required`; the right code then signs
 *     in; a wrong code is refused and counts towards the lockout.
 *   - Optional: an admin without 2FA and a staff account sign in with the password alone.
 *   - Required: an admin without 2FA is still refused (`totp_setup_required`).
 *   - A locked account is refused as locked even with the right password: never asked for a code.
 *
 * The policy row is put back exactly as it was, and everything created is removed.
 */
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';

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

const withoutDb = process.argv.includes('--tanpa-db');

// ---------------------------------------------------------------------------
section('Langkah halaman (tulen)');
const flowModule = await import('../apps/web/src/pages/login-flow.js');
const { LOGIN_START, TOTP_REQUIRED, afterCredentialEdit, afterRefusal, loginPayload } = flowModule;

check('mula di langkah 1 tanpa notis kod', LOGIN_START, { step: 'credentials', askForCode: false });
const asked = afterRefusal(LOGIN_START, TOTP_REQUIRED);
check('totp_required: ke langkah kod, notis biasa, bukan ralat', asked, { flow: { step: 'code', askForCode: true }, showError: false });
check('kata laluan salah (unauthorized) di langkah 1: kekal langkah 1, ralat', afterRefusal(LOGIN_START, 'unauthorized'), { flow: LOGIN_START, showError: true });
check('akaun dikunci (forbidden) di langkah 1: kekal langkah 1, ralat', afterRefusal(LOGIN_START, 'forbidden'), { flow: LOGIN_START, showError: true });
check('totp_setup_required di langkah 1: kekal langkah 1, ralat', afterRefusal(LOGIN_START, 'totp_setup_required'), { flow: LOGIN_START, showError: true });
check('pelayan tidak dapat dihubungi: kekal, ralat', afterRefusal(LOGIN_START, undefined), { flow: LOGIN_START, showError: true });
check('kod salah di langkah kod: kekal di langkah kod, ralat', afterRefusal(asked.flow, 'unauthorized'), { flow: asked.flow, showError: true });
check('dikunci semasa langkah kod: kekal di langkah kod, ralat', afterRefusal(asked.flow, 'forbidden'), { flow: asked.flow, showError: true });
check('ubah email/kata laluan di langkah kod: kembali ke langkah 1', afterCredentialEdit(asked.flow), LOGIN_START);
check('ubah email/kata laluan di langkah 1: objek sama (tiada render semula)', afterCredentialEdit(LOGIN_START) === LOGIN_START, true);
const typed = { email: 'a@b.invalid', password: 'rahsia', totp: '123456' };
check('langkah 1 tidak menghantar kod walaupun medan kod pernah diisi', loginPayload(LOGIN_START, typed), { email: typed.email, password: typed.password });
check('langkah kod menghantar email, kata laluan dan kod yang sama', loginPayload(asked.flow, typed), typed);

// ---------------------------------------------------------------------------
section('Label BM dan EN (tulen)');
const { LABELS } = await import('@attendance/shared');
const EN_SETS = await import('./translations/en.js');
const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_SETS));
const BM = LABELS as Record<string, string>;
for (const key of ['login.totp.prompt', 'login.totp', 'login.error.totp']) {
  check(`${key}: ada BM dan EN yang berbeza`, Boolean(BM[key] && EN[key] && BM[key] !== EN[key]), true);
}

// ---------------------------------------------------------------------------
section('Sumber halaman (tulen)');
const page = readFileSync(new URL('../apps/web/src/pages/LoginPage.tsx', import.meta.url), 'utf8');
check('medan kod hanya dipapar pada langkah kod', /flow\.step === 'code' && \(/.test(page) && page.indexOf("flow.step === 'code' && (") < page.indexOf('name="totp"'), true);
check('satu medan kod sahaja', page.split('name="totp"').length - 1, 1);
check('medan kod difokus apabila muncul (autoFocus)', /name="totp"[\s\S]{0,400}autoFocus/.test(page), true);
check('notis kod ialah role="status" (bukan role="alert")', /role="status"[\s\S]{0,300}login\.totp\.prompt/.test(page), true);
check('halaman tidak membaca mod 2FA (tiada twoFactor/security-config)', /twoFactor|security-config|twoFactorMode/.test(page), false);
check('petunjuk lama "biarkan kosong" tidak lagi dipapar', page.includes('login.totp.hintAny'), false);

if (withoutDb) {
  console.log(`\n${passes} lulus, ${failures} gagal (tanpa pangkalan data: bahagian login() sebenar TIDAK dijalankan)`);
  process.exit(failures === 0 ? 0 : 1);
}

// ---------------------------------------------------------------------------
const { generateSync } = await import('otplib');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError } = await import('../apps/server/src/http.js');
const { createTotpSecret, hashPassword, login } = await import('../apps/server/src/auth/service.js');
const { TWO_FACTOR_SETTING_KEY, invalidatePolicy } = await import('../apps/server/src/security/policy.js');

const prisma = db();
const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const secret = () => randomBytes(18).toString('base64url');

section('Akaun ujian');
const saved = await prisma.setting.findUnique({ where: { key: TWO_FACTOR_SETTING_KEY } });
type Who = 'E' | 'N' | 'S';
const plan: Record<Who, { accountType: 'admin' | 'staff'; enrolled: boolean }> = {
  E: { accountType: 'admin', enrolled: true },
  N: { accountType: 'admin', enrolled: false },
  S: { accountType: 'staff', enrolled: false },
};
const users = {} as Record<Who, { accountId: number; email: string; password: string; totpSecret: string | null }>;
const created = { roles: [] as number[], staff: [] as number[] };

try {
  const role = await prisma.role.create({ data: { name: `Ujian log masuk 2 langkah ${stamp}`, permissions: {} } });
  created.roles.push(role.id);
  for (const who of Object.keys(plan) as Who[]) {
    const p = plan[who];
    const staff = await prisma.staff.create({ data: { employeeNo: `L2-${who}-${stamp}`, fullName: `Ujian Log Masuk ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const email = `ujian-l2-${who.toLowerCase()}-${stamp}@ujian.invalid`;
    const password = secret();
    const totp = p.enrolled ? createTotpSecret(email) : null;
    const account = await prisma.userAccount.create({
      data: {
        staffId: staff.id,
        email,
        roleId: role.id,
        accountType: p.accountType,
        status: 'active',
        passwordHash: await hashPassword(password),
        totpSecretEncrypted: totp?.encrypted ?? null,
        totpConfirmedAt: totp ? new Date() : null,
      },
    });
    users[who] = { accountId: account.id, email, password, totpSecret: totp?.secret ?? null };
  }
  check('tiga akaun ujian dicipta', Object.keys(users).length, 3);

  const attempt = async (input: { email: string; password: string; totp?: string }): Promise<unknown> => {
    try {
      const result = await login(input);
      const owner = await prisma.userAccount.findUnique({ where: { email: input.email.toLowerCase() }, select: { id: true } });
      if (owner) await prisma.session.deleteMany({ where: { accountId: owner.id } });
      return result.token.length > 20 ? 'ok' : 'tiada token';
    } catch (error) {
      return error instanceof HttpError ? [error.status, error.code] : String(error);
    }
  };
  const as = (who: Who, extra: { password?: string; totp?: string } = {}) =>
    attempt({ email: users[who].email, password: extra.password ?? users[who].password, ...(extra.totp === undefined ? {} : { totp: extra.totp }) });
  const code = (who: Who) => generateSync({ secret: users[who].totpSecret ?? '' });
  const wrongCode = (who: Who) => code(who).split('').map((digit) => String((Number(digit) + 5) % 10)).join('');
  const failed = async (who: Who) => (await prisma.userAccount.findUnique({ where: { id: users[who].accountId } }))?.failedLoginCount;
  const clearLock = (who: Who) => prisma.userAccount.update({ where: { id: users[who].accountId }, data: { failedLoginCount: 0, lockedUntil: null } });
  const setMode = async (mode: 'optional' | 'required') => {
    await prisma.setting.upsert({ where: { key: TWO_FACTOR_SETTING_KEY }, create: { key: TWO_FACTOR_SETTING_KEY, value: mode }, update: { value: mode } });
    invalidatePolicy();
  };
  const isTotpRequired = (result: unknown) => Array.isArray(result) && result[1] === 'totp_required';

  for (const mode of ['optional', 'required'] as const) {
    section(`Mod ${mode === 'optional' ? 'Pilihan' : 'Wajib'}`);
    await setMode(mode);
    for (const who of Object.keys(plan) as Who[]) await clearLock(who);

    // Wrong password: never totp_required, whoever it is.
    for (const who of Object.keys(plan) as Who[]) {
      const before = await failed(who);
      const result = await as(who, { password: `${users[who].password}x` });
      check(`${who}: kata laluan salah -> 401 unauthorized, bukan totp_required`, [result, isTotpRequired(result)], [[401, 'unauthorized'], false]);
      check(`${who}: kata laluan salah dikira untuk kunci akaun`, (await failed(who)) ?? 0, (before ?? 0) + 1);
      // Also with a code attached: the password is checked first, the code is never looked at.
      const withCode = await as(who, { password: `${users[who].password}x`, totp: '123456' });
      check(`${who}: kata laluan salah + kod -> tetap unauthorized`, withCode, [401, 'unauthorized']);
      await clearLock(who);
    }
    const ghost = await attempt({ email: `tiada-${stamp}@ujian.invalid`, password: 'apa-apa', totp: '123456' });
    check('email tanpa akaun -> 401 unauthorized, bukan totp_required', ghost, [401, 'unauthorized']);

    // Account with 2FA.
    check('E: kata laluan betul tanpa kod -> 401 totp_required', await as('E'), [401, 'totp_required']);
    check('E: totp_required tidak dikira sebagai cubaan gagal', (await failed('E')) ?? 0, 0);
    const beforeWrong = (await failed('E')) ?? 0;
    check('E: kod salah -> 401 unauthorized (kekal di langkah kod)', await as('E', { totp: wrongCode('E') }), [401, 'unauthorized']);
    check('E: kod salah dikira untuk kunci akaun', (await failed('E')) ?? 0, beforeWrong + 1);
    check('E: kod betul -> masuk', await as('E', { totp: code('E') }), 'ok');

    // Accounts without 2FA.
    check(
      mode === 'optional' ? 'N: admin tanpa 2FA terus masuk tanpa kod' : 'N: admin tanpa 2FA ditolak (totp_setup_required)',
      await as('N'),
      mode === 'optional' ? 'ok' : [403, 'totp_setup_required'],
    );
    check('S: akaun staf terus masuk tanpa kod', await as('S'), 'ok');

    // A locked account is refused as locked, never moved on to the code.
    await prisma.userAccount.update({ where: { id: users.E.accountId }, data: { lockedUntil: new Date(Date.now() + 600_000) } });
    const locked = await as('E');
    check('E dikunci + kata laluan betul -> 403, bukan totp_required', [Array.isArray(locked) ? locked[0] : locked, isTotpRequired(locked)], [403, false]);
    const lockedWithCode = await as('E', { totp: code('E') });
    check('E dikunci + kod betul -> tetap 403', Array.isArray(lockedWithCode) ? lockedWithCode[0] : lockedWithCode, 403);
    await clearLock('E');
  }
} finally {
  await prisma.setting.deleteMany({ where: { key: TWO_FACTOR_SETTING_KEY } });
  if (saved !== null) {
    await prisma.setting.create({ data: { key: saved.key, value: saved.value as never, secret: saved.secret, updatedBy: saved.updatedBy } });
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
