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

section('3. Lebih masa awal sebelum syif');
const facts = await import('../apps/server/src/hr/ot-rules/facts.js');
const midnight = new Date('2026-11-09T16:00:00.000Z'); // 00:00 10 Nov in +08:00
const at = (hhmm: string, nextDay = false) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(midnight.getTime() + ((nextDay ? 1440 : 0) + h! * 60 + m!) * 60_000);
};
const block = (over: Partial<Parameters<typeof facts.earlyMinutesOf>[0][number]> = {}) => ({
  blockOrder: 1,
  scheduledStart: at('08:00'),
  scheduledEnd: at('17:00'),
  checkInAt: at('07:20'),
  checkOutAt: at('18:10'),
  overtimeMinutes: 70,
  ...over,
});
check('masuk 07:20 untuk syif 08:00: 40 minit awal', facts.earlyMinutesOf([block()], 0), 40);
check('di bawah minimum awal 45: tiada', facts.earlyMinutesOf([block()], 45), 0);
check('masuk lewat: tiada', facts.earlyMinutesOf([block({ checkInAt: at('08:05') })], 0), 0);
check('hanya blok pertama dikira', facts.earlyMinutesOf([block({ blockOrder: 2, checkInAt: at('12:00'), scheduledStart: at('13:00') }), block({ checkInAt: at('08:00') })], 0), 0);
check(
  'garis masa hari: selepas syif 17:00–18:10, awal 07:20–08:00, lewat 0',
  facts.dayTimeline({ lateMinutes: 0, scheduledEnd: at('17:00'), checkOutAt: at('18:10'), blocks: [block()] }, midnight, 0),
  { afterShift: [[1020, 1090]], early: [[440, 480]][0], anchor: 1090, lateMinutes: 0 },
);
check(
  'syif malam melepasi tengah malam: keluar 07:30 esok, lebih masa 30 minit',
  facts.dayTimeline({ lateMinutes: 0, scheduledEnd: at('07:00', true), checkOutAt: at('07:30', true), blocks: [block({ scheduledStart: at('21:00'), scheduledEnd: at('07:00', true), checkInAt: at('21:00'), checkOutAt: at('07:30', true), overtimeMinutes: 30 })] }, midnight, 0).afterShift,
  [[1860, 1890]],
);
check('tiada rekod: tiada garis masa', facts.dayTimeline(null, midnight, 0), { afterShift: [], early: null, anchor: null, lateMinutes: 0 });
const earlyDay = day({ afterShift: [[1020, 1080]], early: [440, 480] });
check('awal HIDUP: 60 selepas syif + 40 awal, amaun diluluskan', one(earlyDay, on({ earlyEnabled: true })), { minutes: 100, amount: 37.5, steps: [['early', 40]] });
check('awal MATI: minit lebihan diteruskan selepas syif', one(earlyDay, on()).steps, [['beyondRecord', 40]]);
check('awal diambil paling hampir dengan mula syif', overtimeForPeriod([day({ approvedMinutes: 70, approvedAmount: 26.25, afterShift: [[1020, 1080]], early: [440, 480] })], on({ earlyEnabled: true, roundBlock: 1 }))[0]!.steps, [{ code: 'early', minutes: 10 }]);

section('4. Lebih masa ditolak dengan masa lewat');
check('lewat 15: 100 → 85, RM31.88 (31.875 naik)', one(day({ lateMinutes: 15 }), on({ lateOffsetEnabled: true })), { minutes: 85, amount: 31.88, steps: [['late', -15]] });
check('lewat MATI: tidak ditolak', one(day({ lateMinutes: 15 }), on()).minutes, 100);
check('lewat melebihi lebih masa: 0, RM0.00', one(day({ lateMinutes: 150 }), on({ lateOffsetEnabled: true })), { minutes: 0, amount: 0, steps: [['late', -100]] });
check('lewat kemudian bundar 15: 100 → 85 → 75, RM28.13', one(day({ lateMinutes: 15 }), on({ lateOffsetEnabled: true, roundBlock: 15 })), { minutes: 75, amount: 28.13, steps: [['late', -15], ['round', -10]] });
check('lewat kemudian minimum 90: 100 → 85 → 0', one(day({ lateMinutes: 15 }), on({ lateOffsetEnabled: true, minDailyMinutes: 90 })).steps, [['late', -15], ['belowMinimum', -85]]);
const lateEarly = overtimeForPeriod([day({ lateMinutes: 10, afterShift: [[1020, 1080]], early: [440, 480] })], on({ earlyEnabled: true, lateOffsetEnabled: true }))[0]!;
check('lewat ditolak dari minit terawal (masa awal dahulu): 90 minit', [lateEarly.countedMinutes, lateEarly.steps.map((step) => step.code)], [90, ['early', 'late']]);

