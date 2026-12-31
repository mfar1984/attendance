/**
 * Payroll arithmetic: the statutory three and LINDUNG 24 Jam, the payslip totals, and the period
 * guards.
 *
 * Import-free apart from `money.ts`, so `scripts/test-payroll.mts` executes this exact source
 * rather than a paraphrase of it. Nothing here touches a database and nothing here reads a
 * clock — the rates arrive as an argument and the attendance figures arrive as an argument.
 *
 * ## The rates are DATA, and they are not verified
 *
 * Every figure in `STATUTORY_DEFAULTS` is seeded as an editable setting flagged for review, not
 * as a constant, and that is not a style preference. EPF's employer rate steps down at a wage
 * threshold; SOCSO and EIS have wage ceilings that have moved twice by government announcement.
 * A rate in a source file means a deployment to obey the law.
 *
 * **These defaults have not been checked against the current PERKESO or KWSP schedules.** They
 * are a starting point so the screens are usable, and the settings screen says so in as many
 * words. Finance must confirm them before a period is paid.
 *
 * Two known approximations, both stated on the settings screen rather than hidden here:
 *
 *   - **SOCSO and EIS are a percentage with a ceiling.** The real contribution is a wage-band
 *     table of fixed sen amounts, roughly thirty rows. The percentage is close and it is not
 *     exact, so a statement produced from this will not reconcile to PERKESO to the sen.
 *   - **PCB is zero.** It depends on declared reliefs, marital status and dependants under the
 *     LHDN schedule. A guessed figure under-deducts and leaves the employee holding the bill at
 *     assessment, so the field is enterable per payslip and computed by nothing.
 */

import { MAX_BONUS_MONTHS } from './kpi.js';
import { toSen } from './money.js';

// ---------------------------------------------------------------------------
// Statutory rates
// ---------------------------------------------------------------------------

/**
 * The rates and thresholds a run needs. Percentages, not fractions.
 *
 * Held as a flat record of strings in `hr_module_settings` under module `payroll`, and parsed
 * by `parseStatutory` below.
 */
export interface StatutoryRates {
  epfEmployeeRate: number;
  /** Employer rate while EPF wages are at or below `epfWageThreshold`. */
  epfEmployerRate: number;
  /** Employer rate above that threshold. Statutorily the lower of the two. */
  epfEmployerRateHigh: number;
  epfWageThreshold: number;
  /** Whether bonus and commission count as EPF wages. They do; a company may differ. */
  epfIncludeBonus: boolean;
  /**
   * Whether overtime pay counts in the SOCSO, EIS and LINDUNG wage (F6). It does by statute: Akta 4
   * s.2(24) and Akta 800 s.2 define "gaji" as including payment for overtime, and PERKESO's
   * LINDUNG 24 Jam FAQ (S26) uses the same definition (see `statutory/sources.ts`). Off by default
   * because turning it on changes pay; the payroll settings screen cites the sections.
   */
  socsoIncludeOvertime: boolean;
  socsoEmployeeRate: number;
  socsoEmployerRate: number;
  /** Wages above this attract no more SOCSO. 0 disables the ceiling. */
  socsoWageCeiling: number;
  eisEmployeeRate: number;
  eisEmployerRate: number;
  eisWageCeiling: number;
}

/**
 * Starting values, at the figures that were current when this was written.
 *
 * Seeded as rows so they can be corrected without a deployment. See the file header: these are
 * NOT verified against a current statutory schedule.
 */
export const STATUTORY_DEFAULTS: StatutoryRates = {
  epfEmployeeRate: 11,
  epfEmployerRate: 13,
  epfEmployerRateHigh: 12,
  epfWageThreshold: 5000,
  epfIncludeBonus: true,
  socsoIncludeOvertime: false,
  socsoEmployeeRate: 0.5,
  socsoEmployerRate: 1.75,
  socsoWageCeiling: 6000,
  eisEmployeeRate: 0.2,
  eisEmployerRate: 0.2,
  eisWageCeiling: 6000,
};

/** Non-rate settings the module carries. Kept separate: these are not money. */
export const PAYROLL_SETTING_DEFAULTS = {
  epfEmployeeRate: '11',
  epfEmployerRate: '13',
  epfEmployerRateHigh: '12',
  epfWageThreshold: '5000',
  epfIncludeBonus: '1',
  /** Off until an administrator turns it on; see `StatutoryRates.socsoIncludeOvertime`. */
  socsoIncludeOvertime: '0',
  socsoEmployeeRate: '0.5',
  socsoEmployerRate: '1.75',
  socsoWageCeiling: '6000',
  eisEmployeeRate: '0.2',
  eisEmployerRate: '0.2',
  eisWageCeiling: '6000',
  /** Day of the month wages are transferred. Offered as the default on a new period. */
  payDay: '25',
  /**
   * Whether an operator has confirmed the rates against a current statutory schedule.
   *
   * `'0'` until somebody says otherwise, and the screen carries a warning while it is. This is
   * the one setting that exists to be answered rather than tuned: seeded rates that nobody has
   * checked look identical to rates that finance signed off.
   */
  ratesReviewed: '0',
  /*
   * Attendance deductions. Both off until somebody turns them on: whether pay is docked for an
   * absence or for lateness is the employer's policy, and a default that docked pay would be a
   * policy nobody chose.
   */
  deductAbsent: '0',
  deductLate: '0',
  /** Days a month's basic salary is divided by to get a day's pay. 26 is the Employment Act's. */
  dayDivisor: '26',
  /** Working hours in a day, for turning a day's pay into a minute's. */
  hoursPerDay: '8',
} as const;

