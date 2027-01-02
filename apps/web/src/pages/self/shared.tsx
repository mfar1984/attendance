import type { LabelKey } from '@attendance/shared';
import { FileUp, Paperclip } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useOutletContext } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { InfoTip } from '../../components/InfoTip';
import { Badge, Button } from '../../components/ui';
import type { ShellContext } from '../../components/layout/AppShell';
import { ApiError } from '../../lib/api';
import { cn } from '../../lib/cn';
import type { RequestStatus } from '../../lib/self-api';
import { T, useLabels } from '../../lib/translation';

/**
 * Pieces shared by the staff pages under `/saya`.
 *
 * Every page here is about the person signed in and nobody else, so none of them takes a staff
 * id, and none of them offers a control the person could not use on their own record.
 */

const STATUS: Record<RequestStatus, { key: LabelKey; tone: 'neutral' | 'warning' | 'danger' | 'success' | 'info' }> = {
  pending: { key: 'my.status.pending', tone: 'warning' },
  approved: { key: 'my.status.approved', tone: 'success' },
  rejected: { key: 'my.status.rejected', tone: 'danger' },
  cancelled: { key: 'my.status.cancelled', tone: 'neutral' },
  paid: { key: 'my.status.paid', tone: 'info' },
};

export function StatusBadge({ status }: { status: RequestStatus }): ReactNode {
  const entry = STATUS[status] ?? STATUS.pending;
  return (
    <Badge tone={entry.tone}>
      <T k={entry.key} />
    </Badge>
  );
}