section('6. Rehat makan malam');
const dinnerOn = { dinnerEnabled: true, dinnerFrom: '19:00', dinnerTo: '20:00', dinnerMinutes: 30 };
// 17:00–20:30 = 210 minit
const evening = day({ approvedMinutes: 210, approvedAmount: 78.75, afterShift: [[1020, 1230]] });
check('17:00–20:30 meliputi 19:00–20:00: tolak 30 → 180, RM67.50', one(evening, on(dinnerOn)), { minutes: 180, amount: 67.5, steps: [['dinner', -30]] });
check('rehat MATI: 210', one(evening, on()).minutes, 210);
check('tamat 19:45 (tidak meliputi tetingkap penuh): tiada potongan', one(day({ approvedMinutes: 165, approvedAmount: 61.88, afterShift: [[1020, 1185]] }), on(dinnerOn)).steps, []);
check(
  'tuntutan 120 minit (17:00–19:00) tidak sampai ke tetingkap: tiada potongan walaupun rekod 210',
  one(day({ approvedMinutes: 120, approvedAmount: 45, afterShift: [[1020, 1230]] }), on(dinnerOn)).steps,
  [],
);
const night = day({ approvedMinutes: 120, approvedAmount: 45, afterShift: [[1470, 1590]] }); // 00:30–02:30 esok
check('tetingkap selepas tengah malam (01:00–02:00) untuk syif malam: tolak 30', one(night, on({ dinnerEnabled: true, dinnerFrom: '01:00', dinnerTo: '02:00', dinnerMinutes: 30 })).minutes, 90);
check(
  'GABUNGAN: rehat 30, lewat 20, bundar 30 ke bawah: 210 → 180 → 160 → 150, RM56.25',
  one(day({ approvedMinutes: 210, approvedAmount: 78.75, afterShift: [[1020, 1230]], lateMinutes: 20 }), on({ ...dinnerOn, lateOffsetEnabled: true, roundBlock: 30 })),
  { minutes: 150, amount: 56.25, steps: [['dinner', -30], ['late', -20], ['round', -10]] },
);
check(
  'GABUNGAN + had harian 120 + had tempoh 100: 150 → 120 → 100',
  one(day({ approvedMinutes: 210, approvedAmount: 78.75, afterShift: [[1020, 1230]], lateMinutes: 20 }), on({ ...dinnerOn, lateOffsetEnabled: true, roundBlock: 30, maxDailyMinutes: 120, maxPeriodMinutes: 100 })),
  { minutes: 100, amount: 37.5, steps: [['dinner', -30], ['late', -20], ['round', -10], ['dailyCap', -30], ['periodCap', -20]] },
);

