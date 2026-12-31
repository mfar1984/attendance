/**
 * Laptop rehearsal of the production demo install, on a database of its own: `attendance_demo`.
 *
 * The same steps as on the production server, in the same order, against a copy:
 *
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts pulih backups/<dump-pra-005>.sql
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts migrasi
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts sandaran .demo/pra-demo.sql
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts data semak
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts data jana --sahkan --sandaran .demo/pra-demo.sql --fail-akaun <luar-repo>
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts mula
 *   node node_modules/tsx/dist/cli.mjs scripts/demo/raptai.mts terjemahan     (pelayan sedang hidup)
 *
 * `data` runs `scripts/data-demo.mts` with the rehearsal environment (`lib.mts`): DEMO_MODE on,
 * so the copy's settings (mail relay, Telegram, terminals) cannot be reached whatever they say.
 * `mula` starts the server on port 8180 with the built web app, beside the dev server on 8080.
 * `terjemahan` is the production translation step: it reads the public label list from the running
 * server (which registers labels added since), then fills only the missing English text, leaving
 * every Alih Bahasa edit as it is.
 */
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { DEMO_URL, ROOT, demoEnv, dumpDemoTo, ensureDemoDir, loadIntoDemo, recreateDemoDatabase, tsxCli } from './lib.mts';

const [step, ...rest] = process.argv.slice(2);

function migrations(): string[] {
  const dir = join(ROOT, 'apps', 'server', 'prisma', 'migrations');
  return readdirSync(dir)
    .filter((name) => /^\d{3}-.*\.sql$/.test(name) && Number(name.slice(0, 3)) >= 5)
    .sort()
    .map((name) => join(dir, name));
}

switch (step) {
  case 'pulih': {
    const file = rest[0];
    if (!file) throw new Error('Beri fail sandaran: pulih <fail.sql>');
    // A dump with its own USE or CREATE DATABASE would write wherever it names, not into the copy.
    if (/^(USE |CREATE DATABASE)/m.test(readFileSync(file, 'utf8'))) throw new Error('Fail sandaran menamakan pangkalan datanya sendiri (USE/CREATE DATABASE); ditolak.');
    ensureDemoDir();
    recreateDemoDatabase();
    loadIntoDemo(file);
    console.log(`attendance_demo dipulihkan daripada ${file}`);
    break;
  }
  case 'migrasi': {
    for (const file of migrations()) {
      loadIntoDemo(file);
      console.log(`  migrasi ${file.split(/[\\/]/).at(-1) ?? file}`);
    }
    break;
  }
  case 'sandaran': {
    const file = rest[0];
    if (!file) throw new Error('Beri nama fail: sandaran <fail.sql>');
    dumpDemoTo(file);
    console.log(`Sandaran attendance_demo: ${file}`);
    break;
  }
  case 'data': {
    const result = spawnSync(process.execPath, [tsxCli(), join(ROOT, 'scripts', 'data-demo.mts'), ...rest], {
      env: demoEnv(),
      stdio: 'inherit',
      cwd: ROOT,
    });
    process.exitCode = result.status ?? 1;
    break;
  }
  case 'mula': {
    const child = spawn(process.execPath, [tsxCli(), join(ROOT, 'apps', 'server', 'src', 'main.ts')], {
      env: demoEnv(),
      stdio: 'inherit',
      cwd: join(ROOT, 'apps', 'server'),
    });
    console.log(`Pelayan raptai: ${DEMO_URL}`);
    child.on('exit', (code) => {
      process.exitCode = code ?? 0;
    });
    break;
  }
  case 'terjemahan': {
    const reply = await fetch(`${DEMO_URL}/api/translations/public?locale=en`);
    if (!reply.ok) throw new Error(`Pelayan raptai menjawab ${reply.status}; jalankan 'mula' dahulu.`);
    await reply.arrayBuffer();
    const result = spawnSync(process.execPath, [tsxCli(), join(ROOT, 'scripts', 'seed-translations.mts'), 'en', '--tambah-sahaja'], {
      env: demoEnv(),
      stdio: 'inherit',
      cwd: ROOT,
    });
    process.exitCode = result.status ?? 1;
    break;
  }
  default:
    console.error('Langkah: pulih <fail.sql> | migrasi | sandaran <fail.sql> | data <arahan data-demo> | mula | terjemahan');
    process.exitCode = 2;
}
