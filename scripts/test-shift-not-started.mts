/**
 * A shift that has not started is not an absence (`attendance/engine.ts`).
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-shift-not-started.mts
 *
 * The engine against the dev database, judged at chosen hours of one day: before the first block
 * with no scan nothing is written and a record left from earlier is removed; from the block's start
 * the rule is as before. Night shift (the nurse who scans out at 07:00 and works again at 21:00),
 * an early scan, a half day of leave, a holiday, a rest day and a day of leave. Then the paths that
 * run at the real time: the scan-driven rebuild and the recompute button, today. Everything
 * created is removed and the scan worker's cursor is put back as it was.
 */
let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}

const { AttendanceStatus } = await import('@attendance/shared');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { recomputeDay, recomputeRange } = await import('../apps/server/src/attendance/engine.js');
const { recomputeFromNewPunches } = await import('../apps/server/src/attendance/auto.js');
const { addDateOnlyDays, addMinutes, dateOnlyFromKey, minutesBetween, timeOnDateOnly, zonedDateOnly } = await import('../apps/server/src/time.js');
const prisma = db();
const zone = loadEnv().ORG_TIMEZONE;
const stamp = String(Date.now()).slice(-6);
const CURSOR = 'attendance.auto.punchCursor';
const cursorBefore = await prisma.setting.findUnique({ where: { key: CURSOR } });

const created = { staff: [] as number[], patterns: [] as number[], shifts: [] as number[] };
const makePattern = async (name: string, start: string, end: string, endsNextDay: boolean, grace: number) => {
  const row = await prisma.workPattern.create({
    data: {
      name: `Ujian Belum Mula ${name} ${stamp}`,
      timeBlocks: { create: [{ blockOrder: 1, startTime: start, endTime: end, endsNextDay, graceBeforeMinutes: grace, graceAfterMinutes: grace }] },
    },
  });
  created.patterns.push(row.id);
  return row;
};
const makeStaff = async (who: string, workPatternId: number | null) => {
  const row = await prisma.staff.create({ data: { employeeNo: `BM-${who}-${stamp}`, fullName: `Ujian Belum Mula ${who}`, workPatternId } });
  created.staff.push(row.id);
  return row.id;
};
const record = (staffId: number, day: Date) =>
  prisma.attendanceRecord.findUnique({ where: { staffId_workDate: { staffId, workDate: day } }, select: { status: true, leaveHalf: true } });
const status = async (staffId: number, day: Date) => (await record(staffId, day))?.status ?? null;

