/**
 * Pusingan 3A: staff self-service — own applications, own payslips, own self-assessment.
 *
 *   npx tsx scripts/test-self-service.mts
 *
 * What it holds:
 *
 *   - the staff id is always the session's: a body naming a colleague files for the caller,
 *     and a path id belonging to a colleague answers "not found" (view, cancel, attach, read)
 *   - the same rules as the back office: overlap, past dates, half days, caps, future dates
 *   - leave beyond the entitlement is refused for the person, still allowed for the back office
 *   - only a pending request can be cancelled by its applicant
 *   - nobody decides their own request, even holding `approve` and `configure`, and a rung only
 *     the applicant could sign is reported to the back office
 *   - own payslips are shown only once the period is paid or closed
 *   - self-assessment is off by default, per period, fixed once sent, beside the reviewer's
 *     scores, and never part of the total
 *   - the staff menu rule (`isSelfServiceOnly`), and the dashboard (everybody's scans) refused to it
 *
 * Creates its own staff, accounts, role, types, periods and requests in the dev database and
 * removes every one of them at the end. Stops before any route if SMS or Telegram is switched on,
 * so no message is sent.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import Fastify from 'fastify';
import multipart from '@fastify/multipart';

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

// ---------------------------------------------------------------------------
section('Migrasi 012 (statik)');
const sql = readFileSync(resolve('apps/server/prisma/migrations/012-kpi-self-assessment.sql'), 'utf8');
const statements = sql.replace(/^--.*$/gm, '');
check('tiada DROP, DELETE, UPDATE atau MODIFY', /\b(DROP|DELETE|UPDATE|MODIFY|TRUNCATE)\b/i.test(statements), false);
check('lima lajur ditambah, setiap satu dilindungi information_schema', (statements.match(/information_schema\.COLUMNS/g) ?? []).length, 5);
check('penilaian kendiri lalai MATI', /`selfAssessment` TINYINT\(1\) NOT NULL DEFAULT 0/.test(statements), true);

// ---------------------------------------------------------------------------
section('Peraturan tulen');
const { isSelfServiceOnly } = await import('../packages/shared/src/self-service.js');
check('menu staf: peranan tanpa kebenaran', isSelfServiceOnly({}), true);
check('menu staf: kunci skrin dengan senarai kosong', isSelfServiceOnly({ dashboard: [], 'hr.claims': [] }), true);
check('menu pentadbir: satu kebenaran sudah cukup', isSelfServiceOnly({ dashboard: ['view'] }), false);

const { selfAssessmentOpen } = await import('../apps/server/src/hr/kpi.js');
const open = (over: Partial<Parameters<typeof selfAssessmentOpen>[0]>) =>
  selfAssessmentOpen({ selfAssessment: true, periodStatus: 'open', assignmentStatus: 'pending', selfStatus: null, ...over })?.key ?? null;
check('kendiri: tempoh tidak meminta', open({ selfAssessment: false }), 'kpi.refuse.selfOff');
check('kendiri: tempoh ditutup', open({ periodStatus: 'closed' }), 'kpi.refuse.periodClosed');
check('kendiri: sudah dihantar', open({ selfStatus: 'submitted' }), 'kpi.refuse.selfSubmitted');
check('kendiri: penilai sudah hantar', open({ assignmentStatus: 'submitted' }), 'kpi.refuse.selfReviewDone');
check('kendiri: penilai sudah muktamad', open({ assignmentStatus: 'finalised' }), 'kpi.refuse.selfReviewDone');
check('kendiri: penilai sedang mengisi, masih dibuka', open({ assignmentStatus: 'inProgress', selfStatus: 'draft' }), null);
check('kendiri: belum mula, dibuka', open({}), null);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { settleNotifications } = await import('../apps/server/src/notify/dispatch.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { selfRoutes } = await import('../apps/server/src/routes/self.js');
const { selfRequestRoutes, selfUploadRoutes } = await import('../apps/server/src/routes/self-requests.js');
const { selfAppraisalRoutes } = await import('../apps/server/src/routes/self-appraisal.js');
const { leaveRoutes } = await import('../apps/server/src/routes/leave.js');
const { overtimeRoutes } = await import('../apps/server/src/routes/overtime.js');
const { claimRoutes, expenseRoutes } = await import('../apps/server/src/routes/claims.js');
const { kpiRoutes } = await import('../apps/server/src/routes/kpi.js');
const { dashboardRoutes } = await import('../apps/server/src/routes/dashboard.js');
const { alertRoutes } = await import('../apps/server/src/routes/alerts.js');
const { hrReceiptRoutes, expenseReceiptRoutes, leaveDocumentRoutes } = await import('../apps/server/src/routes/hr-receipts.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const prisma = db();

const [sms, telegram] = await Promise.all([
  prisma.smsConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
  prisma.telegramConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
]);
if (sms?.enabled === true || telegram?.enabled === true) {
  console.log('  SMS atau Telegram dihidupkan pada pangkalan data ini; laluan tidak diuji supaya tiada mesej dihantar.');
  await disconnectDb();
  process.exit(1);
}
const pattern = await prisma.workPattern.findFirst({
  where: { timeBlocks: { some: { startTime: '08:00', endTime: '17:00', endsNextDay: false } } },
  select: { id: true },
});
if (pattern === null) {
  console.log('  Pola kerja 08:00-17:00 tidak dijumpai; laluan tidak diuji.');
  await disconnectDb();
  process.exit(1);
}

const stamp = String(Date.now()).slice(-6);
const d = (key: string) => dateOnlyFromKey(key);

const emptyRole = await prisma.role.create({ data: { name: `Ujian Staf ${stamp}`, permissions: {} } });
const adminPermissions = {
  'schedule.leave': ['view', 'create', 'edit', 'approve', 'configure'],
  'hr.overtime': ['view', 'create', 'edit', 'approve', 'configure'],
  'hr.claims': ['view', 'create', 'edit', 'approve', 'configure'],
  'hr.expenses': ['view', 'create', 'edit', 'approve', 'configure'],
  'hr.kpiPeriods': ['view', 'create', 'edit'],
  'hr.kpiReviews': ['view', 'edit', 'approve'],
  'staff.directory': ['view'],
};
const adminRole = await prisma.role.create({ data: { name: `Ujian Pelulus ${stamp}`, permissions: adminPermissions } });

const makeStaff = (tag: string, name: string) =>
  prisma.staff.create({
    data: { employeeNo: `SS-${tag}-${stamp}`, fullName: name, basicSalary: 3000, workPatternId: pattern.id, hireDate: d('2020-01-01') },
  });
const staffA = await makeStaff('A', 'Ujian Staf A');
const staffB = await makeStaff('B', 'Ujian Staf B');
const staffC = await makeStaff('C', 'Ujian Pelulus C');
const staffIds = [staffA.id, staffB.id, staffC.id];

const makeAccount = (staffId: number, tag: string, roleId: number, accountType: string) =>
  prisma.userAccount.create({
    data: { staffId, email: `self-${tag}-${stamp}@ujian.invalid`, roleId, accountType, status: 'active' },
  });
const accountA = await makeAccount(staffA.id, 'a', emptyRole.id, 'staff');
const accountB = await makeAccount(staffB.id, 'b', emptyRole.id, 'staff');
const accountC = await makeAccount(staffC.id, 'c', adminRole.id, 'admin');

const users = {
  A: { account: accountA, staff: staffA, roleId: emptyRole.id, permissions: {} as Record<string, string[]>, accountType: 'staff' },
  B: { account: accountB, staff: staffB, roleId: emptyRole.id, permissions: {} as Record<string, string[]>, accountType: 'staff' },
  C: { account: accountC, staff: staffC, roleId: adminRole.id, permissions: adminPermissions as Record<string, string[]>, accountType: 'admin' },
};
type Who = keyof typeof users;

const leaveType = await prisma.leaveType.create({
  data: { code: `SA${stamp}`, name: 'Ujian cuti staf', annualDays: 10, allowBackdated: false, requiresApproval: true, allowHalfDay: true, requiresDocument: true },
});
const smallType = await prisma.leaveType.create({
  data: { code: `SB${stamp}`, name: 'Ujian cuti baki kecil', annualDays: 3, allowBackdated: false, requiresApproval: true },
});
const claimType = await prisma.claimType.create({
  data: { code: `SC${stamp}`, name: 'Ujian tuntutan staf', maxAmount: 500, requiresReceipt: true, requiresApproval: true },
});
const category = await prisma.expenseCategory.create({ data: { code: `SE${stamp}`, name: 'Ujian perbelanjaan staf' } });

const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  const who = (request.headers['x-as'] as Who | undefined) ?? 'A';
  const u = users[who];
  (request as unknown as { user: unknown }).user = {
    accountId: u.account.id,
    staffId: u.staff.id,
    employeeNo: u.staff.employeeNo,
    fullName: u.staff.fullName,
    email: u.account.email,
    accountType: u.accountType,
    roleName: 'ujian',
    roleId: u.roleId,
    permissions: u.permissions,
    locale: null,
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(selfRoutes);
await app.register(selfRequestRoutes);
await app.register(selfAppraisalRoutes);
await app.register(leaveRoutes);
await app.register(overtimeRoutes);
await app.register(claimRoutes);
await app.register(expenseRoutes);
await app.register(kpiRoutes);
await app.register(dashboardRoutes);
await app.register(alertRoutes);
await app.register(async (scope) => {
  await scope.register(multipart, { limits: { fileSize: 4 * 1024 * 1024, files: 1, fields: 4 } });
  await scope.register(hrReceiptRoutes);
  await scope.register(expenseReceiptRoutes);
  await scope.register(leaveDocumentRoutes);
  await scope.register(selfUploadRoutes);
});
await app.ready();

type Reply = { status: number; body: Record<string, unknown> & { error?: unknown; message?: unknown } };
async function call(who: Who, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown): Promise<Reply> {
  const response = await app.inject({
    method,
    url,
    headers: { 'x-as': who },
    ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
  });
  let body: Record<string, unknown> = {};
  try {
    body = response.json();
  } catch {
    body = { raw: response.body };
  }
  return { status: response.statusCode, body };
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
async function upload(who: Who, url: string): Promise<number> {
  const boundary = `----ujian${stamp}`;
  const payload = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="r.png"\r\nContent-Type: image/png\r\n\r\n`),
    PNG,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const response = await app.inject({
    method: 'POST',
    url,
    payload,
    headers: { 'x-as': who, 'content-type': `multipart/form-data; boundary=${boundary}` },
  });
  return response.statusCode;
}

const created = {
  periods: [] as number[],
  payslips: [] as number[],
  kpiPeriods: [] as number[],
  templates: [] as number[],
  rung: null as number | null,
};

try {
  // -------------------------------------------------------------------------
  section('Papan pemuka');
  check('staf: papan pemuka (imbasan semua orang) ditolak', (await call('A', 'GET', '/api/dashboard')).status, 403);
  check('pentadbir: papan pemuka masih dibuka', (await call('C', 'GET', '/api/dashboard')).status, 200);

  // -------------------------------------------------------------------------
  section('Pilihan borang');
  const choices = await call('A', 'GET', '/api/saya/permohonan/pilihan');
  check('pilihan dibaca tanpa kebenaran skrin', choices.status, 200);
  const offered = (choices.body.leaveTypes as Array<{ id: number }>).map((row) => row.id);
  check('jenis cuti ujian ditawarkan', offered.includes(leaveType.id) && offered.includes(smallType.id), true);
  check('tuntutan dan perbelanjaan ditawarkan', [
    (choices.body.claimTypes as Array<{ id: number }>).some((row) => row.id === claimType.id),
    (choices.body.expenseCategories as Array<{ id: number }>).some((row) => row.id === category.id),
  ], [true, true]);
  const ownBalances = await call('A', 'GET', '/api/saya/cuti/baki');
  const limited = await prisma.leaveType.findMany({ where: { active: true, eligibility: { not: 'all' } }, select: { id: true, eligibility: true } });
  type BalanceRow = { type: { id: number }; genderPending: boolean };
  const ownRows = ownBalances.body.balances as BalanceRow[];
  const balanceIds = ownRows.map((row) => row.type.id);
  check('baki sendiri: jenis untuk semua masih ada, tanpa tanda jantina', ownRows.find((row) => row.type.id === leaveType.id)?.genderPending, false);

  section('Jantina belum direkod: dinyatakan, bukan disembunyikan (keputusan 9)');
  if (limited.length === 0) {
    check('tiada jenis cuti terhad jantina dalam DB ini: semakan dilangkau', true, true);
  } else {
    check('baki: setiap jenis terhad jantina ditunjukkan bila jantina tiada', limited.every((type) => balanceIds.includes(type.id)), true);
    check('baki: ditanda genderPending', limited.every((type) => ownRows.find((row) => row.type.id === type.id)?.genderPending === true), true);
    const pendingIds = (choices.body.genderPending as Array<{ id: number }>).map((row) => row.id);
    check('pilihan: jenis itu dinamakan dalam genderPending', limited.every((type) => pendingIds.includes(type.id)), true);
    check('pilihan: jenis itu tidak boleh dipilih', offered.some((id) => limited.some((type) => type.id === id)), false);
    check('pilihan: genderMissing benar', choices.body.genderMissing, true);
    const refused = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: limited[0]!.id, fromDate: '2027-04-05', toDate: '2027-04-05', reason: 'x' });
    check('hantar jenis itu masih ditolak sehingga jantina direkod', refused.status, 409);

    // A recorded gender that does not match: still left out, not flagged.
    await prisma.staff.update({ where: { id: staffB.id }, data: { gender: 'female' } });
    const bRows = (await call('B', 'GET', '/api/saya/cuti/baki')).body.balances as BalanceRow[];
    const male = limited.filter((type) => type.eligibility === 'male');
    const female = limited.filter((type) => type.eligibility === 'female');
    check('jantina tidak sepadan: jenis lelaki disembunyikan bagi wanita', male.some((type) => bRows.some((row) => row.type.id === type.id)), false);
    check('jantina sepadan: jenis wanita ditunjukkan tanpa tanda', female.every((type) => bRows.find((row) => row.type.id === type.id)?.genderPending === false), true);
    const bChoices = await call('B', 'GET', '/api/saya/permohonan/pilihan');
    check('jantina direkod: tiada genderPending', [bChoices.body.genderMissing, (bChoices.body.genderPending as unknown[]).length], [false, 0]);

    // The admin side: the list of whom to ask, and the bell.
    const listed = await call('C', 'GET', `/api/staff?gender=missing&search=SS-A-${stamp}`);
    check('senarai staf: penapis tiada jantina menyenaraikan A', (listed.body.rows as Array<{ id: number }>).map((row) => row.id), [staffA.id]);
    check('senarai staf: kiraan tiada jantina', (listed.body.counts as { missingGender: number }).missingGender, 1);
    const listedB = await call('C', 'GET', `/api/staff?gender=missing&search=SS-B-${stamp}`);
    check('senarai staf: B yang sudah direkod tidak tersenarai', (listedB.body.rows as unknown[]).length, 0);
    const bell = await call('C', 'GET', '/api/alerts');
    const genderAlert = (bell.body.alerts as Array<{ id: string; to: string; count: number }>).find((row) => row.id === 'staff.genderMissing');
    check('loceng pentadbir: amaran staf tanpa jantina', [genderAlert?.to, (genderAlert?.count ?? 0) >= 1], ['/staf?jantina=tiada', true]);
    const staffBell = await call('A', 'GET', '/api/alerts');
    check('loceng staf: tiada amaran itu', (staffBell.body.alerts as Array<{ id: string }>).some((row) => row.id === 'staff.genderMissing'), false);
    const staffList = await call('A', 'GET', '/api/staff?gender=missing');
    check('staf biasa tidak boleh membaca senarai staf', staffList.status, 403);
  }

  // -------------------------------------------------------------------------
  section('Cuti: ID staf dari sesi sahaja');
  const filed = await call('A', 'POST', '/api/saya/cuti', {
    staffId: staffB.id,
    leaveTypeId: leaveType.id,
    fromDate: '2027-03-08',
    toDate: '2027-03-09',
    reason: 'Urusan keluarga',
  });
  check('permohonan diterima', filed.status, 200);
  const leaveId = Number(filed.body.id);
  const leaveRow = await prisma.leaveRequest.findUnique({ where: { id: leaveId }, select: { staffId: true, status: true, days: true } });
  check('staffId dalam badan diabaikan: difailkan untuk A, bukan B', leaveRow?.staffId, staffA.id);
  check('2 hari bekerja, menunggu', [leaveRow?.days, leaveRow?.status], [2, 'pending']);

  const listA = await call('A', 'GET', '/api/saya/permohonan');
  const listB = await call('B', 'GET', '/api/saya/permohonan');
  check('A melihat permohonannya', (listA.body.leave as Array<{ id: number }>).some((row) => row.id === leaveId), true);
  check('B tidak melihat permohonan A', (listB.body.leave as Array<{ id: number }>).some((row) => row.id === leaveId), false);

  const quote = await call('A', 'GET', `/api/saya/cuti/sebut-harga?staffId=${staffB.id}&leaveTypeId=${leaveType.id}&from=2027-03-15&to=2027-03-15&halfDay=am`);
  check('sebut harga untuk A walaupun staffId B dalam pertanyaan: 2 hari menunggu', [quote.status, quote.body.pending, quote.body.days], [200, 2, 0.5]);

  section('Cuti: peraturan sama dengan pentadbir');
  const overlap = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: leaveType.id, fromDate: '2027-03-09', toDate: '2027-03-10', reason: 'x' });
  check('pertindihan ditolak', overlap.status, 409);
  const past = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: leaveType.id, fromDate: '2026-12-01', toDate: '2026-12-01', reason: 'x' });
  check('tarikh lepas ditolak bagi jenis yang tidak membenarkannya', past.status, 409);
  const half = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: leaveType.id, fromDate: '2027-03-15', toDate: '2027-03-15', halfDay: 'am', reason: 'Klinik' });
  check('separuh hari pagi: 0.5 hari', [half.status, half.body.days, half.body.halfDay], [200, 0.5, 'am']);
  const halfRange = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: leaveType.id, fromDate: '2027-03-16', toDate: '2027-03-17', halfDay: 'pm', reason: 'x' });
  check('separuh hari merentas dua tarikh ditolak', halfRange.status, 409);

  section('Cuti: baki');
  const exceed = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: smallType.id, fromDate: '2027-03-22', toDate: '2027-03-25', reason: 'x' });
  check('staf: 4 hari melebihi baki 3 hari ditolak', exceed.status, 409);
  check('mesej menyebut baki', String(exceed.body.message ?? exceed.body.error ?? '').includes('melebihi baki'), true);
  const fits = await call('A', 'POST', '/api/saya/cuti', { leaveTypeId: smallType.id, fromDate: '2027-03-22', toDate: '2027-03-24', reason: 'x' });
  check('staf: 3 hari dalam baki diterima', fits.status, 200);
  const advance = await call('C', 'POST', '/api/leave-requests', { staffId: staffA.id, leaveTypeId: smallType.id, fromDate: '2027-04-12', toDate: '2027-04-12', reason: 'Pendahuluan' });
  check('pentadbir: masih boleh merekod melebihi baki (seperti sebelum ini)', advance.status, 200);

  section('Cuti: dokumen sokongan');
  check('B memuat naik ke cuti A: tidak dijumpai', await upload('B', `/api/saya/cuti/${leaveId}/dokumen`), 404);
  check('A memuat naik ke cutinya sendiri', await upload('A', `/api/saya/cuti/${leaveId}/dokumen`), 200);
  check('B membaca dokumen A: tidak dijumpai', (await call('B', 'GET', `/api/saya/cuti/${leaveId}/dokumen`)).status, 404);
  const ownDoc = await app.inject({ method: 'GET', url: `/api/saya/cuti/${leaveId}/dokumen`, headers: { 'x-as': 'A' } });
  check('A membaca dokumennya: PNG', [ownDoc.statusCode, ownDoc.headers['content-type']], [200, 'image/png']);
  const adminDoc = await app.inject({ method: 'GET', url: `/api/leave-requests/${leaveId}/document`, headers: { 'x-as': 'C' } });
  check('pentadbir membaca dokumen yang sama', adminDoc.statusCode, 200);
  check('B membuang dokumen A: tidak dijumpai', (await call('B', 'DELETE', `/api/saya/cuti/${leaveId}/dokumen`)).status, 404);

  section('Cuti: batal');
  check('B membatalkan cuti A: tidak dijumpai', (await call('B', 'POST', `/api/saya/cuti/${leaveId}/batal`, {})).status, 404);
  check('A membatalkan separuh hari yang menunggu', (await call('A', 'POST', `/api/saya/cuti/${Number(half.body.id)}/batal`, {})).status, 200);
  const approve = await call('C', 'POST', `/api/leave-requests/${leaveId}/decide`, { decision: 'approved' });
  check('pelulus lain meluluskan cuti A', [approve.status, (await prisma.leaveRequest.findUnique({ where: { id: leaveId } }))?.status], [200, 'approved']);
  check('A tidak boleh membatalkan cuti yang sudah diluluskan', (await call('A', 'POST', `/api/saya/cuti/${leaveId}/batal`, {})).status, 409);
  check('dokumen tidak boleh ditukar selepas keputusan', await upload('A', `/api/saya/cuti/${leaveId}/dokumen`), 409);

  section('Tiada kelulusan sendiri');
  const own = await call('C', 'POST', '/api/saya/cuti', { leaveTypeId: leaveType.id, fromDate: '2027-04-05', toDate: '2027-04-05', reason: 'Cuti pelulus' });
  check('pelulus memfailkan cutinya sendiri', own.status, 200);
  const ownDecide = await call('C', 'POST', `/api/leave-requests/${Number(own.body.id)}/decide`, { decision: 'approved' });
  check('pelulus (approve + configure) tidak boleh meluluskan cutinya sendiri', ownDecide.status, 403);
  const ownReject = await call('C', 'POST', `/api/leave-requests/${Number(own.body.id)}/decide`, { decision: 'rejected', note: 'Tidak perlu' });
  check('dan tidak boleh menolaknya juga', ownReject.status, 403);

  const top = await prisma.hrApprovalLevel.findFirst({ where: { module: 'leave' }, orderBy: { level: 'desc' }, select: { level: true } });
  const rung = await prisma.hrApprovalLevel.create({
    data: { module: 'leave', level: (top?.level ?? 0) + 1, approverAccountId: accountC.id, active: true },
  });
  created.rung = rung.id;
  const adminList = await call('C', 'GET', '/api/leave-requests?status=pending&pageSize=100');
  const rows = (adminList.body.rows as Array<{ id: number; selfOnlyLevels: number[] }>) ?? [];
  check('amaran: aras yang hanya boleh ditandatangani pemohon dilaporkan', rows.find((row) => row.id === Number(own.body.id))?.selfOnlyLevels, [rung.level]);
  check('tiada amaran bagi pemohon lain', rows.find((row) => row.id === Number(fits.body.id))?.selfOnlyLevels, []);

  // -------------------------------------------------------------------------
  section('Lebih masa');
  const future = await call('A', 'POST', '/api/saya/lebih-masa', { staffId: staffB.id, workDate: '2027-06-01', requestedMinutes: 60, task: 'x', reason: 'y' });
  check('tarikh hadapan ditolak (peraturan sama)', future.status, 409);
  const unmeasured = await call('A', 'POST', '/api/saya/lebih-masa', { workDate: '2026-12-01', requestedMinutes: 60, task: 'Laporan', reason: 'Tutup akaun' });
  check('tiada lebih masa diukur: ditolak', unmeasured.status, 409);
  const quoteOt = await call('A', 'GET', `/api/saya/lebih-masa/sebut-harga?workDate=2026-12-01&staffId=${staffB.id}`);
  check('sebut harga lebih masa untuk A', [quoteOt.status, quoteOt.body.staffName], [200, staffA.fullName]);
  const otA = await prisma.overtimeRequest.create({
    data: { requestNo: `OT-UJI-${stamp}-1`, staffId: staffA.id, workDate: d('2026-12-01'), measuredMinutes: 90, requestedMinutes: 60, hourlyRate: 15, dayType: 'normal', task: 'x', reason: 'y', status: 'pending' },
  });
  const otC = await prisma.overtimeRequest.create({
    data: { requestNo: `OT-UJI-${stamp}-2`, staffId: staffC.id, workDate: d('2026-12-01'), measuredMinutes: 90, requestedMinutes: 60, hourlyRate: 15, dayType: 'normal', task: 'x', reason: 'y', status: 'pending' },
  });
  check('B menarik lebih masa A: tidak dijumpai', (await call('B', 'POST', `/api/saya/lebih-masa/${otA.id}/batal`)).status, 404);
  check('A menarik lebih masanya', (await call('A', 'POST', `/api/saya/lebih-masa/${otA.id}/batal`)).status, 200);
  check('pelulus tidak boleh memutuskan lebih masanya sendiri', (await call('C', 'POST', `/api/overtime-requests/${otC.id}/decide`, { decision: 'approved', rateId: 1 })).status, 403);

  // -------------------------------------------------------------------------
  section('Tuntutan');
  const claim = await call('A', 'POST', '/api/saya/tuntutan', {
    staffId: staffB.id,
    claimTypeId: claimType.id,
    incurredOn: '2026-12-20',
    description: 'Perjalanan kursus',
    items: [
      { incurredOn: '2026-12-20', description: 'Tol', amount: 12.5 },
      { incurredOn: '2026-12-21', description: 'Parkir', amount: 8 },
    ],
  });
  check('tuntutan diterima', claim.status, 200);
  const claimId = Number(claim.body.id);
  const claimRow = await prisma.claimRequest.findUnique({ where: { id: claimId }, include: { items: { orderBy: { id: 'asc' } } } });
  check('difailkan untuk A, jumlah 20.50', [claimRow?.staffId, Number(claimRow?.amount)], [staffA.id, 20.5]);
  const lineId = claimRow!.items[0]!.id;
  check('B membaca tuntutan A: tidak dijumpai', (await call('B', 'GET', `/api/saya/tuntutan/${claimId}`)).status, 404);
  const detail = await call('A', 'GET', `/api/saya/tuntutan/${claimId}`);
  check('A membaca tuntutannya: 2 baris tanpa resit', [detail.status, (detail.body.items as unknown[]).length, (detail.body.items as Array<{ hasReceipt: boolean }>)[0]?.hasReceipt], [200, 2, false]);
  check('B melampirkan resit pada baris A: tidak dijumpai', await upload('B', `/api/saya/tuntutan/baris/${lineId}/resit`), 404);
  check('A melampirkan resit pada barisnya', await upload('A', `/api/saya/tuntutan/baris/${lineId}/resit`), 200);
  check('B membaca resit A: tidak dijumpai', (await call('B', 'GET', `/api/saya/tuntutan/baris/${lineId}/resit`)).status, 404);
  const overCap = await call('A', 'POST', '/api/saya/tuntutan', { claimTypeId: claimType.id, incurredOn: '2026-12-20', description: 'Besar', items: [{ incurredOn: '2026-12-20', description: 'Hotel', amount: 600 }] });
  check('melebihi had kategori ditolak (peraturan sama)', overCap.status, 409);
  const futureClaim = await call('A', 'POST', '/api/saya/tuntutan', { claimTypeId: claimType.id, incurredOn: '2027-06-01', description: 'Hadapan', items: [{ incurredOn: '2027-06-01', description: 'x', amount: 5 }] });
  check('tarikh hadapan ditolak', futureClaim.status, 409);
  check('B menarik tuntutan A: tidak dijumpai', (await call('B', 'POST', `/api/saya/tuntutan/${claimId}/batal`)).status, 404);
  check('A menarik tuntutannya', (await call('A', 'POST', `/api/saya/tuntutan/${claimId}/batal`)).status, 200);
  check('resit tidak boleh ditukar selepas ditarik', await upload('A', `/api/saya/tuntutan/baris/${lineId}/resit`), 409);
  const claimC = await call('C', 'POST', '/api/saya/tuntutan', { claimTypeId: claimType.id, incurredOn: '2026-12-20', description: 'Pelulus', items: [{ incurredOn: '2026-12-20', description: 'Tol', amount: 5 }] });
  check('pelulus tidak boleh meluluskan tuntutannya sendiri', (await call('C', 'POST', `/api/claim-requests/${Number(claimC.body.id)}/decide`, { decision: 'approved', approvedAmount: 5 })).status, 403);

  section('Perbelanjaan');
  const expense = await call('A', 'POST', '/api/saya/perbelanjaan', { staffId: staffB.id, categoryId: category.id, incurredOn: '2026-12-22', amount: 45.9, payee: 'Kedai Alat Tulis', description: 'Kertas' });
  check('perbelanjaan diterima untuk A', [expense.status, (await prisma.expenseRequest.findUnique({ where: { id: Number(expense.body.id) } }))?.staffId], [200, staffA.id]);
  const expenseId = Number(expense.body.id);
  check('B melampirkan resit perbelanjaan A: tidak dijumpai', await upload('B', `/api/saya/perbelanjaan/${expenseId}/resit`), 404);
  check('A melampirkan resit', await upload('A', `/api/saya/perbelanjaan/${expenseId}/resit`), 200);
  check('B membuang resit A: tidak dijumpai', (await call('B', 'DELETE', `/api/saya/perbelanjaan/${expenseId}/resit`)).status, 404);
  check('A membuang resitnya', (await call('A', 'DELETE', `/api/saya/perbelanjaan/${expenseId}/resit`)).status, 200);
  const expenseC = await call('C', 'POST', '/api/saya/perbelanjaan', { categoryId: category.id, incurredOn: '2026-12-22', amount: 10, payee: 'Kedai', description: 'Pelulus' });
  check('pelulus tidak boleh meluluskan perbelanjaannya sendiri', (await call('C', 'POST', `/api/expense-requests/${Number(expenseC.body.id)}/decide`, { decision: 'approved', approvedAmount: 10 })).status, 403);
  check('B menarik perbelanjaan A: tidak dijumpai', (await call('B', 'POST', `/api/saya/perbelanjaan/${expenseId}/batal`)).status, 404);
  check('A menarik perbelanjaannya', (await call('A', 'POST', `/api/saya/perbelanjaan/${expenseId}/batal`)).status, 200);

  // -------------------------------------------------------------------------
  section('Slip gaji sendiri');
  const makePeriod = (month: number, status: string) =>
    prisma.payrollPeriod.create({
      data: {
        code: `UJ31${String(month).padStart(2, '0')}-${stamp}`,
        name: `Ujian ${month}/2031`,
        periodYear: 2031,
        periodMonth: month,
        fromDate: d(`2031-${String(month).padStart(2, '0')}-01`),
        toDate: d(`2031-${String(month).padStart(2, '0')}-28`),
        paymentDate: d(`2031-${String(month).padStart(2, '0')}-28`),
        status,
      },
    });
  const approvedPeriod = await makePeriod(1, 'approved');
  const paidPeriod = await makePeriod(2, 'paid');
  const closedPeriod = await makePeriod(3, 'closed');
  created.periods.push(approvedPeriod.id, paidPeriod.id, closedPeriod.id);
  const slip = (periodId: number, staffId: number, tag: string, net: number) =>
    prisma.payslip.create({ data: { payslipNo: `UJ-${tag}-${stamp}`, periodId, staffId, basicSalary: 3000, gross: 3000, netPay: net, totalDeductions: 3000 - net, status: 'approved' } });
  const slipApproved = await slip(approvedPeriod.id, staffA.id, 'A1', 2600);
  const slipPaid = await slip(paidPeriod.id, staffA.id, 'A2', 2610);
  const slipClosed = await slip(closedPeriod.id, staffA.id, 'A3', 2620);
  const slipB = await slip(paidPeriod.id, staffB.id, 'B2', 2500);
  created.payslips.push(slipApproved.id, slipPaid.id, slipClosed.id, slipB.id);

  const mine = await call('A', 'GET', '/api/saya/slip-gaji');
  const ids = (mine.body.rows as Array<{ id: number }>).map((row) => row.id);
  check('senarai A: slip dibayar dan ditutup sahaja', [ids.includes(slipPaid.id), ids.includes(slipClosed.id), ids.includes(slipApproved.id), ids.includes(slipB.id)], [true, true, false, false]);
  check('A membuka slip dibayarnya', [(await call('A', 'GET', `/api/saya/slip-gaji/${slipPaid.id}`)).body.netPay], [2610]);
  check('A membuka slip yang belum dibayar: tidak dijumpai', (await call('A', 'GET', `/api/saya/slip-gaji/${slipApproved.id}`)).status, 404);
  check('A membuka slip B: tidak dijumpai', (await call('A', 'GET', `/api/saya/slip-gaji/${slipB.id}`)).status, 404);
  check('slip sendiri tidak membawa nota dalaman HR', 'statutoryNotes' in (await call('A', 'GET', `/api/saya/slip-gaji/${slipPaid.id}`)).body, false);

  // -------------------------------------------------------------------------
  section('Penilaian kendiri');
  const kpiPeriod = await prisma.kpiPeriod.create({
    data: { code: `UK${stamp}`, name: 'Ujian penilaian kendiri', fromDate: d('2026-01-01'), toDate: d('2026-12-31'), dueOn: d('2027-01-31'), status: 'open', openedAt: new Date() },
  });
  created.kpiPeriods.push(kpiPeriod.id);
  check('tempoh baharu: penilaian kendiri MATI secara lalai', kpiPeriod.selfAssessment, false);
  const template = await prisma.kpiTemplate.create({ data: { code: `UT${stamp}`, name: 'Ujian templat' } });
  created.templates.push(template.id);
  const assignment = await prisma.kpiAssignment.create({
    data: {
      periodId: kpiPeriod.id,
      staffId: staffA.id,
      templateId: template.id,
      reviewerAccountId: accountC.id,
      scores: {
        create: [
          { competencyName: 'Kualiti kerja', weight: 60, sortOrder: 1 },
          { competencyName: 'Kerjasama', weight: 40, sortOrder: 2 },
        ],
      },
    },
    include: { scores: { orderBy: { sortOrder: 'asc' } } },
  });
  const [line1, line2] = assignment.scores;
  const otherAssignment = await prisma.kpiAssignment.create({
    data: { periodId: kpiPeriod.id, staffId: staffB.id, templateId: template.id, reviewerAccountId: accountC.id, scores: { create: [{ competencyName: 'Lain', weight: 100, sortOrder: 1 }] } },
    include: { scores: true },
  });

  check('MATI: tiada dalam senarai A', ((await call('A', 'GET', '/api/saya/penilaian')).body.rows as unknown[]).length, 0);
  check('MATI: dibuka terus: tidak dijumpai', (await call('A', 'GET', `/api/saya/penilaian/${assignment.id}`)).status, 404);
  const turnOn = await call('C', 'PUT', `/api/kpi-periods/${kpiPeriod.id}/self-assessment`, { enabled: true });
  check('pentadbir menghidupkan untuk tempoh ini', [turnOn.status, (await prisma.kpiPeriod.findUnique({ where: { id: kpiPeriod.id } }))?.selfAssessment], [200, true]);
  check('A tidak boleh menghidupkannya', (await call('A', 'PUT', `/api/kpi-periods/${kpiPeriod.id}/self-assessment`, { enabled: false })).status === 403 || (await call('A', 'PUT', `/api/kpi-periods/${kpiPeriod.id}/self-assessment`, { enabled: false })).status === 401, true);

  const own1 = await call('A', 'GET', `/api/saya/penilaian/${assignment.id}`);
  check('HIDUP: A membuka penilaiannya, boleh diisi', [own1.status, own1.body.editable, (own1.body.items as unknown[]).length], [200, true, 2]);
  check('B membuka penilaian A: tidak dijumpai', (await call('B', 'GET', `/api/saya/penilaian/${assignment.id}`)).status, 404);
  check('B menyimpan pada penilaian A: tidak dijumpai', (await call('B', 'PUT', `/api/saya/penilaian/${assignment.id}`, { scores: [{ scoreId: line1!.id, score: 10 }] })).status, 404);
  check('A merujuk baris penilaian B: ditolak', (await call('A', 'PUT', `/api/saya/penilaian/${assignment.id}`, { scores: [{ scoreId: otherAssignment.scores[0]!.id, score: 10 }] })).status, 409);
  check('markah di luar 0–100 ditolak', (await call('A', 'PUT', `/api/saya/penilaian/${assignment.id}`, { scores: [{ scoreId: line1!.id, score: 150 }] })).status, 409);
  check('simpan separa: deraf', (await call('A', 'PUT', `/api/saya/penilaian/${assignment.id}`, { scores: [{ scoreId: line1!.id, score: 90, comment: 'Siap awal' }] })).status, 200);
  const reviewerDraft = await call('C', 'GET', `/api/kpi-assignments/${assignment.id}/review`);
  check('penilai tidak melihat deraf kendiri', [reviewerDraft.body.selfStatus, (reviewerDraft.body.items as Array<{ selfScore: unknown }>)[0]?.selfScore], ['draft', null]);
  check('hantar belum lengkap ditolak', (await call('A', 'POST', `/api/saya/penilaian/${assignment.id}/hantar`)).status, 409);
  await call('A', 'PUT', `/api/saya/penilaian/${assignment.id}`, { scores: [{ scoreId: line2!.id, score: 80 }] });
  const sent = await call('A', 'POST', `/api/saya/penilaian/${assignment.id}/hantar`);
  check('hantar lengkap: jumlah kendiri 86 (90×60% + 80×40%)', [sent.status, sent.body.selfTotal], [200, 86]);
  check('selepas dihantar: tidak boleh diubah', (await call('A', 'PUT', `/api/saya/penilaian/${assignment.id}`, { scores: [{ scoreId: line1!.id, score: 50 }] })).status, 409);

  const reviewer = await call('C', 'GET', `/api/kpi-assignments/${assignment.id}/review`);
  const items = reviewer.body.items as Array<{ selfScore: number | null; selfComment: string | null; score: number | null }>;
  check('penilai melihat markah kendiri bersebelahan', [items[0]?.selfScore, items[0]?.selfComment, items[1]?.selfScore, reviewer.body.selfTotal], [90, 'Siap awal', 80, 86]);
  check('markah penilai masih kosong', [items[0]?.score, items[1]?.score, reviewer.body.runningScore], [null, null, null]);
  await call('C', 'PUT', `/api/kpi-assignments/${assignment.id}/review`, { scores: [{ scoreId: line1!.id, score: 70 }, { scoreId: line2!.id, score: 60 }] });
  const afterReview = await call('C', 'GET', `/api/kpi-assignments/${assignment.id}/review`);
  check('jumlah berjalan dari markah penilai sahaja: 66', afterReview.body.runningScore, 66);
  const submitted = await call('C', 'POST', `/api/kpi-assignments/${assignment.id}/submit`, {});
  const final = await prisma.kpiAssignment.findUnique({ where: { id: assignment.id }, select: { totalScore: true } });
  check('keputusan akhir 66, tidak dipengaruhi kendiri 86', [submitted.status, Number(final?.totalScore)], [200, 66]);
  const ownAfter = await call('A', 'GET', `/api/saya/penilaian/${assignment.id}`);
  check('A tidak melihat markah penilai', JSON.stringify(ownAfter.body).includes('"score"'), false);
} finally {
  // -------------------------------------------------------------------------
  section('Pembersihan');
  if (created.rung !== null) await prisma.hrApprovalLevel.delete({ where: { id: created.rung } });

  const storage = resolve(process.cwd(), process.env.STORAGE_DIR ?? 'storage');
  const { unlink } = await import('node:fs/promises');
  const leaveRows = await prisma.leaveRequest.findMany({ where: { staffId: { in: staffIds } }, select: { id: true, documentPath: true } });
  const claimRows = await prisma.claimRequest.findMany({ where: { staffId: { in: staffIds } }, select: { id: true, items: { select: { receiptPath: true } } } });
  const expenseRows = await prisma.expenseRequest.findMany({ where: { staffId: { in: staffIds } }, select: { id: true, receiptPath: true } });
  const otRows = await prisma.overtimeRequest.findMany({ where: { staffId: { in: staffIds } }, select: { id: true } });
  for (const path of [
    ...leaveRows.map((row) => row.documentPath && `leave/${row.documentPath}`),
    ...claimRows.flatMap((row) => row.items.map((item) => item.receiptPath && `receipts/${item.receiptPath}`)),
    ...expenseRows.map((row) => row.receiptPath && `receipts/${row.receiptPath}`),
  ]) {
    if (path) await unlink(resolve(storage, path)).catch(() => undefined);
  }
  await prisma.hrApprovalRecord.deleteMany({
    where: {
      OR: [
        { module: 'leave', applicationId: { in: leaveRows.map((row) => row.id) } },
        { module: 'overtime', applicationId: { in: otRows.map((row) => row.id) } },
        { module: 'claim', applicationId: { in: claimRows.map((row) => row.id) } },
        { module: 'expenses', applicationId: { in: expenseRows.map((row) => row.id) } },
      ],
    },
  });
  await prisma.rosterEntry.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.attendanceRecord.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.overtimeRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.claimRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.expenseRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.payslip.deleteMany({ where: { id: { in: created.payslips } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: created.periods } } });
  await prisma.kpiAssignment.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.kpiPeriod.deleteMany({ where: { id: { in: created.kpiPeriods } } });
  await prisma.kpiTemplate.deleteMany({ where: { id: { in: created.templates } } });
  await prisma.leaveType.deleteMany({ where: { id: { in: [leaveType.id, smallType.id] } } });
  await prisma.claimType.delete({ where: { id: claimType.id } });
  await prisma.expenseCategory.delete({ where: { id: category.id } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: [emptyRole.id, adminRole.id] } } });
  const left = await prisma.staff.count({ where: { employeeNo: { endsWith: `-${stamp}` } } });
  check('tiada staf ujian tertinggal', left, 0);
  await app.close();
  // A message still going out would open the database again, and the process would not end.
  await settleNotifications();
  await disconnectDb();
}

console.log(`\n${passes} lulus, ${failures} gagal`);
if (failures > 0) process.exit(1);
console.log('Semua semakan lulus.');
