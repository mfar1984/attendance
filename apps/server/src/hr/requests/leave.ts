import {
  HALF_DAY_VALUES,
  isHalfDay,
  proratedEntitlement,
  type HalfDay,
} from '@attendance/shared';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { recomputeRange } from '../../attendance/engine.js';
import { db } from '../../db.js';
import { loadEnv } from '../../env.js';
import { conflict, notFound, unauthorized } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { notify } from '../../notify/dispatch.js';
import { dateOnlyFromKey, dateOnlyKey, eachDateOnly, zonedDateOnly } from '../../time.js';

/**
 * Leave rules, shared by the back-office screen and a person's own applications.
 *
 * Moved out of `routes/leave.ts` so `/api/leave-requests` (an administrator filing for somebody)
 * and `/api/saya/cuti` (a person filing for themself) run the same checks in the same order:
 * eligibility, backdating, overlap, half days, working days, the balance. Two copies would drift,
 * and the copy that drifted would be the one a nurse uses from her phone.
 *
 * The callers differ in one thing only, and it is passed in rather than branched on here: who the
 * request is for. The back office reads it from the body; the self-service routes read it from the
 * session and never from the request.
 */

/**
 * How a roster day written by an approved request is marked: `Cuti #<request id>`.
 *
 * The work calendar has to recognise these days and leave them alone. A day the calendar
 * overwrote or cleared would leave the request approved and its balance charged with nothing to
 * show for it, and the cancellation here is what is meant to take them off.
 */
export const LEAVE_NOTE_PREFIX = 'Cuti #';

const timeZone = (): string => loadEnv().ORG_TIMEZONE;

// ---------------------------------------------------------------------------
// Quote
// ---------------------------------------------------------------------------

/** What a quote is asked about. The person is not in here: the caller supplies it. */
export const leaveQuoteQuery = z.object({
  leaveTypeId: z.coerce.number().int().positive(),
  from: z.string().trim().min(10).max(10),
  to: z.string().trim().min(10).max(10),
  halfDay: z.enum(HALF_DAY_VALUES).optional(),
});

export type LeaveQuoteInput = z.infer<typeof leaveQuoteQuery>;

/**
 * The days a range would charge, the balance it would draw on, and what stands in its way.
 *
 * Read by the form before anything is filed. Nothing is written.
 */
export async function quoteLeave(staffId: number, query: LeaveQuoteInput) {
  const type = await db().leaveType.findUnique({ where: { id: query.leaveTypeId } });
  if (!type) throw notFound('Jenis cuti tidak dijumpai');

  const from = dateOnlyFromKey(query.from);
  const to = dateOnlyFromKey(query.to);
  if (to < from) throw conflict('Tarikh tamat sebelum tarikh mula');
  const halfDay = query.halfDay ?? null;
  if (halfDay !== null) await assertHalfDayAllowed(type, staffId, from, to);

  // `workDates` is dropped: the form needs the counts, not a list of every day.
  const { workDates: _dates, ...counted } = await workingDays(staffId, from, to, type.countedIn);
  // A half day charges 0.5 of the one working day it is on.
  const breakdown = halfDay === null ? counted : { ...counted, days: 0.5 };
  const year = from.getUTCFullYear();
  const balance = await leaveBalance(staffId, query.leaveTypeId, year);
  const clash = await overlapping(staffId, from, to, null);

  /*
   * The entitlement is resolved per person, not read off the type.
   *
   * A graded type gives a different figure to a new joiner than to somebody with six years in,
   * and a carry-forward type adds last year's unused remainder. `annualDays` is still returned so
   * the form can show the band it landed on, but `entitlement` is the number the checks use.
   */
  const staffRow = await db().staff.findUnique({
    where: { id: staffId },
    select: { id: true, hireDate: true },
  });
  if (!staffRow) throw notFound('Staf tidak dijumpai');
  const owed = await entitlementFor(type, staffRow, year);

  return {
    ...breakdown,
    type: {
      id: type.id,
      code: type.code,
      name: type.name,
      paid: type.paid,
      allowHalfDay: type.allowHalfDay,
      requiresDocument: type.requiresDocument,
      requiresApproval: type.requiresApproval,
    },
    /** A prorated type and no start date: the full entitlement is used, and the form says so. */
    prorataNoStartDate: type.prorata && staffRow.hireDate === null,
    halfDay,
    annualDays: owed.total,
    entitlementBase: owed.base,
    carriedIn: owed.carriedIn,
    taken: balance.taken,
    pending: balance.pending,
    remaining: owed.total === 0 ? null : owed.total - balance.taken - balance.pending,
    wouldExceed: owed.total > 0 && balance.taken + balance.pending + breakdown.days > owed.total,
    overlaps: clash.map((row) => ({
      id: row.id,
      fromDate: row.fromDate,
      toDate: row.toDate,
      status: row.status,
    })),
    backdated: from < zonedDateOnly(new Date(), timeZone()),
    allowBackdated: type.allowBackdated,
  };
}

