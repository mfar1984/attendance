/**
 * A finding's stored detail reads back in the reader's language (`packages/shared/src/exception-detail.ts`).
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-exception-detail.mts
 *
 * On 31 Dec 2026 the English Problem Records screen and dashboard card showed the Malay text the
 * engine and the terminal ingest had stored. Checked here: each sentence the writers store is read
 * back into its label; the Malay label renders to exactly the stored text, so a Malay screen does not
 * change; the English label renders the same values in English; the two texts seen on the live
 * screen read back; text no pattern knows is left alone; the builders store what the old inline
 * templates stored, so the engine still recognises findings it raised before; and every engine or
 * terminal finding already in this database reads back.
 */
import { LABELS, exceptionDetailText, readExceptionDetail, type LabelKey } from '@attendance/shared';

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

/** The screen's substitution (`apps/web/src/lib/translation.tsx`). */
const format = (text: string, vars: Record<string, string>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? vars[name]! : whole));
const english: Record<string, string> = Object.assign({}, ...Object.values(EN_SETS));
function render(detail: string): { ms: string; en: string } | null {
  const label = readExceptionDetail(detail);
  if (label === null) return null;
  return { ms: format(LABELS[label.key], label.vars), en: format(english[label.key] ?? '', label.vars) };
}
const MALAY_WORDS = /scan masuk|tanpa scan|tiada shift|gagal mengenali|belum dipetakan|nama di terminal/;

// ------------------------------------------------------------------ every sentence, both languages
console.log('\nSetiap ayat: Melayu sama seperti disimpan, Inggeris tanpa perkataan Melayu');
const samples: Array<[string, string]> = [
  ['tiada imbasan keluar', exceptionDetailText.missingCheckOut(1, '06:41')],
  ['tiada imbasan keluar, blok 2', exceptionDetailText.missingCheckOut(2, '23:05')],
  ['di luar jadual', exceptionDetailText.outsideRoster()],
  ['muka tidak dikenali', exceptionDetailText.unrecognisedFace('Rumah Mayat')],
  ['muka tidak dikenali, nama terminal ada tanda petik', exceptionDetailText.unrecognisedFace('Pintu "A" Wad 3')],
  ['ID belum dipetakan', exceptionDetailText.unknownEmployee('1042', 'Pejabat Faeez')],
  ['ID belum dipetakan, nama di terminal', exceptionDetailText.unknownEmployee('77', 'Rumah Mayat', 'Ali (Pengawal)')],
  ['ID belum dipetakan, nama kosong', exceptionDetailText.unknownEmployee('77', 'Rumah Mayat', '')],
];
for (const [name, detail] of samples) {
  const shown = render(detail);
  check(`${name}: dibaca semula`, shown !== null, true);
  if (shown === null) continue;
  check(`${name}: Melayu = teks disimpan`, shown.ms, detail);
  check(`${name}: Inggeris ada, tanpa slot kosong atau perkataan Melayu`, [shown.en.length > 0, /\{\w+\}/.test(shown.en), MALAY_WORDS.test(shown.en)], [true, false, false]);
}
const named = render(exceptionDetailText.unknownEmployee('77', 'Rumah Mayat', 'Ali (Pengawal)'));
check('nama di terminal tidak dicampur ke nama terminal', named?.en, 'ID "77" on terminal "Rumah Mayat" is not yet linked to the Staff List (name on terminal: Ali (Pengawal))');

// ------------------------------------------------------------------ the two texts seen on the live screen
console.log('\nDua teks yang dilihat pada laman live (31 Dis)');
check('Blok 1: scan masuk 06:41 tanpa scan keluar', render('Blok 1: scan masuk 06:41 tanpa scan keluar')?.en, 'Block 1: scanned in at 06:41 with no scan out');
check('Terminal "Rumah Mayat" gagal mengenali muka', render('Terminal "Rumah Mayat" gagal mengenali muka')?.en, 'Terminal "Rumah Mayat" could not recognise the face');

// ------------------------------------------------------------------ unknown text is left alone
console.log('\nTeks yang tidak dikenali dipaparkan seperti disimpan');
for (const text of ['Telefon melaporkan lokasi palsu (mock location)', '', 'Blok satu: scan masuk 06:41 tanpa scan keluar', 'Terminal "X" gagal mengenali muka.']) {
  check(`tidak dibaca: ${JSON.stringify(text)}`, readExceptionDetail(text), null);
}

// ------------------------------------------------------------------ builders store what was stored before
console.log('\nPembina menyimpan teks yang sama seperti templat lama');
const order = 1;
const time = '06:41';
const device = { name: 'Rumah Mayat' };
const event = { employeeNo: '1042', personName: 'Siti' as string | null };
check('tiada imbasan keluar', exceptionDetailText.missingCheckOut(order, time), `Blok ${order}: scan masuk ${time} tanpa scan keluar`);
check('di luar jadual', exceptionDetailText.outsideRoster(), 'Scan diterima tetapi tiada shift atau pola kerja untuk hari ini');
check('muka tidak dikenali', exceptionDetailText.unrecognisedFace(device.name), `Terminal "${device.name}" gagal mengenali muka`);
for (const personName of ['Siti', null]) {
  event.personName = personName;
  check(`ID belum dipetakan (nama ${personName ?? 'tiada'})`, exceptionDetailText.unknownEmployee(event.employeeNo, device.name, event.personName),
    `ID "${event.employeeNo}" pada terminal "${device.name}" belum dipetakan ke Direktori Staf` + (event.personName ? ` (nama di terminal: ${event.personName})` : ''));
}

// ------------------------------------------------------------------ labels exist in both languages
console.log('\nLabel wujud dalam kedua-dua bahasa');
const keys = (Object.keys(LABELS) as LabelKey[]).filter((key) => key.startsWith('exceptions.text.'));
check('lima label exceptions.text.*', keys.length, 5);
check('setiap satu ada terjemahan Inggeris', keys.filter((key) => !english[key]), []);
check('slot yang sama dalam kedua-dua bahasa', keys.filter((key) => {
  const slots = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  return slots(LABELS[key]) !== slots(english[key] ?? '');
}), []);

// ------------------------------------------------------------------ rows already stored here
console.log('\nDapatan enjin dan terminal yang sudah disimpan dalam pangkalan data ini');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
try {
  const rows = await db().attendanceException.findMany({
    where: { kind: { in: ['missing_check_out', 'outside_roster', 'unrecognised_face', 'unknown_employee'] }, detail: { not: null } },
    distinct: ['detail'],
    select: { kind: true, detail: true },
  });
  const unread = rows.filter((row) => readExceptionDetail(row.detail ?? '') === null);
  console.log(`  (${String(rows.length)} teks berbeza)`);
  check('semuanya dibaca semula', unread.slice(0, 5).map((row) => `${row.kind}: ${row.detail ?? ''}`), []);
  const wrongKind = rows.filter((row) => {
    const label = readExceptionDetail(row.detail ?? '');
    const expected: Record<string, string[]> = {
      missing_check_out: ['exceptions.text.missingCheckOut'],
      outside_roster: ['exceptions.text.outsideRoster'],
      unrecognised_face: ['exceptions.text.unrecognisedFace'],
      unknown_employee: ['exceptions.text.unknownEmployee', 'exceptions.text.unknownEmployeeNamed'],
    };
    return label !== null && !(expected[row.kind] ?? []).includes(label.key);
  });
  check('setiap teks dibaca sebagai jenisnya sendiri', wrongKind.length, 0);
} finally {
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
