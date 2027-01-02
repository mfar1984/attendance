/**
 * Where a new tenant's owner sets a password, reached from the link in the invitation.
 *
 * No session: the token in the address is the credential, and it works once.
 */
import type { LabelKey } from '@attendance/shared';
import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';

import { Outcome, SheetButton, FIELD } from '../components/SettingsSheet';
import { adminApi } from '../lib/admin-api';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { rememberLocale, T, useLabels, useTranslation } from '../lib/translation';

type Invitation = Awaited<ReturnType<typeof adminApi.invitation>>;

export function InvitationPage(): ReactNode {
  const { token = '' } = useParams();
  const { t } = useLabels();
  const { refresh } = useTranslation();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [invitation, setInvitation] = useState<Invitation | 'invalid' | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    adminApi.invitation(token).then(
      (found) => {
        setInvitation(found);
        // The organisation's language, here and on the sign-in page after it.
        rememberLocale(found.locale);
        void refresh();
      },
      (cause: unknown) => {
        if (cause instanceof ApiError && cause.status < 500) setInvitation('invalid');
        else setError(t('invite.error'));
      },
    );
    // Once for each link. `refresh` and `t` change with the dictionary this itself loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (invitation === null || invitation === 'invalid') return;
    if (password.length < invitation.passwordMinLength) {
      setError(t('invite.short', { count: invitation.passwordMinLength }));
      return;
    }
    if (password !== repeat) {
      setError(t('invite.different'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi.accept(token, password);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) setInvitation('invalid');
      else setError(cause instanceof Error ? cause.message : t('invite.error'));
      setBusy(false);
      return;
    }
    // The password is set by now. If signing in fails, the sign-in page is where to try again.
    await signIn({ email: invitation.email, password }).catch(() => undefined);
    void navigate('/', { replace: true });
  }

  return (
    <InvitationFrame title="invite.title">
      {invitation === 'invalid' ? (
        <p role="alert" className="text-sm text-slate-700">
          <T k="invite.invalid" />
        </p>
      ) : invitation === null ? (
        error !== null ? (
          <Outcome flush error={error} />
        ) : (
          <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
        )
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
          <p className="text-sm text-slate-700">
            <T
              k="invite.body"
              vars={{
                name: <strong className="font-semibold">{invitation.organisation}</strong>,
              }}
            />
          </p>
          <Labelled id="email" label={<T k="invite.email" />}>
            <input
              id="email"
              type="email"
              autoComplete="username"
              readOnly
              value={invitation.email}
              className={FIELD}
            />
          </Labelled>
          <Labelled id="password" label={<T k="invite.password" />}>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              autoFocus
              maxLength={200}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={FIELD}
            />
            <p className="mt-1 text-[13px] text-slate-500">
              <T k="invite.short" vars={{ count: invitation.passwordMinLength }} />
            </p>
          </Labelled>
          <Labelled id="repeat" label={<T k="invite.repeat" />}>
            <input
              id="repeat"
              type="password"
              autoComplete="new-password"
              maxLength={200}
              value={repeat}
              onChange={(event) => setRepeat(event.target.value)}
              className={FIELD}
            />
          </Labelled>
          <Outcome flush error={error} />
          <SheetButton tone="primary" type="submit" busy={busy} className="w-full justify-center">
            <T k="invite.submit" />
          </SheetButton>
        </form>
      )}
    </InvitationFrame>
  );
}

/** The plain page an invitation link opens on. There is no session yet, so no menu. */
export function InvitationFrame({ title, children }: { title: LabelKey; children: ReactNode }): ReactNode {
  return (
    <div className="min-h-dvh bg-slate-100 px-3 py-8 sm:py-16">
      <main className="mx-auto max-w-md rounded-[1px] border border-slate-200 bg-white">
        <header className="border-b border-slate-200 px-5 py-4 sm:px-6">
          <p className="text-[13px] font-medium text-slate-500">
            <T k="app.brand" />
          </p>
          <h1 className="mt-0.5 text-lg font-semibold text-slate-800">
            <T k={title} />
          </h1>
        </header>
        <div className="px-5 py-5 sm:px-6">{children}</div>
      </main>
    </div>
  );
}

export function Labelled({ id, label, children }: { id: string; label: ReactNode; children: ReactNode }): ReactNode {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-[13px] font-medium text-slate-700">
        {label}
      </label>
      {children}
    </div>
  );
}
