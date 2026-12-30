/**
 * Monthly tax deduction (PCB): the inputs a calculation needs, the slot an implementation of the
 * LHDN specification plugs into, and the check that a suggestion still matches its payslip.
 *
 * ## There is no calculation here yet, on purpose
 *
 * PCB must follow LHDN's "Spesifikasi Kaedah Pengiraan Berkomputer PCB" for the year, and be
 * tested against the specification's own worked examples to the sen. That document could not be
 * downloaded from here (the LHDN site blocks automated downloads; see `sources.ts`), and writing
 * the formula or the tax bands from memory is exactly what this module must not do: a wrong PCB
 * under-deducts, and the employee pays the difference at assessment.
 *
 * So `ENGINES` is empty. Everything around it is built and tested — the TP1/TP3 inputs, the
 * suggestion, accept and override, the stale check, the lock on approved periods — with a test
 * engine standing in, so implementing the specification is one file and its tests.
 *
 * When one is added, it must:
 *   - name the specification it implements in `title` and `source` (document, year, page);
 *   - cover only the years that specification covers;
 *   - be tested in `scripts/test-statutory-pcb.mts` against every worked example in the document.
 *
 * The screen never claims the figure is approved or certified by LHDN. It says the figure follows
 * the published specification and must be checked with LHDN's own calculator.
 */
import { createHash } from 'node:crypto';

/** Everything one payslip's PCB may depend on, as gathered from the database. */
export interface PcbInput {
  year: number;
  month: number;
  /**
   * The payslip's own columns, not its lines: automatic allowances (`source = 'autoAllowance'`)
   * are inside `allowanceAmount` and split overtime lines inside `overtimeAmount`, and `gross`
   * holds every earning whatever its line source. An engine that needs regular versus additional
   * remuneration splits these columns, never a fixed list of line sources.
   */
  payslip: {
    basicSalary: number;
    allowanceAmount: number;
    overtimeAmount: number;
    bonusAmount: number;
    commissionAmount: number;
    gross: number;
    epfEmployee: number;
    socsoEmployee: number;
    eisEmployee: number;
    lindungEmployee: number;
  };
  staff: {
    citizenship: string | null;
    maritalStatus: string | null;
    spouseWorking: boolean | null;
    childrenCount: number | null;
    /** `YYYY-MM-DD` */
    dateOfBirth: string | null;
  };
  /** TP1 profile and TP3, null when HR has recorded nothing for the year. */
  declaration: {
    residency: string | null;
    disabledSelf: boolean | null;
    spouseDisabled: boolean | null;
    childrenUnder18: number | null;
    childrenStudying: number | null;
    childrenDisabled: number | null;
    prevGross: number;
    prevEpf: number;
    prevPcb: number;
    prevZakat: number;
    prevOtherDeductions: number;
    updatedAt: string;
  } | null;
  /** TP1 lines for the year up to and including this month. */
  reliefs: Array<{ month: number; kind: string; category: string; amount: number }>;
  /** This employer's earlier payslips in the same year (approved, paid or closed periods). */
  earlier: { months: number; gross: number; epfEmployee: number; pcb: number };
}

export interface PcbResult {
  /** Ringgit, to the sen, never negative. */
  amount: number;
  /** The intermediate figures, keyed as the specification names them, for the screen to show. */
  breakdown: Array<{ key: string; value: number }>;
}

export interface PcbEngine {
  id: string;
  /** The specification implemented, as its cover names it. */
  title: string;
  /** Its URL and the pages the formula and examples are on. */
  source: string;
  covers(year: number): boolean;
  compute(input: PcbInput): PcbResult;
}

/**
 * The implementations of the LHDN specification. Empty until the document is obtained.
 */
const ENGINES: PcbEngine[] = [];

let testEngines: PcbEngine[] | null = null;

/** The implementation for a year, or null when none exists for it. */
export function pcbEngineFor(year: number): PcbEngine | null {
  return (testEngines ?? ENGINES).find((engine) => engine.covers(year)) ?? null;
}

/**
 * For `scripts/test-statutory-pcb.mts` only: replaces the list so the workflow can be exercised
 * with an engine that is obviously not a tax calculation. Null puts the real (empty) list back.
 */
export function setPcbEnginesForTesting(engines: PcbEngine[] | null): void {
  testEngines = engines;
}

/**
 * A fingerprint of the inputs, so a suggestion computed from figures that have since changed is
 * recognised as stale and cannot be accepted. The payslip's own PCB is not part of it: accepting
 * a suggestion writes that figure, and must not make the suggestion stale.
 */
export function pcbDigest(input: PcbInput): string {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex');
}

/** A result checked before it is stored: finite, not negative, whole sen. */
export function cleanResult(result: PcbResult): PcbResult | null {
  const amount = result.amount;
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) return null;
  if (Math.abs(Math.round(amount * 100) - amount * 100) > 1e-6) return null;
  return { amount: Math.round(amount * 100) / 100, breakdown: result.breakdown };
}
