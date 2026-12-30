import { TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';

import { T } from '../lib/translation';

/**
 * A pending request whose chain has a rung only the applicant could sign.
 *
 * Nobody may decide their own request, so such a rung would hold the request forever. The server
 * reports which rungs those are; this says so on the row, for somebody who can fix the chain or
 * decide it from Konfigurasi.
 */
export function SelfOnlyWarning({ levels }: { levels: readonly number[] | undefined }): ReactNode {
  if (levels === undefined || levels.length === 0) return null;
  return (
    <span className="mt-1 flex items-start gap-1 text-[11px] leading-snug text-amber-800">
      <TriangleAlert className="mt-px size-3 shrink-0" aria-hidden />
      <span>
        <T k="hr.approval.selfOnly" vars={{ levels: levels.join(', ') }} />
      </span>
    </span>
  );
}
