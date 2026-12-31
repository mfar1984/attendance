/**
 * Gaji berkanun (Agent 3): TP1/TP3, PCB suggestions, the yearly summary, the bank file templates,
 * and the PERKESO file. Server routes in `apps/server/src/routes/statutory*.ts`.
 */
import { api, ApiError } from './api';

export interface StatutorySettings {
  pcbEnabled: string;
  employerTaxNo: string;
  perkesoEmployerCode: string;
  perkesoSsmNo: string;
  employerEpfNo: string;
}

export interface StatutorySource {
  id: string;
  title: string;
  url: string;
  usedFor: string;
}

export interface StatutorySettingsView {
  settings: StatutorySettings;
  mayEdit: boolean;
  pcb: { enabled: boolean; engineThisYear: string | null; engineNextYear: string | null };
  sources: { obtained: StatutorySource[]; needed: StatutorySource[] };
}

export interface StatutoryStaff {
  id: number;
  employeeNo: string;
  fullName: string;
  active: boolean;
  department: { name: string } | null;
}

export type Residency = 'resident' | 'nonResident';
export type ReliefKind = 'relief' | 'rebate' | 'zakat';

export interface TaxDeclaration {
  id?: number;
  residency: Residency | null;
  disabledSelf: boolean | null;
  spouseDisabled: boolean | null;
  childrenUnder18: number | null;
  childrenStudying: number | null;
  childrenDisabled: number | null;
  prevEmployerName: string | null;
  prevEmployerTaxNo: string | null;
  prevFrom: string | null;
  prevTo: string | null;
  prevGross: number;
  prevEpf: number;
  prevPcb: number;
  prevZakat: number;
  prevOtherDeductions: number;
  note: string | null;
  updatedAt?: string;
}

export interface ReliefLine {
  id: number;
  month: number;
  kind: ReliefKind;
  category: string;
  amount: number;
  note: string | null;
}

export interface ReliefInput {
  month: number;
  kind: ReliefKind;
  category: string;
  amount: number;
  note: string | null;
}

export interface TaxStaffFacts {
  id: number;
  employeeNo: string;
  fullName: string;
  active: boolean;
  taxNo: string | null;
  citizenship: string | null;
  maritalStatus: string | null;
  spouseWorking: boolean | null;
  childrenCount: number | null;
}

export interface TaxYearView {
  staff: TaxStaffFacts;
  year: number;
  declaration: TaxDeclaration | null;
  reliefs: ReliefLine[];
}

export interface OwnTaxView {
  year: number;
  staff: { taxNo: string | null; maritalStatus: string | null; spouseWorking: boolean | null; childrenCount: number | null } | null;
  declaration: TaxDeclaration | null;
  reliefs: ReliefLine[];
}

export interface PeriodRef {
  id: number;
  code: string;
  name: string;
  status: string;
  periodYear: number;
  periodMonth: number;
  paymentDate?: string;
}

export interface PcbSuggestion {
  id: number;
  amount: number;
  status: 'suggested' | 'accepted' | 'overridden';
  decidedAmount: number | null;
  engine: string;
  stale: boolean;
  computedAt: string;
  breakdown: Array<{ key: string; value: number | string }>;
}

export interface PcbRow {
  payslipId: number;
  payslipNo: string;
  employeeNo: string;
  fullName: string;
  taxNo: string | null;
  gross: number;
  taxDeduction: number;
  hasDeclaration: boolean;
  suggestion: PcbSuggestion | null;
}

export interface PcbPeriodView {
  period: PeriodRef;
  writable: boolean;
  enabled: boolean;
  engine: { id: string; title: string; source: string } | null;
  rows: PcbRow[];
}

export interface YearTotals {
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
  /** Unpaid leave already taken off basicSalary and gross. */
  unpaidLeaveDeduction: number;
  otherEarnings: number;
  payslips: number;
}

export interface YearlyView {
  year: number;
  unpaidPeriods: number;
  rows: Array<{ id: number; employeeNo: string; fullName: string; taxNo: string | null; active: boolean; totals: YearTotals }>;
}

export type TemplateLayoutKind = 'delimited' | 'fixed';

export interface TemplateColumn {
  source: string;
  value?: string;
  format?: string;
  width?: number | null;
  align?: 'left' | 'right';
  pad?: 'space' | 'zero';
  truncate?: boolean;
}

export interface TemplateInput {
  name: string;
  bankName: string | null;
  sourceDocument: string;
  layout: TemplateLayoutKind;
  delimiter: string | null;
  quoting: 'none' | 'asNeeded' | 'all';
  lineEnding: 'crlf' | 'lf';
  fileNamePattern: string | null;
  header: TemplateColumn[][];
  columns: TemplateColumn[];
  footer: TemplateColumn[][];
  active: boolean;
}

export interface FileTemplate extends TemplateInput {
  id: number;
  purpose: string;
  updatedAt: string;
}

export interface FileLog {
  id: number;
  kind: 'bank' | 'perkeso' | 'yearly';
  periodId: number | null;
  templateId: number | null;
  staffId: number | null;
  year: number | null;
  fileName: string;
  rowCount: number;
  skipped: number;
  totalAmount: number;
  sha256: string;
  note: string | null;
  generatedBy: string | null;
  generatedAt: string;
}

