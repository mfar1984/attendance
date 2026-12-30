import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAuth } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { MONTHLY_OVERTIME_CAP_MINUTES } from '../hr/overtime.js';
import {
  MAX_ATTACHMENT_BYTES,
  removeAttachment,
  serveAttachment,
  uploadAttachment,
} from '../hr/requests/attachments.js';
import {
  cancelClaim,
  cancelExpense,
  claimSubmitBody,
  expenseSubmitBody,
  submitClaim,
  submitExpense,
} from '../hr/requests/claim.js';
import {
  cancelLeave,
  leaveBalances,
  leaveTypeEligible,
  leaveQuoteQuery,
  leaveSubmitBody,
  quoteLeave,
  submitLeave,
} from '../hr/requests/leave.js';
import { cancelOvertime, overtimeSubmitBody, quoteOvertime, submitOvertime } from '../hr/requests/overtime.js';
import { notFound, parseBody, unauthorized } from '../http.js';
import { asDateOnly, dateOnlyKey, zonedDateOnly } from '../time.js';
import { loadEnv } from '../env.js';
import { ownStaffId } from './self.js';

/**
 * A person's own applications: filing, cancelling and attaching paper, and their own payslips.
 *
 * ## Whose request
 *
 * Every route here works on the one staff row the session is bound to, read by `ownStaffId`.
 * **The staff id is never taken from the request.** The bodies are the shared schemas from
 * `hr/requests/*` with no `staffId` in them, and zod drops keys it does not know, so a body that
 * names a colleague is filed for the caller all the same. Ids in a path (a request to cancel, a
 * line to attach a receipt to, a payslip to open) are checked against the caller and answer "not
 * found" when they belong to somebody else, so a reply never confirms that a colleague's id
 * exists.
 *
 * ## Same rules as the back office
 *
 * The checks are the ones `/api/leave-requests`, `/api/overtime-requests`, `/api/claim-requests`
 * and `/api/expense-requests` run, called from the same functions. Two differences, both passed
 * in rather than written twice: leave beyond the entitlement is refused here (the back office may
 * still record it as an advance), and only a request still waiting can be cancelled here.
 *
 * ## No screen permission
 *
 * Reached with a session alone, like `routes/self.ts`, because the subject is the caller. This is
 * also the surface a mobile client uses, so nothing here assumes a browser.
 */

const idParams = z.object({ id: z.coerce.number().int().positive() });

function pathId(request: FastifyRequest, missing: string): number {
  const parsed = idParams.safeParse(request.params);
  if (!parsed.success) throw notFound(missing);
  return parsed.data.id;
}

/** The caller's own staff id, from the session's account. */
async function me(request: FastifyRequest): Promise<number> {
  if (!request.user) throw unauthorized();
  return ownStaffId(request.user.accountId);
}

const cancelBody = z.object({ note: z.union([z.literal(''), z.string().trim().max(500)]).optional() });

/** Period states whose payslips have been paid out, and so are final. */
export const SELF_PAYSLIP_PERIOD_STATUSES = ['paid', 'closed'] as const;

