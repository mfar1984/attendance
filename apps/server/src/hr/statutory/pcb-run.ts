/**
 * The database side of PCB suggestions: gathering each payslip's inputs for a period, and writing
 * an accepted figure onto a payslip exactly as the manual PCB entry does.
 */
import type { Prisma } from '@prisma/client';

import { db } from '../../db.js';
import { toSen } from '../money.js';
import { dateOnlyKey } from '../../time.js';
import type { PcbInput } from './pcb.js';

type Tx = Prisma.TransactionClient;

const num = (value: unknown): number => Number(value ?? 0);

/** Statuses whose payslips are the record: earlier months' pay and PCB are read from these. */
const SETTLED = ['approved', 'paid', 'closed'];

/**
 * Every live payslip of a period with what its PCB depends on, keyed by payslip id.
 *
 * Five queries for the whole period rather than five per person: the period, its payslips with
 * staff, the year's declarations and TP1 lines for those people, and their earlier payslips.
 */
export async function gatherPeriodInputs(periodId: number): Promise<{
  period: { id: number; code: string; status: string; periodYear: number; periodMonth: number };
  inputs: Map<number, { staffId: number; payslipNo: string; input: PcbInput }>;
}> {
  const prisma = db();
  const period = await prisma.payrollPeriod.findUniqueOrThrow({
    where: { id: periodId },
    select: { id: true, code: true, status: true, periodYear: true, periodMonth: true },
  });
  const payslips = await prisma.payslip.findMany({
    where: { periodId, status: { not: 'cancelled' } },
    orderBy: { payslipNo: 'asc' },
    select: {
      id: true,
      payslipNo: true,
      staffId: true,
      basicSalary: true,
      allowanceAmount: true,
      overtimeAmount: true,
      bonusAmount: true,
      commissionAmount: true,
      gross: true,
      epfEmployee: true,
      socsoEmployee: true,
      eisEmployee: true,
      lindungEmployee: true,
      staff: {
        select: { citizenship: true, maritalStatus: true, spouseWorking: true, childrenCount: true, dateOfBirth: true },
      },
    },
  });
  const staffIds = [...new Set(payslips.map((row) => row.staffId))];
  const year = period.periodYear;

  const [declarations, reliefs, earlier] = staffIds.length === 0
    ? [[], [], []]
    : await Promise.all([
        prisma.statutoryTaxYear.findMany({ where: { staffId: { in: staffIds }, year } }),
        prisma.statutoryTaxRelief.findMany({
          where: { staffId: { in: staffIds }, year, month: { lte: period.periodMonth } },
          orderBy: [{ month: 'asc' }, { id: 'asc' }],
        }),
        prisma.payslip.findMany({
          where: {
            staffId: { in: staffIds },
            status: { not: 'cancelled' },
            period: { periodYear: year, periodMonth: { lt: period.periodMonth }, status: { in: SETTLED } },
          },
          select: { staffId: true, gross: true, epfEmployee: true, taxDeduction: true },
        }),
      ]);

  const declarationOf = new Map(declarations.map((row) => [row.staffId, row]));
  const inputs = new Map<number, { staffId: number; payslipNo: string; input: PcbInput }>();
  for (const row of payslips) {
    const declaration = declarationOf.get(row.staffId);
    const mine = earlier.filter((entry) => entry.staffId === row.staffId);
    const input: PcbInput = {
      year,
      month: period.periodMonth,
      payslip: {
        basicSalary: num(row.basicSalary),
        allowanceAmount: num(row.allowanceAmount),
        overtimeAmount: num(row.overtimeAmount),
        bonusAmount: num(row.bonusAmount),
        commissionAmount: num(row.commissionAmount),
        gross: num(row.gross),
        epfEmployee: num(row.epfEmployee),
        socsoEmployee: num(row.socsoEmployee),
        eisEmployee: num(row.eisEmployee),
        lindungEmployee: num(row.lindungEmployee),
      },
      staff: {
        citizenship: row.staff.citizenship,
        maritalStatus: row.staff.maritalStatus,
        spouseWorking: row.staff.spouseWorking,
        childrenCount: row.staff.childrenCount,
        dateOfBirth: row.staff.dateOfBirth === null ? null : dateOnlyKey(row.staff.dateOfBirth),
      },
      declaration:
        declaration === undefined
          ? null
          : {
              residency: declaration.residency,
              disabledSelf: declaration.disabledSelf,
              spouseDisabled: declaration.spouseDisabled,
              childrenUnder18: declaration.childrenUnder18,
              childrenStudying: declaration.childrenStudying,
              childrenDisabled: declaration.childrenDisabled,
              prevGross: num(declaration.prevGross),
              prevEpf: num(declaration.prevEpf),
              prevPcb: num(declaration.prevPcb),
              prevZakat: num(declaration.prevZakat),
              prevOtherDeductions: num(declaration.prevOtherDeductions),
              updatedAt: declaration.updatedAt.toISOString(),
            },
      reliefs: reliefs
        .filter((line) => line.staffId === row.staffId)
        .map((line) => ({ month: line.month, kind: line.kind, category: line.category, amount: num(line.amount) })),
      earlier: {
        months: mine.length,
        gross: toSen(mine.reduce((sum, entry) => sum + num(entry.gross), 0)),
        epfEmployee: toSen(mine.reduce((sum, entry) => sum + num(entry.epfEmployee), 0)),
        pcb: toSen(mine.reduce((sum, entry) => sum + num(entry.taxDeduction), 0)),
      },
    };
    inputs.set(row.id, { staffId: row.staffId, payslipNo: row.payslipNo, input });
  }
  return { period, inputs };
}