export type PayrollSettingKey = keyof typeof PAYROLL_SETTING_DEFAULTS;

export const PAYROLL_SETTING_KEYS = Object.keys(
  PAYROLL_SETTING_DEFAULTS,
) as PayrollSettingKey[];

export type PayrollSettings = Record<PayrollSettingKey, string>;

/** The rates out of a settings record, falling back to the default per key. */
export function parseStatutory(settings: Partial<PayrollSettings>): StatutoryRates {
  const number = (key: PayrollSettingKey, fallback: number): number => {
    const raw = settings[key];
    if (raw === undefined || raw.trim() === '') return fallback;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : fallback;
  };

  return {
    epfEmployeeRate: number('epfEmployeeRate', STATUTORY_DEFAULTS.epfEmployeeRate),
    epfEmployerRate: number('epfEmployerRate', STATUTORY_DEFAULTS.epfEmployerRate),
    epfEmployerRateHigh: number('epfEmployerRateHigh', STATUTORY_DEFAULTS.epfEmployerRateHigh),
    epfWageThreshold: number('epfWageThreshold', STATUTORY_DEFAULTS.epfWageThreshold),
    epfIncludeBonus: (settings.epfIncludeBonus ?? PAYROLL_SETTING_DEFAULTS.epfIncludeBonus) === '1',
    socsoIncludeOvertime: (settings.socsoIncludeOvertime ?? PAYROLL_SETTING_DEFAULTS.socsoIncludeOvertime) === '1',
    socsoEmployeeRate: number('socsoEmployeeRate', STATUTORY_DEFAULTS.socsoEmployeeRate),
    socsoEmployerRate: number('socsoEmployerRate', STATUTORY_DEFAULTS.socsoEmployerRate),
    socsoWageCeiling: number('socsoWageCeiling', STATUTORY_DEFAULTS.socsoWageCeiling),
    eisEmployeeRate: number('eisEmployeeRate', STATUTORY_DEFAULTS.eisEmployeeRate),
    eisEmployerRate: number('eisEmployerRate', STATUTORY_DEFAULTS.eisEmployerRate),
    eisWageCeiling: number('eisWageCeiling', STATUTORY_DEFAULTS.eisWageCeiling),
  };
}

/**
 * Field-level faults in a rates form, as label keys. Empty means it is acceptable.
 *
 * Refusal, not silent clamping. A rate quietly raised to a floor leaves the screen showing one
 * number and the run using another, and the difference only surfaces as a payslip nobody can
 * reproduce.
 */
export function checkStatutory(input: Partial<Record<PayrollSettingKey, string>>): Record<string, string> {
  const faults: Record<string, string> = {};

  const percent = (key: PayrollSettingKey): void => {
    const raw = input[key];
    if (raw === undefined) return;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      faults[key] = 'pay.settings.fault.percent';
    }
  };

  const amount = (key: PayrollSettingKey): void => {
    const raw = input[key];
    if (raw === undefined) return;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1_000_000) {
      faults[key] = 'pay.settings.fault.amount';
    }
  };

  percent('epfEmployeeRate');
  percent('epfEmployerRate');
  percent('epfEmployerRateHigh');
  percent('socsoEmployeeRate');
  percent('socsoEmployerRate');
  percent('eisEmployeeRate');
  percent('eisEmployerRate');
  amount('epfWageThreshold');
  amount('socsoWageCeiling');
  amount('eisWageCeiling');

  const divisor = input.dayDivisor;
  if (divisor !== undefined) {
    const value = Number(divisor);
    if (!Number.isFinite(value) || value < 1 || value > 31) {
      faults.dayDivisor = 'pay.settings.fault.dayDivisor';
    }
  }
  const hours = input.hoursPerDay;
  if (hours !== undefined) {
    const value = Number(hours);
    if (!Number.isFinite(value) || value < 1 || value > 24) {
      faults.hoursPerDay = 'pay.settings.fault.hoursPerDay';
    }
  }

  const payDay = input.payDay;
  if (payDay !== undefined) {
    const value = Number(payDay);
    if (!Number.isInteger(value) || value < 1 || value > 31) {
      faults.payDay = 'pay.settings.fault.payDay';
    }
  }

  /*
   * The employer rate above the threshold cannot exceed the one below it.
   *
   * The statutory step at the threshold goes down, never up. Entered backwards it
   * over-contributes for every senior employee, every month, and the employer pays that —
   * quietly, because both figures look plausible on their own.
   */
  const low = input.epfEmployerRate;
  const high = input.epfEmployerRateHigh;
  if (low !== undefined && high !== undefined && Number(high) > Number(low)) {
    faults.epfEmployerRateHigh = 'pay.settings.fault.step';
  }

  return faults;
}

