/**
 * Unpaid leave deducted from pay, per leave type.
 *
 * What is checked:
 *   - the day count: a whole day on leave counts 1, a half day 0.5, an absence nothing, and a
 *     type that does not deduct nothing;
 *   - the amount: basic / divisor x days, capped at what is left of basic;
 *   - the switch is OFF on a new type, cleared on a paid type, and needs the payroll settings
 *     edit permission to change;
 *   - migration 010 only adds columns;
 *   - a real run: two whole days and two half days on a deducting type, one day on a type that
 *     does not deduct, a missed afternoon and a missed day — each day costs at most one day
 *     across the leave and absence deductions;
 *   - with the switch off the same run deducts no leave at all;
 *   - entering PCB on the payslip keeps the leave deduction in the total.
 *
 * Everything created is removed; payroll settings and loan/advance balances are put back.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-unpaid-leave-pay.mts
 */
import { readFileSync } from 'node:fs';

import Fastify from 'fastify';

const { countUnpaidLeaveDays, unpaidLeaveAmount, unpaidLeaveDayRate } = await import('../apps/server/src/hr/unpaid-leave.js');
const { payslipBalances } = await import('../apps/server/src/hr/payroll.js');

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

console.log('\nKiraan hari');
const whole = (staffId: number, fromDate: string, toDate = fromDate) => ({ staffId, fromDate, toDate, halfDay: null });
const half = (staffId: number, date: string, halfDay: 'am' | 'pm') => ({ staffId, fromDate: date, toDate: date, halfDay });
const rec = (staffId: number, workDate: string, status: string, leaveHalf: string | null = null) => ({ staffId, workDate, status, leaveHalf });
const days = (records: ReturnType<typeof rec>[], requests: ReturnType<typeof whole>[] | Array<ReturnType<typeof whole> | ReturnType<typeof half>>) =>
  Object.fromEntries(countUnpaidLeaveDays(records, requests as never));
check('sehari cuti penuh: 1', days([rec(1, '2026-10-05', 'on_leave')], [whole(1, '2026-10-05')]), { 1: 1 });
check('julat dua hari: 2', days([rec(1, '2026-10-05', 'on_leave'), rec(1, '2026-10-06', 'on_leave')], [whole(1, '2026-10-05', '2026-10-06')]), { 1: 2 });
check('separuh hari bekerja separuh lagi: 0.5', days([rec(1, '2026-10-07', 'on_time', 'am')], [half(1, '2026-10-07', 'am')]), { 1: 0.5 });
check('separuh hari, separuh lagi tidak hadir: 0.5 cuti (tidak hadir dikira berasingan)', days([rec(1, '2026-10-08', 'absent', 'pm')], [half(1, '2026-10-08', 'pm')]), { 1: 0.5 });
check('tidak hadir tanpa cuti: tiada', days([rec(1, '2026-10-12', 'absent')], [whole(1, '2026-10-05')]), {});
check('hari cuti bagi jenis lain (tiada permohonan yang memotong): tiada', days([rec(1, '2026-10-09', 'on_leave')], []), {});
check('permohonan orang lain tidak dikira', days([rec(1, '2026-10-05', 'on_leave')], [whole(2, '2026-10-05')]), {});
check('permohonan penuh tidak dikira pada rekod separuh hari', days([rec(1, '2026-10-07', 'on_time', 'am')], [whole(1, '2026-10-07')]), {});
check('permohonan separuh hari tidak dikira pada rekod cuti penuh', days([rec(1, '2026-10-05', 'on_leave')], [half(1, '2026-10-05', 'am')]), {});
check('hari rehat atau cuti umum dalam julat: tiada', days([rec(1, '2026-10-10', 'rest_day'), rec(1, '2026-10-11', 'holiday')], [whole(1, '2026-10-05', '2026-10-12')]), {});

