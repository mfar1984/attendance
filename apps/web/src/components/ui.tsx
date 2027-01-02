import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { useId } from 'react';

import { cn } from '../lib/cn';
import { InfoTip } from './InfoTip';
import { FIELD } from './SettingsSheet';

/** What each tone says. The last three name a kind of thing and carry no verdict, so no dot. */
const DOTS = {
  success: 'bg-emerald-600',
  live: 'bg-emerald-600',
  danger: 'bg-rose-600',
  // Hollow: it is there to be looked at, not broken.
  attention: 'border-2 border-rose-600',
  // Somebody's turn, and nothing is wrong yet.
  warning: 'border-2 border-slate-500',
  neutral: null,
  info: null,
  accent: null,
} as const;

/** A state or a kind, in words. Red only where something is wrong. */
export function Badge({
  tone = 'neutral',
  className,
  children,
}: {
  tone?: keyof typeof DOTS;
  className?: string;
  children: ReactNode;
}): ReactNode {
  const dot = DOTS[tone];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 text-[13px] whitespace-nowrap',
        tone === 'danger' && 'font-medium text-rose-700',
        tone === 'neutral' && 'text-slate-500',
        // The caller's capitals were for the pill this was.
        className?.replace(/\buppercase\b/, ''),
      )}
    >
      {dot !== null && (
        <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot)} />
      )}
      <span className="inline-flex items-center gap-1">{children}</span>
    </span>
  );
}

/**
 * A single headline figure.
 *
 * `hint` carries the caveat rather than a tooltip, because a number whose
 * meaning depends on a hover is a number that gets misread in a report.
 */
export function StatTile({
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  /** Nodes rather than strings, so these can carry their label stamps. */
  label: ReactNode;
  value: string;
  hint?: ReactNode;
  tone?: keyof typeof DOTS;
}): ReactNode {
  return (
    <div className="min-w-0 border border-slate-200 bg-white px-4 py-3">
      <p className="text-[13px] text-slate-500">{label}</p>
      <p
        className={cn(
          'mt-1 text-xl font-semibold tabular-nums',
          tone === 'danger' ? 'text-rose-700' : 'text-slate-800',
        )}
      >
        {value}
      </p>
      {hint !== undefined && <p className="text-[13px] text-slate-500">{hint}</p>}
    </div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost';
};

export function Button({ variant = 'primary', className, ...rest }: ButtonProps): ReactNode {
  return (
    <button
      className={cn(
        /*
          `whitespace-nowrap` because a button label is a label, not a paragraph. Without it a
          two-word label breaks across lines as soon as the row it sits in gets tight, and the
          control ends up taller than everything beside it — which reads as broken rather than as
          narrow. If the label is too long for the space, the label is too long.
        */
        'inline-flex h-9 items-center justify-center gap-2 rounded-[1px] px-3.5 text-sm font-medium',
        'whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'primary' && 'bg-brand-700 text-white enabled:hover:opacity-90',
        variant === 'ghost' && 'border border-slate-300 bg-white text-slate-700 enabled:hover:bg-slate-50',
        className,
      )}
      {...rest}
    />
  );
}

/** A field's name, with what used to be printed under the field behind the "i" beside it. */
function Caption({
  id,
  label,
  hint,
}: {
  id: string;
  label: ReactNode;
  hint: ReactNode | undefined;
}): ReactNode {
  return (
    <div className="mb-1 flex min-h-6 items-center gap-0.5 text-[13px] font-medium text-slate-700 has-[label>.sr-only]:sr-only">
      <label htmlFor={id}>{label}</label>
      {hint !== undefined && <InfoTip label={label} text={hint} />}
    </div>
  );
}

/**
 * Labelled input.
 *
 * The label is a real `<label>` bound by id, and errors are announced through
 * `aria-describedby` with `role="alert"`. Placeholder-only labels disappear as
 * soon as typing starts, which is exactly when the field is being filled in.
 */
export function Field({
  label,
  error,
  hint,
  wrapperClassName,
  className,
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & {
  /** A node rather than a string, so a label can carry its translation badge. */
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  /**
   * Classes for the wrapper rather than the input.
   *
   * Needed because grid placement applies to the field as a whole; putting a
   * `col-span` on the input itself has no effect on the layout.
   */
  wrapperClassName?: string;
}): ReactNode {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className={cn('min-w-0', wrapperClassName)}>
      <Caption id={id} label={label} hint={hint} />
      <input
        id={id}
        className={cn(
          FIELD,
          // Added to the base rather than replacing it, which is what spreading it would do.
          className,
        )}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...rest}
      />
      {error !== undefined && (
        <p id={errorId} role="alert" className="mt-1 text-[13px] text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
/**
 * `Field` for prose that needs more than one line.
 *
 * Same label, hint and error wiring, so a form does not have one field announcing its error
 * through `aria-describedby` and the next one beside it announcing nothing.
 */
export function TextArea({
  label,
  error,
  hint,
  wrapperClassName,
  className,
  rows = 3,
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  wrapperClassName?: string;
  /** Classes for the textarea itself — `font-mono` for a template body, for instance. */
  className?: string;
}): ReactNode {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className={cn('min-w-0', wrapperClassName)}>
      <Caption id={id} label={label} hint={hint} />
      <textarea
        id={id}
        rows={rows}
        className={cn(
          FIELD,
          'h-auto resize-y py-2',
          className,
        )}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...rest}
      />
      {error !== undefined && (
        <p id={errorId} role="alert" className="mt-1 text-[13px] text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * `Field` for a fixed set of choices, with a visible label.
 *
 * Distinct from `SelectControl` in `ChannelForm`, which carries only an `aria-label` because it
 * sits in a settings row that already shows the label to its left. A select standing in a form
 * grid needs the label drawn, or the column has a control with no heading.
 *
 * Native `<select>` for the same reason `SelectControl` is: the browser's own popup is the one
 * that already behaves with a keyboard, a screen reader and a touch device.
 */
export function SelectField({
  label,
  hint,
  wrapperClassName,
  children,
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode;
  hint?: ReactNode;
  wrapperClassName?: string;
}): ReactNode {
  const id = useId();

  return (
    <div className={cn('min-w-0', wrapperClassName)}>
      <Caption id={id} label={label} hint={hint} />
      <select
        id={id}
        className={FIELD}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
}

/** One choice to tick. What it does is behind the "i". */
export function CheckCard({
  checked,
  onChange,
  title,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Nodes rather than strings, so both can carry their label stamps. */
  title: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
}): ReactNode {
  return (
    <div className="flex min-h-9 items-center gap-0.5 text-sm text-slate-800">
      <label
        className={cn(
          'flex items-center gap-2',
          disabled === true ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        )}
      >
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className="shrink-0"
        />
        {title}
      </label>
      {hint !== undefined && <InfoTip label={title} text={hint} />}
    </div>
  );
}
