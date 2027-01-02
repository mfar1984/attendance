import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from 'lucide-react';
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import type { LabelKey } from '@attendance/shared';

import { cn } from '../lib/cn';
import { formatTime } from '../lib/operations-api';
import { intlLocale, T, useLabels, type LabelVars } from '../lib/translation';
import { InfoTip } from './InfoTip';

/**
 * The sheet every tab of Tetapan › Umum is drawn on.
 *
 * The name of a group on the left, its contents on the right in three columns that line up from
 * the first row to the last. Explanations go behind the "i" beside a label; only something that
 * has gone wrong, or cannot be undone, is printed.
 */

export const FIELD =
  'h-9 w-full rounded-[1px] border border-slate-300 bg-white px-2.5 text-sm text-slate-800 disabled:bg-slate-50 disabled:text-slate-500 aria-invalid:border-rose-500';
export const COLUMNS = 'grid grid-cols-1 gap-x-6 gap-y-4 lg:grid-cols-3';

/** Where the open tab puts its save controls: level with the page title. */
export interface SheetProps {
  actions: HTMLElement | null;
}

/** The page itself: its name, its tabs, and the sheet under them. */
export function SheetPage({
  title,
  heading,
  note,
  help,
  tabsLabel = '',
  tabs = [],
  active = '',
  onTab,
  children,
}: {
  title?: LabelKey;
  /** In place of `title`, for a page about one record. */
  heading?: ReactNode;
  /** A line under the heading that says which record this is. */
  note?: ReactNode;
  help?: string;
  /** The four below are left out by a page with nothing to switch between. */
  tabsLabel?: string;
  tabs?: ReadonlyArray<{ id: string; label: LabelKey; count?: number | undefined }>;
  active?: string;
  onTab?: (id: string) => void;
  /** Given the place beside the title where the open tab draws its buttons. */
  children: (actions: HTMLElement | null) => ReactNode;
}): ReactNode {
  const { t } = useLabels();
  const [actions, setActions] = useState<HTMLElement | null>(null);

  return (
    <div className="sheet-page">
      <div className="flex min-h-10 flex-wrap items-center gap-x-4 gap-y-1">
        <h1 className="flex items-center gap-1 text-xl font-semibold text-slate-800">
          {title !== undefined && <T k={title} />}
          {title !== undefined && help !== undefined && <InfoTip label={t(title)} text={help} />}
          {heading}
        </h1>
        <div ref={setActions} className="ml-auto flex flex-wrap items-center justify-end gap-2" />
      </div>
      {note !== undefined && <p className="text-[13px] break-words text-slate-500">{note}</p>}

      <div
        role={tabs.length > 0 ? 'tablist' : undefined}
        aria-label={tabs.length > 0 ? tabsLabel : undefined}
        className={cn(
          tabs.length > 0 ? 'mt-1 flex gap-6 overflow-x-auto overflow-y-hidden' : 'h-3',
        )}
      >
        {tabs.map(({ id, label, count }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={active === id}
            onClick={() => onTab?.(id)}
            className={cn(
              'shrink-0 border-b-2 py-2.5 text-sm whitespace-nowrap',
              active === id
                ? 'border-brand-700 font-semibold text-slate-800'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            <T k={label} />
            {count !== undefined && (
              <span className="ml-1.5 font-normal text-slate-500 tabular-nums">{count}</span>
            )}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-[1px] border border-slate-200 bg-white">
        {children(actions)}
      </div>
    </div>
  );
}

/** Buttons drawn beside the page title. */
export function SheetActions({
  slot,
  children,
}: {
  slot: HTMLElement | null;
  children: ReactNode;
}): ReactNode {
  return slot === null ? null : createPortal(children, slot);
}

/** What stands over a list: what narrows it, and how to read it again. */
export function Toolbar({
  search,
  onSearch,
  placeholder,
  refreshing,
  onRefresh,
  children,
}: {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  refreshing: boolean;
  onRefresh: () => void;
  children?: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-4 pt-4 pb-3 md:px-6">
      {children}
      <div className="flex w-full items-center gap-1 sm:ml-auto sm:w-80">
        <input
          type="search"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          className={FIELD}
        />
        <IconAction label={t('app.refresh')} disabled={refreshing} onClick={onRefresh}>
          <RefreshCw className={cn('size-4', refreshing && 'animate-spin')} aria-hidden />
        </IconAction>
      </div>
    </div>
  );
}

/** Narrows a list to one state; choosing the same one again shows everything. */
export function StateFilter({
  options,
  active,
  onChange,
}: {
  options: ReadonlyArray<{
    id: string;
    /** Left out where the choices are kinds of thing rather than how something is doing. */
    state?: SheetState;
    label: ReactNode;
    /** Left out where it is only known once chosen. */
    count?: number | undefined;
  }>;
  active: string | undefined;
  onChange: (id: string | undefined) => void;
}): ReactNode {
  const { locale } = useLabels();
  const number = new Intl.NumberFormat(intlLocale(locale));
  return (
    <div className="-ml-2.5 flex flex-wrap gap-1">
      {options.map(({ id, state, label, count }) => (
        <button
          key={id}
          type="button"
          aria-pressed={active === id}
          onClick={() => onChange(active === id ? undefined : id)}
          className={cn(
            'inline-flex h-9 items-center gap-2 rounded-[1px] px-2.5 text-[13px] whitespace-nowrap',
            active === id
              ? 'bg-slate-200/70 font-medium text-slate-900'
              : 'text-slate-600 hover:bg-slate-100',
          )}
        >
          {state !== undefined && <Dot state={state} />}
          <StateWord>{label}</StateWord>
          {count !== undefined && (
            <span className="text-slate-500 tabular-nums">{number.format(count)}</span>
          )}
        </button>
      ))}
    </div>
  );
}

export type SheetState = 'ok' | 'attention' | 'bad' | 'waiting' | 'off';

const DOTS: Record<SheetState, string> = {
  ok: 'bg-emerald-600',
  // Hollow: it still answers. Told from a fault by its shape as well as by the word beside it.
  attention: 'border-2 border-rose-600',
  bad: 'bg-rose-600',
  // Not started, and nobody here has to do anything about it.
  waiting: 'border-2 border-slate-400',
  off: 'bg-slate-400',
};

export function Dot({ state }: { state: SheetState }): ReactNode {
  return (
    <span aria-hidden className={cn('inline-block size-2 shrink-0 rounded-full', DOTS[state])} />
  );
}

/** A dot and its word. Red only where somebody has to do something. */
export function StateText({
  state,
  children,
}: {
  state: SheetState;
  children: ReactNode;
}): ReactNode {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 whitespace-nowrap',
        state === 'bad' && 'font-medium text-rose-700',
        state === 'off' && 'text-slate-500',
      )}
    >
      <Dot state={state} />
      <StateWord>{children}</StateWord>
    </span>
  );
}

/** The stored words are in capitals for the badges other screens still draw them in. */
export function StateWord({ children }: { children: ReactNode }): ReactNode {
  return <span className="inline-block lowercase first-letter:uppercase">{children}</span>;
}

export function Row({
  title,
  vars,
  help,
  refresh,
  action,
  children,
}: {
  title: LabelKey;
  vars?: LabelVars;
  help?: string;
  /** For a group that is measured rather than stored. */
  refresh?: { busy: boolean; run: () => void };
  /** What can be done to the whole group, under its name. */
  action?: ReactNode;
  children: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  return (
    <section className="grid gap-x-6 gap-y-3 border-t border-slate-200 px-4 py-5 first:border-t-0 md:px-6 xl:grid-cols-[216px_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm leading-6 font-semibold text-slate-800">
          <T k={title} {...(vars === undefined ? {} : { vars })} />
          {(help !== undefined || refresh !== undefined) && (
            // Kept on one line, so a long name wraps before its icons rather than between them.
            <span className="ml-0.5 inline-flex h-6 items-center align-top">
              {help !== undefined && <InfoTip label={t(title, vars)} text={help} />}
              {refresh !== undefined && (
                <IconAction label={t('app.refresh')} onClick={refresh.run} disabled={refresh.busy}>
                  <RefreshCw
                    className={cn('size-3.5', refresh.busy && 'animate-spin')}
                    aria-hidden
                  />
                </IconAction>
              )}
            </span>
          )}
        </h2>
        {action !== undefined && <div className="mt-3">{action}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

export function Field({
  id,
  label,
  help,
  span,
  children,
}: {
  /** Omitted for a control that names itself, such as a switch or a picture. */
  id?: string;
  label: LabelKey;
  help?: string;
  /** Columns taken, out of three. */
  span?: 2 | 3;
  children: ReactNode;
}): ReactNode {
  const { t } = useLabels();
  return (
    <div className={cn('min-w-0', span === 2 && 'lg:col-span-2', span === 3 && 'lg:col-span-3')}>
      <div className="mb-1 flex min-h-6 items-center gap-0.5 text-[13px] font-medium text-slate-700">
        {id !== undefined ? (
          <label htmlFor={id}>
            <T k={label} />
          </label>
        ) : (
          <span>
            <T k={label} />
          </span>
        )}
        {help !== undefined && <InfoTip label={t(label)} text={help} />}
      </div>
      {children}
    </div>
  );
}

/** A whole number with its unit beside it. */
export function NumberInput({
  id,
  value,
  onChange,
  unit,
  invalid,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  unit: LabelKey;
  /** What is wrong with it, or null. */
  invalid?: string | null;
  disabled: boolean;
}): ReactNode {
  return (
    <>
      <div className="flex items-center gap-2">
        <input
          id={id}
          inputMode="numeric"
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
          disabled={disabled}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          className={cn(FIELD, 'max-w-20')}
        />
        <span className="text-[13px] text-slate-500">
          <T k={unit} />
        </span>
      </div>
      {invalid && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-[13px] text-rose-700">
          {invalid}
        </p>
      )}
    </>
  );
}

/** One hour of the day, for a job that runs once every night. */
export function HourSelect({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}): ReactNode {
  return (
    <select
      id={id}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      className={cn(FIELD, 'max-w-32')}
    >
      {Array.from({ length: 24 }, (_, index) => (
        <option key={index} value={String(index)}>
          {String(index).padStart(2, '0')}:00
        </option>
      ))}
    </select>
  );
}

export function Fact({
  label,
  help,
  value,
  state,
  detail,
  span,
}: {
  label: LabelKey;
  help?: string | undefined;
  value: ReactNode;
  /** Only for something measured: a dot says whether it is as it should be. */
  state?: 'ok' | 'bad' | undefined;
  /** Printed under the value. For a fault, not for an explanation. */
  detail?: string | undefined;
  span?: 2;
}): ReactNode {
  const { t } = useLabels();
  return (
    <div className={cn('min-w-0', span === 2 && 'lg:col-span-2')}>
      <p className="flex min-h-6 items-center gap-0.5 text-[13px] text-slate-500">
        <T k={label} />
        {help !== undefined && <InfoTip label={t(label)} text={help} />}
      </p>
      <p
        className={cn(
          'flex items-baseline gap-2 text-sm',
          state === 'bad' ? 'font-medium text-rose-700' : 'text-slate-800',
        )}
      >
        {state !== undefined && (
          <span
            aria-hidden
            className={cn(
              'size-2 shrink-0 self-center rounded-full',
              state === 'ok' ? 'bg-emerald-600' : 'bg-rose-600',
            )}
          />
        )}
        <span className="min-w-0 break-words">{value}</span>
      </p>
      {detail !== undefined && (
        <p className="mt-0.5 text-[13px] break-words text-rose-700">{detail}</p>
      )}
    </div>
  );
}

/** A plain table: no box of its own, because the sheet is the box. */
export function SheetTable({
  columns,
  children,
}: {
  columns: Array<{ label: LabelKey; className?: string }>;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[13px] text-slate-800 [&_td]:py-2 [&_td]:pr-4 [&_tbody>tr]:border-t [&_tbody>tr]:border-slate-200 [&_td:last-child]:pr-0">
        <thead>
          <tr className="text-slate-500">
            {columns.map(({ label, className }) => (
              <th
                key={label}
                scope="col"
                className={cn('pr-4 pb-2 font-medium whitespace-nowrap last:pr-0', className)}
              >
                <T k={label} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const ACTION_TONES = {
  primary: 'bg-brand-700 text-white enabled:hover:opacity-90',
  plain: 'border border-slate-300 bg-white text-slate-700 enabled:hover:bg-slate-50',
  danger: 'border border-rose-300 bg-white text-rose-700 enabled:hover:bg-rose-50',
} as const;

export function SheetButton({
  tone = 'plain',
  busy = false,
  disabled,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: keyof typeof ACTION_TONES;
  busy?: boolean;
}): ReactNode {
  return (
    <button
      type="button"
      disabled={busy || disabled === true}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-[1px] px-3.5 text-sm font-medium whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50',
        ACTION_TONES[tone],
        className,
      )}
      {...rest}
    >
      {busy && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

const ICON =
  'grid size-7 shrink-0 place-items-center rounded-[1px] text-slate-500 disabled:cursor-not-allowed disabled:opacity-35';

/** An icon that does something. When it is disabled, its label says why. */
export function IconAction({
  label,
  danger = false,
  disabled,
  expanded,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  /** For one that opens and closes something. */
  expanded?: boolean;
  onClick: () => void;
  children: ReactNode;
}): ReactNode {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-expanded={expanded}
      title={label}
      className={cn(
        ICON,
        danger
          ? 'enabled:hover:bg-rose-50 enabled:hover:text-rose-700'
          : 'enabled:hover:bg-slate-100 enabled:hover:text-slate-900',
      )}
    >
      {children}
    </button>
  );
}

/** The same icon as a link, for a download the browser should handle itself. */
export function IconLink({
  label,
  href,
  children,
}: {
  label: string;
  href: string;
  children: ReactNode;
}): ReactNode {
  return (
    <a
      href={href}
      aria-label={label}
      title={label}
      className={cn(ICON, 'hover:bg-slate-100 hover:text-slate-900')}
    >
      {children}
    </a>
  );
}

/** What just happened, above the rows it happened to. */
export function Outcome({
  error,
  notice,
  flush = false,
}: {
  error?: string | null;
  notice?: string | null;
  /** Inside a row, which already has its padding. */
  flush?: boolean;
}): ReactNode {
  if (!error && !notice) return null;
  return (
    <div className={cn('space-y-1 text-[13px]', flush ? 'mt-3' : 'px-4 py-4 md:px-6')}>
      {error && (
        <p role="alert" className="border-l-2 border-rose-600 pl-2.5 text-rose-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="border-l-2 border-slate-400 pl-2.5 text-slate-700">
          {notice}
        </p>
      )}
    </div>
  );
}

/**
 * Save and discard, drawn beside the page title. Nothing to save, nothing to press: the buttons
 * appear with the first change.
 */
export function SaveBar({
  slot,
  dirty,
  busy,
  invalid = null,
  warning = null,
  incomplete = false,
  onDiscard,
  onSave,
}: {
  slot: HTMLElement | null;
  dirty: boolean;
  busy: boolean;
  /** Why it cannot be saved yet. */
  invalid?: string | null;
  /** What saving will do that somebody has to know before pressing it. */
  warning?: string | null;
  /** Something required is still empty. Not a mistake yet, so it is not said in red. */
  incomplete?: boolean;
  onDiscard: () => void;
  onSave: () => void;
}): ReactNode {
  if (slot === null) return null;
  const note = invalid ?? warning;
  return createPortal(
    dirty ? (
      <>
        {(note !== null || incomplete) && (
          <span
            role="status"
            className={cn('text-[13px]', note !== null ? 'text-rose-700' : 'text-slate-500')}
          >
            {note ?? <T k="settings.state.incomplete" />}
          </span>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onDiscard}
          className="h-9 shrink-0 px-3 text-sm font-medium text-slate-600 hover:text-slate-900 disabled:opacity-50"
        >
          <T k="settings.discard" />
        </button>
        <SheetButton
          tone="primary"
          busy={busy}
          disabled={invalid !== null || incomplete}
          onClick={onSave}
        >
          <T k="settings.save" />
        </SheetButton>
      </>
    ) : (
      <span role="status" className="text-[13px] text-slate-500">
        <T k="settings.state.saved" />
      </span>
    ),
    slot,
  );
}

/** The narrower filters of a long list, on one grid under what narrows it by state. */
export function FilterBar({
  dirty,
  onReset,
  children,
}: {
  dirty: boolean;
  onReset: () => void;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pb-4 md:px-6">
      <div className="grid w-full gap-x-4 gap-y-2 sm:grid-cols-2 lg:w-auto lg:flex-1 lg:grid-flow-col lg:grid-cols-none lg:auto-cols-fr">
        {children}
      </div>
      <button
        type="button"
        onClick={onReset}
        disabled={!dirty}
        className="h-9 shrink-0 text-sm font-medium text-slate-600 enabled:hover:text-slate-900 disabled:opacity-40"
      >
        <T k="panel.reset" />
      </button>
    </div>
  );
}

/** A filter with a fixed list of values. The first choice is the one that narrows nothing. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
}): ReactNode {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={FIELD}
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

export function FilterDate({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}): ReactNode {
  return (
    <label className="flex items-center gap-2 text-[13px] text-slate-500">
      {label}
      <input
        type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(FIELD, 'min-w-0')}
      />
    </label>
  );
}

const PAGE_SIZES = [30, 50, 100, 200];

/** Under a list that is read a page at a time: how much of it this is, and the way to the rest. */
export function Pager({
  shown,
  total,
  page,
  pageSize,
  readAt,
  onPage,
  onPageSize,
}: {
  shown: number;
  total: number;
  page: number;
  pageSize: number;
  readAt?: string | null | undefined;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}): ReactNode {
  const { t, locale } = useLabels();
  const number = new Intl.NumberFormat(intlLocale(locale));
  const last = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500 md:px-6">
      <p className="tabular-nums">
        {t('panel.footer.showing', { shown: number.format(shown), total: number.format(total) })}
        {readAt != null && (
          <>
            {' · '}
            <T k="panel.footer.readAt" /> {formatTime(readAt)}
          </>
        )}
      </p>
      <div className="ml-auto flex items-center gap-x-4">
        <label className="flex items-center gap-2 whitespace-nowrap">
          <T k="panel.footer.perPage" />
          <select
            value={String(pageSize)}
            onChange={(event) => onPageSize(Number(event.target.value))}
            className={cn(FIELD, 'h-8 w-18 text-[13px]')}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={String(size)}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <nav aria-label={t('panel.footer.pages')} className="flex items-center gap-1">
          <IconAction
            label={t('panel.footer.previous')}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </IconAction>
          <span className="tabular-nums">
            {page} / {last}
          </span>
          <IconAction
            label={t('panel.footer.next')}
            disabled={page >= last}
            onClick={() => onPage(page + 1)}
          >
            <ChevronRight className="size-4" aria-hidden />
          </IconAction>
        </nav>
      </div>
    </div>
  );
}

/** What stands where the rows would be. */
export function EmptyList({
  loading,
  children,
}: {
  loading: boolean;
  children: ReactNode;
}): ReactNode {
  return loading ? (
    <div className="flex justify-center border-t border-slate-200 py-10">
      <Loader2 className="size-5 animate-spin text-slate-400" aria-hidden />
    </div>
  ) : (
    <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">{children}</p>
  );
}
