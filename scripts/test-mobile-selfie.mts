/**
 * Optional selfie with an app punch: off by default, metadata removed, encrypted at rest, opened only
 * with its own permission, every access logged, deleted after the retention setting.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-mobile-selfie.mts
 *
 * The files the run writes are under STORAGE_DIR/selfies and are removed with the run's rows.
 */
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createKit, check, finish, section } from './mobile-kit.mts';

const { mobileRoutes } = await import('../apps/server/src/routes/mobile.js');
const selfie = await import('../apps/server/src/mobile/selfie.js');
const { decryptSecret } = await import('../apps/server/src/crypto.js');

// A JPEG carrying EXIF with a GPS position and a phone model, and a PNG carrying text: the same
// construction as the complaint tests, so the expected clean bytes are known exactly.
const seg = (marker: number, body: Buffer) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(body.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, body]);
};
const SECRET = 'GPS 2.2873 111.8305 SM-A515F 2026:12:30 22:41:07';
const dqt = seg(0xdb, Buffer.alloc(65, 1));
const sof = seg(0xc0, Buffer.from([8, 0, 1, 0, 1, 1, 1, 0x11, 0]));
const dht = seg(0xc4, Buffer.alloc(20, 2));
const sos = seg(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0]));
const scan = Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78]);
const exifJpeg = Buffer.concat([
  Buffer.from([0xff, 0xd8]),
  seg(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from(SECRET, 'latin1')])),
  dqt,
  sof,
  dht,
  sos,
  scan,
  Buffer.from([0xff, 0xd9]),
]);
const cleanJpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), dqt, sof, dht, sos, scan, Buffer.from([0xff, 0xd9])]);

const { crc32 } = await import('node:zlib');
const chunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]));
const idat = chunk('IDAT', Buffer.from([0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0, 0, 3, 1, 1, 0]));
const iend = chunk('IEND', Buffer.alloc(0));
const textPng = Buffer.concat([PNG_SIG, ihdr, chunk('tEXt', Buffer.from('Author\0Ali bin Abu', 'latin1')), idat, iend]);
const cleanPng = Buffer.concat([PNG_SIG, ihdr, idat, iend]);

const kit = await createKit({ register: [mobileRoutes] });
const { prisma, people } = kit;

