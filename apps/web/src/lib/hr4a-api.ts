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

// ---------------------------------------------------------------------------
// Training
// ---------------------------------------------------------------------------

export type SessionStatus = 'scheduled' | 'completed' | 'cancelled';
export type AttendanceStatus = 'registered' | 'attended' | 'absent' | 'excused';
export type CertificateState = 'valid' | 'expiring' | 'expired' | 'noExpiry';

export interface TrainingCourse {
  id: number;
  title: string;
  provider: string | null;
  description: string | null;
  certificateMonths: number | null;
  active: boolean;
  sessions: number;
  certificates: number;
}

export interface CourseInput {
  title: string;
  provider: string | null;
  description: string | null;
  certificateMonths: number | null;
  active: boolean;
}

export interface TrainingSessionRow {
  id: number;
  courseId: number;
  startsOn: string;
  endsOn: string;
  location: string | null;
  trainer: string | null;
  capacity: number | null;
  status: SessionStatus;
  note: string | null;
  course: { id: number; title: string; provider: string | null };
  registered: number;
  attended: number;
  seatsLeft: number | null;
  certificates: number;
}

export interface SessionInput {
  courseId: number;
  startsOn: string;
  endsOn: string;
  location: string | null;
  trainer: string | null;
  capacity: number | null;
  note: string | null;
  status: SessionStatus;
}

export interface TrainingSessionDetail extends Omit<TrainingSessionRow, 'registered' | 'attended' | 'certificates' | 'course'> {
  course: { id: number; title: string; provider: string | null; certificateMonths: number | null };
  attendees: Array<{ id: number; staffId: number; status: AttendanceStatus; staff: StaffRef; certificate: boolean }>;
  pendingCertificates: number;
  expiryPreview: string | null;
}

export interface CertificateRow {
  id: number;
  staffId: number;
  courseId: number | null;
  sessionId: number | null;
  title: string;
  certificateNo: string | null;
  issuer: string | null;
  issuedOn: string;
  expiresOn: string | null;
  note: string | null;
  staff: StaffRef;
  course: { id: number; title: string } | null;
  state: CertificateState;
  daysLeft: number | null;
}

export interface CertificateInput {
  staffId: number;
  courseId: number | null;
  title: string;
  certificateNo: string | null;
  issuer: string | null;
  issuedOn: string;
  expiresOn: string | null;
  note: string | null;
}

export interface TrainingReport {
  from: string;
  to: string;
  courses: Array<{
    courseId: number;
    title: string;
    sessions: number;
    registered: number;
    attended: number;
    absent: number;
    excused: number;
    rate: number | null;
    people: number;
  }>;
  totals: { sessions: number; registered: number; attended: number; rate: number | null; people: number };
  certificates: Record<CertificateState, number> | null;
}

export interface OwnTraining {
  warnDays: number;
  sessions: Array<{
    id: number;
    startsOn: string;
    endsOn: string;
    location: string | null;
    trainer: string | null;
    sessionStatus: SessionStatus;
    status: AttendanceStatus;
    course: { title: string; provider: string | null };
  }>;
  certificates: Array<{
    id: number;
    title: string;
    certificateNo: string | null;
    issuer: string | null;
    issuedOn: string;
    expiresOn: string | null;
    state: CertificateState;
    daysLeft: number | null;
  }>;
}

