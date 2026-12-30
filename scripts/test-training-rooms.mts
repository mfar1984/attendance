/**
 * Pusingan 4A (2) and (3): training with certificates, and room booking.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-training-rooms.mts
 *
 * The pure rules (expiry dates, states, attendance rate, booking windows), then the real routes
 * against the dev database through `inject`: permissions, cross-access between staff, capacity,
 * issuing certificates twice at once, and two people booking the same slot at once. Test rows are
 * created and removed here; the reminder setting is put back as it was.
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

const { addDateOnlyDays, dateOnlyFromKey, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const zone = loadEnv().ORG_TIMEZONE;
const d = (key: string) => dateOnlyFromKey(key);
const key = (date: Date) => date.toISOString().slice(0, 10);
const todayDate = zonedDateOnly(new Date(), zone);
const dayFromToday = (days: number) => key(addDateOnlyDays(todayDate, days));

// ---------------------------------------------------------------------------
section('Latihan: peraturan tulen');
const training = await import('../apps/server/src/hr/training.js');
const expiry = (issued: string, months: number | null) => {
  const result = training.certificateExpiry(d(issued), months);
  return result === null ? null : key(result);
};
check('24 bulan dari 15 Jan 2027 tamat 14 Jan 2029', expiry('2027-01-15', 24), '2029-01-14');
check('1 bulan dari 31 Jan: hujung Februari tolak sehari', expiry('2027-01-31', 1), '2027-02-27');
check('12 bulan dari 29 Feb 2028 (lompat): 27 Feb 2029', expiry('2028-02-29', 12), '2029-02-27');
check('12 bulan dari 1 Mac 2027: 29 Feb 2028 (tahun lompat)', expiry('2027-03-01', 12), '2028-02-29');
check('36 bulan merentas tahun', expiry('2026-11-30', 36), '2029-11-29');
check('tiada tempoh: tiada tarikh tamat', [expiry('2027-01-15', null), expiry('2027-01-15', 0)], [null, null]);
const today = d('2027-01-05');
check(
  'keadaan sijil: semalam tamat, hari ini dan +60 hampir tamat, +61 sah, tiada tarikh',
  [
    training.certificateState(d('2027-01-04'), today, 60),
    training.certificateState(d('2027-01-05'), today, 60),
    training.certificateState(d('2027-03-06'), today, 60),
    training.certificateState(d('2027-03-07'), today, 60),
    training.certificateState(null, today, 60),
  ],
  ['expired', 'expiring', 'expiring', 'valid', 'noExpiry'],
);
check('hari berbaki', [training.daysUntil(d('2027-01-15'), today), training.daysUntil(d('2027-01-01'), today)], [10, -4]);
check(
  'tarikh sesi: tamat sebelum mula, 61 hari ditolak, 60 hari dibenarkan',
  [
    training.sessionDatesRefusal(d('2027-01-10'), d('2027-01-09')),
    training.sessionDatesRefusal(d('2027-01-01'), d('2027-03-03')),
    training.sessionDatesRefusal(d('2027-01-01'), d('2027-03-02')),
  ],
  ['endBeforeStart', 'tooLong', null],
);
check(
  'kehadiran: sesi batal, belum bermula; "berdaftar" sentiasa boleh',
  [
    training.attendanceRefusal({ status: 'cancelled', startsOn: d('2027-01-01') }, 'attended', today),
    training.attendanceRefusal({ status: 'scheduled', startsOn: d('2027-01-06') }, 'attended', today),
    training.attendanceRefusal({ status: 'scheduled', startsOn: d('2027-01-05') }, 'attended', today),
    training.attendanceRefusal({ status: 'cancelled', startsOn: d('2027-01-06') }, 'registered', today),
  ],
  ['cancelled', 'notStarted', null, null],
);
check('tempat berbaki', [training.seatsLeft(null, 5), training.seatsLeft(3, 1), training.seatsLeft(2, 5)], [null, 2, 0]);
check(
  'penerima sijil: hadir sahaja, dan bukan yang sudah ada',
  training.certificateRecipients(
    [
      { staffId: 1, status: 'attended' },
      { staffId: 2, status: 'absent' },
      { staffId: 3, status: 'attended' },
      { staffId: 4, status: 'excused' },
    ],
    [3],
  ),
  [1],
);
check(
  'kadar hadir: hadir ÷ (hadir + tidak hadir), dikecualikan tidak dikira',
  [
    training.attendanceRate([{ status: 'attended' }, { status: 'attended' }, { status: 'absent' }, { status: 'excused' }, { status: 'registered' }]),
    training.attendanceRate([{ status: 'excused' }]),
  ],
  [66.7, null],
);
check('hari peringatan: nilai pelik kembali ke 60', [training.parseWarnDays('30'), training.parseWarnDays('0'), training.parseWarnDays('366'), training.parseWarnDays('x'), training.parseWarnDays(undefined)], [30, 60, 60, 60, 60]);

section('Bilik: peraturan tulen');
const rooms = await import('../apps/server/src/hr/rooms.js');
const at = (iso: string) => new Date(iso);
check(
  'pertembungan: bertindih ya, bersentuh tidak',
  [
    rooms.overlaps({ startsAt: at('2027-01-05T01:00Z'), endsAt: at('2027-01-05T02:00Z') }, { startsAt: at('2027-01-05T01:30Z'), endsAt: at('2027-01-05T02:30Z') }),
    rooms.overlaps({ startsAt: at('2027-01-05T01:00Z'), endsAt: at('2027-01-05T02:00Z') }, { startsAt: at('2027-01-05T02:00Z'), endsAt: at('2027-01-05T03:00Z') }),
    rooms.overlaps({ startsAt: at('2027-01-05T01:00Z'), endsAt: at('2027-01-05T05:00Z') }, { startsAt: at('2027-01-05T02:00Z'), endsAt: at('2027-01-05T03:00Z') }),
  ],
  [true, false, true],
);
const window = rooms.bookingWindow('2027-01-05', '09:00', '10:30', 'Asia/Kuala_Lumpur');
check('waktu tempatan 09:00–10:30 MYT = 01:00–02:30 UTC', [window.startsAt.toISOString(), window.endsAt.toISOString()], ['2027-01-05T01:00:00.000Z', '2027-01-05T02:30:00.000Z']);
const now = at('2027-01-05T00:00:00Z');
const refusal = (start: string, end: string, day = '2027-01-05') => {
  const w = rooms.bookingWindow(day, start, end, 'Asia/Kuala_Lumpur');
  return rooms.bookingRefusal({ start, end, ...w, now });
};
check(
  'tempahan: format, tamat sebelum mula, 10 minit, 13 jam, berlalu, terlalu jauh, sah',
  [refusal('9:00', '10:00'), refusal('10:00', '09:00'), refusal('09:00', '09:10'), refusal('07:00', '20:00'), refusal('07:00', '07:30'), refusal('09:00', '10:00', '2027-07-20'), refusal('09:00', '10:00')],
  ['badTime', 'endBeforeStart', 'tooShort', 'tooLong', 'past', 'tooFar', null],
);
check('batal: yang sudah tamat atau sudah batal tidak boleh', [rooms.cancellable({ status: 'confirmed', endsAt: at('2027-01-05T01:00Z') }, now), rooms.cancellable({ status: 'confirmed', endsAt: at('2027-01-04T23:00Z') }, now), rooms.cancellable({ status: 'cancelled', endsAt: at('2027-01-05T01:00Z') }, now)], [true, false, false]);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { trainingRoutes, expiringCertificates } = await import('../apps/server/src/routes/training.js');
const { roomRoutes } = await import('../apps/server/src/routes/rooms.js');
const { alertRoutes } = await import('../apps/server/src/routes/alerts.js');
const prisma = db();

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const crud = ['create', 'view', 'edit', 'delete'];
const roleDefs = {
  hr: { 'hr.training': crud, 'hr.trainingCourses': crud, 'hr.certificates': crud },
  trainer: { 'hr.training': ['view', 'edit'] },
  viewer: { 'hr.training': ['view'] },
  certViewer: { 'hr.certificates': ['view'] },
  roomAdmin: { 'schedule.rooms': crud },
  booker: { 'schedule.roomBookings': ['create', 'view'] },
  canceller: { 'schedule.roomBookings': ['view', 'edit'] },
  staff1: {},
  staff2: {},
  staff3: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], courses: [] as number[], sessions: [] as number[], rooms: [] as number[] };
const priorWarn = await prisma.hrModuleSetting.findUnique({ where: { module_key: { module: 'training', key: 'certificateWarnDays' } } });

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian 4A latihan ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({ data: { employeeNo: `A4T-${who}-${stamp}`, fullName: `Ujian Latihan ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a4t-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: who.startsWith('staff') ? 'staff' : 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }
  const inactive = await prisma.staff.create({ data: { employeeNo: `A4T-off-${stamp}`, fullName: `Ujian Latihan tidak aktif ${stamp}`, active: false } });
  created.staff.push(inactive.id);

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
  await app.register(trainingRoutes);
  await app.register(roomRoutes);
  await app.register(alertRoutes);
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
  const bell = async (who: Who) => {
    const reply = await call(who, 'GET', '/api/alerts');
    const list = (Array.isArray(reply.body) ? reply.body : (reply.body.alerts ?? [])) as Array<{ id: string; count?: number }>;
    return (id: string) => list.find((alert) => alert.id === id)?.count ?? 0;
  };

  // ================================================================== training
  section('  Kursus');
  check('staf biasa: kursus ditolak', (await call('staff1', 'GET', '/api/latihan/kursus')).status, 403);
  check('jurulatih tanpa skrin kursus: ditolak', (await call('trainer', 'POST', '/api/latihan/kursus', { title: 'x' })).status, 403);
  const course = await call('hr', 'POST', '/api/latihan/kursus', { title: `Ujian BLS ${stamp}`, provider: 'Unit Latihan', certificateMonths: 24 });
  check('kursus dicipta', course.status, 200);
  created.courses.push(course.body.id);
  const courseId = course.body.id as number;

  section('  Sesi dan peserta');
  const sessionInput = { courseId, startsOn: dayFromToday(-2), endsOn: dayFromToday(-1), location: 'Bilik Latihan', trainer: 'Penceramah Ujian', capacity: 2 };
  check('tarikh tamat sebelum mula ditolak', (await call('hr', 'POST', '/api/latihan/sesi', { ...sessionInput, endsOn: dayFromToday(-3) })).status, 409);
  check('sesi lebih 60 hari ditolak', (await call('hr', 'POST', '/api/latihan/sesi', { ...sessionInput, endsOn: dayFromToday(60) })).status, 409);
  check('pemerhati (Lihat sahaja): cipta sesi ditolak', (await call('viewer', 'POST', '/api/latihan/sesi', sessionInput)).status, 403);
  const session = await call('hr', 'POST', '/api/latihan/sesi', sessionInput);
  check('sesi dicipta, status dijadualkan', [session.status, session.body.status], [200, 'scheduled']);
  const sessionId = session.body.id as number;
  created.sessions.push(sessionId);
  check('peserta tidak aktif ditolak', (await call('trainer', 'POST', `/api/latihan/sesi/${sessionId}/peserta`, { staffIds: [inactive.id] })).status, 404);
  check('daftar dua peserta', (await call('trainer', 'POST', `/api/latihan/sesi/${sessionId}/peserta`, { staffIds: [users.staff1.staffId, users.staff2.staffId] })).body.added, 2);
  check('daftar semula orang sama: tiada tambahan', (await call('trainer', 'POST', `/api/latihan/sesi/${sessionId}/peserta`, { staffIds: [users.staff1.staffId] })).body.added, 0);
  check('melebihi had peserta ditolak', (await call('trainer', 'POST', `/api/latihan/sesi/${sessionId}/peserta`, { staffIds: [users.staff3.staffId] })).status, 409);
  check('had dikurangkan bawah bilangan berdaftar ditolak', (await call('hr', 'PUT', `/api/latihan/sesi/${sessionId}`, { ...sessionInput, capacity: 1 })).status, 409);

  const tight = await call('hr', 'POST', '/api/latihan/sesi', { ...sessionInput, capacity: 1 });
  created.sessions.push(tight.body.id);
  const race = await Promise.all(
    (['staff1', 'staff2', 'staff3'] as const).map((who) => call('trainer', 'POST', `/api/latihan/sesi/${tight.body.id}/peserta`, { staffIds: [users[who].staffId] })),
  );
  check('tiga penambahan serentak ke tempat terakhir: satu berjaya, dua ditolak', race.map((r) => r.status).sort(), [200, 409, 409]);
  check('sesi itu ada tepat seorang peserta', await prisma.trainingAttendee.count({ where: { sessionId: tight.body.id } }), 1);

  section('  Kehadiran dan sijil');
  const future = await call('hr', 'POST', '/api/latihan/sesi', { ...sessionInput, startsOn: dayFromToday(10), endsOn: dayFromToday(10) });
  created.sessions.push(future.body.id);
  await call('trainer', 'POST', `/api/latihan/sesi/${future.body.id}/peserta`, { staffIds: [users.staff1.staffId] });
  check('kehadiran sesi akan datang ditolak', (await call('trainer', 'POST', `/api/latihan/sesi/${future.body.id}/kehadiran`, { marks: [{ staffId: users.staff1.staffId, status: 'attended' }] })).status, 409);
  check('sesi akan datang tidak boleh ditanda selesai', (await call('hr', 'PUT', `/api/latihan/sesi/${future.body.id}`, { ...sessionInput, startsOn: dayFromToday(10), endsOn: dayFromToday(10), status: 'completed' })).status, 409);
  check('pemerhati: tanda kehadiran ditolak', (await call('viewer', 'POST', `/api/latihan/sesi/${sessionId}/kehadiran`, { marks: [{ staffId: users.staff1.staffId, status: 'attended' }] })).status, 403);
  check(
    'tanda hadir dan tidak hadir',
    (await call('trainer', 'POST', `/api/latihan/sesi/${sessionId}/kehadiran`, { marks: [{ staffId: users.staff1.staffId, status: 'attended' }, { staffId: users.staff2.staffId, status: 'absent' }] })).status,
    200,
  );
  check('sijil sebelum sesi selesai ditolak', (await call('hr', 'POST', `/api/latihan/sesi/${sessionId}/sijil`)).status, 409);
  check('tanda sesi selesai', (await call('hr', 'PUT', `/api/latihan/sesi/${sessionId}`, { ...sessionInput, status: 'completed' })).status, 200);
  check('jurulatih tanpa kebenaran sijil: keluarkan ditolak', (await call('trainer', 'POST', `/api/latihan/sesi/${sessionId}/sijil`)).status, 403);
  const issue = await Promise.all([call('hr', 'POST', `/api/latihan/sesi/${sessionId}/sijil`), call('hr', 'POST', `/api/latihan/sesi/${sessionId}/sijil`)]);
  check('dua klik serentak: satu sijil sahaja dikeluarkan', [issue.map((r) => r.status), issue.map((r) => r.body.issued).sort()], [[200, 200], [0, 1]]);
  const certs = await prisma.staffCertificate.findMany({ where: { sessionId } });
  check('sijil hanya untuk yang hadir', certs.map((c) => c.staffId), [users.staff1.staffId]);
  check('sijil bertarikh hari akhir sesi, tamat 24 bulan tolak sehari', [key(certs[0]!.issuedOn), key(certs[0]!.expiresOn!)], [sessionInput.endsOn, expiry(sessionInput.endsOn, 24)]);
  check('peserta yang ada sijil tidak boleh dikeluarkan', (await call('trainer', 'DELETE', `/api/latihan/sesi/${sessionId}/peserta/${users.staff1.staffId}`)).status, 409);
  check('sesi dengan kehadiran tidak boleh dipadam', (await call('hr', 'DELETE', `/api/latihan/sesi/${sessionId}`)).status, 409);
  check('kursus yang digunakan tidak boleh dipadam', (await call('hr', 'DELETE', `/api/latihan/kursus/${courseId}`)).status, 409);

  section('  Sijil manual, keadaan dan peringatan');
  check('tarikh dikeluarkan pada masa hadapan ditolak', (await call('hr', 'POST', '/api/latihan/sijil', { staffId: users.staff2.staffId, title: 'X', issuedOn: dayFromToday(1) })).status, 409);
  check('tamat sebelum dikeluarkan ditolak', (await call('hr', 'POST', '/api/latihan/sijil', { staffId: users.staff2.staffId, title: 'X', issuedOn: dayFromToday(-5), expiresOn: dayFromToday(-6) })).status, 409);
  const soon = await call('hr', 'POST', '/api/latihan/sijil', { staffId: users.staff2.staffId, title: `Ujian Pemadam Api ${stamp}`, issuedOn: dayFromToday(-300), expiresOn: dayFromToday(40) });
  const old = await call('hr', 'POST', '/api/latihan/sijil', { staffId: users.staff2.staffId, title: `Ujian Lama ${stamp}`, issuedOn: dayFromToday(-800), expiresOn: dayFromToday(-3) });
  check('dua sijil manual', [soon.status, old.status], [200, 200]);
  check('pemegang sijil tidak boleh ditukar', (await call('hr', 'PUT', `/api/latihan/sijil/${soon.body.id}`, { staffId: users.staff1.staffId, title: 'X', issuedOn: dayFromToday(-300) })).status, 409);
  const ofStaff2 = await call('certViewer', 'GET', `/api/latihan/sijil?staffId=${users.staff2.staffId}`);
  check('keadaan: tamat 40 hari lagi = hampir tamat (60 hari), semalam-semalam = tamat', (ofStaff2.body.items as Array<{ id: number; state: string; daysLeft: number }>).map((row) => [row.id === soon.body.id ? 'soon' : 'old', row.state]).sort(), [['old', 'expired'], ['soon', 'expiring']]);
  check('penapis keadaan', ((await call('certViewer', 'GET', `/api/latihan/sijil?staffId=${users.staff2.staffId}&state=expired`)).body.items as unknown[]).length, 1);
  check('pemerhati sijil: ubah tetapan ditolak', (await call('certViewer', 'PUT', '/api/latihan/tetapan', { warnDays: 30 })).status, 403);
  check('hari peringatan ditukar ke 30', (await call('hr', 'PUT', '/api/latihan/tetapan', { warnDays: 30 })).body.warnDays, 30);
  const after30 = await call('certViewer', 'GET', `/api/latihan/sijil?staffId=${users.staff2.staffId}&state=valid`);
  check('dengan 30 hari, sijil 40 hari lagi kembali sah', (after30.body.items as Array<{ id: number }>).map((row) => row.id), [soon.body.id]);
  await call('hr', 'PUT', '/api/latihan/tetapan', { warnDays: 60 });
  const bellStaff2 = await bell('staff2');
  const bellStaff1 = await bell('staff1');
  const bellCerts = await bell('certViewer');
  check('loceng staf 2: satu sijil sendiri hampir tamat', bellStaff2('certificate.mine'), 1);
  check('loceng staf 1: tiada (sijilnya sah 24 bulan)', bellStaff1('certificate.mine'), 0);
  check('loceng pemerhati sijil = kiraan semua sijil hampir tamat staf aktif', bellCerts('certificate.expiring'), await expiringCertificates());
  check('loceng staf biasa tidak menunjukkan kiraan semua sijil', bellStaff2('certificate.expiring'), 0);

  section('  Akses silang dan pandangan sendiri');
  check('staf biasa: senarai sijil ditolak', (await call('staff2', 'GET', '/api/latihan/sijil')).status, 403);
  check('staf biasa: sesi ditolak', (await call('staff2', 'GET', `/api/latihan/sesi/${sessionId}`)).status, 403);
  const mine1 = await call('staff1', 'GET', '/api/saya/latihan');
  const mine2 = await call('staff2', 'GET', '/api/saya/latihan');
  const ownSession = (mine1.body.sessions as Array<{ id: number; status: string; sessionStatus: string }>).find((row) => row.id === sessionId);
  check('staf 1: status kehadiran dan status sesi berasingan', [ownSession?.status, ownSession?.sessionStatus], ['attended', 'completed']);
  check('staf 1: sijil sendiri sahaja', (mine1.body.certificates as Array<{ title: string }>).map((row) => row.title), [`Ujian BLS ${stamp}`]);
  check('staf 2: tidak hadir, dua sijilnya sendiri, tiada sijil staf 1', [(mine2.body.sessions as Array<{ id: number; status: string }>).find((row) => row.id === sessionId)?.status, (mine2.body.certificates as unknown[]).length, JSON.stringify(mine2.body.certificates).includes('BLS')], ['absent', 2, false]);
  // MySQL puts NULL first in an ascending sort; a certificate with no expiry belongs at the end,
  // and in the HR list (capped at 1000 rows) it must not push the lapsing ones out.
  const forever = await call('hr', 'POST', '/api/latihan/sijil', { staffId: users.staff2.staffId, title: `Ujian Tanpa Tamat ${stamp}`, issuedOn: dayFromToday(-30) });
  check('sijil tanpa tarikh tamat direkod', forever.status, 200);
  const ordered = (await call('staff2', 'GET', '/api/saya/latihan')).body.certificates as Array<{ title: string; state: string }>;
  check('sijil sendiri: paling awal tamat di atas, tiada tamat di bawah', ordered.map((row) => row.state), ['expired', 'expiring', 'noExpiry']);
  const hrOrdered = (await call('hr', 'GET', `/api/latihan/sijil?search=${encodeURIComponent(stamp)}`)).body.items as Array<{ state: string }>;
  check('senarai sijil HR: tiada tamat di bawah', hrOrdered.at(-1)?.state, 'noExpiry');

  section('  Laporan');
  const report = await call('viewer', 'GET', `/api/latihan/laporan?from=${dayFromToday(-3)}&to=${dayFromToday(30)}`);
  const row = (report.body.courses as Array<Record<string, unknown>>).find((entry) => entry.courseId === courseId);
  check('laporan kursus: 3 sesi, 4 berdaftar, 1 hadir, 1 tidak hadir, kadar 50%, 1 orang terlatih', [row?.sessions, row?.registered, row?.attended, row?.absent, row?.rate, row?.people], [3, 4, 1, 1, 50, 1]);
  check('pemerhati tanpa kebenaran sijil: ringkasan sijil tidak diberi', report.body.certificates, null);
  check('pengurus sijil: ringkasan sijil diberi', typeof (await call('hr', 'GET', '/api/latihan/laporan')).body.certificates?.expiring, 'number');
  await call('hr', 'PUT', `/api/latihan/sesi/${future.body.id}`, { ...sessionInput, startsOn: dayFromToday(10), endsOn: dayFromToday(10), status: 'cancelled' });
  const afterCancel = await call('viewer', 'GET', `/api/latihan/laporan?from=${dayFromToday(-3)}&to=${dayFromToday(30)}`);
  check('sesi dibatalkan tidak dikira', (afterCancel.body.courses as Array<Record<string, unknown>>).find((entry) => entry.courseId === courseId)?.sessions, 2);

  // ================================================================== rooms
  section('  Bilik');
  check('staf biasa: urus bilik ditolak', (await call('staff1', 'POST', '/api/bilik', { name: 'x' })).status, 403);
  const room = await call('roomAdmin', 'POST', '/api/bilik', { name: `Ujian Bilik Mesyuarat ${stamp}`, capacity: 6, facilities: 'Projektor' });
  check('bilik dicipta', room.status, 200);
  created.rooms.push(room.body.id);
  const roomId = room.body.id as number;
  check('nama bilik berulang ditolak', (await call('roomAdmin', 'POST', '/api/bilik', { name: `Ujian Bilik Mesyuarat ${stamp}` })).status, 409);
  const spare = await call('roomAdmin', 'POST', '/api/bilik', { name: `Ujian Bilik Kosong ${stamp}`, active: false });
  created.rooms.push(spare.body.id);

  section('  Tempahan dan pertembungan');
  const day = dayFromToday(3);
  const book = (who: Who, start: string, end: string, extra: Record<string, unknown> = {}) =>
    call(who, 'POST', '/api/saya/bilik', { roomId, date: day, start, end, title: `Mesyuarat ${who} ${start}`, ...extra });
  const first = await book('staff1', '09:00', '10:00');
  check('staf 1 menempah 09:00–10:00', first.status, 200);
  const clash = await book('staff2', '09:30', '10:30');
  check('staf 2 bertindih 09:30–10:30 ditolak dengan kod', [clash.status, clash.body.code], [409, 'BOOKING_CLASH']);
  check('bersentuh 10:00–11:00 dibenarkan', (await book('staff2', '10:00', '11:00')).status, 200);
  check('meliputi keseluruhan 08:00–12:00 ditolak', (await book('staff3', '08:00', '12:00')).status, 409);
  check('hadirin melebihi muatan ditolak', (await book('staff3', '13:00', '13:30', { attendees: 7 })).status, 409);
  check('bilik tidak aktif ditolak', (await call('staff3', 'POST', '/api/saya/bilik', { roomId: spare.body.id, date: day, start: '09:00', end: '10:00', title: 'x' })).status, 404);
  check('semalam ditolak', (await call('staff3', 'POST', '/api/saya/bilik', { roomId, date: dayFromToday(-1), start: '09:00', end: '10:00', title: 'x' })).status, 409);
  check('200 hari ke hadapan ditolak', (await call('staff3', 'POST', '/api/saya/bilik', { roomId, date: dayFromToday(200), start: '09:00', end: '10:00', title: 'x' })).status, 409);
  check('10 minit ditolak', (await book('staff3', '13:00', '13:10')).status, 409);

  section('  Dua (dan tiga) orang menempah serentak');
  const slots: Array<[string, string]> = [['14:00', '15:00'], ['15:00', '15:30'], ['15:30', '16:30'], ['16:30', '17:00'], ['17:00', '18:00']];
  let rounds = 0;
  for (const [start, end] of slots) {
    const replies = await Promise.all((['staff1', 'staff2', 'staff3'] as const).map((who) => book(who, start, end)));
    if (JSON.stringify(replies.map((r) => r.status).sort()) === JSON.stringify([200, 409, 409])) rounds += 1;
  }
  check('lima pusingan, setiap satu: tepat satu berjaya dan dua ditolak', rounds, 5);
  const confirmed = await prisma.roomBooking.findMany({ where: { roomId, status: 'confirmed' }, orderBy: { startsAt: 'asc' } });
  const overlapping = confirmed.some((a, index) => confirmed.slice(index + 1).some((b) => rooms.overlaps(a, b)));
  check('dalam DB: tiada dua tempahan sah yang bertindih', [confirmed.length, overlapping], [7, false]);

  section('  Privasi kalendar');
  const view2 = await call('staff2', 'GET', `/api/saya/bilik?from=${day}&to=${day}`);
  const busy = view2.body.busy as Array<Record<string, unknown>>;
  const others = busy.filter((slot) => slot.mine === false);
  check('tempahan orang lain: masa sahaja, tiada tajuk, nama atau id', [others.length > 0, others.every((slot) => Object.keys(slot).sort().join() === 'endsAt,mine,roomId,startsAt')], [true, true]);
  check('teks tajuk dan nama staf 1 tidak ada dalam respons staf 2', [JSON.stringify(view2.body).includes('Mesyuarat staff1'), JSON.stringify(view2.body).includes(users.staff1.fullName)], [false, false]);
  check('tempahan sendiri bertajuk', busy.some((slot) => slot.mine === true && slot.title === 'Mesyuarat staff2 10:00'), true);
  check('julat lebih 62 hari ditolak', (await call('staff2', 'GET', `/api/saya/bilik?from=${day}&to=${dayFromToday(80)}`)).status, 409);
  check('staf biasa: kalendar penuh ditolak', (await call('staff1', 'GET', '/api/bilik/tempahan')).status, 403);
  const full = await call('booker', 'GET', `/api/bilik/tempahan?from=${day}&to=${day}&roomId=${roomId}`);
  check('kalendar penuh (kebenaran Lihat): tajuk dan nama', (full.body.items as Array<{ title: string; staff: { fullName: string } }>).some((item) => item.title === `Mesyuarat staff1 09:00` && item.staff.fullName === users.staff1.fullName), true);

  section('  Pembatalan');
  check('staf 2 membatalkan tempahan staf 1: tidak dijumpai', (await call('staff2', 'POST', `/api/saya/bilik/${first.body.id}/batal`, {})).status, 404);
  check('penempah tanpa Ubah: batal tempahan orang lain ditolak', (await call('booker', 'POST', `/api/bilik/tempahan/${first.body.id}/batal`, {})).status, 403);
  check('staf 1 membatalkan tempahannya', (await call('staff1', 'POST', `/api/saya/bilik/${first.body.id}/batal`, { reason: 'Mesyuarat ditunda' })).status, 200);
  check('batal dua kali ditolak', (await call('staff1', 'POST', `/api/saya/bilik/${first.body.id}/batal`, {})).status, 409);
  const cancelled = await prisma.roomBooking.findUniqueOrThrow({ where: { id: first.body.id } });
  check('tempahan batal disimpan dengan siapa dan sebab', [cancelled.status, cancelled.cancelledBy, cancelled.cancelReason], ['cancelled', users.staff1.accountId, 'Mesyuarat ditunda']);
  check('slot yang dibatalkan boleh ditempah semula', (await book('staff3', '09:00', '10:00')).status, 200);
  const staff2Booking = confirmed.find((b) => b.staffId === users.staff2.staffId)!;
  check('pemegang Ubah boleh membatalkan tempahan sesiapa', (await call('canceller', 'POST', `/api/bilik/tempahan/${staff2Booking.id}/batal`, { reason: 'Bilik diperlukan' })).status, 200);
  check('kalendar: yang dibatalkan hanya jika diminta', [((await call('booker', 'GET', `/api/bilik/tempahan?from=${day}&to=${day}&roomId=${roomId}`)).body.items as unknown[]).length, ((await call('booker', 'GET', `/api/bilik/tempahan?from=${day}&to=${day}&roomId=${roomId}&cancelled=1`)).body.items as unknown[]).length], [6, 8]);

  section('  Tempah bagi pihak orang lain');
  check('staf biasa: tempah bagi pihak ditolak', (await call('staff1', 'POST', '/api/bilik/tempahan', { roomId, date: day, start: '18:00', end: '19:00', title: 'x', staffId: users.staff2.staffId })).status, 403);
  check('pembatal (Lihat+Ubah, tiada Cipta): tempah bagi pihak ditolak', (await call('canceller', 'POST', '/api/bilik/tempahan', { roomId, date: day, start: '18:00', end: '19:00', title: 'x' })).status, 403);
  const onBehalf = await call('booker', 'POST', '/api/bilik/tempahan', { roomId, date: day, start: '18:00', end: '19:00', title: 'Taklimat', staffId: users.staff2.staffId });
  check('penempah menempah atas nama staf 2', [onBehalf.status, (await prisma.roomBooking.findUniqueOrThrow({ where: { id: onBehalf.body.id } })).staffId], [200, users.staff2.staffId]);
  check('staf 2 nampaknya dalam Tempahan saya', ((await call('staff2', 'GET', `/api/saya/bilik?from=${day}&to=${day}`)).body.mine as Array<{ id: number }>).some((b) => b.id === onBehalf.body.id), true);
  check('bilik dengan tempahan tidak boleh dipadam', (await call('roomAdmin', 'DELETE', `/api/bilik/${roomId}`)).status, 409);
  check('bilik tanpa tempahan boleh dipadam', (await call('roomAdmin', 'DELETE', `/api/bilik/${spare.body.id}`)).status, 200);

  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.roomBooking.deleteMany({ where: { OR: [{ roomId: { in: created.rooms } }, { staffId: { in: staffIds } }] } });
  await prisma.room.deleteMany({ where: { id: { in: created.rooms } } });
  await prisma.staffCertificate.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.trainingAttendee.deleteMany({ where: { OR: [{ sessionId: { in: created.sessions } }, { staffId: { in: staffIds } }] } });
  await prisma.trainingSession.deleteMany({ where: { OR: [{ id: { in: created.sessions } }, { courseId: { in: created.courses } }] } });
  await prisma.trainingCourse.deleteMany({ where: { id: { in: created.courses } } });
  if (priorWarn === null) {
    await prisma.hrModuleSetting.deleteMany({ where: { module: 'training', key: 'certificateWarnDays' } });
  } else {
    await prisma.hrModuleSetting.update({ where: { id: priorWarn.id }, data: { value: priorWarn.value, updatedBy: priorWarn.updatedBy } });
  }
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  const restored = await prisma.hrModuleSetting.findUnique({ where: { module_key: { module: 'training', key: 'certificateWarnDays' } } });
  check('tetapan peringatan sijil dipulihkan', restored?.value ?? null, priorWarn?.value ?? null);
  check(
    'kebersihan: tiada bilik, sesi, sijil atau akaun ujian tertinggal',
    [
      await prisma.room.count({ where: { id: { in: created.rooms } } }),
      await prisma.trainingSession.count({ where: { id: { in: created.sessions } } }),
      await prisma.staffCertificate.count({ where: { staffId: { in: staffIds } } }),
      await prisma.userAccount.count({ where: { id: { in: accountIds } } }),
    ],
    [0, 0, 0, 0],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