/**
 * Writes a PCB figure onto a payslip inside the caller's transaction.
 *
 * The same arithmetic as the manual entry, `PATCH /api/payroll/payslips/:id` in
 * `routes/payroll.ts`: the deduction, the total, net pay with claims still paid back, the `tax`
 * line, and the period totals recomputed from its payslips. `scripts/test-statutory-pcb.mts`
 * checks that both paths leave identical figures. The caller has already checked the period is
 * still writable.
 */
export async function applyTaxDeduction(tx: Tx, payslipId: number, amount: number): Promise<void> {
  const row = await tx.payslip.findUniqueOrThrow({ where: { id: payslipId } });
  const taxDeduction = toSen(amount);
  const otherDeductions = toSen(num(row.otherDeductions));
  const totalDeductions = toSen(
    num(row.epfEmployee) +
      num(row.socsoEmployee) +
      num(row.eisEmployee) +
      num(row.lindungEmployee) +
      taxDeduction +
      num(row.loanDeduction) +
      num(row.advanceDeduction) +
      otherDeductions +
      num(row.unpaidLeaveDeduction),
  );
  await tx.payslip.update({
    where: { id: payslipId },
    data: {
      taxDeduction,
      totalDeductions,
      netPay: toSen(num(row.gross) - totalDeductions + num(row.reimbursementAmount)),
    },
  });

  // The manual route rewrites the `tax` and `other` lines together; only `tax` changes here, so
  // only `tax` is rewritten, at the sort order the manual route gives it.
  await tx.payslipLine.deleteMany({ where: { payslipId, source: 'tax' } });
  if (taxDeduction > 0) {
    await tx.payslipLine.create({
      data: { payslipId, kind: 'deduction', source: 'tax', sourceId: null, label: 'PCB', amount: taxDeduction, sortOrder: 900 },
    });
  }

  const sums = await tx.payslip.aggregate({
    where: { periodId: row.periodId },
    _sum: { gross: true, totalDeductions: true, netPay: true },
  });
  await tx.payrollPeriod.update({
    where: { id: row.periodId },
    data: {
      totalGross: toSen(num(sums._sum.gross)),
      totalDeductions: toSen(num(sums._sum.totalDeductions)),
      totalNet: toSen(num(sums._sum.netPay)),
    },
  });
}
