import {
  APPROVAL_QUEUE_SCREEN,
  APPROVAL_QUEUES,
  type ApprovalQueue,
  type PendingApprovals,
} from '@attendance/shared';
import { useEffect, useState } from 'react';

import { api } from './api';

export const approvalsApi = {
  pending: () => api.get<PendingApprovals>('/api/approvals/pending'),
};

/** Often enough that a decision made elsewhere shows within a minute; rarely enough not to matter. */
const REFRESH_MS = 60_000;

/**
 * The waiting counts the Kelulusan rows show.
 *
 * Refetched on a timer and whenever `refreshKey` changes — the sidebar passes the current path
 * and the shell's last load, so approving a request and moving on, or pressing Refresh in the
 * header, brings the count up to date without waiting for the timer.
 *
 * Not fetched at all for a role that can view none of the queues: there is nothing it could show.
 * A failed load leaves the last counts in place rather than blanking them; the badge is a hint,
 * and the list behind it is the record.
 */
export function usePendingApprovals(
  permissions: Record<string, string[]>,
  refreshKey: unknown,
): Partial<Record<ApprovalQueue, number>> {
  const [counts, setCounts] = useState<Partial<Record<ApprovalQueue, number>>>({});
  const relevant = APPROVAL_QUEUES.some((queue) =>
    (permissions[APPROVAL_QUEUE_SCREEN[queue]] ?? []).includes('view'),
  );

  useEffect(() => {
    if (!relevant) {
      setCounts({});
      return;
    }

    let cancelled = false;
    const load = (): void => {
      approvalsApi
        .pending()
        .then((reply) => {
          if (!cancelled) setCounts(reply.counts);
        })
        .catch(() => {
          // Kept as it was. See above.
        });
    };

    load();
    const timer = window.setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [relevant, refreshKey]);

  return counts;
}
