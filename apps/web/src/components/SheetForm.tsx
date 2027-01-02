import {
  Children,
  cloneElement,
  isValidElement,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';

import { cn } from '../lib/cn';
import { formatDateTime } from '../lib/operations-api';
import type { NotificationTrigger } from '../lib/settings-api';
import { T, useLabels } from '../lib/translation';
import { InfoTip } from './InfoTip';
import { COLUMNS, FIELD, StateText } from './SettingsSheet';

/**
 * The long settings forms, on the settings sheet.
 *
 * The names match `ChannelForm` and `RecordPanel`, which draw the same forms the older way, so a
 * page moves over by changing where it imports from. Everything lands on the sheet's three
 * columns, and an explanation goes behind an "i" rather than under its field.
 */

/** One group: its name on the left, its fields on the right. */
export function SettingsGroup({
  title,
  subtitle,
  action,
  children,
}: {
  title: ReactNode;
  /** What the group is for. Behind the "i". */
  subtitle?: ReactNode;
  /** A short live summary of what the group is currently set to. */
  action?: ReactNode;
  children: ReactNode;
}): ReactNode {
  return (
    <section className="grid gap-x-6 gap-y-3 border-t border-slate-200 px-4 py-5 first:border-t-0 md:px-6 xl:grid-cols-[216px_minmax(0,1fr)]">
      <div>
        <h2 className="text-sm leading-6 font-semibold text-slate-800">
          {title}
          {subtitle !== undefined && (
            <span className="ml-0.5 inline-flex h-6 items-center align-top">
              <InfoTip label={title} text={subtitle} />
            </span>
          )}
        </h2>
        {action !== undefined && <p className="text-[13px] break-words text-slate-500">{action}</p>}
      </div>
      <div className={cn('group/rows min-w-0', COLUMNS)}>{children}</div>
    </section>
  );
}

interface Explained {
  hint?: ReactNode;
  required?: boolean | undefined;
}

function Caption({ label, hint, required }: Explained & { label: ReactNode }): ReactNode {
  return (
    <div className="mb-1 flex min-h-6 items-center gap-0.5 text-[13px] font-medium text-slate-700">
      <span>
        {label}
        {required === true && (
          <span className="text-rose-600" aria-hidden>
            {' *'}
          </span>
        )}
      </span>
      {hint !== undefined && <InfoTip label={label} text={hint} />}
    </div>
  );
}

/**
 * One setting.
 *
 * Holding a `ControlGrid`, it steps aside: each cell already names itself, so the cells join the
 * group's own columns and the explanation goes to the first of them. `heading` keeps the name
 * where the cells would be ambiguous without it.
 */
export function SettingRow({
  label,
  hint,
  note,
  required,
  wide = false,
  heading = false,
  children,
}: Explained & {
  label: ReactNode;
  /** Printed under the control. For why it cannot be used, not for what it does. */
  note?: ReactNode;
  /** The whole width, for a list or a document. */
  wide?: boolean;
  heading?: boolean;
  children: ReactNode;
}): ReactNode {
  if (isValidElement(children) && children.type === ControlGrid) {
    const grid = children as ReactElement<GridProps>;
    if (!heading) return cloneElement(grid, { lead: { hint, required } });
    return (
      <div data-cell className="col-span-full min-w-0">
        <Caption label={label} hint={hint} required={required} />
        <div className={COLUMNS}>{grid}</div>
      </div>
    );
  }
  return (
    <div data-cell className={cn('min-w-0', wide && 'col-span-full')}>
      <Caption label={label} hint={hint} required={required} />
      {children}
      {note !== undefined && <p className="mt-1 text-[13px] text-slate-600">{note}</p>}
    </div>
  );
}

interface GridProps {
  children: ReactNode;
  /** Set by the row around it. */
  lead?: Explained;
}

/** Several controls that belong to one setting. Its cells take the columns around it. */
export function ControlGrid({ children, lead }: GridProps): ReactNode {
  return Children.toArray(children).map((cell, index) =>
    index === 0 && lead !== undefined && isValidElement(cell)
      ? cloneElement(cell as ReactElement<CellProps>, { lead })
      : cell,
  );
}

interface CellProps {
  caption: ReactNode;
  hint?: ReactNode;
  lead?: Explained;
  className?: string;
  children: ReactNode;
}

export function ControlCell({ caption, hint, lead, className, children }: CellProps): ReactNode {
  const both =
    lead?.hint !== undefined && hint !== undefined ? (
      <>
        {lead.hint} {hint}
      </>
    ) : (
      (lead?.hint ?? hint)
    );
  return (
    <div data-cell className={cn('min-w-0', className)}>
      <Caption label={caption} hint={both} required={lead?.required} />
      {children}
    </div>
  );
}

export function TextControl({
  label,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label: string }): ReactNode {
  return <input aria-label={label} className={cn(FIELD, className)} {...rest} />;
}

export function AreaControl({
  label,
  className,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }): ReactNode {
  return (
    <textarea
      aria-label={label}
      className={cn(FIELD, 'h-auto min-h-20 py-2', className)}
      {...rest}
    />
  );
}

/** A number with its unit beside it. Red when it is outside what the server takes. */
export function UnitControl({
  label,
  unit,
  invalid = false,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> & {
  label: string;
  unit: ReactNode;
  invalid?: boolean;
  onChange: (value: string) => void;
}): ReactNode {
  return (
    <div className="flex items-center gap-2">
      <input
        inputMode="numeric"
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ''))}
        className={cn(FIELD, 'max-w-24')}
        {...rest}
      />
      <span className="text-[13px] text-slate-500">{unit}</span>
    </div>
  );
}

