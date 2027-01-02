import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { ApiAccessTab } from '../components/ApiAccessTab';
import { ApiTokenList } from '../components/ApiTokenList';
import { EmailProfilesTab } from '../components/EmailProfilesTab';
import { HolidaySourceTab } from '../components/HolidaySourceTab';
import { SecurityTab } from '../components/SecurityTab';
import { Outcome, SheetPage } from '../components/SettingsSheet';
import { SmsTab } from '../components/SmsTab';
import { TelegramTab } from '../components/TelegramTab';
import { WebhookList } from '../components/WebhookList';
import { useAuth } from '../lib/auth';
import { settingsApi, type SettingsPayload } from '../lib/settings-api';
import { useLabels } from '../lib/translation';
import { Spinner } from './SettingsPage';

/**
 * Outbound integrations.
 *
 * Every one of these reaches the public internet. In `direct` mode the server sits on
 * the hospital LAN, which is the deployment that keeps working when the line drops, so
 * the mode is stated at the top rather than left for someone to discover from a silent
 * failure two weeks later.
 */
export function IntegrationsPage(): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [tab, setTab] = useState('email');
  const [data, setData] = useState<SettingsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setData(await settingsApi.load());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('settings.error.load'));
    }
  }, [t]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const save = useCallback(
    async (values: Record<string, string | number | boolean | null>) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        await settingsApi.save(values);
        setNotice(t('integration.notice.saved'));
        await reload();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t('app.error.save'));
      } finally {
        setBusy(false);
      }
    },
    [reload, t],
  );

  const lan = data?.environment.connectorMode === 'direct';
  const mayApi = can('settings.integration.api', 'view');
  // A separate grant: deciding the lockout policy and minting API tokens are different jobs.
  const maySecurity = can('settings.security', 'view');

  return (
    <SheetPage
      title="integration.title"
      help={[
        t('integration.subtitle'),
        // A property of the deployment rather than of one channel, so it is said for the page.
        ...(lan
          ? [t('integration.lan.note', { emphasis: t('integration.lan.note.emphasis') })]
          : []),
      ].join(' ')}
      tabsLabel={t('integration.tabs.aria')}
      active={tab}
      onTab={(next) => {
        setTab(next);
        setError(null);
        setNotice(null);
      }}
      tabs={[
        { id: 'email', label: 'integration.tab.email' },
        { id: 'sms', label: 'integration.tab.sms' },
        { id: 'telegram', label: 'integration.tab.telegram' },
        ...(mayApi
          ? ([
              { id: 'api', label: 'integration.tab.access' },
              { id: 'tokens', label: 'integration.tab.tokens' },
              { id: 'webhooks', label: 'integration.tab.webhooks' },
            ] as const)
          : []),
        ...(maySecurity ? ([{ id: 'security', label: 'integration.tab.security' }] as const) : []),
        { id: 'holidays', label: 'integration.tab.holidays' },
      ]}
    >
      {/* Each tab but the last talks to its own endpoint and keeps its own loading and feedback. */}
      {(actions) => (
        <>
          {tab === 'email' && <EmailProfilesTab actions={actions} />}
          {tab === 'sms' && <SmsTab actions={actions} />}
          {tab === 'telegram' && <TelegramTab actions={actions} />}
          {tab === 'api' && mayApi && <ApiAccessTab actions={actions} />}
          {tab === 'tokens' && mayApi && <ApiTokenList actions={actions} />}
          {tab === 'webhooks' && mayApi && <WebhookList actions={actions} />}
          {tab === 'security' && maySecurity && <SecurityTab actions={actions} />}
          {tab === 'holidays' && (
            <>
              <Outcome error={error} notice={notice} />
              {data !== null ? (
                <HolidaySourceTab actions={actions} data={data} busy={busy} save={save} />
              ) : (
                error === null && <Spinner />
              )}
            </>
          )}
        </>
      )}
    </SheetPage>
  );
}
