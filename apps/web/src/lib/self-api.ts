import { ApiError, api } from './api';

/**
 * The staff menu's calls: a person's own attendance, applications, payslips and self-assessment.
 *
 * Every route is under `/api/saya/*` and works on the session's own staff record. No call here
 * sends a staff id: the server would ignore it, and leaving it out keeps this client from looking
 * as though it could choose whose data it reads.
 */

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'paid';

export interface OwnLeave {
  id: number;
  typeName: string;
  fromDate: string;
  toDate: string;
  days: number;
  halfDay: 'am' | 'pm' | null;
  status: RequestStatus;
  reason: string | null;
  decisionNote: string | null;
  hasDocument: boolean;
  requiresDocument: boolean;
  createdAt: string;
}

export interface OwnOvertime {
  id: number;
  requestNo: string;
  workDate: string;
  requestedMinutes: number;
  dayType: string;
  amount: number | null;
  task: string;
  status: RequestStatus;
  decisionNote: string | null;
  createdAt: string;
}

export interface OwnClaim {
  id: number;
  requestNo: string;
  typeName: string;
  incurredOn: string;
  amount: number;
  approvedAmount: number | null;
  itemCount: number;
  receiptRequired: boolean;
  receiptsMissing: number;
  status: RequestStatus;
  decisionNote: string | null;
  createdAt: string;
}

export interface OwnExpense {
  id: number;
  requestNo: string;
  categoryName: string;
  incurredOn: string;
  amount: number;
  approvedAmount: number | null;
  payee: string;
  hasReceipt: boolean;
  status: RequestStatus;
  decisionNote: string | null;
  createdAt: string;
}

export interface OwnApplications {
  leave: OwnLeave[];
  overtime: OwnOvertime[];
  claims: OwnClaim[];
  expenses: OwnExpense[];
  generatedAt: string;
}

export interface ApplicationChoices {
  today: string;
  maxUploadBytes: number;
  genderMissing: boolean;
  /** Limited to one gender while this person's gender is not recorded: shown, not selectable. */
  genderPending: Array<{ id: number; code: string; name: string }>;
  leaveTypes: Array<{
    id: number;
    code: string;
    name: string;
    paid: boolean;
    allowHalfDay: boolean;
    allowBackdated: boolean;
    requiresDocument: boolean;
    requiresApproval: boolean;
    countedIn: string;
  }>;
  claimTypes: Array<{
    id: number;
    code: string;
    name: string;
    ratePerUnit: number | null;
    unitLabel: string | null;
    maxAmount: number | null;
    requiresReceipt: boolean;
  }>;
  expenseCategories: Array<{ id: number; code: string; name: string; maxAmount: number | null }>;
  overtime: { hasSalary: boolean; active: boolean; monthCapMinutes: number };
}

export interface LeaveQuote {
  days: number;
  restDays: number;
  holidays: number;
  totalDays: number;
  halfDay: 'am' | 'pm' | null;
  annualDays: number;
  taken: number;
  pending: number;
  remaining: number | null;
  wouldExceed: boolean;
  overlaps: Array<{ id: number; fromDate: string; toDate: string; status: RequestStatus }>;
  backdated: boolean;
  allowBackdated: boolean;
  type: { id: number; name: string; allowHalfDay: boolean; requiresDocument: boolean; requiresApproval: boolean };
}

export interface LeaveBalance {
  type: { id: number; code: string; name: string; paid: boolean };
  annualDays: number;
  taken: number;
  pending: number;
  remaining: number | null;
  /** Limited to one gender and the person's gender is not recorded: ask HR, cannot apply yet. */
  genderPending: boolean;
}

export interface OvertimeQuote {
  workDate: string;
  hasSalary: boolean;
  measuredMinutes: number;
  monthMinutes: number;
  monthCapMinutes: number;
  dayType: string;
  holidayName: string | null;
  multiplier: number;
  estimate: number | null;
}

export interface OwnClaimDetail {
  id: number;
  requestNo: string;
  typeName: string;
  unitLabel: string | null;
  receiptRequired: boolean;
  status: RequestStatus;
  items: Array<{
    id: number;
    incurredOn: string;
    description: string;
    category: string | null;
    quantity: number | null;
    amount: number;
    hasReceipt: boolean;
  }>;
}

export interface OwnPayslipRow {
  id: number;
  payslipNo: string;
  periodCode: string;
  periodName: string;
  periodStatus: 'paid' | 'closed';
  paymentDate: string;
  gross: number;
  totalDeductions: number;
  netPay: number;
}

export interface OwnPayslip {
  id: number;
  payslipNo: string;
  period: { code: string; name: string; status: string; paymentDate: string };
  staff: { employeeNo: string; fullName: string; departmentName: string | null };
  earnings: {
    basicSalary: number;
    allowanceAmount: number;
    overtimeAmount: number;
    bonusAmount: number;
    commissionAmount: number;
    gross: number;
  };
  deductions: {
    epfEmployee: number;
    socsoEmployee: number;
    eisEmployee: number;
    lindungEmployee: number;
    taxDeduction: number;
    loanDeduction: number;
    advanceDeduction: number;
    otherDeductions: number;
    unpaidLeaveDays: number;
    unpaidLeaveDeduction: number;
    totalDeductions: number;
  };
  reimbursementAmount: number;
  netPay: number;
  employer: { epfEmployer: number; socsoEmployer: number; eisEmployer: number };
  attendance: {
    scheduledDays: number;
    presentDays: number;
    absentDays: number;
    leaveDays: number;
    overtimeMinutes: number;
  };
  lines: Array<{ kind: string; label: string; amount: number }>;
}

