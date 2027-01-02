/**
 * Two tenants on one server: everything one of them can do, and nothing of the other's it can see.
 *
 *   node --env-file=<env> node_modules/tsx/dist/cli.mjs scripts/test-multi-tenant.mts
 *
 * Needs `CONTROL_DATABASE_URL` pointing at an EMPTY database whose name starts with `ujian`, and a
 * database account that may create databases named after it. `DATABASE_URL` should not work: a
 * request that ever fell back to it must fail here rather than pass. The databases made here are
 * dropped at the end. Run `npm run build:tenant-assets` first.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

let failures = 0;
let passes = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes += 1;
  else failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) console.log(`         dijangka: ${JSON.stringify(expected)}\n         sebenar : ${JSON.stringify(actual)}`);
}
const section = (title: string): void => console.log(`\n${title}`);

const controlName = new URL(process.env['CONTROL_DATABASE_URL'] ?? 'mysql://x/x').pathname.slice(1);
if (!controlName.startsWith('ujian')) throw new Error('CONTROL_DATABASE_URL must name a database starting with "ujian"');

const { generateSync } = await import('otplib');
const { buildApp } = await import('../apps/server/src/app.js');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { createAdministrator } = await import('../apps/server/src/tenant/administrators.js');
const { TenantRequiredError, perTenant, runInTenant, storagePath } = await import('../apps/server/src/tenant/context.js');
const control = await import('../apps/server/src/tenant/control.js');
const { everyTenant } = await import('../apps/server/src/tenant/every.js');
const { migrateTenant } = await import('../apps/server/src/tenant/provision.js');
const { hashAppToken } = await import('../apps/server/src/mobile/tokens.js');

await control.prepareControl();
const [already] = await control.controlRows<{ n: number }>('SELECT COUNT(*) AS n FROM tenants');
if ((already?.n ?? 0) > 0) throw new Error('The central database is not empty');

const app = await buildApp();
type Body = any; // eslint-disable-line @typescript-eslint/no-explicit-any
interface Answer { status: number; body: Body; cookie: string | null; headers: Record<string, unknown> }
let address = 1;
async function ask(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  options: { cookie?: string | null; payload?: unknown; headers?: Record<string, string> } = {},
): Promise<Answer> {
  const response = await app.inject({
    method,
    url,
    // A different address each time: the limits per address are not what is tested here.
    remoteAddress: `10.0.${String((address >> 8) & 255)}.${String(address++ & 255)}`,
    headers: {
      ...(options.cookie ? { cookie: `attendance_session=${options.cookie}` } : {}),
      ...(options.headers ?? {}),
    },
    ...(options.payload === undefined ? {} : { payload: options.payload as object }),
  });
  let body: Body = response.body;
  try { body = JSON.parse(response.body); } catch { /* text */ }
  const set = response.cookies.find((each) => each.name === 'attendance_session');
  return { status: response.statusCode, body, cookie: set?.value ?? null, headers: response.headers };
}

const ADMIN = { name: 'Aida Administrator', email: 'aida@pusat.invalid', password: 'Kata-Laluan-Pusat-1' };
const OWNER_PASSWORD = 'Kata-Laluan-Pemilik-1';

