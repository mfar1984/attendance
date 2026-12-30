/**
 * LINDUNG 24 Jam: the warning before a phase ends, and the affected list by name.
 *
 * What is checked:
 *   - the warning starts 183 days before the last rate's phase ends, counts down to the day, turns
 *     into "ended" after it, and goes away once the next phase's rate is entered;
 *   - a phase end before its own rate's month, or not a date, is refused;
 *   - migration 009 only adds a column, and fills it only on the phase 1 row while it is empty;
 *   - the dev database carries 31 May 2028 on the phase 1 row;
 *   - an approved period whose payslip has no LINDUNG lists that person by name, payslip number and
 *     amount — and the payslip itself is left exactly as it was;
 *   - the settings and period list payloads carry the warning when the end is near.
 *
 * Everything created is removed; the rate row and loan/advance balances are put back.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-lindung-phase.mts
 */
import { readFileSync } from 'node:fs';

import Fastify from 'fastify';

const { lindungPhaseNotice, checkLindungRate, LINDUNG_PHASE_WARN_DAYS } = await import('../apps/server/src/hr/payroll.js');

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

console.log('\nAmaran fasa tamat');
const phase1 = { effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000, phaseEndsOn: '2028-05-31' };
const state = (today: string, schedule = [phase1]) => {
  const notice = lindungPhaseNotice(schedule, today);
  return notice === null ? null : [notice.state, notice.daysLeft];
};
check('tempoh amaran: 183 hari', LINDUNG_PHASE_WARN_DAYS, 183);
check('hari ini (30 Dis 2026): tiada amaran', state('2026-12-30'), null);
check('184 hari sebelum: tiada amaran', state('2027-11-29'), null);
check('183 hari sebelum: amaran bermula', state('2027-11-30'), ['soon', 183]);
check('182 hari sebelum', state('2027-12-01'), ['soon', 182]);
check('hari terakhir fasa: 0 hari lagi', state('2028-05-31'), ['soon', 0]);
check('sehari selepas: tamat', state('2028-06-01'), ['ended', -1]);
check('kadar fasa 2 dimasukkan: amaran hilang', state('2028-05-01', [phase1, { effectiveFrom: '2028-06-01', employeeRate: 1, wageCeiling: 6000, phaseEndsOn: null }]), null);
check('kadar tanpa tarikh tamat: tiada amaran', state('2028-06-01', [{ ...phase1, phaseEndsOn: null }]), null);
check('tiada kadar: tiada amaran', lindungPhaseNotice([], '2028-06-01'), null);
const notice = lindungPhaseNotice([phase1], '2028-03-01');
check('amaran membawa tarikh, kadar dan bulan mula', [notice?.endsOn, notice?.employeeRate, notice?.rateFrom], ['2028-05-31', 0.75, '2026-06']);

console.log('\nSemakan tarikh tamat fasa');
const base = { effectiveFrom: '2026-06', employeeRate: 0.75, wageCeiling: 6000 };
check('sah', checkLindungRate({ ...base, phaseEndsOn: '2028-05-31' }), {});
check('kosong dibenarkan', checkLindungRate({ ...base, phaseEndsOn: '' }), {});
check('bukan tarikh ditolak', checkLindungRate({ ...base, phaseEndsOn: '2028-13-01' }).phaseEndsOn, 'pay.lindung.fault.phaseEnd');
check('sebelum bulan kadar bermula ditolak', checkLindungRate({ ...base, phaseEndsOn: '2026-05-31' }).phaseEndsOn, 'pay.lindung.fault.phaseEndBefore');
check('dalam bulan kadar bermula dibenarkan', checkLindungRate({ ...base, phaseEndsOn: '2026-06-30' }), {});

console.log('\nMigrasi 009');
const migration = readFileSync('apps/server/prisma/migrations/009-lindung-phase-end.sql', 'utf8').replace(/--.*$/gm, '');
check('tiada DROP, DELETE, TRUNCATE, MODIFY atau RENAME', /\bDROP\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bMODIFY\b|\bRENAME\b/i.test(migration), false);
check('satu lajur ditambah, dilindungi information_schema', [(migration.match(/ADD COLUMN/g) ?? []).length, (migration.match(/information_schema\.COLUMNS/g) ?? []).length], [1, 1]);
const updates = migration.match(/UPDATE[\s\S]*?;/g) ?? [];
check('satu-satunya UPDATE mengisi lajur baharu yang masih kosong pada baris Fasa 1', updates.length === 1 && /SET\s+`phaseEndsOn`/.test(updates[0]!) && /`phaseEndsOn`\s+IS NULL/.test(updates[0]!) && /`effectiveFrom`\s*=\s*'2026-06-01'/.test(updates[0]!), true);

