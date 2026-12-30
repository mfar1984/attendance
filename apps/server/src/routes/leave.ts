import { isHalfDay, leaveDaysCharged } from '@attendance/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { assertCan, requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import {
  applyApprovalAction,
  assertNotOwnRequest,
  moduleSettings,
  selfOnlyRungs,
  shouldNotifyApplicant,
} from '../hr/approval.js';
import { parseAttendancePolicy } from '../hr/payroll.js';
import { payrollSettings } from '../hr/payroll-run.js';
import { conflict, forbidden, forUpdate, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { notify } from '../notify/dispatch.js';
import {
  applyToRoster,
  cancelLeave,
  describeDays,
  leaveBalance,
  leaveBalances,
  leaveQuoteQuery,
  leaveSubmitBody,
  quoteLeave,
  submitLeave,
  type ApplyOutcome,
} from '../hr/requests/leave.js';
import { delegateActorLabel, resolveApproverTurn } from '../hr/shift-leave/delegation.js';
import { dateOnlyFromKey, dateOnlyKey } from '../time.js';

/** Re-exported: the work calendar and the tests import these from here. */
export { LEAVE_NOTE_PREFIX, entitlementBands, entitlementFor } from '../hr/requests/leave.js';

/**
 * Leave applications.
 *
 * The point of this module is the side effect, not the status field. Approving a
 * request writes `leave` roster entries across the range and recomputes those days,
 * so the person stops being reported absent. A workflow that only flipped a status
 * would look complete on this screen and still dock somebody's pay.
 */
export async function leaveRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Leave types
  // -------------------------------------------------------------------------

  app.get('/api/leave-types', { preHandler: requirePermission('schedule.leave', 'view') }, async () => {
    const rows = await db().leaveType.findMany({
      orderBy: [{ active: 'desc' }, { code: 'asc' }],
      include: { _count: { select: { requests: true } } },
    });

    return jsonSafe(
      rows.map(({ _count, ...row }) => ({ ...row, requestCount: _count.requests })),
    );
  });

  /**
   * What the type dialog needs to show the unpaid leave formula: the day divisor payroll uses,
   * and whether this person may turn the deduction on or off.
   */
  app.get(
    '/api/leave-types/pay-deduction',
    { preHandler: requirePermission('schedule.leave', 'view') },
    async (request) => {
      const policy = parseAttendancePolicy(await payrollSettings());
      return {
        dayDivisor: policy.dayDivisor,
        canChange: request.user ? can(request.user, 'hr.payrollSettings', 'edit') : false,
      };
    },
  );

  /**
   * Active staff with no start date, for the type dialog's prorata warning.
   *
   * Prorata needs the start date. Without one the full entitlement is given, which is the safe
   * direction (nobody loses days) but means a new joiner is not prorated — so the screen says
   * who, rather than leaving it to be noticed later.
   */
  app.get(
    '/api/leave-types/start-date-gaps',
    { preHandler: requirePermission('schedule.leave', 'view') },
    async () => {
      const where = { active: true, hireDate: null };
      const [count, staff] = await Promise.all([
        db().staff.count({ where }),
        db().staff.findMany({
          where,
          orderBy: { fullName: 'asc' },
          take: 10,
          select: { id: true, employeeNo: true, fullName: true },
        }),
      ]);
      return jsonSafe({ count, staff });
    },
  );

  const typeSchema = z.object({
    code: z.string().trim().min(1).max(16),
    name: z.string().trim().min(1).max(120),
    /**
     * Empty string is accepted and stored as `null`, the same way `colour` is.
     *
     * Without that there is no way to clear a description once written: an absent key means
     * "leave as it was" on the update path, so the empty form field has to be able to say
     * "actually, none" rather than being indistinguishable from not touching it.
     */
    description: z.union([z.literal(''), z.string().trim().max(300)]).optional(),
    annualDays: z.coerce.number().int().min(0).max(365),
    /**
     * Enums rather than free strings, so a typo is a 400 here instead of a silent fallthrough.
     *
     * `workingDays()` treats anything other than `'calendar'` as working days, which is the safe
     * direction to fail — but only because nothing unrecognised can reach it.
     */
    countedIn: z.enum(['working', 'calendar']).optional(),
    eligibility: z.enum(['all', 'male', 'female']).optional(),
    requiresDocument: z.boolean().optional(),
    serviceTiers: z.boolean().optional(),
    /**
     * `null` clears a band, which is what unticking the grading has to be able to do.
     *
     * Not bounded below by the band before it. Most schemes step upward, but a type whose later
     * band is lower is a policy decision and not a typo the server should refuse — and refusing it
     * would mean the only way to express it is editing the database.
     */
    annualDaysTier2: z.union([z.null(), z.coerce.number().int().min(0).max(365)]).optional(),
    annualDaysTier3: z.union([z.null(), z.coerce.number().int().min(0).max(365)]).optional(),
    carryForward: z.boolean().optional(),
    carryForwardMaxDays: z.union([z.null(), z.coerce.number().int().min(0).max(365)]).optional(),
    paid: z.boolean(),
    allowBackdated: z.boolean(),
    requiresApproval: z.boolean(),
    allowHalfDay: z.boolean().optional(),
    prorata: z.boolean().optional(),
    /**
     * Deduct the days from pay. Only acts on an unpaid type, and is cleared on a paid one so a
     * type ticked back to paid cannot keep docking. Setting it changes payslips, so it also needs
     * the payroll settings edit permission, not only the leave one.
     */
    deductPay: z.boolean().optional(),
    colour: z.union([z.literal(''), z.string().trim().max(16)]).optional(),
    active: z.boolean().optional(),
  });

  app.post('/api/leave-types', { preHandler: requirePermission('schedule.leave', 'create') }, async (request) => {
    const body = parseBody(typeSchema, request.body);
    if (body.deductPay === true) {
      if (!request.user) throw unauthorized();
      assertCan(request.user, 'hr.payrollSettings', 'edit');
    }

    const clash = await db().leaveType.findUnique({ where: { code: body.code.toUpperCase() } });
    if (clash) throw conflict(`Kod cuti "${body.code.toUpperCase()}" sudah ada`);

    const row = await db().leaveType.create({
      data: {
        code: body.code.toUpperCase(),
        name: body.name,
        description:
          body.description !== undefined && body.description.length > 0 ? body.description : null,
        annualDays: body.annualDays,
        countedIn: body.countedIn ?? 'working',
        eligibility: body.eligibility ?? 'all',
        requiresDocument: body.requiresDocument ?? false,
        serviceTiers: body.serviceTiers ?? false,
        annualDaysTier2: body.annualDaysTier2 ?? null,
        annualDaysTier3: body.annualDaysTier3 ?? null,
        carryForward: body.carryForward ?? false,
        carryForwardMaxDays: body.carryForwardMaxDays ?? null,
        paid: body.paid,
        allowBackdated: body.allowBackdated,
        requiresApproval: body.requiresApproval,
        // Both off unless asked for: a new type behaves like every type before these existed.
        allowHalfDay: body.allowHalfDay ?? false,
        prorata: body.prorata ?? false,
        // Off unless asked for, and never on a paid type.
        deductPay: body.paid ? false : (body.deductPay ?? false),
        colour: body.colour && body.colour.length > 0 ? body.colour : null,
        active: body.active ?? true,
      },
    });

    await recordActivity({
      request,
      action: 'leave.type_create',
      category: 'schedule',
      detail: `${row.code} — ${row.name}`,
    });

    return jsonSafe({ id: row.id });
  });

  app.patch('/api/leave-types/:id', { preHandler: requirePermission('schedule.leave', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(forUpdate(typeSchema), request.body);

    const existing = await db().leaveType.findUnique({ where: { id } });
    if (!existing) throw notFound('Jenis cuti tidak dijumpai');

    const paid = body.paid ?? existing.paid;
    // What the switch ends up as: cleared on a paid type, otherwise as asked or as it was.
    const deductPay = paid ? false : (body.deductPay ?? existing.deductPay);
    if (deductPay !== existing.deductPay) {
      if (!request.user) throw unauthorized();
      assertCan(request.user, 'hr.payrollSettings', 'edit');
    }

    await db().leaveType.update({
      where: { id },
      data: {
        ...(body.code !== undefined ? { code: body.code.toUpperCase() } : {}),
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.description !== undefined
          ? { description: body.description.length > 0 ? body.description : null }
          : {}),
        ...(body.annualDays !== undefined ? { annualDays: body.annualDays } : {}),
        ...(body.countedIn !== undefined ? { countedIn: body.countedIn } : {}),
        ...(body.eligibility !== undefined ? { eligibility: body.eligibility } : {}),
        ...(body.requiresDocument !== undefined
          ? { requiresDocument: body.requiresDocument }
          : {}),
        ...(body.serviceTiers !== undefined ? { serviceTiers: body.serviceTiers } : {}),
        ...(body.annualDaysTier2 !== undefined ? { annualDaysTier2: body.annualDaysTier2 } : {}),
        ...(body.annualDaysTier3 !== undefined ? { annualDaysTier3: body.annualDaysTier3 } : {}),
        ...(body.carryForward !== undefined ? { carryForward: body.carryForward } : {}),
        ...(body.carryForwardMaxDays !== undefined
          ? { carryForwardMaxDays: body.carryForwardMaxDays }
          : {}),
        ...(body.paid !== undefined ? { paid: body.paid } : {}),
        ...(body.allowBackdated !== undefined ? { allowBackdated: body.allowBackdated } : {}),
        ...(body.requiresApproval !== undefined ? { requiresApproval: body.requiresApproval } : {}),
        ...(body.allowHalfDay !== undefined ? { allowHalfDay: body.allowHalfDay } : {}),
        ...(body.prorata !== undefined ? { prorata: body.prorata } : {}),
        ...(deductPay !== existing.deductPay ? { deductPay } : {}),
        ...(body.colour !== undefined
          ? { colour: body.colour.length > 0 ? body.colour : null }
          : {}),
        ...(body.active !== undefined ? { active: body.active } : {}),
      },
    });

    if (deductPay !== existing.deductPay) {
      await recordActivity({
        request,
        action: 'leave.type_deduct_pay',
        category: 'schedule',
        detail: `${existing.code}: potong gaji ${deductPay ? 'HIDUP' : 'MATI'}`,
      });
    }

    return jsonSafe({ id });
  });

  app.delete('/api/leave-types/:id', { preHandler: requirePermission('schedule.leave', 'delete') }, async (request) => {
    const id = idParam(request.params);

    const row = await db().leaveType.findUnique({
      where: { id },
      include: { _count: { select: { requests: true } } },
    });
    if (!row) throw notFound('Jenis cuti tidak dijumpai');

    // Deactivated rather than removed once it has history: the requests that used it
    // still have to name what was taken.
    if (row._count.requests > 0) {
      throw conflict(
        `${String(row._count.requests)} permohonan menggunakan jenis ini. Nyahaktifkan ia ` +
          'daripada membuangnya — permohonan lampau masih perlu menamakan cuti yang diambil.',
      );
    }

    await db().leaveType.delete({ where: { id } });
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Requests
  // -------------------------------------------------------------------------

  app.get('/api/leave-requests', { preHandler: requirePermission('schedule.leave', 'view') }, async (request) => {
    const query = z
      .object({
        status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
        leaveTypeId: z.coerce.number().int().positive().optional(),
        staffId: z.coerce.number().int().positive().optional(),
        search: z.string().trim().max(128).optional(),
        from: z.string().trim().max(10).optional(),
        to: z.string().trim().max(10).optional(),
        page: z.coerce.number().int().min(1).default(1),
        pageSize: z.coerce.number().int().min(1).max(200).default(30),
      })
      .parse(request.query);

    const search = query.search
      ? {
          OR: [
            { staff: { fullName: { contains: query.search } } },
            { staff: { employeeNo: { contains: query.search } } },
            { reason: { contains: query.search } },
          ],
        }
      : {};

    /**
     * Overlap, not containment.
     *
     * A request from the 28th to the 3rd belongs in both months. Filtering on
     * `fromDate` alone would drop it from the month it mostly falls in.
     */
    const range =
      query.from || query.to
        ? {
            ...(query.to ? { fromDate: { lte: dateOnlyFromKey(query.to) } } : {}),
            ...(query.from ? { toDate: { gte: dateOnlyFromKey(query.from) } } : {}),
          }
        : {};

    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.leaveTypeId !== undefined ? { leaveTypeId: query.leaveTypeId } : {}),
      ...(query.staffId !== undefined ? { staffId: query.staffId } : {}),
      ...range,
      ...search,
    };

    const [total, rows, statusCounts, typeCounts] = await Promise.all([
      db().leaveRequest.count({ where }),
      db().leaveRequest.findMany({
        where,
        // Pending first: those are the rows somebody opened this screen to act on.
        orderBy: [{ status: 'asc' }, { fromDate: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          leaveType: { select: { id: true, code: true, name: true, paid: true, colour: true, requiresDocument: true } },
          staff: {
            select: {
              id: true,
              employeeNo: true,
              fullName: true,
              department: { select: { name: true } },
            },
          },
        },
      }),
      db().leaveRequest.groupBy({
        by: ['status'],
        where: { ...where, status: undefined },
        _count: { _all: true },
      }),
      db().leaveRequest.groupBy({
        by: ['leaveTypeId'],
        where: { ...where, leaveTypeId: undefined },
        _count: { _all: true },
      }),
    ]);

    const statuses: Record<string, number> = {
      pending: 0,
      approved: 0,
      rejected: 0,
      cancelled: 0,
    };
    for (const row of statusCounts) statuses[row.status] = row._count._all;

    const types = await db().leaveType.findMany({ select: { id: true, code: true, name: true } });
    /*
     * Rungs only the applicant could sign, per pending row: `assertNotOwnRequest` refuses them,
     * so the screen warns rather than letting the request sit there unexplained.
     */
    const blocked = await selfOnlyRungs('leave');
    const typeById = new Map(types.map((row) => [row.id, row]));

    return jsonSafe({
      total,
      page: query.page,
      pageSize: query.pageSize,
      // `days` as charged: a half day reads 0.5, not the 0 stored in the whole-days column.
      rows: rows.map((row) => ({
        ...row,
        days: leaveDaysCharged(row),
        selfOnlyLevels: row.status === 'pending' ? blocked(row.staffId, row.currentLevel) : [],
      })),
      statuses,
      types: typeCounts
        .map((row) => ({
          id: row.leaveTypeId,
          code: typeById.get(row.leaveTypeId)?.code ?? String(row.leaveTypeId),
          name: typeById.get(row.leaveTypeId)?.name ?? '',
          count: row._count._all,
        }))
        .sort((left, right) => right.count - left.count),
      generatedAt: new Date().toISOString(),
    });
  });

  /**
   * Working days in a range, and what the balance would be after taking them.
   *
   * Offered as its own read so the form can show the cost before the request is
   * filed. A person applying for eight days who has three left should find out on
   * this screen, not from a rejection.
   */
  app.get('/api/leave-requests/quote', { preHandler: requirePermission('schedule.leave', 'view') }, async (request) => {
    const query = leaveQuoteQuery
      .extend({ staffId: z.coerce.number().int().positive() })
      .parse(request.query);
    return jsonSafe(await quoteLeave(query.staffId, query));
  });

  /**
   * Filed by the back office for any person. The rules are `submitLeave`'s, shared with
   * `/api/saya/cuti`; only the source of the staff id and the advance policy differ.
   */
  app.post('/api/leave-requests', { preHandler: requirePermission('schedule.leave', 'create') }, async (request) => {
    const body = parseBody(
      leaveSubmitBody.extend({ staffId: z.number().int().positive() }),
      request.body,
    );
    return jsonSafe(await submitLeave(request, body.staffId, body, { allowExceed: true }));
  });

  /**
   * Approve or reject.
   *
   * Approval is the only path that touches attendance. It writes the roster and
   * recomputes the affected days in the same request, so the screen the approver
   * lands back on already reflects the change.
   */
  app.post('/api/leave-requests/:id/decide', { preHandler: requirePermission('schedule.leave', 'approve') }, async (request) => {
    if (!request.user) throw unauthorized();

    const id = idParam(request.params);
    const body = parseBody(
      z.object({
        decision: z.enum(['approved', 'rejected']),
        note: z.union([z.literal(''), z.string().trim().max(500)]).optional(),
      }),
      request.body,
    );

    const existing = await db().leaveRequest.findUnique({
      where: { id },
      include: {
        // `email` and `employeeNo` are read for the notification template, not for the
        // decision itself.
        staff: { select: { fullName: true, phone: true, email: true, employeeNo: true } },
        leaveType: true,
      },
    });
    if (!existing) throw notFound('Permohonan tidak dijumpai');
    assertNotOwnRequest(existing.staffId, request.user);
    if (existing.status !== 'pending') {
      throw conflict(`Permohonan ini sudah ${existing.status}. Ia tidak boleh diputuskan lagi.`);
    }

    // A rejection with no reason leaves the person with nothing to act on, and
    // nothing for a later dispute to refer to.
    if (body.decision === 'rejected' && (body.note ?? '').trim().length < 3) {
      throw conflict('Penolakan memerlukan sebab bertulis.');
    }

    /*
     * A category that requires a document cannot be approved without one.
     *
     * Checked on approval rather than on filing, deliberately. Somebody files sick leave the
     * morning they see the doctor and the certificate arrives later that day; refusing at filing
     * time is how a medical absence gets recorded as annual leave instead, which is the outcome
     * the flag exists to prevent.
     *
     * A rejection is still allowed with no document — refusing an application for having no
     * evidence is exactly a decision somebody needs to be able to make.
     */
    if (
      body.decision === 'approved' &&
      existing.leaveType.requiresDocument &&
      existing.documentPath === null
    ) {
      throw conflict(
        `${existing.leaveType.name} memerlukan dokumen sokongan sebelum boleh diluluskan. ` +
          'Minta pemohon melampirkannya, atau tolak permohonan ini dengan sebab.',
      );
    }

    /*
     * Approval chain, if one is configured.
     *
     * With no chain this is a no-op and the behaviour is exactly what it was: one decision
     * settles the request. That is the whole reason the empty chain is a supported state
     * rather than something to migrate away from — every installation that never opens the
     * settings screen keeps working.
     */
    /*
     * Their own turn, or a turn they hold as somebody's delegate (`hr/shift-leave/delegation.ts`).
     * With no delegation in force this is exactly `checkApproverTurn` on their own account.
     */
    const turn = await resolveApproverTurn({
      module: 'leave',
      applicationId: id,
      applicantStaffId: existing.staffId,
      currentLevel: existing.currentLevel,
      user: request.user,
      mayOverride: can(request.user, 'schedule.leave', 'configure'),
    });
    if (turn.refusal !== null) throw forbidden(turn.refusal);
    const actorLabel = delegateActorLabel(request.user.fullName, turn.onBehalfOf);

    const outcome = await applyApprovalAction({
      module: 'leave',
      applicationId: id,
      action: body.decision === 'approved' ? 'approve' : 'reject',
      actor: { accountId: request.user.accountId, label: actorLabel },
      remarks: body.note ?? null,
      currentLevel: existing.currentLevel,
      onBehalfOf: turn.onBehalfOf,
    });

    await db().leaveRequest.update({
      where: { id },
      data: {
        status: outcome.status,
        currentLevel: outcome.level,
        decidedBy: request.user.accountId,
        decidedAt: new Date(),
        decisionNote: body.note && body.note.length > 0 ? body.note : null,
      },
    });

    /*
     * The roster is written only when the chain finishes.
     *
     * This is the side effect that stops somebody being reported absent, and it must not
     * happen while the request could still be refused at a higher rung — a rejection at
     * rung 3 would leave leave days on the calendar for a request that was never granted.
     */
    let applied: ApplyOutcome | null = null;
    if (outcome.status === 'approved') {
      applied = await applyToRoster(
        id,
        existing.staffId,
        existing.fromDate,
        existing.toDate,
        existing.leaveType.countedIn,
        isHalfDay(existing.halfDay) ? existing.halfDay : null,
      );
    }

    await db().auditLog.create({
      data: {
        accountId: request.user.accountId,
        actorLabel: request.user.fullName,
        action: 'update',
        entityType: 'LeaveRequest',
        entityId: String(id),
        changes: JSON.parse(
          JSON.stringify({
            status: { before: 'pending', after: outcome.status },
            level: { before: existing.currentLevel, after: outcome.level },
            ...(turn.onBehalfOf === null
              ? {}
              : { onBehalfOf: { before: null, after: turn.onBehalfOf.label }, delegationId: { before: null, after: turn.onBehalfOf.delegationId } }),
          }),
        ) as object,
        reason: body.note ?? null,
      },
    });

    await recordActivity({
      request,
      action: `leave.${outcome.status}`,
      category: 'schedule',
      level: outcome.status === 'approved' ? 'info' : 'warn',
      detail:
        `${existing.staff.fullName} · ${existing.leaveType.code} · ` +
        describeDays(leaveDaysCharged(existing), existing.halfDay) +
        (outcome.totalLevels > 0 ? ` · aras ${outcome.level}/${outcome.totalLevels}` : '') +
        (turn.onBehalfOf === null ? '' : ` · bagi pihak ${turn.onBehalfOf.label}`) +
        (applied ? ` · ${String(applied.rosterWritten)} hari roster ditulis` : ''),
    });

    /*
     * Fired after the roster and the recompute have already succeeded, and not awaited.
     * A gateway being unreachable must not fail an approval that is otherwise complete —
     * a missing SMS is recoverable, a leave request stuck in `pending` is not.
     */
    const period = `${dateOnlyKey(existing.fromDate)} hingga ${dateOnlyKey(existing.toDate)}`;

    /*
     * Silent at an intermediate rung unless the installation asked otherwise.
     *
     * Telling somebody "approved" at rung 1 of 3 tells them something untrue: the request is
     * still pending and can still be refused above. `notifyEveryLevel` exists for
     * organisations that would rather have the progress report anyway.
     */
    const settings = await moduleSettings('leave');
    if (shouldNotifyApplicant(settings, outcome)) {
      notify({
        trigger: outcome.status === 'approved' ? 'leave.approved' : 'leave.rejected',
        mobile: existing.staff.phone,
        recipientStaffId: existing.staffId,
        /*
         * The email half. Which event it is depends on whether the chain finished — an
         * intermediate approval is `levelApproved`, and its template says the request is
         * still waiting rather than announcing an approval that has not happened.
         */
        email: {
          module: 'leave',
          event:
            outcome.status === 'rejected'
              ? 'rejected'
              : outcome.finalized
                ? 'approved'
                : 'levelApproved',
          to: existing.staff.email,
          vars: {
            staffName: existing.staff.fullName,
            employeeNo: existing.staff.employeeNo,
            requestNo: `#${String(id)}`,
            status: outcome.status,
            decidedBy: actorLabel,
            note: body.note ?? null,
            level: outcome.level,
            totalLevels: outcome.totalLevels,
            awaitingLevel: outcome.awaitingLevel,
            awaitingApprover: outcome.awaitingLabel,
            leaveType: existing.leaveType.name,
            fromDate: dateOnlyKey(existing.fromDate),
            toDate: dateOnlyKey(existing.toDate),
            days: leaveDaysCharged(existing),
          },
        },
        summary: outcome.finalized
          ? outcome.status === 'approved'
            ? `Cuti ${existing.leaveType.code} anda ${period} (${describeDays(leaveDaysCharged(existing), existing.halfDay)}) DILULUSKAN.`
            : `Cuti ${existing.leaveType.code} anda ${period} DITOLAK. Sebab: ${body.note ?? '-'}`
          : `Cuti ${existing.leaveType.code} anda ${period} diluluskan pada aras ` +
            `${outcome.level} daripada ${outcome.totalLevels}. Masih menunggu kelulusan penuh.`,
        lines: [
          `Staf: ${existing.staff.fullName}`,
          `Jenis: ${existing.leaveType.name}`,
          `Diputuskan oleh: ${actorLabel}`,
          ...(outcome.awaitingLabel !== null
            ? [`Menunggu: aras ${String(outcome.awaitingLevel)} (${outcome.awaitingLabel})`]
            : []),
          ...(body.note ? [`Nota: ${body.note}`] : []),
          ...(applied ? [`Hari roster ditulis: ${String(applied.rosterWritten)}`] : []),
        ],
      });
    }

    return jsonSafe({
      id,
      status: outcome.status,
      level: outcome.level,
      totalLevels: outcome.totalLevels,
      finalized: outcome.finalized,
      awaitingLevel: outcome.awaitingLevel,
      awaitingLabel: outcome.awaitingLabel,
      ...(applied ? { applied } : {}),
    });
  });

  /**
   * Withdraws an approved or pending request.
   *
   * Roster rows written by the approval are removed, and the days recomputed. The
   * shifts that were there before are not restored: the roster does not keep a
   * history of what it replaced, so pretending otherwise would put people back on
   * shifts nobody re-checked.
   */
  app.post('/api/leave-requests/:id/cancel', { preHandler: requirePermission('schedule.leave', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(
      z.object({ note: z.union([z.literal(''), z.string().trim().max(500)]).optional() }),
      request.body,
    );
    return jsonSafe(await cancelLeave(request, id, body.note));
  });

  /** Per-type balance for one person in one year. */
  app.get('/api/leave-balance/:staffId', { preHandler: requirePermission('schedule.leave', 'view') }, async (request) => {
    const params = z.object({ staffId: z.coerce.number().int().positive() }).parse(request.params);
    const query = z
      .object({ year: z.coerce.number().int().min(2000).max(2100).default(new Date().getFullYear()) })
      .parse(request.query);

    const staff = await db().staff.findUnique({
      where: { id: params.staffId },
      // `hireDate` is read for the entitlement band, not for display.
      select: { id: true, employeeNo: true, fullName: true, hireDate: true },
    });
    if (!staff) throw notFound('Staf tidak dijumpai');

    const balances = await leaveBalances(staff, query.year);

    return jsonSafe({ staff, year: query.year, balances });
  });

  /** Staff picker for the request form, scoped to the leave permission. */
  app.get('/api/leave-requests/staff-search', { preHandler: requirePermission('schedule.leave', 'create') }, async (request) => {
    const query = z
      .object({ q: z.string().trim().max(128).default(''), limit: z.coerce.number().int().min(1).max(50).default(20) })
      .parse(request.query);

    const rows = await db().staff.findMany({
      where: {
        active: true,
        ...(query.q.length > 0
          ? {
              OR: [
                { fullName: { contains: query.q } },
                { employeeNo: { contains: query.q } },
              ],
            }
          : {}),
      },
      orderBy: { fullName: 'asc' },
      take: query.limit,
      select: {
        id: true,
        employeeNo: true,
        fullName: true,
        department: { select: { name: true } },
      },
    });

    return jsonSafe(rows);
  });

  /** Approving a request the caller filed themselves is a separate grant. */
  app.get('/api/leave-requests/:id', { preHandler: requirePermission('schedule.leave', 'view') }, async (request) => {
    if (!request.user) throw unauthorized();
    assertCan(request.user, 'schedule.leave', 'view');

    const id = idParam(request.params);
    const row = await db().leaveRequest.findUnique({
      where: { id },
      include: {
        leaveType: true,
        staff: {
          select: {
            id: true,
            employeeNo: true,
            fullName: true,
            department: { select: { name: true } },
          },
        },
      },
    });
    if (!row) throw notFound('Permohonan tidak dijumpai');

    // `getUTCFullYear`, not `getFullYear`: a date-only value is stored in UTC, so a
    // 1 January request would otherwise bucket into the previous year's balance.
    const balance = await leaveBalance(row.staffId, row.leaveTypeId, row.fromDate.getUTCFullYear());

    return jsonSafe({ ...row, days: leaveDaysCharged(row), balance });
  });
}

// ---------------------------------------------------------------------------

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return parsed.data.id;
}
