import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  PanelBody,
  PanelCard,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from '../components/RecordPanel';
import { RemoveDialog } from '../components/RemoveDialog';
import { Badge, Button, CheckCard, Field, SelectField } from '../components/ui';
import { useAuth } from '../lib/auth';
import {
  checklistApi,
  type AccountRef,
  type ChecklistKind,
  type ChecklistTemplate,
} from '../lib/hr3b-api';
import { T, useLabels } from '../lib/translation';

const SCREEN = 'staff.checklistTemplates';

export function ChecklistTemplatesPage(): ReactNode {
  const [rows, setRows] = useState<ChecklistTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<ChecklistTemplate | 'new' | null>(null);
  const [removing, setRemoving] = useState<ChecklistTemplate | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await checklistApi.templates()).items);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PanelCard title={<T k="checklist.templates.title" />} subtitle={<T k="checklist.templates.subtitle" />}>
      <PanelSection
        title={<T k="checklist.templates.count" vars={{ count: rows.length }} />}
        action={
          can(SCREEN, 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="checklist.templates.new" />
            </Button>
          ) : undefined
        }
      />

      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}

      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="checklist.templates.empty" />}
        columns={[
          { header: <T k="checklist.templates.column.name" /> },
          { header: <T k="checklist.templates.column.kind" />, width: 'w-36' },
          { header: <T k="checklist.templates.column.items" />, width: 'w-24', align: 'right' },
          { header: <T k="panel.column.status" />, width: 'w-28' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5 font-medium text-slate-800">{row.name}</td>
            <td className="px-2 py-2.5">
              <Badge tone={row.kind === 'onboarding' ? 'success' : 'warning'}>
                <T k={`checklist.kind.${row.kind}`} />
              </Badge>
            </td>
            <td className="px-2 py-2.5 text-right text-xs tabular-nums text-slate-700">{row.items.length}</td>
            <td className="px-2 py-2.5">
              <Badge tone={row.active ? 'success' : 'neutral'}>
                <T k={row.active ? 'offer.templates.active' : 'offer.templates.inactive'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can(SCREEN, 'edit') && (
                  <RowAction
                    icon={<Pencil className="size-3.5" aria-hidden />}
                    label={t('offer.action.edit')}
                    tone="edit"
                    onClick={() => setEditing(row)}
                  />
                )}
                {can(SCREEN, 'delete') && (
                  <RowAction
                    icon={<Trash2 className="size-3.5" aria-hidden />}
                    label={t('app.remove')}
                    tone="danger"
                    onClick={() => setRemoving(row)}
                  />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      {editing !== null && (
        <TemplateDialog
          existing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={async (message) => {
            setEditing(null);
            setNotice(message);
            await load();
          }}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="checklist.templates.delete.title" vars={{ name: removing.name }} />}
          titleText={t('checklist.templates.delete.title', { name: removing.name })}
          description={<T k="checklist.templates.delete.body" />}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await checklistApi.deleteTemplate(removing.id);
            setNotice(t('checklist.templates.notice.removed', { name: removing.name }));
            setRemoving(null);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

interface ItemDraft {
  key: number;
  title: string;
  assigneeAccountId: string;
  dueOffsetDays: string;
}

let nextKey = 1;

function TemplateDialog({
  existing,
  onClose,
  onDone,
}: {
  existing: ChecklistTemplate | null;
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<ChecklistKind>(existing?.kind ?? 'onboarding');
  const [active, setActive] = useState(existing?.active ?? true);
  const [items, setItems] = useState<ItemDraft[]>(() =>
    existing
      ? existing.items.map((item) => ({
          key: nextKey++,
          title: item.title,
          assigneeAccountId: item.assigneeAccountId === null ? '' : String(item.assigneeAccountId),
          dueOffsetDays: String(item.dueOffsetDays),
        }))
      : [{ key: nextKey++, title: '', assigneeAccountId: '', dueOffsetDays: '0' }],
  );
  const [assignees, setAssignees] = useState<AccountRef[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void checklistApi
      .assignees()
      .then((result) => setAssignees(result.items))
      .catch(() => setAssignees([]));
  }, []);

  const change = (key: number, patch: Partial<ItemDraft>): void =>
    setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  const move = (index: number, delta: number): void =>
    setItems((current) => {
      const next = [...current];
      const target = index + delta;
      if (target < 0 || target >= next.length) return current;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const input = {
      name: name.trim(),
      kind,
      active,
      items: items
        .filter((item) => item.title.trim() !== '')
        .map((item) => ({
          title: item.title.trim(),
          detail: null,
          assigneeAccountId: item.assigneeAccountId === '' ? null : Number(item.assigneeAccountId),
          dueOffsetDays: Number(item.dueOffsetDays || '0'),
        })),
    };
    try {
      if (existing) await checklistApi.updateTemplate(existing.id, input);
      else await checklistApi.createTemplate(input);
      await onDone(t('checklist.templates.notice.saved', { name: input.name }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k={existing ? 'checklist.templates.form.edit' : 'checklist.templates.form.create'} />}
      titleText={t(existing ? 'checklist.templates.form.edit' : 'checklist.templates.form.create')}
      width="3xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid gap-4 sm:grid-cols-[1fr_12rem]">
          <Field
            label={<T k="checklist.templates.form.name" />}
            value={name}
            maxLength={120}
            autoFocus
            onChange={(event) => setName(event.target.value)}
          />
          <SelectField
            label={<T k="checklist.templates.form.kind" />}
            value={kind}
            onChange={(event) => setKind(event.target.value as ChecklistKind)}
          >
            <option value="onboarding">{t('checklist.kind.onboarding')}</option>
            <option value="offboarding">{t('checklist.kind.offboarding')}</option>
          </SelectField>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">
            <T k="checklist.templates.form.items" />
          </p>
          <div className="hidden gap-2 px-1 text-[11px] font-medium tracking-wide text-slate-500 uppercase sm:grid sm:grid-cols-[1fr_13rem_8rem_4.5rem]">
            <span>
              <T k="checklist.task.title" />
            </span>
            <span>
              <T k="checklist.task.assignee" />
            </span>
            <span title={t('checklist.templates.form.offset.hint')}>
              <T k="checklist.templates.form.offset" />
            </span>
            <span />
          </div>
          {items.map((item, index) => (
            <div
              key={item.key}
              className="grid gap-2 rounded-lg border border-slate-200 p-2 sm:grid-cols-[1fr_13rem_8rem_4.5rem] sm:items-center sm:border-0 sm:p-0"
            >
              <input
                value={item.title}
                maxLength={190}
                aria-label={t('checklist.task.title')}
                placeholder={t('checklist.task.title')}
                onChange={(event) => change(item.key, { title: event.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <select
                value={item.assigneeAccountId}
                aria-label={t('checklist.task.assignee')}
                onChange={(event) => change(item.key, { assigneeAccountId: event.target.value })}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
              >
                <option value="">{t('checklist.task.assignee.none')}</option>
                {assignees.map((account) => (
                  <option key={account.id} value={account.id}>
                    {account.staff.fullName}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={-365}
                max={365}
                value={item.dueOffsetDays}
                aria-label={t('checklist.templates.form.offset')}
                title={t('checklist.templates.form.offset.hint')}
                onChange={(event) => change(item.key, { dueOffsetDays: event.target.value })}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
              />
              <div className="flex items-center gap-0.5">
                <IconButton label="↑" onClick={() => move(index, -1)} disabled={index === 0}>
                  <ArrowUp className="size-3.5" aria-hidden />
                </IconButton>
                <IconButton label="↓" onClick={() => move(index, 1)} disabled={index === items.length - 1}>
                  <ArrowDown className="size-3.5" aria-hidden />
                </IconButton>
                <IconButton
                  label={t('checklist.templates.form.removeItem')}
                  onClick={() => setItems((current) => current.filter((row) => row.key !== item.key))}
                  disabled={items.length === 1}
                >
                  <X className="size-3.5" aria-hidden />
                </IconButton>
              </div>
            </div>
          ))}
          <Button
            variant="ghost"
            onClick={() =>
              setItems((current) => [...current, { key: nextKey++, title: '', assigneeAccountId: '', dueOffsetDays: '0' }])
            }
          >
            <Plus className="size-4" aria-hidden />
            <T k="checklist.templates.form.addItem" />
          </Button>
        </div>

        <PanelNote tone="info">
          <T k="checklist.templates.form.note" /> <T k="checklist.templates.form.offset.hint" />
        </PanelNote>
        <div className="pb-2">
          <CheckCard checked={active} onChange={setActive} title={<T k="checklist.templates.form.active" />} />
        </div>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim() === '' || items.every((item) => item.title.trim() === '')}
          submitLabel={<T k="dialog.save" />}
        />
      </div>
    </Dialog>
  );
}

function IconButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="grid size-7 place-items-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30"
    >
      {children}
    </button>
  );
}
