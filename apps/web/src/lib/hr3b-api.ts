/**
 * Offer letters, joining/leaving checklists and the organisation chart.
 *
 * One module for the three because each is small and they arrived together; the server keeps
 * them in separate route files.
 */
import { api } from './api';

// ---------------------------------------------------------------------------
// Offer letters
// ---------------------------------------------------------------------------

export type OfferStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'withdrawn';
export type OfferDisplayStatus = OfferStatus | 'expired';

export interface OfferTemplate {
  id: number;
  name: string;
  subject: string;
  body: string;
  active: boolean;
  updatedAt: string;
}

export interface OfferTemplateInput {
  name: string;
  subject: string;
  body: string;
  active: boolean;
}

export interface OfferLetter {
  id: number;
  letterNo: string;
  applicantId: number | null;
  templateId: number | null;
  departmentId: number | null;
  candidateName: string;
  candidateEmail: string | null;
  position: string;
  offeredSalary: number;
  startDate: string;
  expiresOn: string;
  subject: string;
  body: string;
  status: OfferStatus;
  displayStatus: OfferDisplayStatus;
  hasLink: boolean;
  sentAt: string | null;
  sentTo: string | null;
  respondedAt: string | null;
  responseNote: string | null;
  withdrawnAt: string | null;
  createdAt: string;
  department: { id: number; name: string } | null;
  applicant: { id: number; applicantNo: string; fullName: string; status: string } | null;
  template: { id: number; name: string } | null;
}

export interface OfferLetterDetail extends OfferLetter {
  rendered: { subject: string; body: string };
}

export interface OfferLetterInput {
  applicantId?: number | null;
  templateId?: number | null;
  departmentId?: number | null;
  candidateName: string;
  candidateEmail?: string | null;
  position: string;
  offeredSalary: number;
  startDate: string;
  expiresOn: string;
  subject?: string;
  body?: string;
}

export interface OfferCandidate {
  id: number;
  applicantNo: string;
  fullName: string;
  email: string | null;
  status: string;
  posting: {
    title: string;
    salaryMin: string | null;
    department: { id: number; name: string } | null;
  };
}

/** What the candidate's link shows. */
export type PublicOffer =
  | { state: 'withdrawn' | 'expired' | 'notSent'; organisation: string; letterNo: string }
  | {
      state: 'open' | 'accepted' | 'declined';
      organisation: string;
      letterNo: string;
      candidateName: string;
      position: string;
      department: string | null;
      offeredSalary: number;
      startDate: string;
      expiresOn: string;
      respondedAt: string | null;
      subject: string;
      body: string;
    };

