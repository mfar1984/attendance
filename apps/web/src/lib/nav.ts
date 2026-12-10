import {
  Activity,
  Banknote,
  Building2,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  Clock,
  ClipboardList,
  FileBarChart,
  Gift,
  History,
  Landmark,
  LayoutDashboard,
  Plug,
  ReceiptText,
  Router,
  ScanFace,
  Settings,
  SlidersHorizontal,
  Target,
  Timer,
  TriangleAlert,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ComponentType } from 'react';

import type { LabelKey, NavGroupTitleKey } from '@attendance/shared';

/** Shape lucide icons satisfy, kept local so nav does not depend on the library type. */
export type NavIcon = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

/**
 * One tab of a sidebar entry that holds several screens.
 *
 * Each tab is still its own route and its own permission key. The rail lists the job
 * ("Perlu Tindakan"); the tabs are the screens that job is done on.
 */
export interface NavTab {
  labelKey: LabelKey;
  to: string;
  /** Screen keys, any one of which makes the tab reachable. */
  requiresAny: string[];
}

export interface NavItem {
  /**
   * A registry key, not the words.
   *
   * This structure is built once at import. Holding translated text would freeze whatever
   * language was current then, and the sidebar would keep it for the life of the tab.
   */
  labelKey: LabelKey;
  /**
   * Where the entry leads. For an entry with tabs this is its first tab, and
   * `visibleGroups` repoints it at the first tab the role can actually open.
   */
  to: string;
  /** Per entry, so a row can be found by shape before its label is read. */
  icon: NavIcon;
  /** Rendered as a count or warning pill. */
  badge?: { value: string; tone: 'neutral' | 'warning' | 'live' };
  /**
   * Screen keys that make this entry reachable, any one of which is enough.
   *
   * Used to hide the entry, not to protect it — the server checks every request
   * regardless. Hiding matters because a menu whose entries all return 403 teaches
   * the user to distrust the screen rather than to read the message.
   *
   * Keys mirror `apps/server/src/auth/permissions.ts`. They are stable strings, and
   * the nav has to render before any request completes, so they are not fetched.
   *
   * Left out on an entry with `tabs`: its reach is the union of its tabs'.
   */
  requiresAny?: string[];
  /**
   * The screens this entry holds, shown as a tab bar above the page.
   *
   * Routes rather than in-page state, so a tab can be linked to, the back button works,
   * and every address that existed before the rail was regrouped still opens its screen.
   */
  tabs?: NavTab[];
}

export interface NavGroup {
  /**
   * Undefined for the ungrouped top entry.
   *
   * Doubles as the group's identity in the expanded-set the sidebar keeps in
   * `localStorage`. A key is a stable string; the visible title is not, so storing that
   * instead would collapse every open group the moment somebody switched language.
   *
   * Typed against the domain map rather than the whole registry, so a group added without a
   * domain is a compile error. Otherwise it would render above the headings beside Dashboard —
   * visible, but only to somebody who knew where it was supposed to be.
   */
  titleKey?: NavGroupTitleKey;
  /** Stands in for the heading when the sidebar is collapsed to icons. */
  icon: NavIcon;
  /**
   * Rendered as one row that navigates, with no heading to open.
   *
   * For a group whose screens all became tabs of a single entry. A heading that opened to
   * reveal one row named the same thing would be a click that goes nowhere.
   */
  flat?: boolean;
  items: NavItem[];
}

