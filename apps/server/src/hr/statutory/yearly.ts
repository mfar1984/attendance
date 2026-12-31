/**
 * A year of one person's pay, summed from their payslips: the figures an EA form is filled from.
 *
 * ## This is not Borang EA
 *
 * The official EA layout is in LHDN's "Tatacara Pengisian Penyata EA" (see `sources.ts`), which
 * could not be downloaded from here. So the PDF this produces is titled as a remuneration summary
 * and says, on every page, that it is not the official form. HR copies the figures into LHDN's own
 * EA form. When the guide is obtained, the layout is added beside this, not in place of it.
 *
 * Which payslips: those of periods paid or closed whose payment date falls in the year, because
 * EA reports remuneration paid in the year. Cancelled payslips are left out. Claims and expenses
 * paid back are not remuneration and are not counted. Everything is summed in whole sen.
 *
 * Sums come from the payslip's own columns, never from its lines filtered by `source`: an
 * automatic allowance (`source = 'autoAllowance'`) is already inside `allowanceAmount`, and an
 * overtime figure split into normal and after-midnight lines is already one `overtimeAmount`. Any
 * part of `gross` that no column names — none today, since a payslip must balance — is reported
 * as `otherEarnings`, so nothing paid is ever left out of the year.
 *
 * ## Paid, not contracted
 *
 * A payslip keeps the full basic salary in `basicSalary` and `gross`, and takes unpaid leave off
 * as a deduction (`unpaidLeaveDeduction`). That money was never paid, so the year reports basic
 * and gross with it taken off, and shows the amount taken off on its own line. The other
 * deductions (attendance, loans, advances) stay deductions: the column that holds attendance
 * docking also holds whatever an administrator typed, and cannot be told apart.
 */
import type { PdfBlock } from '../pdf.js';

export interface YearPayslip {
  basicSalary: number;
  allowanceAmount: number;
  overtimeAmount: number;
  bonusAmount: number;
  commissionAmount: number;
  gross: number;
  epfEmployee: number;
  socsoEmployee: number;
  eisEmployee: number;
  lindungEmployee: number;
  taxDeduction: number;
  /** Unpaid leave taken off this payslip: pay never paid, so not remuneration. */
  unpaidLeaveDeduction: number;
}

export const YEAR_FIELDS = [
  'basicSalary',
  'allowanceAmount',
  'overtimeAmount',
  'bonusAmount',
  'commissionAmount',
  'gross',
  'epfEmployee',
  'socsoEmployee',
  'eisEmployee',
  'lindungEmployee',
  'taxDeduction',
  'unpaidLeaveDeduction',
] as const;

export type YearTotals = Record<(typeof YEAR_FIELDS)[number], number> & {
  /** `gross` less the five named earnings: zero on a balanced payslip, shown when it is not. */
  otherEarnings: number;
  payslips: number;
};

const EARNING_FIELDS = ['basicSalary', 'allowanceAmount', 'overtimeAmount', 'bonusAmount', 'commissionAmount'] as const;

const sen = (value: number): number => Math.round(Number((value * 100).toPrecision(12)));

export function sumYear(payslips: readonly YearPayslip[]): YearTotals {
  const totals: Record<string, number> = {};
  for (const field of YEAR_FIELDS) totals[field] = 0;
  for (const payslip of payslips) {
    for (const field of YEAR_FIELDS) totals[field]! += sen(payslip[field]);
  }
  // Paid, not contracted: unpaid leave comes off basic and gross alike, so the two still agree.
  totals.basicSalary! -= totals.unpaidLeaveDeduction!;
  totals.gross! -= totals.unpaidLeaveDeduction!;
  const named = EARNING_FIELDS.reduce((sum, field) => sum + totals[field]!, 0);
  const result = { payslips: payslips.length, otherEarnings: (totals.gross! - named) / 100 } as YearTotals;
  for (const field of YEAR_FIELDS) result[field] = totals[field]! / 100;
  return result;
}

