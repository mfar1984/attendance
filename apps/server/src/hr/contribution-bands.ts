/**
 * Statutory contributions from the official band tables, and the category a person falls in.
 *
 * Import-free apart from `money.ts`, like `payroll.ts`: the rows arrive as an argument, so the
 * tests run this exact source against the rows migration 011 put in the database.
 *
 * ## The bands
 *
 * PERKESO prints SOCSO, EIS and LINDUNG 24 Jam as wage bands with fixed sen amounts, not as a
 * percentage. A wage belongs to the row with `wageFrom < wage <= wageTo`; the top row has no
 * `wageTo` ("melebihi RM6,000"). Row 1 starts at 0 ("gaji hingga RM30"), and a wage of 0 is in no
 * row: no wages, no contribution.
 *
 * ## The category, from PERKESO's own wording (perkeso.gov.my, "Caruman")
 *
 *   - SOCSO Jenis Pertama: under 60. Jenis Kedua (employer only): 60 and over, and "pekerja baharu
 *     yang mulai umur 55 tahun" with no contribution before 55.
 *   - EIS: "berumur dari 18 tahun hingga 60 tahun", except those 57 and over with nothing
 *     contributed before 57.
 *   - LINDUNG 24 Jam: no age limit (FAQ Ver2.3, s.4); who is charged is `lindungDecision`'s call.
 *
 * ## Foreign workers
 *
 *   - SOCSO: the same two categories as a local worker. Since 1 July 2024 the Invalidity Scheme
 *     covers foreign workers too, so Jenis Pertama is employer 1.25% + 0.5% and worker 0.5%, and
 *     Jenis Kedua (employer only) is for one who first entered the scheme at 55 or has reached 60
 *     (perkeso.gov.my, "Foreign Workers (LINDUNG PEKERJA)"). The 2022 leaflet that showed the
 *     Employment Injury Scheme alone, employer 1.25%, predates the extension.
 *   - EIS: not covered. Act 800, First Schedule, paragraph 10 (P.U. (A) 355/2018) takes "mana-mana
 *     pekerja asing" out of the Act, except a permanent resident and the holders of the identity
 *     cards in reg. 5(3)(c) of the National Registration Regulations 1990; PERKESO's "Clarification
 *     on Coverage for Foreign Workers" (24 Dec 2018) says the same. `pr` keeps EIS. A foreign worker
 *     holding a 5(3)(c) card is not told apart by the staff record and gets a note.
 *
 * Contribution history before this employer is not on record, so a person who joined at 55 or 57
 * stays on the side that contributes (Jenis Pertama; EIS charged) and the payslip says so. Paying
 * more can be refunded; paying less carries a penalty. The same reasoning places the month a
 * birthday falls in: someone who turns 60 during the month is still under 60 for that month, and
 * someone who turns 18 during it is charged EIS for it.
 *
 * ## Nothing is guessed silently
 *
 * A missing date of birth or citizenship is not inferred from the IC number or anything else. The
 * run uses the default (under 60, local) and writes a note code onto the payslip, which every
 * screen shows.
 */
import { toSen } from './money.js';

export interface ContributionBand {
  scheme: string;
  category: string;
  /** `YYYY-MM-DD` */
  effectiveFrom: string;
  effectiveTo: string | null;
  wageFrom: number;
  wageTo: number | null;
  employer: number;
  employee: number;
  source?: string;
}

export type SocsoCategory = 'first' | 'second';

export const STATUTORY_NOTES = [
  'noDob',
  'noCitizenship',
  'joinedAfter55',
  'joinedAfter57',
  'foreignNoEis',
  'categoryNotApplied',
  'noBandsSocso',
  'noBandsEis',
  'noBandsLindung',
] as const;

export type StatutoryNote = (typeof STATUTORY_NOTES)[number];

export interface StatutoryStanding {
  socso: SocsoCategory;
  eis: boolean;
  notes: StatutoryNote[];
  /** At the period's first day; null without a date of birth. */
  age: number | null;
}

/** The rows in force in a month, by its first day. */
export function bandsForMonth(
  all: readonly ContributionBand[],
  monthStartKey: string,
): ContributionBand[] {
  return all.filter(
    (row) =>
      row.effectiveFrom <= monthStartKey &&
      (row.effectiveTo === null || row.effectiveTo >= monthStartKey),
  );
}

