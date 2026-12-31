/**
 * Data demo hospital: puts a made-up hospital of about sixty staff into this installation for a
 * demonstration, and takes it out again.
 *
 *   semak        (default) what would be kept, removed and added, per table. Writes nothing.
 *   jana         removes the test data, then adds the demo hospital.
 *   sambung      adds the scans from the last run up to now, so a demo days after `jana` still
 *                has a normal day on the dashboard. Run it on the morning of the demo.
 *   buang        removes every demo row and puts back what the demo changed.
 *   kemas        tidies the demo's review queue: duplicate findings out, findings older than a
 *                week answered with a note. jana and sambung do this too.
 *   set-semula   `buang` then `jana`: a fresh demo dated from today.
 *
 * Every command that writes needs `--sahkan` and `--sandaran <file.sql>`: a plain mysqldump of
 * this database made in the last 12 hours (`--umur-sandaran <hours>` to change that). `jana` and
 * `set-semula` also need `--fail-akaun <file>` outside the repository: the demo logins and their
 * passwords, generated now, are written there and nowhere else, not to the console or a log.
 * `--hari-demo YYYY-MM-DD` (jana, set-semula, semak) places leave, room bookings and training
 * sessions from today on around the day the demo is given, up to 14 days ahead.
 * `--storan <folder>` is the server's storage folder, absolute (STORAGE_DIR as the running server
 * resolves it). Demo expense receipts are written under its `receipts` folder and deleted by `buang`.
 * Without it, an absolute STORAGE_DIR is used; a relative one writes no receipts.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/data-demo.mts semak
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/data-demo.mts jana --sahkan \
 *        --sandaran /var/backups/attendance/pra-demo.sql --fail-akaun /root/akaun-demo.txt
 *
 * ## What it keeps, whatever else happens
 *
 * Settings and branding, terminals and the connector (devices, agents, enrolments, mappings,
 * sync state, raw events), integrations (email, SMS, Telegram, API, webhooks, security), every
 * existing account and role, the audit and activity logs, translations, locations, and every
 * staff member tied to an account, a terminal enrolment or a terminal scan, with all their
 * records. Reference tables (leave types, overtime rates, claim types, allowance types, KPI
 * competencies and grades, rooms, work patterns, shifts, holidays) are kept too; the demo adds
 * its own beside them.
 *
 * ## What it removes
 *
 * Every other staff member (the test staff) and what hangs off them, and the test rows of the
 * modules the demo fills: payroll periods, KPI periods, job postings and applicants, offer
 * letters, complaints, training sessions, announcements, company assets and departments that
 * nothing kept refers to. The removal follows the database's own foreign keys (`demo/padam.mts`)
 * and runs in one transaction.
 *
 * ## What it adds, and how it stays apart
 *
 * Every row it adds is listed in `demo_data_rows` (migration 020): that is the mark, nothing on
 * screen says demo. Rows it changes rather than adds (feature switches; the approval chains,
 * only with `--rantaian-demo`) are listed with their previous value. `buang` uses that list and
 * nothing else. The notification dispatcher reads it too and sends nothing about a demo person.
 *
 * Nothing is sent: rows go straight to the database, never through a route, so no notification
 * and no terminal command is raised. To make that a guarantee rather than a promise, the process
 * refuses every outbound connection except to the database host (`demo/guard.ts`), and reports
 * how many it refused.
 */
import { accessSync, closeSync, constants, existsSync, openSync, readSync, realpathSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { demoRefusals, installOutboundGuard } from '../apps/server/src/demo/guard.js';
import { loadEnv, parseDatabaseUrl } from '../apps/server/src/env.js';
import { db, disconnectDb } from '../apps/server/src/db.js';
import { getChain } from '../apps/server/src/hr/approval.js';
import { recomputeDay, recomputeRange } from '../apps/server/src/attendance/engine.js';
import { addDateOnlyDays, dateOnlyFromKey, dateOnlyKey, eachDateOnly, timeOnDateOnly, zonedDateOnly } from '../apps/server/src/time.js';
import { Writer, registry } from './demo/daftar.mts';
import { executeRemoval, planRemoval, tableCount, tableExists, type RemovalPlan } from './demo/padam.mts';
import { PEOPLE } from './demo/data-hospital.mts';
import { RECEIPT_FILES, SETTLE_AFTER_DAYS, SHIFT_TIMES, isDemoReceiptPath, generate, simulateDay, tidyExceptions, type Context, type DemoLoginDetail, type Shift } from './demo/penjana.mts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const command = args[0] && !args[0].startsWith('--') ? args[0] : 'semak';
const flag = (name: string): boolean => args.includes(name);
const option = (name: string): string | null => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] && !args[index + 1]!.startsWith('--') ? (args[index + 1] as string) : null;
};

