import { AttendanceStatus, ExceptionKind, isHalfDay } from '@attendance/shared';

import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { logger } from '../logger.js';
import { blocksForHalfDay } from './half-day.js';
import { detectShift } from '../hr/shift-leave/detect.js';
import { flexiForDay, measureFlexi, widenForFlexi, type FlexiDay } from '../hr/shift-leave/flexi.js';
import { keepLockedRecord } from '../hr/shift-leave/lock-guard.js';
import {
  addDateOnlyDays,
  addMinutes,
  asDateOnly,
  dateOnlyKey,
  eachDateOnly,
  formatZonedTime,
  minutesBetween,
  timeOnDateOnly,
  zonedDateOnly,
} from '../time.js';

export interface RecomputeSummary {
  staffProcessed: number;
  recordsWritten: number;
  exceptionsRaised: number;
}

interface ScheduledBlock {
  order: number;
  start: Date;
  end: Date;
  breakMinutes: number;
  graceBefore: number;
  graceAfter: number;
  /** Set on an afternoon-leave day: staying on is not overtime until the day's own end. */
  overtimeFrom?: Date;
}

/**
 * Rebuilds attendance for a date range from stored punches.
 *
 * Raw events are immutable precisely so this can be re-run: after a terminal
 * clock is corrected, after a shift rule changes, or after an identity mapping is
 * fixed. Records are replaced in place; nothing derived is authoritative.
 *
 * All day boundaries come from the organisation timezone, never the server's.
 *
 * `from` and `to` are calendar dates, not instants: they are compared against
 * `@db.Date` columns and iterated as days.
 */
export async function recomputeRange(
  from: Date,
  to: Date,
  staffIds?: number[],
): Promise<RecomputeSummary> {
  const prisma = db();
  const timeZone = loadEnv().ORG_TIMEZONE;

  const summary: RecomputeSummary = {
    staffProcessed: 0,
    recordsWritten: 0,
    exceptionsRaised: 0,
  };

  const staff = await prisma.staff.findMany({
    where: {
      active: true,
      ...(staffIds && staffIds.length > 0 ? { id: { in: staffIds } } : {}),
    },
    select: { id: true },
  });

  const rangeStart = asDateOnly(from);
  const rangeEnd = asDateOnly(to);

  /**
   * Clears the exceptions this engine previously derived for the range.
   *
   * Without this every run appends another copy, so the review queue fills with
   * duplicates of the same finding and the count stops meaning anything.
   *
   * Scoped to the kinds the engine itself produces. Exceptions raised during
   * ingest - an unrecognised face, an unmapped identifier - describe what the
   * terminal reported and are not ours to re-derive. Resolved rows are also kept,
   * because a note somebody wrote is a record of a decision.
   */
  await prisma.attendanceException.deleteMany({
    where: {
      resolvedAt: null,
      kind: {
        in: [
          ExceptionKind.missingCheckOut,
          ExceptionKind.missingCheckIn,
          ExceptionKind.outsideRoster,
        ],
      },
      workDate: { gte: rangeStart, lte: rangeEnd },
      ...(staffIds && staffIds.length > 0 ? { staffId: { in: staffIds } } : {}),
    },
  });

  const holidays = await prisma.holiday.findMany({
    where: { date: { gte: rangeStart, lte: rangeEnd } },
    select: { date: true },
  });
  const holidayKeys = new Set(holidays.map((holiday) => dateOnlyKey(holiday.date)));

  /**
   * Never computes past today.
   *
   * A day that has not happened yet cannot be an absence. Writing one inflates
   * every absence report and, worse, looks authoritative. A generous end date is
   * a normal thing for an operator to enter, so the guard belongs here rather
   * than in the request validation.
   */
  const today = zonedDateOnly(new Date(), timeZone);
  const effectiveEnd = rangeEnd > today ? today : rangeEnd;

  for (const person of staff) {
    summary.staffProcessed += 1;

    for (const day of eachDateOnly(rangeStart, effectiveEnd)) {
      const result = await recomputeDay(person.id, day, holidayKeys.has(dateOnlyKey(day)));
      if (result.written) summary.recordsWritten += 1;
      summary.exceptionsRaised += result.exceptions;
    }
  }

  logger().info({ ...summary, timeZone }, 'Attendance recompute finished');
  return summary;
}

/**
 * Rebuilds one staff member's record for one local work date, given as a date-only.
 *
 * `now` is the moment the rebuild judges by: whether a shift has started, whether a block is over.
 * Callers leave it out; the tests pass one so a day can be judged at a chosen hour.
 */
