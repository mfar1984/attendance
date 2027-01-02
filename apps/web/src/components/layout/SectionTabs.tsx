import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { NavLink, useLocation } from 'react-router';

import { useAuth } from '../../lib/auth';
import { cn } from '../../lib/cn';
import { navOwner, visibleTabs } from '../../lib/nav';
import { T, useLabels } from '../../lib/translation';

/**
 * Lets the page's first card carry the tabs, under its title, the way the Logs card does.
 *
 * The shell cannot put anything inside a page's card, and forty pages should not each have to
 * ask for their tabs. So the first `PanelCard` to draw takes them, and the shell draws its own
 * strip only on a page that has no card to hold them.
 */
interface TabHost {
  owner: { current: string | null };
  setHosted: (hosted: boolean) => void;
}
const TabHostContext = createContext<TabHost | null>(null);

function useTabs(): { label: string; tabs: ReturnType<typeof visibleTabs> } | null {
  const { pathname } = useLocation();
  const { session } = useAuth();
  const { t } = useLabels();

  const owner = navOwner(pathname);
  // Only on a tab's own route. A page reached from one — a staff member's record, a role
  // being edited — is a level deeper, and the way back from it is that page's own.
  if (owner === undefined || owner.path !== pathname || session === null) return null;

  const tabs = visibleTabs(owner.item, session.permissions);
  // One reachable tab is just the page. A row holding a single choice is furniture.
  if (tabs.length < 2) return null;
  return { label: t(owner.item.labelKey), tabs };
}

/** The entry's screens, as links. Drawn like the tabs of a settings page. */
export function SectionTabs({ fallback = null }: { fallback?: ReactNode }): ReactNode {
  const found = useTabs();
  if (found === null) return fallback;

  return (
    <nav aria-label={found.label} className="flex gap-6 overflow-x-auto overflow-y-hidden">
      {found.tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          end
          className={({ isActive }) =>
            cn(
              'shrink-0 border-b-2 py-2.5 text-sm whitespace-nowrap',
              isActive
                ? 'border-brand-700 font-semibold text-slate-800'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )
          }
        >
          <T k={tab.labelKey} />
        </NavLink>
      ))}
    </nav>
  );
}

/** Wraps the page. Draws the tabs above it only when no card on the page took them. */
export function SectionTabsProvider({ children }: { children: ReactNode }): ReactNode {
  const owner = useRef<string | null>(null);
  const [hosted, setHosted] = useState(false);
  const host = useMemo<TabHost>(() => ({ owner, setHosted }), []);

  return (
    <TabHostContext.Provider value={host}>
      {!hosted && <SectionTabs />}
      {children}
    </TabHostContext.Provider>
  );
}

/** Takes the tabs from the shell, for the first thing on the page to ask. */
export function useClaimedTabs(): boolean {
  const host = useContext(TabHostContext);
  const id = useId();

  const mine = host !== null && (host.owner.current === null || host.owner.current === id);
  if (mine) host.owner.current = id;

  useLayoutEffect(() => {
    if (host === null || !mine) return undefined;
    host.setHosted(true);
    return () => {
      if (host.owner.current === id) host.owner.current = null;
      host.setHosted(false);
    };
  }, [host, id, mine]);

  return mine;
}

/** For a page that lists the entry's screens among its own tabs: the shell draws none. */
export function OwnSectionTabs(): ReactNode {
  useClaimedTabs();
  return null;
}
