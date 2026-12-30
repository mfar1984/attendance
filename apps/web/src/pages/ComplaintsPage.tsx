import { Eye, Paperclip, ShieldAlert, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, Feedback } from '../components/Dialog';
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
import { StaffPicker } from '../components/StaffPicker';
import { Badge, Button, SelectField, TextArea } from '../components/ui';
import {
  COMPLAINT_STATUSES,
  complaintApi,
  type ComplaintDetail,
  type ComplaintRow,
  type ComplaintStatus,
  type StaffRef,
} from '../lib/hr4a-api';
import { formatDateOnly, formatDateTime } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

export const COMPLAINT_TONE: Record<ComplaintStatus, 'warning' | 'info' | 'success' | 'neutral'> = {
  new: 'warning',
  in_review: 'info',
  resolved: 'success',
  dismissed: 'neutral',
};

const STATUS_DOT: Record<ComplaintStatus, string> = {
  new: 'bg-amber-500',
  in_review: 'bg-sky-500',
  resolved: 'bg-emerald-500',
  dismissed: 'bg-slate-300',
};

export function ComplaintStatusBadge({ status }: { status: ComplaintStatus }): ReactNode {
  return (
    <Badge tone={COMPLAINT_TONE[status]}>
      <T k={`complaint.status.${status}`} />
    </Badge>
  );
}

/**
 * Staff complaints, for appointed handlers.
 *
 * Holding the screen is not enough to read anything: the server lists only complaints this account
 * was appointed to handle, and never one about the account's own person. Opening a complaint is
 * recorded in its access log, which every handler of it can read.
 */
export function ComplaintsPage(): ReactNode {
  const { t } = useLabels();
  const [rows, setRows] = useState<ComplaintRow[]>([]);
  const [counts, setCounts] = useState<Partial<Record<ComplaintStatus, number>>>({});
  const [isHandler, setIsHandler] = useState(true);
  const [chip, setChip] = useState<ComplaintStatus | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await complaintApi.list({ status: chip, search: search.trim() || undefined });
      setRows(result.items);
      setCounts(result.counts);
      setIsHandler(result.isHandler);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setLoading(false);
    }
  }, [chip, search, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  const total = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <PanelCard title={<T k="complaint.title" />} subtitle={<T k="complaint.subtitle" />}>
      {!isHandler ? (
        <PanelBody>
          <PanelNote tone="warn" icon={<ShieldAlert className="size-3.5" aria-hidden />}>
            <T k="complaint.notHandler" />
          </PanelNote>
        </PanelBody>
      ) : (
        <>
          <PanelSection title={<T k="complaint.count" vars={{ count: total }} />} />
          <ChipBar
            chips={COMPLAINT_STATUSES.map((status) => ({
              id: status,
              label: <T k={`complaint.status.${status}`} />,
              count: counts[status] ?? 0,
              dot: STATUS_DOT[status],
            }))}
            active={chip}
            onChange={(id) => setChip(id as ComplaintStatus | undefined)}
          />
          <FilterRow
            search={search}
            onSearch={setSearch}
            placeholder={t('complaint.search')}
            dirty={search.length > 0}
            onReset={() => setSearch('')}
          />
          {error !== null && (
            <PanelBody className="pb-0">
              <Feedback error={error} />
            </PanelBody>
          )}
          <RecordTable
            framed
            loading={loading}
            rowCount={rows.length}
            empty={<T k="complaint.empty" />}
            columns={[
              { header: <T k="complaint.column.ref" />, width: 'w-32' },
              { header: <T k="complaint.column.subject" /> },
              { header: <T k="complaint.column.category" />, width: 'w-44' },
              { header: <T k="complaint.column.date" />, width: 'w-28' },
              { header: <T k="complaint.column.handler" />, width: 'w-40' },
              { header: <T k="panel.column.status" />, width: 'w-32' },
              { header: <T k="panel.column.actions" />, width: 'w-16', align: 'right' },
            ]}
          >
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
                <td className="px-5 py-2.5 font-mono text-xs text-slate-700">{row.refNo}</td>
                <td className="px-2 py-2.5">
                  <span className="block font-medium text-slate-800">{row.subject}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                    {row.anonymous && (
                      <Badge tone="accent">
                        <T k="complaint.anonymous" />
                      </Badge>
                    )}
                    {row.attachments > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <Paperclip className="size-3" aria-hidden />
                        {row.attachments}
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-2 py-2.5 text-slate-700">{row.category?.name ?? '—'}</td>
                <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">
                  {formatDateOnly(row.submittedOn)}
                </td>
                <td className="px-2 py-2.5 text-slate-700">
                  {row.handler?.staff.fullName ?? <span className="text-slate-400"><T k="complaint.unassigned" /></span>}
                </td>
                <td className="px-2 py-2.5">
                  <ComplaintStatusBadge status={row.status} />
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
        </>
      )}

      {viewing !== null && (
        <ComplaintDialog id={viewing} onClose={() => setViewing(null)} onChanged={() => void load()} />
      )}
    </PanelCard>
  );
}

