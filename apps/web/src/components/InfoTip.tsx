import { Info } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '../lib/cn';

const WIDTH = 280;
const MARGIN = 12;

/**
 * Text that appears when something is pointed at, focused or tapped.
 *
 * Drawn in a portal at a fixed position. The page scrolls inside its own box and the cards clip
 * their corners, so a bubble positioned inside either would be cut off at the edge.
 *
 * The text is also the button's accessible name: a screen reader gets the explanation without
 * having to find a bubble that only exists while the pointer is over the icon.
 */
export function HoverTip({
  label,
  text,
  className,
  children,
}: {
  /** What the explanation is about, read before it. */
  label: ReactNode;
  text: ReactNode;
  className?: string;
  children: ReactNode;
}): ReactNode {
  const button = useRef<HTMLButtonElement | null>(null);
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const open = place !== null;
  // Words that carry their own markup are read from inside the button instead.
  const plain =
    typeof label === 'string' && typeof text === 'string' ? `${label}: ${text}` : undefined;

  function show(): void {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(WIDTH, window.innerWidth - MARGIN * 2);
    const left = Math.max(MARGIN, Math.min(rect.left - 8, window.innerWidth - width - MARGIN));
    // Above the icon when it sits in the lower part of the window, below it otherwise.
    setPlace(
      rect.bottom > window.innerHeight * 0.65
        ? { left, bottom: window.innerHeight - rect.top + 6 }
        : { left, top: rect.bottom + 6 },
    );
  }

  useEffect(() => {
    if (!open) return undefined;
    const close = (): void => setPlace(null);
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={plain}
        onMouseEnter={show}
        onMouseLeave={() => setPlace(null)}
        onFocus={show}
        onBlur={() => setPlace(null)}
        onClick={show}
        className={cn('shrink-0 cursor-help', className)}
      >
        {plain === undefined && (
          <span className="sr-only">
            {label}: {text}
          </span>
        )}
        {children}
      </button>
      {place !== null &&
        createPortal(
          <div
            aria-hidden
            style={{ ...place, maxWidth: `min(${String(WIDTH)}px, calc(100vw - ${String(MARGIN * 2)}px))` }}
            className="bg-rail pointer-events-none fixed z-[60] rounded-[1px] px-3 py-2 text-[13px] leading-relaxed text-white shadow-lg"
          >
            {text}
          </div>,
          document.body,
        )}
    </>
  );
}

/** The small "i" beside a heading or a field. Holds what used to be printed under it. */
export function InfoTip({ label, text }: { label: ReactNode; text: ReactNode }): ReactNode {
  return (
    <HoverTip
      label={label}
      text={text}
      className="grid size-6 place-items-center text-slate-500 hover:text-slate-800"
    >
      <Info className="size-4" aria-hidden />
    </HoverTip>
  );
}
