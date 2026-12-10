import { PunchSource } from '@attendance/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { badRequest, clientIp, conflict, notFound, parseBody, unauthorized } from '../http.js';
import {
  addDateOnlyDays,
  asDateOnly,
  dateOnlyFromKey,
  dateOnlyKey,
  timeOnDateOnly,
  zonedDateOnly,
} from '../time.js';

import { recomputeRange } from './engine.js';

/**
 * Correcting an attendance record by hand.
 *
 * A record is never edited. It is computed from punches, so a correction is a change to the
 * punches the engine reads, followed by the same computation everyone else's record went
 * through:
 *
 *  - a scan that never happened on the terminal (it was down, the person forgot) is added as a
 *    punch whose source is `manual`;
 *  - a scan that should not count (somebody else's card, a test) is excluded.
 *
 * Nothing is deleted and the raw device log is not touched: an excluded punch stays in the
 * table, marked, and can be put back. Every change needs a reason and is written to the audit
 * log with who made it, because these are the rows somebody's pay is argued from.
 *
 * An excluded punch is `suppressed` with a `note`. The dedup window also sets `suppressed`,
 * but never writes a note, which is how the two are told apart without a schema change.
 */

const DAY_KEY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarikh mesti dalam bentuk YYYY-MM-DD');
const REASON = z.string().trim().min(3, 'Sebab diperlukan').max(255);

/** Payroll states after which the attendance behind a payslip must stop moving. */
const LOCKED_PAYROLL = ['approved', 'paid', 'closed'];

export async function correctionRoutes(app: FastifyInstance): Promise<void> {
  const timeZone = loadEnv().ORG_TIMEZONE;

  /** Everything the engine could read for one person's day, including what is excluded. */
  app.get(
    '/api/attendance/day',
    { preHandler: requirePermission('attendance.records', 'view') },
    async (request) => {
      const query = z
        .object({ staffId: z.coerce.number().int().positive(), date: DAY_KEY })
        .parse(request.query);
      return jsonSafe(await readDay(query.staffId, dateOnlyFromKey(query.date), timeZone));
    },
  );

  /** Adds a scan the terminal never recorded. */
  app.post(
    '/api/attendance/day/punches',
    { preHandler: requirePermission('attendance.records', 'edit') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const body = parseBody(
        z.object({
          staffId: z.number().int().positive(),
          /** The work date the correction is for — the record being fixed. */
          date: DAY_KEY,
          /**
           * The calendar date the scan happened on. Usually the work date; the day after for
           * the end of a night shift.
           */
          punchDate: DAY_KEY,
          time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Masa mesti dalam bentuk HH:mm'),
          reason: REASON,
        }),
        request.body,
      );

      const day = dateOnlyFromKey(body.date);
      const punchDay = dateOnlyFromKey(body.punchDate);
      const gap = Math.round((punchDay.getTime() - day.getTime()) / 86_400_000);
      if (gap < 0 || gap > 1) {
        throw badRequest('Imbasan mesti pada hari kerja itu atau hari berikutnya', 'punch_day');
      }

      const staff = await db().staff.findUnique({
        where: { id: body.staffId },
        select: { id: true, fullName: true },
      });
      if (!staff) throw notFound('Staf tidak dijumpai');

      const punchAt = timeOnDateOnly(punchDay, body.time, timeZone);
      // Attendance that has not happened yet cannot be corrected into existence.
      if (punchAt.getTime() > Date.now()) {
        throw badRequest('Masa imbasan tidak boleh pada masa hadapan', 'punch_future');
      }
      await refuseIfLocked(day);

      const clash = await db().punch.findFirst({
        where: { staffId: staff.id, punchAt, suppressed: false },
        select: { id: true },
      });
      if (clash) throw conflict('Sudah ada imbasan pada masa itu', 'punch_exists');

      const punch = await db().punch.create({
        data: {
          staffId: staff.id,
          punchAt,
          source: PunchSource.manual,
          method: 'unknown',
          note: body.reason,
        },
      });

      await db().auditLog.create({
        data: {
          accountId: request.user.accountId,
          actorLabel: request.user.fullName,
          action: 'create',
          entityType: 'Punch',
          entityId: String(punch.id),
          changes: {
            staffId: { before: null, after: staff.id },
            punchAt: { before: null, after: punchAt.toISOString() },
            workDate: { before: null, after: body.date },
          },
          reason: body.reason,
          ipAddress: clientIp(request) ?? null,
        },
      });

      await recomputeAround(staff.id, day);
      return jsonSafe(await readDay(staff.id, day, timeZone));
    },
  );

  /** Takes a punch out of the calculation, or puts an excluded one back. */
  app.post(
    '/api/attendance/punches/:id/exclusion',
    { preHandler: requirePermission('attendance.records', 'edit') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const { id } = z.object({ id: z.coerce.number().int().positive() }).parse(request.params);
      const body = parseBody(
        z.object({ excluded: z.boolean(), date: DAY_KEY, reason: REASON }),
        request.body,
      );

      const punch = await db().punch.findUnique({ where: { id } });
      if (!punch) throw notFound('Imbasan tidak dijumpai');

      const isExcluded =
        punch.suppressed && (punch.source === PunchSource.manual || punch.note !== null);
      // A scan the dedup window dropped is not an exclusion and is not ours to bring back:
      // it is the same scan as the one beside it.
      if (punch.suppressed && !isExcluded) {
        throw conflict('Imbasan ini ialah ulangan yang digugurkan secara automatik', 'punch_duplicate');
      }
      if (body.excluded === isExcluded) {
        throw conflict(
          body.excluded ? 'Imbasan ini sudah dikecualikan' : 'Imbasan ini tidak dikecualikan',
          'punch_state',
        );
      }

      const day = dateOnlyFromKey(body.date);
      await refuseIfLocked(day);

      await db().punch.update({
        where: { id },
        data: {
          suppressed: body.excluded,
          // A manual punch keeps the reason it was added for; the reason it was taken out is
          // in the audit log beside it.
          ...(punch.source === PunchSource.manual
            ? {}
            : { note: body.excluded ? body.reason : null }),
        },
      });

      await db().auditLog.create({
        data: {
          accountId: request.user.accountId,
          actorLabel: request.user.fullName,
          action: 'update',
          entityType: 'Punch',
          entityId: String(id),
          changes: { excluded: { before: isExcluded, after: body.excluded } },
          reason: body.reason,
          ipAddress: clientIp(request) ?? null,
        },
      });

      await recomputeAround(punch.staffId, day);
      return jsonSafe(await readDay(punch.staffId, day, timeZone));
    },
  );
}

