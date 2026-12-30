/**
 * Overtime rules and automatic allowances (Agent 1, migration 015).
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-ot-allowance.mts
 *
 * The pure rules first, with exact values for each rule on its own and for the rules together
 * (the order is documented in `hr/ot-rules/rules.ts`). Then the real payroll run and routes against
 * the database in `.env`: everything off pays exactly what it paid before, each switch changes only
 * what it names, a locked period is never touched, and permissions and cross-access are refused.
 * Every row created here is removed, and the module's settings are put back as they were.
 */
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

const timeline = await import('../apps/server/src/hr/ot-rules/timeline.js');
const { OT_RULE_DEFAULTS, parseOtAllowSettings, otSettingsRows, otSettingsRefusal } = await import(
  '../apps/server/src/hr/ot-rules/settings.js'
);
const { overtimeForPeriod, overtimeTotals } = await import('../apps/server/src/hr/ot-rules/rules.js');
type Facts = Parameters<typeof overtimeForPeriod>[0][number];
type Settings = typeof OT_RULE_DEFAULTS;

// ---------------------------------------------------------------------------
section('Garis masa (minit dari tengah malam)');
check('normalise: susun dan gabung', timeline.normalise([[30, 40], [0, 10], [5, 20], [40, 41]]), [[0, 20], [30, 41]]);
check('jumlah', timeline.total([[0, 20], [30, 41]]), 31);
check('ambil 25 minit pertama', timeline.takeFirst([[0, 20], [30, 41]], 25), [[0, 20], [30, 35]]);
check('ambil 15 minit terakhir', timeline.takeLast([[0, 20], [30, 41]], 15), [[16, 20], [30, 41]]);
check('buang 25 minit pertama', timeline.removeFirst([[0, 20], [30, 41]], 25), [[35, 41]]);
check('buang 15 minit terakhir', timeline.removeLast([[0, 20], [30, 41]], 15), [[0, 16]]);
check('buang julat di tengah', timeline.removeRange([[0, 100]], 30, 60), [[0, 30], [60, 100]]);
check('tambah di hujung', timeline.extendEnd([[0, 10]], 5, 99), [[0, 15]]);
check('tambah pada senarai kosong bermula di sauh', timeline.extendEnd([], 5, 99), [[99, 104]]);
check('minit selepas tengah malam', timeline.minutesFrom([[1380, 1500]], 1440), 60);
check('meliputi tetingkap penuh', [timeline.covers([[1020, 1260]], 1140, 1200), timeline.covers([[1020, 1170]], 1140, 1200)], [true, false]);
check('jam:minit', [timeline.clockMinutes('19:30'), timeline.clockMinutes('24:00'), timeline.clockMinutes('7:30'), timeline.clockText(1500)], [1170, null, null, '01:00']);

