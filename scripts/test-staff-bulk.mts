/**
 * Agent 2 (6): bulk staff updates with preview, confirmation and an audit entry per person.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-staff-bulk.mts
 *
 * Selection and options, the preview (before/after with names, refusals, unchanged people), the
 * confirmation (hash from the preview, written reason, stale preview refused, all or nothing), one
 * audit entry per person changed, the reporting-line loop check, the field that needs a second
 * grant, fields that may not be changed at all, permissions and cross-access. Everything created
 * is removed.
 */
import Fastify from 'fastify';

let failures = 0;
let passes = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes += 1;
  else failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}
function section(title: string): void {
  console.log(`\n${title}`);
}

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { staffBulkRoutes } = await import('../apps/server/src/routes/staff-bulk.js');
const { findScreen, validatePermissions } = await import('../apps/server/src/auth/permissions.js');
const prisma = db();

section('Skrin kebenaran');
check('staff.bulkUpdate wujud dengan view dan edit sahaja', findScreen('staff.bulkUpdate')?.actions, ['view', 'edit']);
let valid = true;
try {
  validatePermissions({ 'staff.bulkUpdate': ['view', 'edit'] });
} catch {
  valid = false;
}
check('peranan dengan view+edit sah', valid, true);

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const roleDefs = {
  bulk: { 'staff.bulkUpdate': ['view', 'edit'] },
  bulkRoster: { 'staff.bulkUpdate': ['view', 'edit'], 'schedule.roster': ['view', 'edit'] },
  viewer: { 'staff.bulkUpdate': ['view'] },
  directory: { 'staff.directory': ['view', 'edit'] },
  staff1: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], departments: [] as number[], locations: [] as number[], patterns: [] as number[] };

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A2 pukal ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({ data: { employeeNo: `A2B-${who}-${stamp}`, fullName: `Ujian Pukal Akaun ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a2b-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }
  const X = await prisma.department.create({ data: { name: `Ujian Pukal X ${stamp}` } });
  const Y = await prisma.department.create({ data: { name: `Ujian Pukal Y ${stamp}` } });
  created.departments.push(X.id, Y.id);
  const L = await prisma.location.create({ data: { name: `Ujian Pukal Lokasi ${stamp}` } });
  created.locations.push(L.id);
  const P1 = await prisma.workPattern.create({ data: { name: `Ujian Pukal Pola ${stamp}`, timeBlocks: { create: [{ blockOrder: 1, startTime: '08:00', endTime: '17:00' }] } } });
  const P2 = await prisma.workPattern.create({ data: { name: `Ujian Pukal Pola Lama ${stamp}`, active: false } });
  created.patterns.push(P1.id, P2.id);
  const person = async (tag: string, extra: Record<string, unknown> = {}) => {
    const row = await prisma.staff.create({ data: { employeeNo: `A2B-${tag}-${stamp}`, fullName: `Ujian Pukal ${tag} ${stamp}`, departmentId: X.id, ...extra } });
    created.staff.push(row.id);
    return row;
  };
  const s1 = await person('S1', { basicSalary: 3210.5 });
  const s2 = await person('S2');
  const s3 = await person('S3');
  const s4 = await person('S4');
  const M = await person('M', { departmentId: Y.id, reportsToId: s2.id });

  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const who = request.headers['x-as'] as Who | undefined;
    if (who === undefined) return;
    const u = users[who];
    (request as unknown as { user: unknown }).user = {
      accountId: u.accountId,
      staffId: u.staffId,
      employeeNo: u.employeeNo,
      fullName: u.fullName,
      email: 'x@ujian.invalid',
      accountType: 'admin',
      roleName: 'ujian',
      roleId: u.roleId,
      permissions: roleDefs[who],
      locale: null,
    };
  });
  app.setErrorHandler((error, _request, reply) => {
    const status = (error as { statusCode?: number }).statusCode;
    if (!(error instanceof HttpError) && status !== undefined && status < 500) return reply.status(status).send({ error: String(error) });
    return sendError(reply, error);
  });
  await app.register(staffBulkRoutes);
  await app.ready();
  type Reply = { status: number; body: Record<string, any>; raw: string };
  const call = async (who: Who | null, method: 'GET' | 'POST', url: string, payload?: unknown): Promise<Reply> => {
    const response = await app.inject({
      method,
      url,
      headers: who === null ? {} : { 'x-as': who },
      ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
    });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body, raw: response.body };
  };

  section('Pilihan staf');
  check('tanpa sesi: 401', (await call(null, 'GET', `/api/staf/pukal/calon?q=${stamp}`)).status, 401);
  check('staf biasa: 403', (await call('staff1', 'GET', `/api/staf/pukal/calon?q=${stamp}`)).status, 403);
  check('editor direktori tanpa skrin pukal: 403', (await call('directory', 'GET', `/api/staf/pukal/calon?q=${stamp}`)).status, 403);
  const listed = await call('viewer', 'GET', `/api/staf/pukal/calon?q=${stamp}&departmentId=${X.id}`);
  check('tapis jabatan X: S1–S4', [listed.status, (listed.body.rows as Array<{ id: number }>).map((row) => row.id).sort((a, b) => a - b)], [200, [s1.id, s2.id, s3.id, s4.id]]);
  check('tiada gaji atau emel dalam senarai', [listed.raw.includes('basicSalary'), listed.raw.includes('3210'), listed.raw.includes('@')], [false, false, false]);
  const options = await call('viewer', 'GET', '/api/staf/pukal/pilihan');
  check('pilihan: pola tidak aktif tidak disenaraikan, pemerhati tidak boleh ubah', [(options.body.workPatterns as Array<{ id: number }>).some((row) => row.id === P2.id), options.body.mayEdit], [false, false]);

  section('Pratonton');
  const ids = [s1.id, s2.id, s3.id];
  const toY = { staffIds: ids, changes: { departmentId: Y.id } };
  check('pemerhati: pratonton 403', (await call('viewer', 'POST', '/api/staf/pukal/pratonton', toY)).status, 403);
  check('staf tidak wujud: 404', (await call('bulk', 'POST', '/api/staf/pukal/pratonton', { ...toY, staffIds: [...ids, 999999999] })).status, 404);
  check('tiada medan: 409', (await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: ids, changes: {} })).status, 409);
  check('gaji tidak boleh diubah secara pukal: 400', (await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: ids, changes: { basicSalary: 1 } })).status, 400);
  check('baki cuti tidak boleh diubah secara pukal: 400', (await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: ids, changes: { leaveBalance: 1 } })).status, 400);
  check('lebih 500 staf: 400', (await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: Array.from({ length: 501 }, (_, index) => index + 1), changes: { departmentId: Y.id } })).status, 400);
  const preview = await call('bulk', 'POST', '/api/staf/pukal/pratonton', toY);
  check('3 orang berubah, sebelum X selepas Y', [
    preview.status,
    (preview.body.rows as Array<{ id: number; changed: string[]; beforeNames: Record<string, string>; afterNames: Record<string, string> }>).map((row) => [row.id, row.changed, row.beforeNames.departmentId, row.afterNames.departmentId]),
  ], [200, [s1, s2, s3].sort((a, b) => a.fullName.localeCompare(b.fullName)).map((row) => [row.id, ['departmentId'], X.name, Y.name])]);
  check('tiada penolakan; tiada yang tidak berubah', [preview.body.refusals, preview.body.unchanged], [[], 0]);
  check('pratonton tidak mengubah apa-apa', (await prisma.staff.findUnique({ where: { id: s1.id } }))?.departmentId, X.id);

  section('Pengesahan');
  const apply = { ...toY, hash: preview.body.hash, confirm: true, reason: 'Penstrukturan jabatan' };
  check('tanpa pengesahan: 400', (await call('bulk', 'POST', '/api/staf/pukal/terap', { ...apply, confirm: false })).status, 400);
  check('tanpa sebab: 400', (await call('bulk', 'POST', '/api/staf/pukal/terap', { ...apply, reason: '' })).status, 400);
  check('pemerhati: 403', (await call('viewer', 'POST', '/api/staf/pukal/terap', apply)).status, 403);
  await prisma.staff.update({ where: { id: s3.id }, data: { locationId: L.id } });
  check('data berubah selepas pratonton: 409', (await call('bulk', 'POST', '/api/staf/pukal/terap', apply)).body.code, 'preview_stale');
  check('tiada siapa diubah bila ditolak', (await prisma.staff.count({ where: { id: { in: ids }, departmentId: Y.id } })), 0);
  const fresh = await call('bulk', 'POST', '/api/staf/pukal/pratonton', toY);
  const applied = await call('bulk', 'POST', '/api/staf/pukal/terap', { ...apply, hash: fresh.body.hash });
  check('3 dikemas kini', [applied.status, applied.body.updated, applied.body.unchanged], [200, 3, 0]);
  check('S1–S3 kini di Y, S4 kekal X', [
    await prisma.staff.count({ where: { id: { in: ids }, departmentId: Y.id } }),
    (await prisma.staff.findUnique({ where: { id: s4.id } }))?.departmentId,
  ], [3, X.id]);
  check('gaji S1 tidak berubah', String((await prisma.staff.findUnique({ where: { id: s1.id } }))?.basicSalary), '3210.5');
  const audits = await prisma.auditLog.findMany({ where: { entityType: 'Staff', accountId: users.bulk.accountId, createdAt: { gte: startedAt } }, orderBy: { entityId: 'asc' } });
  check('satu jejak audit setiap staf, sebelum/selepas dan sebab', audits.map((row) => { const change = (row.changes as Record<string, { before: unknown; after: unknown }>).departmentId; return [Number(row.entityId), change?.before, change?.after, row.reason]; }).sort((a, b) => Number(a[0]) - Number(b[0])), ids.map((id) => [id, X.id, Y.id, 'Penstrukturan jabatan']));
  const batch = await prisma.staffBulkBatch.findUnique({ where: { id: Number(applied.body.batchId) } });
  check('kelompok direkod', [batch?.fields, batch?.staffCount, batch?.reason], ['departmentId', 3, 'Penstrukturan jabatan']);
  const again = await call('bulk', 'POST', '/api/staf/pukal/pratonton', toY);
  check('ulang perubahan sama: tiada baris, 3 tidak berubah', [again.body.rows.length, again.body.unchanged], [0, 3]);
  const againApplied = await call('bulk', 'POST', '/api/staf/pukal/terap', { ...apply, hash: again.body.hash });
  check('terap tanpa perubahan: tiada audit baharu', [againApplied.body.updated, await prisma.auditLog.count({ where: { entityType: 'Staff', accountId: users.bulk.accountId, createdAt: { gte: startedAt } } })], [0, 3]);

  section('Dua medan sekali, dan mengosongkan');
  const two = await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: [s4.id], changes: { departmentId: null, locationId: L.id } });
  check('S4: jabatan dikosongkan, lokasi ditetapkan', (two.body.rows as Array<{ changed: string[]; afterNames: Record<string, string | null> }>).map((row) => [row.changed, row.afterNames]), [[['departmentId', 'locationId'], { departmentId: null, locationId: L.name }]]);

  section('Pola kerja: perlu hak jadual bertugas');
  const toPattern = { staffIds: [s4.id], changes: { workPatternId: P1.id } };
  check('tanpa hak jadual: 403', (await call('bulk', 'POST', '/api/staf/pukal/pratonton', toPattern)).status, 403);
  check('dengan hak jadual: dibenarkan', (await call('bulkRoster', 'POST', '/api/staf/pukal/pratonton', toPattern)).body.rows.length, 1);
  const inactive = await call('bulkRoster', 'POST', '/api/staf/pukal/pratonton', { staffIds: [s4.id], changes: { workPatternId: P2.id } });
  check('pola tidak aktif: ditolak dalam pratonton', inactive.body.refusals.map((row: { field: string }) => row.field), ['workPatternId']);
  check('dan tidak boleh diterap', (await call('bulkRoster', 'POST', '/api/staf/pukal/terap', { staffIds: [s4.id], changes: { workPatternId: P2.id }, hash: inactive.body.hash, confirm: true, reason: 'cuba' })).body.code, 'bulk_refused');
  check('pola tidak boleh dikosongkan', (await call('bulkRoster', 'POST', '/api/staf/pukal/pratonton', { staffIds: [s4.id], changes: { workPatternId: null } })).body.refusals.length, 1);

  section('Garis lapor: tiada kitaran');
  const loop = await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: [s1.id, s2.id], changes: { reportsToId: M.id } });
  check('M melapor kepada S2: S2 → M ditolak (kitaran), S1 → M dibenarkan', loop.body.refusals.map((row: { staffId: number }) => row.staffId), [s2.id]);
  const self = await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: [s1.id, s3.id], changes: { reportsToId: s1.id } });
  check('S1 kepada dirinya sendiri ditolak', self.body.refusals.map((row: { staffId: number }) => row.staffId), [s1.id]);
  const fine = await call('bulk', 'POST', '/api/staf/pukal/pratonton', { staffIds: [s1.id, s3.id], changes: { reportsToId: M.id } });
  const fineApplied = await call('bulk', 'POST', '/api/staf/pukal/terap', { staffIds: [s1.id, s3.id], changes: { reportsToId: M.id }, hash: fine.body.hash, confirm: true, reason: 'Ketua baharu' });
  check('S1 dan S3 melapor kepada M', [fineApplied.body.updated, await prisma.staff.count({ where: { id: { in: [s1.id, s3.id] }, reportsToId: M.id } })], [2, 2]);
  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.staffBulkBatch.deleteMany({ where: { accountId: { in: accountIds } } });
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.updateMany({ where: { id: { in: staffIds } }, data: { reportsToId: null } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.department.deleteMany({ where: { id: { in: created.departments } } });
  await prisma.location.deleteMany({ where: { id: { in: created.locations } } });
  await prisma.workPattern.deleteMany({ where: { id: { in: created.patterns } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  check(
    'kebersihan: tiada staf, jabatan, lokasi, pola atau kelompok ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: staffIds } } }),
      await prisma.department.count({ where: { id: { in: created.departments } } }),
      await prisma.location.count({ where: { id: { in: created.locations } } }),
      await prisma.workPattern.count({ where: { id: { in: created.patterns } } }),
      await prisma.staffBulkBatch.count({ where: { accountId: { in: accountIds } } }),
    ],
    [0, 0, 0, 0, 0],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
