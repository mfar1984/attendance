import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import { apiAdminApi, type ApiConfig } from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { Spinner } from '../pages/SettingsPage';
import { Outcome, SaveBar, type SheetProps } from './SettingsSheet';
import {
  AreaControl,
  Note,
  NoteStack,
  SettingRow,
  SettingsGroup,
  StaticControl,
  Switch,
  UnitControl,
} from './SheetForm';

/**
 * Who may call the public API, and how hard.
 *
 * Everything on this screen widens what can be reached from outside the application. The
 * combination that matters is enabled, no token required and no address filter: the whole staff
 * directory available to anything that can route to the port. The server refuses to save it, so
 * that one is printed rather than put behind an "i".
 */
export function ApiAccessTab({ actions }: SheetProps): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [config, setConfig] = useState<ApiConfig | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [requireToken, setRequireToken] = useState(true);
  const [logRequests, setLogRequests] = useState(true);
  const [allowAllOrigins, setAllowAllOrigins] = useState(false);
  const [origins, setOrigins] = useState('');
  const [rateLimitEnabled, setRateLimitEnabled] = useState(true);
  const [maxPerMinute, setMaxPerMinute] = useState('120');
  const [whitelist, setWhitelist] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const fill = useCallback((stored: ApiConfig) => {
    setEnabled(stored.enabled);
    setRequireToken(stored.requireToken);
    setLogRequests(stored.logRequests);
    setAllowAllOrigins(stored.allowAllOrigins);
    setOrigins(stored.allowedOrigins.join('\n'));
    setRateLimitEnabled(stored.rateLimitEnabled);
    setMaxPerMinute(String(stored.maxPerMinute));
    setWhitelist(stored.ipWhitelist.join('\n'));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const current = await apiAdminApi.config();
      setConfig(current);
      fill(current);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('api.error.load'));
    } finally {
      setLoading(false);
    }
  }, [fill, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiAdminApi.saveConfig({
        enabled,
        requireToken,
        logRequests,
        allowAllOrigins,
        allowedOrigins: lines(origins),
        rateLimitEnabled,
        maxPerMinute: Number(maxPerMinute),
        ipWhitelist: lines(whitelist),
      });
      setNotice(t(enabled ? 'api.notice.saved.on' : 'api.notice.saved.off'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  if (config === null) return loading ? <Spinner /> : <Outcome error={error} />;

  const allowed = lines(whitelist);
  const wideOpen = enabled && !requireToken && allowed.length === 0;
  const editable = can('settings.integration.api', 'edit');
  const rateWrong = Number(maxPerMinute) < 1 || Number(maxPerMinute) > 100_000;
  const dirty =
    enabled !== config.enabled ||
    requireToken !== config.requireToken ||
    logRequests !== config.logRequests ||
    allowAllOrigins !== config.allowAllOrigins ||
    rateLimitEnabled !== config.rateLimitEnabled ||
    maxPerMinute !== String(config.maxPerMinute) ||
    allowed.join('\n') !== config.ipWhitelist.join('\n') ||
    lines(origins).join('\n') !== config.allowedOrigins.join('\n');

  return (
    <>
      {editable && (
        <SaveBar
          slot={actions}
          dirty={dirty}
          busy={busy}
          invalid={rateWrong ? t('settings.state.check') : null}
          onDiscard={() => {
            fill(config);
            setError(null);
          }}
          onSave={() => void save()}
        />
      )}
      <Outcome error={error} notice={notice} />

      {wideOpen && (
        <NoteStack>
          <Note tone="danger">
            <T k="api.wideOpen" vars={{ emphasis: <T k="api.wideOpen.emphasis" /> }} />
          </Note>
        </NoteStack>
      )}

      <SettingsGroup
        title={<T k="api.access.group" />}
        subtitle={<T k="api.access.note" vars={{ code: '404' }} />}
      >
        <SettingRow label={<T k="api.enable" />}>
          <Switch
            checked={enabled}
            onChange={setEnabled}
            label={t('api.enable')}
            disabled={!editable}
          />
        </SettingRow>
        <SettingRow label={<T k="api.requireToken" />} hint={<T k="api.requireToken.hint" />}>
          <Switch
            checked={requireToken}
            onChange={setRequireToken}
            label={t('api.requireToken.switch')}
            disabled={!editable}
          />
        </SettingRow>
        <SettingRow label={<T k="api.logRequests" />} hint={<T k="api.logRequests.hint" />}>
          <Switch
            checked={logRequests}
            onChange={setLogRequests}
            label={t('api.logRequests.switch')}
            disabled={!editable}
          />
        </SettingRow>
        <SettingRow label={<T k="api.baseUrl" />} hint={<T k="api.baseUrl.hint" />}>
          <StaticControl value={config.baseUrl} />
        </SettingRow>
        <SettingRow
          label={<T k="api.install.mode" />}
          hint={
            <>
              <T k="api.install.mode.hint" />
              {config.connectorMode === 'direct' && (
                <>
                  {' '}
                  <T k="api.install.mode.lanNote" />
                </>
              )}
            </>
          }
        >
          <StaticControl value={config.connectorMode} />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title={<T k="api.rate.group" />} subtitle={<T k="api.rate.subtitle" />}>
        <SettingRow label={<T k="api.rate.enable" />}>
          <Switch
            checked={rateLimitEnabled}
            onChange={setRateLimitEnabled}
            label={t('api.rate.enable')}
            disabled={!editable}
          />
        </SettingRow>
        <SettingRow label={<T k="api.rate.perMinute" />} hint={<T k="api.rate.perMinute.hint" />}>
          <UnitControl
            label={t('api.rate.perMinute')}
            unit={<T k="api.rate.perMinute.unit" />}
            value={maxPerMinute}
            invalid={rateWrong}
            disabled={!rateLimitEnabled || !editable}
            onChange={setMaxPerMinute}
          />
        </SettingRow>
        <SettingRow
          label={<T k="api.whitelist" />}
          hint={
            <>
              <T k="api.whitelist.hint" />
              {allowed.length > 0 && (
                <>
                  {' '}
                  <T k="api.whitelist.count" vars={{ count: allowed.length }} />
                </>
              )}
            </>
          }
        >
          <AreaControl
            label={t('api.whitelist')}
            value={whitelist}
            onChange={(event) => setWhitelist(event.target.value)}
            rows={3}
            disabled={!editable}
            placeholder={'10.20.0.0/16\n192.168.1.50'}
          />
        </SettingRow>
      </SettingsGroup>

      {/* The most commonly misread control here: relaxing it does not open the API. */}
      <SettingsGroup
        title={<T k="api.cors.group" />}
        subtitle={
          <>
            <T k="api.cors.subtitle" />{' '}
            <T
              k="api.cors.note"
              vars={{
                browser: <T k="api.cors.note.browser" />,
                notAccessControl: <T k="api.cors.note.notAccessControl" />,
              }}
            />
          </>
        }
      >
        <SettingRow label={<T k="api.cors.allowAll" />} hint={<T k="api.cors.allowAll.hint" />}>
          <Switch
            checked={allowAllOrigins}
            onChange={setAllowAllOrigins}
            label={t('api.cors.allowAll')}
            disabled={!editable}
          />
        </SettingRow>
        <div className="lg:col-span-2">
          <SettingRow label={<T k="api.cors.origins" />} hint={<T k="api.cors.origins.hint" />}>
            <AreaControl
              label={t('api.cors.origins')}
              value={origins}
              onChange={(event) => setOrigins(event.target.value)}
              rows={3}
              disabled={allowAllOrigins || !editable}
              placeholder={'https://portal.hospital.local\nhttps://hr.hospital.local'}
            />
          </SettingRow>
        </div>
      </SettingsGroup>

      <SettingsGroup
        title={<T k="api.endpoints.group" />}
        subtitle={
          <>
            <T k="api.endpoints.subtitle" /> <T k="api.endpoints.privacy" />
          </>
        }
      >
        <ul className="col-span-full divide-y divide-slate-200 text-[13px] text-slate-800">
          {config.endpoints.map((endpoint) => (
            <li
              key={endpoint.path}
              className="flex flex-wrap items-baseline gap-x-3 py-2 first:pt-0.5"
            >
              <span className="w-10 shrink-0 text-slate-500">{endpoint.method}</span>
              <span className="min-w-0 break-all">{endpoint.path}</span>
              {/* A scope name is a value somebody copies. The one that is a sentence is a label. */}
              <span className="ml-auto text-slate-500">
                {endpoint.scopeKey === undefined ? endpoint.scope : <T k={endpoint.scopeKey} />}
              </span>
            </li>
          ))}
        </ul>
      </SettingsGroup>
    </>
  );
}

/** One entry per line, blanks dropped. Paste-friendly, which a chip input is not. */
function lines(value: string): string[] {
  return value
    .split('\n')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}
