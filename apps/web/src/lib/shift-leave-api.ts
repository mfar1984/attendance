/**
 * Shifts and leave: flexible hours, automatic shift detection, the leave calendar, delegate
 * approvers and bulk staff updates. Plain JSON over the session cookie.
 */
import { api } from './api';

export interface StaffRefLite {
  id: number;
  employeeNo: string;
  fullName: string;
  active?: boolean;
  department: { name: string } | null;
}

// ---------------------------------------------------------------------------
// Flexible hours and the switches
// ---------------------------------------------------------------------------

export interface FlexiRule {
  workPatternId: number;
  enabled: boolean;
  flexStartFrom: string;
  flexStartTo: string;
  coreStart: string;
  coreEnd: string;
  requiredMinutes: number;
}

export type FlexiRuleInput = Omit<FlexiRule, 'workPatternId'>;

export interface RulePattern {
  id: number;
  name: string;
  active: boolean;
  blocks: Array<{ startTime: string; endTime: string; endsNextDay: boolean; breakMinutes: number }>;
  eligible: boolean;
  rule: FlexiRule | null;
}

export interface DetectGroup {
  id: number;
  name: string;
  toleranceMinutes: number;
  active: boolean;
  shiftIds: number[];
  memberCount: number;
}

export interface RuleShift {
  id: number;
  code: string;
  name: string;
  active: boolean;
  start: string | null;
  end: string | null;
}

export interface ShiftSwitches {
  flexiEnabled: boolean;
  flexiFrom: string | null;
  autoShiftEnabled: boolean;
  autoShiftFrom: string | null;
}

export interface RulesOverview {
  today: string;
  settings: ShiftSwitches;
  patterns: RulePattern[];
  groups: DetectGroup[];
  shifts: RuleShift[];
}

export interface FlexiTrial {
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  workedMinutes: number;
  shortMinutes: number;
  expectedEnd: string | null;
}

export const shiftRulesApi = {
  overview: () => api.get<RulesOverview>('/api/syif/peraturan'),
  saveSwitches: (input: Partial<ShiftSwitches>) => api.put<ShiftSwitches>('/api/syif/peraturan/tetapan', input),
  saveRule: (patternId: number, input: FlexiRuleInput) => api.put<FlexiRule>(`/api/syif/anjal/${String(patternId)}`, input),
  removeRule: (patternId: number) => api.delete<{ ok: true }>(`/api/syif/anjal/${String(patternId)}`),
  tryRule: (patternId: number, input: FlexiRuleInput, checkIn: string, checkOut: string) =>
    api.post<FlexiTrial>('/api/syif/anjal/cuba', { ...input, workPatternId: patternId, checkIn, checkOut }),
};

// ---------------------------------------------------------------------------
// Automatic shift detection
// ---------------------------------------------------------------------------

export interface DetectGroupInput {
  name: string;
  toleranceMinutes: number;
  active: boolean;
  shiftIds: number[];
}

export interface DetectionRow {
  id: number;
  staffId: number;
  workDate: string;
  shiftId: number | null;
  reason: 'nearest' | 'outOfTolerance';
  firstPunchAt: string | null;
  diffMinutes: number | null;
  candidates: string | null;
  overrideShiftId: number | null;
  overriddenByLabel: string | null;
  overriddenAt: string | null;
  overrideNote: string | null;
  staff: StaffRefLite | null;
  shift: { id: number; code: string; name: string } | null;
  overrideShift: { id: number; code: string; name: string } | null;
}

export interface DetectionList {
  from: string;
  to: string;
  rows: DetectionRow[];
  shifts: Array<{ id: number; code: string; name: string }>;
  mayCorrect: boolean;
}

export const shiftDetectApi = {
  createGroup: (input: DetectGroupInput) => api.post<{ id: number }>('/api/syif/kumpulan', input),
  updateGroup: (id: number, input: DetectGroupInput) => api.put<{ id: number }>(`/api/syif/kumpulan/${String(id)}`, input),
  removeGroup: (id: number) => api.delete<{ ok: true }>(`/api/syif/kumpulan/${String(id)}`),
  members: (id: number) => api.get<{ group: { id: number; name: string }; members: StaffRefLite[] }>(`/api/syif/kumpulan/${String(id)}/ahli`),
  setMembers: (id: number, add: number[], remove: number[]) =>
    api.put<{ added: number; moved: number; removed: number }>(`/api/syif/kumpulan/${String(id)}/ahli`, { add, remove }),
  searchStaff: (q: string) => api.get<StaffRefLite[]>(`/api/syif/staf?q=${encodeURIComponent(q)}`),
  detections: (query: { from?: string; to?: string; reason?: string }) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
    return api.get<DetectionList>(`/api/syif/kesan?${params.toString()}`);
  },
  correct: (id: number, shiftId: number, note: string) =>
    api.post<{ id: number; shiftId: number }>(`/api/syif/kesan/${String(id)}/tukar`, { shiftId, note }),
};

// ---------------------------------------------------------------------------
// Leave calendar and the colleagues panel
// ---------------------------------------------------------------------------

export interface CalendarSettings {
  clashWarnCount: number;
  clashIncludePending: boolean;
  staffCalendarEnabled: boolean;
}

export interface LeaveCalendar {
  month: string;
  days: string[];
  settings: CalendarSettings;
  mayConfigure: boolean;
  staff: StaffRefLite[];
  types: Array<{ id: number; code: string; name: string; colour: string | null }>;
  entries: Array<{ staffId: number; day: string; status: 'approved' | 'pending'; half: string | null; leaveTypeId: number | null }>;
  perDay: Array<{ day: string; approved: number; pending: number }>;
}

