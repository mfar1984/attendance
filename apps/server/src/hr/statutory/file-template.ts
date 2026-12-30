/**
 * Payment files from a layout an administrator types in from the bank's own document.
 *
 * There is no national bank file format in Malaysia; each bank publishes its own, and they change.
 * So no layout is shipped here and none is guessed: a template is a list of columns (where each
 * value comes from, how it is written, how wide it is) plus optional header and footer lines,
 * and this module only executes it. Whoever creates a template names the bank document it was
 * copied from (`sourceDocument`), and the file must be checked against the bank's own validation
 * before it is used for a real payment.
 *
 * Refusals rather than repairs: a value that does not fit its width, a character outside
 * printable ASCII, or a delimiter inside an unquoted value stops the file and names the row.
 * Truncation happens only where the template asks for it, and never to an account or IC number.
 *
 * Import-free, so the tests execute this exact source.
 */

export const TEMPLATE_LAYOUTS = ['delimited', 'fixed'] as const;
export type TemplateLayoutKind = (typeof TEMPLATE_LAYOUTS)[number];

export const TEMPLATE_DELIMITERS = [',', ';', '|', '\t'] as const;
export const TEMPLATE_QUOTING = ['none', 'asNeeded', 'all'] as const;
export const TEMPLATE_LINE_ENDINGS = ['crlf', 'lf'] as const;

/** Where a value in a payment record can come from. */
export const ROW_SOURCES = [
  'literal',
  'sequence',
  'staff.employeeNo',
  'staff.fullName',
  'staff.icNo',
  'staff.bankName',
  'staff.bankAccount',
  'payslip.payslipNo',
  'payslip.netPay',
  'period.code',
  'period.paymentDate',
] as const;

/** Where a value in a header or footer line can come from. */
export const SUMMARY_SOURCES = [
  'literal',
  'summary.count',
  'summary.total',
  'period.code',
  'period.paymentDate',
  'file.date',
] as const;

type SourceKind = 'text' | 'amount' | 'date' | 'number';

const KIND: Record<string, SourceKind> = {
  literal: 'text',
  sequence: 'number',
  'staff.employeeNo': 'text',
  'staff.fullName': 'text',
  'staff.icNo': 'text',
  'staff.bankName': 'text',
  'staff.bankAccount': 'text',
  'payslip.payslipNo': 'text',
  'payslip.netPay': 'amount',
  'period.code': 'text',
  'period.paymentDate': 'date',
  'summary.count': 'number',
  'summary.total': 'amount',
  'file.date': 'date',
};

export const FORMATS: Record<SourceKind, readonly string[]> = {
  text: ['asIs', 'upper', 'digits'],
  amount: ['decimal', 'cents'],
  date: ['YYYYMMDD', 'DDMMYYYY', 'DDMMYY', 'YYMMDD', 'DD/MM/YYYY', 'YYYY-MM-DD'],
  number: ['asIs'],
};

/** Identifiers are never cut short: a truncated account number pays somebody else. */
const NEVER_TRUNCATE = new Set(['staff.bankAccount', 'staff.icNo', 'staff.employeeNo', 'payslip.payslipNo']);

export interface TemplateColumn {
  source: string;
  /** The text, for `literal`. */
  value?: string;
  format?: string;
  /** Fixed layout: the exact width. Delimited: a maximum, or the exact width when `pad` is set. */
  width?: number | null;
  align?: 'left' | 'right';
  pad?: 'space' | 'zero';
  /** Cut a long value to the width instead of refusing the file. Text sources only. */
  truncate?: boolean;
}

export interface TemplateLayout {
  layout: TemplateLayoutKind;
  delimiter: string | null;
  quoting: (typeof TEMPLATE_QUOTING)[number];
  lineEnding: (typeof TEMPLATE_LINE_ENDINGS)[number];
  header: TemplateColumn[][];
  columns: TemplateColumn[];
  footer: TemplateColumn[][];
}

