/**
 * Phone app sign-in: access and refresh tokens, rotation with reuse detection, device binding, and
 * that the cookie path behaves exactly as before.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-mobile-tokens.mts
 *
 * Pure rules first, then the real routes behind the real auth hook (`registerAuthHooks`), with
 * accounts, sessions, an app client and a location created for the run and removed at the end. The
 * phone app settings are put back as they were. No password of an existing account is touched.
 */
import { createKit, check, finish, section } from './mobile-kit.mts';

const tokens = await import('../apps/server/src/mobile/tokens.js');
const settingsModule = await import('../apps/server/src/mobile/settings.js');

// ---------------------------------------------------------------------------
section('Peraturan tulen');
check(
  'banding versi: 1.2.10 > 1.2.9, 1.2 = 1.2.0, 2.0.0-beta = 2.0.0',
  [tokens.compareVersions('1.2.10', '1.2.9'), tokens.compareVersions('1.2', '1.2.0'), tokens.compareVersions('2.0.0-beta', '2.0.0')],
  [1, 0, 0],
);
check(
  'versi bawah minimum: tiada minimum = tidak; tiada versi = ya',
  [tokens.versionBelow('1.0.0', null), tokens.versionBelow(null, '1.0.0'), tokens.versionBelow('0.9.9', '1.0.0'), tokens.versionBelow('1.0.0', '1.0.0')],
  [false, true, true, false],
);
check(
  'laluan dibenarkan untuk token aplikasi: saya, profil, app, auth/me sahaja',
  ['/api/saya/punch', '/api/profile', '/api/profile/password', '/api/auth/me', '/api/app/logout', '/api/users', '/api/mobile/settings', '/api/dashboard', '/api/sayaX', '/api/profiles'].map(tokens.appPathAllowed),
  [true, true, true, true, true, false, false, false, false, false],
);
check(
  'hanya token akses aplikasi dibaca dari pengepala (bukan token API hka_, bukan token segar semula)',
  [tokens.readAppBearer('Bearer hkm_abc'), tokens.readAppBearer('Bearer hka_abc'), tokens.readAppBearer('Bearer hkr_abc'), tokens.readAppBearer(undefined), tokens.readAppBearer('Basic x')],
  ['hkm_abc', null, null, null, null],
);
check('cap kata laluan berubah bila hash berubah', tokens.passwordStamp('a') === tokens.passwordStamp('b'), false);
check('cap kata laluan 16 aksara heks', /^[0-9a-f]{16}$/.test(tokens.passwordStamp('x')), true);
const defaults = settingsModule.parseMobileSettings([]);
check('lalai: aplikasi, swafoto dan push MATI', [defaults.enabled, defaults.selfieEnabled, defaults.pushEnabled], [false, false, false]);
check('lalai: token akses 15 minit, segar semula 30 hari', [defaults.accessTtlMinutes, defaults.refreshTtlDays], [15, 30]);
const odd = settingsModule.parseMobileSettings([
  { key: 'refreshTtlDays', value: '18250' },
  { key: 'minAccuracyM', value: '0' },
  { key: 'enabled', value: 'yes' },
  { key: 'accessTtlMinutes', value: '30' },
]);
check('nilai pelik kembali ke lalai; "yes" bukan hidup; nilai sah diterima', [odd.refreshTtlDays, odd.minAccuracyM, odd.enabled, odd.accessTtlMinutes], [30, 100, false, 30]);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB ujian)');
const { authRoutes } = await import('../apps/server/src/auth/routes.js');
const { mobileRoutes } = await import('../apps/server/src/routes/mobile.js');
const { settingsRoutes } = await import('../apps/server/src/routes/settings.js');
const { selfRoutes } = await import('../apps/server/src/routes/self.js');
const { requireAuth } = await import('../apps/server/src/auth/plugin.js');
const { hashPassword } = await import('../apps/server/src/auth/service.js');
const { securityPolicy } = await import('../apps/server/src/security/policy.js');

const kit = await createKit({
  register: [
    authRoutes,
    mobileRoutes,
    settingsRoutes,
    selfRoutes,
    // A route outside the app's paths, standing for every back-office screen.
    async (app) => {
      app.get('/api/ujian-pejabat', { preHandler: requireAuth }, async (request) => ({ staffId: request.user?.staffId }));
    },
  ],
  rateLimit: true,
});
const { prisma, people } = kit;

