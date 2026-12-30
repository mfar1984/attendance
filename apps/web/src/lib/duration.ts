import { useMemo } from 'react';
import type { LabelKey } from '@attendance/shared';
import { useLabels, type LabelVars } from './translation';

/**
 * Lengths of time, in the reader's language.
 *
 * There used to be three formatters — one in each of `operations-api`, `justification-api` and
 * `reports-api` — and all three wrote the hour as a literal `j`, for jam. An English screen
 * then read "7j 6m overdue": the one word in the sentence the translation could not reach. The
 * shapes now come from `app.duration.*`, so the unit is translated like every other word.
 *
 * Templates rather than a unit letter, because a language may also order the parts differently.
 */

/** Renders one of the three shapes. In the app this is `t`; in a test it is a plain lookup. */
export type DurationRenderer = (key: LabelKey, vars: LabelVars) => string;

/**
 * What an empty duration shows.
 *
 * `dash` where nothing is the answer — no lateness, no overtime, no record — so a column of
 * zeros does not compete with the rows that have something. `zero` where a figure is always
 * expected, such as a period total, so "0m" reads as a measured nothing rather than a gap.
 */
export type EmptyDuration = 'dash' | 'zero';

export function formatDuration(
  minutes: number,
  render: DurationRenderer,
  empty: EmptyDuration = 'dash',
): string {
  // The engine stores whole minutes; rounding only protects the display from a stray fraction.
  const whole = Number.isFinite(minutes) ? Math.round(minutes) : 0;
  if (whole <= 0) return empty === 'dash' ? '—' : render('app.duration.m', { m: 0 });

  const h = Math.floor(whole / 60);
  const m = whole % 60;
  if (h === 0) return render('app.duration.m', { m });
  if (m === 0) return render('app.duration.h', { h });
  return render('app.duration.hm', { h, m });
}

/**
 * The two forms the screens use, bound to the reader's language.
 *
 * Named after the functions they replaced, so a component adds one line and its call sites
 * stay as they were.
 */
export function useDuration(): {
  /** Empty shows a dash: lateness, overtime, a day's worked time. */
  formatMinutes: (minutes: number) => string;
  /** Empty shows `0m`: period totals and figures that are always expected. */
  formatHours: (minutes: number) => string;
} {
  const { t } = useLabels();

  return useMemo(
    () => ({
      formatMinutes: (minutes: number) => formatDuration(minutes, t, 'dash'),
      formatHours: (minutes: number) => formatDuration(minutes, t, 'zero'),
    }),
    [t],
  );
}