export interface Colleagues {
  department: string | null;
  days: string[];
  includePending: boolean;
  threshold: number;
  peak: number;
  warn: boolean;
  perDay: Array<{ day: string; approved: number; pending: number }>;
  colleagues: Array<{
    id: number;
    employeeNo: string;
    fullName: string;
    days: Array<{ day: string; status: 'approved' | 'pending'; half: string | null }>;
    types: string[];
    pending: boolean;
  }>;
}

export type MyLeaveCalendar =
  | { enabled: false }
  | {
      enabled: true;
      month: string;
      department: string | null;
      days: string[];
      staff: Array<{ id: number; fullName: string }>;
      entries: Array<{ staffId: number; day: string; half: string | null }>;
    };

export const leaveCalendarApi = {
  month: (query: { month: string; departmentId?: number | null; locationId?: number | null; pending: boolean }) => {
    const params = new URLSearchParams({ month: query.month, pending: query.pending ? '1' : '0' });
    if (query.departmentId) params.set('departmentId', String(query.departmentId));
    if (query.locationId) params.set('locationId', String(query.locationId));
    return api.get<LeaveCalendar>(`/api/cuti/kalendar?${params.toString()}`);
  },
  saveSettings: (input: CalendarSettings) => api.put<CalendarSettings>('/api/cuti/kalendar/tetapan', input),
  colleagues: (requestId: number) => api.get<Colleagues>(`/api/cuti/rakan/${String(requestId)}`),
  mine: (month: string) => api.get<MyLeaveCalendar>(`/api/saya/cuti-kalendar?month=${month}`),
};

// ---------------------------------------------------------------------------
// Delegate approvers
// ---------------------------------------------------------------------------

export interface DelegationPerson {
  accountId: number;
  label: string;
  employeeNo: string | null;
}

export interface DelegationRow {
  id: number;
  delegator: DelegationPerson;
  delegate: DelegationPerson;
  fromDate: string;
  toDate: string;
  reason: string | null;
  status: 'active' | 'revoked' | 'expired';
  inForce: boolean;
  createdByLabel: string | null;
  createdAt: string;
  revokedByLabel: string | null;
  revokedAt: string | null;
  revokeNote: string | null;
  decisions: number;
}

export interface DelegationList {
  today: string;
  accountId: number;
  mayCreate: boolean;
  mayManageOthers: boolean;
  rows: DelegationRow[];
}

export interface DelegationCandidate {
  accountId: number;
  label: string;
  employeeNo: string | null;
  department: string | null;
}

export const delegationApi = {
  list: () => api.get<DelegationList>('/api/cuti/ganti'),
  candidates: (q: string) => api.get<DelegationCandidate[]>(`/api/cuti/ganti/calon?q=${encodeURIComponent(q)}`),
  create: (input: { delegatorAccountId?: number; delegateAccountId: number; fromDate: string; toDate: string; reason: string }) =>
    api.post<{ id: number }>('/api/cuti/ganti', input),
  revoke: (id: number, note: string) => api.post<{ ok: true }>(`/api/cuti/ganti/${String(id)}/batal`, { note }),
};

// ---------------------------------------------------------------------------
// Bulk staff updates
// ---------------------------------------------------------------------------

export type BulkField = 'departmentId' | 'locationId' | 'workPatternId' | 'reportsToId';
export type BulkChanges = Partial<Record<BulkField, number | null>>;

export interface BulkCandidate {
  id: number;
  employeeNo: string;
  fullName: string;
  active: boolean;
  department: { name: string } | null;
  location: { name: string } | null;
  workPattern: { name: string } | null;
  reportsTo: { fullName: string } | null;
}

export interface BulkOptions {
  departments: Array<{ id: number; name: string }>;
  locations: Array<{ id: number; name: string }>;
  workPatterns: Array<{ id: number; name: string }>;
  mayEdit: boolean;
  mayChangePattern: boolean;
  limit: number;
}

export interface BulkPreview {
  hash: string;
  unchanged: number;
  refusals: Array<{ staffId: number | null; field: BulkField | null; message: string }>;
  rows: Array<{
    id: number;
    employeeNo: string;
    fullName: string;
    changed: BulkField[];
    beforeNames: Partial<Record<BulkField, string | null>>;
    afterNames: Partial<Record<BulkField, string | null>>;
  }>;
}

export const staffBulkApi = {
  options: () => api.get<BulkOptions>('/api/staf/pukal/pilihan'),
  candidates: (query: { q: string; departmentId: number | null; locationId: number | null; workPatternId: number | null }) => {
    const params = new URLSearchParams();
    if (query.q) params.set('q', query.q);
    if (query.departmentId) params.set('departmentId', String(query.departmentId));
    if (query.locationId) params.set('locationId', String(query.locationId));
    if (query.workPatternId) params.set('workPatternId', String(query.workPatternId));
    return api.get<{ total: number; limit: number; rows: BulkCandidate[] }>(`/api/staf/pukal/calon?${params.toString()}`);
  },
  preview: (staffIds: number[], changes: BulkChanges) => api.post<BulkPreview>('/api/staf/pukal/pratonton', { staffIds, changes }),
  apply: (staffIds: number[], changes: BulkChanges, hash: string, reason: string) =>
    api.post<{ batchId: number | null; updated: number; unchanged: number }>('/api/staf/pukal/terap', {
      staffIds,
      changes,
      hash,
      confirm: true,
      reason,
    }),
};
