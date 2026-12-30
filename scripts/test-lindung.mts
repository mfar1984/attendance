/**
 * LINDUNG 24 Jam: the arithmetic, who is charged in which month, and a real payroll run.
 *
 * The first half runs `hr/payroll.ts` itself — import-free by design so this executes the exact
 * source the run uses. The second half builds throwaway staff and periods in the dev database,
 * runs them through `runPeriod`, and reads the payslips back. Everything created is removed at the
 * end, and loan and advance balances are put back as they were (a run moves them for every
 * salaried person, not only the fixtures).
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-lindung.mts
 */
import { readFileSync } from 'node:fs';

const {
  LINDUNG_STATUSES,
  checkLindungRate,
  computePayslip,
  isRebuildable,
  lindungAmount,
  lindungDecision,
  lindungRateFor,
  payslipBalances,
} = await import('../apps/server/src/hr/payroll.js');
const { LINDUNG_STATUS_VALUES } = await import('../packages/shared/src/schemas/staff.js');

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

const PHASE1 = { effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 };
const PHASE2 = { effectiveFrom: '2028-06-01', employeeRate: 1, wageCeiling: 6000 };
const PHASE3 = { effectiveFrom: '2031-06-01', employeeRate: 1.25, wageCeiling: 6000 };
const ALL = [PHASE3, PHASE1, PHASE2]; // deliberately out of order
const terms = (row: typeof PHASE1) => ({
  employeeRate: row.employeeRate,
  wageCeiling: row.wageCeiling,
  effectiveFrom: row.effectiveFrom,
});

// ---------------------------------------------------------------------------
section('Kadar mengikut bulan');
check('Mei 2026: tiada kadar, sebelum Akta', lindungRateFor('2026-05', ALL), null);
check('Jun 2026: fasa 1', lindungRateFor('2026-06', ALL)?.employeeRate, 0.75);
check('Mei 2028: masih fasa 1', lindungRateFor('2028-05', ALL)?.employeeRate, 0.75);
check('Jun 2028: fasa 2', lindungRateFor('2028-06', ALL)?.employeeRate, 1);
check('Jun 2031: fasa 3', lindungRateFor('2031-06', ALL)?.employeeRate, 1.25);
check(
  'baris tersilap bertarikh Jan 2026 tidak menjangkau Mei 2026',
  lindungRateFor('2026-05', [{ ...PHASE1, effectiveFrom: '2026-01-01' }]),
  null,
);
check('tiada baris: tiada kadar', lindungRateFor('2026-08', []), null);

// ---------------------------------------------------------------------------
section('Amaun (0.75%, siling RM6,000, dibundar ke sen)');
check('RM3,000 → RM22.50', lindungAmount(3000, terms(PHASE1)), 22.5);
check('RM1,700 → RM12.75', lindungAmount(1700, terms(PHASE1)), 12.75);
check('RM2,345.67 → RM17.59', lindungAmount(2345.67, terms(PHASE1)), 17.59);
check('RM1,234 → RM9.26 (separuh sen dibundar naik)', lindungAmount(1234, terms(PHASE1)), 9.26);
check('RM6,000 tepat → RM45.00', lindungAmount(6000, terms(PHASE1)), 45);
check('RM8,000 disiling → RM45.00', lindungAmount(8000, terms(PHASE1)), 45);
check('fasa 2, RM8,000 → RM60.00', lindungAmount(8000, terms(PHASE2)), 60);
check('fasa 3, RM6,000 → RM75.00', lindungAmount(6000, terms(PHASE3)), 75);
check('tiada terma → 0', lindungAmount(3000, null), 0);
check('gaji 0 → 0', lindungAmount(0, terms(PHASE1)), 0);

