/**
 * Automatic shift detection: the groups, who is in them, what was detected and the correction.
 *
 * Groups and membership are part of the work-pattern screen's grant (`schedule.workPatterns`), like
 * the switch that turns detection on (in `shift-rules.ts`). What detection chose for each person and
 * the supervisor's correction belong to the roster's grant (`schedule.roster`), because the
 * correction is written as a roster entry, and a roster entry always outranks detection.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { recomputeRange } from '../attendance/engine.js';
import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { conflict, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { forgetShiftLeaveSettings, isLockedDay, todayInZone } from '../hr/shift-leave/settings.js';
import { addDateOnlyDays, dateOnlyFromKey, dateOnlyKey } from '../time.js';

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarikh mesti YYYY-MM-DD');

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

async function audit(
  request: FastifyRequest,
  entityType: string,
  entityId: string,
  action: 'create' | 'update' | 'delete',
  changes: Record<string, { before: unknown; after: unknown }>,
  reason: string | null = null,
): Promise<void> {
  const user = userOf(request);
  await db().auditLog.create({
    data: {
      accountId: user.accountId,
      actorLabel: user.fullName,
      action,
      entityType,
      entityId,
      changes: JSON.parse(JSON.stringify(changes)) as object,
      reason,
      ipAddress: request.ip ?? null,
    },
  });
}

const groupBody = z.object({
  name: z.string().trim().min(1, 'Nama diperlukan').max(120),
  toleranceMinutes: z.coerce.number().int().min(15).max(240).default(90),
  active: z.boolean().default(true),
  shiftIds: z.array(z.number().int().positive()).min(1, 'Pilih sekurang-kurangnya satu syif').max(12),
});

export async function shiftDetectRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------------------
  // Detection groups
  // -------------------------------------------------------------------------

  async function assertShifts(ids: number[]): Promise<void> {
    const found = await db().shift.count({ where: { id: { in: ids } } });
    if (found !== new Set(ids).size) throw notFound('Syif tidak dijumpai');
  }

  app.post(
    '/api/syif/kumpulan',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const body = parseBody(groupBody, request.body);
      await assertShifts(body.shiftIds);
      const clash = await db().shiftDetectGroup.findUnique({ where: { name: body.name } });
      if (clash) throw conflict(`Kumpulan "${body.name}" sudah ada.`);
      const row = await db().shiftDetectGroup.create({
        data: {
          name: body.name,
          toleranceMinutes: body.toleranceMinutes,
          active: body.active,
          shifts: { create: [...new Set(body.shiftIds)].map((shiftId) => ({ shiftId })) },
        },
      });
      forgetShiftLeaveSettings();
      await audit(request, 'ShiftDetectGroup', String(row.id), 'create', {
        name: { before: null, after: row.name },
        toleranceMinutes: { before: null, after: row.toleranceMinutes },
        shiftIds: { before: null, after: [...new Set(body.shiftIds)] },
      });
      await recordActivity({ request, action: 'shiftLeave.group.create', category: 'schedule', detail: `${row.name} · ±${String(row.toleranceMinutes)} minit` });
      return jsonSafe({ id: row.id });
    },
  );

  app.put(
    '/api/syif/kumpulan/:id',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(groupBody, request.body);
      const existing = await db().shiftDetectGroup.findUnique({ where: { id }, include: { shifts: true } });
      if (!existing) throw notFound('Kumpulan tidak dijumpai');
      await assertShifts(body.shiftIds);
      const clash = await db().shiftDetectGroup.findFirst({ where: { name: body.name, id: { not: id } } });
      if (clash) throw conflict(`Kumpulan "${body.name}" sudah ada.`);
      const shiftIds = [...new Set(body.shiftIds)];
      await db().shiftDetectGroup.update({
        where: { id },
        data: {
          name: body.name,
          toleranceMinutes: body.toleranceMinutes,
          active: body.active,
          shifts: { deleteMany: {}, create: shiftIds.map((shiftId) => ({ shiftId })) },
        },
      });
      const before = existing.shifts.map((row) => row.shiftId).sort((a, b) => a - b);
      const after = [...shiftIds].sort((a, b) => a - b);
      const changes: Record<string, { before: unknown; after: unknown }> = {};
      if (existing.name !== body.name) changes['name'] = { before: existing.name, after: body.name };
      if (existing.toleranceMinutes !== body.toleranceMinutes) changes['toleranceMinutes'] = { before: existing.toleranceMinutes, after: body.toleranceMinutes };
      if (existing.active !== body.active) changes['active'] = { before: existing.active, after: body.active };
      if (before.join(',') !== after.join(',')) changes['shiftIds'] = { before, after };
      if (Object.keys(changes).length > 0) {
        await audit(request, 'ShiftDetectGroup', String(id), 'update', changes);
        await recordActivity({ request, action: 'shiftLeave.group.update', category: 'schedule', detail: `${body.name}: ${Object.keys(changes).join(', ')}` });
      }
      return jsonSafe({ id });
    },
  );

  app.delete(
    '/api/syif/kumpulan/:id',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const existing = await db().shiftDetectGroup.findUnique({ where: { id }, include: { _count: { select: { members: true } } } });
      if (!existing) throw notFound('Kumpulan tidak dijumpai');
      if (existing._count.members > 0) {
        throw conflict(`${String(existing._count.members)} staf masih dalam kumpulan ini. Keluarkan mereka dahulu.`);
      }
      await db().shiftDetectGroup.delete({ where: { id } });
      await audit(request, 'ShiftDetectGroup', String(id), 'delete', { name: { before: existing.name, after: null } });
      await recordActivity({ request, action: 'shiftLeave.group.delete', category: 'schedule', level: 'warn', detail: existing.name });
      return { ok: true };
    },
  );

  app.get(
    '/api/syif/kumpulan/:id/ahli',
    { preHandler: requirePermission('schedule.workPatterns', 'view') },
    async (request) => {
      const id = idParam(request.params);
      const group = await db().shiftDetectGroup.findUnique({ where: { id }, include: { members: true } });
      if (!group) throw notFound('Kumpulan tidak dijumpai');
      const staff = await db().staff.findMany({
        where: { id: { in: group.members.map((row) => row.staffId) } },
        orderBy: { fullName: 'asc' },
        select: { id: true, employeeNo: true, fullName: true, active: true, department: { select: { name: true } } },
      });
      return jsonSafe({ group: { id: group.id, name: group.name }, members: staff });
    },
  );

  app.put(
    '/api/syif/kumpulan/:id/ahli',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(
        z.object({
          add: z.array(z.number().int().positive()).max(500).default([]),
          remove: z.array(z.number().int().positive()).max(500).default([]),
        }),
        request.body,
      );
      const group = await db().shiftDetectGroup.findUnique({ where: { id } });
      if (!group) throw notFound('Kumpulan tidak dijumpai');
      const add = [...new Set(body.add)];
      if (add.length > 0) {
        const found = await db().staff.findMany({ where: { id: { in: add } }, select: { id: true } });
        if (found.length !== add.length) throw notFound('Staf tidak dijumpai');
      }
      const moved = await db().shiftDetectMember.findMany({
        where: { staffId: { in: add }, groupId: { not: id } },
        select: { staffId: true, groupId: true },
      });
      await db().$transaction(async (tx) => {
        for (const staffId of add) {
          await tx.shiftDetectMember.upsert({ where: { staffId }, create: { staffId, groupId: id }, update: { groupId: id } });
        }
        if (body.remove.length > 0) {
          await tx.shiftDetectMember.deleteMany({ where: { groupId: id, staffId: { in: body.remove } } });
        }
      });
      for (const staffId of add) {
        const from = moved.find((row) => row.staffId === staffId)?.groupId ?? null;
        await audit(request, 'Staff', String(staffId), 'update', { shiftDetectGroup: { before: from, after: id } });
      }
      for (const staffId of body.remove) {
        await audit(request, 'Staff', String(staffId), 'update', { shiftDetectGroup: { before: id, after: null } });
      }
      await recordActivity({
        request,
        action: 'shiftLeave.group.members',
        category: 'schedule',
        detail: `${group.name}: +${String(add.length)} −${String(body.remove.length)}`,
      });
      return jsonSafe({ added: add.length, moved: moved.length, removed: body.remove.length });
    },
  );

  /** Staff picker for group membership, on the same grant. */
  app.get(
    '/api/syif/staf',
    { preHandler: requirePermission('schedule.workPatterns', 'view') },
    async (request) => {
      const query = z.object({ q: z.string().trim().max(128).default('') }).parse(request.query);
      const rows = await db().staff.findMany({
        where: {
          active: true,
          ...(query.q.length > 0 ? { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] } : {}),
        },
        orderBy: { fullName: 'asc' },
        take: 20,
        select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
      });
      return jsonSafe(rows);
    },
  );

  // -------------------------------------------------------------------------
  // What detection chose, and correcting it
  // -------------------------------------------------------------------------

  app.get(
    '/api/syif/kesan',
    { preHandler: requirePermission('schedule.roster', 'view') },
    async (request) => {
      const query = z
        .object({
          from: DAY.optional(),
          to: DAY.optional(),
          departmentId: z.coerce.number().int().positive().optional(),
          reason: z.enum(['nearest', 'outOfTolerance']).optional(),
        })
        .parse(request.query);
      const today = todayInZone();
      const to = query.to ? dateOnlyFromKey(query.to) : today;
      const from = query.from ? dateOnlyFromKey(query.from) : addDateOnlyDays(to, -13);
      if (to < from) throw conflict('Tarikh tamat sebelum tarikh mula');
      if (Math.round((to.getTime() - from.getTime()) / 86_400_000) > 62) throw conflict('Julat paling panjang 62 hari.');

      const staffFilter =
        query.departmentId === undefined
          ? undefined
          : (await db().staff.findMany({ where: { departmentId: query.departmentId }, select: { id: true } })).map((row) => row.id);
      const rows = await db().shiftDetection.findMany({
        where: {
          workDate: { gte: from, lte: to },
          ...(query.reason ? { reason: query.reason } : {}),
          ...(staffFilter ? { staffId: { in: staffFilter } } : {}),
        },
        orderBy: [{ workDate: 'desc' }, { staffId: 'asc' }],
        take: 500,
      });
      const [staff, shifts] = await Promise.all([
        db().staff.findMany({
          where: { id: { in: [...new Set(rows.map((row) => row.staffId))] } },
          select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
        }),
        db().shift.findMany({ select: { id: true, code: true, name: true } }),
      ]);
      const staffById = new Map(staff.map((row) => [row.id, row]));
      const shiftById = new Map(shifts.map((row) => [row.id, row]));
      return jsonSafe({
        from: dateOnlyKey(from),
        to: dateOnlyKey(to),
        rows: rows.map((row) => ({
          ...row,
          workDate: dateOnlyKey(row.workDate),
          staff: staffById.get(row.staffId) ?? null,
          shift: row.shiftId === null ? null : (shiftById.get(row.shiftId) ?? null),
          overrideShift: row.overrideShiftId === null ? null : (shiftById.get(row.overrideShiftId) ?? null),
        })),
        shifts: shifts,
        mayCorrect: can(userOf(request), 'schedule.roster', 'edit'),
      });
    },
  );

  /**
   * A supervisor's correction: the day is given the shift they name, as a roster entry. A roster
   * entry outranks detection, so the engine measures the day against it from here on.
   */
  app.post(
    '/api/syif/kesan/:id/tukar',
    { preHandler: requirePermission('schedule.roster', 'edit') },
    async (request) => {
      const user = userOf(request);
      const id = idParam(request.params);
      const body = parseBody(
        z.object({
          shiftId: z.number().int().positive(),
          note: z.string().trim().min(3, 'Sebab diperlukan').max(255),
        }),
        request.body,
      );
      const detection = await db().shiftDetection.findUnique({ where: { id } });
      if (!detection) throw notFound('Rekod pengesanan tidak dijumpai');
      const shift = await db().shift.findUnique({ where: { id: body.shiftId }, select: { id: true, code: true, active: true } });
      if (!shift) throw notFound('Syif tidak dijumpai');
      if (!shift.active) throw conflict('Syif ini tidak aktif.');
      if (await isLockedDay(detection.workDate)) {
        throw conflict('Tarikh ini dalam tempoh gaji yang sudah diluluskan. Ia tidak boleh diubah lagi.', 'payroll_locked');
      }
      const roster = await db().rosterEntry.findUnique({
        where: { staffId_workDate: { staffId: detection.staffId, workDate: detection.workDate } },
      });
      if (roster) {
        throw conflict('Hari ini sudah ada dalam jadual bertugas. Ubahnya di Kalendar Jadual.');
      }

      await db().rosterEntry.create({
        data: {
          staffId: detection.staffId,
          workDate: detection.workDate,
          shiftId: shift.id,
          entryType: 'work',
          notes: `Syif dikesan ditukar: ${body.note}`.slice(0, 255),
        },
      });
      await db().shiftDetection.update({
        where: { id },
        data: {
          overrideShiftId: shift.id,
          overriddenBy: user.accountId,
          overriddenByLabel: user.fullName,
          overriddenAt: new Date(),
          overrideNote: body.note,
        },
      });
      await recomputeRange(detection.workDate, addDateOnlyDays(detection.workDate, 1), [detection.staffId]);
      await audit(
        request,
        'ShiftDetection',
        String(id),
        'update',
        { shiftId: { before: detection.shiftId, after: shift.id } },
        body.note,
      );
      await recordActivity({
        request,
        action: 'shiftLeave.detect.override',
        category: 'schedule',
        level: 'warn',
        detail: `Staf #${String(detection.staffId)} ${dateOnlyKey(detection.workDate)}: syif #${String(detection.shiftId ?? '-')} → ${shift.code} · ${body.note}`,
      });
      return jsonSafe({ id, shiftId: shift.id });
    },
  );
}
