import { Pencil, Plus, ShieldCheck, Trash2, TriangleAlert, UserMinus } from 'lucide-react';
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
import { Badge, Button, Field, SelectField } from '../components/ui';
import { useAuth } from '../lib/auth';
import { complaintApi, type ComplaintCategory, type ComplaintSettings } from '../lib/hr4a-api';
import { formatDateTime } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

const SCREEN = 'staff.complaintSettings';

/**
 * Complaint categories and the handlers appointed to read complaints.
 *
 * Appointing is the only way anybody reads a complaint, so the history of appointments is kept
 * and shown here, and an account cannot appoint itself.
 */
export function ComplaintSettingsPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const [data, setData] = useState<ComplaintSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ComplaintCategory | 'new' | null>(null);
  const [removing, setRemoving] = useState<ComplaintCategory | null>(null);
  const [dismissing, setDismissing] = useState<{ accountId: number; fullName: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await complaintApi.settings());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (work: () => Promise<unknown>, message: string): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      setNotice(message);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelCard title={<T k="complaint.settings.title" />} subtitle={<T k="complaint.settings.subtitle" />}>
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      {data !== null && data.unhandled > 0 && (
        <PanelBody className="pb-0">
          <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T k="complaint.settings.unhandled" vars={{ count: data.unhandled }} />
          </PanelNote>
        </PanelBody>
      )}

      <PanelSection title={<T k="complaint.settings.handlers" />} />
      <PanelBody className="space-y-3">
        <PanelNote tone="info" icon={<ShieldCheck className="size-3.5" aria-hidden />}>
          <T k="complaint.settings.handlers.note" />
        </PanelNote>
        {data !== null && (
          <>
            {data.handlers.length === 0 ? (
              <p className="text-sm text-slate-500">
                <T k="complaint.settings.noHandlers" />
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {data.handlers.map((handler) => (
                  <li key={handler.accountId} className="flex flex-wrap items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 text-sm text-slate-800">
                      {handler.fullName} <span className="text-xs text-slate-500">· {handler.employeeNo}</span>
                    </span>
                    {handler.lacksScreen && (
                      <Badge tone="warning">
                        <T k="complaint.settings.lacksScreen" />
                      </Badge>
                    )}
                    {can(SCREEN, 'edit') && (
                      <Button variant="ghost" disabled={busy} onClick={() => setDismissing(handler)}>
                        <UserMinus className="size-4" aria-hidden />
                        <T k="complaint.settings.remove" />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {can(SCREEN, 'edit') &&
              (data.candidates.length === 0 ? (
                <p className="text-xs text-slate-500">
                  <T k="complaint.settings.candidatesNone" />
                </p>
              ) : (
                <div className="flex flex-wrap items-end gap-2">
                  <SelectField
                    wrapperClassName="min-w-64 flex-1"
                    label={<T k="complaint.settings.appointPick" />}
                    value={pick}
                    onChange={(event) => setPick(event.target.value)}
                  >
                    <option value="">—</option>
                    {data.candidates.map((candidate) => (
                      <option key={candidate.id} value={candidate.id}>
                        {candidate.fullName} · {candidate.employeeNo} · {candidate.role}
                      </option>
                    ))}
                  </SelectField>
                  <Button
                    disabled={busy || pick === ''}
                    onClick={() =>
                      void run(() => complaintApi.appoint(Number(pick)), t('complaint.notice.saved')).then(() => setPick(''))
                    }
                  >
                    <Plus className="size-4" aria-hidden />
                    <T k="complaint.settings.appoint" />
                  </Button>
                </div>
              ))}
          </>
        )}
      </PanelBody>

      <PanelSection
        title={<T k="complaint.settings.categories" />}
        action={
          can(SCREEN, 'create') ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" disabled={busy} onClick={() => void run(() => complaintApi.addDefaultCategories(), t('complaint.notice.saved'))}>
                <T k="complaint.settings.addDefaults" />
              </Button>
              <Button onClick={() => setEditing('new')}>
                <Plus className="size-4" aria-hidden />
                <T k="complaint.settings.addCategory" />
              </Button>
            </div>
          ) : undefined
        }
      />
      <RecordTable
        framed
        loading={data === null}
        rowCount={data?.categories.length ?? 0}
        empty={<T k="complaint.settings.noCategories" />}
        columns={[
          { header: <T k="complaint.settings.categoryName" /> },
          { header: <T k="complaint.column.used" />, width: 'w-28' },
          { header: <T k="panel.column.status" />, width: 'w-28' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {data?.categories.map((category) => (
          <tr key={category.id} className="border-b border-slate-100">
            <td className="px-5 py-2.5 text-slate-800">{category.name}</td>
            <td className="px-2 py-2.5 text-xs tabular-nums text-slate-600">{category.used}</td>
            <td className="px-2 py-2.5">
              <Badge tone={category.active ? 'success' : 'neutral'}>
                <T k={category.active ? 'app.status.active' : 'app.status.inactive'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can(SCREEN, 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(category)} />
                )}
                {can(SCREEN, 'delete') && category.used === 0 && (
                  <RowAction icon={<Trash2 className="size-3.5" aria-hidden />} label={t('action.delete')} tone="danger" onClick={() => setRemoving(category)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      <PanelSection title={<T k="complaint.settings.history" />} />
      <PanelBody>
        {data !== null && data.history.length === 0 ? (
          <p className="text-sm text-slate-500">—</p>
        ) : (
          <ul className="space-y-0.5 text-xs text-slate-600">
            {data?.history.map((row) => (
              <li key={row.id}>
                {formatDateTime(row.createdAt)} · <span className="font-medium text-slate-800">{row.accountLabel}</span>{' '}
                <T k={row.action === 'appointed' ? 'complaint.settings.history.appointed' : 'complaint.settings.history.removed'} vars={{ by: row.byLabel }} />
              </li>
            ))}
          </ul>
        )}
      </PanelBody>

      {editing !== null && (
        <CategoryDialog
          category={editing === 'new' ? null : editing}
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
          title={<T k="complaint.settings.removeCategory" />}
          titleText={t('complaint.settings.removeCategory')}
          description={removing.name}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await complaintApi.removeCategory(removing.id);
            setRemoving(null);
            await load();
          }}
        />
      )}
      {dismissing !== null && (
        <RemoveDialog
          title={<T k="complaint.settings.removeHandler" />}
          titleText={t('complaint.settings.removeHandler')}
          description={dismissing.fullName}
          submitLabel={<T k="complaint.settings.remove" />}
          onClose={() => setDismissing(null)}
          onConfirm={async () => {
            await complaintApi.dismiss(dismissing.accountId);
            setDismissing(null);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function CategoryDialog({
  category,
  onClose,
  onSaved,
}: {
  category: ComplaintCategory | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [name, setName] = useState(category?.name ?? '');
  const [sortOrder, setSortOrder] = useState(String(category?.sortOrder ?? 0));
  const [active, setActive] = useState(category?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const title = t(category === null ? 'complaint.settings.addCategory' : 'complaint.settings.editCategory');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input = { name: name.trim(), active, sortOrder: Number(sortOrder) || 0 };
      if (category === null) await complaintApi.addCategory(input);
      else await complaintApi.saveCategory(category.id, input);
      await onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <Field label={<T k="complaint.settings.categoryName" />} value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
        <Field
          label={<T k="complaint.settings.sortOrder" />}
          type="number"
          min={0}
          max={999}
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
        />
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} />
          <T k="app.status.active" />
        </label>
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={name.trim() === ''} />
      </div>
    </Dialog>
  );
}
