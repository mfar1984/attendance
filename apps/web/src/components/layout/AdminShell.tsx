import type { LabelKey } from '@attendance/shared';
import { Building2, Loader2, LogOut, Mail, ScrollText, UsersRound, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation } from 'react-router';

import { useAuth } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { rememberLocale, T, useLabels, useTranslation } from '../../lib/translation';

const ITEMS: ReadonlyArray<{
  to: string;
  label: LabelKey;
  icon: LucideIcon;
  also?: RegExp;
}> = [
  {
    to: '/pusat',
    label: 'admin.tenants',
    icon: Building2,
    also: /^\/pusat\/(?:baharu|tenant\/)/,
  },
  {
    to: '/pusat/administrator',
    label: 'admin.administrators',
    icon: UsersRound,
  },
  { to: '/pusat/emel', label: 'admin.mail', icon: Mail },
  { to: '/pusat/log', label: 'admin.visits', icon: ScrollText },
];

/** The administrator's own screens: over every tenant, and inside none. */
export function AdminShell(): ReactNode {
  const { session, administrator, loading, signOut } = useAuth();
  const { t } = useLabels();
  const { locale, refresh } = useTranslation();
  const { pathname } = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-slate-100">
        <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
      </div>
    );
  }
  if (administrator === null) return <Navigate to={session === null ? '/login' : '/'} replace />;
  // Inside a tenant these pages would sit under no blue bar. Leaving comes first.
  if (session !== null) return <Navigate to="/" replace />;

  return (
    <div className="flex h-dvh flex-col overflow-hidden md:flex-row">
      <a href="#kandungan" className="skip-link">
        <T k="shell.skipLink" />
      </a>

      <nav
        aria-label={t('admin.nav')}
        className="bg-rail text-rail-text flex shrink-0 flex-col md:h-full md:w-64"
      >
        <div className="border-b border-white/10 px-5 py-3">
          <p className="text-sm font-semibold text-white">
            <T k="app.brand" />
          </p>
          <p className="text-rail-muted text-[13px]">
            <T k="admin.title" />
          </p>
        </div>
        <ul className="flex gap-0.5 overflow-x-auto px-2 py-1.5 md:flex-col">
          {ITEMS.map(({ to, label, icon: Icon, also }) => {
            const active = pathname === to || also?.test(pathname) === true;
            return (
              <li key={to} className="shrink-0">
                <NavLink
                  to={to}
                  end
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-10 items-center gap-2.5 rounded-[1px] px-3 text-sm whitespace-nowrap',
                    active ? 'bg-white/15 font-semibold text-white' : 'hover:bg-white/10 hover:text-white',
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <T k={label} />
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex min-h-[53px] items-center justify-end gap-3 border-b border-slate-200 bg-white px-3 py-2 md:px-6">
          <NavLink
            to="/pusat/akaun"
            title={t('admin.account')}
            className="min-w-0 truncate rounded-[1px] px-2 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {administrator.name}
            <span className="sr-only">
              {' '}
              <T k="admin.account" />
            </span>
          </NavLink>
          <select
            aria-label={t('admin.field.language')}
            value={locale}
            onChange={(event) => {
              rememberLocale(event.target.value);
              void refresh();
            }}
            className="h-9 rounded-[1px] border border-slate-300 bg-white px-2 text-sm text-slate-700"
          >
            <option value="en">English</option>
            <option value="ms">Bahasa Melayu</option>
          </select>
          <button
            type="button"
            onClick={() => void signOut()}
            aria-label={t('shell.user.signOut')}
            title={t('shell.user.signOut')}
            className="rounded-[1px] p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <LogOut className="size-5" aria-hidden />
          </button>
        </header>
        <main id="kandungan" className="flex-1 overflow-y-auto bg-slate-100 px-3 py-4 md:px-6 md:py-5">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