try {
  // -------------------------------------------------------------------------
  section('Administrator');
  const { totpKey } = await createAdministrator({ ...ADMIN, twoFactor: true });
  const code = (): string => generateSync({ secret: totpKey ?? '' });
  const login = (email: string, password: string, totp?: string) =>
    ask('POST', '/api/auth/login', { payload: { email, password, ...(totp === undefined ? {} : { totp }) } });

  const wrong = await login(ADMIN.email, 'salah-salah');
  const nobody = await login('tiada@mana.invalid', 'salah-salah');
  check('kata laluan salah dan emel tidak wujud menjawab sama', [wrong.status, wrong.body], [nobody.status, nobody.body]);
  const asks = await login(ADMIN.email, ADMIN.password);
  check('kata laluan betul: minta kod 2FA', [asks.status, asks.body.code, asks.cookie], [401, 'totp_required', null]);
  check('kod 2FA salah ditolak', (await login(ADMIN.email, ADMIN.password, '000000')).status, 401);
  const inside = await login(ADMIN.email, ADMIN.password, code());
  check('kod betul: masuk sebagai Administrator', [inside.status, inside.body.user, inside.body.administrator?.name], [200, null, ADMIN.name]);
  const admin = inside.cookie;
  check('/api/auth/me Administrator', (await ask('GET', '/api/auth/me', { cookie: admin })).body.administrator?.email, ADMIN.email);
  check('Administrator di luar tenant tidak membaca data tenant', (await ask('GET', '/api/staff', { cookie: admin })).status, 401);
  check('senarai tenant tanpa sesi ditolak', (await ask('GET', '/api/administrator/tenants')).status, 401);
  check('tiada tenant lagi', (await ask('GET', '/api/administrator/tenants', { cookie: admin })).body, { tenants: [] });

  // -------------------------------------------------------------------------
  section('Cipta tenant');
  const create = (name: string, ownerEmail: string, locale = 'en', holidayState: string | null = 'swk') =>
    ask('POST', '/api/administrator/tenants', {
      cookie: admin,
      payload: { name, type: 'company', registrationNo: '', locale, ownerName: `Pemilik ${name}`, ownerEmail, leaveTypes: true, holidayState },
    });
  const madeA = await create('Alfa Sdn Bhd', 'pemilik@alfa.invalid');
  const madeB = await create('Beta Berhad', 'pemilik@beta.invalid', 'ms', null);
  check('dua tenant dicipta', [madeA.status, madeB.status], [200, 200]);
  if (madeA.status !== 200) console.log(madeA.body);
  check('emel yang sama ditolak', (await create('Gama', 'pemilik@alfa.invalid')).status, 409);
  check('nama yang sama ditolak', (await create('Alfa Sdn Bhd', 'lain@alfa.invalid')).status, 409);
  check('emel Administrator ditolak', (await create('Delta', ADMIN.email)).status, 409);
  const A = await control.tenantOrFail(madeA.body.tenant.id);
  const B = await control.tenantOrFail(madeB.body.tenant.id);
  check('pangkalan data berasingan', [A.databaseName, B.databaseName], [`${controlName}_t${String(A.id)}`, `${controlName}_t${String(B.id)}`]);
  check('belum menerima jemputan: Pending', [A.status, B.status], ['pending', 'pending']);
  const holidays = (tenant: typeof A) => runInTenant(tenant, () => db().holiday.count());
  check('cuti umum hanya jika negeri dipilih', [(await holidays(A)) > 20, await holidays(B)], [true, 0]);
  check('jenis cuti dan pola kerja ada', await runInTenant(A, async () => [(await db().leaveType.count()) > 0, await db().workPattern.count()]), [true, 1]);
  const defaultLocale = (tenant: typeof A) => runInTenant(tenant, () => db().translationLocale.findFirst({ where: { isDefault: true } }).then((row) => row?.code));
  check('bahasa lalai ikut pilihan', [await defaultLocale(A), await defaultLocale(B)], ['en', 'ms']);
  const english = (key: string) => runInTenant(A, () => db().translationValue.findFirst({ where: { locale: 'en', label: { key } } }));
  await runInTenant(A, async () => {
    await db().translationValue.updateMany({ where: { locale: 'en', label: { key: 'login.title' } }, data: { text: 'Ditukar tenant' } });
    await db().translationValue.deleteMany({ where: { locale: 'en', label: { key: 'login.email' } } });
  });
  await migrateTenant(A);
  check('naik taraf: perkataan baharu ditambah, yang ditukar tenant kekal', [(await english('login.email')) !== null, (await english('login.title'))?.text], [true, 'Ditukar tenant']);
  check('migrasi boleh diulang tanpa mengubah data', await runInTenant(A, () => db().staff.count()), 2);

  section('Gagal mencipta: tiada yang tertinggal');
  const nextId = B.id + 3; // two refused before the row, so the next number is not certain: make the clash for several
  const taken = [B.id + 1, B.id + 2, nextId, B.id + 4].map((id) => `${controlName}_t${String(id)}`);
  for (const name of taken) await control.controlPool().query(`CREATE DATABASE \`${name}\``);
  const clash = await create('Epsilon', 'pemilik@epsilon.invalid');
  check('pangkalan data sudah wujud: gagal', clash.status >= 500, true);
  const left = await control.controlRows<{ n: number }>("SELECT COUNT(*) AS n FROM tenants WHERE name = 'Epsilon'");
  const leftEmail = await control.controlRows<{ n: number }>("SELECT COUNT(*) AS n FROM tenant_emails WHERE email LIKE '%epsilon%'");
  check('baris dan emel dibuang', [left[0]?.n, leftEmail[0]?.n], [0, 0]);
  const still = await control.controlRows<Record<string, string>>('SHOW DATABASES');
  const names = still.map((row) => Object.values(row)[0]);
  check('pangkalan data orang lain tidak dipadam', taken.every((name) => names.includes(name)), true);
  for (const name of taken) await control.controlPool().query(`DROP DATABASE \`${name}\``);

  // -------------------------------------------------------------------------
  section('Jemputan pemilik');
  const tokenOf = (answer: Answer): string => String(answer.body.invitation?.link ?? answer.body.link).split('/').pop() ?? '';
  const first = tokenOf(madeA);
  check('pautan dipapar apabila tiada pelayan emel', [madeA.body.invitation.sent, first.length > 30], [false, true]);
  check('pemilik belum boleh masuk', (await login('pemilik@alfa.invalid', OWNER_PASSWORD)).status, 401);
  const again = tokenOf(await ask('POST', `/api/administrator/tenants/${String(A.id)}/invitation`, { cookie: admin }));
  check('jemputan baharu mematikan yang lama', (await ask('GET', `/api/jemputan/${first}`)).status, 404);
  const shown = await ask('GET', `/api/jemputan/${again}`);
  check('halaman jemputan', [shown.body.organisation, shown.body.email], ['Alfa Sdn Bhd', 'pemilik@alfa.invalid']);
  check('kata laluan pendek ditolak', (await ask('POST', `/api/jemputan/${again}`, { payload: { password: 'abc' } })).status, 400);
  check('kata laluan diterima', (await ask('POST', `/api/jemputan/${again}`, { payload: { password: OWNER_PASSWORD } })).status, 200);
  check('pautan sekali guna', (await ask('POST', `/api/jemputan/${again}`, { payload: { password: OWNER_PASSWORD } })).status, 404);
  await ask('POST', `/api/jemputan/${tokenOf(madeB)}`, { payload: { password: OWNER_PASSWORD } });
  const listed = (await ask('GET', '/api/administrator/tenants', { cookie: admin })).body.tenants;
  check('status menjadi Active, akaun sokongan tidak dikira', listed.map((t: Body) => [t.name, t.status, t.staff, t.terminals]), [['Alfa Sdn Bhd', 'active', 1, 0], ['Beta Berhad', 'active', 1, 0]]);

  // -------------------------------------------------------------------------
  section('Pengasingan: web');
  const inA = await login('pemilik@alfa.invalid', OWNER_PASSWORD);
  const inB = await login('pemilik@beta.invalid', OWNER_PASSWORD);
  check('kedua-dua pemilik masuk', [inA.status, inB.status, inA.body.user?.fullName], [200, 200, 'Pemilik Alfa Sdn Bhd']);
  const a = inA.cookie ?? '';
  const b = inB.cookie ?? '';
  const made = await ask('POST', '/api/staff', { cookie: a, payload: { employeeNo: '777', fullName: 'Rahsia Alfa' } });
  check('Alfa menambah staf', made.status, 200);
  const people = async (cookie: string) => (await ask('GET', '/api/staff?pageSize=100', { cookie })).body;
  const seenA = JSON.stringify(await people(a));
  const seenB = JSON.stringify(await people(b));
  check('Alfa nampak stafnya, Beta tidak', [seenA.includes('Rahsia Alfa'), seenB.includes('Rahsia Alfa')], [true, false]);
  check('akaun sokongan tidak dalam senarai staf', seenA.includes('PINTAMS-ADMIN') || seenB.includes('PINTAMS-ADMIN'), false);
  const users = JSON.stringify((await ask('GET', '/api/users?accountType=admin', { cookie: a })).body);
  check('akaun sokongan tidak dalam senarai pengguna', [users.includes('pemilik@alfa.invalid'), users.includes('pintams.invalid'), users.includes('beta.invalid')], [true, false, false]);
  const swapped = a.replace(/^t\d+\./, `t${String(B.id)}.`);
  check('menukar nombor tenant dalam kuki: ditolak', (await ask('GET', '/api/staff', { cookie: swapped })).status, 401);
  check('membuang awalan kuki: ditolak', (await ask('GET', '/api/staff', { cookie: a.replace(/^t\d+\./, '') })).status, 401);
  check('token tenant sebagai Administrator: ditolak', (await ask('GET', '/api/administrator/tenants', { cookie: a.replace(/^t\d+\./, 'a.') })).status, 401);
  check('pemilik tidak boleh membuka skrin Administrator', (await ask('GET', '/api/administrator/tenants', { cookie: a })).status, 401);
  check('pemilik tidak boleh masuk tenant lain', (await ask('POST', `/api/administrator/tenants/${String(B.id)}/enter`, { cookie: a })).status, 401);

  const mixed = await Promise.all(Array.from({ length: 40 }, (_, i) => ask('GET', '/api/auth/me', { cookie: i % 2 === 0 ? a : b })));
  check('40 permintaan serentak tidak bercampur', mixed.every((each, i) => each.body.user?.email === (i % 2 === 0 ? 'pemilik@alfa.invalid' : 'pemilik@beta.invalid')), true);

  section('Pengasingan: emel akaun pengguna');
  const roleOf = (tenant: typeof A) => runInTenant(tenant, () => db().role.findFirstOrThrow({ where: { name: 'Super Admin' } }).then((row) => row.id));
  const staffA = await runInTenant(A, () => db().staff.findUniqueOrThrow({ where: { employeeNo: '777' } }));
  const userBody = async (tenant: typeof A, staffId: number, email: string) => ({ staffId, email, accountType: 'staff', roleId: await roleOf(tenant), password: OWNER_PASSWORD });
  const clashing = await ask('POST', '/api/users', { cookie: a, payload: await userBody(A, staffA.id, 'pemilik@beta.invalid') });
  check('emel milik tenant lain ditolak', clashing.status, 409);
  const madeUser = await ask('POST', '/api/users', { cookie: a, payload: await userBody(A, staffA.id, 'rahsia@alfa.invalid') });
  check('akaun baharu dibuat', madeUser.status, 200);
  if (madeUser.status !== 200) console.log(madeUser.body);
  check('emel baharu tahu tenantnya', (await control.tenantForEmail('Rahsia@Alfa.invalid'))?.id, A.id);

  section('Pengasingan: fail');
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const boundary = 'x-ujian';
  const upload = await app.inject({
    method: 'POST', url: '/api/branding/logo', headers: { cookie: `attendance_session=${a}`, 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="l.png"\r\nContent-Type: image/png\r\n\r\n`), png, Buffer.from(`\r\n--${boundary}--\r\n`)]),
  });
  check('Alfa memuat naik logo', upload.statusCode, 200);
  check('logo Alfa untuk Alfa sahaja', [(await ask('GET', '/api/branding/logo', { cookie: a })).status, (await ask('GET', '/api/branding/logo', { cookie: b })).status, (await ask('GET', '/api/branding/logo')).status], [200, 404, 404]);
  const folder = (tenant: typeof A) => runInTenant(tenant, () => storagePath('branding'));
  check('disimpan dalam folder tenant', [readdirSync(folder(A)).length, existsSync(folder(B)), folder(A).includes(`/tenants/${A.slug}/`)], [1, false, true]);

  section('Pengasingan: API awam');
  const enableApi = (tenant: typeof A) => runInTenant(tenant, () => db().apiConfig.upsert({ where: { id: 1 }, create: { id: 1, enabled: true }, update: { enabled: true } }));
  await enableApi(A);
  await enableApi(B);
  const issued = await ask('POST', '/api/api-tokens', { cookie: a, payload: { name: 'ujian', scopes: ['staff.directory:view'] } });
  const key = { authorization: `Bearer ${String(issued.body.token)}` };
  const api = await ask('GET', '/api/public/staff', { headers: key });
  check('token Alfa membaca staf Alfa', [api.status, JSON.stringify(api.body).includes('Rahsia Alfa'), JSON.stringify(api.body).includes('Beta')], [200, true, false]);
  check('token rekaan ditolak', (await ask('GET', '/api/public/staff', { headers: { authorization: 'Bearer hka_rekaan' } })).status, 404);

  section('Pengasingan: terminal');
  const terminal = { vendor: 'zkteco', protocol: 'ta-push', name: 'Pintu', host: '192.168.1.50', port: 80, serialNumber: 'SN-ALFA-1' };
  const addDevice = (tenant: typeof A, serialNumber: string, name: string) =>
    runInTenant(tenant, () => db().device.create({ data: { ...terminal, serialNumber, name } as never }));
  const deviceA = await addDevice(A, 'SN-ALFA-1', 'Pintu Alfa');
  const deviceB = await addDevice(B, 'SN-BETA-1', 'Pintu Beta');
  check('nombor id terminal memang sama dalam dua tenant', deviceA.id, deviceB.id);
  const { orgOffsetMinutes } = await import('../apps/server/src/time/calendar.js').catch(() => ({ orgOffsetMinutes: () => 480 }));
  const local = new Date(Date.now() - 60_000 + orgOffsetMinutes() * 60_000).toISOString().slice(0, 19).replace('T', ' ');
  const scan = (serial: string) =>
    ask('POST', `/iclock/cdata?SN=${serial}&table=ATTLOG&Stamp=1`, { headers: { 'content-type': 'text/plain' }, payload: `777\t${local}\t0\t1\t0\t0\t0\n` });
  const sent = await scan('SN-ALFA-1');
  check('scan diterima', [sent.status, String(sent.body).startsWith('OK')], [200, true]);
  const raw = (tenant: typeof A) => runInTenant(tenant, () => db().rawEvent.count());
  check('scan masuk ke Alfa sahaja', [await raw(A), await raw(B)], [1, 0]);
  const twice = await ask('POST', '/api/devices', { cookie: b, payload: { ...terminal, name: 'Curi', serialNumber: 'SN-ALFA-1' } });
  check('Beta tidak boleh mendaftar siri milik Alfa', [twice.status, JSON.stringify(twice.body).includes('Alfa')], [409, false]);
  check('siri tidak berdaftar ditolak', (await scan('SN-TIADA')).status, 404);

  const digest = (username: string, password: string, challenge: string) => {
    const md5 = (text: string): string => createHash('md5').update(text).digest('hex');
    const pick = (name: string): string => new RegExp(`${name}="([^"]*)"`).exec(challenge)?.[1] ?? '';
    const [realm, nonce] = [pick('realm'), pick('nonce')];
    const response = md5(`${md5(`${username}:${realm}:${password}`)}:${nonce}:00000001:abc:auth:${md5('POST:/hik/events')}`);
    return `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="/hik/events", qop=auth, nc=00000001, cnonce="abc", response="${response}"`;
  };
  const push = async (username: string, password: string): Promise<number> => {
    const challenge = String((await ask('POST', '/hik/events', { headers: { 'content-type': 'application/json' }, payload: '{}' })).headers['www-authenticate']);
    return (await ask('POST', '/hik/events', { headers: { 'content-type': 'application/json', authorization: digest(username, password, challenge) }, payload: '{}' })).status;
  };
  const [credA, credB] = [control.ingestCredentials(A), control.ingestCredentials(B)];
  check('kelayakan push berbeza setiap tenant', credA.password === credB.password, false);
  check('push dengan kelayakan sendiri melepasi pengesahan', (await push(credA.username, credA.password)) !== 401, true);
  check('push dengan nama Beta dan kata laluan Alfa ditolak', await push(credB.username, credA.password), 401);
  check('kelayakan lama satu organisasi ditolak', await push(process.env['INGEST_USERNAME'] ?? 'hikpush', process.env['INGEST_PASSWORD'] ?? ''), 401);

  section('Pengasingan: penyambung dan telefon');
  check('penyambung tidak dikenali', (await ask('GET', '/agent/work', { headers: { authorization: 'Bearer hkg_rekaan' } })).status, 401);
  check('token aplikasi rekaan', (await ask('GET', '/api/profile', { headers: { authorization: 'Bearer hkm_rekaan' } })).status, 401);
  check('emel aplikasi tidak dikenali', (await ask('POST', '/api/app/token', { payload: { clientId: 'x', email: 'tiada@mana.invalid', password: 'abcdefgh', installationId: '11111111-1111-4111-8111-111111111111', platform: 'android', appVersion: '1.0.0', deviceModel: 'x' } })).status >= 400, true);
  check('mencari token aplikasi yang tiada', await control.locate('appAccess', hashAppToken('hkm_rekaan')), null);

  // -------------------------------------------------------------------------
  section('Kerja latar dan ingatan');
  let refused = false;
  try { db(); } catch (error) { refused = error instanceof TenantRequiredError; }
  check('db() tanpa tenant ditolak', refused, true);
  const memory = perTenant(() => new Map<string, string>());
  runInTenant(A, () => memory.set('x', 'alfa'));
  check('ingatan sementara tidak dikongsi', [runInTenant(A, () => memory.get('x')), runInTenant(B, () => memory.get('x') ?? null)], ['alfa', null]);
  const visited: string[] = [];
  const failure = await everyTenant('ujian', async () => {
    const name = (await db().setting.findUniqueOrThrow({ where: { key: 'organisation.name' } })).value as string;
    visited.push(name);
    if (name.startsWith('Alfa')) throw new Error('sengaja');
  });
  check('satu tenant gagal, yang lain tetap jalan', [visited.sort(), (failure as Error).message], [['Alfa Sdn Bhd', 'Beta Berhad'], 'sengaja']);

  // -------------------------------------------------------------------------
  section('Lawatan Administrator');
  check('masuk Alfa', (await ask('POST', `/api/administrator/tenants/${String(A.id)}/enter`, { cookie: admin })).status, 200);
  const me = (await ask('GET', '/api/auth/me', { cookie: admin })).body;
  check('bar lawatan', [me.managing?.name, me.administrator?.name, me.user?.fullName], ['Alfa Sdn Bhd', ADMIN.name, `${ADMIN.name} (Administrator)`]);
  check('nampak staf Alfa', JSON.stringify((await ask('GET', '/api/staff?pageSize=100', { cookie: admin })).body).includes('Rahsia Alfa'), true);
  check('aduan sulit ditolak', (await ask('GET', '/api/aduan', { cookie: admin })).status, 403);
  check('tidak boleh mengubah profil akaun sokongan', (await ask('POST', '/api/profile/password', { cookie: admin, payload: { currentPassword: 'x', newPassword: 'y' } })).status, 403);
  check('membuat perubahan', (await ask('POST', '/api/staff', { cookie: admin, payload: { employeeNo: '778', fullName: 'Ditambah Administrator' } })).status, 200);
  await new Promise((done) => setTimeout(done, 100));
  const ownLog = () => runInTenant(A, () => db().activityLog.findMany({ where: { action: { startsWith: 'administrator.' } }, orderBy: { id: 'asc' } }).then((rows) => rows.map((row) => [row.action, row.actorLabel])));
  check('log tenant sendiri merekod lawatan', await ownLog(), [['administrator.enter', `${ADMIN.name} (Administrator)`]]);
  const open = (await ask('GET', '/api/administrator/visits', { cookie: admin })).body.visits;
  check('log akses: masih di dalam, 1 perubahan', open.map((v: Body) => [v.administrator, v.tenant, v.leftAt, v.changes]), [[ADMIN.name, 'Alfa Sdn Bhd', null, 1]]);
  await ask('POST', `/api/administrator/tenants/${String(B.id)}/enter`, { cookie: admin });
  check('masuk Beta menutup lawatan Alfa', (await ask('GET', '/api/administrator/visits', { cookie: admin })).body.visits.map((v: Body) => [v.tenant, v.leftAt === null]), [['Beta Berhad', true], ['Alfa Sdn Bhd', false]]);
  check('keluar juga dalam log Alfa', (await ownLog()).length, 2);
  check('di Beta tidak nampak Alfa', JSON.stringify((await ask('GET', '/api/staff?pageSize=100', { cookie: admin })).body).includes('Rahsia'), false);
  await ask('POST', '/api/administrator/leave', { cookie: admin });
  check('selepas keluar: tiada data tenant', (await ask('GET', '/api/staff', { cookie: admin })).status, 401);

  // -------------------------------------------------------------------------
  section('Gantung');
  const tenantUrl = `/api/administrator/tenants/${String(A.id)}`;
  check('butiran tenant', (({ status, staff, terminals, storedBytes }) => [status, staff, terminals, storedBytes])((await ask('GET', tenantUrl, { cookie: admin })).body), ['active', 3, 1, png.length]);
  check('gantung', (await ask('POST', `${tenantUrl}/suspend`, { cookie: admin })).status, 200);
  check('sesi sedia ada terhenti', (await ask('GET', '/api/staff', { cookie: a })).status, 401);
  check('log masuk ditolak', (await login('pemilik@alfa.invalid', OWNER_PASSWORD)).status, 403);
  check('API ditolak', (await ask('GET', '/api/public/staff', { headers: key })).status, 404);
  check('tenant lain tidak terjejas', (await ask('GET', '/api/staff', { cookie: b })).status, 200);
  const later = local.slice(0, 17) + (local.slice(17) === '59' ? '58' : '59');
  await ask('POST', '/iclock/cdata?SN=SN-ALFA-1&table=ATTLOG&Stamp=2', { headers: { 'content-type': 'text/plain' }, payload: `777\t${later}\t0\t1\t0\t0\t0\n` });
  check('terminal terus merekod', await raw(A), 2);
  check('pulihkan', (await ask('POST', `${tenantUrl}/restore`, { cookie: admin })).status, 200);
  check('boleh masuk semula', (await login('pemilik@alfa.invalid', OWNER_PASSWORD)).status, 200);

  section('Sebelum log masuk');
  const words = (await ask('GET', '/api/translations/public?locale=en')).body;
  check('perkataan log masuk', [words.locale, words.entries['login.title']?.text], ['en', 'Sign in']);
  check('kesihatan', (await ask('GET', '/api/health')).status, 200);

  section('Kunci akaun Administrator');
  for (let i = 0; i < 5; i += 1) await login(ADMIN.email, 'salah-salah');
  check('5 kali salah: dikunci walaupun kata laluan betul', (await login(ADMIN.email, ADMIN.password, code())).status, 403);
  check('log keluar', [(await ask('POST', '/api/auth/logout', { cookie: admin })).status, (await ask('GET', '/api/auth/me', { cookie: admin })).status], [200, 401]);
} finally {
  await app.close();
  await disconnectDb();
  for (const tenant of await control.controlRows<{ slug: string; database_name: string }>('SELECT slug, database_name FROM tenants')) {
    await control.controlPool().query(`DROP DATABASE IF EXISTS \`${tenant.database_name}\``);
    rmSync(resolve(process.env['STORAGE_DIR'] ?? 'storage', 'tenants', tenant.slug), { recursive: true, force: true });
  }
  for (const table of ['tenants', 'administrators', 'tenant_emails', 'access_visits', 'administrator_sessions', 'tenant_invitations']) {
    await control.controlPool().query(`DROP TABLE IF EXISTS ${table}`);
  }
  await control.closeControl();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