try {
  const D = dateOnlyFromKey('2027-01-05');
  const at = (hhmm: string, day = D) => timeOnDateOnly(day, hhmm, zone);
  const office = await makePattern('Pejabat', '08:00', '17:00', false, 30);
  const night = await makePattern('Malam', '21:00', '07:00', true, 60);
  const M = await prisma.shift.create({ data: { code: `BMM${stamp}`, name: `Ujian Belum Mula M ${stamp}`, workPatternId: night.id } });
  created.shifts.push(M.id);

  console.log('\nPejabat 08:00–17:00, tiada imbasan');
  const A = await makeStaff('A', office.id);
  check('07:30: tiada rekod ditulis', (await recomputeDay(A, D, false, at('07:30'))).written, false);
  check('07:30: tiada rekod "tidak hadir"', await status(A, D), null);
  check('08:30 (syif sudah bermula): tidak hadir, seperti sebelum ini', [(await recomputeDay(A, D, false, at('08:30'))).written, await status(A, D)], [true, AttendanceStatus.absent]);
  await recomputeDay(A, D, false, at('07:45'));
  check('rekod "tidak hadir" yang ditulis lebih awal dibuang apabila dikira semula sebelum syif', await status(A, D), null);
  check('tepat 08:00: syif sudah bermula', [(await recomputeDay(A, D, false, at('08:00'))).written, await status(A, D)], [true, AttendanceStatus.absent]);

  console.log('\nImbasan awal sebelum syif');
  const E = await makeStaff('E', office.id);
  await prisma.punch.create({ data: { staffId: E, punchAt: at('07:50'), source: 'manual', method: 'test' } });
  // At work and the block not over: on time, not incomplete (see test-pasca-pasang.mts).
  check('07:55 dengan imbasan masuk 07:50: rekod ditulis (tepat masa, masih bekerja)', [(await recomputeDay(E, D, false, at('07:55'))).written, await status(E, D)], [true, AttendanceStatus.onTime]);
  check('17:31 tanpa imbasan keluar: tidak lengkap', [(await recomputeDay(E, D, false, at('17:31'))).written, await status(E, D)], [true, AttendanceStatus.incomplete]);

  console.log('\nSyif malam 21:00–07:00: keluar pagi, masuk semula malam');
  const N = await makeStaff('N', null);
  const prev = addDateOnlyDays(D, -1);
  await prisma.rosterEntry.createMany({
    data: [
      { staffId: N, workDate: prev, entryType: 'work', shiftId: M.id },
      { staffId: N, workDate: D, entryType: 'work', shiftId: M.id },
    ],
  });
  await prisma.punch.createMany({
    data: [
      { staffId: N, punchAt: at('20:55', prev), source: 'manual', method: 'test' },
      { staffId: N, punchAt: at('07:05'), source: 'manual', method: 'test' },
    ],
  });
  await recomputeDay(N, prev, false, at('07:10'));
  check('malam semalam: tepat masa', await status(N, prev), AttendanceStatus.onTime);
  check('07:10 hari ini (syif 21:00 belum bermula): tiada rekod', [(await recomputeDay(N, D, false, at('07:10'))).written, await status(N, D)], [false, null]);
  check('21:30 tanpa imbasan: tidak hadir', [(await recomputeDay(N, D, false, at('21:30'))).written, await status(N, D)], [true, AttendanceStatus.absent]);

  console.log('\nCuti separuh hari pagi (blok petang bermula 12:30)');
  const H = await makeStaff('H', office.id);
  await prisma.rosterEntry.create({ data: { staffId: H, workDate: D, entryType: 'work', leaveHalf: 'am' } });
  check('10:00: tiada rekod', [(await recomputeDay(H, D, false, at('10:00'))).written, await status(H, D)], [false, null]);
  const halfAbsent = await (async () => { await recomputeDay(H, D, false, at('13:00')); return record(H, D); })();
  check('13:00 tanpa imbasan: tidak hadir, separuh hari pagi', [halfAbsent?.status, halfAbsent?.leaveHalf], [AttendanceStatus.absent, 'am']);

  console.log('\nHari yang bukan hari kerja tidak berubah');
  const C = await makeStaff('C', office.id);
  check('cuti umum, 07:30: rekod cuti umum', [(await recomputeDay(C, D, true, at('07:30'))).written, await status(C, D)], [true, AttendanceStatus.holiday]);
  const R = await makeStaff('R', office.id);
  await prisma.rosterEntry.create({ data: { staffId: R, workDate: D, entryType: 'rest' } });
  await recomputeDay(R, D, false, at('07:30'));
  check('hari rehat, 07:30: rekod hari rehat', await status(R, D), AttendanceStatus.restDay);
  const L = await makeStaff('L', office.id);
  await prisma.rosterEntry.create({ data: { staffId: L, workDate: D, entryType: 'leave' } });
  await recomputeDay(L, D, false, at('07:30'));
  check('cuti, 07:30: rekod cuti', await status(L, D), AttendanceStatus.onLeave);

  console.log('\nPada masa sebenar: imbasan baharu dan butang kira semula, hari ini');
  const now = new Date();
  const today = zonedDateOnly(now, zone);
  const minuteOfDay = minutesBetween(timeOnDateOnly(today, '00:00', zone), now);
  const startMinute = minuteOfDay + 30;
  if (startMinute + 60 >= 24 * 60) {
    console.log('  (dilangkau: masa tempatan terlalu lewat untuk syif yang belum bermula hari ini)');
  } else {
    const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
    const later = await makePattern('Lewat', hhmm(startMinute), hhmm(startMinute + 60), false, 10);
    const W = await makeStaff('W', later.id);
    // A scan now, outside today's window: what the night nurse's scan-out is to the worker.
    const scan = await prisma.punch.create({ data: { staffId: W, punchAt: addMinutes(now, -1), source: 'manual', method: 'test' } });
    await prisma.setting.upsert({ where: { key: CURSOR }, create: { key: CURSOR, value: scan.id - 1 }, update: { value: scan.id - 1 } });
    const summary = await recomputeFromNewPunches();
    check('pekerja imbasan memproses imbasan itu', summary.punches >= 1, true);
    check(`pekerja imbasan: syif ${hhmm(startMinute)} hari ini belum bermula, tiada rekod "tidak hadir"`, await status(W, today), null);
    check('pekerja imbasan: semalam (sudah berlalu) tetap tidak hadir', await status(W, addDateOnlyDays(today, -1)), AttendanceStatus.absent);
    await recomputeRange(today, today, [W]);
    check('butang kira semula untuk hari ini: tiada rekod', await status(W, today), null);
  }
} finally {
  await prisma.attendanceException.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.attendanceException.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.attendanceRecord.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.rosterEntry.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.punch.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.shift.deleteMany({ where: { id: { in: created.shifts } } });
  await prisma.workPattern.deleteMany({ where: { id: { in: created.patterns } } });
  await prisma.setting.deleteMany({ where: { key: CURSOR } });
  if (cursorBefore) await prisma.setting.create({ data: { key: CURSOR, value: cursorBefore.value ?? 0 } });
  const after = await prisma.setting.findUnique({ where: { key: CURSOR } });
  check('kursor imbasan dipulihkan', after?.value ?? null, cursorBefore?.value ?? null);
  check(
    'kebersihan: tiada staf, syif atau pola ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: created.staff } } }),
      await prisma.shift.count({ where: { id: { in: created.shifts } } }),
      await prisma.workPattern.count({ where: { id: { in: created.patterns } } }),
    ],
    [0, 0, 0],
  );
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
