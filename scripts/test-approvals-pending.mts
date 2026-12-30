/**
 * The sidebar's waiting counts: filtered by permission per queue, and the queries are valid.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-approvals-pending.mts
 *
 * Two parts, neither of which writes anything.
 *
 * **Filtering, against stand-ins.** `pendingApprovals` takes the five counters it needs rather
 * than the database, so each queue can be given a distinct number and the reply checked for
 * exactly the queues a role may view. A queue the role cannot view must be absent, not zero —
 * the rule `routes/alerts.ts` follows, so a badge never leads to a 403.
 *
 * **The real queries, read-only.** `tsc` does not reject a `where` on a column a model lacks; that
 * only fails at request time as a 500. So the same function is run once against the database with
 * every queue visible. It only counts.
 */
import { APPROVAL_QUEUE_SCREEN, APPROVAL_QUEUES, type ApprovalQueue } from '@attendance/shared';

import { db, disconnectDb } from '../apps/server/src/db.js';
import { pendingApprovals, type PendingSources } from '../apps/server/src/routes/approvals.js';

let failures = 0;

function check(label: string, passed: boolean): void {
  if (passed) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}`);
}

function section(name: string): void {
  console.log(`\n=== ${name} ===`);
}

const STAND_IN: Record<ApprovalQueue, number> = {
  leave: 3,
  overtime: 5,
  claims: 7,
  expenses: 11,
  justifications: 13,
};

const asked: string[] = [];
function counter(queue: ApprovalQueue) {
  return {
    async count(args: { where: { status: 'pending' } }): Promise<number> {
      asked.push(`${queue}:${args.where.status}`);
      return STAND_IN[queue];
    },
  };
}
const sources: PendingSources = {
  leaveRequest: counter('leave'),
  overtimeRequest: counter('overtime'),
  claimRequest: counter('claims'),
  expenseRequest: counter('expenses'),
  attendanceJustification: counter('justifications'),
};

function role(...queues: ApprovalQueue[]): { permissions: Record<string, string[]> } {
  return {
    permissions: Object.fromEntries(queues.map((queue) => [APPROVAL_QUEUE_SCREEN[queue], ['view']])),
  };
}

try {
  section('a role that can view every queue');
  asked.length = 0;
  const all = await pendingApprovals(role(...APPROVAL_QUEUES), sources);
  for (const queue of APPROVAL_QUEUES) {
    check(`${queue} answers its own count (${String(STAND_IN[queue])})`, all[queue] === STAND_IN[queue]);
  }
  check('each queue is asked for its pending rows only', asked.every((entry) => entry.endsWith(':pending')));

  section('a role that can view leave only');
  asked.length = 0;
  const leaveOnly = await pendingApprovals(role('leave'), sources);
  check('leave is answered', leaveOnly.leave === 3);
  check(
    'every other queue is absent, not zero',
    APPROVAL_QUEUES.filter((queue) => queue !== 'leave').every((queue) => !(queue in leaveOnly)),
  );
  check('the other queues are not even counted', asked.length === 1);

  section('claims without expenses, which share one sidebar row');
  const claimsOnly = await pendingApprovals(role('claims'), sources);
  check('claims are answered', claimsOnly.claims === 7);
  check('expenses are not, so the shared row sums only what the role may see', !('expenses' in claimsOnly));

  section('a role holding a queue screen without view');
  const noView = await pendingApprovals({ permissions: { 'hr.overtime': ['approve'] } }, sources);
  check('approve alone does not count — the row is hidden without view', Object.keys(noView).length === 0);

  section('a role with no approval screens');
  asked.length = 0;
  const none = await pendingApprovals({ permissions: { dashboard: ['view'] } }, sources);
  check('answers an empty set', Object.keys(none).length === 0);
  check('and touches no counter', asked.length === 0);

  section('the real queries run, read-only');
  const real = await pendingApprovals(role(...APPROVAL_QUEUES), db() as unknown as PendingSources);
  for (const queue of APPROVAL_QUEUES) {
    const value = real[queue];
    check(
      `${queue} counts without error (${String(value)})`,
      typeof value === 'number' && Number.isInteger(value) && value >= 0,
    );
  }
} finally {
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua lulus' : `\n${String(failures)} semakan GAGAL`);
process.exitCode = failures === 0 ? 0 : 1;
