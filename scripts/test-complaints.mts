/**
 * Pusingan 4A (1): staff complaints.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-complaints.mts
 *
 * The migration as text, the pure rules (status, conflicts, follow-up code, cleaning image
 * metadata), then the real routes against the dev database through `inject`: who sees what, what
 * an anonymous complaint stores, the access log, and that filing leaves no line in the request
 * log. Test rows and files are created and removed here. Nothing is mailed.
 */
import { createHash, randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Writable } from 'node:stream';
import { crc32 } from 'node:zlib';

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

// ---------------------------------------------------------------------------
section('Migrasi 014 (statik)');
const sql = readFileSync(resolve('apps/server/prisma/migrations/014-complaints-training-rooms.sql'), 'utf8');
const statements = sql.replace(/^--.*$/gm, '');
check('tiada DROP, DELETE, UPDATE, ALTER, MODIFY atau TRUNCATE', /\b(DROP|DELETE|UPDATE|ALTER|MODIFY|TRUNCATE)\b/i.test(statements.replace(/ON (DELETE|UPDATE) (SET NULL|CASCADE|RESTRICT)/g, '')), false);
check('tiga belas jadual baharu, semuanya IF NOT EXISTS', (statements.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length, 13);
check('tiada CREATE TABLE tanpa IF NOT EXISTS', (statements.match(/CREATE TABLE(?! IF NOT EXISTS)/g) ?? []).length, 0);
const complaintsBlock = /CREATE TABLE IF NOT EXISTS `complaints` \(([\s\S]*?)\) ENGINE/.exec(statements)?.[1] ?? '';
check('jadual aduan tiada masa dicipta atau dikemas kini (tarikh sahaja)', [/createdAt|updatedAt/.test(complaintsBlock), /`submittedOn` DATE NOT NULL/.test(complaintsBlock)], [false, true]);
check('kod susulan disimpan sebagai cincangan CHAR(64)', /`followUpHash` CHAR\(64\)/.test(complaintsBlock), true);
const attachmentBlock = /CREATE TABLE IF NOT EXISTS `complaint_attachments` \(([\s\S]*?)\) ENGINE/.exec(statements)?.[1] ?? '';
check('lampiran tiada lajur pemuat naik, nama asal atau masa', /uploaded|accountId|staffId|originalName|createdAt/i.test(attachmentBlock), false);
check('staf dalam latihan dan tempahan dilindungi RESTRICT', [/training_attendees_staffId_fkey[^;]*ON DELETE RESTRICT/s.test(statements), /room_bookings_staffId_fkey[^;]*ON DELETE RESTRICT/s.test(statements)], [true, true]);

// ---------------------------------------------------------------------------
section('Aduan: peraturan tulen');
const rules = await import('../apps/server/src/hr/complaints.js');
check('baharu → selesai tanpa keputusan ditolak', rules.statusRefusal('new', 'resolved', ''), 'outcomeRequired');
check('baharu → selesai dengan keputusan dibenarkan', rules.statusRefusal('new', 'resolved', 'Amaran diberi'), null);
check('baharu → dalam semakan', rules.statusRefusal('new', 'in_review', null), null);
check('selesai → tidak diteruskan ditolak (buka semula dahulu)', rules.statusRefusal('resolved', 'dismissed', 'x'), 'notAllowed');
check('selesai → dalam semakan (buka semula)', rules.statusRefusal('resolved', 'in_review', null), null);
check('status sama ditolak', rules.statusRefusal('in_review', 'in_review', null), 'same');
check('orang yang diadu tidak boleh melihat', rules.handlerConflict(7, { accusedStaffId: 7, complainantStaffId: 3 }), 'accused');
check('pengadu bernama tidak boleh mengendali aduannya', rules.handlerConflict(3, { accusedStaffId: 7, complainantStaffId: 3 }), 'complainant');
check('pengendali lain boleh melihat', rules.handlerConflict(9, { accusedStaffId: 7, complainantStaffId: 3 }), null);
check('aduan tanpa nama tanpa orang diadu: tiada konflik', rules.handlerConflict(9, { accusedStaffId: null, complainantStaffId: null }), null);
check('no. rujukan', rules.complaintRefNo(2027, 12), 'ADU-2027-0012');
const minted = rules.newFollowUpCode();
check('kod susulan: empat kumpulan empat aksara', /^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/.test(minted.code), true);
check('kod susulan: tiada I, L, O atau U', /[ILOU]/.test(minted.code), false);
check('cincangan SHA-256 hex, bukan kod', [/^[0-9a-f]{64}$/.test(minted.hash), minted.hash.includes(minted.code)], [true, false]);
check('kod ditaip huruf kecil dan tanpa sengkang dikenali', rules.hashFollowUpCode(minted.code.toLowerCase().replace(/-/g, ' ')), minted.hash);
check('O dan I yang tersilap taip dibaca sebagai 0 dan 1', rules.normaliseFollowUpCode('o1il-0000'), '01110000');
check('kod pelik ditolak sebelum ke DB', [rules.plausibleFollowUpCode('abc'), rules.plausibleFollowUpCode(`${minted.code}X`)], [false, false]);
check('dua kod berbeza', rules.newFollowUpCode().code === minted.code, false);
check('tanpa nama: gambar sahaja; bernama: PDF juga', [rules.acceptedKinds(true), rules.acceptedKinds(false)], [['jpeg', 'png'], ['jpeg', 'png', 'pdf']]);
check('nama paparan umum, sama untuk semua aduan', [rules.complaintFileDisplayName(0, 'jpeg'), rules.complaintFileDisplayName(2, 'png')], ['Lampiran 1.jpg', 'Lampiran 3.png']);
const storedName = rules.storedComplaintFileName('jpeg');
check('nama fail disimpan rawak, 32 hex', [/^[0-9a-f]{32}\.jpg$/.test(storedName), storedName === rules.storedComplaintFileName('jpeg')], [true, false]);

// ---------------------------------------------------------------------------
section('Pembuangan metadata gambar');
const seg = (marker: number, body: Buffer) => {
  const length = Buffer.alloc(2);
  length.writeUInt16BE(body.length + 2);
  return Buffer.concat([Buffer.from([0xff, marker]), length, body]);
};
const SECRET = 'GPS 3.1390 101.6869 SM-A515F 2026:12:30 22:41:07';
const app14 = seg(0xee, Buffer.from('Adobe\0\x64\0\0\0\0\x01', 'latin1'));
const dqt = seg(0xdb, Buffer.alloc(65, 1));
const sof = seg(0xc0, Buffer.from([8, 0, 1, 0, 1, 1, 1, 0x11, 0]));
const dht = seg(0xc4, Buffer.alloc(20, 2));
const sos = seg(0xda, Buffer.from([1, 1, 0, 0, 0x3f, 0]));
const scan = Buffer.from([0x12, 0x34, 0xff, 0x00, 0x56, 0xff, 0xd0, 0x78]);
export function exifJpeg(): Buffer {
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0', 'latin1')),
    seg(0xe1, Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from(SECRET, 'latin1')])),
    seg(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/\0<x:xmpmeta>Ali</x:xmpmeta>', 'latin1')),
    seg(0xfe, Buffer.from('Dihantar oleh Ali', 'latin1')),
    app14,
    dqt,
    sof,
    dht,
    sos,
    scan,
    Buffer.from([0xff, 0xd9]),
    Buffer.from('MotionPhoto video bytes', 'latin1'),
  ]);
}
const cleanJpeg = rules.stripJpeg(exifJpeg());
const expectedJpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), app14, dqt, sof, dht, sos, scan, Buffer.from([0xff, 0xd9])]);
check('JPEG: EXIF, XMP, JFIF, komen dan data selepas EOI dibuang; yang lain kekal bait demi bait', cleanJpeg.equals(expectedJpeg), true);
check('JPEG: tiada GPS, nama atau "Exif" tertinggal', [cleanJpeg.includes('Exif'), cleanJpeg.includes('GPS'), cleanJpeg.includes('Ali'), cleanJpeg.includes('Motion')], [false, false, false, false]);
check('JPEG: dibersihkan dua kali = sama', rules.stripJpeg(cleanJpeg).equals(cleanJpeg), true);
const threw = (work: () => unknown) => {
  try {
    work();
    return false;
  } catch (error) {
    return error instanceof rules.UnreadableImage;
  }
};
check('JPEG rosak (panjang segmen salah) ditolak, tidak disimpan seadanya', threw(() => rules.stripJpeg(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2]))), true);
check('JPEG tanpa penanda akhir ditolak', threw(() => rules.stripJpeg(Buffer.concat([Buffer.from([0xff, 0xd8]), dqt, sos, scan]))), true);

