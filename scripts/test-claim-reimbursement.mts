/**
 * Approved claims and expenses paid back through the payslip.
 *
 * What is checked, in order:
 *   - the money: a reimbursement moves net pay and nothing else — gross, the EPF and SOCSO bases,
 *     every statutory deduction and the employer's cost are identical with and without it;
 *   - the balance check counts it, and catches a payslip that hides one;
 *   - which claims pay what: the approved figure, the claimed figure for a category that needs no
 *     approval, nothing for one pending, rejected or cancelled;
 *   - the migration only adds;
 *   - real runs on the dev database: a payslip pays each claim once, a later period does not pay it
 *     again, a claim approved after the period waits for the next one, a claim held by another
 *     period's payslip is left alone, a rebuild re-takes the same claims, and deleting a draft
 *     period hands its claims back to be paid by the next run;
 *   - the payslip edit route keeps the reimbursement in net pay, and the claim screen's payload says
 *     where each claim is paid.
 *
 * Everything it creates is removed at the end. Loan and advance balances moved by the runs are put
 * back.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-claim-reimbursement.mts
 */
import { readFileSync } from 'node:fs';

import Fastify from 'fastify';

const { computePayslip, payslipBalances, reimbursementPayable, STATUTORY_DEFAULTS } = await import(
  '../apps/server/src/hr/payroll.js'
);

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
section('Bayaran balik mengubah gaji bersih sahaja');
const LINDUNG = { employeeRate: 0.75, wageCeiling: 6000, effectiveFrom: '2026-06-01' };
const earnings = { basicSalary: 3000, allowanceEpfLiable: 200, allowanceExempt: 150, overtimeAmount: 120 };
const known = { taxDeduction: 0, loanDeduction: 100, advanceDeduction: 0, otherDeductions: 0 };
const without = computePayslip(earnings, known, STATUTORY_DEFAULTS, LINDUNG);
const withClaims = computePayslip(earnings, known, STATUTORY_DEFAULTS, LINDUNG, 225.5);
const statutory = (m: typeof without) => [
  m.gross, m.epfWages, m.contributoryWages, m.epfEmployee, m.epfEmployer, m.socsoEmployee,
  m.socsoEmployer, m.eisEmployee, m.eisEmployer, m.lindungEmployee, m.totalDeductions, m.employerCost,
];
check('kasar, asas KWSP/PERKESO, setiap caruman dan kos majikan sama', statutory(withClaims), statutory(without));
check('bayaran balik direkod', withClaims.reimbursementAmount, 225.5);
check('gaji bersih bertambah tepat RM225.50', Math.round((withClaims.netPay - without.netPay) * 100), 22550);
check('tanpa bayaran balik: 0', without.reimbursementAmount, 0);
check('nilai bukan nombor dianggap 0', computePayslip(earnings, known, STATUTORY_DEFAULTS, LINDUNG, Number.NaN).netPay, without.netPay);

// The worked example the report quotes: RM3,000 basic, June 2026 onward, one RM150 claim.
const plain = computePayslip({ basicSalary: 3000 }, {}, STATUTORY_DEFAULTS, LINDUNG);
const plainClaim = computePayslip({ basicSalary: 3000 }, {}, STATUTORY_DEFAULTS, LINDUNG, 150);
check('contoh RM3,000: potongan 373.50, bersih 2,626.50', [plain.totalDeductions, plain.netPay], [373.5, 2626.5]);
check('contoh RM3,000 + tuntutan RM150: potongan sama, bersih 2,776.50', [plainClaim.totalDeductions, plainClaim.netPay], [373.5, 2776.5]);

// ---------------------------------------------------------------------------
section('Semakan keseimbangan slip');
const slipOf = (m: typeof without, reimbursementAmount: number) => ({
  basicSalary: 3000, allowanceAmount: 350, overtimeAmount: 120, bonusAmount: 0, commissionAmount: 0,
  gross: m.gross, epfEmployee: m.epfEmployee, socsoEmployee: m.socsoEmployee, eisEmployee: m.eisEmployee,
  lindungEmployee: m.lindungEmployee, taxDeduction: 0, loanDeduction: 100, advanceDeduction: 0,
  otherDeductions: 0, unpaidLeaveDeduction: 0, totalDeductions: m.totalDeductions, reimbursementAmount, netPay: m.netPay,
});
check('slip dengan bayaran balik seimbang', payslipBalances(slipOf(withClaims, 225.5)), null);
check('slip tanpa bayaran balik seimbang', payslipBalances(slipOf(without, 0)), null);
check('slip yang menyembunyikan bayaran balik ditolak', payslipBalances(slipOf(withClaims, 0)), 'pay.payslip.fault.net');
check('bayaran balik tanpa wang dalam bersih ditolak', payslipBalances(slipOf(without, 225.5)), 'pay.payslip.fault.net');