// ---------------------------------------------------------------------------
// Submit
// ---------------------------------------------------------------------------

/** The fields of an application. The person is not in here: the caller supplies it. */
export const leaveSubmitBody = z.object({
  leaveTypeId: z.number().int().positive(),
  fromDate: z.string().trim().min(10).max(10),
  toDate: z.string().trim().min(10).max(10),
  reason: z.union([z.literal(''), z.string().trim().max(500)]).optional(),
  /**
   * Optional here as well as on the form.
   *
   * The apply screen marks `reason` required and refuses to submit without it, but the route
   * stays permissive on both: the mobile client and the public API post to this endpoint too,
   * and tightening a field server-side would reject every caller that has been working.
   */
  remarks: z.union([z.literal(''), z.string().trim().max(500)]).optional(),
  /** `am` or `pm` for half of one date. Only on a type that allows it. */
  halfDay: z.enum(HALF_DAY_VALUES).nullable().optional(),
});

export type LeaveSubmitInput = z.infer<typeof leaveSubmitBody>;

/**
 * The one policy difference between the two callers.
 *
 * `allowExceed` is on for the back office, which is how it has always behaved: an
 * administrator may record leave beyond the entitlement, which some organisations allow as an
 * advance, and the form warns rather than refuses. It is off for a person filing for themself,
 * the safer setting, because an advance is a decision somebody should take on purpose rather
 * than one a form lets through.
 */
export interface LeaveSubmitPolicy {
  allowExceed: boolean;
}