const chunk = (type: string, data: Buffer) => {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
};
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ihdr = chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]));
const phys = chunk('pHYs', Buffer.from([0, 0, 0x0b, 0x13, 0, 0, 0x0b, 0x13, 1]));
const idat = chunk('IDAT', Buffer.from([0x78, 0x9c, 0x63, 0xf8, 0xcf, 0xc0, 0, 0, 3, 1, 1, 0]));
const iend = chunk('IEND', Buffer.alloc(0));
export function textPng(): Buffer {
  return Buffer.concat([
    PNG_SIG,
    ihdr,
    chunk('tEXt', Buffer.from('Author\0Ali bin Abu', 'latin1')),
    chunk('iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0<x>Ali</x>', 'latin1')),
    chunk('eXIf', Buffer.from(SECRET, 'latin1')),
    chunk('tIME', Buffer.from([0x07, 0xea, 12, 30, 22, 41, 7])),
    chunk('iCCP', Buffer.from('Profil Ali\0\0x', 'latin1')),
    phys,
    idat,
    iend,
    Buffer.from('trailing', 'latin1'),
  ]);
}
const cleanPng = rules.stripPng(textPng());
check('PNG: teks, EXIF, masa dan profil dibuang; IHDR, pHYs, IDAT, IEND kekal', cleanPng.equals(Buffer.concat([PNG_SIG, ihdr, phys, idat, iend])), true);
check('PNG: tiada nama tertinggal', [cleanPng.includes('Ali'), cleanPng.includes('tEXt'), cleanPng.includes('GPS')], [false, false, false]);
check('PNG tanpa IHDR dahulu ditolak', threw(() => rules.stripPng(Buffer.concat([PNG_SIG, idat, iend]))), true);
check('PNG terpotong ditolak', threw(() => rules.stripPng(Buffer.concat([PNG_SIG, ihdr, idat.subarray(0, 10)]))), true);
check('jenis dikenali dari kandungan', [rules.sniffComplaintFile(exifJpeg()), rules.sniffComplaintFile(textPng()), rules.sniffComplaintFile(Buffer.from('%PDF-1.4')), rules.sniffComplaintFile(Buffer.from('<svg/>'))], ['jpeg', 'png', 'pdf', null]);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { complaintRoutes, complaintFilingRoutes, complaintsWithoutHandler } = await import('../apps/server/src/routes/complaints.js');
const { alertRoutes } = await import('../apps/server/src/routes/alerts.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const prisma = db();
const storageDir = resolve(process.cwd(), loadEnv().STORAGE_DIR, 'complaints');
const filesOnDisk = () => {
  try {
    return readdirSync(storageDir).length;
  } catch {
    return 0;
  }
};

const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const created = { roles: [] as number[], staff: [] as number[], complaints: [] as number[], categories: [] as number[] };
const view = ['view', 'edit'];
const crud = ['create', 'view', 'edit', 'delete'];
const roleDefs = {
  handlerA: { 'staff.complaints': view },
  handlerB: { 'staff.complaints': view },
  reader: { 'staff.complaints': ['view'] },
  admin: { 'staff.complaints': view, 'staff.complaintSettings': crud },
  staff1: {},
  staff2: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string; email: string }>;
const categoriesBefore = new Set((await prisma.complaintCategory.findMany({ select: { name: true } })).map((row) => row.name));

// Request log lines, to show the filing route writes none.
const logLines: string[] = [];
const logStream = new Writable({
  write(chunkData, _encoding, done) {
    logLines.push(String(chunkData));
    done();
  },
});

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian 4A aduan ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({
      data: { employeeNo: `A4-${who}-${stamp}`, fullName: `Ujian Aduan ${who} ${stamp}` },
    });
    created.staff.push(staff.id);
    const email = `a4-${who}-${stamp}@ujian.invalid`;
    const account = await prisma.userAccount.create({
      data: { staffId: staff.id, email, roleId: role.id, accountType: who.startsWith('staff') ? 'staff' : 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName, email };
  }

  const app = Fastify({ logger: { level: 'info', stream: logStream } });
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
  await app.register(complaintRoutes);
  await app.register(alertRoutes);
  await app.register(async (scope) => {
    await scope.register(multipart, { limits: { fileSize: 4 * 1024 * 1024, files: 3, fields: 8, fieldSize: 24 * 1024 } });
    await scope.register(complaintFilingRoutes);
  });
  await app.ready();

  type Reply = { status: number; body: Record<string, any>; raw: Buffer; headers: Record<string, unknown> };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown): Promise<Reply> => {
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
    return { status: response.statusCode, body, raw: response.rawPayload, headers: response.headers };
  };
  const file = async (
    who: Who | null,
    fields: Record<string, string>,
    files: Array<{ filename: string; type: string; data: Buffer }> = [],
  ): Promise<Reply> => {
    const boundary = `----uji${randomBytes(8).toString('hex')}`;
    const parts: Buffer[] = [];
    for (const [name, value] of Object.entries(fields)) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`));
    }
    for (const item of files) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${item.filename}"\r\nContent-Type: ${item.type}\r\n\r\n`));
      parts.push(item.data, Buffer.from('\r\n'));
    }
    parts.push(Buffer.from(`--${boundary}--\r\n`));
    const response = await app.inject({
      method: 'POST',
      url: '/api/saya/aduan',
      headers: { ...(who === null ? {} : { 'x-as': who }), 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.concat(parts),
    });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body, raw: response.rawPayload, headers: response.headers };
  };

  // ------------------------------------------------------------------ settings
  section('  Tetapan: kategori dan lantikan');
  check('staf biasa: tetapan ditolak', (await call('staff1', 'GET', '/api/aduan/tetapan')).status, 403);
  check('pengendali tanpa kebenaran tetapan: ditolak', (await call('handlerA', 'GET', '/api/aduan/tetapan')).status, 403);
  check('melantik diri sendiri ditolak', (await call('admin', 'POST', '/api/aduan/pengendali', { accountId: users.admin.accountId })).status, 409);
  check('akaun tanpa skrin Aduan tidak boleh dilantik', (await call('admin', 'POST', '/api/aduan/pengendali', { accountId: users.staff1.accountId })).status, 409);
  check('pengendali tidak boleh melantik orang lain', (await call('handlerA', 'POST', '/api/aduan/pengendali', { accountId: users.reader.accountId })).status, 403);
  for (const who of ['handlerA', 'handlerB', 'reader'] as const) {
    check(`lantik ${who}`, (await call('admin', 'POST', '/api/aduan/pengendali', { accountId: users[who].accountId })).status, 200);
  }
  check('lantik dua kali ditolak', (await call('admin', 'POST', '/api/aduan/pengendali', { accountId: users.reader.accountId })).status, 409);
  const settings = await call('admin', 'GET', '/api/aduan/tetapan');
  const ours = (settings.body.history as Array<{ accountId: number; action: string; byLabel: string }>).filter((row) =>
    [users.handlerA.accountId, users.handlerB.accountId, users.reader.accountId].includes(row.accountId),
  );
  check('setiap lantikan direkodkan dengan nama pelantik', [ours.length, ours.every((row) => row.action === 'appointed' && row.byLabel === users.admin.fullName)], [3, true]);
  check('calon lantikan tidak termasuk staf biasa', (settings.body.candidates as Array<{ id: number }>).some((row) => row.id === users.staff1.accountId), false);
  const category = await call('admin', 'POST', '/api/aduan/kategori', { name: `Ujian kategori ${stamp}` });
  check('kategori dicipta', category.status, 200);
  created.categories.push(category.body.id);
  check('kategori sama nama ditolak', (await call('admin', 'POST', '/api/aduan/kategori', { name: `Ujian kategori ${stamp}` })).status, 409);
  const defaults1 = await call('admin', 'POST', '/api/aduan/kategori/asas');
  const defaults2 = await call('admin', 'POST', '/api/aduan/kategori/asas');
  check('kategori asas: kali kedua tidak menambah apa-apa', [defaults1.status, defaults2.body.added], [200, 0]);

  // ------------------------------------------------------------------ filing
  section('  Hantar aduan');
  const filesBefore = filesOnDisk();
  check('tanpa sesi: ditolak', (await file(null, { subject: 'Ujian', description: 'Butiran ujian panjang' })).status, 401);
  check('mengadu tentang diri sendiri ditolak', (await file('staff1', { subject: 'Ujian diri', description: 'Butiran ujian panjang', accusedStaffId: String(users.staff1.staffId) })).status, 409);
  const fourFiles = Array.from({ length: 4 }, (_, index) => ({ filename: `g${String(index)}.png`, type: 'image/png', data: textPng() }));
  check('empat lampiran ditolak (had tiga)', (await file('staff1', { subject: 'Ujian had', description: 'Butiran ujian panjang' }, fourFiles)).status, 409);
  check('gambar rosak ditolak dengan ayat, tidak disimpan', (await file('staff1', { subject: 'Ujian rosak', description: 'Butiran ujian panjang' }, [{ filename: 'x.jpg', type: 'image/jpeg', data: Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1]) }])).status, 409);
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj << /Author (Ali bin Abu) >> endobj\n%%EOF\n', 'latin1');
  const anonCountBefore = await prisma.complaint.count();
  const anonPdf = await file('staff1', { subject: 'Ujian PDF tanpa nama', description: 'Butiran ujian panjang', anonymous: '1' }, [{ filename: 'laporan.pdf', type: 'application/pdf', data: pdf }]);
  check('tanpa nama dengan PDF ditolak dan tiada aduan dicipta', [anonPdf.status, await prisma.complaint.count()], [409, anonCountBefore]);
  check('tiada fail tertinggal selepas penolakan', filesOnDisk(), filesBefore);

  const logStart = logLines.length;
  const named = await file(
    'staff1',
    { subject: `Ujian bernama ${stamp}`, description: 'Penyelia memarahi staf di hadapan pesakit.', categoryId: String(category.body.id), accusedStaffId: String(users.staff2.staffId), anonymous: '0' },
    [
      { filename: 'IMG_20261230_Ali.jpg', type: 'image/jpeg', data: exifJpeg() },
      { filename: 'surat-Ali.pdf', type: 'application/pdf', data: pdf },
    ],
  );
  check('aduan bernama dihantar: no. rujukan dan id', [named.status, /^ADU-\d{4}-\d{4}$/.test(String(named.body.refNo)), typeof named.body.id, 'followUpCode' in named.body], [200, true, 'number', false]);
  const namedId = named.body.id as number;
  created.complaints.push(namedId);
  check('baris log permintaan untuk penghantaran: tiada', logLines.slice(logStart).filter((line) => line.includes('/api/saya/aduan')).length, 0);
  check('kawalan: laluan biasa memang direkodkan dalam log yang sama', logLines.some((line) => line.includes('/api/aduan/tetapan')), true);
  const namedRow = await prisma.complaint.findUniqueOrThrow({ where: { id: namedId }, include: { attachments: true } });
  check('aduan bernama menyimpan pengadu', namedRow.complainantStaffId, users.staff1.staffId);
  check('lampiran: nama umum, nama simpanan rawak, nama asal tidak disimpan', [namedRow.attachments.map((a) => a.displayName), namedRow.attachments.every((a) => /^[0-9a-f]{32}\.(jpg|pdf)$/.test(a.storedName)), JSON.stringify(namedRow).includes('IMG_2026')], [['Lampiran 1.jpg', 'Lampiran 2.pdf'], true, false]);
  const storedJpeg = readFileSync(resolve(storageDir, namedRow.attachments[0]!.storedName));
  check('JPEG disimpan tanpa EXIF', [storedJpeg.includes('Exif'), storedJpeg.includes('GPS'), storedJpeg.equals(rules.stripJpeg(exifJpeg()))], [false, false, true]);

  const anon = await file(
    'staff1',
    { subject: `Ujian tanpa nama ${stamp}`, description: 'Pengendali B meminta wang daripada pembekal.', accusedStaffId: String(users.handlerB.staffId), anonymous: '1' },
    [{ filename: `foto-${users.staff1.fullName}.png`, type: 'image/png', data: textPng() }],
  );
  check('aduan tanpa nama: no. rujukan dan kod susulan, tiada id', [anon.status, typeof anon.body.followUpCode, 'id' in anon.body], [200, 'string', false]);
  const code = String(anon.body.followUpCode);
  const anonRow = await prisma.complaint.findFirstOrThrow({
    where: { refNo: String(anon.body.refNo) },
    include: { attachments: true, actions: true, accessLogs: true },
  });
  created.complaints.push(anonRow.id);
  check('tanpa nama: tiada pengadu disimpan', [anonRow.complainantStaffId, anonRow.anonymous], [null, true]);
  check('tanpa nama: hanya cincangan kod disimpan', anonRow.followUpHash, createHash('sha256').update(rules.normaliseFollowUpCode(code)).digest('hex'));
  const anonText = JSON.stringify(anonRow);
  check(
    'tanpa nama: nama, no. staf, emel dan id akaun pengadu tiada di mana-mana baris',
    [anonText.includes(users.staff1.fullName), anonText.includes(users.staff1.employeeNo), anonText.includes(users.staff1.email), anonText.includes(`"accountId":${String(users.staff1.accountId)}`)],
    [false, false, false, false],
  );
  check('tanpa nama: tarikh sahaja (tengah malam UTC), tiada masa', anonRow.submittedOn.toISOString().endsWith('T00:00:00.000Z'), true);
  const storedPng = readFileSync(resolve(storageDir, anonRow.attachments[0]!.storedName));
  check('PNG tanpa nama disimpan tanpa teks dan nama fail asal', [storedPng.includes('Ali'), storedPng.includes('tEXt'), anonRow.attachments[0]!.displayName], [false, false, 'Lampiran 1.png']);
  const activity = await prisma.activityLog.count({ where: { createdAt: { gte: startedAt }, OR: [{ accountId: users.staff1.accountId }, { action: { startsWith: 'complaint.submit' } }] } });
  check('tiada log aktiviti untuk penghantaran aduan', activity, 0);

  // A handler files one too: they must not handle their own.
  const byHandler = await file('handlerA', { subject: `Ujian oleh pengendali ${stamp}`, description: 'Aduan yang dihantar oleh pengendali A.', accusedStaffId: String(users.staff2.staffId) });
  created.complaints.push(byHandler.body.id as number);

  // ------------------------------------------------------------------ visibility
  section('  Siapa nampak apa');
  const adminList = await call('admin', 'GET', '/api/aduan');
  check('pentadbir dengan kebenaran tetapi tidak dilantik: tiada aduan', [adminList.status, adminList.body.isHandler, adminList.body.items.length], [200, false, 0]);
  check('pentadbir tidak dilantik: butiran ditolak', (await call('admin', 'GET', `/api/aduan/${namedId}`)).status, 403);
  check('staf biasa: skrin aduan ditolak', (await call('staff2', 'GET', '/api/aduan')).status, 403);
  const listA = await call('handlerA', 'GET', '/api/aduan');
  const idsA = (listA.body.items as Array<{ id: number }>).map((row) => row.id);
  check('pengendali A nampak aduan bernama dan tanpa nama', [idsA.includes(namedId), idsA.includes(anonRow.id)], [true, true]);
  check('pengendali A tidak nampak aduan yang dia sendiri hantar', idsA.includes(byHandler.body.id), false);
  check('pengendali lain (pembaca) nampak aduan oleh pengendali A', ((await call('reader', 'GET', '/api/aduan')).body.items as Array<{ id: number }>).some((row) => row.id === byHandler.body.id), true);
  const listB = await call('handlerB', 'GET', '/api/aduan');
  check('pengendali B (orang yang diadu) tidak nampak aduan tentangnya', (listB.body.items as Array<{ id: number }>).some((row) => row.id === anonRow.id), false);
  check('pengendali B: butiran = tidak dijumpai', (await call('handlerB', 'GET', `/api/aduan/${anonRow.id}`)).status, 404);
  check('pengendali B: lampiran = tidak dijumpai', (await call('handlerB', 'GET', `/api/aduan/${anonRow.id}/lampiran/${anonRow.attachments[0]!.id}`)).status, 404);
  check('pengendali B: tukar status = tidak dijumpai', (await call('handlerB', 'POST', `/api/aduan/${anonRow.id}/status`, { status: 'dismissed', outcome: 'x' })).status, 404);
  check('senarai tidak membocorkan id pengadu atau orang diadu', JSON.stringify(listA.body).includes('complainantStaffId'), false);
  const anonDetail = await call('handlerA', 'GET', `/api/aduan/${anonRow.id}`);
  check('butiran tanpa nama: pengadu kosong, cincangan kod tidak dipulangkan', [anonDetail.body.complainant, 'followUpHash' in anonDetail.body], [null, false]);
  check('pengendali yang boleh ditugaskan tidak termasuk orang yang diadu', (anonDetail.body.assignable as Array<{ id: number }>).some((row) => row.id === users.handlerB.accountId), false);
  const namedDetail = await call('handlerA', 'GET', `/api/aduan/${namedId}`);
  check('butiran bernama: nama pengadu dan orang diadu', [namedDetail.body.complainant?.id, namedDetail.body.accused?.id], [users.staff1.staffId, users.staff2.staffId]);
  const download = await call('handlerA', 'GET', `/api/aduan/${namedId}/lampiran/${namedRow.attachments[0]!.id}`);
  check('muat turun: JPEG, nosniff, tidak dicache', [download.status, download.headers['content-type'], download.headers['x-content-type-options'], download.headers['cache-control']], [200, 'image/jpeg', 'nosniff', 'private, no-store']);
  check('lampiran aduan lain melalui id aduan ini ditolak', (await call('handlerA', 'GET', `/api/aduan/${namedId}/lampiran/${anonRow.attachments[0]!.id}`)).status, 404);
  const logs = await prisma.complaintAccessLog.findMany({ where: { complaintId: namedId }, orderBy: { id: 'asc' } });
  check('log akses: dibuka dan dimuat turun, dengan nama pengendali', logs.map((row) => [row.action, row.actorLabel, row.detail]), [['view', users.handlerA.fullName, null], ['download', users.handlerA.fullName, 'Lampiran 1.jpg']]);

  // ------------------------------------------------------------------ actions
  section('  Status, nota dan jawapan');
  check('pembaca (Lihat sahaja): tukar status ditolak', (await call('reader', 'POST', `/api/aduan/${namedId}/status`, { status: 'in_review' })).status, 403);
  check('pembaca: mayEdit palsu', (await call('reader', 'GET', `/api/aduan/${namedId}`)).body.mayEdit, false);
  check('tutup tanpa keputusan ditolak', (await call('handlerA', 'POST', `/api/aduan/${namedId}/status`, { status: 'resolved' })).status, 409);
  check('baharu → dalam semakan', (await call('handlerA', 'POST', `/api/aduan/${namedId}/status`, { status: 'in_review' })).status, 200);
  check('nota dalaman', (await call('handlerA', 'POST', `/api/aduan/${namedId}/tindakan`, { kind: 'note', body: 'NOTA-DALAMAN-RAHSIA' })).status, 200);
  check('jawapan kepada pengadu', (await call('handlerA', 'POST', `/api/aduan/${namedId}/tindakan`, { kind: 'reply', body: 'Kami sedang menyiasat.' })).status, 200);
  check('selesai dengan keputusan', (await call('handlerA', 'POST', `/api/aduan/${namedId}/status`, { status: 'resolved', outcome: 'Kaunseling diberi.' })).status, 200);
  check('selesai → tidak diteruskan ditolak', (await call('handlerA', 'POST', `/api/aduan/${namedId}/status`, { status: 'dismissed', outcome: 'x' })).status, 409);
  const closed = await prisma.complaint.findUniqueOrThrow({ where: { id: namedId } });
  check('ditutup: tarikh tutup dan keputusan', [closed.status, closed.closedOn !== null, closed.outcome], ['resolved', true, 'Kaunseling diberi.']);

  section('  Pandangan pengadu');
  const mine = await call('staff1', 'GET', '/api/saya/aduan');
  const mineIds = (mine.body.items as Array<{ id: number }>).map((row) => row.id);
  check('Aduan Saya: yang bernama sahaja', [mineIds.includes(namedId), mineIds.includes(anonRow.id)], [true, false]);
  const own = await call('staff1', 'GET', `/api/saya/aduan/${namedId}`);
  const ownText = JSON.stringify(own.body);
  check('pengadu nampak jawapan dan keputusan, bukan nota dalaman atau nama pengendali', [ownText.includes('Kami sedang menyiasat'), own.body.outcome, ownText.includes('NOTA-DALAMAN'), ownText.includes(users.handlerA.fullName)], [true, 'Kaunseling diberi.', false, false]);
  check('aduan ditutup: mesej ditolak', (await call('staff1', 'POST', `/api/saya/aduan/${namedId}/mesej`, { body: 'Terima kasih' })).status, 409);
  check('akses silang: staf lain tidak boleh membaca aduan orang', (await call('staff2', 'GET', `/api/saya/aduan/${namedId}`)).status, 404);
  check('akses silang: lampiran aduan orang lain', (await call('staff2', 'GET', `/api/saya/aduan/${namedId}/lampiran/${namedRow.attachments[0]!.id}`)).status, 404);
  check('pengadu boleh membuka lampirannya sendiri', (await call('staff1', 'GET', `/api/saya/aduan/${namedId}/lampiran/${namedRow.attachments[0]!.id}`)).status, 200);

  section('  Susulan tanpa nama');
  check('kod salah: tidak dijumpai', (await call('staff2', 'POST', '/api/saya/aduan/susulan', { code: rules.newFollowUpCode().code })).status, 404);
  check('kod pelik: tidak dijumpai', (await call('staff2', 'POST', '/api/saya/aduan/susulan', { code: 'abc' })).status, 404);
  const follow = await call('staff1', 'POST', '/api/saya/aduan/susulan', { code: code.toLowerCase() });
  check('kod betul (huruf kecil pun): aduan dibuka', [follow.status, follow.body.refNo, follow.body.anonymous], [200, anonRow.refNo, true]);
  const beforeMessage = await prisma.complaint.findUniqueOrThrow({ where: { id: anonRow.id }, select: { lastActionAt: true } });
  check('mesej melalui kod', (await call('staff1', 'POST', '/api/saya/aduan/susulan/mesej', { code, body: 'Maklumat tambahan.' })).status, 200);
  const message = await prisma.complaintAction.findFirstOrThrow({ where: { complaintId: anonRow.id, kind: 'message' } });
  check('mesej tanpa nama: tiada akaun, tiada masa, label umum', [message.accountId, message.createdAt, message.actorLabel], [null, null, 'Pengadu']);
  check('mesej tidak mengubah masa tindakan terakhir', (await prisma.complaint.findUniqueOrThrow({ where: { id: anonRow.id }, select: { lastActionAt: true } })).lastActionAt?.toISOString() ?? null, beforeMessage.lastActionAt?.toISOString() ?? null);

  section('  Penugasan dan orang yang diadu');
  check('orang yang diadu tidak boleh ditugaskan', (await call('handlerA', 'PATCH', `/api/aduan/${anonRow.id}`, { handlerAccountId: users.handlerB.accountId })).status, 409);
  check('pengendali lain boleh ditugaskan', (await call('handlerA', 'PATCH', `/api/aduan/${anonRow.id}`, { handlerAccountId: users.reader.accountId })).status, 200);
  check('menamakan diri sendiri sebagai orang diadu ditolak', (await call('handlerA', 'PATCH', `/api/aduan/${anonRow.id}`, { accusedStaffId: users.handlerA.staffId })).status, 409);
  check('menukar orang diadu kepada pengendali yang ditugaskan ditolak', (await call('handlerA', 'PATCH', `/api/aduan/${anonRow.id}`, { accusedStaffId: users.reader.staffId })).status, 409);

  section('  Loceng');
  const bellA = await call('handlerA', 'GET', '/api/alerts');
  const bellB = await call('handlerB', 'GET', '/api/alerts');
  const bellAdmin = await call('admin', 'GET', '/api/alerts');
  const countOf = (reply: Reply, id: string) => (reply.body as unknown as Array<{ id: string; count: number }>).find?.((alert) => alert.id === id)?.count ?? (reply.body.alerts as Array<{ id: string; count: number }> | undefined)?.find((alert) => alert.id === id)?.count ?? 0;
  const newIn = async (who: Who) => ((await call(who, 'GET', '/api/aduan')).body.counts as Record<string, number>).new ?? 0;
  check('loceng pengendali A = aduan baharu dalam senarainya', countOf(bellA, 'complaint.new'), await newIn('handlerA'));
  check('loceng pengendali B = aduan baharu dalam senarainya (tanpa aduan tentangnya)', countOf(bellB, 'complaint.new'), await newIn('handlerB'));
  check('loceng pentadbir tidak dilantik: tiada aduan baharu', countOf(bellAdmin, 'complaint.new'), 0);
  const bellText = JSON.stringify(bellA.body);
  check('loceng tidak menyebut perkara, nama atau rujukan aduan', [bellText.includes('Ujian tanpa nama'), bellText.includes(anonRow.refNo), bellText.includes(users.handlerB.fullName)], [false, false, false]);

  section('  Buang pengendali');
  const unhandledBefore = await complaintsWithoutHandler();
  check('buang pembaca', (await call('admin', 'DELETE', `/api/aduan/pengendali/${users.reader.accountId}`)).status, 200);
  check('aduan yang ditugaskan kembali tanpa pengendali', (await prisma.complaint.findUniqueOrThrow({ where: { id: anonRow.id } })).handlerAccountId, null);
  check('pembaca yang dibuang tidak lagi nampak aduan', (await call('reader', 'GET', '/api/aduan')).body.isHandler, false);
  check('buang pengendali A', (await call('admin', 'DELETE', `/api/aduan/pengendali/${users.handlerA.accountId}`)).status, 200);
  // Only B is left, and B is the person complained about in the anonymous complaint.
  check('aduan tentang satu-satunya pengendali dikira tiada pengendali', (await complaintsWithoutHandler()) >= unhandledBefore + 1, true);
  check('sejarah merekod pembuangan', (await prisma.complaintHandlerHistory.count({ where: { accountId: users.handlerA.accountId, action: 'removed' } })), 1);
  check('kategori yang digunakan tidak boleh dipadam', (await call('admin', 'DELETE', `/api/aduan/kategori/${category.body.id}`)).status, 409);

  await app.close();
} finally {
  const attachments = await prisma.complaintAttachment.findMany({ where: { complaintId: { in: created.complaints } }, select: { storedName: true } });
  const { unlink } = await import('node:fs/promises');
  await Promise.all(attachments.map((row) => unlink(resolve(storageDir, row.storedName)).catch(() => undefined)));
  await prisma.complaint.deleteMany({ where: { id: { in: created.complaints } } });
  await prisma.complaintCategory.deleteMany({
    where: { OR: [{ id: { in: created.categories } }, { name: { notIn: [...categoriesBefore] }, complaints: { none: {} }, createdAt: { gte: startedAt } }] },
  });
  const accountIds = Object.values(users).map((user) => user.accountId);
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.complaintHandler.deleteMany({ where: { accountId: { in: accountIds } } });
  await prisma.complaintHandlerHistory.deleteMany({ where: { OR: [{ accountId: { in: accountIds } }, { byAccountId: { in: accountIds } }] } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  check('kebersihan: tiada aduan, pengendali atau akaun ujian tertinggal', [await prisma.complaint.count({ where: { id: { in: created.complaints } } }), await prisma.complaintHandler.count({ where: { accountId: { in: accountIds } } }), await prisma.userAccount.count({ where: { id: { in: accountIds } } })], [0, 0, 0]);
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
