import { readExceptionDetail } from '@attendance/shared';

import { useLabels } from '../lib/translation';

/**
 * A finding's stored detail in the reader's language.
 *
 * The server stores the detail as Malay prose, old rows included, so it is read back into its label
 * here rather than shown as stored (`packages/shared/src/exception-detail.ts`). A detail no pattern
 * knows is shown as it was stored.
 */
export function ExceptionDetail({ detail }: { detail: string }): string {
  const { t } = useLabels();
  const label = readExceptionDetail(detail);
  return label === null ? detail : t(label.key, label.vars);
}
