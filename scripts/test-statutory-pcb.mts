/**
 * Gaji berkanun (Agent 3): settings, TP1/TP3, and the PCB suggestion workflow.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-statutory-pcb.mts
 *
 * The LHDN specification could not be obtained, so no real PCB engine exists. The workflow is
 * exercised with a test engine that is obviously not a tax calculation (1% of gross plus one sen
 * per TP1 line), and the real list is checked to be empty. When the specification is implemented,
 * its worked examples go in the PENDING section below, to the sen.
 *
 * Routes run in-process against this worktree's database. Test staff, accounts, roles, periods,
 * payslips and declarations are created here and removed at the end; the module's settings are
 * put back exactly as they were.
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
section('Tetapan: lalai dan semakan');
const settingsLib = await import('../apps/server/src/hr/statutory/settings.js');
const defaults = settingsLib.parseStatutorySettings([]);
check('PCB lalai MATI', [defaults.pcbEnabled, settingsLib.pcbIsOn(defaults)], ['0', false]);
check('baris tidak dikenali diabaikan', settingsLib.parseStatutorySettings([{ key: 'lain', value: 'x' }, { key: 'pcbEnabled', value: '1' }]).pcbEnabled, '1');
check(
  'kod majikan PERKESO: 12 aksara alfanumerik sahaja',
  [
    Object.keys(settingsLib.checkStatutorySettings({ perkesoEmployerCode: 'E1300001111G' })),
    Object.keys(settingsLib.checkStatutorySettings({ perkesoEmployerCode: 'E1300001111GX' })),
    Object.keys(settingsLib.checkStatutorySettings({ perkesoEmployerCode: 'E13-0001' })),
    Object.keys(settingsLib.checkStatutorySettings({ pcbEnabled: 'yes' })),
  ],
  [[], ['perkesoEmployerCode'], ['perkesoEmployerCode'], ['pcbEnabled']],
);

section('TP1/TP3: semakan tulen');
const tax = await import('../apps/server/src/hr/statutory/tax-declarations.js');
const blank = {
  residency: null, disabledSelf: null, spouseDisabled: null, childrenUnder18: null, childrenStudying: null, childrenDisabled: null,
  prevEmployerName: null, prevEmployerTaxNo: null, prevFrom: null, prevTo: null,
  prevGross: 0, prevEpf: 0, prevPcb: 0, prevZakat: 0, prevOtherDeductions: 0, note: null,
} as const;
check('borang kosong sah', tax.checkTaxYear(2027, { ...blank }), {});
check('tahun di luar julat', Object.keys(tax.checkTaxYear(1999, { ...blank })), ['year']);
check('angka TP3 tanpa nama majikan lama ditolak', tax.checkTaxYear(2027, { ...blank, prevGross: 1000 }), { prevEmployerName: 'statutory.tax.fault.prevEmployer' });
check('pecahan sen ditolak', Object.keys(tax.checkTaxYear(2027, { ...blank, prevEmployerName: 'X', prevGross: 10.005 })), ['prevGross']);
check(
  'tempoh TP3 mesti dalam tahun dan tertib',
  tax.checkTaxYear(2027, { ...blank, prevFrom: '2026-12-01', prevTo: '2027-01-31' }),
  { prevFrom: 'statutory.tax.fault.prevOutsideYear' },
);
check('tamat sebelum mula', tax.checkTaxYear(2027, { ...blank, prevFrom: '2027-03-01', prevTo: '2027-02-01' }), { prevTo: 'statutory.tax.fault.prevOrder' });
check('anak negatif ditolak', Object.keys(tax.checkTaxYear(2027, { ...blank, childrenUnder18: -1 })), ['childrenUnder18']);
check(
  'TP1: bulan, jenis, kategori, amaun',
  [
    tax.checkRelief({ month: 13, kind: 'relief', category: 'X', amount: 1, note: null }),
    tax.checkRelief({ month: 1, kind: 'lain' as never, category: 'X', amount: 1, note: null }),
    tax.checkRelief({ month: 1, kind: 'zakat', category: ' ', amount: 1, note: null }),
    tax.checkRelief({ month: 1, kind: 'rebate', category: 'X', amount: 0, note: null }),
    tax.checkRelief({ month: 12, kind: 'relief', category: 'X', amount: 99.99, note: null }),
  ],
  [{ month: 'statutory.relief.fault.month' }, { kind: 'statutory.relief.fault.kind' }, { category: 'statutory.relief.fault.category' }, { amount: 'statutory.relief.fault.amount' }, {}],
);
check(
  'jumlah TP1 hingga bulan, ke sen (0.1 + 0.2 = 0.30 tepat)',
  tax.reliefTotals(
    [
      { month: 1, kind: 'relief', amount: 0.1 },
      { month: 2, kind: 'relief', amount: 0.2 },
      { month: 2, kind: 'zakat', amount: 50 },
      { month: 3, kind: 'relief', amount: 1000 },
    ],
    2,
  ),
  { relief: 0.3, rebate: 0, zakat: 50 },
);

section('PCB: tiada enjin sebenar sehingga spesifikasi diperoleh');
const pcb = await import('../apps/server/src/hr/statutory/pcb.js');
check('tiada pelaksanaan untuk 2026, 2027 atau 2099', [pcb.pcbEngineFor(2026), pcb.pcbEngineFor(2027), pcb.pcbEngineFor(2099)], [null, null, null]);
check(
  'hasil dibersihkan: negatif, NaN dan pecahan sen ditolak',
  [pcb.cleanResult({ amount: -1, breakdown: [] }), pcb.cleanResult({ amount: Number.NaN, breakdown: [] }), pcb.cleanResult({ amount: 1.005, breakdown: [] }), pcb.cleanResult({ amount: 12.3, breakdown: [] })?.amount],
  [null, null, null, 12.3],
);

section('PENDING: contoh rasmi Spesifikasi Kaedah Pengiraan Berkomputer PCB');
console.log('  [pending] Spesifikasi PCB 2026/2027 LHDN belum diperoleh (laman LHDN menyekat muat turun automatik).');
console.log('            Apabila diperoleh: tambah enjin dalam hr/statutory/pcb.ts dan uji setiap contoh rasmi di sini, ke sen.');

// ---------------------------------------------------------------------------
section('Laluan sebenar');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const { toSen } = await import('../apps/server/src/hr/money.js');
const { statutoryRoutes } = await import('../apps/server/src/routes/statutory.js');
const { statutoryPcbRoutes } = await import('../apps/server/src/routes/statutory-pcb.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const prisma = db();

const stamp = String(Date.now()).slice(-6);
const crud = ['create', 'view', 'edit', 'delete'];
const roleDefs = {
  admin: { 'hr.statutory': [...crud, 'export'], 'hr.payrollPeriods': ['view', 'edit', 'approve'], 'hr.payrollSettings': ['view', 'edit'] },
  officer: { 'hr.statutory': [...crud] },
  viewer: { 'hr.statutory': ['view'] },
  filesOnly: { 'hr.statutoryFiles': ['view'] },
  staff1: {},
  staff2: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], periods: [] as number[] };
const priorSettings = await prisma.hrModuleSetting.findMany({ where: { module: 'statutory' } });

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A3 berkanun ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({
      data: {
        employeeNo: `A3P-${who}-${stamp}`,
        fullName: `Ujian Berkanun ${who} ${stamp}`,
        basicSalary: 4000,
        maritalStatus: who === 'staff1' ? 'married' : 'single',
        spouseWorking: who === 'staff1' ? false : null,
        childrenCount: who === 'staff1' ? 2 : 0,
      },
    });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a3p-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: who.startsWith('staff') ? 'staff' : 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }

  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const who = request.headers['x-as'] as Who | undefined;
    if (who === undefined) return;
    const u = users[who];
    (request as unknown as { user: unknown }).user = {
      accountId: u.accountId, staffId: u.staffId, employeeNo: u.employeeNo, fullName: u.fullName, email: 'x@ujian.invalid',
      accountType: 'admin', roleName: 'ujian', roleId: u.roleId, permissions: roleDefs[who], locale: null,
    };
  });
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError
      ? sendError(reply, error)
      : reply.status((error as { statusCode?: number }).statusCode ?? 500).send({ error: String(error) }),
  );
  await app.register(statutoryRoutes);
  await app.register(statutoryPcbRoutes);
  await app.register(payrollRoutes);
  await app.ready();

  type Reply = { status: number; body: Record<string, any> };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown): Promise<Reply> => {
    const response = await app.inject({ method, url, headers: who === null ? {} : { 'x-as': who }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body };
  };

  // ================================================================== settings
  section('  Tetapan');
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'statutory' } });
  check('tanpa sesi: 401', (await call(null, 'GET', '/api/statutory/settings')).status, 401);
  check('staf biasa: 403', (await call('staff1', 'GET', '/api/statutory/settings')).status, 403);
  check('skrin fail sahaja boleh membaca tetapan', (await call('filesOnly', 'GET', '/api/statutory/settings')).status, 200);
  const settings = await call('viewer', 'GET', '/api/statutory/settings');
  check('lalai: PCB MATI, tiada enjin, sumber diperlukan disenaraikan', [settings.body.settings.pcbEnabled, settings.body.pcb.enabled, settings.body.pcb.engineThisYear, settings.body.sources.needed.length > 0, settings.body.mayEdit], ['0', false, null, true, false]);
  check('pegawai berkanun tanpa Tetapan Gaji: ubah tetapan ditolak', (await call('officer', 'PUT', '/api/statutory/settings', { pcbEnabled: '1' })).status, 403);
  check('kod majikan tidak sah ditolak', (await call('admin', 'PUT', '/api/statutory/settings', { perkesoEmployerCode: 'ABC-123' })).status, 400);
  check('kunci tidak dikenali ditolak', (await call('admin', 'PUT', '/api/statutory/settings', { lain: '1' })).status, 400);
  const savedSettings = await call('admin', 'PUT', '/api/statutory/settings', { employerTaxNo: 'E 1234567890' });
  check('No. E disimpan, PCB kekal MATI', [savedSettings.status, savedSettings.body.settings.employerTaxNo, savedSettings.body.settings.pcbEnabled], [200, 'E 1234567890', '0']);

  // ================================================================== TP1 / TP3
  section('  TP1/TP3');
  const s1 = users.staff1.staffId;
  const s2 = users.staff2.staffId;
  check('staf biasa: TP1/TP3 orang lain ditolak', (await call('staff1', 'GET', `/api/statutory/tax/${s2}/2099`)).status, 403);
  check('staf tidak wujud: 404', (await call('viewer', 'GET', '/api/statutory/tax/999999999/2099')).status, 404);
  check('tahun tidak sah: 404', (await call('viewer', 'GET', `/api/statutory/tax/${s1}/1990`)).status, 404);
  const empty = await call('viewer', 'GET', `/api/statutory/tax/${s1}/2099`);
  check('belum direkod: tiada pengisytiharan, maklumat staf dari rekod staf', [empty.body.declaration, empty.body.reliefs, empty.body.staff.maritalStatus, empty.body.staff.childrenCount], [null, [], 'married', 2]);
  const tp3 = { residency: 'resident', disabledSelf: false, childrenUnder18: 2, prevEmployerName: 'Majikan Lama Ujian', prevFrom: '2099-01-01', prevTo: '2099-02-28', prevGross: 8000.5, prevEpf: 880, prevPcb: 120.4, prevZakat: 0, prevOtherDeductions: 0 };
  check('pemerhati: simpan ditolak', (await call('viewer', 'PUT', `/api/statutory/tax/${s1}/2099`, tp3)).status, 403);
  check('angka TP3 tanpa nama majikan: 400', (await call('officer', 'PUT', `/api/statutory/tax/${s1}/2099`, { ...tp3, prevEmployerName: '' })).status, 400);
  const savedTp3 = await call('officer', 'PUT', `/api/statutory/tax/${s1}/2099`, tp3);
  check('TP3 disimpan tepat', [savedTp3.status, savedTp3.body.declaration?.prevGross, savedTp3.body.declaration?.prevPcb, savedTp3.body.declaration?.prevTo], [200, 8000.5, 120.4, '2099-02-28']);
  const again = await call('officer', 'PUT', `/api/statutory/tax/${s1}/2099`, { ...tp3, prevGross: 8100 });
  check('simpan semula: satu baris dikemas kini, bukan dua', [again.status, await prisma.statutoryTaxYear.count({ where: { staffId: s1, year: 2099 } })], [200, 1]);
  check('pemerhati: tambah TP1 ditolak', (await call('viewer', 'POST', `/api/statutory/tax/${s1}/2099/reliefs`, { month: 3, kind: 'relief', category: 'X', amount: 10 })).status, 403);
  const r1 = await call('officer', 'POST', `/api/statutory/tax/${s1}/2099/reliefs`, { month: 3, kind: 'relief', category: 'Kategori dari borang TP1', amount: 250.5 });
  const r2 = await call('officer', 'POST', `/api/statutory/tax/${s1}/2099/reliefs`, { month: 3, kind: 'zakat', category: 'Zakat', amount: 30 });
  const rOther = await call('officer', 'POST', `/api/statutory/tax/${s2}/2099/reliefs`, { month: 3, kind: 'relief', category: 'Milik staf 2', amount: 99 });
  check('tiga baris TP1 dicipta', [r1.status, r2.status, rOther.status], [200, 200, 200]);
  check('TP1 amaun sifar ditolak', (await call('officer', 'POST', `/api/statutory/tax/${s1}/2099/reliefs`, { month: 3, kind: 'relief', category: 'X', amount: 0 })).status, 400);
  check('ubah TP1', (await call('officer', 'PUT', `/api/statutory/reliefs/${r1.body.id}`, { month: 3, kind: 'relief', category: 'Kategori dari borang TP1', amount: 260 })).status, 200);
  check('ubah TP1 yang tiada: 404', (await call('officer', 'PUT', '/api/statutory/reliefs/999999999', { month: 3, kind: 'relief', category: 'X', amount: 1 })).status, 404);
  check('pemerhati: padam TP1 ditolak', (await call('viewer', 'DELETE', `/api/statutory/reliefs/${r2.body.id}`)).status, 403);
  // Semakan bebas F10: pegawai tidak boleh mengubah TP1/TP3 sendiri.
  const own = users.officer.staffId;
  check('pegawai: simpan TP3 sendiri ditolak 403', (await call('officer', 'PUT', `/api/statutory/tax/${own}/2099`, tp3)).status, 403);
  check('pegawai: tambah TP1 sendiri ditolak 403', (await call('officer', 'POST', `/api/statutory/tax/${own}/2099/reliefs`, { month: 3, kind: 'relief', category: 'X', amount: 10 })).status, 403);
  const ownRelief = await prisma.statutoryTaxRelief.create({ data: { staffId: own, year: 2099, month: 3, kind: 'relief', category: 'Dimasukkan pegawai lain', amount: 10 } });
  check('pegawai: ubah TP1 sendiri ditolak 403', (await call('officer', 'PUT', `/api/statutory/reliefs/${ownRelief.id}`, { month: 3, kind: 'relief', category: 'X', amount: 9999 })).status, 403);
  check('pegawai: padam TP1 sendiri ditolak 403', (await call('officer', 'DELETE', `/api/statutory/reliefs/${ownRelief.id}`)).status, 403);
  check('TP1 sendiri tidak berubah', [await prisma.statutoryTaxYear.count({ where: { staffId: own, year: 2099 } }), Number((await prisma.statutoryTaxRelief.findUniqueOrThrow({ where: { id: ownRelief.id } })).amount)], [0, 10]);
  await prisma.statutoryTaxRelief.delete({ where: { id: ownRelief.id } });

  const listed = await call('viewer', 'GET', `/api/statutory/tax/${s1}/2099`);
  check('senarai TP1 staf 1 sahaja', (listed.body.reliefs as Array<{ amount: number; category: string }>).map((row) => [row.category, row.amount]), [['Kategori dari borang TP1', 260], ['Zakat', 30]]);

  section('  Saya: TP1/TP3 sendiri sahaja');
  const mine1 = await call('staff1', 'GET', '/api/saya/cukai?year=2099');
  const mine2 = await call('staff2', 'GET', '/api/saya/cukai?year=2099');
  check('staf 1 melihat TP3 dan TP1 sendiri', [mine1.status, mine1.body.declaration?.prevGross, (mine1.body.reliefs as unknown[]).length], [200, 8100, 2]);
  check('staf 2 tidak melihat apa-apa milik staf 1', [mine2.body.declaration, (mine2.body.reliefs as Array<{ category: string }>).map((row) => row.category)], [null, ['Milik staf 2']]);
  check('Saya mengabaikan staffId dalam query', (await call('staff2', 'GET', `/api/saya/cukai?year=2099&staffId=${s1}`)).body.declaration, null);
  check('tanpa sesi: 401', (await call(null, 'GET', '/api/saya/cukai')).status, 401);

  // ================================================================== PCB
  section('  PCB: tempoh dan slip ujian');
  const makePeriod = async (month: number, status: string, paymentKey?: string) => {
    const key = `2099-${String(month).padStart(2, '0')}`;
    const period = await prisma.payrollPeriod.create({
      data: {
        code: `A3P-${stamp}-${String(month)}`, name: `Ujian berkanun ${key}`, periodYear: 2099, periodMonth: month,
        fromDate: dateOnlyFromKey(`${key}-01`), toDate: dateOnlyFromKey(`${key}-28`), paymentDate: dateOnlyFromKey(paymentKey ?? `${key}-28`), status,
      },
    });
    created.periods.push(period.id);
    return period;
  };
  const slip = (periodId: number, staffId: number, no: string, gross: number, extra: Record<string, unknown> = {}) => {
    const epf = toSen(gross * 0.11);
    return prisma.payslip.create({
      data: {
        payslipNo: `A3P-${stamp}-${no}`, periodId, staffId, status: 'draft', basicSalary: gross, gross, epfWages: gross, contributoryWages: gross,
        epfEmployee: epf, socsoEmployee: 19.75, eisEmployee: 7.9, lindungEmployee: 0, totalDeductions: toSen(epf + 19.75 + 7.9),
        reimbursementAmount: 50, netPay: toSen(gross - epf - 19.75 - 7.9 + 50), ...extra,
      },
    });
  };
  // January settled (feeds "earlier"), March is the one being worked on.
  const jan = await makePeriod(1, 'closed');
  await slip(jan.id, s1, 'J1', 4000, { taxDeduction: 25, status: 'paid' });
  const march = await makePeriod(3, 'processing');
  const slipA = await slip(march.id, s1, 'A', 4000);
  const slipB = await slip(march.id, s2, 'B', 4000);
  const slipC = await slip(march.id, users.officer.staffId, 'C', 3000, { status: 'cancelled' });
  const before = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } });

  section('  PCB MATI (lalai): tiada apa berubah');
  check('cadangan ditolak: pcb_disabled', [(await call('admin', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`)).status, (await call('admin', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`)).body.code], [409, 'pcb_disabled']);
  const offView = await call('viewer', 'GET', `/api/statutory/pcb/periods/${march.id}`);
  check('senarai: dua slip hidup (yang dibatalkan tidak), tiada cadangan, MATI', [offView.status, offView.body.enabled, (offView.body.rows as unknown[]).length, (offView.body.rows as Array<{ suggestion: unknown }>).every((row) => row.suggestion === null)], [200, false, 2, true]);
  const unchanged = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } });
  check('slip gaji sama seperti sebelum (PCB, potongan, bersih)', [Number(unchanged.taxDeduction), Number(unchanged.totalDeductions), Number(unchanged.netPay)], [Number(before.taxDeduction), Number(before.totalDeductions), Number(before.netPay)]);
  check('tiada baris cadangan ditulis', await prisma.statutoryPcbSuggestion.count({ where: { periodId: march.id } }), 0);

  section('  PCB HIDUP tetapi spesifikasi belum ada');
  check('admin menghidupkan PCB', (await call('admin', 'PUT', '/api/statutory/settings', { pcbEnabled: '1' })).body.settings?.pcbEnabled, '1');
  const pending = await call('officer', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`);
  check('cadangan ditolak: pcb_spec_pending', [pending.status, pending.body.code], [409, 'pcb_spec_pending']);

  section('  PCB dengan enjin ujian (bukan pengiraan cukai)');
  pcb.setPcbEnginesForTesting([
    {
      id: 'ujian-bukan-cukai',
      title: 'Enjin ujian — bukan pengiraan cukai',
      source: 'scripts/test-statutory-pcb.mts',
      covers: (year) => year === 2099,
      compute: (input) => ({
        amount: toSen(input.payslip.gross * 0.01 + input.reliefs.length / 100),
        breakdown: [
          { key: 'gross', value: input.payslip.gross },
          { key: 'earlierPcb', value: input.earlier.pcb },
          { key: 'prevGross', value: input.declaration?.prevGross ?? 0 },
        ],
      }),
    },
  ]);
  check('pemerhati: kira ditolak', (await call('viewer', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`)).status, 403);
  check('tempoh tiada: 404', (await call('officer', 'POST', '/api/statutory/pcb/periods/999999999/suggest')).status, 404);
  const suggested = await call('officer', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`);
  check('dua cadangan dikira', [suggested.status, suggested.body.computed, suggested.body.kept], [200, 2, 0]);
  const onView = await call('viewer', 'GET', `/api/statutory/pcb/periods/${march.id}`);
  const rowA = (onView.body.rows as Array<any>).find((row) => row.payslipId === slipA.id);
  const rowB = (onView.body.rows as Array<any>).find((row) => row.payslipId === slipB.id);
  check('staf 1: 1% x 4000 + 2 baris TP1 = 40.02; Januari dan TP3 dibaca', [rowA.suggestion.amount, rowA.suggestion.stale, rowA.suggestion.breakdown], [40.02, false, [{ key: 'gross', value: 4000 }, { key: 'earlierPcb', value: 25 }, { key: 'prevGross', value: 8100 }]]);
  check('staf 2: TP1 bulan 3 milik sendiri sahaja = 40.01', rowB.suggestion.amount, 40.01);
  check('cadangan belum menyentuh slip', Number((await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } })).taxDeduction), 0);

  section('  Terima, tolak ganti, dan kebenaran slip gaji');
  check('pegawai tanpa Ubah slip gaji: terima ditolak', (await call('officer', 'POST', `/api/statutory/pcb/suggestions/${rowA.suggestion.id}/accept`)).status, 403);
  check('cadangan tiada: 404', (await call('admin', 'POST', '/api/statutory/pcb/suggestions/999999999/accept')).status, 404);
  const accepted = await call('admin', 'POST', `/api/statutory/pcb/suggestions/${rowA.suggestion.id}/accept`);
  check('diterima', [accepted.status, accepted.body.amount], [200, 40.02]);
  const afterAccept = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id }, include: { lines: true } });
  check(
    'slip A: PCB 40.02, jumlah potongan dan bersih dikira semula (bayaran balik kekal)',
    [Number(afterAccept.taxDeduction), Number(afterAccept.totalDeductions), Number(afterAccept.netPay)],
    [40.02, toSen(Number(before.totalDeductions) + 40.02), toSen(Number(before.netPay) - 40.02)],
  );
  check('baris PCB ditulis', afterAccept.lines.filter((line) => line.source === 'tax').map((line) => [line.label, Number(line.amount)]), [['PCB', 40.02]]);
  // The manual route on slip B with the same figure must leave the same arithmetic.
  const manual = await call('admin', 'PATCH', `/api/payroll/payslips/${slipB.id}`, { taxDeduction: 40.02 });
  const afterManual = await prisma.payslip.findUniqueOrThrow({ where: { id: slipB.id }, include: { lines: true } });
  check(
    'kemasukan manual pada slip B memberi angka yang sama',
    [manual.status, Number(afterManual.taxDeduction), Number(afterManual.totalDeductions), Number(afterManual.netPay)],
    [200, 40.02, Number(afterAccept.totalDeductions), Number(afterAccept.netPay)],
  );
  // A payslip balances when its deductions are the sum of their parts and net is gross less them plus claims.
  const balance = (row: Record<string, unknown>) => {
    const sen = (key: string) => toSen(Number(row[key] ?? 0)) * 100;
    const parts = ['epfEmployee', 'socsoEmployee', 'eisEmployee', 'lindungEmployee', 'taxDeduction', 'loanDeduction', 'advanceDeduction', 'otherDeductions', 'unpaidLeaveDeduction'];
    const total = parts.reduce((sum, key) => sum + sen(key), 0);
    return [Math.round(total) === Math.round(sen('totalDeductions')), Math.round(sen('gross') - total + sen('reimbursementAmount')) === Math.round(sen('netPay'))];
  };
  check('kedua-dua slip seimbang', [balance(afterAccept), balance(afterManual)], [[true, true], [true, true]]);
  const periodRow = await prisma.payrollPeriod.findUniqueOrThrow({ where: { id: march.id } });
  const sums = await prisma.payslip.aggregate({ where: { periodId: march.id }, _sum: { netPay: true, totalDeductions: true } });
  check('jumlah tempoh = jumlah slipnya', [Number(periodRow.totalNet), Number(periodRow.totalDeductions)], [toSen(Number(sums._sum.netPay)), toSen(Number(sums._sum.totalDeductions))]);

  const recompute = await call('officer', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`);
  check('kira semula: keputusan yang sama angkanya dikekalkan', [recompute.body.computed, recompute.body.kept], [1, 1]);

  section('  Cadangan lapuk');
  await call('officer', 'PUT', `/api/statutory/tax/${s2}/2099`, { prevEmployerName: 'Lama', prevGross: 5000 });
  const staleView = await call('viewer', 'GET', `/api/statutory/pcb/periods/${march.id}`);
  const staleB = (staleView.body.rows as Array<any>).find((row) => row.payslipId === slipB.id);
  check('TP3 staf 2 berubah: cadangannya lapuk', staleB.suggestion.stale, true);
  const staleAccept = await call('admin', 'POST', `/api/statutory/pcb/suggestions/${staleB.suggestion.id}/accept`);
  check('terima cadangan lapuk ditolak: pcb_stale', [staleAccept.status, staleAccept.body.code], [409, 'pcb_stale']);
  check('tolak ganti: amaun bukan sen ditolak', (await call('admin', 'POST', `/api/statutory/pcb/suggestions/${staleB.suggestion.id}/override`, { amount: 10.001 })).status, 400);
  const overridden = await call('admin', 'POST', `/api/statutory/pcb/suggestions/${staleB.suggestion.id}/override`, { amount: 123.45 });
  const afterOverride = await prisma.payslip.findUniqueOrThrow({ where: { id: slipB.id } });
  check('tolak ganti 123.45 ditulis pada slip B', [overridden.status, Number(afterOverride.taxDeduction), balance(afterOverride)], [200, 123.45, [true, true]]);
  const decided = await prisma.statutoryPcbSuggestion.findUniqueOrThrow({ where: { id: staleB.suggestion.id } });
  check('keputusan direkod: overridden, oleh admin', [decided.status, Number(decided.decidedAmount), decided.decidedBy], ['overridden', 123.45, users.admin.accountId]);

  section('  Tempoh dikunci: tiada apa ditulis');
  await prisma.payrollPeriod.update({ where: { id: march.id }, data: { status: 'approved' } });
  const lockedBefore = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } });
  const lockedAccept = await call('admin', 'POST', `/api/statutory/pcb/suggestions/${rowA.suggestion.id}/accept`);
  const lockedOverride = await call('admin', 'POST', `/api/statutory/pcb/suggestions/${rowA.suggestion.id}/override`, { amount: 1 });
  const lockedSuggest = await call('officer', 'POST', `/api/statutory/pcb/periods/${march.id}/suggest`);
  check('terima, tolak ganti dan kira: semua 409 period_locked', [lockedAccept.body.code, lockedOverride.body.code, lockedSuggest.body.code], ['period_locked', 'period_locked', 'period_locked']);
  const lockedAfter = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } });
  check('slip gaji tempoh lulus tidak berubah', [Number(lockedAfter.taxDeduction), Number(lockedAfter.netPay), lockedAfter.updatedAt.getTime()], [Number(lockedBefore.taxDeduction), Number(lockedBefore.netPay), lockedBefore.updatedAt.getTime()]);
  check('slip yang dibatalkan tiada cadangan', await prisma.statutoryPcbSuggestion.count({ where: { payslipId: slipC.id } }), 0);

  section('  PCB dimatikan semula');
  await prisma.payrollPeriod.update({ where: { id: march.id }, data: { status: 'processing' } });
  await call('admin', 'PUT', '/api/statutory/settings', { pcbEnabled: '0' });
  check('selepas dimatikan: terima ditolak pcb_disabled', (await call('admin', 'POST', `/api/statutory/pcb/suggestions/${rowA.suggestion.id}/override`, { amount: 1 })).body.code, 'pcb_disabled');
  check('kemasukan manual pada slip masih berfungsi', (await call('admin', 'PATCH', `/api/payroll/payslips/${slipA.id}`, { taxDeduction: 41 })).status, 200);

  section('  F11: PCB melebihi gaji bersih menyekat kelulusan, tanpa dihadkan');
  const { negativeNetPay } = await import('../apps/server/src/hr/payroll.js');
  check(
    'punca: PCB (bersih positif tanpa PCB), lain (negatif walaupun tanpa PCB), tiada',
    [negativeNetPay({ netPay: -0.01, taxDeduction: 50 }), negativeNetPay({ netPay: -60, taxDeduction: 50 }), negativeNetPay({ netPay: -5, taxDeduction: 0 }), negativeNetPay({ netPay: 0, taxDeduction: 50 })],
    ['pcb', 'other', 'other', null],
  );
  const beforeBig = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } });
  const available = toSen(Number(beforeBig.netPay) + Number(beforeBig.taxDeduction));
  const big = await call('admin', 'PATCH', `/api/payroll/payslips/${slipA.id}`, { taxDeduction: toSen(available + 100) });
  const afterBig = await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } });
  check(
    'PCB lebih besar daripada gaji diterima seperti ditaip (tidak dihadkan), bersih negatif',
    [big.status, Number(afterBig.taxDeduction), Number(afterBig.netPay)],
    [200, toSen(available + 100), -100],
  );
  const refused = await call('admin', 'POST', `/api/payroll/periods/${march.id}/approve`, {});
  check(
    'kelulusan tempoh ditolak: 409 payslip_negative_net, menyebut PCB dan nombor slip',
    [refused.status, refused.body.code, String(refused.body.message ?? refused.body.error ?? '').includes('PCB'), String(refused.body.message ?? refused.body.error ?? '').includes(afterBig.payslipNo)],
    [409, 'payslip_negative_net', true, true],
  );
  check('tempoh kekal belum lulus', (await prisma.payrollPeriod.findUniqueOrThrow({ where: { id: march.id } })).status, 'processing');
  check('slip tidak diubah oleh percubaan kelulusan', Number((await prisma.payslip.findUniqueOrThrow({ where: { id: slipA.id } })).taxDeduction), toSen(available + 100));
  await call('admin', 'PATCH', `/api/payroll/payslips/${slipA.id}`, { taxDeduction: 41 });
  const approvedNow = await call('admin', 'POST', `/api/payroll/periods/${march.id}/approve`, {});
  check('selepas PCB dibetulkan: tempoh boleh diluluskan', approvedNow.status, 200);
  await prisma.payrollPeriod.update({ where: { id: march.id }, data: { status: 'processing' } });
  await prisma.payslip.updateMany({ where: { periodId: march.id, status: 'approved' }, data: { status: 'draft' } });
  pcb.setPcbEnginesForTesting(null);
  check('enjin ujian dibuang: senarai sebenar kosong semula', pcb.pcbEngineFor(2099), null);

  section('  Pemadaman slip memadam cadangannya');
  await prisma.payslip.delete({ where: { id: slipA.id } });
  check('cadangan slip A hilang bersama slipnya', await prisma.statutoryPcbSuggestion.count({ where: { payslipId: slipA.id } }), 0);

  await app.close();
} finally {
  pcb.setPcbEnginesForTesting(null);
  const staffIds = created.staff;
  await prisma.statutoryTaxRelief.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.statutoryTaxYear.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.payslip.deleteMany({ where: { periodId: { in: created.periods } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: created.periods } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'statutory' } });
  for (const row of priorSettings) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