export function SelectControl({
  label,
  className,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }): ReactNode {
  return (
    <select aria-label={label} className={cn(FIELD, className)} {...rest}>
      {children}
    </select>
  );
}

/** A value nothing here can change, so it is not drawn as a field. Level with one beside it. */
export function StaticControl({
  value,
  tone = 'neutral',
}: {
  value: ReactNode;
  /** Red for a value somebody has to act on. */
  tone?: 'neutral' | 'danger';
}): ReactNode {
  return (
    <p
      className={cn(
        'flex items-center text-sm group-has-[input,select]/rows:min-h-9',
        tone === 'danger' ? 'font-medium text-rose-700' : 'text-slate-800',
      )}
    >
      <span className="min-w-0 break-words">{value}</span>
    </p>
  );
}

export interface RadioOption {
  value: string;
  label: ReactNode;
  /** The consequence of picking this one. */
  hint?: ReactNode;
}

export function RadioControl({
  name,
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  options: RadioOption[];
  disabled?: boolean;
}): ReactNode {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3"
    >
      {options.map((option) => (
        <div key={option.value} className="flex min-h-9 items-center gap-0.5">
          <label
            className={cn(
              'flex items-center gap-2 text-sm text-slate-800',
              disabled === true ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="size-4 shrink-0"
            />
            {option.label}
          </label>
          {option.hint !== undefined && <InfoTip label={option.label} text={option.hint} />}
        </div>
      ))}
    </div>
  );
}

/** On or off, level with the fields beside it. Its name is the caption over it. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  disabled?: boolean;
}): ReactNode {
  return (
    <div className="flex h-9 items-center">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-5 w-9 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60',
          checked ? 'bg-brand-700' : 'bg-slate-300',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute top-0.5 size-4 rounded-full bg-white transition-[left]',
            checked ? 'left-[1.125rem]' : 'left-0.5',
          )}
        />
      </button>
    </div>
  );
}

/** A sentence that has to be read where it stands. Red when something is wrong. */
export function Note({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'danger';
  children: ReactNode;
}): ReactNode {
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      className={cn(
        'col-span-full border-l-2 pl-2.5 text-[13px]',
        tone === 'danger' ? 'border-rose-600 text-rose-700' : 'border-slate-400 text-slate-700',
      )}
    >
      {children}
    </div>
  );
}

/** Notes about the whole tab, above its groups. */
export function NoteStack({ children }: { children: ReactNode }): ReactNode {
  return (
    <div className="space-y-3 border-t border-slate-200 px-4 py-4 first:border-t-0 empty:hidden md:px-6">
      {children}
    </div>
  );
}

