/**
 * The official contribution band tables (SOCSO, EIS, LINDUNG 24 Jam) and the category by age.
 *
 * What is checked:
 *   - migration 011 only adds: a new table, INSERT IGNORE of its 260 rows, two guarded columns;
 *   - every table has 65 continuous bands from RM0 to "melebihi RM6,000", with the dates in force;
 *   - EVERY band boundary: a wage exactly on `wageTo` is in that row, one sen more is in the next,
 *     one sen over `wageFrom` is in the row; RM0 is in none;
 *   - rows read from the official documents, spot by spot, and the whole EIS table against the
 *     rule its own figures follow (0.2% of the band's midpoint, up to the next 5 sen);
 *   - the category: 60 at the period's first day, 18 by its last, the month of a birthday, joining
 *     at 55 or 57, and the notes for a missing date of birth or citizenship;
 *   - RM1,700, RM3,000 and RM6,500 worked both ways;
 *   - a payroll run with the tables OFF is exactly the percentage arithmetic, notes included; ON,
 *     the official amounts; an approved period refuses a re-run, so its payslips stay as they were;
 *   - only an administrator may tick "reviewed" or turn the tables on, never on unreviewed, and
 *     the existing "rates reviewed" tick is the administrator's too.
 *
 * Everything created is removed; the settings and loan/advance balances are put back.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-contribution-bands.mts
 */
import { readFileSync } from 'node:fs';

import Fastify from 'fastify';

const bands = await import('../apps/server/src/hr/contribution-bands.js');
const { ageOn, bandFor, bandFigures, bandsForMonth, notesText, parseNotes, statutoryStanding } = bands;
const { computePayslip, lindungDecision, STATUTORY_DEFAULTS } = await import('../apps/server/src/hr/payroll.js');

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