// ---------------------------------------------------------------------------
// LINDUNG 24 Jam
// ---------------------------------------------------------------------------

/**
 * Where somebody stands with LINDUNG 24 Jam.
 *
 * `participating` is the law's default and the column's: a local employee who did nothing is in,
 * and a foreign worker under Act 4 always is. `optedOut` is a local employee's opt-out as PERKESO
 * recorded it. `otherEmployer` is somebody with more than one employer whose contribution the
 * other one deducts — PERKESO takes it at one employer only.
 */
export const LINDUNG_STATUSES = ['participating', 'optedOut', 'otherEmployer'] as const;

export type LindungStatus = (typeof LINDUNG_STATUSES)[number];

/**
 * The first contribution month the law covers, `YYYY-MM`.
 *
 * A floor under the rate rows rather than a rate row itself: a row dated earlier by mistake would
 * otherwise deduct from wages earned before the Act came into force.
 */
export const LINDUNG_START_MONTH = '2026-06';

/**
 * The first month an opt-out can reach.
 *
 * PERKESO's FAQ: June 2026 contributions are mandatory for everybody and not refundable, and
 * refunds run "mulai Julai 2026". An opt-out recorded with an earlier date is read from here.
 */
export const LINDUNG_OPT_OUT_FROM_MONTH = '2026-07';

/** One rate row, as the run reads it. `effectiveFrom` is `YYYY-MM-DD`, always the 1st. */
export interface LindungRateRow {
  effectiveFrom: string;
  employeeRate: number;
  wageCeiling: number;
  /** `YYYY-MM-DD`: the last day of this rate's phase, when the law states one. */
  phaseEndsOn?: string | null;
}

/** How many days ahead of a phase's end the screens start warning. About six months. */
export const LINDUNG_PHASE_WARN_DAYS = 183;

/** A phase that is about to end, or has ended, with no rate row entered after it. */
export interface LindungPhaseNotice {
  state: 'soon' | 'ended';
  /** `YYYY-MM-DD` */
  endsOn: string;
  /** Days from today to the end; negative once it has passed. */
  daysLeft: number;
  /** `YYYY-MM` of the row whose phase it is. */
  rateFrom: string;
  employeeRate: number;
}

/**
 * Whether the last rate row's phase is about to end, or already has.
 *
 * Only the last row matters: a row entered after it means the next phase is in, and the run moves
 * to it on its own. Without one the run keeps charging the last row's rate after its phase, which
 * under-deducts if the next phase is higher — so this is said before it happens, not after.
 * Nothing here enters a rate: the next phase's figure comes from PERKESO, typed in by a person.
 */
export function lindungPhaseNotice(
  schedule: readonly LindungRateRow[],
  todayKey: string,
  warnDays = LINDUNG_PHASE_WARN_DAYS,
): LindungPhaseNotice | null {
  let last: LindungRateRow | null = null;
  for (const row of schedule) {
    if (last === null || row.effectiveFrom > last.effectiveFrom) last = row;
  }
  if (last === null || !last.phaseEndsOn) return null;
  const day = 86_400_000;
  const daysLeft = Math.round(
    (Date.parse(`${last.phaseEndsOn}T00:00:00Z`) - Date.parse(`${todayKey}T00:00:00Z`)) / day,
  );
  if (!Number.isFinite(daysLeft) || daysLeft > warnDays) return null;
  return {
    state: daysLeft < 0 ? 'ended' : 'soon',
    endsOn: last.phaseEndsOn,
    daysLeft,
    rateFrom: last.effectiveFrom.slice(0, 7),
    employeeRate: last.employeeRate,
  };
}

/** What one payslip is charged, once it is decided that it is charged. */
export interface LindungTerms {
  employeeRate: number;
  wageCeiling: number;
  /** The row the figure came from, so a payslip can say which phase priced it. */
  effectiveFrom: string;
}

/** Why a payslip carries no LINDUNG deduction. */
export type LindungSkip = 'beforeStart' | 'noRate' | 'optedOut' | 'otherEmployer';

export type LindungDecision = { terms: LindungTerms } | { skip: LindungSkip };

/** `YYYY-MM` for a period's own month. */
export function monthKeyOf(year: number, month: number): string {
  return `${String(year)}-${String(month).padStart(2, '0')}`;
}

/**
 * The rate row in force for a contribution month: the latest one that has started by then.
 *
 * Null before `LINDUNG_START_MONTH` whatever the rows say, and null when no row has started.
 */