try {
  await kit.setMobile({ enabled: '1' });
  const tokenA = (await kit.login('staffA', kit.newInstallation())).body.accessToken as string;
  const tokenB = (await kit.login('staffB', kit.newInstallation())).body.accessToken as string;
  const punchNow = async (token: string, over: Record<string, unknown> = {}) => {
    const now = Date.now();
    const body = {
      clientPunchId: randomUUID(),
      deviceTime: new Date(now).toISOString(),
      sentAt: new Date(now).toISOString(),
      latitude: kit.location.latitude,
      longitude: kit.location.longitude + Math.random() * 0.0001,
      accuracyM: 10,
      ...over,
    };
    const reply = await kit.call('POST', '/api/saya/punch', { bearer: token, payload: body });
    return { body, reply };
  };
  const upload = (token: string | undefined, clientPunchId: string, bytes: Buffer, type = 'image/jpeg', as?: 'staffA') =>
    kit.call('POST', `/api/saya/punch/${clientPunchId}/foto`, {
      ...(token === undefined ? {} : { bearer: token }),
      ...(as === undefined ? {} : { as }),
      payload: bytes,
      headers: { 'content-type': type },
    });

  section('Lalai MATI');
  const first = await punchNow(tokenA);
  check('punch dijawab dengan selfie.enabled false', [first.reply.status, first.reply.body.selfie], [200, { uploaded: false, enabled: false }]);
  check('swafoto ditolak: 403 selfie_disabled', (await upload(tokenA, first.body.clientPunchId, exifJpeg)).body.code, 'selfie_disabled');
  check('tiada fail ditulis', existsSync(selfie.selfieDirectory()) ? (await prisma.appPunch.count({ where: { staffId: people.staffA.staffId, photoName: { not: null } } })) : 0, 0);

  await kit.setMobile({ selfieEnabled: '1' });

  section('Permintaan tidak sah');
  check('sesi kuki web: 403 app_token_required', (await upload(undefined, first.body.clientPunchId, exifJpeg, 'image/jpeg', 'staffA')).body.code, 'app_token_required');
  check('punch tidak wujud: 404', (await upload(tokenA, randomUUID(), exifJpeg)).body.code, 'punch_not_found');
  check('staf B guna clientPunchId staf A: 404', (await upload(tokenB, first.body.clientPunchId, exifJpeg)).status, 404);
  check('JSON, bukan gambar: 415', (await kit.call('POST', `/api/saya/punch/${first.body.clientPunchId}/foto`, { bearer: tokenA, payload: { foto: 'x' } })).body.code, 'selfie_type');
  check('teks dihantar sebagai image/jpeg: 415 (jenis dari kandungan)', (await upload(tokenA, first.body.clientPunchId, Buffer.from('<svg onload=alert(1)>'))).body.code, 'selfie_type');
  check('PDF dihantar sebagai image/png: 415', (await upload(tokenA, first.body.clientPunchId, Buffer.from('%PDF-1.4 x'), 'image/png')).body.code, 'selfie_type');
  check('JPEG rosak: 422', (await upload(tokenA, first.body.clientPunchId, Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2]))).body.code, 'selfie_unreadable');
  const huge = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(selfie.SELFIE_MAX_BYTES)]);
  check('melebihi 2 MB: 413 dengan ayat', (await upload(tokenA, first.body.clientPunchId, huge)).body.code, 'selfie_too_large');
  check('masih tiada swafoto pada punch', (await prisma.appPunch.findFirstOrThrow({ where: { clientPunchId: first.body.clientPunchId } })).photoName, null);

  section('Muat naik');
  const ok = await upload(tokenA, first.body.clientPunchId, exifJpeg);
  check('diterima, saiz selepas dibersihkan', [ok.status, ok.body.uploaded, ok.body.bytes], [200, true, cleanJpeg.length]);
  const row = await prisma.appPunch.findFirstOrThrow({ where: { clientPunchId: first.body.clientPunchId } });
  check('nama rawak .enc, jenis image/jpeg', [/^[a-f0-9]{32}\.enc$/.test(row.photoName ?? ''), row.photoMime], [true, 'image/jpeg']);
  const onDisk = readFileSync(resolve(selfie.selfieDirectory(), row.photoName!), 'utf8');
  check('fail disulitkan: bukan JPEG, tiada GPS atau model telefon', [onDisk.startsWith('v1:'), onDisk.includes('Exif'), onDisk.includes('SM-A515F')], [true, false, false]);
  const decrypted = Buffer.from(decryptSecret(onDisk), 'base64');
  check('isi selepas nyahsulit = JPEG tanpa EXIF, bait demi bait', decrypted.equals(cleanJpeg), true);
  check('kali kedua: 409 selfie_exists (tidak diganti)', (await upload(tokenA, first.body.clientPunchId, exifJpeg)).body.code, 'selfie_exists');
  const raced = await punchNow(tokenA);
  const both = await Promise.all([upload(tokenA, raced.body.clientPunchId, exifJpeg), upload(tokenA, raced.body.clientPunchId, textPng, 'image/png')]);
  check('dua muat naik serentak: satu diterima, satu 409', both.map((r) => r.status).sort(), [200, 409]);
  const resend = await kit.call('POST', '/api/saya/punch', { bearer: tokenA, payload: first.body });
  check('hantar semula punch: selfie.uploaded true', [resend.body.duplicate, resend.body.selfie.uploaded], [true, true]);
  const png = await punchNow(tokenA);
  check('PNG diterima, teks dibuang', (await upload(tokenA, png.body.clientPunchId, textPng, 'image/png')).body.bytes, cleanPng.length);

  section('Terlalu lewat');
  const late = await punchNow(tokenA);
  await prisma.appPunch.updateMany({ where: { clientPunchId: late.body.clientPunchId }, data: { receivedAt: new Date(Date.now() - 73 * 3_600_000) } });
  check('punch diterima lebih 72 jam lalu: 410 selfie_too_late', (await upload(tokenA, late.body.clientPunchId, exifJpeg)).body.code, 'selfie_too_late');

  section('Melihat: kebenaran sendiri dan log');
  const list = await kit.call('GET', '/api/mobile/punches?pageSize=50', { as: 'viewer' });
  const listed = (list.body.rows as Array<Record<string, unknown>>).find((r) => r.id === row.id);
  check('senarai (view): ada baris, swafoto "stored", nama fail tidak didedahkan', [list.status, listed?.selfie, JSON.stringify(list.body).includes(row.photoName!)], [200, 'stored', false]);
  check('kerani tanpa skrin: senarai 403', (await kit.call('GET', '/api/mobile/punches', { as: 'clerk' })).status, 403);
  check('staf sendiri (kuki): senarai 403', (await kit.call('GET', '/api/mobile/punches', { as: 'staffA' })).status, 403);
  check('staf sendiri (bearer aplikasi): laluan pentadbir tidak terima token aplikasi', (await kit.call('GET', '/api/mobile/punches', { bearer: tokenA })).status, 401);
  check('view sahaja, tiada "Lihat Swafoto": 403', (await kit.call('GET', `/api/mobile/punches/${String(row.id)}/selfie`, { as: 'viewer' })).status, 403);
  check('view sahaja: log akses 403', (await kit.call('GET', `/api/mobile/punches/${String(row.id)}/selfie-log`, { as: 'viewer' })).status, 403);
  const viewed = await kit.call('GET', `/api/mobile/punches/${String(row.id)}/selfie`, { as: 'admin' });
  check('pentadbir dengan "Lihat Swafoto": gambar bersih', [viewed.status, viewed.headers['content-type'], viewed.raw.equals(cleanJpeg)], [200, 'image/jpeg', true]);
  check('tidak disimpan cache, nosniff', [viewed.headers['cache-control'], viewed.headers['x-content-type-options']], ['no-store, private', 'nosniff']);
  check('id tidak wujud: 404', (await kit.call('GET', '/api/mobile/punches/999999999/selfie', { as: 'admin' })).status, 404);
  check('punch tanpa swafoto: 404', (await kit.call('GET', `/api/mobile/punches/${String((await prisma.appPunch.findFirstOrThrow({ where: { clientPunchId: late.body.clientPunchId } })).id)}/selfie`, { as: 'admin' })).status, 404);
  const log = await kit.call('GET', `/api/mobile/punches/${String(row.id)}/selfie-log`, { as: 'admin' });
  check('log akses: muat naik oleh staf, dilihat oleh pentadbir', (log.body.rows as Array<{ action: string; actorLabel: string }>).map((r) => [r.action, r.actorLabel]), [['view', people.admin.fullName], ['upload', people.staffA.fullName]]);

  section('Tempoh simpan');
  check('belum tamat: tiada dipadam', await selfie.purgeExpiredSelfies(90), 0);
  await prisma.appPunch.update({ where: { id: row.id }, data: { photoAt: new Date(Date.now() - 91 * 86_400_000) } });
  check('lebih 90 hari: satu dipadam', await selfie.purgeExpiredSelfies(90), 1);
  const purgedRow = await prisma.appPunch.findUniqueOrThrow({ where: { id: row.id } });
  check('fail dibuang, nama dikosongkan, tarikh padam direkod', [existsSync(resolve(selfie.selfieDirectory(), row.photoName!)), purgedRow.photoName, purgedRow.photoDeletedAt !== null], [false, null, true]);
  check('selepas dipadam: lihat 404', (await kit.call('GET', `/api/mobile/punches/${String(row.id)}/selfie`, { as: 'admin' })).status, 404);
  check('senarai menunjukkan "deleted"', ((await kit.call('GET', '/api/mobile/punches?pageSize=50', { as: 'admin' })).body.rows as Array<Record<string, unknown>>).find((r) => r.id === row.id)?.selfie, 'deleted');
  check('muat naik semula selepas dipadam: 409 (tidak diganti)', (await upload(tokenA, first.body.clientPunchId, exifJpeg)).body.code, 'selfie_exists');
  check('pemadaman direkod dalam log', (await prisma.appPhotoAccessLog.count({ where: { appPunchId: row.id, action: 'purge' } })), 1);

  await kit.setMobile({ selfieEnabled: '0', selfieRetentionDays: '30' });
  const pngRow = await prisma.appPunch.findFirstOrThrow({ where: { clientPunchId: png.body.clientPunchId } });
  await prisma.appPunch.update({ where: { id: pngRow.id }, data: { photoAt: new Date(Date.now() - 31 * 86_400_000) } });
  await selfie.purgeExpiredSelfiesFromSettings();
  check('swafoto dimatikan: gambar lama tetap dipadam ikut tetapan (30 hari)', (await prisma.appPunch.findUniqueOrThrow({ where: { id: pngRow.id } })).photoName, null);
  check('swafoto dimatikan: muat naik baharu ditolak', (await upload(tokenA, (await punchNow(tokenA)).body.clientPunchId, exifJpeg)).body.code, 'selfie_disabled');
} finally {
  await kit.cleanup();
  const { disconnectDb } = await import('../apps/server/src/db.js');
  await disconnectDb();
}

finish();
