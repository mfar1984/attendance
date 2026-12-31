/**
 * Building the payslips for a period.
 *
 * The arithmetic lives in `payroll.ts`, which is import-free and tested on its own. This file is
 * the part that needs a database: gathering what feeds a payslip, writing the rows, and moving
 * the loan and advance balances in the same transaction as the deduction that moved them.
 *
 * ## The hours are not computed here
 *
 * `reports/aggregate.ts` produces them, and it is the same code path the payroll export uses. A
 * payroll run that counted its own hours would be a second attendance engine, and nobody
 * reconciles the second against the first — the failure mode is a payslip and an export
 * disagreeing about the same month with no way to say which is right.
 *
 * ## A draft is rebuilt, an approved period is not
 *
 * Processing a draft discards its payslips and builds them again. That is what makes a corrected
 * terminal clock or a repaired identity mapping reachable: fix the cause, run again. Once the
 * period is approved the payslips are the record, and the way to change one is an adjustment in
 * a later period.
 */

import type { Prisma } from '@prisma/client';

import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { conflict } from '../http.js';
import { approvedOvertime, emptySummary, summarise } from '../reports/aggregate.js';
import type { Period, StaffSummary } from '../reports/aggregate.js';
import { dateOnlyKey, zonedDateOnly } from '../time.js';
import { loadLindungSchedule } from './lindung.js';
import { toSen } from './money.js';
import { withOtAllowance } from './ot-rules/period.js';
import { unpaidLeaveAmount, unpaidLeaveDays } from './unpaid-leave.js';
import {
  bandFigures,
  bandsForMonth,
  notesText,
  statutoryStanding,
  type ContributionBand,
  type StatutoryNote,
} from './contribution-bands.js';
import {
  allowanceValue,
  attendanceDeduction,
  computePayslip,
  contributoryWage,
  instalmentDue,
  lindungDecision,
  monthKeyOf,
  parseAttendancePolicy,
  parseStatutory,
  reimbursementPayable,
  type AttendancePolicy,
  type LindungRateRow,
  type PayrollSettings,
  type StatutoryRates,
} from './payroll.js';

/**
 * The calendar date a loan or advance is closed on: today in the organisation's zone.
 *
 * `asDateOnly(new Date())` read the UTC date, so a run started before 08:00 in Malaysia closed a
 * repaid loan "yesterday", while a cancellation at the same moment was stamped today — one column,
 * two conventions.
 */