export function lindungRateFor(
  monthKey: string,
  schedule: readonly LindungRateRow[],
): LindungRateRow | null {
  if (monthKey < LINDUNG_START_MONTH) return null;
  let found: LindungRateRow | null = null;
  for (const row of schedule) {
    const starts = row.effectiveFrom.slice(0, 7);
    if (starts > monthKey) continue;
    if (found === null || starts > found.effectiveFrom.slice(0, 7)) found = row;
  }
  return found;
}

/**
 * Whether one person's payslip for one month is charged LINDUNG, and on what terms.
 *
 * The safest reading wherever the record is incomplete: an unknown status is treated as
 * participating, because that is the law's default, and an under-deduction is the employer's
 * liability (FAQ 43–44) while an over-deduction is refundable.
 *
 *   - Before June 2026: never.
 *   - `optedOut`: charged until the opt-out takes effect, which is never before July 2026 —
 *     June 2026 is mandatory for everybody. Ignored for a foreign worker, for whom the scheme is
 *     mandatory with no opt-out (FAQ 18): a recorded opt-out there is a data error, and charging
 *     is the side of it that is refundable.
 *   - `otherEmployer`: charged until the date recorded, then not; null means from the start.
 *   - `participating`, or anything unrecognised: charged.
 */
export function lindungDecision(
  monthKey: string,
  schedule: readonly LindungRateRow[],
  staff: {
    status: string | null | undefined;
    statusFrom: string | null | undefined;
    /** `foreign` makes an opt-out ineffective. Null or absent is treated as local. */
    citizenship?: string | null | undefined;
  },
): LindungDecision {
  if (monthKey < LINDUNG_START_MONTH) return { skip: 'beforeStart' };

  const row = lindungRateFor(monthKey, schedule);
  if (row === null) return { skip: 'noRate' };

  const fromMonth = staff.statusFrom ? staff.statusFrom.slice(0, 7) : null;

  if (staff.status === 'optedOut' && staff.citizenship !== 'foreign') {
    const takesEffect =
      fromMonth !== null && fromMonth > LINDUNG_OPT_OUT_FROM_MONTH
        ? fromMonth
        : LINDUNG_OPT_OUT_FROM_MONTH;
    if (monthKey >= takesEffect) return { skip: 'optedOut' };
  } else if (staff.status === 'otherEmployer') {
    if (fromMonth === null || monthKey >= fromMonth) return { skip: 'otherEmployer' };
  }

  return {
    terms: {
      employeeRate: row.employeeRate,
      wageCeiling: row.wageCeiling,
      effectiveFrom: row.effectiveFrom,
    },
  };
}

/**
 * The employee's contribution on the wages SOCSO is charged on, capped, to the sen.
 *
 * The same base as `socsoEmployee`: both are Act 4 contributions on the Act 4 definition of
 * wages, and two PERKESO lines computed on two different bases could not both be right.
 *
 * A percentage, like SOCSO here, while PERKESO's own schedule is a table of wage bands. That is
 * the approximation the settings screen already states for SOCSO and EIS, and it is replaced by
 * the bands in the next round of work, not in this one.
 */
export function lindungAmount(contributoryWages: number, terms: LindungTerms | null): number {
  if (terms === null) return 0;
  if (!Number.isFinite(terms.employeeRate) || terms.employeeRate <= 0) return 0;
  const base = capped(contributoryWages, terms.wageCeiling);
  return toSen((base * terms.employeeRate) / 100);
}

/**
 * Faults in one rate row as typed, as label keys. Empty means it may be saved.
 *
 * `effectiveFrom` arrives as `YYYY-MM`. The rate is capped at 10% because the Act's highest phase
 * is 1.25%, and a figure typed as `75` for 0.75 would otherwise take three-quarters of somebody's
 * wages.
 */
export function checkLindungRate(input: {
  effectiveFrom: string;
  employeeRate: number;
  wageCeiling: number;
  phaseEndsOn?: string | null;
}): Record<string, string> {
  const faults: Record<string, string> = {};
  if (input.phaseEndsOn) {
    if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(input.phaseEndsOn)) {
      faults.phaseEndsOn = 'pay.lindung.fault.phaseEnd';
    } else if (input.phaseEndsOn.slice(0, 7) < input.effectiveFrom) {
      faults.phaseEndsOn = 'pay.lindung.fault.phaseEndBefore';
    }
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.effectiveFrom)) {
    faults.effectiveFrom = 'pay.lindung.fault.month';
  } else if (input.effectiveFrom < LINDUNG_START_MONTH) {
    faults.effectiveFrom = 'pay.lindung.fault.beforeStart';
  }
  if (!Number.isFinite(input.employeeRate) || input.employeeRate <= 0 || input.employeeRate > 10) {
    faults.employeeRate = 'pay.lindung.fault.rate';
  }
  if (
    !Number.isFinite(input.wageCeiling) ||
    input.wageCeiling <= 0 ||
    input.wageCeiling > 1_000_000
  ) {
    faults.wageCeiling = 'pay.lindung.fault.ceiling';
  }
  return faults;
}

