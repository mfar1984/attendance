/**
 * Half-day leave (morning or afternoon) and prorated entitlement per leave type.
 *
 * What is checked, in order:
 *   - the day arithmetic: a half day is charged 0.5, a payslip's stored whole days and half-day
 *     counters give the fractions back;
 *   - prorata: completed months in the joining year, s.60E rounding, no hire date means the full
 *     figure, and a type with prorata off is exactly what it was;
 *   - the work day split at its midpoint: one block, two blocks, grace widened so the punch that
 *     opens or closes the worked half is found, overtime still counted from the real day end;
 *   - the migration only adds, and both settings start off;
 *   - real routes on the dev database: a half day refused for a type that does not allow it, for a
 *     range of more than one date, and on a rest day; a morning off approved writes the mark on the
 *     roster and the record is on time from midday; an afternoon off is not an early leave; the
 *     balance and list read 0.5; a second half on the same day is refused; a half day turned into
 *     a rest day on the roster is kept; clearing the roster keeps the mark; cancelling takes it out;
 *   - the monthly summary counts half days, and payroll docks half a day for a half day absent;
 *   - the Today board expects somebody with the morning off from midday.
 *
 * No message is sent: the test stops before any route if SMS or Telegram is switched on, and its
 * staff carry no phone number. Everything it creates is removed at the end, payroll settings it
 * touches are put back, and loan and advance balances moved by the run are restored.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-half-day-leave.mts
 */
import { readFileSync } from 'node:fs';

import Fastify from 'fastify';

import {
  completedMonthsInYear,
  leaveDaysCharged,
  payslipDays,
  proratedEntitlement,
} from '@attendance/shared';

const { blocksForHalfDay, middleOfDay } = await import('../apps/server/src/attendance/half-day.js');
const { attendanceDeduction, parseAttendancePolicy } = await import('../apps/server/src/hr/payroll.js');

let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!pass) {
    console.log(`         expected ${JSON.stringify(expected)}`);
    console.log(`         actual   ${JSON.stringify(actual)}`);
    failures += 1;
  }
}
const section = (title: string): void => console.log(`\n${title}`);

// ---------------------------------------------------------------------------
section('Hari dicaj');
check('sehari penuh: 3 hari', leaveDaysCharged({ days: 3, halfDay: null }), 3);
check('separuh hari pagi: 0.5', leaveDaysCharged({ days: 0, halfDay: 'am' }), 0.5);
check('separuh hari petang: 0.5', leaveDaysCharged({ days: 0, halfDay: 'pm' }), 0.5);
check('nilai separuh hari tidak sah diabaikan', leaveDaysCharged({ days: 2, halfDay: 'xx' }), 2);
check('hari negatif dianggap 0', leaveDaysCharged({ days: -1, halfDay: null }), 0);

section('Hari slip gaji');
check(
  'nombor bulat + pembilang memberi semula pecahan',
  payslipDays({ scheduledDays: 20, presentDays: 19, absentDays: 0, leaveDays: 1, halfDayLeaves: 3, halfDayAbsences: 1 }),
  { scheduled: 21.5, present: 20, absent: 0.5, leave: 2.5 },
);
check(
  'slip tanpa separuh hari tidak berubah',
  payslipDays({ scheduledDays: 22, presentDays: 21, absentDays: 1, leaveDays: 0, halfDayLeaves: 0, halfDayAbsences: 0 }),
  { scheduled: 22, present: 21, absent: 1, leave: 0 },
);

