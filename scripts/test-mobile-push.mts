/**
 * Push foundation: tokens from the app, provider settings, the three provider adapters, and the
 * hook in `notify()`. Every provider request goes to a recording fake: nothing leaves the machine.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-mobile-push.mts
 *
 * Signing keys are generated for the run, so the JWTs the adapters make are verified for real.
 */
import { createVerify, generateKeyPairSync, randomBytes } from 'node:crypto';

import { createKit, check, finish, section } from './mobile-kit.mts';

const { mobileRoutes } = await import('../apps/server/src/routes/mobile.js');
const push = await import('../apps/server/src/mobile/push.js');
const { notify, settleNotifications } = await import('../apps/server/src/notify/dispatch.js');

const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const rsaPem = rsa.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().trim();
const ecPem = ec.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().trim();

/** Verifies a compact JWS against the run's public key; returns its header and claims. */
function readJwt(jwt: string, alg: 'RS256' | 'ES256') {
  const [h, c, s] = jwt.split('.');
  const verifier = createVerify('SHA256');
  verifier.update(`${h}.${c}`);
  const valid =
    alg === 'ES256'
      ? verifier.verify({ key: ec.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s!, 'base64url'))
      : verifier.verify(rsa.publicKey, Buffer.from(s!, 'base64url'));
  return {
    valid,
    header: JSON.parse(Buffer.from(h!, 'base64url').toString()) as Record<string, unknown>,
    claims: JSON.parse(Buffer.from(c!, 'base64url').toString()) as Record<string, unknown>,
  };
}

// ---------------------------------------------------------------------------
// Recording transport
// ---------------------------------------------------------------------------
type Req = Parameters<typeof push.setPushTransport>[0] extends infer T ? (T extends (r: infer R) => unknown ? R : never) : never;
const sent: Req[] = [];
let script: Array<{ status: number; body: string }> = [];
push.setPushTransport(async (request) => {
  sent.push(request);
  const next = script.shift();
  if (next !== undefined) return { status: next.status, headers: {}, body: next.body };
  if (request.url.includes('oauth2.googleapis.com')) return { status: 200, headers: {}, body: JSON.stringify({ access_token: 'g-access', expires_in: 3600 }) };
  if (request.url.includes('oauth-login.cloud.huawei.com')) return { status: 200, headers: {}, body: JSON.stringify({ access_token: 'h-access', expires_in: 3600 }) };
  if (request.url.includes('push-api.cloud.huawei.com')) return { status: 200, headers: {}, body: JSON.stringify({ code: '80000000', msg: 'Success' }) };
  return { status: 200, headers: {}, body: '{}' };
});
const reset = () => {
  sent.length = 0;
  script = [];
};

section('Kandungan mesej');
const message = push.pushMessageFor('claim.approved');
check('ayat umum, tiada keputusan atau jumlah', message, { title: 'Makluman HR', body: 'Ada kemas kini pada tuntutan anda. Buka aplikasi untuk butiran.', data: { trigger: 'claim.approved' } });
check('lulus dan tolak berkongsi ayat yang sama', push.pushMessageFor('leave.approved').body === push.pushMessageFor('leave.rejected').body, true);
check('PEM satu baris (medan kata laluan) dipulihkan', push.normalisePem(rsaPem.replace(/\n/g, '')), rsaPem);
check('PEM dengan \\n dari fail JSON Firebase dipulihkan', push.normalisePem(rsaPem.replace(/\n/g, '\\n')), rsaPem);
check('pencetus tidak dikenali: ayat am', push.pushMessageFor('x.y').body, 'Ada makluman baharu untuk anda. Buka aplikasi untuk butiran.');

const kit = await createKit({ register: [mobileRoutes] });
const { prisma, people } = kit;
const priorProviders = await prisma.pushProvider.findMany();
let iosClientDbId = 0;