/**
 * Every command and what runs it. The accepted names are this table's keys, so a command can no
 * longer be dispatched in `main` and refused here: `kemas` was added to `main` but not to the
 * separate list that stood here, and the server answered "Arahan tidak dikenali" (31 Dec 2026).
 * The arrows call function declarations, which are hoisted. Only `semak` writes nothing.
 */
const HANDLERS = {
  semak: () => semak(),
  jana: () => jana(),
  sambung: () => sambung(),
  kemas: () => kemas(),
  buang: () => buang(),
  'set-semula': () => setSemula(),
} satisfies Record<string, () => Promise<void>>;
type CommandName = keyof typeof HANDLERS;
const COMMANDS = Object.keys(HANDLERS) as CommandName[];
const isCommand = (name: string): name is CommandName => (COMMANDS as string[]).includes(name);
if (!isCommand(command)) {
  console.error(`Arahan tidak dikenali: ${command}. Pilih salah satu: ${COMMANDS.join(', ')}.`);
  process.exit(2);
}

const env = loadEnv();
const target = parseDatabaseUrl(env.DATABASE_URL);

// Before the first query: nothing but the database can be reached from this process.
installOutboundGuard((message) => console.warn(message), { allowHosts: [target.host] });

function fail(message: string): never {
  console.error(`\nDITOLAK: ${message}`);
  process.exit(1);
}

/**
 * Where the running server keeps uploads, or null when that cannot be known from here. A relative
 * STORAGE_DIR is resolved against the server's working directory, which this script does not know,
 * so it is not guessed: a receipt written to the wrong folder is one the screen cannot open.
 */
function storageDir(): string | null {
  const given = option('--storan');
  const dir = given ?? (path.isAbsolute(env.STORAGE_DIR) ? env.STORAGE_DIR : null);
  if (dir === null) return null;
  if (!path.isAbsolute(dir)) fail(`--storan mesti laluan mutlak: ${dir}`);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) fail(`Folder storan tidak dijumpai: ${dir}`);
  // Checked before anything is written: a refusal halfway through would leave half a demo behind.
  const receipts = path.join(dir, 'receipts');
  const writable = existsSync(receipts) ? receipts : dir;
  try {
    accessSync(writable, constants.W_OK);
  } catch {
    fail(`Folder storan tidak boleh ditulis oleh pengguna ini: ${writable}. Tiada apa-apa ditulis.`);
  }
  return dir;
}

/** Deletes the receipt files the generator wrote. Only its own names, only under a receipts folder. */
function removeReceiptFiles(items: Array<{ tableName: string; payload: unknown }>): number {
  let removed = 0;
  for (const item of items) {
    if (item.tableName !== RECEIPT_FILES) continue;
    const file = String((item.payload as Record<string, unknown>)['path'] ?? '');
    if (!isDemoReceiptPath(file)) {
      console.warn(`Fail resit dilangkau (nama tidak dijangka): ${file}`);
      continue;
    }
    try {
      unlinkSync(file);
      removed += 1;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`Fail resit tidak dapat dipadam: ${file}`);
    }
  }
  return removed;
}

/** A fresh, complete mysqldump of this very database. */
function checkBackup(file: string | null): void {
  if (!file) fail('--sandaran <fail.sql> diperlukan: sandaran mysqldump pangkalan data ini yang baharu dibuat.');
  if (!existsSync(file) || !statSync(file).isFile()) fail(`Fail sandaran tidak dijumpai: ${file}`);
  const info = statSync(file);
  const maxHours = Number(option('--umur-sandaran') ?? '12');
  const ageHours = (Date.now() - info.mtimeMs) / 3_600_000;
  if (ageHours > maxHours) fail(`Fail sandaran berusia ${ageHours.toFixed(1)} jam; perlu kurang daripada ${String(maxHours)} jam. Buat sandaran baharu.`);
  if (info.size < 1024) fail('Fail sandaran terlalu kecil untuk menjadi sandaran penuh.');
  const read = (position: number, length: number): string => {
    const handle = openSync(file, 'r');
    try {
      const buffer = Buffer.alloc(length);
      const bytes = readSync(handle, buffer, 0, length, position);
      return buffer.subarray(0, bytes).toString('utf8');
    } finally {
      closeSync(handle);
    }
  };
  const head = read(0, 65_536);
  const tail = read(Math.max(0, info.size - 4096), 4096);
  if (!/(MySQL|MariaDB) dump/.test(head)) fail('Fail sandaran bukan output mysqldump (fail .sql biasa, bukan .gz).');
  if (!new RegExp(`Database: ${target.database}\\b`).test(head)) fail(`Fail sandaran bukan untuk pangkalan data ${target.database}.`);
  if (!/Dump completed/.test(tail)) fail('Fail sandaran tidak lengkap (tiada "Dump completed" di hujung).');
  console.log(`Sandaran disahkan: ${file} (${(info.size / 1_048_576).toFixed(1)} MB, ${ageHours.toFixed(1)} jam lalu)`);
}

