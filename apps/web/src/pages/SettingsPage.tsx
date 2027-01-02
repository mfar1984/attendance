import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { LabelKey } from '@attendance/shared';

import { BackupTab } from '../components/BackupTab';
import { GeneralSettings } from '../components/GeneralSettings';
import { InfoTip } from '../components/InfoTip';
import { MaintenanceTab } from '../components/MaintenanceTab';
import { TranslationTab } from '../components/TranslationTab';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { settingsApi, type SettingsPayload } from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';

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
  /** Where the open tab puts its save controls: level with the title, always in view at the top. */
  const [actions, setActions] = useState<HTMLElement | null>(null);

  return (
    <div>
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="flex items-center gap-1 text-xl font-semibold text-slate-800">
          <T k="settings.title" />
          <InfoTip label={t('settings.title')} text={t('settings.subtitle')} />
        </h1>
        <div ref={setActions} className="ml-auto flex items-center gap-2" />
      </div>

      <div
        role="tablist"
        aria-label={t('settings.tabs.aria')}
        className="mt-1 flex gap-6 overflow-x-auto overflow-y-hidden"
      >
        {TABS.filter(({ screen }) => can(screen, 'view')).map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cn(
              'shrink-0 border-b-2 py-2.5 text-sm whitespace-nowrap',
              tab === id
                ? 'border-brand-700 font-semibold text-slate-800'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <T k={label} />
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-[1px] border border-slate-200 bg-white">
        {tab === 'general' && can('settings.general', 'view') && <GeneralSettings actions={actions} />}
        {tab === 'translation' && can('settings.translation', 'view') && <TranslationTab actions={actions} />}
        {tab === 'backup' && can('settings.backup', 'view') && <BackupTab actions={actions} />}
        {tab === 'maintenance' && can('settings.maintenance', 'view') && <MaintenanceTab actions={actions} />}
      </div>
    </div>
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
      <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
    </div>
  );
}

export const SELECT = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
