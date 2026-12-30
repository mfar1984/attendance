/**
 * The PERKESO contribution text file for ASSIST 2.0: SOCSO (Act 4), EIS (Act 800) and SKBBK
 * (LINDUNG 24 Jam) in one fixed-width record per employee.
 *
 * Source: PERKESO, "Combine SOCSO + EIS Contribution Text File Format", Versi 2.1, 13 Februari
 * 2026, https://perkeso.gov.my/images/borang/lindung24jam/28072026-formatteksfail.pdf
 *
 *   page 2, the field table (position, length, type, mandatory, remarks):
 *
 *     1  Employer Code              12   1-12    alphanumeric  Y  left justified
 *     2  MyCoID/SSM Number          20   13-32   alphanumeric  N  left justified
 *     3  IC No. / SSFW / SSFDW No.  12   33-44   alphanumeric  Y
 *     4  Employee Name             150   45-194  alphanumeric  Y  as per IC or passport, left
 *     5  Month Contribution          6   195-200 numeric       Y  MMYYYY
 *     6  Employee Salary            14   201-214 numeric       Y  cents, no decimal point, right
 *     7  SOCSO employer share        6   215-220 numeric       Y  cents, right justified
 *     8  SOCSO employee share        6   221-226 numeric       Y  cents, right justified
 *     9  EIS employer share          6   227-232 numeric       Y  cents, right justified
 *    10  EIS employee share          6   233-238 numeric       Y  cents, right justified
 *    11  SKBBK employee share        6   239-244 numeric       Y  cents, right; "0000" if none
 *    12  Filler 1                   14   245-258               N  blank space
 *    13  Filler 2                   20   259-278               N  blank space
 *
 *   page 3, the sample file: every amount right justified with spaces, written with at least four
 *   digits ("0000" for nothing, "0890" for RM8.90), the IC number as twelve digits with no
 *   hyphens, the name in the case it was recorded.
 *
 * FAQ (same site, SoalanLazimFormatTeksFail_BM.pdf), Q6: an Act with no deduction may be 0.00;
 * this writer always writes "0000", which is the form field 11 prescribes and the sample uses
 * for every empty amount.
 *
 * Not stated by the document, and therefore chosen here as the conservative reading: records end
 * with CRLF (the sample is a Windows text file), and the file holds only printable ASCII — a name
 * with any other character is refused rather than altered, so nobody's name is changed silently.
 *
 * Imports only `senOf`, re-exported for the route.
 */

export const PERKESO_LINE_LENGTH = 278;

export interface PerkesoRecord {
  employerCode: string;
  ssmNo: string | null;
  idNumber: string;
  name: string;
  year: number;
  month: number;
  /** Every amount in sen, an integer. */
  wagesSen: number;
  socsoEmployerSen: number;
  socsoEmployeeSen: number;
  eisEmployerSen: number;
  eisEmployeeSen: number;
  skbbkEmployeeSen: number;
}

export type PerkesoFault =
  | 'employerCode'
  | 'ssmNo'
  | 'idNumber'
  | 'name'
  | 'nameCharacters'
  | 'month'
  | 'amount';

const PRINTABLE = /^[\x20-\x7E]*$/;

/**
 * An amount in sen, right justified in `width` with spaces, at least four digits (sample, page 3).
 * Null when it is not a whole non-negative number of sen or does not fit.
 */
export function perkesoAmount(sen: number, width: number): string | null {
  if (!Number.isInteger(sen) || sen < 0) return null;
  const digits = String(sen).padStart(4, '0');
  if (digits.length > width) return null;
  return digits.padStart(width, ' ');
}

/**
 * Field 3: the new IC number for a citizen or permanent resident, the SSFW number for a foreign
 * worker. Null when the record does not hold the one it needs.
 *
 * The IC is read with its hyphens and spaces removed and must then be twelve digits. A foreign
 * worker's number is the PERKESO number recorded on the staff file (`socsoNo`). Citizenship not
 * recorded is read as local, which is the record's majority and whose IC either fits or does not.
 */
export function perkesoIdNumber(staff: {
  icNo: string | null;
  socsoNo: string | null;
  citizenship: string | null;
}): string | null {
  if (staff.citizenship === 'foreign') {
    const value = (staff.socsoNo ?? '').replace(/[\s-]/g, '');
    return /^[A-Za-z0-9]{1,12}$/.test(value) ? value : null;
  }
  const digits = (staff.icNo ?? '').replace(/[\s-]/g, '');
  return /^\d{12}$/.test(digits) ? digits : null;
}

/** One record, exactly 278 characters, or the reason it cannot be written. */
export function perkesoLine(record: PerkesoRecord): { line: string } | { fault: PerkesoFault } {
  const code = record.employerCode.trim();
  if (!/^[A-Za-z0-9]{1,12}$/.test(code)) return { fault: 'employerCode' };
  const ssm = (record.ssmNo ?? '').trim();
  if (ssm.length > 20 || !PRINTABLE.test(ssm)) return { fault: 'ssmNo' };
  if (!/^[A-Za-z0-9]{1,12}$/.test(record.idNumber)) return { fault: 'idNumber' };
  const name = record.name.trim();
  if (name.length === 0 || name.length > 150) return { fault: 'name' };
  if (!PRINTABLE.test(name)) return { fault: 'nameCharacters' };
  if (!Number.isInteger(record.month) || record.month < 1 || record.month > 12) return { fault: 'month' };
  if (!Number.isInteger(record.year) || record.year < 2000 || record.year > 9999) return { fault: 'month' };

  const wages = perkesoAmount(record.wagesSen, 14);
  const amounts = [
    record.socsoEmployerSen,
    record.socsoEmployeeSen,
    record.eisEmployerSen,
    record.eisEmployeeSen,
    record.skbbkEmployeeSen,
  ].map((sen) => perkesoAmount(sen, 6));
  if (wages === null || amounts.some((value) => value === null)) return { fault: 'amount' };

  const line =
    code.padEnd(12, ' ') +
    ssm.padEnd(20, ' ') +
    record.idNumber.padEnd(12, ' ') +
    name.padEnd(150, ' ') +
    String(record.month).padStart(2, '0') +
    String(record.year) +
    wages +
    amounts.join('') +
    ' '.repeat(14) +
    ' '.repeat(20);
  return { line };
}

/** Whether a payslip has anything for PERKESO at all. A record of five zeros is not written. */
export function hasPerkesoContribution(record: Pick<
  PerkesoRecord,
  'socsoEmployerSen' | 'socsoEmployeeSen' | 'eisEmployerSen' | 'eisEmployeeSen' | 'skbbkEmployeeSen'
>): boolean {
  return (
    record.socsoEmployerSen > 0 ||
    record.socsoEmployeeSen > 0 ||
    record.eisEmployerSen > 0 ||
    record.eisEmployeeSen > 0 ||
    record.skbbkEmployeeSen > 0
  );
}

export { senOf } from './sen.js';