export async function submitLeave(
  request: FastifyRequest,
  staffId: number,
  body: LeaveSubmitInput,
  policy: LeaveSubmitPolicy,
) {
  if (!request.user) throw unauthorized();

  const [staff, type] = await Promise.all([
    db().staff.findUnique({ where: { id: staffId } }),
    db().leaveType.findUnique({ where: { id: body.leaveTypeId } }),
  ]);
  if (!staff) throw notFound('Staf tidak dijumpai');
  if (!type) throw notFound('Jenis cuti tidak dijumpai');
  if (!type.active) throw conflict(`Jenis cuti "${type.name}" sudah tidak aktif`);

  const from = dateOnlyFromKey(body.fromDate);
  const to = dateOnlyFromKey(body.toDate);
  if (to < from) throw conflict('Tarikh tamat tidak boleh sebelum tarikh mula');

  /*
   * Eligibility, refused here rather than only hidden on the form.
   *
   * Maternity leave is a female entitlement and paternity leave a male one. The form filters
   * the dropdown, but this endpoint is reachable without the form, so the restriction has to
   * hold at the point the row is written.
   *
   * An unrecorded gender is a refusal, not a pass. Waving through whatever cannot be verified
   * would mean maternity leave is open to everybody on a directory imported from the terminals
   * — which is most of this one. The message names the field to fill so the answer is to go and
   * record it, not to reach for another category.
   */
  if (type.eligibility !== 'all') {
    const required = type.eligibility === 'female' ? 'wanita' : 'lelaki';
    if (staff.gender === null) {
      throw conflict(
        `${type.name} hanya untuk pekerja ${required}, tetapi jantina ${staff.fullName} belum ` +
          'direkodkan. Lengkapkan medan Jantina pada rekod staf terlebih dahulu.',
      );
    }
    if (staff.gender !== type.eligibility) {
      throw conflict(`${type.name} hanya untuk pekerja ${required}.`);
    }
  }

  // Backdating is refused per type rather than globally: emergency leave is filed
  // after the fact by definition, annual leave is not.
  if (!type.allowBackdated && from < zonedDateOnly(new Date(), timeZone())) {
    throw conflict(
      `${type.name} tidak boleh dimohon untuk tarikh yang sudah lepas. ` +
        'Gunakan jenis cuti yang membenarkan permohonan ke belakang.',
    );
  }

  /**
   * Two live requests over the same day would each write the same roster row on
   * approval, and the second would silently overwrite the first.
   */
  const clash = await overlapping(staffId, from, to, null);
  if (clash.length > 0) {
    const first = clash[0]!;
    throw conflict(
      `${staff.fullName} sudah ada permohonan ${first.status} dari ` +
        `${dateOnlyKey(first.fromDate)} hingga ${dateOnlyKey(first.toDate)}.`,
    );
  }

  const halfDay = body.halfDay ?? null;
  if (halfDay !== null) await assertHalfDayAllowed(type, staffId, from, to);

  const breakdown = await workingDays(staffId, from, to, type.countedIn);
  if (breakdown.days === 0) {
    throw conflict(
      'Julat ini tiada hari bekerja — semuanya hari rehat atau cuti umum. ' +
        'Tiada apa yang perlu dimohon.',
    );
  }
  const charged = halfDay === null ? breakdown.days : 0.5;
  const size = describeDays(charged, halfDay);

  if (!policy.allowExceed) {
    const year = from.getUTCFullYear();
    const owed = await entitlementFor(type, staff, year);
    const balance = await leaveBalance(staffId, type.id, year);
    if (owed.total > 0 && balance.taken + balance.pending + charged > owed.total) {
      const left = Math.max(0, owed.total - balance.taken - balance.pending);
      throw conflict(
        `Permohonan ini (${size}) melebihi baki ${type.name} anda: ${String(left)} hari lagi ` +
          `bagi ${String(year)}, termasuk permohonan yang masih menunggu. Hubungi bahagian ` +
          'sumber manusia jika cuti pendahuluan diperlukan.',
      );
    }
  }

  const row = await db().leaveRequest.create({
    data: {
      staffId,
      leaveTypeId: body.leaveTypeId,
      fromDate: from,
      toDate: to,
      // Whole days only; a half day is 0 here plus `halfDay` (see `leaveDaysCharged`).
      days: halfDay === null ? breakdown.days : 0,
      halfDay,
      reason: body.reason && body.reason.length > 0 ? body.reason : null,
      remarks: body.remarks && body.remarks.length > 0 ? body.remarks : null,
      // A type that needs no approval is approved on creation, and the roster is
      // written immediately below.
      status: type.requiresApproval ? 'pending' : 'approved',
      ...(type.requiresApproval
        ? {}
        : {
            decidedBy: request.user.accountId,
            decidedAt: new Date(),
            decisionNote: 'Jenis cuti ini tidak memerlukan kelulusan',
          }),
    },
  });

  let applied: ApplyOutcome | null = null;
  if (!type.requiresApproval) {
    applied = await applyToRoster(row.id, staffId, from, to, type.countedIn, halfDay);
  }

  await recordActivity({
    request,
    action: 'leave.request',
    category: 'schedule',
    detail:
      `${staff.fullName} · ${type.code} · ${body.fromDate}–${body.toDate} · ` +
      `${size} · ${row.status}`,
  });

  notify({
    trigger: 'leave.requested',
    mobile: staff.phone,
    summary:
      `Permohonan ${type.code} ${body.fromDate} hingga ${body.toDate} ` +
      `(${size}) direkodkan — ${row.status}.`,
    lines: [
      `Staf: ${staff.fullName} (${staff.employeeNo})`,
      `Jenis: ${type.name}`,
      `Hari bekerja dicaj: ${size}`,
      ...(body.reason ? [`Sebab: ${body.reason}`] : []),
    ],
  });

  return {
    id: row.id,
    days: charged,
    halfDay,
    status: row.status,
    ...(applied ? { applied } : {}),
  };
}

