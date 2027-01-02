import { Award, Check, Eye, Pencil, Plus, Trash2, UserMinus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  ChipBar,
  FilterRow,
  PanelBody,
  PanelCard,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from '../components/RecordPanel';
import { RemoveDialog } from '../components/RemoveDialog';
import { StaffPicker } from '../components/StaffPicker';
import { InfoTip } from '../components/InfoTip';
import { Badge, Button, Field, SelectField, StatTile, TextArea } from '../components/ui';
import { useAuth } from '../lib/auth';
import {
  trainingApi,
  type AttendanceStatus,
  type CertificateRow,
  type CertificateState,
  type CourseInput,
  type SessionStatus,
  type StaffRef,
  type TrainingCourse,
  type TrainingReport,
  type TrainingSessionDetail,
  type TrainingSessionRow,
} from '../lib/hr4a-api';
import { formatDateOnly, todayIso } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

const SESSION_TONE: Record<SessionStatus, 'info' | 'success' | 'neutral'> = {
  scheduled: 'info',
  completed: 'success',
  cancelled: 'neutral',
};

export const STATE_TONE: Record<CertificateState, 'success' | 'warning' | 'danger' | 'neutral'> = {
  valid: 'success',
  expiring: 'warning',
  expired: 'danger',
  noExpiry: 'neutral',
};

const STATE_DOT: Record<CertificateState, string> = {
  valid: 'bg-emerald-500',
  expiring: 'border-2 border-slate-500',
  expired: 'bg-rose-500',
  noExpiry: 'bg-slate-300',
};

const ATTENDANCE: AttendanceStatus[] = ['registered', 'attended', 'absent', 'excused'];

function dateRange(from: string, to: string): string {
  return from.slice(0, 10) === to.slice(0, 10) ? formatDateOnly(from) : `${formatDateOnly(from)} – ${formatDateOnly(to)}`;
}

export function CertificateStateBadge({ state, daysLeft }: { state: CertificateState; daysLeft: number | null }): ReactNode {
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <Badge tone={STATE_TONE[state]}>
        <T k={`training.state.${state}`} />
      </Badge>
      {daysLeft !== null && (state === 'expiring' || state === 'expired') && (
        <span className="text-[13px] text-slate-500">
          <T k={daysLeft >= 0 ? 'training.daysLeft' : 'training.daysAgo'} vars={{ count: Math.abs(daysLeft) }} />
        </span>
      )}
    </span>
  );
}

/**
 * The error text for a failed request. Stable across renders (it changes only with the language),
 * because every loader below lists it as a dependency: a fresh function each render would refetch
 * on every render, for ever.
 */
function useMessage(): (cause: unknown) => string {
  const { t } = useLabels();
  return useCallback((cause: unknown) => (cause instanceof Error ? cause.message : t('app.error.save')), [t]);
}

// ===========================================================================
// Sessions
// ===========================================================================

