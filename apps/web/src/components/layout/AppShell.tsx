import { isSelfServiceOnly, type LabelKey } from '@attendance/shared';
import { Clock, Loader2, Menu, RefreshCw, WifiOff } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { dashboardApi, type DashboardPayload } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { navOwner, staffNavOwner } from '../../lib/nav';
import { HoverTip } from '../InfoTip';
import { SectionTabsProvider } from './SectionTabs';
import { T, useLabels } from '../../lib/translation';
import { HeaderMenu } from './HeaderMenu';
import { formatDateOnly } from '../../lib/operations-api';
import { ManagingBar } from './ManagingBar';
import { Sidebar } from './Sidebar';

/**
 * Screens reached from somewhere other than the sidebar.
 *
 * Without these the header falls back to "Dashboard", so a person on their own profile page
 * is told they are looking at the dashboard.
 *
 * Module scope rather than inside the component: it is a constant, and rebuilding it on every
 * render was pointless work.
 */
const OFF_NAV_TITLES: Record<string, LabelKey> = {
  '/profil': 'nav.profile',
  '/tetapan/peranan/baharu': 'nav.settings.roles.new',
};

/** Passed to child routes so the shell and the page share one fetch. */
export interface ShellContext {
  data: DashboardPayload | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  /**
   * Bumped by the header's Refresh. The staff pages load their own data rather than the
   * dashboard's, so they watch this to know when to read again.
   */
  refreshTick: number;
}

/** Where an account on the staff menu may be. Anything else sends it to its own home. */
function isStaffPath(pathname: string): boolean {
  return pathname === '/saya' || pathname.startsWith('/saya/') || pathname === '/profil';
}

