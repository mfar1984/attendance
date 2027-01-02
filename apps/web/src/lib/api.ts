/**
 * API client.
 *
 * Requests are same-origin and rely on the http-only session cookie, so no token
 * is ever held in JavaScript. In development Vite proxies /api to the server,
 * which keeps the cookie behaving exactly as it will in production where the
 * server also serves this bundle.
 */

import type {
  CitizenshipValue,
  DriverCapabilities,
  LabelKey,
  LindungStatusValue,
  MaritalStatusValue,
} from '@attendance/shared';

import { messageFromKey } from './message-labels';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    // A form names its own type, with the boundary only the browser knows.
    headers: body && !form ? { 'content-type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  const payload: unknown = text.length > 0 ? safeParse(text) : null;

  if (!response.ok) {
    const detail = isRecord(payload) ? payload : {};
    // The reader's language when the server named the message by its label key.
    const translated =
      typeof detail['messageKey'] === 'string'
        ? messageFromKey(detail['messageKey'], isRecord(detail['messageParams']) ? detail['messageParams'] : undefined)
        : null;
    throw new ApiError(
      response.status,
      translated ??
        (typeof detail['error'] === 'string' ? detail['error'] : `Permintaan gagal (${response.status})`),
      typeof detail['code'] === 'string' ? detail['code'] : undefined,
    );
  }

  return payload as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  postForm: <T>(path: string, form: FormData) => request<T>('POST', path, form),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
  /**
   * DELETE carrying a body.
   *
   * Used where the thing being removed is a set rather than a single resource, such
   * as clearing a block of roster cells. Expressing that set in a query string
   * would exceed practical URL limits for a month of a full ward.
   */
  deleteWithBody: <T>(path: string, body: unknown) => request<T>('DELETE', path, body),
};

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

export interface SessionUser {
  accountId: number;
  staffId: number;
  employeeNo: string;
  fullName: string;
  email: string;
  accountType: string;
  roleName: string;
  permissions: Record<string, string[]>;
}

/**
 * How this deployment writes dates and times.
 *
 * Carried on the session rather than read from `/api/settings`, because every screen
 * formats a time and only a few roles may view the settings bundle.
 */
export interface DisplayPreferences {
  dateFormat: string;
  timeFormat: '12' | '24';
  weekStart: '0' | '1';
  organisationName: string | null;
  /** Absent rather than broken when nothing has been uploaded. */
  logoUrl: string | null;
  /**
   * The language this session reads the interface in.
   *
   * Already resolved by the server: the account's own choice where there is one, the
   * deployment default otherwise. `TranslationProvider` fetches the dictionary for this
   * code, so it is the single answer to which words render — the client never picks.
   */
  locale: string;
}

export interface DashboardDevice {
  id: number;
  name: string;
  host: string;
  model: string | null;
  status: string;
  /** Positive when the terminal runs ahead of the server. */
  clockDriftSeconds: number | null;
  clockMode: string | null;
  enrolled: number;
  capacity: number;
  /** Serialised as a string because the value exceeds INT32. */
  lastSerialNo: string | number;
  lastSyncAt: string | null;
  lastPushAt: string | null;
  lastSeenAt: string | null;
}

export interface DashboardScan {
  id: number;
  time: string;
  employeeNo: string;
  name: string;
  device: string | null;
  method: string;
  direction: string;
  suppressed: boolean;
}

export interface DashboardException {
  id: number;
  kind: string;
  detail: string | null;
  occurredAt: string;
  employeeNo: string | null;
  name: string | null;
}

export interface DashboardPayload {
  today: {
    date: string;
    staffTotal: number;
    missingBiometrics: number;
    present: number;
    late: number;
    absent: number;
    onLeave: number;
  };
  recentScans: DashboardScan[];
  exceptions: DashboardException[];
  /** Setup steps in order. Absent from a server older than this screen. */
  setup?: Array<{
    id: string;
    state: 'todo' | 'partial' | 'done';
    count: number;
    total: number;
  }>;
  /** Everything unresolved. `exceptions` is only the ten most recent of these. */
  exceptionsOpen?: number;
  devices: DashboardDevice[];
  driftThresholdSeconds: number;
  connectorMode: 'direct' | 'agent';
}

/** Who is signed in. An administrator has no account of their own inside a tenant. */
export interface SignedIn {
  /** Null on the administrator's own screens. */
  user: SessionUser | null;
  administrator?: Administrator;
  /** The tenant an administrator is inside. */
  managing?: { id: number; name: string } | null;
  /** The organisation's last day of access, once it is near. `YYYY-MM-DD`. */
  endsOn?: string | null;
  display: DisplayPreferences;
}