/**
 * The day before as well as the day itself.
 *
 * A scan at 07:00 can be the end of last night's shift, so the record it changes is not
 * always the one being looked at.
 */
async function recomputeAround(staffId: number, day: Date): Promise<void> {
  await recomputeRange(addDateOnlyDays(day, -1), addDateOnlyDays(day, 1), [staffId]);
}

async function refuseIfLocked(day: Date): Promise<void> {
  const locked = await db().payrollPeriod.findFirst({
    where: { status: { in: LOCKED_PAYROLL }, fromDate: { lte: day }, toDate: { gte: day } },
    select: { name: true },
  });
  if (locked) {
    throw conflict(
      `Tarikh ini berada dalam tempoh gaji "${locked.name}" yang sudah diluluskan. Rekodnya tidak boleh diubah lagi.`,
      'payroll_locked',
    );
  }
}

async function readDay(staffId: number, day: Date, timeZone: string): Promise<unknown> {
  const workDate = asDateOnly(day);
  // From local midnight to noon the next day: wide enough to show the end of a night shift,
  // which is the scan most often missing.
  const from = timeOnDateOnly(workDate, '00:00', timeZone);
  const to = timeOnDateOnly(addDateOnlyDays(workDate, 1), '12:00', timeZone);

  const [staff, record, punches, locked] = await Promise.all([
    db().staff.findUnique({
      where: { id: staffId },
      select: { id: true, employeeNo: true, fullName: true },
    }),
    db().attendanceRecord.findUnique({
      where: { staffId_workDate: { staffId, workDate } },
      include: { blocks: { orderBy: { blockOrder: 'asc' } } },
    }),
    db().punch.findMany({
      where: { staffId, punchAt: { gte: from, lte: to } },
      orderBy: { punchAt: 'asc' },
      include: { device: { select: { name: true } } },
    }),
    db().payrollPeriod.findFirst({
      where: {
        status: { in: LOCKED_PAYROLL },
        fromDate: { lte: workDate },
        toDate: { gte: workDate },
      },
      select: { name: true },
    }),
  ]);
  if (!staff) throw notFound('Staf tidak dijumpai');

  // Who made each correction, from the audit log: the punch row holds the reason, not the name.
  const trail = await db().auditLog.findMany({
    where: { entityType: 'Punch', entityId: { in: punches.map((punch) => String(punch.id)) } },
    orderBy: { createdAt: 'asc' },
    select: { entityId: true, actorLabel: true, reason: true, createdAt: true },
  });
  const lastChange = new Map(trail.map((row) => [row.entityId, row]));

  return {
    staff,
    workDate: dateOnlyKey(workDate),
    today: dateOnlyKey(zonedDateOnly(new Date(), timeZone)),
    lockedBy: locked?.name ?? null,
    record,
    punches: punches.map((punch) => {
      const manual = punch.source === PunchSource.manual;
      const excluded = punch.suppressed && (manual || punch.note !== null);
      const change = lastChange.get(String(punch.id));
      return {
        id: punch.id,
        punchAt: punch.punchAt,
        source: punch.source,
        device: punch.device?.name ?? null,
        state: excluded ? 'excluded' : punch.suppressed ? 'duplicate' : 'counted',
        note: change?.reason ?? punch.note,
        by: change?.actorLabel ?? null,
        changedAt: change?.createdAt ?? null,
      };
    }),
  };
}