export function AppShell(): ReactNode {
  const { session, administrator, managing, endsOn, loading: authLoading } = useAuth();
  const { t } = useLabels();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const staffMode = session !== null && isSelfServiceOnly(session.permissions);


  const load = useCallback(async () => {
    setRefreshTick((value) => value + 1);
    /*
      The staff menu does not read the dashboard: it is about everybody's day, and the server
      refuses it to an account with no screen.
    */
    if (staffMode) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setData(await dashboardApi.load());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('shell.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t, staffMode]);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  // The drawer is for getting somewhere; once there it is in the way.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100">
        <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
      </div>
    );
  }

  // An administrator outside every tenant has nothing here to look at.
  if (!session && administrator !== null) return <Navigate to="/pusat" replace />;

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (staffMode && !isStaffPath(location.pathname)) {
    return <Navigate to="/saya" replace />;
  }

  const titleKey =
    OFF_NAV_TITLES[location.pathname] ??
    (location.pathname.startsWith('/tetapan/peranan/') ? 'nav.settings.roles.edit' : undefined) ??
    (location.pathname.startsWith('/tetapan/peranti/') ? 'nav.settings.devices.edit' : undefined) ??
    // `/staf/:id` only. The named staff routes are nav entries and resolve below.
    (/^\/staf\/\d+$/.test(location.pathname) ? 'nav.staff.detail' : undefined) ??
    // The self-assessment hangs off Utama in the menu, but its header names it.
    (location.pathname.startsWith('/saya/penilaian') ? 'nav.self.appraisal' : undefined) ??
    (location.pathname.startsWith('/saya') ? staffNavOwner(location.pathname)?.labelKey : undefined) ??
    // The entry's name, also on each of its tabs: a header reading only "Tetapan" would not
    // say whose settings these are.
    navOwner(location.pathname)?.item.labelKey ??
    'nav.dashboard';

  const threshold = data?.driftThresholdSeconds ?? 30;
  const drifting = (data?.devices ?? []).filter(
    (device) => device.clockDriftSeconds !== null && Math.abs(device.clockDriftSeconds) > threshold,
  );
  const offline = (data?.devices ?? []).filter((device) => device.status === 'offline');

  const context: ShellContext = {
    data,
    loading,
    error,
    reload: () => void load(),
    refreshTick,
  };

  return (
    <div className="flex h-dvh overflow-hidden">
      <a href="#kandungan" className="skip-link">
        <T k="shell.skipLink" />
      </a>

      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
        mobileOpen={menuOpen}
        session={session}
        data={data}
      />

      {menuOpen && (
        <button
          type="button"
          aria-label={t('shell.menu.close')}
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-30 bg-slate-900/40 md:hidden"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {managing !== null && <ManagingBar name={managing.name} />}
        {endsOn !== null && (
          <p role="status" className="border-b border-slate-300 bg-slate-200 px-3 py-2 text-sm text-slate-800 md:px-6">
            <T
              k="admin.ending"
              vars={{
                date: <strong className="font-semibold">{formatDateOnly(endsOn)}</strong>,
              }}
            />
          </p>
        )}
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-3 py-2 md:px-6">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={t('shell.menu.open')}
            className="rounded-[1px] p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          >
            <Menu className="size-5" aria-hidden />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-base font-semibold text-slate-800">
            <T k={titleKey} />
          </h1>

          {/*
            Two faults that stop scans counting properly while nothing else looks wrong: a
            terminal whose clock is out, and one that cannot be reached. They were full-width
            banners under this header on every screen; the owner asked for less on the page, so
            each is a short label here with the full sentence behind it. Still on every screen,
            and never hidden while the fault lasts.
          */}
          {drifting.length > 0 && (
            <HeaderAlert
              icon={<Clock className="size-4" />}
              count={drifting.length}
              short={t('shell.drift.short', { count: drifting.length })}
              full={[
                drifting.length === 1
                  ? t('shell.drift.one', {
                      name: drifting[0]!.name,
                      drift: formatDrift(drifting[0]!.clockDriftSeconds!, t),
                    })
                  : t('shell.drift.many', { count: drifting.length }),
                // Not a label: `timeMode` is the device's own field name.
                drifting.some((device) => device.clockMode === 'manual') ? ' (timeMode: manual)' : '',
                `. ${t('shell.drift.consequence')}`,
              ].join('')}
            />
          )}
          {offline.length > 0 && (
            <HeaderAlert
              icon={<WifiOff className="size-4" />}
              count={offline.length}
              short={t('shell.offline.short', { count: offline.length })}
              full={t('shell.offline', {
                count: offline.length,
                names: offline.map((device) => device.name).join(', '),
              })}
            />
          )}

          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            aria-label={t('app.refresh')}
            title={t('app.refresh')}
            className="rounded-[1px] p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-60"
          >
            <RefreshCw className={loading ? 'size-5 animate-spin' : 'size-5'} aria-hidden />
          </button>

          {/*
            Logging out moved into the user menu. It was a full-width bordered button beside
            Refresh, which put the most destructive control in the header at the same weight
            as the most routine one.
          */}
          <HeaderMenu />
        </header>

        {error !== null && (
          <div role="alert" className="border-b border-rose-200 bg-rose-50 px-3 py-2.5 md:px-6 text-sm text-rose-800">
            {error}
          </div>
        )}

        <main id="kandungan" className="flex-1 overflow-y-auto bg-slate-100 px-3 py-4 md:px-6 md:py-5">
          <SectionTabsProvider>
            <Outlet context={context} />
          </SectionTabsProvider>
        </main>
      </div>
    </div>
  );
}

/** A standing fault, short enough for the header. The whole sentence opens on hover or tap. */
function HeaderAlert({
  icon,
  count,
  short,
  full,
}: {
  icon: ReactNode;
  /** All a phone has room for beside the account menu. */
  count: number;
  short: string;
  full: string;
}): ReactNode {
  return (
    <div role="status" className="flex shrink-0">
      <HoverTip
        label={short}
        text={full}
        className="flex items-center gap-2 rounded-[1px] bg-rose-50 px-2.5 py-1.5 text-[13px] font-medium text-rose-800 max-sm:gap-1 max-sm:px-1.5"
      >
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-rose-600 max-sm:hidden" />
        <span className="max-sm:hidden">{short}</span>
        <span aria-hidden className="flex items-center gap-1 sm:hidden">
          {icon}
          {count}
        </span>
      </HoverTip>
    </div>
  );
}

/**
 * Takes `t` rather than reading the registry directly, because it is a plain function and
 * hooks cannot be called from one. The direction words are translatable; `m` and `s` are unit
 * abbreviations and stay as they are.
 */
function formatDrift(seconds: number, t: (key: LabelKey) => string): string {
  const absolute = Math.abs(seconds);
  const minutes = Math.floor(absolute / 60);
  const remainder = absolute % 60;
  const magnitude = minutes > 0 ? `${minutes}m ${remainder}s` : `${remainder}s`;
  return `${magnitude} ${t(seconds > 0 ? 'shell.drift.forward' : 'shell.drift.backward')}`;
}