function closedToday(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

/** A line as it will be written, before it has a payslip id. */
interface DraftLine {
  kind: 'earning' | 'deduction' | 'reimburse';
  source: string;
  sourceId: number | null;
  label: string;
  amount: number;
  sortOrder: number;
}

export interface RunResult {
  staffCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNet: number;
  totalEmployerCost: number;
  /** People skipped because no basic salary is recorded. Reported, never guessed at. */
  withoutSalary: number;
  /** LINDUNG 24 Jam deducted across the period, for the activity log. */
  totalLindung: number;
  /** Claims and expenses paid back across the period, and how many. */
  totalReimbursement: number;
  reimbursementCount: number;
}

/** One approved claim or expense a payslip may pay back. */
interface Reimbursement {
  source: 'claim' | 'expense';
  id: number;
  label: string;
  amount: number;
}

/** Settings rows for the payroll module, defaults applied by the caller's parse. */
export async function payrollSettings(): Promise<Partial<PayrollSettings>> {
  const rows = await db().hrModuleSetting.findMany({ where: { module: 'payroll' } });
  const result: Record<string, string> = {};
  for (const row of rows) result[row.key] = row.value;
  return result as Partial<PayrollSettings>;
}

/**
 * `PS-YYYYMM-NNN` for one payslip.
 *
 * Scoped to the period rather than the calendar month, because a period is what the run is
 * numbering. The unique index on the column is the backstop against a race.
 */
function payslipNo(periodYear: number, periodMonth: number, sequence: number): string {
  const yearMonth = `${String(periodYear)}${String(periodMonth).padStart(2, '0')}`;
  return `PS-${yearMonth}-${String(sequence).padStart(3, '0')}`;
}

/**
 * Everything one person's payslip is built from, gathered per person.
 *
 * Read outside the transaction. None of it writes, and holding a transaction open across five
 * thousand people's worth of reads is how a connection pool stalls.
 *
 * With one exception, and it is deliberate: a loan or an advance arrives as an id and a reference,
 * NOT an amount. The instalment depends on the balance, and on a rebuild the balance is only
 * correct after `unwind` has put the previous run's instalment back — which happens inside the
 * transaction. Resolving the amount out here read a balance one instalment too low, so the final
 * instalment came out short and the loan ran a month past its schedule. Caught by
 * `verify-payroll-run.mts`, which is why that script exists.
 */
interface StaffInput {
  staffId: number;
  basicSalary: number;
  summary: StaffSummary;
  /** `lines`: set only by the overtime rules (`ot-rules/period.ts`) when they changed the figure. */
  overtime: { minutes: number; amount: number; lines?: Array<{ label: string; amount: number }> };
  /** `source`: `autoAllowance` for an automatic allowance; absent for a standing one. */
  allowances: Array<{ id: number; label: string; amount: number; epfLiable: boolean; source?: string }>;
  bonuses: Array<{ id: number; label: string; amount: number }>;
  commissions: Array<{ id: number; label: string; amount: number }>;
  /** Candidate only. The amount is resolved inside the transaction, after `unwind`. */
  loan: { id: number; label: string } | null;
  advance: { id: number; label: string } | null;
  /** LINDUNG 24 Jam standing, `statusFrom` as `YYYY-MM-DD`. */
  lindung: { status: string; statusFrom: string | null; citizenship: string | null };
  /**
   * Candidates only, like the loan. Whether each is still unpaid is settled inside the
   * transaction, after `unwind` has handed back the ones this period's previous run had taken.
   */
  reimbursements: Reimbursement[];
  /** Days on leave types that deduct pay, to the half day. Never a day also counted absent. */
  unpaidLeaveDays: number;
  /** What the SOCSO category and EIS liability are read from, as `YYYY-MM-DD` keys. */
  person: { dateOfBirth: string | null; citizenship: string | null; hireDate: string | null };
}

/**
 * Whether the run takes SOCSO, EIS and LINDUNG from the official band tables.
 *
 * Both settings, not one: an administrator ticks "reviewed" after reading the comparison, and only
 * then may turn the tables on. Either missing and the run stays on the percentage settings.
 */
export function bandsState(settings: Record<string, string | undefined>): {
  enabled: boolean;
  reviewed: boolean;
} {
  const reviewed = settings['bandsReviewed'] === '1';
  return { reviewed, enabled: reviewed && settings['contributionBands'] === '1' };
}

/** Every band row, as the pure functions take them. */
export async function loadContributionBands(): Promise<ContributionBand[]> {
  const rows = await db().payrollContributionBand.findMany({
    orderBy: [{ scheme: 'asc' }, { category: 'asc' }, { effectiveFrom: 'asc' }, { wageFrom: 'asc' }],
  });
  return rows.map((row) => ({
    scheme: row.scheme,
    category: row.category,
    effectiveFrom: dateOnlyKey(row.effectiveFrom),
    effectiveTo: row.effectiveTo === null ? null : dateOnlyKey(row.effectiveTo),
    wageFrom: Number(row.wageFrom),
    wageTo: row.wageTo === null ? null : Number(row.wageTo),
    employer: Number(row.employer),
    employee: Number(row.employee),
    source: row.source,
  }));
}

/**
 * Rebuilds every payslip in a draft period.
 *
 * Order matters and it is the same ordering the reference had to learn the hard way: everything
 * that can refuse happens before the transaction opens, and nothing inside it returns early.
 * Reads need no transaction; only the writes do.
 */
export async function runPeriod(period: {
  id: number;
  periodYear: number;
  periodMonth: number;
  range: Period;
}, options: {
  /**
   * Only these staff. For `scripts/data-demo.mts`, so a demo period never holds a payslip for a
   * real person kept beside the demo staff. The route passes nothing and runs everybody active.
   */
  staffIds?: readonly number[];
} = {}): Promise<RunResult> {
  const prisma = db();
  const settings = await payrollSettings();
  const rates = parseStatutory(settings);
  const policy = parseAttendancePolicy(settings);
  /*
   * Read once for the whole run. The month is the period's own, so a May 2028 period run in June
   * 2028 is priced at May's rate.
   */
  const lindungSchedule = await loadLindungSchedule();
  const monthKey = monthKeyOf(period.periodYear, period.periodMonth);
  // The band tables, only when an administrator has turned them on; the month's rows only.
  const bandsOn = bandsState(settings as Record<string, string | undefined>).enabled;
  const bands = {
    on: bandsOn,
    rows: bandsOn ? bandsForMonth(await loadContributionBands(), `${monthKey}-01`) : [],
    fromKey: dateOnlyKey(period.range.from),
    toKey: dateOnlyKey(period.range.to),
  };

  const staff = await prisma.staff.findMany({
    where: options.staffIds === undefined ? { active: true } : { active: true, id: { in: [...options.staffIds] } },
    orderBy: [{ employeeNo: 'asc' }],
    select: {
      id: true,
      basicSalary: true,
      lindungStatus: true,
      lindungStatusFrom: true,
      citizenship: true,
      dateOfBirth: true,
      hireDate: true,
    },
  });

  // Overtime rules and automatic allowances: returns `gather`'s result untouched while both are off.
  const inputs = await withOtAllowance(await gather(staff, period), period.range);

  const totals: RunResult = {
    staffCount: 0,
    totalGross: 0,
    totalDeductions: 0,
    totalNet: 0,
    totalEmployerCost: 0,
    withoutSalary: staff.length - inputs.length,
    totalLindung: 0,
    totalReimbursement: 0,
    reimbursementCount: 0,
  };

  /*
   * One transaction for the whole rebuild.
   *
   * Half a rebuilt period is worse than none: the deleted payslips are gone and the loan
   * balances have moved for whoever was reached before it failed. The timeout is raised because
   * this is thousands of rows, and the default ten seconds would abandon a run mid-way through
   * exactly the work that must not be partial.
   */
  await prisma.$transaction(
    async (tx) => {
      // The previous run's rows, and the balance movements they caused, both unwound.
      await unwind(tx, period.id);

      /*
       * Which candidate claims are still unpaid, read after `unwind`: deleting the old payslips
       * set their claims' `payslipId` back to null (the foreign key does it), so they are free
       * again here and nowhere else.
       */
      const free = await unpaidReimbursements(tx, inputs);

      let sequence = 0;
      for (const input of inputs) {
        sequence += 1;
        const written = await writePayslip(
          tx,
          period,
          {
            ...input,
            reimbursements: input.reimbursements.filter((row) =>
              free.has(`${row.source}:${String(row.id)}`),
            ),
          },
          rates,
          policy,
          sequence,
          { monthKey, schedule: lindungSchedule },
          bands,
        );

        totals.staffCount += 1;
        totals.totalGross = toSen(totals.totalGross + written.gross);
        totals.totalDeductions = toSen(totals.totalDeductions + written.totalDeductions);
        totals.totalNet = toSen(totals.totalNet + written.netPay);
        totals.totalEmployerCost = toSen(totals.totalEmployerCost + written.employerCost);
        totals.totalLindung = toSen(totals.totalLindung + written.lindungEmployee);
        totals.totalReimbursement = toSen(totals.totalReimbursement + written.reimbursementAmount);
        totals.reimbursementCount += written.reimbursementCount;
      }

      await tx.payrollPeriod.update({
        where: { id: period.id },
        data: {
          status: 'processing',
          staffCount: totals.staffCount,
          totalGross: totals.totalGross,
          totalDeductions: totals.totalDeductions,
          totalNet: totals.totalNet,
          totalEmployerCost: totals.totalEmployerCost,
          processedAt: new Date(),
        },
      });
    },
    { timeout: 120_000, maxWait: 20_000 },
  );

  return totals;
}

/**
 * Undoes a previous run of the same period.
 *
 * The payslips cascade away with their lines, but the balances they moved do not come back on
 * their own — so the instalments this period recorded are added back to every loan and advance
 * before the rebuild deducts them again. Without this, processing a draft twice collects the
 * instalment twice and closes the loan early.
 */
async function unwind(tx: Prisma.TransactionClient, periodId: number): Promise<void> {
  const previous = await tx.payslip.findMany({
    where: { periodId },
    select: {
      id: true,
      lines: {
        where: { source: { in: ['loan', 'advance'] } },
        select: { source: true, sourceId: true, amount: true },
      },
    },
  });

  for (const payslip of previous) {
    for (const line of payslip.lines) {
      if (line.sourceId === null) continue;
      const amount = Number(line.amount);
      if (amount <= 0) continue;

      if (line.source === 'loan') {
        const loan = await tx.staffLoan.findUnique({
          where: { id: line.sourceId },
          select: { remainingBalance: true, paidInstalments: true },
        });
        if (!loan) continue;
        await tx.staffLoan.update({
          where: { id: line.sourceId },
          data: {
            remainingBalance: toSen(Number(loan.remainingBalance) + amount),
            paidInstalments: Math.max(0, loan.paidInstalments - 1),
            // Reopened: a loan whose balance is back above zero is not completed.
            status: 'active',
            closedOn: null,
          },
        });
      } else {
        const advance = await tx.staffAdvance.findUnique({
          where: { id: line.sourceId },
          select: { remainingBalance: true, paidMonths: true },
        });
        if (!advance) continue;
        await tx.staffAdvance.update({
          where: { id: line.sourceId },
          data: {
            remainingBalance: toSen(Number(advance.remainingBalance) + amount),
            paidMonths: Math.max(0, advance.paidMonths - 1),
            status: 'active',
            closedOn: null,
          },
        });
      }
    }
  }

  await tx.payslip.deleteMany({ where: { periodId } });
}

/**
 * A summary's day figures as the payslip stores them: whole days in the four day columns, and the
 * half days counted beside them.
 *
 * The summary counts a day with half on leave as half a day of leave and half of whatever the other
 * half was, so its figures can end in .5 — and the payslip's day columns are integers. Taking the
 * halves out leaves whole days exactly; `payslipDays` in shared puts them back for display. The
 * absence deduction is computed from the summary itself, before this, so half a day absent is
 * docked half a day.
 */
function wholeDays(summary: StaffSummary): {
  scheduledDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  halfDayLeaves: number;
  halfDayAbsences: number;
} {
  const halves = summary.halfDayLeaves;
  const absentHalves = summary.halfDayAbsences;
  return {
    scheduledDays: Math.round(summary.scheduledDays - halves / 2),
    presentDays: Math.round(summary.presentDays - (halves - absentHalves) / 2),
    absentDays: Math.round(summary.absentDays - absentHalves / 2),
    leaveDays: Math.round(summary.leaveDays - halves / 2),
    halfDayLeaves: halves,
    halfDayAbsences: absentHalves,
  };
}

/**
 * The candidate claims and expenses that no payslip has taken, as `source:id` keys.
 *
 * Read inside the run's transaction and after `unwind`, so this period's own previous run no
 * longer holds any of them. A claim another period's payslip holds is not here, which is the
 * "paid once" rule; the claim step in `writePayslip` checks it again under the row lock.
 */
async function unpaidReimbursements(
  tx: Prisma.TransactionClient,
  inputs: StaffInput[],
): Promise<Set<string>> {
  const claimIds = inputs.flatMap((input) =>
    input.reimbursements.filter((row) => row.source === 'claim').map((row) => row.id),
  );
  const expenseIds = inputs.flatMap((input) =>
    input.reimbursements.filter((row) => row.source === 'expense').map((row) => row.id),
  );
  const [claims, expenses] = await Promise.all([
    claimIds.length === 0
      ? []
      : tx.claimRequest.findMany({
          where: { id: { in: claimIds }, status: 'approved', payslipId: null },
          select: { id: true },
        }),
    expenseIds.length === 0
      ? []
      : tx.expenseRequest.findMany({
          where: { id: { in: expenseIds }, status: 'approved', payslipId: null },
          select: { id: true },
        }),
  ]);
  return new Set([
    ...claims.map((row) => `claim:${String(row.id)}`),
    ...expenses.map((row) => `expense:${String(row.id)}`),
  ]);
}

/** Gathers the inputs for every person with a recorded salary. */
async function gather(
  staff: Array<{
    id: number;
    basicSalary: unknown;
    lindungStatus: string;
    lindungStatusFrom: Date | null;
    citizenship: string | null;
    dateOfBirth: Date | null;
    hireDate: Date | null;
  }>,
  period: { id: number; range: Period },
): Promise<StaffInput[]> {
  const prisma = db();
  const withSalary = staff.filter((row) => row.basicSalary !== null && Number(row.basicSalary) > 0);
  const ids = withSalary.map((row) => row.id);
  if (ids.length === 0) return [];

  /*
   * Approved claims and expenses, unpaid or held by this period's own previous run.
   *
   * Approved by the end of the period: approved on the day it was decided, or on filing for a
   * category that needs no approval. The cut-off makes a rebuild take the same claims as the run
   * before it, and a claim approved after the month closes waits for next month's payroll instead
   * of joining a period that was already being checked.
   */
  const approvedBy = {
    OR: [
      { decidedAt: { lt: period.range.endsAt } },
      { decidedAt: null, createdAt: { lt: period.range.endsAt } },
    ],
  };
  const takeable = { OR: [{ payslipId: null }, { payslip: { periodId: period.id } }] };
  const [claimRows, expenseRows] = await Promise.all([
    prisma.claimRequest.findMany({
      where: { staffId: { in: ids }, status: 'approved', AND: [approvedBy, takeable] },
      orderBy: [{ id: 'asc' }],
      select: {
        id: true,
        staffId: true,
        requestNo: true,
        status: true,
        decidedAt: true,
        amount: true,
        approvedAmount: true,
        claimType: { select: { name: true } },
      },
    }),
    prisma.expenseRequest.findMany({
      where: { staffId: { in: ids }, status: 'approved', AND: [approvedBy, takeable] },
      orderBy: [{ id: 'asc' }],
      select: {
        id: true,
        staffId: true,
        requestNo: true,
        status: true,
        decidedAt: true,
        amount: true,
        approvedAmount: true,
        category: { select: { name: true } },
      },
    }),
  ]);
  const reimbursementsByStaff = new Map<number, Reimbursement[]>();
  const offer = (staffId: number, row: Reimbursement): void => {
    if (row.amount <= 0) return;
    const list = reimbursementsByStaff.get(staffId) ?? [];
    list.push(row);
    reimbursementsByStaff.set(staffId, list);
  };
  for (const row of claimRows) {
    offer(row.staffId, {
      source: 'claim',
      id: row.id,
      // Source words, kept as the record, like every other payslip line.
      label: `Tuntutan ${row.requestNo}: ${row.claimType.name}`,
      amount: reimbursementPayable({
        status: row.status,
        decidedAt: row.decidedAt,
        approvedAmount: Number(row.approvedAmount),
        amount: Number(row.amount),
      }),
    });
  }
  for (const row of expenseRows) {
    offer(row.staffId, {
      source: 'expense',
      id: row.id,
      label: `Perbelanjaan ${row.requestNo}: ${row.category.name}`,
      amount: reimbursementPayable({
        status: row.status,
        decidedAt: row.decidedAt,
        approvedAmount: Number(row.approvedAmount),
        amount: Number(row.amount),
      }),
    });
  }

  const [summaries, overtime, allowanceRows, bonusRows, commissionRows, loanRows, advanceRows] =
    await Promise.all([
      summarise(ids, period.range),
      approvedOvertime(ids, period.range),
      /*
       * Standing allowances whose window covers this period.
       *
       * `effectiveFrom <= toDate` is the filter the reference stored and never applied, so an
       * allowance dated next quarter started paying on the next run.
       */
      prisma.staffAllowance.findMany({
        where: {
          staffId: { in: ids },
          active: true,
          effectiveFrom: { lte: period.range.to },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: period.range.from } }],
        },
        select: {
          id: true,
          staffId: true,
          value: true,
          type: { select: { name: true, calcMode: true, epfLiable: true } },
        },
      }),
      prisma.staffBonus.findMany({
        where: { staffId: { in: ids }, periodId: period.id, status: 'approved' },
        select: { id: true, staffId: true, name: true, amount: true },
      }),
      prisma.staffCommission.findMany({
        where: { staffId: { in: ids }, periodId: period.id, status: 'approved' },
        select: { id: true, staffId: true, name: true, amount: true },
      }),
      /*
       * Loans and advances whose recovery has started by the end of this period. `startsOn` is
       * a calendar column filtered with the calendar bound, which is the whole reason `Period`
       * carries both forms.
       */
      prisma.staffLoan.findMany({
        where: {
          staffId: { in: ids },
          status: 'active',
          startsOn: { lte: period.range.to },
          remainingBalance: { gt: 0 },
        },
        orderBy: [{ startsOn: 'asc' }],
        select: {
          id: true,
          staffId: true,
          loanNo: true,
          monthlyInstalment: true,
          remainingBalance: true,
        },
      }),
      prisma.staffAdvance.findMany({
        where: {
          staffId: { in: ids },
          status: 'active',
          startsOn: { lte: period.range.to },
          remainingBalance: { gt: 0 },
        },
        orderBy: [{ startsOn: 'asc' }],
        select: {
          id: true,
          staffId: true,
          advanceNo: true,
          monthlyDeduction: true,
          remainingBalance: true,
        },
      }),
    ]);

  const summaryByStaff = new Map(summaries.map((row) => [row.staffId, row]));
  const unpaidLeave = await unpaidLeaveDays(ids, period.range);

  return withSalary.map((person) => {
    const basicSalary = toSen(Number(person.basicSalary));
    const summary = summaryByStaff.get(person.id);

    return {
      staffId: person.id,
      basicSalary,
      summary: summary ?? emptySummary(person.id),
      overtime: overtime.get(person.id) ?? { minutes: 0, amount: 0 },
      allowances: allowanceRows
        .filter((row) => row.staffId === person.id)
        .map((row) => ({
          id: row.id,
          label: row.type.name,
          amount: allowanceValue(row.type.calcMode, Number(row.value), basicSalary),
          epfLiable: row.type.epfLiable,
        }))
        .filter((row) => row.amount > 0),
      bonuses: bonusRows
        .filter((row) => row.staffId === person.id)
        .map((row) => ({ id: row.id, label: row.name, amount: toSen(Number(row.amount)) })),
      commissions: commissionRows
        .filter((row) => row.staffId === person.id)
        .map((row) => ({ id: row.id, label: row.name, amount: toSen(Number(row.amount)) })),
      /*
       * The first active one only, and the id only.
       *
       * One at a time because two concurrent loans deducted together can take more than somebody
       * earns, and which to defer is a decision a person makes rather than a run. The amount is
       * left to `writePayslip`, which reads the balance after `unwind` has corrected it.
       */
      loan: named(
        loanRows.find((row) => row.staffId === person.id),
        (row) => ({ id: row.id, label: row.loanNo }),
      ),
      advance: named(
        advanceRows.find((row) => row.staffId === person.id),
        (row) => ({ id: row.id, label: row.advanceNo }),
      ),
      lindung: {
        status: person.lindungStatus,
        statusFrom: person.lindungStatusFrom === null ? null : dateOnlyKey(person.lindungStatusFrom),
        citizenship: person.citizenship,
      },
      reimbursements: reimbursementsByStaff.get(person.id) ?? [],
      unpaidLeaveDays: unpaidLeave.get(person.id) ?? 0,
      person: {
        dateOfBirth: person.dateOfBirth === null ? null : dateOnlyKey(person.dateOfBirth),
        citizenship: person.citizenship,
        hireDate: person.hireDate === null ? null : dateOnlyKey(person.hireDate),
      },
    };
  });
}

