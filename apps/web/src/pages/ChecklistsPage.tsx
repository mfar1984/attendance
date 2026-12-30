import { Ban, Check, Eye, Plus, RotateCcw, SkipForward, Trash2, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  ChipBar,
  CodePill,
  FacetSelect,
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
import { Badge, Button, Field, SelectField } from '../components/ui';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import {
  checklistApi,
  type AccountRef,
  type ChecklistDetail,
  type ChecklistKind,
  type ChecklistRow,
  type ChecklistStaff,
  type ChecklistStatus,
  type ChecklistTask,
  type ChecklistTemplate,
  type TaskStatus,
} from '../lib/hr3b-api';
import { formatDateOnly, todayIso } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

const SCREEN = 'staff.checklists';

const STATUS_DOT: Record<ChecklistStatus, string> = {
  open: 'bg-sky-500',
  completed: 'bg-emerald-500',
  cancelled: 'bg-slate-300',
};

const STATUS_TONE: Record<ChecklistStatus, 'live' | 'success' | 'neutral'> = {
  open: 'live',
  completed: 'success',
  cancelled: 'neutral',
};

type ChipId = ChecklistStatus | 'mine';

export function accountName(account: AccountRef | null | undefined): string {
  return account ? account.staff.fullName : '';
}

export function ChecklistsPage(): ReactNode {
  const location = useLocation();
  const [rows, setRows] = useState<ChecklistRow[]>([]);
  const [chip, setChip] = useState<ChipId | undefined>(() =>
    new URLSearchParams(location.search).get('saya') === '1' ? 'mine' : 'open',
  );
  const [kind, setKind] = useState<'' | ChecklistKind>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const [all, setAll] = useState<ChecklistRow[]>([]);
  const { t } = useLabels();
  const { can } = useAuth();

  useEffect(() => {
    if (new URLSearchParams(location.search).get('saya') === '1') setChip('mine');
  }, [location.search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const base = { kind: kind || undefined, search: search.trim() || undefined };
      const [filtered, everything] = await Promise.all([
        checklistApi.list({
          ...base,
          status: chip !== undefined && chip !== 'mine' ? chip : undefined,
          mine: chip === 'mine',
        }),
        checklistApi.list(base),
      ]);
      setRows(filtered.items);
      setAll(everything.items);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setLoading(false);
    }
  }, [chip, kind, search, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  const counts = useMemo(() => {
    const result: Record<ChipId, number> = { open: 0, completed: 0, cancelled: 0, mine: 0 };
    for (const row of all) {
      result[row.status] += 1;
      if (row.myPending > 0) result.mine += 1;
    }
    return result;
  }, [all]);

  return (
    <PanelCard title={<T k="checklist.title" />} subtitle={<T k="checklist.subtitle" />}>
      <PanelSection
        title={<T k="checklist.count" vars={{ count: all.length }} />}
        action={
          can(SCREEN, 'create') ? (
            <Button onClick={() => setStarting(true)}>
              <Plus className="size-4" aria-hidden />
              <T k="checklist.action.start" />
            </Button>
          ) : undefined
        }
      />

      <ChipBar
        chips={[
          { id: 'open', label: <T k="checklist.status.open" />, count: counts.open, dot: STATUS_DOT.open },
          { id: 'mine', label: <T k="checklist.chip.mine" />, count: counts.mine, dot: 'bg-amber-500' },
          {
            id: 'completed',
            label: <T k="checklist.status.completed" />,
            count: counts.completed,
            dot: STATUS_DOT.completed,
          },
          {
            id: 'cancelled',
            label: <T k="checklist.status.cancelled" />,
            count: counts.cancelled,
            dot: STATUS_DOT.cancelled,
          },
        ]}
        active={chip}
        onChange={(id) => setChip(id as ChipId | undefined)}
      />

      <FilterRow
        search={search}
        onSearch={setSearch}
        placeholder={t('checklist.search')}
        dirty={search.length > 0 || kind !== ''}
        onReset={() => {
          setSearch('');
          setKind('');
        }}
      >
        <FacetSelect
          label={t('checklist.kind.all')}
          value={kind}
          onChange={(value) => setKind(value as '' | ChecklistKind)}
          options={[
            { value: 'onboarding', label: t('checklist.kind.onboarding') },
            { value: 'offboarding', label: t('checklist.kind.offboarding') },
          ]}
        />
      </FilterRow>

      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}

      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="checklist.empty" />}
        columns={[
          { header: <T k="checklist.column.staff" /> },
          { header: <T k="checklist.column.kind" />, width: 'w-32' },
          { header: <T k="checklist.column.list" /> },
          { header: <T k="checklist.column.date" />, width: 'w-28' },
          { header: <T k="checklist.column.progress" />, width: 'w-40' },
          { header: <T k="panel.column.status" />, width: 'w-24' },
          { header: <T k="panel.column.actions" />, width: 'w-16', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.staff.fullName}</span>
              <span className="text-xs text-slate-500">
                {row.staff.employeeNo}
                {row.staff.department ? ` · ${row.staff.department.name}` : ''}
              </span>
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={row.kind === 'onboarding' ? 'success' : 'warning'}>
                <T k={`checklist.kind.${row.kind}`} />
              </Badge>
            </td>
            <td className="px-2 py-2.5 text-slate-700">{row.title}</td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">
              {formatDateOnly(row.referenceDate)}
            </td>
            <td className="px-2 py-2.5">
              <Progress done={row.progress.done} total={row.progress.total} />
              <div className="mt-1 flex flex-wrap gap-1">
                {row.overdue > 0 && row.status === 'open' && (
                  <Badge tone="danger">
                    <T k="checklist.overdue" vars={{ count: row.overdue }} />
                  </Badge>
                )}
                {row.myPending > 0 && row.status === 'open' && (
                  <Badge tone="warning">
                    <T k="checklist.myPending" vars={{ count: row.myPending }} />
                  </Badge>
                )}
              </div>
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={STATUS_TONE[row.status]}>
                <T k={`checklist.status.${row.status}`} />
              </Badge>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                <RowAction
                  icon={<Eye className="size-3.5" aria-hidden />}
                  label={t('offer.action.view')}
                  tone="view"
                  onClick={() => setViewing(row.id)}
                />
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      {starting && (
        <StartDialog
          onClose={() => setStarting(false)}
          onDone={async (message, id) => {
            setStarting(false);
            setNotice(message);
            await load();
            setViewing(id);
          }}
        />
      )}

      {viewing !== null && (
        <ChecklistDialog
          id={viewing}
          onClose={() => setViewing(null)}
          onChanged={async (message) => {
            if (message) setNotice(message);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function Progress({ done, total }: { done: number; total: number }): ReactNode {
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
      </div>
      <span className="text-xs tabular-nums text-slate-600">
        {done}/{total}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------

function StartDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (message: string, id: number) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
  const [staff, setStaff] = useState<ChecklistStaff | null>(null);
  const [templateId, setTemplateId] = useState('');
  const [referenceDate, setReferenceDate] = useState(todayIso());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void checklistApi
      .templates()
      .then((result) => {
        const active = result.items.filter((item) => item.active);
        setTemplates(active);
        if (active[0]) setTemplateId(String(active[0].id));
      })
      .catch(() => setTemplates([]));
  }, []);

  const template = templates.find((item) => String(item.id) === templateId);

  const submit = async (): Promise<void> => {
    if (staff === null || template === undefined) return;
    setBusy(true);
    setError(null);
    try {
      const created = await checklistApi.start({
        staffId: staff.id,
        templateId: template.id,
        referenceDate,
        note: note.trim() || undefined,
      });
      await onDone(t('checklist.notice.started', { name: staff.fullName }), created.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="checklist.start.title" />} titleText={t('checklist.start.title')} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-slate-700">
            <T k="checklist.start.staff" />
          </span>
          <StaffPicker<ChecklistStaff>
            value={staff}
            onChange={(picked) => {
              setStaff(picked);
              if (picked?.hireDate && template?.kind === 'onboarding') setReferenceDate(picked.hireDate.slice(0, 10));
            }}
            search={checklistApi.searchStaff}
            hint={<T k="checklist.start.staff.hint" />}
          />
        </div>
        {templates.length === 0 ? (
          <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T k="checklist.start.template.none" />
          </PanelNote>
        ) : (
          <SelectField
            label={<T k="checklist.start.template" />}
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
          >
            {templates.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} ({t(`checklist.kind.${item.kind}`)})
              </option>
            ))}
          </SelectField>
        )}
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field
            label={
              <T k={template?.kind === 'offboarding' ? 'checklist.start.date.offboarding' : 'checklist.start.date.onboarding'} />
            }
            hint={<T k="checklist.start.date.hint" />}
            type="date"
            value={referenceDate}
            onChange={(event) => setReferenceDate(event.target.value)}
          />
          <Field
            label={<T k="checklist.start.note" />}
            value={note}
            maxLength={500}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        {template?.kind === 'offboarding' && (
          <PanelNote tone="info">
            <T k="checklist.detail.noDeactivate" />
          </PanelNote>
        )}
        <div className="pb-2" />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={staff === null || template === undefined || referenceDate === ''}
          submitLabel={<T k="checklist.action.start" />}
        />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------

function ChecklistDialog({
  id,
  onClose,
  onChanged,
}: {
  id: number;
  onClose: () => void;
  onChanged: (message?: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can, session: user } = useAuth();
  const [list, setList] = useState<ChecklistDetail | null>(null);
  const [assignees, setAssignees] = useState<AccountRef[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyTask, setBusyTask] = useState<number | null>(null);
  const [newTask, setNewTask] = useState('');
  const [newAssignee, setNewAssignee] = useState('');
  const [newDue, setNewDue] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [removing, setRemoving] = useState(false);
  const mayEdit = can(SCREEN, 'edit');

  const load = useCallback(async () => {
    try {
      setList(await checklistApi.get(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
    if (mayEdit) {
      void checklistApi
        .assignees()
        .then((result) => setAssignees(result.items))
        .catch(() => setAssignees([]));
    }
  }, [load, mayEdit]);

  const update = async (
    task: ChecklistTask,
    body: { status?: TaskStatus; assigneeAccountId?: number | null; dueOn?: string | null },
  ): Promise<void> => {
    setBusyTask(task.id);
    setError(null);
    try {
      await checklistApi.updateTask(task.id, body);
      await load();
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusyTask(null);
    }
  };

  const addTask = async (): Promise<void> => {
    if (list === null || newTask.trim() === '') return;
    setError(null);
    try {
      await checklistApi.addTask(list.id, {
        title: newTask.trim(),
        assigneeAccountId: newAssignee === '' ? null : Number(newAssignee),
        dueOn: newDue === '' ? null : newDue,
      });
      setNewTask('');
      setNewAssignee('');
      setNewDue('');
      await load();
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    }
  };

  const title = list ? `${list.title}: ${list.staff.fullName}` : '';
  const closed = list?.status === 'cancelled';

  return (
    <Dialog title={title} titleText={title} width="2xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        {list !== null && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <CodePill code={list.staff.employeeNo} />
              <Badge tone={list.kind === 'onboarding' ? 'success' : 'warning'}>
                <T k={`checklist.kind.${list.kind}`} />
              </Badge>
              <Badge tone={STATUS_TONE[list.status]}>
                <T k={`checklist.status.${list.status}`} />
              </Badge>
              <span className="text-xs text-slate-500">
                <T k="checklist.column.date" />: {formatDateOnly(list.referenceDate)}
              </span>
              <span className="ml-auto">
                <Progress done={list.progress.done} total={list.progress.total} />
              </span>
            </div>
            {list.note && <p className="text-sm text-slate-600">{list.note}</p>}
            {list.kind === 'offboarding' && (
              <PanelNote tone="info">
                <T k="checklist.detail.noDeactivate" />
              </PanelNote>
            )}
            {!list.staff.active && (
              <PanelNote tone="warn">
                <T k="checklist.detail.inactive" />
              </PanelNote>
            )}

            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {list.tasks.map((task) => {
                const mine = user !== null && task.assigneeAccountId === user.accountId;
                const mayTick = !closed && (mayEdit || mine);
                return (
                  <li
                    key={task.id}
                    className={cn(
                      'flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-start',
                      task.status !== 'pending' && 'bg-slate-50/70',
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-sm font-medium',
                          task.status === 'done' && 'text-slate-500 line-through',
                          task.status === 'skipped' && 'text-slate-400 italic',
                          task.status === 'pending' && 'text-slate-800',
                        )}
                      >
                        {task.title}
                      </p>
                      {task.detail && <p className="text-xs text-slate-500">{task.detail}</p>}
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        {mayEdit && !closed ? (
                          <select
                            aria-label={t('checklist.task.assignee')}
                            value={task.assigneeAccountId ?? ''}
                            disabled={busyTask === task.id}
                            onChange={(event) =>
                              void update(task, {
                                assigneeAccountId: event.target.value === '' ? null : Number(event.target.value),
                              })
                            }
                            className="max-w-48 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
                          >
                            <option value="">{t('checklist.task.assignee.none')}</option>
                            {assignees.map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.staff.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>
                            <T k="checklist.task.assignee" />:{' '}
                            {accountName(task.assignee) || t('checklist.task.assignee.none')}
                          </span>
                        )}
                        {mayEdit && !closed ? (
                          <input
                            type="date"
                            aria-label={t('checklist.task.due')}
                            value={task.dueOn?.slice(0, 10) ?? ''}
                            disabled={busyTask === task.id}
                            onChange={(event) => void update(task, { dueOn: event.target.value || null })}
                            className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs"
                          />
                        ) : (
                          task.dueOn && (
                            <span>
                              <T k="checklist.task.due" />: {formatDateOnly(task.dueOn)}
                            </span>
                          )
                        )}
                        {task.overdue && (
                          <Badge tone="danger">
                            <T k="checklist.task.overdue" />
                          </Badge>
                        )}
                        {mine && (
                          <Badge tone="warning">
                            <T k="checklist.task.yours" />
                          </Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {task.status === 'pending' ? (
                        <>
                          <TaskButton
                            disabled={!mayTick || busyTask === task.id}
                            title={mayTick ? undefined : t('checklist.task.locked')}
                            onClick={() => void update(task, { status: 'done' })}
                            tone="primary"
                          >
                            <Check className="size-3.5" aria-hidden />
                            <T k="checklist.task.done" />
                          </TaskButton>
                          <TaskButton
                            disabled={!mayTick || busyTask === task.id}
                            title={mayTick ? undefined : t('checklist.task.locked')}
                            onClick={() => void update(task, { status: 'skipped' })}
                          >
                            <SkipForward className="size-3.5" aria-hidden />
                            <T k="checklist.task.skip" />
                          </TaskButton>
                        </>
                      ) : (
                        <>
                          <Badge tone={task.status === 'done' ? 'success' : 'neutral'}>
                            <T k={`checklist.task.status.${task.status}`} />
                          </Badge>
                          {mayTick && (
                            <TaskButton
                              disabled={busyTask === task.id}
                              onClick={() => void update(task, { status: 'pending' })}
                            >
                              <RotateCcw className="size-3.5" aria-hidden />
                              <T k="checklist.task.reset" />
                            </TaskButton>
                          )}
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {mayEdit && !closed && (
              <div className="grid items-end gap-2 rounded-lg border border-dashed border-slate-300 p-3 sm:grid-cols-[1fr_12rem_9rem_auto]">
                <Field
                  label={<T k="checklist.task.title" />}
                  value={newTask}
                  maxLength={190}
                  onChange={(event) => setNewTask(event.target.value)}
                />
                <SelectField
                  label={<T k="checklist.task.assignee" />}
                  value={newAssignee}
                  onChange={(event) => setNewAssignee(event.target.value)}
                >
                  <option value="">{t('checklist.task.assignee.none')}</option>
                  {assignees.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.staff.fullName}
                    </option>
                  ))}
                </SelectField>
                <Field
                  label={<T k="checklist.task.due" />}
                  type="date"
                  value={newDue}
                  onChange={(event) => setNewDue(event.target.value)}
                />
                <Button onClick={() => void addTask()} disabled={newTask.trim() === ''}>
                  <Plus className="size-4" aria-hidden />
                  <T k="checklist.task.add" />
                </Button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
              {mayEdit && !closed && (
                <Button variant="ghost" onClick={() => setCancelling(true)}>
                  <Ban className="size-4" aria-hidden />
                  <T k="checklist.action.cancel" />
                </Button>
              )}
              {can(SCREEN, 'delete') && list.tasks.every((task) => task.status === 'pending') && (
                <Button variant="ghost" className="text-rose-700" onClick={() => setRemoving(true)}>
                  <Trash2 className="size-4" aria-hidden />
                  <T k="checklist.action.delete" />
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      {cancelling && list !== null && (
        <RemoveDialog
          title={<T k="checklist.cancel.title" />}
          titleText={t('checklist.cancel.title')}
          description={<T k="checklist.cancel.body" />}
          submitLabel={<T k="checklist.action.cancel" />}
          onClose={() => setCancelling(false)}
          onConfirm={async () => {
            await checklistApi.cancel(list.id);
            setCancelling(false);
            await load();
            await onChanged(t('checklist.notice.cancelled'));
          }}
        />
      )}
      {removing && list !== null && (
        <RemoveDialog
          title={<T k="checklist.delete.title" />}
          titleText={t('checklist.delete.title')}
          description={<T k="checklist.delete.body" />}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await checklistApi.remove(list.id);
            setRemoving(false);
            onClose();
            await onChanged(t('checklist.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

function TaskButton({
  children,
  onClick,
  disabled,
  title,
  tone = 'ghost',
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  tone?: 'primary' | 'ghost';
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50',
        tone === 'primary'
          ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  );
}