export const trainingApi = {
  courses: () => api.get<{ items: TrainingCourse[] }>('/api/latihan/kursus'),
  addCourse: (input: CourseInput) => api.post<TrainingCourse>('/api/latihan/kursus', input),
  saveCourse: (id: number, input: CourseInput) => api.put<TrainingCourse>(`/api/latihan/kursus/${String(id)}`, input),
  removeCourse: (id: number) => api.delete<{ ok: true }>(`/api/latihan/kursus/${String(id)}`),

  courseChoices: () =>
    api.get<{ courses: Array<{ id: number; title: string; provider: string | null; certificateMonths: number | null }> }>(
      '/api/latihan/sesi/pilihan',
    ),
  searchStaff: (q: string) => api.get<StaffRef[]>(`/api/latihan/staf?q=${encodeURIComponent(q)}`),
  sessions: (query: { status?: SessionStatus; courseId?: number } = {}) => {
    const params = new URLSearchParams();
    if (query.status) params.set('status', query.status);
    if (query.courseId) params.set('courseId', String(query.courseId));
    return api.get<{ items: TrainingSessionRow[] }>(`/api/latihan/sesi?${params.toString()}`);
  },
  session: (id: number) => api.get<TrainingSessionDetail>(`/api/latihan/sesi/${String(id)}`),
  addSession: (input: SessionInput) => api.post<{ id: number }>('/api/latihan/sesi', input),
  saveSession: (id: number, input: SessionInput) => api.put<{ id: number }>(`/api/latihan/sesi/${String(id)}`, input),
  removeSession: (id: number) => api.delete<{ ok: true }>(`/api/latihan/sesi/${String(id)}`),
  register: (id: number, staffIds: number[]) => api.post<{ added: number }>(`/api/latihan/sesi/${String(id)}/peserta`, { staffIds }),
  unregister: (id: number, staffId: number) => api.delete<{ ok: true }>(`/api/latihan/sesi/${String(id)}/peserta/${String(staffId)}`),
  mark: (id: number, marks: Array<{ staffId: number; status: AttendanceStatus }>) =>
    api.post<{ ok: true }>(`/api/latihan/sesi/${String(id)}/kehadiran`, { marks }),
  issue: (id: number) => api.post<{ issued: number }>(`/api/latihan/sesi/${String(id)}/sijil`),

  certificates: (query: { state?: CertificateState; search?: string } = {}) => {
    const params = new URLSearchParams();
    if (query.state) params.set('state', query.state);
    if (query.search) params.set('search', query.search);
    return api.get<{ warnDays: number; counts: Record<CertificateState, number>; items: CertificateRow[] }>(
      `/api/latihan/sijil?${params.toString()}`,
    );
  },
  addCertificate: (input: CertificateInput) => api.post<CertificateRow>('/api/latihan/sijil', input),
  saveCertificate: (id: number, input: CertificateInput) => api.put<CertificateRow>(`/api/latihan/sijil/${String(id)}`, input),
  removeCertificate: (id: number) => api.delete<{ ok: true }>(`/api/latihan/sijil/${String(id)}`),
  saveWarnDays: (warnDays: number) => api.put<{ warnDays: number }>('/api/latihan/tetapan', { warnDays }),

  report: (from: string, to: string) => api.get<TrainingReport>(`/api/latihan/laporan?from=${from}&to=${to}`),
  mine: () => api.get<OwnTraining>('/api/saya/latihan'),
};

// ---------------------------------------------------------------------------
// Rooms
// ---------------------------------------------------------------------------

export interface Room {
  id: number;
  name: string;
  capacity: number | null;
  facilities: string | null;
  location: { id: number; name: string } | null;
  active?: boolean;
}

export interface RoomAdminRow extends Room {
  locationId: number | null;
  active: boolean;
  upcoming: number;
}

export interface RoomInput {
  name: string;
  locationId: number | null;
  capacity: number | null;
  facilities: string | null;
  active: boolean;
}

export interface BookingInput {
  roomId: number;
  date: string;
  start: string;
  end: string;
  title: string;
  attendees: number | null;
  staffId?: number;
}

export interface BusySlot {
  id?: number;
  roomId: number;
  startsAt: string;
  endsAt: string;
  mine: boolean;
  title?: string;
}

export interface OwnBooking {
  id: number;
  roomId: number;
  title: string;
  startsAt: string;
  endsAt: string;
  status: 'confirmed' | 'cancelled';
  attendees: number | null;
  cancelReason: string | null;
  room: { id: number; name: string };
}

export interface BookingRow extends OwnBooking {
  staffId: number;
  cancelledAt: string | null;
  staff: { id: number; fullName: string; employeeNo: string; department: { name: string } | null };
}

export const roomApi = {
  mine: (from: string, to: string) =>
    api.get<{ rooms: Room[]; from: string; to: string; busy: BusySlot[]; mine: OwnBooking[] }>(`/api/saya/bilik?from=${from}&to=${to}`),
  book: (input: BookingInput) => api.post<{ id: number }>('/api/saya/bilik', input),
  cancelOwn: (id: number, reason: string | null) => api.post<{ ok: true }>(`/api/saya/bilik/${String(id)}/batal`, { reason }),

  calendar: (from: string, to: string, cancelled: boolean) =>
    api.get<{ rooms: Room[]; from: string; to: string; items: BookingRow[] }>(
      `/api/bilik/tempahan?from=${from}&to=${to}&cancelled=${cancelled ? '1' : '0'}`,
    ),
  bookFor: (input: BookingInput) => api.post<{ id: number }>('/api/bilik/tempahan', input),
  cancel: (id: number, reason: string | null) => api.post<{ ok: true }>(`/api/bilik/tempahan/${String(id)}/batal`, { reason }),
  searchStaff: (q: string) => api.get<StaffRef[]>(`/api/bilik/staf?q=${encodeURIComponent(q)}`),

  rooms: () => api.get<{ items: RoomAdminRow[]; locations: Array<{ id: number; name: string }> }>('/api/bilik'),
  addRoom: (input: RoomInput) => api.post<RoomAdminRow>('/api/bilik', input),
  saveRoom: (id: number, input: RoomInput) => api.put<RoomAdminRow>(`/api/bilik/${String(id)}`, input),
  removeRoom: (id: number) => api.delete<{ ok: true }>(`/api/bilik/${String(id)}`),
};
