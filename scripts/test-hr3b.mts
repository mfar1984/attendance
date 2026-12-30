/**
 * Pusingan 3B: offer letters, joining/leaving checklists, the organisation chart.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-hr3b.mts
 *
 * The pure rules first, then the real routes against the dev database through `inject`, with test
 * rows created and removed here. Mail goes to an SMTP server this script runs on loopback, to an
 * `.invalid` address, so nothing leaves the machine. The recruitment module's mail profile setting
 * is restored to what it was.
 */
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';

import Fastify from 'fastify';
import { SMTPServer } from 'smtp-server';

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
section('Migrasi 013 (statik)');
const sql = readFileSync(resolve('apps/server/prisma/migrations/013-offer-letters-checklists-org-chart.sql'), 'utf8');
const statements = sql.replace(/^--.*$/gm, '');
check('tiada DROP, DELETE, UPDATE, MODIFY atau TRUNCATE', /\b(DROP|DELETE|UPDATE|MODIFY|TRUNCATE)\b/i.test(statements.replace(/ON (DELETE|UPDATE) (SET NULL|CASCADE|RESTRICT)/g, '')), false);
check('enam jadual baharu, semuanya IF NOT EXISTS', (statements.match(/CREATE TABLE IF NOT EXISTS/g) ?? []).length, 6);
check('tiada CREATE TABLE tanpa IF NOT EXISTS', (statements.match(/CREATE TABLE(?! IF NOT EXISTS)/g) ?? []).length, 0);
check('satu lajur pada staf, dilindungi information_schema', (statements.match(/information_schema\.COLUMNS/g) ?? []).length, 1);
check('indeks dan kunci asing staf juga dilindungi', [/information_schema\.STATISTICS/.test(statements), /information_schema\.TABLE_CONSTRAINTS/.test(statements)], [true, true]);
check('token disimpan sebagai cincangan CHAR(64), bukan token', [/`tokenHash` CHAR\(64\)/.test(statements), /`token` /.test(statements)], [true, false]);
check('staf dalam senarai semak dilindungi RESTRICT (tidak terpadam bersama)', /staff_checklists_staffId_fkey[^;]*ON DELETE RESTRICT/s.test(statements), true);

