/**
 * Staff complaints, training and certificates, and room booking.
 *
 * One module for the three because they arrived together; the server keeps them in separate
 * route files. Every call is plain JSON over the session cookie except filing a complaint, which
 * is multipart because it carries files.
 */
import { api, ApiError } from './api';

// ---------------------------------------------------------------------------
// Complaints
// ---------------------------------------------------------------------------

export type ComplaintStatus = 'new' | 'in_review' | 'resolved' | 'dismissed';
export const COMPLAINT_STATUSES: ComplaintStatus[] = ['new', 'in_review', 'resolved', 'dismissed'];

export interface StaffRef {
  id: number;
  employeeNo: string;
  fullName: string;
  active?: boolean;
  department: { name: string } | null;
}

export interface ComplaintFile {
  id: number;
  displayName: string;
  mime: string;
  sizeBytes: number;
}

export interface ComplaintRow {
  id: number;
  refNo: string;
  subject: string;
  status: ComplaintStatus;
  anonymous: boolean;
  submittedOn: string;
  closedOn: string | null;
  lastActionAt: string | null;
  category: { name: string } | null;
  handler: { id: number; staff: { fullName: string } } | null;
  attachments: number;
}

export interface ComplaintAction {
  id: number;
  kind: 'note' | 'reply' | 'status' | 'message' | 'update';
  body: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  actorLabel: string;
  onDate: string;
  createdAt: string | null;
}

export interface ComplaintDetail {
  id: number;
  refNo: string;
  subject: string;
  description: string;
  anonymous: boolean;
  status: ComplaintStatus;
  submittedOn: string;
  closedOn: string | null;
  outcome: string | null;
  categoryId: number | null;
  category: { id: number; name: string } | null;
  complainant: StaffRef | null;
  accused: StaffRef | null;
  handlerAccountId: number | null;
  handler: { id: number; staff: { fullName: string } } | null;
  attachments: ComplaintFile[];
  actions: ComplaintAction[];
  accessLogs: Array<{ id: number; actorLabel: string; action: string; detail: string | null; createdAt: string }>;
  nextStatuses: ComplaintStatus[];
  assignable: Array<{ id: number; fullName: string }>;
  mayEdit: boolean;
}

export interface ComplaintCategory {
  id: number;
  name: string;
  active: boolean;
  sortOrder: number;
  used: number;
}

export interface ComplaintSettings {
  categories: ComplaintCategory[];
  handlers: Array<{ accountId: number; fullName: string; employeeNo: string; appointedAt: string; lacksScreen: boolean }>;
  candidates: Array<{ id: number; fullName: string; employeeNo: string; role: string }>;
  history: Array<{ id: number; accountLabel: string; action: 'appointed' | 'removed'; byLabel: string; createdAt: string }>;
  unhandled: number;
}

export interface OwnComplaintRow {
  id: number;
  refNo: string;
  subject: string;
  status: ComplaintStatus;
  submittedOn: string;
  closedOn: string | null;
  category: { name: string } | null;
}

export interface ComplainantView {
  id?: number;
  refNo: string;
  subject: string;
  description: string;
  category: string | null;
  accused: string | null;
  anonymous: boolean;
  status: ComplaintStatus;
  submittedOn: string;
  closedOn: string | null;
  outcome: string | null;
  attachments: ComplaintFile[];
  timeline: Array<{ kind: string; body: string | null; toStatus: string | null; onDate: string; fromComplainant: boolean }>;
}

export interface ComplaintFiling {
  subject: string;
  description: string;
  categoryId: number | null;
  accusedStaffId: number | null;
  anonymous: boolean;
  files: File[];
}