function checkAccountsFile(file: string | null): string {
  if (!file) fail('--fail-akaun <fail> diperlukan: butiran log masuk akaun demo ditulis ke situ sahaja.');
  const resolved = path.resolve(file);
  const root = realpathSync(ROOT).toLowerCase();
  if (resolved.toLowerCase().startsWith(root + path.sep) || resolved.toLowerCase() === root) {
    fail('--fail-akaun mesti di luar folder repositori, supaya kata laluan tidak boleh termasuk dalam git.');
  }
  if (!existsSync(path.dirname(resolved))) fail(`Folder untuk --fail-akaun tidak wujud: ${path.dirname(resolved)}`);
  return resolved;
}

function requireConfirmation(): void {
  if (!flag('--sahkan')) fail(`"${command}" menulis ke pangkalan data ${target.database}. Tambah --sahkan selepas menyemak "semak".`);
}

// ------------------------------------------------------------------------------- dates

function context(): Context {
  const tz = env.ORG_TIMEZONE;
  const now = new Date();
  const today = zonedDateOnly(now, tz);
  const prevMonthStart = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
  const back = addDateOnlyDays(today, -34);
  const demoKey = option('--hari-demo');
  let demoDay = today;
  if (demoKey !== null) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(demoKey)) fail('--hari-demo mesti dalam bentuk YYYY-MM-DD.');
    demoDay = dateOnlyFromKey(demoKey);
    if (demoDay < today || demoDay > addDateOnlyDays(today, 14)) fail('--hari-demo mesti antara hari ini dan 14 hari lagi.');
  }
  const rosterEnd = addDateOnlyDays(today, 27) > addDateOnlyDays(demoDay, 21) ? addDateOnlyDays(today, 27) : addDateOnlyDays(demoDay, 21);
  return {
    tz,
    now,
    today,
    demoDay,
    windowStart: prevMonthStart < back ? prevMonthStart : back,
    rosterEnd,
    holidays: new Set(),
    replaceChains: flag('--rantaian-demo'),
    storageDir: storageDir(),
    warnings: [],
  };
}

async function loadHolidays(ctx: Context): Promise<void> {
  const rows = await db().holiday.findMany({ where: { date: { gte: ctx.windowStart, lte: ctx.rosterEnd } }, select: { date: true } });
  for (const row of rows) ctx.holidays.add(dateOnlyKey(row.date));
}

// ------------------------------------------------------------------------------- what stays

interface Kept {
  staff: number[];
  reasons: { account: number; enrolment: number; scans: number };
}

// -1 for an empty list: no row has that id, and `x NOT IN (NULL)` would match nothing at all.
const list = (ids: readonly number[]): string => (ids.length === 0 ? '-1' : ids.join(','));

async function numbers(sql: string): Promise<number[]> {
  const rows = await db().$queryRawUnsafe<Array<{ id: number | bigint | null }>>(sql);
  return rows.map((row) => Number(row.id)).filter((id) => Number.isInteger(id) && id > 0);
}

async function keptStaff(demoStaff: Set<number>): Promise<Kept> {
  const account = await numbers('SELECT DISTINCT staffId AS id FROM user_accounts');
  const enrolment = await numbers('SELECT DISTINCT staffId AS id FROM device_enrolments');
  const scans = await numbers('SELECT DISTINCT staffId AS id FROM punches WHERE rawEventId IS NOT NULL OR deviceId IS NOT NULL');
  const all = new Set([...account, ...enrolment, ...scans].filter((id) => !demoStaff.has(id)));
  return {
    staff: [...all],
    reasons: {
      account: account.filter((id) => !demoStaff.has(id)).length,
      enrolment: enrolment.filter((id) => !demoStaff.has(id)).length,
      scans: scans.filter((id) => !demoStaff.has(id)).length,
    },
  };
}

/** Rows of the request tables whose approval trail (no foreign key) goes with them. */
const APPROVAL_SOURCES: Array<{ table: string; module: string }> = [
  { table: 'leave_requests', module: 'leave' },
  { table: 'overtime_requests', module: 'overtime' },
  { table: 'claim_requests', module: 'claim' },
  { table: 'expense_requests', module: 'expenses' },
  { table: 'job_applicants', module: 'applicants' },
];