export interface Administrator {
  id: number;
  name: string;
  email: string;
}

export const authApi = {
  login: (input: { email: string; password: string; totp?: string }) =>
    api.post<SignedIn>('/api/auth/login', input),
  me: () => api.get<SignedIn>('/api/auth/me'),
  logout: () => api.post<{ ok: boolean }>('/api/auth/logout'),
};

export const dashboardApi = {
  load: () => api.get<DashboardPayload>('/api/dashboard'),
};

// ---------------------------------------------------------------------------
// Terminal identity mapping
// ---------------------------------------------------------------------------

/**
 * A terminal identifier nobody has claimed.
 *
 * The terminal matches faces locally and reports only its own id, so an
 * unclaimed identifier means somebody is scanning and their attendance is going
 * nowhere. `scanCount` is how loud that problem is.
 */
export interface UnmappedUser {
  id: number;
  deviceId: number;
  deviceEmployeeNo: string;
  deviceName: string | null;
  numOfFace: number;
  numOfFp: number;
  numOfCard: number;
  scanCount: number;
  firstSeenAt: string;
  lastSeenAt: string | null;
  device: { id: number; name: string };
}

/** An auto-paired mapping still waiting for a human to agree. */
export interface UnconfirmedMapping {
  id: number;
  deviceId: number;
  deviceEmployeeNo: string;
  confirmed: boolean;
  createdAt: string;
  device: { id: number; name: string };
  staff: { id: number; employeeNo: string; fullName: string };
}

export interface StaffCandidate {
  id: number;
  employeeNo: string;
  fullName: string;
  department: { name: string } | null;
  /** Set when this person already holds an id on the terminal being mapped. */
  existingDeviceEmployeeNo: string | null;
}

export interface StaffRow {
  id: number;
  employeeNo: string;
  fullName: string;
  active: boolean;
  /** Mirrored from the terminal. All three at zero means this person cannot scan. */
  numOfFace: number;
  numOfFp: number;
  numOfCard: number;
  /**
   * Whether a door PIN is stored here.
   *
   * From our own record, not mirrored from the terminal. It is the one credential this
   * system writes rather than reads, so this is authoritative for what we set — but a PIN
   * typed straight into the terminal's own menu would not show up.
   */
  hasDoorPin: boolean;
  department: { name: string } | null;
  location: { name: string } | null;
  account: { email: string; status: string; allowAppCheckIn: boolean } | null;
}

export interface StaffPage {
  total: number;
  page: number;
  pageSize: number;
  rows: StaffRow[];
  /**
   * Chip counts, each computed ignoring its own filter.
   *
   * From the server because the client holds one page. Counting the rows in hand and showing
   * the result as a total is how the directory reported 28 staff without biometrics when the
   * real figure was 5000 — it was counting page one.
   */
  counts: {
    /** Active and holding none of the three credentials, so genuinely unable to scan. */
    missingBiometrics: number;
    withBiometrics: number;
    inactive: number;
    /** Active with no gender recorded, so gender-limited leave cannot be applied for. */
    missingGender: number;
  };
  generatedAt: string;
}

/**
 * The face enrolment screen's copy of a directory row: everything but the login account.
 *
 * Read from `/api/staff/biometrics`, on that screen's own permission. It used to read the
 * directory's list, so a clerk granted enrolment alone opened the screen to an error.
 */
export type EnrolmentStaffRow = Omit<StaffRow, 'account'>;

export interface EnrolmentStaffPage extends Omit<StaffPage, 'rows'> {
  rows: EnrolmentStaffRow[];
}

/** Result of pushing one staff member to one terminal. */
export interface DeviceSyncOutcome {
  deviceId: number;
  deviceName: string;
  deviceEmployeeNo: string;
  ok: boolean;
  /**
   * Accepted by the driver, not yet confirmed by the terminal.
   *
   * The third state, and the one this type never named — so every screen read `ok` alone and
   * reported a queued write as done. `staff/sync.ts` has always sent it, with a docblock saying
   * exactly what the omission costs: on a callback protocol the command is durably queued and the
   * unit collects it when it next polls, so `ok` means "recorded", not "the terminal has it".
   *
   * Same class of bug as `DeviceRow.active`: the server sent the field, the browser type did not
   * declare it, and `tsc` has nothing to say about a field nobody asked for.
   */
  pending?: boolean;
  error?: string;
}

