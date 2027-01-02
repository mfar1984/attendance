import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Spinner } from '../pages/SettingsPage';
import { channelsApi, type NotificationTrigger, type TelegramConfig } from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Outcome, SaveBar, SheetButton, type SheetProps } from './SettingsSheet';
import {
  ChannelEnable,
  SecretControl,
  SettingRow,
  SettingsGroup,
  StaticControl,
  TestResult,
  TextControl,
  TriggerPicker,
  sameSet,
} from './SheetForm';

/**
 * Telegram notifications through a bot.
 *
 * Verifying the token and posting to the channel are separate buttons, because they fail
 * for different reasons and that difference is the whole diagnosis: a token that verifies
 * but cannot post means the bot was never made an administrator of the channel, and no
 * amount of retyping the token fixes it.
 */
export function TelegramTab({ actions }: SheetProps): ReactNode {
  const [config, setConfig] = useState<TelegramConfig | null>(null);
  const [triggers, setTriggers] = useState<NotificationTrigger[]>([]);

  const [enabled, setEnabled] = useState(false);
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [ownerUserId, setOwnerUserId] = useState('');
  const [ownerUsername, setOwnerUsername] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { t } = useLabels();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [current, registry] = await Promise.all([
        channelsApi.telegram(),
        channelsApi.triggers(),
      ]);
      setConfig(current);
      setTriggers(registry.triggers);
      setEnabled(current.enabled);
      setChatId(current.chatId);
      setOwnerUserId(current.ownerUserId);
      setOwnerUsername(current.ownerUsername);
      setSelected(current.triggers);
      setBotToken('');
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('telegram.error.load'));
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
      const result = await channelsApi.saveTelegram({
        enabled,
        ...(botToken.length > 0 ? { botToken } : {}),
        chatId: chatId.trim(),
        ownerUserId: ownerUserId.trim(),
        ownerUsername: ownerUsername.trim(),
        triggers: selected,
      });
      setNotice(
        result.botUsername === null
          ? t('telegram.saved.unverified')
          : t('telegram.saved.withBot', { username: result.botUsername }),
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  /** Clears the stored token, which also forces the channel off. */
  async function clearToken(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await channelsApi.saveTelegram({
        enabled: false,
        clearBotToken: true,
        chatId: chatId.trim(),
        ownerUserId: ownerUserId.trim(),
        ownerUsername: ownerUsername.trim(),
        triggers: selected,
      });
      setEnabled(false);
      setNotice(t('telegram.cleared'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('telegram.error.clear'));
    } finally {
      setBusy(false);
    }
  }

  async function verify(): Promise<void> {
    setVerifying(true);
    setError(null);
    setNotice(null);
    try {
      const result = await channelsApi.verifyTelegram();
      if (result.ok && result.bot) {
        setNotice(
          t('telegram.verify.ok', {
            name:
              result.bot.firstName +
              (result.bot.username === null ? '' : ` (@${result.bot.username})`),
          }),
        );
      } else {
        setError(result.detail ?? t('telegram.verify.failed'));
      }
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('telegram.error.verify'));
    } finally {
      setVerifying(false);
    }
  }

  async function runTest(): Promise<void> {
    setTesting(true);
    setError(null);
    setNotice(null);
    try {
      // The server composes the message, so its wording cannot drift from what the
      // verification script asserts or from what a future client would send.
      const result = await channelsApi.testTelegram();
      if (result.ok) setNotice(result.lastTestDetail ?? t('telegram.test.sent'));
      else setError(result.lastTestDetail ?? t('telegram.test.failed'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('telegram.error.test'));
    } finally {
      setTesting(false);
    }
  }

  if (config === null) return loading ? <Spinner /> : <Outcome error={error} />;

  const dirty =
    enabled !== config.enabled ||
    botToken !== '' ||
    chatId.trim() !== config.chatId ||
    ownerUserId.trim() !== config.ownerUserId ||
    ownerUsername.trim() !== config.ownerUsername ||
    !sameSet(selected, config.triggers);

  function discard(stored: TelegramConfig): void {
    setEnabled(stored.enabled);
    setBotToken('');
    setChatId(stored.chatId);
    setOwnerUserId(stored.ownerUserId);
    setOwnerUsername(stored.ownerUsername);
    setSelected(stored.triggers);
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
        title={<T k="telegram.title" />}
        subtitle={
          <T
            k="telegram.hint"
            vars={{
              botFather: '@BotFather',
              channelName: '@namachannel',
              channelId: '-1001234567890',
            }}
          />
        }
      >
        <ChannelEnable
          enabled={enabled}
          onChange={setEnabled}
          hint={<T k="telegram.disabled.hint" />}
        />
        <SettingRow
          label={<T k="telegram.botToken" />}
          hint={<T k="telegram.botToken.hint" />}
          required
        >
          <SecretControl
            label={t('telegram.botToken')}
            value={botToken}
            onChange={setBotToken}
            stored={config.botTokenSet}
            storedText={t('telegram.botToken.stored')}
            onClear={() => void clearToken()}
            clearLabel={<T k="telegram.botToken.clear" />}
            busy={busy}
          />
        </SettingRow>
        {/* Read from Telegram: a typed name could disagree with the token. */}
        <SettingRow
          label={<T k="telegram.botUsername" />}
          hint={<T k="telegram.botUsername.hint" />}
        >
          <StaticControl
            value={
              config.botUsername === null ? (
                <T k="telegram.botUsername.none" />
              ) : (
                `@${config.botUsername}`
              )
            }
          />
        </SettingRow>
        <SettingRow
          label={<T k="telegram.chatId" />}
          hint={<T k="telegram.chatId.hint" />}
          required
        >
          <TextControl
            label={t('telegram.chatId')}
            value={chatId}
            onChange={(event) => setChatId(event.target.value)}
            placeholder="-1001234567890"
          />
        </SettingRow>
        <SettingRow
          label={<T k="telegram.ownerUserId" />}
          hint={<T k="telegram.ownerUserId.hint" />}
        >
          <TextControl
            label={t('telegram.ownerUserId')}
            value={ownerUserId}
            onChange={(event) => setOwnerUserId(event.target.value.replace(/\D/g, ''))}
            placeholder="123456789"
          />
        </SettingRow>
        <SettingRow
          label={<T k="telegram.ownerUsername" />}
          hint={<T k="telegram.ownerUsername.hint" />}
        >
          <TextControl
            label={t('telegram.ownerUsername')}
            value={ownerUsername}
            onChange={(event) => setOwnerUsername(event.target.value)}
            placeholder="@nama_admin"
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup
        title={<T k="telegram.group.triggers" />}
        subtitle={<T k="telegram.group.triggers.subtitle" />}
        action={<T k="telegram.triggers.count" vars={{ count: selected.length }} />}
      >
        <TriggerPicker triggers={triggers} selected={selected} onChange={setSelected} />
      </SettingsGroup>

      {/*
        The two buttons answer different questions, which is what stops somebody retyping a good
        token because the post failed. Both use what is stored, so both wait for a save.
      */}
      <SettingsGroup
        title={<T k="telegram.group.test" />}
        subtitle={
          <T
            k="telegram.test.note"
            vars={{
              verify: <T k="telegram.test.note.verify" />,
              send: <T k="telegram.test.note.send" />,
            }}
          />
        }
      >
        <SettingRow label={<T k="telegram.test.lastResult" />}>
          <TestResult
            at={config.lastTestAt}
            ok={config.lastTestOk}
            detail={config.lastTestDetail}
          />
        </SettingRow>
        <div className="flex flex-wrap items-start gap-2 lg:col-span-2 lg:pt-5">
          <SheetButton
            busy={verifying}
            disabled={!config.botTokenSet || dirty}
            onClick={() => void verify()}
          >
            <T k="telegram.action.verify" />
          </SheetButton>
          <SheetButton
            busy={testing}
            disabled={!config.enabled || dirty || config.chatId === ''}
            onClick={() => void runTest()}
          >
            <T k="telegram.action.send" />
          </SheetButton>
        </div>
      </SettingsGroup>
    </>
  );
}
