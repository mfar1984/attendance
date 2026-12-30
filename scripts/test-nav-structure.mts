/**
 * The sidebar regrouping lost no screen, no address and no permission key.
 *
 *   node node_modules/tsx/dist/cli.mjs scripts/test-nav-structure.mts
 *
 * Pure: reads `NAV_GROUPS`, the permission matrix and the router source, and needs no database,
 * no server and no browser.
 *
 * ## Why this has to be a test and not a review
 *
 * The rail went from ten groups under department headings to ten groups under three headings by
 * how often the work is done, and twelve rows changed name. Every address had to survive — saved
 * links, bookmarks, the setup checklist and the alert bell all point at them — and every row had
 * to keep the permission keys that hide it, or a role would lose a screen with nothing failing.
 * `tsc` sees none of that: a route dropped from the nav still compiles, it just has no way in.
 *
 * `BEFORE` is the address → keys list of the nav as it stood before the regrouping, extracted from
 * the committed file rather than typed, so the comparison is against what really shipped.
 */
import { APPROVAL_QUEUE_SCREEN, APPROVAL_QUEUES, groupByDomain } from '@attendance/shared';
import { readFileSync } from 'node:fs';

import { PERMISSION_SECTIONS } from '../apps/server/src/auth/permissions.js';
import { NAV_GROUPS, itemPaths, navOwner, visibleGroups } from '../apps/web/src/lib/nav.js';

let failures = 0;

