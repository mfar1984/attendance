import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requireAuth } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { badRequest, unauthorized } from '../http.js';
import { addDateOnlyDays, dateOnlyFromKey, dateOnlyKey, dateOnlySpan, eachDateOnly, zonedDateOnly } from '../time.js';
import { ownStaffId } from './self.js';

/** Six weeks of a calendar page, with room for a month either side of it. */
const MAX_DAYS = 62;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * A person's own duty roster, for the phone app's calendar.
 *
 * Session only, like the rest of `/api/saya/*`: the subject is the caller and no staff id is read
 * from the request. Read-only.
 *
 * A day with no roster entry follows the person's own work pattern, because that is how the
 * attendance engine will judge it. `rostered` says which of the two it was. Automatic shift
 * detection is not applied: it decides from the day's scans, so there is nothing to show ahead
 * of time.
 */
export async function selfRosterRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/saya/jadual', { preHandler: requireAuth }, async (request) => {
    if (!request.user) throw unauthorized();
    const staffId = await ownStaffId(request.user.accountId);
    const query = z.object({ dari: dateKey.optional(), hingga: dateKey.optional() }).parse(request.query);

    const today = zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
    const from = query.dari === undefined ? today : dateOnlyFromKey(query.dari);
    const to = query.hingga === undefined ? addDateOnlyDays(from, 13) : dateOnlyFromKey(query.hingga);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw badRequest('Tarikh tidak sah');
    if (to < from) throw badRequest('Tarikh tamat sebelum tarikh mula');
    if (dateOnlySpan(from, to) >= MAX_DAYS) throw badRequest(`Paling banyak ${String(MAX_DAYS)} hari sekali`);

    const blocks = {
      orderBy: { blockOrder: 'asc' },
      select: { startTime: true, endTime: true, endsNextDay: true, breakMinutes: true },
    } as const;
    const [staff, roster, holidays] = await Promise.all([
      db().staff.findUnique({
        where: { id: staffId },
        select: { workPattern: { select: { name: true, timeBlocks: blocks } } },
      }),
      db().rosterEntry.findMany({
        where: { staffId, workDate: { gte: from, lte: to } },
        select: {
          workDate: true,
          entryType: true,
          leaveHalf: true,
          shift: {
            select: { code: true, name: true, colour: true, workPattern: { select: { timeBlocks: blocks } } },
          },
        },
      }),
      db().holiday.findMany({ where: { date: { gte: from, lte: to } }, select: { date: true, name: true } }),
    ]);

    const byDay = new Map(roster.map((row) => [dateOnlyKey(row.workDate), row]));
    const holidayOn = new Map(holidays.map((row) => [dateOnlyKey(row.date), row.name]));
    const pattern = staff?.workPattern ?? null;

    return jsonSafe({
      today: dateOnlyKey(today),
      from: dateOnlyKey(from),
      to: dateOnlyKey(to),
      rows: [...eachDateOnly(from, to)].map((day) => {
        const key = dateOnlyKey(day);
        const entry = byDay.get(key);
        const working = entry === undefined || entry.entryType === 'work';
        const shift = working ? (entry?.shift ?? null) : null;
        const times = working ? (shift?.workPattern.timeBlocks ?? pattern?.timeBlocks ?? []) : [];
        return {
          workDate: key,
          rostered: entry !== undefined,
          /** `none`: no roster entry and no work pattern, so nothing is expected of the person. */
          entryType: entry?.entryType ?? (times.length > 0 ? 'work' : 'none'),
          leaveHalf: entry?.leaveHalf ?? null,
          holidayName: holidayOn.get(key) ?? null,
          shift: shift === null ? null : { code: shift.code, name: shift.name, colour: shift.colour },
          patternName: shift === null && times.length > 0 ? (pattern?.name ?? null) : null,
          blocks: times.map((block) => ({
            start: block.startTime,
            end: block.endTime,
            endsNextDay: block.endsNextDay,
            breakMinutes: block.breakMinutes,
          })),
        };
      }),
    });
  });
}