// ---------------------------------------------------------------------------
// Cancel
// ---------------------------------------------------------------------------

/**
 * Who may cancel what.
 *
 * Empty for the back office, which may cancel anything still live, approved leave included (and
 * takes the roster days off again). A person cancelling their own passes their staff id and
 * `pendingOnly`: a request that somebody has already decided is withdrawn through the office,
 * because undoing it changes a roster another person planned around.
 *
 * Somebody else's request answers "not found" rather than "forbidden" for a scoped caller, so the
 * reply does not confirm that an id belongs to a colleague.
 */
export interface CancelScope {
  staffId?: number;
  pendingOnly?: boolean;
}

export async function cancelLeave(
  request: FastifyRequest,
  id: number,
  note: string | undefined,
  scope: CancelScope = {},
) {
  if (!request.user) throw unauthorized();

  const existing = await db().leaveRequest.findUnique({
    where: { id },
    include: { staff: { select: { fullName: true, phone: true } }, leaveType: true },
  });
  if (!existing) throw notFound('Permohonan tidak dijumpai');
  if (scope.staffId !== undefined && existing.staffId !== scope.staffId) {
    throw notFound('Permohonan tidak dijumpai');
  }
  if (existing.status === 'cancelled' || existing.status === 'rejected') {
    throw conflict(`Permohonan ini sudah ${existing.status}.`);
  }
  if (scope.pendingOnly === true && existing.status !== 'pending') {
    throw conflict(
      `Hanya permohonan yang masih menunggu boleh dibatalkan di sini. Ini sudah ${existing.status}; ` +
        'hubungi bahagian sumber manusia untuk membatalkannya.',
    );
  }

  const wasApproved = existing.status === 'approved';

  await db().leaveRequest.update({
    where: { id },
    data: {
      status: 'cancelled',
      decidedBy: request.user.accountId,
      decidedAt: new Date(),
      decisionNote: note && note.length > 0 ? note : null,
    },
  });

  let removed = 0;
  if (wasApproved && isHalfDay(existing.halfDay)) {
    /*
     * A half day wrote no leave row: it marked the day's own entry, or created a plain working
     * entry where there was none. The one it created goes; on any other the mark is cleared and
     * the shift stays, because the shift was never taken off.
     */
    const created = await db().rosterEntry.deleteMany({
      where: {
        staffId: existing.staffId,
        workDate: existing.fromDate,
        entryType: 'work',
        shiftId: null,
        notes: `${LEAVE_NOTE_PREFIX}${String(id)}`,
      },
    });
    const cleared = await db().rosterEntry.updateMany({
      where: { staffId: existing.staffId, workDate: existing.fromDate, leaveHalf: { not: null } },
      data: { leaveHalf: null },
    });
    removed = created.count + cleared.count;
    await recomputeRange(existing.fromDate, existing.toDate, [existing.staffId]);
  } else if (wasApproved) {
    const result = await db().rosterEntry.deleteMany({
      where: {
        staffId: existing.staffId,
        entryType: 'leave',
        workDate: { gte: existing.fromDate, lte: existing.toDate },
      },
    });
    removed = result.count;
    await recomputeRange(existing.fromDate, existing.toDate, [existing.staffId]);
  }

  await recordActivity({
    request,
    action: 'leave.cancel',
    category: 'schedule',
    level: 'warn',
    detail:
      `${existing.staff.fullName} · ${existing.leaveType.code} · ` +
      `${String(removed)} hari roster dibuang`,
  });

  notify({
    trigger: 'leave.cancelled',
    mobile: existing.staff.phone,
    summary:
      `Cuti ${existing.leaveType.code} ${dateOnlyKey(existing.fromDate)} hingga ` +
      `${dateOnlyKey(existing.toDate)} DIBATALKAN.`,
    lines: [
      `Staf: ${existing.staff.fullName}`,
      `Dibatalkan oleh: ${request.user.fullName}`,
      ...(note ? [`Nota: ${note}`] : []),
      // Said here too: the roster keeps no history of what the leave replaced, so
      // nobody should assume the original shift came back.
      ...(wasApproved ? [`${String(removed)} hari roster dibuang. Shift asal TIDAK dipulihkan.`] : []),
    ],
  });

  return {
    id,
    rosterRemoved: removed,
    note: wasApproved
      ? 'Hari roster cuti dibuang dan kehadiran dikira semula. Shift yang ada sebelum ' +
        'kelulusan tidak dipulihkan — tetapkan semula secara manual jika perlu.'
      : undefined,
  };
}