function check(label: string, passed: boolean): void {
  if (passed) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}`);
}

function section(name: string): void {
  console.log(`\n=== ${name} ===`);
}

const BEFORE: Array<[string, string[]]> = [
  ['/', ['dashboard']],
  ['/kehadiran/monitor', ['attendance.monitor']],
  ['/kehadiran/rekod', ['attendance.records']],
  ['/kehadiran/log-scan', ['attendance.rawLog']],
  ['/kehadiran/pengecualian', ['attendance.exceptions']],
  ['/kehadiran/justifikasi', ['attendance.justifications']],
  ['/staf', ['staff.directory']],
  ['/staf/terminal', ['staff.mapping']],
  ['/staf/import', ['staff.import']],
  ['/staf/biometrik', ['staff.biometrics']],
  ['/staf/pemetaan', ['staff.mapping']],
  ['/staf/jabatan', ['staff.departments', 'staff.locations']],
  // Pusingan 3B: the chart reads the directory's grant; checklists have screens of their own.
  ['/staf/carta', ['staff.directory']],
  ['/staf/mula-berhenti', ['staff.checklists']],
  ['/staf/mula-berhenti/templat', ['staff.checklistTemplates']],
  // Pusingan 4A: complaints, room booking and training, each in an existing group.
  ['/staf/aduan', ['staff.complaints']],
  ['/staf/aduan/tetapan', ['staff.complaintSettings']],
  // Agent 4: staff records, one row under Staf with a tab per screen.
  ['/staf/rekod', ['staff.documents']],
  ['/staf/rekod/tarikh-tamat', ['staff.records']],
  ['/staf/rekod/insurans', ['staff.records']],
  ['/staf/rekod/aset', ['staff.assets']],
  ['/staf/rekod/pengumuman', ['staff.announcements']],
  ['/jadual/bilik', ['schedule.roomBookings']],
  ['/jadual/bilik/senarai', ['schedule.rooms']],
  ['/hr/latihan', ['hr.training']],
  ['/hr/latihan/sijil', ['hr.certificates']],
  ['/hr/latihan/kursus', ['hr.trainingCourses']],
  ['/hr/latihan/laporan', ['hr.training']],
  ['/jadual/shift', ['schedule.workPatterns', 'schedule.shifts']],
  ['/jadual/kalendar', ['schedule.roster']],
  ['/jadual/cuti-umum', ['schedule.holidays']],
  ['/jadual/permohonan', ['schedule.leave']],
  ['/jadual/permohonan/tetapan', ['schedule.leave']],
  // Agent 2 (syif dan cuti): tabs of existing rows only.
  ['/jadual/permohonan/kalendar', ['schedule.leave']],
  ['/jadual/permohonan/ganti', ['schedule.leave']],
  ['/jadual/shift/peraturan', ['schedule.workPatterns', 'schedule.roster']],
  ['/staf/pukal', ['staff.bulkUpdate']],
  ['/hr/permohonan/lebih-masa', ['hr.overtime']],
  ['/hr/permohonan/lebih-masa/tetapan', ['hr.overtime']],
  ['/hr/permohonan/tuntutan', ['hr.claims']],
  ['/hr/permohonan/perbelanjaan', ['hr.expenses']],
  ['/hr/permohonan/tuntutan/tetapan', ['hr.claims']],
  ['/hr/permohonan/perbelanjaan/tetapan', ['hr.expenses']],
  ['/hr/pengambilan/iklan', ['hr.career']],
  ['/hr/pengambilan/pemohon', ['hr.applicants']],
  ['/hr/pengambilan/arkib', ['hr.careerArchive']],
  ['/hr/pengambilan/tetapan', ['hr.careerSettings']],
  ['/hr/pengambilan/surat-tawaran', ['hr.offerLetters']],
  ['/hr/pengambilan/surat-tawaran/templat', ['hr.offerTemplates']],
  ['/hr/kpi/penugasan', ['hr.kpiAssignments']],
  ['/hr/kpi/semakan', ['hr.kpiReviews']],
  ['/hr/kpi/keputusan', ['hr.kpiResults']],
  ['/hr/kpi/templat', ['hr.kpiTemplates']],
  ['/hr/kpi/tempoh', ['hr.kpiPeriods']],
  ['/hr/kpi/tetapan', ['hr.kpiSettings']],
  ['/hr/payroll/tempoh', ['hr.payrollPeriods']],
  ['/hr/payroll/tetapan', ['hr.payrollSettings']],
  // AGENT 3 — gaji berkanun: two tabs added to the Proses Gaji row (no new row).
  ['/hr/payroll/berkanun', ['hr.statutory']],
  ['/hr/payroll/fail', ['hr.statutoryFiles']],
  ['/hr/payroll/elaun', ['hr.allowances']],
  ['/hr/payroll/bonus', ['hr.bonuses']],
  ['/hr/payroll/komisen', ['hr.commissions']],
  ['/hr/payroll/pinjaman', ['hr.loans']],
  ['/hr/payroll/pendahuluan', ['hr.advances']],
  ['/laporan/bulanan', ['reports.monthly']],
  ['/laporan/payroll', ['reports.payroll']],
  ['/laporan/penjana', ['reports.builder']],
  [
    '/tetapan/umum',
    ['settings.general', 'settings.translation', 'settings.backup', 'settings.maintenance'],
  ],
  ['/tetapan/peranti', ['settings.devices']],
  [
    '/tetapan/integrasi',
    [
      'settings.integration.email',
      'settings.integration.sms',
      'settings.integration.telegram',
      'settings.integration.api',
      'settings.security',
      'settings.integration.holidays',
    ],
  ],
  ['/tetapan/pengguna', ['settings.users.admin', 'settings.users.staff']],
  ['/tetapan/peranan', ['settings.roles']],
  ['/tetapan/log', ['settings.logs.activity', 'settings.logs.audit']],
];

/** Every destination in the nav now, item or tab, with the keys that gate it. */
const NOW = new Map<string, string[]>();
for (const group of NAV_GROUPS) {
  for (const item of group.items) {
    if (item.tabs === undefined) NOW.set(item.to, item.requiresAny ?? []);
    for (const tab of item.tabs ?? []) NOW.set(tab.to, tab.requiresAny);
  }
}

const sameKeys = (a: string[], b: string[]): boolean =>
  a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');

// ---------------------------------------------------------------------------
section('every address the old nav had is still in the nav, behind the same keys');

for (const [path, keys] of BEFORE) {
  const now = NOW.get(path);
  check(`${path} is reachable`, now !== undefined);
  if (now !== undefined) check(`${path} is gated by ${keys.join(', ')}`, sameKeys(now, keys));
}
check(`nothing was added that the old nav did not have (${String(NOW.size)} = ${String(BEFORE.length)})`, NOW.size === BEFORE.length);

// ---------------------------------------------------------------------------
section('every nav destination is a route the router serves');

const router = readFileSync(new URL('../apps/web/src/main.tsx', import.meta.url), 'utf8');
const routes = new Set(
  [...router.matchAll(/path: '([^']+)'/g)].map((match) => `/${match[1]!.replace(/^\//, '')}`),
);
for (const path of NOW.keys()) {
  check(`${path} has a route`, path === '/' || routes.has(path));
}

// ---------------------------------------------------------------------------
section('each address resolves to exactly the row that holds it');

for (const group of NAV_GROUPS) {
  for (const item of group.items) {
    for (const path of itemPaths(item)) {
      if (path === '/') continue;
      check(`${path} lights ${item.labelKey}`, navOwner(path)?.item.labelKey === item.labelKey);
    }
  }
}

// ---------------------------------------------------------------------------
section('the three headings, in the order asked for');

const everything: Record<string, string[]> = {};
for (const path of NOW.keys()) for (const key of NOW.get(path)!) everything[key] = ['view'];

const rail = groupByDomain(visibleGroups(everything), (group) => group.titleKey);
const railShape = rail.domains.map((domain) => ({
  heading: domain.labelKey,
  groups: domain.groups.map((group) => group.titleKey),
}));

check('no group falls outside a heading', rail.ungrouped.length === 0);
check(
  'Harian: Utama, Kehadiran, Kelulusan, Jadual Kerja',
  JSON.stringify(railShape[0]) ===
    JSON.stringify({
      heading: 'nav.domain.operations',
      groups: ['nav.dashboard', 'nav.group.attendance', 'nav.group.requests', 'nav.group.schedule'],
    }),
);
check(
  'Staf & Gaji: Staf, Gaji, Prestasi, Ambil Pekerja',
  JSON.stringify(railShape[1]) ===
    JSON.stringify({
      heading: 'nav.domain.humanResources',
      groups: ['nav.group.staff', 'nav.group.payroll', 'nav.group.kpi', 'nav.group.recruitment'],
    }),
);
check(
  'Pengurusan: Laporan, Tetapan',
  JSON.stringify(railShape[2]) ===
    JSON.stringify({
      heading: 'nav.domain.system',
      groups: ['nav.group.reports', 'nav.group.settings'],
    }),
);

const rows = (titleKey: string): string[] =>
  NAV_GROUPS.find((group) => group.titleKey === titleKey)?.items.map((item) => item.labelKey) ?? [];

check(
  'Kehadiran holds Siapa Masuk Hari Ini, Rekod Kehadiran, Rekod Bermasalah',
  JSON.stringify(rows('nav.group.attendance')) ===
    JSON.stringify(['nav.attendance.monitor', 'nav.attendance.records', 'nav.attendance.exceptions']),
);
check(
  'Kelulusan holds Cuti, Lebih Masa, Tuntutan, Alasan Lewat/Tidak Hadir',
  JSON.stringify(rows('nav.group.requests')) ===
    JSON.stringify([
      'nav.group.leave',
      'nav.group.overtime',
      'nav.group.claims',
      'nav.attendance.justifications',
    ]),
);
check(
  'Staf holds Senarai Staf, Jabatan & Lokasi, Daftar Muka & Kad, Mula & Berhenti Kerja, Aduan, Rekod Staf',
  JSON.stringify(rows('nav.group.staff')) ===
    JSON.stringify(['nav.staff.directory', 'nav.staff.departments', 'nav.staff.identity', 'nav.staff.checklists', 'nav.staff.complaints', 'nav.staffRec']),
);
check(
  'Ambil Pekerja holds Iklan, Pemohon, Surat Tawaran',
  JSON.stringify(rows('nav.group.recruitment')) ===
    JSON.stringify(['nav.hr.postings', 'nav.hr.applicants', 'nav.hr.offerLetters']),
);
check(
  'Tetapan holds Umum, Terminal, Integrasi, Pengguna, Log',
  JSON.stringify(rows('nav.group.settings')) ===
    JSON.stringify([
      'nav.settings.general',
      'nav.settings.devices',
      'nav.settings.integration',
      'nav.settings.access',
      'nav.settings.logs',
    ]),
);

// ---------------------------------------------------------------------------
section('the role editor presents the same groups in the same order');

const matrix = groupByDomain(PERMISSION_SECTIONS, (s) => s.labelKey);
const matrixShape = matrix.domains.map((domain) => ({
  heading: domain.labelKey,
  groups: domain.groups.map((s) => s.labelKey),
}));
check('no permission section falls outside a heading', matrix.ungrouped.length === 0);
check('the matrix headings and groups match the rail', JSON.stringify(matrixShape) === JSON.stringify(railShape));

const screens = PERMISSION_SECTIONS.flatMap((s) => s.screens);
const navRows = new Set(NAV_GROUPS.flatMap((group) => group.items.map((item) => item.labelKey)));
for (const screen of screens) {
  if (screen.menuKey === undefined) continue;
  check(`${screen.key} names a menu row that exists (${screen.menuKey})`, navRows.has(screen.menuKey as never));
}
const justifications = PERMISSION_SECTIONS.find((s) =>
  s.screens.some((screen) => screen.key === 'attendance.justifications'),
);
check('the reasons queue is filed with the other approvals in the matrix', justifications?.key === 'hr.requests');

// ---------------------------------------------------------------------------
section('waiting counts: every queue on exactly one row, and only where its screen gates the row');

const counted = NAV_GROUPS.flatMap((group) => group.items.flatMap((item) => item.pending ?? []));
check('every queue is counted on some row', APPROVAL_QUEUES.every((queue) => counted.includes(queue)));
check('no queue is counted twice', counted.length === new Set(counted).size);

for (const group of NAV_GROUPS) {
  for (const item of group.items) {
    for (const queue of item.pending ?? []) {
      const gates = item.tabs?.flatMap((tab) => tab.requiresAny) ?? item.requiresAny ?? [];
      check(
        `${queue} is counted on ${item.labelKey}, which ${APPROVAL_QUEUE_SCREEN[queue]} opens`,
        gates.includes(APPROVAL_QUEUE_SCREEN[queue]),
      );
    }
    if (item.pending !== undefined) {
      check(`${item.labelKey} sits under Kelulusan`, group.titleKey === 'nav.group.requests');
    }
  }
}

console.log(failures === 0 ? '\nSemua lulus' : `\n${String(failures)} semakan GAGAL`);
process.exitCode = failures === 0 ? 0 : 1;
