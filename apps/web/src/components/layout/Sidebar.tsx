import type { ApprovalQueue, LabelKey } from '@attendance/shared';
import { ChevronDown, ChevronsLeft, ChevronsRight, ScanFace } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router';

import type { DashboardPayload, SessionUser } from '../../lib/api';
import { usePendingApprovals } from '../../lib/approvals-api';
import { cn } from '../../lib/cn';
import { groupByDomain, isSelfServiceOnly } from '@attendance/shared';
import {
  STAFF_NAV_ITEMS,
  itemPaths,
  navOwner,
  staffNavOwner,
  visibleGroups,
  type NavGroup,
  type NavItem,
} from '../../lib/nav';
import { T, useLabels } from '../../lib/translation';

type PendingCounts = Partial<Record<ApprovalQueue, number>>;

/**
 * Light rail rather than a dark one.
 *
 * The application body is white cards on a light grey field, and a dark rail beside it
 * reads as a separate application docked to the side. Sharing the surface makes the whole
 * window one object, and it gives the active entry somewhere to stand out — on a dark rail
 * every row already looks emphasised, so the selected one has to shout.
 *
 * Groups collapse, and only one is open at a time: the one holding the screen you are on.
 * Each heading is the row itself, so the closed rail is ten short rows under three headings,
 * and the open group is the answer to "where am I". Opening another heading to look inside
 * closes the one before; moving to a screen opens its group and closes the rest.
 *
 * It used to remember every group somebody had opened, in `localStorage`. For people who are
 * not technical that grew into a rail with four groups open at once and the current screen
 * somewhere in the middle of forty rows, which is the wall of rows grouping was meant to end.
 *
 * Every chevron here sits on a row that genuinely has children, and no row carries one
 * otherwise: a chevron that opens nothing is a trap.
 */

const BADGE_TONES = {
  neutral: 'bg-slate-100 text-slate-600',
  warning: 'bg-amber-100 text-amber-800',
  live: 'bg-emerald-100 text-emerald-700',
} as const;

/** Where the open set used to be kept. Cleared once, so no stale state outlives the change. */
const RETIRED_STORAGE_KEY = 'sidebar.expanded';

