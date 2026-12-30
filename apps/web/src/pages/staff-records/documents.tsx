/**
 * Staf › Rekod Staf › Dokumen, and the documents section of a person's "Rekod" tab.
 *
 * Every open and download goes through the server, which logs it against the document.
 */
import { Download, Eye, FileText, History, Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { ChipBar, FilterRow, PanelBody, PanelCard, PanelSection, RecordTable, RowAction, RowActions } from '../../components/RecordPanel';
import { RemoveDialog } from '../../components/RemoveDialog';
import { StaffPicker } from '../../components/StaffPicker';
import { Badge, Button, CheckCard, Field, SelectField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import {
  DOCUMENT_CATEGORIES,
  documentApi,
  fileSize,
  staffRecordApi,
  type DocumentCategory,
  type DocumentLogRow,
  type StaffDocumentRow,
  type StaffRef,
} from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';
import { DEFAULT_FILE_BYTES, FileField, formatStamp, useMessage } from './shared';

// ===========================================================================
// Documents
// ===========================================================================

export function StaffDocumentsPage(): ReactNode {
  return (
    <PanelCard title={<T k="staffRec.documents.title" />} subtitle={<T k="staffRec.documents.subtitle" />}>
      <DocumentsPanel />
    </PanelCard>
  );
}

/** The documents table. With `staffId`, one person's documents and no staff column. */
export function DocumentsPanel({ staffId }: { staffId?: number }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<StaffDocumentRow[]>([]);
  const [counts, setCounts] = useState<Partial<Record<DocumentCategory, number>>>({});
  const [limit, setLimit] = useState(DEFAULT_FILE_BYTES);
  const [category, setCategory] = useState<DocumentCategory | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<StaffDocumentRow | null>(null);
  const [logOf, setLogOf] = useState<StaffDocumentRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await documentApi.list({ staffId, category, search: search.trim() || undefined });
      setRows(result.items);
      setCounts(result.counts);
      setLimit(result.limits.fileBytes);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [staffId, category, search, message]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search.length > 0 ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  const total = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <>
      <PanelSection
        title={<T k="staffRec.documents.count" vars={{ count: total }} />}
        action={
          can('staff.documents', 'create') ? (
            <Button onClick={() => setUploading(true)}>
              <Plus className="size-4" aria-hidden />
              <T k="staffRec.documents.upload" />
            </Button>
          ) : undefined
        }
      />
      <ChipBar
        chips={DOCUMENT_CATEGORIES.map((id) => ({ id, label: <T k={`staffRec.category.${id}`} />, count: counts[id] ?? 0, dot: 'bg-sky-500' }))}
        active={category}
        onChange={(id) => setCategory(id as DocumentCategory | undefined)}
      />
      {staffId === undefined && (
        <FilterRow
          search={search}
          onSearch={setSearch}
          placeholder={t('staffRec.documents.search')}
          dirty={search.length > 0 || category !== undefined}
          onReset={() => {
            setSearch('');
            setCategory(undefined);
          }}
        />
      )}
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="staffRec.documents.empty" />}
        columns={[
          ...(staffId === undefined ? [{ header: <T k="staffRec.column.staff" />, width: 'w-56' }] : []),
          { header: <T k="staffRec.column.document" /> },
          { header: <T k="staffRec.column.file" />, width: 'w-24' },
          { header: <T k="staffRec.column.shared" />, width: 'w-28' },
          { header: <T k="staffRec.column.uploaded" />, width: 'w-44' },
          { header: <T k="panel.column.actions" />, width: 'w-40', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            {staffId === undefined && (
              <td className="px-5 py-2.5">
                <span className="block font-medium text-slate-800">{row.staff?.fullName}</span>
                <span className="text-xs text-slate-500">
                  {row.staff?.employeeNo}
                  {row.staff?.department ? ` · ${row.staff.department.name}` : ''}
                </span>
              </td>
            )}
            <td className={staffId === undefined ? 'px-2 py-2.5' : 'px-5 py-2.5'}>
              <span className="flex items-center gap-1.5 font-medium text-slate-800">
                <FileText className="size-3.5 shrink-0 text-slate-400" aria-hidden />
                {row.title}
              </span>
              <span className="text-xs text-slate-500">
                <T k={`staffRec.category.${row.category}`} />
                {row.note ? ` · ${row.note}` : ''}
              </span>
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">
              {row.mime === 'application/pdf' ? 'PDF' : row.mime === 'image/png' ? 'PNG' : 'JPEG'}
              <span className="block text-slate-400">{fileSize(row.sizeBytes)}</span>
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={row.visibleToStaff ? 'success' : 'neutral'}>
                <T k={row.visibleToStaff ? 'staffRec.shared.yes' : 'staffRec.shared.no'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">
              {formatStamp(row.createdAt)}
              <span className="block text-slate-400">{row.uploadedByLabel}</span>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                <RowAction
                  icon={<Eye className="size-3.5" aria-hidden />}
                  label={t('staffRec.documents.open')}
                  tone="view"
                  onClick={() => window.open(documentApi.fileUrl(row.id), '_blank', 'noopener')}
                />
                <RowAction
                  icon={<Download className="size-3.5" aria-hidden />}
                  label={t('staffRec.documents.download')}
                  onClick={() => window.location.assign(documentApi.fileUrl(row.id, true))}
                />
                <RowAction icon={<History className="size-3.5" aria-hidden />} label={t('staffRec.documents.log')} onClick={() => setLogOf(row)} />
                {can('staff.documents', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      {uploading && (
        <UploadDialog
          staffId={staffId}
          maxBytes={limit}
          onClose={() => setUploading(false)}
          onSaved={async () => {
            setUploading(false);
            setNotice(t('staffRec.notice.uploaded'));
            await load();
          }}
        />
      )}
      {editing !== null && (
        <EditDocumentDialog
          document={editing}
          onClose={() => setEditing(null)}
          onSaved={async (text) => {
            setEditing(null);
            setNotice(text);
            await load();
          }}
        />
      )}
      {logOf !== null && <DocumentLogDialog document={logOf} onClose={() => setLogOf(null)} />}
    </>
  );
}

function UploadDialog({
  staffId,
  maxBytes,
  onClose,
  onSaved,
}: {
  staffId?: number;
  maxBytes: number;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [staff, setStaff] = useState<StaffRef | null>(null);
  const [category, setCategory] = useState<DocumentCategory>('contract');
  const [title, setTitle] = useState('');
  const [visible, setVisible] = useState(false);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const target = staffId ?? staff?.id ?? null;

  const submit = async (): Promise<void> => {
    if (target === null || file === null) return;
    setBusy(true);
    setError(null);
    try {
      await documentApi.upload({ staffId: target, category, title: title.trim(), visibleToStaff: visible, note: note.trim() }, file);
      await onSaved();
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="staffRec.documents.upload" />} titleText={t('staffRec.documents.upload')} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        {staffId === undefined && (
          <StaffPicker<StaffRef> value={staff} onChange={setStaff} search={staffRecordApi.searchStaff} hint={<T k="staffRec.staffHint" />} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={<T k="staffRec.documents.field.category" />} value={category} onChange={(event) => setCategory(event.target.value as DocumentCategory)}>
            {DOCUMENT_CATEGORIES.map((id) => (
              <option key={id} value={id}>
                {t(`staffRec.category.${id}`)}
              </option>
            ))}
          </SelectField>
          <Field label={<T k="staffRec.documents.field.title" />} value={title} maxLength={190} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <FileField
          label={<T k="staffRec.documents.field.file" />}
          hint={<T k="staffRec.documents.field.fileHint" vars={{ size: String(Math.round(maxBytes / 1024 / 1024)) }} />}
          accept="image/png,image/jpeg,application/pdf"
          maxBytes={maxBytes}
          file={file}
          onChange={setFile}
        />
        <CheckCard
          checked={visible}
          onChange={setVisible}
          title={<T k="staffRec.documents.field.visible" />}
          hint={<T k="staffRec.documents.field.visibleHint" />}
        />
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={target === null || file === null || title.trim() === ''}
          submitLabel={<T k="staffRec.documents.upload" />}
        />
      </div>
    </Dialog>
  );
}

function EditDocumentDialog({
  document,
  onClose,
  onSaved,
}: {
  document: StaffDocumentRow;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [category, setCategory] = useState<DocumentCategory>(document.category);
  const [title, setTitle] = useState(document.title);
  const [visible, setVisible] = useState(document.visibleToStaff);
  const [note, setNote] = useState(document.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await documentApi.save(document.id, { category, title: title.trim(), visibleToStaff: visible, note: note.trim() || null });
      await onSaved(t('staffRec.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="staffRec.documents.edit" />} titleText={t('staffRec.documents.edit')} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={<T k="staffRec.documents.field.category" />} value={category} onChange={(event) => setCategory(event.target.value as DocumentCategory)}>
            {DOCUMENT_CATEGORIES.map((id) => (
              <option key={id} value={id}>
                {t(`staffRec.category.${id}`)}
              </option>
            ))}
          </SelectField>
          <Field label={<T k="staffRec.documents.field.title" />} value={title} maxLength={190} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <CheckCard
          checked={visible}
          onChange={setVisible}
          title={<T k="staffRec.documents.field.visible" />}
          hint={<T k="staffRec.documents.field.visibleHint" />}
        />
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={title.trim() === ''}
          secondary={
            can('staff.documents', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && (
        <RemoveDialog
          title={<T k="staffRec.documents.remove" />}
          titleText={t('staffRec.documents.remove')}
          description={
            <>
              <span className="block font-medium">{document.title}</span>
              <span className="mt-1 block text-xs text-slate-500">
                <T k="staffRec.documents.removeHint" />
              </span>
            </>
          }
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await documentApi.remove(document.id);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

export function DocumentLogDialog({ document, onClose }: { document: StaffDocumentRow; onClose: () => void }): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [rows, setRows] = useState<DocumentLogRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    documentApi
      .log(document.id)
      .then((result) => setRows(result.items))
      .catch((cause: unknown) => setError(message(cause)));
  }, [document.id, message]);

  const title = t('staffRec.log.title', { title: document.title });
  return (
    <Dialog title={title} titleText={title} width="lg" onClose={onClose}>
      <div className="space-y-3">
        <Feedback error={error} />
        <RecordTable
          framed
          loading={rows === null && error === null}
          rowCount={rows?.length ?? 0}
          empty={<T k="staffRec.log.empty" />}
          columns={[{ header: <T k="staffRec.log.when" />, width: 'w-44' }, { header: <T k="staffRec.log.who" /> }, { header: <T k="staffRec.log.what" />, width: 'w-44' }]}
        >
          {(rows ?? []).map((row) => (
            <tr key={row.id} className="border-b border-slate-100">
              <td className="px-5 py-2 text-xs tabular-nums text-slate-600">{formatStamp(row.createdAt)}</td>
              <td className="px-2 py-2 text-slate-800">{row.actorLabel}</td>
              <td className="px-2 py-2 text-xs text-slate-600">
                <T k={`staffRec.log.action.${row.action}`} />
              </td>
            </tr>
          ))}
        </RecordTable>
        <DialogFooter onClose={onClose} />
      </div>
    </Dialog>
  );
}