async function fileComplaint(input: ComplaintFiling): Promise<{ refNo: string; id?: number; followUpCode?: string }> {
  const form = new FormData();
  form.append('subject', input.subject);
  form.append('description', input.description);
  form.append('categoryId', input.categoryId === null ? '' : String(input.categoryId));
  form.append('accusedStaffId', input.accusedStaffId === null ? '' : String(input.accusedStaffId));
  form.append('anonymous', input.anonymous ? '1' : '0');
  /*
   * Every file goes under the same generic name. The browser would otherwise send the name the
   * file has on the device, which can say who took it; the server ignores it either way.
   */
  input.files.forEach((file, index) => form.append('file', file, `lampiran-${String(index + 1)}`));
  const response = await fetch('/api/saya/aduan', { method: 'POST', credentials: 'same-origin', body: form });
  const text = await response.text();
  const payload = text.length > 0 ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!response.ok) {
    throw new ApiError(
      response.status,
      typeof payload.error === 'string' ? payload.error : `Permintaan gagal (${String(response.status)})`,
    );
  }
  return payload as { refNo: string; id?: number; followUpCode?: string };
}

export const complaintApi = {
  // the complainant
  mine: () =>
    api.get<{
      categories: Array<{ id: number; name: string }>;
      items: OwnComplaintRow[];
      handlersAppointed: boolean;
      limits: { files: number; fileBytes: number };
    }>('/api/saya/aduan'),
  searchStaff: (q: string) =>
    api.get<{ items: StaffRef[] }>(`/api/saya/aduan/staf?q=${encodeURIComponent(q)}`).then((r) => r.items),
  file: fileComplaint,
  own: (id: number) => api.get<ComplainantView>(`/api/saya/aduan/${String(id)}`),
  ownFileUrl: (id: number, fileId: number) => `/api/saya/aduan/${String(id)}/lampiran/${String(fileId)}`,
  message: (id: number, body: string) => api.post<{ ok: true }>(`/api/saya/aduan/${String(id)}/mesej`, { body }),
  followUp: (code: string) => api.post<ComplainantView>('/api/saya/aduan/susulan', { code }),
  followUpMessage: (code: string, body: string) => api.post<{ ok: true }>('/api/saya/aduan/susulan/mesej', { code, body }),

  // handlers
  list: (query: { status?: ComplaintStatus; search?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.search) params.set('search', query.search);
    return api.get<{ isHandler: boolean; items: ComplaintRow[]; counts: Partial<Record<ComplaintStatus, number>> }>(
      `/api/aduan?${params.toString()}`,
    );
  },
  get: (id: number) => api.get<ComplaintDetail>(`/api/aduan/${String(id)}`),
  fileUrl: (id: number, fileId: number) => `/api/aduan/${String(id)}/lampiran/${String(fileId)}`,
  setStatus: (id: number, status: ComplaintStatus, outcome?: string) =>
    api.post<{ ok: true }>(`/api/aduan/${String(id)}/status`, { status, outcome: outcome ?? null }),
  act: (id: number, kind: 'note' | 'reply', body: string) =>
    api.post<{ ok: true }>(`/api/aduan/${String(id)}/tindakan`, { kind, body }),
  update: (id: number, input: { handlerAccountId?: number | null; accusedStaffId?: number | null; categoryId?: number | null }) =>
    api.patch<{ ok: true }>(`/api/aduan/${String(id)}`, input),

  // settings
  settings: () => api.get<ComplaintSettings>('/api/aduan/tetapan'),
  addCategory: (input: { name: string; active: boolean; sortOrder: number }) => api.post<ComplaintCategory>('/api/aduan/kategori', input),
  addDefaultCategories: () => api.post<{ added: number }>('/api/aduan/kategori/asas'),
  saveCategory: (id: number, input: { name: string; active: boolean; sortOrder: number }) =>
    api.put<ComplaintCategory>(`/api/aduan/kategori/${String(id)}`, input),
  removeCategory: (id: number) => api.delete<{ ok: true }>(`/api/aduan/kategori/${String(id)}`),
  appoint: (accountId: number) => api.post<{ ok: true }>('/api/aduan/pengendali', { accountId }),
  dismiss: (accountId: number) => api.delete<{ ok: true }>(`/api/aduan/pengendali/${String(accountId)}`),
};