export async function selfRequestRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // What can be applied for
  // -------------------------------------------------------------------------

  /**
   * The choices each form offers, filtered to what this person may use.
   *
   * Leave types limited to one gender are left out when the person's recorded gender does not
   * match. When nothing is recorded they are not selectable either (the submit would refuse them),
   * but they are named in `genderPending` so the form can say why and send the person to HR,
   * instead of leaving them out without a word.
   */
  app.get('/api/saya/permohonan/pilihan', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const [staff, leaveTypes, claimTypes, categories] = await Promise.all([
      db().staff.findUnique({
        where: { id: staffId },
        select: { gender: true, basicSalary: true, active: true },
      }),
      db().leaveType.findMany({ where: { active: true }, orderBy: { code: 'asc' } }),
      db().claimType.findMany({ where: { active: true }, orderBy: { code: 'asc' } }),
      db().expenseCategory.findMany({ where: { active: true }, orderBy: { code: 'asc' } }),
    ]);
    if (!staff) throw notFound('Staf tidak dijumpai');

    const eligible = leaveTypes.filter((type) => leaveTypeEligible(type, staff.gender));
    const pending = staff.gender === null ? leaveTypes.filter((type) => type.eligibility !== 'all') : [];

    return jsonSafe({
      today: dateOnlyKey(asDateOnly(zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE))),
      maxUploadBytes: MAX_ATTACHMENT_BYTES,
      genderMissing: pending.length > 0,
      genderPending: pending.map((type) => ({ id: type.id, code: type.code, name: type.name })),
      leaveTypes: eligible.map((type) => ({
        id: type.id,
        code: type.code,
        name: type.name,
        paid: type.paid,
        allowHalfDay: type.allowHalfDay,
        allowBackdated: type.allowBackdated,
        requiresDocument: type.requiresDocument,
        requiresApproval: type.requiresApproval,
        countedIn: type.countedIn,
      })),
      claimTypes: claimTypes.map((type) => ({
        id: type.id,
        code: type.code,
        name: type.name,
        ratePerUnit: type.ratePerUnit === null ? null : Number(type.ratePerUnit),
        unitLabel: type.unitLabel,
        maxAmount: type.maxAmount === null ? null : Number(type.maxAmount),
        requiresReceipt: type.requiresReceipt,
      })),
      expenseCategories: categories.map((category) => ({
        id: category.id,
        code: category.code,
        name: category.name,
        maxAmount: category.maxAmount === null ? null : Number(category.maxAmount),
      })),
      overtime: {
        /** Overtime is priced from the monthly salary; without one a claim is refused. */
        hasSalary: staff.basicSalary !== null,
        active: staff.active,
        monthCapMinutes: MONTHLY_OVERTIME_CAP_MINUTES,
      },
    });
  });

  // -------------------------------------------------------------------------
  // Leave
  // -------------------------------------------------------------------------

  app.get('/api/saya/cuti/baki', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const query = z
      .object({ year: z.coerce.number().int().min(2000).max(2100).default(new Date().getFullYear()) })
      .parse(request.query);
    const staff = await db().staff.findUnique({
      where: { id: staffId },
      select: { id: true, hireDate: true, gender: true },
    });
    if (!staff) throw notFound('Staf tidak dijumpai');
    // Only the types this person may take: the same rule as the form's choices.
    return jsonSafe({ year: query.year, balances: await leaveBalances(staff, query.year, { gender: staff.gender }) });
  });

  app.get('/api/saya/cuti/sebut-harga', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const query = leaveQuoteQuery.parse(request.query);
    return jsonSafe(await quoteLeave(staffId, query));
  });

  app.post('/api/saya/cuti', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const body = parseBody(leaveSubmitBody, request.body);
    return jsonSafe(await submitLeave(request, staffId, body, { allowExceed: false }));
  });

  app.post('/api/saya/cuti/:id/batal', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const id = pathId(request, 'Permohonan tidak dijumpai');
    const body = parseBody(cancelBody, request.body ?? {});
    return jsonSafe(await cancelLeave(request, id, body.note, { staffId, pendingOnly: true }));
  });

  // -------------------------------------------------------------------------
  // Overtime
  // -------------------------------------------------------------------------

  app.get('/api/saya/lebih-masa/sebut-harga', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const query = z.object({ workDate: z.coerce.date() }).parse(request.query);
    return jsonSafe(await quoteOvertime(staffId, query.workDate));
  });

  app.post('/api/saya/lebih-masa', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const body = parseBody(overtimeSubmitBody, request.body);
    return jsonSafe(await submitOvertime(request, staffId, body));
  });

  app.post('/api/saya/lebih-masa/:id/batal', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    return cancelOvertime(request, pathId(request, 'Permohonan tidak dijumpai'), { staffId });
  });

  // -------------------------------------------------------------------------
  // Claims and expenses
  // -------------------------------------------------------------------------

  app.post('/api/saya/tuntutan', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const body = parseBody(claimSubmitBody, request.body);
    return submitClaim(request, staffId, body);
  });

  /** One claim with its lines, so the form can attach a receipt to each. */
  app.get('/api/saya/tuntutan/:id', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const id = pathId(request, 'Tuntutan tidak dijumpai');
    const row = await db().claimRequest.findUnique({
      where: { id },
      include: {
        claimType: { select: { name: true, requiresReceipt: true, unitLabel: true } },
        items: { orderBy: { id: 'asc' } },
      },
    });
    if (!row || row.staffId !== staffId) throw notFound('Tuntutan tidak dijumpai');
    return jsonSafe({
      id: row.id,
      requestNo: row.requestNo,
      typeName: row.claimType.name,
      unitLabel: row.claimType.unitLabel,
      receiptRequired: row.claimType.requiresReceipt,
      incurredOn: dateOnlyKey(row.incurredOn),
      description: row.description,
      amount: Number(row.amount),
      approvedAmount: row.approvedAmount === null ? null : Number(row.approvedAmount),
      status: row.status,
      decisionNote: row.decisionNote,
      items: row.items.map((item) => ({
        id: item.id,
        incurredOn: dateOnlyKey(item.incurredOn),
        description: item.description,
        category: item.category,
        quantity: item.quantity === null ? null : Number(item.quantity),
        amount: Number(item.amount),
        hasReceipt: item.receiptPath !== null,
      })),
    });
  });

  app.post('/api/saya/tuntutan/:id/batal', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    return cancelClaim(request, pathId(request, 'Tuntutan tidak dijumpai'), { staffId });
  });

  app.post('/api/saya/perbelanjaan', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const body = parseBody(expenseSubmitBody, request.body);
    return submitExpense(request, staffId, body);
  });

  app.post('/api/saya/perbelanjaan/:id/batal', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    return cancelExpense(request, pathId(request, 'Permohonan perbelanjaan tidak dijumpai'), {
      staffId,
    });
  });

  // -------------------------------------------------------------------------
  // Payslips
  // -------------------------------------------------------------------------

  /**
   * Only payslips from a period that has been paid or closed.
   *
   * A draft, processing or approved period can still be re-run or corrected, so a figure seen
   * there may not be the figure paid. Showing it would turn a working number into a promise.
   */
  app.get('/api/saya/slip-gaji', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const rows = await db().payslip.findMany({
      where: { staffId, period: { status: { in: [...SELF_PAYSLIP_PERIOD_STATUSES] } } },
      orderBy: [{ period: { fromDate: 'desc' } }, { id: 'desc' }],
      take: 60,
      include: {
        period: { select: { code: true, name: true, status: true, paymentDate: true } },
      },
    });
    return jsonSafe({
      rows: rows.map((row) => ({
        id: row.id,
        payslipNo: row.payslipNo,
        periodCode: row.period.code,
        periodName: row.period.name,
        periodStatus: row.period.status,
        paymentDate: dateOnlyKey(row.period.paymentDate),
        gross: Number(row.gross),
        totalDeductions: Number(row.totalDeductions),
        netPay: Number(row.netPay),
      })),
    });
  });

  app.get('/api/saya/slip-gaji/:id', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const id = pathId(request, 'Slip gaji tidak dijumpai');
    const row = await db().payslip.findUnique({
      where: { id },
      include: {
        lines: { orderBy: { sortOrder: 'asc' } },
        period: { select: { code: true, name: true, status: true, paymentDate: true } },
        staff: {
          select: { employeeNo: true, fullName: true, department: { select: { name: true } } },
        },
      },
    });
    const final = (SELF_PAYSLIP_PERIOD_STATUSES as readonly string[]).includes(
      row?.period.status ?? '',
    );
    if (!row || row.staffId !== staffId || !final) throw notFound('Slip gaji tidak dijumpai');

    const n = (value: unknown): number => Number(value);
    return jsonSafe({
      id: row.id,
      payslipNo: row.payslipNo,
      period: {
        code: row.period.code,
        name: row.period.name,
        status: row.period.status,
        paymentDate: dateOnlyKey(row.period.paymentDate),
      },
      staff: {
        employeeNo: row.staff.employeeNo,
        fullName: row.staff.fullName,
        departmentName: row.staff.department?.name ?? null,
      },
      earnings: {
        basicSalary: n(row.basicSalary),
        allowanceAmount: n(row.allowanceAmount),
        overtimeAmount: n(row.overtimeAmount),
        bonusAmount: n(row.bonusAmount),
        commissionAmount: n(row.commissionAmount),
        gross: n(row.gross),
      },
      deductions: {
        epfEmployee: n(row.epfEmployee),
        socsoEmployee: n(row.socsoEmployee),
        eisEmployee: n(row.eisEmployee),
        lindungEmployee: n(row.lindungEmployee),
        taxDeduction: n(row.taxDeduction),
        loanDeduction: n(row.loanDeduction),
        advanceDeduction: n(row.advanceDeduction),
        otherDeductions: n(row.otherDeductions),
        unpaidLeaveDays: n(row.unpaidLeaveDays),
        unpaidLeaveDeduction: n(row.unpaidLeaveDeduction),
        totalDeductions: n(row.totalDeductions),
      },
      reimbursementAmount: n(row.reimbursementAmount),
      netPay: n(row.netPay),
      employer: {
        epfEmployer: n(row.epfEmployer),
        socsoEmployer: n(row.socsoEmployer),
        eisEmployer: n(row.eisEmployer),
      },
      attendance: {
        scheduledDays: row.scheduledDays,
        presentDays: row.presentDays,
        absentDays: row.absentDays,
        leaveDays: row.leaveDays,
        overtimeMinutes: row.overtimeMinutes,
      },
      lines: row.lines.map((line) => ({
        kind: line.kind,
        label: line.label,
        amount: Number(line.amount),
      })),
    });
  });
}

