/**
 * The staff fields a payroll needs: date of birth, citizenship, household, statutory numbers and
 * the bank account.
 *
 * What is checked, in order:
 *   - the MyKad date is a suggestion with the right century, and never a date that does not exist;
 *   - the account number is masked to its last four digits;
 *   - the shared schema accepts what the form sends and refuses a future date of birth;
 *   - LINDUNG 24 Jam cannot be opted out of by a foreign worker;
 *   - the import reads every new column, refuses the payroll ones without the salary grant, and
 *     stores the account as ciphertext;
 *   - the routes: payroll fields withheld and refused without the grant, the account stored
 *     encrypted and returned masked, the full number only through its audited route, and no
 *     audit row anywhere holding a full account number.
 *
 * Every staff row it creates is removed at the end, with its audit rows.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-staff-payroll-fields.mts
 */
import { readFileSync } from 'node:fs';

import Fastify from 'fastify';

const { dateOfBirthFromMyKad, maskBankAccount } = await import('../packages/shared/src/mykad.js');
const { bankAccountSchema, staffInputSchema, staffUpdateSchema } = await import(
  '../packages/shared/src/schemas/staff.js'
);
const { lindungDecision } = await import('../apps/server/src/hr/payroll.js');

let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!pass) {
    console.log(`         expected ${JSON.stringify(expected)}`);
    console.log(`         actual   ${JSON.stringify(actual)}`);
    failures += 1;
  }
}
const section = (title: string): void => console.log(`\n${title}`);

// ---------------------------------------------------------------------------
section('Tarikh lahir dicadangkan daripada MyKad');
const TODAY = '2026-12-30';
check('880101-01-5123: 1988', dateOfBirthFromMyKad('880101-01-5123', TODAY), '1988-01-01');
check('ruang dan sengkang dibuang', dateOfBirthFromMyKad('880101 01 5123', TODAY), '1988-01-01');
check('050315: 2005, berumur 21', dateOfBirthFromMyKad('050315105555', TODAY), '2005-03-15');
check('111230: tepat 15 tahun, kekal 2011', dateOfBirthFromMyKad('111230105555', TODAY), '2011-12-30');
check('111231: belum 15 tahun, jadi 1911', dateOfBirthFromMyKad('111231105555', TODAY), '1911-12-31');
check('150101: 2015 terlalu muda, jadi 1915', dateOfBirthFromMyKad('150101105555', TODAY), '1915-01-01');
check('991231: 1999', dateOfBirthFromMyKad('991231105555', TODAY), '1999-12-31');
check('120229: 1912 tahun lompat', dateOfBirthFromMyKad('120229105555', TODAY), '1912-02-29');
check('bulan 13 ditolak', dateOfBirthFromMyKad('881301015123', TODAY), null);
check('31 April ditolak, tidak digulung', dateOfBirthFromMyKad('880431015123', TODAY), null);
check('29 Feb bukan tahun lompat ditolak', dateOfBirthFromMyKad('890229015123', TODAY), null);
check('hari 00 ditolak', dateOfBirthFromMyKad('880100015123', TODAY), null);
check('pasport: tiada cadangan', dateOfBirthFromMyKad('A12345678', TODAY), null);
check('11 digit: tiada cadangan', dateOfBirthFromMyKad('88010101512', TODAY), null);
check('kosong: tiada cadangan', dateOfBirthFromMyKad(null, TODAY), null);

// ---------------------------------------------------------------------------
section('Nombor akaun bertopeng');
check('empat digit terakhir sahaja', maskBankAccount('1122 3344 5566'), '••••••••5566');
check('sengkang dibuang dahulu', maskBankAccount('1122-3344-5566'), '••••••••5566');
check('empat digit: semua ditutup', maskBankAccount('1234'), '••••');
check('tiada nombor', maskBankAccount(null), null);
check('akaun dibersihkan', bankAccountSchema.safeParse('1122-3344 5566').data, '112233445566');
check('5 digit ditolak', bankAccountSchema.safeParse('12345').success, false);
check('huruf ditolak', bankAccountSchema.safeParse('11223344AB').success, false);
check('21 digit ditolak', bankAccountSchema.safeParse('1'.repeat(21)).success, false);

