import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import {
  applyApprovalAction,
  assertNotOwnRequest,
  checkApproverTurn,
  deleteTrail,
  getChain,
  getTrail,
  moduleSettings,
  selfOnlyRungs,
  shouldNotifyApplicant,
} from '../hr/approval.js';
import {
  OVERTIME_DAY_TYPES,
  formatMinutes,
  overtimeAmount,
  rateShortfall,
  toSen,
  type OvertimeDayType,
} from '../hr/overtime.js';
import {
  cancelOvertime,
  overtimeSubmitBody,
  quoteOvertime,
  serialiseOvertimeRequest,
  submitOvertime,
} from '../hr/requests/overtime.js';
import { conflict, forbidden, forUpdate, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { notify } from '../notify/dispatch.js';
import { registerStaffSearch } from '../staff/search.js';
import { asDateOnly, dateOnlyKey } from '../time.js';

/**
 * Overtime claims.
 *
 * The figure that matters is derived, not typed. `overtimeMinutes` on the attendance
 * record was computed from the raw log, and a claim is checked against it — so the
 * question an approver answers is "was this authorised", not "did this happen".
 *
 * The amount is written at approval and not at submission, because the approver is who
 * picks the rate. A pending claim owes nobody money, so a rejection has nothing to
 * unpick.
 */
export async function overtimeRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Rates
  // -------------------------------------------------------------------------

  app.get(
    '/api/overtime-rates',
    { preHandler: requirePermission('hr.overtime', 'view') },
    async () => {
      const rows = await db().overtimeRate.findMany({
        orderBy: [{ active: 'desc' }, { dayType: 'asc' }, { isDefault: 'desc' }, { code: 'asc' }],
        include: { _count: { select: { requests: true } } },
      });

      return jsonSafe(
        rows.map(({ _count, multiplier, ...row }) => ({
          ...row,
          multiplier: Number(multiplier),
          requestCount: _count.requests,
          /*
           * Reported, not blocked. A rate below the floor is usually a typo, but an
           * organisation with a genuine reason to hold one should not be unable to
           * record what it actually pays — and a screen that says nothing is how the
           * shortfall reaches a payslip.
           */
          shortfall: rateShortfall(row.dayType as OvertimeDayType, Number(multiplier)),
        })),
      );
    },
  );

  const rateSchema = z.object({
    code: z.string().trim().min(1).max(16),
    name: z.string().trim().min(1).max(120),
    description: z.union([z.literal(''), z.string().trim().max(255)]).optional(),
    dayType: z.enum(OVERTIME_DAY_TYPES),
    // The column is DECIMAL(4,2), and a multiplier above 10 is a typo, not a policy.
    multiplier: z.coerce.number().gt(0).max(10),
    isDefault: z.boolean(),
    active: z.boolean().optional(),
  });

  app.post(
    '/api/overtime-rates',
    { preHandler: requirePermission('hr.overtime', 'configure') },
    async (request) => {
      const body = parseBody(rateSchema, request.body);
      const code = body.code.toUpperCase();

      const clash = await db().overtimeRate.findUnique({ where: { code } });
      if (clash) throw conflict(`Kod kadar "${code}" sudah ada`);

      // A fallback rate that cannot be used is not a fallback.
      if (body.isDefault && body.active === false) {
        throw conflict('Kadar tidak aktif tidak boleh menjadi kadar lalai');
      }

      const row = await db().$transaction(async (tx) => {
        if (body.isDefault) {
          await tx.overtimeRate.updateMany({
            where: { dayType: body.dayType, isDefault: true },
            data: { isDefault: false },
          });
        }
        return tx.overtimeRate.create({
          data: {
            code,
            name: body.name,
            description: body.description ? body.description : null,
            dayType: body.dayType,
            multiplier: toSen(body.multiplier),
            isDefault: body.isDefault,
            active: body.active ?? true,
          },
        });
      });

      await recordActivity({
        request,
        action: 'overtime.rate.created',
        category: 'settings',
        level: 'info',
        detail: `Kadar lebih masa ${code} (${body.multiplier}×) ditambah`,
      });

      return jsonSafe({ ...row, multiplier: Number(row.multiplier) });
    },
  );

  app.patch(
    '/api/overtime-rates/:id',
    { preHandler: requirePermission('hr.overtime', 'configure') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(forUpdate(rateSchema), request.body);

      const existing = await db().overtimeRate.findUnique({ where: { id } });
      if (!existing) throw notFound('Kadar tidak dijumpai');

      const dayType = body.dayType ?? (existing.dayType as OvertimeDayType);
      const isDefault = body.isDefault ?? existing.isDefault;
      const active = body.active ?? existing.active;
      if (isDefault && !active) {
        throw conflict('Kadar tidak aktif tidak boleh menjadi kadar lalai');
      }

      const row = await db().$transaction(async (tx) => {
        if (isDefault) {
          await tx.overtimeRate.updateMany({
            where: { dayType, isDefault: true, id: { not: id } },
            data: { isDefault: false },
          });
        }
        return tx.overtimeRate.update({
          where: { id },
          data: {
            ...(body.code === undefined ? {} : { code: body.code.toUpperCase() }),
            ...(body.name === undefined ? {} : { name: body.name }),
            ...(body.description === undefined
              ? {}
              : { description: body.description ? body.description : null }),
            ...(body.dayType === undefined ? {} : { dayType: body.dayType }),
            ...(body.multiplier === undefined ? {} : { multiplier: toSen(body.multiplier) }),
            isDefault,
            active,
          },
        });
      });

      await recordActivity({
        request,
        action: 'overtime.rate.updated',
        category: 'settings',
        level: 'info',
        detail: `Kadar lebih masa ${row.code} dikemas kini`,
      });

      return jsonSafe({ ...row, multiplier: Number(row.multiplier) });
    },
  );

  app.delete(
    '/api/overtime-rates/:id',
    { preHandler: requirePermission('hr.overtime', 'configure') },
    async (request) => {
      const id = idParam(request.params);

      const used = await db().overtimeRequest.count({ where: { overtimeRateId: id } });
      // A decided claim still has to be able to name the rate it was paid at.
      if (used > 0) {
        throw conflict(
          `${used} permohonan masih merujuk kadar ini. Nyahaktifkan kadar itu sebagai ganti.`,
        );
      }

      await db().overtimeRate.delete({ where: { id } });
      await recordActivity({
        request,
        action: 'overtime.rate.deleted',
        category: 'settings',
        level: 'warn',
        detail: `Kadar lebih masa #${id} dibuang`,
      });

      return { ok: true };
    },
  );

  // -------------------------------------------------------------------------
  // Claims
  // -------------------------------------------------------------------------

  // Staff picker for the overtime form, gated on filing overtime. See `staff/search.ts`.
  registerStaffSearch(app, '/api/overtime-requests/staff-search', 'hr.overtime');

  app.get(
    '/api/overtime-requests',
    { preHandler: requirePermission('hr.overtime', 'view') },
    async (request) => {
      const query = z
        .object({
          staffId: z.coerce.number().int().positive().optional(),
          status: z.enum(['pending', 'approved', 'rejected', 'cancelled']).optional(),
          from: z.coerce.date().optional(),
          to: z.coerce.date().optional(),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(200).default(25),
        })
        .parse(request.query);

      const where = {
        ...(query.staffId === undefined ? {} : { staffId: query.staffId }),
        ...(query.status === undefined ? {} : { status: query.status }),
        ...(query.from === undefined && query.to === undefined
          ? {}
          : {
              workDate: {
                ...(query.from === undefined ? {} : { gte: asDateOnly(query.from) }),
                ...(query.to === undefined ? {} : { lte: asDateOnly(query.to) }),
              },
            }),
      };

      const [rows, total] = await Promise.all([
        db().overtimeRequest.findMany({
          where,
          orderBy: [{ workDate: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          include: {
            staff: {
              select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
            },
            rate: { select: { code: true, name: true, multiplier: true } },
          },
        }),
        db().overtimeRequest.count({ where }),
      ]);

      /*
       * Counts ignore the status filter on purpose. Computed inside it, choosing one chip
       * would zero the others and the remaining rows would look as if they had vanished.
       */
      const grouped = await db().overtimeRequest.groupBy({
        by: ['status'],
        where: { ...where, status: undefined },
        _count: { _all: true },
      });

      /*
       * Everything waiting, whatever its date — for the heading, which says how long the queue is.
       * The chip counts above stay inside the date window because they label the table under them;
       * the heading does not, and a claim filed three months back is still waiting.
       */
      const pendingTotal = await db().overtimeRequest.count({
        where: {
          status: 'pending',
          ...(query.staffId === undefined ? {} : { staffId: query.staffId }),
        },
      });

      /*
       * Rungs only the applicant could sign, per pending row: `assertNotOwnRequest` refuses them,
       * so the screen warns rather than letting the request sit there unexplained.
       */
      const blocked = await selfOnlyRungs('overtime');
      return jsonSafe({
        rows: rows.map((row) => ({
          ...serialiseOvertimeRequest(row),
          selfOnlyLevels: row.status === 'pending' ? blocked(row.staffId, row.currentLevel) : [],
        })),
        total,
        counts: Object.fromEntries(grouped.map((row) => [row.status, row._count._all])),
        pendingTotal,
        /*
         * Sent once for the page rather than per row: it is a property of the module's
         * configuration, not of any one request, and the list needs it to turn a bare
         * `currentLevel` into "rung 2 of 3".
         */
        chainLength: (await getChain('overtime')).length,
        generatedAt: new Date().toISOString(),
      });
    },
  );

  /**
   * What this day was, and what it would pay — before anybody files anything.
   *
   * The form needs it to show the measured hours it is allowed to claim against. Without
   * it, somebody types a figure, submits, and is told it exceeds a number they were never
   * shown.
   */
  app.get(
    '/api/overtime-requests/quote',
    { preHandler: requirePermission('hr.overtime', 'view') },
    async (request) => {
      const query = z
        .object({ staffId: z.coerce.number().int().positive(), workDate: z.coerce.date() })
        .parse(request.query);
      return jsonSafe(await quoteOvertime(query.staffId, query.workDate));
    },
  );

  /** Filed by the back office for any person. The rules are `submitOvertime`'s. */
  app.post(
    '/api/overtime-requests',
    { preHandler: requirePermission('hr.overtime', 'create') },
    async (request) => {
      const body = parseBody(
        overtimeSubmitBody.extend({ staffId: z.number().int().positive() }),
        request.body,
      );
      return jsonSafe(await submitOvertime(request, body.staffId, body));
    },
  );

  /**
   * Approving decides how much is owed, because approving is when the rate is chosen.
   *
   * That is what makes this different from a leave decision: the amount is computed and
   * written here, from the rate picked now and the hourly rate frozen at submission.
   */
  app.post(
    '/api/overtime-requests/:id/decide',
    { preHandler: requirePermission('hr.overtime', 'approve') },
    async (request) => {
      if (!request.user) throw unauthorized();

      const id = idParam(request.params);
      const body = parseBody(
        z.object({
          decision: z.enum(['approved', 'rejected']),
          overtimeRateId: z.number().int().positive().optional(),
          note: z.union([z.literal(''), z.string().trim().max(500)]).optional(),
        }),
        request.body,
      );

      const existing = await db().overtimeRequest.findUnique({
        where: { id },
        // `phone`, `email` and `employeeNo` are read for the notification, not the decision.
        include: {
          staff: { select: { fullName: true, phone: true, email: true, employeeNo: true } },
        },
      });
      if (!existing) throw notFound('Permohonan tidak dijumpai');
      assertNotOwnRequest(existing.staffId, request.user);
      if (existing.status !== 'pending') {
        throw conflict(`Permohonan ini sudah ${existing.status}. Ia tidak boleh diputuskan lagi.`);
      }

      if (body.decision === 'rejected' && (body.note ?? '').trim().length < 3) {
        throw conflict('Penolakan memerlukan sebab bertulis.');
      }

      /*
       * The chain decides whether this signature settles anything.
       *
       * Checked before the rate is validated, so somebody signing out of turn is told that
       * rather than being walked through picking a rate they were never going to apply.
       */
      const outOfTurn = await checkApproverTurn({
        module: 'overtime',
        currentLevel: existing.currentLevel,
        accountId: request.user.accountId,
        roleId: request.user.roleId,
        mayOverride: can(request.user, 'hr.overtime', 'configure'),
      });
      if (outOfTurn !== null) throw forbidden(outOfTurn);

      let amount = 0;
      let multiplier: number | null = null;
      let warning: string | null = null;

      if (body.decision === 'approved') {
        if (body.overtimeRateId === undefined) {
          throw conflict('Pilih kadar lebih masa sebelum meluluskan. Jumlah bergantung padanya.');
        }

        const rate = await db().overtimeRate.findUnique({ where: { id: body.overtimeRateId } });
        if (!rate) throw notFound('Kadar lebih masa tidak dijumpai');
        if (!rate.active) throw conflict(`${rate.name} tidak aktif. Pilih kadar yang aktif.`);

        multiplier = Number(rate.multiplier);
        amount = overtimeAmount(
          Number(existing.hourlyRate),
          multiplier,
          existing.requestedMinutes,
        );
        if (!Number.isFinite(amount)) {
          throw conflict('Jumlah tidak dapat dikira. Semak kadar sejam dan minit pada permohonan.');
        }

        /*
         * Two things the approver is the last person who can catch: a rate for the wrong
         * kind of day, and a rate below the statutory floor. Both are reported and
         * neither blocks — the decision is theirs, but it should not be uninformed.
         */
        if (rate.dayType !== existing.dayType) {
          warning =
            `Kadar dipilih untuk hari jenis "${rate.dayType}", ` +
            `tetapi tarikh itu jenis "${existing.dayType}".`;
        }
        const shortfall = rateShortfall(rate.dayType as OvertimeDayType, multiplier);
        if (shortfall) {
          const note =
            `Kadar ${shortfall.actual}× di bawah minimum ${shortfall.floor}× ` +
            'yang Akta Kerja 1955 tetapkan untuk hari jenis itu.';
          warning = warning === null ? note : `${warning} ${note}`;
        }
      }

      /*
       * Records the signature and says where it leaves the request. The rung it wrote to the
       * trail is the rung stored below — two records of one decision must not disagree.
       */
      const outcome = await applyApprovalAction({
        module: 'overtime',
        applicationId: id,
        action: body.decision === 'approved' ? 'approve' : 'reject',
        actor: { accountId: request.user.accountId, label: request.user.fullName },
        remarks: body.note ?? null,
        currentLevel: existing.currentLevel,
      });

      await db().overtimeRequest.update({
        where: { id },
        data: {
          status: outcome.status,
          currentLevel: outcome.level,
          /*
           * The rate is recorded on the way through, but the amount only once the answer is
           * final: a request sitting at rung 2 of 3 owes nobody money yet, and a rejection
           * at rung 3 would have to unpick it.
           */
          ...(body.decision === 'approved'
            ? {
                overtimeRateId: body.overtimeRateId ?? null,
                amount: outcome.finalized ? amount : 0,
              }
            : {}),
          decidedBy: request.user.accountId,
          decidedAt: new Date(),
          decisionNote: body.note && body.note.length > 0 ? body.note : null,
        },
      });

      await db().auditLog.create({
        data: {
          accountId: request.user.accountId,
          actorLabel: request.user.fullName,
          action: 'update',
          entityType: 'OvertimeRequest',
          entityId: String(id),
          changes: JSON.parse(
            JSON.stringify({
              status: { before: 'pending', after: outcome.status },
              level: { before: existing.currentLevel, after: outcome.level },
              ...(outcome.finalized && body.decision === 'approved'
                ? { amount: { before: 0, after: amount }, multiplier }
                : {}),
            }),
          ) as object,
          reason: body.note ?? null,
        },
      });

      /*
       * Overtime had no notification at all before this. Added alongside the email plumbing
       * rather than after it, because a decision nobody is told about is a decision the
       * applicant discovers on payday.
       */
      const settings = await moduleSettings('overtime');
      if (shouldNotifyApplicant(settings, outcome)) {
        notify({
          trigger: outcome.status === 'approved' ? 'overtime.approved' : 'overtime.rejected',
          mobile: existing.staff.phone,
          recipientStaffId: existing.staffId,
          summary: outcome.finalized
            ? outcome.status === 'approved'
              ? `Lebih masa ${existing.requestNo} DILULUSKAN — RM ${amount.toFixed(2)}.`
              : `Lebih masa ${existing.requestNo} DITOLAK. Sebab: ${body.note ?? '-'}`
            : `Lebih masa ${existing.requestNo} diluluskan pada aras ${outcome.level} ` +
              `daripada ${outcome.totalLevels}. Masih menunggu kelulusan penuh.`,
          lines: [
            `Staf: ${existing.staff.fullName}`,
            `Tarikh kerja: ${dateOnlyKey(existing.workDate)}`,
            `Jam: ${formatMinutes(existing.requestedMinutes)}`,
            ...(body.note ? [`Nota: ${body.note}`] : []),
          ],
          email: {
            module: 'overtime',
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
              requestNo: existing.requestNo,
              status: outcome.status,
              decidedBy: request.user.fullName,
              note: body.note ?? null,
              level: outcome.level,
              totalLevels: outcome.totalLevels,
              awaitingLevel: outcome.awaitingLevel,
              awaitingApprover: outcome.awaitingLabel,
              workDate: dateOnlyKey(existing.workDate),
              hours: formatMinutes(existing.requestedMinutes),
              measuredHours: formatMinutes(existing.measuredMinutes),
              multiplier: multiplier === null ? null : `${multiplier}×`,
              // Zero while the chain is climbing, so the template never states money owed
              // on a request two more people have yet to see.
              amount: outcome.finalized ? `RM ${amount.toFixed(2)}` : null,
              dayType: existing.dayType,
            },
          },
        });
      }

      await recordActivity({
        request,
        action: `overtime.${outcome.status}`,
        category: 'schedule',
        level: outcome.status === 'approved' ? 'info' : 'warn',
        detail:
          `${existing.requestNo}: ${existing.staff.fullName}, aras ${outcome.level}` +
          (outcome.totalLevels > 0 ? ` daripada ${outcome.totalLevels}` : '') +
          (outcome.finalized && body.decision === 'approved'
            ? `, ${multiplier ?? 0}×, RM ${amount.toFixed(2)}`
            : ''),
      });

      return jsonSafe({
        ok: true,
        status: outcome.status,
        level: outcome.level,
        totalLevels: outcome.totalLevels,
        finalized: outcome.finalized,
        awaitingLevel: outcome.awaitingLevel,
        awaitingLabel: outcome.awaitingLabel,
        /** Zero until the chain finishes, so a part-way request never reports money owed. */
        amount: outcome.finalized ? amount : 0,
        multiplier,
        warning,
        /*
         * Approved is not paid. Nothing in this system pays yet, and a screen that read
         * "approved" as settled would leave somebody waiting on money that was never
         * scheduled.
         */
        paid: false,
      });
    },
  );

  /** Withdrawing a claim that has not been decided. Unlike the reference, this is wired. */
  app.post(
    '/api/overtime-requests/:id/cancel',
    { preHandler: requirePermission('hr.overtime', 'edit') },
    async (request) => cancelOvertime(request, idParam(request.params)),
  );

  app.get(
    '/api/overtime-requests/:id',
    { preHandler: requirePermission('hr.overtime', 'view') },
    async (request) => {
      const id = idParam(request.params);
      const row = await db().overtimeRequest.findUnique({
        where: { id },
        include: {
          staff: {
            select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
          },
          rate: { select: { code: true, name: true, multiplier: true } },
        },
      });
      if (!row) throw notFound('Permohonan tidak dijumpai');

      /*
       * The trail rides along with the record.
       *
       * A request at rung 2 of 3 looks identical to one nobody has touched unless the screen
       * can say who has already signed and who is next.
       */
      return jsonSafe({ ...serialiseOvertimeRequest(row), trail: await getTrail('overtime', id) });
    },
  );
}

/**
 * Exported for whatever deletes an overtime request.
 *
 * Nothing does yet — there is no delete endpoint. Re-exported here rather than left as a
 * loose end so the next person to add one finds the call they have to make: the trail has no
 * foreign key and will otherwise outlive the request and attach to the next id.
 */
export { deleteTrail as deleteOvertimeTrail };

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return parsed.data.id;
}