/**
 * Uploads for a person's own requests. Registered in the multipart scope, like the back-office
 * upload routes, for the parser reason given in `routes/hr-receipts.ts`.
 */
export async function selfUploadRoutes(app: FastifyInstance): Promise<void> {
  const routes = [
    { path: '/api/saya/cuti/:id/dokumen', kind: 'leaveDocument', missing: 'Permohonan cuti tidak dijumpai' },
    { path: '/api/saya/tuntutan/baris/:id/resit', kind: 'claimReceipt', missing: 'Baris tuntutan tidak dijumpai' },
    { path: '/api/saya/perbelanjaan/:id/resit', kind: 'expenseReceipt', missing: 'Permohonan perbelanjaan tidak dijumpai' },
  ] as const;

  for (const route of routes) {
    app.post(route.path, { preHandler: requireAuth }, async (request) => {
      const staffId = await me(request);
      return uploadAttachment(request, route.kind, pathId(request, route.missing), { staffId });
    });
    app.get(route.path, { preHandler: requireAuth }, async (request, reply) => {
      const staffId = await me(request);
      return serveAttachment(reply, route.kind, pathId(request, route.missing), { staffId });
    });
    app.delete(route.path, { preHandler: requireAuth }, async (request) => {
      const staffId = await me(request);
      return removeAttachment(request, route.kind, pathId(request, route.missing), { staffId });
    });
  }
}
