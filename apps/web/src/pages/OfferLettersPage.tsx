import { Check, Copy, Eye, FileDown, Plus, Send, Trash2, TriangleAlert, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  ChipBar,
  CodePill,
  Detail,
  DetailGrid,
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
import { Badge, Button, Field, SelectField, TextArea } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatRinggit } from '../lib/claims-api';
import {
  offerApi,
  type OfferCandidate,
  type OfferDisplayStatus,
  type OfferLetter,
  type OfferLetterDetail,
  type OfferTemplate,
} from '../lib/hr3b-api';
import { formatDateOnly, formatDateTime, lookupsApi, todayIso } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

const SCREEN = 'hr.offerLetters';

const STATUSES: OfferDisplayStatus[] = ['draft', 'sent', 'accepted', 'declined', 'expired', 'withdrawn'];

const STATUS_DOT: Record<OfferDisplayStatus, string> = {
  draft: 'bg-slate-400',
  sent: 'bg-sky-500',
  accepted: 'bg-emerald-500',
  declined: 'bg-rose-500',
  expired: 'bg-amber-500',
  withdrawn: 'bg-slate-300',
};

const STATUS_TONE: Record<OfferDisplayStatus, 'neutral' | 'warning' | 'danger' | 'success' | 'live'> = {
  draft: 'neutral',
  sent: 'live',
  accepted: 'success',
  declined: 'danger',
  expired: 'warning',
  withdrawn: 'neutral',
};

export function StatusBadge({ status }: { status: OfferDisplayStatus }): ReactNode {
  return (
    <Badge tone={STATUS_TONE[status]}>
      <T k={`offer.status.${status}`} />
    </Badge>
  );
}

