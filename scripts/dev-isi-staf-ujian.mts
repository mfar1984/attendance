/**
 * Dev only: fills the empty fields of the 5000 load-test staff ("Staf Ujian N", staff numbers
 * L00001–L05000) so payroll, leave, statutory and staff-record screens have realistic data to
 * work with.
 *
 * What it touches, and what it does not:
 *   - Only staff whose name starts with "Staf Ujian " AND whose number starts with "L".
 *   - Only fields that are empty (NULL or ''). A value already there, including anything typed
 *     in the screens since, is never overwritten. Running it again changes nothing.
 *   - Gender follows the MyKad rule (odd last digit = male) on the number already stored.
 *     Those numbers are placeholders (all dated 900101), so the date of birth is generated
 *     separately to give a spread of ages, including some at 60 and above.
 *   - Statutory numbers and bank accounts are made up and look nothing like real ones'
 *     sequences: they exist so screens and files have something to show.
 *   - Refuses to run against anything but a local database, and with NODE_ENV=production.
 *
 * Usage:
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/dev-isi-staf-ujian.mts          (dry run: counts only)
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/dev-isi-staf-ujian.mts --sahkan (writes)
 */
import { db, disconnectDb } from '../apps/server/src/db.js';
import { encryptSecret } from '../apps/server/src/crypto.js';

const write = process.argv.includes('--sahkan');

const raw = process.env['DATABASE_URL'] ?? '';
const host = (() => {
  try {
    return new URL(raw.replace(/^"|"$/g, '')).hostname;
  } catch {
    return '';
  }
})();
if (process.env['NODE_ENV'] === 'production' || !['127.0.0.1', 'localhost'].includes(host)) {
  console.error('Ditolak: skrip ini untuk pangkalan data dev tempatan sahaja.');
  process.exit(1);
}

/** Deterministic per staff id, so a rerun produces the same values for the fields it fills. */
function rng(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
}
const pick = <T>(r: () => number, list: readonly T[]): T => list[Math.floor(r() * list.length)] as T;
const between = (r: () => number, low: number, high: number): number => low + Math.floor(r() * (high - low + 1));
const iso = (y: number, m: number, d: number): Date => new Date(Date.UTC(y, m - 1, d));

/** Positions per department: title, salary range (RM), share of the department. */
const POSITIONS: Record<string, Array<{ title: string; min: number; max: number; weight: number; head?: boolean }>> = {
  Perubatan: [
    { title: 'Pakar Perubatan', min: 9000, max: 16000, weight: 1, head: true },
    { title: 'Pegawai Perubatan', min: 5200, max: 9500, weight: 5 },
    { title: 'Penolong Pegawai Perubatan', min: 2600, max: 5200, weight: 6 },
    { title: 'Pembantu Perawatan Kesihatan', min: 1700, max: 2800, weight: 4 },
  ],
  Kejururawatan: [
    { title: 'Ketua Jururawat', min: 4800, max: 7200, weight: 1, head: true },
    { title: 'Jururawat Terlatih', min: 2700, max: 5200, weight: 8 },
    { title: 'Jururawat Masyarakat', min: 2000, max: 3400, weight: 4 },
    { title: 'Pembantu Perawatan Kesihatan', min: 1700, max: 2800, weight: 3 },
  ],
  Farmasi: [
    { title: 'Ketua Pegawai Farmasi', min: 7000, max: 11000, weight: 1, head: true },
    { title: 'Pegawai Farmasi', min: 4500, max: 8000, weight: 4 },
    { title: 'Penolong Pegawai Farmasi', min: 2500, max: 4600, weight: 6 },
    { title: 'Pembantu Farmasi', min: 1700, max: 2600, weight: 3 },
  ],
  Pentadbiran: [
    { title: 'Pengurus Pentadbiran', min: 6000, max: 10000, weight: 1, head: true },
    { title: 'Penolong Pegawai Tadbir', min: 3000, max: 5000, weight: 3 },
    { title: 'Pembantu Tadbir', min: 1900, max: 3600, weight: 7 },
    { title: 'Pemandu', min: 1700, max: 2700, weight: 2 },
    { title: 'Pembantu Am Pejabat', min: 1600, max: 2300, weight: 3 },
  ],
};
const DEFAULT_POSITIONS = POSITIONS['Pentadbiran']!;

const BANKS = ['Maybank', 'CIMB Bank', 'Bank Islam', 'RHB Bank', 'Public Bank', 'Bank Rakyat', 'BSN', 'Hong Leong Bank', 'AmBank'] as const;
const STREETS = ['Jalan Kampung Nyabor', 'Jalan Oya', 'Jalan Pedada', 'Jalan Lanang', 'Jalan Tunku Osman', 'Jalan Brooke', 'Jalan Salim', 'Lorong Ulu Sungai Merah', 'Jalan Wong King Huo', 'Jalan Deshon'];
const TOWNS: Array<{ city: string; postcode: string }> = [
  { city: 'Sibu', postcode: '96000' },
  { city: 'Sibu', postcode: '96007' },
  { city: 'Sibu', postcode: '96100' },
  { city: 'Kanowit', postcode: '96700' },
  { city: 'Sarikei', postcode: '96100' },
  { city: 'Selangau', postcode: '96000' },
];

const empty = (value: unknown): boolean => value === null || value === undefined || value === '';

