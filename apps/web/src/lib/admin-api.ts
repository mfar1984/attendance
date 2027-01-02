import type { LabelKey } from '@attendance/shared';

import { api } from './api';

/** What the tenant's people meet: outside its period a tenant is closed whatever else it is. */
export type TenantStatus = 'active' | 'pending' | 'suspended' | 'scheduled' | 'expired';
export type LetterKind = 'offer' | 'acceptance' | 'other';
export type AdministratorStatus = 'active' | 'invited' | 'off';
export type TenantType = 'company' | 'ngo' | 'ministry' | 'agency';

export const TENANT_TYPES: Record<TenantType, LabelKey> = {
  company: 'admin.type.company',
  ngo: 'admin.type.ngo',
  ministry: 'admin.type.ministry',
  agency: 'admin.type.agency',
};

export const LETTER_KINDS: Record<LetterKind, LabelKey> = {
  offer: 'admin.letter.offer',
  acceptance: 'admin.letter.acceptance',
  other: 'admin.letter.other',
};

/** The counts are null when the tenant's database could not be read. */
export interface TenantSummary {
  id: number;
  name: string;
  type: TenantType;
  registrationNo: string | null;
  locale: 'ms' | 'en';
  status: TenantStatus;
  ownerName: string;
  ownerEmail: string;
  createdAt: string;
  /** `YYYY-MM-DD`, both days included. Null is no limit on that side. */
  startsOn: string | null;
  endsOn: string | null;
  /** The owner has set a password, and the account is the tenant's own from then on. */
  accepted: boolean;
  staff: number | null;
  terminals: number | null;
  terminalsOnline: number | null;
  lastActivityAt: string | null;
}

export interface TenantDetail extends TenantSummary {
  storedBytes: number;
  lastBackupAt: string | null;
  letters: Letter[];
  /** False for the organisation the installation began with. */
  removable: boolean;
}

export interface Letter {
  id: number;
  kind: LetterKind;
  referenceNo: string | null;
  letterDate: string | null;
  bytes: number;
  addedBy: string;
  addedAt: string;
}

export interface NewLetter {
  kind: LetterKind;
  referenceNo: string;
  letterDate: string;
  file: File;
}

export interface TenantChanges {
  name: string;
  type: TenantType;
  registrationNo: string;
  startsOn: string | null;
  endsOn: string | null;
  owner: { name: string; email: string } | null;
}

/** The administrator's own password and code, asked for again before something serious. */
export interface Proof {
  password: string;
  totp?: string;
}

export interface AdministratorRow {
  id: number;
  name: string;
  email: string;
  twoFactor: boolean;
  lastLoginAt: string | null;
  status: AdministratorStatus;
}

export interface TwoFactorSetup {
  secret: string;
  otpauthUrl: string;
  setup: string;
}

export interface MailSettings {
  host: string;
  port: number;
  encryption: 'none' | 'tls' | 'ssl';
  username: string;
  fromName: string;
  fromEmail: string;
}

export interface MailState {
  /** Where the settings in use come from. Null when there are none. */
  source: 'screen' | 'server' | null;
  mail: (MailSettings & { passwordSet: boolean }) | null;
}

export interface Action {
  id: number;
  administrator: string;
  action: string;
  subject: string | null;
  at: string;
}

export interface Invitation {
  link: string;
  sent: boolean;
}

export interface NewTenant {
  name: string;
  type: TenantType;
  registrationNo: string;
  locale: 'ms' | 'en';
  ownerName: string;
  ownerEmail: string;
  leaveTypes: boolean;
  holidayState: string | null;
  startsOn: string | null;
  endsOn: string | null;
}

export interface Visit {
  id: number;
  administrator: string;
  tenant: string | null;
  enteredAt: string;
  leftAt: string | null;
  changes: number;
}

const tenant = (id: number): string => `/api/administrator/tenants/${String(id)}`;

