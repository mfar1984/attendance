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
// Expiry dates: passports, permits, probation, and the combined list
// ---------------------------------------------------------------------------

export type ExpiryState = 'valid' | 'expiring' | 'expired' | 'noExpiry';
export const EXPIRY_KINDS = ['passport', 'workPermit', 'visa', 'otherPermit', 'probation', 'insurance'] as const;
export type ExpiryKind = (typeof EXPIRY_KINDS)[number];
export type ExpiryRowKind = ExpiryKind | 'certificate';
export const PERMIT_KINDS = ['passport', 'workPermit', 'visa', 'other'] as const;
export type PermitKind = (typeof PERMIT_KINDS)[number];
export const PROBATION_STATUSES = ['onProbation', 'extended', 'confirmed', 'ended'] as const;
export type ProbationStatus = (typeof PROBATION_STATUSES)[number];

export interface ExpiryRow {
  kind: ExpiryRowKind;
  sourceId: number;
  staffId: number;
  label: string;
  expiresOn: string | null;
  state: ExpiryState;
  daysLeft: number | null;
  staff: StaffRef & { active: boolean };
}

export interface PermitRow {
  id: number;
  staffId: number;
  kind: PermitKind;
  numberMasked: string | null;
  issuer: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  documentId: number | null;
  document?: { id: number; title: string } | null;
  note: string | null;
  state: ExpiryState;
  daysLeft: number | null;
}

export interface PermitInput {
  kind: PermitKind;
  number?: string | null;
  issuer: string | null;
  issuedOn: string | null;
  expiresOn: string | null;
  documentId: number | null;
  note: string | null;
}

export interface Probation {
  id: number;
  staffId: number;
  startsOn: string | null;
  endsOn: string;
  originalEndsOn: string | null;
  status: ProbationStatus;
  confirmedOn: string | null;
  note: string | null;
  state: ExpiryState;
  daysLeft: number | null;
}

export type WarnDays = Record<ExpiryKind, number>;

export const expiryApi = {
  list: (filter: { staffId?: number; state?: 'due' | 'expired' | 'expiring' | 'valid' | 'all'; kind?: ExpiryRowKind } = {}) =>
    api.get<{
      items: ExpiryRow[];
      counts: { expired: number; expiring: number; valid: number };
      kinds: Partial<Record<ExpiryRowKind, number>>;
      warnDays: WarnDays;
      certificates: boolean;
    }>(`/api/rekod-staf/tarikh-tamat${query(filter)}`),
  settings: () => api.get<{ warnDays: WarnDays; certificateWarnDays: number }>('/api/rekod-staf/tarikh-tamat/tetapan'),
  saveSettings: (warnDays: WarnDays) => api.put<{ warnDays: WarnDays }>('/api/rekod-staf/tarikh-tamat/tetapan', { warnDays }),
  permits: (staffId: number) => api.get<{ items: PermitRow[] }>(`/api/rekod-staf/permit${query({ staffId })}`),
  addPermit: (staffId: number, input: PermitInput) => api.post<PermitRow>('/api/rekod-staf/permit', { staffId, ...input }),
  savePermit: (id: number, input: Partial<PermitInput>) => api.patch<PermitRow>(`/api/rekod-staf/permit/${String(id)}`, input),
  removePermit: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/permit/${String(id)}`),
  permitNumber: (id: number) => api.get<{ number: string | null }>(`/api/rekod-staf/permit/${String(id)}/nombor`),
  probation: (staffId: number) => api.get<{ probation: Probation | null }>(`/api/rekod-staf/percubaan/${String(staffId)}`),
  saveProbation: (staffId: number, input: { startsOn: string | null; endsOn: string; status: ProbationStatus; confirmedOn: string | null; note: string | null }) =>
    api.put<{ probation: Probation }>(`/api/rekod-staf/percubaan/${String(staffId)}`, input),
  removeProbation: (staffId: number) => api.delete<{ ok: true }>(`/api/rekod-staf/percubaan/${String(staffId)}`),
};

// ---------------------------------------------------------------------------
// Company assets
// ---------------------------------------------------------------------------

export const ASSET_CONDITIONS = ['new', 'good', 'fair', 'damaged'] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];
export const ASSET_STATUSES = ['active', 'retired', 'lost'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export type AssetFilter = AssetStatus | 'onLoan' | 'available' | 'overdue';

export interface AssetLoan {
  id: number;
  assetId: number;
  staffId: number;
  lentOn: string;
  dueOn: string | null;
  lentCondition: AssetCondition;
  lentNote: string | null;
  lentByLabel: string;
  returnedOn: string | null;
  returnCondition: AssetCondition | null;
  returnNote: string | null;
  receivedByLabel: string | null;
  overdue: boolean;
  staff?: StaffRef & { active: boolean };
  asset?: { id: number; tag: string; name: string; assetType: string };
}

export interface AssetRow {
  id: number;
  assetType: string;
  tag: string;
  name: string;
  serialNo: string | null;
  condition: AssetCondition;
  status: AssetStatus;
  note: string | null;
  loanCount: number;
  loan: AssetLoan | null;
}

export interface AssetInput {
  assetType: string;
  tag: string;
  name: string;
  serialNo: string | null;
  condition: AssetCondition;
  note: string | null;
  status?: AssetStatus;
}

export const assetApi = {
  list: (filter: { status?: AssetFilter; search?: string } = {}) =>
    api.get<{ items: AssetRow[]; counts: Record<'active' | 'onLoan' | 'available' | 'overdue' | 'retired' | 'lost', number>; leavers: number }>(
      `/api/rekod-staf/aset${query(filter)}`,
    ),
  add: (input: AssetInput) => api.post<AssetRow>('/api/rekod-staf/aset', input),
  save: (id: number, input: Partial<AssetInput>) => api.patch<AssetRow>(`/api/rekod-staf/aset/${String(id)}`, input),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/aset/${String(id)}`),
  history: (id: number) => api.get<{ asset: AssetRow; loans: AssetLoan[] }>(`/api/rekod-staf/aset/${String(id)}/sejarah`),
  leavers: () => api.get<{ items: AssetLoan[] }>('/api/rekod-staf/aset/belum-pulang'),
  loansOf: (staffId: number) => api.get<{ items: AssetLoan[] }>(`/api/rekod-staf/pinjaman${query({ staffId })}`),
  lend: (assetId: number, input: { staffId: number; lentOn: string; dueOn: string | null; condition: AssetCondition; note: string | null }) =>
    api.post<AssetLoan>(`/api/rekod-staf/aset/${String(assetId)}/pinjam`, input),
  giveBack: (loanId: number, input: { returnedOn: string; condition: AssetCondition; note: string | null }) =>
    api.post<AssetLoan>(`/api/rekod-staf/pinjaman/${String(loanId)}/pulang`, input),
};

