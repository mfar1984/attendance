import type { LabelKey } from '@attendance/shared';

import { api } from './api';

export type TenantStatus = 'active' | 'pending' | 'suspended';
export type TenantType = 'company' | 'ngo' | 'ministry' | 'agency';

export const TENANT_TYPES: Record<TenantType, LabelKey> = {
  company: 'admin.type.company',
  ngo: 'admin.type.ngo',
  ministry: 'admin.type.ministry',
  agency: 'admin.type.agency',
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
  staff: number | null;
  terminals: number | null;
  terminalsOnline: number | null;
  lastActivityAt: string | null;
}

export interface TenantDetail extends TenantSummary {
  storedBytes: number;
  lastBackupAt: string | null;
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
  administrators: () =>
    api.get<{
      administrators: Array<{ id: number; name: string; email: string; twoFactor: boolean; lastLoginAt: string | null }>;
    }>('/api/administrator/administrators'),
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
    api.get<{ organisation: string; name: string; email: string; passwordMinLength: number; locale: string }>(
      `/api/jemputan/${encodeURIComponent(token)}`,
    ),
  accept: (token: string, password: string) =>
    api.post<{ ok: boolean }>(`/api/jemputan/${encodeURIComponent(token)}`, { password }),
};
