import type { LabelKey } from '@attendance/shared';
import { CalendarCheck, Eye, EyeOff, Loader2, Radio, ScanFace, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { z } from 'zod';

import { Button, Field } from './login-controls';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { T, useLabels } from '../lib/translation';
import { afterCredentialEdit, afterRefusal, LOGIN_START, loginPayload, type LoginFlow } from './login-flow';

/**
 * Built inside the component rather than at module scope.
 *
 * The messages come from the registry, and the registry is only resolved once the dictionary
 * has loaded. A schema frozen at import time would keep whatever wording was current then.
 */
function buildSchema(t: (key: LabelKey) => string, step: LoginFlow['step']) {
  const credentials = {
    email: z.email(t('login.error.email')),
    password: z.string().min(1, t('login.error.password')),
  };
  // The code is checked only on the step that shows its field; step one sends none.
  return step === 'code'
    ? z.object({ ...credentials, totp: z.string().regex(/^\d{6}$/, t('login.error.totp')) })
    : z.object({ ...credentials, totp: z.string().optional() });
}

/** The rising lights on the sign-in panel: where, how big, how slow, and how far in at load. */
const DOTS = [
  { left: 6, size: 6, seconds: 11, delay: 2 },
  { left: 17, size: 4, seconds: 15, delay: 9 },
  { left: 28, size: 8, seconds: 13, delay: 5 },
  { left: 39, size: 5, seconds: 17, delay: 12 },
  { left: 51, size: 7, seconds: 12, delay: 1 },
  { left: 62, size: 4, seconds: 16, delay: 7 },
  { left: 73, size: 9, seconds: 14, delay: 10 },
  { left: 84, size: 5, seconds: 10, delay: 4 },
  { left: 93, size: 6, seconds: 18, delay: 14 },
];

export function LoginPage(): ReactNode {
  const { session, loading, signIn, administrator } = useAuth();
  const { t } = useLabels();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string; totp?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  // Step one: email and password. Step two (code) only after the server asked for it.
  const [flow, setFlow] = useState<LoginFlow>(LOGIN_START);
  const [pending, setPending] = useState(false);
  const [reveal, setReveal] = useState(false);
  // The organisation's own logo where one was uploaded; the mark otherwise.
  const [logo, setLogo] = useState(true);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100">
        <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
      </div>
    );
  }

  if (administrator !== null && session === null) return <Navigate to="/pusat" replace />;

  if (session) {
    const from = (location.state as { from?: string } | null)?.from ?? '/';
    return <Navigate to={from} replace />;
  }

  /** Editing the email or password goes back to step one: the new pair is checked first. */
  function editCredentials(apply: () => void): void {
    apply();
    const next = afterCredentialEdit(flow);
    if (next !== flow) {
      setFlow(next);
      setTotp('');
      setFormError(null);
      setErrors((current) => ({ ...current, totp: undefined }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);

    // Validated with the same library the server uses so the two cannot drift
    // apart about what counts as acceptable input.
    const result = buildSchema(t, flow.step).safeParse(loginPayload(flow, { email, password, totp }));

    if (!result.success) {
      const fields = z.flattenError(result.error).fieldErrors;
      setErrors({
        email: fields.email?.[0],
        password: fields.password?.[0],
        totp: fields.totp?.[0],
      });
      return;
    }

    setErrors({});
    setPending(true);
    try {
      await signIn(loginPayload(flow, { email: result.data.email, password: result.data.password, totp }));
      navigate('/', { replace: true });
    } catch (error) {
      // The server answers with one generic message for bad credentials so the
      // response cannot be used to discover which addresses have accounts. It answers
      // `totp_required` only after the password was right, for an account that has 2FA:
      // that moves to the code step and is not shown as an error.
      const next = afterRefusal(flow, error instanceof ApiError ? error.code : undefined);
      setFlow(next.flow);
      if (next.showError) {
        setFormError(error instanceof ApiError ? error.message : t('login.error.unreachable'));
      }
    } finally {
      setPending(false);
    }
  }

  const mark = (size: string, icon: string): ReactNode =>
    logo ? (
      <img
        src="/api/branding/logo"
        alt=""
        className={`${size} rounded-xl bg-white object-contain p-1 shadow-sm`}
        onError={() => setLogo(false)}
      />
    ) : (
      <span
        aria-hidden
        className={`${size} bg-brand-600 grid shrink-0 place-items-center rounded-xl text-white shadow-sm ring-1 ring-white/20`}
      >
        <ScanFace className={icon} />
      </span>
    );

  const points: Array<{ icon: ReactNode; title: LabelKey; body: LabelKey }> = [
    { icon: <Radio className="size-4" aria-hidden />, title: 'login.point.live', body: 'login.point.live.body' },
    { icon: <CalendarCheck className="size-4" aria-hidden />, title: 'login.point.records', body: 'login.point.records.body' },
    { icon: <ShieldCheck className="size-4" aria-hidden />, title: 'login.point.audit', body: 'login.point.audit.body' },
  ];

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/*
        The side that says what this is. Hidden on a phone, where the form is the whole job
        and a paragraph above it only pushes the password field under the keyboard.
      */}
      <aside className="login-sky bg-brand-700 relative hidden overflow-hidden text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="login-grid absolute -inset-10 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
        {/*
          Slow, large and blurred: it moves enough to feel alive and not enough to pull the eye
          off the form. Stilled entirely for anyone who asked their system for less motion.
        */}
        <div aria-hidden className="login-blob login-blob-a absolute -top-24 -right-24 size-[26rem] rounded-full bg-sky-300/30 blur-2xl" />
        <div aria-hidden className="login-blob login-blob-b absolute -bottom-32 -left-20 size-[24rem] rounded-full bg-cyan-300/25 blur-2xl" />
        <div aria-hidden className="login-blob login-blob-c absolute top-1/3 left-1/2 size-72 rounded-full bg-indigo-300/30 blur-2xl" />

        {/* Two rings turning against each other, off the corner, like a scanner sweeping. */}
        <div aria-hidden className="login-ring absolute -right-40 -bottom-40 size-[34rem] rounded-full border border-dashed border-white/25" />
        <div aria-hidden className="login-ring login-ring-back absolute -right-24 -bottom-24 size-[24rem] rounded-full border border-white/15" />

        {/* Small lights rising. Positions are fixed numbers so they do not jump between renders. */}
        {DOTS.map((dot, index) => (
          <span
            key={index}
            aria-hidden
            className="login-dot absolute bottom-0 rounded-full bg-white"
            style={{
              left: `${String(dot.left)}%`,
              width: dot.size,
              height: dot.size,
              animationDuration: `${String(dot.seconds)}s`,
              animationDelay: `-${String(dot.delay)}s`,
            }}
          />
        ))}

        <div className="relative flex items-center gap-3">
          {mark('size-10', 'size-5')}
          <div>
            <p className="text-sm font-semibold">
              <T k="app.brand" />
            </p>
            <p className="text-xs text-white/70">
              <T k="login.organisation" />
            </p>
          </div>
        </div>

        <div className="relative max-w-md">
          <h2 className="text-3xl leading-tight font-semibold tracking-tight">
            <T k="login.hero.title" />
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-white/75">
            <T k="login.hero.body" />
          </p>

          <ul className="mt-10 space-y-5">
            {points.map((point) => (
              <li key={point.title} className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  {point.icon}
                </span>
                <div>
                  <p className="text-sm font-medium">
                    <T k={point.title} />
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/65">
                    <T k={point.body} />
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/50">
          <T k="login.footer" />
        </p>
      </aside>

      <main className="relative flex items-center justify-center overflow-hidden bg-slate-50 px-5 py-10 sm:px-8">
        {/* The same drift, very faint, so the form's side is not a flat sheet either. */}
        <div aria-hidden className="login-blob login-blob-b absolute -top-24 -right-24 size-96 rounded-full bg-sky-200/80 blur-3xl" />
        <div aria-hidden className="login-blob login-blob-a absolute -bottom-28 -left-20 size-96 rounded-full bg-indigo-200/70 blur-3xl" />
        <div className="login-rise relative w-full max-w-sm">
          {/* The brand again, for the phone, where the side panel is not there to carry it. */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            {mark('size-10', 'size-5')}
            <div>
              <p className="text-sm font-semibold text-slate-800">
                <T k="app.brand" />
              </p>
              <p className="text-xs text-slate-500">
                <T k="login.organisation" />
              </p>
            </div>
          </div>

          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            <T k="login.title" />
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            <T k="login.subtitle" />
          </p>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="mt-7 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-7"
          >
            {formError !== null && (
              <p
                role="alert"
                className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm text-rose-800"
              >
                {formError}
              </p>
            )}

            {/*
              `Field` takes `label` as a node, so these carry their badge. `placeholder` and
              `hint` are strings by definition and go through `t()` instead — a number inside a
              placeholder would be read out as part of the hint.
            */}
            <Field
              label={<T k="login.email" />}
              type="email"
              name="email"
              autoComplete="username"
              autoFocus
              value={email}
              onChange={(event) => {
                const value = event.target.value;
                editCredentials(() => setEmail(value));
              }}
              error={errors.email}
              placeholder={t('login.email.placeholder')}
            />

            <div className="relative">
              <Field
                label={<T k="login.password" />}
                type={reveal ? 'text' : 'password'}
                name="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => {
                  const value = event.target.value;
                  editCredentials(() => setPassword(value));
                }}
                error={errors.password}
                className="pr-10"
              />
              {/* Sits on the input: 26px is the label's line plus the gap under it. */}
              <button
                type="button"
                onClick={() => setReveal((value) => !value)}
                aria-pressed={reveal}
                aria-label={t(reveal ? 'login.password.hide' : 'login.password.show')}
                className="absolute top-[26px] right-1 grid size-[38px] place-items-center rounded-lg text-slate-400 hover:text-slate-700"
              >
                {reveal ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
              </button>
            </div>

            {flow.step === 'code' && (
              <>
                {flow.askForCode && formError === null && (
                  // A plain notice, not an error: the password was right and this is the next step.
                  <p
                    role="status"
                    className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-900"
                  >
                    <T k="login.totp.prompt" />
                  </p>
                )}
                <Field
                  label={<T k="login.totp" />}
                  type="text"
                  name="totp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  // Mounted only on this step, so this moves the cursor here when the step opens.
                  autoFocus
                  maxLength={6}
                  value={totp}
                  onChange={(event) => setTotp(event.target.value.replace(/\D/g, ''))}
                  error={errors.totp}
                  // Not a label: a digit mask is the same in every language.
                  placeholder="000000"
                  className="font-mono tracking-[0.35em]"
                />
              </>
            )}

            <Button type="submit" disabled={pending} className="w-full py-2.5">
              {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
              <T k={pending ? 'login.submit.pending' : 'login.submit'} />
            </Button>
          </form>

          <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
            <ShieldCheck className="size-3.5" aria-hidden />
            <T k="login.secure" />
          </p>
        </div>
      </main>
    </div>
  );
}