/** `RM 1,234.50`, in the reader's digits. */
export function ringgit(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `RM ${value.toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** A failed call as a sentence: the server's own words where it sent them. */
export function messageOf(cause: unknown, fallback: string): string {
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error && cause.message.length > 0) return cause.message;
  return fallback;
}

/** The Refresh counter from the header, so a page reads again when it is pressed. */
export function useRefreshTick(): number {
  const context = useOutletContext<ShellContext | undefined>();
  return context?.refreshTick ?? 0;
}

/** The page column: one card wide on a phone, a comfortable reading width on a laptop. */
export function SelfPage({ children }: { children: ReactNode }): ReactNode {
  return <div className="w-full space-y-4">{children}</div>;
}

/**
 * A row in one of the person's lists: what it is on the left, its state and actions on the right.
 * On a phone the actions drop under the text rather than squeezing it.
 */
export function ListRow({
  title,
  meta,
  status,
  actions,
  note,
}: {
  title: ReactNode;
  meta?: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  note?: ReactNode;
}): ReactNode {
  return (
    <li className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 md:px-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-slate-800">{title}</p>
          {status}
        </div>
        {meta !== undefined && <p className="mt-0.5 text-xs text-slate-500">{meta}</p>}
        {note !== undefined && <div className="mt-1 text-xs text-slate-600">{note}</div>}
      </div>
      {actions !== undefined && <div className="flex flex-wrap gap-2 sm:justify-end">{actions}</div>}
    </li>
  );
}

export function EmptyRow({ children }: { children: ReactNode }): ReactNode {
  return <li className="px-4 py-6 text-sm text-slate-500 md:px-6">{children}</li>;
}

/** A small action in a row. Ghost, so a column of them does not shout. */
export function RowButton({
  onClick,
  children,
  tone = 'default',
  disabled,
}: {
  onClick: () => void;
  children: ReactNode;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-[1px] border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap disabled:opacity-60',
        tone === 'danger'
          ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
          : 'border-slate-300 text-slate-700 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  );
}

/** Opens a stored file in a new tab. The server checks it is the person's own. */
export function FileLink({ href, children }: { href: string; children: ReactNode }): ReactNode {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded-[1px] border border-slate-300 px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50"
    >
      <Paperclip className="size-3.5" aria-hidden />
      {children}
    </a>
  );
}

/**
 * Picks one file and hands it up. PNG, JPEG, WEBP or PDF, as the server accepts; the size limit
 * is checked here too so a phone photo that is too large fails before it is sent.
 */
export function FilePicker({
  label,
  file,
  onChange,
  maxBytes,
  hint,
}: {
  label: ReactNode;
  file: File | null;
  onChange: (file: File | null) => void;
  maxBytes: number;
  hint?: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <p className="mb-1 text-sm font-medium text-slate-700">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={() => input.current?.click()}>
          <FileUp className="size-4" aria-hidden />
          <T k={file === null ? 'my.file.choose' : 'my.file.change'} />
        </Button>
        {file !== null && (
          <>
            <span className="max-w-56 truncate text-sm text-slate-600">{file.name}</span>
            <button
              type="button"
              className="text-xs text-slate-500 underline hover:text-slate-700"
              onClick={() => onChange(null)}
            >
              <T k="my.file.remove" />
            </button>
          </>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,application/pdf"
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          event.target.value = '';
          if (picked !== null && picked.size > maxBytes) {
            setError(t('my.file.tooLarge', { size: String(Math.round(maxBytes / 1024 / 1024)) }));
            return;
          }
          setError(null);
          onChange(picked);
        }}
      />
      {hint !== undefined && error === null && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error !== null && <p className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  );
}

/** Asks before something that cannot be undone from this screen, and says what failed. */
export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: ReactNode;
  body: ReactNode;
  confirmLabel: ReactNode;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}): ReactNode {
  const { t } = useLabels();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="space-y-3 text-sm text-slate-700">{body}</div>
      <Feedback error={error} />
      <DialogFooter
        onClose={onClose}
        busy={busy}
        submitLabel={confirmLabel}
        closeLabel={<T k="my.action.back" />}
        onSubmit={() => {
          setBusy(true);
          setError(null);
          onConfirm()
            .then(onClose)
            .catch((cause: unknown) => setError(messageOf(cause, t('my.error.generic'))))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

/** Loads once, again when `deps` change, and again on the header's Refresh. */
export function useLoad<T>(
  loader: () => Promise<T>,
  deps: readonly unknown[],
): { data: T | null; error: string | null; loading: boolean; reload: () => void } {
  const { t } = useLabels();
  const tick = useRefreshTick();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loader()
      .then((value) => {
        if (cancelled) return;
        setData(value);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(messageOf(cause, t('my.error.load')));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // `loader` is rebuilt every render; `deps` says when it means something different.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick, again, t]);

  return { data, error, loading, reload: () => setAgain((value) => value + 1) };
}

/** A card: header with an optional action, then a body that is usually a list. */
/** The page's own heading, with what the page does on the right of it. */
export function SelfTitle({
  title,
  subtitle,
  action,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
      <h1 className="flex min-w-0 items-center gap-1 text-xl font-semibold text-slate-800">
        <span>{title}</span>
        {subtitle !== undefined && <InfoTip label={title} text={subtitle} />}
      </h1>
      {action}
    </div>
  );
}

export function SelfCard({
  title,
  subtitle,
  action,
  children,
}: {
  /** Left out where the page's own heading already names it. */
  title?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}): ReactNode {
  return (
    <section className="overflow-hidden rounded-[1px] border border-slate-200 bg-white">
      {title !== undefined && (
        <header className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5 md:px-6">
          <h2 className="flex min-w-0 items-center gap-0.5 text-sm font-semibold text-slate-800">
            <span>{title}</span>
            {subtitle !== undefined && <InfoTip label={title} text={subtitle} />}
          </h2>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

/** The thin strip a page shows while its first read is in flight or failed. */
export function LoadState({ loading, error }: { loading: boolean; error: string | null }): ReactNode {
  if (error !== null) {
    return (
      <p role="alert" className="rounded-[1px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        {error}
      </p>
    );
  }
  if (loading) {
    return (
      <p className="px-1 text-sm text-slate-500">
        <T k="app.loading" />
      </p>
    );
  }
  return null;
}