async function addApprovalTrail(plan: RemovalPlan): Promise<void> {
  for (const source of APPROVAL_SOURCES) {
    const ids = plan.steps.filter((step) => step.table === source.table && step.ids).flatMap((step) => step.ids ?? []);
    if (ids.length === 0) continue;
    const records = await numbers(
      `SELECT id FROM hr_approval_records WHERE module = '${source.module}' AND applicationId IN (${list(ids)})`,
    );
    if (records.length > 0) await planRemoval('hr_approval_records', records, plan);
  }
}

const removedIds = (plan: RemovalPlan, table: string): Set<number> =>
  new Set(plan.steps.filter((step) => step.table === table).flatMap((step) => step.ids ?? []));

/** Test data to clear: everything not kept and not already demo. Reads only. */
async function cleanPlan(kept: Kept, demo: Map<string, number[]>): Promise<RemovalPlan> {
  const plan: RemovalPlan = { removed: new Map(), nulled: new Map(), steps: [] };
  const keptList = list(kept.staff);
  const notDemo = (table: string): string => {
    const ids = demo.get(table) ?? [];
    return ids.length === 0 ? '1=1' : `id NOT IN (${ids.join(',')})`;
  };
  const sets: Array<{ table: string; where: string }> = [
    { table: 'staff', where: `id NOT IN (${keptList})` },
    { table: 'payroll_periods', where: `id NOT IN (SELECT periodId FROM payroll_payslips WHERE staffId IN (${keptList}))` },
    { table: 'kpi_periods', where: `id NOT IN (SELECT periodId FROM kpi_assignments WHERE staffId IN (${keptList}))` },
    { table: 'job_postings', where: `id NOT IN (SELECT postingId FROM job_applicants WHERE staffId IN (${keptList}))` },
    { table: 'job_applicants', where: `(staffId IS NULL OR staffId NOT IN (${keptList}))` },
    { table: 'offer_letters', where: `(applicantId IS NULL OR applicantId NOT IN (SELECT id FROM job_applicants WHERE staffId IN (${keptList})))` },
    { table: 'complaints', where: `(complainantStaffId IS NULL OR complainantStaffId NOT IN (${keptList})) AND (accusedStaffId IS NULL OR accusedStaffId NOT IN (${keptList}))` },
    { table: 'training_sessions', where: `id NOT IN (SELECT sessionId FROM training_attendees WHERE staffId IN (${keptList}))` },
    { table: 'announcements', where: `id NOT IN (SELECT announcementId FROM announcement_acks WHERE staffId IN (${keptList}))` },
    { table: 'company_assets', where: `id NOT IN (SELECT assetId FROM asset_loans WHERE staffId IN (${keptList}))` },
  ];
  for (const set of sets) {
    if (!(await tableExists(set.table))) continue;
    const ids = await numbers(`SELECT id FROM \`${set.table}\` WHERE ${set.where} AND ${notDemo(set.table)}`);
    if (ids.length > 0) await planRemoval(set.table, ids, plan);
  }
  // Departments nothing that stays refers to.
  const fks = await db().$queryRawUnsafe<Array<{ t: string; c: string }>>(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = 'departments' AND TABLE_NAME <> 'departments'`,
  );
  const used = new Set<number>();
  for (const fk of fks) {
    const gone = removedIds(plan, fk.t);
    const rows = await db().$queryRawUnsafe<Array<{ id: number; v: number }>>(`SELECT id, \`${fk.c}\` AS v FROM \`${fk.t}\` WHERE \`${fk.c}\` IS NOT NULL`);
    for (const row of rows) if (!gone.has(Number(row.id))) used.add(Number(row.v));
  }
  const departments = await db().department.findMany({ select: { id: true, parentId: true } });
  let grew = true;
  while (grew) {
    grew = false;
    for (const dept of departments) {
      if (used.has(dept.id) && dept.parentId !== null && !used.has(dept.parentId)) {
        used.add(dept.parentId);
        grew = true;
      }
    }
  }
  const demoDepts = new Set(demo.get('departments') ?? []);
  const unused = departments.map((dept) => dept.id).filter((id) => !used.has(id) && !demoDepts.has(id));
  if (unused.length > 0) await planRemoval('departments', unused, plan);
  await addApprovalTrail(plan);
  return plan;
}