export function TrainingSessionsPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<TrainingSessionRow[]>([]);
  const [chip, setChip] = useState<SessionStatus | undefined>('scheduled');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<TrainingSessionRow | 'new' | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const [all, setAll] = useState<TrainingSessionRow[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [filtered, everything] = await Promise.all([trainingApi.sessions({ status: chip }), trainingApi.sessions()]);
      setRows(filtered.items);
      setAll(everything.items);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [chip, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const result: Record<SessionStatus, number> = { scheduled: 0, completed: 0, cancelled: 0 };
    for (const row of all) result[row.status] += 1;
    return result;
  }, [all]);

  return (
    <PanelCard title={<T k="training.sessions.title" />} subtitle={<T k="training.sessions.subtitle" />}>
      <PanelSection
        title={<T k="training.session.count" vars={{ count: all.length }} />}
        action={
          can('hr.training', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="training.session.add" />
            </Button>
          ) : undefined
        }
      />
      <ChipBar
        chips={(['scheduled', 'completed', 'cancelled'] as const).map((status) => ({
          id: status,
          label: <T k={`training.session.status.${status}`} />,
          count: counts[status],
          dot: status === 'scheduled' ? 'bg-brand-600' : status === 'completed' ? 'bg-emerald-500' : 'bg-slate-300',
        }))}
        active={chip}
        onChange={(id) => setChip(id as SessionStatus | undefined)}
      />
      {(error !== null || notice !== null) && (
        <PanelBody>
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        loading={loading}
        rowCount={rows.length}
        empty={<T k="training.session.empty" />}
        columns={[
          { header: <T k="training.column.course" /> },
          { header: <T k="training.column.dates" />, width: 'w-48' },
          { header: <T k="training.column.place" />, width: 'w-44' },
          { header: <T k="training.column.people" />, width: 'w-32' },
          { header: <T k="panel.column.status" />, width: 'w-28' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.course.title}</span>
              {row.course.provider && <span className="text-xs text-slate-500">{row.course.provider}</span>}
            </td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">{dateRange(row.startsOn, row.endsOn)}</td>
            <td className="px-2 py-2.5 text-slate-700">
              {row.location ?? '—'}
              {row.trainer && <span className="block text-xs text-slate-500">{row.trainer}</span>}
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums text-slate-700">
              {row.status === 'completed' ? `${String(row.attended)}/${String(row.registered)}` : String(row.registered)}
              {row.capacity !== null && <span className="text-slate-500"> / {row.capacity}</span>}
              {row.certificates > 0 && (
                <span className="ml-1 inline-flex items-center gap-0.5 text-slate-800">
                  <Award className="size-3" aria-hidden />
                  {row.certificates}
                </span>
              )}
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={SESSION_TONE[row.status]}>
                <T k={`training.session.status.${row.status}`} />
              </Badge>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                <RowAction icon={<Eye className="size-3.5" aria-hidden />} label={t('offer.action.view')} tone="view" onClick={() => setViewing(row.id)} />
                {can('hr.training', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      {editing !== null && (
        <SessionDialog
          session={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (text) => {
            setEditing(null);
            setNotice(text);
            await load();
          }}
        />
      )}
      {viewing !== null && <AttendeesDialog id={viewing} onClose={() => setViewing(null)} onChanged={() => void load()} />}
    </PanelCard>
  );
}

function SessionDialog({
  session,
  onClose,
  onSaved,
}: {
  session: TrainingSessionRow | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [courses, setCourses] = useState<Array<{ id: number; title: string }>>([]);
  const [courseId, setCourseId] = useState(session ? String(session.courseId) : '');
  const [startsOn, setStartsOn] = useState(session?.startsOn.slice(0, 10) ?? todayIso());
  const [endsOn, setEndsOn] = useState(session?.endsOn.slice(0, 10) ?? todayIso());
  const [location, setLocation] = useState(session?.location ?? '');
  const [trainer, setTrainer] = useState(session?.trainer ?? '');
  const [capacity, setCapacity] = useState(session?.capacity === null || session === null ? '' : String(session.capacity));
  const [note, setNote] = useState(session?.note ?? '');
  const [status, setStatus] = useState<SessionStatus>(session?.status ?? 'scheduled');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  useEffect(() => {
    void trainingApi
      .courseChoices()
      .then((result) => {
        setCourses(result.courses);
        if (session === null && result.courses[0]) setCourseId(String(result.courses[0].id));
      })
      .catch(() => setCourses([]));
  }, [session]);

  const title = t(session === null ? 'training.session.add' : 'training.session.edit');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input = {
        courseId: Number(courseId),
        startsOn,
        endsOn,
        location: location.trim() || null,
        trainer: trainer.trim() || null,
        capacity: capacity === '' ? null : Number(capacity),
        note: note.trim() || null,
        status,
      };
      if (session === null) await trainingApi.addSession(input);
      else await trainingApi.saveSession(session.id, input);
      await onSaved(t('complaint.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        {courses.length === 0 && session === null ? (
          <PanelNote tone="warn">
            <T k="training.session.noCourses" />
          </PanelNote>
        ) : (
          <SelectField label={<T k="training.session.course" />} value={courseId} onChange={(event) => setCourseId(event.target.value)}>
            {session !== null && !courses.some((course) => course.id === session.courseId) && (
              <option value={session.courseId}>{session.course.title}</option>
            )}
            {courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </SelectField>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="training.session.startsOn" />} type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
          <Field label={<T k="training.session.endsOn" />} type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} />
          <Field label={<T k="training.session.location" />} value={location} maxLength={190} onChange={(event) => setLocation(event.target.value)} />
          <Field label={<T k="training.session.trainer" />} value={trainer} maxLength={190} onChange={(event) => setTrainer(event.target.value)} />
          <Field
            label={<T k="training.session.capacity" />}
            type="number"
            min={1}
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
          />
          {session !== null && (
            <SelectField label={<T k="training.session.status" />} value={status} onChange={(event) => setStatus(event.target.value as SessionStatus)}>
              {(['scheduled', 'completed', 'cancelled'] as const).map((value) => (
                <option key={value} value={value}>
                  {t(`training.session.status.${value}`)}
                </option>
              ))}
            </SelectField>
          )}
        </div>
        <Field label={<T k="training.session.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={courseId === '' || startsOn === '' || endsOn === ''}
          secondary={
            session !== null && can('hr.training', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && session !== null && (
        <RemoveDialog
          title={<T k="training.session.remove" />}
          titleText={t('training.session.remove')}
          description={`${session.course.title} · ${dateRange(session.startsOn, session.endsOn)}`}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await trainingApi.removeSession(session.id);
            setRemoving(false);
            await onSaved(t('training.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

function AttendeesDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [session, setSession] = useState<TrainingSessionDetail | null>(null);
  const [picked, setPicked] = useState<StaffRef | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mayEdit = can('hr.training', 'edit');

  const reload = useCallback(async () => {
    try {
      setSession(await trainingApi.session(id));
    } catch (cause) {
      setError(message(cause));
    }
  }, [id, message]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (work: () => Promise<unknown>, text?: string): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await work();
      if (text !== undefined) setNotice(text);
      else if (typeof result === 'object' && result !== null && 'issued' in result) {
        setNotice(t('training.notice.issued', { count: (result as { issued: number }).issued }));
      }
      await reload();
      onChanged();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const title = session ? `${session.course.title} · ${dateRange(session.startsOn, session.endsOn)}` : t('app.loading');

  return (
    <Dialog title={title} titleText={title} width="2xl" onClose={onClose}>
      <div className="space-y-4 pb-2">
        <Feedback error={error} notice={notice} />
        {session !== null && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Badge tone={SESSION_TONE[session.status]}>
                <T k={`training.session.status.${session.status}`} />
              </Badge>
              {session.location && <span>{session.location}</span>}
              {session.trainer && <span>· {session.trainer}</span>}
              {session.seatsLeft !== null && (
                <span>
                  · <T k="training.attendee.seats" vars={{ count: session.seatsLeft }} />
                </span>
              )}
            </div>

            {mayEdit && session.status !== 'cancelled' && (
              <div className="space-y-2 rounded-[1px] border border-slate-200 p-3">
                <StaffPicker<StaffRef>
                  value={picked}
                  onChange={setPicked}
                  search={trainingApi.searchStaff}
                  hint={<T k="training.attendee.hint" />}
                  unavailable={(staff) => (session.attendees.some((row) => row.staffId === staff.id) ? t('training.attendee.already') : undefined)}
                />
                <Button
                  disabled={busy || picked === null}
                  onClick={() => void run(() => trainingApi.register(id, [picked!.id]), t('complaint.notice.saved')).then(() => setPicked(null))}
                >
                  <Plus className="size-4" aria-hidden />
                  <T k="training.attendee.add" />
                </Button>
              </div>
            )}

            {session.attendees.length === 0 ? (
              <p className="text-sm text-slate-500">
                <T k="training.attendee.none" />
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-[1px] border border-slate-200">
                {session.attendees.map((row) => (
                  <li key={row.id} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center">
                    <span className="min-w-0 flex-1 text-sm text-slate-800">
                      {row.staff.fullName}
                      <span className="text-xs text-slate-500">
                        {' '}
                        · {row.staff.employeeNo}
                        {row.staff.department ? ` · ${row.staff.department.name}` : ''}
                      </span>
                      {row.certificate && (
                        <Badge tone="success" className="ml-2">
                          <Award className="size-3" aria-hidden />
                          <T k="training.column.certificate" />
                        </Badge>
                      )}
                    </span>
                    {mayEdit ? (
                      <div className="flex items-center gap-2">
                        <select
                          aria-label={t('training.column.attendance')}
                          className="rounded-[1px] border border-slate-300 px-2 py-1 text-xs"
                          value={row.status}
                          disabled={busy}
                          onChange={(event) =>
                            void run(() => trainingApi.mark(id, [{ staffId: row.staffId, status: event.target.value as AttendanceStatus }]), t('complaint.notice.saved'))
                          }
                        >
                          {ATTENDANCE.map((status) => (
                            <option key={status} value={status}>
                              {t(`training.attendee.status.${status}`)}
                            </option>
                          ))}
                        </select>
                        {!row.certificate && (
                          <button
                            type="button"
                            title={t('training.attendee.remove')}
                            aria-label={t('training.attendee.remove')}
                            className="rounded-[1px] p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                            onClick={() => void run(() => trainingApi.unregister(id, row.staffId), t('complaint.notice.saved'))}
                          >
                            <UserMinus className="size-4" aria-hidden />
                          </button>
                        )}
                      </div>
                    ) : (
                      <Badge>
                        <T k={`training.attendee.status.${row.status}`} />
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}

            {mayEdit && session.attendees.some((row) => row.status === 'registered') && session.status !== 'cancelled' && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void run(
                    () =>
                      trainingApi.mark(
                        id,
                        session.attendees.filter((row) => row.status === 'registered').map((row) => ({ staffId: row.staffId, status: 'attended' as const })),
                      ),
                    t('complaint.notice.saved'),
                  )
                }
              >
                <Check className="size-4" aria-hidden />
                <T k="training.attendee.markAll" />
              </Button>
            )}

            {can('hr.certificates', 'create') && (
              <div className="space-y-2 rounded-[1px] border border-emerald-200 bg-emerald-50/50 p-3">
                {session.status !== 'completed' ? (
                  <p className="text-xs text-slate-600">
                    <T k="training.issue.needsComplete" />
                  </p>
                ) : (
                  <>
                    <p className="text-xs text-slate-600">
                      {session.expiryPreview === null ? (
                        <T k="training.issue.noExpiry" />
                      ) : (
                        <T k="training.issue.note" vars={{ date: formatDateOnly(session.expiryPreview) }} />
                      )}
                    </p>
                    <Button disabled={busy || session.pendingCertificates === 0} onClick={() => void run(() => trainingApi.issue(id))}>
                      <Award className="size-4" aria-hidden />
                      <T k="training.issue" vars={{ count: session.pendingCertificates }} />
                    </Button>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

// ===========================================================================
// Courses
// ===========================================================================

export function TrainingCoursesPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<TrainingCourse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<TrainingCourse | 'new' | null>(null);
  const [removing, setRemoving] = useState<TrainingCourse | null>(null);

  const load = useCallback(async () => {
    try {
      setRows((await trainingApi.courses()).items);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [message]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PanelCard title={<T k="training.courses.title" />} subtitle={<T k="training.courses.subtitle" />}>
      <PanelSection
        title={<T k="training.course.count" vars={{ count: rows?.length ?? 0 }} />}
        action={
          can('hr.trainingCourses', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="training.course.add" />
            </Button>
          ) : undefined
        }
      />
      {(error !== null || notice !== null) && (
        <PanelBody>
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        loading={rows === null}
        rowCount={rows?.length ?? 0}
        empty={<T k="training.course.empty" />}
        columns={[
          { header: <T k="training.course.title" /> },
          { header: <T k="training.course.months" />, width: 'w-40' },
          { header: <T k="training.column.used" />, width: 'w-36' },
          { header: <T k="panel.column.status" />, width: 'w-28' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows?.map((row) => (
          <tr key={row.id} className="border-b border-slate-100">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.title}</span>
              {row.provider && <span className="text-xs text-slate-500">{row.provider}</span>}
            </td>
            <td className="px-2 py-2.5 text-slate-700">
              {row.certificateMonths === null ? <T k="training.course.noExpiry" /> : <T k="training.course.monthsValue" vars={{ count: row.certificateMonths }} />}
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">
              <T k="training.course.usage" vars={{ sessions: row.sessions, certificates: row.certificates }} />
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={row.active ? 'success' : 'neutral'}>
                <T k={row.active ? 'app.status.active' : 'app.status.inactive'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can('hr.trainingCourses', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
                {can('hr.trainingCourses', 'delete') && row.sessions === 0 && row.certificates === 0 && (
                  <RowAction icon={<Trash2 className="size-3.5" aria-hidden />} label={t('action.delete')} tone="danger" onClick={() => setRemoving(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <CourseDialog
          course={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice(t('complaint.notice.saved'));
            await load();
          }}
        />
      )}
      {removing !== null && (
        <RemoveDialog
          title={<T k="training.course.remove" />}
          titleText={t('training.course.remove')}
          description={removing.title}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await trainingApi.removeCourse(removing.id);
            setRemoving(null);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function CourseDialog({ course, onClose, onSaved }: { course: TrainingCourse | null; onClose: () => void; onSaved: () => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [title, setTitle] = useState(course?.title ?? '');
  const [provider, setProvider] = useState(course?.provider ?? '');
  const [description, setDescription] = useState(course?.description ?? '');
  const [months, setMonths] = useState(course?.certificateMonths == null ? '' : String(course.certificateMonths));
  const [active, setActive] = useState(course?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = t(course === null ? 'training.course.add' : 'training.course.edit');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input: CourseInput = {
        title: title.trim(),
        provider: provider.trim() || null,
        description: description.trim() || null,
        certificateMonths: months === '' ? null : Number(months),
        active,
      };
      if (course === null) await trainingApi.addCourse(input);
      else await trainingApi.saveCourse(course.id, input);
      await onSaved();
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={heading} titleText={heading} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <Field label={<T k="training.course.title" />} value={title} maxLength={190} onChange={(event) => setTitle(event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="training.course.provider" />} value={provider} maxLength={190} onChange={(event) => setProvider(event.target.value)} />
          <Field
            label={<T k="training.course.months" />}
            hint={<T k="training.course.monthsHint" />}
            type="number"
            min={1}
            max={240}
            value={months}
            onChange={(event) => setMonths(event.target.value)}
          />
        </div>
        <TextArea label={<T k="training.course.description" />} value={description} maxLength={4000} onChange={(event) => setDescription(event.target.value)} />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
          <T k="app.status.active" />
        </label>
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={title.trim() === ''} />
      </div>
    </Dialog>
  );
}

// ===========================================================================
// Certificates
// ===========================================================================

export function CertificatesPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const location = useLocation();
  const [rows, setRows] = useState<CertificateRow[]>([]);
  const [counts, setCounts] = useState<Record<CertificateState, number>>({ valid: 0, expiring: 0, expired: 0, noExpiry: 0 });
  const [warnDays, setWarnDays] = useState(60);
  const [warnInput, setWarnInput] = useState('60');
  const [chip, setChip] = useState<CertificateState | undefined>(
    () => (new URLSearchParams(location.search).get('keadaan') as CertificateState | null) ?? undefined,
  );
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<CertificateRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<CertificateRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [filtered, everything] = await Promise.all([
        trainingApi.certificates({ state: chip, search: search.trim() || undefined }),
        trainingApi.certificates({ search: search.trim() || undefined }),
      ]);
      setRows(filtered.items);
      setCounts(everything.counts);
      setWarnDays(filtered.warnDays);
      setWarnInput(String(filtered.warnDays));
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [chip, search, message]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  return (
    <PanelCard title={<T k="training.certificates.title" />} subtitle={<T k="training.certificates.subtitle" />}>
      <PanelSection
        title={<T k="training.certificate.count" vars={{ count: Object.values(counts).reduce((a, b) => a + b, 0) }} />}
        action={
          can('hr.certificates', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="training.certificate.add" />
            </Button>
          ) : undefined
        }
      />
      <ChipBar
        chips={(['expiring', 'expired', 'valid', 'noExpiry'] as const).map((state) => ({
          id: state,
          label: <T k={`training.state.${state}`} />,
          count: counts[state],
          dot: STATE_DOT[state],
        }))}
        active={chip}
        onChange={(id) => setChip(id as CertificateState | undefined)}
      />
      <FilterRow
        search={search}
        onSearch={setSearch}
        placeholder={t('training.certificate.search')}
        dirty={search.length > 0}
        onReset={() => setSearch('')}
      >
        {can('hr.certificates', 'edit') && (
          <form
            className="flex items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void trainingApi
                .saveWarnDays(Number(warnInput))
                .then(() => {
                  setNotice(t('complaint.notice.saved'));
                  return load();
                })
                .catch((cause: unknown) => setError(message(cause)));
            }}
          >
            <label htmlFor="warn-days" className="text-[13px] text-slate-500">
              <T k="training.warnDays" />
            </label>
            <InfoTip
              label={<T k="training.warnDays" />}
              text={<T k="training.warnDays.note" vars={{ count: warnDays }} />}
            />
            <input
              id="warn-days"
              type="number"
              min={1}
              max={365}
              value={warnInput}
              onChange={(event) => setWarnInput(event.target.value)}
              className="h-9 w-20 border border-slate-300 bg-white px-3 text-sm"
            />
            <Button type="submit" variant="ghost" disabled={warnInput === String(warnDays) || warnInput === ''}>
              <T k="dialog.save" />
            </Button>
          </form>
        )}
      </FilterRow>
      {(error !== null || notice !== null) && (
        <PanelBody>
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        loading={loading}
        rowCount={rows.length}
        empty={<T k="training.certificate.empty" />}
        columns={[
          { header: <T k="training.column.staff" /> },
          { header: <T k="training.certificate.titleField" /> },
          { header: <T k="training.column.issued" />, width: 'w-28' },
          { header: <T k="training.column.expires" />, width: 'w-28' },
          { header: <T k="panel.column.status" />, width: 'w-32' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.staff.fullName}</span>
              <span className="text-xs text-slate-500">
                {row.staff.employeeNo}
                {row.staff.department ? ` · ${row.staff.department.name}` : ''}
                {row.staff.active === false ? ` · ${t('app.status.inactive')}` : ''}
              </span>
            </td>
            <td className="px-2 py-2.5 text-slate-700">
              {row.title}
              <span className="block text-xs text-slate-500">
                {[row.certificateNo, row.issuer].filter(Boolean).join(' · ')}
              </span>
            </td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">{formatDateOnly(row.issuedOn)}</td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">{formatDateOnly(row.expiresOn)}</td>
            <td className="px-2 py-2.5">
              <CertificateStateBadge state={row.state} daysLeft={row.daysLeft} />
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can('hr.certificates', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
                {can('hr.certificates', 'delete') && (
                  <RowAction icon={<Trash2 className="size-3.5" aria-hidden />} label={t('action.delete')} tone="danger" onClick={() => setRemoving(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <CertificateDialog
          certificate={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice(t('complaint.notice.saved'));
            await load();
          }}
        />
      )}
      {removing !== null && (
        <RemoveDialog
          title={<T k="training.certificate.remove" />}
          titleText={t('training.certificate.remove')}
          description={`${removing.staff.fullName} · ${removing.title}`}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await trainingApi.removeCertificate(removing.id);
            setRemoving(null);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function CertificateDialog({
  certificate,
  onClose,
  onSaved,
}: {
  certificate: CertificateRow | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [staff, setStaff] = useState<StaffRef | null>(certificate?.staff ?? null);
  const [title, setTitle] = useState(certificate?.title ?? '');
  const [certificateNo, setCertificateNo] = useState(certificate?.certificateNo ?? '');
  const [issuer, setIssuer] = useState(certificate?.issuer ?? '');
  const [issuedOn, setIssuedOn] = useState(certificate?.issuedOn.slice(0, 10) ?? todayIso());
  const [expiresOn, setExpiresOn] = useState(certificate?.expiresOn?.slice(0, 10) ?? '');
  const [note, setNote] = useState(certificate?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = t(certificate === null ? 'training.certificate.add' : 'training.certificate.edit');

  const submit = async (): Promise<void> => {
    if (staff === null) return;
    setBusy(true);
    setError(null);
    try {
      const input = {
        staffId: staff.id,
        courseId: certificate?.courseId ?? null,
        title: title.trim(),
        certificateNo: certificateNo.trim() || null,
        issuer: issuer.trim() || null,
        issuedOn,
        expiresOn: expiresOn === '' ? null : expiresOn,
        note: note.trim() || null,
      };
      if (certificate === null) await trainingApi.addCertificate(input);
      else await trainingApi.saveCertificate(certificate.id, input);
      await onSaved();
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={heading} titleText={heading} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        {certificate === null ? (
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              <T k="training.certificate.staff" />
            </span>
            <StaffPicker<StaffRef> value={staff} onChange={setStaff} search={trainingApi.searchStaff} hint={<T k="training.attendee.hint" />} />
          </div>
        ) : (
          <p className="text-sm text-slate-700">
            <T k="training.certificate.staff" />: <span className="font-medium">{certificate.staff.fullName}</span>
          </p>
        )}
        <Field label={<T k="training.certificate.titleField" />} value={title} maxLength={190} onChange={(event) => setTitle(event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="training.certificate.no" />} value={certificateNo} maxLength={80} onChange={(event) => setCertificateNo(event.target.value)} />
          <Field label={<T k="training.certificate.issuer" />} value={issuer} maxLength={190} onChange={(event) => setIssuer(event.target.value)} />
          <Field label={<T k="training.certificate.issuedOn" />} type="date" value={issuedOn} onChange={(event) => setIssuedOn(event.target.value)} />
          <Field
            label={<T k="training.certificate.expiresOn" />}
            hint={<T k="training.certificate.expiresHint" />}
            type="date"
            value={expiresOn}
            onChange={(event) => setExpiresOn(event.target.value)}
          />
        </div>
        <Field label={<T k="training.session.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={staff === null || title.trim() === '' || issuedOn === ''} />
      </div>
    </Dialog>
  );
}

// ===========================================================================
// Report
// ===========================================================================

export function TrainingReportPage(): ReactNode {
  const message = useMessage();
  const year = new Date().getFullYear();
  const [from, setFrom] = useState(`${String(year)}-01-01`);
  const [to, setTo] = useState(`${String(year)}-12-31`);
  const [report, setReport] = useState<TrainingReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (from === '' || to === '') return;
    trainingApi
      .report(from, to)
      .then((result) => {
        setReport(result);
        setError(null);
      })
      .catch((cause: unknown) => setError(message(cause)));
  }, [from, to, message]);

  const rate = (value: number | null) => (value === null ? '—' : `${value.toFixed(1)}%`);

  return (
    <PanelCard title={<T k="training.report.title" />} subtitle={<T k="training.report.subtitle" />}>
      <PanelBody className="space-y-4">
        <div className="flex flex-wrap gap-3">
          <Field wrapperClassName="w-44" label={<T k="training.report.from" />} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
          <Field wrapperClassName="w-44" label={<T k="training.report.to" />} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
        <Feedback error={error} />
        {report !== null && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatTile label={<T k="training.report.sessions" />} value={String(report.totals.sessions)} />
              <StatTile label={<T k="training.report.attended" />} value={`${String(report.totals.attended)} / ${String(report.totals.registered)}`} />
              <StatTile label={<T k="training.report.rate" />} value={rate(report.totals.rate)} hint={<T k="training.report.rateNote" />} />
              <StatTile label={<T k="training.report.people" />} value={String(report.totals.people)} />
            </div>
            {report.certificates !== null && (
              <div>
                <h3 className="mb-2 text-sm font-semibold text-slate-700">
                  <T k="training.report.certificates" />
                </h3>
                <div className="flex flex-wrap gap-2">
                  {(['valid', 'expiring', 'expired', 'noExpiry'] as const).map((state) => (
                    <Badge key={state} tone={STATE_TONE[state]}>
                      <T k={`training.state.${state}`} />: {report.certificates![state]}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </PanelBody>
      <RecordTable
        loading={report === null && error === null}
        rowCount={report?.courses.length ?? 0}
        empty={<T k="training.report.empty" />}
        columns={[
          { header: <T k="training.column.course" /> },
          { header: <T k="training.report.sessions" />, width: 'w-20', align: 'right' },
          { header: <T k="training.report.registered" />, width: 'w-24', align: 'right' },
          { header: <T k="training.report.attended" />, width: 'w-20', align: 'right' },
          { header: <T k="training.report.absent" />, width: 'w-24', align: 'right' },
          { header: <T k="training.report.excused" />, width: 'w-28', align: 'right' },
          { header: <T k="training.report.rate" />, width: 'w-24', align: 'right' },
        ]}
      >
        {report?.courses.map((row) => (
          <tr key={row.courseId} className="border-b border-slate-100 tabular-nums">
            <td className="px-5 py-2.5 text-slate-800">{row.title}</td>
            <td className="px-2 py-2.5 text-right">{row.sessions}</td>
            <td className="px-2 py-2.5 text-right">{row.registered}</td>
            <td className="px-2 py-2.5 text-right">{row.attended}</td>
            <td className="px-2 py-2.5 text-right">{row.absent}</td>
            <td className="px-2 py-2.5 text-right">{row.excused}</td>
            <td className="px-2 py-2.5 text-right">{rate(row.rate)}</td>
          </tr>
        ))}
      </RecordTable>
    </PanelCard>
  );
}
