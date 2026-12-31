/**
 * Gaji berkanun (Agent 3): the PERKESO contribution file, the bank file template engine, and the
 * yearly remuneration summary, as pure functions and through their routes.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-statutory-files.mts
 *
 * The PERKESO record is checked against the sample on page 3 of PERKESO's "Combine SOCSO + EIS
 * Contribution Text File Format" v2.1 (13 Feb 2026), character for character. No bank layout is
 * tested because none is shipped: the templates here are invented and say so.
 *
 * Every staff, account, role, period, payslip, template and log row is created here and removed at
 * the end; the module's settings are put back as they were. Bank account numbers are fictional.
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
section('PERKESO: medan ikut spesifikasi v2.1');
const perkeso = await import('../apps/server/src/hr/statutory/perkeso-file.js');
check('amaun: kanan, sekurang-kurangnya 4 digit, sen', [perkeso.perkesoAmount(0, 6), perkeso.perkesoAmount(890, 6), perkeso.perkesoAmount(10415, 6), perkeso.perkesoAmount(820000, 14)], ['  0000', '  0890', ' 10415', '        820000']);
check('amaun: negatif, pecahan, terlalu lebar ditolak', [perkeso.perkesoAmount(-1, 6), perkeso.perkesoAmount(1.5, 6), perkeso.perkesoAmount(1234567, 6)], [null, null, null]);
check(
  'No. KP: 12 digit tanpa sengkang; pekerja asing guna No. PERKESO',
  [
    perkeso.perkesoIdNumber({ icNo: '900101-14-5678', socsoNo: null, citizenship: 'citizen' }),
    perkeso.perkesoIdNumber({ icNo: '900101145678', socsoNo: 'X', citizenship: null }),
    perkeso.perkesoIdNumber({ icNo: '90010114567', socsoNo: null, citizenship: 'pr' }),
    perkeso.perkesoIdNumber({ icNo: 'A1234567', socsoNo: 'SSFW-1234 5678', citizenship: 'foreign' }),
    perkeso.perkesoIdNumber({ icNo: null, socsoNo: null, citizenship: 'foreign' }),
  ],
  ['900101145678', '900101145678', null, 'SSFW12345678', null],
);
// Page 3 sample, the row "062026  820000 10415 2975 1190 1190 4465".
const sampleRow = {
  employerCode: 'E1300001111G',
  ssmNo: '200301012345',
  idNumber: '900101145678',
  name: 'Nama Pekerja Ujian',
  year: 2026,
  month: 6,
  wagesSen: 820000,
  socsoEmployerSen: 10415,
  socsoEmployeeSen: 2975,
  eisEmployerSen: 1190,
  eisEmployeeSen: 1190,
  skbbkEmployeeSen: 4465,
};
const sample = perkeso.perkesoLine(sampleRow);
const sampleLine = 'line' in sample ? sample.line : '';
check('rekod tepat 278 aksara', [sampleLine.length, perkeso.PERKESO_LINE_LENGTH], [278, 278]);
check('medan 1 (1-12), 2 (13-32), 3 (33-44)', [sampleLine.slice(0, 12), sampleLine.slice(12, 32), sampleLine.slice(32, 44)], ['E1300001111G', '200301012345        ', '900101145678']);
check('medan 4 (45-194): nama, rata kiri', sampleLine.slice(44, 194), 'Nama Pekerja Ujian'.padEnd(150, ' '));
check(
  'medan 5-11 (195-244) sama dengan baris contoh halaman 3',
  sampleLine.slice(194, 244),
  '062026' + '        820000' + ' 10415' + '  2975' + '  1190' + '  1190' + '  4465',
);
check('medan 12-13 (245-278): ruang kosong', sampleLine.slice(244), ' '.repeat(34));
const noSkbbk = perkeso.perkesoLine({ ...sampleRow, skbbkEmployeeSen: 0, ssmNo: null });
check('SKBBK tiada ditulis "0000"; MyCoID kosong = ruang', 'line' in noSkbbk ? [noSkbbk.line.slice(238, 244), noSkbbk.line.slice(12, 32)] : null, ['  0000', ' '.repeat(20)]);
check(
  'rekod ditolak, bukan diubah',
  [
    perkeso.perkesoLine({ ...sampleRow, employerCode: 'E13-0001' }),
    perkeso.perkesoLine({ ...sampleRow, name: 'Nur Aisyah binti Abdullah\u00e9' }),
    perkeso.perkesoLine({ ...sampleRow, name: 'x'.repeat(151) }),
    perkeso.perkesoLine({ ...sampleRow, month: 13 }),
    perkeso.perkesoLine({ ...sampleRow, socsoEmployerSen: 1_000_000 }),
    perkeso.perkesoLine({ ...sampleRow, idNumber: '' }),
  ],
  [{ fault: 'employerCode' }, { fault: 'nameCharacters' }, { fault: 'name' }, { fault: 'month' }, { fault: 'amount' }, { fault: 'idNumber' }],
);
check('senOf: ringgit ke sen tanpa ralat apungan', [perkeso.senOf(0.1 + 0.2), perkeso.senOf('19.75'), perkeso.senOf(1234.565)], [30, 1975, 123457]);

// ---------------------------------------------------------------------------
section('Templat fail bank: enjin');
const tpl = await import('../apps/server/src/hr/statutory/file-template.js');
type Layout = import('../apps/server/src/hr/statutory/file-template.js').TemplateLayout;
const rows = [
  { sequence: 1, employeeNo: 'E001', fullName: 'Ali bin Abu', icNo: '900101-14-5678', bankName: 'Bank A', bankAccount: '111122223333', payslipNo: 'PS-1', netPaySen: 345678 },
  { sequence: 2, employeeNo: 'E002', fullName: 'Siti, Aminah', icNo: null, bankName: 'Bank A', bankAccount: '99998888', payslipNo: 'PS-2', netPaySen: 5 },
];
const context = { periodCode: '2099-03', paymentDate: '2099-03-28', fileDate: '2099-03-27', count: 2, totalSen: 345683 };
const csv: Layout = {
  layout: 'delimited', delimiter: ',', quoting: 'asNeeded', lineEnding: 'crlf',
  header: [[{ source: 'literal', value: 'H' }, { source: 'period.paymentDate', format: 'DDMMYYYY' }, { source: 'summary.count' }, { source: 'summary.total', format: 'decimal' }]],
  columns: [{ source: 'literal', value: 'D' }, { source: 'staff.bankAccount' }, { source: 'staff.fullName', format: 'upper' }, { source: 'payslip.netPay', format: 'cents' }, { source: 'sequence' }],
  footer: [[{ source: 'literal', value: 'T' }, { source: 'summary.total', format: 'cents' }]],
};
check('templat CSV sah', tpl.checkLayout(csv), []);
check('templat menggunakan no. akaun', tpl.usesBankAccount(csv), true);
const csvOut = tpl.renderTemplate(csv, rows, context);
check(
  'CSV: kepala, rekod, kaki; petikan bila perlu; CRLF; jumlah tepat',
  'text' in csvOut ? csvOut.text : csvOut,
  'H,28032099,2,3456.83\r\nD,111122223333,ALI BIN ABU,345678,1\r\nD,99998888,"SITI, AMINAH",5,2\r\nT,345683\r\n',
);
const fixed: Layout = {
  layout: 'fixed', delimiter: null, quoting: 'none', lineEnding: 'lf', header: [], footer: [],
  columns: [
    { source: 'staff.bankAccount', width: 16 },
    { source: 'payslip.netPay', format: 'cents', width: 12, pad: 'zero' },
    { source: 'staff.fullName', width: 8, truncate: true },
    { source: 'staff.icNo', format: 'digits', width: 12 },
  ],
};
check('lebar tetap: lebar wajib', tpl.checkLayout({ ...fixed, columns: [{ source: 'staff.fullName' }] }), ['statutory.template.fault.widthRequired']);
const fixedOut = tpl.renderTemplate(fixed, [rows[0]!], context);
check('lebar tetap: tepat, sifar di kiri, nama dipotong, LF', 'text' in fixedOut ? fixedOut.text : fixedOut, '111122223333    000000345678Ali bin 900101145678\n');
check('IC kosong untuk lajur wajib: ditolak dengan nombor staf', tpl.renderTemplate(fixed, [rows[1]!], context), { fault: 'missingValue', part: 'row', line: 1, column: 4, employeeNo: 'E002' });
check('no. akaun tidak pernah dipotong', tpl.renderTemplate({ ...fixed, columns: [{ source: 'staff.bankAccount', width: 6, truncate: true }] }, [rows[0]!], context), { fault: 'tooLong', part: 'row', line: 1, column: 1, employeeNo: 'E001' });
check('pemisah dalam nilai tanpa petikan: ditolak', tpl.renderTemplate({ ...csv, quoting: 'none', header: [], footer: [] }, rows, context), { fault: 'needsQuoting', part: 'row', line: 2, column: 3, employeeNo: 'E002' });
// Semakan bebas F7: nilai staf yang bermula seperti formula hamparan ditolak, bukan diubah.
check('nama bermula =: ditolak', tpl.renderTemplate({ ...csv, header: [], footer: [] }, [{ ...rows[0]!, fullName: '=HYPERLINK("http://x")' }], context), { fault: 'formulaStart', part: 'row', line: 1, column: 3, employeeNo: 'E001' });
check('nama bermula @: ditolak', tpl.renderTemplate({ ...csv, header: [], footer: [] }, [{ ...rows[0]!, fullName: '@SUM(1)' }], context), { fault: 'formulaStart', part: 'row', line: 1, column: 3, employeeNo: 'E001' });
check('aksara bukan ASCII: ditolak', tpl.renderTemplate({ ...csv, header: [], footer: [] }, [{ ...rows[0]!, fullName: 'Ren\u00e9' }], context), { fault: 'characters', part: 'row', line: 1, column: 3, employeeNo: 'E001' });
check(
  'semakan templat: sumber, format, lajur kosong',
  [
    tpl.checkLayout({ ...csv, columns: [{ source: 'staff.salary' }] }),
    tpl.checkLayout({ ...csv, columns: [{ source: 'payslip.netPay', format: 'upper' }] }),
    tpl.checkLayout({ ...csv, columns: [] }),
    tpl.checkLayout({ ...csv, header: [[{ source: 'staff.fullName' }]] }),
  ],
  [['statutory.template.fault.source'], ['statutory.template.fault.format'], ['statutory.template.fault.noColumns', 'statutory.template.fault.emptyLine'], ['statutory.template.fault.source']],
);
check('nama fail: corak diisi dan dibersihkan', [tpl.templateFileName('GAJI_{period}_{date}.txt', context), tpl.templateFileName(null, context), tpl.templateFileName('../../x {period}', context)], ['GAJI_2099-03_20990327.txt', 'bank-2099-03.txt', '.._.._x_2099-03']);

// ---------------------------------------------------------------------------
section('Ringkasan tahunan: jumlah ke sen');
const yearly = await import('../apps/server/src/hr/statutory/yearly.js');
const zero = { basicSalary: 0, allowanceAmount: 0, overtimeAmount: 0, bonusAmount: 0, commissionAmount: 0, gross: 0, epfEmployee: 0, socsoEmployee: 0, eisEmployee: 0, lindungEmployee: 0, taxDeduction: 0, unpaidLeaveDeduction: 0 };
const summed = yearly.sumYear([{ ...zero, gross: 0.1, taxDeduction: 10.05 }, { ...zero, gross: 0.2, taxDeduction: 20.1 }]);
check('0.10 + 0.20 = 0.30; 10.05 + 20.10 = 30.15', [summed.gross, summed.taxDeduction, summed.payslips], [0.3, 30.15, 2]);
check('saraan kasar yang seimbang: tiada saraan lain', yearly.sumYear([{ ...zero, basicSalary: 3000, allowanceAmount: 150.5, overtimeAmount: 99.95, gross: 3250.45 }]).otherEarnings, 0);
check(
  'bahagian kasar tanpa lajur dilaporkan sebagai saraan lain, tidak hilang',
  yearly.sumYear([{ ...zero, basicSalary: 3000, gross: 3100.1 }, { ...zero, basicSalary: 100, gross: 100 }]).otherEarnings,
  100.1,
);
// F5: EA reports what was paid. Unpaid leave (a payslip deduction) comes off basic and gross.
const unpaid = yearly.sumYear([
  { ...zero, basicSalary: 3000, gross: 3000, unpaidLeaveDeduction: 230.77 },
  { ...zero, basicSalary: 3000, overtimeAmount: 120, gross: 3120 },
]);
check(
  'cuti tanpa gaji RM230.77 ditolak daripada gaji asas dan saraan kasar',
  [unpaid.basicSalary, unpaid.gross, unpaid.unpaidLeaveDeduction, unpaid.otherEarnings],
  [5769.23, 5889.23, 230.77, 0],
);
const unpaidPdf = yearly.yearStatementBlocks({
  year: 2026,
  totals: unpaid,
  employer: { name: 'Majikan Ujian', taxNo: null },
  staff: { fullName: 'Ujian', employeeNo: 'U1', icNo: null, taxNo: null, epfNo: null, socsoNo: null, position: null },
  generatedOn: '2026-12-31',
} as Parameters<typeof yearly.yearStatementBlocks>[0]).map((block) => block.text);
check(
  'PDF: gaji asas selepas potongan, dengan catatan amaun cuti tanpa gaji',
  [unpaidPdf.includes('Gaji asas:  RM 5,769.23'), unpaidPdf.some((text) => text.includes('cuti tanpa gaji RM 230.77')), unpaidPdf.includes('Jumlah saraan kasar:  RM 5,889.23')],
  [true, true, true],
);
check(
  'PDF tanpa cuti tanpa gaji: tiada catatan',
  yearly.yearStatementBlocks({ year: 2026, totals: summed, employer: { name: 'X', taxNo: null }, staff: { fullName: 'U', employeeNo: 'U1', icNo: null, taxNo: null, epfNo: null, socsoNo: null, position: null }, generatedOn: '2026-12-31' } as Parameters<typeof yearly.yearStatementBlocks>[0]).some((block) => block.text.includes('cuti tanpa gaji')),
  false,
);
check('teks ringgit', [yearly.ringgitText(1234567.8), yearly.ringgitText(0), yearly.ringgitText(-5.5)], ['RM 1,234,567.80', 'RM 0.00', '-RM 5.50']);

// ---------------------------------------------------------------------------
section('Laluan sebenar');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const { encryptSecret } = await import('../apps/server/src/crypto.js');
const { statutoryRoutes } = await import('../apps/server/src/routes/statutory.js');
const { statutoryFileRoutes } = await import('../apps/server/src/routes/statutory-files.js');
const { statutoryPerkesoRoutes } = await import('../apps/server/src/routes/statutory-perkeso.js');
const { statutoryYearlyRoutes } = await import('../apps/server/src/routes/statutory-yearly.js');
const prisma = db();

const stamp = String(Date.now()).slice(-6);
const crud = ['create', 'view', 'edit', 'delete'];
const roleDefs = {
  filesAdmin: { 'hr.statutoryFiles': [...crud, 'generate'], 'hr.payrollSettings': ['view', 'edit'] },
  templater: { 'hr.statutoryFiles': [...crud] },
  filesViewer: { 'hr.statutoryFiles': ['view'] },
  taxViewer: { 'hr.statutory': ['view'] },
  taxExporter: { 'hr.statutory': ['view', 'export'] },
  staff: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
const created = { roles: [] as number[], staff: [] as number[], periods: [] as number[], templates: [] as number[] };
const priorSettings = await prisma.hrModuleSetting.findMany({ where: { module: 'statutory' } });
const ACCOUNT_1 = '7000111122223';
const ACCOUNT_2 = '7000999988887';

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A3 fail ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({ data: { employeeNo: `A3F-${who}-${stamp}`, fullName: `Ujian Fail ${who} ${stamp}` } });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email: `a3f-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: who === 'staff' ? 'staff' : 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }
  const person = async (key: string, data: Record<string, unknown>) => {
    const row = await prisma.staff.create({ data: { employeeNo: `A3F-${key}-${stamp}`, fullName: `Pekerja ${key} Ujian`, ...data } });
    created.staff.push(row.id);
    return row;
  };
  const p1 = await person('P1', { icNo: '900101-14-5678', citizenship: 'citizen', bankName: 'Bank Ujian', bankAccountEncrypted: encryptSecret(ACCOUNT_1), taxNo: 'SG 1234' });
  const p2 = await person('P2', { icNo: '850202-10-1234', citizenship: 'pr', bankName: 'Bank Ujian', bankAccountEncrypted: encryptSecret(ACCOUNT_2) });
  const p3 = await person('P3', { icNo: null, socsoNo: 'SSFW12345', citizenship: 'foreign', bankName: null, bankAccountEncrypted: null });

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
  await app.register(statutoryFileRoutes);
  await app.register(statutoryPerkesoRoutes);
  await app.register(statutoryYearlyRoutes);
  await app.ready();

  type Reply = { status: number; body: Record<string, any>; text: string; headers: Record<string, unknown> };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown): Promise<Reply> => {
    const response = await app.inject({ method, url, headers: who === null ? {} : { 'x-as': who }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body, text: response.body, headers: response.headers };
  };

  // ================================================================== periods and payslips
  const makePeriod = async (key: string, year: number, month: number, status: string) => {
    const ym = `${String(year)}-${String(month).padStart(2, '0')}`;
    const row = await prisma.payrollPeriod.create({
      data: {
        code: `A3F-${stamp}-${key}`, name: `Ujian fail ${key}`, periodYear: year, periodMonth: month,
        fromDate: dateOnlyFromKey(`${ym}-01`), toDate: dateOnlyFromKey(`${ym}-28`), paymentDate: dateOnlyFromKey(`${ym}-28`), status,
      },
    });
    created.periods.push(row.id);
    return row;
  };
  const slip = (periodId: number, staffId: number, no: string, fields: Record<string, unknown>) =>
    prisma.payslip.create({ data: { payslipNo: `A3F-${stamp}-${no}`, periodId, staffId, status: 'approved', ...fields } });

  const draft = await makePeriod('D', 2098, 2, 'draft');
  const approved = await makePeriod('A', 2098, 3, 'approved');
  await slip(approved.id, p1.id, 'A1', { gross: 3000, netPay: 2654.32, contributoryWages: 3000, socsoEmployer: 51.65, socsoEmployee: 14.75, eisEmployer: 5.9, eisEmployee: 5.9, lindungEmployee: 0 });
  await slip(approved.id, p2.id, 'A2', { gross: 8200, netPay: 7000.05, contributoryWages: 8200, socsoEmployer: 104.15, socsoEmployee: 29.75, eisEmployer: 11.9, eisEmployee: 11.9, lindungEmployee: 44.65 });
  await slip(approved.id, p3.id, 'A3', { gross: 1700, netPay: 1650, contributoryWages: 1700, socsoEmployer: 21.25, socsoEmployee: 0, eisEmployer: 0, eisEmployee: 0, lindungEmployee: 0 });
  await slip(approved.id, users.staff.staffId, 'A4', { gross: 0, netPay: 0, status: 'approved' });
  await slip(approved.id, users.taxViewer.staffId, 'A5', { gross: 100, netPay: 99, status: 'draft' });

  // ================================================================== templates
  section('  Templat');
  const template = {
    name: `Ujian A3 ${stamp}`,
    bankName: 'Bank Ujian (rekaan)',
    sourceDocument: 'Templat rekaan untuk ujian, bukan format mana-mana bank',
    layout: 'delimited', delimiter: '|', quoting: 'none', lineEnding: 'crlf', fileNamePattern: 'UJIAN_{period}.txt',
    header: [[{ source: 'literal', value: 'H' }, { source: 'period.paymentDate', format: 'YYYYMMDD' }, { source: 'summary.count' }]],
    columns: [{ source: 'staff.bankAccount' }, { source: 'payslip.netPay', format: 'cents' }, { source: 'staff.employeeNo' }],
    footer: [[{ source: 'literal', value: 'T' }, { source: 'summary.total', format: 'decimal' }]],
  };
  check('tanpa sesi: 401', (await call(null, 'GET', '/api/statutory/templates')).status, 401);
  check('staf biasa: 403', (await call('staff', 'GET', '/api/statutory/templates')).status, 403);
  check('skrin cukai sahaja: 403 pada templat', (await call('taxViewer', 'GET', '/api/statutory/templates')).status, 403);
  check('pemerhati fail: cipta ditolak', (await call('filesViewer', 'POST', '/api/statutory/templates', template)).status, 403);
  check('tanpa dokumen sumber: 400', (await call('templater', 'POST', '/api/statutory/templates', { ...template, sourceDocument: '' })).status, 400);
  check('lajur tidak sah: 400', (await call('templater', 'POST', '/api/statutory/templates', { ...template, columns: [{ source: 'staff.salary' }] })).status, 400);
  const madeTemplate = await call('templater', 'POST', '/api/statutory/templates', template);
  created.templates.push(madeTemplate.body.id);
  check('templat dicipta', [madeTemplate.status, madeTemplate.body.columns.length, madeTemplate.body.purpose], [200, 3, 'bank']);
  check('nama berulang: 409', (await call('templater', 'POST', '/api/statutory/templates', template)).status, 409);
  const preview = await call('filesViewer', 'POST', '/api/statutory/templates/preview', template);
  check('pratonton: dua orang rekaan sahaja', [preview.status, preview.body.text?.split('\r\n')[1], preview.body.fileName], [200, '000000000000|345678|CONTOH001', 'UJIAN_CONTOH.txt']);
  check('ubah templat tiada: 404', (await call('templater', 'PUT', '/api/statutory/templates/999999999', template)).status, 404);
  check('pemerhati: padam ditolak', (await call('filesViewer', 'DELETE', `/api/statutory/templates/${madeTemplate.body.id}`)).status, 403);
  const throwaway = await call('templater', 'POST', '/api/statutory/templates', { ...template, name: `Buang ${stamp}` });
  check('padam templat', (await call('templater', 'DELETE', `/api/statutory/templates/${throwaway.body.id}`)).status, 200);

  // ================================================================== bank file
  section('  Fail bank');
  const bank = (who: Who, body: Record<string, unknown>) => call(who, 'POST', '/api/statutory/files/bank', body);
  check('tanpa kebenaran Jana: 403', (await bank('templater', { periodId: approved.id, templateId: madeTemplate.body.id })).status, 403);
  check('tempoh draf: 409', (await bank('filesAdmin', { periodId: draft.id, templateId: madeTemplate.body.id })).body.code, 'period_not_approved');
  check('templat tiada: 404', (await bank('filesAdmin', { periodId: approved.id, templateId: 999999999 })).status, 404);
  check('tempoh tiada: 404', (await bank('filesAdmin', { periodId: 999999999, templateId: madeTemplate.body.id })).status, 404);
  const missing = await bank('filesAdmin', { periodId: approved.id, templateId: madeTemplate.body.id });
  check('staf tanpa akaun: 409 dengan nombor staf, tiada fail', [missing.status, missing.body.code, String(missing.body.error ?? missing.body.message).includes(p3.employeeNo)], [409, 'bank_account_missing', true]);
  const logsBefore = await prisma.statutoryFileLog.count({ where: { periodId: approved.id } });
  check('tiada log untuk percubaan yang ditolak', logsBefore, 0);
  const bankFile = await bank('filesAdmin', { periodId: approved.id, templateId: madeTemplate.body.id, skipMissing: true });
  check(
    'fail bank: kepala, dua rekod diluluskan (draf, sifar dan tanpa akaun dikecualikan), kaki, jumlah tepat',
    bankFile.text,
    `H|20980328|2\r\n${ACCOUNT_1}|265432|${p1.employeeNo}\r\n${ACCOUNT_2}|700005|${p2.employeeNo}\r\nT|9654.37\r\n`,
  );
  check('lampiran teks dengan nama fail templat', [bankFile.headers['content-disposition'], bankFile.headers['cache-control']], [`attachment; filename="UJIAN_A3F-${stamp}-A.txt"`, 'no-store']);
  const bankLog = await prisma.statutoryFileLog.findFirstOrThrow({ where: { periodId: approved.id, kind: 'bank' } });
  const { createHash } = await import('node:crypto');
  check(
    'log: siapa, berapa, jumlah, dikecualikan, hash fail',
    [bankLog.generatedBy, bankLog.rowCount, Number(bankLog.totalAmount), bankLog.skipped, bankLog.sha256, bankLog.templateId],
    [users.filesAdmin.accountId, 2, 9654.37, 1, createHash('sha256').update(bankFile.text, 'latin1').digest('hex'), madeTemplate.body.id],
  );
  const logs = await call('filesViewer', 'GET', '/api/statutory/files/logs');
  const logText = JSON.stringify(logs.body) + JSON.stringify(bankLog);
  check('nombor akaun tiada dalam log', [logs.status, logText.includes(ACCOUNT_1), logText.includes(ACCOUNT_2)], [200, false, false]);
  const activity = await prisma.activityLog.findMany({ where: { action: 'statutory.bankFile.generated', accountId: users.filesAdmin.accountId } });
  check('nombor akaun tiada dalam log aktiviti', activity.some((row) => JSON.stringify(row, (_key, value: unknown) => (typeof value === "bigint" ? String(value) : value)).includes(ACCOUNT_1)), false);
  const noAccountTemplate = await call('templater', 'POST', '/api/statutory/templates', { ...template, name: `Tanpa akaun ${stamp}`, columns: [{ source: 'staff.employeeNo' }, { source: 'payslip.netPay', format: 'decimal' }] });
  created.templates.push(noAccountTemplate.body.id);
  const noAccountFile = await bank('filesAdmin', { periodId: approved.id, templateId: noAccountTemplate.body.id });
  check('templat tanpa lajur akaun: semua tiga dibayar, tiada nyahsulit diperlukan', noAccountFile.text.split('\r\n').slice(1, 4), [`${p1.employeeNo}|2654.32`, `${p2.employeeNo}|7000.05`, `${p3.employeeNo}|1650.00`]);
  await prisma.statutoryFileTemplate.update({ where: { id: noAccountTemplate.body.id }, data: { active: false } });
  check('templat tidak aktif: 409', (await bank('filesAdmin', { periodId: approved.id, templateId: noAccountTemplate.body.id })).status, 409);

  // ================================================================== PERKESO file
  section('  Fail PERKESO');
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'statutory' } });
  const perk = (who: Who, periodId: number) => call(who, 'POST', '/api/statutory/files/perkeso', { periodId });
  check('tanpa kebenaran Jana: 403', (await perk('templater', approved.id)).status, 403);
  check('kod majikan belum ditetapkan: 409', (await perk('filesAdmin', approved.id)).body.code, 'perkeso_employer_code');
  check('tetapkan kod majikan', (await call('filesAdmin', 'PUT', '/api/statutory/settings', { perkesoEmployerCode: 'E1300001111G', perkesoSsmNo: '' })).status, 200);
  check('tempoh draf: 409', (await perk('filesAdmin', draft.id)).body.code, 'period_not_approved');
  const perkFile = await perk('filesAdmin', approved.id);
  const perkLines = perkFile.text.split('\r\n');
  check('tiga rekod (yang sifar tidak ditulis), setiap satu 278 aksara, CRLF', [perkFile.status, perkLines.length, perkLines.slice(0, 3).map((value) => value.length), perkLines[3]], [200, 4, [278, 278, 278], '']);
  check(
    'rekod P2 (KP 12 digit, SKBBK 44.65): medan 3 dan 5-11 tepat',
    [perkLines[1]!.slice(32, 44), perkLines[1]!.slice(194, 244)],
    ['850202101234', '032098' + '        820000' + ' 10415' + '  2975' + '  1190' + '  1190' + '  4465'],
  );
  check('pekerja asing: No. PERKESO dalam medan 3', perkLines[2]!.slice(32, 44), 'SSFW12345   ');
  const perkLog = await prisma.statutoryFileLog.findFirstOrThrow({ where: { periodId: approved.id, kind: 'perkeso' } });
  check('log PERKESO: 3 rekod, 1 dikecualikan, jumlah caruman tepat', [perkLog.rowCount, perkLog.skipped, Number(perkLog.totalAmount)], [3, 1, toRinggit([51.65, 14.75, 5.9, 5.9, 0, 104.15, 29.75, 11.9, 11.9, 44.65, 21.25])]);
  await prisma.staff.update({ where: { id: p2.id }, data: { icNo: '85020210123' } });
  const badIc = await perk('filesAdmin', approved.id);
  check('KP tidak lengkap: seluruh fail ditolak dengan nombor staf', [badIc.body.code, String(badIc.body.error ?? badIc.body.message).includes(p2.employeeNo)], ['perkeso_record_fault', true]);
  await prisma.staff.update({ where: { id: p2.id }, data: { icNo: '850202-10-1234', fullName: 'Pekerja P2 Ujian \u00c9' } });
  check('nama bukan ASCII: ditolak, tidak diubah', (await perk('filesAdmin', approved.id)).body.code, 'perkeso_record_fault');

  // ================================================================== yearly summary
  section('  Ringkasan tahunan');
  const paidJan = await makePeriod('Y1', 2097, 1, 'paid');
  const closedFeb = await makePeriod('Y2', 2097, 2, 'closed');
  const approvedMar = await makePeriod('Y3', 2097, 3, 'approved');
  await slip(paidJan.id, p1.id, 'Y1', { status: 'paid', basicSalary: 3000.1, gross: 3200.1, epfEmployee: 352.01, taxDeduction: 10.05, netPay: 2800 });
  await slip(closedFeb.id, p1.id, 'Y2', { status: 'paid', basicSalary: 3000.2, gross: 3200.2, epfEmployee: 352.02, taxDeduction: 20.1, netPay: 2800 });
  await slip(closedFeb.id, p2.id, 'Y2b', { status: 'cancelled', gross: 9999, netPay: 9999 });
  await slip(approvedMar.id, p1.id, 'Y3', { status: 'approved', gross: 5000, netPay: 4000 });
  check('skrin fail sahaja: 403 pada ringkasan', (await call('filesViewer', 'GET', '/api/statutory/yearly?year=2097')).status, 403);
  const summary = await call('taxViewer', 'GET', '/api/statutory/yearly?year=2097');
  const p1Row = (summary.body.rows as Array<any>).find((row) => row.id === p1.id);
  check(
    'P1: dua slip dibayar sahaja, jumlah ke sen',
    [p1Row?.totals.payslips, p1Row?.totals.basicSalary, p1Row?.totals.gross, p1Row?.totals.epfEmployee, p1Row?.totals.taxDeduction],
    [2, 6000.3, 6400.3, 704.03, 30.15],
  );
  check('slip dibatalkan tidak dikira; tempoh lulus belum bayar dilaporkan', [(summary.body.rows as Array<any>).some((row) => row.id === p2.id), summary.body.unpaidPeriods >= 1], [false, true]);
  check('PDF tanpa kebenaran Eksport: 403', (await call('taxViewer', 'GET', `/api/statutory/yearly/${p1.id}/2097/pdf`)).status, 403);
  check('PDF staf tanpa slip: 404', (await call('taxExporter', 'GET', `/api/statutory/yearly/${p3.id}/2097/pdf`)).status, 404);
  check('PDF staf tiada: 404', (await call('taxExporter', 'GET', '/api/statutory/yearly/999999999/2097/pdf')).status, 404);
  const pdf = await app.inject({ method: 'GET', url: `/api/statutory/yearly/${p1.id}/2097/pdf`, headers: { 'x-as': 'taxExporter' } });
  check('PDF dijana', [pdf.statusCode, pdf.headers['content-type'], pdf.rawPayload.subarray(0, 5).toString('latin1')], [200, 'application/pdf', '%PDF-']);
  const yearlyLog = await prisma.statutoryFileLog.findFirst({ where: { kind: 'yearly', staffId: p1.id, year: 2097 } });
  check('PDF direkod: 2 slip, kasar 6400.30', [yearlyLog?.rowCount, Number(yearlyLog?.totalAmount), yearlyLog?.generatedBy], [2, 6400.3, users.taxExporter.accountId]);

  await app.close();
} finally {
  await prisma.statutoryFileLog.deleteMany({ where: { OR: [{ periodId: { in: created.periods } }, { staffId: { in: created.staff } }, { templateId: { in: created.templates } }] } });
  await prisma.statutoryFileTemplate.deleteMany({ where: { name: { contains: stamp } } });
  await prisma.payslip.deleteMany({ where: { periodId: { in: created.periods } } });
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: created.periods } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'statutory' } });
  for (const row of priorSettings) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  await disconnectDb();
}

function toRinggit(values: number[]): number {
  return values.reduce((sum, value) => sum + Math.round(value * 100), 0) / 100;
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
