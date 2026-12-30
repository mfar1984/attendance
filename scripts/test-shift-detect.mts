/**
 * Agent 2 (2): automatic shift detection by clock-in time.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-shift-detect.mts
 *
 * The pure choice (nearest start, tie, tolerance), then the engine against the database: off, the
 * records are exactly what they were before the group existed; on, each day takes the shift whose
 * start is nearest the first scan, last night's check-out is not taken as this morning's check-in,
 * a day too far from every shift keeps the default pattern, a rostered day and a day in a closed
 * payroll period are left alone. Then the routes: groups, members, the list of what was detected,
 * the supervisor's correction, permissions and cross-access. Everything created is removed.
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

const { addDateOnlyDays, dateOnlyKey, timeOnDateOnly, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const detectMod = await import('../apps/server/src/hr/shift-leave/detect.js');
const settingsMod = await import('../apps/server/src/hr/shift-leave/settings.js');
const zone = loadEnv().ORG_TIMEZONE;

// ---------------------------------------------------------------------------
section('Pilihan syif: paling hampir, seri, toleransi');
{
  const day = new Date(Date.UTC(2027, 0, 5));
  const at = (hhmm: string) => timeOnDateOnly(day, hhmm, zone);
  const candidates = [
    { shiftId: 1, code: 'P', start: at('07:00') },
    { shiftId: 2, code: 'S', start: at('15:00') },
    { shiftId: 3, code: 'M', start: at('23:00') },
  ];
  const pick = (hhmm: string, tolerance = 90) => {
    const choice = detectMod.chooseShift(at(hhmm), candidates, tolerance);
    return [choice.shiftId, choice.reason, choice.diffMinutes];
  };
  check('06:55 → P (−5)', pick('06:55'), [1, 'nearest', -5]);
  check('14:40 → S (−20)', pick('14:40'), [2, 'nearest', -20]);
  check('22:50 → M (−10)', pick('22:50'), [3, 'nearest', -10]);
  check('11:00 sama jauh dari P dan S: S (mula kemudian), di luar toleransi 90', pick('11:00'), [null, 'outOfTolerance', -240]);
  check('11:00 dengan toleransi 240: S', pick('11:00', 240), [2, 'nearest', -240]);
  check('08:31 → P (+91) di luar toleransi 90', pick('08:31'), [null, 'outOfTolerance', 91]);
  check('tiada calon', detectMod.chooseShift(at('07:00'), [], 90).reason, 'outOfTolerance');
  check(
    'penerangan calon',
    detectMod.describeCandidates(at('06:55'), candidates, zone),
    'P 07:00 (-5), S 15:00 (-485), M 23:00 (-965)',
  );
}

// ---------------------------------------------------------------------------
section('Enjin dan laluan (DB ujian)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { recomputeRange } = await import('../apps/server/src/attendance/engine.js');
const { shiftDetectRoutes } = await import('../apps/server/src/routes/shift-detect.js');
const prisma = db();

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const today = zonedDateOnly(new Date(), zone);
const D = [12, 11, 10, 9, 8, 7, 6].map((back) => addDateOnlyDays(today, -back));
const [D1, D2, D3, D4, D5, D6, D7] = D as [Date, Date, Date, Date, Date, Date, Date];
const settingsBefore = await prisma.hrModuleSetting.findMany({ where: { module: 'shiftLeave' } });
const roleDefs = {
  ruleAdmin: { 'schedule.workPatterns': ['view', 'edit'] },
  ruleViewer: { 'schedule.workPatterns': ['view'] },
  rosterClerk: { 'schedule.roster': ['view', 'edit'] },
  rosterViewer: { 'schedule.roster': ['view'] },
  staff1: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], patterns: [] as number[], shifts: [] as number[], periods: [] as number[], groups: [] as number[] };

try {
  for (const when of D) {
    const locked = await prisma.payrollPeriod.findFirst({
      where: { status: { in: ['approved', 'paid', 'closed'] }, fromDate: { lte: when }, toDate: { gte: when } },
    });
    if (locked) throw new Error(`Hari ujian ${dateOnlyKey(when)} sudah dalam tempoh gaji terkunci ${locked.code}`);
  }

  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A2 kesan ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({ data: { employeeNo: `A2D-${who}-${stamp}`, fullName: `Ujian Kesan ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a2d-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }

  const makePattern = async (name: string, start: string, end: string, endsNextDay = false) => {
    const row = await prisma.workPattern.create({
      data: {
        name: `Ujian Kesan ${name} ${stamp}`,
        timeBlocks: { create: [{ blockOrder: 1, startTime: start, endTime: end, endsNextDay, graceBeforeMinutes: 90, graceAfterMinutes: 90 }] },
      },
    });
    created.patterns.push(row.id);
    return row;
  };
  const office = await makePattern('Pejabat', '08:00', '17:00');
  const makeShift = async (code: string, start: string, end: string, endsNextDay = false) => {
    const pattern = await makePattern(code, start, end, endsNextDay);
    const row = await prisma.shift.create({ data: { code: `A2${code}${stamp}`, name: `Ujian ${code} ${stamp}`, workPatternId: pattern.id } });
    created.shifts.push(row.id);
    return row;
  };
  const P = await makeShift('P', '07:00', '15:00');
  const S = await makeShift('S', '15:00', '23:00');
  const M = await makeShift('M', '23:00', '07:00', true);
  const retired = await makeShift('X', '09:00', '18:00');
  await prisma.shift.update({ where: { id: retired.id }, data: { active: false } });

  const person = await prisma.staff.create({ data: { employeeNo: `A2D-P-${stamp}`, fullName: `Ujian Kesan Pekerja ${stamp}`, workPatternId: office.id } });
  created.staff.push(person.id);
  const punch = (when: Date, hhmm: string) =>
    prisma.punch.create({ data: { staffId: person.id, punchAt: timeOnDateOnly(when, hhmm, zone), source: 'terminal', method: 'test' } });
  await punch(D1, '06:55');
  await punch(D1, '15:02');
  await punch(D2, '14:40');
  await punch(D2, '23:10');
  await punch(D3, '22:50');
  await punch(D4, '07:05');
  await punch(D4, '15:10');
  await punch(D4, '23:00');
  await punch(D5, '11:00');
  await punch(D5, '18:00');
  await punch(D6, '06:55');
  await punch(D6, '15:02');
  await punch(D7, '14:55');
  await punch(D7, '23:00');
  await prisma.rosterEntry.create({ data: { staffId: person.id, workDate: D7, shiftId: S.id, entryType: 'work', notes: 'ujian' } });
  const lockedPeriod = await prisma.payrollPeriod.create({
    data: {
      code: `UA2D${stamp}`,
      name: `Ujian kunci A2 kesan ${stamp}`,
      periodYear: D6.getUTCFullYear(),
      periodMonth: D6.getUTCMonth() + 1,
      fromDate: D6,
      toDate: D6,
      paymentDate: D6,
      status: 'paid',
    },
  });
  created.periods.push(lockedPeriod.id);

  const snapshot = async () => {
    await recomputeRange(D1, D7, [person.id]);
    const rows = await prisma.attendanceRecord.findMany({ where: { staffId: person.id }, orderBy: { workDate: 'asc' } });
    return rows.map((row) => ({
      day: dateOnlyKey(row.workDate),
      status: row.status,
      late: row.lateMinutes,
      early: row.earlyLeaveMinutes,
      ot: row.overtimeMinutes,
      worked: row.workedMinutes,
      in: row.checkInAt?.toISOString() ?? null,
      out: row.checkOutAt?.toISOString() ?? null,
      shiftId: row.shiftId,
    }));
  };
  const setSwitch = async (enabled: string, from: string) => {
    for (const [key, value] of [['autoShiftEnabled', enabled], ['autoShiftFrom', from]] as const) {
      await prisma.hrModuleSetting.upsert({
        where: { module_key: { module: 'shiftLeave', key } },
        create: { module: 'shiftLeave', key, value },
        update: { value },
      });
    }
    settingsMod.forgetShiftLeaveSettings();
  };

  await setSwitch('0', '');
  const baseline = await snapshot();
  check('asas: 7 hari, hanya hari berjadual (D7) ada syif', baseline.map((row) => row.shiftId), [null, null, null, null, null, null, S.id]);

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
  await app.register(shiftDetectRoutes);
  await app.ready();
  type Reply = { status: number; body: Record<string, any> };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown): Promise<Reply> => {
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

  section('  Kumpulan dan ahli (laluan)');
  const groupInput = { name: `Ujian Kumpulan ${stamp}`, toleranceMinutes: 90, active: true, shiftIds: [P.id, S.id, M.id] };
  check('tanpa sesi: 401', (await call(null, 'POST', '/api/syif/kumpulan', groupInput)).status, 401);
  check('staf biasa: 403', (await call('staff1', 'POST', '/api/syif/kumpulan', groupInput)).status, 403);
  check('pemerhati pola: cipta ditolak 403', (await call('ruleViewer', 'POST', '/api/syif/kumpulan', groupInput)).status, 403);
  check('kerani jadual (tiada hak pola): 403', (await call('rosterClerk', 'POST', '/api/syif/kumpulan', groupInput)).status, 403);
  check('syif tidak wujud: 404', (await call('ruleAdmin', 'POST', '/api/syif/kumpulan', { ...groupInput, shiftIds: [999999999] })).status, 404);
  check('toleransi 10 minit ditolak', (await call('ruleAdmin', 'POST', '/api/syif/kumpulan', { ...groupInput, toleranceMinutes: 10 })).status, 400);
  const group = await call('ruleAdmin', 'POST', '/api/syif/kumpulan', groupInput);
  check('kumpulan dicipta', group.status, 200);
  const groupId = Number(group.body.id);
  created.groups.push(groupId);
  check('nama sama ditolak 409', (await call('ruleAdmin', 'POST', '/api/syif/kumpulan', groupInput)).status, 409);
  check('ahli: staf tidak wujud 404', (await call('ruleAdmin', 'PUT', `/api/syif/kumpulan/${groupId}/ahli`, { add: [999999999] })).status, 404);
  check('ahli: pemerhati ditolak 403', (await call('ruleViewer', 'PUT', `/api/syif/kumpulan/${groupId}/ahli`, { add: [person.id] })).status, 403);
  const added = await call('ruleAdmin', 'PUT', `/api/syif/kumpulan/${groupId}/ahli`, { add: [person.id] });
  check('ahli ditambah', [added.status, added.body.added], [200, 1]);
  const members = await call('ruleViewer', 'GET', `/api/syif/kumpulan/${groupId}/ahli`);
  check('pemerhati membaca ahli', [members.status, (members.body.members as Array<{ id: number }>).map((row) => row.id)], [200, [person.id]]);
  check('kumpulan tidak wujud: 404', (await call('ruleViewer', 'GET', '/api/syif/kumpulan/999999999/ahli')).status, 404);
  check('buang kumpulan yang ada ahli: 409', (await call('ruleAdmin', 'DELETE', `/api/syif/kumpulan/${groupId}`)).status, 409);
  check('jejak audit ahli (Staff)', await prisma.auditLog.count({ where: { entityType: 'Staff', entityId: String(person.id), accountId: users.ruleAdmin.accountId } }), 1);

  section('  Suis MATI: keputusan sama seperti sebelum kumpulan wujud');
  check('ahli kumpulan tetapi suis mati: setiap rekod sama', await snapshot(), baseline);
  check('tiada rekod pengesanan ditulis', await prisma.shiftDetection.count({ where: { staffId: person.id } }), 0);

  section('  Suis HIDUP dari D1');
  await setSwitch('1', dateOnlyKey(D1));
  const on = await snapshot();
  check(
    'syif: D1 P, D2 S, D3 M, D4 S (07:05 milik semalam), D5 tiada (di luar toleransi), D6 tiada (tempoh dibayar), D7 S (jadual)',
    on.map((row) => row.shiftId),
    [P.id, S.id, M.id, S.id, null, null, S.id],
  );
  check(
    'ukuran ikut syif: D1 lebih masa 2, D2 lebih masa 10, D3 lebih masa 5, D4 lewat 10',
    on.slice(0, 4).map((row) => [row.status, row.late, row.early, row.ot]),
    [
      ['on_time', 0, 0, 2],
      ['on_time', 0, 0, 10],
      ['on_time', 0, 0, 5],
      ['late', 10, 0, 0],
    ],
  );
  check('D3 keluar dibaca pada D4 07:05', on[2]?.out, timeOnDateOnly(D4, '07:05', zone).toISOString());
  check('D5 kekal pola lalai, sama seperti asas', on[4], baseline[4]);
  check('D6 dalam tempoh dibayar: sama seperti asas', on[5], baseline[5]);
  check('D7 berjadual: sama seperti asas', on[6], baseline[6]);
  const detections = await prisma.shiftDetection.findMany({ where: { staffId: person.id }, orderBy: { workDate: 'asc' } });
  check(
    'rekod pengesanan: D1–D5 sahaja, dengan sebab dan beza minit',
    detections.map((row) => [dateOnlyKey(row.workDate), row.shiftId, row.reason, row.diffMinutes]),
    [
      [dateOnlyKey(D1), P.id, 'nearest', -5],
      [dateOnlyKey(D2), S.id, 'nearest', -20],
      [dateOnlyKey(D3), M.id, 'nearest', -10],
      [dateOnlyKey(D4), S.id, 'nearest', 10],
      [dateOnlyKey(D5), null, 'outOfTolerance', -240],
    ],
  );
  check('syif tidak aktif bukan calon', detections[0]?.candidates?.includes(`A2X${stamp}`), false);

  section('  Senarai pengesanan (laluan)');
  const range = `from=${dateOnlyKey(D1)}&to=${dateOnlyKey(D7)}`;
  check('staf biasa: 403', (await call('staff1', 'GET', `/api/syif/kesan?${range}`)).status, 403);
  check('pentadbir pola tanpa hak jadual: 403', (await call('ruleAdmin', 'GET', `/api/syif/kesan?${range}`)).status, 403);
  const listed = await call('rosterViewer', 'GET', `/api/syif/kesan?${range}&reason=outOfTolerance`);
  const mine = (listed.body.rows as Array<{ staffId: number; workDate: string; id: number }>).filter((row) => row.staffId === person.id);
  check('pemerhati jadual: hanya D5 bila ditapis di luar toleransi, tidak boleh membetulkan', [listed.status, mine.map((row) => row.workDate), listed.body.mayCorrect], [200, [dateOnlyKey(D5)], false]);
  check('julat lebih 62 hari ditolak', (await call('rosterViewer', 'GET', `/api/syif/kesan?from=${dateOnlyKey(addDateOnlyDays(D1, -70))}&to=${dateOnlyKey(D1)}`)).status, 409);

  section('  Pembetulan penyelia');
  const d5 = detections[4]!;
  const fix = { shiftId: P.id, note: 'Datang lewat dengan izin' };
  check('pemerhati jadual: 403', (await call('rosterViewer', 'POST', `/api/syif/kesan/${d5.id}/tukar`, fix)).status, 403);
  check('pentadbir pola: 403', (await call('ruleAdmin', 'POST', `/api/syif/kesan/${d5.id}/tukar`, fix)).status, 403);
  check('rekod tidak wujud: 404', (await call('rosterClerk', 'POST', '/api/syif/kesan/999999999/tukar', fix)).status, 404);
  check('syif tidak aktif: 409', (await call('rosterClerk', 'POST', `/api/syif/kesan/${d5.id}/tukar`, { ...fix, shiftId: retired.id })).status, 409);
  check('catatan terlalu pendek ditolak', (await call('rosterClerk', 'POST', `/api/syif/kesan/${d5.id}/tukar`, { ...fix, note: 'x' })).status, 400);
  const fixed = await call('rosterClerk', 'POST', `/api/syif/kesan/${d5.id}/tukar`, fix);
  check('dibetulkan', fixed.status, 200);
  const entry = await prisma.rosterEntry.findUnique({ where: { staffId_workDate: { staffId: person.id, workDate: D5 } } });
  check('jadual bertugas D5 ditulis dengan syif P', [entry?.shiftId, entry?.entryType], [P.id, 'work']);
  const d5Record = await prisma.attendanceRecord.findUnique({ where: { staffId_workDate: { staffId: person.id, workDate: D5 } } });
  check('rekod D5 dikira semula ikut P: lewat 240', [d5Record?.shiftId, d5Record?.lateMinutes], [P.id, 240]);
  const d5After = await prisma.shiftDetection.findUnique({ where: { id: d5.id } });
  check('pembetulan direkod: syif, oleh siapa, catatan', [d5After?.overrideShiftId, d5After?.overriddenBy, d5After?.overrideNote], [P.id, users.rosterClerk.accountId, fix.note]);
  check('dibetulkan sekali lagi: 409 (sudah dalam jadual)', (await call('rosterClerk', 'POST', `/api/syif/kesan/${d5.id}/tukar`, fix)).status, 409);
  check('jejak audit pembetulan', (await prisma.auditLog.count({ where: { accountId: users.rosterClerk.accountId, createdAt: { gte: startedAt } } })) >= 1, true);

  const lockedRow = await prisma.shiftDetection.create({
    data: { staffId: person.id, workDate: D6, groupId, shiftId: P.id, reason: 'nearest', firstPunchAt: timeOnDateOnly(D6, '06:55', zone), diffMinutes: -5, candidates: 'ujian' },
  });
  const lockedFix = await call('rosterClerk', 'POST', `/api/syif/kesan/${lockedRow.id}/tukar`, { ...fix, shiftId: S.id });
  check('hari dalam tempoh dibayar: 409 payroll_locked', [lockedFix.status, lockedFix.body.code], [409, 'payroll_locked']);
  check('tiada jadual ditulis pada hari terkunci', await prisma.rosterEntry.count({ where: { staffId: person.id, workDate: D6 } }), 0);

  section('  Suis MATI semula');
  await setSwitch('0', dateOnlyKey(D1));
  const offAgain = await snapshot();
  check('hari tanpa pembetulan kembali sama tepat seperti asas', [0, 1, 2, 3, 5, 6].map((index) => offAgain[index]), [0, 1, 2, 3, 5, 6].map((index) => baseline[index]));
  check('pembetulan penyelia (jadual) kekal pada D5', offAgain[4]?.shiftId, P.id);

  section('  Buang ahli dan kumpulan');
  check('keluarkan ahli', (await call('ruleAdmin', 'PUT', `/api/syif/kumpulan/${groupId}/ahli`, { remove: [person.id] })).body.removed, 1);
  check('kumpulan dibuang', (await call('ruleAdmin', 'DELETE', `/api/syif/kumpulan/${groupId}`)).status, 200);
  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: created.periods } } });
  await prisma.shiftDetection.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.shiftDetectGroup.deleteMany({ where: { id: { in: created.groups } } });
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'shiftLeave' } });
  for (const row of settingsBefore) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  settingsMod.forgetShiftLeaveSettings();
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.shift.deleteMany({ where: { id: { in: created.shifts } } });
  await prisma.workPattern.deleteMany({ where: { id: { in: created.patterns } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  check(
    'kebersihan: tiada staf, syif, pola, kumpulan, tempoh atau tetapan ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: staffIds } } }),
      await prisma.shift.count({ where: { id: { in: created.shifts } } }),
      await prisma.workPattern.count({ where: { id: { in: created.patterns } } }),
      await prisma.shiftDetectGroup.count({ where: { id: { in: created.groups } } }),
      await prisma.payrollPeriod.count({ where: { id: { in: created.periods } } }),
      await prisma.hrModuleSetting.count({ where: { module: 'shiftLeave' } }),
    ],
    [0, 0, 0, 0, 0, settingsBefore.length],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
