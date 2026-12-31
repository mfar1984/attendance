import { CalendarDays, Clock, Plus, Receipt, Trash2, Wallet } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { PanelNote, PanelTabs } from '../../components/RecordPanel';
import { Button, Field, SelectField, TextArea } from '../../components/ui';
import { useDuration } from '../../lib/duration';
import { formatDateOnly } from '../../lib/operations-api';
import {
  selfApi,
  type ApplicationChoices,
  type LeaveQuote,
  type OvertimeQuote,
  type OwnApplications,
  type OwnClaimDetail,
} from '../../lib/self-api';
import { T, useLabels } from '../../lib/translation';
import { MyLeaveCalendarPanel } from '../ShiftLeavePages';
import {
  ConfirmDialog,
  EmptyRow,
  FileLink,
  FilePicker,
  ListRow,
  LoadState,
  RowButton,
  SelfPage,
  StatusBadge,
  messageOf,
  ringgit,
  useLoad,
} from './shared';

type Tab = 'leave' | 'overtime' | 'claims' | 'expenses';

/**
 * Permohonan Saya: the person's own leave, overtime, claims and expenses.
 *
 * The same rules as the back office apply, because the server runs the same code for both: the
 * forms here only ask, and whatever the server refuses comes back as its own sentence. A request
 * can be withdrawn while nobody has decided it; after that it belongs to the approver.
 */
export function MyRequestsPage(): ReactNode {
  const { t } = useLabels();
  const [tab, setTab] = useState<Tab>('leave');
  const [form, setForm] = useState<Tab | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const view = useLoad(async () => {
    const [applications, choices] = await Promise.all([selfApi.applications(), selfApi.choices()]);
    return { applications, choices };
  }, []);

  const pending = (rows: Array<{ status: string }>) => rows.filter((row) => row.status === 'pending').length;
  const apps = view.data?.applications;

  /** A row changed from the list (withdrawn, file attached): the last notice no longer applies. */
  const changed = () => {
    setNotice(null);
    view.reload();
  };

  const done = (message: string) => {
    setForm(null);
    setNotice(message);
    view.reload();
  };

  return (
    <SelfPage>
      <LoadState loading={view.loading && view.data === null} error={view.error} />
      {notice !== null && (
        <PanelNote tone="success">
          <p>{notice}</p>
        </PanelNote>
      )}

      {view.data !== null && apps !== undefined && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center gap-3 px-4 pt-4 md:px-5">
            <p className="min-w-0 flex-1 text-sm text-slate-500">
              <T k="my.requests.subtitle" />
            </p>
            <Button onClick={() => setForm(tab)}>
              <Plus className="size-4" aria-hidden />
              <T k={NEW_LABEL[tab]} />
            </Button>
          </div>
          {/* Scrolls sideways on a phone rather than wrapping a tab onto two lines. */}
          <div className="mt-3 overflow-x-auto [scrollbar-width:none] [&_button]:whitespace-nowrap">
            <PanelTabs
              label={t('nav.self.requests')}
              active={tab}
              onChange={(id) => setTab(id as Tab)}
              tabs={[
                { id: 'leave', label: <T k="my.tab.leave" />, icon: <CalendarDays className="hidden size-4 sm:block" aria-hidden />, count: pending(apps.leave) || undefined },
                { id: 'overtime', label: <T k="my.tab.overtime" />, icon: <Clock className="hidden size-4 sm:block" aria-hidden />, count: pending(apps.overtime) || undefined },
                { id: 'claims', label: <T k="my.tab.claims" />, icon: <Wallet className="hidden size-4 sm:block" aria-hidden />, count: pending(apps.claims) || undefined },
                { id: 'expenses', label: <T k="my.tab.expenses" />, icon: <Receipt className="hidden size-4 sm:block" aria-hidden />, count: pending(apps.expenses) || undefined },
              ]}
            />
          </div>

          {tab === 'leave' && <LeaveList apps={apps} choices={view.data.choices} onChanged={changed} />}
          {tab === 'overtime' && <OvertimeList apps={apps} onChanged={changed} />}
          {tab === 'claims' && <ClaimList apps={apps} choices={view.data.choices} onChanged={changed} />}
          {tab === 'expenses' && <ExpenseList apps={apps} choices={view.data.choices} onChanged={changed} />}
        </section>
      )}

      {/* AGENT 2: own department's approved leave; renders nothing while the setting is off. */}
      {tab === 'leave' && <MyLeaveCalendarPanel />}

      {view.data !== null && form === 'leave' && (
        <LeaveForm choices={view.data.choices} onClose={() => setForm(null)} onDone={done} />
      )}
      {view.data !== null && form === 'overtime' && (
        <OvertimeForm choices={view.data.choices} onClose={() => setForm(null)} onDone={done} />
      )}
      {view.data !== null && form === 'claims' && (
        <ClaimForm choices={view.data.choices} onClose={() => setForm(null)} onDone={done} />
      )}
      {view.data !== null && form === 'expenses' && (
        <ExpenseForm choices={view.data.choices} onClose={() => setForm(null)} onDone={done} />
      )}
    </SelfPage>
  );
}