/**
 * One staff record in full.
 *
 * Every field here is already in the route's reply — it spreads the row and drops only the
 * door PIN — so the address and job title were being sent and thrown away by this type for
 * as long as the detail screen was a table row that had nowhere to put them.
 */
export interface StaffDetail extends StaffRow {
  icNo: string | null;
  /**
   * `male`, `female`, or null where it has not been recorded.
   *
   * Read for one reason: a leave type restricted to one gender refuses an application from
   * somebody with no value here, so this is what makes Maternity and Paternity usable.
   */
  gender: 'male' | 'female' | null;
  phone: string | null;
  email: string | null;
  /**
   * The ids behind `department` and `location`, for the edit form's selects.
   *
   * The form used to leave both out when it loaded a record, so editing anybody showed "none" in
   * both boxes whatever was stored — and choosing a value there was the only way to see it.
   */
  departmentId: number | null;
  locationId: number | null;
  reportsToId: number | null;
  reportsTo: { id: number; employeeNo: string; fullName: string } | null;
  position: string | null;
  addressLine1: string | null;
  addressLine2: string | null;
  city: string | null;
  state: string | null;
  postcode: string | null;
  country: string | null;
  /** Avatar filename. Deliberately not the biometric face; see `numOfFace`. */
  photoPath: string | null;
  hireDate: string | null;
  /**
   * Monthly wage, and what the overtime hourly rate is derived from (s.60I).
   *
   * Absent — not null — for a caller without the `salary` action on `staff.directory`.
   * The server drops the key rather than sending it for the screen to hide, because a
   * value the client is trusted to conceal is readable from the network tab.
   */
  basicSalary?: number | null;
  /** Whether the wage above was withheld, so the screen can say so rather than show a blank. */
  canReadSalary: boolean;
  /** LINDUNG 24 Jam standing. Withheld with the wage. */
  lindungStatus?: LindungStatusValue;
  /** The date that standing took effect, `YYYY-MM-DD` or an ISO instant. Withheld with the wage. */
  lindungStatusFrom?: string | null;
  /** As an administrator confirmed it. Never derived from the MyKad number on the server. */
  dateOfBirth: string | null;
  citizenship: CitizenshipValue | null;
  /** The household PCB reads, withheld with the wage. */
  maritalStatus?: MaritalStatusValue | null;
  spouseWorking?: boolean | null;
  childrenCount?: number | null;
  /** Statutory numbers, withheld with the wage. */
  epfNo?: string | null;
  socsoNo?: string | null;
  taxNo?: string | null;
  bankName?: string | null;
  /**
   * Every digit but the last four hidden, or null when none is recorded. The full number is only
   * ever read through `staffApi.bankAccount`, which writes the read to the audit trail.
   */
  bankAccountMasked?: string | null;
  validFrom: string | null;
  validTo: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  workPattern: { id: number; name: string } | null;
  enrolments: Array<{
    deviceId: number;
    deviceEmployeeNo: string;
    confirmed: boolean;
    lastError: string | null;
    device: { id: number; name: string; status: string };
  }>;
}

/**
 * Which identifier one person carries on each terminal.
 *
 * The answer to "which id is this person on each door", which is otherwise impossible to
 * see once the numbers differ per unit — and they do, on any terminal populated before this
 * system arrived.
 */
export interface StaffIdentities {
  staffId: number;
  canonicalEmployeeNo: string;
  fullName: string;
  credentials: { face: number; fingerprint: number; card: number };
  identities: Array<{
    deviceId: number;
    deviceName: string;
    deviceStatus: string;
    deviceEmployeeNo: string;
    confirmed: boolean;
    faceEnrolledAt: string | null;
  }>;
}

/**
 * One entry in a person's scan timeline.
 *
 * Both halves in one row: what the terminal reported, and what became of it. A row with a
 * `punchId` was accepted; one without is a scan that produced no attendance, which is what
 * somebody is looking for when a day is missing.
 */
export interface StaffScanRow {
  at: string;
  /** `terminal`, `app` or `manual`. App and manual entries carry no device event. */
  source: string;
  punchId: number | null;
  method: string | null;
  direction: string | null;
  /** Kept rather than dropped, so this view and the raw log cannot disagree. */
  suppressed: boolean;
  note: string | null;
  deviceName: string | null;
  rawEventId: string | null;
  serialNo: string | null;
  /** The identifier this person carries on that terminal, which is not their staff number. */
  deviceEmployeeNo: string | null;
  major: number | null;
  minor: number | null;
  verifyMode: string | null;
  driftSeconds: number | null;
  arrivedVia: 'push' | 'pull' | null;
  hasPicture: boolean;
}

