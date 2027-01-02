import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { STATE_CODES, type StateCode } from '@attendance/shared';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { db } from '../db.js';
import { clientIp, parseBody, unauthorized } from '../http.js';
import { MAX_DOCUMENT_BYTES } from '../hr/staff-records/files.js';
import { logger } from '../logger.js';
import { recordActivity } from '../logging/activity.js';
import { publicOrigin } from '../net/public-origin.js';
import {
  ADMINISTRATOR_PASSWORD_MIN,
  acceptAdministratorInvitation,
  addAdministrator,
  changeOwnPassword,
  changeOwnTwoFactor,
  confirmAdministrator,
  deactivateAdministrator,
  enterTenant,
  findAdministratorInvitation,
  inviteAgain,
  leaveTenant,
  listAdministrators,
  recordAction,
  renameAdministrator,
  startTwoFactor,
  type Administrator,
  type AdministratorAction,
  type AdministratorSession,
} from './administrators.js';
import { backupPath, runInTenant, storagePath, tenancyEnabled } from './context.js';
import {
  closedBecause,
  controlRows,
  listTenants,
  isOriginal,
  quoteName,
  refusal,
  setTenantStatus,
  tenantOrFail,
  TENANT_TYPES,
  type TenantRecord,
} from './control.js';
import { LETTER_KINDS, addLetter, listLetters, removeLetter, sendLetter } from './letters.js';
import { mailInput, mailSettings, removeMail, saveMail, sendMail, testMail } from './mail.js';
import { acceptInvitation, createTenant, editTenant, findInvitation, inviteOwner } from './provision.js';
import { removeTenant } from './remove.js';

const administratorOnly = {
  preHandler: async (request: FastifyRequest): Promise<void> => {
    if (request.administrator === undefined) throw unauthorized();
  },
};
const sessionOf = (request: FastifyRequest): AdministratorSession => {
  if (request.administrator === undefined) throw unauthorized();
  return request.administrator;
};
const idOf = (request: FastifyRequest): number =>
  z.object({ id: z.coerce.number().int().positive() }).parse(request.params).id;
const tenantOf = (request: FastifyRequest): Promise<TenantRecord> => tenantOrFail(idOf(request));

const did = (request: FastifyRequest, action: AdministratorAction, subject: string | null = null): Promise<void> =>
  recordAction(sessionOf(request), action, subject, clientIp(request) ?? null);

const day = z.iso.date().nullable();
const about = {
  name: z.string().trim().min(1).max(160),
  type: z.enum(TENANT_TYPES),
  registrationNo: z
    .string()
    .trim()
    .max(64)
    .default('')
    .transform((value) => value || null),
  startsOn: day,
  endsOn: day,
};
const inOrder = (period: { startsOn: string | null; endsOn: string | null }): void => {
  if (period.startsOn !== null && period.endsOn !== null && period.endsOn < period.startsOn) {
    throw refusal(400, 'error.tenant.period', 'period');
  }
};
/** The signed-in administrator's own password and code, asked for again. */
const proof = { password: z.string().min(1).max(200), totp: z.string().regex(/^\d{6}$/).optional() };
const newPassword = z.string().min(ADMINISTRATOR_PASSWORD_MIN).max(200);
const code = z.string().regex(/^\d{6}$/);

/**
 * The administrator's own screens, and the page a new owner sets a password on.
 *
 * Not registered on a single-organisation installation: there is nobody who could use them.
 */