// ---------------------------------------------------------------------------
section('Skema borang staf');
const full = staffInputSchema.safeParse({
  employeeNo: 'X1',
  fullName: 'Ujian',
  dateOfBirth: '1988-01-01',
  citizenship: 'foreign',
  maritalStatus: 'married',
  spouseWorking: false,
  childrenCount: 3,
  epfNo: '12345678',
  socsoNo: '880101015123',
  taxNo: 'SG 10234567080',
  bankName: 'Maybank',
  bankAccount: '1122 3344 5566',
});
check('semua medan baharu diterima', full.success, true);
check('akaun bank dibersihkan dalam skema', full.data?.bankAccount, '112233445566');
check(
  'tarikh lahir masa depan ditolak',
  staffUpdateSchema.safeParse({ dateOfBirth: '2999-01-01' }).success,
  false,
);
check('tarikh lahir sebelum 1900 ditolak', staffUpdateSchema.safeParse({ dateOfBirth: '1899-12-31' }).success, false);
check('warganegara tidak dikenali ditolak', staffUpdateSchema.safeParse({ citizenship: 'mars' }).success, false);
check('taraf perkahwinan tidak dikenali ditolak', staffUpdateSchema.safeParse({ maritalStatus: 'x' }).success, false);
check('31 anak ditolak', staffUpdateSchema.safeParse({ childrenCount: 31 }).success, false);
check('anak negatif ditolak', staffUpdateSchema.safeParse({ childrenCount: -1 }).success, false);
check('No. KWSP dengan simbol ditolak', staffUpdateSchema.safeParse({ epfNo: '123/45' }).success, false);
check('null mengosongkan', staffUpdateSchema.safeParse({ bankAccount: null, epfNo: null }).success, true);

// ---------------------------------------------------------------------------
section('LINDUNG 24 Jam: bukan warganegara tidak boleh menarik diri');
const deducts = (...args: Parameters<typeof lindungDecision>): boolean => 'terms' in lindungDecision(...args);
const optedOut = { status: 'optedOut', statusFrom: '2026-07-01' };
check('warganegara menarik diri: tidak dipotong Ogos', deducts('2026-08', [{ effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 }], { ...optedOut, citizenship: 'citizen' }), false);
check('PR menarik diri: tidak dipotong Ogos', deducts('2026-08', [{ effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 }], { ...optedOut, citizenship: 'pr' }), false);
check('bukan warganegara menarik diri: tetap dipotong', deducts('2026-08', [{ effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 }], { ...optedOut, citizenship: 'foreign' }), true);
check('bukan warganegara dipotong majikan lain: tidak dipotong di sini', deducts('2026-08', [{ effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 }], { status: 'otherEmployer', statusFrom: null, citizenship: 'foreign' }), false);
check('tiada warganegara direkod: dianggap tempatan', deducts('2026-08', [{ effectiveFrom: '2026-06-01', employeeRate: 0.75, wageCeiling: 6000 }], optedOut), false);

// ---------------------------------------------------------------------------
section('Migrasi 006 menambah sahaja');
const migration = readFileSync('apps/server/prisma/migrations/006-staff-payroll-fields.sql', 'utf8')
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n');
check('tiada DROP', /\bDROP\b/i.test(migration), false);
check('tiada DELETE atau TRUNCATE', /\b(DELETE|TRUNCATE)\b/i.test(migration), false);
check('tiada UPDATE pada data sedia ada', /\bUPDATE\b/i.test(migration), false);
check('sepuluh lajur, setiap satu berpengawal', (migration.match(/ADD COLUMN/g) ?? []).length, 10);
check('setiap lajur boleh NULL', (migration.match(/ADD COLUMN `\w+` [A-Z()0-9,]+ NULL/g) ?? []).length, 10);

// ---------------------------------------------------------------------------
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { decryptSecret } = await import('../apps/server/src/crypto.js');
const { previewImport, startImport, getImportJob, importTemplate } = await import(
  '../apps/server/src/staff/import.js'
);
const { staffRoutes } = await import('../apps/server/src/staff/routes.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');

const prisma = db();
const stamp = String(Date.now()).slice(-7);
const createdIds: number[] = [];