export interface StaffScanPage {
  canonicalEmployeeNo: string;
  /** The per-terminal identifiers the raw side was matched on. */
  deviceEmployeeNos: string[];
  limit: number;
  truncated: boolean;
  rows: StaffScanRow[];
}

export interface StaffFormValues {
  employeeNo: string;
  fullName: string;
  icNo?: string;
  /**
   * `null` clears it, and that is why it is nullable rather than merely optional.
   *
   * The control's first option is "not recorded", so choosing it has to be able to unset a value
   * already saved. The free-text fields around it drop their key when blank, because for those an
   * empty box and an untouched box mean the same thing.
   */
  gender?: 'male' | 'female' | null;
  phone?: string;
  email?: string;
  departmentId?: number;
  locationId?: number;
  /** The manager for the organisation chart. Omitted leaves it alone; `null` clears it. */
  reportsToId?: number | null;
  doorPin?: string;
  /**
   * Omitted leaves the stored wage alone; `null` clears it.
   *
   * Only sent by a caller holding the `salary` action — the server answers 403 rather
   * than discarding it, so sending it without the grant is a visible failure.
   */
  basicSalary?: number | null;
  /** Sent with the wage, under the same grant. */
  lindungStatus?: LindungStatusValue;
  lindungStatusFrom?: string | null;
  /** `YYYY-MM-DD`; `null` clears. The form's MyKad date is a suggestion this only carries once saved. */
  dateOfBirth?: string | null;
  citizenship?: CitizenshipValue | null;
  /** The household and statutory fields below go under the `salary` grant, like the wage. */
  maritalStatus?: MaritalStatusValue | null;
  spouseWorking?: boolean | null;
  childrenCount?: number | null;
  epfNo?: string | null;
  socsoNo?: string | null;
  taxNo?: string | null;
  bankName?: string | null;
  /** The number in clear, on the way in only. Omitted keeps the stored one; `null` clears it. */
  bankAccount?: string | null;
  active: boolean;
  notes?: string;
  deviceIds: number[];
  /**
   * The identifier a terminal already holds for this person, per terminal.
   *
   * Read by `POST /api/staff` only. Absent means the enrolment uses `employeeNo`, which is the
   * right number on terminals this system populated itself — so every existing caller is
   * unaffected. The terminal reading sends it, because a unit adopted from another tool knows
   * somebody by a number that is not their staff number, and correcting the staff number on that
   * form must not enrol a second device user under the corrected value.
   */
  deviceIdentifiers?: Array<{ deviceId: number; deviceEmployeeNo: string }>;
}

/** One terminal identifier claimed by a staff record as it was created. */
export interface DeviceIdentityOutcome {
  deviceId: number;
  deviceName: string;
  deviceEmployeeNo: string;
  /** Past scans from that identifier turned into punches, which needs a recompute to count. */
  backfilled: number;
}

