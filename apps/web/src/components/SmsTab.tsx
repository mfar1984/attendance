import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Spinner } from '../pages/SettingsPage';
import {
  channelsApi,
  countSmsSegments,
  type NotificationTrigger,
  type SmsConfig,
} from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Outcome, SaveBar, SheetButton, type SheetProps } from './SettingsSheet';
import {
  AreaControl,
  ChannelEnable,
  SecretControl,
  SettingRow,
  SettingsGroup,
  TestResult,
  TextControl,
  TriggerPicker,
  sameSet,
} from './SheetForm';

/**
 * SMS through Infobip.
 *
 * One gateway rather than several: the sender is a registered short code and Infobip bills
 * per account, so there is nothing to gain from more than one.
 *
 * The test sends a real message, which costs real money. That is stated on the button
 * rather than discovered from an invoice.
 */
export function SmsTab({ actions }: SheetProps): ReactNode {
  const [config, setConfig] = useState<SmsConfig | null>(null);
  const [triggers, setTriggers] = useState<NotificationTrigger[]>([]);

  const [enabled, setEnabled] = useState(false);
  const [baseUrl, setBaseUrl] = useState('');
  const [senderId, setSenderId] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  const [to, setTo] = useState('');
  const { t } = useLabels();
  /*
   * Seeded from the registry rather than a literal, so the sample message follows the reader's
   * language. Initialised once: re-seeding on every render would overwrite whatever the operator
   * had typed the moment the dictionary loaded.
   */
  const [text, setText] = useState(() => t('sms.test.default'));

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [current, registry] = await Promise.all([channelsApi.sms(), channelsApi.triggers()]);
      setConfig(current);
      setTriggers(registry.triggers);
      setEnabled(current.enabled);
      setBaseUrl(current.baseUrl);
      setSenderId(current.senderId);
      setSelected(current.triggers);
      setApiKey('');
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('sms.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await channelsApi.saveSms({
        enabled,
        baseUrl: baseUrl.trim(),
        senderId: senderId.trim(),
        ...(apiKey.length > 0 ? { apiKey } : {}),
        triggers: selected,
      });
      setNotice(t('sms.saved'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  /** Clears the stored key, which also forces the channel off. */
  async function clearKey(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await channelsApi.saveSms({
        enabled: false,
        baseUrl: baseUrl.trim(),
        senderId: senderId.trim(),
        clearApiKey: true,
        triggers: selected,
      });
      setEnabled(false);
      setNotice(t('sms.cleared'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('sms.error.clear'));
    } finally {
      setBusy(false);
    }
  }

  async function runTest(): Promise<void> {
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      const result = await channelsApi.testSms(to.trim(), text.trim());
      // The gateway's own wording when it has one: it names what to change, which a generic
      // message cannot. The registry line is only the fallback.
      if (result.ok) setNotice(result.lastTestDetail ?? t('sms.test.sent'));
      else setError(result.lastTestDetail ?? t('sms.test.failed'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('sms.error.test'));
    } finally {
      setTesting(false);
    }
  }

  if (config === null) return loading ? <Spinner /> : <Outcome error={error} />;

  const count = countSmsSegments(text);
  const dirty =
    enabled !== config.enabled ||
    baseUrl.trim() !== config.baseUrl ||
    senderId.trim() !== config.senderId ||
    apiKey !== '' ||
    !sameSet(selected, config.triggers);

  function discard(stored: SmsConfig): void {
    setEnabled(stored.enabled);
    setBaseUrl(stored.baseUrl);
    setSenderId(stored.senderId);
    setSelected(stored.triggers);
    setApiKey('');
    setError(null);
  }

  return (
    <>
      <SaveBar
        slot={actions}
        dirty={dirty}
        busy={busy}
        onDiscard={() => discard(config)}
        onSave={() => void save()}
      />
      <Outcome error={error} notice={notice} />

      <SettingsGroup
        title={<T k="sms.title" />}
        subtitle={
          <T k="sms.hint" vars={{ scope: 'sms:message:send', wrongHost: 'api.infobip.com' }} />
        }
      >
        <ChannelEnable enabled={enabled} onChange={setEnabled} hint={<T k="sms.disabled.hint" />} />
        <SettingRow label={<T k="sms.apiKey" />} hint={<T k="sms.apiKey.hint" />} required>
          <SecretControl
            label={t('sms.apiKey.aria')}
            value={apiKey}
            onChange={setApiKey}
            stored={config.apiKeySet}
            storedText={t('sms.apiKey.stored')}
            onClear={() => void clearKey()}
            clearLabel={<T k="sms.apiKey.clear" />}
            busy={busy}
          />
        </SettingRow>
        <SettingRow label={<T k="sms.baseUrl" />} hint={<T k="sms.baseUrl.hint" />} required>
          <TextControl
            label={t('sms.baseUrl')}
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="xyz123.api.infobip.com"
          />
        </SettingRow>
        {/* An unregistered sender is accepted here and dropped by the carrier, with no error. */}
        <SettingRow
          label={<T k="sms.senderId" />}
          hint={
            <>
              <T k="sms.senderId.hint" /> <T k="sms.senderId.note" />
            </>
          }
          required
        >
          <TextControl
            label={t('sms.senderId')}
            value={senderId}
            onChange={(event) => setSenderId(event.target.value)}
            placeholder="ServiceSMS"
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup
        title={<T k="sms.group.triggers" />}
        subtitle={<T k="sms.group.triggers.subtitle" />}
        action={<T k="sms.triggers.count" vars={{ count: selected.length }} />}
      >
        <TriggerPicker triggers={triggers} selected={selected} onChange={setSelected} />
      </SettingsGroup>

      {/* Sent with what is stored, so it waits for a save rather than testing half a form. */}
      <SettingsGroup
        title={<T k="sms.group.test" />}
        subtitle={
          <>
            <T k="sms.group.test.subtitle" />
            {!config.enabled && (
              <>
                {' '}
                <T k="sms.test.mustEnable" />
              </>
            )}
          </>
        }
      >
        <SettingRow label={<T k="sms.test.phone" />} hint={<T k="sms.test.phone.hint" />} required>
          <TextControl
            label={t('sms.test.phone.aria')}
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="+60123456789"
          />
        </SettingRow>
        {/*
          Segments, not characters. One accented character drops the limit from 160 to 70 and
          turns one message into three: a tripled bill, not an error, so it shows while typing.
        */}
        <SettingRow
          label={<T k="sms.test.message" />}
          required
          note={
            <>
              <T
                k="sms.segments.characters"
                vars={{ count: count.length, limit: count.unicode ? 70 : 160 }}
              />
              {' · '}
              <T k="sms.segments.billed" vars={{ count: count.segments }} />
              {count.unicode && (
                <>
                  {' · '}
                  <T k="sms.segments.unicode" />
                </>
              )}
            </>
          }
        >
          <AreaControl
            label={t('sms.test.message.aria')}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={3}
          />
        </SettingRow>
        <SettingRow label={<T k="sms.test.lastResult" />}>
          <TestResult
            at={config.lastTestAt}
            ok={config.lastTestOk}
            detail={config.lastTestDetail}
          />
        </SettingRow>
        <div>
          <SheetButton
            busy={testing}
            disabled={!config.enabled || dirty || to.trim() === '' || text.trim() === ''}
            onClick={() => void runTest()}
          >
            <T k="sms.test.submit" />
          </SheetButton>
        </div>
      </SettingsGroup>
    </>
  );
}