console.log('\nMigrasi 011');
const migrationText = readFileSync('apps/server/prisma/migrations/011-contribution-bands.sql', 'utf8');
const migration = migrationText.replace(/--.*$/gm, '');
check('tiada DROP, DELETE, TRUNCATE, MODIFY, RENAME atau UPDATE', /\bDROP\b|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bMODIFY\b|\bRENAME\b|\bUPDATE\b/i.test(migration), false);
check('jadual baharu dengan IF NOT EXISTS', /CREATE TABLE IF NOT EXISTS `payroll_contribution_bands`/.test(migration), true);
check('baris dimasukkan dengan INSERT IGNORE sahaja', [(migration.match(/INSERT IGNORE INTO/g) ?? []).length, (migration.match(/\bINSERT INTO\b/g) ?? []).length], [1, 0]);
check('260 baris dalam migrasi', (migration.match(/^\('(socso|eis|lindung)'/gm) ?? []).length, 260);
check('dua lajur slip ditambah, setiap satu dilindungi information_schema', [(migration.match(/ADD COLUMN/g) ?? []).length, (migration.match(/information_schema\.COLUMNS/g) ?? []).length], [2, 2]);
check('setiap baris menamakan dokumen rasmi dan nombor barisnya', (migration.match(/^\(.*'PERKESO, Akta (4|800): .*, baris \d+'\)[,;]$/gm) ?? []).length, 260);

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { runPeriod, loadContributionBands, bandsState } = await import('../apps/server/src/hr/payroll-run.js');
const { loadLindungSchedule } = await import('../apps/server/src/hr/lindung.js');
const { parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { dateOnlyFromKey } = await import('../apps/server/src/time.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { compareOne } = await import('../apps/server/src/routes/contribution-bands.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const prisma = db();
const timeZone = loadEnv().ORG_TIMEZONE;

const all = await loadContributionBands();
check('260 baris dalam DB dev', all.length, 260);

console.log('\nStruktur setiap jadual');
const tableOf = (scheme: string, category: string) =>
  all.filter((row) => row.scheme === scheme && row.category === category).sort((a, b) => a.wageFrom - b.wageFrom);
const TABLES = [
  ['socso', 'first', '2026-06-01', null],
  ['socso', 'second', '2026-06-01', null],
  ['eis', 'all', '2024-10-01', null],
  ['lindung', 'all', '2026-06-01', '2028-05-31'],
] as const;
for (const [scheme, category, from, to] of TABLES) {
  const rows = tableOf(scheme, category);
  const gaps = rows.slice(1).filter((row, index) => row.wageFrom !== rows[index]!.wageTo).length;
  check(`${scheme}/${category}: 65 julat bersambung, RM0 hingga melebihi RM6,000`, [rows.length, gaps, rows[0]?.wageFrom, rows[0]?.wageTo, rows.at(-1)?.wageFrom, rows.at(-1)?.wageTo], [65, 0, 0, 30, 6000, null]);
  check(`${scheme}/${category}: berkuat kuasa ${from} hingga ${to ?? 'kini'}`, [...new Set(rows.map((row) => `${row.effectiveFrom}|${row.effectiveTo}`))], [`${from}|${to}`]);
  const decreasing = rows.slice(1).filter((row, index) => row.employer < rows[index]!.employer || row.employee < rows[index]!.employee).length;
  check(`${scheme}/${category}: amaun tidak pernah turun apabila gaji naik`, decreasing, 0);
}
check('PERKESO Jenis Kedua: pekerja tidak mencarum', tableOf('socso', 'second').every((row) => row.employee === 0), true);
check('LINDUNG: majikan tidak mencarum', tableOf('lindung', 'all').every((row) => row.employer === 0), true);
check('SIP: majikan sama dengan pekerja', tableOf('eis', 'all').every((row) => row.employer === row.employee), true);
// Akta 800's own figures: 0.2% of the band's midpoint, up to the next 5 sen; the top row repeats RM5,900-6,000.
const eis = tableOf('eis', 'all');
const up5 = (ringgit: number) => Math.ceil(Math.round(ringgit * 10000) / 500) * 5 / 100;
const eisOff = eis.slice(0, 64).filter((row) => Math.abs(up5((row.wageFrom + row.wageTo!) / 2 * 0.002) - row.employee) > 0.001).map((row) => row.wageTo);
check('SIP: setiap baris = 0.2% titik tengah julat, naik ke 5 sen terdekat (64 baris)', eisOff, []);
check('SIP: baris melebihi RM6,000 sama dengan RM5,900-6,000', eis[64]?.employee, eis[63]?.employee);

console.log('\nBaris rasmi (Akta 4: Jenis Pertama majikan / pekerja / SKBBK; Jenis Kedua majikan; Akta 800)');
const official: Array<[number, number | null, number, number, number, number, number]> = [
  // wageFrom, wageTo, J1 majikan, J1 pekerja, SKBBK, J2 majikan, SIP
  [0, 30, 0.4, 0.1, 0.2, 0.3, 0.05],
  [30, 50, 0.7, 0.2, 0.3, 0.5, 0.1],
  [50, 70, 1.1, 0.3, 0.5, 0.8, 0.15],
  [1200, 1300, 21.85, 6.25, 9.35, 15.6, 2.5],
  [1300, 1400, 23.65, 6.75, 10.15, 16.9, 2.7],
  [1400, 1500, 25.35, 7.25, 10.85, 18.1, 2.9],
  [1600, 1700, 28.85, 8.25, 12.35, 20.6, 3.3],
  [2900, 3000, 51.65, 14.75, 22.15, 36.9, 5.9],
  [5900, 6000, 104.15, 29.75, 44.65, 74.4, 11.9],
  [6000, null, 104.15, 29.75, 44.65, 74.4, 11.9],
];
for (const [from, to, c1, inv, skbbk, c2, sip] of official) {
  const pick = (scheme: string, category: string) => all.find((row) => row.scheme === scheme && row.category === category && row.wageFrom === from);
  check(
    `RM${String(from)}–${to === null ? '…' : String(to)}`,
    [pick('socso', 'first')?.wageTo, pick('socso', 'first')?.employer, pick('socso', 'first')?.employee, pick('lindung', 'all')?.employee, pick('socso', 'second')?.employer, pick('eis', 'all')?.employee],
    [to, c1, inv, skbbk, c2, sip],
  );
}

console.log('\nSetiap nilai sempadan julat');
let boundaries = 0;
for (const [scheme, category] of TABLES) {
  const rows = tableOf(scheme, category);
  const wrong: string[] = [];
  rows.forEach((row, index) => {
    const at = (wage: number) => bandFor(rows, scheme, category, wage);
    if (at(row.wageFrom + 0.01) !== row) wrong.push(`${String(row.wageFrom)}+0.01`);
    boundaries += 1;
    if (row.wageTo !== null) {
      if (at(row.wageTo) !== row) wrong.push(`${String(row.wageTo)}`);
      if (at(row.wageTo + 0.01) !== rows[index + 1]) wrong.push(`${String(row.wageTo)}+0.01`);
      boundaries += 2;
    }
  });
  check(`${scheme}/${category}: tepat pada had atas → baris itu; +1 sen → baris seterusnya; had bawah +1 sen → baris itu`, wrong, []);
}
console.log(`         (${String(boundaries)} nilai sempadan diuji)`);
const first = tableOf('socso', 'first');
check('gaji RM0: tiada baris', bandFor(first, 'socso', 'first', 0), null);
check('gaji negatif atau bukan nombor: tiada baris', [bandFor(first, 'socso', 'first', -5), bandFor(first, 'socso', 'first', Number.NaN)], [null, null]);
check('RM0.01: baris pertama (hingga RM30)', bandFor(first, 'socso', 'first', 0.01)?.wageTo, 30);
check('RM1,000,000: baris teratas', bandFor(first, 'socso', 'first', 1_000_000)?.wageFrom, 6000);
check('RM3,000.004 dibundarkan ke sen: kekal RM2,900–3,000', bandFor(first, 'socso', 'first', 3000.004)?.wageTo, 3000);
check('kategori lain tidak tercampur', bandFor(first, 'socso', 'second', 3000), null);

console.log('\nJadual mengikut bulan');
const months = ['2024-09-01', '2024-10-01', '2026-05-01', '2026-06-01', '2028-05-01', '2028-06-01'].map((key) => bandsForMonth(all, key).length);
check('Sep 2024: 0 · Okt 2024: SIP · Mei 2026: SIP · Jun 2026–Mei 2028: semua · Jun 2028: tanpa LINDUNG', months, [0, 65, 65, 260, 260, 195]);

console.log('\nUmur dan kategori');
check('umur: sehari sebelum hari jadi ke-60', ageOn('1966-07-15', '2026-07-14'), 59);
check('umur: pada hari jadi ke-60', ageOn('1966-07-15', '2026-07-15'), 60);
check('umur: lahir 29 Feb, pada 28 Feb dan 1 Mac', [ageOn('2008-02-29', '2026-02-28'), ageOn('2008-02-29', '2026-03-01')], [17, 18]);
const july = ['2026-07-01', '2026-07-31'] as const;
const stand = (dob: string | null, hire: string | null = null, citizenship: string | null = 'citizen') =>
  statutoryStanding({ dateOfBirth: dob, citizenship, hireDate: hire }, ...july);
check('tiada tarikh lahir: Jenis Pertama, SIP, amaran', stand(null), { socso: 'first', eis: true, notes: ['noDob'], age: null });
check('tiada tarikh lahir dan warganegara: dua amaran', stand(null, null, null).notes, ['noDob', 'noCitizenship']);
check('tiada warganegara: amaran, kategori ikut umur', stand('1990-01-01', null, null), { socso: 'first', eis: true, notes: ['noCitizenship'], age: 36 });
check('36 tahun: Jenis Pertama, SIP, tiada amaran', stand('1990-01-01'), { socso: 'first', eis: true, notes: [], age: 36 });
check('genap 60 dalam bulan itu (15 Jul): masih Jenis Pertama dan SIP bagi Julai', stand('1966-07-15'), { socso: 'first', eis: true, notes: [], age: 59 });
check('genap 60 pada 1 Jul: Jenis Kedua, tiada SIP', stand('1966-07-01'), { socso: 'second', eis: false, notes: [], age: 60 });
check('genap 60 pada 2 Jul: masih Jenis Pertama bagi Julai', stand('1966-07-02').socso, 'first');
check('66 tahun: Jenis Kedua, tiada SIP', stand('1960-01-01'), { socso: 'second', eis: false, notes: [], age: 66 });
check('16 tahun: Jenis Pertama, tiada SIP', stand('2010-01-01'), { socso: 'first', eis: false, notes: [], age: 16 });
check('genap 18 pada 31 Jul: SIP dikenakan bagi Julai', stand('2008-07-31').eis, true);
check('genap 18 pada 1 Ogos: tiada SIP bagi Julai', stand('2008-08-01').eis, false);
check('mula kerja pada umur 55: kekal Jenis Pertama, amaran', stand('1970-01-01', '2025-06-01'), { socso: 'first', eis: true, notes: ['joinedAfter55'], age: 56 });
check('mula kerja pada umur 57: SIP kekal, dua amaran', stand('1968-01-01', '2025-06-01'), { socso: 'first', eis: true, notes: ['joinedAfter55', 'joinedAfter57'], age: 58 });
check('mula kerja pada 54: tiada amaran', stand('1971-12-01', '2025-06-01').notes, []);
check('pemastautin tetap: Jenis Pertama dan SIP seperti warganegara', stand('1990-01-01', null, 'pr'), { socso: 'first', eis: true, notes: [], age: 36 });
check('pekerja asing 36 tahun: Jenis Pertama (Bencana Kerja + Keilatan), tiada SIP', stand('1990-01-01', null, 'foreign'), { socso: 'first', eis: false, notes: ['foreignNoEis'], age: 36 });
check('pekerja asing 60 tahun: Jenis Kedua, tiada SIP', stand('1966-07-01', null, 'foreign'), { socso: 'second', eis: false, notes: ['foreignNoEis'], age: 60 });
check('pekerja asing tanpa tarikh lahir: Jenis Pertama, tiada SIP', stand(null, null, 'foreign'), { socso: 'first', eis: false, notes: ['noDob', 'foreignNoEis'], age: null });
check('pekerja asing mula kerja pada 57: amaran 55 (Jenis Kedua mungkin), tiada amaran SIP', stand('1968-01-01', '2025-06-01', 'foreign').notes, ['foreignNoEis', 'joinedAfter55']);
check('kod amaran: simpan dan baca semula, kod tidak dikenali dibuang', [notesText(['noDob', 'noDob', 'noCitizenship']), parseNotes('noDob, bogus,noCitizenship'), notesText([])], ['noDob,noCitizenship', ['noDob', 'noCitizenship'], null]);

console.log('\nAmaun dari jadual (Julai 2026)');
const monthRows = bandsForMonth(all, '2026-07-01');
const firstEis = { socso: 'first', eis: true } as const;
check('RM3,000: PERKESO 14.75/51.65, SIP 5.90/5.90, LINDUNG 22.15', bandFigures(monthRows, 3000, firstEis, true), { socso: { employee: 14.75, employer: 51.65 }, eis: { employee: 5.9, employer: 5.9 }, lindung: 22.15, notes: [] });
check('RM3,000 Jenis Kedua: pekerja 0, majikan 36.90; tiada SIP', bandFigures(monthRows, 3000, { socso: 'second', eis: false }, true), { socso: { employee: 0, employer: 36.9 }, eis: { employee: 0, employer: 0 }, lindung: 22.15, notes: [] });
check('LINDUNG tidak dikenakan: 0', bandFigures(monthRows, 3000, firstEis, false).lindung, 0);
check('gaji 0: semua sifar', bandFigures(monthRows, 0, firstEis, true), { socso: { employee: 0, employer: 0 }, eis: { employee: 0, employer: 0 }, lindung: 0, notes: [] });
check('Mei 2026 (tiada jadual PERKESO/LINDUNG): kekal peratus, dengan amaran', bandFigures(bandsForMonth(all, '2026-05-01'), 3000, firstEis, true), { socso: null, eis: { employee: 5.9, employer: 5.9 }, lindung: null, notes: ['noBandsSocso', 'noBandsLindung'] });

console.log('\ncomputePayslip: tanpa jadual tiada yang berubah');
const earnings = { basicSalary: 3000, allowanceEpfLiable: 0, allowanceExempt: 0 };
const terms = { employeeRate: 0.75, wageCeiling: 6000 };
const plain = computePayslip(earnings, {}, STATUTORY_DEFAULTS, terms);
check('parameter kosong sama dengan tiada parameter', computePayslip(earnings, {}, STATUTORY_DEFAULTS, terms, 0, {}), plain);
const overridden = computePayslip(earnings, {}, STATUTORY_DEFAULTS, terms, 0, { socso: { employee: 14.75, employer: 51.65 } });
check('hanya PERKESO diganti; SIP, LINDUNG, KWSP kekal', [overridden.socsoEmployee, overridden.socsoEmployer, overridden.eisEmployee, overridden.lindungEmployee, overridden.epfEmployee], [14.75, 51.65, plain.eisEmployee, plain.lindungEmployee, plain.epfEmployee]);
check('gaji bersih ikut potongan baharu', overridden.netPay, Math.round((plain.netPay + plain.socsoEmployee - 14.75) * 100) / 100);

console.log('\nContoh slip RM1,700, RM3,000, RM6,500 (warganegara bawah 60, LINDUNG, kadar lalai)');
const schedule = await loadLindungSchedule();
const decision = lindungDecision('2026-07', schedule, { status: 'participating', statusFrom: null, citizenship: 'citizen' });
const lindungTerms = 'terms' in decision ? decision.terms : null;
const charged = (month: string, status: string, citizenship: string) => 'terms' in lindungDecision(month, schedule, { status, statusFrom: '2026-07-10', citizenship });
check('LINDUNG: pekerja asing yang memilih keluar tetap dipotong (wajib)', [charged('2026-06', 'optedOut', 'foreign'), charged('2026-08', 'optedOut', 'foreign')], [true, true]);
check('LINDUNG: pekerja tempatan memilih keluar: Jun 2026 tetap dipotong, mulai Julai 2026 tidak (sukarela mulai 8 Julai 2026)', [charged('2026-06', 'optedOut', 'citizen'), charged('2026-07', 'optedOut', 'citizen'), charged('2026-08', 'optedOut', 'pr')], [true, false, false]);
check('LINDUNG: pekerja tempatan yang menyertai dipotong', charged('2026-08', 'participating', 'citizen'), true);
const examples = Object.fromEntries(
  [1700, 3000, 6500].map((wages) => [wages, compareOne({ basicSalary: wages, allowanceEpfLiable: 0, allowanceExempt: 0 }, firstEis, lindungTerms, STATUTORY_DEFAULTS, monthRows)]),
);
const pick = (figures: { epfEmployee: number; socsoEmployee: number; socsoEmployer: number; eisEmployee: number; eisEmployer: number; lindungEmployee: number; netPay: number }) =>
  [figures.epfEmployee, figures.socsoEmployee, figures.socsoEmployer, figures.eisEmployee, figures.eisEmployer, figures.lindungEmployee, figures.netPay];
// [KWSP, PERKESO pekerja, PERKESO majikan, SIP pekerja, SIP majikan, LINDUNG, bersih]
check('RM1,700 sebelum', pick(examples[1700]!.before), [187, 8.5, 29.75, 3.4, 3.4, 12.75, 1488.35]);
check('RM1,700 selepas', pick(examples[1700]!.after), [187, 8.25, 28.85, 3.3, 3.3, 12.35, 1489.1]);
check('RM3,000 sebelum', pick(examples[3000]!.before), [330, 15, 52.5, 6, 6, 22.5, 2626.5]);
check('RM3,000 selepas', pick(examples[3000]!.after), [330, 14.75, 51.65, 5.9, 5.9, 22.15, 2627.2]);
check('RM6,500 sebelum (siling RM6,000)', pick(examples[6500]!.before), [715, 30, 105, 12, 12, 45, 5698]);
check('RM6,500 selepas (baris melebihi RM6,000)', pick(examples[6500]!.after), [715, 29.75, 104.15, 11.9, 11.9, 44.65, 5698.7]);
for (const wages of [1700, 3000, 6500]) {
  const row = examples[wages]!;
  console.log(`         RM${String(wages)}: potongan ${row.before.employeeTotal.toFixed(2)} → ${row.after.employeeTotal.toFixed(2)}, majikan ${row.before.employerTotal.toFixed(2)} → ${row.after.employerTotal.toFixed(2)}, bersih ${row.before.netPay.toFixed(2)} → ${row.after.netPay.toFixed(2)}`);
}

console.log('\nLarian gaji dan laluan (DB dev)');
const stamp = String(Date.now()).slice(-6);
const savedSettings = await prisma.hrModuleSetting.findMany({ where: { module: 'payroll', key: { in: ['contributionBands', 'bandsReviewed', 'ratesReviewed'] } } });
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });
const people = {
  a: await prisma.staff.create({ data: { employeeNo: `CB-A-${stamp}`, fullName: 'Ujian Jadual A', basicSalary: 3000, citizenship: 'citizen', dateOfBirth: dateOnlyFromKey('1990-01-01'), hireDate: dateOnlyFromKey('2020-01-01') } }),
  b: await prisma.staff.create({ data: { employeeNo: `CB-B-${stamp}`, fullName: 'Ujian Jadual B', basicSalary: 1700 } }),
  c: await prisma.staff.create({ data: { employeeNo: `CB-C-${stamp}`, fullName: 'Ujian Jadual C', basicSalary: 6500, citizenship: 'citizen', dateOfBirth: dateOnlyFromKey('1960-01-01'), hireDate: dateOnlyFromKey('2010-01-01') } }),
  d: await prisma.staff.create({ data: { employeeNo: `CB-D-${stamp}`, fullName: 'Ujian Jadual D', basicSalary: 3000, citizenship: 'foreign', dateOfBirth: dateOnlyFromKey('1995-03-01'), hireDate: dateOnlyFromKey('2024-01-01') } }),
};
const setSetting = async (key: string, value: string) =>
  prisma.hrModuleSetting.upsert({ where: { module_key: { module: 'payroll', key } }, create: { module: 'payroll', key, value }, update: { value } });

let permissions: Record<string, string[]> = { 'hr.payrollSettings': ['view', 'edit'], 'hr.payrollPeriods': ['view', 'edit', 'approve'] };
let accountType = 'staff';
const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = { accountId: null, roleId: null, fullName: 'Penguji', accountType, permissions };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(payrollRoutes);
let periodId: number | null = null;
try {
  await setSetting('bandsReviewed', '0');
  await setSetting('contributionBands', '0');
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `CB-${stamp}`,
      name: 'Ujian jadual caruman Julai 2026',
      periodYear: 2026,
      periodMonth: 7,
      fromDate: dateOnlyFromKey('2026-07-01'),
      toDate: dateOnlyFromKey('2026-07-31'),
      paymentDate: dateOnlyFromKey('2026-07-31'),
      status: 'draft',
    },
  });
  periodId = period.id;
  const run = () => runPeriod({ ...period, range: parsePeriod('2026-07-01', '2026-07-31', timeZone) });
  const slipOf = async (staffId: number) => {
    const row = await prisma.payslip.findFirstOrThrow({ where: { periodId: period.id, staffId } });
    return {
      socso: [Number(row.socsoEmployee), Number(row.socsoEmployer)],
      eis: [Number(row.eisEmployee), Number(row.eisEmployer)],
      lindung: Number(row.lindungEmployee),
      basis: row.statutoryBasis,
      notes: row.statutoryNotes,
      balanced: Math.abs(Number(row.gross) + Number(row.reimbursementAmount) - Number(row.totalDeductions) - Number(row.netPay)) < 0.005,
      id: row.id,
      netPay: Number(row.netPay),
    };
  };

  // Tables OFF: the percentage arithmetic exactly as the settings give it, and notes for what is assumed.
  await run();
  const { parseStatutory } = await import('../apps/server/src/hr/payroll.js');
  const { payrollSettings } = await import('../apps/server/src/hr/payroll-run.js');
  const rates = parseStatutory(await payrollSettings());
  const expectedA = computePayslip(earnings, {}, rates, lindungTerms);
  const offA = await slipOf(people.a.id);
  check('MATI: A RM3,000 ikut peratus tetapan', [offA.socso, offA.eis, offA.lindung, offA.basis, offA.notes], [[expectedA.socsoEmployee, expectedA.socsoEmployer], [expectedA.eisEmployee, expectedA.eisEmployer], expectedA.lindungEmployee, 'percent', null]);
  const offB = await slipOf(people.b.id);
  check('MATI: B tanpa tarikh lahir dan warganegara: amaran pada slip', [offB.basis, offB.notes], ['percent', 'noDob,noCitizenship']);
  const offC = await slipOf(people.c.id);
  check('MATI: C 66 tahun: kiraan tidak berubah, amaran kategori belum digunakan', [offC.basis, offC.notes, offC.eis[0] > 0], ['percent', 'categoryNotApplied', true]);
  const offD = await slipOf(people.d.id);
  check('MATI: D pekerja asing: kiraan peratus tidak berubah, dengan amaran', [offD.basis, offD.notes, offD.socso, offD.eis], ['percent', 'foreignNoEis,categoryNotApplied', [expectedA.socsoEmployee, expectedA.socsoEmployer], [expectedA.eisEmployee, expectedA.eisEmployer]]);

  // The state route: administrator only, reviewed by hand before on.
  const put = (payload: Record<string, unknown>) => app.inject({ method: 'PUT', url: '/api/payroll/contribution-bands/state', payload });
  check('bukan pentadbir: tidak boleh tanda disemak', (await put({ reviewed: true })).statusCode, 403);
  accountType = 'admin';
  permissions = { 'hr.payrollSettings': ['view'], 'hr.payrollPeriods': ['view', 'edit', 'approve'] };
  check('pentadbir tanpa kebenaran ubah tetapan gaji: ditolak', (await put({ reviewed: true })).statusCode, 403);
  permissions = { 'hr.payrollSettings': ['view', 'edit'], 'hr.payrollPeriods': ['view', 'edit', 'approve'] };
  check('pentadbir: hidupkan sebelum disemak ditolak', (await put({ enabled: true })).statusCode, 409);
  check('larian belum guna jadual', bandsState(Object.fromEntries((await prisma.hrModuleSetting.findMany({ where: { module: 'payroll' } })).map((row) => [row.key, row.value]))), { reviewed: false, enabled: false });
  check('pentadbir: tanda disemak', (await put({ reviewed: true })).json(), { reviewed: true, enabled: false });
  check('pentadbir: hidupkan', (await put({ enabled: true })).json(), { reviewed: true, enabled: true });
  const logged = await prisma.activityLog.findFirst({ where: { action: 'payroll.bands.state' }, orderBy: { id: 'desc' } });
  check('perubahan dicatat dalam log aktiviti', logged?.detail, 'Jadual caruman: disemak YA, digunakan HIDUP');

  // An approved period is not re-run, so its payslips keep the figures they went out with.
  await prisma.payrollPeriod.update({ where: { id: period.id }, data: { status: 'approved' } });
  const processed = await app.inject({ method: 'POST', url: `/api/payroll/periods/${String(period.id)}/process` });
  check('tempoh diluluskan: larian semula ditolak', processed.statusCode, 409);
  check('slip diluluskan tidak berubah', await slipOf(people.a.id), offA);
  await prisma.payrollPeriod.update({ where: { id: period.id }, data: { status: 'draft' } });

  // Tables ON.
  await run();
  const onA = await slipOf(people.a.id);
  check('HIDUP: A RM3,000: PERKESO 14.75/51.65, SIP 5.90/5.90, LINDUNG 22.15', [onA.socso, onA.eis, onA.lindung, onA.basis, onA.notes], [[14.75, 51.65], [5.9, 5.9], 22.15, 'bands', null]);
  check('HIDUP: A gaji bersih seimbang', onA.balanced, true);
  const onB = await slipOf(people.b.id);
  check('HIDUP: B RM1,700 tanpa tarikh lahir: Jenis Pertama, SIP, amaran kekal', [onB.socso, onB.eis, onB.lindung, onB.basis, onB.notes], [[8.25, 28.85], [3.3, 3.3], 12.35, 'bands', 'noDob,noCitizenship']);
  const onC = await slipOf(people.c.id);
  check('HIDUP: C RM6,500, 66 tahun: Jenis Kedua (majikan 74.40), tiada SIP, LINDUNG 44.65', [onC.socso, onC.eis, onC.lindung, onC.basis, onC.notes], [[0, 74.4], [0, 0], 44.65, 'bands', null]);
  check('HIDUP: C gaji bersih seimbang', onC.balanced, true);
  const onD = await slipOf(people.d.id);
  check('HIDUP: D pekerja asing RM3,000: PERKESO Jenis Pertama 14.75/51.65, tiada SIP, LINDUNG 22.15', [onD.socso, onD.eis, onD.lindung, onD.basis, onD.notes], [[14.75, 51.65], [0, 0], 22.15, 'bands', 'foreignNoEis']);
  check('HIDUP: D gaji bersih seimbang', onD.balanced, true);

  // The comparison payload.
  const compared = (await app.inject({ method: 'GET', url: '/api/payroll/contribution-bands?month=2026-07' })).json() as Record<string, any>;
  check('perbandingan: status, 4 jadual, 3 contoh, KWSP belum ada', [compared['enabled'], compared['reviewed'], compared['isAdmin'], compared['tables'].length, compared['examples'].map((row: any) => row.wages), compared['missing']], [true, true, true, 4, [1700, 3000, 6500], ['epf']]);
  const rowB = compared['staff'].find((row: any) => row.staffId === people.b.id);
  check('perbandingan: B dengan amaran dan beza potongan', [rowB?.notes, rowB?.diffEmployee], [['noDob', 'noCitizenship'], Math.round((rowB?.after.employeeTotal - rowB?.before.employeeTotal) * 100) / 100]);
  const rowC = compared['staff'].find((row: any) => row.staffId === people.c.id);
  check('perbandingan: C Jenis Kedua, tiada SIP', [rowC?.socsoCategory, rowC?.eis, rowC?.after.socsoEmployee, rowC?.after.eisEmployee], ['second', false, 0, 0]);
  check('perbandingan: Mei 2026 tiada jadual PERKESO dan LINDUNG', ((await app.inject({ method: 'GET', url: '/api/payroll/contribution-bands?month=2026-05' })).json() as Record<string, any>)['missing'], ['epf', 'socso', 'lindung']);

  // Unticking "reviewed" turns the tables off with it.
  check('buang tanda disemak: jadual turut dimatikan', (await put({ reviewed: false })).json(), { reviewed: false, enabled: false });
  await run();
  check('MATI semula: A kembali ikut peratus', (await slipOf(people.a.id)).basis, 'percent');

  // The existing "rates reviewed" tick, through the generic settings route.
  const current = (await payrollSettings()).ratesReviewed ?? '0';
  const flipped = current === '1' ? '0' : '1';
  const save = (value: string) => app.inject({ method: 'PUT', url: '/api/payroll/settings', payload: { settings: { ratesReviewed: value } } });
  accountType = 'staff';
  check('bukan pentadbir: tidak boleh tukar tanda kadar disemak', (await save(flipped)).statusCode, 403);
  check('bukan pentadbir: simpan nilai sama dibenarkan', (await save(current)).statusCode, 200);
  accountType = 'admin';
  check('pentadbir: boleh tukar tanda kadar disemak', (await save(flipped)).statusCode, 200);
} finally {
  await app.close();
  if (periodId !== null) {
    await prisma.payslip.deleteMany({ where: { periodId } });
    await prisma.payrollPeriod.delete({ where: { id: periodId } });
  }
  for (const key of ['contributionBands', 'bandsReviewed', 'ratesReviewed']) {
    const saved = savedSettings.find((row) => row.key === key);
    if (saved === undefined) await prisma.hrModuleSetting.deleteMany({ where: { module: 'payroll', key } });
    else await prisma.hrModuleSetting.update({ where: { id: saved.id }, data: { value: saved.value, updatedBy: saved.updatedBy } });
  }
  await prisma.activityLog.deleteMany({ where: { action: 'payroll.bands.state', detail: { startsWith: 'Jadual caruman:' }, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } } });
  for (const loan of loans) {
    await prisma.staffLoan.update({ where: { id: loan.id }, data: { remainingBalance: loan.remainingBalance, paidInstalments: loan.paidInstalments, status: loan.status, closedOn: loan.closedOn } });
  }
  for (const advance of advances) {
    await prisma.staffAdvance.update({ where: { id: advance.id }, data: { remainingBalance: advance.remainingBalance, paidMonths: advance.paidMonths, status: advance.status, closedOn: advance.closedOn } });
  }
  await prisma.staff.deleteMany({ where: { id: { in: [people.a.id, people.b.id, people.c.id, people.d.id] } } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan gagal.`);
if (failures > 0) process.exit(1);
