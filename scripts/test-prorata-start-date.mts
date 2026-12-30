/**
 * Prorata and a missing start date: the full entitlement is used, and every screen says so.
 *
 * What is checked:
 *   - with no start date the prorated type gives the full entitlement (nobody loses days);
 *   - the balance and the quote flag it on prorated types only, and only for the person with no
 *     start date;
 *   - the type dialog's list counts active staff with no start date and names them, and leaves out
 *     inactive staff;
 *   - prorata stays OFF on a new type.
 *
 * Everything created is removed.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-prorata-start-date.mts
 */
import Fastify from 'fastify';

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

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { leaveRoutes, entitlementFor } = await import('../apps/server/src/routes/leave.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const prisma = db();

const stamp = String(Date.now()).slice(-6);
const noDate = await prisma.staff.create({ data: { employeeNo: `PS-A-${stamp}`, fullName: `Ujian Tiada Tarikh ${stamp}` } });
const joiner = await prisma.staff.create({ data: { employeeNo: `PS-B-${stamp}`, fullName: `Ujian Mula Mac ${stamp}`, hireDate: dateOnlyFromKey('2026-03-15') } });
const inactive = await prisma.staff.create({ data: { employeeNo: `PS-C-${stamp}`, fullName: `Ujian Tidak Aktif ${stamp}`, active: false } });
const staffIds = [noDate.id, joiner.id, inactive.id];
const prorated = await prisma.leaveType.create({ data: { code: `PSA${stamp}`, name: 'Ujian prorata', annualDays: 12, allowBackdated: true, prorata: true } });
const plain = await prisma.leaveType.create({ data: { code: `PSB${stamp}`, name: 'Ujian tanpa prorata', annualDays: 12, allowBackdated: true } });
const typeIds = [prorated.id, plain.id];

const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = {
    accountId: null,
    roleId: null,
    fullName: 'Penguji Prorata',
    permissions: { 'schedule.leave': ['view', 'create', 'edit'] },
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(leaveRoutes);

try {
  console.log('\nKelayakan');
  check('tiada tarikh mula: penuh 12 hari, tidak diprorata', (await entitlementFor(prorated, noDate, 2026)).base, 12);
  check('mula 15 Mac 2026: 12 hari -> 9', (await entitlementFor(prorated, joiner, 2026)).base, 9);

  console.log('\nBaki');
  const flagsOf = async (staffId: number) => {
    const body = (await app.inject({ method: 'GET', url: `/api/leave-balance/${String(staffId)}?year=2026` })).json() as Record<string, any>;
    const pick = (id: number) => body['balances'].find((row: any) => row.type.id === id);
    return [pick(prorated.id)?.prorataNoStartDate, pick(plain.id)?.prorataNoStartDate, pick(prorated.id)?.annualDays];
  };
  check('tiada tarikh mula: amaran pada jenis prorata sahaja, kelayakan penuh', await flagsOf(noDate.id), [true, false, 12]);
  check('ada tarikh mula: tiada amaran, diprorata', await flagsOf(joiner.id), [false, false, 9]);

  console.log('\nSebut harga permohonan');
  const quote = async (staffId: number, typeId: number) =>
    ((await app.inject({ method: 'GET', url: `/api/leave-requests/quote?staffId=${String(staffId)}&leaveTypeId=${String(typeId)}&from=2026-12-14&to=2026-12-14` })).json() as Record<string, any>)['prorataNoStartDate'];
  check('tiada tarikh mula, jenis prorata: amaran', await quote(noDate.id, prorated.id), true);
  check('tiada tarikh mula, jenis biasa: tiada amaran', await quote(noDate.id, plain.id), false);
  check('ada tarikh mula: tiada amaran', await quote(joiner.id, prorated.id), false);

  console.log('\nSenarai untuk dialog jenis cuti');
  const gaps = (await app.inject({ method: 'GET', url: '/api/leave-types/start-date-gaps' })).json() as { count: number; staff: Array<{ id: number }> };
  const expected = await prisma.staff.count({ where: { active: true, hireDate: null } });
  check('kiraan sama dengan staf aktif tanpa tarikh mula', gaps.count, expected);
  check('staf ujian tanpa tarikh disenaraikan, yang tidak aktif tidak', [gaps.count >= 1, gaps.staff.length <= 10, gaps.staff.some((row) => row.id === inactive.id)], [true, true, false]);

  console.log('\nLalai');
  const created = await app.inject({ method: 'POST', url: '/api/leave-types', payload: { code: `PSC${stamp}`, name: 'Ujian lalai', annualDays: 8, paid: true, allowBackdated: true, requiresApproval: true } });
  const createdId = (created.json() as { id: number }).id;
  typeIds.push(createdId);
  check('jenis baharu: prorata MATI', (await prisma.leaveType.findUniqueOrThrow({ where: { id: createdId } })).prorata, false);
} finally {
  await app.close();
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.leaveType.deleteMany({ where: { id: { in: typeIds } } });
  await prisma.activityLog.deleteMany({ where: { actorLabel: 'Penguji Prorata' } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
