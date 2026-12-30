import { useState, type ReactNode } from 'react';

import { Badge, StatTile } from '../../components/ui';
import { api } from '../../lib/api';
import { useDuration } from '../../lib/duration';
import { STATUS_LABELS, STATUS_TONES, formatDateOnly, formatShortTime } from '../../lib/operations-api';
import { T, TEnum, useLabels } from '../../lib/translation';
import { EmptyRow, LoadState, SelfCard, SelfPage, useLoad } from './shared';

interface OwnDay {
  workDate: string;
  status: string;
  shiftName: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  workedMinutes: number | null;
  lateMinutes: number | null;
  earlyLeaveMinutes: number | null;
  overtimeMinutes: number | null;
}

interface OwnSummary {
  summary: {
    scheduledDays: number;
    presentDays: number;
    lateDays: number;
    absentDays: number;
    leaveDays: number;
    lateMinutes: number;
    workedMinutes: number;
  } | null;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** The first and last day of a `YYYY-MM`, the last capped at today for the current month. */
function bounds(month: string): { from: string; to: string } {
  const [year, mon] = month.split('-').map(Number) as [number, number];
  const last = new Date(year, mon, 0).getDate();
  const now = new Date();
  const thisMonth = now.getFullYear() === year && now.getMonth() + 1 === mon;
  return {
    from: `${month}-01`,
    to: `${month}-${pad(thisMonth ? now.getDate() : last)}`,
  };
}

/** Kehadiran Saya: the person's own days for a month, newest first. */
export function MyAttendancePage(): ReactNode {
  const { t } = useLabels();
  const { formatMinutes } = useDuration();
  const now = new Date();
  const [month, setMonth] = useState(`${String(now.getFullYear())}-${pad(now.getMonth() + 1)}`);
  const { from, to } = bounds(month);

  const view = useLoad(
    async () => {
      const [days, summary] = await Promise.all([
        api.get<{ rows: OwnDay[] }>(`/api/saya/kehadiran?dari=${from}&hingga=${to}`),
        api.get<OwnSummary>(`/api/saya/kehadiran/ringkasan?dari=${from}&hingga=${to}`),
      ]);
      return { rows: days.rows, summary: summary.summary };
    },
    [from, to],
  );

  return (
    <SelfPage>
      <div className="flex flex-wrap items-end gap-3 px-1">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-700">
            <T k="my.attendance.month" />
          </span>
          <input
            type="month"
            value={month}
            max={`${String(now.getFullYear())}-${pad(now.getMonth() + 1)}`}
            onChange={(event) => {
              if (event.target.value.length === 7) setMonth(event.target.value);
            }}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <p className="pb-2 text-xs text-slate-500">
          {formatDateOnly(from)} – {formatDateOnly(to)}
        </p>
      </div>

      <LoadState loading={view.loading && view.data === null} error={view.error} />

      {view.data !== null && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={<T k="my.home.present" />} value={String(view.data.summary?.presentDays ?? 0)} />
            <StatTile
              label={<T k="my.home.late" />}
              value={String(view.data.summary?.lateDays ?? 0)}
              tone={(view.data.summary?.lateDays ?? 0) > 0 ? 'warning' : 'neutral'}
              hint={
                (view.data.summary?.lateMinutes ?? 0) > 0
                  ? t('my.attendance.lateTotal', { time: formatMinutes(view.data.summary?.lateMinutes ?? 0) })
                  : undefined
              }
            />
            <StatTile
              label={<T k="my.home.absent" />}
              value={String(view.data.summary?.absentDays ?? 0)}
              tone={(view.data.summary?.absentDays ?? 0) > 0 ? 'danger' : 'neutral'}
            />
            <StatTile label={<T k="my.attendance.leave" />} value={String(view.data.summary?.leaveDays ?? 0)} />
          </div>

          <SelfCard title={<T k="my.attendance.days" />} subtitle={<T k="my.attendance.daysHint" />}>
            <ul className="divide-y divide-slate-100">
              {view.data.rows.length === 0 && (
                <EmptyRow>
                  <T k="my.attendance.none" />
                </EmptyRow>
              )}
              {view.data.rows.map((row) => (
                <li key={row.workDate} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-2.5 sm:grid-cols-[8rem_1fr_auto] md:px-5">
                  <div>
                    <p className="text-sm font-medium text-slate-800 tabular-nums">{formatDateOnly(row.workDate)}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(`${row.workDate}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long' })}
                    </p>
                  </div>
                  <div className="order-3 col-span-2 flex flex-wrap gap-x-4 text-xs text-slate-600 sm:order-none sm:col-span-1">
                    {/* A rest day or a day of leave has no times; a row of dashes would only be noise. */}
                    {(row.checkInAt !== null || row.checkOutAt !== null) && (
                      <>
                        <span>
                          <T k="my.attendance.in" />: <span className="tabular-nums">{formatShortTime(row.checkInAt)}</span>
                        </span>
                        <span>
                          <T k="my.attendance.out" />: <span className="tabular-nums">{formatShortTime(row.checkOutAt)}</span>
                        </span>
                      </>
                    )}
                    {row.workedMinutes !== null && row.workedMinutes > 0 && (
                      <span>
                        <T k="my.attendance.worked" />: <span className="tabular-nums">{formatMinutes(row.workedMinutes)}</span>
                      </span>
                    )}
                    {row.lateMinutes !== null && row.lateMinutes > 0 && (
                      <span className="text-amber-700">
                        <T k="my.attendance.lateBy" vars={{ time: formatMinutes(row.lateMinutes) }} />
                      </span>
                    )}
                  </div>
                  <div className="justify-self-end">
                    <Badge tone={STATUS_TONES[row.status] ?? 'neutral'}>
                      <TEnum k={STATUS_LABELS[row.status]} fallback={row.status} />
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </SelfCard>
        </>
      )}
    </SelfPage>
  );
}