// ---------------------------------------------------------------------------
// The payslip
// ---------------------------------------------------------------------------

/** A wage figure clipped to a ceiling. A ceiling of 0 or below means no ceiling. */
export function capped(wages: number, ceiling: number): number {
  const value = Number.isFinite(wages) && wages > 0 ? wages : 0;
  if (!Number.isFinite(ceiling) || ceiling <= 0) return value;
  return Math.min(value, ceiling);
}

/** What somebody earns this period, before anything is taken off. */
export interface Earnings {
  basicSalary: number;
  /** Allowances that count toward the EPF wage base. */
  allowanceEpfLiable: number;
  /** Allowances that do not — a travel reimbursement is not wages. */
  allowanceExempt: number;
  overtimeAmount: number;
  bonusAmount: number;
  commissionAmount: number;
}

/**
 * Deductions the run is told about rather than works out.
 *
 * A loan instalment is a contract and PCB depends on somebody's declared reliefs. Neither is
 * arithmetic this function is entitled to invent.
 */
export interface KnownDeductions {
  taxDeduction: number;
  loanDeduction: number;
  advanceDeduction: number;
  otherDeductions: number;
}

export interface PayslipMath {
  gross: number;
  /** Wages attracting EPF: no overtime; bonus and commission only if the setting says so. */
  epfWages: number;
  /** Ordinary monthly wages, which is what SOCSO and EIS are charged on, before the ceiling. */
  contributoryWages: number;
  epfEmployee: number;
  epfEmployer: number;
  socsoEmployee: number;
  socsoEmployer: number;
  eisEmployee: number;
  eisEmployer: number;
  /** LINDUNG 24 Jam. The employee's alone: there is no employer share to this scheme. */
  lindungEmployee: number;
  totalDeductions: number;
  /** Claims and expenses paid back. Outside `gross` and every statutory base. */
  reimbursementAmount: number;
  netPay: number;
  /** Employer EPF + SOCSO + EIS. Deducted from nobody; it is what the person costs. */
  employerCost: number;
}

const finite = (value: number | undefined): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

/**
 * The wage SOCSO, EIS and LINDUNG are charged on, before any ceiling: basic and EPF-liable
 * allowances, and overtime once `socsoIncludeOvertime` is on (F6). One function for the
 * percentage arithmetic and the band tables, so the two can never charge different wages.
 */
export function contributoryWage(
  parts: { basicSalary: number; allowanceEpfLiable: number; overtimeAmount: number },
  rates: Pick<StatutoryRates, 'socsoIncludeOvertime'>,
): number {
  return toSen(
    finite(parts.basicSalary) +
      finite(parts.allowanceEpfLiable) +
      (rates.socsoIncludeOvertime ? finite(parts.overtimeAmount) : 0),
  );
}

/**
 * Everything one payslip needs, from the earnings and the rates.
 *
 * Rounded to the sen at every figure that reaches a `Decimal(12,2)` column, using `toSen` and
 * not `Math.round(v * 100) / 100` — the latter is a sen short at exactly the boundary it exists
 * to handle, and an hourly rate of 10.01 at 1.5× for one hour is exactly that number.
 *
 * Overtime sits outside the EPF base: overtime pay is not EPF wages. For SOCSO, EIS and LINDUNG it
 * is wages by statute (Akta 4 s.2(24), Akta 800 s.2), and counts once `socsoIncludeOvertime` is
 * on; off, the base is basic and EPF-liable allowances as before.
 */
