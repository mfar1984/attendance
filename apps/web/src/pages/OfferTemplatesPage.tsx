import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  PanelBody,
  PanelCard,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from '../components/RecordPanel';
import { RemoveDialog } from '../components/RemoveDialog';
import { Badge, Button, CheckCard, Field, TextArea } from '../components/ui';
import { useAuth } from '../lib/auth';
import { offerApi, type OfferTemplate } from '../lib/hr3b-api';
import { formatDateTime } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';
import { PlaceholderList } from './OfferLettersPage';

const SCREEN = 'hr.offerTemplates';

export function OfferTemplatesPage(): ReactNode {
  const [rows, setRows] = useState<OfferTemplate[]>([]);
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  const [starter, setStarter] = useState<{ name: string; subject: string; body: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<OfferTemplate | 'new' | null>(null);
  const [removing, setRemoving] = useState<OfferTemplate | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await offerApi.templates();
      setRows(result.items);
      setPlaceholders(result.placeholders);
      setStarter(result.starter);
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
    <PanelCard title={<T k="offer.templates.title" />} subtitle={<T k="offer.templates.subtitle" />}>
      <PanelSection
        title={<T k="offer.templates.count" vars={{ count: rows.length }} />}
        action={
          can(SCREEN, 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="offer.templates.new" />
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
        empty={<T k="offer.templates.empty" />}
        columns={[
          { header: <T k="offer.templates.column.name" /> },
          { header: <T k="offer.templates.column.subject" /> },
          { header: <T k="panel.column.status" />, width: 'w-28' },
          { header: <T k="offer.templates.column.updated" />, width: 'w-40' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5 font-medium text-slate-800">{row.name}</td>
            <td className="px-2 py-2.5 text-slate-600">{row.subject}</td>
            <td className="px-2 py-2.5">
              <Badge tone={row.active ? 'success' : 'neutral'}>
                <T k={row.active ? 'offer.templates.active' : 'offer.templates.inactive'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-500">{formatDateTime(row.updatedAt)}</td>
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
          starter={starter}
          placeholders={placeholders}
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
          title={<T k="offer.templates.delete.title" vars={{ name: removing.name }} />}
          titleText={t('offer.templates.delete.title', { name: removing.name })}
          description={<T k="offer.templates.delete.body" />}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await offerApi.deleteTemplate(removing.id);
            setNotice(t('offer.templates.notice.removed', { name: removing.name }));
            setRemoving(null);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function TemplateDialog({
  existing,
  starter,
  placeholders,
  onClose,
  onDone,
}: {
  existing: OfferTemplate | null;
  starter: { name: string; subject: string; body: string } | null;
  placeholders: string[];
  onClose: () => void;
  onDone: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [name, setName] = useState(existing?.name ?? starter?.name ?? '');
  const [subject, setSubject] = useState(existing?.subject ?? starter?.subject ?? '');
  const [body, setBody] = useState(existing?.body ?? starter?.body ?? '');
  const [active, setActive] = useState(existing?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const input = { name: name.trim(), subject: subject.trim(), body: body.trim(), active };
    try {
      if (existing) await offerApi.updateTemplate(existing.id, input);
      else await offerApi.createTemplate(input);
      await onDone(t('offer.templates.notice.saved', { name: input.name }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k={existing ? 'offer.templates.form.edit' : 'offer.templates.form.create'} />}
      titleText={t(existing ? 'offer.templates.form.edit' : 'offer.templates.form.create')}
      width="2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <Field
          label={<T k="offer.templates.form.name" />}
          value={name}
          maxLength={120}
          autoFocus
          onChange={(event) => setName(event.target.value)}
        />
        <Field
          label={<T k="offer.form.subject" />}
          value={subject}
          maxLength={190}
          onChange={(event) => setSubject(event.target.value)}
        />
        <TextArea
          label={<T k="offer.form.body" />}
          rows={12}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <PlaceholderList names={placeholders} />
        <div className="pb-2">
          <CheckCard checked={active} onChange={setActive} title={<T k="offer.templates.form.active" />} />
        </div>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim() === '' || subject.trim() === '' || body.trim() === ''}
          submitLabel={<T k="dialog.save" />}
        />
      </div>
    </Dialog>
  );
}