// ---------------------------------------------------------------------------
section('Prorata tahun mula bekerja (s.60E)');
const d = (key: string): Date => new Date(`${key}T00:00:00Z`);
check('mula 15 Mac: 9 bulan lengkap', completedMonthsInYear(d('2026-03-15'), 2026), 9);
check('mula 1 Jun: 7 bulan lengkap', completedMonthsInYear(d('2026-06-01'), 2026), 7);
check('mula 1 Jan: 12 bulan', completedMonthsInYear(d('2026-01-01'), 2026), 12);
check('mula tahun lepas: 12 bulan', completedMonthsInYear(d('2020-07-20'), 2026), 12);
check('mula 15 Dis: tiada bulan lengkap', completedMonthsInYear(d('2026-12-15'), 2026), 0);
check('8 hari, mula 15 Mac: 6', proratedEntitlement(8, d('2026-03-15'), 2026), 6);
check('8 hari, mula 1 Jun: 4.67 dibundar ke 5', proratedEntitlement(8, d('2026-06-01'), 2026), 5);
check('8 hari, mula 1 Okt: 2', proratedEntitlement(8, d('2026-10-01'), 2026), 2);
check('14 hari, mula 1 Ogos: 5.83 dibundar ke 6', proratedEntitlement(14, d('2026-08-01'), 2026), 6);
check('16 hari, mula 1 Feb: 14.67 dibundar ke 15', proratedEntitlement(16, d('2026-02-01'), 2026), 15);
check('pecahan tepat setengah dikira sehari (6 hari, 1 bulan = 0.5)', proratedEntitlement(6, d('2026-12-01'), 2026), 1);
check('pecahan bawah setengah diabaikan (5 hari, 1 bulan = 0.42)', proratedEntitlement(5, d('2026-12-01'), 2026), 0);
check('tiada tarikh mula: kelayakan penuh', proratedEntitlement(8, null, 2026), 8);
check('tahun kedua: kelayakan penuh', proratedEntitlement(8, d('2026-03-15'), 2027), 8);

// ---------------------------------------------------------------------------
section('Hari kerja dibahagi dua');
const at = (hhmm: string): Date => new Date(`2026-12-14T${hhmm}:00+08:00`);
const office = [{ order: 1, start: at('08:00'), end: at('17:00'), breakMinutes: 60, graceBefore: 60, graceAfter: 120 }];
check('tengah hari 08:00-17:00 ialah 12:30', middleOfDay(office)?.toISOString(), at('12:30').toISOString());
const morningOff = blocksForHalfDay(office, 'am');
check('cuti pagi: bekerja 12:30-17:00', morningOff.map((b) => [b.start.toISOString(), b.end.toISOString()]), [[at('12:30').toISOString(), at('17:00').toISOString()]]);
check('cuti pagi: rehat dibahagi ikut nisbah (30 minit)', morningOff[0]?.breakMinutes, 30);
check('cuti pagi: tetingkap scan masuk bermula 07:00 seperti hari penuh', morningOff[0]?.graceBefore, 330);
check('cuti pagi: tiada had lebih masa baharu', morningOff[0]?.overtimeFrom, undefined);
const afternoonOff = blocksForHalfDay(office, 'pm');
check('cuti petang: bekerja 08:00-12:30', afternoonOff.map((b) => [b.start.toISOString(), b.end.toISOString()]), [[at('08:00').toISOString(), at('12:30').toISOString()]]);
check('cuti petang: tetingkap scan keluar hingga 19:00', afternoonOff[0]?.graceAfter, 390);
check('cuti petang: lebih masa masih dikira dari 17:00', afternoonOff[0]?.overtimeFrom?.toISOString(), at('17:00').toISOString());
check('blok asal tidak diubah', [office[0]?.start.toISOString(), office[0]?.breakMinutes], [at('08:00').toISOString(), 60]);

const split = [
  { order: 1, start: at('08:00'), end: at('12:00'), breakMinutes: 0, graceBefore: 30, graceAfter: 30 },
  { order: 2, start: at('13:00'), end: at('17:00'), breakMinutes: 0, graceBefore: 30, graceAfter: 30 },
];
check('dua blok, cuti pagi: blok petang sahaja, utuh', blocksForHalfDay(split, 'am').map((b) => [b.order, b.start.toISOString(), b.end.toISOString()]), [[2, at('13:00').toISOString(), at('17:00').toISOString()]]);
check('dua blok, cuti pagi: scan masuk dari 07:30', blocksForHalfDay(split, 'am')[0]?.graceBefore, 330);
check('dua blok, cuti petang: blok pagi sahaja, utuh', blocksForHalfDay(split, 'pm').map((b) => [b.order, b.start.toISOString(), b.end.toISOString()]), [[1, at('08:00').toISOString(), at('12:00').toISOString()]]);
check('dua blok, cuti petang: scan keluar hingga 17:30', blocksForHalfDay(split, 'pm')[0]?.graceAfter, 330);
check('tiada blok: tiada apa dibahagi', blocksForHalfDay([], 'am'), []);
check('tiada blok: tiada tengah hari', middleOfDay([]), null);