/** Per-type balance for one person in one year: what the balance screens read. */
/**
 * Whether a person may take a leave type at all, by its gender rule.
 *
 * Unknown gender is not a match for a type limited to one gender: the submit refuses it, so the
 * person's own screens leave it out rather than offer what will be refused.
 */
export function leaveTypeEligible(type: { eligibility: string }, gender: string | null): boolean {
  return type.eligibility === 'all' || (gender !== null && gender === type.eligibility);
}

/**
 * Every active type's balance for a year.
 *
 * `eligibleFor` limits it to the types that person may take, for the person's own screens. The
 * back office reads every type, as before: HR sometimes needs to see a type somebody cannot take.
 */
export async function leaveBalances(
  staff: { id: number; hireDate: Date | null },
  year: number,
  eligibleFor?: { gender: string | null },
) {
  const all = await db().leaveType.findMany({ where: { active: true }, orderBy: { code: 'asc' } });
  /**
   * A recorded gender that does not match leaves the type out. An unrecorded one keeps it, flagged
   * `genderPending`: hiding it said nothing, and the person could not tell that a record was
   * missing rather than that the leave did not exist. The submit still refuses it either way.
   */
  const types =
    eligibleFor === undefined
      ? all
      : all.filter((type) => leaveTypeEligible(type, eligibleFor.gender) || (eligibleFor.gender === null && type.eligibility !== 'all'));
  return Promise.all(
    types.map(async (type) => {
      const balance = await leaveBalance(staff.id, type.id, year);
      const owed = await entitlementFor(type, staff, year);
      return {
        type: { id: type.id, code: type.code, name: type.name, paid: type.paid },
        annualDays: owed.total,
        entitlementBase: owed.base,
        carriedIn: owed.carriedIn,
        taken: balance.taken,
        pending: balance.pending,
        remaining: owed.total === 0 ? null : owed.total - balance.taken - balance.pending,
        /** A prorated type and no start date: the full entitlement is used, not prorated. */
        prorataNoStartDate: type.prorata && staff.hireDate === null,
        /** Limited to one gender, and this person's gender is not recorded: ask HR, cannot apply yet. */
        genderPending: eligibleFor !== undefined && eligibleFor.gender === null && type.eligibility !== 'all',
      };
    }),
  );
}

// ---------------------------------------------------------------------------
// Helpers moved from routes/leave.ts
// ---------------------------------------------------------------------------

export interface ApplyOutcome {
  rosterWritten: number;
  rosterReplaced: number;
  /**
   * Rest days and public holidays inside the range that were left as they were.
   *
   * Always zero for a calendar-counted type: those days are charged, so they are written too.
   * The field stays rather than becoming optional, because "nothing was skipped" and "skipping
   * does not apply here" both answer the approver's question the same way.
   */
  rosterSkipped: number;
  recordsWritten: number;
}

/**
 * Writes `leave` roster entries for the range and recomputes those days.
 *
 * Only the days the request was charged for are written. A Sunday inside a leave
 * range is not leave: the balance was never charged for it, and writing `leave` over
 * it would make the monthly report count more leave days than the entitlement was
 * debited — two numbers that have to reconcile at payroll.
 *
 * `upsert` per day rather than a bulk insert, because `(staffId, workDate)` is
 * unique and a day may already carry a shift. Replacing it is the intended effect —
 * the person is not working that day — but the count is reported so the approver
 * can see how many shifts were taken off the roster.
 */