export const staffApi = {
  list: (query: {
    page: number;
    pageSize: number;
    search?: string;
    biometrics?: 'missing' | 'enrolled';
    gender?: 'missing';
    /**
     * Sent by the directory's inactive chip.
     *
     * That chip used to send nothing, so selecting it listed every staff member while the
     * label said inactive — the same non-filtering filter as the enrolled chip.
     */
    active?: boolean;
    departmentId?: number;
    locationId?: number;
  }) => {
    const params = new URLSearchParams({
      page: String(query.page),
      pageSize: String(query.pageSize),
    });
    if (query.search) params.set('search', query.search);
    if (query.biometrics) params.set('biometrics', query.biometrics);
    if (query.active !== undefined) params.set('active', String(query.active));
    if (query.gender) params.set('gender', query.gender);
    if (query.departmentId) params.set('departmentId', String(query.departmentId));
    if (query.locationId) params.set('locationId', String(query.locationId));
    return api.get<StaffPage>(`/api/staff?${params.toString()}`);
  },
  /** The same list for the face enrolment screen, on `staff.biometrics` and without accounts. */
  listForEnrolment: (query: {
    page: number;
    pageSize: number;
    search?: string;
    biometrics?: 'missing' | 'enrolled';
    departmentId?: number;
  }) => {
    const params = new URLSearchParams({
      page: String(query.page),
      pageSize: String(query.pageSize),
    });
    if (query.search) params.set('search', query.search);
    if (query.biometrics) params.set('biometrics', query.biometrics);
    if (query.departmentId) params.set('departmentId', String(query.departmentId));
    return api.get<EnrolmentStaffPage>(`/api/staff/biometrics?${params.toString()}`);
  },
  get: (id: number) => api.get<StaffDetail>(`/api/staff/${id}`),
  /** The full bank account number. Each call is written to that person's audit trail. */
  bankAccount: (id: number) =>
    api.get<{ bankName: string | null; accountNo: string }>(`/api/staff/${id}/bank-account`),
  identities: (id: number) => api.get<StaffIdentities>(`/api/staff/${id}/identities`),
  scans: (id: number, query: { from?: string; to?: string; limit?: number }) => {
    const params = new URLSearchParams();
    if (query.from !== undefined) params.set('from', query.from);
    if (query.to !== undefined) params.set('to', query.to);
    if (query.limit !== undefined) params.set('limit', String(query.limit));
    return api.get<StaffScanPage>(`/api/staff/${id}/scans?${params.toString()}`);
  },
  create: (values: StaffFormValues) =>
    api.post<{
      id: number;
      sync: DeviceSyncOutcome[];
      identities: DeviceIdentityOutcome[];
    }>('/api/staff', values),
  update: (id: number, values: Partial<StaffFormValues>) =>
    api.patch<{
      id: number;
      sync: DeviceSyncOutcome[];
      removal: DeviceSyncOutcome[];
    }>(`/api/staff/${id}`, values),
  deactivate: (id: number) => api.delete<{ id: number; removal: DeviceSyncOutcome[] }>(`/api/staff/${id}`),
  resync: (id: number) => api.post<{ sync: DeviceSyncOutcome[] }>(`/api/staff/${id}/resync`),
  refreshCredentials: (id: number) =>
    api.post<{ numOfFace: number; numOfFp: number; numOfCard: number }>(
      `/api/staff/${id}/refresh-credentials`,
    ),
};

/** One terminal on the mapping screen's import tab, with how much of its roster is paired. */
export interface MappingDevice {
  id: number;
  name: string;
  host: string;
  status: string;
  location: string | null;
  viaConnector: boolean;
  mapped: number;
  unconfirmed: number;
  unmapped: number;
}

export const identityApi = {
  devices: () =>
    api.get<{ generatedAt: string; devices: MappingDevice[] }>('/api/identity/devices'),
  unmapped: () => api.get<UnmappedUser[]>('/api/identity/unmapped'),
  unconfirmed: () => api.get<UnconfirmedMapping[]>('/api/identity/unconfirmed'),
  searchStaff: (query: string, deviceId?: number) => {
    const params = new URLSearchParams({ q: query });
    if (deviceId !== undefined) params.set('deviceId', String(deviceId));
    return api.get<StaffCandidate[]>(`/api/identity/staff-search?${params.toString()}`);
  },
  map: (input: { deviceId: number; deviceEmployeeNo: string; staffId: number }) =>
    api.post<{ enrolmentId: number; backfilled: number; noteKey: LabelKey }>(
      '/api/identity/map',
      input,
    ),
  dismiss: (id: number) => api.post<{ ok: boolean }>(`/api/identity/unmapped/${id}/dismiss`),
  importUsers: (deviceId: number) =>
    api.post<{
      deviceUsers: number;
      autoMapped: number;
      alreadyMapped: number;
      needsReview: number;
    }>(`/api/devices/${deviceId}/import-users`),
};

// ---------------------------------------------------------------------------
// Reading a terminal's own user list
// ---------------------------------------------------------------------------

/**
 * Why a terminal's user list cannot be read, as the server reports it.
 *
 * A key and its variables rather than a sentence, because the route has no reader whose language
 * it could consult. The same `{ key, vars }` shape `DeviceWarning` and `DriverCapabilities.unavailable`
 * already use, so the screen renders it the way it renders every other refusal.
 */
export interface RosterVerdict {
  key: LabelKey;
  vars?: Record<string, string | number>;
}

/** `device_roster_readings.status`. */
export type RosterReadingStatus = 'pending' | 'succeeded' | 'failed';

