/**
 * Manual attendance corrections, through the real routes against the real database.
 *
 * Creates one throwaway staff member with a work pattern borrowed from an existing one, and
 * removes them (and, by cascade, their punches and records) at the end.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-corrections.mts
 */
import Fastify from 'fastify';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { correctionRoutes } = await import('../apps/server/src/attendance/corrections.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');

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

const staff = await prisma.staff.create({
  data: {
    employeeNo: `TEST-CORR-${String(Date.now()).slice(-8)}`,
    fullName: 'Ujian Pembetulan',
    workPatternId: pattern.id,
  },
});

// A weekday a fortnight back: closed, and not inside any payroll period this test locks.
const day = new Date(Date.now() - 14 * 86_400_000);
while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day.setUTCDate(day.getUTCDate() - 1);
const date = day.toISOString().slice(0, 10);

let permissions: Record<string, string[]> = { 'attendance.records': ['view', 'edit'] };
const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = {
    accountId: null,
    fullName: 'Penguji',
    permissions,
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(correctionRoutes);

async function call(method: 'GET' | 'POST', url: string, payload?: unknown) {
  const response = await app.inject({ method, url, ...(payload ? { payload } : {}) });
  return { status: response.statusCode, body: response.json() as Record<string, any> };
}

try {
  console.log('Adding scans by hand');
  const empty = await call('GET', `/api/attendance/day?staffId=${staff.id}&date=${date}`);
  check('a day with nothing is readable', [empty.status, empty.body.punches.length], [200, 0]);

  const noReason = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date, punchDate: date, time: block.startTime, reason: '',
  });
  check('a correction without a reason is refused', noReason.status, 400);

  const added = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date, punchDate: date, time: block.startTime, reason: 'Terminal rosak pagi itu',
  });
  check('a check-in is added', [added.status, added.body.punches.length], [200, 1]);
  check('it is a manual punch that counts', [added.body.punches[0].source, added.body.punches[0].state], ['manual', 'counted']);
  check('it names who added it and why', [added.body.punches[0].by, added.body.punches[0].note], ['Penguji', 'Terminal rosak pagi itu']);
  check('the record is rebuilt and marked corrected', [added.body.record?.origin, added.body.record?.checkInAt !== null], ['adjusted', true]);
  check('one scan alone is an incomplete day', added.body.record?.status, 'incomplete');

  const twice = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date, punchDate: date, time: block.startTime, reason: 'Sekali lagi',
  });
  check('the same time twice is refused', twice.status, 409);

  const out = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date, punchDate: block.endsNextDay ? nextDay(date) : date, time: block.endTime, reason: 'Terlupa imbas keluar',
  });
  check('a check-out completes the day', [out.status, out.body.record?.status], [200, 'on_time']);
  check('late and early minutes are zero', [out.body.record?.lateMinutes, out.body.record?.earlyLeaveMinutes], [0, 0]);

  const future = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date: nextDay(new Date().toISOString().slice(0, 10)), punchDate: nextDay(new Date().toISOString().slice(0, 10)), time: '23:59', reason: 'Belum berlaku',
  });
  check('a scan in the future is refused', future.status, 400);

  console.log('Excluding and restoring');
  const outPunch = out.body.punches.at(-1);
  const excluded = await call('POST', `/api/attendance/punches/${outPunch.id}/exclusion`, {
    excluded: true, date, reason: 'Salah masuk',
  });
  check('excluding the check-out makes the day incomplete again', [excluded.status, excluded.body.record?.status], [200, 'incomplete']);
  check('the punch is kept, marked excluded', excluded.body.punches.at(-1).state, 'excluded');

  const again = await call('POST', `/api/attendance/punches/${outPunch.id}/exclusion`, {
    excluded: true, date, reason: 'Sekali lagi',
  });
  check('excluding it twice is refused', again.status, 409);

  const restored = await call('POST', `/api/attendance/punches/${outPunch.id}/exclusion`, {
    excluded: false, date, reason: 'Sebenarnya betul',
  });
  check('restoring it completes the day', [restored.status, restored.body.record?.status], [200, 'on_time']);

  console.log('A terminal scan');
  const terminal = await prisma.punch.create({
    data: { staffId: staff.id, punchAt: new Date(new Date(added.body.punches[0].punchAt).getTime() + 3_600_000), source: 'terminal', method: 'face' },
  });
  const dropped = await call('POST', `/api/attendance/punches/${terminal.id}/exclusion`, {
    excluded: true, date, reason: 'Kad orang lain',
  });
  const row = dropped.body.punches.find((punch: any) => punch.id === terminal.id);
  check('a terminal scan can be excluded with a reason', [dropped.status, row.state, row.note], [200, 'excluded', 'Kad orang lain']);
  const stored = await prisma.punch.findUnique({ where: { id: terminal.id } });
  check('it is still in the table', stored !== null && stored.suppressed, true);

  const duplicate = await prisma.punch.create({
    data: { staffId: staff.id, punchAt: new Date(terminal.punchAt.getTime() + 5_000), source: 'terminal', method: 'face', suppressed: true },
  });
  const notOurs = await call('POST', `/api/attendance/punches/${duplicate.id}/exclusion`, {
    excluded: false, date, reason: 'Cuba pulihkan',
  });
  check('a duplicate the dedup window dropped cannot be restored', notOurs.status, 409);

  console.log('Guards');
  permissions = { 'attendance.records': ['view'] };
  const viewer = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date, punchDate: date, time: '10:00', reason: 'Tanpa kebenaran',
  });
  check('view permission alone cannot correct', viewer.status, 403);
  permissions = { 'attendance.records': ['view', 'edit'] };

  const period = await prisma.payrollPeriod.create({
    data: {
      code: `TEST-${String(Date.now()).slice(-8)}`, name: 'Ujian kunci', periodYear: day.getUTCFullYear(), periodMonth: day.getUTCMonth() + 1,
      fromDate: new Date(`${date}T00:00:00Z`), toDate: new Date(`${date}T00:00:00Z`), paymentDate: new Date(`${date}T00:00:00Z`), status: 'approved',
    },
  });
  const locked = await call('POST', '/api/attendance/day/punches', {
    staffId: staff.id, date, punchDate: date, time: '10:00', reason: 'Selepas gaji diluluskan',
  });
  check('a day inside an approved payroll period is locked', [locked.status, locked.body.code], [409, 'payroll_locked']);
  await prisma.payrollPeriod.delete({ where: { id: period.id } });

  const trail = await prisma.auditLog.count({ where: { entityType: 'Punch', actorLabel: 'Penguji' } });
  check('every change is in the audit log', trail, 5);
} finally {
  await prisma.auditLog.deleteMany({ where: { entityType: 'Punch', actorLabel: 'Penguji' } });
  await prisma.attendanceException.deleteMany({ where: { staffId: staff.id } });
  await prisma.staff.delete({ where: { id: staff.id } });
  await app.close();
  await disconnectDb();
}

function nextDay(key: string): string {
  const value = new Date(`${key}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

console.log(failures === 0 ? '\nAll checks passed.' : `\n${String(failures)} check(s) failed.`);
process.exit(failures === 0 ? 0 : 1);