export function OfferLettersPage(): ReactNode {
  const [rows, setRows] = useState<OfferLetter[]>([]);
  const [counts, setCounts] = useState<Partial<Record<OfferDisplayStatus, number>>>({});
  const [status, setStatus] = useState<OfferDisplayStatus | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<OfferLetterDetail | 'new' | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await offerApi.list({ search: search.trim() || undefined, status });
      setRows(result.items);
      setCounts(result.counts);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setLoading(false);
    }
  }, [search, status, t]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 200);
    return () => clearTimeout(timer);
  }, [load]);

  const total = Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0);

  return (
    <PanelCard title={<T k="offer.title" />} subtitle={<T k="offer.subtitle" />}>
      <PanelSection
        title={<T k="offer.count" vars={{ count: total }} />}
        action={
          can(SCREEN, 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="offer.action.new" />
            </Button>
          ) : undefined
        }
      />

      <ChipBar
        chips={STATUSES.map((id) => ({
          id,
          label: <T k={`offer.status.${id}`} />,
          count: counts[id] ?? 0,
          dot: STATUS_DOT[id],
        }))}
        active={status}
        onChange={(id) => setStatus(id as OfferDisplayStatus | undefined)}
      />

      <FilterRow
        search={search}
        onSearch={setSearch}
        placeholder={t('offer.search')}
        dirty={search.length > 0 || status !== undefined}
        onReset={() => {
          setSearch('');
          setStatus(undefined);
        }}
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
        empty={<T k="offer.empty" />}
        columns={[
          { header: <T k="offer.column.letterNo" />, width: 'w-36' },
          { header: <T k="offer.column.candidate" /> },
          { header: <T k="offer.column.position" /> },
          { header: <T k="offer.column.salary" />, width: 'w-32', align: 'right' },
          { header: <T k="offer.column.start" />, width: 'w-28' },
          { header: <T k="offer.column.expires" />, width: 'w-28' },
          { header: <T k="panel.column.status" />, width: 'w-28' },
          { header: <T k="panel.column.actions" />, width: 'w-16', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <CodePill code={row.letterNo} />
            </td>
            <td className="px-2 py-2.5">
              <span className="block font-medium text-slate-800">{row.candidateName}</span>
              {row.applicant !== null && (
                <span className="text-xs text-slate-500">{row.applicant.applicantNo}</span>
              )}
            </td>
            <td className="px-2 py-2.5 text-slate-700">
              {row.position}
              {row.department !== null && (
                <span className="block text-xs text-slate-500">{row.department.name}</span>
              )}
            </td>
            <td className="px-2 py-2.5 text-right text-xs whitespace-nowrap tabular-nums text-slate-700">
              {formatRinggit(row.offeredSalary)}
            </td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">
              {formatDateOnly(row.startDate)}
            </td>
            <td className="px-2 py-2.5 text-xs whitespace-nowrap tabular-nums text-slate-600">
              {formatDateOnly(row.expiresOn)}
            </td>
            <td className="px-2 py-2.5">
              <StatusBadge status={row.displayStatus} />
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

      {editing !== null && (
        <LetterFormDialog
          existing={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onDone={async (message, id) => {
            setEditing(null);
            setNotice(message);
            await load();
            setViewing(id);
          }}
        />
      )}

      {viewing !== null && (
        <LetterDetailDialog
          id={viewing}
          onClose={() => setViewing(null)}
          onEdit={(letter) => {
            setViewing(null);
            setEditing(letter);
          }}
          onChanged={async (message) => {
            setNotice(message);
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

// ---------------------------------------------------------------------------

function LetterFormDialog({
  existing,
  onClose,
  onDone,
}: {
  existing: OfferLetterDetail | null;
  onClose: () => void;
  onDone: (message: string, id: number) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [templates, setTemplates] = useState<OfferTemplate[]>([]);
  const [placeholders, setPlaceholders] = useState<string[]>([]);
  const [starter, setStarter] = useState<{ subject: string; body: string } | null>(null);
  const [departments, setDepartments] = useState<Array<{ id: number; name: string }>>([]);

  const [applicant, setApplicant] = useState<OfferCandidate | null>(null);
  const [applicantQuery, setApplicantQuery] = useState('');
  const [candidates, setCandidates] = useState<OfferCandidate[]>([]);

  const [candidateName, setCandidateName] = useState(existing?.candidateName ?? '');
  const [candidateEmail, setCandidateEmail] = useState(existing?.candidateEmail ?? '');
  const [position, setPosition] = useState(existing?.position ?? '');
  const [departmentId, setDepartmentId] = useState(existing?.departmentId ? String(existing.departmentId) : '');
  const [salary, setSalary] = useState(existing ? String(existing.offeredSalary) : '');
  const [startDate, setStartDate] = useState(existing?.startDate.slice(0, 10) ?? '');
  const [expiresOn, setExpiresOn] = useState(existing?.expiresOn.slice(0, 10) ?? '');
  const [templateId, setTemplateId] = useState(existing?.templateId ? String(existing.templateId) : '');
  const [subject, setSubject] = useState(existing?.subject ?? '');
  const [body, setBody] = useState(existing?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const [loaded, lookups] = await Promise.all([offerApi.templates().catch(() => null), lookupsApi.load()]);
        setDepartments(lookups.departments);
        if (loaded) {
          const active = loaded.items.filter((item) => item.active);
          setTemplates(active);
          setPlaceholders(loaded.placeholders);
          setStarter(loaded.starter);
          if (existing === null) {
            const first = active[0];
            setTemplateId(first ? String(first.id) : '');
            setSubject(first ? first.subject : loaded.starter.subject);
            setBody(first ? first.body : loaded.starter.body);
          }
        }
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t('app.error.save'));
      }
    })();
  }, [existing, t]);

  // Applicant search, only for a new letter that has not picked one.
  useEffect(() => {
    if (existing !== null || applicant !== null) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void offerApi
        .candidates(applicantQuery.trim())
        .then((result) => {
          if (!cancelled) setCandidates(result.items);
        })
        .catch(() => undefined);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [applicantQuery, applicant, existing]);

  const pickApplicant = (picked: OfferCandidate): void => {
    setApplicant(picked);
    setCandidateName(picked.fullName);
    setCandidateEmail(picked.email ?? '');
    setPosition(picked.posting.title);
    if (picked.posting.department) setDepartmentId(String(picked.posting.department.id));
    if (picked.posting.salaryMin && salary === '') setSalary(String(Number(picked.posting.salaryMin)));
  };

  const chooseTemplate = (value: string): void => {
    setTemplateId(value);
    const chosen = templates.find((item) => String(item.id) === value);
    if (chosen) {
      setSubject(chosen.subject);
      setBody(chosen.body);
    } else if (starter) {
      setSubject(starter.subject);
      setBody(starter.body);
    }
  };

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const input = {
      applicantId: existing ? existing.applicantId : (applicant?.id ?? null),
      templateId: templateId === '' ? null : Number(templateId),
      departmentId: departmentId === '' ? null : Number(departmentId),
      candidateName: candidateName.trim(),
      candidateEmail: candidateEmail.trim() === '' ? null : candidateEmail.trim(),
      position: position.trim(),
      offeredSalary: Number(salary),
      startDate,
      expiresOn,
      subject: subject.trim(),
      body: body.trim(),
    };
    try {
      if (existing) {
        await offerApi.update(existing.id, input);
        await onDone(t('offer.notice.updated', { letterNo: existing.letterNo }), existing.id);
      } else {
        const created = await offerApi.create(input);
        await onDone(t('offer.notice.saved', { letterNo: created.letterNo }), created.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  const title = existing ? t('offer.form.edit', { letterNo: existing.letterNo }) : t('offer.form.create');

  return (
    <Dialog
      title={existing ? <T k="offer.form.edit" vars={{ letterNo: existing.letterNo }} /> : <T k="offer.form.create" />}
      titleText={title}
      width="2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        {existing === null && (
          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-slate-700">
              <T k="offer.form.applicant" />
            </span>
            {applicant ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                <CodePill code={applicant.applicantNo} />
                <span className="font-medium text-slate-800">{applicant.fullName}</span>
                <span className="text-xs text-slate-500">{applicant.posting.title}</span>
                <button
                  type="button"
                  className="ml-auto text-xs text-slate-500 underline hover:text-slate-700"
                  onClick={() => setApplicant(null)}
                >
                  <T k="offer.form.applicant.clear" />
                </button>
              </div>
            ) : (
              <>
                <input
                  value={applicantQuery}
                  onChange={(event) => setApplicantQuery(event.target.value)}
                  placeholder={t('offer.form.applicant.search')}
                  aria-label={t('offer.form.applicant.search')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-200">
                  {candidates.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-slate-500">
                      <T k="offer.form.applicant.none" />
                    </p>
                  ) : (
                    candidates.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        onClick={() => pickApplicant(candidate)}
                        className="flex w-full flex-wrap items-center gap-2 border-b border-slate-100 px-3 py-1.5 text-left text-sm last:border-0 hover:bg-slate-50"
                      >
                        <CodePill code={candidate.applicantNo} />
                        <span className="font-medium text-slate-800">{candidate.fullName}</span>
                        <span className="text-xs text-slate-500">{candidate.posting.title}</span>
                      </button>
                    ))
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  <T k="offer.form.applicant.hint" />
                </p>
              </>
            )}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={<T k="offer.form.name" />}
            value={candidateName}
            maxLength={190}
            onChange={(event) => setCandidateName(event.target.value)}
          />
          <Field
            label={<T k="offer.form.email" />}
            hint={<T k="offer.form.email.hint" />}
            type="email"
            value={candidateEmail}
            maxLength={190}
            onChange={(event) => setCandidateEmail(event.target.value)}
          />
          <Field
            label={<T k="offer.form.position" />}
            value={position}
            maxLength={190}
            onChange={(event) => setPosition(event.target.value)}
          />
          <SelectField
            label={<T k="offer.form.department" />}
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value)}
          >
            <option value="">{t('offer.form.department.none')}</option>
            {departments.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </SelectField>
        </div>

        <div className="grid items-start gap-4 sm:grid-cols-3">
          <Field
            label={<T k="offer.form.salary" />}
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={salary}
            onChange={(event) => setSalary(event.target.value)}
          />
          <Field
            label={<T k="offer.form.expires" />}
            hint={<T k="offer.form.expires.hint" />}
            type="date"
            min={todayIso()}
            value={expiresOn}
            onChange={(event) => setExpiresOn(event.target.value)}
          />
          <Field
            label={<T k="offer.form.start" />}
            type="date"
            min={expiresOn || todayIso()}
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>

        {existing === null && (
          <SelectField
            label={<T k="offer.form.template" />}
            value={templateId}
            onChange={(event) => chooseTemplate(event.target.value)}
          >
            <option value="">{t('offer.form.template.none')}</option>
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </SelectField>
        )}

        <Field
          label={<T k="offer.form.subject" />}
          value={subject}
          maxLength={190}
          onChange={(event) => setSubject(event.target.value)}
        />
        <TextArea
          label={<T k="offer.form.body" />}
          rows={10}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <PlaceholderList names={placeholders} />

        <div className="pb-2" />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={
            candidateName.trim() === '' ||
            position.trim() === '' ||
            salary === '' ||
            startDate === '' ||
            expiresOn === '' ||
            subject.trim() === '' ||
            body.trim() === ''
          }
          submitLabel={<T k="dialog.save" />}
        />
      </div>
    </Dialog>
  );
}

export function PlaceholderList({ names }: { names: string[] }): ReactNode {
  if (names.length === 0) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
      <p className="mb-1.5">
        <T k="offer.form.placeholders" />
      </p>
      <div className="flex flex-wrap gap-1.5">
        {names.map((name) => (
          <span key={name} className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5">
            <code className="font-mono text-[11px] text-slate-800">{`{{${name}}}`}</code>
            <span className="text-slate-500">
              <T k={`offer.ph.${name}` as never} />
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function LetterDetailDialog({
  id,
  onClose,
  onEdit,
  onChanged,
}: {
  id: number;
  onClose: () => void;
  onEdit: (letter: OfferLetterDetail) => void;
  onChanged: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const [letter, setLetter] = useState<OfferLetterDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [link, setLink] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLetter(await offerApi.get(id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const titleText = t('offer.detail.title', { letterNo: letter?.letterNo ?? '' });
  const status = letter?.displayStatus;
  const open = status === 'draft' || status === 'sent';

  return (
    <Dialog
      title={<T k="offer.detail.title" vars={{ letterNo: letter?.letterNo ?? '' }} />}
      titleText={titleText}
      width="2xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} notice={notice} />
        {letter === null ? null : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={letter.displayStatus} />
              <span className="text-sm font-medium text-slate-800">{letter.candidateName}</span>
              <span className="text-xs text-slate-500">{letter.candidateEmail ?? ''}</span>
            </div>

            <DetailGrid>
              <Detail label={<T k="offer.column.position" />} value={letter.position} />
              <Detail label={<T k="offer.form.department" />} value={letter.department?.name ?? '—'} />
              <Detail label={<T k="offer.column.salary" />} value={formatRinggit(letter.offeredSalary)} />
              <Detail label={<T k="offer.column.start" />} value={formatDateOnly(letter.startDate)} />
              <Detail label={<T k="offer.column.expires" />} value={formatDateOnly(letter.expiresOn)} />
              {letter.applicant !== null && (
                <Detail label={<T k="offer.detail.applicant" />} value={letter.applicant.applicantNo} />
              )}
              {letter.sentAt !== null && (
                <Detail label={<T k="offer.detail.sentAt" />} value={formatDateTime(letter.sentAt)} />
              )}
              {letter.sentAt !== null && (
                <Detail
                  label={<T k="offer.detail.sentTo" />}
                  value={letter.sentTo ?? t('offer.detail.sentManual')}
                />
              )}
              {letter.respondedAt !== null && (
                <Detail label={<T k="offer.detail.respondedAt" />} value={formatDateTime(letter.respondedAt)} />
              )}
              {letter.responseNote !== null && (
                <Detail label={<T k="offer.detail.note" />} value={letter.responseNote} />
              )}
            </DetailGrid>

            {letter.displayStatus === 'expired' && (
              <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <T k="offer.detail.expiredNote" />
              </PanelNote>
            )}

            {link !== null && <LinkBox link={link} />}

            <div>
              <p className="mb-1.5 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                <T k="offer.detail.preview" />
              </p>
              <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-700">
                <p className="mb-3 font-semibold text-slate-800">{letter.rendered.subject}</p>
                <p className="whitespace-pre-wrap">{letter.rendered.body}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
              <a
                href={offerApi.pdfUrl(letter.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
              >
                <FileDown className="size-4" aria-hidden />
                <T k="offer.action.pdf" />
              </a>
              {letter.status === 'draft' && can(SCREEN, 'edit') && (
                <Button variant="ghost" onClick={() => onEdit(letter)}>
                  <T k="offer.action.edit" />
                </Button>
              )}
              {open && can(SCREEN, 'send') && (
                <Button onClick={() => setSending(true)}>
                  <Send className="size-4" aria-hidden />
                  <T k={letter.status === 'sent' ? 'offer.action.resend' : 'offer.action.send'} />
                </Button>
              )}
              {open && can(SCREEN, 'edit') && (
                <Button variant="ghost" onClick={() => setWithdrawing(true)}>
                  <Undo2 className="size-4" aria-hidden />
                  <T k="offer.action.withdraw" />
                </Button>
              )}
              {letter.status === 'draft' && can(SCREEN, 'delete') && (
                <Button variant="ghost" className="text-rose-700" onClick={() => setRemoving(true)}>
                  <Trash2 className="size-4" aria-hidden />
                  <T k="offer.action.delete" />
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      {sending && letter !== null && (
        <SendDialog
          letter={letter}
          onClose={() => setSending(false)}
          onSent={async (result) => {
            setSending(false);
            const message =
              result.channel === 'email'
                ? t('offer.notice.sentEmail', { letterNo: letter.letterNo })
                : t('offer.notice.sentManual', { letterNo: letter.letterNo });
            setNotice(message);
            setLink(result.link ?? null);
            await load();
            await onChanged(message);
          }}
        />
      )}

      {withdrawing && letter !== null && (
        <WithdrawDialog
          letter={letter}
          onClose={() => setWithdrawing(false)}
          onDone={async () => {
            setWithdrawing(false);
            const message = t('offer.notice.withdrawn', { letterNo: letter.letterNo });
            setNotice(message);
            setLink(null);
            await load();
            await onChanged(message);
          }}
        />
      )}

      {removing && letter !== null && (
        <RemoveDialog
          title={<T k="offer.delete.title" vars={{ letterNo: letter.letterNo }} />}
          titleText={t('offer.delete.title', { letterNo: letter.letterNo })}
          description={<T k="offer.delete.body" />}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await offerApi.remove(letter.id);
            setRemoving(false);
            onClose();
            await onChanged(t('offer.notice.removed', { letterNo: letter.letterNo }));
          }}
        />
      )}
    </Dialog>
  );
}

function LinkBox({ link }: { link: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2.5">
      <p className="text-sm font-medium text-emerald-900">
        <T k="offer.link.title" />
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 rounded border border-emerald-200 bg-white px-2 py-1 font-mono text-xs break-all text-slate-800">
          {link}
        </code>
        <Button
          variant="ghost"
          onClick={() => {
            void navigator.clipboard?.writeText(link).then(() => setCopied(true));
          }}
        >
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          <T k={copied ? 'offer.link.copied' : 'offer.link.copy'} />
        </Button>
      </div>
      <p className="text-xs text-emerald-900">
        <T k="offer.link.once" />
      </p>
    </div>
  );
}

function SendDialog({
  letter,
  onClose,
  onSent,
}: {
  letter: OfferLetterDetail;
  onClose: () => void;
  onSent: (result: { channel: 'email' | 'manual'; link?: string }) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const hasEmail = letter.candidateEmail !== null && letter.candidateEmail !== '';
  const [channel, setChannel] = useState<'email' | 'manual'>(hasEmail ? 'email' : 'manual');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const result = await offerApi.send(letter.id, channel);
      await onSent(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  const option = (value: 'email' | 'manual', label: ReactNode, disabled = false): ReactNode => (
    <label
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
        channel === value ? 'border-brand-500 bg-brand-50' : 'border-slate-200'
      } ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
    >
      <input
        type="radio"
        name="offer-channel"
        className="mt-1"
        checked={channel === value}
        disabled={disabled}
        onChange={() => setChannel(value)}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <Dialog
      title={<T k="offer.send.title" vars={{ letterNo: letter.letterNo }} />}
      titleText={t('offer.send.title', { letterNo: letter.letterNo })}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-3">
        <Feedback error={error} />
        {option(
          'email',
          hasEmail ? (
            <T k="offer.send.email" vars={{ email: letter.candidateEmail ?? '' }} />
          ) : (
            <T k="offer.send.email.missing" />
          ),
          !hasEmail,
        )}
        {option('manual', <T k="offer.send.manual" />)}
        <div className="pb-2">
          <PanelNote tone="info">
            <T k="offer.send.note" />
          </PanelNote>
        </div>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          submitLabel={<T k="offer.action.send" />}
        />
      </div>
    </Dialog>
  );
}

function WithdrawDialog({
  letter,
  onClose,
  onDone,
}: {
  letter: OfferLetterDetail;
  onClose: () => void;
  onDone: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await offerApi.withdraw(letter.id, reason.trim() || undefined);
      await onDone();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k="offer.withdraw.title" vars={{ letterNo: letter.letterNo }} />}
      titleText={t('offer.withdraw.title', { letterNo: letter.letterNo })}
      description={<T k="offer.withdraw.body" />}
      width="md"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="pb-2">
          <Field
            label={<T k="offer.withdraw.reason" />}
            value={reason}
            maxLength={500}
            onChange={(event) => setReason(event.target.value)}
          />
        </div>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          submitLabel={<T k="offer.action.withdraw" />}
        />
      </div>
    </Dialog>
  );
}