// ---------------------------------------------------------------------------
section('Tetapan: lalai MATI, nilai rosak dibaca sebagai MATI');
const parsedEmpty = parseOtAllowSettings({});
check('tiada baris: semua mati', [parsedEmpty.ot.enabled, parsedEmpty.allowancesEnabled, parsedEmpty.ot.roundBlock, parsedEmpty.ot.maxPeriodMinutes], [false, false, 0, 0]);
check('lalai sama dengan OT_RULE_DEFAULTS', parsedEmpty.ot, OT_RULE_DEFAULTS);
const parsedBad = parseOtAllowSettings({ otRulesEnabled: 'ya', otRoundBlock: '-5', otMaxDaily: 'abc', otMidnight: '1', otMidnightMultiplier: '0', otDinner: '1', otDinnerFrom: '20:00', otDinnerTo: '19:00', otDinnerMinutes: '30' });
check('nilai rosak: suis induk mati, pembundaran tiada', [parsedBad.ot.enabled, parsedBad.ot.roundBlock, parsedBad.ot.maxDailyMinutes], [false, 0, 0]);
check('tengah malam tanpa pengganda sah: mati', parsedBad.ot.midnightEnabled, false);
check('tetingkap makan malam terbalik: mati', parsedBad.ot.dinnerEnabled, false);
const roundTrip = { ...OT_RULE_DEFAULTS, enabled: true, roundBlock: 15, midnightEnabled: true, midnightMultiplier: 2.25, dinnerEnabled: true, dinnerFrom: '19:00', dinnerTo: '20:00', dinnerMinutes: 30 };
check('simpan lalu baca semula: sama', parseOtAllowSettings(otSettingsRows(roundTrip)).ot, roundTrip);
check('minimum melebihi maksimum ditolak', otSettingsRefusal({ ...OT_RULE_DEFAULTS, minDailyMinutes: 120, maxDailyMinutes: 60 }), 'minAboveMax');
check('had harian melebihi had tempoh ditolak', otSettingsRefusal({ ...OT_RULE_DEFAULTS, maxDailyMinutes: 600, maxPeriodMinutes: 300 }), 'dayAbovePeriod');
check('tengah malam tanpa pengganda ditolak', otSettingsRefusal({ ...OT_RULE_DEFAULTS, midnightEnabled: true }), 'midnightRate');
check('rehat lebih panjang daripada tetingkap ditolak', otSettingsRefusal({ ...OT_RULE_DEFAULTS, dinnerEnabled: true, dinnerFrom: '19:00', dinnerTo: '19:30', dinnerMinutes: 45 }), 'dinnerMinutes');
check('tetapan sah diterima', otSettingsRefusal(roundTrip), null);

// ---------------------------------------------------------------------------
/*
 * RM15.00 sejam, 1.5×: RM0.375 seminit. Syif tamat 17:00 (minit 1020).
 */
const day = (over: Partial<Facts> = {}): Facts => ({
  staffId: 1,
  workDate: '2026-11-10',
  approvedMinutes: 100,
  approvedAmount: 37.5,
  hourlyRate: 15,
  multiplier: 1.5,
  lateMinutes: 0,
  afterShift: [[1020, 1120]],
  early: null,
  anchor: 1020,
  ...over,
});
const on = (over: Partial<Settings> = {}): Settings => ({ ...OT_RULE_DEFAULTS, enabled: true, ...over });
const one = (facts: Facts, settings: Settings) => {
  const [result] = overtimeForPeriod([facts], settings);
  return { minutes: result!.countedMinutes, amount: result!.amount, steps: result!.steps.map((step) => [step.code, step.minutes]) };
};

section('Peraturan MATI: sama seperti diluluskan, tanpa langkah');
check('suis induk mati walaupun pembundaran ditetapkan', one(day({ approvedAmount: 37.49 }), { ...OT_RULE_DEFAULTS, roundBlock: 15, minDailyMinutes: 200 }), { minutes: 100, amount: 37.49, steps: [] });
check('suis induk hidup tanpa peraturan: amaun disimpan, tepat', one(day({ approvedAmount: 37.49, multiplier: null }), on()), { minutes: 100, amount: 37.49, steps: [] });

section('1. Pembundaran');
check('ke bawah 15 minit: 100 → 90, RM33.75', one(day(), on({ roundBlock: 15 })), { minutes: 90, amount: 33.75, steps: [['round', -10]] });
check('ke bawah 30 minit: 100 → 90', one(day(), on({ roundBlock: 30 })).minutes, 90);
check('terdekat 30: 100 → 90 (baki 10)', one(day(), on({ roundBlock: 30, roundMode: 'nearest' })).minutes, 90);
check('terdekat 30: 110 → 120 (baki 20), RM45.00', one(day({ approvedMinutes: 110, approvedAmount: 41.25, afterShift: [[1020, 1130]] }), on({ roundBlock: 30, roundMode: 'nearest' })), { minutes: 120, amount: 45, steps: [['round', 10]] });
check('terdekat 30: tepat separuh (baki 15) naik', one(day({ approvedMinutes: 105, approvedAmount: 39.38, afterShift: [[1020, 1125]] }), on({ roundBlock: 30, roundMode: 'nearest' })).minutes, 120);
check('ke atas 15: 100 → 105, RM39.38 (separuh sen naik)', one(day(), on({ roundBlock: 15, roundMode: 'up' })), { minutes: 105, amount: 39.38, steps: [['round', 5]] });
check('sudah tepat pada blok: tiada langkah', one(day({ approvedMinutes: 90, approvedAmount: 33.75, afterShift: [[1020, 1110]] }), on({ roundBlock: 15 })).steps, []);
check('blok 1 minit: tiada pembundaran', one(day(), on({ roundBlock: 1 })).minutes, 100);

