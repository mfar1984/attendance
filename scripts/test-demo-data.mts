/**
 * Verifies that nothing about demo data leaves the system (migration 020, `demo-recipients.ts`):
 *
 *   - reserved addresses (.example, .invalid, example.com …) are dropped from every email;
 *   - an event about a staff member or applicant listed in `demo_data_rows`, by staff id or by
 *     mobile number, reaches no channel at all, not even the webhook;
 *   - the same event about anybody else still does;
 *   - the exception summary leaves demo staff out of its count.
 *
 * Runs against the local database with a webhook receiver on 127.0.0.1. It creates two test
 * staff, one applicant, one webhook and one exception, lists two of them as demo data, and
 * removes all of it, the watch cursor included. It refuses to run while an SMS or Telegram
 * channel is switched on, because the events it raises would reach real people.
 */
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { encryptSecret } = await import('../apps/server/src/crypto.js');
const { generateWebhookSecret, settleWebhooks } = await import('../apps/server/src/api/webhooks.js');
const { notify, settleNotifications } = await import('../apps/server/src/notify/dispatch.js');
const { announceNewExceptions } = await import('../apps/server/src/notify/watch.js');
const { deliverableRecipients, isDemoEvent, isReservedEmail, demoStaffIds } = await import('../apps/server/src/notify/demo-recipients.js');

let failures = 0;
function check(description: string, pass: boolean, detail = ''): void {
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}${pass || detail === '' ? '' : ` — ${detail}`}`);
  if (!pass) failures += 1;
}

console.log('Alamat simpanan');
check('nama@hospital.example ialah alamat simpanan', isReservedEmail('nama@hospital.example'));
check('NAMA@X.INVALID (huruf besar) ialah alamat simpanan', isReservedEmail('NAMA@X.INVALID'));
check('a@example.com ialah alamat simpanan', isReservedEmail('a@example.com'));
check('a@sub.example.org ialah alamat simpanan', isReservedEmail('a@sub.example.org'));
check('a@x.test dan a@x.localhost ialah alamat simpanan', isReservedEmail('a@x.test') && isReservedEmail('a@x.localhost'));
check('a@hospital.gov.my bukan alamat simpanan', !isReservedEmail('a@hospital.gov.my'));
check('a@myexample.com bukan alamat simpanan (bukan domain example.com)', !isReservedEmail('a@myexample.com'));
check('senarai bercampur: hanya alamat sebenar tinggal', deliverableRecipients('a@x.example, b@hospital.gov.my;c@y.invalid') === 'b@hospital.gov.my');
check('senarai semua simpanan: tiada penerima (null)', deliverableRecipients('a@x.example, c@y.invalid') === null);

const prisma = db();
const [sms, telegram] = await Promise.all([
  prisma.smsConfig.findUnique({ where: { id: 1 } }),
  prisma.telegramConfig.findUnique({ where: { id: 1 } }),
]);
if (sms?.enabled === true || telegram?.enabled === true) {
  console.error('An SMS or Telegram channel is enabled here. Not running: this test raises events.');
  await disconnectDb();
  process.exit(2);
}

const received: string[] = [];
const server = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    received.push(Buffer.concat(chunks).toString('utf8'));
    response.writeHead(200).end('ok');
  });
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const port = typeof address === 'object' && address !== null ? address.port : 0;

const tag = randomBytes(3).toString('hex');
const TRIGGER = 'leave.approved';
const CURSOR = 'notify.exceptionCursor';
const cursorBefore = await prisma.setting.findUnique({ where: { key: CURSOR } });

// What a run that crashed before its own cleanup left behind.
{
  const staleStaff = await prisma.staff.findMany({ where: { employeeNo: { startsWith: 'UJDEMO-' } }, select: { id: true } });
  const staleApplicants = await prisma.jobApplicant.findMany({ where: { applicantNo: { startsWith: 'UJD-' } }, select: { id: true } });
  await prisma.demoDataRow.deleteMany({
    where: {
      OR: [
        { tableName: 'staff', rowId: { in: staleStaff.map((row) => row.id) } },
        { tableName: 'job_applicants', rowId: { in: staleApplicants.map((row) => row.id) } },
      ],
    },
  });
  await prisma.attendanceException.deleteMany({ where: { staffId: { in: staleStaff.map((row) => row.id) } } });
  await prisma.jobApplicant.deleteMany({ where: { id: { in: staleApplicants.map((row) => row.id) } } });
  await prisma.jobPosting.deleteMany({ where: { code: { startsWith: 'UJD-' } } });
  await prisma.staff.deleteMany({ where: { id: { in: staleStaff.map((row) => row.id) } } });
  const staleHooks = await prisma.webhook.findMany({ where: { name: { startsWith: 'ujian-demo-' } }, select: { id: true } });
  await prisma.webhookDelivery.deleteMany({ where: { webhookId: { in: staleHooks.map((row) => row.id) } } });
  await prisma.webhook.deleteMany({ where: { id: { in: staleHooks.map((row) => row.id) } } });
}

const hook = await prisma.webhook.create({
  data: {
    name: `ujian-demo-${tag}`,
    url: `http://127.0.0.1:${String(port)}/hook`,
    secretEncrypted: encryptSecret(generateWebhookSecret()),
    events: [TRIGGER, 'attendance.exception'],
  },
});
const phone = (n: number): string => `0199${String(n).padStart(3, '0')}${String(Number.parseInt(tag, 16) % 10000).padStart(4, '0')}`;
const demoStaff = await prisma.staff.create({
  data: { employeeNo: `UJDEMO-${tag}-A`, fullName: `Ujian Demo ${tag}`, phone: phone(1), email: `demo.${tag}@hospital.example` },
});
const realStaff = await prisma.staff.create({
  data: { employeeNo: `UJDEMO-${tag}-B`, fullName: `Ujian Bukan Demo ${tag}`, phone: phone(2), email: `bukan.${tag}@hospital.example` },
});
const posting = await prisma.jobPosting.create({ data: { code: `UJD-${tag}`, title: `Ujian ${tag}`, openedOn: new Date() } });
const applicant = await prisma.jobApplicant.create({
  data: { applicantNo: `UJD-${tag}`, postingId: posting.id, fullName: `Pemohon Ujian ${tag}`, phone: phone(3), email: `p.${tag}@x.invalid` },
});
const registry = await Promise.all([
  prisma.demoDataRow.create({ data: { tableName: 'staff', rowId: demoStaff.id } }),
  prisma.demoDataRow.create({ data: { tableName: 'job_applicants', rowId: applicant.id } }),
]);
const exceptionIds: number[] = [];

