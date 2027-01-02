import { Check, ChevronDown, ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '../lib/cn';
import { formatTime } from '../lib/operations-api';
import { intlLocale, T, useLabels } from '../lib/translation';
import { InfoTip } from './InfoTip';
import { SectionTabs, useClaimedTabs } from './layout/SectionTabs';
import { FIELD } from './SettingsSheet';

/**
 * The record-panel pattern.
 *
 * Every list screen in this application uses the same shell: one card holding a
 * title, tabs, a chip strip, a filter row, a full-bleed table, and a footer stating
 * what is shown out of what. Extracted here rather than copied per page, because a
 * layout repeated by hand across nineteen screens diverges within a release, and the
 * divergence shows up as the application looking half-finished.
 *
 * Padding lives on the cells, not on the table, so the header and footer rules run
 * the full width of the card. That is what makes the card read as one object instead
 * of a table floating inside a box.
 */

/** Where the page's own tabs go: under its title, when the entry has no tabs of its own there. */
const TabSlotContext = createContext<HTMLElement | null>(null);

/**
 * A sheet and its name.
 *
 * The first one on a page is the page: its name stands above the sheet with the tabs under it, the
 * way the settings pages have it. Any further one is a part of the page and is named as such.
 */
export function PanelCard({
  title,
  subtitle,
  children,
}: {
  /** Nodes rather than strings, so a call site can pass `<T>` and carry the label stamp. */
  title: ReactNode;
  /** What the page is for. Behind the "i". */
  subtitle?: ReactNode;
  children: ReactNode;
}): ReactNode {
  const first = useClaimedTabs();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const tip = subtitle !== undefined && <InfoTip label={title} text={subtitle} />;

  return (
    <div className={cn(!first && 'mt-6 first:mt-0')}>
      {first ? (
        <>
          <h1 className="flex min-h-10 items-center gap-1 text-xl font-semibold text-slate-800">
            {title}
            {tip}
          </h1>
          <SectionTabs fallback={<div ref={setSlot} className="empty:h-3" />} />
        </>
      ) : (
        <h2 className="mb-1 flex min-h-8 items-center gap-0.5 text-base font-semibold text-slate-800">
          {title}
          {tip}
        </h2>
      )}
      <section className="overflow-hidden rounded-[1px] border border-slate-200 bg-white">
        <TabSlotContext.Provider value={slot}>{children}</TabSlotContext.Provider>
      </section>
    </div>
  );
}

export interface PanelTab {
  id: string;
  /**
   * A node rather than a string, so a label can carry its translation stamp.
   *
   * `aria-label` on the button still needs plain text, which is what `labelText` is for.
   */
  label: ReactNode;
  /** Plain text for the accessible name, where `label` is not a bare string. */
  labelText?: string;
  /** Shown beside the label. */
  count?: number;
}

/**
 * Switches what the sheet shows.
 *
 * Under the page title where that place is free, and along the top of the sheet where the menu
 * entry's own tabs already stand there.
 */
export function PanelTabs({
  tabs,
  active,
  onChange,
  label,
}: {
  tabs: PanelTab[];
  active: string;
  onChange: (id: string) => void;
  label: string;
}): ReactNode {
  const slot = useContext(TabSlotContext);
  const strip = (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'flex gap-6 overflow-x-auto overflow-y-hidden',
        slot === null && 'border-b border-slate-200 px-4 md:px-6 [&+*]:border-t-0',
      )}
    >
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-label={tab.labelText}
            onClick={() => onChange(tab.id)}
            className={cn(
              'shrink-0 border-b-2 py-2.5 text-sm whitespace-nowrap',
              selected
                ? 'border-brand-700 font-semibold text-slate-800'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="ml-1.5 font-normal text-slate-500 tabular-nums">{tab.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
  return slot === null ? strip : createPortal(strip, slot);
}

/**
 * Sub-header for the selected tab.
 *
 * Carries the primary action, because what "add" means differs per tab: a new
 * administrator and a new app client are not the same act, and one button at the top
 * of the card would have to guess which.
 */
export function PanelSection({
  title,
  subtitle,
  action,
}: {
  /** A node rather than a string, so a heading can carry its translation stamp. */
  title: ReactNode;
  /** Behind the "i". */
  subtitle?: ReactNode;
  action?: ReactNode;
}): ReactNode {
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-2.5 first:border-t-0 md:px-6">
      <h2 className="flex min-w-0 items-center gap-0.5 text-sm font-semibold text-slate-800">
        <span>{title}</span>
        {subtitle !== undefined && <InfoTip label={title} text={subtitle} />}
      </h2>
      {action}
    </div>
  );
}

export interface Chip {
  id: string;
  /** A node, so the chip can carry its label stamp. */
  label: ReactNode;
  count: number;
  /** Tailwind background for the leading dot. */
  dot: string;
}

/**
 * Toggle chips above the table.
 *
 * Counts must be computed ignoring this filter, so selecting one does not zero the
 * others and make the remaining rows look like they vanished. A chip at zero is shown
 * but not clickable: the zero is information, a button that leads nowhere is a trap.
 */
export function ChipBar({
  chips,
  active,
  onChange,
}: {
  chips: Chip[];
  active: string | undefined;
  onChange: (id: string | undefined) => void;
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-1 px-1.5 pt-1 md:px-3.5">
      {chips.map((chip) => {
        const selected = chip.id === active;
        return (
          <button
            key={chip.id}
            type="button"
            aria-pressed={selected}
            disabled={chip.count === 0 && !selected}
            onClick={() => onChange(selected ? undefined : chip.id)}
            className={cn(
              'inline-flex h-8 items-center gap-2 rounded-[1px] px-2.5 text-[13px] whitespace-nowrap disabled:cursor-default',
              selected
                ? 'bg-slate-200/70 font-medium text-slate-900'
                : 'text-slate-600 enabled:hover:bg-slate-100',
            )}
          >
            <span className={cn('size-2 shrink-0 rounded-full', chip.dot)} aria-hidden />
            <span>{chip.label}</span>
            <span className="text-slate-500 tabular-nums">{chip.count}</span>
          </button>
        );
      })}
    </div>
  );
}

export function FilterRow({
  search,
  onSearch,
  placeholder,
  dirty,
  onReset,
  exportUrl,
  children,
}: {
  /**
   * Omitted where the list has no text search.
   *
   * A search box that accepts typing and filters nothing is worse than no box: it
   * teaches the operator the list is broken rather than that it filters differently.
   */
  search?: string;
  onSearch?: (value: string) => void;
  placeholder?: string;
  dirty: boolean;
  onReset: () => void;
  /** Omitted where the list has no export. */
  exportUrl?: string;
  children?: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  const searchable = search !== undefined && onSearch !== undefined;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-6 sm:[&>select]:w-auto!">
      {searchable ? (
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder ?? t('panel.search')}
          className={cn(FIELD, 'min-w-56 flex-1')}
        />
      ) : null}

      {children}

      {/* Disabled when nothing is filtered, so it does not invite a click that
          would change nothing. */}
      <button
        type="button"
        onClick={onReset}
        disabled={!dirty}
        className="h-9 px-1 text-sm font-medium text-slate-600 enabled:hover:text-slate-900 disabled:opacity-40"
      >
        <T k="panel.reset" />
      </button>

      {exportUrl !== undefined && (
        <a
          href={exportUrl}
          className="inline-flex h-9 items-center rounded-[1px] border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <T k="panel.export" />
        </a>
      )}
    </div>
  );
}

/** Select whose options carry their own row counts, so it only offers real values. */
export function FacetSelect({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  className?: string;
}): ReactNode {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={label}
      className={cn(FIELD, 'w-auto! min-w-36 max-w-64 max-sm:w-full! max-sm:max-w-none', className)}
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

export function DateBox({
  label,
  value,
  onChange,
  type = 'date',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** `month` for a list read one month at a time, such as one person's attendance. */
  type?: 'date' | 'month';
}): ReactNode {
  return (
    <label className="flex items-center gap-2 text-[13px] whitespace-nowrap text-slate-500 max-sm:w-full">
      {label}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(FIELD, 'w-40! max-sm:flex-1')}
      />
    </label>
  );
}

export interface PanelColumn {
  /**
   * A node, so a column heading can carry its label stamp.
   *
   * Column headings are read, not just decoration — they are what tells somebody which
   * value a cell holds — so they are translatable like any other label.
   */
  header: ReactNode;
  /** Tailwind width utility, or empty for the column that should flex. */
  width?: string;
  align?: 'left' | 'right';
}

/**
 * Table shell.
 *
 * Renders a real `<table>` with scoped headers so the relationship between a cell
 * and its column survives a screen reader, which a grid of divs does not. The trailing
 * column is reserved for the row expander.
 */
export function RecordTable({
  columns,
  loading,
  empty,
  rowCount,
  children,
}: {
  columns: PanelColumn[];
  loading: boolean;
  empty: ReactNode;
  rowCount: number;
  children: ReactNode;
}): ReactNode {
  const { t } = useLabels();

  if (loading && rowCount === 0) {
    return (
      <div className="flex min-h-48 items-center justify-center border-t border-slate-200">
        <Loader2 className="size-5 animate-spin text-slate-500" aria-label={t('app.loading')} />
      </div>
    );
  }

  if (rowCount === 0) {
    return (
      <div className="border-t border-slate-200 px-4 py-10 text-sm text-slate-500 md:px-6">
        {empty}
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="record-table w-full text-[13px] text-slate-800">
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-500">
            {columns.map((column, index) => (
              <th
                /*
                  Index rather than the heading text: the heading is a node now, so it is not
                  a usable key. Column lists are static per screen, so the index is stable.
                */
                key={index}
                scope="col"
                className={cn(
                  'px-2 py-2 font-medium whitespace-nowrap',
                  column.align === 'right' && 'text-right',
                  column.width,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

/** For the one table that cannot be a `RecordTable`: the work calendar, a day per column. */
export function TableFrame({ children }: { children: ReactNode }): ReactNode {
  return <div className="border-t border-slate-200">{children}</div>;
}

export function ExpandButton({
  expanded,
  onClick,
  label,
}: {
  expanded: boolean;
  onClick: () => void;
  label: string;
}): ReactNode {
  const { t } = useLabels();

  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={expanded}
      aria-label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', { label })}
      className="grid size-7 place-items-center rounded-[1px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
    >
      <ChevronDown
        className={cn('size-4', expanded && 'rotate-180')}
        aria-hidden
      />
    </button>
  );
}

/**
 * A row action rendered as an icon.
 *
 * One colour for all of them, and red under the pointer for one that removes. The label is both
 * the tooltip and the accessible name, so an icon-only control is never nameless.
 */
export function RowAction({
  icon,
  label,
  tone = 'neutral',
  onClick,
  disabled,
}: {
  icon: ReactNode;
  label: string;
  tone?: 'neutral' | 'view' | 'edit' | 'warn' | 'danger' | 'success';
  onClick: () => void;
  disabled?: boolean;
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        'group/action relative grid size-7 shrink-0 place-items-center rounded-[1px] text-slate-500 disabled:cursor-not-allowed disabled:opacity-35',
        tone === 'danger'
          ? 'enabled:hover:bg-rose-50 enabled:hover:text-rose-700'
          : 'enabled:hover:bg-slate-100 enabled:hover:text-slate-900',
      )}
    >
      {icon}
      {/*
        The name, shown the moment the pointer or the keyboard reaches the button. It was the
        browser's own `title`, which waits about a second and never appears for a keyboard — so
        a column of three icons had to be guessed at. Anchored to the right edge because the
        actions column is the last one and a centred label would be cut by the table's edge.
      */}
      <span
        aria-hidden
        className="pointer-events-none absolute right-0 bottom-full z-20 mb-1 hidden rounded-[1px] bg-rail px-2 py-1 text-xs font-medium whitespace-nowrap text-white shadow-lg group-hover/action:block group-focus-visible/action:block"
      >
        {label}
      </span>
    </button>
  );
}

/** Groups row actions so the column keeps a stable width as rows differ. */
export function RowActions({ children }: { children: ReactNode }): ReactNode {
  return <div className="flex items-center justify-end">{children}</div>;
}

/**
 * A yes/no cell, as a mark rather than a word.
 *
 * Columns of `ya` / `tidak` / `dibenarkan` read as a dump of field values: every cell is the
 * same weight, so finding the one row that differs means reading all of them. A tick against a
 * dash is found by looking, which is what a column of eight booleans is actually for.
 *
 * `label` is required and carries the column's meaning for this row — the mark is an image, so
 * without it a screen reader reaches a cell that announces nothing. Same rule as `RowAction`:
 * nothing icon-only is nameless.
 *
 * Deliberately not tone-configurable: a column where false is sometimes red and sometimes grey
 * invites the reader to work out which kind of false this one is.
 */
export function BoolMark({ value, label }: { value: boolean; label: string }): ReactNode {
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={value ? 'text-slate-800' : 'text-slate-500'}
    >
      {value ? <Check className="inline size-4" aria-hidden /> : '—'}
    </span>
  );
}

/**
 * The identifying code at the head of a row, with the record's own colour beside it.
 *
 * `colour` is validated as a hex literal before it reaches the style attribute: it is stored as
 * free text up to sixteen characters, so anything could be in there.
 */
export function CodePill({ code, colour }: { code: string; colour?: string | null }): ReactNode {
  const hex =
    colour !== null && colour !== undefined && /^#[0-9a-f]{3,8}$/i.test(colour.trim())
      ? colour.trim()
      : null;

  return (
    <span className="inline-flex items-center gap-2 font-medium whitespace-nowrap text-slate-800">
      {hex !== null && (
        <span aria-hidden className="size-2.5 shrink-0" style={{ backgroundColor: hex }} />
      )}
      {code}
    </span>
  );
}

/**
 * Footer.
 *
 * States what is shown out of what, and when it was read. These are live tables, and
 * a page open for twenty minutes looks identical to a fresh one without a timestamp.
 */
export function PanelFooter({
  shown,
  total,
  page,
  pageSize,
  pageSizes = [30, 50, 100, 200],
  generatedAt,
  loading,
  onPage,
  onPageSize,
  onRefresh,
}: {
  shown: number;
  total: number;
  page: number;
  pageSize: number;
  pageSizes?: number[];
  generatedAt?: string | null;
  loading: boolean;
  onPage: (page: number) => void;
  onPageSize: (pageSize: number) => void;
  onRefresh: () => void;
}): ReactNode {
  const { t, locale } = useLabels();
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  const number = new Intl.NumberFormat(intlLocale(locale));

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-slate-200 px-4 py-2.5 text-[13px] text-slate-500 md:px-6">
      <p>
        {t('panel.footer.showing', {
          shown: number.format(shown),
          total: number.format(total),
        })}
        {generatedAt !== null && generatedAt !== undefined && (
          <>
            {' · '}
            <T k="panel.footer.readAt" /> <time dateTime={generatedAt}>{formatTime(generatedAt)}</time>
          </>
        )}
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 whitespace-nowrap">
          <T k="panel.footer.perPage" />
          <select
            value={String(pageSize)}
            onChange={(event) => onPageSize(Number(event.target.value))}
            className={cn(FIELD, 'w-auto!')}
          >
            {pageSizes.map((size) => (
              <option key={size} value={String(size)}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <nav aria-label={t('panel.footer.pages')} className="flex items-center gap-1">
          <FooterIcon
            label={t('panel.footer.previous')}
            disabled={page <= 1}
            onClick={() => onPage(Math.max(1, page - 1))}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </FooterIcon>
          <span className="tabular-nums">
            {page} / {lastPage}
          </span>
          <FooterIcon
            label={t('panel.footer.next')}
            disabled={page >= lastPage}
            onClick={() => onPage(Math.min(lastPage, page + 1))}
          >
            <ChevronRight className="size-4" aria-hidden />
          </FooterIcon>
        </nav>

        <FooterIcon label={t('app.refresh')} disabled={loading} onClick={onRefresh}>
          <RefreshCw className={cn('size-4', loading && 'animate-spin')} aria-hidden />
        </FooterIcon>
      </div>
    </div>
  );
}

function FooterIcon({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}): ReactNode {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-7 place-items-center rounded-[1px] text-slate-500 enabled:hover:bg-slate-100 enabled:hover:text-slate-900 disabled:opacity-35"
    >
      {children}
    </button>
  );
}

/**
 * Padded region for a tab whose content is a form rather than a table.
 *
 * Tables are full-bleed because their cells carry the padding. Forms are not, so the
 * padding lives here instead of being repeated on every field group.
 */
export function PanelBody({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactNode {
  return <div className={cn('panel-body border-t border-slate-200 px-4 py-4 first:border-t-0 empty:hidden md:px-6', className)}>{children}</div>;
}

/** Two-column field grid, collapsing to one on narrow viewports. */
export function FormGrid({ children }: { children: ReactNode }): ReactNode {
  return <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</div>;
}

/** A run of `SettingsGroup`, each its own row of the sheet. */
export function SettingsStack({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): ReactNode {
  return <div className={cn('settings-stack border-t border-slate-200 first:border-t-0', className)}>{children}</div>;
}

/** One group of settings: its name on the left, what it holds on the right. */
export function SettingsGroup({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  /** Nodes rather than strings, so these can carry their label stamps. */
  title: ReactNode;
  /** Behind the "i". */
  subtitle?: ReactNode;
  /** A short live summary of what the group is currently set to. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <section
      className={cn(
        'grid gap-x-6 gap-y-3 border-t border-slate-200 px-4 py-5 first:border-t-0 md:px-6 xl:grid-cols-[216px_minmax(0,1fr)]',
        className,
      )}
    >
      <div>
        <h3 className="text-sm leading-6 font-semibold text-slate-800">
          {title}
          {subtitle !== undefined && (
            <span className="ml-0.5 inline-flex h-6 items-center align-top">
              <InfoTip label={title} text={subtitle} />
            </span>
          )}
        </h3>
        {action !== undefined && <div className="text-[13px] text-slate-500">{action}</div>}
      </div>
      {/* Settings take the sheet's three columns; anything else takes the whole width. */}
      <div className="group/rows min-w-0 grid-cols-1 gap-x-6 gap-y-4 has-[>[data-cell]]:grid lg:grid-cols-3 [&>:not([data-cell])]:col-span-full">
        {children}
      </div>
    </section>
  );
}

const NOTE_TONES = {
  info: 'border-slate-300 text-slate-600',
  warn: 'border-slate-500 text-slate-800',
  danger: 'border-rose-600 text-rose-700',
  success: 'border-emerald-600 text-slate-800',
} as const;

/**
 * Something the page has to say: a fault, a result, a consequence.
 *
 * Not for explaining what a control does; that goes behind an "i". A `div`, not a `p`: a note may
 * hold a list, and a list inside a paragraph is invalid HTML that React reports on every render.
 */
export function PanelNote({
  tone = 'info',
  children,
  className,
}: {
  tone?: keyof typeof NOTE_TONES;
  children: ReactNode;
  className?: string;
}): ReactNode {
  return (
    <div className={cn('border-l-2 pl-2.5 text-[13px]', NOTE_TONES[tone], className)}>
      {children}
    </div>
  );
}

/**
 * Action strip closing a form panel.
 *
 * The hint sits beside the button rather than under it, so what the save will and will
 * not do is read at the moment of deciding to press it.
 *
 * ## The button is on the right
 *
 * It used to render first and land on the left, with the hint filling the space to its right. That
 * put the save button of every form tab — Integrasi, Konfigurasi Umum, Keselamatan, Notifikasi — on
 * the opposite side from the save button of every dialog, because `DialogFooter` is `justify-end`.
 * Two strips that close a form in the same application cannot disagree about where its commit
 * control lives; the eye goes to one corner and finds it half the time.
 *
 * The hint takes the free space so the button stays hard against the right edge however long the
 * sentence is.
 */
export function PanelActions({
  children,
  hint,
  about,
}: {
  children: ReactNode;
  /** Where things stand: unsaved changes, or why the button is off. Always in view. */
  hint?: ReactNode;
  /** What pressing it does. Behind the "i". */
  about?: ReactNode;
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 px-4 py-3 md:px-6">
      {hint !== undefined && <p className="min-w-0 flex-1 text-[13px] text-slate-500">{hint}</p>}
      {about !== undefined && <InfoTip label="" text={about} />}
      {children}
    </div>
  );
}

/** Read-only key and value rows, for values fixed outside the application. */
export function KeyValueList({ children }: { children: ReactNode }): ReactNode {
  return <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-3">{children}</dl>;
}

/** One read-only value under its label. The value is never cut: it is the reason the row exists. */
export function KeyValue({ label, value }: { label: ReactNode; value: ReactNode }): ReactNode {
  return <Detail label={label} value={value} />;
}

/** Label and value pair for the detail shown when a row is expanded. */
export function Detail({ label, value }: { label: ReactNode; value: ReactNode }): ReactNode {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] leading-6 text-slate-500">{label}</dt>
      <dd className="text-sm [overflow-wrap:anywhere] text-slate-800">{value}</dd>
    </div>
  );
}

/** Grid the expanded row places its details in. */
export function DetailGrid({ children }: { children: ReactNode }): ReactNode {
  return <dl className="grid gap-x-6 gap-y-3 py-2 sm:grid-cols-2 lg:grid-cols-3">{children}</dl>;
}
