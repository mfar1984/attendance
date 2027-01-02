/** Where somebody invited as an administrator sets a password and a second factor. Works once. */
import { Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';

import { TwoFactorCode } from '../components/AdminParts';
import { FIELD, Outcome, SheetButton } from '../components/SettingsSheet';
import { adminApi } from '../lib/admin-api';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { T, useLabels } from '../lib/translation';
import { InvitationFrame, Labelled } from './InvitationPage';

type Invited = Awaited<ReturnType<typeof adminApi.administratorInvitation>>;

export function AdministratorInvitationPage(): ReactNode {
  const { token = '' } = useParams();
  const { t } = useLabels();
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [invited, setInvited] = useState<Invited | 'invalid' | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    adminApi.administratorInvitation(token).then(
      (found) => {
        if (current) setInvited(found);
      },
      (cause: unknown) => {
        if (!current) return;
        if (cause instanceof ApiError && cause.status < 500) setInvited('invalid');
        else setError(t('invite.error'));
      },
    );
    return () => {
      current = false;
    };
    // Once for each link: reading it again would draw another code than the one already scanned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (invited === null || invited === 'invalid') return;
    if (password.length < invited.passwordMinLength) {
      setError(t('invite.short', { count: invited.passwordMinLength }));
      return;
    }
    if (password !== repeat) {
      setError(t('invite.different'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminApi.acceptAdministrator(token, {
        password,
        setup: invited.setup,
        code,
      });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) setInvited('invalid');
      else setError(cause instanceof Error ? cause.message : t('invite.error'));
      setBusy(false);
      return;
    }
    // The account works by now. If signing in fails, the sign-in page is where to try again.
    await signIn({ email: invited.email, password, totp: code }).catch(() => undefined);
    void navigate('/pusat', { replace: true });
  }

  return (
    <InvitationFrame title="invite.administrator.title">
      {invited === 'invalid' ? (
        <p role="alert" className="text-sm text-slate-700">
          <T k="invite.invalid" />
        </p>
      ) : invited === null ? (
        error !== null ? (
          <Outcome flush error={error} />
        ) : (
          <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
        )
      ) : (
        <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
          <Labelled id="email" label={<T k="invite.email" />}>
            <input id="email" type="email" autoComplete="username" readOnly value={invited.email} className={FIELD} />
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
              <T k="invite.short" vars={{ count: invited.passwordMinLength }} />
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
          <TwoFactorCode setup={invited} code={code} onCode={setCode} disabled={busy} />
          <Outcome flush error={error} />
          <SheetButton
            tone="primary"
            type="submit"
            busy={busy}
            disabled={code.length !== 6}
            className="w-full justify-center"
          >
            <T k="invite.submit" />
          </SheetButton>
        </form>
      )}
    </InvitationFrame>
  );
}