// ---------------------------------------------------------------------------
section('Amaun yang dibayar balik');
const decided = new Date('2026-09-10T03:00:00Z');
check('diluluskan kurang daripada dituntut: amaun lulus', reimbursementPayable({ status: 'approved', decidedAt: decided, approvedAmount: 100, amount: 120 }), 100);
check('lulus automatik (tiada keputusan): amaun dituntut', reimbursementPayable({ status: 'approved', decidedAt: null, approvedAmount: 0, amount: 45.5 }), 45.5);
check('menunggu: 0', reimbursementPayable({ status: 'pending', decidedAt: null, approvedAmount: 0, amount: 80 }), 0);
check('ditolak: 0', reimbursementPayable({ status: 'rejected', decidedAt: decided, approvedAmount: 0, amount: 80 }), 0);
check('ditarik: 0', reimbursementPayable({ status: 'cancelled', decidedAt: null, approvedAmount: 0, amount: 80 }), 0);
check('diputuskan pada RM0: 0', reimbursementPayable({ status: 'approved', decidedAt: decided, approvedAmount: 0, amount: 80 }), 0);
check('dibundarkan ke sen', reimbursementPayable({ status: 'approved', decidedAt: decided, approvedAmount: 10.005, amount: 20 }), 10.01);

// ---------------------------------------------------------------------------
section('Migrasi 007 menambah sahaja');
const migration = readFileSync('apps/server/prisma/migrations/007-claim-reimbursement.sql', 'utf8')
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');
check('tiada DROP', /\bDROP\b/i.test(migration), false);
// `ON DELETE SET NULL` and `ON UPDATE CASCADE` are rules on the new key, not statements on data.
check('tiada DELETE, TRUNCATE atau UPDATE data', /\bDELETE\s+FROM\b|\bTRUNCATE\b|\bUPDATE\s+`?\w+`?\s+SET\b/i.test(migration), false);
check('tiga lajur ditambah', (migration.match(/ADD COLUMN/g) ?? []).length, 3);
check('pautan dilepaskan apabila slip dibuang (ON DELETE SET NULL)', (migration.match(/ON DELETE SET NULL/g) ?? []).length, 2);

// ---------------------------------------------------------------------------
section('Larian gaji sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { claimRoutes, expenseRoutes } = await import('../apps/server/src/routes/claims.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');

const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;
const n = (value: unknown): number => Number(value);
const stamp = String(Date.now()).slice(-6);

const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });

const salaried = await prisma.staff.create({ data: { employeeNo: `TR-A-${stamp}`, fullName: 'Ujian Bayaran Balik', basicSalary: 3000 } });
const unsalaried = await prisma.staff.create({ data: { employeeNo: `TR-B-${stamp}`, fullName: 'Ujian Tanpa Gaji' } });
const needsApproval = await prisma.claimType.create({ data: { code: `TRA${stamp}`, name: 'Ujian perjalanan', requiresReceipt: false } });
const autoApproved = await prisma.claimType.create({ data: { code: `TRB${stamp}`, name: 'Ujian tol', requiresReceipt: false, requiresApproval: false } });
const expenseCategory = await prisma.expenseCategory.create({ data: { code: `TRE${stamp}`, name: 'Ujian alat tulis' } });

let sequence = 0;
const claim = async (fields: {
  staffId?: number; claimTypeId?: number; status: string; amount: number; approvedAmount?: number;
  decidedAt?: string | null; createdAt?: string;
}) => {
  sequence += 1;
  return prisma.claimRequest.create({
    data: {
      requestNo: `TRC-${stamp}-${String(sequence)}`,
      staffId: fields.staffId ?? salaried.id,
      claimTypeId: fields.claimTypeId ?? needsApproval.id,
      incurredOn: dateOnlyFromKey('2026-09-01'),
      amount: fields.amount,
      approvedAmount: fields.approvedAmount ?? 0,
      description: 'Ujian bayaran balik',
      status: fields.status,
      decidedAt: fields.decidedAt ? new Date(fields.decidedAt) : null,
      ...(fields.createdAt ? { createdAt: new Date(fields.createdAt) } : {}),
    },
  });
};

