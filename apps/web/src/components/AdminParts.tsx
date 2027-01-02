/** What the administrator's screens share. */
import { type LabelKey } from '@attendance/shared';
import qrcode from 'qrcode-generator';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Invitation, Proof, TwoFactorSetup } from '../lib/admin-api';
import { cn } from '../lib/cn';
import { formatDate, formatShortTime } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';
import { Dialog } from './Dialog';
import { FIELD, Field, Outcome, SheetButton } from './SettingsSheet';

/** Something read once and again on request, with the message when it could not be. */
export function useLoaded<Value>(read: () => Promise<Value>): {
  value: Value | null;
  busy: boolean;
  error: string | null;
  reload: () => void;
} {
  const { t } = useLabels();
  const [value, setValue] = useState<Value | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    let current = true;
    setBusy(true);
    read()
      .then(
        (result) => {
          if (!current) return;
          setValue(result);
          setError(null);
        },
        (cause: unknown) => {
          if (current) setError(cause instanceof Error ? cause.message : t('admin.error.load'));
        },
      )
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
    // `t` changes when the dictionary arrives, which is no reason to read again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, turn]);

  return {
    value,
    busy,
    error,
    reload: useCallback(() => setTurn((n) => n + 1), []),
  };
}

export function When({ at, empty }: { at: string | null; empty: LabelKey }): ReactNode {
  return at === null ? (
    <T k={empty} />
  ) : (
    <span className="tabular-nums">
      {formatDate(at)}, {formatShortTime(at)}
    </span>
  );
}

/** A list across the whole sheet. Scrolls sideways on a phone rather than squeezing its columns. */
export function List({
  columns,
  minWidth,
  children,
}: {
  columns: ReadonlyArray<{ label: LabelKey; end?: boolean; hidden?: boolean }>;
  minWidth: string;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="relative overflow-x-auto px-4 md:px-6">
      <table
        className={cn(
          'w-full text-left text-sm text-slate-800 [&_:is(td,th)]:pr-5 [&_:is(td,th):last-child]:pr-0 [&_td]:py-3 [&_tbody_th]:py-3 [&_tbody>tr]:border-t [&_tbody>tr]:border-slate-200',
          minWidth,
        )}
      >
        <thead>
          <tr className="text-[13px] text-slate-500">
            {columns.map(({ label, end, hidden }) => (
              <th key={label} scope="col" className={cn('py-2.5 font-medium whitespace-nowrap', end && 'text-right')}>
                <span className={hidden ? 'sr-only' : undefined}>
                  <T k={label} />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** What became of an invitation: sent, or a link to pass on by hand. Shown once. */
export function InvitationResult({ invitation, email }: { invitation: Invitation; email: string }): ReactNode {
  const { t } = useLabels();
  const [copied, setCopied] = useState(false);
  if (invitation.sent) {
    return (
      <p role="status" className="text-sm text-slate-700">
        <T k="admin.invite.sent" vars={{ email }} />
      </p>
    );
  }
  return (
    <div role="status" className="max-w-2xl border-l-2 border-slate-400 pl-3 text-sm text-slate-700">
      <p>
        <T k="admin.invite.link" vars={{ email }} />
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <input
          readOnly
          aria-label={t('admin.invite.copy')}
          value={invitation.link}
          onFocus={(event) => event.target.select()}
          className={cn(FIELD, 'min-w-0 flex-1 basis-60')}
        />
        <SheetButton
          onClick={() => {
            // Refused on a page not served over HTTPS; the address can still be selected and copied.
            void navigator.clipboard?.writeText(invitation.link).then(
              () => setCopied(true),
              () => undefined,
            );
          }}
        >
          <T k={copied ? 'admin.invite.copied' : 'admin.invite.copy'} />
        </SheetButton>
      </div>
    </div>
  );
}

/** The picture an authenticator app scans, and the same key in letters for a phone that cannot. */
export function TwoFactorCode({
  setup,
  code,
  onCode,
  disabled,
}: {
  setup: TwoFactorSetup;
  code: string;
  onCode: (code: string) => void;
  disabled: boolean;
}): ReactNode {
  const { t } = useLabels();
  const { path, size } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(setup.otpauthUrl);
    qr.make();
    const count = qr.getModuleCount();
    let drawn = '';
    for (let row = 0; row < count; row += 1) {
      for (let column = 0; column < count; column += 1) {
        if (qr.isDark(row, column)) drawn += `M${String(column + 4)} ${String(row + 4)}h1v1h-1z`;
      }
    }
    return { path: drawn, size: count + 8 };
  }, [setup.otpauthUrl]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-700">
        <T k="admin.twoFactor.scan" />
      </p>
      <svg
        role="img"
        aria-label={t('admin.twoFactor.qr')}
        viewBox={`0 0 ${String(size)} ${String(size)}`}
        shapeRendering="crispEdges"
        className="size-48 border border-slate-200 bg-white"
      >
        <path d={path} fill="#000" />
      </svg>
      <div>
        <p className="text-[13px] text-slate-500">
          <T k="admin.twoFactor.key" />
        </p>
        <p className="font-mono text-sm break-all text-slate-800 select-all">{setup.secret}</p>
      </div>
      <Field id="kod-baharu" label="admin.twoFactor.code">
        <CodeInput id="kod-baharu" value={code} onChange={onCode} disabled={disabled} />
      </Field>
    </div>
  );
}

export function CodeInput({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (code: string) => void;
  disabled: boolean;
}): ReactNode {
  return (
    <input
      id={id}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
      className={cn(FIELD, 'max-w-36 tabular-nums')}
    />
  );
}

/**
 * Asks for the administrator's own password and code before something serious.
 *
 * `children` is what the dialog is about, above the two. Stays open with the reason when refused.
 */
export function ProofDialog({
  title,
  submit,
  danger = false,
  ready = true,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submit: LabelKey;
  danger?: boolean;
  /** False while something above is still missing. */
  ready?: boolean;
  onSubmit: (proof: Proof) => Promise<void>;
  onClose: () => void;
  children?: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ password, ...(totp === '' ? {} : { totp }) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.error.load'));
      setBusy(false);
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (ready && password !== '') void send();
        }}
        className="space-y-4"
      >
        {children}
        <Field id="bukti-kata-laluan" label="admin.proof.password">
          <input
            id="bukti-kata-laluan"
            type="password"
            autoComplete="current-password"
            maxLength={200}
            value={password}
            disabled={busy}
            onChange={(event) => setPassword(event.target.value)}
            className={FIELD}
          />
        </Field>
        <Field id="bukti-kod" label="admin.proof.code">
          <CodeInput id="bukti-kod" value={totp} onChange={setTotp} disabled={busy} />
        </Field>
        <Outcome flush error={error} />
        <div className="flex justify-end gap-2">
          <SheetButton disabled={busy} onClick={onClose}>
            <T k="admin.cancel" />
          </SheetButton>
          <SheetButton
            type="submit"
            tone={danger ? 'danger' : 'primary'}
            busy={busy}
            disabled={!ready || password === ''}
          >
            <T k={submit} />
          </SheetButton>
        </div>
      </form>
    </Dialog>
  );
}