/** The row a wage belongs to, or null when there is none (no wages, or no table that month). */
export function bandFor(
  rows: readonly ContributionBand[],
  scheme: string,
  category: string,
  wages: number,
): ContributionBand | null {
  const wage = toSen(Number.isFinite(wages) ? wages : 0);
  if (wage <= 0) return null;
  // Compared in sen, so a float a hair over a boundary cannot land in the next row.
  const sen = Math.round(wage * 100);
  return (
    rows.find(
      (row) =>
        row.scheme === scheme &&
        row.category === category &&
        sen > Math.round(row.wageFrom * 100) &&
        (row.wageTo === null || sen <= Math.round(row.wageTo * 100)),
    ) ?? null
  );
}

/** Whole years from a date of birth to a day, both `YYYY-MM-DD`. */
export function ageOn(dobKey: string, dayKey: string): number {
  const [by, bm, bd] = dobKey.split('-').map(Number) as [number, number, number];
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number];
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

/** The SOCSO category and EIS liability for a period, with the notes for what had to be assumed. */
export function statutoryStanding(
  person: { dateOfBirth: string | null; citizenship: string | null; hireDate: string | null },
  periodFromKey: string,
  periodToKey: string,
): StatutoryStanding {
  const notes: StatutoryNote[] = [];
  if (person.citizenship === null || person.citizenship === '') notes.push('noCitizenship');
  const foreign = person.citizenship === 'foreign';
  if (foreign) notes.push('foreignNoEis');

  if (person.dateOfBirth === null) {
    notes.unshift('noDob');
    return { socso: 'first', eis: !foreign, notes, age: null };
  }

  const age = ageOn(person.dateOfBirth, periodFromKey);
  const ageAtEnd = ageOn(person.dateOfBirth, periodToKey);
  const joinedAt =
    person.hireDate === null ? null : ageOn(person.dateOfBirth, person.hireDate);

  const socso: SocsoCategory = age >= 60 ? 'second' : 'first';
  if (socso === 'first' && joinedAt !== null && joinedAt >= 55) notes.push('joinedAfter55');

  const eis = !foreign && age < 60 && ageAtEnd >= 18;
  if (eis && joinedAt !== null && joinedAt >= 57) notes.push('joinedAfter57');

  return { socso, eis, notes, age };
}

export interface BandFigures {
  socso: { employee: number; employer: number } | null;
  eis: { employee: number; employer: number } | null;
  /** Null when charged but no LINDUNG table covers the month. */
  lindung: number | null;
  notes: StatutoryNote[];
}

/**
 * SOCSO, EIS and LINDUNG for one payslip from the month's rows.
 *
 * A scheme with no row for the month comes back null with a note, and the run keeps its
 * percentage figure for that scheme: a missing table is said, not filled in.
 */
export function bandFigures(
  rows: readonly ContributionBand[],
  wages: number,
  standing: Pick<StatutoryStanding, 'socso' | 'eis'>,
  lindungCharged: boolean,
): BandFigures {
  const notes: StatutoryNote[] = [];
  const has = (scheme: string) => rows.some((row) => row.scheme === scheme);
  const zero = { employee: 0, employer: 0 };
  const noWages = !(toSen(Number.isFinite(wages) ? wages : 0) > 0);

  let socso: BandFigures['socso'] = null;
  if (!has('socso')) notes.push('noBandsSocso');
  else if (noWages) socso = zero;
  else {
    const row = bandFor(rows, 'socso', standing.socso, wages);
    socso = row === null ? null : { employee: row.employee, employer: row.employer };
    if (row === null) notes.push('noBandsSocso');
  }

  let eis: BandFigures['eis'] = null;
  if (!standing.eis || noWages) eis = zero;
  else if (!has('eis')) notes.push('noBandsEis');
  else {
    const row = bandFor(rows, 'eis', 'all', wages);
    eis = row === null ? null : { employee: row.employee, employer: row.employer };
    if (row === null) notes.push('noBandsEis');
  }

  let lindung: number | null = null;
  if (!lindungCharged || noWages) lindung = 0;
  else if (!has('lindung')) notes.push('noBandsLindung');
  else {
    const row = bandFor(rows, 'lindung', 'all', wages);
    lindung = row === null ? null : row.employee;
    if (row === null) notes.push('noBandsLindung');
  }

  return { socso, eis, lindung, notes };
}

/** Note codes as the payslip stores them. */
export function notesText(notes: readonly StatutoryNote[]): string | null {
  const unique = [...new Set(notes)];
  return unique.length === 0 ? null : unique.join(',');
}

/** Note codes back from the payslip column, unknown codes dropped. */
export function parseNotes(text: string | null | undefined): StatutoryNote[] {
  if (!text) return [];
  return text
    .split(',')
    .map((code) => code.trim())
    .filter((code): code is StatutoryNote => (STATUTORY_NOTES as readonly string[]).includes(code));
}
