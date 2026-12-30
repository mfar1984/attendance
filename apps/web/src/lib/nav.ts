import {
  Activity,
  Banknote,
  Building2,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Contact,
  DoorOpen,
  FileBarChart,
  FilePen,
  FolderOpen,
  Gift,
  GraduationCap,
  ListChecks,
  History,
  House,
  Landmark,
  Megaphone,
  MessageSquareText,
  MessageSquareWarning,
  Plug,
  ReceiptText,
  Router,
  ScanFace,
  Settings,
  SlidersHorizontal,
  Target,
  Timer,
  TriangleAlert,
  User,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ComponentType } from 'react';

import type { ApprovalQueue, LabelKey, NavGroupTitleKey } from '@attendance/shared';

/** Shape lucide icons satisfy, kept local so nav does not depend on the library type. */
export type NavIcon = ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;

/**
 * One tab of a sidebar entry that holds several screens.
 *
 * Each tab is still its own route and its own permission key. The rail lists the job
 * ("Rekod Kehadiran"); the tabs are the screens that job is done on.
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
   * The approval queues whose waiting count this row shows, summed.
   *
   * Tuntutan names two, because claims and expenses share the row. The server only sends a
   * queue the caller may view, so a row never counts something its own tabs would refuse.
   */
  pending?: readonly ApprovalQueue[];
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
   * The group's identity, and its heading.
   *
   * Doubles as the key the sidebar uses to know which group is open. A key is a stable string;
   * the visible title is not, so keying on the words would close the open group the moment
   * somebody switched language.
   *
   * Typed against the domain map rather than the whole registry, so a group added without a
   * domain is a compile error. Otherwise it would render above every heading — visible, but
   * only to somebody who knew where it was supposed to be.
   */
  titleKey: NavGroupTitleKey;
  /** Stands in for the heading when the sidebar is collapsed to icons. */
  icon: NavIcon;
  /**
   * Rendered as one row that navigates, with no heading to open.
   *
   * For a group that is a single entry: Utama, and Laporan whose screens are tabs of one row.
   * A heading that opened to reveal one row named the same thing would be a click that goes
   * nowhere.
   */
  flat?: boolean;
  items: NavItem[];
}

/**
 * Sidebar structure, in three headings by how often the work is done.
 *
 * ```
 * HARIAN        Utama · Kehadiran · Kelulusan · Jadual Kerja
 * STAF & GAJI   Staf · Gaji · Prestasi · Ambil Pekerja
 * PENGURUSAN    Laporan · Tetapan
 * ```
 *
 * The headings come from `GROUP_DOMAIN` in `@attendance/shared`, which also fixes the order the
 * groups render in, so the permission matrix presents the same groups in the same sequence.
 *
 * Written for somebody who is not technical: rows are named by the question they answer
 * ("Siapa Masuk Hari Ini", "Rekod Bermasalah") rather than by the mechanism behind them
 * ("Monitor Langsung", "Pengecualian"). Screens that are used less often — the raw scan log, bulk
 * import, terminal ID mapping, the archive, commissions, roles, each module's settings — stay
 * reachable as tabs of the row they belong to, not as rows of their own.
 *
 * One row per job, and the screens a job is done on are tabs of that row. Tabs are routes, so
 * nothing moved: every address still opens the screen it always did, and every screen is still
 * gated by its own permission key. `scripts/test-nav-structure.mts` holds the list of addresses
 * and keys that existed before this regrouping and fails if any is lost.
 *
 * There is no self-service group in this structure. An account whose role grants no screen sees
 * `STAFF_NAV_ITEMS` instead (see `isSelfServiceOnly`); an administrator reaches the same screens
 * from the header avatar menu, where `Profil Saya` already was.
 */
