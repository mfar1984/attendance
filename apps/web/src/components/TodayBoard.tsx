import { Pencil } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatShortTime, formatTime } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';
import { CorrectionDialog } from './CorrectionDialog';
import { Feedback } from './Dialog';
import {
  ChipBar,
  FilterRow,
  PanelBody,
  PanelFooter,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from './RecordPanel';
import { useDuration } from '../lib/duration';

type State = 'notArrived' | 'in' | 'out';

interface TodayRow {
  staffId: number;
  employeeNo: string;
  name: string;
  department: string | null;
  shift: string | null;
  scheduledStart: string | null;
  firstScan: string | null;
  lastScan: string | null;
  scans: number;
  state: State;
  overdueMinutes: number;
  /** `am` or `pm` when half of today is on approved leave; the start already allows for it. */
  leaveHalf: 'am' | 'pm' | null;
}

interface TodayView {
  date: string;
  generatedAt: string;
  holiday: string | null;
  expected: number;
  offToday: number;
  counts: { notArrived: number; in: number; out: number; overdue: number };
  total: number;
  rows: TodayRow[];
}

/**
 * Who is expected today and where each of them stands: not here yet, in, or out.
 *
 * `refreshKey` changes whenever a scan arrives on the live stream, so somebody who has just
 * scanned moves out of "not here yet" without the page being reloaded.
 */
export function TodayBoard({ refreshKey }: { refreshKey: number }): ReactNode {
  const { formatMinutes } = useDuration();
  const { t } = useLabels();
  const { can } = useAuth();
  const [view, setView] = useState<TodayView | null>(null);
  const [state, setState] = useState<State>('notArrived');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({ state, page: String(page), pageSize: String(pageSize) });
      if (search.trim() !== '') query.set('search', search.trim());
      setView(await api.get<TodayView>(`/api/attendance/today?${query.toString()}`));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('today.error'));
    } finally {
      setLoading(false);
    }
  }, [state, search, page, pageSize, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 250);
    return () => clearTimeout(timer);
  }, [load, refreshKey]);

  // "Not here yet" grows stale by the minute even when nobody scans.
  useEffect(() => {
    const timer = setInterval(() => void load(), 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const counts = view?.counts ?? { notArrived: 0, in: 0, out: 0, overdue: 0 };

  return (
    <>
      <PanelSection
        title={<T k="today.expected" vars={{ count: view?.expected ?? 0 }} />}
        subtitle={
          view !== null && view.offToday > 0 ? (
            <T k="today.off" vars={{ count: view.offToday }} />
          ) : (
            <T k="today.subtitle" />
          )
        }
      />

      {view?.holiday != null && (
        <PanelBody className="pb-0">
          <PanelNote tone="info">
            <T k="today.holiday" vars={{ name: view.holiday }} />
          </PanelNote>
        </PanelBody>
      )}

      <ChipBar
        active={state}
        onChange={(id) => {
          // One of the three is always chosen: there is no "all" list of five thousand people.
          if (id !== undefined) {
            setState(id as State);
            setPage(1);
          }
        }}
        chips={[
          { id: 'notArrived', label: <T k="today.chip.notArrived" />, count: counts.notArrived, dot: 'bg-rose-500' },
          { id: 'in', label: <T k="today.chip.in" />, count: counts.in, dot: 'bg-emerald-500' },
          { id: 'out', label: <T k="today.chip.out" />, count: counts.out, dot: 'bg-slate-400' },
        ]}
      />

      <FilterRow
        search={search}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
        placeholder={t('today.search')}
        dirty={search !== ''}
        onReset={() => {
          setSearch('');
          setPage(1);
        }}
      />

      {error !== null && (
        <PanelBody className="pb-0">
          <Feedback error={error} />
        </PanelBody>
      )}

      <RecordTable
        framed
        loading={loading && view === null}
        rowCount={view?.rows.length ?? 0}
        empty={<T k={state === 'notArrived' ? 'today.empty.notArrived' : 'today.empty.other'} />}
        columns={[
          { header: <T k="today.column.staff" /> },
          { header: <T k="today.column.department" />, width: 'w-44' },
          { header: <T k="today.column.start" />, width: 'w-24' },
          { header: <T k="today.column.in" />, width: 'w-28' },
          { header: <T k="today.column.out" />, width: 'w-28' },
          { header: <T k="today.column.note" />, width: 'w-40' },
          { header: '', width: 'w-12' },
        ]}
      >
        {(view?.rows ?? []).map((row) => (
          <tr key={row.staffId} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.name}</span>
              <span className="block font-mono text-[11px] text-slate-400">{row.employeeNo}</span>
              {row.leaveHalf !== null && (
                <span className="block text-[10px] text-amber-700">
                  <T k={row.leaveHalf === 'am' ? 'roster.cell.halfLeave.am' : 'roster.cell.halfLeave.pm'} />
                </span>
              )}
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{row.department ?? '—'}</td>
            <td className="px-2 py-2.5 font-mono text-xs tabular-nums text-slate-500">
              {formatShortTime(row.scheduledStart)}
            </td>
            <td className="px-2 py-2.5 font-mono text-xs tabular-nums text-slate-800">
              {formatTime(row.firstScan)}
            </td>
            <td className="px-2 py-2.5 font-mono text-xs tabular-nums text-slate-800">
              {formatTime(row.lastScan)}
            </td>
            <td className="px-2 py-2.5 text-xs">
              {row.overdueMinutes > 0 ? (
                <span className="font-medium text-rose-700">
                  <T k="today.overdue" vars={{ duration: formatMinutes(row.overdueMinutes) }} />
                </span>
              ) : row.state === 'notArrived' ? (
                <span className="text-slate-400">
                  <T k="today.notYetDue" />
                </span>
              ) : row.scans > 2 ? (
                <span className="text-slate-500">
                  <T k="today.scans" vars={{ count: row.scans }} />
                </span>
              ) : null}
            </td>
            <td className="px-2 py-2.5 pr-4">
              <RowActions>
                <RowAction
                  icon={<Pencil className="size-4" aria-hidden />}
                  label={t('records.action.correct')}
                  tone="edit"
                  onClick={() => setCorrecting(row.staffId)}
                />
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      <PanelFooter
        shown={view?.rows.length ?? 0}
        total={view?.total ?? 0}
        page={page}
        pageSize={pageSize}
        generatedAt={view?.generatedAt ?? null}
        loading={loading}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        onRefresh={() => void load()}
      />

      {correcting !== null && view !== null && (
        <CorrectionDialog
          staffId={correcting}
          date={view.date}
          canEdit={can('attendance.records', 'edit')}
          onClose={() => setCorrecting(null)}
          onChanged={() => void load()}
        />
      )}
    </>
  );
}