export async function administratorRoutes(app: FastifyInstance): Promise<void> {
  if (!tenancyEnabled()) return;

  app.get('/api/administrator/tenants', administratorOnly, async () => ({
    tenants: await Promise.all(
      (await listTenants()).map(async (tenant) => ({ ...describe(tenant), ...(await usageOf(tenant)) })),
    ),
  }));

  app.post('/api/administrator/tenants', administratorOnly, async (request) => {
    const body = parseBody(
      z.object({
        ...about,
        locale: z.enum(['ms', 'en']),
        ownerName: z.string().trim().min(1).max(120),
        ownerEmail: z.email('Emel tidak sah').max(190),
        leaveTypes: z.boolean(),
        holidayState: z.enum(STATE_CODES as [StateCode, ...StateCode[]]).nullable(),
      }),
      request.body,
    );
    inOrder(body);
    const tenant = await createTenant(body);
    await did(request, 'tenant.create', tenant.name);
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
    return {
      ...describe(tenant),
      ...usage,
      ...files,
      letters: await listLetters(tenant.id),
      removable: !isOriginal(tenant.databaseName),
    };
  });

  app.put('/api/administrator/tenants/:id', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const body = parseBody(
      z.object({
        ...about,
        owner: z.object({ name: z.string().trim().min(1).max(120), email: z.email().max(190) }).nullable(),
      }),
      request.body,
    );
    inOrder(body);
    const moved = await editTenant(tenant, body);
    await did(request, 'tenant.edit', body.name);
    return { invitation: moved ? await inviteOwner(await tenantOrFail(tenant.id), publicOrigin(request)) : null };
  });

  app.post('/api/administrator/tenants/:id/delete', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const body = parseBody(z.object({ ...proof, name: z.string().max(200) }), request.body);
    if (body.name.trim() !== tenant.name) throw refusal(400, 'error.tenant.deleteName', 'name_differs');
    await confirmAdministrator(sessionOf(request), body);
    await removeTenant(tenant);
    await did(request, 'tenant.delete', tenant.name);
    return { ok: true };
  });

  app.get('/api/administrator/tenants/:id/letters/:letter', administratorOnly, async (request, reply) => {
    const { letter } = z.object({ letter: z.coerce.number().int().positive() }).parse(request.params);
    return sendLetter(reply, await tenantOf(request), letter);
  });

  app.delete('/api/administrator/tenants/:id/letters/:letter', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const { letter } = z.object({ letter: z.coerce.number().int().positive() }).parse(request.params);
    await removeLetter(tenant, letter);
    await did(request, 'letter.remove', tenant.name);
    return { ok: true };
  });

  app.post('/api/administrator/tenants/:id/invitation', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const invitation = await inviteOwner(tenant, publicOrigin(request));
    await did(request, 'tenant.invite', tenant.name);
    return invitation;
  });

  app.post('/api/administrator/tenants/:id/suspend', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    if (tenant.status === 'suspended') throw refusal(409, 'error.tenant.already', 'conflict');
    await setTenantStatus(tenant.id, 'suspended');
    await did(request, 'tenant.suspend', tenant.name);
    return { ok: true };
  });

  app.post('/api/administrator/tenants/:id/restore', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    if (tenant.status !== 'suspended') throw refusal(409, 'error.tenant.already', 'conflict');
    // Back to where it was: an owner who never accepted the invitation still has to.
    const accepted = await runInTenant(tenant, () =>
      db().userAccount.findFirst({ where: { passwordHash: { not: null } }, select: { id: true } }),
    );
    await setTenantStatus(tenant.id, accepted === null ? 'pending' : 'active');
    await did(request, 'tenant.restore', tenant.name);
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

  app.get('/api/administrator/administrators', administratorOnly, async (request) => ({
    administrators: await listAdministrators(),
    me: sessionOf(request).administrator.id,
  }));

  const invite = async (request: FastifyRequest, made: { person: Administrator; token: string }) => {
    await did(request, 'administrator.invite', made.person.email);
    const link = `${publicOrigin(request)}/jemputan/pentadbir/${made.token}`;
    return {
      email: made.person.email,
      link,
      // Nobody has said which language this person reads, so it is in both.
      sent: await sendMail({
        to: { name: made.person.name, address: made.person.email },
        subject: 'Your Pin TAMs administrator account / Akaun Administrator Pin TAMs',
        text: `An administrator account in Pin TAMs has been opened for you. Set it up here, within 7 days:\n${link}\n\nAkaun Administrator Pin TAMs telah dibuka untuk anda. Sediakannya di pautan di atas dalam 7 hari.`,
      }),
    };
  };

  app.post('/api/administrator/administrators', administratorOnly, async (request) => {
    const body = parseBody(
      z.object({ ...proof, name: z.string().trim().min(1).max(120), email: z.email().max(190) }),
      request.body,
    );
    await confirmAdministrator(sessionOf(request), body);
    return invite(request, await addAdministrator(body));
  });

  app.post('/api/administrator/administrators/:id/invitation', administratorOnly, async (request) => {
    await confirmAdministrator(sessionOf(request), parseBody(z.object(proof), request.body));
    return invite(request, await inviteAgain(sessionOf(request), idOf(request)));
  });

  app.post('/api/administrator/administrators/:id/off', administratorOnly, async (request) => {
    await confirmAdministrator(sessionOf(request), parseBody(z.object(proof), request.body));
    const person = await deactivateAdministrator(sessionOf(request), idOf(request));
    await did(request, 'administrator.off', person.email);
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // The administrator's own account
  // -------------------------------------------------------------------------

  app.put('/api/administrator/account', administratorOnly, async (request) => {
    const { name } = parseBody(z.object({ name: z.string().trim().min(1).max(120) }), request.body);
    await renameAdministrator(sessionOf(request), name);
    return { ok: true };
  });

  app.post('/api/administrator/account/password', administratorOnly, async (request) => {
    const body = parseBody(z.object({ ...proof, newPassword }), request.body);
    await confirmAdministrator(sessionOf(request), body);
    await changeOwnPassword(sessionOf(request), body.newPassword);
    await did(request, 'account.password');
    return { ok: true };
  });

  app.post('/api/administrator/account/two-factor', administratorOnly, async (request) => {
    await confirmAdministrator(sessionOf(request), parseBody(z.object(proof), request.body));
    return startTwoFactor(sessionOf(request).administrator);
  });

  app.put('/api/administrator/account/two-factor', administratorOnly, async (request) => {
    const body = parseBody(z.object({ setup: z.string().max(1000), code }), request.body);
    await changeOwnTwoFactor(sessionOf(request), body.setup, body.code);
    await did(request, 'account.twoFactor');
    return { ok: true };
  });

  // -------------------------------------------------------------------------
  // Mail for invitations
  // -------------------------------------------------------------------------

  app.get('/api/administrator/mail', administratorOnly, () => mailSettings());

  app.put('/api/administrator/mail', administratorOnly, async (request) => {
    const body = parseBody(mailInput, request.body);
    await saveMail(body);
    await did(request, 'mail.change', body.host);
    return mailSettings();
  });

  app.delete('/api/administrator/mail', administratorOnly, async (request) => {
    await removeMail();
    await did(request, 'mail.change');
    return mailSettings();
  });

  app.post('/api/administrator/mail/test', administratorOnly, async (request) => {
    const { name, email } = sessionOf(request).administrator;
    const problem = await testMail({
      to: { name, address: email },
      subject: 'Pin TAMs',
      text: 'The mail settings work. / Tetapan emel berfungsi.',
    });
    return { to: email, problem };
  });

  // -------------------------------------------------------------------------
  // The log
  // -------------------------------------------------------------------------

  const pageOf = (request: FastifyRequest): { page: number; pageSize: number } =>
    z
      .object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(30) })
      .parse(request.query);

  app.get('/api/administrator/actions', administratorOnly, async (request) => {
    const query = pageOf(request);
    const [count] = await controlRows<{ total: number }>('SELECT COUNT(*) AS total FROM administrator_actions');
    const rows = await controlRows<{
      id: number;
      administrator_name: string;
      action: AdministratorAction;
      subject: string | null;
      at: Date;
    }>('SELECT * FROM administrator_actions ORDER BY id DESC LIMIT ? OFFSET ?', [
      query.pageSize,
      (query.page - 1) * query.pageSize,
    ]);
    return {
      total: count?.total ?? 0,
      actions: rows.map((row) => ({
        id: row.id,
        administrator: row.administrator_name,
        action: row.action,
        subject: row.subject,
        at: row.at,
      })),
    };
  });

  app.get('/api/administrator/visits', administratorOnly, async (request) => {
    const query = pageOf(request);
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

  app.get('/api/jemputan/pentadbir/:token', fewTries, async (request) => {
    const person = await findAdministratorInvitation(tokenOf(request));
    return { name: person.name, email: person.email, passwordMinLength: ADMINISTRATOR_PASSWORD_MIN, ...startTwoFactor(person) };
  });

  app.post('/api/jemputan/pentadbir/:token', fewTries, async (request) => {
    const body = parseBody(z.object({ password: newPassword, setup: z.string().max(1000), code }), request.body);
    await acceptAdministratorInvitation(tokenOf(request), body);
    return { ok: true };
  });
}

/** Apart from the rest because it needs the multipart parser. See `app.ts`. */
export async function tenantLetterUploadRoutes(app: FastifyInstance): Promise<void> {
  if (!tenancyEnabled()) return;
  app.post('/api/administrator/tenants/:id/letters', administratorOnly, async (request) => {
    const tenant = await tenantOf(request);
    const part = await request.file({ limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 } });
    if (part === undefined) throw refusal(400, 'error.letter.kind', 'file_refused');
    const bytes = await part.toBuffer().catch((error: unknown) => {
      if ((error as { code?: string }).code === 'FST_REQ_FILE_TOO_LARGE') throw refusal(400, 'error.letter.size', 'file_refused');
      throw error;
    });
    // The fields come before the file in the form, so they have been read by now.
    const field = (name: string): unknown => (part.fields[name] as { value?: unknown } | undefined)?.value ?? '';
    const about = parseBody(
      z.object({
        kind: z.enum(LETTER_KINDS),
        referenceNo: z.string().trim().max(120).transform((value) => value || null),
        letterDate: z.union([z.iso.date(), z.literal('')]).transform((value) => value || null),
      }),
      { kind: field('kind'), referenceNo: field('referenceNo'), letterDate: field('letterDate') },
    );
    await addLetter(tenant, { ...about, bytes, addedBy: sessionOf(request).administrator.name });
    await did(request, 'letter.add', tenant.name);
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
    // What its people meet: a tenant outside its period is closed whatever else it is.
    status: closedBecause(tenant) ?? tenant.status,
    ownerName: tenant.ownerName,
    ownerEmail: tenant.ownerEmail,
    createdAt: tenant.createdAt,
    startsOn: tenant.startsOn,
    endsOn: tenant.endsOn,
    accepted: tenant.status !== 'pending',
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