/** Sources a column may read, in the order the editor offers them. Mirrors `file-template.ts`. */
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

export const SUMMARY_SOURCES = ['literal', 'summary.count', 'summary.total', 'period.code', 'period.paymentDate', 'file.date'] as const;

const KIND: Record<string, 'text' | 'amount' | 'date' | 'number'> = {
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

export const FORMATS: Record<'text' | 'amount' | 'date' | 'number', readonly string[]> = {
  text: ['asIs', 'upper', 'digits'],
  amount: ['decimal', 'cents'],
  date: ['YYYYMMDD', 'DDMMYYYY', 'DDMMYY', 'YYMMDD', 'DD/MM/YYYY', 'YYYY-MM-DD'],
  number: ['asIs'],
};

export function formatsFor(source: string): readonly string[] {
  return FORMATS[KIND[source] ?? 'text'];
}

/** A POST whose answer is a file: the blob is saved under the server's file name. */
async function download(path: string, body: unknown, fallbackName: string): Promise<void> {
  const response = await fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text();
    let message = `Permintaan gagal (${String(response.status)})`;
    let code: string | undefined;
    try {
      const parsed = JSON.parse(text) as { error?: unknown; code?: unknown };
      if (typeof parsed.error === 'string') message = parsed.error;
      if (typeof parsed.code === 'string') code = parsed.code;
    } catch {
      // Not JSON: keep the generic sentence.
    }
    throw new ApiError(response.status, message, code);
  }
  const disposition = response.headers.get('content-disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallbackName;
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const statutoryApi = {
  settings: () => api.get<StatutorySettingsView>('/api/statutory/settings'),
  saveSettings: (input: Partial<StatutorySettings>) => api.put<{ settings: StatutorySettings }>('/api/statutory/settings', input),
  searchStaff: (q: string) => api.get<StatutoryStaff[]>(`/api/statutory/staff-search?q=${encodeURIComponent(q)}`),

  taxYear: (staffId: number, year: number) => api.get<TaxYearView>(`/api/statutory/tax/${String(staffId)}/${String(year)}`),
  saveTaxYear: (staffId: number, year: number, input: TaxDeclaration) =>
    api.put<{ declaration: TaxDeclaration }>(`/api/statutory/tax/${String(staffId)}/${String(year)}`, input),
  addRelief: (staffId: number, year: number, input: ReliefInput) =>
    api.post<{ id: number }>(`/api/statutory/tax/${String(staffId)}/${String(year)}/reliefs`, input),
  updateRelief: (id: number, input: ReliefInput) => api.put<{ ok: true }>(`/api/statutory/reliefs/${String(id)}`, input),
  removeRelief: (id: number) => api.delete<{ ok: true }>(`/api/statutory/reliefs/${String(id)}`),
  ownTax: (year: number) => api.get<OwnTaxView>(`/api/saya/cukai?year=${String(year)}`),

  pcbPeriods: () => api.get<{ periods: PeriodRef[] }>('/api/statutory/pcb/periods'),
  pcbPeriod: (id: number) => api.get<PcbPeriodView>(`/api/statutory/pcb/periods/${String(id)}`),
  suggest: (id: number) => api.post<{ computed: number; kept: number; failed: string[] }>(`/api/statutory/pcb/periods/${String(id)}/suggest`),
  accept: (id: number) => api.post<{ amount: number }>(`/api/statutory/pcb/suggestions/${String(id)}/accept`),
  override: (id: number, amount: number) => api.post<{ amount: number }>(`/api/statutory/pcb/suggestions/${String(id)}/override`, { amount }),

  yearly: (year: number) => api.get<YearlyView>(`/api/statutory/yearly?year=${String(year)}`),
  yearlyPdfUrl: (staffId: number, year: number) => `/api/statutory/yearly/${String(staffId)}/${String(year)}/pdf`,

  templates: () => api.get<{ templates: FileTemplate[] }>('/api/statutory/templates'),
  createTemplate: (input: TemplateInput) => api.post<FileTemplate>('/api/statutory/templates', input),
  updateTemplate: (id: number, input: TemplateInput) => api.put<FileTemplate>(`/api/statutory/templates/${String(id)}`, input),
  removeTemplate: (id: number) => api.delete<{ ok: true }>(`/api/statutory/templates/${String(id)}`),
  previewTemplate: (input: TemplateInput) => api.post<{ text: string; fileName: string }>('/api/statutory/templates/preview', input),

  filePeriods: () => api.get<{ periods: PeriodRef[] }>('/api/statutory/files/periods'),
  logs: () => api.get<{ logs: FileLog[] }>('/api/statutory/files/logs'),
  bankFile: (periodId: number, templateId: number, skipMissing: boolean) =>
    download('/api/statutory/files/bank', { periodId, templateId, skipMissing }, 'bank.txt'),
  perkesoFile: (periodId: number) => download('/api/statutory/files/perkeso', { periodId }, 'perkeso.txt'),
};