console.log('\nAmaun');
check('kadar sehari RM3,000 / 26 = RM115.38', unpaidLeaveDayRate(3000, 26), 115.38);
check('3 hari: RM3,000 / 26 x 3 = RM346.15', unpaidLeaveAmount(3000, 3, 26), 346.15);
check('0.5 hari: RM57.69', unpaidLeaveAmount(3000, 0.5, 26), 57.69);
check('pembahagi 30: RM3,000 / 30 x 1.5 = RM150', unpaidLeaveAmount(3000, 1.5, 30), 150);
check('tiada hari: 0', unpaidLeaveAmount(3000, 0, 26), 0);
check('tiada gaji pokok: 0', unpaidLeaveAmount(0, 3, 26), 0);
check('tidak melebihi gaji pokok', unpaidLeaveAmount(2600, 30, 26), 2600);
check('tidak melebihi baki selepas potongan kehadiran', unpaidLeaveAmount(2600, 30, 26, 100), 2500);
check('pembahagi tidak sah: 0', unpaidLeaveAmount(3000, 3, 0), 0);
const slip = {
  basicSalary: 3000, allowanceAmount: 0, overtimeAmount: 0, bonusAmount: 0, commissionAmount: 0, gross: 3000,
  epfEmployee: 330, socsoEmployee: 15, eisEmployee: 6, lindungEmployee: 22.5, taxDeduction: 0, loanDeduction: 0,
  advanceDeduction: 0, otherDeductions: 0, unpaidLeaveDeduction: 346.15, totalDeductions: 719.65, reimbursementAmount: 0, netPay: 2280.35,
};
check('slip dengan potongan cuti seimbang', payslipBalances(slip), null);
check('slip yang menyembunyikan potongan cuti ditolak', payslipBalances({ ...slip, unpaidLeaveDeduction: 0 }), 'pay.payslip.fault.deductions');

console.log('\nMigrasi 010');
const migration = readFileSync('apps/server/prisma/migrations/010-unpaid-leave-pay.sql', 'utf8').replace(/--.*$/gm, '');
check('tiada DROP, DELETE, TRUNCATE, UPDATE, MODIFY atau RENAME', /\bDROP\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bUPDATE\b|\bMODIFY\b|\bRENAME\b/i.test(migration), false);
check('tiga lajur ditambah, setiap satu dilindungi', [(migration.match(/ADD COLUMN/g) ?? []).length, (migration.match(/information_schema\.COLUMNS/g) ?? []).length], [3, 3]);
check('potong gaji MATI secara lalai', /`deductPay` TINYINT\(1\) NOT NULL DEFAULT 0/.test(migration), true);