async function deliveredAfter(event: Parameters<typeof notify>[0]): Promise<number> {
  const start = received.length;
  notify(event);
  await settleNotifications(10_000);
  await settleWebhooks(10_000);
  return received.length - start;
}

try {
  console.log('Pengenalan acara demo');
  check('staf tersenarai ialah demo', await isDemoEvent({ recipientStaffId: demoStaff.id }));
  check('staf lain bukan demo', !(await isDemoEvent({ recipientStaffId: realStaff.id })));
  check('telefon staf demo ialah demo', await isDemoEvent({ mobile: demoStaff.phone }));
  check('telefon pemohon demo ialah demo', await isDemoEvent({ mobile: applicant.phone }));
  check('telefon staf lain bukan demo', !(await isDemoEvent({ mobile: realStaff.phone })));
  check('acara tanpa orang (contoh terminal luar talian) bukan demo', !(await isDemoEvent({})));
  check('senarai staf demo mengandungi staf tersenarai sahaja', (await demoStaffIds()).includes(demoStaff.id) && !(await demoStaffIds()).includes(realStaff.id));

  console.log('Penghantaran');
  const summary = `Ujian ${tag}`;
  check('acara tentang staf demo (id): webhook tidak menerima apa-apa', (await deliveredAfter({ trigger: TRIGGER, summary, recipientStaffId: demoStaff.id, mobile: demoStaff.phone })) === 0);
  check('acara tentang staf demo (telefon sahaja): webhook tidak menerima apa-apa', (await deliveredAfter({ trigger: TRIGGER, summary, mobile: demoStaff.phone })) === 0);
  check('acara tentang pemohon demo: webhook tidak menerima apa-apa', (await deliveredAfter({ trigger: TRIGGER, summary, mobile: applicant.phone })) === 0);
  check('acara yang sama tentang staf lain: webhook menerima satu', (await deliveredAfter({ trigger: TRIGGER, summary, recipientStaffId: realStaff.id, mobile: realStaff.phone })) === 1);

  console.log('Ringkasan pengecualian');
  await prisma.setting.deleteMany({ where: { key: CURSOR } });
  await announceNewExceptions(); // first pass only sets the cursor
  const today = new Date(Date.UTC(2026, 11, 31));
  const demoException = await prisma.attendanceException.create({
    data: { staffId: demoStaff.id, workDate: today, kind: 'absent', occurredAt: new Date(), detail: `ujian ${tag}` },
  });
  exceptionIds.push(demoException.id);
  let start = received.length;
  await announceNewExceptions();
  await settleNotifications(10_000);
  await settleWebhooks(10_000);
  check('pengecualian staf demo sahaja: tiada ringkasan dihantar', received.length === start);
  const realException = await prisma.attendanceException.create({
    data: { staffId: realStaff.id, workDate: today, kind: 'absent', occurredAt: new Date(), detail: `ujian ${tag}` },
  });
  exceptionIds.push(realException.id);
  start = received.length;
  await announceNewExceptions();
  await settleNotifications(10_000);
  await settleWebhooks(10_000);
  const body = received.slice(start).join('');
  check('pengecualian staf lain: ringkasan dihantar', received.length - start === 1);
  check('ringkasan mengira staf lain sahaja (1, bukan 2)', /"total":1\b/.test(body), body.slice(0, 200));
} finally {
  await prisma.attendanceException.deleteMany({ where: { id: { in: exceptionIds } } });
  await prisma.webhookDelivery.deleteMany({ where: { webhookId: hook.id } });
  await prisma.webhook.delete({ where: { id: hook.id } });
  await prisma.demoDataRow.deleteMany({ where: { id: { in: registry.map((row) => row.id) } } });
  await prisma.jobApplicant.delete({ where: { id: applicant.id } });
  await prisma.jobPosting.delete({ where: { id: posting.id } });
  await prisma.staff.deleteMany({ where: { id: { in: [demoStaff.id, realStaff.id] } } });
  await prisma.setting.deleteMany({ where: { key: CURSOR } });
  if (cursorBefore) await prisma.setting.create({ data: { key: CURSOR, value: cursorBefore.value ?? 0 } });
  server.close();
  await disconnectDb();
}

