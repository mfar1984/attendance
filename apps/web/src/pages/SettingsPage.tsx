import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LabelKey } from '@attendance/shared';

import { BackupTab } from '../components/BackupTab';
import { GeneralSettings } from '../components/GeneralSettings';
import { MaintenanceTab } from '../components/MaintenanceTab';
import { SheetPage } from '../components/SettingsSheet';
import { TranslationTab } from '../components/TranslationTab';
import { useAuth } from '../lib/auth';
import { settingsApi, type SettingsPayload } from '../lib/settings-api';
import { useLabels } from '../lib/translation';

const TABS: ReadonlyArray<{ id: string; screen: string; label: LabelKey }> = [
  { id: 'general', screen: 'settings.general', label: 'settings.tab.general' },
  { id: 'translation', screen: 'settings.translation', label: 'settings.translation.title' },
  { id: 'backup', screen: 'settings.backup', label: 'settings.tab.backup' },
  { id: 'maintenance', screen: 'settings.maintenance', label: 'settings.tab.maintenance' },
];

/**
 * Runtime configuration.
 *
 * The split between this page and the environment file is the whole organising idea:
 * anything here is safe to change while people are clocking in, and anything that would
 * relocate the database or move the organisation's timezone is shown read-only because it
 * is read once at boot.
 *
 * Branding used to be a tab of its own holding a colour and a logo URL. It folded in here:
 * naming the organisation and choosing its logo is one job, and the colour picker was
 * removed rather than reimplemented, because a theme that only half the screens honour is
 * worse than no theme at all.
 */
export function SettingsPage(): ReactNode {
  const { can } = useAuth();
  const { t } = useLabels();
  const [tab, setTab] = useState('general');

  return (
    <SheetPage
      title="settings.title"
      help={t('settings.subtitle')}
      tabsLabel={t('settings.tabs.aria')}
      tabs={TABS.filter(({ screen }) => can(screen, 'view'))}
      active={tab}
      onTab={setTab}
    >
      {(actions) => (
        <>
          {tab === 'general' && can('settings.general', 'view') && <GeneralSettings actions={actions} />}
          {tab === 'translation' && can('settings.translation', 'view') && (
            <TranslationTab actions={actions} />
          )}
          {tab === 'backup' && can('settings.backup', 'view') && <BackupTab actions={actions} />}
          {tab === 'maintenance' && can('settings.maintenance', 'view') && (
            <MaintenanceTab actions={actions} />
          )}
        </>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------
// Shared settings loader
// ---------------------------------------------------------------------------

export interface SettingsAccess {
  data: SettingsPayload | null;
  error: string | null;
  notice: string | null;
  busy: boolean;
  reload: () => Promise<void>;
  save: (values: Record<string, string | number | boolean | null>) => Promise<void>;
}

export function useSettings(): SettingsAccess {
  const { refreshDisplay } = useAuth();
  const { t } = useLabels();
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
        setNotice(t('settings.notice.saved'));
        await reload();
        // The clock format lives on the session, so a save has to refresh it or the
        // change appears not to have worked until the next login.
        await refreshDisplay();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : t('app.error.save'));
      } finally {
        setBusy(false);
      }
    },
    [reload, refreshDisplay, t],
  );

  return { data, error, notice, busy, reload, save };
}

export function Spinner(): ReactNode {
  const { t } = useLabels();
  return (
    <div className="flex min-h-48 items-center justify-center">
      <Loader2 className="size-5 animate-spin text-slate-500" aria-label={t('app.loading')} />
    </div>
  );
}

export const SELECT = 'w-full rounded-[1px] border border-slate-300 bg-white px-3 py-2 text-sm';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
