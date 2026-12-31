/**
 * Pieces the staff-records screens share.
 */
import { Upload } from 'lucide-react';
import { useCallback, useRef, useState, type ReactNode } from 'react';

import { Button } from '../../components/ui';
import { clockFormat, formatterLocale } from '../../lib/operations-api';
import { fileSize } from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';

export const DEFAULT_FILE_BYTES = 8 * 1024 * 1024;

/**
 * The error text for a failed request. Stable across renders (it changes only with the language),
 * because loaders list it as a dependency: a fresh function each render would refetch for ever.
 */
export function useMessage(): (cause: unknown) => string {
  const { t } = useLabels();
  return useCallback((cause: unknown) => (cause instanceof Error && cause.message.length > 0 ? cause.message : t('app.error.save')), [t]);
}

/** Date and time with the year, in the reader's locale. */
export function formatStamp(iso: string | null): string {
  if (iso === null) return '—';
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '—';
  return when.toLocaleString(formatterLocale(), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: clockFormat() === '12',
  });
}

/** Picks one file; checks the size before anything is sent. */
export function FileField({
  label,
  hint,
  accept,
  maxBytes,
  file,
  onChange,
}: {
  label: ReactNode;
  hint: ReactNode;
  accept: string;
  maxBytes: number;
  file: File | null;
  onChange: (file: File | null) => void;
}): ReactNode {
  const { t } = useLabels();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <p className="mb-1 text-sm font-medium text-slate-700">{label}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="ghost" onClick={() => input.current?.click()}>
          <Upload className="size-4" aria-hidden />
          <T k="staffRec.file.choose" />
        </Button>
        {file !== null && (
          <span className="max-w-64 truncate text-sm text-slate-600">
            {file.name} · {fileSize(file.size)}
          </span>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(event) => {
          const picked = event.target.files?.[0] ?? null;
          event.target.value = '';
          if (picked !== null && picked.size > maxBytes) {
            setError(t('staffRec.file.tooLarge', { size: String(Math.round(maxBytes / 1024 / 1024)) }));
            onChange(null);
            return;
          }
          setError(null);
          onChange(picked);
        }}
      />
      {error === null ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : <p className="mt-1 text-xs text-rose-700">{error}</p>}
    </div>
  );
}