// ---------------------------------------------------------------------------
section('Siapa dipotong, bulan mana');
const decide = (month: string, status: string | null, from: string | null = null) => {
  const result = lindungDecision(month, ALL, { status, statusFrom: from });
  return 'terms' in result ? `potong ${String(result.terms.employeeRate)}%` : `tidak: ${result.skip}`;
};
check('Mei 2026, menyertai: tidak dipotong', decide('2026-05', 'participating'), 'tidak: beforeStart');
check('Jun 2026, menyertai: dipotong', decide('2026-06', 'participating'), 'potong 0.75%');
check('Jun 2026, menarik diri: tetap dipotong (Jun mandatori)', decide('2026-06', 'optedOut'), 'potong 0.75%');
check('Jul 2026, menarik diri: tidak dipotong', decide('2026-07', 'optedOut'), 'tidak: optedOut');
check(
  'menarik diri bertarikh 15 Jun: Jun masih dipotong',
  decide('2026-06', 'optedOut', '2026-06-15'),
  'potong 0.75%',
);
check(
  'menarik diri bertarikh 1 Sep: Ogos dipotong',
  decide('2026-08', 'optedOut', '2026-09-01'),
  'potong 0.75%',
);
check(
  'menarik diri bertarikh 1 Sep: Sep tidak',
  decide('2026-09', 'optedOut', '2026-09-01'),
  'tidak: optedOut',
);
check('majikan lain, tiada tarikh: tidak dipotong di sini', decide('2026-06', 'otherEmployer'), 'tidak: otherEmployer');
check(
  'majikan lain mulai Okt: Sep dipotong',
  decide('2026-09', 'otherEmployer', '2026-10-01'),
  'potong 0.75%',
);
check(
  'majikan lain mulai Okt: Okt tidak',
  decide('2026-10', 'otherEmployer', '2026-10-01'),
  'tidak: otherEmployer',
);
check('status tidak dikenali: dipotong (lalai undang-undang)', decide('2026-07', 'xyz'), 'potong 0.75%');
check('status kosong: dipotong', decide('2026-07', null), 'potong 0.75%');
check(
  'tiada baris kadar: tidak dipotong, sebab dinyatakan',
  'skip' in lindungDecision('2026-07', [], { status: 'participating', statusFrom: null })
    ? 'noRate'
    : 'terms',
  'noRate',
);
check('Jun 2028 menggunakan fasa 2', decide('2028-06', 'participating'), 'potong 1%');

// ---------------------------------------------------------------------------
section('Slip gaji: sebelum dan selepas');
const before = computePayslip({ basicSalary: 3000 }, {});
const after = computePayslip({ basicSalary: 3000 }, {}, undefined, terms(PHASE1));
check('tanpa LINDUNG: amaun 0', before.lindungEmployee, 0);
check('dengan LINDUNG: RM22.50', after.lindungEmployee, 22.5);
check('KWSP, PERKESO, SIP tidak berubah', [after.epfEmployee, after.socsoEmployee, after.eisEmployee], [before.epfEmployee, before.socsoEmployee, before.eisEmployee]);
check('jumlah potongan naik RM22.50', after.totalDeductions, Math.round((before.totalDeductions + 22.5) * 100) / 100);
check('gaji bersih turun RM22.50', after.netPay, Math.round((before.netPay - 22.5) * 100) / 100);
check('kos majikan tidak berubah (tiada syer majikan)', after.employerCost, before.employerCost);
console.log(
  `         contoh RM3,000: potongan ${before.totalDeductions.toFixed(2)} → ${after.totalDeductions.toFixed(2)}, ` +
    `bersih ${before.netPay.toFixed(2)} → ${after.netPay.toFixed(2)}`,
);
const overtime = computePayslip({ basicSalary: 3000, overtimeAmount: 500 }, {}, undefined, terms(PHASE1));
check('lebih masa di luar asas (sama seperti PERKESO)', overtime.lindungEmployee, 22.5);
const exempt = computePayslip({ basicSalary: 3000, allowanceExempt: 400 }, {}, undefined, terms(PHASE1));
check('elaun dikecualikan di luar asas', exempt.lindungEmployee, 22.5);

const row = (math: ReturnType<typeof computePayslip>, lindung: number) => ({
  basicSalary: 3000,
  allowanceAmount: 0,
  overtimeAmount: 0,
  bonusAmount: 0,
  commissionAmount: 0,
  gross: math.gross,
  epfEmployee: math.epfEmployee,
  socsoEmployee: math.socsoEmployee,
  eisEmployee: math.eisEmployee,
  lindungEmployee: lindung,
  taxDeduction: 0,
  loanDeduction: 0,
  advanceDeduction: 0,
  otherDeductions: 0,
  unpaidLeaveDeduction: 0,
  totalDeductions: math.totalDeductions,
  reimbursementAmount: 0,
  netPay: math.netPay,
});
check('slip dengan LINDUNG seimbang', payslipBalances(row(after, after.lindungEmployee)), null);
check('slip yang menyembunyikan LINDUNG ditolak', payslipBalances(row(after, 0)), 'pay.payslip.fault.deductions');

