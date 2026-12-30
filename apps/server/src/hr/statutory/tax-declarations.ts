/**
 * TP1 and TP3 as HR records them: the checks, with no database and no clock.
 *
 * TP3 is remuneration from earlier employment in the same year; TP1 is a deduction, rebate or
 * zakat the employee declares to the employer month by month. Both feed the PCB calculation once
 * the LHDN specification is implemented, and neither changes a payslip on its own.
 *
 * No relief category, cap or amount is written here: the categories are typed by HR from the
 * official TP1 form, and the caps belong to the specification, which could not be obtained (see
 * `sources.ts`). A cap check is added with the specification, not guessed before it.
 */

export const RESIDENCIES = ['resident', 'nonResident'] as const;
export type Residency = (typeof RESIDENCIES)[number];

/** `relief` reduces chargeable income, `rebate` and `zakat` reduce the tax itself. */
export const RELIEF_KINDS = ['relief', 'rebate', 'zakat'] as const;
export type ReliefKind = (typeof RELIEF_KINDS)[number];

export interface TaxYearInput {
  residency: Residency | null;
  disabledSelf: boolean | null;
  spouseDisabled: boolean | null;
  childrenUnder18: number | null;
  childrenStudying: number | null;
  childrenDisabled: number | null;
  prevEmployerName: string | null;
  prevEmployerTaxNo: string | null;
  /** `YYYY-MM-DD` */
  prevFrom: string | null;
  prevTo: string | null;
  prevGross: number;
  prevEpf: number;
  prevPcb: number;
  prevZakat: number;
  prevOtherDeductions: number;
  note: string | null;
}

export interface ReliefInput {
  month: number;
  kind: ReliefKind;
  category: string;
  amount: number;
  note: string | null;
}

export const TAX_YEAR_MIN = 2020;
export const TAX_YEAR_MAX = 2100;
const MAX_AMOUNT = 10_000_000;

export function validYear(year: number): boolean {
  return Number.isInteger(year) && year >= TAX_YEAR_MIN && year <= TAX_YEAR_MAX;
}

const isSen = (value: number): boolean => Math.abs(Math.round(value * 100) - value * 100) < 1e-6;

/** Field faults as label keys; empty means it may be saved. */
export function checkTaxYear(year: number, input: TaxYearInput): Record<string, string> {
  const faults: Record<string, string> = {};
  if (!validYear(year)) faults.year = 'statutory.tax.fault.year';

  for (const key of ['childrenUnder18', 'childrenStudying', 'childrenDisabled'] as const) {
    const value = input[key];
    if (value !== null && (!Number.isInteger(value) || value < 0 || value > 30)) {
      faults[key] = 'statutory.tax.fault.children';
    }
  }

  for (const key of ['prevGross', 'prevEpf', 'prevPcb', 'prevZakat', 'prevOtherDeductions'] as const) {
    const value = input[key];
    if (!Number.isFinite(value) || value < 0 || value > MAX_AMOUNT || !isSen(value)) {
      faults[key] = 'statutory.tax.fault.amount';
    }
  }

  const inYear = (key: string | null): boolean => key === null || key.slice(0, 4) === String(year);
  if (!inYear(input.prevFrom)) faults.prevFrom = 'statutory.tax.fault.prevOutsideYear';
  if (!inYear(input.prevTo)) faults.prevTo = 'statutory.tax.fault.prevOutsideYear';
  if (input.prevFrom !== null && input.prevTo !== null && input.prevTo < input.prevFrom) {
    faults.prevTo = 'statutory.tax.fault.prevOrder';
  }

  // Figures from an earlier employer with no employer named cannot be checked against its EA.
  const anyPrevious =
    input.prevGross > 0 || input.prevEpf > 0 || input.prevPcb > 0 || input.prevZakat > 0 || input.prevOtherDeductions > 0;
  if (anyPrevious && (input.prevEmployerName === null || input.prevEmployerName.trim() === '')) {
    faults.prevEmployerName = 'statutory.tax.fault.prevEmployer';
  }
  return faults;
}

export function checkRelief(input: ReliefInput): Record<string, string> {
  const faults: Record<string, string> = {};
  if (!Number.isInteger(input.month) || input.month < 1 || input.month > 12) {
    faults.month = 'statutory.relief.fault.month';
  }
  if (!(RELIEF_KINDS as readonly string[]).includes(input.kind)) faults.kind = 'statutory.relief.fault.kind';
  if (input.category.trim().length === 0 || input.category.length > 120) {
    faults.category = 'statutory.relief.fault.category';
  }
  if (!Number.isFinite(input.amount) || input.amount <= 0 || input.amount > 1_000_000 || !isSen(input.amount)) {
    faults.amount = 'statutory.relief.fault.amount';
  }
  return faults;
}

/** Totals of the declared lines up to and including a month, by kind, to the sen. */
export function reliefTotals(
  lines: ReadonlyArray<{ month: number; kind: string; amount: number }>,
  throughMonth: number,
): Record<ReliefKind, number> {
  const sen: Record<ReliefKind, number> = { relief: 0, rebate: 0, zakat: 0 };
  for (const line of lines) {
    if (line.month > throughMonth) continue;
    if (!(RELIEF_KINDS as readonly string[]).includes(line.kind)) continue;
    sen[line.kind as ReliefKind] += Math.round(line.amount * 100);
  }
  return { relief: sen.relief / 100, rebate: sen.rebate / 100, zakat: sen.zakat / 100 };
}