console.log('\nDB dev dan laluan');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const { lindungAffectedPeriods } = await import('../apps/server/src/hr/lindung.js');
const { parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { dateOnlyFromKey, dateOnlyKey, zonedDateOnly } = await import('../apps/server/src/time.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;
const stamp = String(Date.now()).slice(-6);
const phaseRow = await prisma.payrollLindungRate.findUniqueOrThrow({ where: { effectiveFrom: dateOnlyFromKey('2026-06-01') } });
check('baris Fasa 1 membawa 31 Mei 2028', phaseRow.phaseEndsOn === null ? null : dateOnlyKey(phaseRow.phaseEndsOn), '2028-05-31');
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });
const person = await prisma.staff.create({ data: { employeeNo: `LP-${stamp}`, fullName: 'Ujian Fasa Lindung', basicSalary: 3000 } });
let periodId: number | null = null;
const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = {
    accountId: null,
    roleId: null,
    fullName: 'Penguji',
    permissions: { 'hr.payrollSettings': ['view', 'edit'], 'hr.payrollPeriods': ['view'] },
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(payrollRoutes);
try {
  // An approved June 2026 payslip that went out without LINDUNG.
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `LP-${stamp}`,
      name: 'Ujian fasa LINDUNG Jun 2026',
      periodYear: 2026,
      periodMonth: 6,
      fromDate: dateOnlyFromKey('2026-06-01'),
      toDate: dateOnlyFromKey('2026-06-30'),
      paymentDate: dateOnlyFromKey('2026-06-30'),
      status: 'draft',
    },
  });
  periodId = period.id;
  await runPeriod({ ...period, range: parsePeriod('2026-06-01', '2026-06-30', timeZone) });
  const slip = await prisma.payslip.findFirstOrThrow({ where: { periodId: period.id, staffId: person.id } });
  await prisma.payslip.update({ where: { id: slip.id }, data: { lindungEmployee: 0 } });
  await prisma.payrollPeriod.update({ where: { id: period.id }, data: { status: 'approved' } });
  const before = await prisma.payslip.findUniqueOrThrow({ where: { id: slip.id } });

  const listed = (await lindungAffectedPeriods()).find((row) => row.id === period.id);
  check('tempoh disenaraikan', listed?.code, `LP-${stamp}`);
  const line = listed?.staff.find((entry) => entry.staffId === person.id);
  check('nama, no. staf, no. slip, gaji dan amaun', line, {
    staffId: person.id,
    employeeNo: `LP-${stamp}`,
    fullName: 'Ujian Fasa Lindung',
    payslipNo: slip.payslipNo,
    contributoryWages: 3000,
    amount: 22.5,
  });
  check('slip yang diluluskan tidak berubah', await prisma.payslip.findUniqueOrThrow({ where: { id: slip.id } }).then((row) => [String(row.lindungEmployee), String(row.netPay), row.updatedAt.getTime()]), [String(before.lindungEmployee), String(before.netPay), before.updatedAt.getTime()]);

  const payload = (await app.inject({ method: 'GET', url: '/api/payroll/lindung' })).json() as Record<string, any>;
  check('tetapan: tarikh tamat fasa dipaparkan', payload['rates'].find((row: any) => row.effectiveFrom === '2026-06')?.phaseEndsOn, '2028-05-31');
  check('tetapan: tiada amaran hari ini', payload['phase'], null);
  check('tetapan: baris staf dalam senarai terjejas', payload['affected'].find((row: any) => row.id === period.id)?.staff.some((entry: any) => entry.fullName === 'Ujian Fasa Lindung'), true);

  // The end brought within the warning: both screens say so.
  const today = zonedDateOnly(new Date(), timeZone);
  const soon = dateOnlyKey(new Date(today.getTime() + 30 * 86_400_000));
  const patched = await app.inject({
    method: 'PATCH',
    url: `/api/payroll/lindung/rates/${String(phaseRow.id)}`,
    payload: { effectiveFrom: '2026-06', employeeRate: 0.75, wageCeiling: 6000, phaseEndsOn: soon, note: phaseRow.note ?? '' },
  });
  check('tarikh tamat fasa boleh diubah', patched.statusCode, 200);
  const near = (await app.inject({ method: 'GET', url: '/api/payroll/lindung' })).json() as Record<string, any>;
  check('tetapan: amaran 30 hari lagi', [near['phase']?.state, near['phase']?.daysLeft, near['phase']?.endsOn], ['soon', 30, soon]);
  const periods = (await app.inject({ method: 'GET', url: '/api/payroll/periods' })).json() as Record<string, any>;
  check('senarai tempoh gaji: amaran sama', [periods['lindungPhase']?.state, periods['lindungPhase']?.daysLeft], ['soon', 30]);
  const refused = await app.inject({
    method: 'PATCH',
    url: `/api/payroll/lindung/rates/${String(phaseRow.id)}`,
    payload: { effectiveFrom: '2026-06', employeeRate: 0.75, wageCeiling: 6000, phaseEndsOn: '2026-05-01' },
  });
  check('tarikh tamat sebelum kadar bermula ditolak', refused.statusCode, 409);
} finally {
  await prisma.payrollLindungRate.update({
    where: { id: phaseRow.id },
    data: { effectiveFrom: phaseRow.effectiveFrom, employeeRate: phaseRow.employeeRate, wageCeiling: phaseRow.wageCeiling, phaseEndsOn: phaseRow.phaseEndsOn, note: phaseRow.note, updatedBy: phaseRow.updatedBy },
  });
  await app.close();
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
  await prisma.staff.delete({ where: { id: person.id } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
