import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { buildBlocks } from './engine.js';
import { blocksForHalfDay } from './half-day.js';
import { dateOnlyKey, minutesBetween, timeOnDateOnly, zonedDateOnly } from '../time.js';

/**
 * Who is expected today, and where each of them stands right now.
 *
 * The attendance record says "absent" only once the day is over, which is a day too late for
 * the person who has to find cover this morning. This reads the same inputs the engine will —
 * the roster, the work pattern, today's scans — and answers the question while it can still be
 * acted on.
 *
 * Three states, and deliberately no more:
 *
 *  - `notArrived`: expected today, no scan yet;
 *  - `in`: one scan so far;
 *  - `out`: two or more. The last one is shown as the time out, which is what the engine will
 *    conclude as well — but a terminal does not say which way somebody was walking, so a
 *    person who scanned on the way to lunch reads as out until they scan again.
 *
 * Nothing is stored. A person on leave or on a rest day is not expected and is left out, as
 * is everyone on a public holiday.
 */
export async function todayRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/attendance/today',
    { preHandler: requirePermission('attendance.monitor', 'view') },
    async (request) => {
      const query = z
        .object({
          state: z.enum(['notArrived', 'in', 'out']).default('notArrived'),
          search: z.string().trim().max(128).optional(),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(200).default(50),
        })
        .parse(request.query);

      const timeZone = loadEnv().ORG_TIMEZONE;
      const now = new Date();
      const today = zonedDateOnly(now, timeZone);
      const dayStart = timeOnDateOnly(today, '00:00', timeZone);
      const dayEnd = new Date(dayStart.getTime() + 86_400_000);
      const prisma = db();

      const [holiday, scans, roster, people] = await Promise.all([
        prisma.holiday.findFirst({ where: { date: today }, select: { name: true } }),
        prisma.punch.groupBy({
          by: ['staffId'],
          where: { suppressed: false, punchAt: { gte: dayStart, lt: dayEnd } },
          _min: { punchAt: true },
          _max: { punchAt: true },
          _count: { _all: true },
        }),
        prisma.rosterEntry.findMany({
          where: { workDate: today },
          select: {
            staffId: true,
            entryType: true,
            leaveHalf: true,
            shift: {
              select: {
                code: true,
                // Every block, not the first: a morning off starts the day at its middle.
                workPattern: { select: { timeBlocks: { orderBy: { blockOrder: 'asc' } } } },
              },
            },
          },
        }),
        // Every active person, narrow: the whole directory is a few thousand short rows, and
        // deciding who is expected needs each one's pattern.
        prisma.staff.findMany({
          where: { active: true },
          orderBy: { fullName: 'asc' },
          select: {
            id: true,
            employeeNo: true,
            fullName: true,
            department: { select: { name: true } },
            workPattern: { select: { timeBlocks: { orderBy: { blockOrder: 'asc' }, take: 1 } } },
          },
        }),
      ]);

      const scanned = new Map(scans.map((row) => [row.staffId, row]));
      const rostered = new Map(roster.map((row) => [row.staffId, row]));

      /*
       * Somebody with the morning on approved leave is expected for the afternoon, not at 08:00:
       * counting them overdue from the day's start would put everybody on a half day at the top
       * of the "not arrived" list. Their default pattern's blocks are read only for them.
       */
      const morningOffWithoutShift = roster
        .filter((row) => row.leaveHalf === 'am' && row.shift === null)
        .map((row) => row.staffId);
      const defaultBlocks = new Map(
        morningOffWithoutShift.length === 0
          ? []
          : (
              await prisma.staff.findMany({
                where: { id: { in: morningOffWithoutShift } },
                select: {
                  id: true,
                  workPattern: { select: { timeBlocks: { orderBy: { blockOrder: 'asc' } } } },
                },
              })
            ).map((row) => [row.id, row.workPattern?.timeBlocks ?? []]),
      );
      const afternoonStart = (staffId: number): Date | null => {
        const entry = rostered.get(staffId);
        const blocks = entry?.shift?.workPattern.timeBlocks ?? defaultBlocks.get(staffId) ?? [];
        return blocksForHalfDay(buildBlocks(today, blocks, timeZone), 'am')[0]?.start ?? null;
      };

      interface Row {
        staffId: number;
        employeeNo: string;
        name: string;
        department: string | null;
        shift: string | null;
        scheduledStart: Date | null;
        firstScan: Date | null;
        lastScan: Date | null;
        scans: number;
        state: 'notArrived' | 'in' | 'out';
        /** Minutes past the scheduled start with no scan. Zero while the start is still ahead. */
        overdueMinutes: number;
        /** `am` or `pm` when half of today is on approved leave. */
        leaveHalf: string | null;
      }

      const rows: Row[] = [];
      let offToday = 0;

      for (const person of people) {
        const entry = rostered.get(person.id);
        const seen = scanned.get(person.id);

        if (entry?.entryType === 'leave' || entry?.entryType === 'rest') {
          offToday += 1;
          continue;
        }

        const block = entry?.shift?.workPattern.timeBlocks[0] ?? person.workPattern?.timeBlocks[0];
        // Nobody is expected on a holiday or without a schedule — but somebody who scanned
        // anyway is here, and is shown.
        const expected = block !== undefined && holiday === null;
        if (!expected && seen === undefined) continue;

        const start =
          block === undefined
            ? null
            : entry?.leaveHalf === 'am'
              ? (afternoonStart(person.id) ?? timeOnDateOnly(today, block.startTime, timeZone))
              : timeOnDateOnly(today, block.startTime, timeZone);
        const count = seen?._count._all ?? 0;
        rows.push({
          staffId: person.id,
          employeeNo: person.employeeNo,
          name: person.fullName,
          department: person.department?.name ?? null,
          shift: entry?.shift?.code ?? null,
          scheduledStart: start,
          firstScan: seen?._min.punchAt ?? null,
          lastScan: count > 1 ? (seen?._max.punchAt ?? null) : null,
          scans: count,
          state: count === 0 ? 'notArrived' : count === 1 ? 'in' : 'out',
          overdueMinutes:
            count === 0 && start !== null && now > start ? minutesBetween(start, now) : 0,
          leaveHalf: entry?.leaveHalf ?? null,
        });
      }

      const counts = { notArrived: 0, in: 0, out: 0, overdue: 0 };
      for (const row of rows) {
        counts[row.state] += 1;
        if (row.overdueMinutes > 0) counts.overdue += 1;
      }

      const wanted = query.search?.toLowerCase();
      const matching = rows
        .filter((row) => row.state === query.state)
        .filter(
          (row) =>
            wanted === undefined ||
            row.name.toLowerCase().includes(wanted) ||
            row.employeeNo.toLowerCase().includes(wanted),
        )
        // The longest overdue first, then whoever came in or left most recently.
        .sort((a, b) =>
          query.state === 'notArrived'
            ? b.overdueMinutes - a.overdueMinutes || a.name.localeCompare(b.name)
            : (b.lastScan ?? b.firstScan ?? now).getTime() - (a.lastScan ?? a.firstScan ?? now).getTime(),
        );

      return jsonSafe({
        date: dateOnlyKey(today),
        generatedAt: now,
        holiday: holiday?.name ?? null,
        expected: rows.length,
        offToday,
        counts,
        total: matching.length,
        page: query.page,
        pageSize: query.pageSize,
        rows: matching.slice((query.page - 1) * query.pageSize, query.page * query.pageSize),
      });
    },
  );
}