/**
 * Sidebar structure.
 *
 * One row per job, and the screens a job is done on are tabs of that row. It was one row per
 * screen — forty-eight of them, five reading only "Tetapan" — which made the rail a list to
 * be read rather than scanned, and asked somebody to know which of two neighbouring rows held
 * the thing they came for.
 *
 * Tabs are routes, so nothing moved: every address still opens the screen it always did, and
 * every screen is still gated by its own permission key.
 *
 * There is no self-service group, deliberately. This application is the back office; a
 * person's own attendance and applications are the Android client's screens, served by
 * `/api/saya/*`. `Profil Saya` stays in the header avatar menu.
 *
 * All device management sits under Tetapan. An earlier draft also had a separate Terminal
 * group, which meant two routes owning the same records.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    icon: LayoutDashboard,
    items: [
      { labelKey: 'nav.dashboard', to: '/', icon: LayoutDashboard, requiresAny: ['dashboard'] },
    ],
  },
  {
    titleKey: 'nav.group.attendance',
    icon: Clock,
    items: [
      {
        labelKey: 'nav.attendance.monitor',
        to: '/kehadiran/monitor',
        icon: Activity,
        requiresAny: ['attendance.monitor'],
      },
      /*
       * The computed record and the untouched device log, side by side.
       *
       * The log is what settles a dispute over a record, so the two are read together — but
       * they stay separate screens with separate keys, because the log is evidence and is
       * read-only to everybody.
       */
      {
        labelKey: 'nav.attendance.records',
        to: '/kehadiran/rekod',
        icon: ClipboardList,
        tabs: [
          { labelKey: 'nav.tab.records', to: '/kehadiran/rekod', requiresAny: ['attendance.records'] },
          {
            labelKey: 'nav.attendance.rawLog',
            to: '/kehadiran/log-scan',
            requiresAny: ['attendance.rawLog'],
          },
        ],
      },
      /*
       * The two review queues under one row, still as two screens.
       *
       * Exceptions are what the engine could not resolve; justifications are what it resolved
       * and somebody wants to account for. Different jobs, often the same person, and both are
       * "things waiting on me" — which is the question the row answers.
       */
      {
        labelKey: 'nav.attendance.review',
        to: '/kehadiran/pengecualian',
        icon: TriangleAlert,
        tabs: [
          {
            labelKey: 'nav.attendance.exceptions',
            to: '/kehadiran/pengecualian',
            requiresAny: ['attendance.exceptions'],
          },
          {
            labelKey: 'nav.attendance.justifications',
            to: '/kehadiran/justifikasi',
            requiresAny: ['attendance.justifications'],
          },
        ],
      },
    ],
  },
  {
    titleKey: 'nav.group.staff',
    icon: Users,
    items: [
      {
        labelKey: 'nav.staff.directory',
        to: '/staf',
        icon: Users,
        tabs: [
          { labelKey: 'nav.tab.directory', to: '/staf', requiresAny: ['staff.directory'] },
          // The terminal's own user list. It was a second strip inside the page, under this
          // one, with "Directory" in both — two rows of tabs for one screen.
          { labelKey: 'staff.tab.terminal', to: '/staf/terminal', requiresAny: ['staff.mapping'] },
          { labelKey: 'nav.staff.import', to: '/staf/import', requiresAny: ['staff.import'] },
        ],
      },
      // Under Staf rather than Tetapan because the question both answer is "who is this
      // person on the terminal", not "how is this device configured".
      {
        labelKey: 'nav.staff.identity',
        to: '/staf/biometrik',
        icon: ScanFace,
        tabs: [
          { labelKey: 'nav.tab.enrolment', to: '/staf/biometrik', requiresAny: ['staff.biometrics'] },
          { labelKey: 'nav.tab.mapping', to: '/staf/pemetaan', requiresAny: ['staff.mapping'] },
        ],
      },
      {
        labelKey: 'nav.staff.departments',
        to: '/staf/jabatan',
        icon: Building2,
        requiresAny: ['staff.departments', 'staff.locations'],
      },
    ],
  },
  {
    titleKey: 'nav.group.schedule',
    icon: CalendarDays,
    items: [
      {
        labelKey: 'nav.schedule.shifts',
        to: '/jadual/shift',
        icon: Clock,
        requiresAny: ['schedule.workPatterns', 'schedule.shifts'],
      },
      {
        labelKey: 'nav.schedule.roster',
        to: '/jadual/kalendar',
        icon: CalendarDays,
        requiresAny: ['schedule.roster'],
      },
      {
        labelKey: 'nav.schedule.holidays',
        to: '/jadual/cuti-umum',
        icon: CalendarOff,
        requiresAny: ['schedule.holidays'],
      },
    ],
  },
  /**
   * The three request modules, one row each, with settings as that row's last tab.
   *
   * Settings is a tab again, having once been split out into a row of its own. The split was
   * made so that "approve Siti's leave" and "change who approves leave" were not behind one
   * door — but the permission model already keeps those apart, with `approve` against
   * `configure` on the controls themselves, and the cost of the split was five rows in the
   * rail all reading "Tetapan".
   *
   * The settings tab is gated on viewing the module, not on `configure`: an approver has a
   * legitimate reason to see who signs after them. The write controls inside are what
   * `configure` gates.
   *
   * Claims and expenses share a row because they are the same act — money asked back — and
   * were two neighbouring rows nobody could tell apart by name.
   *
   * Leave keeps `/jadual/permohonan` from when it lived under Jadual, so saved links work.
   */
  {
    titleKey: 'nav.group.requests',
    icon: CalendarPlus,
    items: [
      {
        labelKey: 'nav.group.leave',
        to: '/jadual/permohonan',
        icon: CalendarPlus,
        tabs: [
          { labelKey: 'nav.tab.requests', to: '/jadual/permohonan', requiresAny: ['schedule.leave'] },
          {
            labelKey: 'nav.tab.settings',
            to: '/jadual/permohonan/tetapan',
            requiresAny: ['schedule.leave'],
          },
        ],
      },
      {
        labelKey: 'nav.group.overtime',
        to: '/hr/permohonan/lebih-masa',
        icon: Timer,
        tabs: [
          {
            labelKey: 'nav.tab.requests',
            to: '/hr/permohonan/lebih-masa',
            requiresAny: ['hr.overtime'],
          },
          {
            labelKey: 'nav.tab.settings',
            to: '/hr/permohonan/lebih-masa/tetapan',
            requiresAny: ['hr.overtime'],
          },
        ],
      },
      {
        labelKey: 'nav.group.claims',
        to: '/hr/permohonan/tuntutan',
        icon: ReceiptText,
        tabs: [
          {
            labelKey: 'nav.tab.staffClaims',
            to: '/hr/permohonan/tuntutan',
            requiresAny: ['hr.claims'],
          },
          {
            labelKey: 'nav.tab.expenses',
            to: '/hr/permohonan/perbelanjaan',
            requiresAny: ['hr.expenses'],
          },
          {
            labelKey: 'nav.tab.claimSettings',
            to: '/hr/permohonan/tuntutan/tetapan',
            requiresAny: ['hr.claims'],
          },
          {
            labelKey: 'nav.tab.expenseSettings',
            to: '/hr/permohonan/perbelanjaan/tetapan',
            requiresAny: ['hr.expenses'],
          },
        ],
      },
    ],
  },
  {
    titleKey: 'nav.group.recruitment',
    icon: UserPlus,
    flat: true,
    items: [
      {
        labelKey: 'nav.group.recruitment',
        to: '/hr/pengambilan/iklan',
        icon: UserPlus,
        tabs: [
          { labelKey: 'nav.hr.career', to: '/hr/pengambilan/iklan', requiresAny: ['hr.career'] },
          {
            labelKey: 'nav.hr.applicants',
            to: '/hr/pengambilan/pemohon',
            requiresAny: ['hr.applicants'],
          },
          {
            labelKey: 'nav.tab.archive',
            to: '/hr/pengambilan/arkib',
            requiresAny: ['hr.careerArchive'],
          },
          {
            labelKey: 'nav.tab.settings',
            to: '/hr/pengambilan/tetapan',
            requiresAny: ['hr.careerSettings'],
          },
        ],
      },
    ],
  },
  /*
   * Two rows, split by how often they are opened.
   *
   * Appraisal is the cycle somebody works through every period: assign, review, read the
   * result. Setup is what is prepared before a cycle and then left alone.
   */
  {
    titleKey: 'nav.group.kpi',
    icon: Target,
    items: [
      {
        labelKey: 'nav.hr.kpiAppraisal',
        to: '/hr/kpi/penugasan',
        icon: Target,
        tabs: [
          {
            labelKey: 'nav.tab.kpiAssignments',
            to: '/hr/kpi/penugasan',
            requiresAny: ['hr.kpiAssignments'],
          },
          { labelKey: 'nav.tab.kpiReviews', to: '/hr/kpi/semakan', requiresAny: ['hr.kpiReviews'] },
          {
            labelKey: 'nav.tab.kpiResults',
            to: '/hr/kpi/keputusan',
            requiresAny: ['hr.kpiResults'],
          },
        ],
      },
      {
        labelKey: 'nav.hr.kpiSetup',
        to: '/hr/kpi/templat',
        icon: SlidersHorizontal,
        tabs: [
          {
            labelKey: 'nav.tab.kpiTemplates',
            to: '/hr/kpi/templat',
            requiresAny: ['hr.kpiTemplates'],
          },
          { labelKey: 'nav.tab.kpiPeriods', to: '/hr/kpi/tempoh', requiresAny: ['hr.kpiPeriods'] },
          { labelKey: 'nav.tab.settings', to: '/hr/kpi/tetapan', requiresAny: ['hr.kpiSettings'] },
        ],
      },
    ],
  },
  {
    titleKey: 'nav.group.payroll',
    icon: Banknote,
    items: [
      {
        labelKey: 'nav.hr.payrollPeriods',
        to: '/hr/payroll/tempoh',
        icon: Banknote,
        tabs: [
          {
            labelKey: 'nav.tab.payrollPeriods',
            to: '/hr/payroll/tempoh',
            requiresAny: ['hr.payrollPeriods'],
          },
          {
            labelKey: 'nav.tab.settings',
            to: '/hr/payroll/tetapan',
            requiresAny: ['hr.payrollSettings'],
          },
        ],
      },
      {
        labelKey: 'nav.hr.rewards',
        to: '/hr/payroll/elaun',
        icon: Gift,
        tabs: [
          { labelKey: 'nav.hr.allowances', to: '/hr/payroll/elaun', requiresAny: ['hr.allowances'] },
          { labelKey: 'nav.hr.bonuses', to: '/hr/payroll/bonus', requiresAny: ['hr.bonuses'] },
          {
            labelKey: 'nav.hr.commissions',
            to: '/hr/payroll/komisen',
            requiresAny: ['hr.commissions'],
          },
        ],
      },
      {
        labelKey: 'nav.hr.lending',
        to: '/hr/payroll/pinjaman',
        icon: Landmark,
        tabs: [
          { labelKey: 'nav.hr.loans', to: '/hr/payroll/pinjaman', requiresAny: ['hr.loans'] },
          {
            labelKey: 'nav.hr.advances',
            to: '/hr/payroll/pendahuluan',
            requiresAny: ['hr.advances'],
          },
        ],
      },
    ],
  },
  {
    titleKey: 'nav.group.reports',
    icon: FileBarChart,
    flat: true,
    items: [
      {
        labelKey: 'nav.group.reports',
        to: '/laporan/bulanan',
        icon: FileBarChart,
        tabs: [
          {
            labelKey: 'nav.reports.monthly',
            to: '/laporan/bulanan',
            requiresAny: ['reports.monthly'],
          },
          { labelKey: 'nav.reports.payroll', to: '/laporan/payroll', requiresAny: ['reports.payroll'] },
          { labelKey: 'nav.reports.builder', to: '/laporan/penjana', requiresAny: ['reports.builder'] },
        ],
      },
    ],
  },
  {
    titleKey: 'nav.group.settings',
    icon: Settings,
    items: [
      // Pages with in-page tabs list every screen key they contain: a role holding only
      // one of those tabs still has a reason to open the page.
      {
        labelKey: 'nav.settings.general',
        to: '/tetapan/umum',
        icon: Settings,
        requiresAny: [
          'settings.general',
          'settings.translation',
          'settings.backup',
          'settings.maintenance',
        ],
      },
      {
        labelKey: 'nav.settings.devices',
        to: '/tetapan/peranti',
        icon: Router,
        requiresAny: ['settings.devices'],
      },
      {
        labelKey: 'nav.settings.integration',
        to: '/tetapan/integrasi',
        icon: Plug,
        requiresAny: [
          'settings.integration.email',
          'settings.integration.sms',
          'settings.integration.telegram',
          'settings.integration.api',
          'settings.security',
          'settings.integration.holidays',
        ],
      },
      /*
       * Accounts and the roles they are given, as one row.
       *
       * They were two rows, and the work always crosses both: a role is created so that an
       * account can be given it.
       */
      {
        labelKey: 'nav.settings.access',
        to: '/tetapan/pengguna',
        icon: UserCog,
        tabs: [
          {
            labelKey: 'nav.tab.users',
            to: '/tetapan/pengguna',
            requiresAny: ['settings.users.admin', 'settings.users.staff'],
          },
          { labelKey: 'nav.tab.roles', to: '/tetapan/peranan', requiresAny: ['settings.roles'] },
        ],
      },
      {
        labelKey: 'nav.settings.logs',
        to: '/tetapan/log',
        icon: History,
        requiresAny: ['settings.logs.activity', 'settings.logs.audit'],
      },
    ],
  },
];

