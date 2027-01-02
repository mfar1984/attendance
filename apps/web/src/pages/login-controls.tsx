import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { useId } from 'react';

import { cn } from '../lib/cn';

/** The sign-in card's own button and field: rounder and taller than the ones inside the system. */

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
        'inline-flex items-center justify-center gap-2 rounded-[1px] px-4 py-2 text-sm font-medium',
        'whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        variant === 'primary' && 'bg-brand-600 hover:bg-brand-500 text-white',
        variant === 'ghost' && 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
        className,
      )}
      {...rest}
    />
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
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={id}
        className={cn(
          'w-full rounded-[1px] border bg-white px-3 py-2 text-sm text-slate-800',
          'placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500',
          error ? 'border-rose-400' : 'border-slate-300',
          // Added to the base rather than replacing it, which is what spreading it would do.
          className,
        )}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy.length > 0 ? describedBy : undefined}
        {...rest}
      />
      {hint !== undefined && (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      )}
      {error !== undefined && (
        <p id={errorId} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}
