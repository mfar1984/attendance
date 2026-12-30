/**
 * Money on the payroll screens arrives as numbers.
 *
 * Prisma returns money columns as Decimal objects and JSON writes those as strings. The period
 * list and the payslip dialog format every figure with `toFixed`, so a string did not show a wrong
 * figure: it stopped the page the moment one period existed. This checks both responses, field by
 * field, against a period and a payslip built for the purpose and removed afterwards.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-payroll-json-numbers.mts
 */
import Fastify from 'fastify';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');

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
const stamp = String(Date.now()).slice(-6);
const staff = await prisma.staff.create({ data: { employeeNo: `TJ-${stamp}`, fullName: 'Ujian Nombor JSON', basicSalary: 3000 } });
const period = await prisma.payrollPeriod.create({
  data: {
    code: `TJ-${stamp}`, name: 'Ujian nombor JSON', periodYear: 2026, periodMonth: 11,
    fromDate: dateOnlyFromKey('2026-11-01'), toDate: dateOnlyFromKey('2026-11-30'), paymentDate: dateOnlyFromKey('2026-11-30'),
    status: 'processing', totalGross: 3000, totalDeductions: 351, totalNet: 2799, totalEmployerCost: 3459.1,
  },
});
const payslip = await prisma.payslip.create({
  data: {
    payslipNo: `TJ-${stamp}-1`, periodId: period.id, staffId: staff.id,
    basicSalary: 3000, gross: 3000, epfWages: 3000, contributoryWages: 3000,
    epfEmployee: 330, socsoEmployee: 15, eisEmployee: 6, totalDeductions: 351,
    reimbursementAmount: 150, netPay: 2799, epfEmployer: 390, socsoEmployer: 52.5, eisEmployer: 6,
    lines: { create: [{ kind: 'earning', source: 'basic', label: 'Gaji asas', amount: 3000, sortOrder: 1 }] },
  },
});

const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = {
    accountId: null,
    fullName: 'Penguji',
    permissions: { 'hr.payrollPeriods': ['view'] },
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(payrollRoutes);

try {
  console.log('\nSenarai tempoh');
  const list = await app.inject({ method: 'GET', url: '/api/payroll/periods' });
  const row = (list.json() as { rows: Array<Record<string, unknown>> }).rows.find((r) => r.id === period.id);
  check('tempoh ujian disenaraikan', row !== undefined, true);
  check(
    'jumlah tempoh ialah nombor',
    ['totalGross', 'totalDeductions', 'totalNet', 'totalEmployerCost'].map((key) => [key, typeof row?.[key], row?.[key]]),
    [['totalGross', 'number', 3000], ['totalDeductions', 'number', 351], ['totalNet', 'number', 2799], ['totalEmployerCost', 'number', 3459.1]],
  );

  console.log('\nButiran slip');
  const detail = (await app.inject({ method: 'GET', url: `/api/payroll/payslips/${String(payslip.id)}` })).json() as Record<string, unknown>;
  const money = [
    'basicSalary', 'allowanceAmount', 'overtimeAmount', 'bonusAmount', 'commissionAmount', 'gross',
    'epfWages', 'contributoryWages', 'epfEmployee', 'socsoEmployee', 'eisEmployee', 'lindungEmployee',
    'taxDeduction', 'loanDeduction', 'advanceDeduction', 'otherDeductions', 'unpaidLeaveDays', 'unpaidLeaveDeduction', 'totalDeductions',
    'reimbursementAmount', 'netPay', 'epfEmployer', 'socsoEmployer', 'eisEmployer',
  ];
  check('setiap medan wang ialah nombor', money.filter((key) => typeof detail[key] !== 'number'), []);
  check('nilai dikekalkan', [detail.gross, detail.netPay, detail.reimbursementAmount, detail.socsoEmployer], [3000, 2799, 150, 52.5]);
  check('medan bukan wang tidak berubah', [detail.payslipNo, typeof detail.createdAt, detail.staffId], [payslip.payslipNo, 'string', staff.id]);
  check('baris slip juga nombor', (detail.lines as Array<{ amount: unknown }>).map((line) => typeof line.amount), ['number']);
  check('slip seimbang', detail.balanceFault, null);
} finally {
  await app.close();
  await prisma.payslip.deleteMany({ where: { periodId: period.id } });
  await prisma.payrollPeriod.delete({ where: { id: period.id } });
  await prisma.staff.delete({ where: { id: staff.id } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