/** Everything the registry lists, with what goes with it. Reads only. */
async function demoPlan(demo: Map<string, number[]>): Promise<RemovalPlan> {
  const plan: RemovalPlan = { removed: new Map(), nulled: new Map(), steps: [] };
  // Requests a presenter added to a demo person during the demo go with that person; their
  // approval trail has no foreign key, so it is collected here.
  const demoStaff = demo.get('staff') ?? [];
  if (demoStaff.length > 0) {
    for (const source of APPROVAL_SOURCES.filter((item) => item.table !== 'job_applicants')) {
      const ids = await numbers(`SELECT id FROM \`${source.table}\` WHERE staffId IN (${list(demoStaff)})`);
      if (ids.length > 0) await planRemoval(source.table, ids, plan);
    }
  }
  for (const [table, ids] of demo) {
    if (table.includes('#') || !(await tableExists(table))) continue;
    await planRemoval(table, ids, plan);
  }
  await addApprovalTrail(plan);
  return plan;
}

// ------------------------------------------------------------------------------- report

async function report(title: string, removal: RemovalPlan, added: Map<string, number>): Promise<void> {
  const tables = new Set<string>([
    ...removal.removed.keys(),
    ...removal.nulled.keys(),
    ...added.keys(),
    'settings', 'devices', 'device_enrolments', 'raw_events', 'user_accounts', 'roles', 'audit_logs', 'activity_logs', 'translation_values',
  ]);
  const rows: string[][] = [];
  for (const table of [...tables].sort()) {
    if (table.includes('#') || !(await tableExists(table))) continue;
    const now = await tableCount(table);
    const gone = removal.removed.get(table) ?? 0;
    const add = added.get(table) ?? 0;
    const nulled = removal.nulled.get(table) ?? 0;
    rows.push([table, String(now), String(Math.max(0, now - gone)), String(gone), String(add), nulled > 0 ? `${String(nulled)} rujukan dikosongkan` : '']);
  }
  const head = ['Jadual', 'Sekarang', 'Dikekalkan', 'Dibuang', 'Ditambah', 'Catatan'];
  const widths = head.map((label, index) => Math.max(label.length, ...rows.map((row) => (row[index] ?? '').length)));
  const line = (cells: string[]): string => cells.map((cell, index) => (index === 0 || index === 5 ? cell.padEnd(widths[index] ?? 0) : cell.padStart(widths[index] ?? 0))).join('  ');
  console.log(`\n${title}`);
  console.log(line(head));
  console.log(widths.map((width) => '-'.repeat(width)).join('  '));
  for (const row of rows) console.log(line(row));
}

async function describeChains(): Promise<void> {
  console.log('\nRantaian kelulusan sedia ada:');
  for (const module of ['leave', 'overtime', 'claim', 'expenses', 'applicants'] as const) {
    const chain = await getChain(module);
    const text = chain.length === 0 ? 'tiada peringkat (sesiapa yang ada kebenaran boleh meluluskan)' : chain.map((rung) => `P${String(rung.level)}: ${rung.approverLabel}`).join(' → ');
    console.log(`  ${module.padEnd(10)} ${text}`);
  }
  console.log(
    flag('--rantaian-demo')
      ? '  --rantaian-demo: rantaian leave/overtime/claim/expenses akan diganti dengan Penyelia Jabatan → Pegawai Sumber Manusia, dan dipulihkan oleh "buang".'
      : '  Rantaian tidak diubah. Jika ia menamakan akaun tertentu, hanya akaun itu boleh meluluskan permohonan demo (lihat --rantaian-demo).',
  );
}

// ------------------------------------------------------------------------------- commands

async function semak(): Promise<void> {
  const { added: demo } = await registry();
  const demoStaff = new Set(demo.get('staff') ?? []);
  const kept = await keptStaff(demoStaff);
  console.log(`Pangkalan data: ${target.database} di ${target.host}`);
  console.log(`Data demo sedia ada: ${demoStaff.size > 0 ? `${String([...demo.values()].reduce((sum, ids) => sum + ids.length, 0))} baris (${String(demoStaff.size)} staf)` : 'tiada'}`);
  console.log(`Staf dikekalkan: ${String(kept.staff.length)} (akaun ${String(kept.reasons.account)}, pendaftaran terminal ${String(kept.reasons.enrolment)}, imbasan terminal ${String(kept.reasons.scans)})`);
  if (demoStaff.size > 0) await report('Jika "buang" dijalankan sekarang:', await demoPlan(demo), new Map());
  const clean = await cleanPlan(kept, demo);
  const ctx = context();
  await loadHolidays(ctx);
  const dry = new Writer(true);
  await generate(dry, ctx);
  await report(`Jika "jana" dijalankan sekarang (data bertarikh ${dateOnlyKey(ctx.windowStart)} hingga ${dateOnlyKey(ctx.today)}, hari demo ${dateOnlyKey(ctx.demoDay)}, jadual hingga ${dateOnlyKey(ctx.rosterEnd)}, resit ${ctx.storageDir === null ? 'TIDAK dijana' : path.join(ctx.storageDir, 'receipts')}):`, clean, dry.added);
  await describeChains();
  if (ctx.warnings.length > 0) {
    console.log('\nPerubahan suis ciri dan amaran:');
    for (const warning of ctx.warnings) console.log(`  - ${warning}`);
  }
  console.log('\nTiada apa-apa ditulis. Bilangan "Ditambah" bagi rekod kehadiran dan slip gaji ialah anggaran.');
}