export async function recomputeDay(
  staffId: number,
  workDate: Date,
  isHoliday = false,
  now: Date = new Date(),
): Promise<{ written: boolean; exceptions: number }> {
  const prisma = db();
  const timeZone = loadEnv().ORG_TIMEZONE;
  const day = asDateOnly(workDate);
  let exceptions = 0;

  /*
   * Once flexible hours or automatic shift detection are set up, a settled record inside an
   * approved, paid or closed payroll period stays as it is (`hr/shift-leave/lock-guard.ts`).
   * Never set up, this returns false at once and nothing below changes.
   */
  if (await keepLockedRecord(staffId, day)) return { written: false, exceptions };

  const roster = await prisma.rosterEntry.findUnique({
    where: { staffId_workDate: { staffId, workDate: day } },
    include: { shift: { include: { workPattern: { include: { timeBlocks: true } } } } },
  });

  if (roster?.entryType === 'leave') {
    await writeRecord(staffId, day, AttendanceStatus.onLeave, null, []);
    return { written: true, exceptions };
  }
  if (roster?.entryType === 'rest') {
    await writeRecord(staffId, day, AttendanceStatus.restDay, null, []);
    return { written: true, exceptions };
  }

  // Falls back to the staff member's default pattern when the day is not
  // explicitly rostered, which is the normal case for office staff.
  let pattern = roster?.shift?.workPattern ?? null;
  let shiftId = roster?.shiftId ?? null;
  /*
   * Automatic shift detection (`hr/shift-leave/detect.ts`): only for a day with no roster entry at
   * all, and only while its switch is on. Off, it returns null and nothing here changes.
   */
  if (!roster) {
    const detected = await detectShift(staffId, day, timeZone);
    if (detected !== null) {
      pattern = detected.workPattern;
      shiftId = detected.shiftId;
    }
  }
  if (!pattern) {
    const person = await prisma.staff.findUnique({
      where: { id: staffId },
      select: { workPattern: { include: { timeBlocks: true } } },
    });
    pattern = person?.workPattern ?? null;
  }

  /*
   * Half the day on approved leave: measured against the half still worked, so the morning off is
   * not lateness and the afternoon off is not leaving early. See `blocksForHalfDay`.
   */
  const leaveHalf = isHalfDay(roster?.leaveHalf) ? roster.leaveHalf : null;
  const fullDay = buildBlocks(day, pattern?.timeBlocks ?? [], timeZone);
  /*
   * Flexible hours (`hr/shift-leave/flexi.ts`): null while its switch is off, so the blocks below
   * are exactly the fixed ones. Never on a half-day leave day.
   */
  const flexi: FlexiDay | null =
    leaveHalf === null && pattern !== null && fullDay.length === 1
      ? await flexiForDay(pattern, day, timeZone)
      : null;
  const blocks =
    leaveHalf !== null
      ? blocksForHalfDay(fullDay, leaveHalf)
      : flexi !== null
        ? fullDay.map((block) => widenForFlexi(block, flexi))
        : fullDay;

  /**
   * Punch collection deliberately reaches past local midnight.
   *
   * A shift starting 22:00 clocks out on the following calendar day. Clipping at
   * midnight would record every night worker as having never left.
   */
  const firstBlock = blocks[0];
  const lastBlock = blocks.at(-1);
  // `day` is a calendar date, so the fallback window has to be resolved back into
  // instants: local midnight to local midnight, not the UTC day.
  const localMidnight = timeOnDateOnly(day, '00:00', timeZone);
  const searchStart = firstBlock ? addMinutes(firstBlock.start, -firstBlock.graceBefore) : localMidnight;
  const searchEnd = lastBlock
    ? addMinutes(lastBlock.end, lastBlock.graceAfter)
    : timeOnDateOnly(addDateOnlyDays(day, 1), '00:00', timeZone);

  const punches = await prisma.punch.findMany({
    where: {
      staffId,
      suppressed: false,
      punchAt: { gte: searchStart, lte: searchEnd },
    },
    orderBy: { punchAt: 'asc' },
    select: { id: true, punchAt: true, source: true },
  });

  /*
    Whether a person changed what this day is computed from: a punch added by hand, or one
    taken out (suppressed with a reason — the dedup window suppresses without one). Stored on
    the record so the list can mark it without counting punches for every row.
  */
  const corrected =
    punches.some((punch) => punch.source === 'manual') ||
    (await prisma.punch.count({
      where: {
        staffId,
        suppressed: true,
        punchAt: { gte: searchStart, lte: searchEnd },
        OR: [{ note: { not: null } }, { source: 'manual' }],
      },
    })) > 0;
  const origin = corrected ? 'adjusted' : 'auto';

  if (blocks.length === 0) {
    if (punches.length === 0) return { written: false, exceptions };

    const firstPunch = punches[0]!;
    const lastPunch = punches.at(-1)!;

    // Somebody scanned on a day with no schedule. Recorded rather than dropped:
    // it is usually a missing roster entry, not a phantom scan.
    if (
      await raiseUnlessAnswered(
        ExceptionKind.outsideRoster,
        staffId,
        day,
        firstPunch.punchAt,
        'Scan diterima tetapi tiada shift atau pola kerja untuk hari ini',
      )
    ) {
      exceptions += 1;
    }

    await writeRecord(staffId, day, AttendanceStatus.incomplete, null, [
      {
        blockOrder: 1,
        scheduledStart: null,
        scheduledEnd: null,
        checkInAt: firstPunch.punchAt,
        checkOutAt: punches.length > 1 ? lastPunch.punchAt : null,
        lateMinutes: 0,
        earlyLeaveMinutes: 0,
        overtimeMinutes: 0,
        workedMinutes:
          punches.length > 1 ? minutesBetween(firstPunch.punchAt, lastPunch.punchAt) : 0,
      },
    ], undefined, origin);
    return { written: true, exceptions };
  }

  if (isHoliday && punches.length === 0) {
    await writeRecord(staffId, day, AttendanceStatus.holiday, shiftId, [], undefined, 'auto', leaveHalf);
    return { written: true, exceptions };
  }

  /*
   * Not an absence yet: the day's first block has not started and there is no scan.
   *
   * The scan-driven rebuild runs for whoever scanned, over that day and the one before, so a night
   * nurse who scans out at 07:00 has today rebuilt fourteen hours before tonight's shift; a roster
   * change, a decided leave, a correction or the recompute button does the same for the day it
   * touches. Each of those wrote "absent", and the dashboard's absent count and the records list
   * showed people as missing a shift that had not begun. Nothing is written instead, and a record
   * already written that way is removed. From the block's start the rule is as before; the nightly
   * close rebuilds every finished day regardless.
   */
  if (punches.length === 0 && firstBlock && now < firstBlock.start) {
    await prisma.attendanceRecord.deleteMany({ where: { staffId, workDate: day } });
    return { written: false, exceptions };
  }

  const available = [...punches];
  const blockRows: BlockRow[] = [];
  let anyAttendance = false;
  /** Blocks with a check-in and no check-out whose scan window has closed: those are incomplete. */
  let unfinished = 0;
  let late = 0;
  let earlyLeave = 0;
  let overtime = 0;
  let worked = 0;

  for (const block of blocks) {
    const windowStart = addMinutes(block.start, -block.graceBefore);
    const windowEnd = addMinutes(block.end, block.graceAfter);

    const inIndex = available.findIndex(
      (punch) => punch.punchAt >= windowStart && punch.punchAt <= windowEnd,
    );
    const checkIn = inIndex === -1 ? null : available[inIndex]!.punchAt;
    if (inIndex !== -1) available.splice(0, inIndex + 1);

    // The last punch still inside the window becomes the exit, so a mid-shift
    // scan at another door does not end the block early.
    let checkOut: Date | null = null;
    if (checkIn) {
      let lastIndex = -1;
      for (let index = 0; index < available.length; index += 1) {
        const candidate = available[index]!;
        if (candidate.punchAt > windowEnd) break;
        if (candidate.punchAt > checkIn) lastIndex = index;
      }
      if (lastIndex !== -1) {
        checkOut = available[lastIndex]!.punchAt;
        available.splice(0, lastIndex + 1);
      }
    }

    if (checkIn) anyAttendance = true;

    let blockLate = checkIn && checkIn > block.start ? minutesBetween(block.start, checkIn) : 0;
    let blockEarly = checkOut && checkOut < block.end ? minutesBetween(checkOut, block.end) : 0;
    const overtimeFrom = block.overtimeFrom ?? block.end;
    let blockOvertime =
      checkOut && checkOut > overtimeFrom ? minutesBetween(overtimeFrom, checkOut) : 0;
    const blockWorked =
      checkIn && checkOut ? Math.max(0, minutesBetween(checkIn, checkOut) - block.breakMinutes) : 0;
    if (flexi !== null) {
      const measured = measureFlexi({
        checkIn,
        checkOut,
        breakMinutes: block.breakMinutes,
        nominalEnd: overtimeFrom,
        flexi,
      });
      blockLate = measured.lateMinutes;
      blockEarly = measured.earlyLeaveMinutes;
      blockOvertime = measured.overtimeMinutes;
    }

    late += blockLate;
    earlyLeave += blockEarly;
    overtime += blockOvertime;
    worked += blockWorked;

    blockRows.push({
      blockOrder: block.order,
      /*
       * Under flexible hours the day may start anywhere from the earliest flexi start, so that is
       * the start recorded. Early overtime (`hr/ot-rules/facts.ts`) measures from this figure, and
       * with the fixed start it would count normal flexi hours before it as overtime.
       */
      scheduledStart: flexi !== null ? flexi.earliest : block.start,
      scheduledEnd: block.end,
      checkInAt: checkIn,
      checkOutAt: checkOut,
      lateMinutes: blockLate,
      earlyLeaveMinutes: blockEarly,
      overtimeMinutes: blockOvertime,
      workedMinutes: blockWorked,
    });

    /**
     * Only once the block is over.
     *
     * Records are now rebuilt as scans arrive, so this runs at 08:01 for somebody who clocked
     * in at 08:00. Raising it then would put every person at work into the review queue until
     * they went home.
     */
    if (checkIn && !checkOut && now > windowEnd) {
      unfinished += 1;
      const detail = `Blok ${block.order}: scan masuk ${formatZonedTime(checkIn, timeZone)} tanpa scan keluar`;
      if (await raiseUnlessAnswered(ExceptionKind.missingCheckOut, staffId, day, checkIn, detail)) {
        exceptions += 1;
      }
    }
  }

  let status: string;
  if (!anyAttendance) {
    status = isHoliday ? AttendanceStatus.holiday : AttendanceStatus.absent;
  } else if (unfinished > 0) {
    /*
     * Only a block that is over. Somebody who clocked in at 08:50 and is still at work is late,
     * not incomplete: judged as incomplete until they left, every person at work read as
     * "incomplete" all day and the dashboard's late count stayed at 0 until the evening. The
     * missing check-out above is raised by the same rule, so the two agree.
     */
    status = AttendanceStatus.incomplete;
  } else if (late > 0) {
    status = AttendanceStatus.late;
  } else if (earlyLeave > 0) {
    status = AttendanceStatus.earlyLeave;
  } else {
    status = AttendanceStatus.onTime;
  }

  await writeRecord(staffId, day, status, shiftId, blockRows, {
    lateMinutes: late,
    earlyLeaveMinutes: earlyLeave,
    overtimeMinutes: overtime,
    workedMinutes: worked,
  }, origin, leaveHalf);

  return { written: true, exceptions };
}

