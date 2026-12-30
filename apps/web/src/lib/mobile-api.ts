import { api } from './api';

/** The phone app's settings, as `GET /api/mobile/settings` sends them. */
export interface MobileSettings {
  enabled: boolean;
  accessTtlMinutes: number;
  refreshTtlDays: number;
  minAccuracyM: number;
  offlineMaxAgeHours: number;
  futureToleranceSeconds: number;
  clockDriftWarnSeconds: number;
  maxSpeedKmh: number;
  selfieEnabled: boolean;
  selfieRetentionDays: number;
  pushEnabled: boolean;
}

export type MobileNumberKey = {
  [K in keyof MobileSettings]: MobileSettings[K] extends number ? K : never;
}[keyof MobileSettings];

export interface MobileSettingsReply {
  settings: MobileSettings;
  rules: Record<MobileNumberKey, { min: number; max: number; fallback: number }>;
}

export interface BoundDeviceRow {
  accountId: number;
  email: string;
  status: string;
  allowAppCheckIn: boolean;
  installation: string | null;
  boundAt: string | null;
  staff: { id: number; employeeNo: string; fullName: string };
  deviceName: string | null;
  platform: string | null;
  appVersion: string | null;
  lastSeenAt: string | null;
  signedIn: boolean;
  lastRevokeReason: string | null;
  push: { provider: string; lastSentAt: string | null; lastError: string | null } | null;
}

export interface AppPunchRow {
  id: number;
  staff: { id: number; employeeNo: string; fullName: string };
  punchAt: string;
  receivedAt: string;
  timeBasis: string;
  ageSeconds: number;
  clockDriftS: number;
  counted: boolean;
  distanceM: number | null;
  radiusM: number | null;
  accuracyM: number | null;
  isMock: boolean;
  flags: string[];
  selfie: 'stored' | 'deleted' | 'none';
  selfieAt: string | null;
}

export interface Paged<T> {
  total: number;
  page: number;
  pageSize: number;
  generatedAt: string;
  rows: T[];
}

export type PushProviderKey = 'fcm' | 'apns' | 'hms';

export interface PushProviderState {
  provider: PushProviderKey;
  enabled: boolean;
  complete: boolean;
  values: Record<string, string | boolean | null>;
  secretsSet: Record<string, boolean>;
}

export interface PushReply {
  pushEnabled: boolean;
  fields: Record<PushProviderKey, { plain: string[]; secret: string[] }>;
  providers: PushProviderState[];
  devices: Record<string, number>;
}

const query = (values: Record<string, string | number | undefined>): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== '') params.set(key, String(value));
  }
  const text = params.toString();
  return text === '' ? '' : `?${text}`;
};

export const mobileApi = {
  settings: () => api.get<MobileSettingsReply>('/api/mobile/settings'),
  saveSettings: (changes: Partial<MobileSettings>) =>
    api.put<MobileSettingsReply>('/api/mobile/settings', changes),
  devices: (input: { search?: string; page: number; pageSize: number }) =>
    api.get<Paged<BoundDeviceRow>>(`/api/mobile/devices${query(input)}`),
  revoke: (accountId: number) => api.post<{ ok: boolean; revoked: number }>(`/api/mobile/devices/${accountId}/revoke`),
  punches: (input: { search?: string; flagged?: '1' | '0'; page: number; pageSize: number }) =>
    api.get<Paged<AppPunchRow>>(`/api/mobile/punches${query(input)}`),
  /** Opened as an image source: same origin, so the session cookie goes with it. */
  selfieUrl: (id: number) => `/api/mobile/punches/${id}/selfie`,
  selfieLog: (id: number) =>
    api.get<{ rows: Array<{ action: string; actorLabel: string; ipAddress: string | null; createdAt: string }> }>(
      `/api/mobile/punches/${id}/selfie-log`,
    ),
  push: () => api.get<PushReply>('/api/mobile/push'),
  savePush: (provider: PushProviderKey, input: { enabled?: boolean; values?: Record<string, string | boolean | null> }) =>
    api.put<{ ok: boolean; changed: string[] }>(`/api/mobile/push/${provider}`, input),
};
