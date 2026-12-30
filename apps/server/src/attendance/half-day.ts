import type { HalfDay } from '@attendance/shared';

import { addMinutes, minutesBetween } from '../time.js';

/** The fields of a scheduled block this needs; the engine's own block type carries more. */
export interface HalfDayBlock {
  start: Date;
  end: Date;
  breakMinutes: number;
  graceBefore: number;
  graceAfter: number;
  /** Overtime counts only after this instant. Absent means the block's own end. */
  overtimeFrom?: Date;
}

/**
 * The middle of a working day: halfway between the first block's start and the last block's end,
 * to the minute. 08:00–17:00 splits at 12:30; 08:00–12:00 plus 13:00–17:00 splits in the lunch gap.
 */
export function middleOfDay(blocks: HalfDayBlock[]): Date | null {
  const first = blocks[0];
  const last = blocks.at(-1);
  if (!first || !last) return null;
  const halfSpan = Math.round((last.end.getTime() - first.start.getTime()) / 2 / 60_000);
  return addMinutes(first.start, halfSpan);
}

/**
 * The blocks still worked on a day with its morning (`am`) or afternoon (`pm`) on leave.
 *
 * The day is split at its middle. Morning leave keeps what is after it and afternoon leave what is
 * before; a block the middle falls inside is cut there, its break shortened in proportion.
 *
 * The scan windows of the whole day are kept. Somebody on morning leave who comes in at 11:00 is
 * at work, not absent because the afternoon's grace window opens at 12:15 — so the first block
 * still accepts scans from where the day's own window opened. Somebody on afternoon leave who
 * stays to 17:00 is matched the same way at the other end, and that stay is not overtime:
 * overtime still starts at the day's own end.
 *
 * Lateness and early leave are measured against the half that is worked, which is the point.
 */
export function blocksForHalfDay<T extends HalfDayBlock>(blocks: T[], half: HalfDay): T[] {
  const middle = middleOfDay(blocks);
  const first = blocks[0];
  const last = blocks.at(-1);
  if (middle === null || !first || !last) return blocks;

  const dayWindowStart = addMinutes(first.start, -first.graceBefore);
  const dayWindowEnd = addMinutes(last.end, last.graceAfter);

  const kept: T[] = [];
  for (const block of blocks) {
    if (half === 'am') {
      if (block.end <= middle) continue;
      kept.push(cut(block, block.start < middle ? middle : block.start, block.end));
    } else {
      if (block.start >= middle) continue;
      kept.push(cut(block, block.start, block.end > middle ? middle : block.end));
    }
  }
  if (kept.length === 0) return kept;

  if (half === 'am') {
    const opening = kept[0]!;
    kept[0] = {
      ...opening,
      graceBefore: Math.max(opening.graceBefore, minutesBetween(dayWindowStart, opening.start)),
    };
  } else {
    const closing = kept.at(-1)!;
    kept[kept.length - 1] = {
      ...closing,
      graceAfter: Math.max(closing.graceAfter, minutesBetween(closing.end, dayWindowEnd)),
      overtimeFrom: last.overtimeFrom ?? last.end,
    };
  }
  return kept;
}

function cut<T extends HalfDayBlock>(block: T, start: Date, end: Date): T {
  if (start.getTime() === block.start.getTime() && end.getTime() === block.end.getTime()) {
    return block;
  }
  const whole = minutesBetween(block.start, block.end);
  const part = minutesBetween(start, end);
  return {
    ...block,
    start,
    end,
    breakMinutes: whole > 0 ? Math.round((block.breakMinutes * part) / whole) : 0,
  };
}