// ---------------------------------------------------------------------------
// Insurance
// ---------------------------------------------------------------------------

export const INSURANCE_KINDS = ['medical', 'hospitalisation', 'life', 'personalAccident', 'workerCompensation', 'other'] as const;
export type InsuranceKind = (typeof INSURANCE_KINDS)[number];

export interface Beneficiary {
  name: string;
  relationship: string | null;
  role: 'beneficiary' | 'dependant';
}

export interface InsuranceRow {
  id: number;
  staffId: number;
  insurer: string;
  policyNo: string;
  kind: InsuranceKind;
  coverage: string | null;
  startsOn: string;
  endsOn: string | null;
  beneficiaries: Beneficiary[] | null;
  note: string | null;
  state: ExpiryState;
  daysLeft: number | null;
  staff?: StaffRef & { active: boolean };
}

export interface InsuranceInput {
  insurer: string;
  policyNo: string;
  kind: InsuranceKind;
  coverage: string | null;
  startsOn: string;
  endsOn: string | null;
  beneficiaries: Beneficiary[];
  note: string | null;
}

export const insuranceApi = {
  list: (filter: { staffId?: number; search?: string } = {}) => api.get<{ items: InsuranceRow[] }>(`/api/rekod-staf/insurans${query(filter)}`),
  add: (staffId: number, input: InsuranceInput) => api.post<InsuranceRow>('/api/rekod-staf/insurans', { staffId, ...input }),
  save: (id: number, input: Partial<InsuranceInput>) => api.patch<InsuranceRow>(`/api/rekod-staf/insurans/${String(id)}`, input),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/insurans/${String(id)}`),
};

// ---------------------------------------------------------------------------
// Rank and salary history
// ---------------------------------------------------------------------------

export const CAREER_KINDS = ['start', 'promotion', 'increment', 'transfer', 'regrade', 'demotion', 'correction', 'other'] as const;
export type CareerKind = (typeof CAREER_KINDS)[number];

export interface CareerEntry {
  id: number;
  staffId: number;
  effectiveOn: string;
  kind: CareerKind;
  position: string | null;
  grade: string | null;
  source: 'auto' | 'manual';
  note: string | null;
  createdByLabel: string;
  createdAt: string;
  hasSalary: boolean;
  /** Only with the salary permission. */
  basicSalary?: number | null;
  previousSalary?: number | null;
  change?: { amount: number; percent: number | null } | null;
}

export interface CareerInput {
  effectiveOn: string;
  kind: CareerKind;
  position: string | null;
  grade: string | null;
  basicSalary?: number | null;
  previousSalary?: number | null;
  note: string | null;
}

export const careerApi = {
  list: (staffId: number) =>
    api.get<{ items: CareerEntry[]; current: { position: string | null; grade: string | null }; salary: boolean }>(`/api/rekod-staf/kerjaya${query({ staffId })}`),
  add: (staffId: number, input: CareerInput) => api.post<CareerEntry>('/api/rekod-staf/kerjaya', { staffId, ...input }),
  save: (id: number, input: Partial<CareerInput>) => api.patch<CareerEntry>(`/api/rekod-staf/kerjaya/${String(id)}`, input),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/kerjaya/${String(id)}`),
};