section('5. Kadar berbeza selepas tengah malam');
const midnightOn = { midnightEnabled: true, midnightMultiplier: 2 };
const lateNight = day({ approvedMinutes: 120, approvedAmount: 45, afterShift: [[1380, 1500]] }); // 23:00–01:00
const nightRun = (facts: Facts, settings: Settings) => {
  const [result] = overtimeForPeriod([facts], settings);
  return { minutes: result!.countedMinutes, night: result!.midnightMinutes, nightAmount: result!.midnightAmount, amount: result!.amount, steps: result!.steps.map((step) => [step.code, step.minutes]) };
};
check('23:00–01:00, 2.0× selepas 00:00: 60 × 1.5 + 60 × 2.0 = RM52.50', nightRun(lateNight, on(midnightOn)), { minutes: 120, night: 60, nightAmount: 30, amount: 52.5, steps: [['midnight', 60]] });
check('MATI: amaun diluluskan RM45.00', nightRun(lateNight, on()), { minutes: 120, night: 0, nightAmount: 0, amount: 45, steps: [] });
check('pengganda malam lebih rendah (1.25 < 1.5): tidak digunakan, RM45.00', nightRun(lateNight, on({ midnightEnabled: true, midnightMultiplier: 1.25 })), { minutes: 120, night: 0, nightAmount: 0, amount: 45, steps: [['midnightNotHigher', 60]] });
check('pengganda tidak boleh dipercayai: kekal amaun disimpan', nightRun(day({ approvedMinutes: 120, approvedAmount: 45, afterShift: [[1380, 1500]], multiplier: null }), on(midnightOn)), { minutes: 120, night: 0, nightAmount: 0, amount: 45, steps: [['rateUnknown', 60]] });
check('sebelum tengah malam sahaja: tiada perubahan', nightRun(evening, on(midnightOn)).amount, 78.75);
check(
  'nilai ganjil: RM14.42 sejam, 1.5×, 2.25× malam, 23:00–01:35: 60 + 95 minit → RM73.00 (malam RM51.37)',
  nightRun(day({ hourlyRate: 14.42, approvedMinutes: 155, approvedAmount: 55.88, afterShift: [[1380, 1535]] }), on({ midnightEnabled: true, midnightMultiplier: 2.25 })),
  { minutes: 155, night: 95, nightAmount: 51.37, amount: 73, steps: [['midnight', 95]] },
);
check(
  'GABUNGAN malam: 23:00–01:10, lewat 25, bundar 30 ke bawah: 130 → 105 (23:25–01:10) → 90 (23:25–00:55); 35 × 1.5 + 55 × 2.0 = RM40.63',
  nightRun(day({ approvedMinutes: 130, approvedAmount: 48.75, afterShift: [[1380, 1510]], lateMinutes: 25 }), on({ ...midnightOn, lateOffsetEnabled: true, roundBlock: 30 })),
  { minutes: 90, night: 55, nightAmount: 27.5, amount: 40.63, steps: [['late', -25], ['round', -15], ['midnight', 55]] },
);

section('7. Elaun automatik ikut kehadiran');
const allowance = await import('../apps/server/src/hr/ot-rules/allowances.js');
type Rule = Parameters<typeof allowance.evaluateAllowances>[0][number];
const rule = (over: Partial<Rule>): Rule => ({
  id: 1, code: 'X', name: 'Elaun', kind: 'shift', amount: 20, shiftId: 7, minOtMinutes: null,
  onWeekday: true, onRestDay: true, onHoliday: true, epfLiable: true, ...over,
});
const days = [
  { workDate: '2026-11-03', dayType: 'weekday', status: 'late', shiftId: 7, lateMinutes: 10, otMinutes: 150 },
  { workDate: '2026-11-02', dayType: 'weekday', status: 'on_time', shiftId: 7, lateMinutes: 0, otMinutes: 0 },
  { workDate: '2026-11-04', dayType: 'weekday', status: 'incomplete', shiftId: 7, lateMinutes: 0, otMinutes: 0 },
  { workDate: '2026-11-05', dayType: 'holiday', status: 'on_time', shiftId: 7, lateMinutes: 0, otMinutes: 130 },
  { workDate: '2026-11-06', dayType: 'restDay', status: 'rest_day', shiftId: null, lateMinutes: 0, otMinutes: 0 },
  { workDate: '2026-11-07', dayType: 'weekday', status: 'on_time', shiftId: 3, lateMinutes: 0, otMinutes: 120 },
] as const;
const evaluate = (rules: Rule[], unpaidLeaveDays = 0, list: readonly (typeof days)[number][] = days) =>
  allowance.evaluateAllowances(rules, { staffId: 1, days: list.map((row) => ({ ...row })), unpaidLeaveDays });
