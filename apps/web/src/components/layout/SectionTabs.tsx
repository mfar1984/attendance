import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';

import { useAuth } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { navOwner, visibleTabs } from '../../lib/nav';
import { T, useLabels } from '../../lib/translation';

/**
 * The tabs of the sidebar entry the current page belongs to.
 *
 * Drawn by the shell, above the page, so no page has to know it is one of several. Each tab
 * is a link to a sibling route: the address changes, the back button works, and a screen
 * opened from a saved link arrives with its neighbours already beside it.
 *
 * Above the card rather than inside it, and shaped as a segmented row rather than as
 * underlined tabs, because several of these pages carry tabs of their own inside the card.
 * Two identical rows of tabs would not say which one moves between screens.
 *
 * Shown only on a tab's own route. A page reached from one — a staff member's record, a
 * role being edited — is a level deeper, and the way back from it is that page's own.
 */
export function SectionTabs(): ReactNode {
  const { pathname } = useLocation();
  const { session } = useAuth();
  const { t } = useLabels();

  const owner = navOwner(pathname);
  if (owner === undefined || owner.path !== pathname || session === null) return null;

  const tabs = visibleTabs(owner.item, session.permissions);
  // One reachable tab is just the page. A row holding a single choice is furniture.
  if (tabs.length < 2) return null;

  return (
    <nav
      aria-label={t(owner.item.labelKey)}
      className="mb-3 flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end
          className={({ isActive }) =>
            cn(
              'rounded-lg px-3 py-1.5 text-sm',
              isActive
                ? 'bg-brand-100 text-brand-700 font-medium'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )
          }
        >
          <T k={tab.labelKey} />
        </NavLink>
      ))}
    </nav>
  );
}
