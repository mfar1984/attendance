/**
 * Lengths of time are written in the reader's language — "7h 6m overdue", not "7j 6m overdue".
 *
 *   node node_modules/tsx/dist/cli.mjs scripts/test-duration-format.mts
 *
 * Pure: no database, no server, no browser.
 *
 * Three formatters used to write the hour as a literal `j` (jam). The English screen translated
 * every word of "Lewat {duration}" and then printed "7j 6m overdue", because the unit was code,
 * not a label. This checks the replacement in both languages, and that no screen has gone back
 * to spelling a unit inside a template literal.
 */
import { EN_LABELS } from './translations/en.js';
import { LABELS, type LabelKey } from '@attendance/shared';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { formatDuration, type DurationRenderer } from '../apps/web/src/lib/duration.js';

let failures = 0;

function check(label: string, passed: boolean, detail?: string): void {
  if (passed) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}${detail === undefined ? '' : ` — ${detail}`}`);
}

function section(name: string): void {
  console.log(`\n=== ${name} ===`);
}

/** The same `{slot}` substitution `t` performs, over one language's table. */
function renderer(table: Partial<Record<LabelKey, string>>): DurationRenderer {
  return (key, vars) =>
    (table[key] ?? LABELS[key]).replace(/\{(\w+)\}/g, (whole, name: string) =>
      name in vars ? String(vars[name]) : whole,
    );
}

const ms = renderer(LABELS);
const en = renderer(EN_LABELS);

function same(label: string, actual: string, expected: string): void {
  check(`${label} → ${expected}`, actual === expected, `got ${JSON.stringify(actual)}`);
}

section('Bahasa Melayu');
same('426 minit', formatDuration(426, ms), '7j 6m');
same('60 minit', formatDuration(60, ms), '1j');
same('45 minit', formatDuration(45, ms), '45m');
same('1 minit', formatDuration(1, ms), '1m');
same('0, kosong ialah sengkang', formatDuration(0, ms), '—');
same('0, kosong ialah sifar', formatDuration(0, ms, 'zero'), '0m');
same('6000 minit (jumlah bulanan)', formatDuration(6000, ms, 'zero'), '100j');
same('6005 minit', formatDuration(6005, ms, 'zero'), '100j 5m');

section('English');
same('426 minutes', formatDuration(426, en), '7h 6m');
same('60 minutes', formatDuration(60, en), '1h');
same('45 minutes', formatDuration(45, en), '45m');
same('0, empty as dash', formatDuration(0, en), '—');
same('0, empty as zero', formatDuration(0, en, 'zero'), '0m');

section('Nilai luar jangka');
same('negatif', formatDuration(-15, ms), '—');
same('NaN', formatDuration(Number.NaN, ms), '—');
same('Infinity', formatDuration(Number.POSITIVE_INFINITY, ms, 'zero'), '0m');
same('pecahan dibundarkan', formatDuration(89.6, ms), '1j 30m');

section('Label');
for (const key of ['app.duration.hm', 'app.duration.h', 'app.duration.m'] as const) {
  const slots = key === 'app.duration.hm' ? ['{h}', '{m}'] : key === 'app.duration.h' ? ['{h}'] : ['{m}'];
  check(`${key} ada dalam bahasa Melayu dengan ${slots.join(' ')}`, slots.every((s) => LABELS[key].includes(s)));
  const english = EN_LABELS[key];
  check(`${key} ada dalam bahasa Inggeris dengan ${slots.join(' ')}`, english !== undefined && slots.every((s) => english.includes(s)));
  check(`${key} dalam bahasa Inggeris tidak menyebut "j"`, english !== undefined && !/\}j\b/.test(english));
}

section('Tiada unit dieja dalam kod web');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}
const offenders: string[] = [];
for (const file of walk('apps/web/src')) {
  const lines = readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    // `${x}j ` or `${x}j` closing a template: an hour unit written as code.
    if (/\$\{[^}]+\}\}?j[\s`]/.test(line)) offenders.push(`${file}:${String(index + 1)}`);
  });
}
check('tiada `${…}j` dalam apps/web/src', offenders.length === 0, offenders.join(', '));

for (const [file, name] of [
  ['apps/web/src/lib/operations-api.ts', 'formatMinutes'],
  ['apps/web/src/lib/justification-api.ts', 'formatMinutes'],
  ['apps/web/src/lib/reports-api.ts', 'formatHours'],
] as const) {
  check(`${file} tidak lagi mengeksport ${name}`, !readFileSync(file, 'utf8').includes(`export function ${name}(`));
}

console.log(failures === 0 ? '\nSemua lulus' : `\n${String(failures)} semakan GAGAL`);
process.exitCode = failures === 0 ? 0 : 1;