function named<T>(
  row: T | undefined,
  map: (row: T) => { id: number; label: string },
): { id: number; label: string } | null {
  return row === undefined ? null : map(row);
}

/** Writes one payslip, its lines, and the balance movements it caused. */
async function writePayslip(
  tx: Prisma.TransactionClient,
  period: { id: number; periodYear: number; periodMonth: number },
  input: StaffInput,
  rates: StatutoryRates,
  policy: AttendancePolicy,
  sequence: number,
  lindung: { monthKey: string; schedule: LindungRateRow[] },
  bands: { on: boolean; rows: ContributionBand[]; fromKey: string; toKey: string },
): Promise<{
  gross: number;
  totalDeductions: number;
  netPay: number;
  employerCost: number;
  lindungEmployee: number;
  reimbursementAmount: number;
  reimbursementCount: number;
}> {
  const epfLiableAllowance = input.allowances
    .filter((row) => row.epfLiable)
    .reduce((sum, row) => toSen(sum + row.amount), 0);
  const exemptAllowance = input.allowances
    .filter((row) => !row.epfLiable)
    .reduce((sum, row) => toSen(sum + row.amount), 0);

  const bonusAmount = input.bonuses.reduce((sum, row) => toSen(sum + row.amount), 0);
  const commissionAmount = input.commissions.reduce((sum, row) => toSen(sum + row.amount), 0);

  /*
   * The instalments, resolved here and not in `gather`.
   *
   * This read happens after `unwind` has restored the previous run's instalment, so the balance is
   * what is genuinely still owed. Reading it before that gave a balance one instalment too low, and
   * `instalmentDue` then capped the final instalment at that short figure — the employee was
   * under-deducted and the loan outlived its schedule by a month.
   */
  const loanState =
    input.loan === null
      ? null
      : await tx.staffLoan.findUniqueOrThrow({
          where: { id: input.loan.id },
          select: { monthlyInstalment: true, remainingBalance: true, paidInstalments: true },
        });
  const advanceState =
    input.advance === null
      ? null
      : await tx.staffAdvance.findUniqueOrThrow({
          where: { id: input.advance.id },
          select: { monthlyDeduction: true, remainingBalance: true, paidMonths: true },
        });

  const loanDeduction =
    loanState === null
      ? 0
      : instalmentDue(Number(loanState.monthlyInstalment), Number(loanState.remainingBalance));
  const advanceDeduction =
    advanceState === null
      ? 0
      : instalmentDue(Number(advanceState.monthlyDeduction), Number(advanceState.remainingBalance));

  const docked = attendanceDeduction(input.basicSalary, input.summary, policy);
  /*
   * Unpaid leave on a type that deducts pay, at the absence day rate. Capped at what is left of
   * basic after the attendance deduction, and never the same day: see `unpaid-leave.ts`.
   */
  const unpaidLeaveDeduction = unpaidLeaveAmount(
    input.basicSalary,
    input.unpaidLeaveDays,
    policy.dayDivisor,
    docked.total,
  );

  // Before June 2026, opted out, or deducted by another employer: no terms, and a zero.
  const decision = lindungDecision(lindung.monthKey, lindung.schedule, input.lindung);
  const lindungTerms = 'terms' in decision ? decision.terms : null;

  const reimbursement = input.reimbursements.reduce((sum, row) => toSen(sum + row.amount), 0);

  /*
   * The category, always worked out so its notes reach the payslip; only applied when the band
   * tables are on. With them off the percentage arithmetic is exactly what it was, and a person
   * the tables would treat differently (60 and over, under 18) gets a note saying so.
   */
  const standing = statutoryStanding(input.person, bands.fromKey, bands.toKey);
  const notes: StatutoryNote[] = [...standing.notes];
  const statutory: Parameters<typeof computePayslip>[5] = {};
  if (bands.on) {
    const figures = bandFigures(
      bands.rows,
      // The same wage `computePayslip` charges on: with overtime once the setting says so.
      contributoryWage(
        { basicSalary: input.basicSalary, allowanceEpfLiable: epfLiableAllowance, overtimeAmount: input.overtime.amount },
        rates,
      ),
      standing,
      lindungTerms !== null,
    );
    notes.push(...figures.notes);
    if (figures.socso !== null) statutory.socso = figures.socso;
    if (figures.eis !== null) statutory.eis = figures.eis;
    if (figures.lindung !== null) statutory.lindung = figures.lindung;
  } else if (standing.socso === 'second' || !standing.eis) {
    notes.push('categoryNotApplied');
  }

  const math = computePayslip(
    {
      basicSalary: input.basicSalary,
      allowanceEpfLiable: epfLiableAllowance,
      allowanceExempt: exemptAllowance,
      overtimeAmount: input.overtime.amount,
      bonusAmount,
      commissionAmount,
    },
    {
      // PCB is not computed. It depends on declared reliefs and dependants under the LHDN
      // schedule; a guess under-deducts and the employee gets the bill at assessment. Enterable
      // per payslip once the period exists, which is why it starts at zero rather than absent.
      taxDeduction: 0,
      loanDeduction,
      advanceDeduction,
      // Starts as what attendance costs under the policy, and stays editable per payslip like
      // any other deduction: the draft is a proposal for somebody to review, not a verdict.
      // Unpaid leave rides along here for the arithmetic and is stored in its own column.
      otherDeductions: toSen(docked.total + unpaidLeaveDeduction),
    },
    rates,
    lindungTerms,
    reimbursement,
    statutory,
  );

  const lines: DraftLine[] = [];
  let order = 0;
  const add = (
    kind: DraftLine['kind'],
    source: string,
    sourceId: number | null,
    label: string,
    amount: number,
  ): void => {
    if (amount === 0) return;
    order += 1;
    lines.push({ kind, source, sourceId, label, amount, sortOrder: order });
  };

  add('earning', 'basic', null, 'Gaji asas', input.basicSalary);
  for (const row of input.allowances) {
    add('earning', row.source ?? 'allowance', row.id, row.label, row.amount);
  }
  if (input.overtime.lines !== undefined) {
    for (const row of input.overtime.lines) add('earning', 'overtime', null, row.label, row.amount);
  } else if (input.overtime.amount > 0) {
    add(
      'earning',
      'overtime',
      null,
      `Kerja lebih masa diluluskan (${(input.overtime.minutes / 60).toFixed(2)} jam)`,
      toSen(input.overtime.amount),
    );
  }
  for (const row of input.bonuses) add('earning', 'bonus', row.id, row.label, row.amount);
  for (const row of input.commissions) {
    add('earning', 'commission', row.id, row.label, row.amount);
  }

  add('deduction', 'epf', null, 'KWSP (pekerja)', math.epfEmployee);
  add('deduction', 'socso', null, 'PERKESO (pekerja)', math.socsoEmployee);
  add('deduction', 'eis', null, 'SIP (pekerja)', math.eisEmployee);
  add('deduction', 'lindung', null, 'LINDUNG 24 Jam (pekerja)', math.lindungEmployee);
  if (input.loan !== null) {
    add('deduction', 'loan', input.loan.id, input.loan.label, loanDeduction);
  }
  if (input.advance !== null) {
    add('deduction', 'advance', input.advance.id, input.advance.label, advanceDeduction);
  }

  if (docked.total > 0) {
    const parts: string[] = [];
    if (docked.absent > 0) parts.push(`${String(input.summary.absentDays)} hari tidak hadir`);
    if (docked.late > 0) parts.push(`${String(input.summary.lateMinutes)} minit lewat`);
    add('deduction', 'other', null, `Potongan kehadiran (${parts.join(', ')})`, docked.total);
  }
  if (unpaidLeaveDeduction > 0) {
    // The formula on the line itself, so the figure can be checked from the payslip alone.
    add(
      'deduction',
      'unpaidLeave',
      null,
      // Basic over the divisor times the days, not the rounded day rate times the days, so the
      // line multiplies out to the amount to the sen.
      `Potongan cuti tanpa gaji (${String(input.unpaidLeaveDays)} hari: RM${input.basicSalary.toFixed(2)} ÷ ${String(policy.dayDivisor)} × ${String(input.unpaidLeaveDays)})`,
      unpaidLeaveDeduction,
    );
  }

  for (const row of input.reimbursements) {
    add('reimburse', row.source, row.id, row.label, row.amount);
  }

  const created = await tx.payslip.create({
    data: {
      payslipNo: payslipNo(period.periodYear, period.periodMonth, sequence),
      periodId: period.id,
      staffId: input.staffId,
      basicSalary: input.basicSalary,
      allowanceAmount: toSen(epfLiableAllowance + exemptAllowance),
      overtimeAmount: toSen(input.overtime.amount),
      bonusAmount,
      commissionAmount,
      gross: math.gross,
      epfWages: math.epfWages,
      contributoryWages: math.contributoryWages,
      epfEmployee: math.epfEmployee,
      socsoEmployee: math.socsoEmployee,
      eisEmployee: math.eisEmployee,
      lindungEmployee: math.lindungEmployee,
      taxDeduction: 0,
      loanDeduction,
      advanceDeduction,
      otherDeductions: docked.total,
      unpaidLeaveDays: input.unpaidLeaveDays,
      unpaidLeaveDeduction,
      totalDeductions: math.totalDeductions,
      reimbursementAmount: math.reimbursementAmount,
      netPay: math.netPay,
      epfEmployer: math.epfEmployer,
      socsoEmployer: math.socsoEmployer,
      eisEmployer: math.eisEmployer,
      statutoryBasis: bands.on ? 'bands' : 'percent',
      statutoryNotes: notesText(notes),
      ...wholeDays(input.summary),
      overtimeMinutes: input.overtime.minutes,
      status: 'draft',
      lines: { create: lines },
    },
    select: { id: true },
  });

  /*
   * Each claim taken by this payslip, guarded on `payslipId: null`.
   *
   * The UPDATE is a locking read, so a second run that read the same claim as free waits here and
   * then finds it taken. Fewer rows than expected means exactly that, and the whole run is
   * abandoned rather than written with a reimbursement no claim stands behind.
   */
  for (const source of ['claim', 'expense'] as const) {
    const ids = input.reimbursements.filter((row) => row.source === source).map((row) => row.id);
    if (ids.length === 0) continue;
    const where = { id: { in: ids }, status: 'approved', payslipId: null };
    const data = { payslipId: created.id };
    const taken =
      source === 'claim'
        ? await tx.claimRequest.updateMany({ where, data })
        : await tx.expenseRequest.updateMany({ where, data });
    if (taken.count !== ids.length) {
      throw conflict(
        'Satu tuntutan atau perbelanjaan baru sahaja dibayar oleh larian gaji lain. Tiada apa ' +
          'ditulis; jalankan proses sekali lagi.',
      );
    }
  }

  /*
   * The balances move inside the same transaction as the payslip that deducted the money.
   *
   * Outside it, a failure between the two leaves the balance and the payslip disagreeing — and
   * the one somebody trusts is the balance.
   */
  if (input.loan !== null && loanState !== null && loanDeduction > 0) {
    const remaining = toSen(Number(loanState.remainingBalance) - loanDeduction);
    await tx.staffLoan.update({
      where: { id: input.loan.id },
      data: {
        remainingBalance: Math.max(0, remaining),
        paidInstalments: loanState.paidInstalments + 1,
        // A hundredth of a sen of slack: the balance is arrived at by subtraction, and demanding
        // exactly zero would leave a loan open on a rounding artefact nobody can pay off.
        ...(remaining <= 0.009 ? { status: 'completed', closedOn: closedToday() } : {}),
      },
    });
  }

  if (input.advance !== null && advanceState !== null && advanceDeduction > 0) {
    const remaining = toSen(Number(advanceState.remainingBalance) - advanceDeduction);
    await tx.staffAdvance.update({
      where: { id: input.advance.id },
      data: {
        remainingBalance: Math.max(0, remaining),
        paidMonths: advanceState.paidMonths + 1,
        ...(remaining <= 0.009 ? { status: 'completed', closedOn: closedToday() } : {}),
      },
    });
  }

  return {
    gross: math.gross,
    totalDeductions: math.totalDeductions,
    netPay: math.netPay,
    employerCost: math.employerCost,
    lindungEmployee: math.lindungEmployee,
    reimbursementAmount: math.reimbursementAmount,
    reimbursementCount: input.reimbursements.length,
  };
}
