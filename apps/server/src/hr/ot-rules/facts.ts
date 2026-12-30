/**
 * An attendance record turned into what the overtime rules read: overtime as time on the clock.
 *
 * Import-free; the caller supplies the record and local midnight of its work date.
 *
 * The engine (`attendance/engine.ts`) measures a block's overtime as the time from the block's end
 * to the check-out, so the overtime of a block is exactly `[check-out − overtime, check-out)`. That
 * is rebuilt here rather than re-derived from the schedule: an afternoon-leave day moves where
 * overtime starts, and the record already holds the result.
 */
import type { Interval } from './timeline.js';

export interface RecordBlock {
  blockOrder: number;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  overtimeMinutes: number;
}

export interface RecordFacts {
  lateMinutes: number;
  scheduledEnd: Date | null;
  checkOutAt: Date | null;
  blocks: RecordBlock[];
}

/** Whole minutes from `midnight` to `instant`; negative before it. */
export function relMinutes(instant: Date, midnight: Date): number {
  return Math.round((instant.getTime() - midnight.getTime()) / 60_000);
}

/**
 * Minutes checked in before the first block's start, or 0.
 *
 * Only the first block: arriving early for the second half of a split shift is coming back from
 * the break early, not working before the shift. Below `minimum` it counts as none — arriving a
 * few minutes early is punctuality, not overtime.
 *
 * The engine only accepts a check-in inside the block's "grace before" window, so early time can
 * never be longer than that window. Somebody who regularly starts much earlier needs that window
 * widened on the work pattern.
 */
export function earlyMinutesOf(blocks: readonly RecordBlock[], minimum: number): number {
  const first = [...blocks].sort((a, b) => a.blockOrder - b.blockOrder)[0];
  if (first?.checkInAt == null || first.scheduledStart == null) return 0;
  const early = Math.round((first.scheduledStart.getTime() - first.checkInAt.getTime()) / 60_000);
  if (early <= 0) return 0;
  return early >= Math.max(1, minimum) ? early : 0;
}

/** The day's overtime stretches, its early stretch, and where later minutes would continue. */
export function dayTimeline(
  record: RecordFacts | null,
  midnight: Date,
  earlyMinimum: number,
): { afterShift: Interval[]; early: Interval | null; anchor: number | null; lateMinutes: number } {
  if (record === null) return { afterShift: [], early: null, anchor: null, lateMinutes: 0 };
  const blocks = [...record.blocks].sort((a, b) => a.blockOrder - b.blockOrder);

  const afterShift: Interval[] = [];
  for (const block of blocks) {
    if (block.overtimeMinutes <= 0 || block.checkOutAt === null) continue;
    const end = relMinutes(block.checkOutAt, midnight);
    afterShift.push([end - block.overtimeMinutes, end]);
  }

  const earlyMinutes = earlyMinutesOf(blocks, earlyMinimum);
  const first = blocks[0];
  const early: Interval | null =
    earlyMinutes > 0 && first?.scheduledStart != null
      ? [relMinutes(first.scheduledStart, midnight) - earlyMinutes, relMinutes(first.scheduledStart, midnight)]
      : null;

  const lastEnd = blocks.at(-1)?.scheduledEnd ?? record.scheduledEnd;
  const anchor =
    afterShift.at(-1)?.[1] ??
    (lastEnd !== null ? relMinutes(lastEnd, midnight) : null) ??
    (record.checkOutAt !== null ? relMinutes(record.checkOutAt, midnight) : null);

  return { afterShift, early, anchor, lateMinutes: Math.max(0, record.lateMinutes) };
}
