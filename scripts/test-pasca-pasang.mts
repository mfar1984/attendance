/**
 * Fixes found on the installed demo site (31 Dec 2026).
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-pasca-pasang.mts
 *
 * 1. Somebody still at work is late or on time, not "incomplete": incomplete is for a block whose
 *    scan window has closed without a check-out, which is also when the missing check-out is raised.
 * 2. Rebuilds of the same day that run at once (the scan worker in the server and the cron job are
 *    separate processes) leave one open finding, not one each.
 * 3. The demo's review queue: duplicates out, findings older than a week answered with a note and
 *    not raised again by a rebuild; overtime in the simulated days ends inside the scan window.
 * 4. The records list names the work pattern of a day with no roster entry.
 * 5. A permission refusal carries its label key, and the screen's helper turns it into English.
 *
 * Against the dev database; everything created is removed.
 */
let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}

const { AttendanceStatus, ExceptionKind, LABELS } = await import('@attendance/shared');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { buildApp } = await import('../apps/server/src/app.js');
const { hashSessionToken, newSessionToken } = await import('../apps/server/src/crypto.js');
const { recomputeDay, recomputeRange } = await import('../apps/server/src/attendance/engine.js');
const { addDateOnlyDays, dateOnlyFromKey, timeOnDateOnly, zonedDateOnly } = await import('../apps/server/src/time.js');
const { DEMO_GRACE_AFTER_MINUTES, SETTLE_AFTER_DAYS, SHIFT_TIMES, simulateDay, tidyExceptions } = await import('./demo/penjana.mts');
const { PEOPLE } = await import('./demo/data-hospital.mts');
const { messageFromKey, setMessageEntries } = await import('../apps/web/src/lib/message-labels.ts');
const EN_TABLES = await import('./translations/en.ts');
/** Every English table merged, as the translation seed does. */
const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_TABLES).filter((value) => typeof value === 'object' && value !== null));

const prisma = db();
const zone = loadEnv().ORG_TIMEZONE;
const stamp = String(Date.now()).slice(-6);
const created = { staff: [] as number[], patterns: [] as number[], roles: [] as number[] };

const makePattern = async (name: string, start: string, end: string, grace: number) => {
  const row = await prisma.workPattern.create({
    data: {
      name: `Ujian Pasca ${name} ${stamp}`,
      timeBlocks: { create: [{ blockOrder: 1, startTime: start, endTime: end, graceBeforeMinutes: grace, graceAfterMinutes: grace }] },
    },
  });
  created.patterns.push(row.id);
  return row;
};
const makeStaff = async (who: string, workPatternId: number | null) => {
  const row = await prisma.staff.create({ data: { employeeNo: `PP-${who}-${stamp}`, fullName: `Ujian Pasca ${who}`, workPatternId } });
  created.staff.push(row.id);
  return row.id;
};
const punch = (staffId: number, at: Date) => prisma.punch.create({ data: { staffId, punchAt: at, source: 'manual', method: 'test' } });
const status = async (staffId: number, day: Date) =>
  (await prisma.attendanceRecord.findUnique({ where: { staffId_workDate: { staffId, workDate: day } }, select: { status: true } }))?.status ?? null;
const openFindings = (staffId: number, kind: string = ExceptionKind.missingCheckOut) =>
  prisma.attendanceException.count({ where: { staffId, kind, resolvedAt: null } });

const app = await buildApp();

