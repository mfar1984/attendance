import { Ban, Plus, RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { api } from '../lib/api';
import { cn } from '../lib/cn';
import { STATUS_LABELS, formatDateOnly, formatDateTime, formatTime } from '../lib/operations-api';
import { T, TEnum, useLabels } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { Badge, Button, Field } from './ui';

interface DayPunch {
  id: number;
  punchAt: string;
  source: string;
  device: string | null;
  state: 'counted' | 'excluded' | 'duplicate';
  note: string | null;
  by: string | null;
  changedAt: string | null;
}

interface DayView {
  staff: { id: number; employeeNo: string; fullName: string };
  workDate: string;
  today: string;
  lockedBy: string | null;
  record: { status: string; checkInAt: string | null; checkOutAt: string | null } | null;
  punches: DayPunch[];
}

/**
 * One person's day, with the scans it is computed from, and the two things that can be done
 * to them: add a scan the terminal never recorded, or leave one out.
 *
 * The record itself has no fields to type into. It is recomputed from the scans after every
 * change, so a correction goes through the same rules as everybody else's day, and what the
 * dialog shows afterwards is what the report will show.
 */
export function CorrectionDialog({
  staffId,
  date,
  canEdit,
  onClose,
  onChanged,
}: {
  staffId: number;
  /** The work date, `YYYY-MM-DD`. */
  date: string;
  canEdit: boolean;
  onClose: () => void;
  /** Called after each change, so the list behind can refresh. */
  onChanged: () => void;
}): ReactNode {
  const { t } = useLabels();
  const [view, setView] = useState<DayView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [time, setTime] = useState('');
  const [nextDay, setNextDay] = useState(false);
  const [reason, setReason] = useState('');
  // The punch being excluded or restored, which needs its own reason before it happens.
  const [pending, setPending] = useState<DayPunch | null>(null);
  const [pendingReason, setPendingReason] = useState('');

  const load = useCallback(async () => {
    try {
      setView(await api.get<DayView>(`/api/attendance/day?staffId=${String(staffId)}&date=${date}`));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('correction.error'));
    }
  }, [staffId, date, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function run(action: () => Promise<DayView>): Promise<boolean> {
    setBusy(true);
    try {
      setView(await action());
      setError(null);
      onChanged();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('correction.error'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(): Promise<void> {
    const done = await run(() =>
      api.post<DayView>('/api/attendance/day/punches', {
        staffId,
        date,
        punchDate: nextDay ? addDay(date) : date,
        time,
        reason,
      }),
    );
    if (done) {
      setTime('');
      setNextDay(false);
      setReason('');
    }
  }

  async function settle(): Promise<void> {
    if (pending === null) return;
    const done = await run(() =>
      api.post<DayView>(`/api/attendance/punches/${String(pending.id)}/exclusion`, {
        excluded: pending.state !== 'excluded',
        date,
        reason: pendingReason,
      }),
    );
    if (done) {
      setPending(null);
      setPendingReason('');
    }
  }

  const locked = view?.lockedBy ?? null;
  const editable = canEdit && locked === null;

  return (
    <Dialog
      title={<T k="correction.title" />}
      titleText={t('correction.title')}
      description={
        view === null ? undefined : (
          <>
            {view.staff.fullName} · {view.staff.employeeNo} · {formatDateOnly(view.workDate)}
          </>
        )
      }
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4 pb-2">
        <Feedback error={error} />

        {locked !== null && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <T k="correction.locked" vars={{ period: locked }} />
          </p>
        )}

        {view !== null && (
          <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm">
            <Summary label={<T k="correction.summary.in" />} value={formatTime(view.record?.checkInAt ?? null)} />
            <Summary label={<T k="correction.summary.out" />} value={formatTime(view.record?.checkOutAt ?? null)} />
            <Summary
              label={<T k="correction.summary.status" />}
              value={
                view.record === null ? (
                  <T k="correction.summary.none" />
                ) : (
                  <TEnum k={STATUS_LABELS[view.record.status]} fallback={view.record.status} />
                )
              }
            />
          </div>
        )}

        <div>
          <h3 className="mb-1.5 text-sm font-semibold text-slate-700">
            <T k="correction.scans.title" />
          </h3>
          {view !== null && view.punches.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-3 py-4 text-center text-sm text-slate-500">
              <T k="correction.scans.none" />
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {(view?.punches ?? []).map((punch) => (
                <li key={punch.id} className="flex items-start gap-3 px-3 py-2">
                  <span
                    className={cn(
                      'w-20 shrink-0 font-mono text-sm tabular-nums',
                      punch.state === 'counted' ? 'text-slate-800' : 'text-slate-400 line-through',
                    )}
                  >
                    {formatTime(punch.punchAt)}
                  </span>
                  <span className="min-w-0 flex-1 text-xs text-slate-600">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={punch.source === 'manual' ? 'info' : 'neutral'}>
                        {punch.source === 'manual' ? (
                          <T k="correction.source.manual" />
                        ) : punch.source === 'app' ? (
                          <T k="mobile.source.app" />
                        ) : (
                          (punch.device ?? <T k="correction.source.terminal" />)
                        )}
                      </Badge>
                      {punch.state === 'excluded' && (
                        <Badge tone="warning">
                          <T k="correction.state.excluded" />
                        </Badge>
                      )}
                      {punch.state === 'duplicate' && (
                        <Badge tone="neutral">
                          <T k="correction.state.duplicate" />
                        </Badge>
                      )}
                    </span>
                    {punch.note !== null && <span className="mt-1 block text-slate-700">{punch.note}</span>}
                    {punch.by !== null && (
                      <span className="block text-slate-400">
                        {punch.by}
                        {punch.changedAt !== null && ` · ${formatDateTime(punch.changedAt)}`}
                      </span>
                    )}
                  </span>
                  {editable && punch.state !== 'duplicate' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setPending(punch);
                        setPendingReason('');
                      }}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                    >
                      {punch.state === 'excluded' ? (
                        <>
                          <RotateCcw className="size-3.5" aria-hidden />
                          <T k="correction.action.restore" />
                        </>
                      ) : (
                        <>
                          <Ban className="size-3.5" aria-hidden />
                          <T k="correction.action.exclude" />
                        </>
                      )}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        {pending !== null && (
          <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm text-amber-900">
              <T
                k={pending.state === 'excluded' ? 'correction.confirm.restore' : 'correction.confirm.exclude'}
                vars={{ time: formatTime(pending.punchAt) }}
              />
            </p>
            <Field
              label={<T k="correction.reason" />}
              value={pendingReason}
              onChange={(event) => setPendingReason(event.target.value)}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPending(null)} disabled={busy}>
                <T k="correction.cancel" />
              </Button>
              <Button onClick={() => void settle()} disabled={busy || pendingReason.trim().length < 3}>
                <T k={pending.state === 'excluded' ? 'correction.action.restore' : 'correction.action.exclude'} />
              </Button>
            </div>
          </div>
        )}

        {editable && pending === null && (
          <div className="space-y-3 rounded-lg border border-slate-200 p-3">
            <h3 className="text-sm font-semibold text-slate-700">
              <T k="correction.add.title" />
            </h3>
            <div className="grid gap-3 sm:grid-cols-[9rem_1fr]">
              <Field
                label={<T k="correction.add.time" />}
                type="time"
                value={time}
                onChange={(event) => setTime(event.target.value)}
              />
              <Field
                label={<T k="correction.reason" />}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                hint={<T k="correction.reason.hint" />}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={nextDay}
                onChange={(event) => setNextDay(event.target.checked)}
                className="size-4 rounded border-slate-300"
              />
              <T k="correction.add.nextDay" />
            </label>
            <div className="flex justify-end">
              <Button onClick={() => void add()} disabled={busy || time === '' || reason.trim().length < 3}>
                <Plus className="size-4" aria-hidden />
                <T k="correction.add.submit" />
              </Button>
            </div>
          </div>
        )}

        {!canEdit && (
          <p className="text-xs text-slate-500">
            <T k="correction.readOnly" />
          </p>
        )}
      </div>
      <DialogFooter onClose={onClose} closeLabel={<T k="correction.close" />} />
    </Dialog>
  );
}

function Summary({ label, value }: { label: ReactNode; value: ReactNode }): ReactNode {
  return (
    <div>
      <span className="block text-[11px] font-semibold tracking-wide text-slate-500 uppercase">{label}</span>
      <span className="font-mono text-sm tabular-nums text-slate-800">{value}</span>
    </div>
  );
}

function addDay(key: string): string {
  const value = new Date(`${key}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}