try {
  await kit.setMobile({ enabled: '1' });
  const installA = kit.newInstallation();
  const tokenA = (await kit.login('staffA', installA)).body.accessToken as string;
  // An iPhone build is its own app client.
  const iosClientId = `ujian-ios-${kit.stamp}`;
  const iosClient = await prisma.appClient.create({
    data: { name: `Ujian iOS ${kit.stamp}`, platform: 'ios', clientId: iosClientId, secretHash: 'tidak-digunakan', minVersion: '1.0.0' },
  });
  iosClientDbId = iosClient.id;
  const installB = kit.newInstallation();
  const tokenB = (await kit.login('staffB', installB, { platform: 'ios', clientId: iosClientId })).body;
  check('staf B log masuk dari iPhone', typeof tokenB.accessToken, 'string');
  const register = (bearer: string | undefined, payload: unknown, as?: 'staffA') =>
    kit.call('PUT', '/api/saya/peranti/push', { ...(bearer ? { bearer } : {}), ...(as ? { as } : {}), payload });
  const fcmToken = `fcm-${randomBytes(24).toString('hex')}:APA91b`;

  section('Daftar token: lalai MATI');
  check('push dimatikan: 403 push_disabled', (await register(tokenA, { provider: 'fcm', token: fcmToken })).body.code, 'push_disabled');
  check('tiada token disimpan', await prisma.pushDevice.count({ where: { accountId: people.staffA.accountId } }), 0);
  await kit.setMobile({ pushEnabled: '1' });
  check('sesi kuki web: 403 app_token_required', (await register(undefined, { provider: 'fcm', token: fcmToken }, 'staffA')).body.code, 'app_token_required');
  check('penyedia tidak dikenali: 400', (await register(tokenA, { provider: 'sms', token: fcmToken })).status, 400);
  check('token pelik: 400', (await register(tokenA, { provider: 'fcm', token: 'a b' })).status, 400);
  check('Android dengan APNs: 400', (await register(tokenA, { provider: 'apns', token: 'a'.repeat(64) })).body.code, 'provider_platform');
  check('iOS dengan FCM: 400', (await register(tokenB.accessToken, { provider: 'fcm', token: fcmToken })).body.code, 'provider_platform');

  section('Daftar token');
  check('FCM diterima', (await register(tokenA, { provider: 'fcm', token: fcmToken })).status, 200);
  const stored = await prisma.pushDevice.findFirstOrThrow({ where: { accountId: people.staffA.accountId } });
  check('disimpan disulitkan dan dengan hash, untuk pemasangan yang diikat', [stored.tokenEncrypted.includes(fcmToken), stored.tokenHash === push.pushTokenHash('fcm', fcmToken), stored.installationId], [false, true, installA]);
  const fcmToken2 = `${fcmToken}x2`;
  await register(tokenA, { provider: 'fcm', token: fcmToken2 });
  check('token baharu menggantikan yang lama (satu baris)', [await prisma.pushDevice.count({ where: { accountId: people.staffA.accountId } }), (await prisma.pushDevice.findFirstOrThrow({ where: { accountId: people.staffA.accountId } })).tokenHash], [1, push.pushTokenHash('fcm', fcmToken2)]);
  const apnsToken = randomBytes(32).toString('hex');
  check('iOS dengan APNs diterima', (await register(tokenB.accessToken, { provider: 'apns', token: apnsToken })).status, 200);

  section('Tetapan penyedia (pentadbir)');
  const before = await kit.call('GET', '/api/mobile/push', { as: 'viewer' });
  check('view: tiga penyedia, semua MATI', [before.status, (before.body.providers as Array<{ enabled: boolean }>).map((p) => p.enabled)], [200, [false, false, false]]);
  check('kerani: 403', (await kit.call('GET', '/api/mobile/push', { as: 'clerk' })).status, 403);
  check('view sahaja tidak boleh ubah: 403', (await kit.call('PUT', '/api/mobile/push/fcm', { as: 'viewer', payload: { enabled: true } })).status, 403);
  check('penyedia tidak dikenali: 404', (await kit.call('PUT', '/api/mobile/push/sms', { as: 'admin', payload: {} })).status, 404);
  check('hidupkan tanpa tetapan: 400 provider_incomplete', (await kit.call('PUT', '/api/mobile/push/fcm', { as: 'admin', payload: { enabled: true } })).body.code, 'provider_incomplete');
  check('medan tidak dikenali: 400', (await kit.call('PUT', '/api/mobile/push/fcm', { as: 'admin', payload: { values: { serverKey: 'x' } } })).body.code, 'bad_field');
  const saved = await kit.call('PUT', '/api/mobile/push/fcm', {
    as: 'admin',
    // Pasted into a one-line field: the line breaks are gone, and the signing below still verifies.
    payload: { enabled: true, values: { projectId: 'hospital-ujian', clientEmail: 'push@hospital-ujian.iam.gserviceaccount.com', privateKey: rsaPem.replace(/\n/g, '') } },
  });
  check('FCM disimpan dan dihidupkan', [saved.status, saved.body.changed], [200, ['projectId', 'clientEmail', 'privateKey', 'enabled']]);
  const described = await kit.call('GET', '/api/mobile/push', { as: 'viewer' });
  const text = JSON.stringify(described.body);
  check('kunci peribadi tidak pernah dipulangkan, hanya "sudah ditetapkan"', [text.includes('PRIVATE KEY'), (described.body.providers as Array<{ provider: string; secretsSet: Record<string, boolean> }>).find((p) => p.provider === 'fcm')?.secretsSet], [false, { privateKey: true }]);
  check('disimpan disulitkan dalam DB', (await prisma.pushProvider.findUniqueOrThrow({ where: { provider: 'fcm' } })).configEncrypted?.includes('PRIVATE KEY'), false);
  const keep = await kit.call('PUT', '/api/mobile/push/fcm', { as: 'admin', payload: { values: { projectId: 'hospital-ujian', privateKey: '' } } });
  check('rahsia kosong = kekal; tiada perubahan', [keep.status, keep.body.changed], [200, []]);
  const audit = await prisma.auditLog.findFirstOrThrow({ where: { entityType: 'PushProvider', entityId: 'fcm' }, orderBy: { id: 'desc' } });
  check('log audit menyimpan nama medan sahaja', [JSON.stringify(audit.changes).includes('PRIVATE'), (audit.changes as { fields: string[] }).fields.includes('privateKey')], [false, true]);
  await prisma.auditLog.deleteMany({ where: { entityType: 'PushProvider', accountId: people.admin.accountId } });

  section('FCM HTTP v1');
  reset();
  const summary = `Tuntutan CL-0001 DILULUSKAN — RM 1,234.00 untuk ${people.staffA.fullName}`;
  const first = await push.dispatchPush({ trigger: 'claim.approved', recipientStaffId: people.staffA.staffId });
  check('satu dihantar', first, { sent: 1, removed: 0, failed: 0 });
  check('dua permintaan: token OAuth kemudian hantar', sent.map((r) => r.url), ['https://oauth2.googleapis.com/token', 'https://fcm.googleapis.com/v1/projects/hospital-ujian/messages:send']);
  const form = new URLSearchParams(sent[0]!.body);
  const assertion = readJwt(form.get('assertion')!, 'RS256');
  check('JWT RS256 sah, iss/scope/aud betul', [form.get('grant_type'), assertion.valid, assertion.header.alg, assertion.claims.iss, assertion.claims.scope, assertion.claims.aud, Number(assertion.claims.exp) - Number(assertion.claims.iat)], ['urn:ietf:params:oauth:grant-type:jwt-bearer', true, 'RS256', 'push@hospital-ujian.iam.gserviceaccount.com', 'https://www.googleapis.com/auth/firebase.messaging', 'https://oauth2.googleapis.com/token', 3600]);
  const fcmBody = JSON.parse(sent[1]!.body) as { message: { token: string; notification: { body: string }; data: Record<string, string> } };
  check('hantar: Bearer, token peranti, ayat umum, data {trigger}', [sent[1]!.headers.authorization, fcmBody.message.token, fcmBody.message.notification.body, fcmBody.message.data], ['Bearer g-access', fcmToken2, message.body, { trigger: 'claim.approved' }]);
  check('tiada nama, jumlah atau ringkasan dalam mana-mana permintaan', sent.some((r) => r.body.includes('1,234') || r.body.includes(people.staffA.fullName) || r.body.includes(summary)), false);
  reset();
  await push.dispatchPush({ trigger: 'claim.approved', recipientStaffId: people.staffA.staffId });
  check('kali kedua: token OAuth digunakan semula (satu permintaan)', sent.length, 1);
  reset();
  script = [{ status: 400, body: JSON.stringify({ error: { status: 'INVALID_ARGUMENT', details: [{ errorCode: 'INVALID_ARGUMENT' }] } }) }];
  check('400 INVALID_ARGUMENT: gagal, token dikekalkan', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId }), { sent: 0, removed: 0, failed: 1 });
  check('ralat direkod pada peranti', (await prisma.pushDevice.findFirstOrThrow({ where: { accountId: people.staffA.accountId } })).lastError, 'fcm: HTTP 400');
  script = [{ status: 404, body: JSON.stringify({ error: { status: 'NOT_FOUND', details: [{ '@type': 'type.googleapis.com/google.firebase.fcm.v1.FcmError', errorCode: 'UNREGISTERED' }] } }) }];
  check('404 UNREGISTERED: token dibuang', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId }), { sent: 0, removed: 1, failed: 0 });
  check('tiada lagi token untuk staf A', await prisma.pushDevice.count({ where: { accountId: people.staffA.accountId } }), 0);

  section('APNs');
  await kit.call('PUT', '/api/mobile/push/apns', {
    as: 'admin',
    payload: { enabled: true, values: { teamId: 'ABCDE12345', keyId: 'KEY1234567', bundleId: 'my.hospital.kehadiran', sandbox: true, privateKey: ecPem } },
  });
  reset();
  check('dihantar', await push.dispatchPush({ trigger: 'leave.approved', recipientStaffId: people.staffB.staffId }), { sent: 1, removed: 0, failed: 0 });
  const apnsReq = sent[0]!;
  check('HTTP/2 ke sandbox, laluan /3/device/<token>', [apnsReq.http2, apnsReq.url], [true, `https://api.sandbox.push.apple.com/3/device/${apnsToken}`]);
  check('pengepala apns-topic, apns-push-type alert', [apnsReq.headers['apns-topic'], apnsReq.headers['apns-push-type']], ['my.hospital.kehadiran', 'alert']);
  const apnsJwt = readJwt(apnsReq.headers.authorization!.replace(/^bearer /, ''), 'ES256');
  check('JWT ES256 sah (r||s), kid dan iss betul', [apnsJwt.valid, apnsJwt.header.alg, apnsJwt.header.kid, apnsJwt.claims.iss], [true, 'ES256', 'KEY1234567', 'ABCDE12345']);
  check('badan: aps.alert dengan ayat umum', JSON.parse(apnsReq.body), { aps: { alert: { title: 'Makluman HR', body: push.pushMessageFor('leave.approved').body } }, trigger: 'leave.approved' });
  reset();
  script = [{ status: 500, body: JSON.stringify({ reason: 'InternalServerError' }) }];
  check('500: gagal, token dikekalkan', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffB.staffId }), { sent: 0, removed: 0, failed: 1 });
  script = [{ status: 400, body: JSON.stringify({ reason: 'BadDeviceToken' }) }];
  check('400 BadDeviceToken: token dibuang', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffB.staffId }), { sent: 0, removed: 1, failed: 0 });
  await register(tokenB.accessToken, { provider: 'apns', token: apnsToken });
  script = [{ status: 410, body: JSON.stringify({ reason: 'Unregistered' }) }];
  check('410 Unregistered: token dibuang', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffB.staffId }), { sent: 0, removed: 1, failed: 0 });

  section('Huawei Push Kit');
  await kit.call('PUT', '/api/mobile/push/hms', { as: 'admin', payload: { enabled: true, values: { appId: '104567890', clientSecret: randomBytes(16).toString('hex') } } });
  const hmsToken = `IQAAAA${randomBytes(30).toString('hex')}`;
  await register(tokenA, { provider: 'hms', token: hmsToken });
  reset();
  check('dihantar', await push.dispatchPush({ trigger: 'overtime.approved', recipientStaffId: people.staffA.staffId }), { sent: 1, removed: 0, failed: 0 });
  check('token OAuth client_credentials, kemudian hantar ke appId', [sent[0]!.url, new URLSearchParams(sent[0]!.body).get('grant_type'), new URLSearchParams(sent[0]!.body).get('client_id'), sent[1]!.url], ['https://oauth-login.cloud.huawei.com/oauth2/v3/token', 'client_credentials', '104567890', 'https://push-api.cloud.huawei.com/v1/104567890/messages:send']);
  const hmsBody = JSON.parse(sent[1]!.body) as { validate_only: boolean; message: { token: string[]; data: string; android: { notification: { click_action: { type: number } } } } };
  check('badan: token dalam senarai, data rentetan JSON, buka aplikasi', [hmsBody.validate_only, hmsBody.message.token, JSON.parse(hmsBody.message.data), hmsBody.message.android.notification.click_action.type], [false, [hmsToken], { trigger: 'overtime.approved' }, 3]);
  reset();
  script = [{ status: 200, body: JSON.stringify({ code: '80100000', msg: JSON.stringify({ success: 0, failure: 1, illegal_tokens: [hmsToken] }) }) }];
  check('80100000 dengan token ini dalam illegal_tokens: dibuang', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId }), { sent: 0, removed: 1, failed: 0 });
  await register(tokenA, { provider: 'hms', token: hmsToken });
  script = [{ status: 200, body: JSON.stringify({ code: '80300007', msg: 'All the tokens are invalid' }) }];
  check('80300007: dibuang', await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId }), { sent: 0, removed: 1, failed: 0 });

  section('Siapa menerima');
  await register(tokenA, { provider: 'fcm', token: fcmToken });
  reset();
  check('tiada recipientStaffId: tiada apa dihantar', [await push.dispatchPush({ trigger: 'claim.approved' }), sent.length], [{ sent: 0, removed: 0, failed: 0 }, 0]);
  await prisma.pushProvider.update({ where: { provider: 'fcm' }, data: { enabled: false } });
  check('penyedia dimatikan: tiada apa dihantar', [(await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId })).sent, sent.length], [0, 0]);
  await prisma.pushProvider.update({ where: { provider: 'fcm' }, data: { enabled: true } });
  await kit.setMobile({ pushEnabled: '0' });
  check('push dimatikan dalam tetapan: tiada apa dihantar', [(await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId })).sent, sent.length], [0, 0]);
  await kit.setMobile({ pushEnabled: '1', enabled: '0' });
  check('aplikasi dimatikan: tiada apa dihantar', [(await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId })).sent, sent.length], [0, 0]);
  await kit.setMobile({ enabled: '1' });
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { status: 'suspended' } });
  check('akaun digantung: tiada apa dihantar', [(await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId })).sent, sent.length], [0, 0]);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { status: 'active' } });
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { boundDeviceId: 'ujian-telefon-lain-0001' } });
  check('telefon lain kini diikat: token lama tidak dihantar', [(await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId })).sent, sent.length], [0, 0]);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { boundDeviceId: installA } });
  check('staf B tidak menerima push staf A', (await push.dispatchPush({ trigger: 'x', recipientStaffId: people.staffA.staffId })).sent, 1);
  check('hanya token staf A disasarkan', sent.every((r) => !r.url.includes('apple') && !r.body.includes(apnsToken)), true);

  section('Melalui notify()');
  const channelsOff =
    (await prisma.webhook.count({ where: { active: true } })) === 0 &&
    (await prisma.smsConfig.findUnique({ where: { id: 1 } }))?.enabled !== true &&
    (await prisma.telegramConfig.findUnique({ where: { id: 1 } }))?.enabled !== true;
  check('saluran lain dalam DB ujian ini MATI (syarat ujian ini)', channelsOff, true);
  if (channelsOff) {
    reset();
    notify({ trigger: 'justification.decided', summary, recipientStaffId: people.staffA.staffId });
    await settleNotifications(10_000);
    check('notify() dengan recipientStaffId: satu push FCM, tanpa ringkasan', [sent.length, sent.some((r) => r.body.includes('1,234'))], [1, false]);
    reset();
    notify({ trigger: 'justification.decided', summary });
    await settleNotifications(10_000);
    check('notify() tanpa recipientStaffId: tiada push', sent.length, 0);
  }

  section('Log keluar dan padam token');
  check('padam token sendiri', (await kit.call('DELETE', '/api/saya/peranti/push', { bearer: tokenA })).body.removed, 1);
  await register(tokenA, { provider: 'fcm', token: fcmToken });
  await kit.call('POST', '/api/app/logout', { bearer: tokenA, payload: {} });
  check('log keluar membuang token push pemasangan itu', await prisma.pushDevice.count({ where: { accountId: people.staffA.accountId } }), 0);
} finally {
  push.setPushTransport(null);
  await prisma.pushProvider.deleteMany({});
  for (const row of priorProviders) await prisma.pushProvider.create({ data: row });
  await kit.cleanup();
  if (iosClientDbId !== 0) await prisma.appClient.deleteMany({ where: { id: iosClientDbId } });
  const { disconnectDb } = await import('../apps/server/src/db.js');
  await disconnectDb();
}

finish();