const shiftRule = rule({ name: 'Elaun Syif Malam' });
const shiftResult = evaluate([shiftRule]).lines[0]!;
check('syif: hari bekerja pada syif 7 sahaja (bukan tidak lengkap, bukan syif lain): 3 × RM20 = RM60', [shiftResult.count, shiftResult.amount, shiftResult.dates], [3, 60, ['2026-11-02', '2026-11-03', '2026-11-05']]);
check('label slip gaji', shiftResult.label, 'Elaun Syif Malam (3 hari × RM20.00)');
check('syif tanpa cuti umum: 2 hari, RM40', evaluate([rule({ onHoliday: false })]).lines[0]!.amount, 40);
const mealRule = rule({ id: 2, kind: 'meal', amount: 8.5, shiftId: null, minOtMinutes: 120, onRestDay: false, onHoliday: false });
const meal = evaluate([mealRule]).lines[0]!;
check('makan: lebih masa ≥ 120 minit pada hari biasa: 2 × RM8.50 = RM17.00', [meal.count, meal.amount, meal.dates], [2, 17, ['2026-11-03', '2026-11-07']]);
check('makan tanpa minimum minit: tiada', evaluate([rule({ kind: 'meal', shiftId: null, minOtMinutes: null })]).lines, []);
const fullRule = rule({ id: 3, code: 'HP', name: 'Elaun Kehadiran Penuh', kind: 'fullAttendance', amount: 100, shiftId: null });
check('kehadiran penuh: lewat sehari, tiada bayaran, sebab direkod', evaluate([fullRule]), { lines: [], misses: [{ ruleId: 3, code: 'HP', name: 'Elaun Kehadiran Penuh', reason: 'late', count: 1 }] });
const clean = days.filter((row) => row.status !== 'late');
const full = evaluate([fullRule], 0, clean).lines[0]!;
check('kehadiran penuh: tiada lewat/tidak hadir/cuti tanpa gaji: RM100, label nama sahaja', [full.count, full.amount, full.label], [1, 100, 'Elaun Kehadiran Penuh']);
check('kehadiran penuh: cuti tanpa gaji 0.5 hari membatalkan', evaluate([fullRule], 0.5, clean).misses.map((row) => [row.reason, row.count]), [['unpaidLeave', 0.5]]);
check('kehadiran penuh: tidak hadir membatalkan', evaluate([fullRule], 0, [...clean, { workDate: '2026-11-09', dayType: 'weekday', status: 'absent', shiftId: 7, lateMinutes: 0, otMinutes: 0 }]).misses.map((row) => row.reason), ['absent']);
check('kehadiran penuh: tiada hari bekerja langsung, tiada bayaran', evaluate([fullRule], 0, []).misses.map((row) => row.reason), ['noWorkedDays']);
check('kehadiran penuh hanya cuti umum: lewat hari biasa diabaikan', evaluate([{ ...fullRule, onWeekday: false, onRestDay: false }]).lines.map((row) => row.amount), [100]);
check('amaun ganjil: 3 × RM13.33 = RM39.99', evaluate([rule({ amount: 13.333 })]).lines[0]!.amount, 39.99);
check('amaun sifar: peraturan diabaikan', evaluate([rule({ amount: 0 })]).lines, []);
check('cuti umum pada hari rehat: layak jika rehat ATAU cuti umum dibenarkan', [allowance.dayTypeAllowed({ onWeekday: true, onRestDay: false, onHoliday: true }, 'holidayRestDay'), allowance.dayTypeAllowed({ onWeekday: true, onRestDay: false, onHoliday: false }, 'holidayRestDay')], [true, false]);
check('gabungan tiga peraturan: syif + makan, kehadiran penuh gagal', evaluate([shiftRule, mealRule, fullRule]).lines.map((row) => [row.code, row.amount]), [['X', 60], ['X', 17]]);