console.log('\nTetapan jenis cuti dan larian gaji');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { settleNotifications } = await import('../apps/server/src/notify/dispatch.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { recomputeDay } = await import('../apps/server/src/attendance/engine.js');
const { parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { leaveRoutes } = await import('../apps/server/src/routes/leave.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { dateOnlyFromKey, timeOnDateOnly } = await import('../apps/server/src/time.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;

const [sms, telegram] = await Promise.all([
  prisma.smsConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
  prisma.telegramConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
]);
if (sms?.enabled === true || telegram?.enabled === true) {
  console.log('  SMS atau Telegram dihidupkan pada pangkalan data ini; laluan tidak diuji supaya tiada mesej dihantar.');
  await disconnectDb();
  process.exit(1);
}
const pattern = await prisma.workPattern.findFirst({
  where: { timeBlocks: { some: { startTime: '08:00', endTime: '17:00', endsNextDay: false } } },
  include: { timeBlocks: true },
});
if (pattern === null || pattern.timeBlocks.length !== 1) {
  console.log('  Pola kerja 08:00-17:00 satu blok tidak dijumpai; larian tidak diuji.');
  await disconnectDb();
  process.exit(1);
}

const stamp = String(Date.now()).slice(-6);
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });
const settingKeys = ['deductAbsent', 'deductLate', 'dayDivisor'] as const;
const settingsBefore = await prisma.hrModuleSetting.findMany({ where: { module: 'payroll', key: { in: [...settingKeys] } } });
const person = await prisma.staff.create({
  data: { employeeNo: `UL-${stamp}`, fullName: 'Ujian Cuti Tanpa Gaji', basicSalary: 3000, workPatternId: pattern.id, hireDate: dateOnlyFromKey('2020-01-01') },
});
const typeIds: number[] = [];
const periodIds: number[] = [];
const startedAt = new Date();

let permissions: Record<string, string[]> = {
  'schedule.leave': ['view', 'create', 'edit', 'approve', 'delete', 'configure'],
  'hr.payrollPeriods': ['view', 'edit'],
};
const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = { accountId: null, roleId: null, fullName: 'Penguji Cuti Tanpa Gaji', permissions };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(leaveRoutes);
await app.register(payrollRoutes);
const typeBody = (code: string, extra: Record<string, unknown>) => ({
  code, name: `Ujian ${code}`, annualDays: 0, paid: false, allowBackdated: true, requiresApproval: false, allowHalfDay: true, ...extra,
});

try {
  // -- the switch
  const plain = await app.inject({ method: 'POST', url: '/api/leave-types', payload: typeBody(`ULA${stamp}`, {}) });
  const plainId = (plain.json() as { id: number }).id;
  typeIds.push(plainId);
  check('jenis tanpa gaji baharu: potong gaji MATI secara lalai', (await prisma.leaveType.findUniqueOrThrow({ where: { id: plainId } })).deductPay, false);
  check('tanpa kebenaran tetapan gaji: tidak boleh dihidupkan semasa cipta', (await app.inject({ method: 'POST', url: '/api/leave-types', payload: typeBody(`ULX${stamp}`, { deductPay: true }) })).statusCode, 403);
  check('tanpa kebenaran tetapan gaji: tidak boleh dihidupkan semasa ubah', (await app.inject({ method: 'PATCH', url: `/api/leave-types/${String(plainId)}`, payload: { deductPay: true } })).statusCode, 403);
  check('tanpa kebenaran: tetapan kekal MATI', (await prisma.leaveType.findUniqueOrThrow({ where: { id: plainId } })).deductPay, false);
  check('tanpa kebenaran: medan lain masih boleh diubah', (await app.inject({ method: 'PATCH', url: `/api/leave-types/${String(plainId)}`, payload: { name: `Ujian ULA${stamp} diubah`, deductPay: false } })).statusCode, 200);
  const ruleWithout = (await app.inject({ method: 'GET', url: '/api/leave-types/pay-deduction' })).json() as Record<string, unknown>;
  check('maklumat formula: pembahagi dan tiada kebenaran', ruleWithout['canChange'], false);

  permissions = { ...permissions, 'hr.payrollSettings': ['view', 'edit'] };
  const ruleWith = (await app.inject({ method: 'GET', url: '/api/leave-types/pay-deduction' })).json() as Record<string, unknown>;
  check('maklumat formula: ada kebenaran', ruleWith['canChange'], true);
  const docking = await app.inject({ method: 'POST', url: '/api/leave-types', payload: typeBody(`ULB${stamp}`, { deductPay: true }) });
  const dockingId = (docking.json() as { id: number }).id;
  typeIds.push(dockingId);
  check('dengan kebenaran: boleh dihidupkan', (await prisma.leaveType.findUniqueOrThrow({ where: { id: dockingId } })).deductPay, true);
  const paidType = await app.inject({ method: 'POST', url: '/api/leave-types', payload: typeBody(`ULC${stamp}`, { paid: true, deductPay: true }) });
  const paidId = (paidType.json() as { id: number }).id;
  typeIds.push(paidId);
  check('jenis bergaji: potong gaji tidak disimpan', (await prisma.leaveType.findUniqueOrThrow({ where: { id: paidId } })).deductPay, false);
  await app.inject({ method: 'PATCH', url: `/api/leave-types/${String(plainId)}`, payload: { deductPay: true } });
  await app.inject({ method: 'PATCH', url: `/api/leave-types/${String(plainId)}`, payload: { paid: true } });
  check('ditanda bergaji semula: potong gaji dikosongkan', (await prisma.leaveType.findUniqueOrThrow({ where: { id: plainId } })).deductPay, false);
  check('perubahan dicatat dalam log aktiviti', await prisma.activityLog.count({ where: { action: 'leave.type_deduct_pay', createdAt: { gte: startedAt }, detail: { startsWith: `ULA${stamp}` } } }), 2);
  const listed = ((await app.inject({ method: 'GET', url: '/api/leave-types' })).json() as Array<Record<string, unknown>>).find((row) => row['id'] === dockingId);
  check('senarai jenis memaparkan tetapan', listed?.['deductPay'], true);
  // The type that does not deduct, unpaid, for the control day.
  await prisma.leaveType.update({ where: { id: plainId }, data: { paid: false, deductPay: false } });

  // -- leave and absences in October 2026
  const apply = async (body: Record<string, unknown>) => {
    const response = await app.inject({ method: 'POST', url: '/api/leave-requests', payload: { staffId: person.id, ...body } });
    return response.json() as Record<string, unknown>;
  };
  const punch = (key: string, hhmm: string) =>
    prisma.punch.create({ data: { staffId: person.id, punchAt: timeOnDateOnly(dateOnlyFromKey(key), hhmm, timeZone), source: 'manual', method: 'test' } });
  await punch('2026-10-07', '12:25');
  await punch('2026-10-07', '17:05');
  const applied = [
    await apply({ leaveTypeId: dockingId, fromDate: '2026-10-05', toDate: '2026-10-06' }),
    await apply({ leaveTypeId: dockingId, fromDate: '2026-10-07', toDate: '2026-10-07', halfDay: 'am' }),
    await apply({ leaveTypeId: dockingId, fromDate: '2026-10-08', toDate: '2026-10-08', halfDay: 'pm' }),
    await apply({ leaveTypeId: plainId, fromDate: '2026-10-09', toDate: '2026-10-09' }),
  ];
  check('empat permohonan diluluskan terus', applied.map((row) => row['status']), ['approved', 'approved', 'approved', 'approved']);
  await recomputeDay(person.id, dateOnlyFromKey('2026-10-12'));
  const statuses = await prisma.attendanceRecord.findMany({
    where: { staffId: person.id, workDate: { gte: dateOnlyFromKey('2026-10-01'), lte: dateOnlyFromKey('2026-10-31') } },
    orderBy: { workDate: 'asc' },
    select: { status: true, leaveHalf: true },
  });
  check('rekod kehadiran', statuses.map((row) => [row.status, row.leaveHalf]), [
    ['on_leave', null], ['on_leave', null], ['on_time', 'am'], ['absent', 'pm'], ['on_leave', null], ['absent', null],
  ]);

  for (const [key, value] of [['deductAbsent', '1'], ['deductLate', '0'], ['dayDivisor', '26']] as const) {
    await prisma.hrModuleSetting.upsert({ where: { module_key: { module: 'payroll', key } }, create: { module: 'payroll', key, value }, update: { value } });
  }
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `UL-${stamp}`, name: 'Ujian cuti tanpa gaji Okt 2026', periodYear: 2026, periodMonth: 10,
      fromDate: dateOnlyFromKey('2026-10-01'), toDate: dateOnlyFromKey('2026-10-31'), paymentDate: dateOnlyFromKey('2026-10-31'), status: 'draft',
    },
  });
  periodIds.push(period.id);
  const range = parsePeriod('2026-10-01', '2026-10-31', timeZone);
  const slipOf = () => prisma.payslip.findFirstOrThrow({ where: { periodId: period.id, staffId: person.id }, include: { lines: { orderBy: { sortOrder: 'asc' } } } });
  const n = (value: unknown) => Number(value);
  const balanceOf = (row: Awaited<ReturnType<typeof slipOf>>) => payslipBalances({
    basicSalary: n(row.basicSalary), allowanceAmount: n(row.allowanceAmount), overtimeAmount: n(row.overtimeAmount),
    bonusAmount: n(row.bonusAmount), commissionAmount: n(row.commissionAmount), gross: n(row.gross),
    epfEmployee: n(row.epfEmployee), socsoEmployee: n(row.socsoEmployee), eisEmployee: n(row.eisEmployee),
    lindungEmployee: n(row.lindungEmployee), taxDeduction: n(row.taxDeduction), loanDeduction: n(row.loanDeduction),
    advanceDeduction: n(row.advanceDeduction), otherDeductions: n(row.otherDeductions), unpaidLeaveDeduction: n(row.unpaidLeaveDeduction),
    totalDeductions: n(row.totalDeductions), reimbursementAmount: n(row.reimbursementAmount), netPay: n(row.netPay),
  });

  await runPeriod({ ...period, range });
  const docked = await slipOf();
  check('hari cuti dipotong: 2 + 0.5 + 0.5 = 3', n(docked.unpaidLeaveDays), 3);
  check('potongan cuti: RM3,000 / 26 x 3 = RM346.15', n(docked.unpaidLeaveDeduction), 346.15);
  check('potongan tidak hadir berasingan: 1.5 hari = RM173.08', n(docked.otherDeductions), 173.08);
  check(
    'baris slip menunjukkan formula',
    docked.lines.filter((line) => line.source === 'unpaidLeave').map((line) => [line.kind, line.label, n(line.amount)]),
    [['deduction', 'Potongan cuti tanpa gaji (3 hari: RM3000.00 ÷ 26 × 3)', 346.15]],
  );
  check('baris tidak hadir hanya menyebut hari tidak hadir', docked.lines.filter((line) => line.source === 'other').map((line) => line.label), ['Potongan kehadiran (1.5 hari tidak hadir)']);
  check(
    'setiap hari dipotong paling banyak sekali: 3 hari cuti + 1.5 hari tidak hadir = 4.5 hari daripada 6 hari direkod (9 Okt jenis yang tidak memotong)',
    Math.round((n(docked.unpaidLeaveDeduction) + n(docked.otherDeductions)) * 100),
    Math.round(((3000 / 26) * 4.5) * 100),
  );
  check('jumlah potongan termasuk potongan cuti', n(docked.totalDeductions) - n(docked.epfEmployee) - n(docked.socsoEmployee) - n(docked.eisEmployee) - n(docked.lindungEmployee), 519.23);
  check('slip seimbang', balanceOf(docked), null);
  check('KWSP kekal atas gaji pokok penuh (sama seperti potongan tidak hadir)', [n(docked.epfWages), n(docked.epfEmployee)], [3000, 330]);

  // -- PCB entered by hand keeps the leave deduction in
  permissions = { ...permissions, 'hr.payrollPeriods': ['view', 'edit'] };
  const edited = await app.inject({ method: 'PATCH', url: `/api/payroll/payslips/${String(docked.id)}`, payload: { taxDeduction: 10 } });
  const afterEdit = await slipOf();
  check('masukkan PCB: jumlah naik tepat RM10', [edited.statusCode, Math.round((n(afterEdit.totalDeductions) - n(docked.totalDeductions)) * 100)], [200, 1000]);
  check('masukkan PCB: potongan cuti dan barisnya kekal', [n(afterEdit.unpaidLeaveDeduction), afterEdit.lines.some((line) => line.source === 'unpaidLeave')], [346.15, true]);
  check('masukkan PCB: slip seimbang', balanceOf(afterEdit), null);

  // -- the switch off: nothing deducted for leave
  await prisma.leaveType.update({ where: { id: dockingId }, data: { deductPay: false } });
  await runPeriod({ ...period, range });
  const off = await slipOf();
  check('potong gaji MATI: tiada potongan cuti', [n(off.unpaidLeaveDays), n(off.unpaidLeaveDeduction), off.lines.some((line) => line.source === 'unpaidLeave')], [0, 0, false]);
  check('potong gaji MATI: potongan tidak hadir tidak berubah', n(off.otherDeductions), 173.08);
  check('potong gaji MATI: slip seimbang', balanceOf(off), null);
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
    if (before === undefined) await prisma.hrModuleSetting.deleteMany({ where: { module: 'payroll', key } });
    else await prisma.hrModuleSetting.update({ where: { id: before.id }, data: { value: before.value } });
  }
  const leaveIds = (await prisma.leaveRequest.findMany({ where: { staffId: person.id }, select: { id: true } })).map((row) => row.id);
  await prisma.hrApprovalRecord.deleteMany({ where: { module: 'leave', applicationId: { in: leaveIds } } });
  await prisma.leaveRequest.deleteMany({ where: { staffId: person.id } });
  await prisma.attendanceException.deleteMany({ where: { staffId: person.id } });
  await prisma.staff.delete({ where: { id: person.id } });
  await prisma.leaveType.deleteMany({ where: { id: { in: typeIds } } });
  await prisma.activityLog.deleteMany({ where: { createdAt: { gte: startedAt }, actorLabel: 'Penguji Cuti Tanpa Gaji' } });
  // A message still going out would open the database again, and the process would not end.
  await settleNotifications();
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