async function buang(): Promise<void> {
  const { added: demo, changed } = await registry();
  const total = [...demo.values()].reduce((sum, ids) => sum + ids.length, 0) + changed.length;
  if (total === 0) {
    console.log('Tiada data demo untuk dibuang.');
    return;
  }
  const plan = await demoPlan(demo);
  await report('Membuang data demo:', plan, new Map());
  await db().$transaction(
    async (tx) => {
      await executeRemoval(plan, tx);
      for (const item of changed) {
        const payload = item.payload as Record<string, unknown>;
        if (item.tableName === 'hr_module_settings') {
          await tx.hrModuleSetting.updateMany({ where: { id: item.rowId }, data: { value: String(payload['value'] ?? '') } });
        } else if (item.tableName === 'hr_approval_levels#lama') {
          await tx.hrApprovalLevel.deleteMany({ where: { module: String(payload['module']), level: Number(payload['level']) } });
          await tx.hrApprovalLevel.create({
            data: {
              id: item.rowId,
              module: String(payload['module']),
              level: Number(payload['level']),
              approverAccountId: (payload['approverAccountId'] as number | null) ?? null,
              approverRoleId: (payload['approverRoleId'] as number | null) ?? null,
              active: payload['active'] !== false,
              note: (payload['note'] as string | null) ?? null,
            },
          });
        }
      }
      await tx.demoDataRow.deleteMany({});
    },
    { timeout: 900_000, maxWait: 60_000 },
  );
  await clampIdCursors();
  // After the commit: a file deleted inside a transaction that then rolled back could not come back.
  const files = removeReceiptFiles(changed);
  const settings = changed.filter((item) => item.tableName !== RECEIPT_FILES).length;
  console.log(`Data demo dibuang. ${String(settings)} tetapan dipulihkan kepada nilai asal; ${String(files)} fail resit dipadam.`);
}

async function clean(): Promise<void> {
  const { added: demo } = await registry();
  const kept = await keptStaff(new Set(demo.get('staff') ?? []));
  const plan = await cleanPlan(kept, demo);
  if (plan.steps.length === 0) {
    console.log('Tiada data ujian untuk dibuang.');
    return;
  }
  await report('Membuang data ujian (dalam satu transaksi):', plan, new Map());
  await db().$transaction(async (tx) => executeRemoval(plan, tx), { timeout: 900_000, maxWait: 60_000 });
}

function writeAccounts(file: string, logins: DemoLoginDetail[]): void {
  const lines = [
    `Akaun demo untuk ${target.database}, dijana ${new Date().toISOString()}.`,
    'SULIT: jangan kongsi, jangan salin ke chat atau git. Padam fail ini selepas demo.',
    'Akaun admin memerlukan kod 2FA: dalam aplikasi pengesah (Google Authenticator atau seumpamanya)',
    'pilih "Masukkan kunci persediaan" dan taip Kunci 2FA di bawah, atau buka URI 2FA.',
    '',
  ];
  for (const login of logins) {
    lines.push(`[${login.login.toUpperCase()}] ${login.role} — ${login.name}`);
    lines.push(`  Emel        : ${login.email}`);
    lines.push(`  Kata laluan : ${login.password}`);
    if (login.totpSecret) {
      lines.push(`  Kunci 2FA   : ${login.totpSecret}`);
      lines.push(`  URI 2FA     : ${login.otpauthUrl ?? ''}`);
    } else {
      lines.push('  2FA         : tidak perlu (akaun ruang staf)');
    }
    lines.push('');
  }
  writeFileSync(file, lines.join('\n'), { encoding: 'utf8', mode: 0o600 });
}

/**
 * Moves the automatic rebuild's cursor past the demo scans, when no real scan is waiting before
 * them: the demo days are already computed, and a second pass would only mark staff whose shift
 * has not started yet as absent. A real scan waiting is never skipped: then nothing moves.
 */