/** `RM 12,345.67` without a locale: the PDF is the same wherever it is printed. */
export function ringgitText(value: number): string {
  const whole = sen(value);
  const negative = whole < 0;
  const abs = Math.abs(whole);
  const ringgit = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative ? '-' : ''}RM ${ringgit}.${String(abs % 100).padStart(2, '0')}`;
}

export interface YearStatementInput {
  year: number;
  employer: { name: string; taxNo: string };
  staff: {
    fullName: string;
    employeeNo: string;
    icNo: string | null;
    taxNo: string | null;
    epfNo: string | null;
    socsoNo: string | null;
    position: string | null;
  };
  totals: YearTotals;
  generatedOn: string;
}

/** The PDF's content. Words are Malay, the language of the forms it is copied into. */
export function yearStatementBlocks(input: YearStatementInput): PdfBlock[] {
  const t = input.totals;
  const line = (label: string, value: number, bold = false): PdfBlock => ({
    text: `${label}:  ${ringgitText(value)}`,
    bold,
    gap: 2,
  });
  const dash = (value: string | null): string => (value === null || value.trim() === '' ? '-' : value);
  return [
    { text: input.employer.name || ' ', size: 14, bold: true },
    { text: `No. Majikan LHDN (E): ${dash(input.employer.taxNo)}`, size: 10 },
    { text: `RINGKASAN SARAAN TAHUNAN ${String(input.year)}`, size: 13, bold: true, gap: 14 },
    {
      text:
        'Bukan Borang EA rasmi. Ringkasan ini dijumlahkan daripada slip gaji yang telah dibayar dalam ' +
        'tahun ini, untuk disalin ke dalam Borang EA LHDN. Semak dengan rekod gaji sebelum diserahkan.',
      size: 9,
      gap: 4,
    },
    { text: 'Butiran pekerja', bold: true, gap: 12 },
    { text: `Nama: ${input.staff.fullName}`, gap: 2 },
    { text: `No. pekerja: ${input.staff.employeeNo}`, gap: 2 },
    { text: `No. kad pengenalan / pasport: ${dash(input.staff.icNo)}`, gap: 2 },
    { text: `No. cukai pendapatan: ${dash(input.staff.taxNo)}`, gap: 2 },
    { text: `No. KWSP: ${dash(input.staff.epfNo)}    No. PERKESO: ${dash(input.staff.socsoNo)}`, gap: 2 },
    { text: `Jawatan: ${dash(input.staff.position)}`, gap: 2 },
    { text: 'Saraan dibayar', bold: true, gap: 12 },
    line('Gaji asas', t.basicSalary),
    ...(t.unpaidLeaveDeduction !== 0
      ? [{ text: `(selepas ditolak cuti tanpa gaji ${ringgitText(t.unpaidLeaveDeduction)}, yang tidak dibayar)`, size: 9, gap: 1 }]
      : []),
    line('Elaun', t.allowanceAmount),
    line('Lebih masa', t.overtimeAmount),
    line('Bonus', t.bonusAmount),
    line('Komisen', t.commissionAmount),
    ...(t.otherEarnings !== 0 ? [line('Saraan lain', t.otherEarnings)] : []),
    line('Jumlah saraan kasar', t.gross, true),
    { text: 'Potongan pekerja', bold: true, gap: 12 },
    line('KWSP (pekerja)', t.epfEmployee),
    line('PERKESO (pekerja)', t.socsoEmployee),
    line('SIP (pekerja)', t.eisEmployee),
    line('LINDUNG 24 Jam (pekerja)', t.lindungEmployee),
    line('PCB dipotong', t.taxDeduction),
    {
      text:
        `Daripada ${String(t.payslips)} slip gaji. Bayaran balik tuntutan dan perbelanjaan tidak ` +
        'termasuk kerana ia bukan saraan. Zakat melalui potongan gaji tidak direkod oleh sistem ini.',
      size: 9,
      gap: 12,
    },
    { text: `Dijana ${input.generatedOn}`, size: 9, gap: 4 },
  ];
}
