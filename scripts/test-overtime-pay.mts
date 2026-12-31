/**
 * Whether approved overtime is really paid, and whether the note on the overtime screen says so.
 *
 * What is checked:
 *   - a payroll run pays the approved overtime whose work date falls in the period, at the amount
 *     fixed at approval, as its own earning line;
 *   - pending, rejected and out-of-period requests are not paid;
 *   - the overtime is in gross pay but outside the EPF, SOCSO, EIS and LINDUNG bases;
 *   - a period past processing cannot be run again, which is why overtime approved after it is
 *     not added on its own — the note has to say that;
 *   - the note, in Malay and English, describes this and no longer says nothing pays.
 *
 * Everything created is removed; loan and advance balances moved by the run are restored.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-overtime-pay.mts
 */
import Fastify from 'fastify';

import { LABELS } from '@attendance/shared';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const english = Object.assign({}, ...Object.values(await import('./translations/en.js'))) as Record<string, string>;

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

console.log('\nNota lebih masa');
const malay: string = LABELS['overtime.note.paidByPayroll'];
check('Melayu: tidak lagi kata tiada apa membayar', malay.includes('Tiada apa dalam sistem ini membayar'), false);
check('Melayu: dibayar dalam slip gaji tempoh tarikh kerja', malay.includes('dibayar dalam slip gaji tempoh yang mengandungi tarikh kerjanya'), true);
check('Melayu: tanpa caruman', malay.includes('tanpa KWSP, PERKESO, SIP atau LINDUNG'), true);
check('Melayu: lewat diluluskan perlu dibayar manual', malay.includes('tidak dimasukkan secara automatik'), true);
check('Inggeris: sepadan', [english['overtime.note.paidByPayroll']?.includes('Nothing in this system pays'), english['overtime.note.paidByPayroll']?.includes('not added automatically')], [false, true]);

console.log('\nLarian gaji sebenar (DB dev)');
const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;
const stamp = String(Date.now()).slice(-6);
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });
const person = await prisma.staff.create({ data: { employeeNo: `OT-${stamp}`, fullName: 'Ujian Lebih Masa', basicSalary: 3000 } });
let sequence = 0;
const overtime = (workDate: string, status: string, minutes: number, amount: number) => {
  sequence += 1;
  return prisma.overtimeRequest.create({
    data: {
      requestNo: `OT-${stamp}-${String(sequence)}`,
      staffId: person.id,
      workDate: dateOnlyFromKey(workDate),
      measuredMinutes: minutes,
      requestedMinutes: minutes,
      hourlyRate: 15,
      dayType: 'normal',
      amount,
      task: 'Ujian',
      reason: 'Ujian bayaran lebih masa',
      status,
    },
  });
};
let periodId: number | null = null;
try {
  await overtime('2026-11-10', 'approved', 90, 33.75);
  await overtime('2026-11-20', 'approved', 120, 45);
  await overtime('2026-11-21', 'pending', 60, 22.5);
  await overtime('2026-11-22', 'rejected', 60, 22.5);
  await overtime('2026-12-02', 'approved', 60, 22.5);
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `OT-${stamp}`,
      name: 'Ujian lebih masa Nov 2026',
      periodYear: 2026,
      periodMonth: 11,
      fromDate: dateOnlyFromKey('2026-11-01'),
      toDate: dateOnlyFromKey('2026-11-30'),
      paymentDate: dateOnlyFromKey('2026-11-30'),
      status: 'draft',
    },
  });
  periodId = period.id;
  await runPeriod({ ...period, range: parsePeriod('2026-11-01', '2026-11-30', timeZone) });
  const slip = await prisma.payslip.findFirstOrThrow({ where: { periodId: period.id, staffId: person.id }, include: { lines: true } });
  check('dua permohonan diluluskan dalam tempoh dibayar: RM78.75', Number(slip.overtimeAmount), 78.75);
  check('minit lebih masa: 210', slip.overtimeMinutes, 210);
  check(
    'baris pendapatan lebih masa',
    slip.lines.filter((line) => line.kind === 'earning' && line.source === 'overtime').map((line) => [line.label, Number(line.amount)]),
    [['Kerja lebih masa diluluskan (3.50 jam)', 78.75]],
  );
  check('gaji kasar termasuk lebih masa: 3078.75', Number(slip.gross), 3078.75);
  check(
    'KWSP, PERKESO, SIP, LINDUNG dikira atas RM3,000 sahaja',
    [Number(slip.epfEmployee), Number(slip.socsoEmployee), Number(slip.eisEmployee), Number(slip.lindungEmployee)],
    [330, 15, 6, 22.5],
  );

  // Approved, then a run is refused: overtime approved from here on waits for a manual payment.
  await prisma.payrollPeriod.update({ where: { id: period.id }, data: { status: 'approved' } });
  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    (request as unknown as { user: unknown }).user = {
      accountId: null,
      roleId: null,
      fullName: 'Penguji',
      permissions: { 'hr.payrollPeriods': ['view', 'approve'] },
    };
  });
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
  );
  await app.register(payrollRoutes);
  const rerun = await app.inject({ method: 'POST', url: `/api/payroll/periods/${String(period.id)}/process` });
  check('tempoh yang sudah diluluskan tidak boleh diproses semula', rerun.statusCode, 409);
  await app.close();
} finally {
  if (periodId !== null) {
    await prisma.payslip.deleteMany({ where: { periodId } });
    await prisma.payrollPeriod.delete({ where: { id: periodId } });
  }
  for (const loan of loans) {
    await prisma.staffLoan.update({ where: { id: loan.id }, data: { remainingBalance: loan.remainingBalance, paidInstalments: loan.paidInstalments, status: loan.status, closedOn: loan.closedOn } });
  }
  for (const advance of advances) {
    await prisma.staffAdvance.update({ where: { id: advance.id }, data: { remainingBalance: advance.remainingBalance, paidMonths: advance.paidMonths, status: advance.status, closedOn: advance.closedOn } });
  }
  await prisma.overtimeRequest.deleteMany({ where: { staffId: person.id } });
  await prisma.staff.delete({ where: { id: person.id } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
