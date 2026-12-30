/**
 * Phone app punches: server-side geofence, offline queue without duplicates, doubtful time, fake GPS.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-mobile-punch.mts
 *
 * Pure rules with exact values first, then the real routes behind the real auth hook. Every punch is
 * made by accounts created for the run, and every row they produce (punches, app punches, exceptions,
 * attendance records, one far-past payroll period) is removed at the end.
 */
import { randomUUID } from 'node:crypto';

import { createKit, check, finish, section } from './mobile-kit.mts';

const punch = await import('../apps/server/src/mobile/punch.js');
const { DEFAULT_MOBILE_SETTINGS } = await import('../apps/server/src/mobile/settings.js');
const settings = DEFAULT_MOBILE_SETTINGS;

// ---------------------------------------------------------------------------
section('Geometri');
check('1 darjah latitud = 111195 m (R 6371 km)', Math.round(punch.haversineMeters({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })), 111195);
check('0.001 darjah latitud di Sibu = 111 m', Math.round(punch.haversineMeters({ latitude: 2.2873, longitude: 111.8305 }, { latitude: 2.2883, longitude: 111.8305 })), 111);
check('titik sama = 0 m', punch.haversineMeters({ latitude: 2.2873, longitude: 111.8305 }, { latitude: 2.2873, longitude: 111.8305 }), 0);
check('kelajuan: 10 km dalam 10 minit = 60 km/j', punch.impliedSpeedKmh(10_000, null, null, 600), 60);
check('kelajuan: ketepatan ditolak dahulu (10 km, 100 m + 100 m)', Math.round(punch.impliedSpeedKmh(10_000, 100, 100, 600) * 10) / 10, 58.8);
check('kelajuan: bawah seminit dikira seminit', punch.impliedSpeedKmh(1000, null, null, 5), 60);
check('kelajuan: dalam ralat ketepatan = 0', punch.impliedSpeedKmh(150, 100, 100, 10), 0);

section('Masa');
const received = new Date('2027-01-05T00:30:00.000Z');
const clock = (over: Partial<Parameters<typeof punch.evaluateTime>[0]>) =>
  punch.evaluateTime(
    {
      receivedAt: received,
      deviceTime: new Date(received.getTime() - 1000),
      sentAt: new Date(received.getTime() - 1000),
      capturedElapsedMs: null,
      sentElapsedMs: null,
      capturedBootCount: null,
      sentBootCount: null,
      ...over,
    },
    settings,
  );
const online = clock({});
check('dalam talian: masa pelayan, tiada bendera, hanyut -1 s', [online.timeBasis, online.punchAt.toISOString(), online.flags.length, online.clockDriftS], ['server', received.toISOString(), 0, -1]);
const queued = clock({
  deviceTime: new Date(received.getTime() - 2 * 3_600_000),
  sentAt: received,
  capturedElapsedMs: 5_000_000,
  sentElapsedMs: 5_000_000 + 2 * 3_600_000,
});
check('luar talian 2 jam (masa sejak but): punchAt tepat 2 jam sebelum tiba', [queued.timeBasis, queued.punchAt.toISOString(), queued.ageSeconds], ['monotonic', '2027-01-04T22:30:00.000Z', 7200]);
// Semakan bebas F4: masa daripada telefon boleh direka walaupun konsisten, jadi ia sentiasa disemak.
check('luar talian, masa konsisten: tetap ditanda untuk semakan (satu bendera)', queued.flags.map((f) => [f.kind, f.detail]), [['app_time_suspect', 'Punch luar talian: masa diambil daripada telefon, 120 minit sebelum tiba di pelayan; sila semak']]);
const behind = clock({ deviceTime: new Date(received.getTime() - 1_800_000), sentAt: new Date(received.getTime() - 1_795_000) });
check(
  'jam telefon diundur 30 minit lalu "punch dalam talian": masa pelayan digunakan, hanyut ditanda',
  [behind.timeBasis, behind.punchAt.toISOString(), behind.clockDriftS, behind.flags.map((f) => f.detail)],
  ['server', received.toISOString(), -1795, ['Jam telefon kurang 30 minit berbanding jam pelayan']],
);
const tooOld = clock({ deviceTime: new Date(received.getTime() - 80 * 3_600_000), sentAt: received });
check(
  'luar talian 80 jam (had 72): disimpan dengan masa telefon dan ditanda',
  [tooOld.timeBasis, tooOld.punchAt.toISOString(), tooOld.flags.map((f) => f.detail)],
  ['device', '2027-01-01T16:30:00.000Z', ['Punch luar talian tiba 80 jam selepas diambil (had 72 jam)']],
);
const future = clock({ deviceTime: new Date(received.getTime() + 600_000), sentAt: received });
check(
  'masa punch 10 minit di hadapan masa hantar: masa pelayan, ditanda',
  [future.timeBasis, future.punchAt.toISOString(), future.flags.map((f) => f.kind)],
  ['server', received.toISOString(), ['app_time_suspect']],
);
const moved = clock({
  deviceTime: new Date(received.getTime() - 3 * 3_600_000),
  sentAt: received,
  capturedElapsedMs: 1_000,
  sentElapsedMs: 1_000 + 3_600_000,
});
check(
  'jam diubah antara ambil dan hantar: umur ikut masa sejak but (1 jam), ditanda 120 minit',
  [moved.punchAt.toISOString(), moved.flags.map((f) => f.detail)],
  ['2027-01-04T23:30:00.000Z', ['Jam telefon diubah sebanyak 120 minit antara punch diambil dan dihantar']],
);
const rebooted = clock({
  deviceTime: new Date(received.getTime() - 3_600_000),
  sentAt: received,
  capturedElapsedMs: 9_000_000,
  sentElapsedMs: 20_000,
  capturedBootCount: 4,
  sentBootCount: 5,
});
check('telefon dihidupkan semula di antara: ikut jam telefon', [rebooted.timeBasis, rebooted.punchAt.toISOString()], ['device', '2027-01-04T23:30:00.000Z']);