// ---------------------------------------------------------------------------
section('Semakan kadar yang ditaip');
check('2026-06, 0.75%, RM6,000 diterima', checkLindungRate({ effectiveFrom: '2026-06', employeeRate: 0.75, wageCeiling: 6000 }), {});
check('2026-05 ditolak: sebelum Akta', checkLindungRate({ effectiveFrom: '2026-05', employeeRate: 0.75, wageCeiling: 6000 }).effectiveFrom, 'pay.lindung.fault.beforeStart');
check('2026-13 ditolak', checkLindungRate({ effectiveFrom: '2026-13', employeeRate: 0.75, wageCeiling: 6000 }).effectiveFrom, 'pay.lindung.fault.month');
check('2026-06-01 ditolak (bulan sahaja)', checkLindungRate({ effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 }).effectiveFrom, 'pay.lindung.fault.month');
check('75% ditolak (silap taip 0.75)', checkLindungRate({ effectiveFrom: '2026-06', employeeRate: 75, wageCeiling: 6000 }).employeeRate, 'pay.lindung.fault.rate');
check('0% ditolak', checkLindungRate({ effectiveFrom: '2026-06', employeeRate: 0, wageCeiling: 6000 }).employeeRate, 'pay.lindung.fault.rate');
check('siling 0 ditolak', checkLindungRate({ effectiveFrom: '2026-06', employeeRate: 0.75, wageCeiling: 0 }).wageCeiling, 'pay.lindung.fault.ceiling');
check('senarai status pelayan sama dengan skema dikongsi', [...LINDUNG_STATUSES], [...LINDUNG_STATUS_VALUES]);

// ---------------------------------------------------------------------------
section('Migrasi 005: menambah sahaja');
const sql = readFileSync('apps/server/prisma/migrations/005-lindung-24-jam.sql', 'utf8');
const code = sql
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');
check('tiada DROP, DELETE, TRUNCATE atau UPDATE', /\b(DROP|DELETE|TRUNCATE|UPDATE)\b/i.test(code.replace(/ON UPDATE/gi, '')), false);
check('setiap ADD COLUMN berpengawal', (code.match(/ADD COLUMN/g) ?? []).length, (code.match(/information_schema\.COLUMNS/g) ?? []).length);
check('benih hanya ke dalam jadual kosong', /WHERE NOT EXISTS \(SELECT 1 FROM `payroll_lindung_rates`\)/.test(code), true);
check('skema Prisma menamakan jadual dan lajur', ['payroll_lindung_rates', 'lindungEmployee', 'lindungStatus', 'lindungStatusFrom'].every((name) => readFileSync('apps/server/prisma/schema.prisma', 'utf8').includes(name)), true);

// ---------------------------------------------------------------------------
section('Larian gaji sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { lindungAffectedPeriods, loadLindungSchedule } = await import('../apps/server/src/hr/lindung.js');
const { parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');

const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;
const n = (value: unknown): number => Number(value);
const stamp = String(Date.now()).slice(-7);

const schedule = await loadLindungSchedule();
check('DB dev ada kadar fasa 1 daripada migrasi', schedule.map((r) => [r.effectiveFrom, r.employeeRate, r.wageCeiling])[0], ['2026-06-01', 0.75, 6000]);

// A run moves loan and advance balances for every salaried person; put them back afterwards.
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });

const people = {
  inScheme: await prisma.staff.create({ data: { employeeNo: `TL-A-${stamp}`, fullName: 'Ujian Lindung Menyertai', basicSalary: 3000 } }),
  optedOut: await prisma.staff.create({ data: { employeeNo: `TL-B-${stamp}`, fullName: 'Ujian Lindung Tarik Diri', basicSalary: 8000, lindungStatus: 'optedOut' } }),
  elsewhere: await prisma.staff.create({ data: { employeeNo: `TL-C-${stamp}`, fullName: 'Ujian Lindung Majikan Lain', basicSalary: 2000, lindungStatus: 'otherEmployer' } }),
};
const periodIds: number[] = [];

const makePeriod = async (year: number, month: number, status = 'draft') => {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const fromKey = `${String(year)}-${String(month).padStart(2, '0')}-01`;
  const toKey = `${String(year)}-${String(month).padStart(2, '0')}-${String(last)}`;
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `TL-${stamp}-${String(month)}`,
      name: `Ujian LINDUNG ${fromKey.slice(0, 7)}`,
      periodYear: year,
      periodMonth: month,
      fromDate: dateOnlyFromKey(fromKey),
      toDate: dateOnlyFromKey(toKey),
      paymentDate: dateOnlyFromKey(toKey),
      status,
    },
  });
  periodIds.push(period.id);
  return { period, range: parsePeriod(fromKey, toKey, timeZone) };
};
const run = async (year: number, month: number) => {
  const { period, range } = await makePeriod(year, month);
  const result = await runPeriod({ id: period.id, periodYear: year, periodMonth: month, range });
  const slips = await prisma.payslip.findMany({
    where: { periodId: period.id, staffId: { in: Object.values(people).map((p) => p.id) } },
    include: { lines: true },
  });
  const of = (staffId: number) => slips.find((slip) => slip.staffId === staffId)!;
  return { period, result, of, slips };
};