const NEW_LABEL = {
  leave: 'my.leave.new',
  overtime: 'my.overtime.new',
  claims: 'my.claim.new',
  expenses: 'my.expense.new',
} as const;

// ---------------------------------------------------------------------------
// Lists
// ---------------------------------------------------------------------------

function Decision({ note }: { note: string | null }): ReactNode {
  if (note === null || note.length === 0) return undefined;
  return (
    <p>
      <span className="font-medium">
        <T k="my.decisionNote" />:
      </span>{' '}
      {note}
    </p>
  );
}

function LeaveList({
  apps,
  choices,
  onChanged,
}: {
  apps: OwnApplications;
  choices: ApplicationChoices;
  onChanged: () => void;
}): ReactNode {
  const { t } = useLabels();
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [attaching, setAttaching] = useState<number | null>(null);
  // Read again whenever the list is: a request sent or withdrawn changes what is left.
  const balances = useLoad(() => selfApi.leaveBalances(), [apps]);
  const shown = (balances.data?.balances ?? []).filter((row) => row.annualDays > 0);

  return (
    <>
      {shown.length > 0 && (
        <div className="flex gap-2 overflow-x-auto border-b border-slate-100 px-4 py-3 [scrollbar-width:none] md:px-5">
          {shown.map((row) => (
            <div key={row.type.id} className="min-w-36 rounded-lg border border-slate-200 px-3 py-2">
              <p className="truncate text-xs text-slate-500">{row.type.name}</p>
              {row.genderPending ? (
                <p className="text-xs font-medium text-amber-700">
                  <T k="my.leave.genderPendingShort" />
                </p>
              ) : (
                <p className="text-base font-semibold text-slate-800 tabular-nums">
                  {row.remaining === null ? '—' : String(row.remaining)}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    <T k="my.leave.daysLeft" vars={{ total: String(row.annualDays) }} />
                  </span>
                </p>
              )}
            </div>
          ))}
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {apps.leave.length === 0 && (
          <EmptyRow>
            <T k="my.leave.none" />
          </EmptyRow>
        )}
        {apps.leave.map((row) => (
          <ListRow
            key={row.id}
            title={row.typeName}
            status={<StatusBadge status={row.status} />}
            meta={
              <>
                {formatDateOnly(row.fromDate)}
                {row.toDate !== row.fromDate && ` – ${formatDateOnly(row.toDate)}`} ·{' '}
                {row.halfDay === null
                  ? t('my.leave.days', { days: String(row.days) })
                  : t(row.halfDay === 'am' ? 'my.leave.halfAm' : 'my.leave.halfPm')}
              </>
            }
            note={
              <>
                {row.reason !== null && <p>{row.reason}</p>}
                <Decision note={row.decisionNote} />
                {row.requiresDocument && !row.hasDocument && row.status === 'pending' && (
                  <p className="text-amber-700">
                    <T k="my.leave.documentMissing" />
                  </p>
                )}
              </>
            }
            actions={
              <>
                {row.hasDocument && <FileLink href={selfApi.leaveDocumentUrl(row.id)}><T k="my.file.view" /></FileLink>}
                {row.status === 'pending' && (
                  <RowButton onClick={() => setAttaching(row.id)}>
                    <T k={row.hasDocument ? 'my.file.replaceDocument' : 'my.file.attachDocument'} />
                  </RowButton>
                )}
                {row.status === 'pending' && (
                  <RowButton tone="danger" onClick={() => setCancelling(row.id)}>
                    <T k="my.action.withdraw" />
                  </RowButton>
                )}
              </>
            }
          />
        ))}
      </ul>

      {cancelling !== null && (
        <ConfirmDialog
          title={<T k="my.withdraw.title" />}
          body={<p><T k="my.withdraw.body" /></p>}
          confirmLabel={<T k="my.action.withdraw" />}
          onClose={() => setCancelling(null)}
          onConfirm={async () => {
            await selfApi.cancelLeave(cancelling);
            onChanged();
          }}
        />
      )}
      {attaching !== null && (
        <UploadDialog
          title={<T k="my.file.attachDocument" />}
          maxBytes={choices.maxUploadBytes}
          onClose={() => setAttaching(null)}
          onUpload={async (file) => {
            await selfApi.uploadLeaveDocument(attaching, file);
            onChanged();
          }}
        />
      )}
    </>
  );
}

function OvertimeList({ apps, onChanged }: { apps: OwnApplications; onChanged: () => void }): ReactNode {
  const { formatMinutes } = useDuration();
  const [cancelling, setCancelling] = useState<number | null>(null);

  return (
    <>
      <ul className="divide-y divide-slate-100">
        {apps.overtime.length === 0 && (
          <EmptyRow>
            <T k="my.overtime.none" />
          </EmptyRow>
        )}
        {apps.overtime.map((row) => (
          <ListRow
            key={row.id}
            title={`${formatDateOnly(row.workDate)} · ${formatMinutes(row.requestedMinutes)}`}
            status={<StatusBadge status={row.status} />}
            meta={
              <>
                {row.requestNo}
                {row.amount !== null && ` · ${ringgit(row.amount)}`}
              </>
            }
            note={
              <>
                <p>{row.task}</p>
                <Decision note={row.decisionNote} />
              </>
            }
            actions={
              row.status === 'pending' ? (
                <RowButton tone="danger" onClick={() => setCancelling(row.id)}>
                  <T k="my.action.withdraw" />
                </RowButton>
              ) : undefined
            }
          />
        ))}
      </ul>
      {cancelling !== null && (
        <ConfirmDialog
          title={<T k="my.withdraw.title" />}
          body={<p><T k="my.withdraw.body" /></p>}
          confirmLabel={<T k="my.action.withdraw" />}
          onClose={() => setCancelling(null)}
          onConfirm={async () => {
            await selfApi.cancelOvertime(cancelling);
            onChanged();
          }}
        />
      )}
    </>
  );
}

function ClaimList({
  apps,
  choices,
  onChanged,
}: {
  apps: OwnApplications;
  choices: ApplicationChoices;
  onChanged: () => void;
}): ReactNode {
  const { t } = useLabels();
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [opened, setOpened] = useState<number | null>(null);

  return (
    <>
      <ul className="divide-y divide-slate-100">
        {apps.claims.length === 0 && (
          <EmptyRow>
            <T k="my.claim.none" />
          </EmptyRow>
        )}
        {apps.claims.map((row) => (
          <ListRow
            key={row.id}
            title={`${row.typeName} · ${ringgit(row.amount)}`}
            status={<StatusBadge status={row.status} />}
            meta={
              <>
                {row.requestNo} · {formatDateOnly(row.incurredOn)} · {t('my.claim.lines', { count: String(row.itemCount) })}
                {row.approvedAmount !== null && row.approvedAmount !== row.amount && ` · ${t('my.claim.approvedAmount', { amount: ringgit(row.approvedAmount) })}`}
              </>
            }
            note={
              <>
                <Decision note={row.decisionNote} />
                {row.receiptRequired && row.receiptsMissing > 0 && row.status === 'pending' && (
                  <p className="text-amber-700">{t('my.claim.receiptsMissing', { count: String(row.receiptsMissing) })}</p>
                )}
              </>
            }
            actions={
              <>
                <RowButton onClick={() => setOpened(row.id)}>
                  <T k="my.claim.open" />
                </RowButton>
                {row.status === 'pending' && (
                  <RowButton tone="danger" onClick={() => setCancelling(row.id)}>
                    <T k="my.action.withdraw" />
                  </RowButton>
                )}
              </>
            }
          />
        ))}
      </ul>
      {cancelling !== null && (
        <ConfirmDialog
          title={<T k="my.withdraw.title" />}
          body={<p><T k="my.withdraw.body" /></p>}
          confirmLabel={<T k="my.action.withdraw" />}
          onClose={() => setCancelling(null)}
          onConfirm={async () => {
            await selfApi.cancelClaim(cancelling);
            onChanged();
          }}
        />
      )}
      {opened !== null && (
        <ClaimDetailDialog id={opened} maxBytes={choices.maxUploadBytes} onClose={() => setOpened(null)} onChanged={onChanged} />
      )}
    </>
  );
}

function ClaimDetailDialog({
  id,
  maxBytes,
  onClose,
  onChanged,
}: {
  id: number;
  maxBytes: number;
  onClose: () => void;
  onChanged: () => void;
}): ReactNode {
  const { t } = useLabels();
  const detail = useLoad<OwnClaimDetail>(() => selfApi.claim(id), [id]);
  const [attaching, setAttaching] = useState<number | null>(null);

  return (
    <Dialog title={detail.data?.requestNo ?? t('my.claim.open')} onClose={onClose} width="lg">
      <LoadState loading={detail.loading && detail.data === null} error={detail.error} />
      {detail.data !== null && (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {detail.data.items.map((item) => (
            <ListRow
              key={item.id}
              title={`${item.description} · ${ringgit(item.amount)}`}
              meta={formatDateOnly(item.incurredOn)}
              actions={
                <>
                  {item.hasReceipt && <FileLink href={selfApi.claimReceiptUrl(item.id)}><T k="my.file.view" /></FileLink>}
                  {detail.data?.status === 'pending' && (
                    <RowButton onClick={() => setAttaching(item.id)}>
                      <T k={item.hasReceipt ? 'my.file.replaceReceipt' : 'my.file.attachReceipt'} />
                    </RowButton>
                  )}
                </>
              }
            />
          ))}
        </ul>
      )}
      <DialogFooter onClose={onClose} closeLabel={<T k="my.action.close" />} />
      {attaching !== null && (
        <UploadDialog
          title={<T k="my.file.attachReceipt" />}
          maxBytes={maxBytes}
          onClose={() => setAttaching(null)}
          onUpload={async (file) => {
            await selfApi.uploadClaimReceipt(attaching, file);
            detail.reload();
            onChanged();
          }}
        />
      )}
    </Dialog>
  );
}

function ExpenseList({
  apps,
  choices,
  onChanged,
}: {
  apps: OwnApplications;
  choices: ApplicationChoices;
  onChanged: () => void;
}): ReactNode {
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [attaching, setAttaching] = useState<number | null>(null);

  return (
    <>
      <ul className="divide-y divide-slate-100">
        {apps.expenses.length === 0 && (
          <EmptyRow>
            <T k="my.expense.none" />
          </EmptyRow>
        )}
        {apps.expenses.map((row) => (
          <ListRow
            key={row.id}
            title={`${row.categoryName} · ${ringgit(row.amount)}`}
            status={<StatusBadge status={row.status} />}
            meta={`${row.requestNo} · ${formatDateOnly(row.incurredOn)} · ${row.payee}`}
            note={<Decision note={row.decisionNote} />}
            actions={
              <>
                {row.hasReceipt && <FileLink href={selfApi.expenseReceiptUrl(row.id)}><T k="my.file.view" /></FileLink>}
                {row.status === 'pending' && (
                  <RowButton onClick={() => setAttaching(row.id)}>
                    <T k={row.hasReceipt ? 'my.file.replaceReceipt' : 'my.file.attachReceipt'} />
                  </RowButton>
                )}
                {row.status === 'pending' && (
                  <RowButton tone="danger" onClick={() => setCancelling(row.id)}>
                    <T k="my.action.withdraw" />
                  </RowButton>
                )}
              </>
            }
          />
        ))}
      </ul>
      {cancelling !== null && (
        <ConfirmDialog
          title={<T k="my.withdraw.title" />}
          body={<p><T k="my.withdraw.body" /></p>}
          confirmLabel={<T k="my.action.withdraw" />}
          onClose={() => setCancelling(null)}
          onConfirm={async () => {
            await selfApi.cancelExpense(cancelling);
            onChanged();
          }}
        />
      )}
      {attaching !== null && (
        <UploadDialog
          title={<T k="my.file.attachReceipt" />}
          maxBytes={choices.maxUploadBytes}
          onClose={() => setAttaching(null)}
          onUpload={async (file) => {
            await selfApi.uploadExpenseReceipt(attaching, file);
            onChanged();
          }}
        />
      )}
    </>
  );
}

function UploadDialog({
  title,
  maxBytes,
  onClose,
  onUpload,
}: {
  title: ReactNode;
  maxBytes: number;
  onClose: () => void;
  onUpload: (file: File) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog title={title} onClose={onClose}>
      <FilePicker label={<T k="my.file.label" />} file={file} onChange={setFile} maxBytes={maxBytes} hint={<T k="my.file.hint" />} />
      <Feedback error={error} />
      <DialogFooter
        onClose={onClose}
        busy={busy}
        disabled={file === null}
        submitLabel={<T k="my.file.upload" />}
        onSubmit={() => {
          if (file === null) return;
          setBusy(true);
          setError(null);
          onUpload(file)
            .then(onClose)
            .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Forms
// ---------------------------------------------------------------------------

function LeaveForm({
  choices,
  onClose,
  onDone,
}: {
  choices: ApplicationChoices;
  onClose: () => void;
  onDone: (message: string) => void;
}): ReactNode {
  const { t } = useLabels();
  const [typeId, setTypeId] = useState<number | null>(choices.leaveTypes[0]?.id ?? null);
  const [from, setFrom] = useState(choices.today);
  const [to, setTo] = useState(choices.today);
  const [halfDay, setHalfDay] = useState<'' | 'am' | 'pm'>('');
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [quote, setQuote] = useState<LeaveQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const type = choices.leaveTypes.find((row) => row.id === typeId) ?? null;
  const oneDay = from === to;
  const half = type?.allowHalfDay === true && oneDay && halfDay !== '' ? halfDay : undefined;

  useEffect(() => {
    if (typeId === null || from.length !== 10 || to.length !== 10 || to < from) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    selfApi
      .leaveQuote({ leaveTypeId: typeId, from, to, ...(half ? { halfDay: half } : {}) })
      .then((value) => {
        if (cancelled) return;
        setQuote(value);
        setQuoteError(null);
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setQuote(null);
        setQuoteError(messageOf(cause, t('my.error.generic')));
      });
    return () => {
      cancelled = true;
    };
  }, [typeId, from, to, half, t]);

  const blocked =
    quote !== null && (quote.wouldExceed || quote.overlaps.length > 0 || (quote.backdated && !quote.allowBackdated));

  return (
    <Dialog title={<T k="my.leave.new" />} onClose={onClose} width="lg">
      {choices.leaveTypes.length === 0 ? (
        <PanelNote tone="warn">
          <p>
            <T k="my.leave.noTypes" />
          </p>
        </PanelNote>
      ) : (
        <div className="space-y-4">
          {choices.genderPending.length > 0 && (
            <PanelNote tone="warn">
              <p>
                <T k="my.leave.genderMissing" vars={{ types: choices.genderPending.map((row) => row.name).join(', ') }} />
              </p>
            </PanelNote>
          )}
          <SelectField
            label={<T k="my.leave.type" />}
            value={typeId ?? ''}
            onChange={(event) => setTypeId(Number(event.target.value))}
          >
            {choices.leaveTypes.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
            {choices.genderPending.map((row) => (
              <option key={row.id} value={row.id} disabled>
                {t('my.leave.genderPendingOption', { name: row.name })}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={<T k="my.leave.from" />}
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
                if (event.target.value > to) setTo(event.target.value);
              }}
            />
            <Field label={<T k="my.leave.to" />} type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} />
          </div>
          {type?.allowHalfDay === true && oneDay && (
            <SelectField label={<T k="my.leave.halfDay" />} value={halfDay} onChange={(event) => setHalfDay(event.target.value as '' | 'am' | 'pm')}>
              <option value="">{t('my.leave.fullDay')}</option>
              <option value="am">{t('my.leave.halfAm')}</option>
              <option value="pm">{t('my.leave.halfPm')}</option>
            </SelectField>
          )}

          {quote !== null && (
            <PanelNote tone={blocked ? 'warn' : 'info'}>
              <p>
                {t('my.leave.quote', {
                  days: String(quote.days),
                  // The server's figure is after the requests already made; this one is not among them yet.
                  remaining: quote.remaining === null ? '—' : String(quote.remaining - quote.days),
                })}
              </p>
              {quote.wouldExceed && <p className="font-medium">{t('my.leave.exceeds')}</p>}
              {quote.overlaps.length > 0 && <p className="font-medium">{t('my.leave.overlaps')}</p>}
              {quote.backdated && !quote.allowBackdated && <p className="font-medium">{t('my.leave.backdated')}</p>}
              {!quote.type.requiresApproval && <p>{t('my.leave.autoApproved')}</p>}
            </PanelNote>
          )}
          {quoteError !== null && (
            <PanelNote tone="warn">
              <p>{quoteError}</p>
            </PanelNote>
          )}

          <TextArea label={<T k="my.leave.reason" />} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} />
          <FilePicker
            label={<T k={type?.requiresDocument === true ? 'my.leave.documentRequired' : 'my.leave.documentOptional'} />}
            file={file}
            onChange={setFile}
            maxBytes={choices.maxUploadBytes}
            hint={<T k="my.file.hint" />}
          />
        </div>
      )}
      <Feedback error={error} />
      <DialogFooter
        onClose={onClose}
        busy={busy}
        disabled={typeId === null || reason.trim().length === 0 || blocked}
        submitLabel={<T k="my.action.submit" />}
        onSubmit={() => {
          if (typeId === null) return;
          setBusy(true);
          setError(null);
          selfApi
            .submitLeave({ leaveTypeId: typeId, fromDate: from, toDate: to, reason: reason.trim(), halfDay: half ?? null })
            .then(async (created) => {
              if (file !== null) {
                try {
                  await selfApi.uploadLeaveDocument(created.id, file);
                } catch (cause) {
                  onDone(t('my.submitted.fileFailed', { reason: messageOf(cause, t('my.error.generic')) }));
                  return;
                }
              }
              onDone(t('my.submitted.leave'));
            })
            .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

function OvertimeForm({
  choices,
  onClose,
  onDone,
}: {
  choices: ApplicationChoices;
  onClose: () => void;
  onDone: (message: string) => void;
}): ReactNode {
  const { t } = useLabels();
  const { formatMinutes } = useDuration();
  const [workDate, setWorkDate] = useState(choices.today);
  const [minutes, setMinutes] = useState('');
  const [task, setTask] = useState('');
  const [reason, setReason] = useState('');
  const [quote, setQuote] = useState<OvertimeQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (workDate.length !== 10) return;
    let cancelled = false;
    selfApi
      .overtimeQuote(workDate)
      .then((value) => {
        if (cancelled) return;
        setQuote(value);
        setQuoteError(null);
        setMinutes((current) => (current === '' && value.measuredMinutes > 0 ? String(value.measuredMinutes) : current));
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setQuote(null);
        setQuoteError(messageOf(cause, t('my.error.generic')));
      });
    return () => {
      cancelled = true;
    };
  }, [workDate, t]);

  const requested = Number(minutes);
  const valid = Number.isInteger(requested) && requested > 0 && task.trim().length > 0 && reason.trim().length > 0;

  return (
    <Dialog title={<T k="my.overtime.new" />} onClose={onClose} width="lg">
      <div className="space-y-4">
        {!choices.overtime.hasSalary && (
          <PanelNote tone="info">
            <p>
              <T k="my.overtime.noSalary" />
            </p>
          </PanelNote>
        )}
        <Field
          label={<T k="my.overtime.date" />}
          type="date"
          value={workDate}
          max={choices.today}
          onChange={(event) => setWorkDate(event.target.value)}
        />
        {quote !== null && (
          <PanelNote tone={quote.measuredMinutes === 0 ? 'warn' : 'info'}>
            <p>
              {quote.measuredMinutes === 0
                ? t('my.overtime.noneMeasured')
                : t('my.overtime.measured', { time: formatMinutes(quote.measuredMinutes) })}
            </p>
            <p>
              {t('my.overtime.month', {
                used: formatMinutes(quote.monthMinutes),
                cap: formatMinutes(quote.monthCapMinutes),
              })}
            </p>
            {quote.estimate !== null && quote.measuredMinutes > 0 && <p>{t('my.overtime.estimate', { amount: ringgit(quote.estimate) })}</p>}
          </PanelNote>
        )}
        {quoteError !== null && (
          <PanelNote tone="warn">
            <p>{quoteError}</p>
          </PanelNote>
        )}
        <Field
          label={<T k="my.overtime.minutes" />}
          type="number"
          inputMode="numeric"
          min={1}
          max={quote?.measuredMinutes || undefined}
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
          hint={<T k="my.overtime.minutesHint" />}
        />
        <Field label={<T k="my.overtime.task" />} value={task} maxLength={200} onChange={(event) => setTask(event.target.value)} />
        <TextArea label={<T k="my.overtime.reason" />} value={reason} rows={3} maxLength={500} onChange={(event) => setReason(event.target.value)} />
      </div>
      <Feedback error={error} />
      <DialogFooter
        onClose={onClose}
        busy={busy}
        disabled={!valid}
        submitLabel={<T k="my.action.submit" />}
        onSubmit={() => {
          setBusy(true);
          setError(null);
          selfApi
            .submitOvertime({ workDate, requestedMinutes: requested, task: task.trim(), reason: reason.trim() })
            .then(() => onDone(t('my.submitted.overtime')))
            .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

interface ClaimLine {
  incurredOn: string;
  description: string;
  value: string;
  file: File | null;
}

function ClaimForm({
  choices,
  onClose,
  onDone,
}: {
  choices: ApplicationChoices;
  onClose: () => void;
  onDone: (message: string) => void;
}): ReactNode {
  const { t } = useLabels();
  const [typeId, setTypeId] = useState<number | null>(choices.claimTypes[0]?.id ?? null);
  const [description, setDescription] = useState('');
  const [lines, setLines] = useState<ClaimLine[]>([{ incurredOn: choices.today, description: '', value: '', file: null }]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const type = choices.claimTypes.find((row) => row.id === typeId) ?? null;
  const perUnit = type?.ratePerUnit ?? null;
  const amountOf = (line: ClaimLine) => (perUnit === null ? Number(line.value) : Number(line.value) * perUnit);
  const total = lines.reduce((sum, line) => sum + (Number.isFinite(amountOf(line)) ? amountOf(line) : 0), 0);
  const valid =
    typeId !== null &&
    description.trim().length > 0 &&
    lines.every((line) => line.description.trim().length > 0 && Number(line.value) > 0 && line.incurredOn.length === 10);

  const update = (index: number, patch: Partial<ClaimLine>) =>
    setLines((current) => current.map((line, at) => (at === index ? { ...line, ...patch } : line)));

  return (
    <Dialog title={<T k="my.claim.new" />} onClose={onClose} width="2xl">
      {choices.claimTypes.length === 0 ? (
        <PanelNote tone="warn">
          <p>
            <T k="my.claim.noTypes" />
          </p>
        </PanelNote>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label={<T k="my.claim.type" />} value={typeId ?? ''} onChange={(event) => setTypeId(Number(event.target.value))}>
              {choices.claimTypes.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SelectField>
            <Field label={<T k="my.claim.description" />} value={description} maxLength={300} onChange={(event) => setDescription(event.target.value)} />
          </div>
          {type !== null && (
            <p className="text-xs text-slate-500">
              {perUnit !== null && t('my.claim.rate', { rate: ringgit(perUnit), unit: type.unitLabel ?? '' })}
              {type.maxAmount !== null && ` ${t('my.claim.cap', { amount: ringgit(type.maxAmount) })}`}
              {type.requiresReceipt && ` ${t('my.claim.receiptNeeded')}`}
            </p>
          )}

          <ol className="space-y-3">
            {lines.map((line, index) => (
              <li key={index} className="rounded-lg border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-500 uppercase">{t('my.claim.line', { n: String(index + 1) })}</p>
                  {lines.length > 1 && (
                    <button
                      type="button"
                      aria-label={t('my.claim.removeLine')}
                      onClick={() => setLines((current) => current.filter((_, at) => at !== index))}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-700"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-[10rem_1fr_9rem]">
                  <Field label={<T k="my.claim.lineDate" />} type="date" max={choices.today} value={line.incurredOn} onChange={(event) => update(index, { incurredOn: event.target.value })} />
                  <Field label={<T k="my.claim.lineDescription" />} value={line.description} maxLength={200} onChange={(event) => update(index, { description: event.target.value })} />
                  <Field
                    label={perUnit === null ? <T k="my.claim.lineAmount" /> : <>{type?.unitLabel ?? t('my.claim.lineQuantity')}</>}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step={perUnit === null ? '0.01' : '1'}
                    value={line.value}
                    onChange={(event) => update(index, { value: event.target.value })}
                  />
                </div>
                <div className="mt-3">
                  <FilePicker label={<T k="my.claim.lineReceipt" />} file={line.file} onChange={(file) => update(index, { file })} maxBytes={choices.maxUploadBytes} />
                </div>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLines((current) => [...current, { incurredOn: choices.today, description: '', value: '', file: null }])}
            >
              <Plus className="size-4" aria-hidden />
              <T k="my.claim.addLine" />
            </Button>
            <p className="ml-auto text-sm font-semibold text-slate-800">{t('my.claim.total', { amount: ringgit(total) })}</p>
          </div>
        </div>
      )}
      <Feedback error={error} />
      <DialogFooter
        onClose={onClose}
        busy={busy}
        disabled={!valid}
        submitLabel={<T k="my.action.submit" />}
        onSubmit={() => {
          if (typeId === null) return;
          setBusy(true);
          setError(null);
          selfApi
            .submitClaim({
              claimTypeId: typeId,
              incurredOn: lines[0]?.incurredOn ?? choices.today,
              description: description.trim(),
              items: lines.map((line) => ({
                incurredOn: line.incurredOn,
                description: line.description.trim(),
                ...(perUnit === null ? { amount: Number(line.value) } : { quantity: Number(line.value) }),
              })),
            })
            .then(async (created) => {
              const failures: string[] = [];
              for (const [index, line] of lines.entries()) {
                const itemId = created.itemIds[index];
                if (line.file === null || itemId === undefined) continue;
                try {
                  await selfApi.uploadClaimReceipt(itemId, line.file);
                } catch (cause) {
                  failures.push(messageOf(cause, t('my.error.generic')));
                }
              }
              onDone(
                failures.length === 0
                  ? t('my.submitted.claim', { no: created.requestNo })
                  : t('my.submitted.fileFailed', { reason: failures[0] ?? '' }),
              );
            })
            .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

function ExpenseForm({
  choices,
  onClose,
  onDone,
}: {
  choices: ApplicationChoices;
  onClose: () => void;
  onDone: (message: string) => void;
}): ReactNode {
  const { t } = useLabels();
  const [categoryId, setCategoryId] = useState<number | null>(choices.expenseCategories[0]?.id ?? null);
  const [incurredOn, setIncurredOn] = useState(choices.today);
  const [amount, setAmount] = useState('');
  const [payee, setPayee] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const category = choices.expenseCategories.find((row) => row.id === categoryId) ?? null;
  const valid = categoryId !== null && Number(amount) > 0 && payee.trim().length > 0 && description.trim().length > 0;

  return (
    <Dialog title={<T k="my.expense.new" />} onClose={onClose} width="lg">
      {choices.expenseCategories.length === 0 ? (
        <PanelNote tone="warn">
          <p>
            <T k="my.expense.noCategories" />
          </p>
        </PanelNote>
      ) : (
        <div className="space-y-4">
          <SelectField label={<T k="my.expense.category" />} value={categoryId ?? ''} onChange={(event) => setCategoryId(Number(event.target.value))}>
            {choices.expenseCategories.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={<T k="my.expense.date" />} type="date" max={choices.today} value={incurredOn} onChange={(event) => setIncurredOn(event.target.value)} />
            <Field
              label={<T k="my.expense.amount" />}
              type="number"
              inputMode="decimal"
              min={0}
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              hint={category?.maxAmount === null || category === null ? undefined : t('my.claim.cap', { amount: ringgit(category.maxAmount) })}
            />
          </div>
          <Field label={<T k="my.expense.payee" />} value={payee} maxLength={150} onChange={(event) => setPayee(event.target.value)} />
          <TextArea label={<T k="my.expense.description" />} value={description} rows={3} maxLength={500} onChange={(event) => setDescription(event.target.value)} />
          <FilePicker label={<T k="my.expense.receipt" />} file={file} onChange={setFile} maxBytes={choices.maxUploadBytes} hint={<T k="my.file.hint" />} />
        </div>
      )}
      <Feedback error={error} />
      <DialogFooter
        onClose={onClose}
        busy={busy}
        disabled={!valid}
        submitLabel={<T k="my.action.submit" />}
        onSubmit={() => {
          if (categoryId === null) return;
          setBusy(true);
          setError(null);
          selfApi
            .submitExpense({ categoryId, incurredOn, amount: Number(amount), payee: payee.trim(), description: description.trim() })
            .then(async (created) => {
              if (file !== null) {
                try {
                  await selfApi.uploadExpenseReceipt(created.id, file);
                } catch (cause) {
                  onDone(t('my.submitted.fileFailed', { reason: messageOf(cause, t('my.error.generic')) }));
                  return;
                }
              }
              onDone(t('my.submitted.expense', { no: created.requestNo }));
            })
            .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}