export interface TemplateRow {
  sequence: number;
  employeeNo: string;
  fullName: string;
  icNo: string | null;
  bankName: string | null;
  /** Decrypted only for the file being written; never logged. */
  bankAccount: string | null;
  payslipNo: string;
  netPaySen: number;
}

export interface TemplateContext {
  periodCode: string;
  /** `YYYY-MM-DD` */
  paymentDate: string;
  /** `YYYY-MM-DD`, the day the file is written. */
  fileDate: string;
  count: number;
  totalSen: number;
}

export interface TemplateFault {
  fault: string;
  part: 'header' | 'row' | 'footer';
  /** Line number within its part, from 1. */
  line: number;
  /** Column number, from 1. */
  column: number;
  employeeNo?: string;
}

const PRINTABLE = /^[\x20-\x7E]*$/;
const MAX_COLUMNS = 60;
const MAX_LINES = 5;
const MAX_WIDTH = 500;

export function sourceKind(source: string): SourceKind | undefined {
  return KIND[source];
}

export function usesBankAccount(layout: Pick<TemplateLayout, 'columns'>): boolean {
  return layout.columns.some((column) => column.source === 'staff.bankAccount');
}

/** Faults as label keys, de-duplicated. Empty means the template may be saved. */
export function checkLayout(layout: TemplateLayout): string[] {
  const faults = new Set<string>();
  if (!(TEMPLATE_LAYOUTS as readonly string[]).includes(layout.layout)) faults.add('statutory.template.fault.layout');
  if (layout.layout === 'delimited' && !(TEMPLATE_DELIMITERS as readonly string[]).includes(layout.delimiter ?? '')) {
    faults.add('statutory.template.fault.delimiter');
  }
  if (!(TEMPLATE_QUOTING as readonly string[]).includes(layout.quoting)) faults.add('statutory.template.fault.quoting');
  if (!(TEMPLATE_LINE_ENDINGS as readonly string[]).includes(layout.lineEnding)) faults.add('statutory.template.fault.lineEnding');
  if (layout.columns.length === 0) faults.add('statutory.template.fault.noColumns');
  if (layout.header.length > MAX_LINES || layout.footer.length > MAX_LINES) faults.add('statutory.template.fault.tooManyLines');

  const checkColumns = (columns: TemplateColumn[], allowed: readonly string[]): void => {
    if (columns.length > MAX_COLUMNS) faults.add('statutory.template.fault.tooManyColumns');
    if (columns.length === 0) faults.add('statutory.template.fault.emptyLine');
    for (const column of columns) {
      const kind = KIND[column.source];
      if (kind === undefined || !allowed.includes(column.source)) {
        faults.add('statutory.template.fault.source');
        continue;
      }
      if (column.source === 'literal') {
        const value = column.value ?? '';
        if (value.length > 200 || !PRINTABLE.test(value)) faults.add('statutory.template.fault.literal');
      }
      if (column.format !== undefined && !FORMATS[kind].includes(column.format)) {
        faults.add('statutory.template.fault.format');
      }
      const width = column.width ?? null;
      if (layout.layout === 'fixed' && width === null) faults.add('statutory.template.fault.widthRequired');
      if (width !== null && (!Number.isInteger(width) || width < 1 || width > MAX_WIDTH)) {
        faults.add('statutory.template.fault.width');
      }
      if (column.align !== undefined && column.align !== 'left' && column.align !== 'right') {
        faults.add('statutory.template.fault.align');
      }
      if (column.pad !== undefined && column.pad !== 'space' && column.pad !== 'zero') {
        faults.add('statutory.template.fault.pad');
      }
      if (column.truncate === true && (kind !== 'text' || NEVER_TRUNCATE.has(column.source))) {
        faults.add('statutory.template.fault.truncate');
      }
    }
  };
  checkColumns(layout.columns, ROW_SOURCES);
  for (const line of layout.header) checkColumns(line, SUMMARY_SOURCES);
  for (const line of layout.footer) checkColumns(line, SUMMARY_SOURCES);
  return [...faults];
}