export const adminApi = {
  tenants: () => api.get<{ tenants: TenantSummary[] }>('/api/administrator/tenants'),
  tenant: (id: number) => api.get<TenantDetail>(tenant(id)),
  create: (input: NewTenant) =>
    api.post<{ tenant: { id: number }; invitation: Invitation }>('/api/administrator/tenants', input),
  invite: (id: number) => api.post<Invitation>(`${tenant(id)}/invitation`),
  suspend: (id: number) => api.post<{ ok: boolean }>(`${tenant(id)}/suspend`),
  restore: (id: number) => api.post<{ ok: boolean }>(`${tenant(id)}/restore`),
  edit: (id: number, input: TenantChanges) => api.put<{ invitation: Invitation | null }>(tenant(id), input),
  remove: (id: number, input: Proof & { name: string }) => api.post<{ ok: boolean }>(`${tenant(id)}/delete`, input),
  letterUrl: (id: number, letter: number): string => `${tenant(id)}/letters/${String(letter)}`,
  removeLetter: (id: number, letter: number) => api.delete<{ ok: boolean }>(`${tenant(id)}/letters/${String(letter)}`),
  addLetter: (id: number, letter: NewLetter) => {
    const form = new FormData();
    // The file last: the server reads the fields before it.
    form.append('kind', letter.kind);
    form.append('referenceNo', letter.referenceNo);
    form.append('letterDate', letter.letterDate);
    form.append('file', letter.file);
    return api.postForm<{ ok: boolean }>(`${tenant(id)}/letters`, form);
  },
  administrators: () =>
    api.get<{ administrators: AdministratorRow[]; me: number }>('/api/administrator/administrators'),
  addAdministrator: (input: Proof & { name: string; email: string }) =>
    api.post<Invitation & { email: string }>('/api/administrator/administrators', input),
  resetAdministrator: (id: number, proof: Proof) =>
    api.post<Invitation & { email: string }>(`/api/administrator/administrators/${String(id)}/invitation`, proof),
  stopAdministrator: (id: number, proof: Proof) =>
    api.post<{ ok: boolean }>(`/api/administrator/administrators/${String(id)}/off`, proof),
  rename: (name: string) => api.put<{ ok: boolean }>('/api/administrator/account', { name }),
  changePassword: (input: Proof & { newPassword: string }) =>
    api.post<{ ok: boolean }>('/api/administrator/account/password', input),
  startTwoFactor: (proof: Proof) => api.post<TwoFactorSetup>('/api/administrator/account/two-factor', proof),
  finishTwoFactor: (setup: string, code: string) =>
    api.put<{ ok: boolean }>('/api/administrator/account/two-factor', {
      setup,
      code,
    }),
  mail: () => api.get<MailState>('/api/administrator/mail'),
  saveMail: (input: MailSettings & { password?: string }) => api.put<MailState>('/api/administrator/mail', input),
  removeMail: () => api.delete<MailState>('/api/administrator/mail'),
  testMail: () => api.post<{ to: string; problem: string | null }>('/api/administrator/mail/test'),
  actions: (page: number, pageSize: number) =>
    api.get<{ total: number; actions: Action[] }>(
      `/api/administrator/actions?page=${String(page)}&pageSize=${String(pageSize)}`,
    ),
  visits: (page: number, pageSize: number) =>
    api.get<{ total: number; visits: Visit[] }>(
      `/api/administrator/visits?page=${String(page)}&pageSize=${String(pageSize)}`,
    ),
  /**
   * Both load the page anew. Nothing read in one tenant may still be in memory on the screens of
   * another, and a fresh page is the one way to be sure of that.
   */
  enter: async (id: number): Promise<void> => {
    await api.post(`${tenant(id)}/enter`);
    window.location.assign('/');
  },
  leave: async (): Promise<void> => {
    await api.post('/api/administrator/leave');
    window.location.assign('/pusat');
  },
  invitation: (token: string) =>
    api.get<{
      organisation: string;
      name: string;
      email: string;
      passwordMinLength: number;
      locale: string;
    }>(`/api/jemputan/${encodeURIComponent(token)}`),
  administratorInvitation: (token: string) =>
    api.get<
      {
        name: string;
        email: string;
        passwordMinLength: number;
      } & TwoFactorSetup
    >(`/api/jemputan/pentadbir/${encodeURIComponent(token)}`),
  acceptAdministrator: (token: string, input: { password: string; setup: string; code: string }) =>
    api.post<{ ok: boolean }>(`/api/jemputan/pentadbir/${encodeURIComponent(token)}`, input),
  accept: (token: string, password: string) =>
    api.post<{ ok: boolean }>(`/api/jemputan/${encodeURIComponent(token)}`, {
      password,
    }),
};
