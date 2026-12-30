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

// ---------------------------------------------------------------------------
section('Laluan sebenar');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { staffRecordRoutes, staffRecordUploadRoutes } = await import('../apps/server/src/routes/staff-records/index.js');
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
    'staff.directory': ['view', 'edit', 'salary'],
  },
  reader: { 'staff.documents': ['view'], 'staff.records': ['view'], 'staff.assets': ['view'], 'staff.announcements': ['view'] },
  writer: { 'staff.records': crud, 'staff.announcements': crud, 'staff.directory': ['view', 'edit'] },
  none: { 'staff.directory': ['view'] },
  staff1: {},
  staff2: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string; email: string }>;
const created = { roles: [] as number[], staff: [] as number[], departments: [] as number[], locations: [] as number[] };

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
  const documents = await prisma.staffDocument.findMany({ where: { staffId: { in: staffIds } }, select: { storedName: true } });
  const { unlink } = await import('node:fs/promises');
  await Promise.all(documents.map((row) => unlink(resolve(documentsDir, row.storedName)).catch(() => undefined)));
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
  void announcementsDir;
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