function money(sen: number, format: string): string | null {
  if (!Number.isInteger(sen) || sen < 0) return null;
  if (format === 'cents') return String(sen);
  return `${String(Math.floor(sen / 100))}.${String(sen % 100).padStart(2, '0')}`;
}

function date(key: string, format: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const [, yyyy, mm, dd] = match as unknown as [string, string, string, string];
  const yy = yyyy.slice(2);
  switch (format) {
    case 'DDMMYYYY':
      return `${dd}${mm}${yyyy}`;
    case 'DDMMYY':
      return `${dd}${mm}${yy}`;
    case 'YYMMDD':
      return `${yy}${mm}${dd}`;
    case 'DD/MM/YYYY':
      return `${dd}/${mm}/${yyyy}`;
    case 'YYYY-MM-DD':
      return key;
    default:
      return `${yyyy}${mm}${dd}`;
  }
}

/** The raw value of one column before width and quoting, or a fault code. */
function resolve(
  column: TemplateColumn,
  row: TemplateRow | null,
  context: TemplateContext,
): { value: string } | { fault: string } {
  const kind = KIND[column.source] ?? 'text';
  const format = column.format ?? FORMATS[kind][0]!;
  let raw: string | number | null;
  switch (column.source) {
    case 'literal':
      raw = column.value ?? '';
      break;
    case 'sequence':
      raw = row?.sequence ?? null;
      break;
    case 'staff.employeeNo':
      raw = row?.employeeNo ?? null;
      break;
    case 'staff.fullName':
      raw = row?.fullName ?? null;
      break;
    case 'staff.icNo':
      raw = row?.icNo ?? null;
      break;
    case 'staff.bankName':
      raw = row?.bankName ?? null;
      break;
    case 'staff.bankAccount':
      raw = row?.bankAccount ?? null;
      break;
    case 'payslip.payslipNo':
      raw = row?.payslipNo ?? null;
      break;
    case 'payslip.netPay':
      raw = row?.netPaySen ?? null;
      break;
    case 'period.code':
      raw = context.periodCode;
      break;
    case 'period.paymentDate':
      raw = context.paymentDate;
      break;
    case 'summary.count':
      raw = context.count;
      break;
    case 'summary.total':
      raw = context.totalSen;
      break;
    case 'file.date':
      raw = context.fileDate;
      break;
    default:
      return { fault: 'source' };
  }
  if (raw === null || (column.source !== 'literal' && raw === '')) return { fault: 'missingValue' };

  if (kind === 'amount') {
    const value = money(Number(raw), format);
    return value === null ? { fault: 'amount' } : { value };
  }
  if (kind === 'date') {
    const value = date(String(raw), format);
    return value === null ? { fault: 'date' } : { value };
  }
  if (kind === 'number') return { value: String(raw) };

  const text = String(raw).trim();
  /*
   * A staff value that starts like a spreadsheet formula is refused rather than changed: a file
   * opened in a spreadsheet would run it, and a bank file must carry the value exactly or not at
   * all (independent review F7). The administrator's own literal text is left alone.
   */
  if (column.source !== 'literal' && /^[=+\-@]/.test(text)) return { fault: 'formulaStart' };
  if (format === 'upper') return { value: text.toUpperCase() };
  if (format === 'digits') {
    const digits = text.replace(/\D/g, '');
    return digits.length === 0 ? { fault: 'missingValue' } : { value: digits };
  }
  return { value: text };
}