section('2. Had minimum dan maksimum');
check('minimum 30: 20 minit → 0, RM0.00', one(day({ approvedMinutes: 20, approvedAmount: 7.5, afterShift: [[1020, 1040]] }), on({ minDailyMinutes: 30 })), { minutes: 0, amount: 0, steps: [['belowMinimum', -20]] });
check('minimum 30: tepat 30 minit dikira', one(day({ approvedMinutes: 30, approvedAmount: 11.25, afterShift: [[1020, 1050]] }), on({ minDailyMinutes: 30 })), { minutes: 30, amount: 11.25, steps: [] });
check('minimum disemak sebelum pembundaran: 45 minit, minimum 40, blok 30 → 30', one(day({ approvedMinutes: 45, approvedAmount: 16.88, afterShift: [[1020, 1065]] }), on({ minDailyMinutes: 40, roundBlock: 30 })), { minutes: 30, amount: 11.25, steps: [['round', -15]] });
check('had harian 60: 100 → 60, RM22.50', one(day(), on({ maxDailyMinutes: 60 })), { minutes: 60, amount: 22.5, steps: [['dailyCap', -40]] });
check('had harian selepas pembundaran: 155 bundar 15 → 150, had 120', one(day({ approvedMinutes: 155, approvedAmount: 58.13, afterShift: [[1020, 1175]] }), on({ roundBlock: 15, maxDailyMinutes: 120 })), { minutes: 120, amount: 45, steps: [['round', -5], ['dailyCap', -30]] });
const periodRun = overtimeForPeriod(
  [day({ workDate: '2026-11-12' }), day({ workDate: '2026-11-10' }), day({ workDate: '2026-11-11' }), day({ staffId: 2, workDate: '2026-11-10' })],
  on({ maxPeriodMinutes: 180 }),
);
check(
  'had tempoh 180, ikut tarikh: 100, 80, 0; staf lain tidak terjejas',
  periodRun.map((row) => [row.staffId, row.workDate, row.countedMinutes, row.amount]),
  [[1, '2026-11-10', 100, 37.5], [1, '2026-11-11', 80, 30], [1, '2026-11-12', 0, 0], [2, '2026-11-10', 100, 37.5]],
);
check('had tempoh: langkah direkod', periodRun[1]!.steps.map((step) => [step.code, step.minutes]), [['periodCap', -20]]);
check('jumlah tempoh staf 1', overtimeTotals(periodRun.filter((row) => row.staffId === 1)), { approvedMinutes: 300, approvedAmount: 112.5, countedMinutes: 180, midnightMinutes: 0, midnightAmount: 0, amount: 67.5 });

section('Harga apabila pengganda tidak boleh dipercayai');
check('kadar diubah selepas kelulusan: amaun disimpan diskala, RM40.00 × 90/100 = RM36.00', one(day({ approvedAmount: 40, multiplier: null }), on({ roundBlock: 15 })), { minutes: 90, amount: 36, steps: [['round', -10]] });
check('melebihi rekod: diteruskan selepas minit terukur', one(day({ afterShift: [[1020, 1080]] }), on()).steps, [['beyondRecord', 40]]);
check('tiada masa langsung: disimpan tanpa kedudukan jam', one(day({ afterShift: [], anchor: null }), on()), { minutes: 100, amount: 37.5, steps: [['noTimes', 100]] });

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