// ---------------------------------------------------------------------------

function ComplaintDialog({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }): ReactNode {
  const { t } = useLabels();
  const [complaint, setComplaint] = useState<ComplaintDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<'note' | 'reply'>('note');
  const [body, setBody] = useState('');
  const [nextStatus, setNextStatus] = useState<ComplaintStatus | ''>('');
  const [outcome, setOutcome] = useState('');
  const [handlerId, setHandlerId] = useState('');
  const [accused, setAccused] = useState<StaffRef | null>(null);
  const [editAccused, setEditAccused] = useState(false);

  const reload = useCallback(async () => {
    try {
      const detail = await complaintApi.get(id);
      setComplaint(detail);
      setHandlerId(detail.handlerAccountId === null ? '' : String(detail.handlerAccountId));
      setNextStatus('');
      setOutcome(detail.outcome ?? '');
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    }
  }, [id, t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const run = async (work: () => Promise<unknown>, message: string): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      setNotice(message);
      await reload();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  };

  const title = complaint ? t('complaint.detail.title', { ref: complaint.refNo }) : t('app.loading');
  const closing = nextStatus === 'resolved' || nextStatus === 'dismissed';

  return (
    <Dialog title={title} titleText={title} width="2xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} notice={notice} />
        {complaint === null ? (
          <p className="text-sm text-slate-500">
            <T k="app.loading" />
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <ComplaintStatusBadge status={complaint.status} />
              {complaint.anonymous && (
                <Badge tone="accent">
                  <T k="complaint.anonymous" />
                </Badge>
              )}
              <span className="text-xs text-slate-500">{formatDateOnly(complaint.submittedOn)}</span>
              {complaint.category && <span className="text-xs text-slate-500">· {complaint.category.name}</span>}
            </div>

            <div>
              <h3 className="text-base font-semibold text-slate-800">{complaint.subject}</h3>
              <p className="mt-1 text-sm whitespace-pre-wrap text-slate-700">{complaint.description}</p>
            </div>

            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  <T k="complaint.detail.complainant" />
                </dt>
                <dd className="text-slate-800">
                  {complaint.anonymous ? (
                    <T k="complaint.anonymous" />
                  ) : (
                    personLine(complaint.complainant)
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">
                  <T k="complaint.detail.accused" />
                </dt>
                <dd className="text-slate-800">
                  {complaint.accused ? personLine(complaint.accused) : <T k="complaint.detail.none" />}
                  {complaint.mayEdit && !editAccused && (
                    <button type="button" className="ml-2 text-xs text-sky-700 underline" onClick={() => setEditAccused(true)}>
                      <T k="complaint.detail.change" />
                    </button>
                  )}
                </dd>
              </div>
            </dl>

            {editAccused && (
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <StaffPicker<StaffRef>
                  value={accused}
                  onChange={setAccused}
                  search={complaintApi.searchStaff}
                  hint={<T k="complaint.detail.accusedHint" />}
                />
                <div className="flex gap-2">
                  <Button
                    disabled={busy}
                    onClick={() =>
                      void run(() => complaintApi.update(id, { accusedStaffId: accused?.id ?? null }), t('complaint.notice.saved')).then(() =>
                        setEditAccused(false),
                      )
                    }
                  >
                    <T k="complaint.assign.save" />
                  </Button>
                  <Button variant="ghost" onClick={() => setEditAccused(false)}>
                    <T k="dialog.cancel" />
                  </Button>
                </div>
              </div>
            )}

            <section>
              <h4 className="mb-1 text-sm font-semibold text-slate-700">
                <T k="complaint.detail.attachments" />
              </h4>
              {complaint.attachments.length === 0 ? (
                <p className="text-sm text-slate-500">
                  <T k="complaint.detail.noAttachments" />
                </p>
              ) : (
                <ul className="flex flex-wrap gap-2">
                  {complaint.attachments.map((file) => (
                    <li key={file.id}>
                      <a
                        href={complaintApi.fileUrl(id, file.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50"
                      >
                        <Paperclip className="size-3.5" aria-hidden />
                        {file.displayName} · {Math.max(1, Math.round(file.sizeBytes / 1024))} KB
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {complaint.outcome && (
              <PanelNote tone="success">
                <span className="font-medium">
                  <T k="complaint.detail.outcome" />:
                </span>{' '}
                {complaint.outcome}
              </PanelNote>
            )}

            <section>
              <h4 className="mb-1 text-sm font-semibold text-slate-700">
                <T k="complaint.detail.timeline" />
              </h4>
              {complaint.actions.length === 0 ? (
                <p className="text-sm text-slate-500">—</p>
              ) : (
                <ol className="space-y-2">
                  {complaint.actions.map((action) => (
                    <li
                      key={action.id}
                      className={
                        action.kind === 'note'
                          ? 'rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2'
                          : 'rounded-lg border border-slate-200 px-3 py-2'
                      }
                    >
                      <p className="text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          <T k={`complaint.action.kind.${action.kind}`} />
                        </span>{' '}
                        · {action.actorLabel} ·{' '}
                        {action.createdAt === null ? formatDateOnly(action.onDate) : formatDateTime(action.createdAt)}
                      </p>
                      {action.kind === 'status' && action.toStatus !== null && (
                        <p className="text-sm text-slate-700">
                          {action.fromStatus !== null && <T k={`complaint.status.${action.fromStatus as ComplaintStatus}`} />} →{' '}
                          <T k={`complaint.status.${action.toStatus as ComplaintStatus}`} />
                        </p>
                      )}
                      {action.body && <p className="mt-0.5 text-sm whitespace-pre-wrap text-slate-700">{action.body}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {complaint.mayEdit ? (
              <section className="space-y-3 rounded-lg border border-slate-200 p-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField label={<T k="complaint.assign" />} value={handlerId} onChange={(event) => setHandlerId(event.target.value)}>
                    <option value="">{t('complaint.unassigned')}</option>
                    {complaint.assignable.map((handler) => (
                      <option key={handler.id} value={handler.id}>
                        {handler.fullName}
                      </option>
                    ))}
                  </SelectField>
                  <div className="flex items-end">
                    <Button
                      variant="ghost"
                      disabled={busy || handlerId === (complaint.handlerAccountId === null ? '' : String(complaint.handlerAccountId))}
                      onClick={() =>
                        void run(
                          () => complaintApi.update(id, { handlerAccountId: handlerId === '' ? null : Number(handlerId) }),
                          t('complaint.notice.saved'),
                        )
                      }
                    >
                      <T k="complaint.assign.save" />
                    </Button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <SelectField
                    label={<T k="complaint.status.change" />}
                    value={nextStatus}
                    onChange={(event) => setNextStatus(event.target.value as ComplaintStatus | '')}
                  >
                    <option value="">—</option>
                    {complaint.nextStatuses.map((status) => (
                      <option key={status} value={status}>
                        {t(`complaint.status.${status}`)}
                      </option>
                    ))}
                  </SelectField>
                  <div className="flex items-end">
                    <Button
                      disabled={busy || nextStatus === '' || (closing && outcome.trim() === '')}
                      onClick={() =>
                        nextStatus !== '' &&
                        void run(() => complaintApi.setStatus(id, nextStatus, closing ? outcome : undefined), t('complaint.notice.saved'))
                      }
                    >
                      <T k="complaint.status.apply" />
                    </Button>
                  </div>
                </div>
                {closing && (
                  <TextArea
                    label={<T k="complaint.status.outcome" />}
                    value={outcome}
                    maxLength={4000}
                    onChange={(event) => setOutcome(event.target.value)}
                  />
                )}

                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('complaint.action.add')}>
                    {(['note', 'reply'] as const).map((option) => (
                      <label
                        key={option}
                        className={`cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                          kind === option ? 'border-sky-400 bg-sky-50 text-sky-800' : 'border-slate-300 text-slate-700'
                        }`}
                      >
                        <input type="radio" className="sr-only" checked={kind === option} onChange={() => setKind(option)} />
                        <T k={`complaint.action.kind.${option}`} />
                      </label>
                    ))}
                  </div>
                  <TextArea
                    label={<T k="complaint.action.body" />}
                    hint={<T k="complaint.action.noteHint" />}
                    value={body}
                    maxLength={4000}
                    onChange={(event) => setBody(event.target.value)}
                  />
                  <Button
                    disabled={busy || body.trim() === ''}
                    onClick={() =>
                      void run(() => complaintApi.act(id, kind, body.trim()), t('complaint.notice.saved')).then(() => setBody(''))
                    }
                  >
                    <T k="complaint.action.add" />
                  </Button>
                </div>
              </section>
            ) : (
              <PanelNote tone="info" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <T k="complaint.readOnly" />
              </PanelNote>
            )}

            <section>
              <h4 className="mb-1 text-sm font-semibold text-slate-700">
                <T k="complaint.detail.access" />
              </h4>
              <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs text-slate-600">
                {complaint.accessLogs.map((log) => (
                  <li key={log.id}>
                    {formatDateTime(log.createdAt)} · {log.actorLabel} · <T k={accessKey(log.action)} />
                    {log.detail ? ` · ${log.detail}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </div>
    </Dialog>
  );
}

function accessKey(action: string) {
  switch (action) {
    case 'download':
      return 'complaint.access.download' as const;
    case 'status':
      return 'complaint.access.status' as const;
    case 'note':
      return 'complaint.access.note' as const;
    case 'reply':
      return 'complaint.access.reply' as const;
    case 'update':
      return 'complaint.access.update' as const;
    default:
      return 'complaint.access.view' as const;
  }
}

function personLine(person: StaffRef | null): ReactNode {
  if (person === null) return '—';
  return (
    <>
      {person.fullName}
      <span className="text-xs text-slate-500">
        {' '}
        · {person.employeeNo}
        {person.department ? ` · ${person.department.name}` : ''}
      </span>
    </>
  );
}