/** The last read that succeeded: the dated reading the people view serves from. */
export interface RosterReading {
  id: number;
  /** Set only on success, which is what makes it the date in "dated reading". */
  readAt: string | null;
  /**
   * What the terminal reported, frozen at the moment of the read.
   *
   * Not what the screen shows under "Dalam senarai" — see `held`. Kept because it is the reading's
   * own recorded figure, and the only one that says how big the unit's list was.
   */
  peopleRead: number;
  /**
   * How many identifiers the reading still holds.
   *
   * This is what the heading and the terminal list render, because the chips, the table and the
   * footer are all over held rows: an accepted identifier leaves the reading while `peopleRead`
   * stays where it was, so a heading over the other figure reads one higher than the footer
   * beneath it for every accept.
   */
  held: number;
  /** How many identifiers in this reading nobody has claimed on this terminal. */
  unmatched: number;
}

/**
 * The newest attempt, whatever became of it.
 *
 * Reported separately from `reading` because a failed re-read leaves the previous reading in place
 * — losing a list somebody is halfway through accepting would let a flaky link erase work. So a
 * terminal can hold a succeeded reading and a newer failed or pending attempt at once, and one
 * collapsed summary would make the row read "never read, 0 people" while the list still serves
 * fifteen hundred.
 */
export interface RosterAttempt {
  id: number;
  status: RosterReadingStatus;
  startedAt: string;
  error: string | null;
}

/** One terminal on the roster tab, with whether it can be asked and what the last read found. */
export interface RosterDevice {
  id: number;
  name: string;
  host: string;
  protocol: string;
  /** Null means the server reaches this terminal itself. */
  agentId: number | null;
  active: boolean;
  location: string | null;
  viaConnector: boolean;
  /** What this unit's driver says it can do, derived per row by `capabilitiesFor`. */
  capabilities: DriverCapabilities | null;
  /** **Null means readable.** A verdict is only sent when the list cannot be read. */
  readable: RosterVerdict | null;
  reading: RosterReading | null;
  attempt: RosterAttempt | null;
}

/** One identifier a terminal reported, and whether it is already somebody's. */
export interface RosterPerson {
  id: number;
  deviceEmployeeNo: string;
  /** As held on the terminal. Editable at the keypad — a search hint, never a match. */
  deviceName: string | null;
  numOfFace: number;
  numOfFp: number;
  numOfCard: number;
  /** Null when nobody has claimed this identifier on this terminal yet. */
  matched: {
    staffId: number;
    employeeNo: string;
    fullName: string;
    confirmed: boolean;
  } | null;
}

export interface RosterPeoplePage {
  device: {
    id: number;
    name: string;
    protocol: string;
    agentId: number | null;
  };
  reading: RosterReading | null;
  attempt: RosterAttempt | null;
  rows: RosterPerson[];
  total: number;
  /** Over the whole reading, ignoring `q` and `filter`, so a chip never reads as zero. */
  counts: { matched: number; unmatched: number };
  generatedAt: string;
}

export const terminalRosterApi = {
  devices: () =>
    api.get<{ generatedAt: string; devices: RosterDevice[] }>('/api/identity/roster/devices'),
  /**
   * Starts a read. Answers at once with `pending: true` — the read itself runs in the background,
   * because a full unit holds 1500 people and no browser request can wait for that.
   */
  pull: (deviceId: number) =>
    api.post<{
      readingId: number;
      status: RosterReadingStatus;
      pending: boolean;
    }>(`/api/identity/roster/${deviceId}/pull`),
  reading: (
    deviceId: number,
    params: {
      q?: string;
      filter?: 'all' | 'matched' | 'unmatched';
      page: number;
      pageSize: number;
    },
  ) => {
    const query = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.q !== undefined && params.q.length > 0) query.set('q', params.q);
    if (params.filter !== undefined) query.set('filter', params.filter);
    return api.get<RosterPeoplePage>(
      `/api/identity/roster/${deviceId}?${query.toString()}`,
    );
  },
  /**
   * Accepts one identifier as belonging to a staff record that already exists.
   *
   * The same reply as `POST /api/identity/map`, because it is the same decision behind both: the
   * route delegates to the one `acceptMapping`, so the clash refusal, the punch backfill and the
   * audit lines are shared rather than copied. It cannot create a staff record.
   */
  accept: (input: { deviceId: number; deviceEmployeeNo: string; staffId: number }) =>
    api.post<{ enrolmentId: number; backfilled: number; noteKey: LabelKey }>(
      `/api/identity/roster/${input.deviceId}/accept`,
      { deviceEmployeeNo: input.deviceEmployeeNo, staffId: input.staffId },
    ),
};

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { error: text.slice(0, 200) };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