try {
  section('  Dimatikan secara lalai');
  await kit.setMobile({ enabled: '0' });
  const install1 = kit.newInstallation();
  const off = await kit.login('staffA', install1);
  check('log masuk aplikasi ditolak bila aplikasi MATI', [off.status, off.body.code], [403, 'mobile_disabled']);
  const config = await kit.call('GET', `/api/app/config?clientId=${kit.clientId}`);
  check('konfigurasi menjawab dan berkata MATI', [config.status, config.body.enabled, config.body.features.selfie], [200, false, false]);

  section('  Laluan kuki tidak berubah');
  const meCookie = await kit.call('GET', '/api/auth/me', { as: 'staffA' });
  check('kuki: /api/auth/me 200 dengan staf sendiri', [meCookie.status, meCookie.body.user?.staffId], [200, people.staffA.staffId]);
  check('kuki tidak sah: 401 (seperti sebelum ini)', (await kit.call('GET', '/api/auth/me', { cookie: 'bukan-sesi' })).status, 401);
  check('tiada kuki, tiada token: 401', (await kit.call('GET', '/api/auth/me')).status, 401);
  check('kuki ke laluan pejabat: 200', (await kit.call('GET', '/api/ujian-pejabat', { as: 'staffA' })).status, 200);

  await kit.setMobile({ enabled: '1' });

  section('  Klien dan versi');
  check('clientId tidak dikenali ditolak', (await kit.login('staffA', install1, { clientId: 'app_tiada' })).body.code, 'client_inactive');
  check('platform tidak sepadan dengan klien ditolak', (await kit.login('staffA', install1, { platform: 'ios' })).body.code, 'client_inactive');
  const old = await kit.login('staffA', install1, { appVersion: '0.9.0' });
  check('versi lama: 426 app_outdated', [old.status, old.body.code], [426, 'app_outdated']);
  const badBody = await kit.call('POST', '/api/app/token', { payload: { clientId: kit.clientId, email: 'x', password: '' } });
  check('badan tidak sah: 400', badBody.status, 400);

  section('  Kata laluan dan kunci (kiraan sama dengan web)');
  const wrong = await kit.login('staffA', install1, { password: 'salah-sama-sekali' });
  check('kata laluan salah: 401 mesej umum', [wrong.status, wrong.body.error], [401, 'Emel atau kata laluan tidak betul']);
  const afterWrong = await prisma.userAccount.findUniqueOrThrow({ where: { id: people.staffA.accountId } });
  check('kiraan gagal akaun naik (kiraan yang sama digunakan web)', afterWrong.failedLoginCount, 1);
  const unknown = await kit.call('POST', '/api/app/token', {
    payload: { clientId: kit.clientId, email: `tiada-${kit.stamp}@ujian.invalid`, password: 'x', installationId: install1, platform: 'android', appVersion: '1.0.0' },
  });
  check('emel tidak wujud: mesej sama seperti kata laluan salah', [unknown.status, unknown.body.error], [401, 'Emel atau kata laluan tidak betul']);

  const { maxFailedLogins } = await securityPolicy();
  await prisma.userAccount.update({ where: { id: people.staffB.accountId }, data: { failedLoginCount: maxFailedLogins - 1 } });
  await kit.login('staffB', kit.newInstallation(), { password: 'salah' });
  const lockedApp = await kit.login('staffB', kit.newInstallation());
  check('cubaan terakhir mengunci akaun; aplikasi melaporkan kunci', [lockedApp.status, lockedApp.body.code], [403, 'account_locked']);
  const lockedWeb = await kit.call('POST', '/api/auth/login', { payload: { email: people.staffB.email, password: kit.password } });
  check('log masuk web juga terkunci (kunci dikongsi)', lockedWeb.status, 403);
  await prisma.userAccount.update({ where: { id: people.staffB.accountId }, data: { failedLoginCount: 0, lockedUntil: null } });

  const adminLogin = await kit.login('admin', kit.newInstallation());
  check('akaun pentadbir (perlu 2FA) tidak boleh guna aplikasi', [adminLogin.status, adminLogin.body.code], [403, 'admin_not_allowed']);

  section('  Log masuk dan ikatan peranti');
  const first = await kit.login('staffA', install1);
  check('log masuk berjaya', [first.status, first.body.tokenType, first.body.user?.staffId], [200, 'Bearer', people.staffA.staffId]);
  check('token akses hkm_, segar semula hkr_', [String(first.body.accessToken).startsWith('hkm_'), String(first.body.refreshToken).startsWith('hkr_')], [true, true]);
  const accessMs = Date.parse(first.body.accessExpiresAt) - Date.now();
  check('token akses tamat dalam ~15 minit', accessMs > 14 * 60_000 && accessMs <= 15 * 60_000, true);
  const boundA = await prisma.userAccount.findUniqueOrThrow({ where: { id: people.staffA.accountId } });
  check('akaun diikat pada pemasangan ini; kiraan gagal dikosongkan', [boundA.boundDeviceId, boundA.failedLoginCount], [install1, 0]);
  const stored = await prisma.appToken.findMany({ where: { accountId: people.staffA.accountId } });
  const storedText = JSON.stringify(stored);
  check(
    'hanya hash disimpan: token mentah tiada dalam pangkalan data',
    [storedText.includes(first.body.accessToken), storedText.includes(first.body.refreshToken), stored[0]?.accessTokenHash === tokens.hashAppToken(first.body.accessToken)],
    [false, false, true],
  );
  const otherPhone = await kit.login('staffA', kit.newInstallation());
  check('telefon lain ditolak dengan mesej jelas', [otherPhone.status, otherPhone.body.code, otherPhone.body.error], [409, 'device_mismatch', 'Akaun ini diikat pada telefon lain. Minta pentadbir set semula ikatan peranti.']);

  section('  Bearer menghasilkan request.user yang sama');
  const access1 = first.body.accessToken as string;
  const meBearer = await kit.call('GET', '/api/auth/me', { bearer: access1 });
  check('bearer: /api/auth/me 200', meBearer.status, 200);
  check('request.user dari bearer sama dengan dari kuki', JSON.stringify(meBearer.body.user), JSON.stringify(meCookie.body.user));
  check('bearer: laluan layan-diri /api/saya/tetapan 200', (await kit.call('GET', '/api/saya/tetapan', { bearer: access1 })).status, 200);
  check('bearer: laluan pejabat ditolak 401', (await kit.call('GET', '/api/ujian-pejabat', { bearer: access1 })).status, 401);
  check('bearer: skrin pentadbir telefon ditolak 401', (await kit.call('GET', '/api/mobile/settings', { bearer: access1 })).status, 401);
  check('bearer: senarai pengguna ditolak 401', (await kit.call('GET', '/api/users', { bearer: access1 })).status, 401);
  check('kuki tidak sah + bearer sah: 401 (kuki diutamakan, seperti sebelum ini)', (await kit.call('GET', '/api/auth/me', { bearer: access1, cookie: 'basi' })).status, 401);
  const both = await kit.call('GET', '/api/auth/me', { bearer: access1, as: 'staffB' });
  check('kuki sah + bearer orang lain: kuki menang', both.body.user?.staffId, people.staffB.staffId);
  check('token segar semula bukan token akses', (await kit.call('GET', '/api/auth/me', { bearer: first.body.refreshToken })).status, 401);

  section('  Putaran dan guna semula');
  const refreshed = await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: first.body.refreshToken } });
  check('segar semula: pasangan baharu', [refreshed.status, refreshed.body.accessToken !== access1], [200, true]);
  check('token akses lama mati selepas putaran', (await kit.call('GET', '/api/auth/me', { bearer: access1 })).status, 401);
  check('token akses baharu berfungsi', (await kit.call('GET', '/api/auth/me', { bearer: refreshed.body.accessToken })).status, 200);
  const reuse = await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: first.body.refreshToken } });
  check('token segar semula lama diguna semula: 401 refresh_reused', [reuse.status, reuse.body.code], [401, 'refresh_reused']);
  check('guna semula membatalkan semua token peranti itu (yang baharu juga)', (await kit.call('GET', '/api/auth/me', { bearer: refreshed.body.accessToken })).status, 401);
  const reasons = await prisma.appToken.findMany({ where: { accountId: people.staffA.accountId }, select: { revokeReason: true }, orderBy: { id: 'asc' } });
  check('sebab dicatat: rotated kemudian refresh_reuse', reasons.map((r) => r.revokeReason), ['rotated', 'refresh_reuse']);
  check('peristiwa guna semula direkod dalam log aktiviti', await prisma.activityLog.count({ where: { accountId: people.staffA.accountId, action: 'mobile.refresh_reused' } }), 1);

  const second = await kit.login('staffA', install1);
  check('log masuk semula pada telefon sama dibenarkan', second.status, 200);
  const race = await Promise.all([
    kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: second.body.refreshToken } }),
    kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: second.body.refreshToken } }),
  ]);
  check('dua segar semula serentak: satu berjaya, satu dikesan sebagai guna semula', race.map((r) => r.status).sort(), [200, 401]);
  const winner = race.find((r) => r.status === 200);
  check('pemenang juga dibatalkan (pihak kedua memegang token yang sama)', (await kit.call('GET', '/api/auth/me', { bearer: winner?.body.accessToken })).status, 401);

  section('  Pembatalan bila kata laluan, status atau ikatan berubah');
  const third = await kit.login('staffA', install1);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { passwordHash: await hashPassword(`${kit.password}-baharu`) } });
  check('kata laluan ditukar (di mana-mana skrin): token ditolak', (await kit.call('GET', '/api/auth/me', { bearer: third.body.accessToken })).status, 401);
  check('dan direkod password_changed', (await prisma.appToken.findFirst({ where: { accountId: people.staffA.accountId }, orderBy: { id: 'desc' } }))?.revokeReason, 'password_changed');
  const refreshAfterPassword = await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: third.body.refreshToken } });
  check('segar semula selepas tukar kata laluan ditolak', refreshAfterPassword.status, 401);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { passwordHash: await hashPassword(kit.password) } });

  const fourth = await kit.login('staffA', install1);
  const resetPw = await kit.call('PATCH', `/api/users/${people.staffA.accountId}`, { as: 'admin', payload: { password: `${kit.password}-Set-Semula-Panjang` } });
  check('pentadbir set semula kata laluan melalui skrin Pengguna', resetPw.status, 200);
  check('token aplikasi dibatalkan serta-merta (password_changed)', (await prisma.appToken.findFirst({ where: { accountId: people.staffA.accountId }, orderBy: { id: 'desc' } }))?.revokeReason, 'password_changed');
  check('token itu ditolak', (await kit.call('GET', '/api/auth/me', { bearer: fourth.body.accessToken })).status, 401);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { passwordHash: await hashPassword(kit.password) } });

  const fifth = await kit.login('staffA', install1);
  check('gantung: pentadbir menggantung akaun', (await kit.call('PATCH', `/api/users/${people.staffA.accountId}`, { as: 'admin', payload: { status: 'suspended' } })).status, 200);
  check('token akaun digantung ditolak', (await kit.call('GET', '/api/auth/me', { bearer: fifth.body.accessToken })).status, 401);
  check('dan direkod suspended', (await prisma.appToken.findFirst({ where: { accountId: people.staffA.accountId }, orderBy: { id: 'desc' } }))?.revokeReason, 'suspended');
  check('log masuk aplikasi akaun digantung: account_suspended', (await kit.login('staffA', install1)).body.code, 'account_suspended');
  await kit.call('PATCH', `/api/users/${people.staffA.accountId}`, { as: 'admin', payload: { status: 'active' } });

  const sixth = await kit.login('staffA', install1);
  check('selepas diaktifkan semula, log masuk berjaya', sixth.status, 200);
  const unbind = await kit.call('PATCH', `/api/users/${people.staffA.accountId}`, { as: 'admin', payload: { resetDeviceBinding: true } });
  check('pentadbir set semula ikatan peranti (skrin Pengguna sedia ada)', unbind.status, 200);
  check('token dibatalkan device_reset', (await prisma.appToken.findFirst({ where: { accountId: people.staffA.accountId }, orderBy: { id: 'desc' } }))?.revokeReason, 'device_reset');
  check('token lama ditolak', (await kit.call('GET', '/api/auth/me', { bearer: sixth.body.accessToken })).status, 401);
  const install2 = kit.newInstallation();
  const newPhone = await kit.login('staffA', install2);
  check('telefon baharu kini boleh diikat', [newPhone.status, (await prisma.userAccount.findUniqueOrThrow({ where: { id: people.staffA.accountId } })).boundDeviceId], [200, install2]);
  check('telefon lama kini ditolak', (await kit.login('staffA', install1)).body.code, 'device_mismatch');

  section('  Ikatan ditukar terus di pangkalan data: masih ditolak pada guna seterusnya');
  const seventh = await kit.login('staffA', install2);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { boundDeviceId: null } });
  check('token ditolak bila ikatan dikosongkan', (await kit.call('GET', '/api/auth/me', { bearer: seventh.body.accessToken })).status, 401);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { boundDeviceId: install2 } });

  section('  Klien digantung, aplikasi dimatikan: ditolak tetapi tidak dibatalkan');
  const eighth = await kit.login('staffA', install2);
  await prisma.appClient.update({ where: { id: kit.appClientDbId }, data: { status: 'suspended' } });
  tokens.invalidateAppClients();
  check('klien digantung: token ditolak', (await kit.call('GET', '/api/auth/me', { bearer: eighth.body.accessToken })).status, 401);
  await prisma.appClient.update({ where: { id: kit.appClientDbId }, data: { status: 'active' } });
  tokens.invalidateAppClients();
  check('klien diaktifkan semula: token sama berfungsi', (await kit.call('GET', '/api/auth/me', { bearer: eighth.body.accessToken })).status, 200);
  await kit.setMobile({ enabled: '0' });
  check('aplikasi dimatikan: token ditolak', (await kit.call('GET', '/api/auth/me', { bearer: eighth.body.accessToken })).status, 401);
  check('aplikasi dimatikan: segar semula mobile_disabled', (await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: eighth.body.refreshToken } })).body.code, 'mobile_disabled');
  await kit.setMobile({ enabled: '1' });
  check('dihidupkan semula: token sama berfungsi', (await kit.call('GET', '/api/auth/me', { bearer: eighth.body.accessToken })).status, 200);

  section('  Versi minimum dinaikkan: segar semula memaksa kemas kini');
  await prisma.appClient.update({ where: { id: kit.appClientDbId }, data: { minVersion: '2.0.0' } });
  tokens.invalidateAppClients();
  const outdated = await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: eighth.body.refreshToken, appVersion: '1.0.0' } });
  check('segar semula dengan versi lama: 426', [outdated.status, outdated.body.code], [426, 'app_outdated']);
  const upgraded = await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: eighth.body.refreshToken, appVersion: '2.0.1' } });
  check('versi baharu: diterima (token belum diputar oleh cubaan tadi)', upgraded.status, 200);
  await prisma.appClient.update({ where: { id: kit.appClientDbId }, data: { minVersion: '1.0.0' } });
  tokens.invalidateAppClients();

  section('  Token akses tamat tempoh');
  const ninth = await kit.login('staffA', install2);
  await prisma.appToken.updateMany({ where: { accessTokenHash: tokens.hashAppToken(ninth.body.accessToken) }, data: { accessExpiresAt: new Date(Date.now() - 1000) } });
  check('token akses tamat: 401', (await kit.call('GET', '/api/auth/me', { bearer: ninth.body.accessToken })).status, 401);
  check('token segar semula masih boleh digunakan', (await kit.call('POST', '/api/app/token/refresh', { payload: { refreshToken: ninth.body.refreshToken } })).status, 200);

  section('  Log keluar');
  const tenth = await kit.login('staffA', install2);
  const out = await kit.call('POST', '/api/app/logout', { bearer: tenth.body.accessToken, payload: {} });
  check('log keluar dengan token akses', [out.status, out.body.revoked], [200, 1]);
  check('token dibatalkan selepas log keluar', (await kit.call('GET', '/api/auth/me', { bearer: tenth.body.accessToken })).status, 401);
  const eleventh = await kit.login('staffA', install2);
  const outByRefresh = await kit.call('POST', '/api/app/logout', { payload: { refreshToken: eleventh.body.refreshToken } });
  check('log keluar dengan token segar semula sahaja', [outByRefresh.status, outByRefresh.body.revoked], [200, 1]);
  check('log keluar dengan token rekaan: ok tanpa mendedahkan apa-apa', (await kit.call('POST', '/api/app/logout', { payload: { refreshToken: 'hkr_rekaan' } })).body, { ok: true, revoked: 0 });

  section('  Skrin pentadbir: kebenaran');
  check('staf tanpa kebenaran: tetapan 403', (await kit.call('GET', '/api/mobile/settings', { as: 'staffB' })).status, 403);
  check('kerani skrin lain: tetapan 403', (await kit.call('GET', '/api/mobile/settings', { as: 'clerk' })).status, 403);
  check('pemerhati: baca tetapan 200', (await kit.call('GET', '/api/mobile/settings', { as: 'viewer' })).status, 200);
  check('pemerhati: ubah tetapan 403', (await kit.call('PUT', '/api/mobile/settings', { as: 'viewer', payload: { selfieEnabled: true } })).status, 403);
  check('pentadbir: nilai luar julat ditolak 400', (await kit.call('PUT', '/api/mobile/settings', { as: 'admin', payload: { refreshTtlDays: 365 } })).status, 400);
  check('pentadbir: kunci tidak dikenali ditolak 400', (await kit.call('PUT', '/api/mobile/settings', { as: 'admin', payload: { rahsia: 1 } })).status, 400);
  const saved = await kit.call('PUT', '/api/mobile/settings', { as: 'admin', payload: { accessTtlMinutes: 10 } });
  check('pentadbir: simpan token akses 10 minit', [saved.status, saved.body.settings?.accessTtlMinutes], [200, 10]);
  check('perubahan direkod dalam log audit', await prisma.auditLog.count({ where: { entityType: 'MobileSettings', accountId: people.admin.accountId } }), 1);
  const shortLogin = await kit.login('staffA', install2);
  const shortMs = Date.parse(shortLogin.body.accessExpiresAt) - Date.now();
  check('token baharu mengikut tetapan 10 minit', shortMs > 9 * 60_000 && shortMs <= 10 * 60_000, true);

  check('staf: senarai peranti 403', (await kit.call('GET', '/api/mobile/devices', { as: 'staffB' })).status, 403);
  const devices = await kit.call('GET', `/api/mobile/devices?search=${encodeURIComponent(kit.stamp)}`, { as: 'viewer' });
  const mine = (devices.body.rows as Array<Record<string, any>> | undefined)?.find((row) => row.accountId === people.staffA.accountId);
  check('pemerhati: senarai peranti menunjukkan telefon staf A, log masuk', [devices.status, mine?.signedIn, mine?.deviceName], [200, true, 'Telefon Ujian']);
  check('pengenal pemasangan dipendekkan', String(mine?.installation).length, 9);
  check('pemerhati: tamatkan token 403', (await kit.call('POST', `/api/mobile/devices/${people.staffA.accountId}/revoke`, { as: 'viewer' })).status, 403);
  check('pentadbir: akaun tidak wujud 404', (await kit.call('POST', '/api/mobile/devices/999999999/revoke', { as: 'admin' })).status, 404);
  const revoked = await kit.call('POST', `/api/mobile/devices/${people.staffA.accountId}/revoke`, { as: 'admin' });
  check('pentadbir: tamatkan token staf A', [revoked.status, revoked.body.revoked], [200, 1]);
  check('token staf A ditolak', (await kit.call('GET', '/api/auth/me', { bearer: shortLogin.body.accessToken })).status, 401);
  check('ikatan kekal selepas token ditamatkan', (await prisma.userAccount.findUniqueOrThrow({ where: { id: people.staffA.accountId } })).boundDeviceId, install2);

  section('  Had kadar laluan token');
  const flood = [];
  for (let i = 0; i < 21; i += 1) {
    flood.push(
      (
        await kit.call('POST', '/api/app/token', {
          payload: { clientId: kit.clientId, email: `banjir-${kit.stamp}@ujian.invalid`, password: 'x', installationId: kit.newInstallation(), platform: 'android', appVersion: '1.0.0' },
          remoteAddress: '10.250.250.250',
        })
      ).status,
    );
  }
  check('permintaan ke-21 dalam seminit: 429', flood.at(-1), 429);
} finally {
  await kit.cleanup();
  const { disconnectDb } = await import('../apps/server/src/db.js');
  await disconnectDb();
}

finish();