export function computePayslip(
  earnings: Partial<Earnings>,
  known: Partial<KnownDeductions>,
  rates: StatutoryRates = STATUTORY_DEFAULTS,
  /** Null when this payslip is not charged LINDUNG; see `lindungDecision`. */
  lindung: LindungTerms | null = null,
  /**
   * Approved claims and expenses paid back on this payslip.
   *
   * A separate argument, not an earning, so no base below can reach it: it is money the employee
   * already spent for the employer, not pay, and charging EPF, SOCSO, EIS or LINDUNG on it would
   * take a contribution out of somebody's own receipt. It moves net pay and nothing else.
   */
  reimbursement = 0,
  /**
   * SOCSO, EIS and LINDUNG from the official band tables, when the run uses them. Each one given
   * replaces the percentage figure for that scheme; each one left out keeps it. Absent: nothing
   * changes from the percentage arithmetic.
   */
  statutory: {
    socso?: { employee: number; employer: number };
    eis?: { employee: number; employer: number };
    lindung?: number;
  } = {},
): PayslipMath {
  const basic = finite(earnings.basicSalary);
  const epfAllowance = finite(earnings.allowanceEpfLiable);
  const exemptAllowance = finite(earnings.allowanceExempt);
  const overtime = finite(earnings.overtimeAmount);
  const bonus = finite(earnings.bonusAmount);
  const commission = finite(earnings.commissionAmount);

  const gross = toSen(
    basic + epfAllowance + exemptAllowance + overtime + bonus + commission,
  );

  const epfWages = toSen(
    basic + epfAllowance + (rates.epfIncludeBonus ? bonus + commission : 0),
  );
  const contributoryWages = contributoryWage(
    { basicSalary: basic, allowanceEpfLiable: epfAllowance, overtimeAmount: overtime },
    rates,
  );

  /*
   * Strictly above the threshold takes the lower rate.
   *
   * At exactly the threshold the higher rate applies — the step is "above RM5,000", so
   * RM5,000.00 itself is on the lower side of it. `>=` here would move every employee sitting
   * exactly on the threshold to the wrong rate, which is a common salary figure.
   */
  const employerRate =
    epfWages > rates.epfWageThreshold ? rates.epfEmployerRateHigh : rates.epfEmployerRate;

  const socsoBase = capped(contributoryWages, rates.socsoWageCeiling);
  const eisBase = capped(contributoryWages, rates.eisWageCeiling);

  const epfEmployee = toSen((epfWages * rates.epfEmployeeRate) / 100);
  const epfEmployer = toSen((epfWages * employerRate) / 100);
  const socsoEmployee = toSen(statutory.socso?.employee ?? (socsoBase * rates.socsoEmployeeRate) / 100);
  const socsoEmployer = toSen(statutory.socso?.employer ?? (socsoBase * rates.socsoEmployerRate) / 100);
  const eisEmployee = toSen(statutory.eis?.employee ?? (eisBase * rates.eisEmployeeRate) / 100);
  const eisEmployer = toSen(statutory.eis?.employer ?? (eisBase * rates.eisEmployerRate) / 100);
  const lindungEmployee =
    statutory.lindung === undefined ? lindungAmount(contributoryWages, lindung) : toSen(statutory.lindung);

  const totalDeductions = toSen(
    epfEmployee +
      socsoEmployee +
      eisEmployee +
      lindungEmployee +
      finite(known.taxDeduction) +
      finite(known.loanDeduction) +
      finite(known.advanceDeduction) +
      finite(known.otherDeductions),
  );

  return {
    gross,
    epfWages,
    contributoryWages,
    epfEmployee,
    epfEmployer,
    socsoEmployee,
    socsoEmployer,
    eisEmployee,
    eisEmployer,
    lindungEmployee,
    totalDeductions,
    reimbursementAmount: toSen(finite(reimbursement)),
    netPay: toSen(gross - totalDeductions + finite(reimbursement)),
    employerCost: toSen(epfEmployer + socsoEmployer + eisEmployer),
  };
}

/**
 * What an approved claim or expense pays back, or 0 when it pays nothing yet.
 *
 * Two shapes of "approved", and they carry the amount in different columns:
 *   - decided by somebody: `approvedAmount`, which may be less than was claimed (a receipt over a
 *     category's cap is allowed at the cap);
 *   - a category that needs no approval: recorded `approved` on filing with `decidedAt` null and
 *     `approvedAmount` still zero, because nobody decided anything — the claimed `amount` is what
 *     was allowed.
 *
 * Anything not `approved` pays nothing, whatever its columns hold.
 */
export function reimbursementPayable(row: {
  status: string;
  decidedAt: Date | string | null;
  approvedAmount: number;
  amount: number;
}): number {
  if (row.status !== 'approved') return 0;
  const value = row.decidedAt === null ? row.amount : row.approvedAmount;
  return Number.isFinite(value) && value > 0 ? toSen(value) : 0;
}

// ---------------------------------------------------------------------------
// Attendance deductions
// ---------------------------------------------------------------------------

export interface AttendancePolicy {
  deductAbsent: boolean;
  deductLate: boolean;
  dayDivisor: number;
  hoursPerDay: number;
}

export function parseAttendancePolicy(settings: Partial<PayrollSettings>): AttendancePolicy {
  const number = (key: 'dayDivisor' | 'hoursPerDay', low: number, high: number): number => {
    const value = Number(settings[key] ?? PAYROLL_SETTING_DEFAULTS[key]);
    return Number.isFinite(value) && value >= low && value <= high
      ? value
      : Number(PAYROLL_SETTING_DEFAULTS[key]);
  };
  return {
    deductAbsent: (settings.deductAbsent ?? PAYROLL_SETTING_DEFAULTS.deductAbsent) === '1',
    deductLate: (settings.deductLate ?? PAYROLL_SETTING_DEFAULTS.deductLate) === '1',
    dayDivisor: number('dayDivisor', 1, 31),
    hoursPerDay: number('hoursPerDay', 1, 24),
  };
}

/**
 * What a period's absences and lateness cost, under the employer's own policy.
 *
 * A day's pay is the basic salary over `dayDivisor`; a minute's is that over the minutes in a
 * working day. Absent days and late minutes come from the attendance records, so a day that
 * was corrected, or covered by approved leave, is not here to be charged.
 *
 * Never more than the basic salary: allowances and overtime are not docked for an absence.
 *
 * It is carried as an ordinary deduction after the statutory ones. It does NOT reduce the
 * wages KWSP, PERKESO and SIP are computed on — whether unpaid absence should is a question for
 * whoever files those returns, and getting it wrong in either direction is a statutory error.
 */
