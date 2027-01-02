/**
 * The published app (one build for every organisation) and the person's own duty roster.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-mobile-store-app.mts
 *
 * Real routes behind the real auth hook, with accounts made for the run and removed at the end.
 */
import { createKit, check, finish, section } from './mobile-kit.mts';

const { mobileRoutes } = await import('../apps/server/src/routes/mobile.js');
const { selfRosterRoutes } = await import('../apps/server/src/routes/self-roster.js');
const { todayKey } = await import('../apps/server/src/hr/requests/claim.js');
const { disconnectDb } = await import('../apps/server/src/db.js');
const { invalidateAppClients } = await import('../apps/server/src/mobile/tokens.js');

const kit = await createKit({ register: [mobileRoutes, selfRosterRoutes] });
const { prisma } = kit;
const before = await prisma.appClient.findMany({ where: { clientId: { startsWith: 'pintams-' } } });
const staffId = kit.people.staffA.staffId;
const dates = { gte: new Date('2031-03-03'), lte: new Date('2031-03-07') };
const holiday = await prisma.holiday.create({ data: { name: `Cuti ${kit.stamp}`, date: new Date('2031-03-06'), stateCode: 'UJIAN' } });
const pattern = await prisma.workPattern.create({
  data: { name: `Corak ${kit.stamp}`, timeBlocks: { create: [{ blockOrder: 1, startTime: '22:00', endTime: '06:00', endsNextDay: true, breakMinutes: 30 }] } },
});
const shift = await prisma.shift.create({ data: { code: `U${kit.stamp}`.slice(0, 20), name: 'Malam ujian', colour: '#123456', workPatternId: pattern.id } });

try {
  section('Aplikasi yang diterbitkan');
  await kit.setMobile({ enabled: '0' });
  const phone = kit.newInstallation();
  const off = await kit.login('staffA', phone, { clientId: 'pintams-android' });
  check('aplikasi MATI: ditolak, tiada baris klien dibuat kerana ini', [off.status, off.body.code], [403, 'mobile_disabled']);
  await kit.setMobile({ enabled: '1' });
  const on = await kit.login('staffA', phone, { clientId: 'pintams-android' });
  check('log masuk tanpa menyediakan klien dahulu', [on.status, typeof on.body.accessToken], [200, 'string']);
  const rows = await prisma.appClient.findMany({ where: { clientId: 'pintams-android' } });
  check('satu baris klien untuk organisasi ini', rows.map((row) => [row.platform, row.status]), [['android', 'active']]);
  check('platform lain dengan ID Android ditolak', (await kit.login('staffA', phone, { clientId: 'pintams-android', platform: 'ios' })).body.code, 'client_inactive');
  check('ID yang tidak dikenali tetap ditolak', (await kit.login('staffA', phone, { clientId: 'pintams-lain' })).body.code, 'client_inactive');
  await prisma.appClient.update({ where: { clientId: 'pintams-android' }, data: { status: 'suspended' } });
  invalidateAppClients();
  check('digantung pentadbir: kekal digantung', (await kit.login('staffA', phone, { clientId: 'pintams-android' })).body.code, 'client_inactive');
  await prisma.appClient.update({ where: { clientId: 'pintams-android' }, data: { status: 'active' } });
  invalidateAppClients();

  section('Hari ini ikut waktu organisasi');
  // Half past midnight on 3 January in Malaysia is still 2 January in UTC.
  const RealDate = Date;
  const fixed = RealDate.parse('2027-01-02T16:30:00Z');
  globalThis.Date = class extends RealDate {
    constructor(...given: unknown[]) {
      super(...((given.length === 0 ? [fixed] : given) as [number]));
    }
  } as DateConstructor;
  const today = todayKey();
  globalThis.Date = RealDate;
  check('selepas tengah malam, tuntutan untuk hari baharu tidak dikira masa hadapan', today, '2027-01-03');

  section('Jadual sendiri');
  const bearer = (await kit.login('staffA', phone, { clientId: 'pintams-android' })).body.accessToken as string;
  await prisma.rosterEntry.createMany({
    data: [
      { staffId, workDate: new Date('2031-03-03'), entryType: 'work', shiftId: shift.id },
      { staffId, workDate: new Date('2031-03-04'), entryType: 'rest' },
      { staffId, workDate: new Date('2031-03-05'), entryType: 'leave' },
      { staffId: kit.people.staffB.staffId, workDate: new Date('2031-03-07'), entryType: 'work', shiftId: shift.id },
    ],
  });
  const url = '/api/saya/jadual?dari=2031-03-03&hingga=2031-03-07';
  const mine = await kit.call('GET', url, { bearer });
  check('lima hari, satu baris sehari', [mine.status, mine.body.rows.length], [200, 5]);
  check('syif malam dengan waktunya', [mine.body.rows[0].shift.name, mine.body.rows[0].blocks], ['Malam ujian', [{ start: '22:00', end: '06:00', endsNextDay: true, breakMinutes: 30 }]]);
  check('rehat dan cuti tiada waktu', mine.body.rows.slice(1, 3).map((row: any) => [row.entryType, row.blocks.length]), [['rest', 0], ['leave', 0]]);
  check('nama cuti umum disertakan', mine.body.rows[3].holidayName, holiday.name);
  check('syif rakan sekerja tidak dibaca', [mine.body.rows[4].rostered, mine.body.rows[4].entryType], [false, 'none']);
  await prisma.staff.update({ where: { id: staffId }, data: { workPatternId: pattern.id } });
  const fallback = (await kit.call('GET', url, { bearer })).body.rows[4];
  check('tanpa jadual: ikut pola kerja staf', [fallback.rostered, fallback.entryType, fallback.patternName, fallback.blocks.length], [false, 'work', pattern.name, 1]);
  check('terlalu panjang ditolak', (await kit.call('GET', '/api/saya/jadual?dari=2031-01-01&hingga=2031-12-31', { bearer })).status, 400);
  check('tarikh terbalik ditolak', (await kit.call('GET', '/api/saya/jadual?dari=2031-03-07&hingga=2031-03-03', { bearer })).status, 400);
  check('tanpa log masuk: 401', (await kit.call('GET', url)).status, 401);
} finally {
  await prisma.rosterEntry.deleteMany({ where: { workDate: dates, staffId: { in: [staffId, kit.people.staffB.staffId] } } });
  await prisma.staff.update({ where: { id: staffId }, data: { workPatternId: null } });
  await prisma.shift.delete({ where: { id: shift.id } });
  await prisma.workPattern.delete({ where: { id: pattern.id } });
  await prisma.holiday.delete({ where: { id: holiday.id } });
  await kit.cleanup();
  await prisma.appClient.deleteMany({ where: { clientId: { startsWith: 'pintams-' }, id: { notIn: before.map((row) => row.id) } } });
  await disconnectDb();
}
finish();