function cell(
  column: TemplateColumn,
  layout: TemplateLayout,
  row: TemplateRow | null,
  context: TemplateContext,
): { value: string } | { fault: string } {
  const resolved = resolve(column, row, context);
  if ('fault' in resolved) return resolved;
  let value = resolved.value;
  if (!PRINTABLE.test(value)) return { fault: 'characters' };

  const kind = KIND[column.source] ?? 'text';
  const width = column.width ?? null;
  const align = column.align ?? (kind === 'amount' || kind === 'number' ? 'right' : 'left');
  const padChar = column.pad === 'zero' ? '0' : ' ';

  if (width !== null && value.length > width) {
    if (column.truncate === true && kind === 'text' && !NEVER_TRUNCATE.has(column.source)) {
      value = value.slice(0, width);
    } else {
      return { fault: 'tooLong' };
    }
  }

  const pads = layout.layout === 'fixed' || column.pad !== undefined;
  if (width !== null && pads) {
    value = align === 'right' ? value.padStart(width, padChar) : value.padEnd(width, padChar);
  }

  if (layout.layout === 'delimited') {
    const delimiter = layout.delimiter ?? ',';
    const special = value.includes(delimiter) || value.includes('"');
    if (layout.quoting === 'all' || (layout.quoting === 'asNeeded' && special)) {
      value = `"${value.replace(/"/g, '""')}"`;
    } else if (special) {
      return { fault: 'needsQuoting' };
    }
  }
  return { value };
}

function line(
  columns: TemplateColumn[],
  layout: TemplateLayout,
  row: TemplateRow | null,
  context: TemplateContext,
): { value: string } | { fault: string; column: number } {
  const parts: string[] = [];
  for (const [index, column] of columns.entries()) {
    const result = cell(column, layout, row, context);
    if ('fault' in result) return { fault: result.fault, column: index + 1 };
    parts.push(result.value);
  }
  return { value: parts.join(layout.layout === 'delimited' ? (layout.delimiter ?? ',') : '') };
}

/** The whole file, every line terminated, or the first fault found. */
export function renderTemplate(
  layout: TemplateLayout,
  rows: readonly TemplateRow[],
  context: TemplateContext,
): { text: string; lines: number } | TemplateFault {
  const out: string[] = [];
  for (const [index, columns] of layout.header.entries()) {
    const result = line(columns, layout, null, context);
    if ('fault' in result) return { fault: result.fault, part: 'header', line: index + 1, column: result.column };
    out.push(result.value);
  }
  for (const [index, row] of rows.entries()) {
    const result = line(layout.columns, layout, row, context);
    if ('fault' in result) {
      return { fault: result.fault, part: 'row', line: index + 1, column: result.column, employeeNo: row.employeeNo };
    }
    out.push(result.value);
  }
  for (const [index, columns] of layout.footer.entries()) {
    const result = line(columns, layout, null, context);
    if ('fault' in result) return { fault: result.fault, part: 'footer', line: index + 1, column: result.column };
    out.push(result.value);
  }
  const eol = layout.lineEnding === 'lf' ? '\n' : '\r\n';
  return { text: out.map((value) => value + eol).join(''), lines: out.length };
}

/** A safe file name from the template's pattern: `{period}` and `{date}` are filled in. */
export function templateFileName(pattern: string | null, context: Pick<TemplateContext, 'periodCode' | 'fileDate'>): string {
  const base = (pattern === null || pattern.trim() === '' ? 'bank-{period}.txt' : pattern)
    .replace(/\{period\}/g, context.periodCode)
    .replace(/\{date\}/g, context.fileDate.replace(/-/g, ''));
  const safe = base.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return safe.length === 0 ? 'bank.txt' : safe;
}

/**
 * Two invented people for the preview, so a layout can be checked on screen without decrypting
 * anybody's account. Zeros where a real identifier would go.
 */
export const SAMPLE_ROWS: readonly TemplateRow[] = [
  {
    sequence: 1,
    employeeNo: 'CONTOH001',
    fullName: 'Staf Contoh Satu',
    icNo: '000000-00-0000',
    bankName: 'Bank Contoh',
    bankAccount: '000000000000',
    payslipNo: 'PS-000000-001',
    netPaySen: 345678,
  },
  {
    sequence: 2,
    employeeNo: 'CONTOH002',
    fullName: 'Staf Contoh Dua',
    icNo: '000000-00-0000',
    bankName: 'Bank Contoh',
    bankAccount: '0000000000000000',
    payslipNo: 'PS-000000-002',
    netPaySen: 210050,
  },
];