export async function applyToRoster(
  requestId: number,
  staffId: number,
  from: Date,
  to: Date,
  countedIn: string,
  halfDay: HalfDay | null = null,
): Promise<ApplyOutcome> {
  const prisma = db();
  if (halfDay !== null) return applyHalfDayToRoster(requestId, staffId, from, halfDay);
  const breakdown = await workingDays(staffId, from, to, countedIn);

  let written = 0;
  let replaced = 0;

  for (const day of breakdown.workDates) {
    const existing = await prisma.rosterEntry.findUnique({
      where: { staffId_workDate: { staffId, workDate: day } },
    });
    if (existing && existing.entryType !== 'leave') replaced += 1;

    await prisma.rosterEntry.upsert({
      where: { staffId_workDate: { staffId, workDate: day } },
      create: {
        staffId,
        workDate: day,
        entryType: 'leave',
        shiftId: null,
        notes: `${LEAVE_NOTE_PREFIX}${String(requestId)}`,
      },
      update: {
        entryType: 'leave',
        shiftId: null,
        notes: `${LEAVE_NOTE_PREFIX}${String(requestId)}`,
      },
    });
    written += 1;
  }

  if (replaced > 0) {
    await prisma.leaveRequest.update({
      where: { id: requestId },
      data: { replacedRoster: true },
    });
  }

  // Recomputed over the whole range, not only the written days: a rest day that used
  // to hold a shift still needs its record rebuilt.
  const summary = await recomputeRange(from, to, [staffId]);

  return {
    rosterWritten: written,
    rosterReplaced: replaced,
    rosterSkipped: breakdown.restDays + breakdown.holidays,
    recordsWritten: summary.recordsWritten,
  };
}

/**
 * Counts the chargeable days in a range for one person.
 *
 * In `working` mode rest days and public holidays are excluded: charging somebody annual
 * leave for a Sunday is the kind of error that surfaces as a grievance rather than as a
 * bug. Days with no roster entry count as working, because the default pattern applies.
 *
 * In `calendar` mode every day in the range is charged. Rest days and holidays are still
 * counted and returned, so the form can say what the range contains, but they are charged
 * too — maternity leave is 98 consecutive days by statute, and excluding weekends from it
 * would stretch fourteen weeks into twenty.
 *
 * `workDates` is the charged set in both modes, and it is the same list the roster is
 * written from. That is deliberate: the entitlement debited and the `leave` days written
 * have to be the same number or the monthly report and payroll disagree.
 */
export async function workingDays(
  staffId: number,
  from: Date,
  to: Date,
  countedIn: string,
): Promise<{
  days: number;
  restDays: number;
  holidays: number;
  totalDays: number;
  /** The days that are actually charged, so the roster writes exactly these. */
  workDates: Date[];
}> {
  const prisma = db();
  const all = [...eachDateOnly(from, to)];

  const [rosters, holidays] = await Promise.all([
    prisma.rosterEntry.findMany({
      where: { staffId, workDate: { gte: from, lte: to } },
      select: { workDate: true, entryType: true },
    }),
    prisma.holiday.findMany({
      where: { date: { gte: from, lte: to } },
      select: { date: true },
    }),
  ]);

  const restByKey = new Set(
    rosters.filter((row) => row.entryType === 'rest').map((row) => dateOnlyKey(row.workDate)),
  );
  const holidayByKey = new Set(holidays.map((row) => dateOnlyKey(row.date)));

  const everyDay = countedIn === 'calendar';

  const workDates: Date[] = [];
  let restDays = 0;
  let holidayCount = 0;

  for (const day of all) {
    const key = dateOnlyKey(day);
    const isHoliday = holidayByKey.has(key);
    const isRest = !isHoliday && restByKey.has(key);

    if (isHoliday) holidayCount += 1;
    if (isRest) restDays += 1;

    /*
      Counted either way, charged only in calendar mode. The counts are what the form uses to
      say "this range contains two rest days", and that sentence is worth showing whether or
      not those days come off the balance.
    */
    if (everyDay || (!isHoliday && !isRest)) workDates.push(day);
  }

  return {
    days: workDates.length,
    restDays,
    holidays: holidayCount,
    totalDays: all.length,
    workDates,
  };
}

/**
 * Days taken and days awaiting a decision, for one type in one year.
 *
 * Pending days are counted against the balance. Otherwise somebody can file five
 * separate requests that each pass the check and together exceed the entitlement.
 */
