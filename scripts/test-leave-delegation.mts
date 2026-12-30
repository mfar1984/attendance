/**
 * Agent 2 (5): delegate approvers for leave.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-leave-delegation.mts
 *
 * A test chain replaces the leave chain for the length of the run (the real rungs are parked at
 * high levels, inactive, and put back exactly as they were):
 *
 *   rung 1  account A      rung 2  account C      rung 3  account B
 *
 * A names B as delegate. B then signs rung 1 for A, C signs rung 2, and B may not sign rung 3 on
 * their own account having already signed as A's delegate. B may not decide A's own request on A's
 * behalf. The refusals that stop a delegation becoming a chain, the permissions, the cross-access
 * and the trail are checked as well. Everything created is removed.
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

const { delegationRefusal } = await import('../apps/server/src/hr/shift-leave/delegation.js');

section('Peraturan delegasi (tulen)');
check('diri sendiri', delegationRefusal({ delegatorAccountId: 1, delegateAccountId: 1, existing: [] }), 'self');
check('A sudah ada pengganti', delegationRefusal({ delegatorAccountId: 1, delegateAccountId: 2, existing: [{ delegatorAccountId: 1, delegateAccountId: 3 }] }), 'delegatorBusy');
check('B sendiri sedang menyerahkan', delegationRefusal({ delegatorAccountId: 1, delegateAccountId: 2, existing: [{ delegatorAccountId: 2, delegateAccountId: 3 }] }), 'delegateAway');
check('A sedang mengganti orang lain (rantai)', delegationRefusal({ delegatorAccountId: 1, delegateAccountId: 2, existing: [{ delegatorAccountId: 4, delegateAccountId: 1 }] }), 'delegatorActing');
check('B mengganti orang lain juga: dibenarkan', delegationRefusal({ delegatorAccountId: 1, delegateAccountId: 2, existing: [{ delegatorAccountId: 4, delegateAccountId: 2 }] }), null);

// ---------------------------------------------------------------------------
section('Laluan dan aliran kelulusan (DB ujian)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { addDateOnlyDays, dateOnlyKey, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { leaveRoutes } = await import('../apps/server/src/routes/leave.js');
const { leaveDelegationRoutes } = await import('../apps/server/src/routes/leave-delegation.js');
const prisma = db();
const zone = loadEnv().ORG_TIMEZONE;
const today = zonedDateOnly(new Date(), zone);
const key = (offset: number) => dateOnlyKey(addDateOnlyDays(today, offset));

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const approver = { 'schedule.leave': ['view', 'approve'] };
const roleDefs = {
  A: approver,
  B: approver,
  C: approver,
  D: approver,
  V: { 'schedule.leave': ['view'] },
  S: {},
  Z: { 'schedule.leave': ['view', 'approve', 'configure'] },
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], rungs: [] as number[], types: [] as number[] };
const parked = await prisma.hrApprovalLevel.findMany({ where: { module: 'leave' } });

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A2 ganti ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({ data: { employeeNo: `A2G-${who}-${stamp}`, fullName: `Ujian Ganti ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a2g-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }

  // Park the real chain out of the way, then lay the test chain.
  for (const rung of parked) {
    await prisma.hrApprovalLevel.update({ where: { id: rung.id }, data: { level: rung.level + 1000, active: false } });
  }
  for (const [level, who] of [[1, 'A'], [2, 'C'], [3, 'B']] as const) {
    const rung = await prisma.hrApprovalLevel.create({ data: { module: 'leave', level, approverAccountId: users[who].accountId, active: true } });
    created.rungs.push(rung.id);
  }

  const type = await prisma.leaveType.create({ data: { code: `A2G${stamp}`, name: `Ujian Ganti ${stamp}`, annualDays: 30 } });
  created.types.push(type.id);
  const file = (who: Who, offset: number) =>
    prisma.leaveRequest.create({
      data: {
        staffId: users[who].staffId,
        leaveTypeId: type.id,
        fromDate: addDateOnlyDays(today, offset),
        toDate: addDateOnlyDays(today, offset),
        days: 1,
        reason: 'ujian',
      },
    });
  const R1 = await file('S', 40);
  const R2 = await file('A', 41);
  const R3 = await file('S', 42);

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
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError
      ? sendError(reply, error)
      : reply.status((error as { statusCode?: number }).statusCode ?? 500).send({ error: String(error) }),
  );
  await app.register(leaveRoutes);
  await app.register(leaveDelegationRoutes);
  await app.ready();
  type Reply = { status: number; body: Record<string, any> };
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
    return { status: response.statusCode, body };
  };
  const decide = (who: Who, id: number) => call(who, 'POST', `/api/leave-requests/${id}/decide`, { decision: 'approved', note: '' });

  section('  Sebelum delegasi');
  check('B tidak boleh memutuskan aras 1 (milik A)', (await decide('B', R1.id)).status, 403);

  section('  Mencipta delegasi');
  const base = { delegateAccountId: users.B.accountId, fromDate: key(0), toDate: key(5), reason: 'Bercuti tahunan' };
  check('tanpa sesi: 401', (await call(null, 'POST', '/api/cuti/ganti', base)).status, 401);
  check('staf biasa: 403', (await call('S', 'POST', '/api/cuti/ganti', base)).status, 403);
  check('pemerhati cuti (tiada hak lulus): 403', (await call('V', 'POST', '/api/cuti/ganti', base)).status, 403);
  check('diri sendiri ditolak', (await call('A', 'POST', '/api/cuti/ganti', { ...base, delegateAccountId: users.A.accountId })).body.code, 'delegation_self');
  check('pengganti tanpa hak lulus ditolak', (await call('A', 'POST', '/api/cuti/ganti', { ...base, delegateAccountId: users.V.accountId })).body.code, 'delegate_not_approver');
  check('tarikh mula semalam ditolak', (await call('A', 'POST', '/api/cuti/ganti', { ...base, fromDate: key(-1) })).status, 409);
  check('tarikh tamat sebelum mula ditolak', (await call('A', 'POST', '/api/cuti/ganti', { ...base, toDate: key(-2), fromDate: key(0) })).status, 409);
  check('B menamakan pengganti bagi A (bukan dirinya, tiada configure): 403', (await call('B', 'POST', '/api/cuti/ganti', { ...base, delegatorAccountId: users.A.accountId, delegateAccountId: users.D.accountId })).status, 403);
  check('akaun tidak wujud: 404', (await call('A', 'POST', '/api/cuti/ganti', { ...base, delegateAccountId: 999999999 })).status, 404);
  const made = await call('A', 'POST', '/api/cuti/ganti', base);
  check('A menamakan B', made.status, 200);
  const delegationId = Number(made.body.id);
  check('A menamakan D bagi tarikh bertindih: ditolak', (await call('A', 'POST', '/api/cuti/ganti', { ...base, delegateAccountId: users.D.accountId, fromDate: key(3), toDate: key(9) })).body.code, 'delegation_delegatorBusy');
  check('B menyerahkan kepada D semasa mengganti A: ditolak (rantai)', (await call('B', 'POST', '/api/cuti/ganti', { ...base, delegateAccountId: users.D.accountId })).body.code, 'delegation_delegatorActing');
  check('C menamakan A yang sedang menyerahkan: ditolak', (await call('C', 'POST', '/api/cuti/ganti', { ...base, delegateAccountId: users.A.accountId })).body.code, 'delegation_delegateAway');
  check('jejak audit delegasi', await prisma.auditLog.count({ where: { entityType: 'ApprovalDelegation', entityId: String(delegationId), action: 'create' } }), 1);

  section('  Senarai dan calon');
  const listA = await call('A', 'GET', '/api/cuti/ganti');
  check('A melihat delegasinya, sedang berkuat kuasa', [listA.status, (listA.body.rows as Array<{ id: number; inForce: boolean }>).filter((row) => row.id === delegationId).map((row) => row.inForce)], [200, [true]]);
  const listD = await call('D', 'GET', '/api/cuti/ganti');
  check('D tidak melihat delegasi orang lain', (listD.body.rows as Array<{ id: number }>).some((row) => row.id === delegationId), false);
  const listZ = await call('Z', 'GET', '/api/cuti/ganti');
  check('pentadbir tetapan cuti melihat semua', (listZ.body.rows as Array<{ id: number }>).some((row) => row.id === delegationId), true);
  check('staf biasa: senarai 403', (await call('S', 'GET', '/api/cuti/ganti')).status, 403);
  const candidates = (await call('A', 'GET', `/api/cuti/ganti/calon?q=${stamp}`)).body as unknown as Array<{ accountId: number }>;
  const candidateIds = candidates.map((row) => row.accountId);
  check('calon: B dan D ada; A sendiri, V dan S tiada', [candidateIds.includes(users.B.accountId), candidateIds.includes(users.D.accountId), candidateIds.includes(users.A.accountId), candidateIds.includes(users.V.accountId), candidateIds.includes(users.S.accountId)], [true, true, false, false, false]);
  check('calon tidak mendedahkan emel', JSON.stringify(candidates).includes('@ujian.invalid'), false);
  check('pemerhati: calon 403', (await call('V', 'GET', '/api/cuti/ganti/calon')).status, 403);

  section('  Membuat keputusan sebagai pengganti');
  const b1 = await decide('B', R1.id);
  check('B meluluskan aras 1 bagi pihak A', [b1.status, b1.body.status ?? null], [200, 'pending']);
  const trail1 = await prisma.hrApprovalRecord.findFirst({ where: { module: 'leave', applicationId: R1.id, level: 1 } });
  check(
    'jejak: oleh B, bagi pihak A, delegasi direkod',
    [trail1?.actorAccountId, trail1?.onBehalfOfAccountId, trail1?.delegationId, trail1?.actorLabel],
    [users.B.accountId, users.A.accountId, delegationId, `${users.B.fullName} (bagi pihak ${users.A.fullName})`],
  );
  const audit1 = await prisma.auditLog.findFirst({ where: { entityType: 'LeaveRequest', entityId: String(R1.id), accountId: users.B.accountId } });
  check('audit keputusan menyebut bagi pihak A', (audit1?.changes as Record<string, { after: unknown }> | null)?.onBehalfOf?.after, users.A.fullName);
  check('B tidak boleh aras 2 (milik C)', (await decide('B', R1.id)).status, 403);
  check('C meluluskan aras 2 seperti biasa', (await decide('C', R1.id)).status, 200);
  const b3 = await decide('B', R1.id);
  check('B tidak boleh aras 3 sendiri setelah menandatangani bagi pihak A', [b3.status, String(b3.body.error ?? b3.body.message ?? '').includes('pelulus ganti')], [403, true]);
  check('pentadbir (configure) melangkau seperti biasa', (await decide('Z', R1.id)).status, 200);
  check('R1 diluluskan sepenuhnya', (await prisma.leaveRequest.findUnique({ where: { id: R1.id } }))?.status, 'approved');

  check('B tidak boleh memutuskan permohonan A sendiri bagi pihak A', (await decide('B', R2.id)).status, 403);
  check('A tidak boleh memutuskan permohonannya sendiri', (await decide('A', R2.id)).status, 403);
  check('tiada jejak ditulis bagi R2', await prisma.hrApprovalRecord.count({ where: { module: 'leave', applicationId: R2.id } }), 0);

  section('  Membatalkan');
  check('pemerhati: delegasi orang lain 404', (await call('V', 'POST', `/api/cuti/ganti/${delegationId}/batal`, {})).status, 404);
  check('D (pelulus lain): 404', (await call('D', 'POST', `/api/cuti/ganti/${delegationId}/batal`, {})).status, 404);
  check('staf biasa: 403', (await call('S', 'POST', `/api/cuti/ganti/${delegationId}/batal`, {})).status, 403);
  check('tidak wujud: 404', (await call('A', 'POST', '/api/cuti/ganti/999999999/batal', {})).status, 404);
  check('A membatalkan', (await call('A', 'POST', `/api/cuti/ganti/${delegationId}/batal`, { note: 'Pulang awal' })).status, 200);
  check('dibatalkan sekali lagi: 409', (await call('A', 'POST', `/api/cuti/ganti/${delegationId}/batal`, {})).status, 409);
  check('selepas dibatalkan B tidak boleh aras 1', (await decide('B', R3.id)).status, 403);
  const listAfter = await call('A', 'GET', '/api/cuti/ganti');
  check('senarai: dibatalkan, satu keputusan dibuat melaluinya', (listAfter.body.rows as Array<{ id: number; status: string; decisions: number }>).filter((row) => row.id === delegationId).map((row) => [row.status, row.decisions]), [['revoked', 1]]);

  section('  Delegasi yang sudah tamat');
  const old = await prisma.approvalDelegation.create({
    data: { module: 'leave', delegatorAccountId: users.A.accountId, delegateAccountId: users.B.accountId, fromDate: addDateOnlyDays(today, -10), toDate: addDateOnlyDays(today, -3), reason: 'lama', createdBy: users.A.accountId, createdByLabel: 'ujian' },
  });
  check('tamat tempoh: B tidak boleh aras 1', (await decide('B', R3.id)).status, 403);
  const future = await prisma.approvalDelegation.create({
    data: { module: 'leave', delegatorAccountId: users.A.accountId, delegateAccountId: users.B.accountId, fromDate: addDateOnlyDays(today, 3), toDate: addDateOnlyDays(today, 6), reason: 'akan datang', createdBy: users.A.accountId, createdByLabel: 'ujian' },
  });
  check('belum bermula: B tidak boleh aras 1', (await decide('B', R3.id)).status, 403);
  check('senarai menandakan tamat', (await call('A', 'GET', '/api/cuti/ganti')).body.rows.find((row: { id: number }) => row.id === old.id)?.status, 'expired');
  void future;

  section('  Pentadbir menamakan bagi pihak orang lain');
  const byAdmin = await call('Z', 'POST', '/api/cuti/ganti', { ...base, delegatorAccountId: users.C.accountId, delegateAccountId: users.D.accountId });
  check('pentadbir menamakan D bagi C', byAdmin.status, 200);
  check('A meluluskan aras 1 sendiri (tiada delegasi)', (await decide('A', R3.id)).status, 200);
  check('D meluluskan aras 2 bagi pihak C', (await decide('D', R3.id)).status, 200);
  const trail3 = await prisma.hrApprovalRecord.findFirst({ where: { module: 'leave', applicationId: R3.id, level: 2 } });
  check('jejak aras 2: oleh D bagi pihak C', [trail3?.actorAccountId, trail3?.onBehalfOfAccountId], [users.D.accountId, users.C.accountId]);
  const trailA = await prisma.hrApprovalRecord.findFirst({ where: { module: 'leave', applicationId: R3.id, level: 1 } });
  check('jejak aras 1: tiada bagi pihak', [trailA?.actorAccountId, trailA?.onBehalfOfAccountId, trailA?.delegationId], [users.A.accountId, null, null]);
  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((user) => user.accountId);
  const requests = await prisma.leaveRequest.findMany({ where: { staffId: { in: staffIds } }, select: { id: true } });
  await prisma.hrApprovalRecord.deleteMany({ where: { module: 'leave', applicationId: { in: requests.map((row) => row.id) } } });
  await prisma.approvalDelegation.deleteMany({ where: { OR: [{ delegatorAccountId: { in: accountIds } }, { delegateAccountId: { in: accountIds } }] } });
  await prisma.hrApprovalLevel.deleteMany({ where: { id: { in: created.rungs } } });
  for (const rung of parked) {
    await prisma.hrApprovalLevel.update({ where: { id: rung.id }, data: { level: rung.level, active: rung.active } });
  }
  await prisma.rosterEntry.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveType.deleteMany({ where: { id: { in: created.types } } });
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  const after = await prisma.hrApprovalLevel.findMany({ where: { module: 'leave' }, orderBy: { id: 'asc' } });
  check(
    'kebersihan: rantaian cuti asal dipulihkan tepat, tiada data ujian tertinggal',
    [
      after.map((row) => [row.id, row.level, row.approverAccountId, row.approverRoleId, row.active]),
      await prisma.staff.count({ where: { id: { in: staffIds } } }),
      await prisma.leaveType.count({ where: { id: { in: created.types } } }),
    ],
    [
      [...parked].sort((a, b) => a.id - b.id).map((row) => [row.id, row.level, row.approverAccountId, row.approverRoleId, row.active]),
      0,
      0,
    ],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