try {
  section('Import: kolum baharu');
  const header =
    'No. Staf,Nama,No. KP,Tarikh Lahir,Warganegara,Taraf Perkahwinan,Pasangan Bekerja,Bilangan Anak,' +
    'No. KWSP,No. PERKESO,No. Cukai,Bank,No. Akaun';
  const good = [
    header,
    `IMP${stamp}A,Ujian Import A,880101015123,1988-01-01,Warganegara,Berkahwin,Ya,2,12345678,880101015123,SG 10234567080,Maybank,1122 3344 5566`,
    `IMP${stamp}B,Ujian Import B,,02/02/1990,Asing,bujang,,0,,,,,`,
  ].join('\n');

  const refused = await previewImport(good, { maySetSalary: false });
  check('tanpa kebenaran gaji: fail ditolak di pengepala', refused.problems.map((p) => p.field), ['header']);
  check('tanpa kebenaran gaji: tiada baris diterima', refused.valid.length, 0);

  const personalOnly = await previewImport(
    ['No. Staf,Nama,Tarikh Lahir,Warganegara', `IMP${stamp}C,Ujian C,1990-05-05,PR`].join('\n'),
    { maySetSalary: false },
  );
  check('tarikh lahir dan warganegara tidak perlukan kebenaran gaji', personalOnly.problems, []);
  check('PR dibaca', personalOnly.valid[0]?.citizenship, 'pr');

  const preview = await previewImport(good, { maySetSalary: true });
  check('dengan kebenaran gaji: tiada ralat', preview.problems, []);
  const [rowA, rowB] = preview.valid;
  check('tarikh ISO', rowA?.dateOfBirth, '1988-01-01');
  check('tarikh HH/BB/TTTT', rowB?.dateOfBirth, '1990-02-02');
  check('Warganegara → citizen, Asing → foreign', [rowA?.citizenship, rowB?.citizenship], ['citizen', 'foreign']);
  check('Berkahwin dan bujang (huruf kecil)', [rowA?.maritalStatus, rowB?.maritalStatus], ['married', 'single']);
  check('Ya → true, kosong → tiada', [rowA?.spouseWorking, rowB?.spouseWorking], [true, undefined]);
  check('bilangan anak sebagai nombor', [rowA?.childrenCount, rowB?.childrenCount], [2, 0]);
  check('nombor statutori', [rowA?.epfNo, rowA?.socsoNo, rowA?.taxNo], ['12345678', '880101015123', 'SG 10234567080']);
  check('akaun bank dibersihkan', rowA?.bankAccount, '112233445566');

  const bad = await previewImport(
    [
      header,
      `IMP${stamp}D,Ujian D,,31/02/1990,Marikh,Kahwin dua,Mungkin,dua,12/34,,,,12AB`,
      `IMP${stamp}E,Ujian E,,2999-01-01,,,,31,,,,,`,
    ].join('\n'),
    { maySetSalary: true },
  );
  check(
    'setiap kolum yang salah dinamakan',
    bad.problems.map((p) => `${p.line}:${p.field}`).sort(),
    [
      '2:bankAccount',
      '2:childrenCount',
      '2:citizenship',
      '2:dateOfBirth',
      '2:epfNo',
      '2:maritalStatus',
      '2:spouseWorking',
      '3:childrenCount',
      '3:dateOfBirth',
    ],
  );

  const template = await previewImport(importTemplate({ maySetSalary: true }), { maySetSalary: true });
  check('templat dengan gaji dibaca tanpa ralat', template.problems, []);
  check('templat: nombor akaun dalam templat dibersihkan', template.valid[0]?.bankAccount, '112233445566');
  const plainTemplate = await previewImport(importTemplate({ maySetSalary: false }), { maySetSalary: false });
  check('templat tanpa gaji dibaca tanpa ralat', plainTemplate.problems, []);
  check('templat tanpa gaji tiada kolum No. Akaun', importTemplate({ maySetSalary: false }).includes('Akaun'), false);

  section('Import: rekod ditulis');
  const job = startImport(preview.valid, []);
  for (let tries = 0; tries < 100 && getImportJob(job.jobId)?.status === 'running'; tries += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  check('import selesai', getImportJob(job.jobId)?.status, 'done');
  const imported = await prisma.staff.findMany({
    where: { employeeNo: { in: [`IMP${stamp}A`, `IMP${stamp}B`] } },
    orderBy: { employeeNo: 'asc' },
  });
  createdIds.push(...imported.map((row) => row.id));
  const [savedA, savedB] = imported;
  check('dua rekod dicipta', imported.length, 2);
  check('tarikh lahir disimpan', savedA?.dateOfBirth?.toISOString().slice(0, 10), '1988-01-01');
  check('akaun disimpan sebagai sifer, bukan nombor', savedA?.bankAccountEncrypted?.startsWith('v1:'), true);
  check('sifer tidak mengandungi nombor', savedA?.bankAccountEncrypted?.includes('112233445566'), false);
  check('sifer dinyahsulit kembali', savedA ? decryptSecret(savedA.bankAccountEncrypted!) : null, '112233445566');
  check('baris tanpa akaun: null', savedB?.bankAccountEncrypted, null);
  check('pasangan bekerja tidak diteka', savedB?.spouseWorking, null);

  // -------------------------------------------------------------------------
  section('Route: kebenaran gaji, penyulitan dan log audit');
  const admin = await prisma.userAccount.findFirst({ select: { id: true } });
  let permissions: Record<string, string[]> = {
    'staff.directory': ['view', 'create', 'edit', 'salary'],
  };
  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    (request as unknown as { user: unknown }).user = {
      accountId: admin?.id ?? null,
      fullName: 'Penguji',
      permissions,
    };
  });
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError
      ? sendError(reply, error)
      : reply.status((error as { statusCode?: number }).statusCode ?? 500).send({ error: String(error) }),
  );
  await app.register(staffRoutes);
  async function call(method: 'GET' | 'POST' | 'PATCH', url: string, payload?: unknown) {
    const response = await app.inject({ method, url, ...(payload ? { payload } : {}) });
    return { status: response.statusCode, body: response.json() as Record<string, any> };
  }
  const withSalary = { 'staff.directory': ['view', 'create', 'edit', 'salary'] };
  const withoutSalary = { 'staff.directory': ['view', 'create', 'edit'] };

  const foreignOptOut = await call('POST', '/api/staff', {
    employeeNo: `RTE${stamp}X`,
    fullName: 'Ujian Asing',
    citizenship: 'foreign',
    lindungStatus: 'optedOut',
    active: true,
    deviceIds: [],
  });
  check('bukan warganegara + menarik diri ditolak (409)', foreignOptOut.status, 409);

  const created = await call('POST', '/api/staff', {
    employeeNo: `RTE${stamp}A`,
    fullName: 'Ujian Route',
    icNo: '880101015123',
    dateOfBirth: '1988-01-01',
    citizenship: 'citizen',
    maritalStatus: 'married',
    spouseWorking: true,
    childrenCount: 2,
    epfNo: '12345678',
    socsoNo: '880101015123',
    taxNo: 'SG 10234567080',
    bankName: 'Maybank',
    bankAccount: '1122-3344-5566',
    active: true,
    deviceIds: [],
  });
  check('dicipta', created.status, 200);
  const staffId = created.body.id as number;
  if (typeof staffId === 'number') createdIds.push(staffId);

  const row = await prisma.staff.findUnique({ where: { id: staffId } });
  check('akaun disimpan bersulit', row?.bankAccountEncrypted?.startsWith('v1:'), true);
  check('sifer dinyahsulit kembali', row ? decryptSecret(row.bankAccountEncrypted!) : null, '112233445566');

  const seen = await call('GET', `/api/staff/${staffId}`);
  check('dengan gaji: akaun bertopeng', seen.body.bankAccountMasked, '••••••••5566');
  check('dengan gaji: sifer tidak dihantar', 'bankAccountEncrypted' in seen.body, false);
  check('dengan gaji: nombor statutori', [seen.body.epfNo, seen.body.taxNo], ['12345678', 'SG 10234567080']);
  check('dengan gaji: isi rumah', [seen.body.maritalStatus, seen.body.spouseWorking, seen.body.childrenCount], ['married', true, 2]);
  check('tarikh lahir', String(seen.body.dateOfBirth).slice(0, 10), '1988-01-01');

  permissions = withoutSalary;
  const hidden = await call('GET', `/api/staff/${staffId}`);
  const withheld = ['bankAccountMasked', 'bankAccountEncrypted', 'bankName', 'epfNo', 'socsoNo', 'taxNo', 'maritalStatus', 'spouseWorking', 'childrenCount'];
  check('tanpa gaji: medan gaji tidak dihantar langsung', withheld.filter((key) => key in hidden.body), []);
  check('tanpa gaji: tarikh lahir dan warganegara masih dilihat', [String(hidden.body.dateOfBirth).slice(0, 10), hidden.body.citizenship], ['1988-01-01', 'citizen']);
  check('tanpa gaji: ubah No. KWSP ditolak (403)', (await call('PATCH', `/api/staff/${staffId}`, { epfNo: '999' })).status, 403);
  check('tanpa gaji: ubah akaun ditolak (403)', (await call('PATCH', `/api/staff/${staffId}`, { bankAccount: '9988776655' })).status, 403);
  check('tanpa gaji: ubah bilangan anak ditolak (403)', (await call('PATCH', `/api/staff/${staffId}`, { childrenCount: 4 })).status, 403);
  check('tanpa gaji: baca nombor penuh ditolak (403)', (await call('GET', `/api/staff/${staffId}/bank-account`)).status, 403);
  check('tanpa gaji: tarikh lahir boleh diubah', (await call('PATCH', `/api/staff/${staffId}`, { dateOfBirth: '1988-01-02' })).status, 200);

  permissions = withSalary;
  check('tukar akaun', (await call('PATCH', `/api/staff/${staffId}`, { bankAccount: '9988 7766 5544' })).status, 200);
  check('tandakan bukan warganegara bila status menyertai', (await call('PATCH', `/api/staff/${staffId}`, { citizenship: 'foreign' })).status, 200);
  check('kemudian menarik diri ditolak (409)', (await call('PATCH', `/api/staff/${staffId}`, { lindungStatus: 'optedOut' })).status, 409);
  const revealed = await call('GET', `/api/staff/${staffId}/bank-account`);
  check('nombor penuh dengan kebenaran gaji', [revealed.status, revealed.body.accountNo], [200, '998877665544']);
  check('kosongkan akaun', (await call('PATCH', `/api/staff/${staffId}`, { bankAccount: null })).status, 200);
  check('akaun dikosongkan', (await prisma.staff.findUnique({ where: { id: staffId } }))?.bankAccountEncrypted, null);
  check('tiada akaun: baca nombor penuh 404', (await call('GET', `/api/staff/${staffId}/bank-account`)).status, 404);

  const audit = await prisma.auditLog.findMany({
    where: { entityType: 'Staff', entityId: { in: createdIds.map(String) } },
    orderBy: { id: 'asc' },
  });
  const trail = JSON.stringify(audit.map((entry) => entry.changes));
  check('tiada nombor akaun penuh dalam log audit', ['112233445566', '998877665544', '1122-3344-5566'].filter((n) => trail.includes(n)), []);
  const accountChanges = audit
    .map((entry) => (entry.changes as Record<string, { before: unknown; after: unknown }> | null)?.['bankAccount'])
    .filter((change) => change !== undefined)
    // MySQL stores JSON with its keys sorted, so the pair is rebuilt in a fixed order to compare.
    .map((change) => ({ before: change!.before, after: change!.after }));
  check(
    'perubahan akaun direkod bertopeng',
    accountChanges,
    [
      { before: null, after: '••••••••5566' },
      { before: '••••••••5566', after: '••••••••5544' },
      { before: '••••••••5544', after: null },
    ],
  );
  const views = audit.filter((entry) => entry.action === 'view');
  check('bacaan nombor penuh direkod sekali, bertopeng', views.map((entry) => {
    const viewed = (entry.changes as Record<string, { before: unknown; after: unknown }>)['bankAccountViewed'];
    return { bankAccountViewed: { before: viewed?.before, after: viewed?.after } };
  }), [
    { bankAccountViewed: { before: null, after: '••••••••5544' } },
  ]);
  check(
    'perubahan tarikh lahir direkod',
    audit.some((entry) => {
      const change = (entry.changes as Record<string, { before: unknown; after: unknown }> | null)?.['dateOfBirth'];
      return change?.before === '1988-01-01' && change.after === '1988-01-02';
    }),
    true,
  );
  await app.close();
} finally {
  if (createdIds.length > 0) {
    await prisma.auditLog.deleteMany({
      where: { entityType: 'Staff', entityId: { in: createdIds.map(String) } },
    });
    await prisma.deviceEnrolment.deleteMany({ where: { staffId: { in: createdIds } } });
    await prisma.staff.deleteMany({ where: { id: { in: createdIds } } });
  }
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${failures} semakan gagal.`);
if (failures > 0) process.exit(1);