export function attendanceDeduction(
  basicSalary: number,
  attendance: { absentDays: number; lateMinutes: number },
  policy: AttendancePolicy,
): { absent: number; late: number; total: number } {
  const basic = Number.isFinite(basicSalary) && basicSalary > 0 ? basicSalary : 0;
  const perDay = basic / policy.dayDivisor;
  const perMinute = perDay / (policy.hoursPerDay * 60);

  const days = Math.max(0, finite(attendance.absentDays));
  const minutes = Math.max(0, finite(attendance.lateMinutes));

  const absent = policy.deductAbsent ? toSen(Math.min(basic, days * perDay)) : 0;
  const late = policy.deductLate ? toSen(Math.min(basic - absent, minutes * perMinute)) : 0;
  return { absent, late, total: toSen(absent + late) };
}

/**
 * One allowance row resolved to ringgit for this period.
 *
 * `percentOfBasic` is a share of basic salary and nothing else. Compounding it over other
 * allowances would make the order the rows are read in change what somebody is paid.
 */
export function allowanceValue(
  calcMode: string,
  value: number,
  basicSalary: number,
): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (calcMode === 'percentOfBasic') {
    const basic = Number.isFinite(basicSalary) && basicSalary > 0 ? basicSalary : 0;
    return toSen((basic * value) / 100);
  }
  return toSen(value);
}

/**
 * The instalment to take this period, never more than what is still owed.
 *
 * The last instalment is the remaining balance rather than the contracted figure. Taking the
 * full instalment on a balance of RM40 collects RM250 and leaves the balance at minus RM210,
 * which is money owed back to somebody who has no way of noticing.
 */
export function instalmentDue(monthly: number, remainingBalance: number): number {
  const owed = Number.isFinite(remainingBalance) && remainingBalance > 0 ? remainingBalance : 0;
  const instalment = Number.isFinite(monthly) && monthly > 0 ? monthly : 0;
  return toSen(Math.min(instalment, owed));
}

/**
 * A monthly recovery from the amount and the months chosen — an advance's, and a loan's when no
 * instalment was agreed.
 *
 * Rounded **up** to the sen, so the months chosen always clear the amount and the last deduction is
 * whatever is left (`instalmentDue`). It rounded to the nearest sen, which for RM1,000 over three
 * months gave 333.33: three deductions left a cent owing, a fourth month deducted it, and the
 * advance read "4 of 3 months". For a loan it was worse — 83.33 over twelve months falls short of
 * RM1,000, so the route refused the very instalment it had derived and a loan with the instalment
 * left blank could not be recorded at all.
 *
 * The epsilon keeps an exact division exact: `1.1 * 100` is `110.00000000000001` in floating
 * point, and a bare ceiling would charge a sen nobody owes.
 */
export function monthlyRecovery(principal: number, months: number): number {
  if (!Number.isFinite(principal) || principal <= 0) return 0;
  if (!Number.isInteger(months) || months < 1) return 0;
  return toSen(Math.ceil((principal / months) * 100 - 1e-6) / 100);
}

// ---------------------------------------------------------------------------
// Period guards
// ---------------------------------------------------------------------------

export const PERIOD_STATUSES = ['draft', 'processing', 'approved', 'paid', 'closed'] as const;

export type PeriodStatus = (typeof PERIOD_STATUSES)[number];

/**
 * What each status permits, as a label key naming the refusal.
 *
 * One way, no reverse. There is no route back from `approved` because the numbers have been
 * signed by then, and a reversal that leaves no trace is indistinguishable from the figures
 * having always been what they now are. A mistake found after approval is corrected by an
 * adjustment in a later period, which is what an auditor can follow.
 */
export const PERIOD_TRANSITIONS: Record<PeriodStatus, PeriodStatus | null> = {
  draft: 'processing',
  processing: 'approved',
  approved: 'paid',
  paid: 'closed',
  closed: null,
};

/** Null when the move is allowed, otherwise the label key saying why it is not. */
export function checkTransition(from: string, to: PeriodStatus): string | null {
  if (!(PERIOD_STATUSES as readonly string[]).includes(from)) {
    return 'pay.period.fault.status';
  }
  if (PERIOD_TRANSITIONS[from as PeriodStatus] !== to) {
    return 'pay.period.fault.transition';
  }
  return null;
}

/**
 * Statuses that accept a write to the period or anything under it.
 *
 * `closed` refuses everything, enforced in the route and not left to the interface. The
 * reference locked a closed period by convention and nothing stopped an update reaching its
 * payslips — a lock that only exists in the screen is a lock against people using the screen.
 */
export function isWritable(status: string): boolean {
  return status === 'draft' || status === 'processing';
}

/** Only a draft may be rebuilt. Approved figures are the record, not a cache of one. */
export function isRebuildable(status: string): boolean {
  return status === 'draft';
}

