/**
 * What the 5 Jan 2027 demo rehearsal found on the English and Malay screens, checked.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-raptai-5jan.mts
 *
 * Each block is one finding:
 *   - payslip lines stored in Malay read back in the reader's language, and a Malay slip is unchanged;
 *   - no label starts or ends with a space (the seed trims every stored translation, so "signed.Awaiting");
 *   - the five labels whose English changed after installations had stored it carry new keys, so an
 *     add-only translation step brings the new English;
 *   - date and time formatters write in the reader's language ("09:30 PG" on an English screen);
 *   - a claim says whether its category needs a receipt, so the approver's warning follows the rule;
 *   - the Late & Absence Reasons list opens at the oldest pending reason, as the menu badge counts;
 *   - the screens the rehearsal saw wrong are wired to the fixed pieces.
 *
 * Writes to the dev database only rows it creates (a role, staff, account, session, claim type, claim
 * and reason), and removes them at the end.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';

import { LABELS, readPayslipLine, type LabelKey } from '@attendance/shared';

import { buildApp } from '../apps/server/src/app.js';
import { hashSessionToken, newSessionToken } from '../apps/server/src/crypto.js';
import { db, disconnectDb } from '../apps/server/src/db.js';
import { allowanceLabel } from '../apps/server/src/hr/ot-rules/allowances.js';
import { dateOnlyFromKey, dateOnlyKey, zonedDateOnly } from '../apps/server/src/time.js';
import { loadEnv } from '../apps/server/src/env.js';
import * as EN_SETS from './translations/en.js';

let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}

const english: Record<string, string> = Object.assign({}, ...Object.values(EN_SETS));
const format = (text: string, vars: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? vars[name]! : whole));
const source = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// ------------------------------------------------------------------ payslip lines
console.log('\nBaris slip gaji');
const MALAY = /\b(Gaji asas|pekerja|hari|jam|lebih masa|Potongan|tidak hadir|minit lewat|Tuntutan|Perbelanjaan|tengah malam|ikut peraturan)\b/;
const stored = [
  'Gaji asas',
  'Kerja lebih masa diluluskan (3.50 jam)',
  'Kerja lebih masa diluluskan (4.00 jam ikut peraturan; 3.50 jam diluluskan)',
  'Kerja lebih masa selepas tengah malam (1.00 jam)',
  'Kerja lebih masa selepas tengah malam (1.00 jam, 2×)',
  'KWSP (pekerja)',
  'PERKESO (pekerja)',
  'SIP (pekerja)',
  'LINDUNG 24 Jam (pekerja)',
  'Potongan kehadiran (2 hari tidak hadir, 35 minit lewat)',
  'Potongan kehadiran (2 hari tidak hadir)',
  'Potongan kehadiran (35 minit lewat)',
  'Potongan cuti tanpa gaji (3 hari: RM3400.00 ÷ 26 × 3)',
  'Tuntutan TT-202612-007: Perbatuan',
  'Perbelanjaan PB-202612-003: Peralatan Klinikal',
  allowanceLabel({ name: 'Elaun Syif Malam', kind: 'shift', amount: 20 }, 8),
];
for (const text of stored) {
  const label = readPayslipLine(text);
  if (label === null) {
    check(`dibaca: ${text}`, null, 'label');
    continue;
  }
  const ms = format(LABELS[label.key], label.vars);
  const en = format(english[label.key] ?? '', label.vars);
  check(`BM sama seperti disimpan: ${text}`, ms, text);
  // The allowance's own name is HR's wording and stays Malay; only the system words must go.
  const englishWords = label.key === 'pay.slipText.allowanceDays' ? en.replace(label.vars.name ?? '', '') : en;
  check(`EN tanpa perkataan Melayu: ${en}`, MALAY.test(englishWords) || en === '', false);
}
check('Elaun Syif Malam (8 hari × RM20.00) dalam EN', (() => {
  const label = readPayslipLine('Elaun Syif Malam (8 hari × RM20.00)');
  return label === null ? null : format(english[label.key] ?? '', label.vars);
})(), 'Elaun Syif Malam (8 days × RM20.00)');
check('elaun bulanan HR (Elaun Rumah) tidak disentuh', readPayslipLine('Elaun Rumah'), null);
check('nombor pinjaman tidak disentuh', readPayslipLine('PJ-2026-004'), null);

// Every system line already stored in this database reads back.
const prisma = db();
const systemLines = await prisma.payslipLine.findMany({
  where: { source: { in: ['basic', 'overtime', 'epf', 'socso', 'eis', 'lindung', 'unpaidLeave', 'claim', 'expense'] } },
  distinct: ['label'],
  select: { label: true, source: true },
  take: 2000,
});
const unread = systemLines.filter((line) => readPayslipLine(line.label) === null);
check(`baris sistem dalam DB dev dibaca semula (${String(systemLines.length)} label berlainan)`, unread.map((line) => `${line.source}: ${line.label}`), []);

// ------------------------------------------------------------------ labels with edge spaces
console.log('\nLabel bermula atau berakhir dengan ruang');
const edged = (dictionary: Record<string, string>): string[] =>
  Object.entries(dictionary).filter(([, text]) => typeof text === 'string' && text !== text.trim()).map(([key]) => key);
check('tiada label Melayu bermula/berakhir dengan ruang', edged(LABELS as Record<string, string>), []);
check('tiada label Inggeris bermula/berakhir dengan ruang', edged(english), []);
const hrApi = source('apps/web/src/lib/hr-api.ts');
check('notis aras menambah ruangnya sendiri', /` \$\{t\('hr\.decision\.signed\.awaiting'/.test(hrApi), true);
const signed = `${english['hr.decision.signed'] ?? ''}`.replace('{awaiting}', ` ${english['hr.decision.signed.awaiting'] ?? ''}`.trimEnd());
check('ayat aras Inggeris ada ruang selepas titik', /signed\. Awaiting/.test(signed), true);

// ------------------------------------------------------------------ renamed stale keys
console.log('\nKunci baharu bagi teks Inggeris yang berubah');
const renamed: Array<[string, LabelKey]> = [
  ['import.step1.subtitle', 'import.step1.columns'],
  ['overtime.note.notPaid', 'overtime.note.paidByPayroll'],
  ['claim.note.notPaid', 'claim.note.paidByPayroll'],
  ['pay.settings.caveat.socsoBands', 'pay.settings.caveat.socsoBandsOff'],
  ['users.apps.note', 'users.apps.clientNote'],
];
for (const [old, fresh] of renamed) {
  check(`${old} tiada lagi dalam registry`, old in LABELS, false);
  check(`${fresh} ada BM dan EN`, [fresh in LABELS, (english[fresh] ?? '').length > 0], [true, true]);
}
check('nota OT Inggeris bukan teks lama', (english['overtime.note.paidByPayroll'] ?? '').includes('Nothing in this system pays'), false);
check('nota tuntutan Inggeris bukan teks lama', (english['claim.note.paidByPayroll'] ?? '').includes('Nothing in this system pays'), false);

// ------------------------------------------------------------------ date formatters
console.log('\nFormat tarikh dan masa');
const ops = await import('../apps/web/src/lib/operations-api.ts');
const when = '2026-12-28T01:30:00.000Z';
ops.setClockFormat('12');
ops.setDateLocale('en-MY');
const englishTimes = [ops.formatTime(when), ops.formatShortTime(when), ops.formatDateTime(when), ops.formatDate(when)];
check(`EN 12 jam tanpa PG/PTG: ${englishTimes.join(' | ')}`, englishTimes.some((text) => /\b(PG|PTG)\b/.test(text)), false);
ops.setDateLocale('ms-MY');
check('BM 12 jam masih PG/PTG', /\b(PG|PTG)\b/.test(ops.formatShortTime(when)), true);
ops.setClockFormat('24');
const offenders: string[] = [];
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = `${dir}/${name}`;
    return statSync(path).isDirectory() ? walk(path) : /\.tsx?$/.test(name) ? [path] : [];
  });
for (const path of walk('apps/web/src')) {
  const text = readFileSync(path, 'utf8');
  if (/toLocale(?:Date|Time)String\('ms-MY'/.test(text) || /toLocaleString\('ms-MY',\s*\{[^}]*\b(?:day|month|hour|dateStyle|timeStyle)\b/.test(text)) offenders.push(path);
}
check("tiada tarikh/masa dengan 'ms-MY' tetap dalam apps/web/src", offenders, []);
check('penyedia terjemahan menetapkan bahasa tarikh', /setDateLocale\(intlLocale\(loaded\.locale\)\)/.test(source('apps/web/src/lib/translation.tsx')), true);

// ------------------------------------------------------------------ screens wired to the fixes
console.log('\nSkrin');
check('slip staf membaca baris melalui PayslipLineText', (source('apps/web/src/pages/self/MyPayslipsPage.tsx').match(/<PayslipLineText /g) ?? []).length, 3);
check('slip HR membaca baris melalui PayslipLineText', (source('apps/web/src/pages/PayrollPeriodsPage.tsx').match(/<PayslipLineText /g) ?? []).length, 3);
check('baki cuti staf menolak permohonan ini', /String\(quote\.remaining - quote\.days\)/.test(source('apps/web/src/pages/self/MyRequestsPage.tsx')), true);
check('kelulusan cuti aras 1 memakai notis aras', /approve && !outcome\.finalized/.test(source('apps/web/src/pages/LeaveRequestsPage.tsx')), true);
check('amaran resit mengikut kategori', /target\.requiresReceipt && target\.receiptsMissing > 0/.test(source('apps/web/src/pages/ClaimsPage.tsx')), true);
check('X dialog proses gaji menyegar senarai', /onClose=\{result === null \? onClose : \(\) => void onDone\(processed\(result\)\)\}/.test(source('apps/web/src/pages/PayrollPeriodsPage.tsx')), true);
check('tiada "{hours} hours" mengelilingi tempoh OT', /overtime\.hours\.value/.test(source('apps/web/src/pages/OvertimePage.tsx')), false);

// ------------------------------------------------------------------ HTTP: claim receipt rule, reason range
console.log('\nHTTP');
const stamp = Date.now();
const app = await buildApp();
const created = { roles: [] as number[], staff: [] as number[], accounts: [] as number[], types: [] as number[], claims: [] as number[], reasons: [] as number[] };
try {
  const role = await prisma.role.create({
    data: {
      name: `ujian-raptai-${String(stamp)}`,
      permissions: { 'hr.claims': ['view', 'approve'], 'attendance.justifications': ['view'] },
    },
  });
  created.roles.push(role.id);
  const staff = await prisma.staff.create({ data: { employeeNo: `UJIANRAPTAI-${String(stamp)}`, fullName: 'Ujian Raptai' } });
  created.staff.push(staff.id);
  const account = await prisma.userAccount.create({
    data: { staffId: staff.id, accountType: 'admin', status: 'active', email: `ujian-raptai-${String(stamp)}@contoh.local`, roleId: role.id },
  });
  created.accounts.push(account.id);
  const token = newSessionToken();
  await prisma.session.create({ data: { tokenHash: hashSessionToken(token), accountId: account.id, expiresAt: new Date(Date.now() + 3_600_000) } });
  const cookie = `attendance_session=${token}`;

  const today = dateOnlyKey(zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE));
  for (const requiresReceipt of [false, true]) {
    const type = await prisma.claimType.create({
      data: { code: `UR${String(stamp).slice(-6)}${requiresReceipt ? 'Y' : 'N'}`, name: `Ujian raptai ${requiresReceipt ? 'resit' : 'tanpa resit'}`, requiresReceipt },
    });
    created.types.push(type.id);
    const claim = await prisma.claimRequest.create({
      data: {
        requestNo: `UR-${String(stamp).slice(-8)}-${requiresReceipt ? 'Y' : 'N'}`,
        staffId: staff.id,
        claimTypeId: type.id,
        incurredOn: dateOnlyFromKey(today),
        amount: 22.8,
        description: 'Ujian raptai',
        items: { create: [{ incurredOn: dateOnlyFromKey(today), description: 'Baris tanpa resit', amount: 22.8 }] },
      },
    });
    created.claims.push(claim.id);
    const response = await app.inject({ method: 'GET', url: `/api/claim-requests/${String(claim.id)}`, headers: { cookie } });
    const body = response.json() as { requiresReceipt?: boolean; receiptsMissing?: number };
    check(`tuntutan kategori ${requiresReceipt ? 'perlu' : 'tidak perlu'} resit: requiresReceipt=${String(requiresReceipt)}`, [response.statusCode, body.requiresReceipt, body.receiptsMissing], [200, requiresReceipt, 1]);
  }

  // A pending reason dated before this month: the default range must reach it.
  const monthStart = dateOnlyFromKey(`${today.slice(0, 7)}-01`);
  const lastMonth = dateOnlyKey(new Date(monthStart.getTime() - 3 * 86_400_000));
  const reason = await prisma.attendanceJustification.create({
    data: { staffId: staff.id, workDate: dateOnlyFromKey(lastMonth), statusKind: 'late', reason: 'Ujian raptai: kenderaan rosak di jalan', status: 'pending' },
  });
  created.reasons.push(reason.id);
  const listed = await app.inject({ method: 'GET', url: '/api/justifications?pageSize=200', headers: { cookie } });
  const page = listed.json() as { from?: string; items?: Array<{ id: number }>; rows?: Array<{ id: number }> };
  const ids = (page.items ?? page.rows ?? []).map((row) => row.id);
  check(`julat lalai bermula pada atau sebelum ${lastMonth}`, [listed.statusCode, (page.from ?? '9999') <= lastMonth], [200, true]);
  check('sebab menunggu bulan lepas tersenarai', ids.includes(reason.id), true);
  const explicit = await app.inject({ method: 'GET', url: `/api/justifications?dari=${today.slice(0, 7)}-01&pageSize=200`, headers: { cookie } });
  check('julat yang dipilih pengguna tidak diubah', (explicit.json() as { from?: string }).from, `${today.slice(0, 7)}-01`);
} finally {
  await app.close();
  await prisma.attendanceJustification.deleteMany({ where: { id: { in: created.reasons } } });
  await prisma.claimItem.deleteMany({ where: { claimRequestId: { in: created.claims } } });
  await prisma.claimRequest.deleteMany({ where: { id: { in: created.claims } } });
  await prisma.claimType.deleteMany({ where: { id: { in: created.types } } });
  await prisma.session.deleteMany({ where: { accountId: { in: created.accounts } } });
  await prisma.userAccount.deleteMany({ where: { id: { in: created.accounts } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
