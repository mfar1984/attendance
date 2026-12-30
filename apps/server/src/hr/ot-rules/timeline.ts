/**
 * Overtime as stretches of time, in whole minutes from local midnight of the work date.
 *
 * Import-free, so every rule built on it runs without a database.
 *
 * The overtime rules need to know *when* the minutes were, not only how many: a dinner break
 * comes out of a window on the clock, and the after-midnight rate applies to the minutes past
 * 00:00. So a day's overtime is held as a list of half-open intervals `[start, end)`, and each
 * rule removes minutes from a definite place in it — the start, the end, or a window. Counting
 * minutes alone would make "which minutes were after midnight" unanswerable once anything had
 * been taken away.
 *
 * Minute 0 is 00:00 on the work date, 1440 is 00:00 the next day. A shift that started the
 * evening before never occurs (the engine files a night shift under the date it started), so
 * negative values appear only as the deliberately unplaceable position in `FLOATING_START`.
 */

/** `[start, end)` in minutes, `start < end`. */
export type Interval = readonly [number, number];

/** Midnight at the end of the work date. */
export const NEXT_MIDNIGHT = 1440;

/**
 * Where minutes with no known time of day are put.
 *
 * Far before any clock window, so no time-of-day rule (dinner, after midnight) can ever touch
 * them. Only used when the attendance record has no times at all to anchor a claim to.
 */
export const FLOATING_START = -100_000;

/** Sorted, merged, empty pieces dropped. Every function here returns this shape. */
export function normalise(list: readonly Interval[]): Interval[] {
  const sorted = list
    .filter(([start, end]) => Number.isFinite(start) && Number.isFinite(end) && end > start)
    .map(([start, end]) => [Math.round(start), Math.round(end)] as const)
    .filter(([start, end]) => end > start)
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last !== undefined && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

export function total(list: readonly Interval[]): number {
  return list.reduce((sum, [start, end]) => sum + (end - start), 0);
}

/** The first `minutes` of the list, in time order. */
export function takeFirst(list: readonly Interval[], minutes: number): Interval[] {
  const result: Interval[] = [];
  let left = Math.max(0, Math.floor(minutes));
  for (const [start, end] of normalise(list)) {
    if (left <= 0) break;
    const length = Math.min(end - start, left);
    result.push([start, start + length]);
    left -= length;
  }
  return result;
}

/** The last `minutes` of the list, in time order. */
export function takeLast(list: readonly Interval[], minutes: number): Interval[] {
  const result: Interval[] = [];
  let left = Math.max(0, Math.floor(minutes));
  for (const [start, end] of [...normalise(list)].reverse()) {
    if (left <= 0) break;
    const length = Math.min(end - start, left);
    result.unshift([end - length, end]);
    left -= length;
  }
  return result;
}

/** Everything except the first `minutes`. */
export function removeFirst(list: readonly Interval[], minutes: number): Interval[] {
  return takeLast(list, Math.max(0, total(normalise(list)) - Math.max(0, Math.floor(minutes))));
}

/** Everything except the last `minutes`. */
export function removeLast(list: readonly Interval[], minutes: number): Interval[] {
  return takeFirst(list, Math.max(0, total(normalise(list)) - Math.max(0, Math.floor(minutes))));
}

/** Everything outside `[from, to)`. */
export function removeRange(list: readonly Interval[], from: number, to: number): Interval[] {
  if (!(to > from)) return normalise(list);
  const result: Interval[] = [];
  for (const [start, end] of normalise(list)) {
    if (end <= from || start >= to) {
      result.push([start, end]);
      continue;
    }
    if (start < from) result.push([start, from]);
    if (end > to) result.push([to, end]);
  }
  return normalise(result);
}

/** `minutes` more, straight after the last minute (or from `anchor` when the list is empty). */
export function extendEnd(list: readonly Interval[], minutes: number, anchor: number): Interval[] {
  const extra = Math.max(0, Math.floor(minutes));
  if (extra === 0) return normalise(list);
  const clean = normalise(list);
  const last = clean.at(-1);
  if (last === undefined) return [[anchor, anchor + extra]];
  return normalise([...clean.slice(0, -1), [last[0], last[1] + extra]]);
}

/** Minutes of the list at or after `instant`. */
export function minutesFrom(list: readonly Interval[], instant: number): number {
  return normalise(list).reduce(
    (sum, [start, end]) => sum + (end <= instant ? 0 : end - Math.max(start, instant)),
    0,
  );
}

/** Whether every minute of `[from, to)` is in the list. */
export function covers(list: readonly Interval[], from: number, to: number): boolean {
  if (!(to > from)) return false;
  return normalise(list).some(([start, end]) => start <= from && end >= to);
}

/** `HH:mm` to minutes after midnight, or null when it is not a valid clock time. */
export function clockMinutes(value: string | null | undefined): number | null {
  if (typeof value !== 'string') return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  if (match === null) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Minutes after midnight as `HH:mm`, wrapping past 24:00 (used for labels only). */
export function clockText(minutes: number): string {
  const wrapped = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  return `${String(hours).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}
