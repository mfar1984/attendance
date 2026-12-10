/**
 * Attendance deductions through a real payroll run, against the real database.
 *
 * One throwaway staff member on a borrowed work pattern works a past week with two days
 * absent and one late arrival. A temporary period over that week is run twice — policy off,
 * policy on — and the payslip is read back. Everything created here is removed at the end,
 * and the payroll settings are put back as they were.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-payroll-attendance.mts
 */
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { recomputeRange } = await import('../apps/server/src/attendance/engine.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { attendanceDeduction, parseAttendancePolicy } = await import('../apps/server/src/hr/payroll.js');
const { parsePeriod, summarise } = await import('../apps/server/src/reports/aggregate.js');
const { dateOnlyFromKey, dateOnlyKey, timeOnDateOnly, addMinutes, addDateOnlyDays } = await import('../apps/server/src/time.js');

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

const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;
const KEYS = ['deductAbsent', 'deductLate', 'dayDivisor', 'hoursPerDay'];
const LATE = 48;

const pattern = await prisma.workPattern.findFirst({
  where: { timeBlocks: { some: {} } },
  include: { timeBlocks: { orderBy: { blockOrder: 'asc' } } },
});
if (!pattern) {
  console.log('No work pattern with time blocks in this database; nothing to test against.');
  await disconnectDb();
  process.exit(1);
}
const block = pattern.timeBlocks[0]!;
console.log(`Using work pattern "${pattern.name}" (${block.startTime}–${block.endTime})`);

// A whole fortnight that ended at least three weeks ago: closed days, a fair number of shifts.
const end = new Date(Date.now() - 21 * 86_400_000);
const toKey = end.toISOString().slice(0, 10);
const fromKey = new Date(end.getTime() - 13 * 86_400_000).toISOString().slice(0, 10);
const from = dateOnlyFromKey(fromKey);
const to = dateOnlyFromKey(toKey);

const before = await prisma.hrModuleSetting.findMany({ where: { module: 'payroll', key: { in: KEYS } } });
const setPolicy = async (values: Record<string, string>): Promise<void> => {
  for (const [key, value] of Object.entries(values)) {
    await prisma.hrModuleSetting.upsert({
      where: { module_key: { module: 'payroll', key } },
      create: { module: 'payroll', key, value },
      update: { value },
    });
  }
};

const staff = await prisma.staff.create({
  data: {
    employeeNo: `TEST-PAY-${String(Date.now()).slice(-8)}`,
    fullName: 'Ujian Potongan',
    workPatternId: pattern.id,
    basicSalary: 2600,
  },
});
let periodId: number | null = null;

try {
  console.log(`Attendance for ${fromKey} to ${toKey}`);
  await recomputeRange(from, to, [staff.id]);
  const due = await prisma.attendanceRecord.findMany({
    where: { staffId: staff.id, workDate: { gte: from, lte: to }, status: 'absent' },
    orderBy: { workDate: 'asc' },
    select: { workDate: true },
  });
  check('the fortnight has working days to be absent from', due.length >= 4, true);

  // The first two stay absent. The third is late. The rest are worked on time.
  for (const [index, row] of due.entries()) {
    if (index < 2) continue;
    const start = timeOnDateOnly(row.workDate, block.startTime, timeZone);
    const outDay = block.endsNextDay ? addDateOnlyDays(row.workDate, 1) : row.workDate;
    await prisma.punch.createMany({
      data: [
        { staffId: staff.id, punchAt: index === 2 ? addMinutes(start, LATE) : start, source: 'terminal', method: 'face' },
        { staffId: staff.id, punchAt: timeOnDateOnly(outDay, block.endTime, timeZone), source: 'terminal', method: 'face' },
      ],
    });
  }
  await recomputeRange(from, addDateOnlyDays(to, 1), [staff.id]);

  const range = parsePeriod(fromKey, toKey, timeZone);
  const [summary] = await summarise([staff.id], range);
  console.log(`  summary: ${String(summary?.absentDays)} absent, ${String(summary?.lateDays)} late day(s), ${String(summary?.lateMinutes)} late minutes, ${String(summary?.presentDays)} present`);
  check('two days absent', summary?.absentDays, 2);
  check('one late day of 48 minutes', [summary?.lateDays, summary?.lateMinutes], [1, LATE]);

  const period = await prisma.payrollPeriod.create({
    data: {
      code: `TEST-${String(Date.now()).slice(-8)}`, name: 'Ujian potongan kehadiran',
      periodYear: end.getUTCFullYear(), periodMonth: end.getUTCMonth() + 1,
      fromDate: from, toDate: to, paymentDate: to, status: 'draft',
    },
  });
  periodId = period.id;
  const run = () => runPeriod({ id: period.id, periodYear: period.periodYear, periodMonth: period.periodMonth, range });
  const slip = () =>
    prisma.payslip.findFirstOrThrow({
      where: { periodId: period.id, staffId: staff.id },
      include: { lines: { orderBy: { sortOrder: 'asc' } } },
    });
  const n = (value: unknown): number => Number(value);

  console.log('Policy off (the default)');
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'payroll', key: { in: KEYS } } });
  await run();
  const plain = await slip();
  check('nothing is docked', n(plain.otherDeductions), 0);
  check('no attendance line', plain.lines.filter((line) => line.source === 'other').length, 0);
  check('the payslip still reports the absences', plain.absentDays, 2);

  console.log('Policy on: absent and late');
  await setPolicy({ deductAbsent: '1', deductLate: '1' });
  await run();
  const docked = await slip();
  const expected = attendanceDeduction(2600, { absentDays: 2, lateMinutes: LATE }, parseAttendancePolicy({ deductAbsent: '1', deductLate: '1' }));
  check('RM200 for two days and RM10 for 48 minutes', [expected.absent, expected.late], [200, 10]);
  check('the payslip carries RM210', n(docked.otherDeductions), 210);
  const line = docked.lines.find((row) => row.source === 'other');
  check('a line names it', [line?.kind, n(line?.amount), line?.label], ['deduction', 210, `Potongan kehadiran (2 hari tidak hadir, ${String(LATE)} minit lewat)`]);
  check('statutory contributions are unchanged', [n(docked.epfEmployee), n(docked.socsoEmployee), n(docked.eisEmployee)], [n(plain.epfEmployee), n(plain.socsoEmployee), n(plain.eisEmployee)]);
  check('gross is unchanged', n(docked.gross), n(plain.gross));
  check('total deductions rose by exactly RM210', n(docked.totalDeductions), Math.round((n(plain.totalDeductions) + 210) * 100) / 100);
  check('net pay fell by exactly RM210', n(docked.netPay), Math.round((n(plain.netPay) - 210) * 100) / 100);
  check('the lines add up to the totals', Math.round(docked.lines.filter((row) => row.kind === 'deduction').reduce((sum, row) => sum + n(row.amount), 0) * 100) / 100, n(docked.totalDeductions));
  const totals = await prisma.payrollPeriod.findUniqueOrThrow({ where: { id: period.id } });
  const all = await prisma.payslip.findMany({ where: { periodId: period.id } });
  check('the period total matches its payslips', n(totals.totalDeductions), Math.round(all.reduce((sum, row) => sum + n(row.totalDeductions), 0) * 100) / 100);

  console.log('Policy on: absent only, divisor 30');
  await setPolicy({ deductAbsent: '1', deductLate: '0', dayDivisor: '30' });
  await run();
  const absentOnly = await slip();
  check('two days at RM2600 / 30', n(absentOnly.otherDeductions), 173.33);
  check('a re-run replaces the payslip rather than adding one', await prisma.payslip.count({ where: { periodId: period.id, staffId: staff.id } }), 1);
} finally {
  if (periodId !== null) {
    await prisma.payslip.deleteMany({ where: { periodId } });
    await prisma.payrollPeriod.delete({ where: { id: periodId } });
  }
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'payroll', key: { in: KEYS } } });
  for (const row of before) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value } });
  }
  await prisma.attendanceException.deleteMany({ where: { staffId: staff.id } });
  await prisma.staff.delete({ where: { id: staff.id } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${String(failures)} check(s) failed.`);
if (failures > 0) process.exit(1);