export const offerApi = {
  templates: () =>
    api.get<{
      items: OfferTemplate[];
      placeholders: string[];
      starter: { name: string; subject: string; body: string };
    }>('/api/hr/offer-templates'),
  createTemplate: (body: OfferTemplateInput) => api.post<OfferTemplate>('/api/hr/offer-templates', body),
  updateTemplate: (id: number, body: OfferTemplateInput) =>
    api.put<OfferTemplate>(`/api/hr/offer-templates/${id}`, body),
  deleteTemplate: (id: number) => api.delete<{ ok: true }>(`/api/hr/offer-templates/${id}`),

  list: (query: { search?: string; status?: OfferDisplayStatus }) => {
    const params = new URLSearchParams();
    if (query.search) params.set('search', query.search);
    if (query.status) params.set('status', query.status);
    return api.get<{ items: OfferLetter[]; counts: Partial<Record<OfferDisplayStatus, number>> }>(
      `/api/hr/offer-letters?${params.toString()}`,
    );
  },
  candidates: (search: string) =>
    api.get<{ items: OfferCandidate[] }>(`/api/hr/offer-letters/candidates?search=${encodeURIComponent(search)}`),
  get: (id: number) => api.get<OfferLetterDetail>(`/api/hr/offer-letters/${id}`),
  create: (body: OfferLetterInput) => api.post<{ id: number; letterNo: string }>('/api/hr/offer-letters', body),
  update: (id: number, body: OfferLetterInput) => api.put<{ ok: true }>(`/api/hr/offer-letters/${id}`, body),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/hr/offer-letters/${id}`),
  send: (id: number, channel: 'email' | 'manual') =>
    api.post<{ ok: true; channel: 'email' | 'manual'; link?: string }>(`/api/hr/offer-letters/${id}/send`, {
      channel,
    }),
  withdraw: (id: number, reason?: string) =>
    api.post<{ ok: true }>(`/api/hr/offer-letters/${id}/withdraw`, reason ? { reason } : {}),
  pdfUrl: (id: number) => `/api/hr/offer-letters/${id}/pdf`,

  publicView: (token: string) => api.get<PublicOffer>(`/api/tawaran/${encodeURIComponent(token)}`),
  publicAnswer: (token: string, answer: 'accept' | 'decline', note?: string) =>
    api.post<{ ok: true; state: 'accepted' | 'declined' }>(`/api/tawaran/${encodeURIComponent(token)}/jawapan`, {
      answer,
      ...(note ? { note } : {}),
    }),
  publicPdfUrl: (token: string) => `/api/tawaran/${encodeURIComponent(token)}/pdf`,
};

// ---------------------------------------------------------------------------
// Checklists
// ---------------------------------------------------------------------------

export type ChecklistKind = 'onboarding' | 'offboarding';
export type ChecklistStatus = 'open' | 'completed' | 'cancelled';
export type TaskStatus = 'pending' | 'done' | 'skipped';

export interface AccountRef {
  id: number;
  email: string;
  staff: { fullName: string; employeeNo: string };
}

export interface ChecklistTemplateItem {
  id?: number;
  title: string;
  detail: string | null;
  assigneeAccountId: number | null;
  dueOffsetDays: number;
  assignee?: AccountRef | null;
}

export interface ChecklistTemplate {
  id: number;
  name: string;
  kind: ChecklistKind;
  active: boolean;
  items: ChecklistTemplateItem[];
}

export interface ChecklistTemplateInput {
  name: string;
  kind: ChecklistKind;
  active: boolean;
  items: Array<{ title: string; detail: string | null; assigneeAccountId: number | null; dueOffsetDays: number }>;
}

export interface ChecklistRow {
  id: number;
  kind: ChecklistKind;
  title: string;
  referenceDate: string;
  status: ChecklistStatus;
  note: string | null;
  staff: { id: number; employeeNo: string; fullName: string; department: { name: string } | null };
  progress: { done: number; total: number };
  overdue: number;
  myPending: number;
}

export interface ChecklistTask {
  id: number;
  sortOrder: number;
  title: string;
  detail: string | null;
  assigneeAccountId: number | null;
  dueOn: string | null;
  status: TaskStatus;
  note: string | null;
  doneAt: string | null;
  overdue: boolean;
  assignee: AccountRef | null;
}

export interface ChecklistDetail {
  id: number;
  kind: ChecklistKind;
  title: string;
  referenceDate: string;
  status: ChecklistStatus;
  note: string | null;
  completedAt: string | null;
  staff: { id: number; employeeNo: string; fullName: string; active: boolean; department: { name: string } | null };
  template: { id: number; name: string } | null;
  tasks: ChecklistTask[];
  progress: { done: number; total: number };
}

export interface ChecklistStaff {
  id: number;
  employeeNo: string;
  fullName: string;
  active: boolean;
  hireDate: string | null;
  department: { name: string } | null;
}

export const checklistApi = {
  templates: () => api.get<{ items: ChecklistTemplate[] }>('/api/checklist-templates'),
  createTemplate: (body: ChecklistTemplateInput) => api.post<{ id: number }>('/api/checklist-templates', body),
  updateTemplate: (id: number, body: ChecklistTemplateInput) =>
    api.put<{ ok: true }>(`/api/checklist-templates/${id}`, body),
  deleteTemplate: (id: number) => api.delete<{ ok: true }>(`/api/checklist-templates/${id}`),
  assignees: () =>
    api.get<{ items: Array<AccountRef & { role: { name: string } }> }>('/api/checklists/assignees'),
  searchStaff: (query: string) =>
    api.get<ChecklistStaff[]>(`/api/checklists/staff-search?q=${encodeURIComponent(query)}`),

  list: (query: { kind?: ChecklistKind; status?: ChecklistStatus; mine?: boolean; search?: string }) => {
    const params = new URLSearchParams();
    if (query.kind) params.set('kind', query.kind);
    if (query.status) params.set('status', query.status);
    if (query.mine) params.set('mine', '1');
    if (query.search) params.set('search', query.search);
    return api.get<{ items: ChecklistRow[] }>(`/api/checklists?${params.toString()}`);
  },
  get: (id: number) => api.get<ChecklistDetail>(`/api/checklists/${id}`),
  start: (body: { staffId: number; templateId: number; referenceDate: string; note?: string }) =>
    api.post<{ id: number }>('/api/checklists', body),
  addTask: (id: number, body: { title: string; assigneeAccountId: number | null; dueOn: string | null }) =>
    api.post<{ ok: true }>(`/api/checklists/${id}/tasks`, body),
  updateTask: (
    taskId: number,
    body: { status?: TaskStatus; note?: string | null; assigneeAccountId?: number | null; dueOn?: string | null },
  ) => api.patch<{ ok: true; checklistStatus: ChecklistStatus }>(`/api/checklists/tasks/${taskId}`, body),
  cancel: (id: number) => api.post<{ ok: true }>(`/api/checklists/${id}/cancel`),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/checklists/${id}`),
};

// ---------------------------------------------------------------------------
// Organisation chart
// ---------------------------------------------------------------------------

export interface OrgChartNode {
  id: number;
  employeeNo: string;
  fullName: string;
  reportsToId: number | null;
  departmentId: number | null;
  department: { id: number; name: string } | null;
}

export const orgChartApi = {
  load: (departmentId?: number) =>
    api.get<{ nodes: OrgChartNode[]; unlinked: number; total: number }>(
      `/api/staff/org-chart${departmentId ? `?departmentId=${departmentId}` : ''}`,
    ),
  setManager: (staffId: number, reportsToId: number | null) =>
    api.put<{ ok: true }>(`/api/staff/${staffId}/reports-to`, { reportsToId }),
};