export interface PeriodRange {
  id?: number;
  fromKey: string;
  toKey: string;
}

/**
 * The existing period a proposed range collides with, or null.
 *
 * Overlap is the double-pay hazard and it is not detectable from either period alone. Two
 * cycles covering one day each pick up that day's approved overtime, so it is paid twice, from
 * two payslips that both look correct. A database cannot express this across sibling rows.
 */
export function findOverlap(
  proposed: PeriodRange,
  existing: PeriodRange[],
): PeriodRange | null {
  for (const row of existing) {
    if (proposed.id !== undefined && row.id === proposed.id) continue;
    if (proposed.fromKey <= row.toKey && row.fromKey <= proposed.toKey) return row;
  }
  return null;
}

/**
 * A payslip's own arithmetic, checked against itself.
 *
 * Prisma has no generated columns, so nothing in the database enforces that the lines add up to
 * the total. This does, and `scripts/test-payroll.mts` runs it over every generated row: a
 * payslip whose parts do not sum to its net is a payslip somebody will recompute by hand and
 * disagree with.
 */
export function payslipBalances(row: {
  basicSalary: number;
  allowanceAmount: number;
  overtimeAmount: number;
  bonusAmount: number;
  commissionAmount: number;
  gross: number;
  epfEmployee: number;
  socsoEmployee: number;
  eisEmployee: number;
  /** Required, not defaulted: a caller that forgot it would pass every LINDUNG payslip as broken. */
  lindungEmployee: number;
  taxDeduction: number;
  loanDeduction: number;
  advanceDeduction: number;
  otherDeductions: number;
  /** Required: a payslip with unpaid leave would otherwise read as broken. */
  unpaidLeaveDeduction: number;
  totalDeductions: number;
  /** Required for the same reason `lindungEmployee` is: forgetting it would fail every claim. */
  reimbursementAmount: number;
  netPay: number;
}): string | null {
  const earnings = toSen(
    row.basicSalary +
      row.allowanceAmount +
      row.overtimeAmount +
      row.bonusAmount +
      row.commissionAmount,
  );
  if (earnings !== toSen(row.gross)) return 'pay.payslip.fault.gross';

  const deductions = toSen(
    row.epfEmployee +
      row.socsoEmployee +
      row.eisEmployee +
      row.lindungEmployee +
      row.taxDeduction +
      row.loanDeduction +
      row.advanceDeduction +
      row.otherDeductions +
      row.unpaidLeaveDeduction,
  );
  if (deductions !== toSen(row.totalDeductions)) return 'pay.payslip.fault.deductions';

  if (toSen(row.gross - row.totalDeductions + row.reimbursementAmount) !== toSen(row.netPay)) {
    return 'pay.payslip.fault.net';
  }
  return null;
}

/**
 * Why a payslip cannot be paid as it stands: net pay below zero (F11).
 *
 * `pcb` when PCB is what takes it below zero: the tax figure is more than the pay left after
 * every other deduction. Nothing lowers the PCB to fit; the period is refused until somebody has
 * looked at the slip, because a silently reduced PCB is a tax shortfall nobody decided on.
 * `other` when it is below zero even without PCB.
 */
export function negativeNetPay(row: { netPay: number; taxDeduction: number }): 'pcb' | 'other' | null {
  if (toSen(row.netPay) >= 0) return null;
  return row.taxDeduction > 0 && toSen(row.netPay + row.taxDeduction) >= 0 ? 'pcb' : 'other';
}

// ---------------------------------------------------------------------------
// Bonus from a KPI grade
// ---------------------------------------------------------------------------

/**
 * A performance bonus from an appraisal's grade.
 *
 * `bonusMonths` is months of basic salary, so grade A at 1.50 pays one and a half months. It was
 * called `bonusFactor` and the screen showed `1.5`, a number with no unit attached — a multiplier
 * of what, over what period. Every bonus policy anybody writes is written in months, so the column
 * says months and the screen says so too.
 *
 * The months live on the grade and the amount lives on the bonus row, because months are policy and
 * an amount is a payment — repricing the policy must not reprice a bonus already approved.
 *
 * Clamped at `MAX_BONUS_MONTHS`, not refused. `checkBonusMonths` refuses on the way in, which is
 * where a typo can still be corrected; by the time a payroll run reads a stored grade the only
 * choices left are to pay a wrong figure or to pay a capped one, and a capped one is visible in
 * the payslip line.
 *
 * Returns 0 when the grade carries no bonus, which is the honest answer for a grade not meant to
 * pay.
 */
export function kpiBonusAmount(basicSalary: number, bonusMonths: number | null): number {
  if (bonusMonths === null || !Number.isFinite(bonusMonths) || bonusMonths <= 0) return 0;
  if (!Number.isFinite(basicSalary) || basicSalary <= 0) return 0;
  return toSen(basicSalary * Math.min(bonusMonths, MAX_BONUS_MONTHS));
}
