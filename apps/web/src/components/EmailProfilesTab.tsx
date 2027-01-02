import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { cn } from '../lib/cn';
import {
  ENCRYPTION_LABELS,
  emailProfilesApi,
  type EmailEncryption,
  type EmailProfile,
  type EmailProfilePage,
} from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Spinner } from '../pages/SettingsPage';
import { RemoveDialog } from './RemoveDialog';
import { Dot, Outcome, SaveBar, SheetActions, SheetButton, type SheetProps } from './SettingsSheet';
import {
  SecretControl,
  SelectControl,
  SettingRow,
  SettingsGroup,
  StaticControl,
  Switch,
  TestResult,
  TextControl,
  UnitControl,
} from './SheetForm';

/**
 * SMTP sender profiles.
 *
 * Several named senders rather than one relay, because the mail this system sends comes
 * from different parts of the hospital: a payroll notice from Accounting, a leave
 * decision from HR. One shared address means a recipient cannot tell which, and a reply
 * lands in whoever owns that mailbox.
 *
 * Code selects a profile by its `key`, never by row id, which is why the key is fixed
 * once saved — renaming it would silently detach every notification that names it.
 */

interface Draft {
  key: string;
  name: string;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  active: boolean;
  provider: string;
  host: string;
  port: string;
  encryption: EmailEncryption;
  timeoutSeconds: string;
  maxRetries: string;
  authenticate: boolean;
  username: string;
}

const BLANK: Draft = {
  key: '',
  name: '',
  fromName: '',
  fromEmail: '',
  replyTo: '',
  active: true,
  provider: 'custom',
  host: '',
  port: '587',
  encryption: 'tls',
  timeoutSeconds: '30',
  maxRetries: '3',
  authenticate: true,
  username: '',
};

function toDraft(profile: EmailProfile): Draft {
  return {
    key: profile.key,
    name: profile.name,
    fromName: profile.fromName,
    fromEmail: profile.fromEmail,
    replyTo: profile.replyTo ?? '',
    active: profile.active,
    provider: profile.provider,
    host: profile.host,
    port: String(profile.port),
    encryption: profile.encryption,
    timeoutSeconds: String(profile.timeoutSeconds),
    maxRetries: String(profile.maxRetries),
    authenticate: profile.authenticate,
    username: profile.username ?? '',
  };
}

