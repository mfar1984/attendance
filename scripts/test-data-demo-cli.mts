/**
 * `scripts/data-demo.mts` from the command line, as an operator runs it.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-data-demo-cli.mts
 *
 * `kemas` was dispatched in `main` but missing from the list of accepted names, so the server
 * refused it as "Arahan tidak dikenali" (31 Dec 2026). The other tests called the functions
 * behind the commands directly and never the script, so none of them could see it. This one runs
 * the script as a child process: every command named in its header is accepted; an unknown one is
 * refused; every writing command stops at the missing --sahkan; `kemas`, given a backup, reaches its
 * own check; `semak` runs to the end. Against the dev database, which holds no demo data: nothing
 * here writes, and the steps that could are skipped if demo data is found.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'data-demo.mts');
const TSX = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');

/** The script, run the way the server block runs it. */
function run(...args: string[]): { code: number | null; out: string } {
  const result = spawnSync(process.execPath, ['--env-file=.env', TSX, SCRIPT, ...args], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, RUN_WORKERS: 'false' },
    timeout: 120_000,
  });
  return { code: result.status, out: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv, parseDatabaseUrl } = await import('../apps/server/src/env.js');
const prisma = db();
const database = parseDatabaseUrl(loadEnv().DATABASE_URL).database;
const registryRows = async () => prisma.demoDataRow.count();
const before = await registryRows();
const fixture = path.join(tmpdir(), `ujian-data-demo-cli-${String(Date.now())}.sql`);

try {
  // ------------------------------------------------------------------ names in the header
  console.log('\nArahan yang disebut dalam pengepala skrip');
  const header = readFileSync(SCRIPT, 'utf8').split(/\r?\n/).slice(0, 40);
  const documented = header
    .map((line) => /^ \*   ([a-z][a-z-]+) {2,}\S/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);
  check('pengepala menyenaraikan enam arahan', documented, ['semak', 'jana', 'sambung', 'buang', 'kemas', 'set-semula']);

  const unknown = run('tiada-arahan');
  check('arahan tidak dikenali: kod keluar 2', unknown.code, 2);
  check('arahan tidak dikenali: mesej', unknown.out.includes('Arahan tidak dikenali: tiada-arahan'), true);
  const offered = /Pilih salah satu: ([^.]+)\./.exec(unknown.out)?.[1]?.split(', ') ?? [];
  check('senarai yang ditawarkan = arahan dalam pengepala', [...offered].sort(), [...documented].sort());

  // ------------------------------------------------------------------ every writing command is accepted
  console.log('\nSetiap arahan yang menulis diterima, kemudian berhenti pada --sahkan');
  for (const name of documented.filter((item) => item !== 'semak')) {
    const result = run(name);
    check(`${name}: diterima (bukan "tidak dikenali") dan berhenti pada --sahkan`, [
      result.code,
      result.out.includes('Arahan tidak dikenali'),
      result.out.includes(`"${name}" menulis ke pangkalan data ${database}`),
    ], [1, false, true]);
  }

  // ------------------------------------------------------------------ kemas reaches its own code
  console.log('\nkemas dengan sandaran: sampai ke semakannya sendiri');
  if (before > 0) {
    console.log('  (dilangkau: pangkalan data ini ada data demo, dan kemas akan menulis)');
  } else {
    // Shaped like a mysqldump of this database, so the backup check passes and `kemas` itself runs.
    const padding = Array.from({ length: 40 }, (_, index) => `-- baris pelapik ujian ${String(index)}`).join('\n');
    writeFileSync(fixture, `-- MySQL dump 10.13  Distrib 8.0\n--\n-- Host: localhost    Database: ${database}\n${padding}\n-- Dump completed on 2026-12-31 12:00:00\n`);
    const kemas = run('kemas', '--sahkan', '--sandaran', fixture);
    check('kemas: sandaran diterima', kemas.out.includes('Sandaran disahkan'), true);
    check('kemas: berhenti pada "Tiada data demo" (fungsi kemas sendiri), kod 1', [kemas.code, kemas.out.includes('Tiada data demo. Jalankan "jana" dahulu.')], [1, true]);
  }

  // ------------------------------------------------------------------ semak runs to the end
  console.log('\nsemak berjalan hingga tamat');
  const semak = run('semak');
  check('semak: kod keluar 0', semak.code, 0);
  check('semak: laporan dan semakan sambungan keluar', [semak.out.includes(`Pangkalan data: ${database}`), semak.out.includes('Sambungan keluar yang disekat sepanjang larian: 0')], [true, true]);

  check('tiada baris demo ditambah atau dibuang oleh ujian ini', await registryRows(), before);
} finally {
  rmSync(fixture, { force: true });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