try {
  const may = await run(2026, 5);
  check('Mei 2026: tiada LINDUNG untuk sesiapa', Object.values(people).map((p) => n(may.of(p.id).lindungEmployee)), [0, 0, 0]);
  check('Mei 2026: tiada baris LINDUNG', may.slips.flatMap((s) => s.lines).filter((l) => l.source === 'lindung').length, 0);

  const june = await run(2026, 6);
  check('Jun 2026: menyertai RM22.50, tarik diri RM45.00 (mandatori, disiling), majikan lain 0', Object.values(people).map((p) => n(june.of(p.id).lindungEmployee)), [22.5, 45, 0]);
  const line = june.of(people.inScheme.id).lines.find((l) => l.source === 'lindung');
  check('baris slip dinamakan', [line?.kind, line?.label, n(line?.amount)], ['deduction', 'LINDUNG 24 Jam (pekerja)', 22.5]);
  check('jumlah LINDUNG tempoh dilaporkan', june.result.totalLindung >= 67.5, true);

  const july = await run(2026, 7);
  check('Jul 2026: menyertai RM22.50, tarik diri 0, majikan lain 0', Object.values(people).map((p) => n(july.of(p.id).lindungEmployee)), [22.5, 0, 0]);

  const balanced = [...may.slips, ...june.slips, ...july.slips].map((slip) =>
    payslipBalances({
      basicSalary: n(slip.basicSalary), allowanceAmount: n(slip.allowanceAmount), overtimeAmount: n(slip.overtimeAmount),
      bonusAmount: n(slip.bonusAmount), commissionAmount: n(slip.commissionAmount), gross: n(slip.gross),
      epfEmployee: n(slip.epfEmployee), socsoEmployee: n(slip.socsoEmployee), eisEmployee: n(slip.eisEmployee),
      lindungEmployee: n(slip.lindungEmployee), taxDeduction: n(slip.taxDeduction), loanDeduction: n(slip.loanDeduction),
      advanceDeduction: n(slip.advanceDeduction), otherDeductions: n(slip.otherDeductions), unpaidLeaveDeduction: n(slip.unpaidLeaveDeduction),
      totalDeductions: n(slip.totalDeductions), reimbursementAmount: n(slip.reimbursementAmount), netPay: n(slip.netPay),
    }),
  );
  check('setiap slip ujian seimbang', balanced.every((fault) => fault === null), true);
  check(
    'baris potongan berjumlah kepada jumlah potongan',
    july.slips.every((slip) => Math.round(slip.lines.filter((l) => l.kind === 'deduction').reduce((sum, l) => sum + n(l.amount), 0) * 100) === Math.round(n(slip.totalDeductions) * 100)),
    true,
  );

  // A period approved before the scheme reached this system: built by hand, LINDUNG 0.
  const { period: august } = await makePeriod(2026, 8, 'approved');
  const lockedSlip = async (staffId: number, no: string) =>
    prisma.payslip.create({
      data: {
        payslipNo: `TL-${stamp}-${no}`, periodId: august.id, staffId, status: 'approved',
        basicSalary: 3000, gross: 3000, epfWages: 3000, contributoryWages: 3000,
        epfEmployee: 330, socsoEmployee: 15, eisEmployee: 6, totalDeductions: 351, netPay: 2649,
      },
    });
  const lockedA = await lockedSlip(people.inScheme.id, 'A');
  await lockedSlip(people.optedOut.id, 'B');

  const affected = await lindungAffectedPeriods();
  const ours = affected.filter((row) => periodIds.includes(row.id));
  check('hanya Ogos yang diluluskan disenaraikan terjejas', ours.map((row) => row.code), [august.code]);
  check('Ogos: 1 slip, anggaran RM22.50 (yang menarik diri tidak dikira)', ours.map((row) => [row.payslipCount, row.estimatedShortfall, row.status, row.monthKey]), [[1, 22.5, 'approved', '2026-08']]);

  check('tempoh diluluskan tidak boleh dibina semula', isRebuildable('approved'), false);
  const lockedAfter = await prisma.payslip.findUniqueOrThrow({ where: { id: lockedA.id } });
  check('slip diluluskan tidak disentuh', [n(lockedAfter.lindungEmployee), n(lockedAfter.totalDeductions), n(lockedAfter.netPay)], [0, 351, 2649]);
} finally {
  await prisma.payslip.deleteMany({ where: { periodId: { in: periodIds } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: periodIds } } });
  for (const loan of loans) {
    await prisma.staffLoan.update({ where: { id: loan.id }, data: { remainingBalance: loan.remainingBalance, paidInstalments: loan.paidInstalments, status: loan.status, closedOn: loan.closedOn } });
  }
  for (const advance of advances) {
    await prisma.staffAdvance.update({ where: { id: advance.id }, data: { remainingBalance: advance.remainingBalance, paidMonths: advance.paidMonths, status: advance.status, closedOn: advance.closedOn } });
  }
  await prisma.staff.deleteMany({ where: { id: { in: Object.values(people).map((p) => p.id) } } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${String(failures)} check(s) failed.`);
if (failures > 0) process.exit(1);
