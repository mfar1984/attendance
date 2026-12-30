import { Copy, EyeOff, FileUp, KeyRound, MessageSquareWarning, Paperclip, Send, ShieldAlert } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';

import { Dialog, Feedback } from '../../components/Dialog';
import { PanelNote } from '../../components/RecordPanel';
import { StaffPicker } from '../../components/StaffPicker';
import { Button, Field, SelectField, TextArea } from '../../components/ui';
import { complaintApi, type ComplainantView, type StaffRef } from '../../lib/hr4a-api';
import { formatDateOnly } from '../../lib/operations-api';
import { T, useLabels } from '../../lib/translation';
import { ComplaintStatusBadge } from '../ComplaintsPage';
import { EmptyRow, ListRow, LoadState, RowButton, SelfCard, SelfPage, messageOf, useLoad } from './shared';

/**
 * Aduan Saya: file a complaint, follow a named one, or open an anonymous one with its code.
 *
 * The anonymous choice says plainly what it protects and what it cannot, before anything is sent,
 * because a promise of anonymity that is broader than the truth is worse than none.
 */
export function MyComplaintsPage(): ReactNode {
  const { t } = useLabels();
  const view = useLoad(() => complaintApi.mine(), []);
  const [filing, setFiling] = useState(false);
  const [sent, setSent] = useState<{ refNo: string; followUpCode?: string } | null>(null);
  const [opened, setOpened] = useState<{ id?: number; code?: string } | null>(null);
  const [code, setCode] = useState('');

  return (
    <SelfPage>
      <SelfCard
        title={<T k="nav.self.complaints" />}
        subtitle={<T k="my.complaint.subtitle" />}
        action={
          <Button onClick={() => setFiling(true)}>
            <MessageSquareWarning className="size-4" aria-hidden />
            <T k="my.complaint.new" />
          </Button>
        }
      >
        <div className="px-4 py-3 md:px-5">
          <LoadState loading={view.loading && view.data === null} error={view.error} />
          {view.data !== null && !view.data.handlersAppointed && (
            <PanelNote tone="warn">
              <T k="my.complaint.noHandlers" />
            </PanelNote>
          )}
        </div>
      </SelfCard>

      <SelfCard title={<T k="my.complaint.list" />}>
        <ul className="divide-y divide-slate-100">
          {view.data?.items.length === 0 && (
            <EmptyRow>
              <T k="my.complaint.list.empty" />
            </EmptyRow>
          )}
          {view.data?.items.map((row) => (
            <ListRow
              key={row.id}
              title={row.subject}
              status={<ComplaintStatusBadge status={row.status} />}
              meta={`${row.refNo} · ${formatDateOnly(row.submittedOn)}${row.category ? ` · ${row.category.name}` : ''}`}
              actions={
                <RowButton onClick={() => setOpened({ id: row.id })}>
                  <T k="my.complaint.view" />
                </RowButton>
              }
            />
          ))}
        </ul>
      </SelfCard>

      <SelfCard title={<T k="my.complaint.followUp" />} subtitle={<T k="my.complaint.followUp.hint" />}>
        <form
          className="flex flex-wrap items-end gap-2 px-4 py-3 md:px-5"
          onSubmit={(event) => {
            event.preventDefault();
            if (code.trim() !== '') setOpened({ code: code.trim() });
          }}
        >
          <Field
            wrapperClassName="min-w-56 flex-1"
            label={<T k="my.complaint.followUp.code" />}
            value={code}
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            onChange={(event) => setCode(event.target.value)}
          />
          <Button type="submit" variant="ghost" disabled={code.trim() === ''}>
            <KeyRound className="size-4" aria-hidden />
            <T k="my.complaint.followUp.open" />
          </Button>
        </form>
      </SelfCard>

      {filing && view.data !== null && (
        <FileDialog
          categories={view.data.categories}
          limits={view.data.limits}
          onClose={() => setFiling(false)}
          onSent={(result) => {
            setFiling(false);
            setSent(result);
            view.reload();
          }}
        />
      )}

      {sent !== null && <SentDialog result={sent} onClose={() => setSent(null)} />}

      {opened !== null && (
        <ComplaintView
          id={opened.id}
          code={opened.code}
          onClose={() => {
            setOpened(null);
            view.reload();
          }}
          errorFallback={t('my.error.load')}
        />
      )}
    </SelfPage>
  );
}

// ---------------------------------------------------------------------------