const departments = new Map((await db().department.findMany({ select: { id: true, name: true } })).map((d) => [d.id, d.name]));
const patterns = await db().workPattern.findMany({ where: { active: true }, select: { id: true, name: true }, orderBy: { id: 'asc' } });
const dayPattern = patterns.find((p) => !/malam|night/i.test(p.name)) ?? patterns[0];
const nightPattern = patterns.find((p) => /malam|night/i.test(p.name));

const staff = await db().staff.findMany({
  where: { fullName: { startsWith: 'Staf Ujian ' }, employeeNo: { startsWith: 'L' } },
  orderBy: { id: 'asc' },
});
console.log(`Staf Ujian dijumpai: ${String(staff.length)}${write ? '' : ' (larian kering: tiada apa ditulis; tambah --sahkan untuk menulis)'}`);

// One head per department: the first test staff member of each department becomes its head,
// unless a head was already chosen by hand (a staff member others report to).
const heads = new Map<number, number>();
for (const row of staff) {
  if (row.departmentId !== null && !heads.has(row.departmentId)) heads.set(row.departmentId, row.id);
}

const filled: Record<string, number> = {};
const updates: Array<{ id: number; data: Record<string, unknown> }> = [];
for (const row of staff) {
  const r = rng(row.id);
  const deptName = row.departmentId !== null ? (departments.get(row.departmentId) ?? '') : '';
  const isHead = row.departmentId !== null && heads.get(row.departmentId) === row.id;
  const options = POSITIONS[deptName] ?? DEFAULT_POSITIONS;
  const position = isHead
    ? (options.find((p) => p.head) ?? options[0]!)
    : (() => {
        const pool = options.filter((p) => !p.head);
        const total = pool.reduce((sum, p) => sum + p.weight, 0);
        let roll = r() * total;
        for (const p of pool) {
          roll -= p.weight;
          if (roll < 0) return p;
        }
        return pool[pool.length - 1]!;
      })();

  // Ages 20–64, a few at 60 and above (KWSP treats them differently).
  const age = r() < 0.04 ? between(r, 60, 64) : between(r, 20, 59);
  const birthYear = 2026 - age;
  const dob = iso(birthYear, between(r, 1, 12), between(r, 1, 28));
  const hireYear = Math.max(birthYear + 19, between(r, 2005, 2026));
  const hire = iso(Math.min(hireYear, 2026), between(r, 1, 12), between(r, 1, 28));
  const married = age >= 26 && r() < 0.65;
  const salaryStep = 50;
  const salary = Math.round(between(r, position.min, position.max) / salaryStep) * salaryStep;
  const town = pick(r, TOWNS);
  const icDigits = (row.icNo ?? '').replace(/\D/g, '');
  const lastDigit = Number(icDigits.slice(-1));

  const wanted: Record<string, unknown> = {
    gender: Number.isFinite(lastDigit) && icDigits.length >= 12 ? (lastDigit % 2 === 1 ? 'male' : 'female') : pick(r, ['male', 'female']),
    dateOfBirth: dob,
    citizenship: r() < 0.97 ? 'citizen' : 'pr',
    maritalStatus: married ? 'married' : age >= 45 && r() < 0.1 ? pick(r, ['divorced', 'widowed']) : 'single',
    spouseWorking: married ? r() < 0.6 : null,
    childrenCount: married ? between(r, 0, 4) : 0,
    position: position.title,
    hireDate: hire,
    basicSalary: salary.toFixed(2),
    addressLine1: `No. ${String(between(r, 1, 250))}, ${pick(r, STREETS)}`,
    city: town.city,
    postcode: town.postcode,
    state: 'Sarawak',
    country: 'Malaysia',
    // Made-up numbers in a test-only shape: the "9" prefix keeps them apart from real series.
    epfNo: `9${String(row.id).padStart(7, '0')}`,
    socsoNo: icDigits.length >= 12 ? icDigits : null,
    taxNo: `IG9${String(row.id).padStart(9, '0')}`,
    bankName: pick(r, BANKS),
    workPatternId: deptName === 'Kejururawatan' && nightPattern && r() < 0.35 ? nightPattern.id : (dayPattern?.id ?? null),
    reportsToId: !isHead && row.departmentId !== null ? (heads.get(row.departmentId) ?? null) : null,
  };

  const data: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(wanted)) {
    if (value === null || value === undefined) continue;
    if (!empty((row as unknown as Record<string, unknown>)[field])) continue;
    data[field] = value;
    filled[field] = (filled[field] ?? 0) + 1;
  }
  if (empty(row.bankAccountEncrypted)) {
    const account = `9${String(between(r, 10, 99))}${String(row.id).padStart(9, '0')}`;
    data['bankAccountEncrypted'] = write ? encryptSecret(account) : '(disulitkan)';
    filled['bankAccountEncrypted'] = (filled['bankAccountEncrypted'] ?? 0) + 1;
  }
  if (Object.keys(data).length > 0) updates.push({ id: row.id, data });
}

console.log(`Staf yang akan dikemas kini: ${String(updates.length)}`);
console.log('Medan kosong yang diisi:', JSON.stringify(filled));

if (write && updates.length > 0) {
  const chunk = 250;
  for (let index = 0; index < updates.length; index += chunk) {
    const part = updates.slice(index, index + chunk);
    await db().$transaction(part.map((entry) => db().staff.update({ where: { id: entry.id }, data: entry.data as never })));
    process.stdout.write(`\r  ditulis ${String(Math.min(index + chunk, updates.length))}/${String(updates.length)}`);
  }
  process.stdout.write('\n');
  console.log('Selesai.');
}

await disconnectDb();