export function Sidebar({
  collapsed,
  onToggle,
  mobileOpen,
  session,
  data,
}: {
  collapsed: boolean;
  onToggle: () => void;
  /** Below `md` the rail is a drawer over the page; this says whether it is out. */
  mobileOpen: boolean;
  session: SessionUser;
  data: DashboardPayload | null;
}): ReactNode {
  const location = useLocation();
  const { t } = useLabels();
  const badges = liveBadges(data);
  /*
    An account whose role grants no screen gets the staff menu: its own attendance, applications,
    payslips and profile, and nothing about anybody else. See `isSelfServiceOnly`.
  */
  const staffMode = isSelfServiceOnly(session.permissions);
  const groups = staffMode ? [] : visibleGroups(session.permissions);

  /*
    A fresh object whenever the path or the shell's data changes, so the waiting counts are
    reloaded after somebody decides a request and moves on, or presses Refresh in the header.
  */
  const refreshKey = useMemo(() => ({}), [location.pathname, data]);
  const pending = usePendingApprovals(session.permissions, refreshKey);

  /**
   * Partitioned into domains from the shared mapping, which the permission matrix reads too.
   *
   * Every group has a domain now, Utama included, so `ungrouped` is normally empty. It is still
   * drawn above the first heading rather than dropped: a group added without a mapping should be
   * visible somewhere, not quietly missing.
   */
  const { ungrouped: standalone, domains } = groupByDomain(groups, (group) => group.titleKey);
  const sections = domains.flatMap((domain) => domain.groups);

  /**
   * The group holding the current route.
   *
   * Identified by its registry key rather than its visible title. The key is stable across
   * languages; the title is not, so keying on the words would close the open group the moment
   * somebody switched language.
   */
  const activeKey = sections.find((group) =>
    group.items.some((item) => isCurrent(item, location.pathname)),
  )?.titleKey;

  const [openKey, setOpenKey] = useState<string | null>(activeKey ?? null);

  /**
   * On every move, the group holding the new screen is the one open, and the rest close.
   *
   * Keyed on the path as well as the group, so a heading somebody opened to look inside closes
   * again once they go anywhere — including to a screen in the group they were already in.
   * Utama and Laporan are flat rows with no group to open, so landing on them closes everything.
   */
  useEffect(() => {
    setOpenKey(activeKey ?? null);
  }, [activeKey, location.pathname]);

  useEffect(() => {
    try {
      window.localStorage.removeItem(RETIRED_STORAGE_KEY);
    } catch {
      // Nothing depends on it any more; failing to clear it changes nothing.
    }
  }, []);

  /** Opening a heading closes whichever was open; pressing the open one closes it. */
  const toggleSection = useCallback((key: string) => {
    setOpenKey((current) => (current === key ? null : key));
  }, []);

  return (
    <nav
      aria-label={t('shell.nav.aria')}
      className={cn(
        'flex h-full flex-col border-r border-slate-200 bg-white transition-[width,translate] duration-200',
        // On a phone the rail took most of the screen and squeezed the page into a strip.
        'max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:shadow-xl',
        !mobileOpen && 'max-md:-translate-x-full',
        collapsed ? 'w-16' : 'w-64',
      )}
    >
      {/*
        Padded to the same rhythm as the content header beside it — `py-3` around a 32px
        child — so the two bottom rules meet as one line across the window without either
        height being hardcoded to match the other.
      */}
      <div className="flex shrink-0 items-center gap-2.5 border-b border-slate-200 px-3 py-3">
        {collapsed ? (
          /*
            Only the toggle when collapsed. There is room for the mark or the toggle, not
            both, and dropping the toggle would leave no way back to the full rail.
          */
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={false}
            aria-label={t('shell.sidebar.open')}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <ChevronsRight className="size-4" aria-hidden />
          </button>
        ) : (
          <>
            <span
              aria-hidden
              className="bg-brand-600 grid size-8 shrink-0 place-items-center rounded-lg text-white shadow-sm"
            >
              <ScanFace className="size-4" />
            </span>
            {/*
              The brand alone. The connection mode used to sit under it on every screen; it is a
              fact about how terminals are reached, so it now reads on Tetapan › Terminal, where
              somebody looking into terminals will see it.
            */}
            <p className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-800">
              <T k="app.brand" />
            </p>
            <button
              type="button"
              onClick={onToggle}
              aria-expanded
              aria-label={t('shell.sidebar.close')}
              className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <ChevronsLeft className="size-4" aria-hidden />
            </button>
          </>
        )}
      </div>

      <div data-nav-scroll className="flex-1 overflow-y-auto px-2 py-1.5">
        {staffMode && (
          <ul className="space-y-0.5">
            {STAFF_NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <TopRow
                  item={item}
                  badge={undefined}
                  collapsed={collapsed}
                  active={staffNavOwner(location.pathname)?.to === item.to}
                />
              </li>
            ))}
          </ul>
        )}

        {/* Dashboard and anything else ungrouped, then a rule. It is not one of the
            sections and should not read as the first item of one. */}
        {standalone.map((group, index) => (
          <ul key={`standalone-${String(index)}`} className="space-y-0.5">
            {group.items.map((item) => (
              <li key={item.to}>
                <TopRow
                  item={item}
                  badge={badgeFor(item, badges, pending)}
                  collapsed={collapsed}
                  active={isCurrent(item, location.pathname)}
                />
              </li>
            ))}
          </ul>
        ))}

        {standalone.length > 0 && sections.length > 0 && (
          <hr className="mx-1 my-2 border-slate-200" />
        )}

        {domains.map((domain, domainIndex) => (
          <div
            key={domain.key}
            /*
              Less top margin when collapsed, because the rule below is doing the separating
              there and the two together would leave a gap wide enough to read as a missing row.
            */
            className={cn(domainIndex > 0 && (collapsed ? 'mt-2' : 'mt-2.5'))}
          >
            {/*
              The heading is omitted entirely when the rail is collapsed.

              There is no room for it on 64px, and a truncated one would be three letters of a
              word. The collapsed rail separates domains with a rule instead, which is what the
              eye uses at that width.

              `slate-500`, not `slate-400`: at 11px this is still text somebody reads to find a
              domain, and `slate-400` on white is around 3:1 — the same reason the group titles
              use 500.
            */}
            {!collapsed && (
              <p className="px-2 pb-0.5 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                <T k={domain.labelKey} />
              </p>
            )}

            {collapsed && domainIndex > 0 && (
              <hr className="mx-1 mb-2 border-slate-200" aria-hidden />
            )}

            <ul className="space-y-0.5">
              {domain.groups.map((group) => {
                // Non-null: every group in a domain was matched on this field.
                const key = group.titleKey!;

                /*
                  A group that is one entry is that entry, drawn at the group's level. A heading
                  that opened onto a single row of the same name would be a click to nowhere.
                */
                const only = group.flat === true ? group.items[0] : undefined;
                if (only !== undefined) {
                  return (
                    <li key={key}>
                      <TopRow
                        item={only}
                        badge={badgeFor(only, badges, pending)}
                        collapsed={collapsed}
                        active={isCurrent(only, location.pathname)}
                      />
                    </li>
                  );
                }

                return (
                  <li key={key}>
                    <Section
                      group={group}
                      titleKey={key}
                      badges={badges}
                      pending={pending}
                      collapsed={collapsed}
                      expanded={openKey === key}
                      onToggle={() => toggleSection(key)}
                      pathname={location.pathname}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>

      {/*
        No footer. It once held the sync cursor, which moved to Tetapan › Terminal, and then only
        the name and role — which the account menu at the top right already shows, with the
        email. On a 1366×768 laptop the browser leaves about 635px for the page, and those 56px
        were the difference between Tetapan opening in view and opening below the fold.
      */}
    </nav>
  );
}

// ---------------------------------------------------------------------------

/** A row that navigates on its own, with no children. */
function TopRow({
  item,
  badge,
  collapsed,
  active,
}: {
  item: NavItem;
  badge: NavItem['badge'];
  collapsed: boolean;
  active: boolean;
}): ReactNode {
  const Icon = item.icon;
  const { t } = useLabels();

  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      title={collapsed ? t(item.labelKey) : undefined}
      className={cn(
        'group relative flex items-center gap-2.5 rounded-lg py-1.5 text-sm max-md:py-2',
        collapsed ? 'justify-center px-0' : 'px-2.5',
        active
          ? 'bg-brand-100 text-brand-700 font-medium'
          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
      )}
    >
      {/* A bar on the leading edge, so the selected row is identifiable without relying
          on the tint alone. */}
      <span
        aria-hidden
        className={cn(
          'bg-brand-600 absolute top-1.5 bottom-1.5 -left-2 w-0.5 rounded-r',
          active ? 'opacity-100' : 'opacity-0',
        )}
      />
      <Icon
        className={cn(
          'size-4 shrink-0',
          active ? 'text-brand-700' : 'text-slate-500 group-hover:text-slate-700',
        )}
        aria-hidden
      />
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">
            <T k={item.labelKey} />
          </span>
          {badge && (
            <span
              className={cn(
                'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                BADGE_TONES[badge.tone],
              )}
            >
              {badge.value}
            </span>
          )}
        </>
      )}
    </NavLink>
  );
}

/**
 * One collapsible section.
 *
 * The heading is a button rather than a link: it has no page of its own, and giving it one
 * would mean guessing which child is the section's front door.
 */
function Section({
  group,
  titleKey,
  badges,
  pending,
  collapsed,
  expanded,
  onToggle,
  pathname,
}: {
  group: NavGroup;
  titleKey: LabelKey;
  badges: Record<string, NavItem['badge']>;
  pending: PendingCounts;
  collapsed: boolean;
  expanded: boolean;
  onToggle: () => void;
  pathname: string;
}): ReactNode {
  const Icon = group.icon;
  const { t } = useLabels();
  const holdsCurrent = group.items.some((item) => isCurrent(item, pathname));

  /**
   * Whether anything inside needs attention.
   *
   * A closed section hides its children's badges, so a warning would vanish the moment
   * somebody tidied the rail. Rolled up as a dot rather than a number: the counts inside
   * are different kinds of thing — a count of exceptions, a ratio of terminals — and adding
   * them together would produce a figure that means nothing.
   */
  const warns = group.items.some((item) => badgeFor(item, badges, pending)?.tone === 'warning');

  /**
   * The one exception to the dot: a group whose rows are all approval queues.
   *
   * There the counts are the same kind of thing — requests waiting for a decision — so their
   * sum means something, and it is the number a supervisor opens the rail to find. Shown while
   * the group is closed; once open, each row carries its own.
   */
  const queueRows = group.items.filter((item) => item.pending !== undefined);
  const waiting =
    queueRows.length === group.items.length
      ? queueRows.reduce((sum, item) => sum + pendingFor(item, pending), 0)
      : 0;

  /**
   * Brings an opened group's rows on screen.
   *
   * The rows are sized so any one group fits open on a 1366×768 laptop, where the browser
   * leaves about 633px for the page. On anything shorter — a bookmarks bar, 110% zoom — a group
   * opened near the bottom, Tetapan above all, would push its rows out of sight, and the click
   * would appear to do nothing until somebody thought to scroll the rail. Scrolled by hand on
   * the rail's own box rather than with `scrollIntoView`, which would also scroll the clipped
   * layout boxes around it.
   */
  const list = useRef<HTMLUListElement | null>(null);
  useEffect(() => {
    if (!expanded) return;
    const rows = list.current;
    const box = rows?.closest<HTMLElement>('[data-nav-scroll]');
    if (!rows || !box) return;
    const hidden = rows.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom;
    if (hidden > 0) box.scrollTop += hidden + 8;
  }, [expanded]);

  if (collapsed) {
    return (
      <CollapsedSection
        group={group}
        titleKey={titleKey}
        badges={badges}
        pending={pending}
        holdsCurrent={holdsCurrent}
        warns={warns}
        pathname={pathname}
      />
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className={cn(
          'group flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm max-md:py-2',
          holdsCurrent ? 'text-brand-700 font-medium' : 'text-slate-700 hover:bg-slate-100',
        )}
      >
        <Icon
          className={cn(
            'size-4 shrink-0',
            holdsCurrent ? 'text-brand-700' : 'text-slate-500 group-hover:text-slate-700',
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1 truncate text-left">
          <T k={titleKey} />
        </span>

        {waiting > 0 && !expanded ? (
          <span
            aria-label={t('shell.sidebar.pending', { count: waiting })}
            title={t('shell.sidebar.pending', { count: waiting })}
            className={cn(
              'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
              BADGE_TONES.warning,
            )}
          >
            {formatCount(waiting)}
          </span>
        ) : (
          warns &&
          !expanded && (
            <span
              aria-label={t('shell.sidebar.attention')}
              className="size-1.5 shrink-0 rounded-full bg-amber-500"
            />
          )
        )}

        <ChevronDown
          className={cn(
            'size-4 shrink-0 text-slate-400 transition-transform',
            expanded && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {expanded && (
        <ul ref={list} className="mt-0.5 mb-0.5 md:space-y-0 max-md:space-y-0.5">
          {group.items.map((item) => {
            const badge = badgeFor(item, badges, pending);
            const active = isCurrent(item, pathname);

            return (
              <li key={item.to} className="relative pl-[2.05rem]">
                {/* The connector. Drawn per row rather than as one border on the list so
                    it stays put whatever a row's height turns out to be. */}
                <span
                  aria-hidden
                  className="absolute top-0 bottom-0 left-[1.1rem] w-px bg-slate-200"
                />
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-1/2 left-[calc(1.1rem-2.5px)] size-1.5 -translate-y-1/2 rounded-full ring-2 ring-white',
                    active ? 'bg-brand-600' : 'bg-slate-300',
                  )}
                />

                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={cn(
                    'flex items-center gap-2 rounded-lg py-1 pr-2 pl-2 text-[13px] max-md:py-1.5',
                    active
                      ? 'bg-brand-100 text-brand-700 font-medium'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">
                    <T k={item.labelKey} />
                  </span>
                  {badge && (
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                        BADGE_TONES[badge.tone],
                      )}
                    >
                      {badge.value}
                    </span>
                  )}
                </NavLink>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

/**
 * A section on the icon rail.
 *
 * Its children cannot expand inline — there is no room for a label — so the icon opens a
 * flyout instead. Without one the collapsed rail would be decorative: you would have to
 * reopen the whole rail to reach anything, which is not a minimised rail, it is a hidden
 * one.
 */
function CollapsedSection({
  group,
  titleKey,
  badges,
  pending,
  holdsCurrent,
  warns,
  pathname,
}: {
  group: NavGroup;
  titleKey: LabelKey;
  badges: Record<string, NavItem['badge']>;
  pending: PendingCounts;
  holdsCurrent: boolean;
  warns: boolean;
  pathname: string;
}): ReactNode {
  const Icon = group.icon;
  const { t } = useLabels();
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);
  const open = place !== null;
  const container = useRef<HTMLDivElement | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);

  /**
   * Opens beside the icon, placed against the viewport rather than the rail.
   *
   * The rail's list is a scroll box, and a scroll box clips anything that leaves it sideways —
   * `overflow-y: auto` forces `overflow-x` to clip as well. Positioned inside it, the flyout was
   * rendered and never seen, which left the icon rail with no way into any group. Fixed
   * positioning takes it out of that box.
   *
   * Lifted when the menu would run off the bottom of the screen, so the last icon on a short
   * laptop still opens a menu that can be read.
   */
  function toggle(): void {
    if (open) {
      setPlace(null);
      return;
    }
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const estimated = 48 + group.items.length * 37;
    const top = Math.max(8, Math.min(rect.top, window.innerHeight - estimated - 8));
    setPlace({ top, left: rect.right + 4 });
  }

  useEffect(() => {
    if (!open) return;

    const close = (): void => setPlace(null);
    function onKey(event: KeyboardEvent): void {
      if (event.key === 'Escape') close();
    }
    function onPointer(event: MouseEvent): void {
      if (container.current && !container.current.contains(event.target as Node)) close();
    }

    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    // A fixed menu does not follow the rail, so anything that moves the icon closes it.
    window.addEventListener('resize', close);
    document.addEventListener('scroll', close, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('resize', close);
      document.removeEventListener('scroll', close, true);
    };
  }, [open]);

  return (
    <div ref={container} className="relative">
      <button
        ref={button}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={t(titleKey)}
        title={t(titleKey)}
        className={cn(
          'relative flex w-full items-center justify-center rounded-lg py-2',
          holdsCurrent ? 'bg-brand-100 text-brand-700' : 'text-slate-500 hover:bg-slate-100',
        )}
      >
        <Icon className="size-4" aria-hidden />
        {warns && (
          <span
            aria-hidden
            className="absolute top-1 right-1.5 size-1.5 rounded-full bg-amber-500"
          />
        )}
      </button>

      {place !== null && (
        <div
          role="menu"
          style={{ top: place.top, left: place.left, maxHeight: `calc(100dvh - ${String(place.top)}px - 8px)` }}
          className="fixed z-50 w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <p className="border-b border-slate-200 px-3 py-2 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            <T k={titleKey} />
          </p>
          <ul className="py-1">
            {group.items.map((item) => {
              const badge = badgeFor(item, badges, pending);
              const active = isCurrent(item, pathname);

              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    role="menuitem"
                    onClick={() => setPlace(null)}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2 text-sm',
                      active
                        ? 'bg-brand-100 text-brand-700 font-medium'
                        : 'text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate">
                      <T k={item.labelKey} />
                    </span>
                    {badge && (
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                          BADGE_TONES[badge.tone],
                        )}
                      >
                        {badge.value}
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * Whether a nav entry owns the current path.
 *
 * Resolved through `navOwner`, which picks the single most specific route, so two rows are
 * never marked at once. An entry with tabs owns every one of its tabs' routes: the row stays
 * lit while somebody moves between them.
 *
 * Compared on the label key because `visibleGroups` hands back copies with the tabs a role
 * cannot open removed, so identity would never match.
 */
function isCurrent(item: NavItem, pathname: string): boolean {
  if (item.to === '/') return pathname === '/';
  return navOwner(pathname)?.item.labelKey === item.labelKey;
}

/**
 * The live badge for an entry.
 *
 * An approval row shows what is waiting in its queues. Anything else is keyed by route, and an
 * entry with tabs answers for several: the count of open exceptions belongs on the row that
 * holds the exceptions tab, wherever that row points.
 *
 * A queue at zero draws nothing. The rail is glanced at, and a column of zeros is noise that
 * hides the one row that has something in it.
 */
function badgeFor(
  item: NavItem,
  badges: Record<string, NavItem['badge']>,
  pending: PendingCounts,
): NavItem['badge'] {
  if (item.pending !== undefined) {
    const waiting = pendingFor(item, pending);
    return waiting > 0 ? { value: formatCount(waiting), tone: 'warning' } : undefined;
  }
  for (const path of itemPaths(item)) {
    const badge = badges[path];
    if (badge !== undefined) return badge;
  }
  return item.badge;
}

/** The waiting count of a row's queues, counting only those the server sent. */
function pendingFor(item: NavItem, pending: PendingCounts): number {
  return (item.pending ?? []).reduce((sum, queue) => sum + (pending[queue] ?? 0), 0);
}

function formatCount(value: number): string {
  return new Intl.NumberFormat('ms-MY').format(value);
}

/** Derives badge values from live data instead of hardcoding them. */
function liveBadges(data: DashboardPayload | null): Record<string, NavItem['badge']> {
  if (!data) return {};

  const badges: Record<string, NavItem['badge']> = {};

  // The count of everything open. The list beside it is only the ten most recent, and using
  // its length made the badge read 10 however many were waiting.
  const openExceptions = data.exceptionsOpen ?? data.exceptions.length;
  if (openExceptions > 0) {
    badges['/kehadiran/pengecualian'] = {
      value: String(openExceptions),
      tone: 'warning',
    };
  }

  if (data.today.staffTotal > 0) {
    badges['/staf'] = {
      value: new Intl.NumberFormat('ms-MY').format(data.today.staffTotal),
      tone: 'neutral',
    };
  }

  const online = data.devices.filter((device) => device.status !== 'offline').length;
  if (data.devices.length > 0) {
    badges['/tetapan/peranti'] = {
      value: `${online}/${data.devices.length}`,
      tone: online === data.devices.length ? 'neutral' : 'warning',
    };
  }

  return badges;
}