console.log('\nTarikh hari bekerja (tempahan bilik dan latihan demo)');
{
  const { weekday } = await import('./demo/penjana.mts');
  const { dateOnlyFromKey, dateOnlyKey } = await import('../apps/server/src/time.js');
  const tue = dateOnlyFromKey('2027-01-05');
  const at = (offset: number): string => dateOnlyKey(weekday(tue, offset));
  check('hari bekerja kekal', at(1) === '2027-01-06', at(1));
  check('Sabtu ke hadapan menjadi Isnin', at(4) === '2027-01-11', at(4));
  check('Ahad ke hadapan menjadi Isnin', at(5) === '2027-01-11', at(5));
  check('Ahad lalu menjadi Jumaat (kekal lalu)', at(-2) === '2027-01-01', at(-2));
  check('Sabtu lalu menjadi Jumaat', at(-3) === '2027-01-01', at(-3));
}

console.log('\nResit perbelanjaan demo (fail dan nama)');
{
  const { isDemoReceiptPath, receiptFileName, receiptPdf } = await import('./demo/penjana.mts');
  const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
  const name = receiptFileName(39, 1798682302297);
  check('nama mengikut nama muat naik sebenar', name === 'expense-39-1798682302297.pdf', name);
  const pdf = receiptPdf({ payee: 'Syarikat Alat Tulis Rejang', date: dateOnlyFromKey('2026-12-22'), staff: 'Rosita', text: 'Fail dan kertas', amount: 96.4, serial: 4137 });
  const text = pdf.toString('latin1');
  check('PDF sah (pengepala %PDF-)', text.startsWith('%PDF-'), text.slice(0, 8));
  check('resit memaparkan penerima, tarikh dan jumlah', text.includes('Syarikat Alat Tulis Rejang') && text.includes('22/12/2026') && text.includes('RM 96.40'), '');
  check('kurang daripada had muat naik 4 MB', pdf.length < 4 * 1024 * 1024, String(pdf.length));
  check('buang memadam resit demo di folder receipts', isDemoReceiptPath('/srv/storage/receipts/expense-39-1798682302297.pdf'), '');
  check('Windows: laluan dengan garis condong terbalik', isDemoReceiptPath('F:\\app\\storage\\receipts\\expense-1-2.pdf') === (process.platform === 'win32'), '');
  for (const other of [
    '/srv/storage/receipts/claim-39-1.pdf',
    '/srv/storage/leave/expense-39-1.pdf',
    '/srv/storage/receipts/expense-39-1.pdf.bak',
    '/srv/storage/receipts/../.env',
    '/etc/passwd',
    '',
  ]) {
    check(`buang tidak menyentuh ${other || '(kosong)'}`, !isDemoReceiptPath(other), '');
  }
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