// ---------------------------------------------------------------------------
section('Potongan kehadiran separuh hari');
const docking = parseAttendancePolicy({ deductAbsent: '1', deductLate: '0', dayDivisor: '26' });
check('RM2,600 / 26 = RM100 sehari; separuh hari tidak hadir: RM50', attendanceDeduction(2600, { absentDays: 0.5, lateMinutes: 0 }, docking).absent, 50);
check('sehari setengah: RM150', attendanceDeduction(2600, { absentDays: 1.5, lateMinutes: 0 }, docking).absent, 150);
check('potongan dimatikan: 0', attendanceDeduction(2600, { absentDays: 0.5, lateMinutes: 0 }, parseAttendancePolicy({})).absent, 0);

// ---------------------------------------------------------------------------
section('Migrasi 008 menambah sahaja');
const migration = readFileSync('apps/server/prisma/migrations/008-half-day-leave.sql', 'utf8');
const statements = migration.replace(/--.*$/gm, '');
check('tiada DROP, DELETE, UPDATE, TRUNCATE, MODIFY atau RENAME', /\bDROP\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bUPDATE\s+`?\w+`?\s+SET\b|\bMODIFY\b|\bRENAME\b/i.test(statements), false);
check('tujuh lajur ditambah', (statements.match(/ADD COLUMN/g) ?? []).length, 7);
check('setiap tambahan dilindungi semakan information_schema', (statements.match(/information_schema\.COLUMNS/g) ?? []).length, 7);
check('separuh hari dan prorata lalai MATI', (statements.match(/TINYINT\(1\) NOT NULL DEFAULT 0/g) ?? []).length, 2);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { settleNotifications } = await import('../apps/server/src/notify/dispatch.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { recomputeDay } = await import('../apps/server/src/attendance/engine.js');
const { summarise, parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { entitlementFor } = await import('../apps/server/src/routes/leave.js');
const { leaveRoutes } = await import('../apps/server/src/routes/leave.js');
const { scheduleRoutes } = await import('../apps/server/src/routes/schedule.js');
const { todayRoutes } = await import('../apps/server/src/attendance/today.js');
const { dateOnlyFromKey, timeOnDateOnly, zonedDateOnly } = await import('../apps/server/src/time.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;

const [sms, telegram] = await Promise.all([
  prisma.smsConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
  prisma.telegramConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
]);
if (sms?.enabled === true || telegram?.enabled === true) {
  console.log('  SMS atau Telegram dihidupkan pada pangkalan data ini; laluan tidak diuji supaya tiada mesej dihantar.');
  failures += 1;
  await disconnectDb();
  process.exit(1);
}

const pattern = await prisma.workPattern.findFirst({
  where: { timeBlocks: { some: { startTime: '08:00', endTime: '17:00', endsNextDay: false } } },
  include: { timeBlocks: true },
});
if (pattern === null || pattern.timeBlocks.length !== 1) {
  console.log('  Pola kerja 08:00-17:00 satu blok tidak dijumpai; laluan tidak diuji.');
  failures += 1;
  await disconnectDb();
  process.exit(1);
}

const stamp = String(Date.now()).slice(-6);
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });
const settingKeys = ['deductAbsent', 'deductLate', 'dayDivisor'] as const;
const settingsBefore = await prisma.hrModuleSetting.findMany({ where: { module: 'payroll', key: { in: [...settingKeys] } } });

const person = await prisma.staff.create({
  data: { employeeNo: `HD-A-${stamp}`, fullName: 'Ujian Separuh Hari', basicSalary: 2600, workPatternId: pattern.id, hireDate: d('2020-01-01') },
});
const joiner = await prisma.staff.create({
  data: { employeeNo: `HD-B-${stamp}`, fullName: 'Ujian Prorata', workPatternId: pattern.id, hireDate: d('2026-03-15') },
});
const staffIds = [person.id, joiner.id];
const halfAuto = await prisma.leaveType.create({
  data: { code: `HDA${stamp}`, name: 'Ujian separuh hari', annualDays: 8, allowBackdated: true, requiresApproval: false, allowHalfDay: true },
});
const halfApproved = await prisma.leaveType.create({
  data: { code: `HDD${stamp}`, name: 'Ujian separuh hari dengan kelulusan', annualDays: 8, allowBackdated: true, requiresApproval: true, allowHalfDay: true },
});
const prorated = await prisma.leaveType.create({
  data: { code: `HDC${stamp}`, name: 'Ujian prorata', annualDays: 8, allowBackdated: true, prorata: true },
});
const typeIds = [halfAuto.id, halfApproved.id, prorated.id];
const periodIds: number[] = [];
const requestIds: number[] = [];
const shiftIds: number[] = [];

const punch = (key: string, hhmm: string) =>
  prisma.punch.create({ data: { staffId: person.id, punchAt: timeOnDateOnly(dateOnlyFromKey(key), hhmm, timeZone), source: 'manual', method: 'test' } });
const recordOn = (key: string) =>
  prisma.attendanceRecord.findUnique({
    where: { staffId_workDate: { staffId: person.id, workDate: dateOnlyFromKey(key) } },
    select: { status: true, leaveHalf: true, lateMinutes: true, earlyLeaveMinutes: true, overtimeMinutes: true },
  });
const rosterOn = (key: string) =>
  prisma.rosterEntry.findUnique({
    where: { staffId_workDate: { staffId: person.id, workDate: dateOnlyFromKey(key) } },
    select: { entryType: true, shiftId: true, leaveHalf: true, notes: true },
  });

const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = {
    accountId: null,
    roleId: null,
    fullName: 'Penguji Separuh Hari',
    permissions: {
      'schedule.leave': ['view', 'create', 'edit', 'approve', 'delete', 'configure'],
      'schedule.roster': ['view', 'edit', 'delete'],
      'attendance.monitor': ['view'],
    },
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(leaveRoutes);
await app.register(scheduleRoutes);
await app.register(todayRoutes);

const apply = async (body: Record<string, unknown>) => {
  const response = await app.inject({ method: 'POST', url: '/api/leave-requests', payload: { staffId: person.id, ...body } });
  const json = response.json() as Record<string, any>;
  if (typeof json['id'] === 'number') requestIds.push(json['id'] as number);
  return { status: response.statusCode, json };
};

try {
  // -- leave types: both settings off when the form does not send them
  const created = await app.inject({
    method: 'POST',
    url: '/api/leave-types',
    payload: { code: `HDB${stamp}`, name: 'Ujian tanpa separuh hari', annualDays: 8, paid: true, allowBackdated: true, requiresApproval: true },
  });
  const wholeOnlyId = (created.json() as { id: number }).id;
  typeIds.push(wholeOnlyId);
  const wholeOnly = await prisma.leaveType.findUniqueOrThrow({ where: { id: wholeOnlyId } });
  check('jenis baharu: separuh hari dan prorata MATI secara lalai', [wholeOnly.allowHalfDay, wholeOnly.prorata], [false, false]);
  const listed = ((await app.inject({ method: 'GET', url: '/api/leave-types' })).json() as Array<Record<string, any>>).find((row) => row['id'] === halfAuto.id);
  check('senarai jenis memaparkan tetapan', [listed?.['allowHalfDay'], listed?.['prorata']], [true, false]);
  const patched = await app.inject({ method: 'PATCH', url: `/api/leave-types/${String(wholeOnlyId)}`, payload: { code: `HDB${stamp}`, name: 'Ujian tanpa separuh hari', annualDays: 8, prorata: true } });
  check('tetapan prorata boleh dihidupkan', [patched.statusCode, (await prisma.leaveType.findUniqueOrThrow({ where: { id: wholeOnlyId } })).prorata], [200, true]);
  await prisma.leaveType.update({ where: { id: wholeOnlyId }, data: { prorata: false } });

  // -- refusals
  const refusedType = await apply({ leaveTypeId: wholeOnlyId, fromDate: '2026-12-14', toDate: '2026-12-14', halfDay: 'am' });
  check('separuh hari ditolak bagi jenis yang tidak membenarkannya', refusedType.status, 409);
  const refusedQuote = await app.inject({ method: 'GET', url: `/api/leave-requests/quote?staffId=${String(person.id)}&leaveTypeId=${String(wholeOnlyId)}&from=2026-12-14&to=2026-12-14&halfDay=am` });
  check('sebut harga separuh hari juga ditolak bagi jenis itu', refusedQuote.statusCode, 409);
  const refusedRange = await apply({ leaveTypeId: halfAuto.id, fromDate: '2026-12-14', toDate: '2026-12-15', halfDay: 'am' });
  check('separuh hari ditolak bagi julat lebih dari satu tarikh', refusedRange.status, 409);
  await prisma.rosterEntry.create({ data: { staffId: person.id, workDate: dateOnlyFromKey('2026-12-18'), entryType: 'rest' } });
  const refusedRest = await apply({ leaveTypeId: halfAuto.id, fromDate: '2026-12-18', toDate: '2026-12-18', halfDay: 'pm' });
  check('separuh hari ditolak pada hari rehat', refusedRest.status, 409);
  check('tiada permohonan direkod daripada penolakan', await prisma.leaveRequest.count({ where: { staffId: person.id } }), 0);

  // -- quote
  const quote = (await app.inject({ method: 'GET', url: `/api/leave-requests/quote?staffId=${String(person.id)}&leaveTypeId=${String(halfAuto.id)}&from=2026-12-14&to=2026-12-14&halfDay=am` })).json() as Record<string, any>;
  check('sebut harga pagi: 0.5 hari', [quote['days'], quote['halfDay'], quote['type']?.['allowHalfDay']], [0.5, 'am', true]);

  // -- morning off: the 12:25 scan is on time, not four hours late
  await punch('2026-12-14', '12:25');
  await punch('2026-12-14', '17:05');
  const morning = await apply({ leaveTypeId: halfAuto.id, fromDate: '2026-12-14', toDate: '2026-12-14', halfDay: 'am' });
  check('cuti pagi diluluskan terus (jenis tanpa kelulusan)', [morning.status, morning.json['status'], morning.json['days'], morning.json['halfDay']], [200, 'approved', 0.5, 'am']);
  const morningRow = await prisma.leaveRequest.findUniqueOrThrow({ where: { id: morning.json['id'] as number } });
  check('disimpan sebagai 0 hari penuh + separuh hari pagi', [morningRow.days, morningRow.halfDay], [0, 'am']);
  check('jadual tugas: hari kerja ditanda cuti pagi', await rosterOn('2026-12-14'), { entryType: 'work', shiftId: null, leaveHalf: 'am', notes: `Cuti #${String(morningRow.id)}` });
  // Out at 17:05: five minutes past the real day end, counted exactly as on a full day.
  check('kehadiran: scan 12:25 tepat masa, bukan lewat', await recordOn('2026-12-14'), { status: 'on_time', leaveHalf: 'am', lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 5 });

  // -- the same scans without leave are late, which is what the half day changes
  await punch('2026-12-17', '12:25');
  await punch('2026-12-17', '17:05');
  await recomputeDay(person.id, dateOnlyFromKey('2026-12-17'));
  const control = await recordOn('2026-12-17');
  check('perbandingan: scan sama tanpa cuti dikira lewat', [control?.status, control?.leaveHalf, (control?.lateMinutes ?? 0) > 0], ['late', null, true]);

  // -- afternoon off: leaving at 12:35 is not an early leave
  await punch('2026-12-15', '07:55');
  await punch('2026-12-15', '12:35');
  const afternoon = await apply({ leaveTypeId: halfAuto.id, fromDate: '2026-12-15', toDate: '2026-12-15', halfDay: 'pm' });
  check('cuti petang diluluskan', [afternoon.json['status'], afternoon.json['days']], ['approved', 0.5]);
  check('kehadiran: keluar 12:35 bukan balik awal', await recordOn('2026-12-15'), { status: 'on_time', leaveHalf: 'pm', lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0 });

  // -- a second half on the same date is refused: file a full day instead
  const secondHalf = await apply({ leaveTypeId: halfAuto.id, fromDate: '2026-12-14', toDate: '2026-12-14', halfDay: 'pm' });
  check('separuh kedua pada hari sama ditolak (failkan sehari penuh)', secondHalf.status, 409);

  // -- through approval: nothing on the roster until it is decided
  const pending = await apply({ leaveTypeId: halfApproved.id, fromDate: '2026-12-16', toDate: '2026-12-16', halfDay: 'am' });
  check('cuti pagi menunggu kelulusan', [pending.json['status'], pending.json['days']], ['pending', 0.5]);
  check('jadual tugas belum ditulis', await rosterOn('2026-12-16'), null);
  const pendingBalance = ((await app.inject({ method: 'GET', url: `/api/leave-balance/${String(person.id)}?year=2026` })).json() as Record<string, any>)['balances'].find((row: any) => row.type.id === halfApproved.id);
  check('baki: 0.5 hari menunggu', [pendingBalance?.taken, pendingBalance?.pending, pendingBalance?.remaining], [0, 0.5, 7.5]);
  const decided = await app.inject({ method: 'POST', url: `/api/leave-requests/${String(pending.json['id'])}/decide`, payload: { decision: 'approved' } });
  check('diluluskan', [decided.statusCode, (decided.json() as Record<string, any>)['status']], [200, 'approved']);
  check('jadual tugas ditulis selepas kelulusan', (await rosterOn('2026-12-16'))?.leaveHalf, 'am');
  check('tiada scan: separuh hari tidak hadir', await recordOn('2026-12-16'), { status: 'absent', leaveHalf: 'am', lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0 });

  // -- balances and lists read the half days
  const balances = ((await app.inject({ method: 'GET', url: `/api/leave-balance/${String(person.id)}?year=2026` })).json() as Record<string, any>)['balances'];
  const autoBalance = balances.find((row: any) => row.type.id === halfAuto.id);
  const approvedBalance = balances.find((row: any) => row.type.id === halfApproved.id);
  check('baki: dua separuh hari = 1 hari diambil, 7 berbaki', [autoBalance?.taken, autoBalance?.remaining], [1, 7]);
  check('baki: satu separuh hari = 0.5 diambil, 7.5 berbaki', [approvedBalance?.taken, approvedBalance?.pending, approvedBalance?.remaining], [0.5, 0, 7.5]);
  const list = (await app.inject({ method: 'GET', url: `/api/leave-requests?staffId=${String(person.id)}&page=1&pageSize=20` })).json() as Record<string, any>;
  check('senarai: setiap permohonan 0.5 hari dengan separuhnya', (list['rows'] as Array<Record<string, any>>).map((row) => [row['days'], row['halfDay']]).sort(), [[0.5, 'am'], [0.5, 'am'], [0.5, 'pm']]);
  const detail = (await app.inject({ method: 'GET', url: `/api/leave-requests/${String(morningRow.id)}` })).json() as Record<string, any>;
  check('butiran: 0.5 hari pagi', [detail['days'], detail['halfDay']], [0.5, 'am']);

  // -- monthly summary
  const [summary] = await summarise([person.id], parsePeriod('2026-12-14', '2026-12-17', timeZone));
  check(
    'ringkasan: 2.5 dijadual, 2 hadir, 0.5 tidak hadir, 1.5 cuti',
    [summary?.scheduledDays, summary?.presentDays, summary?.absentDays, summary?.leaveDays],
    [2.5, 2, 0.5, 1.5],
  );
  check('ringkasan: 3 separuh hari, 1 tidak hadir, 1 hari lewat', [summary?.halfDayLeaves, summary?.halfDayAbsences, summary?.lateDays], [3, 1, 1]);

  // -- payroll, with the absence deduction switched on for this run only
  for (const [key, value] of [['deductAbsent', '1'], ['deductLate', '0'], ['dayDivisor', '26']] as const) {
    await prisma.hrModuleSetting.upsert({
      where: { module_key: { module: 'payroll', key } },
      create: { module: 'payroll', key, value },
      update: { value },
    });
  }
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `HD-${stamp}`,
      name: 'Ujian separuh hari Dis 2026',
      periodYear: 2026,
      periodMonth: 12,
      fromDate: dateOnlyFromKey('2026-12-01'),
      toDate: dateOnlyFromKey('2026-12-31'),
      paymentDate: dateOnlyFromKey('2026-12-31'),
      status: 'draft',
    },
  });
  periodIds.push(period.id);
  await runPeriod({ ...period, range: parsePeriod('2026-12-01', '2026-12-31', timeZone) });
  const slip = await prisma.payslip.findFirstOrThrow({ where: { periodId: period.id, staffId: person.id }, include: { lines: true } });
  check(
    'slip menyimpan hari bulat + pembilang separuh hari',
    [slip.scheduledDays, slip.presentDays, slip.absentDays, slip.leaveDays, slip.halfDayLeaves, slip.halfDayAbsences],
    [1, 1, 0, 0, 3, 1],
  );
  check('skrin slip memaparkan pecahan semula', payslipDays(slip), { scheduled: 2.5, present: 2, absent: 0.5, leave: 1.5 });
  check('potongan separuh hari tidak hadir: RM2,600 / 26 / 2 = RM50', Number(slip.otherDeductions), 50);
  check(
    'baris potongan menyebut 0.5 hari',
    slip.lines.filter((line) => line.kind === 'deduction' && line.source === 'other').map((line) => [line.label, Number(line.amount)]),
    [['Potongan kehadiran (0.5 hari tidak hadir)', 50]],
  );

  // -- a run limited to named staff (the demo script) prices only them, the same way. The full
  // run's slips go first: slip numbers are per month, and one month has one period.
  await prisma.payslip.deleteMany({ where: { periodId: period.id } });
  const limited = await prisma.payrollPeriod.create({
    data: {
      code: `HDS-${stamp}`,
      name: 'Ujian staf terhad Dis 2026',
      periodYear: 2026,
      periodMonth: 12,
      fromDate: dateOnlyFromKey('2026-12-01'),
      toDate: dateOnlyFromKey('2026-12-31'),
      paymentDate: dateOnlyFromKey('2026-12-31'),
      status: 'draft',
    },
  });
  periodIds.push(limited.id);
  await runPeriod({ ...limited, range: parsePeriod('2026-12-01', '2026-12-31', timeZone) }, { staffIds: [person.id] });
  const limitedSlips = await prisma.payslip.findMany({ where: { periodId: limited.id } });
  check('larian terhad: satu slip, untuk staf yang dinamakan sahaja', limitedSlips.map((row) => row.staffId), [person.id]);
  check('larian terhad: amaun sama seperti larian penuh', Number(limitedSlips[0]?.netPay), Number(slip.netPay));

  // -- the roster cannot turn a half leave day into a rest day; a shift change keeps the mark
  const toRest = (await app.inject({ method: 'POST', url: '/api/roster', payload: { staffIds: [person.id], dates: ['2026-12-15'], shiftId: null, entryType: 'rest' } })).json() as Record<string, any>;
  check('hari cuti separuh tidak boleh dijadikan hari rehat', [toRest['written'], toRest['kept'], (await rosterOn('2026-12-15'))?.entryType], [0, 1, 'work']);
  const shift = await prisma.shift.create({ data: { code: `HD${stamp}`, name: 'Ujian shift pejabat', workPatternId: pattern.id } });
  shiftIds.push(shift.id);
  await app.inject({ method: 'POST', url: '/api/roster', payload: { staffIds: [person.id], dates: ['2026-12-15'], shiftId: shift.id, entryType: 'work' } });
  const shifted = await rosterOn('2026-12-15');
  check('tukar shift: tanda cuti petang kekal', [shifted?.shiftId, shifted?.leaveHalf], [shift.id, 'pm']);
  check('tukar shift: kehadiran dikira separuh hari pada shift baharu', await recordOn('2026-12-15'), { status: 'on_time', leaveHalf: 'pm', lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0 });

  // -- clearing the roster keeps the half-day mark
  const cleared = (await app.inject({ method: 'DELETE', url: '/api/roster', payload: { staffIds: [person.id], dates: ['2026-12-15'] } })).json() as Record<string, any>;
  check('kosongkan jadual: tanda cuti petang kekal', [cleared['removed'], await rosterOn('2026-12-15').then((row) => [row?.entryType, row?.shiftId, row?.leaveHalf])], [1, ['work', null, 'pm']]);
  check('kehadiran masih dikira separuh hari', (await recordOn('2026-12-15'))?.leaveHalf, 'pm');

  // -- cancel takes the mark out and the day is measured whole again
  const cancelled = await app.inject({ method: 'POST', url: `/api/leave-requests/${String(morningRow.id)}/cancel`, payload: { note: 'Ujian batal' } });
  check('batal cuti pagi', cancelled.statusCode, 200);
  check('jadual tugas: entri yang dibuat cuti dibuang', await rosterOn('2026-12-14'), null);
  const afterCancel = await recordOn('2026-12-14');
  check('kehadiran: scan 12:25 kini lewat semula', [afterCancel?.status, afterCancel?.leaveHalf], ['late', null]);
  const cancelledBalance = ((await app.inject({ method: 'GET', url: `/api/leave-balance/${String(person.id)}?year=2026` })).json() as Record<string, any>)['balances'].find((row: any) => row.type.id === halfAuto.id);
  check('baki: kembali 0.5 hari diambil', [cancelledBalance?.taken, cancelledBalance?.remaining], [0.5, 7.5]);

  // -- prorata
  check('prorata: mula 15 Mac 2026, 8 hari -> 6', (await entitlementFor(prorated, joiner, 2026)).base, 6);
  check('prorata: staf lama tidak berubah', (await entitlementFor(prorated, person, 2026)).base, 8);
  check('prorata MATI: staf baharu kekal 8', (await entitlementFor({ ...prorated, prorata: false }, joiner, 2026)).base, 8);
  check('prorata: tahun berikutnya penuh', (await entitlementFor(prorated, joiner, 2027)).base, 8);
  const joinerBalance = ((await app.inject({ method: 'GET', url: `/api/leave-balance/${String(joiner.id)}?year=2026` })).json() as Record<string, any>)['balances'];
  check('baki staf baharu: jenis prorata 6, jenis lain 8', [joinerBalance.find((row: any) => row.type.id === prorated.id)?.annualDays, joinerBalance.find((row: any) => row.type.id === halfAuto.id)?.annualDays], [6, 8]);

  // -- the Today board
  const today = zonedDateOnly(new Date(), timeZone);
  await prisma.rosterEntry.create({ data: { staffId: joiner.id, workDate: today, entryType: 'work', leaveHalf: 'am' } });
  const board = (await app.inject({ method: 'GET', url: `/api/attendance/today?state=notArrived&search=${encodeURIComponent(joiner.employeeNo)}` })).json() as Record<string, any>;
  const row = (board['rows'] as Array<Record<string, any>> | undefined)?.find((entry) => entry['staffId'] === joiner.id);
  check('papan Hari Ini: cuti pagi dijangka masuk 12:30', [row?.['scheduledStart'], row?.['leaveHalf']], [timeOnDateOnly(today, '12:30', timeZone).toISOString(), 'am']);
} finally {
  await app.close();
  await prisma.payslip.deleteMany({ where: { periodId: { in: periodIds } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: periodIds } } });
  for (const loan of loans) {
    await prisma.staffLoan.update({ where: { id: loan.id }, data: { remainingBalance: loan.remainingBalance, paidInstalments: loan.paidInstalments, status: loan.status, closedOn: loan.closedOn } });
  }
  for (const advance of advances) {
    await prisma.staffAdvance.update({ where: { id: advance.id }, data: { remainingBalance: advance.remainingBalance, paidMonths: advance.paidMonths, status: advance.status, closedOn: advance.closedOn } });
  }
  for (const key of settingKeys) {
    const before = settingsBefore.find((row) => row.key === key);
    if (before === undefined) {
      await prisma.hrModuleSetting.deleteMany({ where: { module: 'payroll', key } });
    } else {
      await prisma.hrModuleSetting.update({ where: { id: before.id }, data: { value: before.value } });
    }
  }
  const leaveIds = (await prisma.leaveRequest.findMany({ where: { staffId: { in: staffIds } }, select: { id: true } })).map((row) => row.id);
  await prisma.hrApprovalRecord.deleteMany({ where: { module: 'leave', applicationId: { in: leaveIds } } });
  await prisma.leaveRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.attendanceException.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.leaveType.deleteMany({ where: { id: { in: typeIds } } });
  await prisma.shift.deleteMany({ where: { id: { in: shiftIds } } });
  // A message still going out would open the database again, and the process would not end.
  await settleNotifications();
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
