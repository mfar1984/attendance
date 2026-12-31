/**
 * A payslip line's stored label (`payslip_lines.label`): written once in Malay by the payroll run,
 * read back in the reader's language.
 *
 * The payroll run stores each line's wording with the line, so a slip printed later reads as it did
 * on the day it was paid, and slips already paid carry Malay text. On the 5 Jan 2027 rehearsal the
 * English payslip still read "Gaji asas", "KWSP (pekerja)" and "Kerja lebih masa diluluskan (3.50
 * jam)". `readPayslipLine` turns each wording the run writes back into a label key and its values;
 * each Malay label is the same sentence with slots, so a Malay slip shows exactly what is stored.
 *
 * Names typed in by HR — an allowance, a loan number, a claim type — are values, not wording, and
 * stay as typed. A label no pattern knows comes back null and is shown as stored. The stored text
 * itself never changes.
 */
import type { LabelKey } from './labels.js';

export interface PayslipLineLabel {
  key: LabelKey;
  vars: Record<string, string>;
}

/**
 * One pattern per wording the run writes (`apps/server/src/hr/payroll-run.ts`,
 * `hr/ot-rules/period.ts`, `hr/ot-rules/allowances.ts`), in the order tried. Each Malay label must
 * render back to the text it reads (checked in `scripts/test-payslip-line.mts`). Longer forms come
 * before the shorter forms they contain.
 */
const READERS: ReadonlyArray<{ key: LabelKey; pattern: RegExp; slots: readonly string[] }> = [
  { key: 'pay.slipText.basic', pattern: /^Gaji asas$/, slots: [] },
  {
    key: 'pay.slipText.overtimeRules',
    pattern: /^Kerja lebih masa diluluskan \((.+) jam ikut peraturan; (.+) jam diluluskan\)$/s,
    slots: ['counted', 'approved'],
  },
  { key: 'pay.slipText.overtime', pattern: /^Kerja lebih masa diluluskan \((.+) jam\)$/s, slots: ['hours'] },
  {
    key: 'pay.slipText.overtimeMidnightRate',
    pattern: /^Kerja lebih masa selepas tengah malam \((.+) jam, (.+)×\)$/s,
    slots: ['hours', 'rate'],
  },
  {
    key: 'pay.slipText.overtimeMidnight',
    pattern: /^Kerja lebih masa selepas tengah malam \((.+) jam\)$/s,
    slots: ['hours'],
  },
  { key: 'pay.slipText.epfEmployee', pattern: /^KWSP \(pekerja\)$/, slots: [] },
  { key: 'pay.slipText.socsoEmployee', pattern: /^PERKESO \(pekerja\)$/, slots: [] },
  { key: 'pay.slipText.eisEmployee', pattern: /^SIP \(pekerja\)$/, slots: [] },
  { key: 'pay.slipText.lindungEmployee', pattern: /^LINDUNG 24 Jam \(pekerja\)$/, slots: [] },
  {
    key: 'pay.slipText.attendanceBoth',
    pattern: /^Potongan kehadiran \((\d+) hari tidak hadir, (\d+) minit lewat\)$/,
    slots: ['days', 'minutes'],
  },
  {
    key: 'pay.slipText.attendanceAbsent',
    pattern: /^Potongan kehadiran \((\d+) hari tidak hadir\)$/,
    slots: ['days'],
  },
  {
    key: 'pay.slipText.attendanceLate',
    pattern: /^Potongan kehadiran \((\d+) minit lewat\)$/,
    slots: ['minutes'],
  },
  {
    key: 'pay.slipText.unpaidLeave',
    pattern: /^Potongan cuti tanpa gaji \((\d+) hari: RM(.+) ÷ (\d+) × (\d+)\)$/s,
    slots: ['days', 'basic', 'divisor', 'times'],
  },
  { key: 'pay.slipText.claim', pattern: /^Tuntutan (\S+): (.+)$/s, slots: ['number', 'type'] },
  { key: 'pay.slipText.expense', pattern: /^Perbelanjaan (\S+): (.+)$/s, slots: ['number', 'category'] },
  {
    key: 'pay.slipText.allowanceDays',
    pattern: /^(.+) \((\d+) hari × RM(.+)\)$/s,
    slots: ['name', 'count', 'rate'],
  },
];

/** The label for a stored payslip line, or null when the payroll run did not word it. */
export function readPayslipLine(label: string): PayslipLineLabel | null {
  for (const reader of READERS) {
    const match = reader.pattern.exec(label);
    if (match === null) continue;
    const vars: Record<string, string> = {};
    reader.slots.forEach((slot, index) => {
      vars[slot] = match[index + 1] ?? '';
    });
    return { key: reader.key, vars };
  }
  return null;
}
