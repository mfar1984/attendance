import { AsyncLocalStorage } from 'node:async_hooks';
import { resolve } from 'node:path';

import { loadEnv } from '../env.js';

/**
 * Which tenant the work in hand belongs to.
 *
 * ## Off unless `CONTROL_DATABASE_URL` is set
 *
 * Without it this installation serves one organisation, `DATABASE_URL` is its database, and
 * nothing in this folder changes what any request does.
 *
 * ## Fails closed
 *
 * With it set, `db()` has no default. Work that has not been told its tenant throws instead of
 * falling back to some database, because the fallback would be another organisation's data and
 * nothing on the screen would say so.
 */
export interface Tenant {
  id: number;
  slug: string;
  name: string;
  status: TenantStatus;
  databaseName: string;
}

export type TenantStatus = 'pending' | 'active' | 'suspended';

const storage = new AsyncLocalStorage<Tenant>();

export function tenancyEnabled(): boolean {
  return loadEnv().CONTROL_DATABASE_URL !== undefined;
}

export class TenantRequiredError extends Error {
  constructor() {
    super('No tenant for this work: refusing to choose a database');
    this.name = 'TenantRequiredError';
  }
}

/** The current tenant. Null means a single-organisation installation, never "unknown". */
export function currentTenant(): Tenant | null {
  if (!tenancyEnabled()) return null;
  const tenant = storage.getStore();
  if (tenant === undefined) throw new TenantRequiredError();
  return tenant;
}

export function hasTenantContext(): boolean {
  return !tenancyEnabled() || storage.getStore() !== undefined;
}

export function runInTenant<T>(tenant: Tenant, work: () => T): T {
  return storage.run(tenant, work);
}

/**
 * Keeps a callback in the tenant that created it.
 *
 * Event emitters call their listeners in the emitter's context, not the subscriber's, so a
 * listener registered by a request needs this to still belong to that request's tenant.
 */
export function bindTenant<A extends unknown[]>(callback: (...args: A) => void): (...args: A) => void {
  return AsyncLocalStorage.bind(callback);
}

const allStates: Array<Map<number, object>> = [];

/**
 * Process memory, kept apart per tenant.
 *
 * Module-level caches and counters are keyed by row ids, and the same id exists in every tenant's
 * database: one shared `Map` would answer tenant B's terminal 1 with tenant A's. This returns a
 * stand-in for the object whose every access goes to the current tenant's own copy, so the code
 * that uses it reads as it did before.
 */
export function perTenant<T extends object>(create: () => T): T {
  const states = new Map<number, T>();
  allStates.push(states);

  const own = (): T => {
    const key = currentTenant()?.id ?? 0;
    let state = states.get(key);
    if (state === undefined) {
      state = create();
      states.set(key, state);
    }
    return state;
  };

  return new Proxy({} as T, {
    get(_target, property) {
      const state = own();
      const value: unknown = Reflect.get(state, property, state);
      // Built-ins such as Map keep their contents in internal slots, which only the real object has.
      return typeof value === 'function'
        ? (value as (...args: unknown[]) => unknown).bind(state)
        : value;
    },
    set(_target, property, value) {
      return Reflect.set(own(), property, value);
    },
    has: (_target, property) => Reflect.has(own(), property),
    // For `{ ...state }`. The stand-in itself has no keys, so they are described as its own.
    ownKeys: () => Reflect.ownKeys(own()),
    getOwnPropertyDescriptor: (_target, property) => {
      const found = Reflect.getOwnPropertyDescriptor(own(), property);
      return found === undefined ? undefined : { ...found, configurable: true };
    },
    deleteProperty: (_target, property) => Reflect.deleteProperty(own(), property),
  });
}

/** Drops everything held for one tenant, for a tenant that was suspended or changed. */
export function forgetTenantState(tenantId: number): void {
  for (const states of allStates) states.delete(tenantId);
}

/**
 * A folder for files this tenant owns.
 *
 * The single-organisation layout is unchanged, so an installation that later becomes tenant one
 * moves its folder once and keeps every stored file name.
 */
export function storagePath(...parts: string[]): string {
  return resolve(tenantFolder(loadEnv().STORAGE_DIR), ...parts);
}

export function backupPath(...parts: string[]): string {
  return resolve(tenantFolder(loadEnv().BACKUP_DIR), ...parts);
}

function tenantFolder(root: string): string {
  const tenant = currentTenant();
  return tenant === null
    ? resolve(process.cwd(), root)
    : resolve(process.cwd(), root, 'tenants', tenant.slug);
}
