import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { STATE_CODES, type StateCode } from '@attendance/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { db } from '../db.js';
import { clientIp, conflict, parseBody, unauthorized } from '../http.js';
import { logger } from '../logger.js';
import { recordActivity } from '../logging/activity.js';
import { publicOrigin } from '../net/public-origin.js';
import { enterTenant, leaveTenant, type AdministratorSession } from './administrators.js';
import { backupPath, runInTenant, storagePath, tenancyEnabled } from './context.js';
import {
  controlRows,
  listTenants,
  quoteName,
  setTenantStatus,
  tenantOrFail,
  TENANT_TYPES,
  type TenantRecord,
} from './control.js';
import { acceptInvitation, createTenant, findInvitation, inviteOwner } from './provision.js';

/**
 * The administrator's own screens, and the page a new owner sets a password on.
 *
 * Not registered on a single-organisation installation: there is nobody who could use them.
 */
export async function administratorRoutes(app: FastifyInstance): Promise<void> {
  if (!tenancyEnabled()) return;

  const administratorOnly = {
    preHandler: async (request: FastifyRequest): Promise<void> => {
      if (request.administrator === undefined) throw unauthorized();
    },
  };
  const sessionOf = (request: FastifyRequest): AdministratorSession => {
    if (request.administrator === undefined) throw unauthorized();
    return request.administrator;
  };
  const tenantOf = (request: FastifyRequest): Promise<TenantRecord> =>
    tenantOrFail(z.object({ id: z.coerce.number().int().positive() }).parse(request.params).id);

  app.get('/api/administrator/tenants', administratorOnly, async () => ({
    tenants: await Promise.all(
      (await listTenants()).map(async (tenant) => ({ ...describe(tenant), ...(await usageOf(tenant)) })),
    ),
  }));

  app.post('/api/administrator/tenants', administratorOnly, async (request) => {
    const body = parseBody(
      z.object({
        name: z.string().trim().min(1).max(160),
        type: z.enum(TENANT_TYPES),
        registrationNo: z.string().trim().max(64).default(''),
        locale: z.enum(['ms', 'en']),
        ownerName: z.string().trim().min(1).max(120),
        ownerEmail: z.email('Emel tidak sah').max(190),
        leaveTypes: z.boolean(),
        holidayState: z.enum(STATE_CODES as [StateCode, ...StateCode[]]).nullable(),
      }),
      request.body,
    );
    const tenant = await createTenant({ ...body, registrationNo: body.registrationNo || null });
    return { tenant: describe(tenant), invitation: await inviteOwner(tenant, publicOrigin(request)) };
  });

  app.get('/api/administrator/tenants/:id', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const [usage, files] = await Promise.all([
      usageOf(tenant),
      runInTenant(tenant, async () => ({
        storedBytes: (await measure(storagePath())).bytes,
        lastBackupAt: (await measure(backupPath())).newest,
      })),
    ]);
    return { ...describe(tenant), ...usage, ...files };
  });

  app.post('/api/administrator/tenants/:id/invitation', administratorOnly, async (request) =>
    inviteOwner(await tenantOf(request), publicOrigin(request)),
  );

  app.post('/api/administrator/tenants/:id/suspend', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    if (tenant.status === 'suspended') throw conflict('Tenant ini sudah digantung.');
    await setTenantStatus(tenant.id, 'suspended');
    return { ok: true };
  });

  app.post('/api/administrator/tenants/:id/restore', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    if (tenant.status !== 'suspended') throw conflict('Tenant ini tidak digantung.');
    // Back to where it was: an owner who never accepted the invitation still has to.
    const accepted = await runInTenant(tenant, () =>
      db().userAccount.findFirst({ where: { passwordHash: { not: null } }, select: { id: true } }),
    );
    await setTenantStatus(tenant.id, accepted === null ? 'pending' : 'active');
    return { ok: true };
  });

  app.post('/api/administrator/tenants/:id/enter', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const session = sessionOf(request);
    await noteLeaving(session, request);
    await enterTenant(session, tenant, clientIp(request) ?? null);
    await note(session, tenant, 'administrator.enter', request);
    return { ok: true };
  });

  app.post('/api/administrator/leave', administratorOnly, async (request) => {
    const session = sessionOf(request);
    await noteLeaving(session, request);
    await leaveTenant(session);
    return { ok: true };
  });

  app.get('/api/administrator/administrators', administratorOnly, async () => ({
    administrators: (
      await controlRows<{ id: number; name: string; email: string; two_factor: number; last_login_at: Date | null }>(
        `SELECT id, name, email, totp_secret_encrypted IS NOT NULL AS two_factor, last_login_at
           FROM administrators WHERE active = 1 ORDER BY name`,
      )
    ).map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      twoFactor: row.two_factor === 1,
      lastLoginAt: row.last_login_at,
    })),
  }));

  app.get('/api/administrator/visits', administratorOnly, async (request) => {
    const query = z
      .object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(30) })
      .parse(request.query);
    const [count] = await controlRows<{ total: number }>('SELECT COUNT(*) AS total FROM access_visits');
    /*
     * A session that ran out leaves its visit open. It ended when it was last seen, and saying the
     * administrator is still inside would be wrong for as long as nobody noticed.
     */
    const rows = await controlRows<{
      id: number;
      administrator_name: string;
      tenant_name: string | null;
      entered_at: Date;
      left_at: Date | null;
      changes: number;
    }>(
      `SELECT v.id, v.administrator_name, t.name AS tenant_name, v.entered_at, v.changes,
              CASE WHEN v.left_at IS NOT NULL THEN v.left_at
                   WHEN EXISTS (SELECT 1 FROM administrator_sessions s WHERE s.visit_id = v.id AND s.expires_at > ?) THEN NULL
                   ELSE v.last_seen_at END AS left_at
         FROM access_visits v LEFT JOIN tenants t ON t.id = v.tenant_id
        ORDER BY v.id DESC LIMIT ? OFFSET ?`,
      [new Date(), query.pageSize, (query.page - 1) * query.pageSize],
    );
    return {
      total: count?.total ?? 0,
      page: query.page,
      pageSize: query.pageSize,
      visits: rows.map((row) => ({
        id: row.id,
        administrator: row.administrator_name,
        tenant: row.tenant_name,
        enteredAt: row.entered_at,
        leftAt: row.left_at,
        changes: row.changes,
      })),
    };
  });

  // -------------------------------------------------------------------------
  // The owner's invitation. No session: the token in the address is the credential.
  // -------------------------------------------------------------------------

  const fewTries = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };
  const tokenOf = (request: FastifyRequest): string =>
    z.object({ token: z.string().min(20).max(100) }).parse(request.params).token;

  app.get('/api/jemputan/:token', fewTries, async (request) => {
    const { tenant, email, passwordMinLength } = await findInvitation(tokenOf(request));
    return { organisation: tenant.name, name: tenant.ownerName, email, passwordMinLength, locale: tenant.locale };
  });

  app.post('/api/jemputan/:token', fewTries, async (request) => {
    const body = parseBody(z.object({ password: z.string().min(8).max(200) }), request.body);
    await acceptInvitation(tokenOf(request), body.password);
    return { ok: true };
  });
}

