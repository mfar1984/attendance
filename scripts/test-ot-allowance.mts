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
// F9: rounding up stops at the approved minutes. Counted minutes never exceed what was approved.
check('terdekat 30: 110 diluluskan, naik ke 120 dihadkan → 110, amaun disimpan', one(day({ approvedMinutes: 110, approvedAmount: 41.25, afterShift: [[1020, 1130]] }), on({ roundBlock: 30, roundMode: 'nearest' })), { minutes: 110, amount: 41.25, steps: [['roundUpCapped', 0]] });
check('terdekat 30: tepat separuh (baki 15) naik, dihadkan kepada 105 diluluskan', one(day({ approvedMinutes: 105, approvedAmount: 39.38, afterShift: [[1020, 1125]] }), on({ roundBlock: 30, roundMode: 'nearest' })).minutes, 105);
check('ke atas 15: 100 diluluskan kekal 100, RM37.50', one(day(), on({ roundBlock: 15, roundMode: 'up' })), { minutes: 100, amount: 37.5, steps: [['roundUpCapped', 0]] });
check('ke atas 15 selepas lewat 17: 120 → 103 → 105, RM39.38 (separuh sen naik)', one(day({ approvedMinutes: 120, approvedAmount: 45, afterShift: [[1020, 1140]], lateMinutes: 17 }), on({ lateOffsetEnabled: true, roundBlock: 15, roundMode: 'up' })), { minutes: 105, amount: 39.38, steps: [['late', -17], ['round', 2]] });
check('ke atas 30 selepas lewat 5: 100 → 95 → 100 sahaja (bukan 120)', one(day({ lateMinutes: 5 }), on({ lateOffsetEnabled: true, roundBlock: 30, roundMode: 'up' })), { minutes: 100, amount: 37.5, steps: [['late', -5], ['round', 5], ['roundUpCapped', 0]] });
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
// Semakan bebas F3: OT pagi selepas syif malam 21:00–07:00 (07:00–09:00 hari berikutnya) bukan kerja tengah malam.
check(
  'syif malam, OT 07:00–09:00 hari berikutnya: kadar diluluskan, RM30.00',
  nightRun(day({ approvedMinutes: 120, approvedAmount: 30, afterShift: [[1860, 1980]] }), on(midnightOn)),
  { minutes: 120, night: 0, nightAmount: 0, amount: 30, steps: [] },
);
check(
  'OT 05:00–07:00 hari berikutnya: hanya 05:00–06:00 pada kadar malam',
  nightRun(day({ approvedMinutes: 120, approvedAmount: 45, afterShift: [[1740, 1860]] }), on(midnightOn)),
  { minutes: 120, night: 60, nightAmount: 30, amount: 52.5, steps: [['midnight', 60]] },
);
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
import Fastify from 'fastify';
const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { dateOnlyFromKey, timeOnDateOnly } = await import('../apps/server/src/time.js');
const { measuredOvertimeMinutes } = await import('../apps/server/src/hr/overtime-day.js');
const { quoteOvertime } = await import('../apps/server/src/hr/requests/overtime.js');
const { overtimeAmount } = await import('../apps/server/src/hr/overtime.js');
const { computeOtAllowance } = await import('../apps/server/src/hr/ot-rules/period.js');
const { loadOtAllowSettings } = await import('../apps/server/src/hr/ot-rules/store.js');
const { approvedOvertime, parsePeriod } = await import('../apps/server/src/reports/aggregate.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { otAllowanceRoutes } = await import('../apps/server/src/routes/ot-allowance.js');
const { payrollRoutes } = await import('../apps/server/src/routes/payroll.js');
const { runPeriod } = await import('../apps/server/src/hr/payroll-run.js');
const prisma = db();
const zone = loadEnv().ORG_TIMEZONE;
const stamp = String(Date.now()).slice(-6);
const startedAt = new Date();
const priorSettings = await prisma.hrModuleSetting.findMany({ where: { module: 'otAllow' } });
// A payroll run moves every active loan and advance; put them back afterwards, as test-overtime-pay does.
const loans = await prisma.staffLoan.findMany({ select: { id: true, remainingBalance: true, paidInstalments: true, status: true, closedOn: true } });
const advances = await prisma.staffAdvance.findMany({ select: { id: true, remainingBalance: true, paidMonths: true, status: true, closedOn: true } });
const created = {
  staff: [] as number[],
  roles: [] as number[],
  periods: [] as number[],
  rules: [] as number[],
  shifts: [] as number[],
  patterns: [] as number[],
  rates: [] as number[],
};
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

/*
 * The scenario used below, November 2026, RM3,000 a month: RM14.42 an hour at 1.5×.
 *
 *   P  02 Nov  08:00–17:00, out 20:30: 210 min overtime approved           RM75.71
 *      03 Nov  in 08:20 (20 late), out 20:30: 210 approved                  RM75.71
 *      04 Nov  evening shift 15:00–23:00, out 01:00: 120 approved           RM43.26
 *      05 Nov  a pending claim, never counted
 *   Q  02 Nov  out 18:00: 60 approved                                       RM21.63
 */
const HOURLY = 14.42;
const amountFor = (minutes: number) => overtimeAmount(HOURLY, 1.5, minutes);
const RULES_ON = {
  otRulesEnabled: '1',
  otDinner: '1', otDinnerFrom: '19:00', otDinnerTo: '20:00', otDinnerMinutes: '30',
  otLateOffset: '1',
  otRoundBlock: '30', otRoundMode: 'down',
  otMidnight: '1', otMidnightMultiplier: '2',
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
  // Early overtime is not in the scenario below.
  await prisma.attendanceRecord.deleteMany({ where: { staffId: early.id } });
  await prisma.staff.update({ where: { id: early.id }, data: { active: false } });

  // ------------------------------------------------------------------ scenario
  const pattern = await prisma.workPattern.create({ data: { name: `Ujian A1 petang ${stamp}`, kind: 'shift' } });
  created.patterns.push(pattern.id);
  const evening = await prisma.shift.create({ data: { code: `A1P${stamp}`, name: `Ujian Petang ${stamp}`, workPatternId: pattern.id } });
  created.shifts.push(evening.id);
  const rate = await prisma.overtimeRate.create({ data: { code: `A1R${stamp}`, name: 'Ujian A1 1.5×', dayType: 'weekday', multiplier: 1.5, isDefault: false, active: false } });
  created.rates.push(rate.id);
  const P = await prisma.staff.create({ data: { employeeNo: `A1P-${stamp}`, fullName: `Ujian OT P ${stamp}`, basicSalary: 3000 } });
  const Q = await prisma.staff.create({ data: { employeeNo: `A1Q-${stamp}`, fullName: `Ujian OT Q ${stamp}`, basicSalary: 3000 } });
  created.staff.push(P.id, Q.id);
  await writeDay(P.id, '2026-11-02', { start: '08:00', end: '17:00', in: '08:00', out: '20:30', overtime: 210 });
  await writeDay(P.id, '2026-11-03', { start: '08:00', end: '17:00', in: '08:20', out: '20:30', overtime: 210, late: 20 });
  await writeDay(P.id, '2026-11-04', { start: '15:00', end: '23:00', in: '15:00', out: '01:00', outNextDay: true, overtime: 120, shiftId: evening.id });
  await writeDay(Q.id, '2026-11-02', { start: '08:00', end: '17:00', in: '08:00', out: '18:00', overtime: 60 });
  let sequence = 0;
  const claim = (staffId: number, key: string, minutes: number, status = 'approved') => {
    sequence += 1;
    return prisma.overtimeRequest.create({
      data: {
        requestNo: `A1-${stamp}-${String(sequence)}`,
        staffId,
        workDate: dateOnlyFromKey(key),
        measuredMinutes: minutes,
        requestedMinutes: minutes,
        hourlyRate: HOURLY,
        dayType: 'weekday',
        overtimeRateId: status === 'approved' ? rate.id : null,
        amount: status === 'approved' ? amountFor(minutes) : 0,
        task: 'Ujian',
        reason: 'Ujian peraturan lebih masa',
        status,
      },
    });
  };
  await claim(P.id, '2026-11-02', 210);
  await claim(P.id, '2026-11-03', 210);
  await claim(P.id, '2026-11-04', 120);
  await claim(P.id, '2026-11-05', 60, 'pending');
  await claim(Q.id, '2026-11-02', 60);
  const period = await prisma.payrollPeriod.create({
    data: {
      code: `A1-${stamp}`,
      name: 'Ujian lebih masa dan elaun Nov 2026',
      periodYear: 2026,
      periodMonth: 11,
      fromDate: dateOnlyFromKey('2026-11-01'),
      toDate: dateOnlyFromKey('2026-11-30'),
      paymentDate: dateOnlyFromKey('2026-11-30'),
      status: 'draft',
    },
  });
  created.periods.push(period.id);
  const range = parsePeriod('2026-11-01', '2026-11-30', zone);
  const ruleRow = (over: Record<string, unknown>) =>
    prisma.attendanceAllowanceRule.create({
      data: { code: `A1${String(created.rules.length)}${stamp}`, name: 'Elaun', kind: 'shift', amount: 20, active: true, ...over } as never,
    }).then((row) => {
      created.rules.push(row.id);
      return row;
    });

  section('  Pengiraan tempoh: MATI sama dengan approvedOvertime');
  const legacy = await approvedOvertime([P.id, Q.id], range);
  await setRules({});
  const off = await computeOtAllowance([P.id, Q.id], range, await loadOtAllowSettings(), []);
  check('P: 540 minit, RM194.68 (= approvedOvertime)', [off.get(P.id)!.overtime.totals.countedMinutes, off.get(P.id)!.overtime.totals.amount], [legacy.get(P.id)!.minutes, legacy.get(P.id)!.amount]);
  check('P: nilai tepat 75.71 + 75.71 + 43.26', off.get(P.id)!.overtime.totals.amount, 194.68);
  check('Q: 60 minit, RM21.63', [off.get(Q.id)!.overtime.totals.countedMinutes, off.get(Q.id)!.overtime.totals.amount], [60, 21.63]);
  check('MATI: tiada langkah pada mana-mana hari', off.get(P.id)!.overtime.days.flatMap((row) => row.steps), []);

  section('  Pengiraan tempoh: peraturan HIDUP');
  await setRules(RULES_ON);
  const onResult = await computeOtAllowance([P.id, Q.id], range, await loadOtAllowSettings(), []);
  const pDays = onResult.get(P.id)!.overtime.days;
  check(
    'P 02 Nov: 210 − rehat 30 = 180, RM64.89',
    [pDays[0]!.countedMinutes, pDays[0]!.amount, pDays[0]!.steps.map((step) => step.code)],
    [180, 64.89, ['dinner']],
  );
  check(
    'P 03 Nov: 210 − rehat 30 − lewat 20 = 160, bundar 30 → 150, RM54.08',
    [pDays[1]!.countedMinutes, pDays[1]!.amount, pDays[1]!.steps.map((step) => [step.code, step.minutes])],
    [150, 54.08, [['dinner', -30], ['late', -20], ['round', -10]]],
  );
  check(
    'P 04 Nov: 23:00–01:00, 60 minit selepas tengah malam pada 2.0×: RM21.63 + RM28.84 = RM50.47',
    [pDays[2]!.countedMinutes, pDays[2]!.midnightMinutes, pDays[2]!.midnightAmount, pDays[2]!.amount],
    [120, 60, 28.84, 50.47],
  );
  check('P jumlah: 450 minit, RM169.44, malam RM28.84', [onResult.get(P.id)!.overtime.totals.countedMinutes, onResult.get(P.id)!.overtime.totals.amount, onResult.get(P.id)!.overtime.totals.midnightAmount], [450, 169.44, 28.84]);
  check('Q tidak terjejas: RM21.63', onResult.get(Q.id)!.overtime.totals.amount, 21.63);
  check('tuntutan belum lulus tidak dikira', pDays.map((row) => row.workDate), ['2026-11-02', '2026-11-03', '2026-11-04']);

  section('  Elaun automatik dari pangkalan data');
  const shiftRule = await ruleRow({ name: 'Elaun Syif Petang', kind: 'shift', shiftId: evening.id, amount: 20 });
  const mealRule = await ruleRow({ name: 'Elaun Makan', kind: 'meal', minOtMinutes: 180, amount: 8.5, onRestDay: false, onHoliday: false, epfLiable: false });
  const fullRule = await ruleRow({ name: 'Elaun Kehadiran Penuh', kind: 'fullAttendance', amount: 100 });
  await ruleRow({ name: 'Tidak aktif', kind: 'fullAttendance', amount: 999, active: false });
  const { loadAllowanceRules } = await import('../apps/server/src/hr/ot-rules/period.js');
  const activeRules = (await loadAllowanceRules(true)).filter((row) => created.rules.includes(row.id));
  const withAllowances = await computeOtAllowance([P.id, Q.id], range, await loadOtAllowSettings(), activeRules);
  check(
    'P: syif petang 1 hari RM20, makan 1 hari (02 Nov: 180 ≥ 180) RM8.50',
    withAllowances.get(P.id)!.allowances.map((line) => [line.ruleId, line.count, line.amount, line.dates]),
    [[mealRule.id, 1, 8.5, ['2026-11-02']], [shiftRule.id, 1, 20, ['2026-11-04']]].sort((a, b) => (a[0] === shiftRule.id ? 1 : -1) - (b[0] === shiftRule.id ? 1 : -1)),
  );
  check('P: kehadiran penuh gagal kerana lewat 03 Nov', withAllowances.get(P.id)!.misses.map((row) => [row.ruleId, row.reason, row.count]), [[fullRule.id, 'late', 1]]);
  check('Q: kehadiran penuh RM100', withAllowances.get(Q.id)!.allowances.map((line) => [line.ruleId, line.amount]), [[fullRule.id, 100]]);

  // ------------------------------------------------------------------ routes
  const crud = ['create', 'view', 'edit', 'delete'];
  const roleDefs = {
    otAdmin: { 'hr.overtime': ['view', 'configure'] },
    otViewer: { 'hr.overtime': ['view'] },
    allowAdmin: { 'hr.allowances': crud },
    allowViewer: { 'hr.allowances': ['view'] },
    payViewer: { 'hr.payrollPeriods': ['view'] },
    payAdmin: { 'hr.payrollPeriods': ['view', 'approve'] },
    staff: {},
  };
  type Who = keyof typeof roleDefs;
  const users = {} as Record<Who, { accountId: number; staffId: number; roleId: number; employeeNo: string; fullName: string }>;
  for (const who of Object.keys(roleDefs) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian A1 ${who} ${stamp}`, permissions: roleDefs[who] } });
    created.roles.push(role.id);
    const person = await prisma.staff.create({ data: { employeeNo: `A1U-${who}-${stamp}`, fullName: `Ujian A1 ${who} ${stamp}` } });
    created.staff.push(person.id);
    const account = await prisma.userAccount.create({
      data: { staffId: person.id, email: `a1-${who}-${stamp}@ujian.invalid`, roleId: role.id, accountType: who === 'staff' ? 'staff' : 'admin', status: 'active' },
    });
    users[who] = { accountId: account.id, staffId: person.id, roleId: role.id, employeeNo: person.employeeNo, fullName: person.fullName };
  }
  const app = Fastify();
  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const who = request.headers['x-as'] as Who | undefined;
    if (who === undefined) return;
    const u = users[who];
    (request as unknown as { user: unknown }).user = {
      accountId: u.accountId,
      staffId: u.staffId,
      employeeNo: u.employeeNo,
      fullName: u.fullName,
      email: 'x@ujian.invalid',
      accountType: 'admin',
      roleName: 'ujian',
      roleId: u.roleId,
      permissions: roleDefs[who],
      locale: null,
    };
  });
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError
      ? sendError(reply, error)
      : reply.status((error as { statusCode?: number }).statusCode ?? 500).send({ error: String(error) }),
  );
  await app.register(otAllowanceRoutes);
  await app.register(payrollRoutes);
  await app.ready();
  type Reply = { status: number; body: Record<string, any> };
  const call = async (who: Who | null, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: unknown): Promise<Reply> => {
    const response = await app.inject({ method, url, headers: who === null ? {} : { 'x-as': who }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
    let body: Record<string, any> = {};
    try {
      body = response.json();
    } catch {
      body = {};
    }
    return { status: response.statusCode, body };
  };

  section('  Kebenaran: tetapan lebih masa');
  const fullOt = { ...OT_RULE_DEFAULTS, enabled: true, roundBlock: 30, lateOffsetEnabled: true, dinnerEnabled: true, dinnerFrom: '19:00', dinnerTo: '20:00', dinnerMinutes: 30, midnightEnabled: true, midnightMultiplier: 2 };
  check('tanpa log masuk: 401', (await call(null, 'GET', '/api/ot-allowance/ot-settings')).status, 401);
  check('staf biasa: 403', (await call('staff', 'GET', '/api/ot-allowance/ot-settings')).status, 403);
  check('pemegang skrin elaun sahaja: 403 (skrin lain)', (await call('allowAdmin', 'GET', '/api/ot-allowance/ot-settings')).status, 403);
  const read = await call('otViewer', 'GET', '/api/ot-allowance/ot-settings');
  check('lihat lebih masa: 200, tetapan semasa', [read.status, read.body.settings?.roundBlock, read.body.settings?.enabled], [200, 30, true]);
  check('lihat sahaja tidak boleh ubah: 403', (await call('otViewer', 'PUT', '/api/ot-allowance/ot-settings', fullOt)).status, 403);
  check('minimum melebihi had harian: 409', (await call('otAdmin', 'PUT', '/api/ot-allowance/ot-settings', { ...fullOt, minDailyMinutes: 120, maxDailyMinutes: 60 })).status, 409);
  check('tengah malam tanpa pengganda: 409', (await call('otAdmin', 'PUT', '/api/ot-allowance/ot-settings', { ...fullOt, midnightMultiplier: null })).status, 409);
  check('masa tidak sah: 400', (await call('otAdmin', 'PUT', '/api/ot-allowance/ot-settings', { ...fullOt, dinnerFrom: '25:00' })).status, 400);
  const saved = await call('otAdmin', 'PUT', '/api/ot-allowance/ot-settings', { ...fullOt, maxPeriodMinutes: 400 });
  check('pentadbir: disimpan, had tempoh 400', [saved.status, saved.body.settings?.maxPeriodMinutes], [200, 400]);
  const auditRows = await prisma.auditLog.findMany({ where: { accountId: users.otAdmin.accountId, entityType: 'OtRuleSettings' } });
  check('log audit merekod perubahan had tempoh', auditRows.some((row) => JSON.stringify(row.changes).includes('maxPeriodMinutes')), true);

  section('  Kebenaran: peraturan elaun');
  check('staf biasa: 403', (await call('staff', 'GET', '/api/ot-allowance/rules')).status, 403);
  check('pentadbir lebih masa tanpa skrin elaun: 403', (await call('otAdmin', 'GET', '/api/ot-allowance/rules')).status, 403);
  const rulesList = await call('allowViewer', 'GET', '/api/ot-allowance/rules');
  check('lihat elaun: 200, suis induk mati', [rulesList.status, rulesList.body.enabled], [200, false]);
  check('peraturan syif ujian dengan nama syif', rulesList.body.rules?.find((row: { id: number }) => row.id === shiftRule.id)?.shift?.code, evening.code);
  const ruleBody = { code: `a1x${stamp}`, name: 'Elaun Ujian', kind: 'meal', amount: 7.5, minOtMinutes: 120, onWeekday: true, onRestDay: true, onHoliday: true, epfLiable: true, active: false };
  check('lihat sahaja tidak boleh cipta: 403', (await call('allowViewer', 'POST', '/api/ot-allowance/rules', ruleBody)).status, 403);
  const made = await call('allowAdmin', 'POST', '/api/ot-allowance/rules', ruleBody);
  if (typeof made.body.id === 'number') created.rules.push(made.body.id);
  check('cipta: 200, kod huruf besar, tidak aktif', [made.status, made.body.code, made.body.active, made.body.amount], [200, `A1X${stamp}`, false, 7.5]);
  check('kod berulang: 409', (await call('allowAdmin', 'POST', '/api/ot-allowance/rules', ruleBody)).status, 409);
  check('elaun syif tanpa syif: 409', (await call('allowAdmin', 'POST', '/api/ot-allowance/rules', { ...ruleBody, code: `B${stamp}`, kind: 'shift' })).status, 409);
  check('elaun makan tanpa minimum: 409', (await call('allowAdmin', 'POST', '/api/ot-allowance/rules', { ...ruleBody, code: `C${stamp}`, minOtMinutes: null })).status, 409);
  check('tiada jenis hari: 409', (await call('allowAdmin', 'POST', '/api/ot-allowance/rules', { ...ruleBody, code: `D${stamp}`, onWeekday: false, onRestDay: false, onHoliday: false })).status, 409);
  check('amaun sifar: 400', (await call('allowAdmin', 'POST', '/api/ot-allowance/rules', { ...ruleBody, code: `E${stamp}`, amount: 0 })).status, 400);
  const patched = await call('allowAdmin', 'PATCH', `/api/ot-allowance/rules/${String(made.body.id)}`, { amount: 9.25 });
  check('kemas kini amaun: RM9.25', [patched.status, patched.body.amount], [200, 9.25]);
  check('lihat sahaja tidak boleh kemas kini: 403', (await call('allowViewer', 'PATCH', `/api/ot-allowance/rules/${String(made.body.id)}`, { amount: 1 })).status, 403);
  check('id tidak wujud: 404', (await call('allowAdmin', 'PATCH', '/api/ot-allowance/rules/999999999', { amount: 1 })).status, 404);
  check('buang id tidak wujud: 404', (await call('allowAdmin', 'DELETE', '/api/ot-allowance/rules/999999999')).status, 404);
  check('lihat sahaja tidak boleh hidupkan suis: 403', (await call('allowViewer', 'PUT', '/api/ot-allowance/rules-enabled', { enabled: true })).status, 403);
  check('pentadbir lebih masa tidak boleh hidupkan elaun: 403', (await call('otAdmin', 'PUT', '/api/ot-allowance/rules-enabled', { enabled: true })).status, 403);
  const removed = await call('allowAdmin', 'DELETE', `/api/ot-allowance/rules/${String(made.body.id)}`);
  check('buang peraturan yang belum digunakan: 200', removed.status, 200);

  section('  Pratonton');
  check('staf biasa: 403', (await call('staff', 'GET', `/api/ot-allowance/preview?periodId=${String(period.id)}`)).status, 403);
  check('pentadbir elaun tanpa skrin tempoh gaji: 403', (await call('allowAdmin', 'GET', `/api/ot-allowance/preview?periodId=${String(period.id)}`)).status, 403);
  check('tempoh tidak wujud: 404', (await call('payViewer', 'GET', '/api/ot-allowance/preview?periodId=999999999')).status, 404);
  // Settings back to the scenario's, rules on but both master switches off: preview still shows the effect.
  await setRules({ ...RULES_ON, otRulesEnabled: '0' });
  const preview = await call('payViewer', 'GET', `/api/ot-allowance/preview?periodId=${String(period.id)}`);
  const previewRow = (staffId: number) => (preview.body.rows as Array<Record<string, any>>).find((row) => row.staffId === staffId)!;
  check('pratonton: 200, tidak digunakan kerana suis mati', [preview.status, preview.body.applied], [200, { overtime: false, allowances: false }]);
  check('pratonton: tempoh draf boleh dibina semula', preview.body.period?.rebuildable, true);
  check(
    'pratonton P: diluluskan RM194.68 → RM169.44; elaun RM28.50; beza −RM−25.24 + 28.50 = RM3.26',
    [previewRow(P.id).overtime.approvedAmount, previewRow(P.id).overtime.amount, previewRow(P.id).allowanceAmount, previewRow(P.id).difference],
    [194.68, 169.44, 28.5, 3.26],
  );
  check('pratonton P: sebab setiap hari', previewRow(P.id).overtime.days.map((row: { steps: Array<{ code: string }> }) => row.steps.map((step) => step.code)), [['dinner'], ['dinner', 'late', 'round'], ['midnight']]);
  check('pratonton Q: kehadiran penuh RM100', previewRow(Q.id).allowances.map((line: { amount: number }) => line.amount), [100]);
  check('pratonton tidak menulis slip gaji', await prisma.payslip.count({ where: { periodId: period.id } }), 0);

  // ------------------------------------------------------------------ payroll run
  /** Every payslip of the period, as the figures and lines a person would read. */
  const snapshot = async () =>
    (
      await prisma.payslip.findMany({
        where: { periodId: period.id },
        orderBy: { staffId: 'asc' },
        include: { lines: { orderBy: { sortOrder: 'asc' } } },
      })
    ).map((slip) => ({
      staffId: slip.staffId,
      money: [slip.gross, slip.allowanceAmount, slip.overtimeAmount, slip.epfWages, slip.epfEmployee, slip.socsoEmployee, slip.totalDeductions, slip.netPay, slip.epfEmployer].map(Number),
      overtimeMinutes: slip.overtimeMinutes,
      lines: slip.lines.map((line) => [line.kind, line.source, line.sourceId, line.label, Number(line.amount)]),
    }));
  const run = () => runPeriod({ ...period, range });
  const slipOf = (rows: Awaited<ReturnType<typeof snapshot>>, staffId: number) => rows.find((row) => row.staffId === staffId)!;

  section('  Larian gaji: MATI sama seperti sebelum (semua slip dalam tempoh)');
  await setRules({});
  await run();
  const baseline = await snapshot();
  check('P: lebih masa RM194.68, 540 minit, satu baris lama', [slipOf(baseline, P.id).money[2], slipOf(baseline, P.id).overtimeMinutes, slipOf(baseline, P.id).lines.filter((line) => line[1] === 'overtime')], [194.68, 540, [['earning', 'overtime', null, 'Kerja lebih masa diluluskan (9.00 jam)', 194.68]]]);
  check('P: tiada baris elaun automatik walaupun peraturan aktif wujud', slipOf(baseline, P.id).lines.filter((line) => line[1] === 'autoAllowance'), []);
  await setRules({ ...RULES_ON, otRulesEnabled: '0', allowancesEnabled: '0' });
  await run();
  check('peraturan ditetapkan tetapi suis induk MATI: setiap slip sama', await snapshot(), baseline);
  await prisma.attendanceAllowanceRule.updateMany({ where: { id: { in: created.rules } }, data: { active: false } });
  await setRules({ otRulesEnabled: '1', allowancesEnabled: '1' });
  await run();
  check('suis induk HIDUP tanpa peraturan berkesan: setiap slip sama', await snapshot(), baseline);
  await prisma.attendanceAllowanceRule.updateMany({ where: { id: { in: [shiftRule.id, mealRule.id, fullRule.id] } }, data: { active: true } });

  section('  Larian gaji: HIDUP');
  await setRules({ ...RULES_ON, allowancesEnabled: '1' });
  await run();
  const applied = await snapshot();
  const slipP = slipOf(applied, P.id);
  check(
    'P: baris lebih masa ikut peraturan dan selepas tengah malam (jumlah RM169.44)',
    slipP.lines.filter((line) => line[1] === 'overtime'),
    [
      ['earning', 'overtime', null, 'Kerja lebih masa diluluskan (6.50 jam ikut peraturan; 9.00 jam diluluskan)', 140.6],
      ['earning', 'overtime', null, 'Kerja lebih masa selepas tengah malam (1.00 jam, 2×)', 28.84],
    ],
  );
  check(
    'P: baris elaun automatik dengan peraturan sebagai sumber',
    slipP.lines.filter((line) => line[1] === 'autoAllowance'),
    [
      ['earning', 'autoAllowance', mealRule.id, 'Elaun Makan (1 hari × RM8.50)', 8.5],
      ['earning', 'autoAllowance', shiftRule.id, 'Elaun Syif Petang (1 hari × RM20.00)', 20],
    ],
  );
  check('P: kasar 3000 + 28.50 + 169.44 = RM3,197.94; lebih masa 450 minit', [slipP.money[0], slipP.money[1], slipP.money[2], slipP.overtimeMinutes], [3197.94, 28.5, 169.44, 450]);
  check('P: gaji KWSP = asas + elaun syif sahaja (makan dikecualikan) = RM3,020', slipP.money[3], 3020);
  check('P: kasar − potongan = bersih', Math.round((slipP.money[0]! - slipP.money[6]!) * 100) / 100, slipP.money[7]);
  const slipQ = slipOf(applied, Q.id);
  check('Q: kehadiran penuh RM100, lebih masa tidak berubah (label lama)', [slipQ.lines.filter((line) => line[1] === 'autoAllowance').map((line) => [line[3], line[4]]), slipQ.lines.filter((line) => line[1] === 'overtime').map((line) => line[3]), slipQ.money[0]], [[['Elaun Kehadiran Penuh', 100]], ['Kerja lebih masa diluluskan (1.00 jam)'], 3121.63]);
  check('peraturan tidak aktif RM999 tidak dibayar kepada sesiapa', applied.some((slip) => slip.lines.some((line) => line[4] === 999)), false);
  check('peraturan yang sudah dalam slip tidak boleh dibuang: 409', (await call('allowAdmin', 'DELETE', `/api/ot-allowance/rules/${String(shiftRule.id)}`)).status, 409);

  section('  Tempoh dikunci: slip tidak disentuh');
  await prisma.payrollPeriod.update({ where: { id: period.id }, data: { status: 'approved' } });
  check('proses semula tempoh diluluskan: 409', (await call('payAdmin', 'POST', `/api/payroll/periods/${String(period.id)}/process`)).status, 409);
  await setRules({});
  const lockedPreview = await call('payViewer', 'GET', `/api/ot-allowance/preview?periodId=${String(period.id)}`);
  check('pratonton tempoh dikunci: tidak boleh dibina semula', [lockedPreview.status, lockedPreview.body.period?.rebuildable], [200, false]);
  check('tetapan dimatikan selepas dikunci: slip kekal seperti dibayar', await snapshot(), applied);

  await app.close();
} finally {
  await prisma.hrModuleSetting.deleteMany({ where: { module: 'otAllow' } });
  for (const row of priorSettings) {
    await prisma.hrModuleSetting.create({ data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy } });
  }
  const accountIds = (await prisma.userAccount.findMany({ where: { staffId: { in: created.staff } }, select: { id: true } })).map((row) => row.id);
  await prisma.payslip.deleteMany({ where: { periodId: { in: created.periods } } });
  for (const loan of loans) {
    await prisma.staffLoan.update({ where: { id: loan.id }, data: { remainingBalance: loan.remainingBalance, paidInstalments: loan.paidInstalments, status: loan.status, closedOn: loan.closedOn } });
  }
  for (const advance of advances) {
    await prisma.staffAdvance.update({ where: { id: advance.id }, data: { remainingBalance: advance.remainingBalance, paidMonths: advance.paidMonths, status: advance.status, closedOn: advance.closedOn } });
  }
  await prisma.payrollPeriod.deleteMany({ where: { id: { in: created.periods } } });
  await prisma.attendanceAllowanceRule.deleteMany({ where: { id: { in: created.rules } } });
  await prisma.overtimeRequest.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.overtimeRate.deleteMany({ where: { id: { in: created.rates } } });
  await prisma.attendanceRecord.deleteMany({ where: { staffId: { in: created.staff } } });
  await prisma.shift.deleteMany({ where: { id: { in: created.shifts } } });
  await prisma.workPattern.deleteMany({ where: { id: { in: created.patterns } } });
  await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds }, createdAt: { gte: startedAt } } });
  await prisma.userAccount.deleteMany({ where: { id: { in: accountIds } } });
  await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
  await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
  const restored = await prisma.hrModuleSetting.findMany({ where: { module: 'otAllow' }, orderBy: { key: 'asc' } });
  check(
    'tetapan otAllow dipulihkan seperti asal',
    restored.map((row) => [row.key, row.value]),
    [...priorSettings].sort((a, b) => a.key.localeCompare(b.key)).map((row) => [row.key, row.value]),
  );
  check(
    'kebersihan: tiada staf, akaun, peraturan, tempoh atau syif ujian tertinggal',
    [
      await prisma.staff.count({ where: { id: { in: created.staff } } }),
      await prisma.userAccount.count({ where: { id: { in: accountIds } } }),
      await prisma.attendanceAllowanceRule.count({ where: { id: { in: created.rules } } }),
      await prisma.payrollPeriod.count({ where: { id: { in: created.periods } } }),
      await prisma.shift.count({ where: { id: { in: created.shifts } } }),
    ],
    [0, 0, 0, 0, 0],
  );
  await disconnectDb();
}

console.log(`\n${String(passes)} lulus, ${String(failures)} gagal`);
process.exit(failures === 0 ? 0 : 1);
