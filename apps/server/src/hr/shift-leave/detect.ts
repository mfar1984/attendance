/**
 * Automatic shift detection by first scan.
 *
 * For somebody in a detection group, on a day the roster says nothing about, the engine asks which
 * of the group's shifts the day was. The answer is the shift whose start is nearest the first scan,
 * if that is within the group's tolerance. What was chosen, from which candidates and why, is kept
 * in `shift_detections` so a supervisor can see it and correct it.
 *
 * A roster entry always wins: detection runs only when there is none, and a supervisor's correction
 * is written as one.
 *
 * Off until `shiftLeave.autoShiftEnabled` is on, from its start date, and never for a day in a
 * locked payroll period. While off, `detectShift` returns null before touching the database beyond
 * the cached settings.
 */
import type { Prisma } from '@prisma/client';

import { db } from '../../db.js';
import { addDateOnlyDays, addMinutes, formatZonedTime, timeOnDateOnly } from '../../time.js';
import { appliesOn, isLockedDay, shiftLeaveSettings } from './settings.js';

export interface DetectCandidate {
  shiftId: number;
  code: string;
  start: Date;
}

export type DetectChoice =
  | { shiftId: number; code: string; diffMinutes: number; reason: 'nearest' }
  | { shiftId: null; code: null; diffMinutes: number | null; reason: 'outOfTolerance' };

/** Signed minutes from `from` to `to`: positive when `to` is later. */
export function signedMinutes(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / 60_000);
}

/**
 * The candidate nearest the first scan, within the tolerance.
 *
 * On a tie the later shift wins: somebody scanning at 07:30 between a 07:00 and an 08:00 start is
 * more likely early for the second than half an hour late for the first, and the generous reading
 * is the one that does not mark them late.
 */
export function chooseShift(firstPunch: Date, candidates: DetectCandidate[], toleranceMinutes: number): DetectChoice {
  let best: { candidate: DetectCandidate; diff: number } | null = null;
  for (const candidate of candidates) {
    const diff = signedMinutes(candidate.start, firstPunch);
    if (
      best === null ||
      Math.abs(diff) < Math.abs(best.diff) ||
      (Math.abs(diff) === Math.abs(best.diff) && candidate.start > best.candidate.start)
    ) {
      best = { candidate, diff };
    }
  }
  if (best === null || Math.abs(best.diff) > toleranceMinutes) {
    return { shiftId: null, code: null, diffMinutes: best?.diff ?? null, reason: 'outOfTolerance' };
  }
  return { shiftId: best.candidate.shiftId, code: best.candidate.code, diffMinutes: best.diff, reason: 'nearest' };
}

/** `P 07:00 (+5), M 14:00 (-415)`: the candidates as the supervisor reads them. */
export function describeCandidates(firstPunch: Date, candidates: DetectCandidate[], timeZone: string): string {
  return candidates
    .map((candidate) => {
      const diff = signedMinutes(candidate.start, firstPunch);
      return `${candidate.code} ${formatZonedTime(candidate.start, timeZone)} (${diff >= 0 ? '+' : ''}${String(diff)})`;
    })
    .join(', ')
    .slice(0, 255);
}

type PatternWithBlocks = Prisma.WorkPatternGetPayload<{ include: { timeBlocks: true } }>;

export interface DetectedShift {
  shiftId: number;
  workPattern: PatternWithBlocks;
}

/**
 * The detected shift for one person's day, or null to keep the default pattern.
 *
 * Called by the engine only for a day with no roster entry at all. Scans the window from the
 * earliest candidate start less the tolerance to the latest start plus it, skipping any scan the
 * previous day's record already used as its check-out (the end of last night's shift is not the
 * start of today's).
 */
export async function detectShift(staffId: number, day: Date, timeZone: string): Promise<DetectedShift | null> {
  const settings = await shiftLeaveSettings();
  if (!appliesOn(settings.autoShiftEnabled, settings.autoShiftFrom, day)) return null;

  const prisma = db();
  const member = await prisma.shiftDetectMember.findUnique({
    where: { staffId },
    include: { group: { include: { shifts: true } } },
  });
  if (!member || !member.group.active || member.group.shifts.length === 0) return null;
  if (await isLockedDay(day)) return null;

  const shifts = await prisma.shift.findMany({
    where: { id: { in: member.group.shifts.map((row) => row.shiftId) }, active: true },
    include: { workPattern: { include: { timeBlocks: true } } },
    orderBy: { id: 'asc' },
  });
  const candidates: Array<DetectCandidate & { pattern: PatternWithBlocks }> = [];
  for (const shift of shifts) {
    const first = [...shift.workPattern.timeBlocks].sort((a, b) => a.blockOrder - b.blockOrder)[0];
    if (!first) continue;
    candidates.push({
      shiftId: shift.id,
      code: shift.code,
      start: timeOnDateOnly(day, first.startTime, timeZone),
      pattern: shift.workPattern,
    });
  }
  if (candidates.length === 0) return null;

  const tolerance = member.group.toleranceMinutes;
  const starts = candidates.map((candidate) => candidate.start.getTime());
  const windowStart = addMinutes(new Date(Math.min(...starts)), -tolerance);
  const windowEnd = addMinutes(new Date(Math.max(...starts)), tolerance);

  const previous = await prisma.attendanceRecord.findUnique({
    where: { staffId_workDate: { staffId, workDate: addDateOnlyDays(day, -1) } },
    select: { checkOutAt: true },
  });
  const usedByYesterday = previous?.checkOutAt != null && previous.checkOutAt >= windowStart ? previous.checkOutAt : null;
  const firstPunch = await prisma.punch.findFirst({
    where: {
      staffId,
      suppressed: false,
      punchAt: usedByYesterday === null ? { gte: windowStart, lte: windowEnd } : { gt: usedByYesterday, lte: windowEnd },
    },
    orderBy: { punchAt: 'asc' },
    select: { punchAt: true },
  });
  if (!firstPunch) return null;

  const choice = chooseShift(firstPunch.punchAt, candidates, tolerance);
  const data = {
    groupId: member.groupId,
    shiftId: choice.shiftId,
    reason: choice.reason,
    firstPunchAt: firstPunch.punchAt,
    diffMinutes: choice.diffMinutes,
    candidates: describeCandidates(firstPunch.punchAt, candidates, timeZone),
  };
  await prisma.shiftDetection.upsert({
    where: { staffId_workDate: { staffId, workDate: day } },
    create: { staffId, workDate: day, ...data },
    update: data,
  });

  if (choice.shiftId === null) return null;
  const chosen = candidates.find((candidate) => candidate.shiftId === choice.shiftId)!;
  return { shiftId: chosen.shiftId, workPattern: chosen.pattern };
}
