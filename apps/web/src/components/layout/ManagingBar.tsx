import { useState, type ReactNode } from 'react';

import { adminApi } from '../../lib/admin-api';
import { T, useLabels } from '../../lib/translation';

/** Over every screen of a tenant while an administrator is inside it. */
export function ManagingBar({ name }: { name: string }): ReactNode {
  const { t } = useLabels();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function leave(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await adminApi.leave();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('admin.error.load'));
      setBusy(false);
    }
  }

  return (
    <div className="bg-brand-700 flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 text-sm text-white md:px-6">
      <p role="status" className="min-w-0 break-words">
        <T k="admin.managing" vars={{ name: <strong className="font-semibold">{name}</strong> }} />
        {error !== null && <span role="alert"> {error}</span>}
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() => void leave()}
        className="text-brand-700 ml-auto h-8 rounded-[1px] bg-white px-3.5 text-sm font-semibold whitespace-nowrap hover:bg-slate-100 disabled:opacity-60"
      >
        <T k="admin.leave" />
      </button>
    </div>
  );
}
