import type { ReactNode } from 'react';

import type { ClaimStatus, ReimbursementPayroll } from '../lib/claims-api';
import { cn } from '../lib/cn';
import { T } from '../lib/translation';

/**
 * Where an approved claim or expense stands with payroll.
 *
 * Three states, and the middle one is the one that matters: a payslip in a period still being
 * checked holds the claim — so no other run can pay it — but nobody has been paid yet. Saying
 * "paid" there would be the wrong reassurance; saying nothing would invite somebody to pay it by
 * hand as well.
 *
 * Nothing for a claim that is not approved: it is not owed.
 */
export function ReimbursementState({
  status,
  payroll,
  compact = false,
}: {
  status: ClaimStatus;
  payroll: ReimbursementPayroll | null;
  /** Under a status badge in a table cell, rather than as a value of its own. */
  compact?: boolean;
}): ReactNode {
  if (status !== 'approved') return compact ? null : '—';

  const className = cn(
    compact ? 'mt-0.5 block text-[10px]' : 'text-sm',
    payroll === null ? 'text-slate-500' : payroll.paid ? 'text-emerald-700' : 'text-sky-700',
  );

  if (payroll === null) {
    return (
      <span className={className}>
        <T k="pay.reimbursement.waiting" />
      </span>
    );
  }
  return (
    <span className={className}>
      <T
        k={payroll.paid ? 'pay.reimbursement.paid' : 'pay.reimbursement.held'}
        vars={{ no: payroll.payslipNo, period: payroll.periodCode }}
      />
    </span>
  );
}