// ---------------------------------------------------------------------------
// Announcements, memos and policies
// ---------------------------------------------------------------------------

export const ANNOUNCEMENT_KINDS = ['announcement', 'memo', 'policy'] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];
export type AnnouncementStatus = 'draft' | 'published' | 'archived';

export interface AckCounts {
  audience: number;
  acknowledged: number;
  rate: number | null;
}

export interface AnnouncementRow {
  id: number;
  kind: AnnouncementKind;
  title: string;
  body?: string;
  audience: 'all' | 'selected';
  requiresAck: boolean;
  status: AnnouncementStatus;
  expiresOn: string | null;
  attachmentName: string | null;
  attachmentBytes: number | null;
  publishedAt: string | null;
  publishedByLabel: string | null;
  archivedAt: string | null;
  createdByLabel: string;
  createdAt: string;
  targets: Array<{ departmentId: number | null; locationId: number | null }>;
  acks: AckCounts | null;
}

export interface AnnouncementInput {
  kind: AnnouncementKind;
  title: string;
  body: string;
  audience: 'all' | 'selected';
  departmentIds: number[];
  locationIds: number[];
  requiresAck: boolean;
  expiresOn: string | null;
}

export interface AckPerson extends StaffRef {
  acknowledgedAt: string | null;
}

export interface OwnAnnouncement {
  id: number;
  kind: AnnouncementKind;
  title: string;
  body: string;
  requiresAck: boolean;
  expiresOn: string | null;
  attachmentName: string | null;
  attachmentBytes: number | null;
  publishedAt: string;
  publishedByLabel: string | null;
  acknowledgedAt: string | null;
}

export const announcementApi = {
  list: (status?: AnnouncementStatus) =>
    api.get<{
      items: AnnouncementRow[];
      counts: Partial<Record<AnnouncementStatus, number>>;
      departments: Array<{ id: number; name: string }>;
      locations: Array<{ id: number; name: string }>;
      limits: { fileBytes: number };
    }>(`/api/rekod-staf/pengumuman${query({ status })}`),
  get: (id: number) => api.get<AnnouncementRow>(`/api/rekod-staf/pengumuman/${String(id)}`),
  add: (input: AnnouncementInput) => api.post<AnnouncementRow>('/api/rekod-staf/pengumuman', input),
  save: (id: number, input: AnnouncementInput) => api.patch<AnnouncementRow>(`/api/rekod-staf/pengumuman/${String(id)}`, input),
  remove: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/pengumuman/${String(id)}`),
  publish: (id: number) => api.post<AnnouncementRow>(`/api/rekod-staf/pengumuman/${String(id)}/terbit`, {}),
  archive: (id: number) => api.post<AnnouncementRow>(`/api/rekod-staf/pengumuman/${String(id)}/arkib`, {}),
  attach: (id: number, file: File) => sendForm<{ ok: true }>(`/api/rekod-staf/pengumuman/${String(id)}/lampiran`, {}, file),
  detach: (id: number) => api.delete<{ ok: true }>(`/api/rekod-staf/pengumuman/${String(id)}/lampiran`),
  fileUrl: (id: number) => `/api/rekod-staf/pengumuman/${String(id)}/lampiran`,
  acks: (id: number, status: 'sudah' | 'belum', search?: string) =>
    api.get<{ counts: AckCounts; total: number; items: AckPerson[] }>(`/api/rekod-staf/pengumuman/${String(id)}/pengesahan${query({ status, search })}`),
};

export const myAnnouncementApi = {
  list: () => api.get<{ items: OwnAnnouncement[]; pending: number }>('/api/saya/pengumuman'),
  acknowledge: (id: number) => api.post<{ acknowledgedAt: string }>(`/api/saya/pengumuman/${String(id)}/baca`, {}),
  fileUrl: (id: number) => `/api/saya/pengumuman/${String(id)}/lampiran`,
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

export interface OwnLoan {
  id: number;
  lentOn: string;
  dueOn: string | null;
  lentCondition: AssetCondition;
  returnedOn: string | null;
  returnCondition: AssetCondition | null;
  overdue: boolean;
  asset: { tag: string; name: string; assetType: string; serialNo: string | null };
}

export interface OwnRecords {
  documents: OwnDocument[];
  assets: OwnLoan[];
  insurances: Array<Omit<InsuranceRow, 'staffId' | 'note' | 'staff'>>;
  career: Array<Omit<CareerEntry, 'createdByLabel'>>;
  expiries: {
    warnDays: WarnDays;
    items: Array<Omit<ExpiryRow, 'staff' | 'staffId'>>;
    permits: Array<Omit<PermitRow, 'staffId' | 'documentId' | 'note'>>;
    probation: { startsOn: string | null; endsOn: string; status: ProbationStatus; confirmedOn: string | null } | null;
  };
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
