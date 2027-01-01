/**
 * Nobody decides what is about themselves.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-keputusan-sendiri.mts
 *
 * Leave, overtime, claims and expenses already refused a decision by the applicant. Four more
 * places let it through and are checked here:
 *
 *   Sebab Lewat (justifications)   approve, reject and send back
 *   KPI                            finalise and reopen
 *   Bonus and commission           approve and cancel
 *   Loan and advance               approve and cancel
 *
 * For each: the person the record is about is refused with 403 and code `own_request`, the row is
 * byte-for-byte what it was, and another officer holding the same role decides it normally. The
 * refusal carries a label key, so the English screen shows English; the keys are checked against
 * the registry and the English file. Staff without `approve` are refused by the permission gate.
 *
 * The test staff have no e-mail address or phone, so the notifications the successful decisions
 * raise have nobody to reach. Everything created is removed.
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

// ---------------------------------------------------------------------------
section('Pembantu dan label (tulen)');
const { LABELS } = await import('@attendance/shared');
const EN_SETS = await import('./translations/en.js');
const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_SETS));
const { assertNotOwnRequest } = await import('../apps/server/src/hr/approval.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');

const KEYS = {
  request: 'error.approval.ownRequest',
  justification: 'error.approval.ownJustification',
  record: 'error.approval.ownRecord',
} as const;

for (const [kind, key] of Object.entries(KEYS) as Array<[keyof typeof KEYS, (typeof KEYS)[keyof typeof KEYS]]>) {
  let thrown: unknown = null;
  try {
    assertNotOwnRequest(7, { staffId: 7 }, kind);
  } catch (error) {
    thrown = error;
  }
  const http = thrown instanceof HttpError ? thrown : null;
  check(`${kind}: 403 own_request dengan kunci ${key}`, http && [http.status, http.code, http.messageKey], [403, 'own_request', key]);
  check(`${kind}: teks sumber ialah label Melayu`, http?.message, LABELS[key]);
  check(`${kind}: ada terjemahan Inggeris`, (EN[key] ?? '').length > 20 && EN[key] !== LABELS[key], true);
  let other: unknown = null;
  try {
    assertNotOwnRequest(7, { staffId: 8 }, kind);
  } catch (error) {
    other = error;
  }
  check(`${kind}: orang lain tidak ditolak`, other, null);
}
check('lalai ialah "request" (cuti, OT, tuntutan, perbelanjaan)', (() => {
  try {
    assertNotOwnRequest(3, { staffId: 3 });
  } catch (error) {
    return error instanceof HttpError ? error.messageKey : null;
  }
  return null;
})(), KEYS.request);
check('justifikasi tidak menyuruh "batalkan" (tiada laluan batal)', /batal/i.test(LABELS[KEYS.justification]), false);

// ---------------------------------------------------------------------------
section('Laluan (DB ujian)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { addDateOnlyDays, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { justificationRoutes } = await import('../apps/server/src/routes/justifications.js');
const { leaveRoutes } = await import('../apps/server/src/routes/leave.js');
const { kpiRoutes } = await import('../apps/server/src/routes/kpi.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { settleNotifications } = await import('../apps/server/src/notify/dispatch.js');

const prisma = db();
const today = zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
const day = (offset: number) => addDateOnlyDays(today, offset);
const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();

const officer = {
  'attendance.justifications': ['view', 'approve'],
  'schedule.leave': ['view', 'approve'],
  'hr.kpiReviews': ['view', 'edit', 'approve'],
  'hr.bonuses': ['view', 'approve'],
  'hr.commissions': ['view', 'approve'],
  'hr.loans': ['view', 'approve'],
  'hr.advances': ['view', 'approve'],
};
const roleDefs = { A: officer, B: officer, S: {} as Record<string, string[]> };
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = {
  roles: [] as number[],
  staff: [] as number[],
  leaveTypes: [] as number[],
  kpiPeriods: [] as number[],
  kpiTemplates: [] as number[],
};

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian sendiri ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    // No e-mail and no phone: a notification raised about this person has nowhere to go.
    const staff = await prisma.staff.create({ data: { employeeNo: `KS-${who}-${stamp}`, fullName: `Ujian Sendiri ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `ks-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }

  const app = Fastify();
  app.decorateRequest('user', undefined);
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
  await app.register(justificationRoutes);
  await app.register(leaveRoutes);
  await app.register(kpiRoutes);
  await app.register(payrollRoutes);
  await app.ready();

  type Reply = { status: number; body: Record<string, any> };
  const post = async (who: Who, url: string, payload: Record<string, unknown>): Promise<Reply> => {
    const response = await app.inject({ method: 'POST', url, headers: { 'x-as': who }, payload });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body };
  };
  const refusal = (reply: Reply) => [reply.status, reply.body.code, reply.body.messageKey];
  const own = (key: string) => [403, 'own_request', key];
  const snapshot = (row: unknown) => JSON.stringify(row, (_k, v: unknown) => (typeof v === 'bigint' ? String(v) : v));

  // ------------------------------------------------------------------ Sebab Lewat
  section('  Sebab Lewat');
  const justify = (staffId: number, offset: number) =>
    prisma.attendanceJustification.create({
      data: { staffId, workDate: day(-offset), statusKind: 'late', reason: 'Ujian: kereta rosak' },
    });
  const jA = await justify(users.A.staffId, 3);
  const jS = await justify(users.S.staffId, 3);
  const jAfter = () => prisma.attendanceJustification.findUnique({ where: { id: jA.id } });
  const jBefore = snapshot(await jAfter());
  const decideJ = (who: Who, id: number, decision: string, note?: string) =>
    post(who, `/api/justifications/${id}/decision`, { decision, ...(note === undefined ? {} : { note }) });

  check('A meluluskan justifikasinya sendiri: 403', refusal(await decideJ('A', jA.id, 'approved')), own(KEYS.justification));
  check('A menolak justifikasinya sendiri: 403', refusal(await decideJ('A', jA.id, 'rejected', 'tidak diterima')), own(KEYS.justification));
  check('A menghantar semula justifikasinya sendiri: 403', refusal(await decideJ('A', jA.id, 'reverted', 'perjelaskan')), own(KEYS.justification));
  check('rekod A tidak berubah selepas tiga penolakan', snapshot(await jAfter()), jBefore);
  check('staf tanpa kebenaran: 403 oleh pintu kebenaran', (await decideJ('S', jA.id, 'approved')).body.code, 'forbidden');
  const byB = await decideJ('B', jA.id, 'approved');
  check('B (pegawai lain) meluluskan justifikasi A: 200', byB.status, 200);
  const jDone = await jAfter();
  check('status diluluskan, ditandatangani B', [jDone?.status, jDone?.decidedBy], ['approved', users.B.accountId]);
  check('A pada justifikasinya yang sudah diputuskan: masih 403, bukan 409', refusal(await decideJ('A', jA.id, 'rejected', 'cuba lagi')), own(KEYS.justification));
  const aOnS = await decideJ('A', jS.id, 'rejected', 'Tiada bukti kerosakan');
  check('A memutuskan justifikasi staf lain: 200', aOnS.status, 200);
  const jSDone = await prisma.attendanceJustification.findUnique({ where: { id: jS.id } });
  check('justifikasi staf lain ditolak oleh A dengan catatan', [jSDone?.status, jSDone?.decidedBy, jSDone?.decisionNote], ['rejected', users.A.accountId, 'Tiada bukti kerosakan']);

  // ------------------------------------------------------------------ Cuti (regresi dan kunci)
  section('  Cuti (sedia ada; kini dengan kunci label)');
  const leaveType = await prisma.leaveType.create({ data: { code: `KS${stamp}`, name: `Ujian Sendiri ${stamp}`, annualDays: 30 } });
  created.leaveTypes.push(leaveType.id);
  const lA = await prisma.leaveRequest.create({
    data: { staffId: users.A.staffId, leaveTypeId: leaveType.id, fromDate: day(40), toDate: day(40), days: 1, reason: 'ujian' },
  });
  const lBefore = snapshot(await prisma.leaveRequest.findUnique({ where: { id: lA.id } }));
  check(
    'A memutuskan cutinya sendiri: 403 dengan kunci ownRequest',
    refusal(await post('A', `/api/leave-requests/${lA.id}/decide`, { decision: 'approved', note: '' })),
    own(KEYS.request),
  );
  check('cuti A tidak berubah', snapshot(await prisma.leaveRequest.findUnique({ where: { id: lA.id } })), lBefore);

  // ------------------------------------------------------------------ KPI
  section('  KPI: muktamad dan buka semula');
  const period = await prisma.kpiPeriod.create({
    data: { code: `KS${stamp}`, name: `Ujian Sendiri ${stamp}`, fromDate: day(-60), toDate: day(-1), dueOn: day(10) },
  });
  created.kpiPeriods.push(period.id);
  const template = await prisma.kpiTemplate.create({ data: { code: `KS${stamp}`, name: `Ujian Sendiri ${stamp}` } });
  created.kpiTemplates.push(template.id);
  const assign = (who: Who) =>
    prisma.kpiAssignment.create({
      data: {
        periodId: period.id,
        staffId: users[who].staffId,
        templateId: template.id,
        reviewerAccountId: users.B.accountId,
        status: 'submitted',
        submittedAt: new Date(),
      },
    });
  const kA = await assign('A');
  const kS = await assign('S');
  const kAfter = () => prisma.kpiAssignment.findUnique({ where: { id: kA.id } });
  const kBefore = snapshot(await kAfter());
  check('A memuktamadkan penilaiannya sendiri: 403', refusal(await post('A', `/api/kpi-assignments/${kA.id}/finalise`, { note: '' })), own(KEYS.record));
  check('A membuka semula penilaiannya sendiri: 403', refusal(await post('A', `/api/kpi-assignments/${kA.id}/reopen`, { note: 'semak semula' })), own(KEYS.record));
  check('penilaian A tidak berubah', snapshot(await kAfter()), kBefore);
  check('B memuktamadkan penilaian A: 200', (await post('B', `/api/kpi-assignments/${kA.id}/finalise`, { note: '' })).status, 200);
  const kDone = await kAfter();
  check('dimuktamadkan oleh B', [kDone?.status, kDone?.decidedBy], ['finalised', users.B.accountId]);
  check('A membuka semula penilaian staf lain: 200', (await post('A', `/api/kpi-assignments/${kS.id}/reopen`, { note: 'semak markah' })).status, 200);
  check('penilaian staf lain kembali ke inProgress', (await prisma.kpiAssignment.findUnique({ where: { id: kS.id } }))?.status, 'inProgress');

  // ------------------------------------------------------------------ Bonus dan komisen
  section('  Bonus dan komisen: lulus dan batal');
  const bonus = (who: Who, suffix: string) =>
    prisma.staffBonus.create({
      data: { bonusNo: `KSB${stamp}${suffix}`, staffId: users[who].staffId, bonusType: 'adhoc', name: 'Ujian', amount: 100, awardedOn: today },
    });
  const bA = await bonus('A', 'A');
  const bS = await bonus('S', 'S');
  const bAfter = () => prisma.staffBonus.findUnique({ where: { id: bA.id } });
  const bBefore = snapshot(await bAfter());
  check('A meluluskan bonusnya sendiri: 403', refusal(await post('A', `/api/payroll/bonuses/${bA.id}/decision`, { action: 'approve' })), own(KEYS.record));
  check('A membatalkan bonusnya sendiri: 403', refusal(await post('A', `/api/payroll/bonuses/${bA.id}/decision`, { action: 'cancel' })), own(KEYS.record));
  check('bonus A tidak berubah', snapshot(await bAfter()), bBefore);
  check('B membatalkan bonus A: 200', (await post('B', `/api/payroll/bonuses/${bA.id}/decision`, { action: 'cancel', note: 'ujian' })).status, 200);
  check('bonus A dibatalkan oleh B', [(await bAfter())?.status, (await bAfter())?.approvedBy], ['cancelled', users.B.accountId]);
  check('A membatalkan bonus staf lain: 200', (await post('A', `/api/payroll/bonuses/${bS.id}/decision`, { action: 'cancel' })).status, 200);

  const cA = await prisma.staffCommission.create({
    data: { commissionNo: `KSC${stamp}A`, staffId: users.A.staffId, commissionType: 'adhoc', name: 'Ujian', amount: 50, earnedOn: today },
  });
  const cBefore = snapshot(await prisma.staffCommission.findUnique({ where: { id: cA.id } }));
  check('A membatalkan komisennya sendiri: 403', refusal(await post('A', `/api/payroll/commissions/${cA.id}/decision`, { action: 'cancel' })), own(KEYS.record));
  check('komisen A tidak berubah', snapshot(await prisma.staffCommission.findUnique({ where: { id: cA.id } })), cBefore);

  // ------------------------------------------------------------------ Pinjaman dan pendahuluan
  section('  Pinjaman dan pendahuluan: lulus dan batal');
  const loan = (who: Who, suffix: string) =>
    prisma.staffLoan.create({
      data: {
        loanNo: `KSL${stamp}${suffix}`,
        staffId: users[who].staffId,
        principal: 1200,
        monthlyInstalment: 100,
        totalInstalments: 12,
        remainingBalance: 1200,
        issuedOn: today,
        startsOn: day(30),
      },
    });
  const loanA = await loan('A', 'A');
  const loanS = await loan('S', 'S');
  const loanAfter = () => prisma.staffLoan.findUnique({ where: { id: loanA.id } });
  const loanBefore = snapshot(await loanAfter());
  check('A meluluskan pinjamannya sendiri: 403', refusal(await post('A', `/api/payroll/loans/${loanA.id}/decision`, { action: 'approve' })), own(KEYS.record));
  check('A membatalkan pinjamannya sendiri: 403', refusal(await post('A', `/api/payroll/loans/${loanA.id}/decision`, { action: 'cancel' })), own(KEYS.record));
  check('pinjaman A tidak berubah', snapshot(await loanAfter()), loanBefore);
  check('B membatalkan pinjaman A: 200', (await post('B', `/api/payroll/loans/${loanA.id}/decision`, { action: 'cancel', note: 'ujian' })).status, 200);
  check('pinjaman A dibatalkan', (await loanAfter())?.status, 'cancelled');
  check('A membatalkan pinjaman staf lain: 200', (await post('A', `/api/payroll/loans/${loanS.id}/decision`, { action: 'cancel' })).status, 200);

  const advA = await prisma.staffAdvance.create({
    data: {
      advanceNo: `KSP${stamp}A`,
      staffId: users.A.staffId,
      principal: 300,
      repaymentMonths: 3,
      monthlyDeduction: 100,
      remainingBalance: 300,
      issuedOn: today,
      startsOn: day(30),
    },
  });
  const advBefore = snapshot(await prisma.staffAdvance.findUnique({ where: { id: advA.id } }));
  check('A meluluskan pendahuluannya sendiri: 403', refusal(await post('A', `/api/payroll/advances/${advA.id}/decision`, { action: 'approve' })), own(KEYS.record));
  check('pendahuluan A tidak berubah', snapshot(await prisma.staffAdvance.findUnique({ where: { id: advA.id } })), advBefore);

  await settleNotifications();
  await app.close();
} finally {
  const staffIds = created.staff;
  const accountIds = Object.values(users).map((u) => u.accountId);
  await prisma.attendanceJustification.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveRequest.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.leaveType.deleteMany({ where: { id: { in: created.leaveTypes } } });
  await prisma.kpiAssignment.deleteMany({ where: { periodId: { in: created.kpiPeriods } } });
  await prisma.kpiPeriod.deleteMany({ where: { id: { in: created.kpiPeriods } } });
  await prisma.kpiTemplate.deleteMany({ where: { id: { in: created.kpiTemplates } } });
  await prisma.staffBonus.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffCommission.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffLoan.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffAdvance.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  const left = await prisma.staff.count({ where: { employeeNo: { startsWith: 'KS-', endsWith: stamp } } });
  check('semua rekod ujian dibuang', left, 0);
  await disconnectDb();
}

console.log(`\n${passes} lulus, ${failures} gagal`);
process.exit(failures === 0 ? 0 : 1);
