/** The administrators themselves, one's own account, and the mail that invitations go out by. */
import type { LabelKey } from '@attendance/shared';
import { useCallback, useState, type FormEvent, type ReactNode } from 'react';

import { InvitationResult, List, ProofDialog, TwoFactorCode, useLoaded, When } from '../components/AdminParts';
import {
  COLUMNS,
  EmptyList,
  Fact,
  Field,
  FIELD,
  Outcome,
  Row,
  SheetActions,
  SheetButton,
  SheetPage,
  StateText,
  type SheetState,
} from '../components/SettingsSheet';
import {
  adminApi,
  type AdministratorRow,
  type AdministratorStatus,
  type Invitation,
  type MailSettings,
  type MailState,
  type TwoFactorSetup,
} from '../lib/admin-api';
import { useAuth } from '../lib/auth';
import { T, useLabels } from '../lib/translation';

const STATES: Record<AdministratorStatus, { state: SheetState; label: LabelKey }> = {
  active: { state: 'ok', label: 'admin.administrator.active' },
  invited: { state: 'waiting', label: 'admin.administrator.invited' },
  off: { state: 'off', label: 'admin.administrator.off' },
};

const PASSWORD_MIN = 12;
const isEmail = (text: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

type Asking = { what: 'add' } | { what: 'again' | 'stop'; who: AdministratorRow };

export function AdministratorsPage(): ReactNode {
  const { t } = useLabels();
  const { value, busy, error, reload } = useLoaded(adminApi.administrators);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [invited, setInvited] = useState<(Invitation & { email: string }) | null>(null);
  const close = useCallback(() => setAsking(null), []);

  function done(result: (Invitation & { email: string }) | null): void {
    setInvited(result);
    setAsking(null);
    reload();
  }

  return (
    <SheetPage title="admin.administrators" help={t('admin.administrators.help')}>
      {(slot) => (
        <>
          <SheetActions slot={slot}>
            <SheetButton
              tone="primary"
              onClick={() => {
                setName('');
                setEmail('');
                setAsking({ what: 'add' });
              }}
            >
              <T k="admin.add" />
            </SheetButton>
          </SheetActions>
          <Outcome error={error} />
          {invited !== null && (
            <div className="px-4 py-4 md:px-6">
              <InvitationResult key={invited.link} invitation={invited} email={invited.email} />
            </div>
          )}
          {value === null ? (
            error === null && <EmptyList loading={busy}>{null}</EmptyList>
          ) : (
            <List
              minWidth="min-w-[860px]"
              columns={[
                { label: 'admin.column.name' },
                { label: 'admin.column.email' },
                { label: 'admin.column.twoFactor' },
                { label: 'admin.column.lastLogin' },
                { label: 'admin.column.status' },
                { label: 'admin.column.actions', hidden: true },
              ]}
            >
              {value.administrators.map((each) => (
                <tr key={each.id}>
                  <th scope="row" className="font-semibold text-slate-900">
                    {each.name}
                  </th>
                  <td className="break-all">{each.email}</td>
                  <td>
                    {each.status === 'active' ? (
                      <StateText state={each.twoFactor ? 'ok' : 'bad'}>
                        <T k={each.twoFactor ? 'admin.on' : 'admin.off'} />
                      </StateText>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap">
                    <When at={each.lastLoginAt} empty="admin.never" />
                  </td>
                  <td>
                    <StateText state={STATES[each.status].state}>
                      <T k={STATES[each.status].label} />
                    </StateText>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    {each.id === value.me ? (
                      <span className="text-slate-500">
                        <T k="admin.administrator.you" />
                      </span>
                    ) : (
                      <span className="inline-flex gap-2">
                        <SheetButton
                          aria-label={`${t('admin.administrator.again')}: ${each.name}`}
                          onClick={() => setAsking({ what: 'again', who: each })}
                        >
                          <T k="admin.administrator.again" />
                        </SheetButton>
                        {each.status !== 'off' && (
                          <SheetButton
                            tone="danger"
                            aria-label={`${t('admin.administrator.stop')}: ${each.name}`}
                            onClick={() => setAsking({ what: 'stop', who: each })}
                          >
                            <T k="admin.administrator.stop" />
                          </SheetButton>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </List>
          )}
          {asking?.what === 'add' && (
            <ProofDialog
              title={t('admin.add')}
              submit="admin.add.submit"
              ready={name.trim() !== '' && isEmail(email)}
              onClose={close}
              onSubmit={async (proof) =>
                done(
                  await adminApi.addAdministrator({
                    ...proof,
                    name: name.trim(),
                    email: email.trim(),
                  }),
                )
              }
            >
              <Field id="nama-baharu" label="admin.field.fullName">
                <input
                  id="nama-baharu"
                  autoComplete="off"
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={FIELD}
                />
              </Field>
              <Field id="emel-baharu" label="admin.field.email">
                <input
                  id="emel-baharu"
                  type="email"
                  autoComplete="off"
                  maxLength={190}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className={FIELD}
                />
              </Field>
            </ProofDialog>
          )}
          {asking !== null && asking.what !== 'add' && (
            <ProofDialog
              title={t(asking.what === 'again' ? 'admin.administrator.again.title' : 'admin.administrator.stop.title', {
                name: asking.who.name,
              })}
              submit={asking.what === 'again' ? 'admin.administrator.again' : 'admin.administrator.stop'}
              danger
              onClose={close}
              onSubmit={async (proof) => {
                if (asking.what === 'again') done(await adminApi.resetAdministrator(asking.who.id, proof));
                else {
                  await adminApi.stopAdministrator(asking.who.id, proof);
                  done(null);
                }
              }}
            >
              <p className="text-sm text-slate-700">
                <T k={asking.what === 'again' ? 'admin.administrator.again.body' : 'admin.administrator.stop.body'} />
              </p>
            </ProofDialog>
          )}
        </>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------

export function AccountPage(): ReactNode {
  const { t } = useLabels();
  const { administrator, refreshAccount } = useAuth();
  const [name, setName] = useState(administrator?.name ?? '');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [code, setCode] = useState('');
  const [asking, setAsking] = useState<'password' | 'twoFactor' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const close = useCallback(() => setAsking(null), []);

  async function run(work: () => Promise<unknown>, done: LabelKey): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
      setNotice(t(done));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.error.load'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <SheetPage title="admin.account">
      {() => (
        <>
          <Outcome error={error} notice={notice} />
          <Row title="admin.account.profile">
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => {
                  await adminApi.rename(name.trim());
                  await refreshAccount();
                }, 'admin.account.saved');
              }}
              className={COLUMNS}
            >
              <Field id="nama" label="admin.field.fullName">
                <input
                  id="nama"
                  autoComplete="name"
                  maxLength={120}
                  value={name}
                  disabled={busy}
                  onChange={(event) => setName(event.target.value)}
                  className={FIELD}
                />
              </Field>
              <Fact label="admin.field.email" value={administrator?.email ?? ''} />
              <div className="self-end">
                <SheetButton type="submit" disabled={busy || name.trim() === '' || name.trim() === administrator?.name}>
                  <T k="admin.save" />
                </SheetButton>
              </div>
            </form>
          </Row>
          <Row title="admin.account.password" help={t('admin.account.password.help')}>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                setNotice(null);
                if (password.length < PASSWORD_MIN) setError(t('invite.short', { count: PASSWORD_MIN }));
                else if (password !== repeat) setError(t('invite.different'));
                else {
                  setError(null);
                  setAsking('password');
                }
              }}
              className={COLUMNS}
            >
              <Field id="baharu" label="invite.password">
                <input
                  id="baharu"
                  type="password"
                  autoComplete="new-password"
                  maxLength={200}
                  value={password}
                  disabled={busy}
                  onChange={(event) => setPassword(event.target.value)}
                  className={FIELD}
                />
              </Field>
              <Field id="ulang" label="invite.repeat">
                <input
                  id="ulang"
                  type="password"
                  autoComplete="new-password"
                  maxLength={200}
                  value={repeat}
                  disabled={busy}
                  onChange={(event) => setRepeat(event.target.value)}
                  className={FIELD}
                />
              </Field>
              <div className="self-end">
                <SheetButton type="submit" disabled={busy || password === '' || repeat === ''}>
                  <T k="admin.account.password.change" />
                </SheetButton>
              </div>
            </form>
          </Row>
          <Row title="admin.account.twoFactor" help={t('admin.account.twoFactor.help')}>
            {setup === null ? (
              <SheetButton disabled={busy} onClick={() => setAsking('twoFactor')}>
                <T k="admin.account.twoFactor.change" />
              </SheetButton>
            ) : (
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(async () => {
                    await adminApi.finishTwoFactor(setup.setup, code);
                    setSetup(null);
                  }, 'admin.account.twoFactor.done');
                }}
                className="space-y-4"
              >
                <TwoFactorCode setup={setup} code={code} onCode={setCode} disabled={busy} />
                <div className="flex gap-2">
                  <SheetButton type="submit" tone="primary" busy={busy} disabled={code.length !== 6}>
                    <T k="admin.save" />
                  </SheetButton>
                  <SheetButton disabled={busy} onClick={() => setSetup(null)}>
                    <T k="admin.cancel" />
                  </SheetButton>
                </div>
              </form>
            )}
          </Row>
          {asking === 'password' && (
            <ProofDialog
              title={t('admin.account.password.change')}
              submit="admin.account.password.change"
              onClose={close}
              onSubmit={async (proof) => {
                await adminApi.changePassword({
                  ...proof,
                  newPassword: password,
                });
                setPassword('');
                setRepeat('');
                setAsking(null);
                setNotice(t('admin.account.password.done'));
              }}
            />
          )}
          {asking === 'twoFactor' && (
            <ProofDialog
              title={t('admin.account.twoFactor.change')}
              submit="admin.account.twoFactor.change"
              onClose={close}
              onSubmit={async (proof) => {
                const next = await adminApi.startTwoFactor(proof);
                setNotice(null);
                setCode('');
                setSetup(next);
                setAsking(null);
              }}
            />
          )}
        </>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------

const BLANK: MailSettings = {
  host: '',
  port: 587,
  encryption: 'tls',
  username: '',
  fromName: 'Pin TAMs',
  fromEmail: '',
};

export function MailPage(): ReactNode {
  const { t } = useLabels();
  const { value, busy, error } = useLoaded(adminApi.mail);
  return (
    <SheetPage title="admin.mail" help={t('admin.mail.help')}>
      {(slot) =>
        value === null ? (
          error !== null ? (
            <Outcome error={error} />
          ) : (
            <EmptyList loading={busy}>{null}</EmptyList>
          )
        ) : (
          <MailForm slot={slot} initial={value} />
        )
      }
    </SheetPage>
  );
}

function MailForm({ slot, initial }: { slot: HTMLElement | null; initial: MailState }): ReactNode {
  const { t } = useLabels();
  const [state, setState] = useState(initial);
  const [form, setForm] = useState<MailSettings>(initial.mail ?? BLANK);
  const [port, setPort] = useState(String((initial.mail ?? BLANK).port));
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const change = (part: Partial<MailSettings>): void => setForm((current) => ({ ...current, ...part }));
  const complete = form.host.trim() !== '' && Number(port) >= 1 && Number(port) <= 65_535 && isEmail(form.fromEmail);

  async function run(work: () => Promise<void>): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.error.load'));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    if (!complete) return;
    void run(async () => {
      setState(
        await adminApi.saveMail({
          host: form.host.trim(),
          port: Number(port),
          encryption: form.encryption,
          username: form.username.trim(),
          fromName: form.fromName.trim(),
          fromEmail: form.fromEmail.trim(),
          ...(password === '' ? {} : { password }),
        }),
      );
      setPassword('');
      setNotice(t('admin.mail.saved'));
    });
  }

  const input = (key: 'host' | 'username' | 'fromName' | 'fromEmail', max: number): ReactNode => (
    <input
      id={key}
      type={key === 'fromEmail' ? 'email' : 'text'}
      autoComplete="off"
      maxLength={max}
      value={form[key]}
      disabled={busy}
      onChange={(event) => change({ [key]: event.target.value })}
      className={FIELD}
    />
  );

  return (
    <form id="emel-pusat" noValidate onSubmit={submit}>
      <SheetActions slot={slot}>
        {state.source === 'screen' && (
          <SheetButton
            tone="danger"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setState(await adminApi.removeMail());
                setForm(BLANK);
                setPort(String(BLANK.port));
                setPassword('');
              })
            }
          >
            <T k="admin.mail.remove" />
          </SheetButton>
        )}
        {state.source !== null && (
          <SheetButton
            disabled={busy}
            onClick={() =>
              void run(async () => {
                const { to, problem } = await adminApi.testMail();
                if (problem === null) setNotice(t('admin.mail.test.sent', { email: to }));
                else setError(t('admin.mail.test.failed', { reason: problem }));
              })
            }
          >
            <T k="admin.mail.test" />
          </SheetButton>
        )}
        <SheetButton tone="primary" type="submit" form="emel-pusat" busy={busy} disabled={!complete}>
          <T k="admin.save" />
        </SheetButton>
      </SheetActions>
      <Outcome error={error} notice={notice} />
      {state.source !== 'screen' && (
        <p className="px-4 py-4 text-sm text-slate-700 md:px-6">
          <T k={state.source === null ? 'admin.mail.state.none' : 'admin.mail.state.server'} />
        </p>
      )}
      <Row title="admin.mail.server">
        <div className={COLUMNS}>
          <Field id="host" label="admin.mail.host">
            {input('host', 190)}
          </Field>
          <Field id="port" label="admin.mail.port">
            <input
              id="port"
              inputMode="numeric"
              maxLength={5}
              value={port}
              disabled={busy}
              onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
              className={FIELD}
            />
          </Field>
          <Field id="encryption" label="admin.mail.encryption">
            <select
              id="encryption"
              value={form.encryption}
              disabled={busy}
              onChange={(event) =>
                change({
                  encryption: event.target.value as MailSettings['encryption'],
                })
              }
              className={FIELD}
            >
              <option value="tls">STARTTLS</option>
              <option value="ssl">SSL/TLS</option>
              <option value="none">{t('admin.mail.encryption.none')}</option>
            </select>
          </Field>
          <Field id="username" label="admin.mail.username">
            {input('username', 190)}
          </Field>
          <Field id="mail-password" label="admin.mail.password">
            <input
              id="mail-password"
              type="password"
              autoComplete="new-password"
              maxLength={300}
              value={password}
              disabled={busy || form.username.trim() === ''}
              placeholder={state.mail?.passwordSet === true ? t('admin.mail.password.kept') : ''}
              onChange={(event) => setPassword(event.target.value)}
              className={FIELD}
            />
          </Field>
        </div>
      </Row>
      <Row title="admin.mail.sender">
        <div className={COLUMNS}>
          <Field id="fromName" label="admin.mail.fromName">
            {input('fromName', 120)}
          </Field>
          <Field id="fromEmail" label="admin.mail.fromEmail">
            {input('fromEmail', 190)}
          </Field>
        </div>
      </Row>
    </form>
  );
}
