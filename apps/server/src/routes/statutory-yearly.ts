/**
 * The yearly remuneration summary: every person's paid payslips for a year, summed, and a PDF of
 * one person's year for HR to copy into LHDN's Borang EA. Screen `hr.statutory` (view; `export`
 * for the PDF). Not the official EA layout — see `hr/statutory/yearly.ts`.
 */
import { createHash } from 'node:crypto';

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { renderPdf } from '../hr/pdf.js';
import { validYear } from '../hr/statutory/tax-declarations.js';
import { sumYear, yearStatementBlocks, type YearPayslip } from '../hr/statutory/yearly.js';
import { notFound } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { dateOnlyFromKey, dateOnlyKey, zonedDateOnly } from '../time.js';
import { idParam, num, organisationName, statutorySettings, userOf, yearOf } from './statutory.js';

export async function statutoryYearlyRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- yearly summary

  async function yearPayslips(year: number, staffId?: number) {
    return db().payslip.findMany({
      where: {
        status: { not: 'cancelled' },
        ...(staffId !== undefined ? { staffId } : {}),
        period: {
          status: { in: ['paid', 'closed'] },
          paymentDate: { gte: dateOnlyFromKey(`${String(year)}-01-01`), lte: dateOnlyFromKey(`${String(year)}-12-31`) },
        },
      },
      select: {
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
        taxDeduction: true,
        unpaidLeaveDeduction: true,
      },
    });
  }

  const asYearPayslip = (row: Awaited<ReturnType<typeof yearPayslips>>[number]): YearPayslip => ({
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
    taxDeduction: num(row.taxDeduction),
    unpaidLeaveDeduction: num(row.unpaidLeaveDeduction),
  });

  app.get('/api/statutory/yearly', { preHandler: requirePermission('hr.statutory', 'view') }, async (request) => {
    const query = z.object({ year: z.coerce.number().int() }).parse(request.query);
    if (!validYear(query.year)) throw notFound('Tahun tidak sah');
    const rows = await yearPayslips(query.year);
    const byStaff = new Map<number, YearPayslip[]>();
    for (const row of rows) {
      const list = byStaff.get(row.staffId) ?? [];
      list.push(asYearPayslip(row));
      byStaff.set(row.staffId, list);
    }
    const staff = await db().staff.findMany({
      where: { id: { in: [...byStaff.keys()] } },
      orderBy: { fullName: 'asc' },
      select: { id: true, employeeNo: true, fullName: true, taxNo: true, active: true },
    });
    // Periods that are approved but not yet paid would add to the year once paid: said, not hidden.
    const unpaid = await db().payrollPeriod.count({
      where: {
        status: 'approved',
        paymentDate: {
          gte: dateOnlyFromKey(`${String(query.year)}-01-01`),
          lte: dateOnlyFromKey(`${String(query.year)}-12-31`),
        },
      },
    });
    return jsonSafe({
      year: query.year,
      unpaidPeriods: unpaid,
      rows: staff.map((person) => ({ ...person, totals: sumYear(byStaff.get(person.id) ?? []) })),
    });
  });

  app.get(
    '/api/statutory/yearly/:staffId/:year/pdf',
    { preHandler: requirePermission('hr.statutory', 'export') },
    async (request, reply) => {
      const user = userOf(request);
      const staffId = idParam(request.params, 'staffId');
      const year = yearOf(request.params);
      const staff = await db().staff.findUnique({
        where: { id: staffId },
        select: { employeeNo: true, fullName: true, icNo: true, taxNo: true, epfNo: true, socsoNo: true, position: true },
      });
      if (!staff) throw notFound('Staf tidak dijumpai');
      const rows = await yearPayslips(year, staffId);
      if (rows.length === 0) throw notFound('Tiada slip gaji yang dibayar bagi staf ini pada tahun itu');
      const totals = sumYear(rows.map(asYearPayslip));
      const settings = await statutorySettings();
      const today = dateOnlyKey(zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE));
      const pdf = renderPdf(
        yearStatementBlocks({
          year,
          employer: { name: await organisationName(), taxNo: settings.employerTaxNo },
          staff,
          totals,
          generatedOn: today,
        }),
        { title: `Ringkasan saraan ${String(year)} ${staff.employeeNo}`, footer: 'Bukan Borang EA rasmi' },
      );
      const fileName = `ringkasan-saraan-${String(year)}-${staff.employeeNo.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
      await db().statutoryFileLog.create({
        data: {
          kind: 'yearly',
          staffId,
          year,
          fileName,
          rowCount: totals.payslips,
          totalAmount: totals.gross,
          sha256: createHash('sha256').update(pdf).digest('hex'),
          generatedBy: user.accountId,
        },
      });
      await recordActivity({
        request,
        action: 'statutory.yearly.exported',
        category: 'staff',
        detail: `${staff.employeeNo} ${String(year)}: ${String(totals.payslips)} slip`,
      });
      return reply
        .header('content-type', 'application/pdf')
        .header('content-disposition', `attachment; filename="${fileName}"`)
        .header('cache-control', 'no-store')
        .send(pdf);
    },
  );
}