// ---------------------------------------------------------------------------
section('PDF tulen');
const { renderPdf, wrap, toWinAnsi, textWidth } = await import('../apps/server/src/hr/pdf.js');
const pdf = renderPdf([{ text: 'Tajuk', bold: true, size: 14 }, { text: 'Isi (dengan kurungan) dan \\ garis.' }], { title: 'Ujian', footer: 'ST-1' });
const pdfText = pdf.toString('latin1');
check('bermula %PDF-1.4 dan berakhir %%EOF', [pdfText.startsWith('%PDF-1.4'), pdfText.trimEnd().endsWith('%%EOF')], [true, true]);
const startxref = Number(/startxref\n(\d+)\n/.exec(pdfText)?.[1]);
check('startxref menunjuk tepat ke jadual xref', pdfText.slice(startxref, startxref + 4), 'xref');
const offsets = [...pdfText.matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
check('setiap ofset xref menunjuk ke objek yang betul', offsets.every((offset, index) => pdfText.slice(offset).startsWith(`${String(index + 1)} 0 obj`)), true);
check('kurungan dan garis condong di-escape', pdfText.includes('Isi \\(dengan kurungan\\) dan \\\\ garis.'), true);
const many = renderPdf(Array.from({ length: 120 }, (_, i) => ({ text: `Perenggan ${String(i)}` })), { title: 'x' });
check('teks panjang dipecah ke beberapa halaman', Number(/\/Count (\d+)/.exec(many.toString('latin1'))?.[1]) > 1, true);
check('baris dibalut dalam lebar', wrap('satu dua tiga empat lima enam tujuh lapan', 60, 11).every((line) => textWidth(line, 11) <= 60), true);
check('aksara tipografi ditukar, aksara luar WinAnsi jadi ?', toWinAnsi('“Ya” – 5… 名'), '"Ya" - 5... ?');

// ---------------------------------------------------------------------------
section('Surat tawaran: peraturan tulen');
const offer = await import('../apps/server/src/hr/offer-letter.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const d = (key: string) => dateOnlyFromKey(key);
const minted = offer.newAnswerToken();
check('token 43 aksara URL-safe dan munasabah', [minted.token.length, offer.plausibleToken(minted.token)], [43, true]);
check('cincangan SHA-256 hex 64 aksara, bukan token itu sendiri', [minted.hash.length, minted.hash === minted.token, /^[0-9a-f]{64}$/.test(minted.hash)], [64, false, true]);
check('cincangan stabil untuk token yang sama', offer.hashAnswerToken(minted.token), minted.hash);
check('dua token berbeza', offer.newAnswerToken().token === minted.token, false);
check('token pelik ditolak sebelum ke DB', [offer.plausibleToken('abc'), offer.plausibleToken(`${minted.token.slice(0, 42)}!`)], [false, false]);
check('luput: hari terakhir masih sah', offer.offerExpired(d('2027-01-10'), d('2027-01-10')), false);
check('luput: hari selepas tarikh luput', offer.offerExpired(d('2027-01-10'), d('2027-01-11')), true);
check('status papar: dihantar lepas luput = tamat tempoh', offer.displayStatus('sent', d('2027-01-10'), d('2027-01-11')), 'expired');
check('status papar: diterima kekal diterima walau lepas luput', offer.displayStatus('accepted', d('2027-01-10'), d('2027-02-01')), 'accepted');
check('jawapan: sudah dijawab', offer.answerRefusal('accepted', d('2027-01-10'), d('2027-01-05')), 'answered');
check('jawapan: ditarik balik', offer.answerRefusal('withdrawn', d('2027-01-10'), d('2027-01-05')), 'withdrawn');
check('jawapan: tamat tempoh', offer.answerRefusal('sent', d('2027-01-10'), d('2027-01-11')), 'expired');
check('jawapan: draf tidak boleh dijawab', offer.answerRefusal('draft', d('2027-01-10'), d('2027-01-05')), 'notSent');
check('jawapan: dibuka', offer.answerRefusal('sent', d('2027-01-10'), d('2027-01-10')), null);
const terms = (over: Partial<Parameters<typeof offer.checkOfferTerms>[0]>) =>
  offer.checkOfferTerms({ offeredSalary: 3500, startDate: d('2027-02-01'), expiresOn: d('2027-01-15'), today: d('2027-01-05'), ...over });
check('terma sah', terms({}), null);
check('gaji sifar ditolak', terms({ offeredSalary: 0 }), 'badSalary');
check('gaji tiga tempat perpuluhan ditolak', terms({ offeredSalary: 3500.555 }), 'badSalary');
check('tarikh luput sebelum hari ini ditolak', terms({ expiresOn: d('2027-01-04') }), 'expiresBeforeToday');
check('tarikh mula sebelum luput ditolak', terms({ startDate: d('2027-01-10') }), 'startBeforeExpiry');
check('ringgit dalam sen, tanpa ralat apungan', [offer.ringgit(3500), offer.ringgit(1234567.5), offer.ringgit(0.1 + 0.2)], ['RM 3,500.00', 'RM 1,234,567.50', 'RM 0.30']);
check('tarikh surat dalam Bahasa Melayu', offer.letterDate(d('2027-03-01')), '1 Mac 2027');
check('ruang isian diisi; nama tidak dikenali jadi -', offer.fillOffer('{{candidateName}} / {{ position }} / {{tiada}}', { candidateName: 'Ali', position: 'Jururawat' }), 'Ali / Jururawat / -');
check('ruang isian tidak dikenali dikesan', offer.unknownOfferPlaceholders('{{salary}} {{gajiPokok}} {{x}} {{x}}'), ['gajiPokok', 'x']);
check('templat standard hanya guna ruang isian sah', offer.unknownOfferPlaceholders(offer.DEFAULT_OFFER_TEMPLATE.body + offer.DEFAULT_OFFER_TEMPLATE.subject), []);
check('no. surat: urutan bulanan', [offer.offerLetterNo('202612', 0), offer.offerLetterNo('202612', 41), offer.offerSequence('ST-202612-042'), offer.offerSequence('OT-202612-042')], ['ST-202612-001', 'ST-202612-042', 42, 0]);

// ---------------------------------------------------------------------------
section('Carta organisasi: peraturan tulen');
const org = await import('../apps/server/src/hr/org-chart.js');
const lines = new Map<number, number | null>([[1, null], [2, 1], [3, 2], [4, 3], [5, null]]);
const managerOf = (id: number) => lines.get(id) ?? null;
check('melapor kepada diri sendiri ditolak', await org.reportingRefusal(2, 2, managerOf), 'self');
check('kitaran langsung ditolak (1 → 2 bila 2 → 1)', await org.reportingRefusal(1, 2, managerOf), 'cycle');
check('kitaran melalui rantaian ditolak (1 → 4)', await org.reportingRefusal(1, 4, managerOf), 'cycle');
check('pertukaran sah dibenarkan (4 → 5)', await org.reportingRefusal(4, 5, managerOf), null);
check('kosongkan ketua sentiasa dibenarkan', await org.reportingRefusal(1, null, managerOf), null);
const loopy = new Map<number, number | null>([[7, 8], [8, 7]]);
check('kitaran sedia ada di atas tidak menyebabkan gelung tanpa henti', await org.reportingRefusal(9, 7, (id) => loopy.get(id) ?? null), null);
const forest = org.buildOrgTree([
  { id: 1, reportsToId: null },
  { id: 2, reportsToId: 1 },
  { id: 3, reportsToId: 1 },
  { id: 4, reportsToId: 99 },
  { id: 7, reportsToId: 8 },
  { id: 8, reportsToId: 7 },
]);
const shape = (nodes: ReturnType<typeof org.buildOrgTree>): unknown =>
  nodes.map((tree) => [tree.node.id, shape(tree.children)]);
check('pokok: akar, anak, ketua hilang jadi akar, gelung dipecah', shape(forest), [[1, [[2, []], [3, []]]], [4, []], [7, [[8, []]]]]);

// ---------------------------------------------------------------------------
section('Senarai semak: peraturan tulen');
const checklist = await import('../apps/server/src/hr/checklist.js');
check('tarikh akhir: +3 hari', checklist.taskDueOn(d('2027-01-29'), 3).toISOString().slice(0, 10), '2027-02-01');
check('tarikh akhir: -7 hari (sebelum hari terakhir)', checklist.taskDueOn(d('2027-03-05'), -7).toISOString().slice(0, 10), '2027-02-26');
check('semua selesai/langkau = selesai', checklist.rolledUpStatus('open', [{ status: 'done' }, { status: 'skipped' }]), 'completed');
check('satu belum = dibuka semula', checklist.rolledUpStatus('completed', [{ status: 'done' }, { status: 'pending' }]), 'open');
check('dibatalkan kekal dibatalkan', checklist.rolledUpStatus('cancelled', [{ status: 'done' }]), 'cancelled');
check('lewat: belum dan lepas tarikh', checklist.taskOverdue({ status: 'pending', dueOn: d('2027-01-04') }, d('2027-01-05')), true);
check('tidak lewat: sudah selesai', checklist.taskOverdue({ status: 'done', dueOn: d('2027-01-04') }, d('2027-01-05')), false);

// ---------------------------------------------------------------------------
section('Laluan sebenar (DB dev)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { offerLetterRoutes } = await import('../apps/server/src/routes/offer-letters.js');
const { checklistRoutes } = await import('../apps/server/src/routes/checklists.js');
const { orgChartRoutes } = await import('../apps/server/src/routes/org-chart.js');
const { staffRoutes } = await import('../apps/server/src/staff/routes.js');
const { alertRoutes } = await import('../apps/server/src/routes/alerts.js');
const prisma = db();

const [sms, telegram] = await Promise.all([
  prisma.smsConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
  prisma.telegramConfig.findUnique({ where: { id: 1 }, select: { enabled: true } }),
]);
if (sms?.enabled === true || telegram?.enabled === true) {
  console.log('  SMS atau Telegram dihidupkan pada pangkalan data ini; laluan tidak diuji.');
  await disconnectDb();
  process.exit(1);
}

// A loopback relay that keeps what it receives, so nothing is delivered anywhere.
const received: Array<{ to: string[]; raw: string }> = [];
const relay = new SMTPServer({
  authOptional: true,
  disabledCommands: ['STARTTLS', 'AUTH'],
  onData(stream, session, callback) {
    let raw = '';
    stream.on('data', (chunk: Buffer) => (raw += chunk.toString('utf8')));
    stream.on('end', () => {
      received.push({ to: session.envelope.rcptTo.map((r) => r.address), raw });
      callback();
    });
  },
});
const smtpPort = await new Promise<number>((done, fail) => {
  relay.listen(0, '127.0.0.1', () => {
    const address = relay.server.address() as AddressInfo | null;
    if (address === null) fail(new Error('SMTP tidak bind'));
    else done(address.port);
  });
});

const stamp = String(Date.now()).slice(-6);
const created = {
  roles: [] as number[],
  staff: [] as number[],
  templates: [] as number[],
  letters: [] as number[],
  checklistTemplates: [] as number[],
  checklists: [] as number[],
  applicants: [] as number[],
  postings: [] as number[],
};
const profileKey = `uji3b${stamp}`;
const priorSetting = await prisma.hrModuleSetting.findUnique({
  where: { module_key: { module: 'applicants', key: 'emailProfileKey' } },
});

const allOffer = ['create', 'view', 'edit', 'delete', 'send'];
const crud = ['create', 'view', 'edit', 'delete'];
const roleDefs = {
  hr: {
    'hr.offerLetters': allOffer,
    'hr.offerTemplates': crud,
    'staff.checklists': crud,
    'staff.checklistTemplates': crud,
    'staff.directory': ['view', 'edit', 'create'],
  },
  // May prepare drafts but not send: `send` is its own grant.
  drafter: { 'hr.offerLetters': ['create', 'view', 'edit'], 'staff.checklists': ['view'] },
  // Reads checklists only; is given one task.
  helper: { 'staff.checklists': ['view'] },
  viewer: { 'staff.directory': ['view'] },
  none: {},
};
type Who = keyof typeof roleDefs;
const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;

try {
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian 3B ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({
      data: { employeeNo: `B3-${who}-${stamp}`, fullName: `Ujian 3B ${who}`, hireDate: d('2020-01-01') },
    });
    created.staff.push(staff.id);
    const account = await prisma.userAccount.create({
      data: {
        staffId: staff.id,
        email: `b3-${who}-${stamp}@ujian.invalid`,
        roleId: role.id,
        accountType: who === 'none' ? 'staff' : 'admin',
        status: 'active',
      },
    });
    users[who] = { accountId: account.id, staffId: staff.id, roleId: role.id, employeeNo: staff.employeeNo, fullName: staff.fullName };
  }

  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const who = request.headers['x-as'] as Who | undefined;
    if (who === undefined) return; // the candidate: no session at all
    const u = users[who];
    (request as unknown as { user: unknown }).user = {
      accountId: u.accountId,
      staffId: u.staffId,
      employeeNo: u.employeeNo,
      fullName: u.fullName,
      email: `x@ujian.invalid`,
      accountType: who === 'none' ? 'staff' : 'admin',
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
  await app.register(offerLetterRoutes);
  await app.register(checklistRoutes);
  await app.register(orgChartRoutes);
  await app.register(staffRoutes);
  await app.register(alertRoutes);
  await app.ready();

  type Reply = { status: number; body: Record<string, any>; raw: Buffer; type: string };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown): Promise<Reply> => {
    const response = await app.inject({
      method,
      url,
      headers: { ...(who === null ? {} : { 'x-as': who }), origin: 'http://localhost:5173' },
      ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }),
    });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body, raw: response.rawPayload, type: String(response.headers['content-type'] ?? '') };
  };

  // ------------------------------------------------------------------ templates
  section('  Templat surat tawaran');
  const badTemplate = await call('hr', 'POST', '/api/hr/offer-templates', { name: 'x', subject: 'Tawaran', body: 'Gaji {{gajiPokok}}' });
  check('ruang isian tidak dikenali ditolak', [badTemplate.status, String(badTemplate.body.error).includes('gajiPokok')], [400, true]);
  const tpl = await call('hr', 'POST', '/api/hr/offer-templates', {
    name: `Ujian templat ${stamp}`,
    subject: 'Tawaran {{position}}',
    body: 'Kepada {{candidateName}},\n\nGaji {{salary}} bermula {{startDate}}. Jawab sebelum {{expiresOn}}.',
  });
  check('templat dicipta', tpl.status, 200);
  created.templates.push(tpl.body.id);
  check('tanpa kebenaran templat: senarai ditolak', (await call('drafter', 'GET', '/api/hr/offer-templates')).status, 403);
  check('akaun staf biasa: templat ditolak', (await call('none', 'GET', '/api/hr/offer-templates')).status, 403);

  // ------------------------------------------------------------------ letters
  section('  Surat tawaran: cipta, ubah, kebenaran');
  const department = await prisma.department.findFirst({ select: { id: true, name: true } });
  const today = new Date();
  const iso = (days: number) => new Date(today.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const letterInput = {
    templateId: tpl.body.id,
    departmentId: department?.id ?? null,
    candidateName: `Calon Ujian ${stamp}`,
    candidateEmail: `calon-${stamp}@ujian.invalid`,
    position: 'Jururawat Terlatih',
    offeredSalary: 3250.5,
    startDate: iso(30),
    expiresOn: iso(10),
  };
  check('tarikh mula sebelum luput ditolak', (await call('hr', 'POST', '/api/hr/offer-letters', { ...letterInput, startDate: iso(5) })).status, 400);
  check('akaun staf biasa: cipta ditolak', (await call('none', 'POST', '/api/hr/offer-letters', letterInput)).status, 403);
  check('akaun lihat staf sahaja: senarai surat ditolak', (await call('viewer', 'GET', '/api/hr/offer-letters')).status, 403);
  const draft = await call('drafter', 'POST', '/api/hr/offer-letters', letterInput);
  check('penyedia draf boleh mencipta', [draft.status, /^ST-\d{6}-\d{3}$/.test(String(draft.body.letterNo))], [200, true]);
  const letterId = draft.body.id as number;
  created.letters.push(letterId);
  const detail = await call('hr', 'GET', `/api/hr/offer-letters/${letterId}`);
  check('isi surat diambil dari templat, ruang isian diisi', [detail.body.status, String(detail.body.rendered.body).includes('RM 3,250.50'), String(detail.body.rendered.subject)], ['draft', true, 'Tawaran Jururawat Terlatih']);
  check('hash token tidak pernah dipulangkan', 'tokenHash' in detail.body, false);
  check('penyedia draf TIDAK boleh menghantar (perlu kebenaran Hantar)', (await call('drafter', 'POST', `/api/hr/offer-letters/${letterId}/send`, { channel: 'manual' })).status, 403);

  const pdfReply = await call('hr', 'GET', `/api/hr/offer-letters/${letterId}/pdf`);
  check('PDF pentadbir: application/pdf dan bermula %PDF', [pdfReply.status, pdfReply.type, pdfReply.raw.subarray(0, 5).toString('latin1')], [200, 'application/pdf', '%PDF-']);
  check('PDF ditolak tanpa kebenaran', (await call('viewer', 'GET', `/api/hr/offer-letters/${letterId}/pdf`)).status, 403);

  section('  Hantar melalui emel (pelayan SMTP setempat, alamat .invalid)');
  const noProfile = await prisma.hrModuleSetting.upsert({
    where: { module_key: { module: 'applicants', key: 'emailProfileKey' } },
    create: { module: 'applicants', key: 'emailProfileKey', value: '' },
    update: { value: '' },
  });
  void noProfile;
  const refusedNoProfile = await call('hr', 'POST', `/api/hr/offer-letters/${letterId}/send`, { channel: 'email' });
  check('tiada profil emel: ditolak dengan jelas, surat kekal draf', [refusedNoProfile.status, (await prisma.offerLetter.findUnique({ where: { id: letterId } }))?.status], [409, 'draft']);
  check('tiada emel dihantar setakat ini', received.length, 0);

  await prisma.emailProfile.create({
    data: {
      key: profileKey,
      name: 'Ujian 3B setempat',
      fromName: 'Ujian',
      fromEmail: 'hr@ujian.invalid',
      provider: 'custom',
      host: '127.0.0.1',
      port: smtpPort,
      encryption: 'none',
      authenticate: false,
      timeoutSeconds: 5,
      maxRetries: 0,
    },
  });
  await prisma.hrModuleSetting.update({
    where: { module_key: { module: 'applicants', key: 'emailProfileKey' } },
    data: { value: profileKey },
  });
  const sent = await call('hr', 'POST', `/api/hr/offer-letters/${letterId}/send`, { channel: 'email' });
  check('dihantar melalui emel; pautan TIDAK dipulangkan kepada pentadbir', [sent.status, sent.body.channel, 'link' in sent.body], [200, 'email', false]);
  check('satu emel diterima oleh pelayan setempat, ke alamat calon .invalid', [received.length, received[0]?.to], [1, [`calon-${stamp}@ujian.invalid`]]);
  const mailed = received[0]?.raw.replace(/=\r?\n/g, '') ?? '';
  const mailedToken = /\/tawaran\/([A-Za-z0-9_-]{43})/.exec(mailed)?.[1] ?? '';
  check('emel membawa pautan bertoken', mailedToken.length, 43);
  const stored = await prisma.offerLetter.findUnique({ where: { id: letterId } });
  check('DB menyimpan cincangan token sahaja', [stored?.tokenHash === offer.hashAnswerToken(mailedToken), stored?.tokenHash === mailedToken], [true, false]);
  check('status dihantar, sentTo direkod', [stored?.status, stored?.sentTo], ['sent', `calon-${stamp}@ujian.invalid`]);
  check('surat dihantar tidak boleh diubah lagi', (await call('hr', 'PUT', `/api/hr/offer-letters/${letterId}`, letterInput)).status, 409);
  check('surat dihantar tidak boleh dipadam', (await call('hr', 'DELETE', `/api/hr/offer-letters/${letterId}`)).status, 409);

  section('  Pautan calon (tanpa sesi)');
  const view = await call(null, 'GET', `/api/tawaran/${mailedToken}`);
  check('calon boleh membuka tanpa log masuk', [view.status, view.body.state, view.body.candidateName], [200, 'open', letterInput.candidateName]);
  check('pautan awam tidak mendedahkan emel atau hash', ['candidateEmail' in view.body, 'tokenHash' in view.body], [false, false]);
  const fake = offer.newAnswerToken().token;
  check('token rekaan: 404', (await call(null, 'GET', `/api/tawaran/${fake}`)).status, 404);
  check('token tidak munasabah: 404', (await call(null, 'GET', '/api/tawaran/abc')).status, 404);
  const publicPdf = await call(null, 'GET', `/api/tawaran/${mailedToken}/pdf`);
  check('calon boleh muat turun PDF', [publicPdf.status, publicPdf.raw.subarray(0, 5).toString('latin1')], [200, '%PDF-']);

  // Resend: the mailed link must stop working.
  const manual = await call('hr', 'POST', `/api/hr/offer-letters/${letterId}/send`, { channel: 'manual' });
  const manualToken = /\/tawaran\/([A-Za-z0-9_-]{43})$/.exec(String(manual.body.link))?.[1] ?? '';
  check('hantar semula (salin pautan): pautan baharu dipulangkan sekali', [manual.status, manual.body.link?.startsWith('http://localhost:5173/tawaran/'), manualToken.length], [200, true, 43]);
  check('pautan lama (emel) tidak berfungsi lagi selepas dihantar semula', (await call(null, 'GET', `/api/tawaran/${mailedToken}`)).status, 404);
  check('jawapan dengan pautan lama ditolak', (await call(null, 'POST', `/api/tawaran/${mailedToken}/jawapan`, { answer: 'accept' })).status, 404);
  check('emel tidak dihantar untuk saluran salin pautan', received.length, 1);

  const accepted = await call(null, 'POST', `/api/tawaran/${manualToken}/jawapan`, { answer: 'accept', note: 'Terima kasih' });
  check('calon menerima tawaran', [accepted.status, accepted.body.state], [200, 'accepted']);
  const again = await call(null, 'POST', `/api/tawaran/${manualToken}/jawapan`, { answer: 'decline' });
  check('pautan sekali guna: jawapan kedua 410', [again.status, again.body.code], [410, 'offer_used']);
  const afterAnswer = await prisma.offerLetter.findUnique({ where: { id: letterId } });
  check('status kekal diterima, catatan disimpan', [afterAnswer?.status, afterAnswer?.responseNote], ['accepted', 'Terima kasih']);
  check('selepas dijawab, pautan menunjukkan jawapan', (await call(null, 'GET', `/api/tawaran/${manualToken}`)).body.state, 'accepted');
  check('surat dijawab tidak boleh dihantar semula', (await call('hr', 'POST', `/api/hr/offer-letters/${letterId}/send`, { channel: 'manual' })).status, 409);
  check('surat dijawab tidak boleh ditarik balik', (await call('hr', 'POST', `/api/hr/offer-letters/${letterId}/withdraw`, {})).status, 409);

  section('  Tamat tempoh dan tarik balik');
  const second = await call('hr', 'POST', '/api/hr/offer-letters', { ...letterInput, candidateEmail: null, candidateName: `Calon Kedua ${stamp}` });
  created.letters.push(second.body.id);
  check('emel tanpa alamat calon ditolak', (await call('hr', 'POST', `/api/hr/offer-letters/${second.body.id}/send`, { channel: 'email' })).status, 400);
  const secondLink = await call('hr', 'POST', `/api/hr/offer-letters/${second.body.id}/send`, { channel: 'manual' });
  const secondToken = /\/tawaran\/([A-Za-z0-9_-]{43})$/.exec(String(secondLink.body.link))?.[1] ?? '';
  // Lapse it by moving the date back in the database; the route reads the date on every call.
  await prisma.offerLetter.update({ where: { id: second.body.id }, data: { expiresOn: d(iso(-1)) } });
  const lapsed = await call(null, 'POST', `/api/tawaran/${secondToken}/jawapan`, { answer: 'accept' });
  check('pautan tamat tempoh: 410 offer_expired', [lapsed.status, lapsed.body.code], [410, 'offer_expired']);
  check('paparan pautan tamat tempoh tidak menunjukkan isi surat', [(await call(null, 'GET', `/api/tawaran/${secondToken}`)).body.state, 'body' in (await call(null, 'GET', `/api/tawaran/${secondToken}`)).body], ['expired', false]);
  const list = await call('hr', 'GET', '/api/hr/offer-letters?status=expired');
  check('senarai menandakan surat itu tamat tempoh', list.body.items.some((item: { id: number }) => item.id === second.body.id), true);
  await prisma.offerLetter.update({ where: { id: second.body.id }, data: { expiresOn: d(iso(10)) } });
  check('penyedia draf boleh tarik balik (kebenaran Ubah)', (await call('drafter', 'POST', `/api/hr/offer-letters/${second.body.id}/withdraw`, { reason: 'Jawatan dibekukan' })).status, 200);
  const withdrawn = await call(null, 'POST', `/api/tawaran/${secondToken}/jawapan`, { answer: 'accept' });
  check('pautan surat ditarik balik: 410 offer_withdrawn', [withdrawn.status, withdrawn.body.code], [410, 'offer_withdrawn']);
  check('PDF awam ditolak selepas ditarik balik', (await call(null, 'GET', `/api/tawaran/${secondToken}/pdf`)).status, 410);

  const third = await call('hr', 'POST', '/api/hr/offer-letters', { ...letterInput, candidateName: `Calon Ketiga ${stamp}` });
  created.letters.push(third.body.id);
  check('draf boleh diubah', (await call('hr', 'PUT', `/api/hr/offer-letters/${third.body.id}`, { ...letterInput, offeredSalary: 4000 })).status, 200);
  check('akaun tanpa kebenaran padam: ditolak', (await call('drafter', 'DELETE', `/api/hr/offer-letters/${third.body.id}`)).status, 403);
  check('draf boleh dipadam', (await call('hr', 'DELETE', `/api/hr/offer-letters/${third.body.id}`)).status, 200);
  check('jumlah emel sepanjang ujian: satu sahaja (hanya bila pentadbir tekan hantar emel)', received.length, 1);

  // ------------------------------------------------------------------ checklists
  section('  Senarai semak mula/berhenti kerja');
  const badAssignee = await call('hr', 'POST', '/api/checklist-templates', {
    name: 'x', kind: 'onboarding', items: [{ title: 'Kad akses', assigneeAccountId: users.viewer.accountId }],
  });
  check('tugasan kepada akaun yang tidak boleh membuka skrin ditolak', badAssignee.status, 400);
  const ct = await call('hr', 'POST', '/api/checklist-templates', {
    name: `Ujian berhenti ${stamp}`,
    kind: 'offboarding',
    items: [
      { title: 'Pulangkan kad akses', assigneeAccountId: users.helper.accountId, dueOffsetDays: 0 },
      { title: 'Temu duga keluar', assigneeAccountId: users.hr.accountId, dueOffsetDays: -3 },
    ],
  });
  check('templat senarai semak dicipta', ct.status, 200);
  created.checklistTemplates.push(ct.body.id);
  check('akaun lihat sahaja: cipta templat ditolak', (await call('helper', 'POST', '/api/checklist-templates', { name: 'y', kind: 'onboarding', items: [{ title: 'a' }] })).status, 403);

  const target = users.viewer.staffId;
  check('akaun lihat sahaja: mula senarai ditolak', (await call('helper', 'POST', '/api/checklists', { staffId: target, templateId: ct.body.id, referenceDate: '2027-03-05' })).status, 403);
  const started = await call('hr', 'POST', '/api/checklists', { staffId: target, templateId: ct.body.id, referenceDate: '2027-03-05' });
  check('senarai semak dimulakan', started.status, 200);
  created.checklists.push(started.body.id);
  check('senarai kedua jenis sama yang masih dibuka ditolak', (await call('hr', 'POST', '/api/checklists', { staffId: target, templateId: ct.body.id, referenceDate: '2027-03-05' })).status, 409);
  const cl = await call('hr', 'GET', `/api/checklists/${started.body.id}`);
  const dueDates = cl.body.tasks.map((task: { dueOn: string }) => task.dueOn.slice(0, 10));
  check('tarikh akhir dikira dari hari terakhir (0 dan -3)', dueDates, ['2027-03-05', '2027-03-02']);
  const [cardTask, exitTask] = cl.body.tasks as Array<{ id: number }>;

  check('akaun staf biasa: senarai semak ditolak', (await call('none', 'GET', '/api/checklists')).status, 403);
  check('orang bertanggungjawab boleh menanda tugasannya (Lihat sahaja)', (await call('helper', 'PATCH', `/api/checklists/tasks/${cardTask!.id}`, { status: 'done' })).status, 200);
  check('tetapi TIDAK boleh menanda tugasan orang lain', (await call('helper', 'PATCH', `/api/checklists/tasks/${exitTask!.id}`, { status: 'done' })).status, 403);
  check('dan TIDAK boleh menukar orang bertanggungjawab', (await call('helper', 'PATCH', `/api/checklists/tasks/${cardTask!.id}`, { assigneeAccountId: users.hr.accountId })).status, 403);
  const mine = await call('helper', 'GET', '/api/checklists?mine=1');
  check('"tugasan saya" kosong selepas tugasan sendiri selesai', mine.body.items.length, 0);
  const helperAlerts = await call('hr', 'GET', '/api/alerts');
  check('amaran loceng untuk tugasan yang menunggu', helperAlerts.body.alerts.some((alert: { id: string }) => alert.id === 'checklist.mine'), true);

  const finish = await call('hr', 'PATCH', `/api/checklists/tasks/${exitTask!.id}`, { status: 'skipped' });
  check('semua tugasan selesai/langkau: senarai selesai', finish.body.checklistStatus, 'completed');
  const stillActive = await prisma.staff.findUnique({ where: { id: target }, select: { active: true } });
  check('senarai berhenti kerja selesai TIDAK menyahaktifkan staf', stillActive?.active, true);
  check('senarai yang ada tugasan ditanda tidak boleh dipadam', (await call('hr', 'DELETE', `/api/checklists/${started.body.id}`)).status, 409);
  check('boleh dibatalkan; rekod kekal', [(await call('hr', 'POST', `/api/checklists/${started.body.id}/cancel`)).status, (await prisma.staffChecklist.findUnique({ where: { id: started.body.id } }))?.status], [200, 'cancelled']);
  check('tugasan dalam senarai dibatalkan tidak boleh diubah', (await call('hr', 'PATCH', `/api/checklists/tasks/${cardTask!.id}`, { status: 'pending' })).status, 409);
  const staffStillThere = await prisma.staff.findUnique({ where: { id: target }, select: { id: true } });
  check('tiada data staf dibuang', staffStillThere?.id, target);

  // ------------------------------------------------------------------ org chart
  section('  Carta organisasi');
  const [top, mid, low] = [users.hr.staffId, users.drafter.staffId, users.helper.staffId];
  check('akaun lihat sahaja: tukar ketua ditolak', (await call('viewer', 'PUT', `/api/staff/${mid}/reports-to`, { reportsToId: top })).status, 403);
  check('akaun staf biasa: carta ditolak', (await call('none', 'GET', '/api/staff/org-chart')).status, 403);
  check('B melapor kepada A', (await call('hr', 'PUT', `/api/staff/${mid}/reports-to`, { reportsToId: top })).status, 200);
  check('C melapor kepada B', (await call('hr', 'PUT', `/api/staff/${low}/reports-to`, { reportsToId: mid })).status, 200);
  const selfLoop = await call('hr', 'PUT', `/api/staff/${top}/reports-to`, { reportsToId: top });
  check('melapor kepada diri sendiri ditolak', selfLoop.status, 409);
  const cycle = await call('hr', 'PUT', `/api/staff/${top}/reports-to`, { reportsToId: low });
  check('kitaran melalui rantaian (A → C) ditolak', cycle.status, 409);
  const viaPatch = await call('hr', 'PATCH', `/api/staff/${top}`, { reportsToId: mid });
  check('kitaran juga ditolak melalui borang staf (PATCH)', viaPatch.status, 409);
  check('rekod A tidak berubah selepas ditolak', (await prisma.staff.findUnique({ where: { id: top }, select: { reportsToId: true } }))?.reportsToId, null);
  const chart = await call('viewer', 'GET', '/api/staff/org-chart');
  const ours = chart.body.nodes.filter((node: { id: number }) => [top, mid, low].includes(node.id));
  check('carta mengandungi rantaian A → B → C', ours.map((node: { id: number; reportsToId: number | null }) => [node.id === top ? 'A' : node.id === mid ? 'B' : 'C', node.reportsToId === null ? null : node.reportsToId === top ? 'A' : 'B']).sort(), [['A', null], ['B', 'A'], ['C', 'B']]);
  check('carta memberi bilangan staf yang belum dalam carta', typeof chart.body.unlinked, 'number');
  const detailB = await call('viewer', 'GET', `/api/staff/${mid}`);
  check('butiran staf menunjukkan ketua', detailB.body.reportsTo?.id, top);
  const inactiveManager = await prisma.staff.create({ data: { employeeNo: `B3-off-${stamp}`, fullName: 'Ujian 3B tidak aktif', active: false } });
  created.staff.push(inactiveManager.id);
  check('ketua tidak aktif ditolak', (await call('hr', 'PUT', `/api/staff/${low}/reports-to`, { reportsToId: inactiveManager.id })).status, 400);
  check('kosongkan ketua dibenarkan', (await call('hr', 'PUT', `/api/staff/${low}/reports-to`, { reportsToId: null })).status, 200);

  await app.close();
} finally {
  // Restore the mail profile setting first: it is the one shared value this script touches.
  if (priorSetting === null) {
    await prisma.hrModuleSetting.deleteMany({ where: { module: 'applicants', key: 'emailProfileKey' } });
  } else {
    await prisma.hrModuleSetting.update({
      where: { module_key: { module: 'applicants', key: 'emailProfileKey' } },
      data: { value: priorSetting.value },
    });
  }
  await prisma.emailProfile.deleteMany({ where: { key: profileKey } });
  await prisma.staffChecklist.deleteMany({ where: { id: { in: created.checklists } } });
  await prisma.checklistTemplate.deleteMany({ where: { id: { in: created.checklistTemplates } } });
  await prisma.offerLetter.deleteMany({ where: { id: { in: created.letters } } });
  await prisma.offerLetterTemplate.deleteMany({ where: { id: { in: created.templates } } });
  await prisma.staff.updateMany({ where: { id: { in: created.staff } }, data: { reportsToId: null } });
  await prisma.userAccount.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  const restored = await prisma.hrModuleSetting.findUnique({
    where: { module_key: { module: 'applicants', key: 'emailProfileKey' } },
  });
  check('tetapan profil emel Ambil Pekerja dipulihkan', restored?.value ?? null, priorSetting?.value ?? null);
  relay.close();
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