/** A list of things to tick, in the sheet's three columns. */
export function TickGrid({
  options,
  selected,
  onChange,
}: {
  options: ReadonlyArray<{ id: string; label: ReactNode; hint?: ReactNode; suffix?: ReactNode }>;
  selected: string[];
  onChange: (next: string[]) => void;
}): ReactNode {
  return (
    <div className="col-span-full grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
      {options.map(({ id, label, hint, suffix }) => (
        <div key={id} className="flex min-h-9 items-center gap-0.5">
          <label className="flex min-w-0 cursor-pointer items-center gap-2 text-sm text-slate-800">
            <input
              type="checkbox"
              checked={selected.includes(id)}
              onChange={(event) =>
                onChange(
                  event.target.checked
                    ? [...selected, id]
                    : selected.filter((entry) => entry !== id),
                )
              }
              className="size-4 shrink-0 accent-brand-700"
            />
            <span>
              {label}
              {suffix !== undefined && <span className="text-slate-500"> ({suffix})</span>}
            </span>
          </label>
          {hint !== undefined && <InfoTip label={label} text={hint} />}
        </div>
      ))}
    </div>
  );
}

/** Which events send through a channel. One nothing raises yet says so instead of being hidden. */
export function TriggerPicker({
  triggers,
  selected,
  onChange,
}: {
  triggers: NotificationTrigger[];
  selected: string[];
  onChange: (next: string[]) => void;
}): ReactNode {
  return (
    <TickGrid
      selected={selected}
      onChange={onChange}
      options={triggers.map((trigger) => ({
        id: trigger.key,
        label: <T k={trigger.labelKey} />,
        hint: <T k={trigger.detailKey} />,
        ...(trigger.wired ? {} : { suffix: <T k="trigger.notWired" /> }),
      }))}
    />
  );
}

/** How the last test of a channel ended, and when. */
export function TestResult({
  at,
  ok,
  detail,
}: {
  at: string | null;
  ok: boolean | null;
  detail: string | null;
}): ReactNode {
  if (at === null) return <StaticControl value={<T k="channel.test.never" />} />;
  return (
    <div className="text-sm text-slate-800">
      <p className="flex min-h-9 flex-wrap items-center gap-x-2">
        <StateText state={ok === true ? 'ok' : 'bad'}>
          <T k={ok === true ? 'channel.test.ok' : 'channel.test.failed'} />
        </StateText>
        <span className="text-[13px] text-slate-500 tabular-nums">{formatDateTime(at)}</span>
      </p>
      {detail !== null && (
        <p
          className={cn(
            'text-[13px] break-words',
            ok === true ? 'text-slate-600' : 'text-rose-700',
          )}
        >
          {detail}
        </p>
      )}
    </div>
  );
}

/** A stored credential: never shown, kept when left blank, and removable. */
export function SecretControl({
  label,
  value,
  onChange,
  stored,
  storedText,
  onClear,
  clearLabel,
  busy = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  stored: boolean;
  /** Says, in the empty box, that one is held. */
  storedText: string;
  /** Blank means keep, so without this a retired credential would stay stored for good. */
  onClear?: () => void;
  clearLabel?: ReactNode;
  busy?: boolean;
}): ReactNode {
  return (
    <>
      <TextControl
        label={label}
        type="password"
        autoComplete="new-password"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={stored ? storedText : ''}
      />
      {stored && value === '' && onClear !== undefined && (
        <button
          type="button"
          onClick={onClear}
          disabled={busy}
          className="mt-1 text-[13px] text-rose-700 hover:underline disabled:opacity-50"
        >
          {clearLabel}
        </button>
      )}
    </>
  );
}

/** The switch for a whole channel, as the first setting of its first group. */
export function ChannelEnable({
  enabled,
  onChange,
  hint,
  disabled,
}: {
  enabled: boolean;
  onChange: (value: boolean) => void;
  hint?: ReactNode;
  disabled?: boolean;
}): ReactNode {
  const { t } = useLabels();
  return (
    <SettingRow label={<T k="channel.toggle" />} hint={hint}>
      <Switch
        checked={enabled}
        onChange={onChange}
        label={t('channel.toggle')}
        {...(disabled === undefined ? {} : { disabled })}
      />
    </SettingRow>
  );
}

/** Same members, whatever the order. */
export function sameSet(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((entry) => right.includes(entry));
}

/** One thing to tick, in a dialog. What it means is behind the "i". */
export function Tick({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}): ReactNode {
  return (
    <div className="flex min-h-9 items-center gap-0.5">
      <label className="flex items-center gap-2 text-sm text-slate-800">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="size-4 shrink-0"
        />
        {label}
      </label>
      {hint !== undefined && <InfoTip label={label} text={hint} />}
    </div>
  );
}