type Permissions = Record<string, string[]>;

function mayView(permissions: Permissions, keys: string[]): boolean {
  return keys.some((key) => (permissions[key] ?? []).includes('view'));
}

/** The tabs of an entry that the role can open, in order. */
export function visibleTabs(item: NavItem, permissions: Permissions): NavTab[] {
  return (item.tabs ?? []).filter((tab) => mayView(permissions, tab.requiresAny));
}

/**
 * Nav groups the current role can actually open.
 *
 * A group with nothing left in it is dropped entirely, so the sidebar does not
 * carry an empty heading. An entry with tabs survives while any one tab does, and is
 * pointed at the first of those — so a role without the first tab does not land on a 403.
 */
export function visibleGroups(permissions: Permissions): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.flatMap((item): NavItem[] => {
      if (item.tabs === undefined) {
        return item.requiresAny === undefined || mayView(permissions, item.requiresAny)
          ? [item]
          : [];
      }

      const tabs = visibleTabs(item, permissions);
      return tabs.length === 0 ? [] : [{ ...item, to: tabs[0]!.to, tabs }];
    }),
  })).filter((group) => group.items.length > 0);
}

/** Every route an entry answers for: its own, or each of its tabs'. */
export function itemPaths(item: NavItem): string[] {
  return item.tabs === undefined ? [item.to] : item.tabs.map((tab) => tab.to);
}

