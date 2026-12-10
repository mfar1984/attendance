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
 * Above the card rather than inside it, in a strip of its own, and drawn as the same
 * underlined tabs the cards use.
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
      className="mb-3 flex max-w-full gap-1 overflow-x-auto rounded-xl border border-slate-200 bg-white px-3 shadow-sm"
    >
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end
          className={({ isActive }) =>
            cn(
              // The same underlined tab as inside a card (`PanelTabs`, as on Logs), so the
              // application has one tab design rather than two.
              'inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium',
              isActive
                ? 'border-brand-600 text-brand-600'
                : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700',
            )
          }
        >
          <T k={tab.labelKey} />
        </NavLink>
      ))}
    </nav>
  );
}