/**
 * A visit is also written in the tenant's own log, where its owner can see it. As a warning, which
 * is the lowest level no setting of theirs hides.
 */
async function note(
  session: AdministratorSession,
  tenant: TenantRecord,
  action: 'administrator.enter' | 'administrator.leave',
  request: FastifyRequest,
): Promise<void> {
  await runInTenant(tenant, () =>
    recordActivity({
      request,
      action,
      category: 'auth',
      level: 'warn',
      detail: action === 'administrator.enter' ? 'Administrator masuk ke tenant ini' : 'Administrator keluar daripada tenant ini',
      actorLabel: `${session.administrator.name} (Administrator)`,
    }),
  );
}

async function noteLeaving(session: AdministratorSession, request: FastifyRequest): Promise<void> {
  if (session.tenant !== null) await note(session, session.tenant, 'administrator.leave', request);
}

function describe(tenant: TenantRecord) {
  return {
    id: tenant.id,
    name: tenant.name,
    type: tenant.type,
    registrationNo: tenant.registrationNo,
    locale: tenant.locale,
    status: tenant.status,
    ownerName: tenant.ownerName,
    ownerEmail: tenant.ownerEmail,
    createdAt: tenant.createdAt,
  };
}

interface Usage {
  staff: number | null;
  terminals: number | null;
  terminalsOnline: number | null;
  lastActivityAt: Date | null;
}

/** Counted in the tenant's database over the central connection, so listing opens no pools. */
async function usageOf(tenant: TenantRecord): Promise<Usage> {
  const name = quoteName(tenant.databaseName);
  try {
    const [row] = await controlRows<{ staff: number; terminals: number; online: number; seen: Date | null }>(
      `SELECT (SELECT COUNT(*) FROM ${name}.staff WHERE active = 1) AS staff,
              (SELECT COUNT(*) FROM ${name}.devices WHERE active = 1) AS terminals,
              (SELECT COUNT(*) FROM ${name}.devices WHERE active = 1 AND status <> 'offline') AS online,
              (SELECT MAX(lastSeenAt) FROM ${name}.sessions) AS seen`,
    );
    if (row !== undefined) {
      return { staff: row.staff, terminals: row.terminals, terminalsOnline: row.online, lastActivityAt: row.seen };
    }
  } catch (error) {
    // One unreadable database must not take the whole list down; its row shows that it is unknown.
    logger().error({ err: error, tenant: tenant.id }, 'Could not read how a tenant is used');
  }
  return { staff: null, terminals: null, terminalsOnline: null, lastActivityAt: null };
}

async function measure(directory: string): Promise<{ bytes: number; newest: Date | null }> {
  const entries = await readdir(directory, { recursive: true, withFileTypes: true }).catch(() => []);
  let bytes = 0;
  let newest: Date | null = null;
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const info = await stat(join(entry.parentPath, entry.name)).catch(() => null);
    if (info === null) continue;
    bytes += info.size;
    if (newest === null || info.mtime > newest) newest = info.mtime;
  }
  return { bytes, newest };
}