/**
 * Every nav destination with the entry that owns it, longest first.
 *
 * Derived from the nav data rather than listed, so an entry or tab added there cannot be
 * missing from the resolution below. Sorted by length because the winner is the most
 * specific match, and `find` on a descending list is that.
 */
const NAV_OWNERS: Array<{ path: string; item: NavItem }> = NAV_GROUPS.flatMap((group) =>
  group.items.flatMap((item) => itemPaths(item).map((path) => ({ path, item }))),
)
  .filter((entry) => entry.path !== '/')
  .sort((a, b) => b.path.length - a.path.length);

/**
 * The nav route that owns a path, and its entry.
 *
 * Subtree matching, but only for the **most specific** route that matches. `/staf` is a
 * prefix of `/staf/import` and `/staf/biometrik`, so plain subtree matching had it claim all
 * of them and the rail marked two rows active at once. Resolving the single owner first is
 * what fixes that for any route that nests under another.
 *
 * A path nothing owns returns undefined, which is right for `/profil`: it is reached from
 * the header menu and is deliberately not in the rail.
 */
export function navOwner(pathname: string): { path: string; item: NavItem } | undefined {
  if (pathname === '/') return undefined;
  return NAV_OWNERS.find(
    (entry) => pathname === entry.path || pathname.startsWith(`${entry.path}/`),
  );
}