try {
  const D = dateOnlyFromKey('2027-01-05');
  const at = (hhmm: string, day = D) => timeOnDateOnly(day, hhmm, zone);
  const office = await makePattern('Pejabat', '07:30', '17:00', 60);

  // ------------------------------------------------------------------ 1. still at work
  console.log('\n1. Masih bekerja: lewat atau tepat masa, bukan "tidak lengkap"');
  const L = await makeStaff('L', office.id);
  await punch(L, at('08:50'));
  await recomputeDay(L, D, false, at('10:00'));
  check('masuk 08:50 (pola 07:30), 10:00: lewat', await status(L, D), AttendanceStatus.late);
  check('10:00: tiada dapatan "tiada imbasan keluar"', await openFindings(L), 0);
  const lateRow = await prisma.attendanceRecord.findUnique({ where: { staffId_workDate: { staffId: L, workDate: D } }, select: { lateMinutes: true } });
  check('minit lewat 80', lateRow?.lateMinutes, 80);
  await recomputeDay(L, D, false, at('17:30'));
  check('17:30 (tetingkap imbasan masih terbuka hingga 18:00): masih lewat', await status(L, D), AttendanceStatus.late);
  await recomputeDay(L, D, false, at('18:01'));
  check('18:01 tanpa imbasan keluar: tidak lengkap', await status(L, D), AttendanceStatus.incomplete);
  check('18:01: satu dapatan "tiada imbasan keluar"', await openFindings(L), 1);

  const O = await makeStaff('O', office.id);
  await punch(O, at('07:20'));
  await recomputeDay(O, D, false, at('09:00'));
  check('masuk 07:20, 09:00: tepat masa', await status(O, D), AttendanceStatus.onTime);
  await punch(O, at('17:05'));
  await recomputeDay(O, D, false, at('17:10'));
  check('keluar 17:05: tepat masa', await status(O, D), AttendanceStatus.onTime);

  // ------------------------------------------------------------------ 2. concurrent rebuilds
  console.log('\n2. Kiraan semula serentak tidak menggandakan dapatan');
  // A day that is over, so the scan window has closed (recomputeRange never goes past today).
  const prev = dateOnlyFromKey('2026-12-15');
  const X = await makeStaff('X', office.id);
  await punch(X, at('07:25', prev));
  for (let round = 1; round <= 3; round += 1) {
    await Promise.all([
      recomputeRange(prev, prev, [X]),
      recomputeRange(prev, prev, [X]),
      recomputeDay(X, prev),
      recomputeDay(X, prev),
      recomputeDay(X, prev),
    ]);
    check(`pusingan ${String(round)}: satu dapatan terbuka`, await openFindings(X), 1);
  }
  await recomputeDay(X, prev);
  await recomputeDay(X, prev);
  check('dua kiraan berturut-turut: masih satu', await openFindings(X), 1);
  check('rekod semalam: tidak lengkap', await status(X, prev), AttendanceStatus.incomplete);

  // ------------------------------------------------------------------ 3. demo review queue
  console.log('\n3. Baris gilir rekod bermasalah demo');
  const today = zonedDateOnly(new Date(), zone);
  const now = new Date();
  const old = addDateOnlyDays(today, -(SETTLE_AFTER_DAYS + 3));
  const recent = addDateOnlyDays(today, -2);
  const T = await makeStaff('T', office.id);
  const finding = (day: Date) => ({ kind: ExceptionKind.missingCheckOut, staffId: T, workDate: day, occurredAt: at('07:25', day), detail: 'ujian' });
  await prisma.attendanceException.createMany({ data: [finding(old), finding(old), finding(recent), finding(recent)] });
  const hr = await prisma.userAccount.findFirst({ select: { id: true } });
  const result = await tidyExceptions([T], hr?.id ?? null, today, now, zone);
  check('2 berganda dibuang, 1 lama diselesaikan, 1 baharu terbuka', result, { duplicates: 2, settled: 1, open: 1 });
  const settledRow = await prisma.attendanceException.findFirst({ where: { staffId: T, workDate: old }, select: { resolvedAt: true, resolvedBy: true, resolutionNote: true } });
  check('diselesaikan pagi esoknya 10:30, oleh akaun HR, dengan catatan', [
    settledRow?.resolvedAt?.toISOString(),
    settledRow?.resolvedBy,
    (settledRow?.resolutionNote ?? '').length > 0,
  ], [timeOnDateOnly(addDateOnlyDays(old, 1), '10:30', zone).toISOString(), hr?.id ?? null, true]);
  check('larian kedua tiada perubahan', await tidyExceptions([T], hr?.id ?? null, today, now, zone), { duplicates: 0, settled: 0, open: 1 });
  check('staf lain tidak disentuh', (await tidyExceptions([], null, today, now, zone)).settled, 0);
  // Two identical rows of a kind the engine does not derive are two events, not a duplicate.
  const scanTwice = { kind: ExceptionKind.duplicateScan, staffId: T, workDate: recent, occurredAt: at('07:26', recent), detail: 'ujian' };
  await prisma.attendanceException.createMany({ data: [scanTwice, scanTwice] });
  check('jenis yang tidak diterbitkan enjin: tidak dianggap berganda', (await tidyExceptions([T], hr?.id ?? null, today, now, zone)).duplicates, 0);
  check('kedua-dua baris imbasan berulang kekal', await openFindings(T, ExceptionKind.duplicateScan), 2);

  // A rebuild of the answered day does not open it again.
  const R = await makeStaff('R', office.id);
  const answeredDay = addDateOnlyDays(today, -(SETTLE_AFTER_DAYS + 2));
  await punch(R, at('07:25', answeredDay));
  await recomputeDay(R, answeredDay);
  check('hari lama: satu dapatan sebelum dikemas', await openFindings(R), 1);
  await tidyExceptions([R], hr?.id ?? null, today, now, zone);
  await recomputeRange(answeredDay, answeredDay, [R]);
  check('selepas dikemas dan dikira semula: tiada yang terbuka semula', await openFindings(R), 0);

  // Overtime in the simulated days ends inside the scan window.
  let otDays = 0;
  let outside = 0;
  for (const [index, person] of PEOPLE.entries()) {
    for (let offset = 0; offset < 120; offset += 1) {
      const date = addDateOnlyDays(dateOnlyFromKey('2026-09-01'), offset);
      for (const shift of ['O', 'P', 'S', 'M'] as const) {
        const result = simulateDay(index, person, date, shift, { tz: zone, today });
        if (!result.overtime) continue;
        otDays += 1;
        const times = SHIFT_TIMES[shift];
        const end = timeOnDateOnly(times.nextDay ? addDateOnlyDays(date, 1) : date, times.end, zone);
        const first = result.scans[0]?.at;
        const out = result.scans.find((scan) => scan.direction === 'out')?.at;
        // Flexi days end nine hours after the check-in; every other day at the block's end.
        const flexi = person.dept === 'PEN' && shift === 'O';
        const limit = flexi && first ? Math.max(end.getTime(), first.getTime() + 9 * 3_600_000) : end.getTime();
        if (!out || out.getTime() > limit + DEMO_GRACE_AFTER_MINUTES * 60_000) outside += 1;
      }
    }
  }
  check(`hari OT simulasi (${String(otDays)}) semuanya keluar dalam tetingkap imbasan`, [otDays > 100, outside], [true, 0]);

  // ------------------------------------------------------------------ 4 and 5: the API
  console.log('\n4. Rekod Kehadiran menamakan pola kerja');
  const sessionFor = async (label: string, permissions: Record<string, string[]>) => {
    const role = await prisma.role.create({ data: { name: `ujian-pasca-${label}-${stamp}`, permissions } });
    created.roles.push(role.id);
    const staffId = await makeStaff(`AK${label.toUpperCase()}`, null);
    const account = await prisma.userAccount.create({
      data: { staffId, accountType: 'admin', status: 'active', email: `ujian-pasca-${label}-${stamp}@contoh.local`, roleId: role.id },
    });
    const token = newSessionToken();
    await prisma.session.create({ data: { tokenHash: hashSessionToken(token), accountId: account.id, expiresAt: new Date(Date.now() + 3_600_000) } });
    return `attendance_session=${token}`;
  };
  const viewer = await sessionFor('lihat', { 'attendance.records': ['view'] });
  const list = await app.inject({ method: 'GET', url: `/api/attendance/records?from=2027-01-05&to=2027-01-05&search=PP-L-${stamp}`, headers: { cookie: viewer } });
  const body = list.json() as { rows?: Array<{ staff: { workPattern?: { name: string } | null }; shift: unknown }> };
  check('200', list.statusCode, 200);
  check('tiada syif dijadual, nama pola kerja dihantar', [body.rows?.[0]?.shift ?? null, body.rows?.[0]?.staff.workPattern?.name], [null, office.name]);

  console.log('\n5. Mesej kebenaran mengikut bahasa paparan');
  const none = await sessionFor('tiada', { dashboard: ['view'] });
  const refused = await app.inject({ method: 'GET', url: '/api/attendance/records', headers: { cookie: none } });
  const refusal = refused.json() as { error: string; code: string; messageKey?: string; messageParams?: Record<string, string> };
  check('403 dengan kunci mesej', [refused.statusCode, refusal.code, refusal.messageKey], [403, 'forbidden', 'error.forbidden.permission']);
  check('teks asal masih dihantar (Bahasa Melayu)', refusal.error.startsWith('Peranan anda tiada kebenaran'), true);
  check('parameter ialah kunci label', Object.values(refusal.messageParams ?? {}).every((value) => value in LABELS), true);

  setMessageEntries(Object.fromEntries(Object.entries(EN).map(([key, text]) => [key, { text }])));
  const english = messageFromKey(refusal.messageKey ?? '', refusal.messageParams);
  check('paparan Inggeris: mesej dalam bahasa Inggeris', english?.startsWith('Your role does not have the "View" permission for '), true);
  check('nama skrin juga diterjemah', english?.includes('Peranan') === false && english.endsWith(EN[refusal.messageParams?.['screen'] ?? ''] ?? '?'), true);
  setMessageEntries({});
  check('tanpa kamus: teks asal registri', messageFromKey(refusal.messageKey ?? '', refusal.messageParams), refusal.error);
  check('kunci tidak dikenali: null (skrin guna teks pelayan)', messageFromKey('tiada.kunci.ini', {}), null);

  const plain = await app.inject({ method: 'GET', url: '/api/attendance/records' });
  const plainBody = plain.json() as { code: string; messageKey?: string };
  check('tanpa sesi: 401 dengan kunci mesej', [plain.statusCode, plainBody.messageKey], [401, 'error.unauthorized.default']);

  const missing = Object.keys(LABELS).filter((key) => key.startsWith('error.forbidden.') || key.startsWith('error.unauthorized.') || key === 'records.row.working' || key === 'records.detail.pattern').filter((key) => !(key in EN));
  check('label baharu ada terjemahan Inggeris', missing, []);
} finally {
  await app.close();
  await prisma.attendanceException.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.attendanceRecord.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.punch.deleteMany({ where: { staffId: { in: created.staff } } });
  const accounts = (await prisma.userAccount.findMany({ where: { staffId: { in: created.staff } }, select: { id: true } })).map((row) => row.id);
  await prisma.session.deleteMany({ where: { accountId: { in: accounts } } });
  await prisma.userAccount.deleteMany({ where: { id: { in: accounts } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  await prisma.workPattern.deleteMany({ where: { id: { in: created.patterns } } });
  check(
    'kebersihan: tiada staf, peranan atau pola ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: created.staff } } }),
      await prisma.role.count({ where: { id: { in: created.roles } } }),
      await prisma.workPattern.count({ where: { id: { in: created.patterns } } }),
    ],
    [0, 0, 0],
  );
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