export async function leaveBalance(
  staffId: number,
  leaveTypeId: number,
  year: number,
): Promise<{ taken: number; pending: number }> {
  const start = dateOnlyFromKey(`${String(year)}-01-01`);
  const end = dateOnlyFromKey(`${String(year)}-12-31`);

  const rows = await db().leaveRequest.groupBy({
    by: ['status'],
    where: {
      staffId,
      leaveTypeId,
      status: { in: ['approved', 'pending'] },
      fromDate: { gte: start, lte: end },
    },
    _sum: { days: true },
    // Non-null `halfDay` values: each is half a day on top of the whole days summed.
    _count: { halfDay: true },
  });

  const charged = (status: string): number => {
    const row = rows.find((entry) => entry.status === status);
    return row ? (row._sum.days ?? 0) + row._count.halfDay / 2 : 0;
  };
  return { taken: charged('approved'), pending: charged('pending') };
}

/** The bands of a type, first to last. One entry when the type is not graded by service. */
export function entitlementBands(type: {
  annualDays: number;
  serviceTiers: boolean;
  annualDaysTier2: number | null;
  annualDaysTier3: number | null;
}): number[] {
  if (!type.serviceTiers) return [type.annualDays];
  return [
    type.annualDays,
    type.annualDaysTier2 ?? type.annualDays,
    type.annualDaysTier3 ?? type.annualDaysTier2 ?? type.annualDays,
  ];
}

/**
 * Completed years of service at the start of a leave year.
 *
 * Measured at the start of the year rather than today, so somebody's entitlement does not step up
 * in the middle of a year and leave the days they already took counted against a smaller figure.
 *
 * `getUTCFullYear` and friends, not the local getters: `hireDate` is a `@db.Date` column, which is
 * midnight UTC of the day meant. Read locally, a 1 January hire date lands in the previous year.
 */
function serviceYearsAt(hireDate: Date | null, year: number): number {
  if (hireDate === null) return 0;

  const startOfYear = Date.UTC(year, 0, 1);
  const hired = Date.UTC(hireDate.getUTCFullYear(), hireDate.getUTCMonth(), hireDate.getUTCDate());
  if (hired >= startOfYear) return 0;

  let years = year - hireDate.getUTCFullYear();
  // Not yet reached the anniversary by 1 January, so the last year is not complete.
  const anniversaryPassed =
    hireDate.getUTCMonth() === 0 && hireDate.getUTCDate() === 1;
  if (!anniversaryPassed) years -= 1;
  return Math.max(0, years);
}

/**
 * The entitlement one person has for one type in one year, bands and carry-in applied.
 *
 * Zero stays zero and means unlimited, the same as it does on the column. A graded type with a
 * zero first band would be a contradiction, so the bands are only consulted above zero.
 *
 * Carry-in is computed from the previous year rather than stored. See the note on
 * `LeaveType.carryForward` for why there is no year-end job.
 */
export async function entitlementFor(
  type: {
    id: number;
    annualDays: number;
    serviceTiers: boolean;
    annualDaysTier2: number | null;
    annualDaysTier3: number | null;
    carryForward: boolean;
    carryForwardMaxDays: number | null;
    prorata: boolean;
  },
  staff: { id: number; hireDate: Date | null },
  year: number,
): Promise<{ base: number; carriedIn: number; total: number; bandIndex: number }> {
  if (type.annualDays === 0) return { base: 0, carriedIn: 0, total: 0, bandIndex: 0 };

  const bands = entitlementBands(type);
  const years = serviceYearsAt(staff.hireDate, year);
  // Employment Act steps: under two years, two to five, and over five.
  const bandIndex = bands.length === 1 ? 0 : years >= 5 ? 2 : years >= 2 ? 1 : 0;
  const banded = bands[Math.min(bandIndex, bands.length - 1)] ?? type.annualDays;
  /*
   * Only in the year somebody joins, and only when the type says so. Off, the figure is exactly
   * what it was before this setting existed — which is why it starts off.
   */
  const base = type.prorata ? proratedEntitlement(banded, staff.hireDate, year) : banded;

  if (!type.carryForward) return { base, carriedIn: 0, total: base, bandIndex };

  /*
   * Last year's own entitlement, not this year's. Somebody who crossed a service band on 1 January
   * carries what they were actually owed last year, not what the new band would have given them.
   *
   * Recursion is bounded to one step because the previous year is read with carry-forward off —
   * that is the "chains one year back" rule on the column, made structural rather than hoped for.
   */
  const previousBands = bands;
  const previousYears = serviceYearsAt(staff.hireDate, year - 1);
  const previousIndex =
    previousBands.length === 1 ? 0 : previousYears >= 5 ? 2 : previousYears >= 2 ? 1 : 0;
  const previousBanded =
    previousBands[Math.min(previousIndex, previousBands.length - 1)] ?? type.annualDays;
  const previousBase = type.prorata
    ? proratedEntitlement(previousBanded, staff.hireDate, year - 1)
    : previousBanded;

  const previous = await leaveBalance(staff.id, type.id, year - 1);
  const unused = previousBase - previous.taken - previous.pending;
  const capped =
    type.carryForwardMaxDays === null ? unused : Math.min(unused, type.carryForwardMaxDays);
  const carriedIn = Math.max(0, capped);

  return { base, carriedIn, total: base + carriedIn, bandIndex };
}

