/**
 * Staff records: documents, expiry dates, company assets, insurance, rank and salary history,
 * announcements. Plain JSON over the session cookie, except the two uploads, which are multipart.
 */
import { api, ApiError } from './api';

export interface StaffRef {
  id: number;
  employeeNo: string;
  fullName: string;
  active?: boolean;
  department: { name: string } | null;
}

/** Sends one file with its fields. The file goes under a generic name: the server ignores it anyway. */
async function sendForm<T>(url: string, fields: Record<string, string>, file: File | null): Promise<T> {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  if (file !== null) form.append('file', file, 'fail');
  const response = await fetch(url, { method: 'POST', credentials: 'same-origin', body: form });
  const text = await response.text();
  let payload: Record<string, unknown> = {};
  try {
    payload = text.length > 0 ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    payload = {};
  }
  if (!response.ok) {
    throw new ApiError(response.status, typeof payload.error === 'string' ? payload.error : `Permintaan gagal (${String(response.status)})`);
  }
  return payload as T;
}

function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text.length > 0 ? `?${text}` : '';
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export const DOCUMENT_CATEGORIES = ['ic', 'passport', 'permit', 'contract', 'certificate', 'letter', 'medical', 'other'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export interface StaffDocumentRow {
  id: number;
  staffId: number;
  category: DocumentCategory;
  title: string;
  mime: string;
  sizeBytes: number;
  visibleToStaff: boolean;
  note: string | null;
  uploadedByLabel: string;
  createdAt: string;
  updatedAt: string;
  staff?: StaffRef & { active: boolean };
}

export interface DocumentLogRow {
  id: number;
  documentId?: number | null;
  documentLabel?: string;
  actorLabel: string;
  action: 'upload' | 'update' | 'view' | 'download' | 'delete' | 'selfView';
  createdAt: string;
}

export interface DocumentUpload {
  staffId: number;
  category: DocumentCategory;
  title: string;
  visibleToStaff: boolean;
  note: string;
}

export const documentApi = {
  list: (filter: { staffId?: number; category?: DocumentCategory; search?: string } = {}) =>
    api.get<{ items: StaffDocumentRow[]; counts: Partial<Record<DocumentCategory, number>>; limits: { fileBytes: number } }>(
      `/api/rekod-staf/dokumen${query(filter)}`,
    ),
  upload: (input: DocumentUpload, file: File) =>
    sendForm<StaffDocumentRow>(
      '/api/rekod-staf/dokumen',
      {
        staffId: String(input.staffId),
        category: input.category,
        title: input.title,
        visibleToStaff: input.visibleToStaff ? '1' : '0',
        note: input.note,
      },
      file,
    ),
  save: (id: number, input: { title?: string; category?: DocumentCategory; visibleToStaff?: boolean; note?: string | null }) =>
    api.patch<StaffDocumentRow>(`/api/rekod-staf/dokumen/${String(id)}`, input),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/dokumen/${String(id)}`),
  log: (id: number) => api.get<{ items: DocumentLogRow[] }>(`/api/rekod-staf/dokumen/${String(id)}/log`),
  staffLog: (staffId: number) => api.get<{ items: DocumentLogRow[] }>(`/api/rekod-staf/dokumen/log-staf/${String(staffId)}`),
  fileUrl: (id: number, download = false) => `/api/rekod-staf/dokumen/${String(id)}/fail${download ? '?muat=1' : ''}`,
};

export const staffRecordApi = {
  searchStaff: async (q: string): Promise<Array<StaffRef & { active: boolean }>> =>
    (await api.get<{ items: Array<StaffRef & { active: boolean }> }>(`/api/rekod-staf/staf${query({ q })}`)).items,
};

// ---------------------------------------------------------------------------
// Self service
// ---------------------------------------------------------------------------

export interface OwnDocument {
  id: number;
  category: DocumentCategory;
  title: string;
  mime: string;
  sizeBytes: number;
  createdAt: string;
}

export interface OwnRecords {
  documents: OwnDocument[];
}

export const myRecordApi = {
  get: () => api.get<OwnRecords>('/api/saya/rekod'),
  documentUrl: (id: number) => `/api/saya/rekod/dokumen/${String(id)}/fail`,
};

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${String(Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
