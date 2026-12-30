/**
 * Agent 2 (3 and 4): the monthly leave calendar, the staff view of it, and the "who else is away"
 * panel shown when a leave request is decided.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-leave-calendar.mts
 *
 * Two test departments, leave laid on five consecutive days with no public holiday:
 *
 *   Q (dept X)  approved d1–d2 (roster), and leave written straight onto the roster on d5
 *   R (dept X)  pending d2–d3
 *   H (dept X)  approved half day (AM) on d3
 *   W (dept Y)  approved d2
 *   P (dept X)  pending d1–d3 — the request being decided
 *
 * Checks the HR calendar (with type, filters, pending on/off), the panel (per-day counts,
 * threshold, pending on/off, information only), the staff view (off by default; own department,
 * approved only, no type or reason), permissions and settings audit. Everything created is removed.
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

const { clashSummary } = await import('../apps/server/src/hr/shift-leave/calendar.js');

section('Ringkasan pertembungan (tulen)');
{
  const rows = [
    { staffId: 1, day: 'a', status: 'approved' as const, half: null, requestId: 1, leaveTypeId: 1 },
    { staffId: 2, day: 'a', status: 'pending' as const, half: null, requestId: 2, leaveTypeId: 1 },
    { staffId: 3, day: 'b', status: 'approved' as const, half: 'AM', requestId: 3, leaveTypeId: 1 },
  ];
  check('kiraan sehari', clashSummary(['a', 'b', 'c'], rows, 2).perDay, [
    { day: 'a', approved: 1, pending: 1 },
    { day: 'b', approved: 1, pending: 0 },
    { day: 'c', approved: 0, pending: 0 },
  ]);
  check('puncak 2, ambang 2: amaran', [clashSummary(['a', 'b'], rows, 2).peak, clashSummary(['a', 'b'], rows, 2).warn], [2, true]);
  check('ambang 3: tiada amaran', clashSummary(['a', 'b'], rows, 3).warn, false);
  check('ambang 0: amaran dimatikan', clashSummary(['a', 'b'], rows, 0).warn, false);
}

// ---------------------------------------------------------------------------
section('Laluan (DB ujian)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { addDateOnlyDays, dateOnlyKey, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const settingsMod = await import('../apps/server/src/hr/shift-leave/settings.js');
const { leaveCalendarRoutes } = await import('../apps/server/src/routes/leave-calendar.js');
const prisma = db();
const zone = loadEnv().ORG_TIMEZONE;

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const settingsBefore = await prisma.hrModuleSetting.findMany({ where: { module: 'shiftLeave' } });

// Five consecutive days with no public holiday, about ten weeks ahead, inside one month.
let start = addDateOnlyDays(zonedDateOnly(new Date(), zone), 70);
for (;;) {
  const end = addDateOnlyDays(start, 4);
  const holidays = await prisma.holiday.count({ where: { date: { gte: start, lte: end } } });
  if (holidays === 0 && dateOnlyKey(start).slice(0, 7) === dateOnlyKey(end).slice(0, 7)) break;
  start = addDateOnlyDays(start, 1);
}
const d = [0, 1, 2, 3, 4].map((offset) => addDateOnlyDays(start, offset));
const [d1, d2, d3, , d5] = d as [Date, Date, Date, Date, Date];
const k = (day: Date) => dateOnlyKey(day);
const month = k(d1).slice(0, 7);

const roleDefs = {
  V: { 'schedule.leave': ['view'] },
  Z: { 'schedule.leave': ['view', 'approve', 'configure'] },
  P: {},
  Q: {},
  R: {},
  H: {},
  W: {},
  N: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], departments: [] as number[], types: [] as number[] };

try {
  const deptX = await prisma.department.create({ data: { name: `Ujian Jabatan X ${stamp}` } });
  const deptY = await prisma.department.create({ data: { name: `Ujian Jabatan Y ${stamp}` } });
  created.departments.push(deptX.id, deptY.id);
  const deptOf: Record<Who, number | null> = { V: null, Z: null, P: deptX.id, Q: deptX.id, R: deptX.id, H: deptX.id, W: deptY.id, N: null };
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A2 kalendar ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({
      data: { employeeNo: `A2K-${who}-${stamp}`, fullName: `Ujian Kalendar ${who} ${stamp}`, departmentId: deptOf[who] },
    });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a2k-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: 'staff', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }
  const type = await prisma.leaveType.create({ data: { code: `A2K${stamp}`, name: `Ujian Kalendar ${stamp}`, annualDays: 30 } });
  created.types.push(type.id);

  const file = (who: Who, from: Date, to: Date, status: string, halfDay: string | null = null) =>
    prisma.leaveRequest.create({
      data: { staffId: users[who].staffId, leaveTypeId: type.id, fromDate: from, toDate: to, days: 1, status, halfDay, reason: 'RAHSIA-SEBAB' },
    });
  const onRoster = (who: Who, day: Date, notes: string) =>
    prisma.rosterEntry.create({ data: { staffId: users[who].staffId, workDate: day, entryType: 'leave', notes } });

  const q = await file('Q', d1, d2, 'approved');
  await onRoster('Q', d1, `Cuti #${q.id}`);
  await onRoster('Q', d2, `Cuti #${q.id}`);
  await onRoster('Q', d5, 'Cuti ditulis terus');
  await file('R', d2, d3, 'pending');
  await file('H', d3, d3, 'approved', 'AM');
  const w = await file('W', d2, d2, 'approved');
  await onRoster('W', d2, `Cuti #${w.id}`);
  const p = await file('P', d1, d3, 'pending');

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
      accountType: 'staff',
      roleName: 'ujian',
      roleId: u.roleId,
      permissions: roleDefs[who],
      locale: null,
    };
  });
  // As the server's own handler: Fastify's 4xx as they are, everything else through sendError.
  app.setErrorHandler((error, _request, reply) => {
    const status = (error as { statusCode?: number }).statusCode;
    if (!(error instanceof HttpError) && status !== undefined && status < 500) return reply.status(status).send({ error: String(error) });
    return sendError(reply, error);
  });
  await app.register(leaveCalendarRoutes);
  await app.ready();
  type Reply = { status: number; body: Record<string, any>; raw: string };
  const call = async (who: Who | null, method: 'GET' | 'PUT', url: string, payload?: unknown): Promise<Reply> => {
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
  const id = (who: Who) => users[who].staffId;
  type Entry = { staffId: number; day: string; status: string; half: string | null; leaveTypeId: number | null };
  const ours = (entries: Entry[]) =>
    entries
      .filter((row) => created.staff.includes(row.staffId))
      .map((row) => [(Object.keys(users) as Who[]).find((who) => id(who) === row.staffId), row.day, row.status, row.half, row.leaveTypeId === type.id ? 'T' : row.leaveTypeId]);

  section('  Kalendar HR');
  check('tanpa sesi: 401', (await call(null, 'GET', `/api/cuti/kalendar?month=${month}`)).status, 401);
  check('staf biasa: 403', (await call('Q', 'GET', `/api/cuti/kalendar?month=${month}`)).status, 403);
  check('bulan tidak sah ditolak', (await call('V', 'GET', '/api/cuti/kalendar?month=2027-13')).status, 400);
  const all = await call('V', 'GET', `/api/cuti/kalendar?month=${month}`);
  check(
    'semua jabatan, dengan jenis cuti',
    ours(all.body.entries as Entry[]),
    [
      ['P', k(d1), 'pending', null, 'T'],
      ['Q', k(d1), 'approved', null, 'T'],
      ['P', k(d2), 'pending', null, 'T'],
      ['Q', k(d2), 'approved', null, 'T'],
      ['R', k(d2), 'pending', null, 'T'],
      ['W', k(d2), 'approved', null, 'T'],
      ['P', k(d3), 'pending', null, 'T'],
      ['R', k(d3), 'pending', null, 'T'],
      ['H', k(d3), 'approved', 'AM', 'T'],
      ['Q', k(d5), 'approved', null, null],
    ],
  );
  check('kalendar tidak mendedahkan sebab', all.raw.includes('RAHSIA-SEBAB'), false);
  const deptOnly = await call('V', 'GET', `/api/cuti/kalendar?month=${month}&departmentId=${deptY.id}&pending=0`);
  check('tapis jabatan Y, tanpa menunggu: W sahaja', ours(deptOnly.body.entries as Entry[]), [['W', k(d2), 'approved', null, 'T']]);
  check('tetapan lalai', all.body.settings, { clashWarnCount: 3, clashIncludePending: true, staffCalendarEnabled: false });
  check('pemerhati tidak boleh ubah tetapan', [all.body.mayConfigure, (await call('V', 'PUT', '/api/cuti/kalendar/tetapan', { clashWarnCount: 2, clashIncludePending: true, staffCalendarEnabled: false })).status], [false, 403]);

  section('  Panel "siapa lagi bercuti"');
  check('staf biasa: 403', (await call('Q', 'GET', `/api/cuti/rakan/${p.id}`)).status, 403);
  check('permohonan tidak wujud: 404', (await call('V', 'GET', '/api/cuti/rakan/999999999')).status, 404);
  const panel = await call('V', 'GET', `/api/cuti/rakan/${p.id}`);
  check('hari permohonan', panel.body.days, [k(d1), k(d2), k(d3)]);
  check(
    'rakan jabatan X sahaja (bukan W, bukan P sendiri), dengan status',
    (panel.body.colleagues as Array<{ id: number; days: Array<{ day: string; status: string; half: string | null }>; types: string[] }>).map((row) => [
      (Object.keys(users) as Who[]).find((who) => id(who) === row.id),
      row.days.map((day) => `${day.day}:${day.status}${day.half ?? ''}`),
      row.types,
    ]),
    [
      ['H', [`${k(d3)}:approvedAM`], [`A2K${stamp}`]],
      ['Q', [`${k(d1)}:approved`, `${k(d2)}:approved`], [`A2K${stamp}`]],
      ['R', [`${k(d2)}:pending`, `${k(d3)}:pending`], [`A2K${stamp}`]],
    ].sort((a, b) => String(users[a[0] as Who].fullName).localeCompare(String(users[b[0] as Who].fullName))),
  );
  check('kiraan sehari', panel.body.perDay, [
    { day: k(d1), approved: 1, pending: 0 },
    { day: k(d2), approved: 1, pending: 1 },
    { day: k(d3), approved: 1, pending: 1 },
  ]);
  check('puncak 2, ambang 3: tiada amaran', [panel.body.peak, panel.body.threshold, panel.body.warn], [2, 3, false]);

  const saved = await call('Z', 'PUT', '/api/cuti/kalendar/tetapan', { clashWarnCount: 2, clashIncludePending: true, staffCalendarEnabled: false });
  check('ambang ditukar ke 2', [saved.status, saved.body.clashWarnCount], [200, 2]);
  check('ambang 2: amaran', (await call('V', 'GET', `/api/cuti/rakan/${p.id}`)).body.warn, true);
  await call('Z', 'PUT', '/api/cuti/kalendar/tetapan', { clashWarnCount: 2, clashIncludePending: false, staffCalendarEnabled: false });
  const approvedOnly = await call('V', 'GET', `/api/cuti/rakan/${p.id}`);
  check('tanpa menunggu: R tidak dikira, puncak 1, tiada amaran', [approvedOnly.body.colleagues.length, approvedOnly.body.peak, approvedOnly.body.warn], [2, 1, false]);
  check('panel tidak mengubah permohonan', (await prisma.leaveRequest.findUnique({ where: { id: p.id } }))?.status, 'pending');
  check('jejak audit tetapan', await prisma.auditLog.count({ where: { entityType: 'ShiftLeaveSetting', entityId: 'leaveCalendar', accountId: users.Z.accountId } }), 2);

  section('  Kalendar staf (Saya)');
  check('lalai mati: tiada data', (await call('Q', 'GET', `/api/saya/cuti-kalendar?month=${month}`)).body, { enabled: false });
  check('tanpa sesi: 401', (await call(null, 'GET', `/api/saya/cuti-kalendar?month=${month}`)).status, 401);
  await call('Z', 'PUT', '/api/cuti/kalendar/tetapan', { clashWarnCount: 3, clashIncludePending: true, staffCalendarEnabled: true });
  const mine = await call('R', 'GET', `/api/saya/cuti-kalendar?month=${month}`);
  check(
    'R (jabatan X): cuti diluluskan jabatan sendiri sahaja, tiada yang menunggu',
    (mine.body.entries as Array<{ staffId: number; day: string; half: string | null }>)
      .filter((row) => created.staff.includes(row.staffId))
      .map((row) => [(Object.keys(users) as Who[]).find((who) => id(who) === row.staffId), row.day, row.half]),
    [
      ['Q', k(d1), null],
      ['Q', k(d2), null],
      ['H', k(d3), 'AM'],
      ['Q', k(d5), null],
    ],
  );
  check('tiada jenis, sebab atau nombor permohonan', ['leaveTypeId', 'status', 'requestId', 'RAHSIA-SEBAB', `A2K${stamp}`].map((word) => mine.raw.includes(word)), [false, false, false, false, false]);
  check('nama staf sahaja, tanpa nombor pekerja', mine.raw.includes(users.Q.employeeNo), false);
  const other = await call('W', 'GET', `/api/saya/cuti-kalendar?month=${month}`);
  check('W (jabatan Y): hanya cutinya sendiri', (other.body.entries as Array<{ staffId: number }>).map((row) => row.staffId), [id('W')]);
  const none = await call('N', 'GET', `/api/saya/cuti-kalendar?month=${month}`);
  check('tanpa jabatan: tiada rakan', [none.body.enabled, none.body.entries.length], [true, 0]);
  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'shiftLeave' } });
  for (const row of settingsBefore) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  settingsMod.forgetShiftLeaveSettings();
  await prisma.rosterEntry.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveType.deleteMany({ where: { id: { in: created.types } } });
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.department.deleteMany({ where: { id: { in: created.departments } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  check(
    'kebersihan: tiada staf, jabatan, jenis cuti atau tetapan ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: staffIds } } }),
      await prisma.department.count({ where: { id: { in: created.departments } } }),
      await prisma.leaveType.count({ where: { id: { in: created.types } } }),
      await prisma.hrModuleSetting.count({ where: { module: 'shiftLeave' } }),
    ],
    [0, 0, 0, settingsBefore.length],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