export const NAV_GROUPS: NavGroup[] = [
  // ---------------------------------------------------------------- HARIAN
  {
    titleKey: 'nav.dashboard',
    icon: House,
    flat: true,
    items: [{ labelKey: 'nav.dashboard', to: '/', icon: House, requiresAny: ['dashboard'] }],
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
       * What the engine could not resolve on its own: an unmatched face, a missing check-out, a
       * terminal whose clock drifted. Resolving one corrects data, which is why it stays under
       * Kehadiran while the reasons staff give moved to Kelulusan — deciding a reason changes no
       * figure anywhere.
       */
      {
        labelKey: 'nav.attendance.exceptions',
        to: '/kehadiran/pengecualian',
        icon: TriangleAlert,
        requiresAny: ['attendance.exceptions'],
      },
    ],
  },
  /**
   * Everything somebody else is waiting on a decision for, one row per queue, each with its count.
   *
   * Settings stay as each row's last tab. They were split into rows of their own once, so that
   * "approve Siti's leave" and "change who approves leave" were not behind one door — but the
   * permission model already keeps those apart, with `approve` against `configure` on the
   * controls themselves, and the cost of the split was five rows in the rail all reading
   * "Tetapan".
   *
   * The settings tab is gated on viewing the module, not on `configure`: an approver has a
   * legitimate reason to see who signs after them. The write controls inside are what
   * `configure` gates.
   *
   * Claims and expenses share a row because they are the same act — money asked back.
   *
   * Leave keeps `/jadual/permohonan` and the reasons queue keeps `/kehadiran/justifikasi` from
   * where they used to live, so saved links work.
   */
  {
    titleKey: 'nav.group.requests',
    icon: ClipboardCheck,
    items: [
      {
        labelKey: 'nav.group.leave',
        to: '/jadual/permohonan',
        icon: CalendarPlus,
        pending: ['leave'],
        tabs: [
          { labelKey: 'nav.tab.requests', to: '/jadual/permohonan', requiresAny: ['schedule.leave'] },
          // AGENT 2: who is away each day, and delegate approvers.
          { labelKey: 'nav.shiftLeave.tab.calendar', to: '/jadual/permohonan/kalendar', requiresAny: ['schedule.leave'] },
          { labelKey: 'nav.shiftLeave.tab.delegation', to: '/jadual/permohonan/ganti', requiresAny: ['schedule.leave'] },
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
        pending: ['overtime'],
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
        pending: ['claims', 'expenses'],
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
      {
        labelKey: 'nav.attendance.justifications',
        to: '/kehadiran/justifikasi',
        icon: MessageSquareText,
        pending: ['justifications'],
        requiresAny: ['attendance.justifications'],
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
        tabs: [
          { labelKey: 'nav.shiftLeave.tab.shifts', to: '/jadual/shift', requiresAny: ['schedule.workPatterns', 'schedule.shifts'] },
          // AGENT 2: flexible hours and automatic shift detection. The detections list is the roster's.
          { labelKey: 'nav.shiftLeave.tab.rules', to: '/jadual/shift/peraturan', requiresAny: ['schedule.workPatterns', 'schedule.roster'] },
        ],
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
      {
        labelKey: 'nav.schedule.rooms',
        to: '/jadual/bilik',
        icon: DoorOpen,
        tabs: [
          { labelKey: 'nav.tab.roomBookings', to: '/jadual/bilik', requiresAny: ['schedule.roomBookings'] },
          { labelKey: 'nav.tab.rooms', to: '/jadual/bilik/senarai', requiresAny: ['schedule.rooms'] },
        ],
      },
    ],
  },

  // ----------------------------------------------------------- STAF & GAJI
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
          // AGENT 2: one assignment change for many people, previewed and audited per person.
          { labelKey: 'nav.shiftLeave.tab.bulk', to: '/staf/pukal', requiresAny: ['staff.bulkUpdate'] },
          // Read from the directory's own grant: the chart is the same records drawn as a tree.
          { labelKey: 'nav.tab.orgChart', to: '/staf/carta', requiresAny: ['staff.directory'] },
        ],
      },
      {
        labelKey: 'nav.staff.departments',
        to: '/staf/jabatan',
        icon: Building2,
        requiresAny: ['staff.departments', 'staff.locations'],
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
        labelKey: 'nav.staff.checklists',
        to: '/staf/mula-berhenti',
        icon: ListChecks,
        tabs: [
          { labelKey: 'nav.tab.checklists', to: '/staf/mula-berhenti', requiresAny: ['staff.checklists'] },
          {
            labelKey: 'nav.tab.checklistTemplates',
            to: '/staf/mula-berhenti/templat',
            requiresAny: ['staff.checklistTemplates'],
          },
        ],
      },
      /*
       * Complaints. The tab opens for anybody whose role holds the screen, but the list is empty
       * unless the account is also an appointed handler.
       */
      {
        labelKey: 'nav.staff.complaints',
        to: '/staf/aduan',
        icon: MessageSquareWarning,
        tabs: [
          { labelKey: 'nav.tab.complaints', to: '/staf/aduan', requiresAny: ['staff.complaints'] },
          { labelKey: 'nav.tab.settings', to: '/staf/aduan/tetapan', requiresAny: ['staff.complaintSettings'] },
        ],
      },
      /*
       * Agent 4: what the company keeps on each person besides the directory row — documents,
       * expiry dates, insurance, assets lent out — and what it tells everybody. One row, a tab
       * per screen; the same sections for one person sit in the "Rekod" tab of their page.
       */
      {
        labelKey: 'nav.staffRec',
        to: '/staf/rekod',
        icon: FolderOpen,
        tabs: [
          { labelKey: 'nav.staffRec.documents', to: '/staf/rekod', requiresAny: ['staff.documents'] },
          { labelKey: 'nav.staffRec.expiry', to: '/staf/rekod/tarikh-tamat', requiresAny: ['staff.records'] },
          { labelKey: 'nav.staffRec.insurance', to: '/staf/rekod/insurans', requiresAny: ['staff.records'] },
          { labelKey: 'nav.staffRec.assets', to: '/staf/rekod/aset', requiresAny: ['staff.assets'] },
          { labelKey: 'nav.staffRec.announcements', to: '/staf/rekod/pengumuman', requiresAny: ['staff.announcements'] },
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
          // AGENT 3 — gaji berkanun: two tabs of this row, no row of their own.
          {
            labelKey: 'nav.statutory.tax',
            to: '/hr/payroll/berkanun',
            requiresAny: ['hr.statutory'],
          },
          {
            labelKey: 'nav.statutory.files',
            to: '/hr/payroll/fail',
            requiresAny: ['hr.statutoryFiles'],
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
  /*
   * Two rows, split by how often they are opened.
   *
   * Penilaian is the cycle somebody works through every period: assign, review, read the
   * result. Borang & Tempoh is what is prepared before a cycle and then left alone.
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
      {
        labelKey: 'nav.hr.training',
        to: '/hr/latihan',
        icon: GraduationCap,
        tabs: [
          { labelKey: 'nav.tab.trainingSessions', to: '/hr/latihan', requiresAny: ['hr.training'] },
          { labelKey: 'nav.tab.certificates', to: '/hr/latihan/sijil', requiresAny: ['hr.certificates'] },
          { labelKey: 'nav.tab.trainingCourses', to: '/hr/latihan/kursus', requiresAny: ['hr.trainingCourses'] },
          { labelKey: 'nav.tab.trainingReport', to: '/hr/latihan/laporan', requiresAny: ['hr.training'] },
        ],
      },
    ],
  },
  /*
   * The archive and the module's settings sit as tabs of Iklan: the archive opens on closed
   * postings, and the settings are mostly about how postings are published.
   */
  {
    titleKey: 'nav.group.recruitment',
    icon: UserPlus,
    items: [
      {
        labelKey: 'nav.hr.postings',
        to: '/hr/pengambilan/iklan',
        icon: Megaphone,
        tabs: [
          { labelKey: 'nav.hr.career', to: '/hr/pengambilan/iklan', requiresAny: ['hr.career'] },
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
      {
        labelKey: 'nav.hr.applicants',
        to: '/hr/pengambilan/pemohon',
        icon: Contact,
        requiresAny: ['hr.applicants'],
      },
      {
        labelKey: 'nav.hr.offerLetters',
        to: '/hr/pengambilan/surat-tawaran',
        icon: FilePen,
        tabs: [
          {
            labelKey: 'nav.tab.offerLetters',
            to: '/hr/pengambilan/surat-tawaran',
            requiresAny: ['hr.offerLetters'],
          },
          {
            labelKey: 'nav.tab.offerTemplates',
            to: '/hr/pengambilan/surat-tawaran/templat',
            requiresAny: ['hr.offerTemplates'],
          },
        ],
      },
    ],
  },

  // ------------------------------------------------------------ PENGURUSAN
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
  /*
   * All device management sits here. An earlier draft also had a separate Terminal group, which
   * meant two routes owning the same records.
   */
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

/**
 * The staff menu: nine rows, for an account whose role grants no back-office screen.
 *
 * Everything on it is about the person signed in, served by `/api/saya/*` and `/api/profile`,
 * none of which needs a screen permission. No row here can show anybody else's data, which is why
 * these rows carry no `requiresAny`.
 */
export const STAFF_NAV_ITEMS: NavItem[] = [
  { labelKey: 'nav.self.home', to: '/saya', icon: House },
  { labelKey: 'nav.self.attendance', to: '/saya/kehadiran', icon: Clock },
  { labelKey: 'nav.self.requests', to: '/saya/permohonan', icon: ClipboardList },
  { labelKey: 'nav.self.payslips', to: '/saya/slip-gaji', icon: Banknote },
  { labelKey: 'nav.self.records', to: '/saya/rekod', icon: FolderOpen },
  { labelKey: 'nav.self.training', to: '/saya/latihan', icon: GraduationCap },
  { labelKey: 'nav.self.rooms', to: '/saya/bilik', icon: DoorOpen },
  { labelKey: 'nav.self.complaints', to: '/saya/aduan', icon: MessageSquareWarning },
  { labelKey: 'nav.profile', to: '/profil', icon: User },
];

/**
 * The staff row that owns a path, most specific first, so `/saya` does not also light up on
 * `/saya/kehadiran`. The self-assessment screen hangs off Utama.
 */
export function staffNavOwner(pathname: string): NavItem | undefined {
  if (pathname.startsWith('/saya/penilaian')) return STAFF_NAV_ITEMS[0];
  return [...STAFF_NAV_ITEMS]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`));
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