async function settleScanCursor(demoStaff: number[]): Promise<void> {
  const KEY = 'attendance.auto.punchCursor';
  const row = await db().setting.findUnique({ where: { key: KEY } });
  if (!row || typeof row.value !== 'number') return;
  const cursor = row.value;
  const head = await db().punch.findFirst({ where: { staffId: { in: demoStaff } }, orderBy: { id: 'desc' }, select: { id: true } });
  if (!head || head.id <= cursor) return;
  const waiting = await db().punch.count({ where: { id: { gt: cursor, lte: head.id }, staffId: { notIn: demoStaff } } });
  if (waiting > 0) return;
  await db().setting.updateMany({ where: { key: KEY, value: { equals: cursor } }, data: { value: head.id } });
}

/**
 * Brings the workers' id cursors back within the rows that are left.
 *
 * The scan and exception workers remember the last id they handled. After the demo rows go, that
 * id can be higher than any row left; a database that resets its id counter on restart (MariaDB,
 * older MySQL) would then hand new real rows ids below the cursor, and the workers would never
 * see them. Lowering a cursor to the highest id left skips nothing: there is nothing above it.
 */
async function clampIdCursors(): Promise<void> {
  const cursors: Array<{ key: string; table: string }> = [
    { key: 'attendance.auto.punchCursor', table: 'punches' },
    { key: 'notify.exceptionCursor', table: 'attendance_exceptions' },
  ];
  for (const { key, table } of cursors) {
    const row = await db().setting.findUnique({ where: { key } });
    if (!row || typeof row.value !== 'number') continue;
    const [top] = await db().$queryRawUnsafe<Array<{ id: number | bigint | null }>>(`SELECT MAX(id) AS id FROM \`${table}\``);
    const highest = Number(top?.id ?? 0);
    if (row.value > highest) await db().setting.updateMany({ where: { key, value: { equals: row.value } }, data: { value: highest } });
  }
}

async function jana(): Promise<void> {
  const accountsFile = checkAccountsFile(option('--fail-akaun'));
  const before = await registry();
  if (before.added.size > 0 || before.changed.length > 0) {
    console.log('Data demo daripada larian sebelumnya dijumpai; dibuang dahulu supaya larian ini bermula bersih.');
    await buang();
  }
  await clean();
  const ctx = context();
  await loadHolidays(ctx);
  const writer = new Writer(false);
  console.log('\nMenambah data demo...');
  const started = Date.now();
  const { logins, staffIds } = await generate(writer, ctx);
  writeAccounts(accountsFile, logins);
  await settleScanCursor(staffIds);
  await tidy(ctx);
  const listed = (await registry()).added;
  await report('Ditambah (seperti tersenarai dalam demo_data_rows):', { removed: new Map(), nulled: new Map(), steps: [] }, new Map([...listed].map(([table, ids]) => [table, ids.length])));
  for (const warning of ctx.warnings) console.log(`  Amaran: ${warning}`);
  console.log(`\nSiap dalam ${String(Math.round((Date.now() - started) / 1000))} saat. ${String(logins.length)} akaun demo; butiran log masuk ditulis ke ${accountsFile}.`);
}

/** The demo HR account, which answers the demo's findings; null if the demo has none. */
async function demoHrAccount(accountIds: number[]): Promise<number | null> {
  if (accountIds.length === 0) return null;
  const found = await db().userAccount.findFirst({
    where: { id: { in: accountIds }, role: { name: { startsWith: 'Pegawai Sumber Manusia' } } },
    select: { id: true },
  });
  return found?.id ?? null;
}

/** Duplicates out, findings older than a week answered. Shared by jana, sambung and kemas. */
async function tidy(ctx: Context): Promise<void> {
  const { added: demo } = await registry();
  const demoStaff = demo.get('staff') ?? [];
  const result = await tidyExceptions(demoStaff, await demoHrAccount(demo.get('user_accounts') ?? []), ctx.today, ctx.now, ctx.tz);
  console.log(
    `Rekod bermasalah demo: ${String(result.duplicates)} baris berganda dibuang, ${String(result.settled)} dapatan lebih ${String(SETTLE_AFTER_DAYS)} hari diselesaikan dengan catatan, ${String(result.open)} masih terbuka.`,
  );
}

async function kemas(): Promise<void> {
  const { added: demo } = await registry();
  if ((demo.get('staff') ?? []).length === 0) fail('Tiada data demo. Jalankan "jana" dahulu.');
  const ctx = context();
  await tidy(ctx);
}