export function EmailProfilesTab({ actions }: SheetProps): ReactNode {
  const [page, setPage] = useState<EmailProfilePage | null>(null);
  /** A row id, or `'new'` for an unsaved draft. */
  const [selected, setSelected] = useState<number | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [testing, setTesting] = useState(false);
  const [recipient, setRecipient] = useState('');
  const { t } = useLabels();

  const load = useCallback(
    async (keep?: number) => {
      setLoading(true);
      try {
        const result = await emailProfilesApi.list();
        setPage(result);
        setError(null);

        const target =
          keep !== undefined
            ? result.profiles.find((row) => row.id === keep)
            : (result.profiles[0] ?? undefined);
        if (target) {
          setSelected(target.id);
          setDraft(toDraft(target));
        } else if (result.profiles.length === 0) {
          setSelected(null);
        }
        setPassword('');
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t('emailProfile.error.load'));
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const profiles = page?.profiles ?? [];
  const current = typeof selected === 'number' ? profiles.find((row) => row.id === selected) : null;
  const creating = selected === 'new';

  function set<K extends keyof Draft>(field: K, value: Draft[K]): void {
    setDraft((state) => ({ ...state, [field]: value }));
  }

  /**
   * Applying a preset fills the transport fields only.
   *
   * The stored values remain what actually gets used, so a preset corrected in a later
   * release cannot silently repoint a profile somebody already configured and tested.
   */
  function applyProvider(key: string): void {
    const preset = (page?.providers ?? []).find((row) => row.key === key);
    setDraft((state) => ({
      ...state,
      provider: key,
      ...(preset && preset.host.length > 0
        ? { host: preset.host, port: String(preset.port), encryption: preset.encryption }
        : {}),
    }));
  }

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const payload = {
        name: draft.name.trim(),
        fromName: draft.fromName.trim(),
        fromEmail: draft.fromEmail.trim(),
        replyTo: draft.replyTo.trim(),
        active: draft.active,
        provider: draft.provider,
        host: draft.host.trim(),
        port: Number(draft.port),
        encryption: draft.encryption,
        timeoutSeconds: Number(draft.timeoutSeconds),
        maxRetries: Number(draft.maxRetries),
        authenticate: draft.authenticate,
        username: draft.username.trim(),
        // Blank means "keep the stored one": the value is never shown, so blank cannot
        // mean "clear it".
        ...(password.length > 0 ? { password } : {}),
      };

      if (creating) {
        const created = await emailProfilesApi.create({ ...payload, key: draft.key.trim() });
        setNotice(t('emailProfile.created', { name: created.name }));
        await load(created.id);
      } else if (current) {
        await emailProfilesApi.update(current.id, payload);
        setNotice(t('emailProfile.saved', { name: payload.name }));
        await load(current.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('emailProfile.error.save'));
    } finally {
      setBusy(false);
    }
  }

  async function runTest(): Promise<void> {
    if (!current) return;
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await emailProfilesApi.test(current.id, recipient.trim() || undefined);
      // A refusal is a real answer, not a request failure, so it reads as a warning on
      // the panel rather than as a broken screen.
      if (result.ok) setNotice(t('emailProfile.test.sent', { recipient: result.recipient }));
      else setError(result.lastTestDetail ?? t('emailProfile.test.failed'));
      await load(current.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('emailProfile.error.test'));
    } finally {
      setTesting(false);
    }
  }

  const complete =
    draft.name.trim() !== '' &&
    draft.fromName.trim() !== '' &&
    draft.fromEmail.trim() !== '' &&
    draft.host.trim() !== '' &&
    draft.port !== '' &&
    draft.timeoutSeconds !== '' &&
    draft.maxRetries !== '' &&
    (!creating || /^[a-z][a-z0-9-]*$/.test(draft.key.trim())) &&
    (!draft.authenticate ||
      (draft.username.trim() !== '' && (password.length > 0 || current?.passwordSet === true)));

  if (loading && page === null) return <Spinner />;

  const dirty =
    creating ||
    (current != null &&
      (password !== '' || JSON.stringify(draft) !== JSON.stringify(toDraft(current))));

  function show(profile: EmailProfile | null): void {
    setSelected(profile === null ? 'new' : profile.id);
    setDraft(profile === null ? BLANK : toDraft(profile));
    setPassword('');
    setError(null);
    setNotice(null);
  }

  function discard(): void {
    const back = current ?? profiles[0];
    if (back === undefined) {
      setSelected(null);
      setDraft(BLANK);
      setError(null);
    } else show(back);
  }

  return (
    <>
      <SheetActions slot={actions}>
        {current && (
          <SheetButton tone="danger" disabled={busy} onClick={() => setConfirming(true)}>
            <T k="emailProfile.remove.submit" />
          </SheetButton>
        )}
        {!creating && (
          <SheetButton onClick={() => show(null)}>
            <T k="emailProfile.action.add.aria" />
          </SheetButton>
        )}
      </SheetActions>
      {selected !== null && (
        <SaveBar
          slot={actions}
          dirty={dirty}
          busy={busy}
          incomplete={!complete}
          onDiscard={discard}
          onSave={() => void submit()}
        />
      )}

      <Outcome error={error} notice={notice} />

      {/* Every sender at once, with the switched-off ones marked: there are only a few. */}
      {(profiles.length > 1 || (creating && profiles.length > 0)) && (
        <div
          role="group"
          aria-label={t('emailProfile.select')}
          className="flex flex-wrap gap-1 border-b border-slate-200 px-4 py-2 md:px-6"
        >
          {profiles.map((profile) => (
            <button
              key={profile.id}
              type="button"
              aria-pressed={profile.id === selected}
              onClick={() => show(profile)}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-[1px] px-2.5 text-[13px] whitespace-nowrap first:-ml-2.5',
                profile.id === selected
                  ? 'bg-slate-200/70 font-medium text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              <Dot state={profile.active ? 'ok' : 'off'} />
              {profile.name}
            </button>
          ))}
        </div>
      )}

      {selected === null ? (
        <p className="px-4 py-12 text-center text-sm text-slate-500 md:px-6">
          <T k="emailProfile.none" vars={{ newButton: <T k="emailProfile.action.add.aria" /> }} />
        </p>
      ) : (
        <>
          <SettingsGroup
            title={<T k="emailProfile.group.sender" />}
            subtitle={<T k="emailProfile.subtitle" />}
            action={creating ? <T k="emailProfile.group.sender.new" /> : undefined}
          >
            <SettingRow label={<T k="emailProfile.name" />} required>
              <TextControl
                label={t('emailProfile.name')}
                value={draft.name}
                onChange={(event) => set('name', event.target.value)}
                placeholder="Akaun"
              />
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.key" />}
              hint={<T k={creating ? 'emailProfile.key.hintNew' : 'emailProfile.key.hint'} />}
              required={creating}
            >
              {creating ? (
                <TextControl
                  label={t('emailProfile.key')}
                  value={draft.key}
                  onChange={(event) =>
                    set('key', event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                  }
                  placeholder="accounting"
                />
              ) : (
                <StaticControl value={draft.key} />
              )}
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.status" />}
              hint={<T k="emailProfile.status.hint" />}
            >
              <Switch
                checked={draft.active}
                onChange={(value) => set('active', value)}
                label={t('emailProfile.status.switch')}
              />
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.fromName" />}
              hint={<T k="emailProfile.fromName.hint" />}
              required
            >
              <TextControl
                label={t('emailProfile.fromName')}
                value={draft.fromName}
                onChange={(event) => set('fromName', event.target.value)}
                placeholder="Jabatan Akaun Hospital Sibu"
              />
            </SettingRow>
            <SettingRow label={<T k="emailProfile.fromEmail" />} required>
              <TextControl
                label={t('emailProfile.fromEmail')}
                type="email"
                value={draft.fromEmail}
                onChange={(event) => set('fromEmail', event.target.value)}
                placeholder="akaun@hospital.local"
              />
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.replyTo" />}
              hint={<T k="emailProfile.replyTo.hint" />}
            >
              <TextControl
                label={t('emailProfile.replyTo')}
                type="email"
                value={draft.replyTo}
                onChange={(event) => set('replyTo', event.target.value)}
              />
            </SettingRow>
          </SettingsGroup>

          <SettingsGroup title={<T k="emailProfile.group.smtp" />}>
            <SettingRow
              label={<T k="emailProfile.provider" />}
              hint={<T k="emailProfile.provider.hint" />}
            >
              <SelectControl
                label={t('emailProfile.provider')}
                value={draft.provider}
                onChange={(event) => applyProvider(event.target.value)}
              >
                {(page?.providers ?? []).map((provider) => (
                  <option key={provider.key} value={provider.key}>
                    {provider.label}
                  </option>
                ))}
              </SelectControl>
            </SettingRow>
            <SettingRow label={<T k="emailProfile.host" />} required>
              <TextControl
                label={t('emailProfile.host')}
                value={draft.host}
                onChange={(event) => set('host', event.target.value)}
                placeholder="smtp.hospital.local"
              />
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.port" />}
              hint={<T k="emailProfile.port.hint" />}
              required
            >
              <TextControl
                label={t('emailProfile.port')}
                inputMode="numeric"
                value={draft.port}
                onChange={(event) => set('port', event.target.value.replace(/\D/g, ''))}
                className="max-w-24"
              />
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.encryption" />}
              hint={<T k="emailProfile.encryption.hint" />}
            >
              <SelectControl
                label={t('emailProfile.encryption')}
                value={draft.encryption}
                onChange={(event) => set('encryption', event.target.value as EmailEncryption)}
              >
                {(['none', 'tls', 'ssl'] as const).map((mode) => (
                  <option key={mode} value={mode}>
                    {t(ENCRYPTION_LABELS[mode])}
                  </option>
                ))}
              </SelectControl>
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.timeout" />}
              hint={<T k="emailProfile.timeout.hint" />}
              required
            >
              <UnitControl
                label={t('emailProfile.timeout')}
                unit={<T k="settings.unit.seconds" />}
                value={draft.timeoutSeconds}
                onChange={(value) => set('timeoutSeconds', value)}
              />
            </SettingRow>
            <SettingRow
              label={<T k="emailProfile.maxRetries" />}
              hint={<T k="emailProfile.maxRetries.hint" />}
              required
            >
              <UnitControl
                label={t('emailProfile.maxRetries')}
                unit={<T k="security.unit.attempts" />}
                value={draft.maxRetries}
                onChange={(value) => set('maxRetries', value)}
              />
            </SettingRow>
          </SettingsGroup>

          <SettingsGroup title={<T k="emailProfile.group.auth" />}>
            <SettingRow
              label={<T k="emailProfile.authenticate" />}
              hint={<T k="emailProfile.authenticate.hint" />}
            >
              <Switch
                checked={draft.authenticate}
                onChange={(value) => set('authenticate', value)}
                label={t('emailProfile.authenticate.switch')}
              />
            </SettingRow>
            {draft.authenticate && (
              <>
                <SettingRow label={<T k="emailProfile.username" />} required>
                  <TextControl
                    label={t('emailProfile.username')}
                    autoComplete="off"
                    value={draft.username}
                    onChange={(event) => set('username', event.target.value)}
                  />
                </SettingRow>
                <SettingRow
                  label={<T k="emailProfile.password" />}
                  hint={<T k="emailProfile.password.hint" />}
                  required={current?.passwordSet !== true}
                >
                  <SecretControl
                    label={t('emailProfile.password')}
                    value={password}
                    onChange={setPassword}
                    stored={current?.passwordSet === true}
                    storedText={t('emailProfile.password.stored')}
                  />
                </SettingRow>
              </>
            )}
          </SettingsGroup>

          {/* A draft is not offered a test: it would go out through values nobody has stored. */}
          {current && (
            <SettingsGroup
              title={<T k="emailProfile.group.test" />}
              subtitle={
                <>
                  <T k="emailProfile.group.test.subtitle" />
                  {!current.active && (
                    <>
                      {' '}
                      <T k="emailProfile.test.inactive" />
                    </>
                  )}
                </>
              }
            >
              <SettingRow
                label={<T k="emailProfile.test.recipient" />}
                hint={
                  <T k="emailProfile.test.recipient.hint" vars={{ address: current.fromEmail }} />
                }
              >
                <TextControl
                  label={t('emailProfile.test.recipient.aria')}
                  type="email"
                  value={recipient}
                  onChange={(event) => setRecipient(event.target.value)}
                  placeholder={current.fromEmail}
                />
              </SettingRow>
              <div className="lg:pt-7">
                <SheetButton
                  busy={testing}
                  disabled={!current.active || dirty}
                  onClick={() => void runTest()}
                >
                  <T k="emailProfile.test.submit" />
                </SheetButton>
              </div>
              <SettingRow label={<T k="emailProfile.test.lastResult" />}>
                <TestResult
                  at={current.lastTestAt}
                  ok={current.lastTestOk}
                  detail={current.lastTestDetail}
                />
              </SettingRow>
            </SettingsGroup>
          )}
        </>
      )}

      {confirming && current && (
        <RemoveDialog
          title={<T k="emailProfile.remove.title" vars={{ name: current.name }} />}
          titleText={t('emailProfile.remove.title', { name: current.name })}
          description={<T k="emailProfile.remove.body" vars={{ key: current.key }} />}
          submitLabel={<T k="emailProfile.remove.submit" />}
          onConfirm={async () => {
            await emailProfilesApi.remove(current.id);
            setConfirming(false);
            await load();
            setNotice(t('emailProfile.removed', { name: current.name }));
          }}
          onClose={() => setConfirming(false)}
        />
      )}
    </>
  );
}
