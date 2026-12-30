/**
 * The monthly leave calendar, and the staff view of their own department's calendar.
 *
 * ## Who sees what
 *
 * The leave screen's grant (`schedule.leave`, any action that includes `view`) sees everybody's
 * leave with its type, which is what deciding leave needs. Staff, through Saya, see only their own
 * department, only approved leave, and only the word "Cuti": no type, no reason, nothing pending.
 * That view is off until the leave settings switch it on.
 */
import type { Prisma } from '@prisma/client';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAuth, requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { clashSummary, dayKeys, leaveDays } from '../hr/shift-leave/calendar.js';
import { parseCount, saveShiftLeaveSettings, shiftLeaveSettings } from '../hr/shift-leave/settings.js';
import { dateOnlyKey } from '../time.js';

const SCREEN = 'schedule.leave';
const MONTH = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Bulan mesti YYYY-MM');

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

function monthRange(month: string): { from: Date; to: Date } {
  const [year, mon] = month.split('-').map(Number) as [number, number];
  return { from: new Date(Date.UTC(year, mon - 1, 1)), to: new Date(Date.UTC(year, mon, 0)) };
}

function thisMonth(): string {
  return dateOnlyKey(new Date()).slice(0, 7);
}

async function calendarSettings() {
  const settings = await shiftLeaveSettings();
  return {
    clashWarnCount: parseCount(settings.clashWarnCount, 3, 99),
    clashIncludePending: settings.clashIncludePending === '1',
    staffCalendarEnabled: settings.staffCalendarEnabled === '1',
  };
}

export async function leaveCalendarRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/cuti/kalendar', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const query = z
      .object({
        month: MONTH.default(thisMonth()),
        departmentId: z.coerce.number().int().positive().optional(),
        locationId: z.coerce.number().int().positive().optional(),
        pending: z.enum(['0', '1']).default('1'),
      })
      .parse(request.query);
    const { from, to } = monthRange(query.month);
    const staffWhere: Prisma.StaffWhereInput = {
      active: true,
      ...(query.departmentId === undefined ? {} : { departmentId: query.departmentId }),
      ...(query.locationId === undefined ? {} : { locationId: query.locationId }),
    };
    const rows = await leaveDays({ from, to, staffWhere, includePending: query.pending === '1' });
    const [staff, types] = await Promise.all([
      db().staff.findMany({
        where: { id: { in: [...new Set(rows.map((row) => row.staffId))] } },
        orderBy: { fullName: 'asc' },
        select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
      }),
      db().leaveType.findMany({ select: { id: true, code: true, name: true, colour: true }, orderBy: { code: 'asc' } }),
    ]);
    const days = dayKeys(from, to);
    return jsonSafe({
      month: query.month,
      days,
      settings: await calendarSettings(),
      mayConfigure: can(user, SCREEN, 'configure'),
      staff,
      types,
      entries: rows.map((row) => ({ staffId: row.staffId, day: row.day, status: row.status, half: row.half, leaveTypeId: row.leaveTypeId })),
      perDay: clashSummary(days, rows, 0).perDay,
    });
  });

  app.put('/api/cuti/kalendar/tetapan', { preHandler: requirePermission(SCREEN, 'configure') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(
      z.object({
        clashWarnCount: z.number().int().min(0).max(99),
        clashIncludePending: z.boolean(),
        staffCalendarEnabled: z.boolean(),
      }),
      request.body,
    );
    const before = await calendarSettings();
    await saveShiftLeaveSettings(
      {
        clashWarnCount: String(body.clashWarnCount),
        clashIncludePending: body.clashIncludePending ? '1' : '0',
        staffCalendarEnabled: body.staffCalendarEnabled ? '1' : '0',
      },
      user.accountId,
    );
    const changes: Record<string, { before: unknown; after: unknown }> = {};
    for (const key of Object.keys(body) as Array<keyof typeof body>) {
      if (before[key] !== body[key]) changes[key] = { before: before[key], after: body[key] };
    }
    if (Object.keys(changes).length > 0) {
      await db().auditLog.create({
        data: {
          accountId: user.accountId,
          actorLabel: user.fullName,
          action: 'update',
          entityType: 'ShiftLeaveSetting',
          entityId: 'leaveCalendar',
          changes: JSON.parse(JSON.stringify(changes)) as object,
          ipAddress: request.ip ?? null,
        },
      });
      await recordActivity({
        request,
        action: 'shiftLeave.calendar.settings',
        category: 'schedule',
        detail: Object.keys(changes).join(', '),
      });
    }
    return jsonSafe(await calendarSettings());
  });

  /**
   * The staff view: own department, approved leave, "Cuti" only.
   *
   * Answers `enabled: false` and nothing else while the setting is off, so the page can stay quiet
   * rather than show an error.
   */
  app.get('/api/saya/cuti-kalendar', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const settings = await calendarSettings();
    if (!settings.staffCalendarEnabled) return { enabled: false };
    const query = z.object({ month: MONTH.default(thisMonth()) }).parse(request.query);
    const me = await db().staff.findUnique({
      where: { id: user.staffId },
      select: { id: true, departmentId: true, department: { select: { name: true } } },
    });
    if (!me) throw notFound('Staf tidak dijumpai');
    const { from, to } = monthRange(query.month);
    const staffWhere: Prisma.StaffWhereInput =
      me.departmentId === null ? { id: me.id } : { active: true, departmentId: me.departmentId };
    const rows = await leaveDays({ from, to, staffWhere, includePending: false });
    const staff = await db().staff.findMany({
      where: { id: { in: [...new Set(rows.map((row) => row.staffId))] } },
      orderBy: { fullName: 'asc' },
      select: { id: true, fullName: true },
    });
    return jsonSafe({
      enabled: true,
      month: query.month,
      department: me.department?.name ?? null,
      days: dayKeys(from, to),
      staff,
      entries: rows.map((row) => ({ staffId: row.staffId, day: row.day, half: row.half })),
    });
  });
}
