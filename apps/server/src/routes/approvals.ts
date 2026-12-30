import {
  APPROVAL_QUEUES,
  APPROVAL_QUEUE_SCREEN,
  type ApprovalQueue,
  type PendingApprovals,
} from '@attendance/shared';
import type { FastifyInstance } from 'fastify';

import { requireAuth } from '../auth/plugin.js';
import { can, type AuthenticatedUser } from '../auth/service.js';
import { db } from '../db.js';
import { unauthorized } from '../http.js';

/**
 * How many requests are waiting for a decision, per approval queue, for the sidebar.
 *
 * The Kelulusan group in the rail holds four queues — leave, overtime, claims and the reasons
 * staff give for being late or absent — and each row carries the number waiting in it.
 *
 * ## Filtered by permission, per queue
 *
 * A queue the caller may not view is left out of the reply, not answered with zero. A count
 * beside a row that leads to a 403 teaches people to ignore the count, and a zero would be a
 * claim about a queue this person was never shown. Same rule as `routes/alerts.ts`.
 *
 * ## The same number the list's own chip shows
 *
 * `status = 'pending'` across the organisation, because that is what each list counts under its
 * Menunggu chip — none of them narrow to the caller's department or approval level. A badge that
 * read 3 over a list whose chip read 7 would be two answers to one question. If the lists are
 * ever narrowed to "waiting on me", this has to narrow with them.
 *
 * Expenses are their own queue here although they share the Tuntutan row: that row's badge is
 * the sum of what the caller can see of the two.
 */

/** The one call each queue needs. Narrow, so a test can stand in for the database. */
interface PendingCounter {
  count(args: { where: { status: 'pending' } }): Promise<number>;
}

export interface PendingSources {
  leaveRequest: PendingCounter;
  overtimeRequest: PendingCounter;
  claimRequest: PendingCounter;
  expenseRequest: PendingCounter;
  attendanceJustification: PendingCounter;
}

const SOURCE: Record<ApprovalQueue, keyof PendingSources> = {
  leave: 'leaveRequest',
  overtime: 'overtimeRequest',
  claims: 'claimRequest',
  expenses: 'expenseRequest',
  justifications: 'attendanceJustification',
};

export async function pendingApprovals(
  user: Pick<AuthenticatedUser, 'permissions'>,
  sources: PendingSources,
): Promise<Partial<Record<ApprovalQueue, number>>> {
  const visible = APPROVAL_QUEUES.filter((queue) => can(user, APPROVAL_QUEUE_SCREEN[queue], 'view'));

  const counts = await Promise.all(
    visible.map((queue) => sources[SOURCE[queue]].count({ where: { status: 'pending' } })),
  );

  return Object.fromEntries(visible.map((queue, index) => [queue, counts[index]!]));
}

export async function approvalRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/approvals/pending', { preHandler: requireAuth }, async (request) => {
    if (!request.user) throw unauthorized();
    // The Prisma delegates satisfy the narrow shape; the cast only drops their generics.
    const counts = await pendingApprovals(request.user, db() as unknown as PendingSources);
    const reply: PendingApprovals = { counts };
    return reply;
  });
}
