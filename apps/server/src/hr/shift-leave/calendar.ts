/**
 * Who is on leave on which day: the monthly calendar, and the "who else is away" panel shown when
 * a leave request is decided.
 *
 * Approved full days come from the roster, because that is where approval writes them and it is
 * the same list the balance was charged from: a weekend inside a week of annual leave is not shown
 * as leave. Leave written straight onto the roster (no request) is shown too, with no type. An
 * approved half day is the request's one date. A pending request has no roster rows yet, so its
 * chargeable days are worked out the same way approval would write them.
 *
 * Read-only. Nothing here changes a request, a roster entry or a balance.
 */
import type { Prisma } from '@prisma/client';

import { db } from '../../db.js';
import { addDateOnlyDays, dateOnlyKey } from '../../time.js';
import { LEAVE_NOTE_PREFIX, workingDays } from '../requests/leave.js';

export interface LeaveDay {
  staffId: number;
  day: string;
  status: 'approved' | 'pending';
  /** `AM` / `PM` for half a day, null for a whole one. */
  half: string | null;
  requestId: number | null;
  leaveTypeId: number | null;
}

function requestIdFromNotes(notes: string | null): number | null {
  if (notes === null || !notes.startsWith(LEAVE_NOTE_PREFIX)) return null;
  const id = Number(notes.slice(LEAVE_NOTE_PREFIX.length));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Leave days in `[from, to]` for the staff `staffWhere` selects. */
export async function leaveDays(options: {
  from: Date;
  to: Date;
  staffWhere: Prisma.StaffWhereInput;
  includePending: boolean;
}): Promise<LeaveDay[]> {
  const prisma = db();
  const { from, to, staffWhere } = options;
  const out: LeaveDay[] = [];

  const rosterRows = await prisma.rosterEntry.findMany({
    where: { entryType: 'leave', workDate: { gte: from, lte: to }, staff: staffWhere },
    select: { staffId: true, workDate: true, notes: true },
  });
  const requestIds = [...new Set(rosterRows.map((row) => requestIdFromNotes(row.notes)).filter((id): id is number => id !== null))];
  const typeOf = new Map(
    (
      await prisma.leaveRequest.findMany({ where: { id: { in: requestIds } }, select: { id: true, leaveTypeId: true } })
    ).map((row) => [row.id, row.leaveTypeId]),
  );
  for (const row of rosterRows) {
    const requestId = requestIdFromNotes(row.notes);
    out.push({
      staffId: row.staffId,
      day: dateOnlyKey(row.workDate),
      status: 'approved',
      half: null,
      requestId,
      leaveTypeId: requestId === null ? null : (typeOf.get(requestId) ?? null),
    });
  }

  const requests = await prisma.leaveRequest.findMany({
    where: {
      status: { in: options.includePending ? ['approved', 'pending'] : ['approved'] },
      fromDate: { lte: to },
      toDate: { gte: from },
      staff: staffWhere,
      // Approved whole days are already in from the roster.
      OR: [{ status: 'pending' }, { halfDay: { not: null } }],
    },
    select: {
      id: true,
      staffId: true,
      leaveTypeId: true,
      fromDate: true,
      toDate: true,
      halfDay: true,
      status: true,
      leaveType: { select: { countedIn: true } },
    },
  });
  for (const request of requests) {
    const status = request.status === 'approved' ? 'approved' : 'pending';
    if (request.halfDay !== null) {
      out.push({
        staffId: request.staffId,
        day: dateOnlyKey(request.fromDate),
        status,
        half: request.halfDay,
        requestId: request.id,
        leaveTypeId: request.leaveTypeId,
      });
      continue;
    }
    const start = request.fromDate > from ? request.fromDate : from;
    const end = request.toDate < to ? request.toDate : to;
    const breakdown = await workingDays(request.staffId, start, end, request.leaveType.countedIn);
    for (const day of breakdown.workDates) {
      out.push({ staffId: request.staffId, day: dateOnlyKey(day), status, half: null, requestId: request.id, leaveTypeId: request.leaveTypeId });
    }
  }

  // One row per person per day; an approved row wins over a pending one.
  const best = new Map<string, LeaveDay>();
  for (const row of out) {
    const key = `${String(row.staffId)}|${row.day}`;
    const seen = best.get(key);
    if (!seen || (seen.status === 'pending' && row.status === 'approved')) best.set(key, row);
  }
  return [...best.values()].sort((a, b) => (a.day === b.day ? a.staffId - b.staffId : a.day < b.day ? -1 : 1));
}

/** Each date key from `from` to `to`, inclusive. */
export function dayKeys(from: Date, to: Date): string[] {
  const keys: string[] = [];
  for (let day = from; day <= to; day = addDateOnlyDays(day, 1)) keys.push(dateOnlyKey(day));
  return keys;
}

/**
 * Per-day counts of colleagues away, and whether any day reaches the threshold.
 *
 * `threshold` 0 means the warning is off; the counts are still returned.
 */
export function clashSummary(days: string[], rows: LeaveDay[], threshold: number) {
  const perDay = days.map((day) => {
    const onDay = rows.filter((row) => row.day === day);
    return {
      day,
      approved: onDay.filter((row) => row.status === 'approved').length,
      pending: onDay.filter((row) => row.status === 'pending').length,
    };
  });
  const peak = Math.max(0, ...perDay.map((row) => row.approved + row.pending));
  return { perDay, peak, warn: threshold > 0 && peak >= threshold };
}
