/**
 * Agent 2 (1): flexible working hours.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-shift-flexi.mts
 *
 * The pure rules (validation, the day's measure, the widened scan window), then the engine against
 * the database: with the switch off every record is exactly what the fixed pattern gives, rule or
 * no rule; switched on from a date it measures by the rule, except on a day inside a closed payroll
 * period; switched off again everything is back. Then the routes: permissions, validation, the
 * start date that may not be in the past, the trial calculation and the audit trail. Everything
 * created is removed and the settings are put back as they were.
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

const { addDateOnlyDays, dateOnlyFromKey, dateOnlyKey, timeOnDateOnly, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const flexiMod = await import('../apps/server/src/hr/shift-leave/flexi.js');
const settingsMod = await import('../apps/server/src/hr/shift-leave/settings.js');
const zone = loadEnv().ORG_TIMEZONE;

// ---------------------------------------------------------------------------
section('Waktu anjal: pengesahan peraturan');
const oneBlock = [{ startTime: '08:00', endTime: '17:00', endsNextDay: false }];
const rule = { flexStartFrom: '07:00', flexStartTo: '09:00', coreStart: '09:00', coreEnd: '16:00', requiredMinutes: 480 };
check('peraturan sah', flexiMod.flexiRefusal(rule, oneBlock), null);
check(
  'format, tertib tetingkap, tertib teras, minit, dua blok, merentas tengah malam',
  [
    flexiMod.flexiRefusal({ ...rule, coreEnd: '4:00' }, oneBlock),
    flexiMod.flexiRefusal({ ...rule, flexStartFrom: '09:30' }, oneBlock),
    flexiMod.flexiRefusal({ ...rule, flexStartTo: '09:30' }, oneBlock),
    flexiMod.flexiRefusal({ ...rule, coreEnd: '09:00' }, oneBlock),
    flexiMod.flexiRefusal({ ...rule, requiredMinutes: 30 }, oneBlock),
    flexiMod.flexiRefusal({ ...rule, requiredMinutes: 961 }, oneBlock),
    flexiMod.flexiRefusal(rule, [...oneBlock, { startTime: '18:00', endTime: '20:00', endsNextDay: false }]),
    flexiMod.flexiRefusal(rule, [{ startTime: '22:00', endTime: '07:00', endsNextDay: true }]),
  ],
  ['badTime', 'windowOrder', 'coreOrder', 'coreOrder', 'requiredRange', 'requiredRange', 'oneBlock', 'crossesMidnight'],
);

section('Waktu anjal: ukuran sehari (07:00–09:00 masuk, teras 09:00–16:00, 8 jam + rehat 60)');
const day = dateOnlyFromKey('2027-01-05');
const at = (hhmm: string) => timeOnDateOnly(day, hhmm, zone);
const flexiDay = flexiMod.flexiOnDay(day, rule, zone);
const measure = (inAt: string | null, outAt: string | null) => {
  const result = flexiMod.measureFlexi({
    checkIn: inAt === null ? null : at(inAt),
    checkOut: outAt === null ? null : at(outAt),
    breakMinutes: 60,
    nominalEnd: at('17:00'),
    flexi: flexiDay,
  });
  return [result.lateMinutes, result.earlyLeaveMinutes, result.overtimeMinutes, result.workedMinutes, result.shortMinutes];
};
check('07:30–16:30: tepat, tiada lewat/awal/lebih masa, 480 minit', measure('07:30', '16:30'), [0, 0, 0, 480, 0]);
check('09:20–18:20: lewat 20, tamat jangkaan 18:00, lebih masa 20', measure('09:20', '18:20'), [20, 0, 20, 480, 0]);
check('06:30–15:30: masuk sebelum tetingkap tidak dikira, keluar awal 30', measure('06:30', '15:30'), [0, 30, 0, 480, 0]);
check('08:00–15:00: keluar awal 120 (tamat jangkaan 17:00), kurang 120 minit', measure('08:00', '15:00'), [0, 120, 0, 360, 120]);
check('07:00–15:59: sebelum teras tamat, awal 1', measure('07:00', '15:59'), [0, 1, 0, 479, 1]);
check('08:30–17:45: lebih masa dari 17:30 (bukan 17:00): 15', measure('08:30', '17:45'), [0, 0, 15, 495, 0]);
check('masuk tanpa keluar: lewat sahaja', measure('09:05', null), [5, 0, 0, 0, 0]);
check('tiada scan: semua sifar', measure(null, null), [0, 0, 0, 0, 0]);

section('Waktu anjal: tetingkap scan diluaskan, tidak disempitkan');
const block = { start: at('08:00'), end: at('17:00'), breakMinutes: 60, graceBefore: 30, graceAfter: 30 };
const widened = flexiMod.widenForFlexi(block, flexiDay);
check('buka 06:30 (07:00 − 30), tutup 18:30 (09:00 + 9 jam + 30)', [widened.graceBefore, widened.graceAfter], [90, 90]);
const covered = flexiMod.widenForFlexi(block, flexiMod.flexiOnDay(day, { flexStartFrom: '08:00', flexStartTo: '09:00', coreStart: '09:00', coreEnd: '16:00', requiredMinutes: 420 }, zone));
check('pola sudah meliputi tetingkap anjal: tidak berubah', [covered.graceBefore, covered.graceAfter], [30, 30]);
const generous = flexiMod.widenForFlexi({ ...block, graceBefore: 180, graceAfter: 240 }, flexiDay);
check('toleransi besar dikira dari 07:00 dan 18:00, tidak dikurangkan', [generous.graceBefore, generous.graceAfter], [240, 300]);

section('Suis: tarikh mula');
check(
  'mati; hidup tanpa tarikh; hidup sebelum tarikh; hidup pada/selepas tarikh',
  [
    settingsMod.appliesOn('0', '2027-01-01', day),
    settingsMod.appliesOn('1', '', day),
    settingsMod.appliesOn('1', '2027-01-06', day),
    settingsMod.appliesOn('1', '2027-01-05', day),
    settingsMod.appliesOn('1', '2027-01-01', day),
  ],
  [false, false, false, true, true],
);

// ---------------------------------------------------------------------------
section('Enjin dan laluan (DB ujian)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { recomputeRange } = await import('../apps/server/src/attendance/engine.js');
const { shiftRuleRoutes } = await import('../apps/server/src/routes/shift-rules.js');
const prisma = db();

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const today = zonedDateOnly(new Date(), zone);
const D = [10, 9, 8, 7].map((back) => addDateOnlyDays(today, -back));
const [D1, D2, D3, D4] = D as [Date, Date, Date, Date];
const settingsBefore = await prisma.hrModuleSetting.findMany({ where: { module: 'shiftLeave' } });
const roleDefs = {
  ruleAdmin: { 'schedule.workPatterns': ['view', 'edit'] },
  ruleViewer: { 'schedule.workPatterns': ['view'] },
  staff1: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], patterns: [] as number[], periods: [] as number[] };

try {
  for (const when of D) {
    const locked = await prisma.payrollPeriod.findFirst({
      where: { status: { in: ['approved', 'paid', 'closed'] }, fromDate: { lte: when }, toDate: { gte: when } },
    });
    if (locked) throw new Error(`Hari ujian ${dateOnlyKey(when)} sudah dalam tempoh gaji terkunci ${locked.code}`);
  }

  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A2 anjal ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({ data: { employeeNo: `A2F-${who}-${stamp}`, fullName: `Ujian Anjal ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a2f-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }

  const pattern = await prisma.workPattern.create({
    data: {
      name: `Ujian Anjal ${stamp}`,
      timeBlocks: { create: [{ blockOrder: 1, startTime: '08:00', endTime: '17:00', breakMinutes: 60, graceBeforeMinutes: 30, graceAfterMinutes: 30 }] },
    },
  });
  created.patterns.push(pattern.id);
  const split = await prisma.workPattern.create({
    data: {
      name: `Ujian Berpecah ${stamp}`,
      timeBlocks: {
        create: [
          { blockOrder: 1, startTime: '08:00', endTime: '12:00', graceBeforeMinutes: 30, graceAfterMinutes: 30 },
          { blockOrder: 2, startTime: '14:00', endTime: '18:00', graceBeforeMinutes: 30, graceAfterMinutes: 30 },
        ],
      },
    },
  });
  created.patterns.push(split.id);

  const person = await prisma.staff.create({ data: { employeeNo: `A2F-P-${stamp}`, fullName: `Ujian Anjal Pekerja ${stamp}`, workPatternId: pattern.id } });
  created.staff.push(person.id);
  const punch = (when: Date, hhmm: string) =>
    prisma.punch.create({ data: { staffId: person.id, punchAt: timeOnDateOnly(when, hhmm, zone), source: 'terminal', method: 'test' } });
  await punch(D1, '07:30');
  await punch(D1, '16:30');
  await punch(D2, '09:20');
  await punch(D2, '18:20');
  await punch(D3, '07:00');
  await punch(D3, '16:00');
  await punch(D4, '07:30');
  await punch(D4, '16:30');
  const lockedPeriod = await prisma.payrollPeriod.create({
    data: {
      code: `UA2F${stamp}`,
      name: `Ujian kunci A2 ${stamp}`,
      periodYear: D4.getUTCFullYear(),
      periodMonth: D4.getUTCMonth() + 1,
      fromDate: D4,
      toDate: D4,
      paymentDate: D4,
      status: 'closed',
    },
  });
  created.periods.push(lockedPeriod.id);

  const snapshot = async () => {
    await recomputeRange(D1, D4, [person.id]);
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
  const brief = (rows: Awaited<ReturnType<typeof snapshot>>) => rows.map((row) => [row.status, row.late, row.early, row.ot, row.worked]);
  const setSwitch = async (enabled: string, from: string) => {
    for (const [key, value] of [['flexiEnabled', enabled], ['flexiFrom', from]] as const) {
      await prisma.hrModuleSetting.upsert({
        where: { module_key: { module: 'shiftLeave', key } },
        create: { module: 'shiftLeave', key, value },
        update: { value },
      });
    }
    settingsMod.forgetShiftLeaveSettings();
  };

  await setSwitch('0', '');
  const fixed = await snapshot();
  check(
    'peraturan tetap: D1 keluar awal 30, D2 lewat 80 dan 18:20 di luar tetingkap, D3 scan 07:00 di luar tetingkap, D4 seperti D1',
    brief(fixed),
    [
      ['early_leave', 0, 30, 0, 480],
      ['incomplete', 80, 0, 0, 0],
      ['incomplete', 480, 0, 0, 0],
      ['early_leave', 0, 30, 0, 480],
    ],
  );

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
  await app.register(shiftRuleRoutes);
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

  section('  Peraturan pola (laluan)');
  const ruleInput = { enabled: true, ...rule };
  check('tanpa sesi: 401', (await call(null, 'GET', '/api/syif/peraturan')).status, 401);
  check('staf biasa: senarai ditolak 403', (await call('staff1', 'GET', '/api/syif/peraturan')).status, 403);
  check('pemerhati: tulis peraturan ditolak 403', (await call('ruleViewer', 'PUT', `/api/syif/anjal/${pattern.id}`, ruleInput)).status, 403);
  check('pola tidak wujud: 404', (await call('ruleAdmin', 'PUT', '/api/syif/anjal/999999999', ruleInput)).status, 404);
  check('pola dua blok ditolak 409', (await call('ruleAdmin', 'PUT', `/api/syif/anjal/${split.id}`, ruleInput)).status, 409);
  check('minit bekerja 30 ditolak 409', (await call('ruleAdmin', 'PUT', `/api/syif/anjal/${pattern.id}`, { ...ruleInput, requiredMinutes: 30 })).status, 409);
  const saved = await call('ruleAdmin', 'PUT', `/api/syif/anjal/${pattern.id}`, ruleInput);
  check('peraturan disimpan', [saved.status, saved.body.enabled, saved.body.requiredMinutes], [200, true, 480]);
  const listed = await call('ruleViewer', 'GET', '/api/syif/peraturan');
  const listedPattern = (listed.body.patterns as Array<{ id: number; eligible: boolean; rule: { coreEnd: string } | null }>).find((row) => row.id === pattern.id);
  const listedSplit = (listed.body.patterns as Array<{ id: number; eligible: boolean }>).find((row) => row.id === split.id);
  check('pemerhati membaca: peraturan ada, pola dua blok tidak layak', [listed.status, listedPattern?.rule?.coreEnd, listedPattern?.eligible, listedSplit?.eligible], [200, '16:00', true, false]);
  check('suis lalai MATI', [listed.body.settings.flexiEnabled, listed.body.settings.autoShiftEnabled], [false, false]);
  check('jejak audit peraturan', await prisma.auditLog.count({ where: { entityType: 'ShiftFlexiRule', entityId: String(pattern.id) } }), 1);

  const trial = await call('ruleViewer', 'POST', '/api/syif/anjal/cuba', { ...ruleInput, workPatternId: pattern.id, checkIn: '09:20', checkOut: '18:20' });
  check('cubaan: lewat 20, lebih masa 20, tamat jangkaan 18:00', [trial.status, trial.body.lateMinutes, trial.body.overtimeMinutes, trial.body.expectedEnd], [200, 20, 20, '18:00']);

  section('  Suis MATI: keputusan sama seperti sebelum peraturan wujud');
  check('peraturan aktif tetapi suis mati: setiap rekod sama', await snapshot(), fixed);

  section('  Suis HIDUP dari D1');
  await setSwitch('1', dateOnlyKey(D1));
  const flexed = await snapshot();
  check(
    'D1 tepat masa; D2 lewat 20 + lebih masa 20 (keluar 18:20 kini dijumpai); D3 masuk 07:00 kini dijumpai; D4 dalam tempoh gaji ditutup kekal',
    brief(flexed),
    [
      ['on_time', 0, 0, 0, 480],
      ['late', 20, 0, 20, 480],
      ['on_time', 0, 0, 0, 480],
      ['early_leave', 0, 30, 0, 480],
    ],
  );
  check('D4 (tempoh terkunci) sama tepat dengan peraturan tetap', flexed[3], fixed[3]);
  check('D3 masuk dibaca pada 07:00', flexed[2]?.in, timeOnDateOnly(D3, '07:00', zone).toISOString());

  // Semakan bebas F2: di bawah waktu anjal, jam biasa sebelum mula pola (08:00) bukan OT awal.
  const factsMod = await import('../apps/server/src/hr/ot-rules/facts.js');
  const blocksOf = (when: Date) =>
    prisma.attendanceBlock.findMany({
      where: { record: { staffId: person.id, workDate: when } },
      select: { blockOrder: true, scheduledStart: true, scheduledEnd: true, checkInAt: true, checkOutAt: true, overtimeMinutes: true },
    });
  const d3Blocks = await blocksOf(D3);
  check('D3 anjal: mula dicatat 07:00 (awal tetingkap anjal)', d3Blocks[0]?.scheduledStart?.toISOString(), timeOnDateOnly(D3, '07:00', zone).toISOString());
  check('D3 anjal: masuk 07:00 bukan OT awal (dahulu 60 minit)', factsMod.earlyMinutesOf(d3Blocks, 0), 0);

  // Semakan bebas F1: rekod dalam tempoh gaji yang dikunci selepas diukur tidak berubah lagi.
  const lockGuard = await import('../apps/server/src/hr/shift-leave/lock-guard.js');
  const lateLock = await prisma.payrollPeriod.create({
    data: { code: `UA2G${stamp}`, name: `Ujian kunci lewat A2 ${stamp}`, periodYear: D3.getUTCFullYear(), periodMonth: D3.getUTCMonth() + 1, fromDate: D3, toDate: D3, paymentDate: D3, status: 'approved' },
  });
  created.periods.push(lateLock.id);
  lockGuard.forgetLockGuard();
  await setSwitch('0', dateOnlyKey(D1));
  const afterLock = await snapshot();
  check('D3 dikunci selepas diukur anjal, suis dimatikan: rekod kekal (dahulu lewat 60, tidak lengkap)', afterLock[2], flexed[2]);
  check('D1 (tidak dikunci) kembali ke peraturan tetap', afterLock[0], fixed[0]);
  await prisma.payrollPeriod.delete({ where: { id: lateLock.id } });
  created.periods.splice(created.periods.indexOf(lateLock.id), 1);
  lockGuard.forgetLockGuard();

  await setSwitch('1', dateOnlyKey(D2));
  const fromD2 = await snapshot();
  check('bermula D2: D1 kekal peraturan tetap', fromD2[0], fixed[0]);

  section('  Suis MATI semula');
  await setSwitch('0', dateOnlyKey(D1));
  check('semua rekod kembali sama tepat', await snapshot(), fixed);

  section('  Suis (laluan)');
  const yesterday = dateOnlyKey(addDateOnlyDays(today, -1));
  check('pemerhati: tukar suis ditolak 403', (await call('ruleViewer', 'PUT', '/api/syif/peraturan/tetapan', { flexiEnabled: true })).status, 403);
  check('tarikh mula semalam ditolak 409', (await call('ruleAdmin', 'PUT', '/api/syif/peraturan/tetapan', { flexiEnabled: true, flexiFrom: yesterday })).status, 409);
  const on = await call('ruleAdmin', 'PUT', '/api/syif/peraturan/tetapan', { flexiEnabled: true });
  check('dihidupkan tanpa tarikh: bermula hari ini', [on.status, on.body.flexiEnabled, on.body.flexiFrom], [200, true, dateOnlyKey(today)]);
  const off = await call('ruleAdmin', 'PUT', '/api/syif/peraturan/tetapan', { flexiEnabled: false });
  check('dimatikan', [off.status, off.body.flexiEnabled], [200, false]);
  check('jejak audit suis', (await prisma.auditLog.count({ where: { entityType: 'ShiftLeaveSetting', accountId: users.ruleAdmin.accountId } })) >= 2, true);
  check('suis di log aktiviti', (await prisma.activityLog.count({ where: { action: 'shiftLeave.settings', accountId: users.ruleAdmin.accountId } })) >= 2, true);

  section('  Buang peraturan');
  check('pemerhati: buang ditolak 403', (await call('ruleViewer', 'DELETE', `/api/syif/anjal/${pattern.id}`)).status, 403);
  check('dibuang', (await call('ruleAdmin', 'DELETE', `/api/syif/anjal/${pattern.id}`)).status, 200);
  check('dibuang sekali lagi: 404', (await call('ruleAdmin', 'DELETE', `/api/syif/anjal/${pattern.id}`)).status, 404);
  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: created.periods } } });
  await prisma.shiftFlexiRule.deleteMany({ where: { workPatternId: { in: created.patterns } } });
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'shiftLeave' } });
  for (const row of settingsBefore) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  settingsMod.forgetShiftLeaveSettings();
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.workPattern.deleteMany({ where: { id: { in: created.patterns } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  check(
    'kebersihan: tiada staf, pola, tempoh atau tetapan ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: staffIds } } }),
      await prisma.workPattern.count({ where: { id: { in: created.patterns } } }),
      await prisma.payrollPeriod.count({ where: { id: { in: created.periods } } }),
      await prisma.hrModuleSetting.count({ where: { module: 'shiftLeave' } }),
    ],
    [0, 0, 0, settingsBefore.length],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
