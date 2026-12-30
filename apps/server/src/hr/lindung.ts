/**
 * LINDUNG 24 Jam: the rate rows, and the periods built before the scheme reached this system.
 *
 * The arithmetic is in `payroll.ts` (`lindungDecision`, `lindungAmount`), import-free and tested
 * on its own. This file is the part that reads the database.
 *
 * ## Why there is a list of affected periods and no repair
 *
 * The Act is in force from 1 June 2026 and this system learnt about it later. Any period from June
 * 2026 that was processed, approved, paid or closed before then carries no LINDUNG deduction, and
 * PERKESO still expects it: "majikan bertanggungjawab untuk membuat pemotongan gaji pekerja bagi
 * amaun kekurangan caruman bulan Jun 2026" (FAQ 22).
 *
 * Those payslips are NOT rewritten. Approved figures are the record and a period never moves back
 * (`PERIOD_TRANSITIONS`); the correction is an adjustment in a later period, which an auditor can
 * follow. What this file does is find them, and estimate what each should have carried, so that
 * the adjustment is made from a list rather than from memory.
 */

import { db } from '../db.js';
import { dateOnlyKey } from '../time.js';
import { toSen } from './money.js';
import {
  LINDUNG_START_MONTH,
  lindungAmount,
  lindungDecision,
  monthKeyOf,
  type LindungRateRow,
} from './payroll.js';

/** Every rate row, oldest first, in the form the arithmetic reads. */
export async function loadLindungSchedule(): Promise<LindungRateRow[]> {
  const rows = await db().payrollLindungRate.findMany({ orderBy: { effectiveFrom: 'asc' } });
  return rows.map((row) => ({
    effectiveFrom: dateOnlyKey(row.effectiveFrom),
    employeeRate: Number(row.employeeRate),
    wageCeiling: Number(row.wageCeiling),
    phaseEndsOn: row.phaseEndsOn === null ? null : dateOnlyKey(row.phaseEndsOn),
  }));
}

export interface LindungAffectedPeriod {
  id: number;
  code: string;
  name: string;
  monthKey: string;
  status: string;
  /** Payslips in the period that carry no LINDUNG and should have. */
  payslipCount: number;
  /** What those payslips would have deducted, on today's rate rows and today's standing. */
  estimatedShortfall: number;
  /**
   * One line per person, so the adjustment is decided name by name. Nothing is deducted from
   * this list: finance checks it with PERKESO and decides each one.
   */
  staff: LindungAffectedStaff[];
}

export interface LindungAffectedStaff {
  staffId: number;
  employeeNo: string;
  fullName: string;
  payslipNo: string;
  /** The wages the payslip recorded for SOCSO, which LINDUNG shares. */
  contributoryWages: number;
  /** What it would have deducted, on today's rate rows and today's standing. */
  amount: number;
}

/**
 * Periods from June 2026 that are past `draft` and have a payslip missing its LINDUNG deduction.
 *
 * Past `draft` because a draft is rebuilt on its next run and picks the deduction up on its own.
 * A `processing` period is included: it is not rebuilt either (`isRebuildable`).
 *
 * The estimate is a guide for the adjustment, not a figure to pay from blindly. It uses the
 * standing each person has NOW — somebody who opted out since is not counted for July onwards —
 * and the wages each payslip recorded, on the rate rows as they stand.
 */
export async function lindungAffectedPeriods(): Promise<LindungAffectedPeriod[]> {
  const schedule = await loadLindungSchedule();
  const [startYear, startMonth] = LINDUNG_START_MONTH.split('-').map(Number) as [number, number];

  const periods = await db().payrollPeriod.findMany({
    where: {
      status: { not: 'draft' },
      OR: [
        { periodYear: { gt: startYear } },
        { periodYear: startYear, periodMonth: { gte: startMonth } },
      ],
    },
    orderBy: [{ periodYear: 'asc' }, { periodMonth: 'asc' }, { id: 'asc' }],
    select: {
      id: true,
      code: true,
      name: true,
      status: true,
      periodYear: true,
      periodMonth: true,
      payslips: {
        where: { lindungEmployee: 0 },
        orderBy: { payslipNo: 'asc' },
        select: {
          payslipNo: true,
          contributoryWages: true,
          staff: {
            select: {
              id: true,
              employeeNo: true,
              fullName: true,
              lindungStatus: true,
              lindungStatusFrom: true,
              citizenship: true,
            },
          },
        },
      },
    },
  });

  const affected: LindungAffectedPeriod[] = [];
  for (const period of periods) {
    const monthKey = monthKeyOf(period.periodYear, period.periodMonth);
    let payslipCount = 0;
    let estimatedShortfall = 0;
    const staff: LindungAffectedStaff[] = [];

    for (const payslip of period.payslips) {
      const decision = lindungDecision(monthKey, schedule, {
        status: payslip.staff.lindungStatus,
        statusFrom:
          payslip.staff.lindungStatusFrom === null
            ? null
            : dateOnlyKey(payslip.staff.lindungStatusFrom),
        citizenship: payslip.staff.citizenship,
      });
      if (!('terms' in decision)) continue;
      const amount = lindungAmount(Number(payslip.contributoryWages), decision.terms);
      if (amount <= 0) continue;
      payslipCount += 1;
      estimatedShortfall = toSen(estimatedShortfall + amount);
      staff.push({
        staffId: payslip.staff.id,
        employeeNo: payslip.staff.employeeNo,
        fullName: payslip.staff.fullName,
        payslipNo: payslip.payslipNo,
        contributoryWages: Number(payslip.contributoryWages),
        amount,
      });
    }

    if (payslipCount > 0) {
      affected.push({
        id: period.id,
        code: period.code,
        name: period.name,
        monthKey,
        status: period.status,
        payslipCount,
        estimatedShortfall,
        staff,
      });
    }
  }
  return affected;
}