export interface OwnAppraisalRow {
  id: number;
  periodCode: string;
  periodName: string;
  periodStatus: string;
  dueOn: string;
  templateName: string;
  lineCount: number;
  selfStatus: 'draft' | 'submitted' | null;
  selfSubmittedAt: string | null;
  editable: boolean;
}

export interface OwnAppraisal {
  id: number;
  periodName: string;
  dueOn: string;
  templateName: string;
  scoreMax: number;
  selfStatus: 'draft' | 'submitted' | null;
  selfSubmittedAt: string | null;
  editable: boolean;
  lockedReason: string | null;
  selfTotal: number | null;
  items: Array<{
    scoreId: number;
    competencyName: string;
    description: string | null;
    weight: number;
    selfScore: number | null;
    selfComment: string | null;
  }>;
}

export interface AttendanceSummary {
  dari: string;
  hingga: string;
  [key: string]: unknown;
}

/** Posts one file as multipart. The browser sets the boundary; the server checks the bytes. */
async function postFile(path: string, file: File): Promise<{ ok: true; contentType: string }> {
  const form = new FormData();
  form.append('file', file);
  const response = await fetch(path, { method: 'POST', credentials: 'same-origin', body: form });
  const text = await response.text();
  const payload = text.length > 0 ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof payload.error === 'string' ? payload.error : `Permintaan gagal (${String(response.status)})`,
    );
  }
  return payload as { ok: true; contentType: string };
}

export const selfApi = {
  applications: () => api.get<OwnApplications>('/api/saya/permohonan'),
  choices: () => api.get<ApplicationChoices>('/api/saya/permohonan/pilihan'),

  leaveBalances: (year?: number) =>
    api.get<{ year: number; balances: LeaveBalance[] }>(
      `/api/saya/cuti/baki${year === undefined ? '' : `?year=${String(year)}`}`,
    ),
  leaveQuote: (input: { leaveTypeId: number; from: string; to: string; halfDay?: 'am' | 'pm' }) => {
    const query = new URLSearchParams({
      leaveTypeId: String(input.leaveTypeId),
      from: input.from,
      to: input.to,
      ...(input.halfDay ? { halfDay: input.halfDay } : {}),
    });
    return api.get<LeaveQuote>(`/api/saya/cuti/sebut-harga?${query.toString()}`);
  },
  submitLeave: (input: {
    leaveTypeId: number;
    fromDate: string;
    toDate: string;
    reason: string;
    remarks?: string;
    halfDay?: 'am' | 'pm' | null;
  }) => api.post<{ id: number; days: number; status: RequestStatus }>('/api/saya/cuti', input),
  cancelLeave: (id: number, note?: string) =>
    api.post<{ id: number }>(`/api/saya/cuti/${String(id)}/batal`, { note: note ?? '' }),
  leaveDocumentUrl: (id: number) => `/api/saya/cuti/${String(id)}/dokumen`,
  uploadLeaveDocument: (id: number, file: File) => postFile(`/api/saya/cuti/${String(id)}/dokumen`, file),

  overtimeQuote: (workDate: string) =>
    api.get<OvertimeQuote>(`/api/saya/lebih-masa/sebut-harga?workDate=${encodeURIComponent(workDate)}`),
  submitOvertime: (input: { workDate: string; requestedMinutes: number; task: string; reason: string }) =>
    api.post<{ id: number; requestNo: string }>('/api/saya/lebih-masa', input),
  cancelOvertime: (id: number) => api.post<{ ok: true }>(`/api/saya/lebih-masa/${String(id)}/batal`),

  submitClaim: (input: {
    claimTypeId: number;
    incurredOn: string;
    description: string;
    items: Array<{ incurredOn: string; description: string; quantity?: number; amount?: number }>;
  }) => api.post<{ id: number; requestNo: string; amount: number; itemIds: number[] }>('/api/saya/tuntutan', input),
  claim: (id: number) => api.get<OwnClaimDetail>(`/api/saya/tuntutan/${String(id)}`),
  cancelClaim: (id: number) => api.post<{ ok: true }>(`/api/saya/tuntutan/${String(id)}/batal`),
  claimReceiptUrl: (lineId: number) => `/api/saya/tuntutan/baris/${String(lineId)}/resit`,
  uploadClaimReceipt: (lineId: number, file: File) =>
    postFile(`/api/saya/tuntutan/baris/${String(lineId)}/resit`, file),

  submitExpense: (input: {
    categoryId: number;
    incurredOn: string;
    amount: number;
    payee: string;
    description: string;
  }) => api.post<{ id: number; requestNo: string; amount: number }>('/api/saya/perbelanjaan', input),
  cancelExpense: (id: number) => api.post<{ ok: true }>(`/api/saya/perbelanjaan/${String(id)}/batal`),
  expenseReceiptUrl: (id: number) => `/api/saya/perbelanjaan/${String(id)}/resit`,
  uploadExpenseReceipt: (id: number, file: File) =>
    postFile(`/api/saya/perbelanjaan/${String(id)}/resit`, file),

  payslips: () => api.get<{ rows: OwnPayslipRow[] }>('/api/saya/slip-gaji'),
  payslip: (id: number) => api.get<OwnPayslip>(`/api/saya/slip-gaji/${String(id)}`),

  appraisals: () => api.get<{ rows: OwnAppraisalRow[] }>('/api/saya/penilaian'),
  appraisal: (id: number) => api.get<OwnAppraisal>(`/api/saya/penilaian/${String(id)}`),
  saveAppraisal: (id: number, scores: Array<{ scoreId: number; score: number | null; comment: string }>) =>
    api.put<{ ok: true }>(`/api/saya/penilaian/${String(id)}`, { scores }),
  submitAppraisal: (id: number) =>
    api.post<{ ok: true; selfTotal: number | null }>(`/api/saya/penilaian/${String(id)}/hantar`),
};
