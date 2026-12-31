import { readPayslipLine } from '@attendance/shared';

import { useLabels } from '../lib/translation';

/**
 * A payslip line's stored label in the reader's language.
 *
 * The payroll run stores each line's wording in Malay, slips already paid included, so it is read
 * back into its label here rather than shown as stored (`packages/shared/src/payslip-line.ts`).
 * Names HR typed — an allowance, a loan number — stay as typed, and a label no pattern knows is
 * shown as it was stored.
 */
export function PayslipLineText({ label }: { label: string }): string {
  const { t } = useLabels();
  const line = readPayslipLine(label);
  return line === null ? label : t(line.key, line.vars);
}