// ===========================================================================
section('Pangkalan data (DB ujian dalam .env)');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { dateOnlyFromKey, timeOnDateOnly } = await import('../apps/server/src/time.js');
const { measuredOvertimeMinutes } = await import('../apps/server/src/hr/overtime-day.js');
const { quoteOvertime } = await import('../apps/server/src/hr/requests/overtime.js');
const prisma = db();
const zone = loadEnv().ORG_TIMEZONE;
const stamp = String(Date.now()).slice(-6);
const priorSettings = await prisma.hrModuleSetting.findMany({ where: { module: 'otAllow' } });
const created = { staff: [] as number[] };
const setRules = async (rows: Record<string, string>): Promise<void> => {
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'otAllow' } });
  for (const [key, value] of Object.entries(rows)) {
    await prisma.hrModuleSetting.create({ data: { module: 'otAllow', key, value } });
  }
};
const local = (key: string, hhmm: string, plusDays = 0) =>
  timeOnDateOnly(new Date(dateOnlyFromKey(key).getTime() + plusDays * 86_400_000), hhmm, zone);
/** One computed day, written as the engine would have: one block, check-in/out, overtime. */
const writeDay = async (
  staffId: number,
  key: string,
  shape: { start: string; end: string; in: string; out: string; outNextDay?: boolean; endNextDay?: boolean; overtime: number; late?: number; status?: string; shiftId?: number | null },
) => {
  const scheduledStart = local(key, shape.start);
  const scheduledEnd = local(key, shape.end, shape.endNextDay ? 1 : 0);
  const checkInAt = local(key, shape.in);
  const checkOutAt = local(key, shape.out, shape.outNextDay ? 1 : 0);
  return prisma.attendanceRecord.create({
    data: {
      staffId,
      workDate: dateOnlyFromKey(key),
      status: shape.status ?? ((shape.late ?? 0) > 0 ? 'late' : 'on_time'),
      shiftId: shape.shiftId ?? null,
      scheduledStart,
      scheduledEnd,
      checkInAt,
      checkOutAt,
      lateMinutes: shape.late ?? 0,
      overtimeMinutes: shape.overtime,
      workedMinutes: 480,
      blocks: {
        create: [{ blockOrder: 1, scheduledStart, scheduledEnd, checkInAt, checkOutAt, lateMinutes: shape.late ?? 0, overtimeMinutes: shape.overtime, workedMinutes: 480 }],
      },
    },
  });
};

try {
  section('  3. Siling tuntutan termasuk masa awal hanya bila HIDUP');
  const early = await prisma.staff.create({ data: { employeeNo: `A1E-${stamp}`, fullName: `Ujian OT Awal ${stamp}`, basicSalary: 3000 } });
  created.staff.push(early.id);
  await writeDay(early.id, '2026-11-03', { start: '08:00', end: '17:00', in: '07:20', out: '17:30', overtime: 30 });
  const earlyDate = dateOnlyFromKey('2026-11-03');
  await setRules({});
  check('tiada tetapan: hanya lebih masa enjin (30)', await measuredOvertimeMinutes(early.id, earlyDate), 30);
  await setRules({ otRulesEnabled: '0', otEarly: '1' });
  check('suis induk mati: 30', await measuredOvertimeMinutes(early.id, earlyDate), 30);
  await setRules({ otRulesEnabled: '1', otEarly: '1' });
  check('HIDUP: 30 + 40 awal = 70', await measuredOvertimeMinutes(early.id, earlyDate), 70);
  check('sebut harga borang memaparkan 70', (await quoteOvertime(early.id, earlyDate)).measuredMinutes, 70);
  await setRules({ otRulesEnabled: '1', otEarly: '1', otEarlyMin: '45' });
  check('minimum awal 45: 40 minit tidak dikira (30)', await measuredOvertimeMinutes(early.id, earlyDate), 30);
  await setRules({});
  check('hari tanpa rekod: 0', await measuredOvertimeMinutes(early.id, dateOnlyFromKey('2026-11-04')), 0);
} finally {
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'otAllow' } });
  for (const row of priorSettings) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  await prisma.overtimeRequest.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.attendanceRecord.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  const restored = await prisma.hrModuleSetting.findMany({ where: { module: 'otAllow' }, orderBy: { key: 'asc' } });
  check(
    'tetapan otAllow dipulihkan seperti asal',
    restored.map((row) => [row.key, row.value]),
    [...priorSettings].sort((a, b) => a.key.localeCompare(b.key)).map((row) => [row.key, row.value]),
  );
  check('kebersihan: tiada staf ujian tertinggal', await prisma.staff.count({ where: { id: { in: created.staff } } }), 0);
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