/** Live requests that share any day with the range. */
export async function overlapping(
  staffId: number,
  from: Date,
  to: Date,
  excludeId: number | null,
): Promise<Array<{ id: number; fromDate: Date; toDate: Date; status: string }>> {
  return db().leaveRequest.findMany({
    where: {
      staffId,
      status: { in: ['pending', 'approved'] },
      fromDate: { lte: to },
      toDate: { gte: from },
      ...(excludeId !== null ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, fromDate: true, toDate: true, status: true },
  });
}


/**
 * Refuses a half day the type or the date cannot take.
 *
 * One date, on a type that allows it, on a day the person works. Half of a rest day or a public
 * holiday is half of a day nobody is charged for, whatever unit the type counts in.
 */
export async function assertHalfDayAllowed(
  type: { name: string; allowHalfDay: boolean },
  staffId: number,
  from: Date,
  to: Date,
): Promise<void> {
  if (!type.allowHalfDay) {
    throw conflict(`${type.name} tidak membenarkan cuti separuh hari. Mohon sehari penuh.`);
  }
  if (from.getTime() !== to.getTime()) {
    throw conflict('Cuti separuh hari hanya untuk satu tarikh. Tarikh mula dan tamat mesti sama.');
  }
  const working = await workingDays(staffId, from, to, 'working');
  if (working.days !== 1) {
    throw conflict('Tarikh ini hari rehat atau cuti umum. Cuti separuh hari hanya pada hari bekerja.');
  }
}

/** "0.5 hari (pagi)", "3 hari": the size of a request as notices and the log write it. */
export function describeDays(charged: number, halfDay: string | null): string {
  if (halfDay === 'am') return `${String(charged)} hari (pagi)`;
  if (halfDay === 'pm') return `${String(charged)} hari (petang)`;
  return `${String(charged)} hari`;
}

/**
 * Marks half of one working day as leave on the roster.
 *
 * No `leave` row: the person still works the other half, so the day keeps its shift and carries
 * `leaveHalf`. Where the day had no entry (the default pattern applies) a plain working entry is
 * created to carry the mark, named after the request so a cancellation can find and remove it.
 */
export async function applyHalfDayToRoster(
  requestId: number,
  staffId: number,
  day: Date,
  halfDay: HalfDay,
): Promise<ApplyOutcome> {
  const prisma = db();
  const existing = await prisma.rosterEntry.findUnique({
    where: { staffId_workDate: { staffId, workDate: day } },
  });
  if (existing) {
    await prisma.rosterEntry.update({ where: { id: existing.id }, data: { leaveHalf: halfDay } });
  } else {
    await prisma.rosterEntry.create({
      data: {
        staffId,
        workDate: day,
        entryType: 'work',
        shiftId: null,
        leaveHalf: halfDay,
        notes: `${LEAVE_NOTE_PREFIX}${String(requestId)}`,
      },
    });
  }
  const summary = await recomputeRange(day, day, [staffId]);
  return { rosterWritten: 1, rosterReplaced: 0, rosterSkipped: 0, recordsWritten: summary.recordsWritten };
}
