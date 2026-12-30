/**
 * Staf › Rekod Staf › Pengumuman: announcements, memos and policies, and who has acknowledged them.
 *
 * Written as a draft, published by a role with the "Terbit" action, archived when no longer
 * current. A published one is not edited, so what people confirmed reading stays what they read.
 * Nothing is emailed or pushed: staff see it in Saya, on their home page and on the bell.
 */
import { Archive, Eye, Paperclip, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { ChipBar, FilterRow, PanelBody, PanelCard, PanelNote, PanelSection, RecordTable, RowAction, RowActions } from '../../components/RecordPanel';
import { RemoveDialog } from '../../components/RemoveDialog';
import { Badge, Button, CheckCard, Field, SelectField, TextArea } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { formatDateOnly } from '../../lib/operations-api';
import {
  ANNOUNCEMENT_KINDS,
  announcementApi,
  fileSize,
  type AckCounts,
  type AckPerson,
  type AnnouncementKind,
  type AnnouncementRow,
  type AnnouncementStatus,
} from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';
import { DEFAULT_FILE_BYTES, FileField, formatStamp, useMessage } from './shared';

type Named = Array<{ id: number; name: string }>;

const STATUS_TONE = { draft: 'neutral', published: 'success', archived: 'warning' } as const;

export function AnnouncementStatusBadge({ status }: { status: AnnouncementStatus }): ReactNode {
  return (
    <Badge tone={STATUS_TONE[status]}>
      <T k={`staffRec.ann.status.${status}`} />
    </Badge>
  );
}

export function AnnouncementKindBadge({ kind }: { kind: AnnouncementKind }): ReactNode {
  return (
    <Badge tone={kind === 'policy' ? 'accent' : kind === 'memo' ? 'info' : 'neutral'}>
      <T k={`staffRec.ann.kind.${kind}`} />
    </Badge>
  );
}

function AckSummary({ acks }: { acks: AckCounts | null }): ReactNode {
  if (acks === null) return <span className="text-xs text-slate-400">—</span>;
  return (
    <span className="text-xs tabular-nums text-slate-700">
      {acks.acknowledged}/{acks.audience}
      {acks.rate !== null && <span className="ml-1 text-slate-500">({acks.rate.toFixed(1)}%)</span>}
    </span>
  );
}

function audienceText(row: AnnouncementRow, departments: Named, locations: Named, everyone: string): string {
  if (row.audience === 'all') return everyone;
  const names = row.targets.map((target) =>
    target.departmentId !== null
      ? (departments.find((item) => item.id === target.departmentId)?.name ?? `#${String(target.departmentId)}`)
      : (locations.find((item) => item.id === target.locationId)?.name ?? `#${String(target.locationId)}`),
  );
  return names.join(', ') || '—';
}

export function StaffAnnouncementsPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [status, setStatus] = useState<AnnouncementStatus | undefined>(undefined);
  const [rows, setRows] = useState<AnnouncementRow[]>([]);
  const [counts, setCounts] = useState<Partial<Record<AnnouncementStatus, number>>>({});
  const [departments, setDepartments] = useState<Named>([]);
  const [locations, setLocations] = useState<Named>([]);
  const [maxBytes, setMaxBytes] = useState(DEFAULT_FILE_BYTES);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<AnnouncementRow | 'new' | null>(null);
  const [opened, setOpened] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await announcementApi.list(status);
      setRows(result.items);
      setCounts(result.counts);
      setDepartments(result.departments);
      setLocations(result.locations);
      setMaxBytes(result.limits.fileBytes);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [status, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const needle = search.trim().toLowerCase();
  const shown = needle === '' ? rows : rows.filter((row) => row.title.toLowerCase().includes(needle));
  const everyone = t('staffRec.ann.audience.all');

  return (
    <PanelCard title={<T k="staffRec.announcements.title" />} subtitle={<T k="staffRec.ann.subtitle" />}>
      <PanelSection
        title={<T k="staffRec.ann.count" vars={{ count: shown.length }} />}
        action={
          can('staff.announcements', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="staffRec.ann.add" />
            </Button>
          ) : undefined
        }
      />
      <ChipBar
        chips={[
          { id: 'draft', label: <T k="staffRec.ann.status.draft" />, count: counts.draft ?? 0, dot: 'bg-slate-400' },
          { id: 'published', label: <T k="staffRec.ann.status.published" />, count: counts.published ?? 0, dot: 'bg-emerald-500' },
          { id: 'archived', label: <T k="staffRec.ann.status.archived" />, count: counts.archived ?? 0, dot: 'bg-amber-500' },
        ]}
        active={status}
        onChange={(id) => setStatus(id as AnnouncementStatus | undefined)}
      />
      <FilterRow search={search} onSearch={setSearch} placeholder={t('staffRec.ann.search')} dirty={search.length > 0} onReset={() => setSearch('')} />
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={loading}
        rowCount={shown.length}
        empty={<T k="staffRec.ann.empty" />}
        columns={[
          { header: <T k="staffRec.ann.titleField" /> },
          { header: <T k="staffRec.ann.audience" />, width: 'w-48' },
          { header: <T k="panel.column.status" />, width: 'w-40' },
          { header: <T k="staffRec.ann.acks" />, width: 'w-28' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {shown.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <button type="button" className="block text-left font-medium text-slate-800 hover:text-brand-600 hover:underline" onClick={() => setOpened(row.id)}>
                {row.title}
              </button>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <AnnouncementKindBadge kind={row.kind} />
                {row.attachmentName !== null && <Paperclip className="size-3.5" aria-label={t('staffRec.ann.attachment')} />}
                {!row.requiresAck && <T k="staffRec.ann.noAck" />}
              </span>
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{audienceText(row, departments, locations, everyone)}</td>
            <td className="px-2 py-2.5">
              <AnnouncementStatusBadge status={row.status} />
              <span className="block text-xs text-slate-500">
                {row.status === 'draft' ? formatStamp(row.createdAt) : formatStamp(row.publishedAt)}
                {row.expiresOn !== null && (
                  <>
                    {' · '}
                    <T k="staffRec.ann.until" vars={{ date: formatDateOnly(row.expiresOn) }} />
                  </>
                )}
              </span>
            </td>
            <td className="px-2 py-2.5">{row.requiresAck ? <AckSummary acks={row.acks} /> : <span className="text-xs text-slate-400">—</span>}</td>
            <td className="px-2 py-2.5">
              <RowActions>
                <RowAction icon={<Eye className="size-3.5" aria-hidden />} label={t('staffRec.ann.open')} tone="view" onClick={() => setOpened(row.id)} />
                {row.status === 'draft' && can('staff.announcements', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <AnnouncementDialog
          announcement={editing === 'new' ? null : editing}
          departments={departments}
          locations={locations}
          maxBytes={maxBytes}
          onClose={() => setEditing(null)}
          onSaved={async (text) => {
            setEditing(null);
            setNotice(text);
            await load();
          }}
        />
      )}
      {opened !== null && (
        <AnnouncementDetail
          id={opened}
          audience={(row) => audienceText(row, departments, locations, everyone)}
          onClose={() => setOpened(null)}
          onChanged={async (text) => {
            setNotice(text);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function TargetList({ items, selected, onChange, disabled }: { items: Named; selected: number[]; onChange: (ids: number[]) => void; disabled: boolean }): ReactNode {
  return (
    <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
      {items.map((item) => (
        <label key={item.id} className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            disabled={disabled}
            checked={selected.includes(item.id)}
            onChange={(event) => onChange(event.target.checked ? [...selected, item.id] : selected.filter((id) => id !== item.id))}
          />
          {item.name}
        </label>
      ))}
    </div>
  );
}

function AnnouncementDialog({
  announcement,
  departments,
  locations,
  maxBytes,
  onClose,
  onSaved,
}: {
  announcement: AnnouncementRow | null;
  departments: Named;
  locations: Named;
  maxBytes: number;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [kind, setKind] = useState<AnnouncementKind>(announcement?.kind ?? 'announcement');
  const [title, setTitle] = useState(announcement?.title ?? '');
  const [body, setBody] = useState(announcement?.body ?? '');
  const [audience, setAudience] = useState<'all' | 'selected'>(announcement?.audience ?? 'all');
  const [departmentIds, setDepartmentIds] = useState<number[]>(announcement?.targets.flatMap((row) => (row.departmentId === null ? [] : [row.departmentId])) ?? []);
  const [locationIds, setLocationIds] = useState<number[]>(announcement?.targets.flatMap((row) => (row.locationId === null ? [] : [row.locationId])) ?? []);
  const [requiresAck, setRequiresAck] = useState(announcement?.requiresAck ?? true);
  const [expiresOn, setExpiresOn] = useState(announcement?.expiresOn?.slice(0, 10) ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [dropFile, setDropFile] = useState(false);
  const [loaded, setLoaded] = useState(announcement === null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const heading = t(announcement === null ? 'staffRec.ann.add' : 'staffRec.ann.edit');

  // The list leaves the body out; the dialog reads it.
  useEffect(() => {
    if (announcement === null) return;
    let live = true;
    announcementApi
      .get(announcement.id)
      .then((row) => {
        if (!live) return;
        setBody(row.body ?? '');
        setLoaded(true);
      })
      .catch((cause: unknown) => {
        if (live) setError(message(cause));
      });
    return () => {
      live = false;
    };
  }, [announcement, message]);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input = {
        kind,
        title: title.trim(),
        body: body.trim(),
        audience,
        departmentIds: audience === 'all' ? [] : departmentIds,
        locationIds: audience === 'all' ? [] : locationIds,
        requiresAck,
        expiresOn: expiresOn || null,
      };
      const saved = announcement === null ? await announcementApi.add(input) : await announcementApi.save(announcement.id, input);
      if (file !== null) await announcementApi.attach(saved.id, file);
      else if (dropFile && announcement?.attachmentName) await announcementApi.detach(saved.id);
      await onSaved(t('staffRec.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  const noTargets = audience === 'selected' && departmentIds.length === 0 && locationIds.length === 0;

  return (
    <Dialog title={heading} titleText={heading} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label={<T k="staffRec.ann.kind" />} value={kind} onChange={(event) => setKind(event.target.value as AnnouncementKind)}>
            {ANNOUNCEMENT_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.ann.kind.${value}`)}
              </option>
            ))}
          </SelectField>
          <Field wrapperClassName="sm:col-span-2" label={<T k="staffRec.ann.titleField" />} value={title} maxLength={190} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <TextArea label={<T k="staffRec.ann.body" />} rows={8} value={body} maxLength={20000} disabled={!loaded} onChange={(event) => setBody(event.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={<T k="staffRec.ann.audience" />} value={audience} onChange={(event) => setAudience(event.target.value as 'all' | 'selected')}>
            <option value="all">{t('staffRec.ann.audience.all')}</option>
            <option value="selected">{t('staffRec.ann.audience.selected')}</option>
          </SelectField>
          <Field label={<T k="staffRec.ann.expiresOn" />} hint={<T k="staffRec.ann.expiresHint" />} type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} />
        </div>
        {audience === 'selected' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                <T k="staffRec.ann.departments" />
              </p>
              <TargetList items={departments} selected={departmentIds} onChange={setDepartmentIds} disabled={busy} />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">
                <T k="staffRec.ann.locations" />
              </p>
              <TargetList items={locations} selected={locationIds} onChange={setLocationIds} disabled={busy} />
            </div>
            <p className="text-xs text-slate-500 sm:col-span-2">
              <T k="staffRec.ann.targetsHint" />
            </p>
          </div>
        )}
        <CheckCard checked={requiresAck} onChange={setRequiresAck} title={<T k="staffRec.ann.requiresAck" />} hint={<T k="staffRec.ann.requiresAckHint" />} />
        <FileField
          label={<T k="staffRec.ann.attachment" />}
          hint={
            announcement?.attachmentName && file === null && !dropFile ? (
              <span className="flex flex-wrap items-center gap-2">
                <T k="staffRec.ann.attachmentCurrent" vars={{ size: fileSize(announcement.attachmentBytes ?? 0) }} />
                <button type="button" className="text-rose-700 hover:underline" onClick={() => setDropFile(true)}>
                  <T k="staffRec.ann.attachmentRemove" />
                </button>
              </span>
            ) : (
              <T k="staffRec.ann.attachmentHint" vars={{ size: String(Math.round(maxBytes / 1024 / 1024)) }} />
            )
          }
          accept="application/pdf,.pdf"
          maxBytes={maxBytes}
          file={file}
          onChange={setFile}
        />
        <PanelNote tone="info">
          <T k="staffRec.ann.draftHint" />
        </PanelNote>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={!loaded || title.trim() === '' || body.trim() === '' || noTargets}
          submitLabel={<T k="staffRec.ann.saveDraft" />}
          secondary={
            announcement !== null && can('staff.announcements', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && announcement !== null && (
        <RemoveDialog
          title={<T k="staffRec.ann.remove" />}
          titleText={t('staffRec.ann.remove')}
          description={announcement.title}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await announcementApi.remove(announcement.id);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

function AnnouncementDetail({
  id,
  audience,
  onClose,
  onChanged,
}: {
  id: number;
  audience: (row: AnnouncementRow) => string;
  onClose: () => void;
  onChanged: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [row, setRow] = useState<AnnouncementRow | null>(null);
  const [view, setView] = useState<'belum' | 'sudah'>('belum');
  const [search, setSearch] = useState('');
  const [people, setPeople] = useState<AckPerson[] | null>(null);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'publish' | 'archive' | null>(null);

  const loadRow = useCallback(async () => {
    try {
      setRow(await announcementApi.get(id));
    } catch (cause) {
      setError(message(cause));
    }
  }, [id, message]);

  useEffect(() => {
    void loadRow();
  }, [loadRow]);

  const status = row?.status;
  useEffect(() => {
    if (status === undefined || status === 'draft') return;
    let live = true;
    const timer = window.setTimeout(() => {
      announcementApi
        .acks(id, view, search.trim() || undefined)
        .then((result) => {
          if (!live) return;
          setPeople(result.items);
          setTotal(result.total);
        })
        .catch((cause: unknown) => {
          if (live) setError(message(cause));
        });
    }, search.length > 0 ? 250 : 0);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [id, status, view, search, message]);

  const act = async (kind: 'publish' | 'archive'): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      if (kind === 'publish') await announcementApi.publish(id);
      else await announcementApi.archive(id);
      setConfirm(null);
      await loadRow();
      await onChanged(t(kind === 'publish' ? 'staffRec.ann.published' : 'staffRec.ann.archived'));
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const heading = row?.title ?? t('staffRec.ann.open');

  return (
    <Dialog title={heading} titleText={heading} width="2xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        {row !== null && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <AnnouncementKindBadge kind={row.kind} />
              <AnnouncementStatusBadge status={row.status} />
              <span>{audience(row)}</span>
              {row.publishedAt !== null && (
                <span>
                  · <T k="staffRec.ann.publishedBy" vars={{ name: row.publishedByLabel ?? '—', when: formatStamp(row.publishedAt) }} />
                </span>
              )}
              {row.expiresOn !== null && (
                <span>
                  · <T k="staffRec.ann.until" vars={{ date: formatDateOnly(row.expiresOn) }} />
                </span>
              )}
            </div>
            <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm whitespace-pre-wrap text-slate-800">{row.body}</div>
            {row.attachmentName !== null && (
              <a
                href={announcementApi.fileUrl(row.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Paperclip className="size-3.5" aria-hidden />
                {row.attachmentName} · {fileSize(row.attachmentBytes ?? 0)}
              </a>
            )}
            {row.status !== 'draft' && row.requiresAck && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-800">
                    <T k="staffRec.ann.acks" />: <AckSummary acks={row.acks} />
                  </p>
                  <div className="flex gap-1">
                    {(['belum', 'sudah'] as const).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={view === value}
                        onClick={() => setView(value)}
                        className={
                          view === value
                            ? 'rounded-full border border-slate-400 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 shadow-sm'
                            : 'rounded-full border border-transparent px-2.5 py-1 text-xs font-medium text-slate-600 hover:border-slate-300'
                        }
                      >
                        <T k={value === 'belum' ? 'staffRec.ann.notYet' : 'staffRec.ann.done'} />
                      </button>
                    ))}
                  </div>
                </div>
                <Field label={<T k="staffRec.ann.searchPeople" />} value={search} onChange={(event) => setSearch(event.target.value)} />
                <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                  {people !== null && people.length === 0 && (
                    <li className="px-3 py-2 text-sm text-slate-500">
                      <T k="staffRec.ann.nobody" />
                    </li>
                  )}
                  {(people ?? []).map((person) => (
                    <li key={person.id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm">
                      <Link to={`/staf/${String(person.id)}`} className="text-slate-800 hover:text-brand-600 hover:underline">
                        {person.fullName} <span className="text-xs text-slate-500">{person.employeeNo}</span>
                      </Link>
                      <span className="text-xs text-slate-500">{person.department?.name ?? ''}{person.acknowledgedAt !== null ? ` · ${formatStamp(person.acknowledgedAt)}` : ''}</span>
                    </li>
                  ))}
                </ul>
                {people !== null && total > people.length && (
                  <p className="text-xs text-slate-500">
                    <T k="staffRec.ann.more" vars={{ shown: people.length, total }} />
                  </p>
                )}
              </div>
            )}
          </>
        )}
        <DialogFooter
          onClose={onClose}
          secondary={
            row === null ? undefined : (
              <span className="flex flex-wrap gap-2">
                {row.status === 'draft' && can('staff.announcements', 'publish') && (
                  <Button onClick={() => setConfirm('publish')} disabled={busy}>
                    <Send className="size-4" aria-hidden />
                    <T k="staffRec.ann.publish" />
                  </Button>
                )}
                {row.status === 'published' && can('staff.announcements', 'edit') && (
                  <Button variant="ghost" onClick={() => setConfirm('archive')} disabled={busy}>
                    <Archive className="size-4" aria-hidden />
                    <T k="staffRec.ann.archive" />
                  </Button>
                )}
              </span>
            )
          }
        />
      </div>
      {confirm !== null && row !== null && (
        <Dialog
          title={<T k={confirm === 'publish' ? 'staffRec.ann.publishConfirm' : 'staffRec.ann.archiveConfirm'} />}
          titleText={t(confirm === 'publish' ? 'staffRec.ann.publishConfirm' : 'staffRec.ann.archiveConfirm')}
          onClose={() => setConfirm(null)}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-700">
              <T k={confirm === 'publish' ? 'staffRec.ann.publishHint' : 'staffRec.ann.archiveHint'} vars={{ audience: audience(row) }} />
            </p>
            <DialogFooter
              onClose={() => setConfirm(null)}
              onSubmit={() => void act(confirm)}
              busy={busy}
              submitLabel={<T k={confirm === 'publish' ? 'staffRec.ann.publish' : 'staffRec.ann.archive'} />}
            />
          </div>
        </Dialog>
      )}
    </Dialog>
  );
}