async function sambung(): Promise<void> {
  const ctx = context();
  await loadHolidays(ctx);
  const { added: demo } = await registry();
  const demoStaff = demo.get('staff') ?? [];
  if (demoStaff.length === 0) fail('Tiada data demo. Jalankan "jana" dahulu.');
  const staff = await db().staff.findMany({ where: { id: { in: demoStaff } }, select: { id: true, employeeNo: true } });
  const last = await db().punch.findFirst({ where: { staffId: { in: demoStaff }, source: 'terminal' }, orderBy: { punchAt: 'desc' }, select: { punchAt: true } });
  if (!last) fail('Tiada imbasan demo untuk disambung.');
  const cutoff = last.punchAt;
  const fromDay = addDateOnlyDays(zonedDateOnly(cutoff, ctx.tz), -1);
  const shifts = await db().shift.findMany({ where: { id: { in: demo.get('shifts') ?? [] } }, include: { workPattern: { include: { timeBlocks: true } } } });
  const shiftOf = new Map<number, Shift>();
  for (const shift of shifts) {
    const start = shift.workPattern.timeBlocks[0]?.startTime;
    const found = (Object.entries(SHIFT_TIMES) as Array<[Shift | 'O', { start: string }]>).find(([code, times]) => code !== 'O' && times.start === start);
    if (found) shiftOf.set(shift.id, found[0] as Shift);
  }
  const rows: object[] = [];
  for (const member of staff) {
    const index = Number(member.employeeNo.replace(/^\D+/, '')) - 1001;
    const person = PEOPLE[index];
    if (!person) continue;
    const roster = await db().rosterEntry.findMany({ where: { staffId: member.id, workDate: { gte: fromDay, lte: ctx.today } } });
    const byDay = new Map(roster.map((entry) => [dateOnlyKey(entry.workDate), entry]));
    for (const date of eachDateOnly(fromDay, ctx.today)) {
      const entry = byDay.get(dateOnlyKey(date));
      let shift: Shift | 'O' | null = null;
      if (entry) shift = entry.entryType === 'work' && entry.shiftId !== null ? (shiftOf.get(entry.shiftId) ?? null) : null;
      else if (person.mode === 'O' && date.getUTCDay() !== 0 && date.getUTCDay() !== 6 && !ctx.holidays.has(dateOnlyKey(date))) shift = 'O';
      if (shift === null) continue;
      for (const scan of simulateDay(index, person, date, shift, ctx).scans) {
        if (scan.at > cutoff && scan.at <= ctx.now) {
          rows.push({ staffId: member.id, punchAt: scan.at, source: 'terminal', method: 'face', direction: scan.direction, suppressed: false });
        }
      }
    }
  }
  const writer = new Writer(false);
  await writer.many('punches', 'punch', rows);
  await writer.listWhere('punches', `staffId IN (${list(demoStaff)})`);
  const yesterday = addDateOnlyDays(ctx.today, -1);
  if (fromDay <= yesterday) await recomputeRange(fromDay, yesterday, demoStaff);
  const today = await db().rosterEntry.findMany({ where: { staffId: { in: demoStaff }, workDate: ctx.today } });
  const todayOf = new Map(today.map((entry) => [entry.staffId, entry]));
  for (const member of staff) {
    const entry = todayOf.get(member.id);
    const shift = entry?.entryType === 'work' && entry.shiftId !== null ? shiftOf.get(entry.shiftId) : entry ? null : 'O';
    const started = !shift || timeOnDateOnly(ctx.today, SHIFT_TIMES[shift].start, ctx.tz) <= ctx.now;
    if (started) await recomputeDay(member.id, ctx.today, ctx.holidays.has(dateOnlyKey(ctx.today)));
    else await db().attendanceRecord.deleteMany({ where: { staffId: member.id, workDate: ctx.today } });
  }
  await writer.listWhere('attendance_records', `staffId IN (${list(demoStaff)})`);
  await writer.listWhere('attendance_exceptions', `staffId IN (${list(demoStaff)})`);
  await settleScanCursor(demoStaff);
  await tidy(ctx);
  console.log(`Disambung: ${String(rows.length)} imbasan baharu dari ${cutoff.toISOString()} hingga sekarang; kehadiran ${dateOnlyKey(fromDay)} hingga ${dateOnlyKey(ctx.today)} dikira semula.`);
}

// ------------------------------------------------------------------------------- main

async function setSemula(): Promise<void> {
  checkAccountsFile(option('--fail-akaun'));
  await buang();
  await jana();
}

async function main(): Promise<void> {
  if (!(await tableExists('demo_data_rows'))) fail('Jadual demo_data_rows tiada. Jalankan migrasi 020-data-demo.sql dahulu.');
  if (command !== 'semak') {
    requireConfirmation();
    checkBackup(option('--sandaran'));
  }
  await HANDLERS[command as CommandName]();
  const refused = demoRefusals();
  console.log(`\nSambungan keluar yang disekat sepanjang larian: ${String(refused)}${refused === 0 ? ' (tiada percubaan menghubungi mana-mana pihak luar)' : ''}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? (error.stack ?? error.message) : error);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