const periodIds: number[] = [];
const makePeriod = async (year: number, month: number, status = 'draft') => {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const fromKey = `${String(year)}-${String(month).padStart(2, '0')}-01`;
  const toKey = `${String(year)}-${String(month).padStart(2, '0')}-${String(last)}`;
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `TR-${stamp}-${String(month)}-${String(periodIds.length)}`,
      name: `Ujian bayaran balik ${fromKey.slice(0, 7)}`,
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
const runOn = async (period: { id: number; periodYear: number; periodMonth: number }) => {
  const last = new Date(Date.UTC(period.periodYear, period.periodMonth, 0)).getUTCDate();
  const fromKey = `${String(period.periodYear)}-${String(period.periodMonth).padStart(2, '0')}-01`;
  const toKey = `${fromKey.slice(0, 8)}${String(last)}`;
  return runPeriod({ ...period, range: parsePeriod(fromKey, toKey, timeZone) });
};
const slipFor = (periodId: number) =>
  prisma.payslip.findFirst({ where: { periodId, staffId: salaried.id }, include: { lines: { orderBy: { sortOrder: 'asc' } } } });
const linkOf = async (id: number) => (await prisma.claimRequest.findUniqueOrThrow({ where: { id } })).payslipId;

try {
  // September: three things to pay back, four that must not be.
  const cApproved = await claim({ status: 'approved', amount: 120, approvedAmount: 100, decidedAt: '2026-09-10T03:00:00Z' });
  const cAuto = await claim({ status: 'approved', amount: 45.5, claimTypeId: autoApproved.id, createdAt: '2026-09-05T03:00:00Z' });
  const cPending = await claim({ status: 'pending', amount: 60 });
  const cRejected = await claim({ status: 'rejected', amount: 70, decidedAt: '2026-09-12T03:00:00Z' });
  const cLate = await claim({ status: 'approved', amount: 30, approvedAmount: 30, decidedAt: '2026-10-03T03:00:00Z' });
  const cElsewhere = await claim({ status: 'approved', amount: 90, approvedAmount: 90, decidedAt: '2026-09-15T03:00:00Z' });
  const cNoSalary = await claim({ staffId: unsalaried.id, status: 'approved', amount: 55, approvedAmount: 55, decidedAt: '2026-09-15T03:00:00Z' });
  const expense = await prisma.expenseRequest.create({
    data: {
      requestNo: `TRX-${stamp}-1`, staffId: salaried.id, categoryId: expenseCategory.id,
      incurredOn: dateOnlyFromKey('2026-09-18'), amount: 80, approvedAmount: 80, payee: 'Kedai Ujian',
      description: 'Ujian perbelanjaan', status: 'approved', decidedAt: new Date('2026-09-20T03:00:00Z'),
    },
  });

  // `cElsewhere` is already held by an approved payslip in another period.
  const { period: other } = await makePeriod(2026, 7, 'approved');
  const otherSlip = await prisma.payslip.create({
    data: {
      payslipNo: `TR-${stamp}-X`, periodId: other.id, staffId: salaried.id, status: 'approved',
      basicSalary: 3000, gross: 3000, totalDeductions: 0, reimbursementAmount: 90, netPay: 3090,
    },
  });
  await prisma.claimRequest.update({ where: { id: cElsewhere.id }, data: { payslipId: otherSlip.id } });

  const { period: september } = await makePeriod(2026, 9);
  const septemberRun = await runOn(september);
  const sept = await slipFor(september.id);
  const reimbursementLines = (sept?.lines ?? []).filter((line) => line.kind === 'reimburse');
  check('September: RM100 + RM45.50 + RM80 dibayar balik', n(sept?.reimbursementAmount), 225.5);
  check(
    'tiga baris bayaran balik, dinamakan dengan nombor permohonan',
    reimbursementLines.map((line) => [line.source, line.sourceId, n(line.amount), line.label]),
    [
      ['claim', cApproved.id, 100, `Tuntutan ${cApproved.requestNo}: Ujian perjalanan`],
      ['claim', cAuto.id, 45.5, `Tuntutan ${cAuto.requestNo}: Ujian tol`],
      ['expense', expense.id, 80, `Perbelanjaan ${expense.requestNo}: Ujian alat tulis`],
    ],
  );
  check('kasar kekal gaji asas sahaja', n(sept?.gross), 3000);
  check('asas KWSP dan PERKESO tidak termasuk tuntutan', [n(sept?.epfWages), n(sept?.contributoryWages)], [3000, 3000]);
  check(
    'gaji bersih = kasar − potongan + bayaran balik',
    Math.round(n(sept?.netPay) * 100),
    Math.round((n(sept?.gross) - n(sept?.totalDeductions) + 225.5) * 100),
  );
  check('tiada baris pendapatan atau potongan untuk tuntutan', (sept?.lines ?? []).filter((l) => (l.source === 'claim' || l.source === 'expense') && l.kind !== 'reimburse').length, 0);
  check('slip seimbang', sept ? payslipBalances({
    basicSalary: n(sept.basicSalary), allowanceAmount: n(sept.allowanceAmount), overtimeAmount: n(sept.overtimeAmount),
    bonusAmount: n(sept.bonusAmount), commissionAmount: n(sept.commissionAmount), gross: n(sept.gross),
    epfEmployee: n(sept.epfEmployee), socsoEmployee: n(sept.socsoEmployee), eisEmployee: n(sept.eisEmployee),
    lindungEmployee: n(sept.lindungEmployee), taxDeduction: n(sept.taxDeduction), loanDeduction: n(sept.loanDeduction),
    advanceDeduction: n(sept.advanceDeduction), otherDeductions: n(sept.otherDeductions), unpaidLeaveDeduction: n(sept.unpaidLeaveDeduction),
    totalDeductions: n(sept.totalDeductions), reimbursementAmount: n(sept.reimbursementAmount), netPay: n(sept.netPay),
  }) : 'tiada slip', null);
  check('jumlah larian melaporkan bayaran balik', [septemberRun.reimbursementCount, septemberRun.totalReimbursement], [3, 225.5]);
  check('tuntutan yang dibayar dipautkan ke slip September', [await linkOf(cApproved.id), await linkOf(cAuto.id), (await prisma.expenseRequest.findUniqueOrThrow({ where: { id: expense.id } })).payslipId], [sept?.id, sept?.id, sept?.id]);
  check('menunggu, ditolak dan lulus selepas tempoh tidak dipautkan', [await linkOf(cPending.id), await linkOf(cRejected.id), await linkOf(cLate.id)], [null, null, null]);
  check('tuntutan yang dipegang slip tempoh lain tidak diambil', await linkOf(cElsewhere.id), otherSlip.id);
  check('staf tanpa gaji: tiada slip, tuntutan kekal belum dibayar', await linkOf(cNoSalary.id), null);

  // October: only what was approved after September closed.
  const { period: october } = await makePeriod(2026, 10);
  await runOn(october);
  const oct = await slipFor(october.id);
  check('Oktober: hanya tuntutan lulus 3 Okt, tiada yang dibayar dua kali', [n(oct?.reimbursementAmount), (oct?.lines ?? []).filter((l) => l.kind === 'reimburse').map((l) => l.sourceId)], [30, [cLate.id]]);

  // A rebuild of September takes the same claims back, onto the new payslip.
  await prisma.payrollPeriod.update({ where: { id: september.id }, data: { status: 'draft' } });
  await runOn(september);
  const rebuilt = await slipFor(september.id);
  check('bina semula: slip baharu, jumlah sama', [rebuilt?.id !== sept?.id, n(rebuilt?.reimbursementAmount)], [true, 225.5]);
  check('bina semula: tuntutan dipautkan ke slip baharu', [await linkOf(cApproved.id), await linkOf(cAuto.id)], [rebuilt?.id, rebuilt?.id]);
  check('bina semula: tuntutan Oktober tidak berpindah', await linkOf(cLate.id), oct?.id);

  // Deleting a draft period hands its claims back, by the foreign key.
  await prisma.payrollPeriod.update({ where: { id: september.id }, data: { status: 'draft' } });
  await prisma.payrollPeriod.delete({ where: { id: september.id } });
  periodIds.splice(periodIds.indexOf(september.id), 1);
  check('tempoh draf dibuang: tuntutan dilepaskan', [await linkOf(cApproved.id), await linkOf(cAuto.id), (await prisma.expenseRequest.findUniqueOrThrow({ where: { id: expense.id } })).payslipId], [null, null, null]);

  // …and the next run pays them.
  await prisma.payrollPeriod.update({ where: { id: october.id }, data: { status: 'draft' } });
  await runOn(october);
  const octAgain = await slipFor(october.id);
  check('larian seterusnya membayar tuntutan yang dilepaskan', [n(octAgain?.reimbursementAmount), (octAgain?.lines ?? []).filter((l) => l.kind === 'reimburse').length], [255.5, 4]);

  // -------------------------------------------------------------------------
  section('Route: ubah slip dan paparan tuntutan');
  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    (request as unknown as { user: unknown }).user = {
      accountId: null,
      fullName: 'Penguji',
      permissions: {
        'hr.payrollPeriods': ['view', 'edit'],
        'hr.claims': ['view'],
        'hr.expenses': ['view'],
      },
    };
  });
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
  );
  await app.register(payrollRoutes);
  await app.register(claimRoutes);
  await app.register(expenseRoutes);

  const patched = await app.inject({ method: 'PATCH', url: `/api/payroll/payslips/${String(octAgain?.id)}`, payload: { taxDeduction: 50 } });
  const afterPatch = await slipFor(october.id);
  check('PCB RM50 dimasukkan', patched.statusCode, 200);
  check(
    'bersih selepas PCB masih termasuk bayaran balik',
    Math.round(n(afterPatch?.netPay) * 100),
    Math.round((n(afterPatch?.gross) - n(afterPatch?.totalDeductions) + 255.5) * 100),
  );
  check('bayaran balik tidak berubah oleh PCB', n(afterPatch?.reimbursementAmount), 255.5);
  const detail = await app.inject({ method: 'GET', url: `/api/payroll/payslips/${String(octAgain?.id)}` });
  check('butiran slip: tiada kerosakan keseimbangan', (detail.json() as { balanceFault: unknown }).balanceFault, null);

  const held = (await app.inject({ method: 'GET', url: `/api/claim-requests/${String(cApproved.id)}` })).json() as Record<string, any>;
  const heldRow = held.row ?? held;
  check('tuntutan dalam slip draf: dipegang, belum dibayar', heldRow.payroll, { payslipNo: octAgain?.payslipNo, periodCode: october.code, periodStatus: 'processing', paid: false });
  check('amaun dibayar balik dipaparkan', heldRow.payableAmount, 100);
  await prisma.payrollPeriod.update({ where: { id: october.id }, data: { status: 'paid' } });
  const paid = (await app.inject({ method: 'GET', url: `/api/claim-requests/${String(cAuto.id)}` })).json() as Record<string, any>;
  check('tempoh dibayar: tuntutan ditanda dibayar', (paid.row ?? paid).payroll?.paid, true);
  check('lulus automatik memaparkan amaun dituntut, bukan RM0', (paid.row ?? paid).payableAmount, 45.5);
  const expenseView = (await app.inject({ method: 'GET', url: `/api/expense-requests/${String(expense.id)}` })).json() as Record<string, any>;
  check('perbelanjaan: dibayar dalam slip Oktober', [(expenseView.row ?? expenseView).payroll?.payslipNo, (expenseView.row ?? expenseView).payroll?.paid], [octAgain?.payslipNo, true]);
  const pendingView = (await app.inject({ method: 'GET', url: `/api/claim-requests/${String(cPending.id)}` })).json() as Record<string, any>;
  check('tuntutan menunggu: tiada slip, amaun 0', [(pendingView.row ?? pendingView).payroll, (pendingView.row ?? pendingView).payableAmount], [null, 0]);
  await app.close();
} finally {
  await prisma.payslip.deleteMany({ where: { periodId: { in: periodIds } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: periodIds } } });
  for (const loan of loans) {
    await prisma.staffLoan.update({ where: { id: loan.id }, data: { remainingBalance: loan.remainingBalance, paidInstalments: loan.paidInstalments, status: loan.status, closedOn: loan.closedOn } });
  }
  for (const advance of advances) {
    await prisma.staffAdvance.update({ where: { id: advance.id }, data: { remainingBalance: advance.remainingBalance, paidMonths: advance.paidMonths, status: advance.status, closedOn: advance.closedOn } });
  }
  await prisma.claimRequest.deleteMany({ where: { staffId: { in: [salaried.id, unsalaried.id] } } });
  await prisma.expenseRequest.deleteMany({ where: { staffId: { in: [salaried.id, unsalaried.id] } } });
  await prisma.claimType.deleteMany({ where: { id: { in: [needsApproval.id, autoApproved.id] } } });
  await prisma.expenseCategory.delete({ where: { id: expenseCategory.id } });
  await prisma.staff.deleteMany({ where: { id: { in: [salaried.id, unsalaried.id] } } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
