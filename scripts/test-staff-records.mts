/**
 * Agent 4: staff records — documents, expiry dates, company assets, insurance, rank and salary
 * history, announcements with read acknowledgement.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-staff-records.mts
 *
 * The migration as text, the pure rules, then the real routes against the database in `.env`
 * through `inject`: who may do what (403 without the screen), whose record an id reaches (404 for
 * somebody else's), what a file upload stores, and the access log. Every row, account and file made
 * here is removed at the end. Nothing is mailed, texted or pushed.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import multipart from '@fastify/multipart';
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
const d = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

// ---------------------------------------------------------------------------
section('Migrasi 018 (statik)');
const sql = readFileSync(resolve('apps/server/prisma/migrations/018-rekod-staf.sql'), 'utf8');
const statements = sql.replace(/^--.*$/gm, '');
check(
  'tiada DROP, DELETE, UPDATE, ALTER, MODIFY, RENAME atau TRUNCATE',
  /\b(DROP|DELETE|UPDATE|ALTER|MODIFY|RENAME|TRUNCATE)\b/i.test(statements.replace(/ON (DELETE|UPDATE) (SET NULL|CASCADE|RESTRICT)/g, '')),
  false,
);
check('sebelas jadual baharu, semuanya IF NOT EXISTS', (statements.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length, 11);
check('tiada CREATE TABLE tanpa IF NOT EXISTS', (statements.match(/CREATE TABLE(?! IF NOT EXISTS)/g) ?? []).length, 0);
check('rekod staf dilindungi RESTRICT (staf tidak boleh dipadam bersama rekodnya)', (statements.match(/REFERENCES `staff` \(`id`\) ON DELETE RESTRICT/g) ?? []).length, 7);
const documentsBlock = /CREATE TABLE IF NOT EXISTS `staff_documents` \(([\s\S]*?)\) ENGINE/.exec(statements)?.[1] ?? '';
check('dokumen: tiada lajur nama fail asal', /original|fileName|filename/i.test(documentsBlock), false);
check('dokumen: lalai tidak dikongsi dengan staf', /`visibleToStaff` TINYINT\(1\) NOT NULL DEFAULT 0/.test(documentsBlock), true);
check('nombor pasport/permit disimpan disulitkan (TEXT), bukan VARCHAR biasa', /`numberEncrypted` TEXT NULL/.test(statements) && !/`number` VARCHAR/.test(statements), true);

// ---------------------------------------------------------------------------
section('Peraturan tulen');
const rules = await import('../apps/server/src/hr/staff-records/rules.js');
const files = await import('../apps/server/src/hr/staff-records/files.js');
const complaints = await import('../apps/server/src/hr/complaints.js');

check('nama muat turun: petikan, baris baharu dan garis miring dibuang', files.downloadName('Kontrak "Ali"\r\nSet-Cookie: x/../y', 'application/pdf'), 'Kontrak-Ali-Set-Cookie-x-.-y.pdf');
check('nama muat turun kosong → "dokumen"', files.downloadName('"""', 'image/png'), 'dokumen.png');
check('nama muat turun Unicode: huruf asas sahaja', files.downloadName('Sijil Pérmit 日本', 'image/jpeg'), 'Sijil Permit.jpg');
const refused = (work: () => unknown) => {
  try {
    work();
    return null;
  } catch (error) {
    return error instanceof files.RefusedFile ? error.reason : String(error);
  }
};
check('fail kosong ditolak', refused(() => files.prepareFile(Buffer.alloc(0), files.DOCUMENT_KINDS, 100)), 'empty');
check('melebihi had ditolak', refused(() => files.prepareFile(Buffer.from('%PDF-1.4 xxxxxxxx'), files.DOCUMENT_KINDS, 8)), 'tooLarge');
check('SVG/HTML ditolak walaupun dinamakan .pdf', refused(() => files.prepareFile(Buffer.from('<svg onload="alert(1)"/>'), files.DOCUMENT_KINDS, 100)), 'kind');
check('lampiran pengumuman: PDF sahaja (PNG ditolak)', refused(() => files.prepareFile(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]), files.ATTACHMENT_KINDS, 100)), 'kind');
check('JPEG rosak ditolak sebagai tidak boleh dibaca', refused(() => files.prepareFile(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1]), files.DOCUMENT_KINDS, 100)), 'unreadable');
const pdfBytes = Buffer.from('%PDF-1.4\n1 0 obj << /Title (Kontrak) >> endobj\n%%EOF\n', 'latin1');
const preparedPdf = files.prepareFile(pdfBytes, files.DOCUMENT_KINDS, 1024);
check('PDF diterima seadanya, jenis dari kandungan', [preparedPdf.kind, preparedPdf.mime, preparedPdf.bytes.equals(pdfBytes), preparedPdf.sha256.length], ['pdf', 'application/pdf', true, 64]);

// A JPEG with EXIF (GPS, camera), built the way test-complaints builds one.
const seg = (marker: number, body: Buffer) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(body.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, body]);
};
const exifJpeg = () =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from('GPS 3.1390 101.6869 SM-A515F', 'latin1')])),
    seg(0xdb, Buffer.alloc(65, 1)),
    seg(0xc0, Buffer.from([8, 0, 1, 0, 1, 1, 1, 0x11, 0])),
    seg(0xc4, Buffer.alloc(20, 2)),
    seg(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0])),
    Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56]),
    Buffer.from([0xff, 0xd9]),
  ]);
const preparedJpeg = files.prepareFile(exifJpeg(), files.DOCUMENT_KINDS, 1024);
check('JPEG: EXIF/GPS dibuang sebelum disimpan', [preparedJpeg.kind, preparedJpeg.bytes.includes('GPS'), preparedJpeg.bytes.equals(complaints.stripJpeg(exifJpeg()))], ['jpeg', false, true]);

section('Peraturan tulen: tarikh tamat dan percubaan');
const today0 = d('2027-03-10');
check('tarikh tamat: hari ini = hampir tamat', rules.expiryState(d('2027-03-10'), today0, 30), 'expiring');
check('tarikh tamat: tepat pada hujung tempoh peringatan = hampir tamat', rules.expiryState(d('2027-04-09'), today0, 30), 'expiring');
check('tarikh tamat: sehari selepas tempoh peringatan = sah', rules.expiryState(d('2027-04-10'), today0, 30), 'valid');
check('tarikh tamat: semalam = tamat', rules.expiryState(d('2027-03-09'), today0, 30), 'expired');
check('tiada tarikh tamat', rules.expiryState(null, today0, 30), 'noExpiry');
check('hari berbaki (negatif selepas tamat)', [rules.daysUntil(d('2027-03-15'), today0), rules.daysUntil(d('2027-03-01'), today0)], [5, -9]);
check('tetapan hari: 0, 731, teks dan kosong → lalai; 45 → 45', [rules.parseWarnDay('0', 30), rules.parseWarnDay('731', 30), rules.parseWarnDay('abc', 30), rules.parseWarnDay(undefined, 30), rules.parseWarnDay('45', 30)], [30, 30, 30, 30, 45]);
check('lalai: pasport 180, permit 90, percubaan 30, insurans 30', [rules.DEFAULT_WARN_DAYS.passport, rules.DEFAULT_WARN_DAYS.workPermit, rules.DEFAULT_WARN_DAYS.probation, rules.DEFAULT_WARN_DAYS.insurance], [180, 90, 30, 30]);
check('jenis permit → jenis peringatan', ['passport', 'workPermit', 'visa', 'other', 'x'].map(rules.permitExpiryKind), ['passport', 'workPermit', 'visa', 'otherPermit', 'otherPermit']);
check('percubaan: tamat sebelum mula ditolak', rules.probationRefusal({ startsOn: d('2027-01-10'), endsOn: d('2027-01-09'), status: 'onProbation', confirmedOn: null }), 'endBeforeStart');
check('percubaan: disahkan tanpa tarikh ditolak', rules.probationRefusal({ startsOn: null, endsOn: d('2027-01-09'), status: 'confirmed', confirmedOn: null }), 'confirmedOnRequired');
check('percubaan: tarikh pengesahan sebelum mula ditolak', rules.probationRefusal({ startsOn: d('2027-01-10'), endsOn: d('2027-07-09'), status: 'confirmed', confirmedOn: d('2027-01-01') }), 'confirmedOnBeforeStart');
check('percubaan: sah', rules.probationRefusal({ startsOn: d('2027-01-10'), endsOn: d('2027-07-09'), status: 'confirmed', confirmedOn: d('2027-07-01') }), null);
check('lanjutan pertama menyimpan tarikh tamat asal', rules.originalEndDate({ endsOn: d('2027-07-09'), originalEndsOn: null }, { endsOn: d('2027-10-09'), status: 'extended' }), d('2027-07-09'));
check('lanjutan kedua tidak menimpa tarikh asal', rules.originalEndDate({ endsOn: d('2027-10-09'), originalEndsOn: d('2027-07-09') }, { endsOn: d('2028-01-09'), status: 'extended' }), d('2027-07-09'));
check('rekod pertama / ubah tanpa lanjutan: tiada tarikh asal', [rules.originalEndDate(null, { endsOn: d('2027-07-09'), status: 'onProbation' }), rules.originalEndDate({ endsOn: d('2027-07-09'), originalEndsOn: null }, { endsOn: d('2027-07-20'), status: 'onProbation' })], [null, null]);
check('percubaan terbuka: dalam percubaan dan dilanjutkan sahaja', ['onProbation', 'extended', 'confirmed', 'ended'].map(rules.probationOpen), [true, true, false, false]);
check(
  'susunan: paling awal dahulu, tiada tarikh di akhir',
  rules.sortExpiries([{ label: 'c', expiresOn: null }, { label: 'b', expiresOn: d('2027-05-01') }, { label: 'a', expiresOn: d('2027-01-01') }]).map((row) => row.label),
  ['a', 'b', 'c'],
);

section('Peraturan tulen: aset');
const lendBase = { assetStatus: 'active', openLoan: false, staffActive: true, lentOn: d('2027-03-10'), dueOn: null, today: d('2027-03-10') };
check('pinjam: sah', rules.lendRefusal(lendBase), null);
check('pinjam: aset dilupuskan', rules.lendRefusal({ ...lendBase, assetStatus: 'retired' }), 'notActive');
check('pinjam: sedang dipinjam', rules.lendRefusal({ ...lendBase, openLoan: true }), 'onLoan');
check('pinjam: staf tidak aktif', rules.lendRefusal({ ...lendBase, staffActive: false }), 'staffInactive');
check('pinjam: tarikh masa hadapan', rules.lendRefusal({ ...lendBase, lentOn: d('2027-03-11') }), 'future');
check('pinjam: jangka pulang sebelum pinjam', rules.lendRefusal({ ...lendBase, dueOn: d('2027-03-09') }), 'dueBeforeLent');
check('pulang: sebelum pinjam / masa hadapan / sah', [rules.returnRefusal({ returnedOn: d('2027-03-01'), lentOn: d('2027-03-05'), today: d('2027-03-10') }), rules.returnRefusal({ returnedOn: d('2027-03-11'), lentOn: d('2027-03-05'), today: d('2027-03-10') }), rules.returnRefusal({ returnedOn: d('2027-03-05'), lentOn: d('2027-03-05'), today: d('2027-03-10') })], ['beforeLent', 'future', null]);
check('lewat: lepas tarikh jangka dan belum pulang sahaja', [rules.loanOverdue({ dueOn: d('2027-03-09'), returnedOn: null }, d('2027-03-10')), rules.loanOverdue({ dueOn: d('2027-03-10'), returnedOn: null }, d('2027-03-10')), rules.loanOverdue({ dueOn: d('2027-03-09'), returnedOn: d('2027-03-10') }, d('2027-03-10')), rules.loanOverdue({ dueOn: null, returnedOn: null }, d('2027-03-10'))], [true, false, false, false]);

section('Peraturan tulen: insurans');
check(
  'penama: nama dipangkas, kosong dibuang',
  rules.cleanBeneficiaries([{ name: '  Siti  ', relationship: ' Isteri ', role: 'beneficiary' }, { name: '   ', relationship: null, role: 'dependant' }, { name: 'Adam', relationship: '', role: 'dependant' }]),
  [{ name: 'Siti', relationship: 'Isteri', role: 'beneficiary' }, { name: 'Adam', relationship: null, role: 'dependant' }],
);
check('penama: paling banyak dua puluh', rules.cleanBeneficiaries(Array.from({ length: 25 }, (_, i) => ({ name: `N${String(i)}`, relationship: null, role: 'beneficiary' as const }))).length, 20);
check('penama: tiada → senarai kosong', rules.cleanBeneficiaries(undefined), []);

section('Peraturan tulen: sejarah jawatan dan gaji (nilai tepat)');
check('kenaikan 2500 → 2750: RM250, 10%', rules.salaryChange(2500, 2750), { amount: 250, percent: 10 });
check('2800 → 3000: RM200, 7.1% (dibundar separuh ke atas)', rules.salaryChange(2800, 3000), { amount: 200, percent: 7.1 });
check('3333.33 → 3500: RM166.67, 5%', rules.salaryChange(3333.33, 3500), { amount: 166.67, percent: 5 });
check('1000.10 → 1000.30: tepat RM0.20 (tiada ralat titik terapung)', rules.salaryChange(1000.1, 1000.3), { amount: 0.2, percent: 0 });
check('penurunan 2000 → 1800: −RM200, −10%', rules.salaryChange(2000, 1800), { amount: -200, percent: -10 });
check('tiada gaji sebelum atau selepas: null', [rules.salaryChange(null, 2000), rules.salaryChange(2000, null)], [null, null]);
check('borang staf: gaji pertama = mula', rules.autoSalaryEntry(null, 2500), { kind: 'start', basicSalary: 2500, previousSalary: null });
check('borang staf: naik = kenaikan', rules.autoSalaryEntry(2500, 2650.5), { kind: 'increment', basicSalary: 2650.5, previousSalary: 2500 });
check('borang staf: turun = lain-lain (bukan "turun pangkat")', rules.autoSalaryEntry(2650.5, 2500), { kind: 'other', basicSalary: 2500, previousSalary: 2650.5 });
check('borang staf: sama (hingga sen) atau dikosongkan = tiada rekod', [rules.autoSalaryEntry(2500, 2500.004), rules.autoSalaryEntry(2500, null), rules.autoSalaryEntry(null, null)], [null, null, null]);
check(
  'jawatan dan gred semasa dibaca berasingan; masa hadapan diabaikan',
  rules.currentRank(
    [
      { id: 1, effectiveOn: d('2024-01-01'), position: 'Jururawat', grade: 'U29' },
      { id: 2, effectiveOn: d('2026-01-01'), position: null, grade: 'U32' },
      { id: 3, effectiveOn: d('2028-01-01'), position: 'Ketua Jururawat', grade: 'U36' },
    ],
    d('2027-03-10'),
  ),
  { position: 'Jururawat', grade: 'U32' },
);

// ---------------------------------------------------------------------------
section('Laluan sebenar');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { staffRecordRoutes, staffRecordUploadRoutes } = await import('../apps/server/src/routes/staff-records/index.js');
const { alertRoutes } = await import('../apps/server/src/routes/alerts.js');
const { staffRoutes } = await import('../apps/server/src/staff/routes.js');
const { addDateOnlyDays, zonedDateOnly } = await import('../apps/server/src/time.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const orgToday = zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
const iso = (offset: number) => addDateOnlyDays(orgToday, offset).toISOString().slice(0, 10);
const prisma = db();
const documentsDir = files.folderPath('staff-documents');
const announcementsDir = files.folderPath('announcements');
const filesIn = (dir: string) => {
  try {
    return readdirSync(dir).length;
  } catch {
    return 0;
  }
};

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const crud = ['create', 'view', 'edit', 'delete'];
const roleDefs = {
  admin: {
    'staff.documents': crud,
    'staff.records': crud,
    'staff.assets': crud,
    'staff.announcements': [...crud, 'publish'],
    'staff.directory': ['view', 'create', 'edit', 'salary'],
    'hr.certificates': ['view'],
  },
  reader: { 'staff.documents': ['view'], 'staff.records': ['view'], 'staff.assets': ['view'], 'staff.announcements': ['view'] },
  writer: { 'staff.records': crud, 'staff.announcements': crud, 'staff.directory': ['view', 'edit'] },
  none: { 'staff.directory': ['view'] },
  staff1: {},
  staff2: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string; email: string }>;
const created = { roles: [] as number[], staff: [] as number[], departments: [] as number[], locations: [] as number[], assets: [] as number[], announcements: [] as number[] };
const settingsBefore = await prisma.hrModuleSetting.findMany({ where: { module: 'staffRecords' } });

try {
  const department = await prisma.department.create({ data: { name: `Ujian Rekod Jabatan ${stamp}` } });
  const otherDepartment = await prisma.department.create({ data: { name: `Ujian Rekod Jabatan Lain ${stamp}` } });
  created.departments.push(department.id, otherDepartment.id);
  const location = await prisma.location.create({ data: { name: `Ujian Rekod Lokasi ${stamp}` } });
  created.locations.push(location.id);

  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian rekod staf ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({
      data: {
        employeeNo: `RS-${who}-${stamp}`,
        fullName: `Ujian Rekod ${who} ${stamp}`,
        departmentId: who === 'staff1' ? department.id : who === 'staff2' ? otherDepartment.id : null,
        locationId: who === 'staff2' ? location.id : null,
      },
    });
    created.staff.push(staff.id);
    const email = `rs-${who}-${stamp}@ujian.invalid`;
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email, roleId: role.id, accountType: who.startsWith('staff') ? 'staff' : 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName, email };
  }

  const app = Fastify({ logger: false });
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
      email: u.email,
      accountType: who.startsWith('staff') ? 'staff' : 'admin',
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
  await app.register(staffRecordRoutes);
  await app.register(alertRoutes);
  await app.register(staffRoutes);
  await app.register(async (scope) => {
    await scope.register(multipart, { limits: { fileSize: files.MAX_DOCUMENT_BYTES, files: 1, fields: 8, fieldSize: 4 * 1024 } });
    await scope.register(staffRecordUploadRoutes);
  });
  await app.ready();

  type Reply = { status: number; body: Record<string, any>; raw: Buffer; headers: Record<string, unknown> };
  const asReply = (response: { statusCode: number; rawPayload: Buffer; headers: Record<string, unknown>; json: () => any }): Reply => {
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body, raw: response.rawPayload, headers: response.headers };
  };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown): Promise<Reply> =>
    asReply(
      await app.inject({
        method,
        url,
        headers: who === null ? {} : { 'x-as': who },
        ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
      }),
    );
  const upload = async (
    who: Who | null,
    url: string,
    fields: Record<string, string>,
    uploads: Array<{ filename: string; type: string; data: Buffer }> = [],
  ): Promise<Reply> => {
    const boundary = `----uji${randomBytes(8).toString('hex')}`;
    const parts: Buffer[] = [];
    for (const [name, value] of Object.entries(fields)) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
    }
    for (const item of uploads) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${item.filename}"\r\nContent-Type: ${item.type}\r\n\r\n`));
      parts.push(item.data, Buffer.from('\r\n'));
    }
    parts.push(Buffer.from(`--${boundary}--\r\n`));
    return asReply(
      await app.inject({
        method: 'POST',
        url,
        headers: { ...(who === null ? {} : { 'x-as': who }), 'content-type': `multipart/form-data; boundary=${boundary}` },
        payload: Buffer.concat(parts),
      }),
    );
  };

  // ================================================================== documents
  section('  Dokumen staf');
  const s1 = users.staff1.staffId;
  const s2 = users.staff2.staffId;
  const docFields = (extra: Record<string, string> = {}) => ({ staffId: String(s1), category: 'contract', title: 'Kontrak Ujian', ...extra });
  const pdfFile = { filename: 'kontrak.pdf', type: 'application/pdf', data: pdfBytes };
  const docsBefore = filesIn(documentsDir);

  check('tanpa sesi: senarai 401', (await call(null, 'GET', '/api/rekod-staf/dokumen')).status, 401);
  check('tanpa skrin Dokumen: senarai 403', (await call('none', 'GET', '/api/rekod-staf/dokumen')).status, 403);
  check('staf biasa: senarai 403', (await call('staff1', 'GET', '/api/rekod-staf/dokumen')).status, 403);
  check('tanpa skrin: muat naik 403', (await upload('none', '/api/rekod-staf/dokumen', docFields(), [pdfFile])).status, 403);
  check('Lihat sahaja: muat naik 403', (await upload('reader', '/api/rekod-staf/dokumen', docFields(), [pdfFile])).status, 403);
  check('staf tidak wujud: 404', (await upload('admin', '/api/rekod-staf/dokumen', docFields({ staffId: '999999999' }), [pdfFile])).status, 404);
  check('kategori tidak sah: 400', (await upload('admin', '/api/rekod-staf/dokumen', docFields({ category: 'virus' }), [pdfFile])).status, 400);
  check('tiada fail: 409', (await upload('admin', '/api/rekod-staf/dokumen', docFields())).status, 409);
  const svg = await upload('admin', '/api/rekod-staf/dokumen', docFields(), [{ filename: 'kontrak.pdf', type: 'application/pdf', data: Buffer.from('<svg onload="alert(1)"/>') }]);
  check('SVG dinamakan .pdf ditolak dengan ayat', [svg.status, svg.body.error], [409, 'Fail mesti JPEG, PNG atau PDF.']);
  const big = await upload('admin', '/api/rekod-staf/dokumen', docFields(), [{ filename: 'besar.pdf', type: 'application/pdf', data: Buffer.concat([pdfBytes, Buffer.alloc(files.MAX_DOCUMENT_BYTES)]) }]);
  check('melebihi 8 MB ditolak', [big.status, big.body.error], [409, 'Fail mesti tidak melebihi 8 MB.']);
  check('dua fail ditolak', (await upload('admin', '/api/rekod-staf/dokumen', docFields(), [pdfFile, pdfFile])).status, 409);
  check('tiada fail tertinggal selepas penolakan', filesIn(documentsDir), docsBefore);

  const evilName = '../../../etc/passwd "Ali".jpg';
  const jpegDoc = await upload('admin', '/api/rekod-staf/dokumen', docFields({ category: 'ic', title: 'Salinan IC', visibleToStaff: '1' }), [{ filename: evilName, type: 'application/pdf', data: exifJpeg() }]);
  check('JPEG dimuat naik: jenis dari kandungan, bukan dari pelayar', [jpegDoc.status, jpegDoc.body.mime, jpegDoc.body.visibleToStaff], [200, 'image/jpeg', true]);
  const jpegRow = await prisma.staffDocument.findUniqueOrThrow({ where: { id: jpegDoc.body.id } });
  check('nama simpanan rawak; nama fail asal tidak disimpan di mana-mana', [/^[0-9a-f]{32}\.jpg$/.test(jpegRow.storedName), JSON.stringify(jpegRow).includes('passwd')], [true, false]);
  check('JPEG disimpan tanpa EXIF/GPS', readFileSync(resolve(documentsDir, jpegRow.storedName)).includes('GPS'), false);
  check('respons tidak mendedahkan nama simpanan', 'storedName' in jpegDoc.body, false);
  const hiddenDoc = await upload('admin', '/api/rekod-staf/dokumen', docFields({ title: 'Kontrak "Rahsia"\r\nX: y' }), [pdfFile]);
  check('PDF dimuat naik; lalai tidak dikongsi dengan staf', [hiddenDoc.status, hiddenDoc.body.visibleToStaff], [200, false]);
  const otherDoc = await upload('admin', '/api/rekod-staf/dokumen', docFields({ staffId: String(s2), category: 'permit', title: 'Permit staf 2', visibleToStaff: '1' }), [pdfFile]);
  check('dokumen staf 2', otherDoc.status, 200);

  const list = await call('reader', 'GET', `/api/rekod-staf/dokumen?staffId=${String(s1)}`);
  check('Lihat sahaja: senarai dokumen staf 1 sahaja', [list.status, (list.body.items as Array<{ staffId: number }>).every((row) => row.staffId === s1), list.body.items.length], [200, true, 2]);
  check('kiraan mengikut kategori', [list.body.counts.ic, list.body.counts.contract], [1, 1]);
  check('senarai tidak mendedahkan nama simpanan', JSON.stringify(list.body).includes(jpegRow.storedName), false);
  check('tapis kategori', (await call('reader', 'GET', `/api/rekod-staf/dokumen?staffId=${String(s1)}&category=ic`)).body.items.length, 1);

  const opened = await call('reader', 'GET', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}/fail`);
  check('buka: PDF, inline, nosniff, tidak dicache', [opened.status, opened.headers['content-type'], String(opened.headers['content-disposition']).startsWith('inline;'), opened.headers['x-content-type-options'], opened.headers['cache-control']], [200, 'application/pdf', true, 'nosniff', 'private, no-store']);
  check('nama dalam pengepala dibersihkan (tiada petikan atau baris baharu disuntik)', opened.headers['content-disposition'], 'inline; filename="Kontrak-Rahsia-X-y.pdf"');
  check('kandungan sama dengan yang dimuat naik', opened.raw.equals(pdfBytes), true);
  const downloaded = await call('reader', 'GET', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}/fail?muat=1`);
  check('muat turun: attachment', String(downloaded.headers['content-disposition']).startsWith('attachment;'), true);
  check('tanpa skrin: buka fail 403', (await call('none', 'GET', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}/fail`)).status, 403);
  check('id tidak wujud: 404', (await call('reader', 'GET', '/api/rekod-staf/dokumen/999999999/fail')).status, 404);
  check('id bukan nombor: 404', (await call('reader', 'GET', '/api/rekod-staf/dokumen/abc/fail')).status, 404);

  check('Lihat sahaja: ubah 403', (await call('reader', 'PATCH', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}`, { visibleToStaff: true })).status, 403);
  check('ubah id tidak wujud: 404', (await call('admin', 'PATCH', '/api/rekod-staf/dokumen/999999999', { visibleToStaff: true })).status, 404);

  // Self service: own shared documents only.
  const mine1 = await call('staff1', 'GET', '/api/saya/rekod');
  check('Saya: staf 1 nampak dokumen yang dikongsi sahaja', (mine1.body.documents as Array<{ id: number }>).map((row) => row.id), [jpegDoc.body.id]);
  check('Saya: tiada nota, pemuat naik atau nama simpanan', /storedName|uploadedBy|note/.test(JSON.stringify(mine1.body.documents)), false);
  check('Saya: buka dokumen sendiri yang dikongsi', (await call('staff1', 'GET', `/api/saya/rekod/dokumen/${jpegDoc.body.id}/fail`)).status, 200);
  check('Saya: dokumen sendiri yang tidak dikongsi = 404', (await call('staff1', 'GET', `/api/saya/rekod/dokumen/${hiddenDoc.body.id}/fail`)).status, 404);
  check('Saya: dokumen staf lain (walaupun dikongsi) = 404', (await call('staff1', 'GET', `/api/saya/rekod/dokumen/${otherDoc.body.id}/fail`)).status, 404);
  check('Saya: tanpa sesi 401', (await call(null, 'GET', '/api/saya/rekod')).status, 401);
  check('Saya: staf 2 tidak nampak dokumen staf 1', ((await call('staff2', 'GET', '/api/saya/rekod')).body.documents as Array<{ id: number }>).map((row) => row.id), [otherDoc.body.id]);
  const shared = await call('admin', 'PATCH', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}`, { visibleToStaff: true, title: 'Kontrak Ujian' });
  check('kongsi dengan staf', [shared.status, shared.body.visibleToStaff, shared.body.title], [200, true, 'Kontrak Ujian']);
  check('Saya: kini boleh dibuka', (await call('staff1', 'GET', `/api/saya/rekod/dokumen/${hiddenDoc.body.id}/fail`)).status, 200);

  const docLog = await call('reader', 'GET', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}/log`);
  check(
    'log akses: muat naik, buka, muat turun, ubah, buka sendiri — dengan nama',
    (docLog.body.items as Array<{ action: string; actorLabel: string }>).map((row) => [row.action, row.actorLabel]).reverse(),
    [
      ['upload', users.admin.fullName],
      ['view', users.reader.fullName],
      ['download', users.reader.fullName],
      ['update', users.admin.fullName],
      ['selfView', users.staff1.fullName],
    ],
  );
  check('log akses: tanpa skrin 403', (await call('none', 'GET', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}/log`)).status, 403);

  // ================================================================== expiry dates
  section('  Tarikh tamat: tetapan');
  check('tanpa skrin Rekod: tetapan 403', (await call('none', 'GET', '/api/rekod-staf/tarikh-tamat/tetapan')).status, 403);
  const settings = await call('reader', 'GET', '/api/rekod-staf/tarikh-tamat/tetapan');
  check('Lihat sahaja: baca tetapan; sijil ikut tetapan latihan', [settings.status, typeof settings.body.warnDays.passport, typeof settings.body.certificateWarnDays], [200, 'number', 'number']);
  const allDays = { passport: 180, workPermit: 90, visa: 90, otherPermit: 60, probation: 30, insurance: 30 };
  check('Lihat sahaja: simpan tetapan 403', (await call('reader', 'PUT', '/api/rekod-staf/tarikh-tamat/tetapan', { warnDays: allDays })).status, 403);
  check('0 hari ditolak', (await call('admin', 'PUT', '/api/rekod-staf/tarikh-tamat/tetapan', { warnDays: { ...allDays, visa: 0 } })).status, 400);
  const saved = await call('admin', 'PUT', '/api/rekod-staf/tarikh-tamat/tetapan', { warnDays: { ...allDays, visa: 120 } });
  check('simpan tetapan', [saved.status, saved.body.warnDays.visa, saved.body.warnDays.passport], [200, 120, 180]);
  await call('admin', 'PUT', '/api/rekod-staf/tarikh-tamat/tetapan', { warnDays: allDays });

  section('  Pasport, permit dan visa');
  const permitBody = { staffId: s1, kind: 'passport', number: 'A12345678', issuer: 'Malaysia', issuedOn: iso(-1000), expiresOn: iso(100) };
  check('tanpa skrin: cipta 403', (await call('none', 'POST', '/api/rekod-staf/permit', permitBody)).status, 403);
  check('Lihat sahaja: cipta 403', (await call('reader', 'POST', '/api/rekod-staf/permit', permitBody)).status, 403);
  check('staf tidak wujud: 404', (await call('admin', 'POST', '/api/rekod-staf/permit', { ...permitBody, staffId: 999999999 })).status, 404);
  check('tamat sebelum dikeluarkan ditolak', (await call('admin', 'POST', '/api/rekod-staf/permit', { ...permitBody, issuedOn: iso(10), expiresOn: iso(5) })).status, 409);
  check('dokumen staf lain tidak boleh dilampirkan', (await call('admin', 'POST', '/api/rekod-staf/permit', { ...permitBody, documentId: otherDoc.body.id })).status, 409);
  const passport = await call('writer', 'POST', '/api/rekod-staf/permit', { ...permitBody, documentId: jpegDoc.body.id });
  check('pasport dicipta: nombor bertopeng, hampir tamat (100 hari < 180)', [passport.status, passport.body.numberMasked, passport.body.state, passport.body.daysLeft, 'numberEncrypted' in passport.body], [200, '•••• 5678', 'expiring', 100, false]);
  const passportRow = await prisma.staffPermit.findUniqueOrThrow({ where: { id: passport.body.id } });
  check('nombor disimpan disulitkan, bukan teks biasa', [passportRow.numberEncrypted?.includes('A12345678'), passportRow.numberEncrypted?.startsWith('v1:')], [false, true]);
  const workPermit = await call('admin', 'POST', '/api/rekod-staf/permit', { staffId: s1, kind: 'workPermit', number: 'PLKS-77', expiresOn: iso(-5) });
  check('permit kerja tamat 5 hari lalu', [workPermit.status, workPermit.body.state, workPermit.body.daysLeft], [200, 'expired', -5]);
  const visa = await call('admin', 'POST', '/api/rekod-staf/permit', { staffId: s2, kind: 'visa', expiresOn: iso(200) });
  check('visa staf 2: sah (200 hari > 90)', [visa.status, visa.body.state, visa.body.numberMasked], [200, 'valid', null]);
  const permitList = await call('reader', 'GET', `/api/rekod-staf/permit?staffId=${String(s1)}`);
  check('senarai permit staf 1: dua, tamat dahulu', (permitList.body.items as Array<{ kind: string }>).map((row) => row.kind), ['workPermit', 'passport']);
  check('senarai tidak mendedahkan nombor penuh atau disulitkan', /A12345678|numberEncrypted|v1:/.test(JSON.stringify(permitList.body)), false);
  check('tanpa skrin: senarai 403', (await call('none', 'GET', `/api/rekod-staf/permit?staffId=${String(s1)}`)).status, 403);
  const activityBefore = await prisma.activityLog.count({ where: { accountId: users.reader.accountId, action: 'staffRecord.permit.numberViewed' } });
  const reveal = await call('reader', 'GET', `/api/rekod-staf/permit/${passport.body.id}/nombor`);
  check('nombor penuh atas permintaan', [reveal.status, reveal.body.number], [200, 'A12345678']);
  check('setiap kali nombor penuh dibaca, ia direkodkan', await prisma.activityLog.count({ where: { accountId: users.reader.accountId, action: 'staffRecord.permit.numberViewed' } }), activityBefore + 1);
  check('tanpa skrin: nombor penuh 403', (await call('none', 'GET', `/api/rekod-staf/permit/${passport.body.id}/nombor`)).status, 403);
  check('nombor: id tidak wujud 404', (await call('reader', 'GET', '/api/rekod-staf/permit/999999999/nombor')).status, 404);
  check('Lihat sahaja: ubah 403', (await call('reader', 'PATCH', `/api/rekod-staf/permit/${passport.body.id}`, { note: 'x' })).status, 403);
  check('ubah: id tidak wujud 404', (await call('admin', 'PATCH', '/api/rekod-staf/permit/999999999', { note: 'x' })).status, 404);
  const patched = await call('admin', 'PATCH', `/api/rekod-staf/permit/${passport.body.id}`, { note: 'Diperbaharui' });
  check('ubah nota sahaja: nombor dan tarikh kekal', [patched.status, patched.body.numberMasked, patched.body.expiresOn.slice(0, 10)], [200, '•••• 5678', iso(100)]);
  check('ubah: tarikh tamat sebelum dikeluarkan ditolak', (await call('admin', 'PATCH', `/api/rekod-staf/permit/${passport.body.id}`, { expiresOn: iso(-2000) })).status, 409);
  check('ubah: dokumen staf lain ditolak', (await call('admin', 'PATCH', `/api/rekod-staf/permit/${passport.body.id}`, { documentId: otherDoc.body.id })).status, 409);

  section('  Tempoh percubaan');
  const probationBody = { startsOn: iso(-170), endsOn: iso(10), status: 'onProbation' };
  check('Lihat sahaja: simpan 403', (await call('reader', 'PUT', `/api/rekod-staf/percubaan/${String(s1)}`, probationBody)).status, 403);
  check('tanpa skrin: baca 403', (await call('none', 'GET', `/api/rekod-staf/percubaan/${String(s1)}`)).status, 403);
  check('staf tidak wujud 404', (await call('admin', 'PUT', '/api/rekod-staf/percubaan/999999999', probationBody)).status, 404);
  const probation = await call('writer', 'PUT', `/api/rekod-staf/percubaan/${String(s1)}`, probationBody);
  check('percubaan dicipta: tamat dalam 10 hari = hampir tamat', [probation.status, probation.body.probation.state, probation.body.probation.daysLeft, probation.body.probation.originalEndsOn], [200, 'expiring', 10, null]);
  const extended = await call('writer', 'PUT', `/api/rekod-staf/percubaan/${String(s1)}`, { ...probationBody, endsOn: iso(70), status: 'extended' });
  check('dilanjutkan: tarikh asal disimpan, kini sah', [extended.body.probation.originalEndsOn?.slice(0, 10), extended.body.probation.state], [iso(10), 'valid']);
  check('disahkan tanpa tarikh ditolak', (await call('writer', 'PUT', `/api/rekod-staf/percubaan/${String(s1)}`, { ...probationBody, endsOn: iso(70), status: 'confirmed' })).status, 409);
  check('tamat sebelum mula ditolak', (await call('writer', 'PUT', `/api/rekod-staf/percubaan/${String(s1)}`, { ...probationBody, endsOn: iso(-200) })).status, 409);
  // Back to an open probation for the reminder checks below.
  await call('writer', 'PUT', `/api/rekod-staf/percubaan/${String(s1)}`, { ...probationBody, endsOn: iso(20), status: 'extended' });
  check('baca semula: tarikh asal masih tarikh pertama', (await call('reader', 'GET', `/api/rekod-staf/percubaan/${String(s1)}`)).body.probation.originalEndsOn?.slice(0, 10), iso(10));
  check('staf tanpa rekod percubaan: null', (await call('reader', 'GET', `/api/rekod-staf/percubaan/${String(s2)}`)).body.probation, null);

  section('  Senarai tarikh tamat dan loceng');
  const certificate = await prisma.staffCertificate.create({ data: { staffId: s1, title: `Sijil BLS ujian ${stamp}`, issuedOn: d(iso(-700)), expiresOn: d(iso(15)) } });
  const due = await call('admin', 'GET', `/api/rekod-staf/tarikh-tamat?staffId=${String(s1)}`);
  check(
    'staf 1 (perlu tindakan): permit tamat, percubaan, sijil, pasport — ikut tarikh',
    (due.body.items as Array<{ kind: string; state: string }>).map((row) => [row.kind, row.state]),
    [['workPermit', 'expired'], ['certificate', 'expiring'], ['probation', 'expiring'], ['passport', 'expiring']],
  );
  check('kiraan: 1 tamat, 3 hampir tamat', [due.body.counts.expired, due.body.counts.expiring], [1, 3]);
  const dueReader = await call('reader', 'GET', `/api/rekod-staf/tarikh-tamat?staffId=${String(s1)}`);
  check('tanpa kebenaran Sijil: baris sijil tidak ditunjukkan', [(dueReader.body.items as Array<{ kind: string }>).some((row) => row.kind === 'certificate'), dueReader.body.certificates], [false, false]);
  check('tapis tamat sahaja', (await call('admin', 'GET', `/api/rekod-staf/tarikh-tamat?staffId=${String(s1)}&state=expired`)).body.items.length, 1);
  check('staf 2: visa sah tidak termasuk dalam "perlu tindakan", ada dalam "semua"', [(await call('admin', 'GET', `/api/rekod-staf/tarikh-tamat?staffId=${String(s2)}`)).body.items.length, (await call('admin', 'GET', `/api/rekod-staf/tarikh-tamat?staffId=${String(s2)}&state=all`)).body.items.length], [0, 1]);
  check('tanpa skrin: senarai 403', (await call('none', 'GET', '/api/rekod-staf/tarikh-tamat')).status, 403);
  const everyone = await call('reader', 'GET', '/api/rekod-staf/tarikh-tamat?state=all');
  check('senarai semua staf aktif termasuk staf ujian', (everyone.body.items as Array<{ staffId: number }>).some((row) => row.staffId === s1), true);

  const bellAdmin = await call('admin', 'GET', '/api/alerts');
  const bellIds = (bellAdmin.body.alerts as Array<{ id: string; title: string; detail: string }>);
  const recExpired = bellIds.find((row) => row.id === 'staffRec.expired');
  check('loceng pentadbir: rekod tamat (bahaya) dan hampir tamat', [recExpired !== undefined, bellIds.some((row) => row.id === 'staffRec.expiring')], [true, true]);
  check('loceng: tiada nama staf dalam tajuk atau butiran', bellIds.filter((row) => row.id.startsWith('staffRec')).some((row) => `${row.title} ${row.detail}`.includes('Ujian Rekod')), false);
  check('loceng tanpa skrin Rekod: tiada amaran rekod staf', ((await call('none', 'GET', '/api/alerts')).body.alerts as Array<{ id: string }>).some((row) => row.id === 'staffRec.expired' || row.id === 'staffRec.expiring'), false);
  const bellStaff1 = (await call('staff1', 'GET', '/api/alerts')).body.alerts as Array<{ id: string; count: number; tone: string; to: string }>;
  const mineAlert = bellStaff1.find((row) => row.id === 'staffRec.mine');
  check('loceng staf 1: dokumen sendiri (pasport + permit; tanpa percubaan dan sijil)', [mineAlert?.count, mineAlert?.tone, mineAlert?.to], [2, 'danger', '/saya/rekod']);
  check('loceng staf 1: tiada amaran pentadbir', bellStaff1.some((row) => row.id === 'staffRec.expired'), false);
  check('loceng staf 2: visa sah, tiada amaran', ((await call('staff2', 'GET', '/api/alerts')).body.alerts as Array<{ id: string }>).some((row) => row.id === 'staffRec.mine'), false);

  const mineRecords = await call('staff1', 'GET', '/api/saya/rekod');
  check('Saya: tarikh tamat sendiri (permit, pasport, percubaan, sijil)', (mineRecords.body.expiries.items as Array<{ kind: string }>).map((row) => row.kind).sort(), ['certificate', 'passport', 'probation', 'workPermit']);
  check('Saya: nombor bertopeng, tiada nombor penuh atau id staf lain', [/A12345678|numberEncrypted/.test(JSON.stringify(mineRecords.body)), JSON.stringify(mineRecords.body).includes(`"staffId":${String(s2)}`)], [false, false]);
  check('Saya: percubaan sendiri', mineRecords.body.expiries.probation?.status, 'extended');
  check('Saya staf 2: hanya visa sendiri', ((await call('staff2', 'GET', '/api/saya/rekod')).body.expiries.items as Array<{ kind: string }>).map((row) => row.kind), ['visa']);

  check('buang permit: Lihat sahaja 403', (await call('reader', 'DELETE', `/api/rekod-staf/permit/${visa.body.id}`)).status, 403);
  check('buang permit', (await call('admin', 'DELETE', `/api/rekod-staf/permit/${visa.body.id}`)).status, 200);
  check('buang permit kali kedua 404', (await call('admin', 'DELETE', `/api/rekod-staf/permit/${visa.body.id}`)).status, 404);
  await prisma.staffCertificate.delete({ where: { id: certificate.id } });

  // ================================================================== assets
  section('  Aset syarikat');
  const tag = (n: number) => `RS-${stamp}-${String(n)}`;
  const assetBody = { assetType: 'Komputer riba', tag: tag(1), name: 'Lenovo T14', serialNo: 'SN-1', condition: 'new' };
  check('tanpa skrin Aset: senarai 403', (await call('none', 'GET', '/api/rekod-staf/aset')).status, 403);
  check('Lihat sahaja: daftar 403', (await call('reader', 'POST', '/api/rekod-staf/aset', assetBody)).status, 403);
  check('tag kosong: 400', (await call('admin', 'POST', '/api/rekod-staf/aset', { ...assetBody, tag: '' })).status, 400);
  const laptop = await call('admin', 'POST', '/api/rekod-staf/aset', assetBody);
  check('daftar aset', [laptop.status, laptop.body.status, laptop.body.condition], [200, 'active', 'new']);
  created.assets.push(laptop.body.id);
  check('tag sama ditolak', (await call('admin', 'POST', '/api/rekod-staf/aset', { ...assetBody, name: 'Lain' })).status, 409);
  const phone = await call('admin', 'POST', '/api/rekod-staf/aset', { assetType: 'Telefon', tag: tag(2), name: 'Samsung A15', condition: 'good' });
  created.assets.push(phone.body.id);
  const spare = await call('admin', 'POST', '/api/rekod-staf/aset', { assetType: 'Kunci', tag: tag(3), name: 'Kunci stor' });
  created.assets.push(spare.body.id);
  check('ubah tag kepada tag lain yang wujud ditolak', (await call('admin', 'PATCH', `/api/rekod-staf/aset/${spare.body.id}`, { tag: tag(1) })).status, 409);

  const lend = (who: Who, assetId: number, staffId: number, extra: Record<string, unknown> = {}) =>
    call(who, 'POST', `/api/rekod-staf/aset/${String(assetId)}/pinjam`, { staffId, lentOn: iso(-30), dueOn: iso(-1), condition: 'good', ...extra });
  check('Lihat sahaja: pinjam 403', (await lend('reader', laptop.body.id, s1)).status, 403);
  check('pinjam: aset tidak wujud 404', (await lend('admin', 999999999, s1)).status, 404);
  check('pinjam: staf tidak wujud 404', (await lend('admin', laptop.body.id, 999999999)).status, 404);
  check('pinjam: tarikh masa hadapan ditolak', (await lend('admin', laptop.body.id, s1, { lentOn: iso(3), dueOn: null })).status, 409);
  check('pinjam: jangka pulang sebelum pinjam ditolak', (await lend('admin', laptop.body.id, s1, { dueOn: iso(-40) })).status, 409);
  const race = await Promise.all([lend('admin', laptop.body.id, s1), lend('admin', laptop.body.id, s2)]);
  check('dua pinjaman serentak bagi aset sama: satu berjaya, satu ditolak', race.map((r) => r.status).sort(), [200, 409]);
  check('hanya satu pinjaman terbuka dalam pangkalan data', await prisma.assetLoan.count({ where: { assetId: laptop.body.id, returnedOn: null } }), 1);
  const laptopLoan = race.find((r) => r.status === 200)!.body;
  const laptopHolder = laptopLoan.staffId as number;
  const assetList = await call('reader', 'GET', `/api/rekod-staf/aset?search=${encodeURIComponent(`RS-${stamp}`)}`);
  check('senarai: 3 aset, 1 dipinjam (lewat), 2 tersedia', [assetList.body.items.length, assetList.body.counts.onLoan, assetList.body.counts.overdue, assetList.body.counts.available], [3, 1, 1, 2]);
  const laptopRow = (assetList.body.items as Array<{ id: number; loan: { staffId: number; overdue: boolean } | null }>).find((row) => row.id === laptop.body.id);
  check('baris aset menunjukkan peminjam semasa dan lewat', [laptopRow?.loan?.staffId, laptopRow?.loan?.overdue], [laptopHolder, true]);
  check('tapis dipinjam', (await call('reader', 'GET', `/api/rekod-staf/aset?status=onLoan&search=${encodeURIComponent(`RS-${stamp}`)}`)).body.items.length, 1);
  check('lupus aset yang sedang dipinjam ditolak', (await call('admin', 'PATCH', `/api/rekod-staf/aset/${laptop.body.id}`, { status: 'retired' })).status, 409);
  check('buang aset yang ada sejarah pinjaman ditolak', (await call('admin', 'DELETE', `/api/rekod-staf/aset/${laptop.body.id}`)).status, 409);

  const giveBack = (who: Who, loanId: number, extra: Record<string, unknown> = {}) =>
    call(who, 'POST', `/api/rekod-staf/pinjaman/${String(loanId)}/pulang`, { returnedOn: iso(0), condition: 'damaged', note: 'Skrin retak', ...extra });
  check('Lihat sahaja: pulang 403', (await giveBack('reader', laptopLoan.id)).status, 403);
  check('pulang sebelum tarikh pinjam ditolak', (await giveBack('admin', laptopLoan.id, { returnedOn: iso(-31) })).status, 409);
  check('pulang pada masa hadapan ditolak', (await giveBack('admin', laptopLoan.id, { returnedOn: iso(1) })).status, 409);
  check('pinjaman tidak wujud 404', (await giveBack('admin', 999999999)).status, 404);
  const returned = await Promise.all([giveBack('admin', laptopLoan.id), giveBack('admin', laptopLoan.id)]);
  check('pulang dua kali serentak: satu berjaya, satu ditolak', returned.map((r) => r.status).sort(), [200, 409]);
  check('keadaan aset dikemas kini kepada keadaan semasa pulang', (await prisma.companyAsset.findUniqueOrThrow({ where: { id: laptop.body.id } })).condition, 'damaged');
  const relend = await lend('writer', laptop.body.id, s1);
  check('akaun tanpa skrin Aset: pinjam 403', relend.status, 403);
  const second = await lend('admin', laptop.body.id, s1, { lentOn: iso(0), dueOn: null, condition: 'fair' });
  check('pinjam semula selepas dipulangkan', second.status, 200);
  const history = await call('reader', 'GET', `/api/rekod-staf/aset/${laptop.body.id}/sejarah`);
  check('sejarah: dua pinjaman, terbaru dahulu, dengan penerima', [history.body.loans.length, history.body.loans[0].returnedOn, history.body.loans[1].receivedByLabel], [2, null, users.admin.fullName]);
  check('sejarah: aset tidak wujud 404', (await call('reader', 'GET', '/api/rekod-staf/aset/999999999/sejarah')).status, 404);
  check('buang aset tanpa sejarah', (await call('admin', 'DELETE', `/api/rekod-staf/aset/${spare.body.id}`)).status, 200);
  check('buang kali kedua 404', (await call('admin', 'DELETE', `/api/rekod-staf/aset/${spare.body.id}`)).status, 404);

  // People leaving: staff 2 gets the phone and an open leaving checklist.
  check('telefon dipinjam staf 2', (await lend('admin', phone.body.id, s2, { dueOn: null })).status, 200);
  const leaversBefore = (await call('reader', 'GET', '/api/rekod-staf/aset/belum-pulang')).body.items as Array<{ staffId: number }>;
  check('belum ada senarai semak berhenti: tiada dalam senarai belum dipulangkan', leaversBefore.some((row) => row.staffId === s2), false);
  const checklist = await prisma.staffChecklist.create({ data: { staffId: s2, kind: 'offboarding', title: `Berhenti ujian ${stamp}`, referenceDate: d(iso(14)), status: 'open' } });
  const leavers = (await call('reader', 'GET', '/api/rekod-staf/aset/belum-pulang')).body.items as Array<{ staffId: number; asset: { tag: string } }>;
  check('senarai semak berhenti terbuka: telefon staf 2 disenaraikan', leavers.filter((row) => row.staffId === s2).map((row) => row.asset.tag), [tag(2)]);
  check('staf 1 (tidak berhenti) tidak disenaraikan', leavers.some((row) => row.staffId === s1), false);
  const bellAssets = ((await call('admin', 'GET', '/api/alerts')).body.alerts as Array<{ id: string; title: string }>).find((row) => row.id === 'staffRec.assetsLeavers');
  check('loceng: aset belum dipulangkan oleh staf berhenti, tanpa nama', [bellAssets !== undefined, bellAssets?.title.includes('Ujian Rekod')], [true, false]);
  check('loceng tanpa skrin Aset: tiada amaran aset', ((await call('writer', 'GET', '/api/alerts')).body.alerts as Array<{ id: string }>).some((row) => row.id === 'staffRec.assetsLeavers'), false);
  check('belum dipulangkan: tanpa skrin 403', (await call('none', 'GET', '/api/rekod-staf/aset/belum-pulang')).status, 403);
  await prisma.staffChecklist.delete({ where: { id: checklist.id } });

  const loansS1 = await call('reader', 'GET', `/api/rekod-staf/pinjaman?staffId=${String(s1)}`);
  check('pinjaman staf 1: terbuka dahulu', [loansS1.status, loansS1.body.items[0].returnedOn], [200, null]);
  check('pinjaman: tanpa skrin 403', (await call('none', 'GET', `/api/rekod-staf/pinjaman?staffId=${String(s1)}`)).status, 403);
  const myAssets = (await call('staff1', 'GET', '/api/saya/rekod')).body.assets as Array<{ asset: { tag: string }; returnedOn: string | null }>;
  check('Saya: aset sendiri sahaja, terbuka dahulu', [myAssets.every((row) => row.asset.tag === tag(1)), myAssets[0]?.returnedOn ?? null], [true, null]);
  const theirAssets = (await call('staff2', 'GET', '/api/saya/rekod')).body.assets as Array<{ asset: { tag: string } }>;
  check('Saya staf 2: telefon sahaja (tiada aset staf 1)', theirAssets.map((row) => row.asset.tag), [tag(2)]);
  check('Saya: tiada nama penerima atau nota dalaman', /lentByLabel|receivedByLabel|Skrin retak/.test(JSON.stringify(myAssets)), false);
  // ================================================================== insurance
  section('  Insurans');
  const policy = { staffId: s1, insurer: 'Takaful Ujian', policyNo: `POL-${stamp}`, kind: 'medical', coverage: 'Wad RM200 sehari', startsOn: iso(-340), endsOn: iso(25), beneficiaries: [{ name: ' Siti ', relationship: 'Isteri', role: 'beneficiary' }, { name: '', relationship: null, role: 'dependant' }] };
  check('tanpa skrin Rekod: senarai 403', (await call('none', 'GET', '/api/rekod-staf/insurans')).status, 403);
  check('Lihat sahaja: cipta 403', (await call('reader', 'POST', '/api/rekod-staf/insurans', policy)).status, 403);
  check('jenis tidak sah 400', (await call('writer', 'POST', '/api/rekod-staf/insurans', { ...policy, kind: 'car' })).status, 400);
  check('tamat sebelum mula ditolak', (await call('writer', 'POST', '/api/rekod-staf/insurans', { ...policy, endsOn: iso(-400) })).status, 409);
  check('staf tidak wujud 404', (await call('writer', 'POST', '/api/rekod-staf/insurans', { ...policy, staffId: 999999999 })).status, 404);
  const medical = await call('writer', 'POST', '/api/rekod-staf/insurans', policy);
  check('polisi dicipta: tamat dalam 25 hari (< 30) = hampir tamat; penama dibersihkan', [medical.status, medical.body.state, medical.body.daysLeft, (medical.body.beneficiaries as Array<{ name: string; relationship: string; role: string }>).map((row) => [row.name, row.relationship, row.role])], [200, 'expiring', 25, [['Siti', 'Isteri', 'beneficiary']]]);
  const life = await call('writer', 'POST', '/api/rekod-staf/insurans', { staffId: s2, insurer: 'Hayat Ujian', policyNo: `LIFE-${stamp}`, kind: 'life', startsOn: iso(-10), endsOn: null });
  check('polisi tanpa tarikh tamat', [life.status, life.body.state], [200, 'noExpiry']);
  const insList = await call('reader', 'GET', `/api/rekod-staf/insurans?staffId=${String(s1)}`);
  check('senarai staf 1 sahaja', [insList.status, (insList.body.items as Array<{ staffId: number }>).map((row) => row.staffId)], [200, [s1]]);
  check('carian no. polisi', (await call('reader', 'GET', `/api/rekod-staf/insurans?search=LIFE-${stamp}`)).body.items.length, 1);
  check('senarai: staf tidak wujud 404', (await call('reader', 'GET', '/api/rekod-staf/insurans?staffId=999999999')).status, 404);
  check('Lihat sahaja: ubah 403', (await call('reader', 'PATCH', `/api/rekod-staf/insurans/${medical.body.id}`, { note: 'x' })).status, 403);
  check('ubah: id tidak wujud 404', (await call('writer', 'PATCH', '/api/rekod-staf/insurans/999999999', { note: 'x' })).status, 404);
  check('ubah: tamat sebelum mula ditolak', (await call('writer', 'PATCH', `/api/rekod-staf/insurans/${medical.body.id}`, { endsOn: iso(-500) })).status, 409);
  const renewed = await call('writer', 'PATCH', `/api/rekod-staf/insurans/${medical.body.id}`, { endsOn: iso(390) });
  check('diperbaharui: sah, penama kekal', [renewed.status, renewed.body.state, renewed.body.beneficiaries.length], [200, 'valid', 1]);
  await call('writer', 'PATCH', `/api/rekod-staf/insurans/${medical.body.id}`, { endsOn: iso(25) });
  const insDue = (await call('admin', 'GET', `/api/rekod-staf/tarikh-tamat?staffId=${String(s1)}&kind=insurance`)).body.items as Array<{ kind: string; label: string }>;
  check('insurans hampir tamat dalam senarai tarikh tamat', insDue.map((row) => [row.kind, row.label]), [['insurance', `Takaful Ujian · POL-${stamp}`]]);
  const myIns = (await call('staff1', 'GET', '/api/saya/rekod')).body.insurances as Array<{ policyNo: string }>;
  check('Saya: polisi sendiri sahaja', myIns.map((row) => row.policyNo), [`POL-${stamp}`]);
  check('Saya staf 2: tiada polisi staf 1', ((await call('staff2', 'GET', '/api/saya/rekod')).body.insurances as Array<{ policyNo: string }>).map((row) => row.policyNo), [`LIFE-${stamp}`]);
  const myBell = ((await call('staff1', 'GET', '/api/alerts')).body.alerts as Array<{ id: string; count: number }>).find((row) => row.id === 'staffRec.mine');
  check('loceng staf 1: kini termasuk insurans (pasport + permit + insurans)', myBell?.count, 3);
  check('Lihat sahaja: buang 403', (await call('reader', 'DELETE', `/api/rekod-staf/insurans/${life.body.id}`)).status, 403);
  check('buang polisi', (await call('writer', 'DELETE', `/api/rekod-staf/insurans/${life.body.id}`)).status, 200);
  check('buang kali kedua 404', (await call('writer', 'DELETE', `/api/rekod-staf/insurans/${life.body.id}`)).status, 404);
  // ================================================================== rank and salary history
  section('  Sejarah jawatan dan gaji');
  const salaryBefore = (await prisma.staff.findUniqueOrThrow({ where: { id: s1 } })).basicSalary;
  check('tanpa skrin Rekod: senarai 403', (await call('none', 'GET', `/api/rekod-staf/kerjaya?staffId=${String(s1)}`)).status, 403);
  check('Lihat sahaja: cipta 403', (await call('reader', 'POST', '/api/rekod-staf/kerjaya', { staffId: s1, effectiveOn: iso(-400), kind: 'promotion', position: 'Jururawat' })).status, 403);
  check('tanpa kebenaran gaji: rekod gaji 403', (await call('writer', 'POST', '/api/rekod-staf/kerjaya', { staffId: s1, effectiveOn: iso(-400), kind: 'increment', basicSalary: 3000 })).status, 403);
  check('tiada jawatan, gred atau gaji: ditolak', (await call('writer', 'POST', '/api/rekod-staf/kerjaya', { staffId: s1, effectiveOn: iso(-400), kind: 'other' })).status, 409);
  check('staf tidak wujud 404', (await call('writer', 'POST', '/api/rekod-staf/kerjaya', { staffId: 999999999, effectiveOn: iso(-400), kind: 'promotion', position: 'X' })).status, 404);
  const promotion = await call('writer', 'POST', '/api/rekod-staf/kerjaya', { staffId: s1, effectiveOn: iso(-400), kind: 'promotion', position: 'Jururawat Kanan', grade: 'U32' });
  check('kenaikan pangkat tanpa gaji oleh penulis tanpa kebenaran gaji', [promotion.status, promotion.body.source, 'basicSalary' in promotion.body], [200, 'manual', false]);
  const increment = await call('admin', 'POST', '/api/rekod-staf/kerjaya', { staffId: s1, effectiveOn: iso(-30), kind: 'increment', basicSalary: 3000, previousSalary: 2800, note: 'Kenaikan tahunan' });
  check('kenaikan gaji manual: perubahan tepat', [increment.status, increment.body.basicSalary, increment.body.change], [200, 3000, { amount: 200, percent: 7.1 }]);
  check('merekod sejarah tidak mengubah gaji dalam rekod staf', (await prisma.staff.findUniqueOrThrow({ where: { id: s1 } })).basicSalary?.toString() ?? null, salaryBefore?.toString() ?? null);
  const asAdmin = await call('admin', 'GET', `/api/rekod-staf/kerjaya?staffId=${String(s1)}`);
  check('dengan kebenaran gaji: gaji kelihatan; jawatan semasa', [asAdmin.body.salary, asAdmin.body.items[0].basicSalary, asAdmin.body.current], [true, 3000, { position: 'Jururawat Kanan', grade: 'U32' }]);
  const asReader = await call('reader', 'GET', `/api/rekod-staf/kerjaya?staffId=${String(s1)}`);
  check('tanpa kebenaran gaji: tiada angka gaji dalam jawapan', [asReader.body.salary, /basicSalary|previousSalary|3000|2800|"change"/.test(JSON.stringify(asReader.body.items)), asReader.body.items[0].hasSalary], [false, false, true]);
  check('tanpa kebenaran gaji: ubah rekod bergaji 403', (await call('writer', 'PATCH', `/api/rekod-staf/kerjaya/${increment.body.id}`, { note: 'x' })).status, 403);
  check('tanpa kebenaran gaji: buang rekod bergaji 403', (await call('writer', 'DELETE', `/api/rekod-staf/kerjaya/${increment.body.id}`)).status, 403);
  check('penulis boleh ubah rekod tanpa gaji', (await call('writer', 'PATCH', `/api/rekod-staf/kerjaya/${promotion.body.id}`, { grade: 'U36' })).status, 200);
  check('ubah: id tidak wujud 404', (await call('admin', 'PATCH', '/api/rekod-staf/kerjaya/999999999', { note: 'x' })).status, 404);

  // The staff form writes the history itself, and only when the figure moves.
  const formStaff = await call('admin', 'POST', '/api/staff', { employeeNo: `RS-F-${stamp}`, fullName: `Ujian Rekod borang ${stamp}`, hireDate: iso(-10), basicSalary: 2500, active: true, deviceIds: [] });
  check('staf baharu dengan gaji melalui borang', formStaff.status, 200);
  const formId = formStaff.body.id as number;
  if (typeof formId === 'number') created.staff.push(formId);
  const autoStart = await prisma.staffCareerEntry.findMany({ where: { staffId: formId } });
  check('rekod "mula" automatik, bertarikh tarikh lantikan', autoStart.map((row) => [row.kind, row.source, Number(row.basicSalary), row.previousSalary, row.effectiveOn.toISOString().slice(0, 10)]), [['start', 'auto', 2500, null, iso(-10)]]);
  check('borang: gaji naik 2500 → 2650.50', (await call('admin', 'PATCH', `/api/staff/${String(formId)}`, { basicSalary: 2650.5 })).status, 200);
  check('borang: gaji sama disimpan semula', (await call('admin', 'PATCH', `/api/staff/${String(formId)}`, { basicSalary: 2650.5 })).status, 200);
  check('borang: medan lain sahaja', (await call('admin', 'PATCH', `/api/staff/${String(formId)}`, { phone: '0123456789' })).status, 200);
  const autoAll = await prisma.staffCareerEntry.findMany({ where: { staffId: formId }, orderBy: { id: 'asc' } });
  check('hanya perubahan sebenar direkodkan: mula, kenaikan', autoAll.map((row) => [row.kind, Number(row.basicSalary), row.previousSalary === null ? null : Number(row.previousSalary), row.effectiveOn.toISOString().slice(0, 10)]), [['start', 2500, null, iso(-10)], ['increment', 2650.5, 2500, iso(0)]]);
  check('gaji staf ialah yang borang simpan (bukan dari sejarah)', Number((await prisma.staff.findUniqueOrThrow({ where: { id: formId } })).basicSalary), 2650.5);
  const autoId = autoAll[1]!.id;
  check('rekod automatik: gaji tidak boleh diubah di sini', (await call('admin', 'PATCH', `/api/rekod-staf/kerjaya/${String(autoId)}`, { basicSalary: 9999 })).status, 409);
  check('rekod automatik: tarikh tidak boleh diubah', (await call('admin', 'PATCH', `/api/rekod-staf/kerjaya/${String(autoId)}`, { effectiveOn: iso(-5) })).status, 409);
  check('rekod automatik: jawatan dan nota boleh ditambah', (await call('admin', 'PATCH', `/api/rekod-staf/kerjaya/${String(autoId)}`, { kind: 'promotion', position: 'Penyelia', note: 'Naik pangkat' })).status, 200);
  check('rekod automatik tidak boleh dibuang', (await call('admin', 'DELETE', `/api/rekod-staf/kerjaya/${String(autoId)}`)).status, 409);

  const myCareer = (await call('staff1', 'GET', '/api/saya/rekod')).body.career as Array<{ kind: string; basicSalary: number | null; createdByLabel?: string }>;
  check('Saya: sejarah sendiri dengan gaji sendiri, tanpa nama perekod', [myCareer.map((row) => row.kind), myCareer[0]?.basicSalary, myCareer.some((row) => 'createdByLabel' in row)], [['increment', 'promotion'], 3000, false]);
  check('Saya staf 2: tiada sejarah staf 1', ((await call('staff2', 'GET', '/api/saya/rekod')).body.career as unknown[]).length, 0);
  check('buang rekod manual bergaji (dengan kebenaran gaji)', (await call('admin', 'DELETE', `/api/rekod-staf/kerjaya/${increment.body.id}`)).status, 200);
  check('buang kali kedua 404', (await call('admin', 'DELETE', `/api/rekod-staf/kerjaya/${increment.body.id}`)).status, 404);
  // ================================================================== announcements
  section('  Pengumuman, memo dan polisi');
  const annBase = { kind: 'announcement', title: 'Ujian pengumuman', body: 'Isi ujian.', audience: 'selected', departmentIds: [] as number[], locationIds: [] as number[], requiresAck: true };
  const mineIds = async (who: Who) => {
    const reply = await call(who, 'GET', '/api/saya/pengumuman');
    return { ids: (reply.body.items as Array<{ id: number }>).map((row) => row.id).filter((id) => created.announcements.includes(id)), items: reply.body.items as Array<Record<string, any>>, pending: reply.body.pending as number };
  };
  check('tanpa sesi: senarai 401', (await call(null, 'GET', '/api/rekod-staf/pengumuman')).status, 401);
  check('tanpa skrin Pengumuman: senarai 403', (await call('none', 'GET', '/api/rekod-staf/pengumuman')).status, 403);
  check('staf biasa: senarai pejabat 403', (await call('staff1', 'GET', '/api/rekod-staf/pengumuman')).status, 403);
  check('Lihat sahaja: cipta 403', (await call('reader', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, audience: 'all' })).status, 403);
  check('staf biasa: cipta 403', (await call('staff1', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, audience: 'all' })).status, 403);
  check('jabatan tidak wujud ditolak', (await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, departmentIds: [999999999] })).status, 409);
  check('tajuk kosong ditolak (400)', (await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, title: ' ' })).status, 400);

  const forDept = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, kind: 'memo', title: 'Memo jabatan', departmentIds: [department.id] });
  check('draf memo untuk jabatan staf 1', [forDept.status, forDept.body.status, forDept.body.targets], [200, 'draft', [{ departmentId: department.id, locationId: null }]]);
  const deptId = forDept.body.id as number;
  created.announcements.push(deptId);
  const forLocation = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, kind: 'policy', title: 'Polisi lokasi', locationIds: [location.id] });
  const locId = forLocation.body.id as number;
  created.announcements.push(locId);
  const forAll = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, title: 'Untuk semua', audience: 'all', departmentIds: [department.id] });
  const allId = forAll.body.id as number;
  created.announcements.push(allId);
  check('"semua": sasaran diabaikan', forAll.body.targets, []);
  const noAck = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, title: 'Makluman tanpa pengesahan', audience: 'all', requiresAck: false });
  const noAckId = noAck.body.id as number;
  created.announcements.push(noAckId);
  const empty = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, title: 'Tiada sasaran' });
  created.announcements.push(empty.body.id as number);
  const expired = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, audience: 'all', title: 'Sudah tamat', expiresOn: iso(-1) });
  created.announcements.push(expired.body.id as number);

  check('draf tidak kelihatan dalam Saya', (await mineIds('staff1')).ids, []);
  check('Saya: sahkan draf 404', (await call('staff1', 'POST', `/api/saya/pengumuman/${String(deptId)}/baca`)).status, 404);

  // Attachment: PDF only, same checks as a staff document.
  const annFilesBefore = filesIn(announcementsDir);
  const pngFile = { filename: 'gambar.pdf', type: 'application/pdf', data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]) };
  check('Lihat sahaja: lampiran 403', (await upload('reader', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [pdfFile])).status, 403);
  check('staf biasa: lampiran 403', (await upload('staff1', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [pdfFile])).status, 403);
  check('tiada fail tertinggal selepas penolakan', filesIn(announcementsDir), annFilesBefore);
  const pngRefused = await upload('writer', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [pngFile]);
  check('lampiran PNG dinamakan .pdf ditolak dengan ayat', [pngRefused.status, typeof pngRefused.body.error], [409, 'string']);
  check('lampiran tanpa fail ditolak', (await upload('writer', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [])).status, 409);
  check('lampiran: id tidak wujud 404', (await upload('writer', '/api/rekod-staf/pengumuman/999999999/lampiran', {}, [pdfFile])).status, 404);
  check('lampiran PDF diterima', (await upload('writer', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [pdfFile])).status, 200);
  check('lampiran diganti: fail lama dibuang', [(await upload('writer', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [pdfFile])).status, filesIn(announcementsDir) - annFilesBefore], [200, 1]);
  const officeFile = await call('reader', 'GET', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`);
  check('pejabat buka lampiran: PDF, nosniff, tidak dicache', [officeFile.status, officeFile.headers['content-type'], officeFile.headers['x-content-type-options'], officeFile.headers['cache-control'], officeFile.raw.equals(pdfBytes)], [200, 'application/pdf', 'nosniff', 'private, no-store', true]);
  check('draf boleh diubah', (await call('writer', 'PATCH', `/api/rekod-staf/pengumuman/${String(deptId)}`, { ...annBase, kind: 'memo', title: 'Memo jabatan (dikemas kini)', departmentIds: [department.id] })).status, 200);

  check('penulis tanpa tindakan Terbit: terbit 403', (await call('writer', 'POST', `/api/rekod-staf/pengumuman/${String(deptId)}/terbit`)).status, 403);
  check('tiada sasaran: terbit ditolak', (await call('admin', 'POST', `/api/rekod-staf/pengumuman/${String(empty.body.id)}/terbit`)).status, 409);
  check('tarikh akhir telah lalu: terbit ditolak', (await call('admin', 'POST', `/api/rekod-staf/pengumuman/${String(expired.body.id)}/terbit`)).status, 409);
  check('terbit: id tidak wujud 404', (await call('admin', 'POST', '/api/rekod-staf/pengumuman/999999999/terbit')).status, 404);
  for (const id of [deptId, locId, allId, noAckId]) {
    const published = await call('admin', 'POST', `/api/rekod-staf/pengumuman/${String(id)}/terbit`);
    if (published.status !== 200 || published.body.status !== 'published') check(`terbit #${String(id)}`, published.status, 200);
  }
  check('terbit kali kedua ditolak', (await call('admin', 'POST', `/api/rekod-staf/pengumuman/${String(deptId)}/terbit`)).status, 409);
  check('telah terbit: tidak boleh diubah', (await call('writer', 'PATCH', `/api/rekod-staf/pengumuman/${String(deptId)}`, { ...annBase, departmentIds: [department.id] })).status, 409);
  check('telah terbit: lampiran tidak boleh diganti', (await upload('writer', `/api/rekod-staf/pengumuman/${String(deptId)}/lampiran`, {}, [pdfFile])).status, 409);
  check('telah terbit: tidak boleh dibuang (arkib sahaja)', (await call('admin', 'DELETE', `/api/rekod-staf/pengumuman/${String(deptId)}`)).status, 409);

  // Audience and cross-access.
  const annMine1 = await mineIds('staff1');
  const annMine2 = await mineIds('staff2');
  check('staf 1 (jabatan): memo jabatan + semua, bukan polisi lokasi', [...annMine1.ids].sort((a, b) => a - b), [deptId, allId, noAckId].sort((a, b) => a - b));
  check('staf 2 (lokasi): polisi lokasi + semua, bukan memo jabatan', [...annMine2.ids].sort((a, b) => a - b), [locId, allId, noAckId].sort((a, b) => a - b));
  const deptItem = annMine1.items.find((row) => row.id === deptId)!;
  check('Saya: isi, lampiran, belum disahkan; tiada nama fail tersimpan', [deptItem.body, deptItem.attachmentBytes, deptItem.acknowledgedAt, 'attachmentStoredName' in deptItem, 'targets' in deptItem], ['Isi ujian.', pdfBytes.length, null, false, false]);
  const bell1 = ((await call('staff1', 'GET', '/api/alerts')).body.alerts as Array<{ id: string; count: number; to: string }>).find((row) => row.id === 'staffRec.announcements');
  check('loceng staf 1: bilangan menunggu pengesahan (tanpa makluman biasa)', [bell1?.count, bell1?.to], [annMine1.pending, '/saya/pengumuman']);
  check('menunggu pengesahan staf 1 = 2 pengumuman ujian (makluman tidak dikira)', annMine1.items.filter((row) => created.announcements.includes(row.id) && row.requiresAck && row.acknowledgedAt === null).length, 2);
  check('staf 2: sahkan memo jabatan lain 404', (await call('staff2', 'POST', `/api/saya/pengumuman/${String(deptId)}/baca`)).status, 404);
  check('staf 2: lampiran memo jabatan lain 404', (await call('staff2', 'GET', `/api/saya/pengumuman/${String(deptId)}/lampiran`)).status, 404);
  check('Saya: id tidak wujud 404', (await call('staff1', 'POST', '/api/saya/pengumuman/999999999/baca')).status, 404);
  check('tanpa sesi: Saya 401', (await call(null, 'GET', '/api/saya/pengumuman')).status, 401);
  const ownFile = await call('staff1', 'GET', `/api/saya/pengumuman/${String(deptId)}/lampiran`);
  check('staf 1 buka lampiran memo sendiri', [ownFile.status, ownFile.headers['content-type'], ownFile.raw.equals(pdfBytes)], [200, 'application/pdf', true]);
  check('makluman tanpa pengesahan: sahkan ditolak', (await call('staff1', 'POST', `/api/saya/pengumuman/${String(noAckId)}/baca`)).status, 409);

  const ack1 = await call('staff1', 'POST', `/api/saya/pengumuman/${String(deptId)}/baca`);
  check('Saya sudah baca: masa direkodkan', [ack1.status, typeof ack1.body.acknowledgedAt], [200, 'string']);
  const ack2 = await call('staff1', 'POST', `/api/saya/pengumuman/${String(deptId)}/baca`);
  check('tekan kali kedua: masa pertama kekal, satu rekod sahaja', [ack2.status, ack2.body.acknowledgedAt === ack1.body.acknowledgedAt, await prisma.announcementAck.count({ where: { announcementId: deptId } })], [200, true, 1]);
  check('selepas sahkan: bilangan menunggu turun satu', (await mineIds('staff1')).pending, annMine1.pending - 1);

  const ackedList = await call('reader', 'GET', `/api/rekod-staf/pengumuman/${String(deptId)}/pengesahan?status=sudah`);
  check('laporan: sudah baca = staf 1, dengan masa', [ackedList.status, (ackedList.body.items as Array<{ id: number; acknowledgedAt: string }>).map((row) => [row.id, row.acknowledgedAt === ack1.body.acknowledgedAt])], [200, [[s1, true]]]);
  check('laporan: kadar 1/1 = 100%', ackedList.body.counts, { audience: 1, acknowledged: 1, rate: 100 });
  check('laporan: belum baca kosong', (await call('reader', 'GET', `/api/rekod-staf/pengumuman/${String(deptId)}/pengesahan?status=belum`)).body.items, []);
  const locPending = await call('reader', 'GET', `/api/rekod-staf/pengumuman/${String(locId)}/pengesahan?status=belum`);
  check('laporan polisi lokasi: staf 2 belum baca, 0%', [(locPending.body.items as Array<{ id: number }>).map((row) => row.id), locPending.body.counts], [[s2], { audience: 1, acknowledged: 0, rate: 0 }]);
  check('laporan: tanpa skrin 403', (await call('none', 'GET', `/api/rekod-staf/pengumuman/${String(deptId)}/pengesahan`)).status, 403);
  check('laporan: staf biasa 403', (await call('staff1', 'GET', `/api/rekod-staf/pengumuman/${String(deptId)}/pengesahan`)).status, 403);
  const office = await call('reader', 'GET', '/api/rekod-staf/pengumuman');
  const officeDept = (office.body.items as Array<{ id: number; acks: unknown; body?: string }>).find((row) => row.id === deptId);
  check('senarai pejabat: kadar pengesahan, tanpa isi penuh', [officeDept?.acks, officeDept !== undefined && 'body' in officeDept], [{ audience: 1, acknowledged: 1, rate: 100 }, false]);

  // A person who moves into the department sees it from then on.
  await prisma.staff.update({ where: { id: s2 }, data: { departmentId: department.id } });
  check('staf 2 pindah ke jabatan: memo kini kelihatan', (await mineIds('staff2')).ids.includes(deptId), true);
  check('laporan: khalayak kini 2, kadar 50%', (await call('reader', 'GET', `/api/rekod-staf/pengumuman/${String(deptId)}/pengesahan`)).body.counts, { audience: 2, acknowledged: 1, rate: 50 });
  await prisma.staff.update({ where: { id: s2 }, data: { departmentId: otherDepartment.id } });

  // Expiry and archive take it out of Saya; the acknowledgements stay.
  await prisma.announcement.update({ where: { id: allId }, data: { expiresOn: new Date(`${iso(-1)}T00:00:00Z`) } });
  check('tarikh akhir berlalu: tidak lagi dalam Saya', (await mineIds('staff1')).ids.includes(allId), false);
  check('arkib: Lihat sahaja 403', (await call('reader', 'POST', `/api/rekod-staf/pengumuman/${String(deptId)}/arkib`)).status, 403);
  check('arkib', (await call('writer', 'POST', `/api/rekod-staf/pengumuman/${String(deptId)}/arkib`)).status, 200);
  check('arkib kali kedua ditolak', (await call('writer', 'POST', `/api/rekod-staf/pengumuman/${String(deptId)}/arkib`)).status, 409);
  check('diarkib: hilang dari Saya; sahkan 404; lampiran 404', [(await mineIds('staff1')).ids.includes(deptId), (await call('staff1', 'POST', `/api/saya/pengumuman/${String(deptId)}/baca`)).status, (await call('staff1', 'GET', `/api/saya/pengumuman/${String(deptId)}/lampiran`)).status], [false, 404, 404]);
  check('diarkib: rekod pengesahan kekal', await prisma.announcementAck.count({ where: { announcementId: deptId } }), 1);

  // A draft with an attachment is removed with its file.
  const draftWithFile = await call('writer', 'POST', '/api/rekod-staf/pengumuman', { ...annBase, audience: 'all', title: 'Draf dengan lampiran' });
  created.announcements.push(draftWithFile.body.id as number);
  await upload('writer', `/api/rekod-staf/pengumuman/${String(draftWithFile.body.id)}/lampiran`, {}, [pdfFile]);
  const withFileCount = filesIn(announcementsDir);
  check('Lihat sahaja: buang draf 403', (await call('reader', 'DELETE', `/api/rekod-staf/pengumuman/${String(draftWithFile.body.id)}`)).status, 403);
  check('draf dibuang bersama failnya', [(await call('writer', 'DELETE', `/api/rekod-staf/pengumuman/${String(draftWithFile.body.id)}`)).status, withFileCount - filesIn(announcementsDir)], [200, 1]);

  section('  Dokumen: buang');
  check('Lihat sahaja: buang 403', (await call('reader', 'DELETE', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}`)).status, 403);
  const hiddenRow = await prisma.staffDocument.findUniqueOrThrow({ where: { id: hiddenDoc.body.id } });
  check('buang', (await call('admin', 'DELETE', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}`)).status, 200);
  check('fail dibuang dari cakera', existsSync(resolve(documentsDir, hiddenRow.storedName)), false);
  check('buang kali kedua: 404', (await call('admin', 'DELETE', `/api/rekod-staf/dokumen/${hiddenDoc.body.id}`)).status, 404);
  const staffLog = await call('reader', 'GET', `/api/rekod-staf/dokumen/log-staf/${String(s1)}`);
  const removedLines = (staffLog.body.items as Array<{ documentId: number | null; documentLabel: string; action: string }>).filter((row) => row.documentLabel === 'Kontrak Ujian');
  check('log disimpan selepas dokumen dibuang, dengan tajuk', [removedLines.length >= 2, removedLines.every((row) => row.documentId === null), removedLines[0]?.action], [true, true, 'delete']);
  check('log staf: staf tidak wujud 404', (await call('reader', 'GET', '/api/rekod-staf/dokumen/log-staf/999999999')).status, 404);
  check('carian staf untuk pemilih: Lihat sahaja dibenarkan, tanpa skrin 403', [(await call('reader', 'GET', `/api/rekod-staf/staf?q=${encodeURIComponent(`Ujian Rekod staff1 ${stamp}`)}`)).body.items.length, (await call('none', 'GET', '/api/rekod-staf/staf?q=x')).status], [1, 403]);
} finally {
  const staffIds = created.staff;
  const annFiles = await prisma.announcement.findMany({ where: { id: { in: created.announcements } }, select: { attachmentStoredName: true } });
  await Promise.all(annFiles.map((row) => (row.attachmentStoredName ? files.removeFile('announcements', row.attachmentStoredName) : undefined)));
  await prisma.announcementAck.deleteMany({ where: { OR: [{ announcementId: { in: created.announcements } }, { staffId: { in: staffIds } }] } });
  await prisma.announcement.deleteMany({ where: { id: { in: created.announcements } } });
  const documents = await prisma.staffDocument.findMany({ where: { staffId: { in: staffIds } }, select: { storedName: true } });
  const { unlink } = await import('node:fs/promises');
  await Promise.all(documents.map((row) => unlink(resolve(documentsDir, row.storedName)).catch(() => undefined)));
  await prisma.assetLoan.deleteMany({ where: { OR: [{ staffId: { in: staffIds } }, { assetId: { in: created.assets } }] } });
  await prisma.companyAsset.deleteMany({ where: { id: { in: created.assets } } });
  await prisma.staffChecklist.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffCareerEntry.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.auditLog.deleteMany({ where: { entityType: 'Staff', entityId: { in: staffIds.map(String) } } });
  await prisma.staffCertificate.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffPermit.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffProbation.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffInsurance.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffDocumentAccessLog.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staffDocument.deleteMany({ where: { staffId: { in: staffIds } } });
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: staffIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: staffIds } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  await prisma.department.deleteMany({ where: { id: { in: created.departments } } });
  await prisma.location.deleteMany({ where: { id: { in: created.locations } } });
  check(
    'kebersihan: tiada staf, akaun atau dokumen ujian tertinggal',
    [await prisma.staff.count({ where: { id: { in: staffIds } } }), await prisma.userAccount.count({ where: { id: { in: accountIds } } }), await prisma.staffDocument.count({ where: { staffId: { in: staffIds } } })],
    [0, 0, 0],
  );
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'staffRecords' } });
  for (const row of settingsBefore) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
