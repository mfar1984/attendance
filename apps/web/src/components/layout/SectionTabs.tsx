import {
  Archive,
  Banknote,
  BarChart3,
  Briefcase,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  Coins,
  Download,
  FileBarChart,
  FileSpreadsheet,
  Gift,
  HandCoins,
  Inbox,
  Landmark,
  Link2,
  ListChecks,
  MessageSquareText,
  Percent,
  Receipt,
  ScanFace,
  ScrollText,
  Settings,
  ShieldCheck,
  Target,
  TriangleAlert,
  Upload,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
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
 * An icon per tab, by label key.
 *
 * Here rather than on the nav entries because it is how the strip is drawn, not what the
 * navigation is. A tab with no entry is drawn without one.
 */
const TAB_ICONS: Record<string, LucideIcon> = {
  'nav.tab.records': ClipboardList,
  'nav.attendance.rawLog': ScrollText,
  'nav.attendance.exceptions': TriangleAlert,
  'nav.attendance.justifications': MessageSquareText,
  'nav.tab.directory': Users,
  'staff.tab.terminal': Download,
  'nav.staff.import': Upload,
  'nav.tab.enrolment': ScanFace,
  'nav.tab.mapping': Link2,
  'nav.tab.requests': Inbox,
  'nav.tab.settings': Settings,
  'nav.tab.staffClaims': Receipt,
  'nav.tab.expenses': Wallet,
  'nav.tab.claimSettings': Settings,
  'nav.tab.expenseSettings': Settings,
  'nav.hr.career': Briefcase,
  'nav.hr.applicants': UserPlus,
  'nav.tab.archive': Archive,
  'nav.tab.kpiAssignments': Target,
  'nav.tab.kpiReviews': ClipboardCheck,
  'nav.tab.kpiResults': BarChart3,
  'nav.tab.kpiTemplates': ListChecks,
  'nav.tab.kpiPeriods': CalendarRange,
  'nav.tab.payrollPeriods': CalendarRange,
  'nav.hr.allowances': Coins,
  'nav.hr.bonuses': Gift,
  'nav.hr.commissions': Percent,
  'nav.hr.loans': Landmark,
  'nav.hr.advances': HandCoins,
  'nav.reports.monthly': FileBarChart,
  'nav.reports.payroll': Banknote,
  'nav.reports.builder': FileSpreadsheet,
  'nav.tab.users': UserCog,
  'nav.tab.roles': ShieldCheck,
};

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

/**
 * The strip itself: the same underlined tabs as `PanelTabs`, as links.
 *
 * `overflow-y-hidden` is not decoration. Each tab is pulled down a pixel (`-mb-px`) so its
 * underline sits on the strip's border, and a box that scrolls sideways also scrolls up and
 * down — so that one pixel gave every strip a vertical scrollbar, drawn as a pair of arrows
 * at its right end on Windows.
 */
function TabStrip({ className }: { className: string }): ReactNode {
  const found = useTabs();
  if (found === null) return null;

  return (
    <nav aria-label={found.label} className={cn('flex gap-1 overflow-x-auto overflow-y-hidden', className)}>
      {found.tabs.map((tab) => {
        const Icon = TAB_ICONS[tab.labelKey];
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end
            className={({ isActive }) =>
              cn(
                '-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium',
                isActive
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700',
              )
            }
          >
            {Icon !== undefined && <Icon className="size-4" aria-hidden />}
            <T k={tab.labelKey} />
          </NavLink>
        );
      })}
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
      {!hosted && (
        <TabStrip className="mb-3 rounded-xl border border-slate-200 bg-white px-3 shadow-sm" />
      )}
      {children}
    </TabHostContext.Provider>
  );
}

/** Takes the tabs from the shell, for the first thing on the page to ask. */
function useClaimedTabs(): boolean {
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

/** For `PanelCard`: the tabs, if this card is the first on the page. Otherwise nothing. */
export function CardSectionTabs(): ReactNode {
  if (!useClaimedTabs()) return null;
  return <TabStrip className="border-b border-slate-200 px-5" />;
}