function FileDialog({
  categories,
  limits,
  onClose,
  onSent,
}: {
  categories: Array<{ id: number; name: string }>;
  limits: { files: number; fileBytes: number };
  onClose: () => void;
  onSent: (result: { refNo: string; followUpCode?: string }) => void;
}): ReactNode {
  const { t } = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accused, setAccused] = useState<StaffRef | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mb = limits.fileBytes / 1024 / 1024;

  const addFiles = (list: FileList | null): void => {
    if (list === null) return;
    const picked = [...files, ...Array.from(list)].slice(0, limits.files);
    const tooBig = picked.find((file) => file.size > limits.fileBytes);
    if (tooBig !== undefined) {
      setError(t('my.complaint.form.tooBig', { mb }));
      return;
    }
    setError(null);
    setFiles(picked);
  };

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const result = await complaintApi.file({
        subject: subject.trim(),
        description: description.trim(),
        categoryId: categoryId === '' ? null : Number(categoryId),
        accusedStaffId: accused?.id ?? null,
        anonymous,
        files,
      });
      onSent(result);
    } catch (cause) {
      setError(messageOf(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="my.complaint.new" />} titleText={t('my.complaint.new')} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <Field
          label={<T k="my.complaint.form.subject" />}
          value={subject}
          maxLength={190}
          onChange={(event) => setSubject(event.target.value)}
        />
        <TextArea
          label={<T k="my.complaint.form.description" />}
          hint={<T k="my.complaint.form.descriptionHint" />}
          rows={6}
          value={description}
          maxLength={5000}
          onChange={(event) => setDescription(event.target.value)}
        />
        {categories.length > 0 && (
          <SelectField label={<T k="my.complaint.form.category" />} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">{t('my.complaint.form.categoryNone')}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </SelectField>
        )}
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-slate-700">
            <T k="my.complaint.form.accused" />
          </span>
          <StaffPicker<StaffRef> value={accused} onChange={setAccused} search={complaintApi.searchStaff} hint={<T k="my.complaint.form.accusedHint" />} />
        </div>

        <div>
          <p className="mb-1 text-sm font-medium text-slate-700">
            <T k={anonymous ? 'my.complaint.form.filesAnon' : 'my.complaint.form.files'} vars={{ count: limits.files, mb }} />
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" disabled={files.length >= limits.files} onClick={() => input.current?.click()}>
              <FileUp className="size-4" aria-hidden />
              <T k="my.file.choose" />
            </Button>
            {files.map((file, index) => (
              <span key={`${file.name}-${String(index)}`} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-xs text-slate-700">
                <Paperclip className="size-3" aria-hidden />
                <span className="max-w-40 truncate">{file.name}</span>
                <button
                  type="button"
                  className="text-slate-500 underline hover:text-slate-700"
                  onClick={() => setFiles(files.filter((_, at) => at !== index))}
                >
                  <T k="my.file.remove" />
                </button>
              </span>
            ))}
          </div>
          <input
            ref={input}
            type="file"
            multiple
            className="hidden"
            accept={anonymous ? 'image/jpeg,image/png' : 'image/jpeg,image/png,application/pdf'}
            onChange={(event) => {
              addFiles(event.target.files);
              event.target.value = '';
            }}
          />
        </div>

        <label className="flex items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm text-slate-800">
          <input type="checkbox" className="mt-0.5" checked={anonymous} onChange={(event) => setAnonymous(event.target.checked)} />
          <span>
            <span className="flex items-center gap-1 font-medium">
              <EyeOff className="size-4" aria-hidden />
              <T k="my.complaint.form.anonymous" />
            </span>
            <span className="text-xs text-slate-500">
              <T k="my.complaint.form.anonymousHint" />
            </span>
          </span>
        </label>

        {anonymous && (
          <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            <p className="flex items-center gap-1 text-sm font-semibold">
              <ShieldAlert className="size-4" aria-hidden />
              <T k="my.complaint.anon.title" />
            </p>
            <p>
              <T k="my.complaint.anon.stored" />
            </p>
            <p>
              <T k="my.complaint.anon.files" />
            </p>
            <p>
              <T k="my.complaint.anon.limits" />
            </p>
            <p className="font-medium">
              <T k="my.complaint.anon.code" />
            </p>
          </div>
        )}

        <div className="flex justify-end gap-2 pb-2">
          <Button variant="ghost" onClick={onClose}>
            <T k="dialog.cancel" />
          </Button>
          <Button disabled={busy || subject.trim().length < 3 || description.trim().length < 10} onClick={() => void submit()}>
            <Send className="size-4" aria-hidden />
            <T k="my.complaint.form.submit" />
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function SentDialog({ result, onClose }: { result: { refNo: string; followUpCode?: string }; onClose: () => void }): ReactNode {
  const { t } = useLabels();
  const [copied, setCopied] = useState(false);
  return (
    <Dialog title={<T k="my.complaint.sent.title" />} titleText={t('my.complaint.sent.title')} onClose={onClose}>
      <div className="space-y-4 pb-2">
        <p className="text-sm text-slate-700">
          <T k="my.complaint.sent.ref" vars={{ ref: result.refNo }} />
        </p>
        {result.followUpCode !== undefined && (
          <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
            <p className="text-sm font-medium text-amber-950">
              <T k="my.complaint.sent.code" />
            </p>
            <p className="font-mono text-lg tracking-wider break-all text-slate-900 select-all">{result.followUpCode}</p>
            <p className="text-xs text-amber-950">
              <T k="my.complaint.sent.codeNote" />
            </p>
            <Button
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(result.followUpCode ?? '').then(() => setCopied(true));
              }}
            >
              <Copy className="size-4" aria-hidden />
              <T k={copied ? 'dialog.copied' : 'dialog.copy'} />
            </Button>
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={onClose}>
            <T k={result.followUpCode !== undefined ? 'dialog.recorded' : 'dialog.close'} />
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

function ComplaintView({
  id,
  code,
  onClose,
  errorFallback,
}: {
  id?: number;
  code?: string;
  onClose: () => void;
  errorFallback: string;
}): ReactNode {
  const { t } = useLabels();
  const view = useLoad<ComplainantView>(() => (id !== undefined ? complaintApi.own(id) : complaintApi.followUp(code ?? '')), [id, code]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const data = view.data;
  const title = data ? `${data.refNo} · ${data.subject}` : t('my.complaint.followUp');

  const send = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      if (id !== undefined) await complaintApi.message(id, message.trim());
      else await complaintApi.followUpMessage(code ?? '', message.trim());
      setMessage('');
      setNotice(t('my.complaint.sentMessage'));
      view.reload();
    } catch (cause) {
      setError(messageOf(cause, errorFallback));
    } finally {
      setBusy(false);
    }
  };

  const closed = data?.status === 'resolved' || data?.status === 'dismissed';

  return (
    <Dialog title={title} titleText={title} width="xl" onClose={onClose}>
      <div className="space-y-4 pb-2">
        <LoadState loading={view.loading && data === null} error={view.error} />
        <Feedback error={error} notice={notice} />
        {data !== null && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <ComplaintStatusBadge status={data.status} />
              <span>{formatDateOnly(data.submittedOn)}</span>
              {data.category && <span>· {data.category}</span>}
              {data.accused && (
                <span>
                  · <T k="complaint.detail.accused" />: {data.accused}
                </span>
              )}
            </div>
            <p className="text-sm whitespace-pre-wrap text-slate-700">{data.description}</p>
            {data.attachments.length > 0 && (
              <ul className="flex flex-wrap gap-2 text-xs">
                {data.attachments.map((file) =>
                  id !== undefined ? (
                    <li key={file.id}>
                      <a
                        href={complaintApi.ownFileUrl(id, file.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 text-slate-700 hover:bg-slate-50"
                      >
                        <Paperclip className="size-3" aria-hidden />
                        {file.displayName}
                      </a>
                    </li>
                  ) : (
                    <li key={file.id} className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-slate-600">
                      <Paperclip className="size-3" aria-hidden />
                      {file.displayName}
                    </li>
                  ),
                )}
              </ul>
            )}
            {data.outcome && (
              <PanelNote tone="success">
                <span className="font-medium">
                  <T k="complaint.detail.outcome" />:
                </span>{' '}
                {data.outcome}
              </PanelNote>
            )}
            <section>
              <h4 className="mb-1 text-sm font-semibold text-slate-700">
                <T k="my.complaint.timeline" />
              </h4>
              {data.timeline.length === 0 ? (
                <p className="text-sm text-slate-500">
                  <T k="my.complaint.timeline.empty" />
                </p>
              ) : (
                <ol className="space-y-2">
                  {data.timeline.map((entry, index) => (
                    <li
                      key={index}
                      className={
                        entry.fromComplainant
                          ? 'ml-6 rounded-lg border border-sky-200 bg-sky-50/60 px-3 py-2'
                          : 'mr-6 rounded-lg border border-slate-200 px-3 py-2'
                      }
                    >
                      <p className="text-xs text-slate-500">
                        <T k={entry.fromComplainant ? 'my.complaint.fromYou' : 'my.complaint.fromHandler'} /> · {formatDateOnly(entry.onDate)}
                      </p>
                      {entry.kind === 'status' && entry.toStatus !== null && (
                        <p className="text-sm text-slate-700">
                          <T k="my.complaint.statusTo" vars={{ status: t(`complaint.status.${entry.toStatus as 'new'}`) }} />
                        </p>
                      )}
                      {entry.body && <p className="text-sm whitespace-pre-wrap text-slate-700">{entry.body}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            {closed ? (
              <PanelNote tone="info">
                <T k="my.complaint.closed" />
              </PanelNote>
            ) : (
              <div className="space-y-2">
                <TextArea
                  label={<T k="my.complaint.message" />}
                  value={message}
                  maxLength={2000}
                  onChange={(event) => setMessage(event.target.value)}
                />
                <Button disabled={busy || message.trim() === ''} onClick={() => void send()}>
                  <Send className="size-4" aria-hidden />
                  <T k="my.complaint.send" />
                </Button>
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