section('Tempat');
const place = { name: 'Hospital Ujian', latitude: 2.2873, longitude: 111.8305, radiusM: 200 };
const at = (northM: number, accuracyM: number | null = 15, isMock = false) => ({
  latitude: 2.2873 + northM / 111_195,
  longitude: 111.8305,
  accuracyM,
  isMock,
});
const inside = punch.evaluatePlace(at(100), place, settings);
check('100 m dari lokasi: di dalam, tiada bendera', [inside.distanceM, inside.flags.length], [100, 0]);
const outside = punch.evaluatePlace(at(300), place, settings);
check('300 m: di luar radius 200 m', [outside.distanceM, outside.flags.map((f) => [f.kind, f.detail])], [300, [['outside_geofence', '300 m dari "Hospital Ujian", di luar radius 200 m']]]);
check('tepat pada radius: di dalam', punch.evaluatePlace(at(200), place, settings).flags.length, 0);
check('ketepatan 150 m (had 100): GPS lemah', punch.evaluatePlace(at(10, 150), place, settings).flags.map((f) => f.detail), ['Ketepatan GPS 150 m, lebih buruk dari had 100 m']);
check('tiada ketepatan: GPS lemah', punch.evaluatePlace(at(10, null), place, settings).flags.map((f) => f.kind), ['gps_low_accuracy']);
const noFix = punch.evaluatePlace({ latitude: null, longitude: null, accuracyM: null, isMock: false }, place, settings);
check('tiada koordinat: GPS lemah, tiada jarak', [noFix.distanceM, noFix.flags.map((f) => f.detail)], [null, ['Telefon tidak menghantar koordinat GPS']]);
check('bendera mock: GPS palsu (dan masih diukur)', punch.evaluatePlace(at(10, 15, true), place, settings).flags.map((f) => f.kind), ['fake_gps']);
check('staf tiada lokasi: lokasi belum ditetapkan', punch.evaluatePlace(at(10), null, settings).flags.map((f) => f.kind), ['geofence_unset']);
check(
  'lokasi tiada koordinat: lokasi belum ditetapkan',
  punch.evaluatePlace(at(10), { ...place, latitude: null, longitude: null }, settings).flags.map((f) => f.detail),
  ['Lokasi kerja "Hospital Ujian" belum ada koordinat; jarak tidak dapat disemak'],
);

