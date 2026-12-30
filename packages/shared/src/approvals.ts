/**
 * The approval queues the sidebar counts under Kelulusan.
 *
 * Shared because two places name them: the server route that counts what is waiting in each,
 * and the sidebar rows that show those counts. A queue spelled differently on the two sides would
 * be a row whose badge never arrives, and nothing would fail to say so.
 */
export const APPROVAL_QUEUES = ['leave', 'overtime', 'claims', 'expenses', 'justifications'] as const;
export type ApprovalQueue = (typeof APPROVAL_QUEUES)[number];

/**
 * The screen whose `view` decides whether a queue is counted for somebody.
 *
 * The same keys the sidebar hides the rows by, so a count is only ever sent for a row the
 * person can see.
 */
export const APPROVAL_QUEUE_SCREEN: Readonly<Record<ApprovalQueue, string>> = {
  leave: 'schedule.leave',
  overtime: 'hr.overtime',
  claims: 'hr.claims',
  expenses: 'hr.expenses',
  justifications: 'attendance.justifications',
};

/** What `GET /api/approvals/pending` answers: only the queues the caller may view. */
export interface PendingApprovals {
  counts: Partial<Record<ApprovalQueue, number>>;
}