/**
 * Raises an engine finding, unless somebody has already answered the same one.
 *
 * A rebuild clears the open findings for its range and derives them again, and keeps resolved
 * ones because a note is a record of a decision. Derived blindly, the finding that note
 * answered came straight back as a new open row. That was tolerable when a rebuild was a
 * button pressed a few times a year; rebuilt on every scan it would reopen each resolved
 * exception the next morning.
 */
async function raiseUnlessAnswered(
  kind: string,
  staffId: number,
  workDate: Date,
  occurredAt: Date,
  detail: string,
): Promise<boolean> {
  const prisma = db();

  const answered = await prisma.attendanceException.findFirst({
    where: { kind, staffId, workDate, detail, resolvedAt: { not: null } },
    select: { id: true },
  });
  if (answered) return false;

  /*
   * Already raised by another rebuild of the same day. The scan worker in the server and the
   * cron job are separate processes, and both rebuild the day a scan touches; each cleared the
   * open findings and then raised its own, so the review queue showed the same missing check-out
   * twice. Checked before creating, and settled after: of identical open findings the oldest
   * stays, so two rebuilds that both pass the check at the same moment still leave one.
   */
  const open = { kind, staffId, workDate, detail, resolvedAt: null };
  if (await prisma.attendanceException.findFirst({ where: open, select: { id: true } })) return false;

  const created = await prisma.attendanceException.create({
    data: { kind, staffId, occurredAt, workDate, detail },
    select: { id: true },
  });
  const first = await prisma.attendanceException.findFirst({
    where: open,
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  if (first !== null && first.id !== created.id) {
    await prisma.attendanceException.deleteMany({ where: { id: created.id } });
    return false;
  }
  return true;
}

interface BlockRow {
  blockOrder: number;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number;
}

async function writeRecord(
  staffId: number,
  workDate: Date,
  status: string,
  shiftId: number | null,
  blocks: BlockRow[],
  totals?: {
    lateMinutes: number;
    earlyLeaveMinutes: number;
    overtimeMinutes: number;
    workedMinutes: number;
  },
  origin = 'auto',
  /** Written on every call, so a half day that was cancelled is cleared on the next rebuild. */
  leaveHalf: string | null = null,
): Promise<void> {
  const prisma = db();
  const first = blocks[0];
  const last = blocks.at(-1);

  const data = {
    shiftId,
    status,
    leaveHalf,
    scheduledStart: first?.scheduledStart ?? null,
    scheduledEnd: last?.scheduledEnd ?? null,
    checkInAt: blocks.find((block) => block.checkInAt)?.checkInAt ?? null,
    checkOutAt: [...blocks].reverse().find((block) => block.checkOutAt)?.checkOutAt ?? null,
    lateMinutes: totals?.lateMinutes ?? 0,
    earlyLeaveMinutes: totals?.earlyLeaveMinutes ?? 0,
    overtimeMinutes: totals?.overtimeMinutes ?? 0,
    workedMinutes: totals?.workedMinutes ?? 0,
    origin,
    calculatedAt: new Date(),
  };

  const save = async (): Promise<void> => {
    const record = await prisma.attendanceRecord.upsert({
      where: { staffId_workDate: { staffId, workDate } },
      create: { staffId, workDate, ...data },
      update: data,
      select: { id: true },
    });

    // Blocks are replaced wholesale. Merging them would leave rows behind when a
    // pattern loses a block, which then shows up as phantom worked hours.
    await prisma.attendanceBlock.deleteMany({ where: { recordId: record.id } });
    if (blocks.length > 0) {
      await prisma.attendanceBlock.createMany({
        data: blocks.map((block) => ({
          recordId: record.id,
          blockOrder: block.blockOrder,
          scheduledStart: block.scheduledStart,
          scheduledEnd: block.scheduledEnd,
          checkInAt: block.checkInAt,
          checkOutAt: block.checkOutAt,
          lateMinutes: block.lateMinutes,
          earlyLeaveMinutes: block.earlyLeaveMinutes,
          overtimeMinutes: block.overtimeMinutes,
          workedMinutes: block.workedMinutes,
        })),
      });
    }
  };

  /*
   * Two rebuilds of the same day can meet here: the scan worker in the server and the cron job
   * are separate processes. The loser of the race hits a unique key (the record's staff and date,
   * or a block's order) or a deadlock on the blocks, and failed its whole pass. Tried again after a
   * short random pause it finds the other's rows and replaces them; both worked from the same
   * scans, so either result is the right one.
   */
  for (let attempt = 1; ; attempt += 1) {
    try {
      await save();
      return;
    } catch (error) {
      if (attempt >= 5 || !isWriteClash(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20 + Math.floor(Math.random() * 80)));
    }
  }
}

/** A unique-key violation (P2002) or a deadlock / write conflict (P2034) from Prisma. */
function isWriteClash(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;
  return code === 'P2002' || code === 'P2034';
}

/**
 * Turns `HH:mm` definitions into absolute instants for one local work date.
 *
 * Wall-clock times are resolved in the organisation timezone, so 08:00 means
 * 08:00 where the staff actually are regardless of where the server runs. `day` is a
 * calendar date; this is where the calendar domain turns back into instants.
 */
export function buildBlocks(
  day: Date,
  timeBlocks: Array<{
    blockOrder: number;
    startTime: string;
    endTime: string;
    endsNextDay: boolean;
    breakMinutes: number;
    graceBeforeMinutes: number;
    graceAfterMinutes: number;
  }>,
  timeZone: string,
): ScheduledBlock[] {
  return [...timeBlocks]
    .sort((a, b) => a.blockOrder - b.blockOrder)
    .map((block) => {
      const start = timeOnDateOnly(day, block.startTime, timeZone);
      let end = timeOnDateOnly(day, block.endTime, timeZone);

      // `endsNextDay` is authoritative, but an end that is not after its start can
      // only cross midnight, so this also repairs bad configuration.
      if (block.endsNextDay || end <= start) {
        // Resolved against the next calendar day rather than by adding 24 hours, so
        // a DST transition does not shift the shift end by an hour.
        end = timeOnDateOnly(addDateOnlyDays(day, 1), block.endTime, timeZone);
      }

      return {
        order: block.blockOrder,
        start,
        end,
        breakMinutes: block.breakMinutes,
        graceBefore: block.graceBeforeMinutes,
        graceAfter: block.graceAfterMinutes,
      };
    });
}