section('Perjalanan mustahil');
const base = { punchAt: new Date('2027-01-05T00:00:00Z'), latitude: 2.2873, longitude: 111.8305, accuracyM: 10 };
check('tiada punch jiran: tiada bendera', punch.evaluateTravel(base, null, settings), null);
check(
  '5 km dalam 30 minit: munasabah',
  punch.evaluateTravel({ ...base, punchAt: new Date('2027-01-05T00:30:00Z'), latitude: 2.2873 + 5000 / 111_195 }, base, settings),
  null,
);
const jump = punch.evaluateTravel({ ...base, punchAt: new Date('2027-01-05T00:10:00Z'), latitude: 2.2873 + 50_000 / 111_195 }, base, settings);
check('50 km dalam 10 minit: GPS palsu', [jump?.kind, jump?.detail], ['fake_gps', 'Perjalanan mustahil: 50.0 km dalam 10 minit (300 km/j, had 200 km/j)']);

section('Kadar per akaun');
let paced = 0;
try {
  for (let i = 0; i < 31; i += 1) {
    punch.assertPunchPace(-777, 1_000_000);
    paced += 1;
  }
} catch (error) {
  check('punch ke-31 dalam seminit ditolak 429', (error as { status?: number }).status, 429);
}
check('30 diterima dahulu', paced, 30);
punch.assertPunchPace(-777, 1_000_000 + 61_000);
check('minit berikutnya: dibenarkan semula', true, true);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB ujian)');
const { mobileRoutes } = await import('../apps/server/src/routes/mobile.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { zonedDateOnly, dateOnlyFromKey, timeOnDateOnly } = await import('../apps/server/src/time.js');
const kit = await createKit({ register: [mobileRoutes] });
const { prisma, people } = kit;
const zone = loadEnv().ORG_TIMEZONE;
const extra = { locationId: 0, periodId: 0 };

try {
  await kit.setMobile({ enabled: '1' });
  const installA = kit.newInstallation();
  const loginA = await kit.login('staffA', installA);
  const tokenA = loginA.body.accessToken as string;
  check('staf A log masuk', loginA.status, 200);

  const north = (m: number) => kit.location.latitude + m / 111_195;
  const send = (token: string, body: Record<string, unknown>) => kit.call('POST', '/api/saya/punch', { bearer: token, payload: body });
  /**
   * A punch taken `ageMs` ago, aged by time since boot, sent now with an honest clock. Each one is
   * 0.1 m east of the last, so no two share coordinates unless a check means them to.
   */
  let nudge = 0;
  const taken = (ageMs: number, over: Record<string, unknown> = {}) => {
    const now = Date.now();
    nudge += 1;
    return {
      clientPunchId: randomUUID(),
      deviceTime: new Date(now - ageMs).toISOString(),
      sentAt: new Date(now).toISOString(),
      elapsedMs: 50_000_000,
      sentElapsedMs: 50_000_000 + ageMs,
      latitude: north(50),
      longitude: kit.location.longitude + nudge * 0.000001,
      accuracyM: 12,
      isMock: false,
      ...over,
    };
  };
  const exceptionsOf = (punchId: number) =>
    prisma.attendanceException.findMany({ where: { staffId: people.staffA.staffId, detail: { endsWith: `#${String(punchId)}` } }, select: { kind: true } });

  section('  Permintaan tidak sah ditolak');
  check('sesi kuki (web): 403 app_token_required', (await kit.call('POST', '/api/saya/punch', { as: 'staffA', payload: taken(0) })).body.code, 'app_token_required');
  check('tanpa sebarang pengesahan: 401', (await kit.call('POST', '/api/saya/punch', { payload: taken(0) })).status, 401);
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { allowAppCheckIn: false } });
  check('allowAppCheckIn dimatikan: 403 checkin_not_allowed', (await send(tokenA, taken(0))).body.code, 'checkin_not_allowed');
  await prisma.userAccount.update({ where: { id: people.staffA.accountId }, data: { allowAppCheckIn: true } });
  check('latitude tanpa longitude: 400', (await send(tokenA, { ...taken(0), longitude: null })).status, 400);
  check('clientPunchId pelik: 400', (await send(tokenA, { ...taken(0), clientPunchId: 'a b' })).status, 400);
  check('kunci tidak dikenali: 400', (await send(tokenA, { ...taken(0), staffId: people.staffB.staffId })).status, 400);
  const punchesBefore = await prisma.punch.count({ where: { staffId: people.staffA.staffId } });
  check('tiada punch ditulis oleh permintaan yang ditolak', punchesBefore, 0);

  section('  Punch dalam kawasan, dalam talian');
  const p1Body = taken(0);
  const p1 = await send(tokenA, p1Body);
  check('diterima, dikira, tiada bendera', [p1.status, p1.body.duplicate, p1.body.counted, p1.body.flagged, p1.body.timeBasis], [200, false, true, false, 'server']);
  check('jarak 50 m, radius 200 m, nama lokasi', [p1.body.distanceM, p1.body.radiusM, p1.body.location?.name], [50, 200, `Ujian Telefon ${kit.stamp}`]);
  const p1Row = await prisma.punch.findUniqueOrThrow({ where: { id: p1.body.punchId }, include: { appPunch: true } });
  check('punch sumber app dengan koordinat dan jarak', [p1Row.source, Number(p1Row.latitude).toFixed(5), p1Row.distanceM, p1Row.appPunch?.clientPunchId], ['app', north(50).toFixed(5), 50, p1Body.clientPunchId]);
  check('rekod kehadiran hari ini dikira semula oleh enjin sedia ada', (await prisma.attendanceRecord.findUnique({ where: { staffId_workDate: { staffId: people.staffA.staffId, workDate: zonedDateOnly(new Date(p1.body.punchAt), zone) } } })) !== null, true);
  check('tiada pengecualian telefon untuk punch bersih', (await exceptionsOf(p1.body.punchId)).length, 0);

  section('  Hantar semula (baris gilir luar talian)');
  const again = await send(tokenA, p1Body);
  check('hantar semula: keputusan asal, tiada punch kedua', [again.status, again.body.duplicate, again.body.punchId, again.body.punchAt], [200, true, p1.body.punchId, p1.body.punchAt]);
  check('bilangan punch kekal 1', await prisma.punch.count({ where: { staffId: people.staffA.staffId } }), 1);
  const racedBody = taken(3_600_000);
  const raced = await Promise.all([send(tokenA, racedBody), send(tokenA, racedBody), send(tokenA, racedBody)]);
  check('tiga hantaran serentak id sama: satu punch, jawapan sama', [new Set(raced.map((r) => r.body.punchId)).size, raced.filter((r) => r.body.duplicate === false).length], [1, 1]);
  check('jumlah punch 2', await prisma.punch.count({ where: { staffId: people.staffA.staffId } }), 2);

  section('  Ketukan berulang');
  const tap = await send(tokenA, taken(0));
  check('punch kedua dalam tetingkap ulangan: disimpan, tidak dikira', [tap.status, tap.body.counted, tap.body.duplicate], [200, false, false]);
  check('ketukan berulang yang bersih: tiada pengecualian', (await exceptionsOf(tap.body.punchId)).length, 0);

  section('  Punch meragukan: disimpan dan menaikkan pengecualian');
  const outsideP = await send(tokenA, taken(2 * 3_600_000, { latitude: north(300) }));
  check('di luar kawasan: disimpan, dikira, ditanda', [outsideP.status, outsideP.body.counted, outsideP.body.flags, outsideP.body.distanceM], [200, true, ['app_time_suspect', 'outside_geofence'], 300]);
  check('pengecualian outside_geofence (jenis sedia ada) dinaikkan, dengan tanda luar talian', (await exceptionsOf(outsideP.body.punchId)).map((e) => e.kind), ['app_time_suspect', 'outside_geofence']);
  check('mesej jujur untuk telefon', outsideP.body.messages, ['Punch luar talian: masa diambil daripada telefon, 120 minit sebelum tiba di pelayan; sila semak', `300 m dari "Ujian Telefon ${kit.stamp}", di luar radius 200 m`]);
  const weak = await send(tokenA, taken(4 * 3_600_000, { accuracyM: 500 }));
  check('ketepatan 500 m: gps_low_accuracy', (await exceptionsOf(weak.body.punchId)).map((e) => e.kind), ['app_time_suspect', 'gps_low_accuracy']);
  const mock = await send(tokenA, taken(6 * 3_600_000, { isMock: true }));
  check('bendera mock: fake_gps, punch tetap disimpan dan dikira', [mock.body.counted, (await exceptionsOf(mock.body.punchId)).map((e) => e.kind)], [true, ['app_time_suspect', 'fake_gps']]);
  const blind = await send(tokenA, taken(8 * 3_600_000, { latitude: null, longitude: null, accuracyM: null }));
  check('tiada koordinat: disimpan, gps_low_accuracy', [blind.status, blind.body.distanceM, (await exceptionsOf(blind.body.punchId)).map((e) => e.kind)], [200, null, ['app_time_suspect', 'gps_low_accuracy']]);
  const far = await send(tokenA, taken(30 * 60_000, { latitude: north(300_000) }));
  check('300 km dari punch 30 minit kemudian: perjalanan mustahil', (await exceptionsOf(far.body.punchId)).map((e) => e.kind).sort(), ['app_time_suspect', 'fake_gps', 'outside_geofence']);
  const old = await send(tokenA, taken(80 * 3_600_000, { latitude: north(20), longitude: kit.location.longitude + 0.0001 }));
  check('tiba 80 jam kemudian: app_time_suspect, punchAt ikut umur', [(await exceptionsOf(old.body.punchId)).map((e) => e.kind), Math.round((Date.parse(old.body.receivedAt) - Date.parse(old.body.punchAt)) / 3_600_000)], [['app_time_suspect'], 80]);
  const skewNow = Date.now();
  const skew = await send(tokenA, {
    ...taken(10 * 3_600_000, { latitude: north(30), longitude: kit.location.longitude + 0.0002 }),
    deviceTime: new Date(skewNow - 10 * 3_600_000 - 1_800_000).toISOString(),
    sentAt: new Date(skewNow - 1_800_000).toISOString(),
  });
  check('jam telefon kurang 30 minit: punch disimpan pada masa sebenar, ditanda', [(await exceptionsOf(skew.body.punchId)).map((e) => e.kind), Math.round((Date.parse(skew.body.receivedAt) - Date.parse(skew.body.punchAt)) / 3_600_000)], [['app_time_suspect'], 10]);
  const futureP = await send(tokenA, { ...taken(0, { latitude: north(40), longitude: kit.location.longitude + 0.0003 }), elapsedMs: undefined, sentElapsedMs: undefined, deviceTime: new Date(Date.now() + 15 * 60_000).toISOString() });
  check('masa telefon di hadapan: masa pelayan digunakan, ditanda', [futureP.body.timeBasis, (await exceptionsOf(futureP.body.punchId)).map((e) => e.kind)], ['server', ['app_time_suspect']]);
  const repeat = await send(tokenA, taken(48 * 3_600_000, { latitude: p1Body.latitude, longitude: p1Body.longitude }));
  check('koordinat sama tepat dengan punch hari lain: fake_gps', (await exceptionsOf(repeat.body.punchId)).map((e) => e.kind), ['app_time_suspect', 'fake_gps']);
  const flaggedAgain = await send(tokenA, { ...taken(0), clientPunchId: (await prisma.appPunch.findFirstOrThrow({ where: { punchId: outsideP.body.punchId } })).clientPunchId });
  check('hantar semula punch bertanda: bendera dan mesej asal dipulangkan', [flaggedAgain.body.duplicate, flaggedAgain.body.flags, flaggedAgain.body.messages.length], [true, ['app_time_suspect', 'outside_geofence'], 2]);
  check('setiap pengecualian ada tarikh kerja dan staf', await prisma.attendanceException.count({ where: { staffId: people.staffA.staffId, kind: { in: ['outside_geofence', 'gps_low_accuracy', 'fake_gps', 'app_time_suspect'] }, workDate: null } }), 0);

  section('  Lokasi kerja tiada atau tiada koordinat');
  const loginC = await kit.login('staffC', kit.newInstallation());
  const noPlace = await send(loginC.body.accessToken, taken(0));
  check('staf tanpa lokasi: disimpan, geofence_unset, tiada jarak', [noPlace.status, noPlace.body.distanceM, noPlace.body.flags], [200, null, ['geofence_unset']]);
  const bare = await prisma.location.create({ data: { name: `Ujian Tanpa Koordinat ${kit.stamp}` } });
  extra.locationId = bare.id;
  await prisma.staff.update({ where: { id: people.staffB.staffId }, data: { locationId: bare.id } });
  const loginB = await kit.login('staffB', kit.newInstallation());
  const bareP = await send(loginB.body.accessToken, taken(0));
  check('lokasi tanpa koordinat: disimpan, geofence_unset', [bareP.status, bareP.body.flags], [200, ['geofence_unset']]);

  section('  Akses silang');
  const stolenId = await send(loginB.body.accessToken, { ...taken(5 * 3_600_000), clientPunchId: p1Body.clientPunchId });
  check('staf B guna clientPunchId staf A: punch B sendiri, bukan keputusan A', [stolenId.body.duplicate, stolenId.body.punchId === p1.body.punchId], [false, false]);
  const todayB = await kit.call('GET', '/api/saya/punch/hari-ini', { bearer: loginB.body.accessToken });
  const midnight = timeOnDateOnly(zonedDateOnly(new Date(), zone), '00:00', zone);
  check(
    'hari-ini staf B hanya menyenaraikan punch B sendiri',
    (todayB.body.punches as unknown[]).length,
    await prisma.punch.count({ where: { staffId: people.staffB.staffId, punchAt: { gte: midnight } } }),
  );
  check('punch hari ini B hanya milik B', await prisma.punch.count({ where: { id: { in: [stolenId.body.punchId, bareP.body.punchId] }, staffId: people.staffB.staffId } }), 2);

  section('  Hari ini untuk skrin Utama');
  const todayA = await kit.call('GET', '/api/saya/punch/hari-ini', { bearer: tokenA });
  check('bearer: boleh punch, lokasi dengan koordinat', [todayA.status, todayA.body.canPunch, todayA.body.location?.radiusM, todayA.body.location?.latitude], [200, true, 200, kit.location.latitude]);
  check('punch hari ini termasuk punch pertama', (todayA.body.punches as Array<{ clientPunchId: string | null }>).some((row) => row.clientPunchId === p1Body.clientPunchId), true);
  const todayCookie = await kit.call('GET', '/api/saya/punch/hari-ini', { as: 'staffA' });
  check('kuki web: boleh baca, tetapi tidak boleh punch', [todayCookie.status, todayCookie.body.canPunch, todayCookie.body.reasons], [200, false, ['app_token_required']]);

  section('  Tempoh gaji dikunci tidak disentuh');
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `UJTEL${kit.stamp}`.slice(0, 24),
      name: `Ujian Telefon Dikunci ${kit.stamp}`,
      periodYear: 2001,
      periodMonth: 1,
      fromDate: dateOnlyFromKey('2001-01-01'),
      toDate: dateOnlyFromKey('2001-01-31'),
      paymentDate: dateOnlyFromKey('2001-01-31'),
      status: 'closed',
    },
  });
  extra.periodId = period.id;
  const lockedAge = Date.now() - Date.parse('2001-01-15T02:00:00Z');
  const lockedP = await send(tokenA, taken(lockedAge, { latitude: north(60), longitude: kit.location.longitude + 0.0004 }));
  check('punch ke tempoh dikunci: disimpan tetapi tidak dikira', [lockedP.status, lockedP.body.counted, lockedP.body.flags], [200, false, ['app_time_suspect']]);
  check('mesej menyebut tempoh dikunci', (lockedP.body.messages as string[]).some((m) => m.includes('sudah dikunci')), true);
  check('tiada rekod kehadiran ditulis untuk hari dalam tempoh dikunci', await prisma.attendanceRecord.count({ where: { staffId: people.staffA.staffId, workDate: { gte: dateOnlyFromKey('2001-01-01'), lte: dateOnlyFromKey('2001-01-31') } } }), 0);

  section('  Aplikasi dimatikan: tiada punch langsung');
  await kit.setMobile({ enabled: '0' });
  const countOff = await prisma.punch.count();
  check('punch ditolak (token tidak diterima)', (await send(tokenA, taken(0))).status, 401);
  check('tiada baris punch baharu', await prisma.punch.count(), countOff);
  await kit.setMobile({ enabled: '1' });

  section('  Kadar per akaun melalui laluan');
  const statuses: number[] = [];
  for (let i = 0; i < 31; i += 1) statuses.push((await send(loginB.body.accessToken, { clientPunchId: 'x' })).status);
  check('ke-31 dalam seminit: 429 (dikira selepas pengesahan)', statuses.at(-1), 429);
} finally {
  if (extra.periodId !== 0) await prisma.payrollPeriod.delete({ where: { id: extra.periodId } });
  await kit.cleanup();
  if (extra.locationId !== 0) await prisma.location.deleteMany({ where: { id: extra.locationId } });
  const { disconnectDb } = await import('../apps/server/src/db.js');
  await disconnectDb();
}

finish();
