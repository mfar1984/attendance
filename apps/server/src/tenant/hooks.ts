import { LABELS } from '@attendance/shared';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { AGENT_PATH } from '../agent/routes.js';
import { readTokenFromHeaders, hashToken as hashApiToken } from '../api/tokens.js';
import { SESSION_COOKIE } from '../auth/cookie.js';
import { hashCredential, readAgentCredential } from '../devices/agents.js';
import { hashAnswerToken } from '../hr/offer-letter.js';
import { HttpError } from '../http.js';
import { ICLOCK_PATH } from '../ingest/iclock.js';
import { INGEST_PATH } from '../ingest/routes.js';
import { logger } from '../logger.js';
import { isStoreApp } from '../mobile/store-app.js';
import { hashAppToken, readAppBearer } from '../mobile/tokens.js';
import { countChange, resolveAdministrator, visitingUser, type AdministratorSession } from './administrators.js';
import { runInTenant, tenancyEnabled, type Tenant } from './context.js';
import { closedBecause, findTenant, locate, tenantForEmail, tenantOfDigest, type TenantRecord } from './control.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** The organisation this request belongs to. Absent on a single-organisation installation. */
    tenant?: Tenant;
    administrator?: AdministratorSession;
  }
}

/**
 * Places every request in its tenant, before anything else reads it.
 *
 * The tenant comes from the credential the request carries and from nothing else. There is no
 * header, path or parameter that names one, so there is nothing for a caller to change.
 *
 * A request with no credential goes on without a tenant. The sign-in page needs that; any other
 * route either answers 401 or, if it reads data, is stopped by `db()`.
 */
export function registerTenantHooks(app: FastifyInstance): void {
  if (!tenancyEnabled()) return;

  app.addHook('onRequest', (request, reply, done) => {
    continueWith(placeByCredential(request), request, reply, done);
  });

  /*
   * A second time, after the body has been read. The stream's own events run outside this
   * request's context, and a few sign-in routes carry their credential in the body.
   */
  app.addHook('preValidation', (request, reply, done) => {
    continueWith(
      request.tenant === undefined && request.administrator === undefined
        ? placeByBody(request)
        : Promise.resolve(),
      request,
      reply,
      done,
    );
  });

  app.addHook('onResponse', async (request, reply) => {
    const visit = request.administrator?.visitId;
    if (visit === undefined || visit === null) return;
    if (request.method === 'GET' || request.method === 'HEAD' || reply.statusCode >= 400) return;
    if (request.url.startsWith('/api/administrator/') || request.url.startsWith('/api/auth/')) return;
    await countChange(visit).catch((error: unknown) => {
      logger().error({ err: error, visit }, 'Could not count a change made by an administrator');
    });
  });
}

function continueWith(
  placed: Promise<void>,
  request: FastifyRequest,
  reply: FastifyReply,
  done: (error?: Error) => void,
): void {
  placed
    .then(
      () => null,
      (error: unknown) => error as Error,
    )
    .then((error) => {
      // Out of the promise, so an exception further down the request is not taken for one of ours.
      setImmediate(() => {
        if (error !== null) return done(error);
        if (request.tenant !== undefined) return runInTenant(request.tenant, () => done());
        if (isMachinePath(request.url) && reply.sent === false && refuseMachine(request, reply)) return;
        done();
      });
    })
    .catch(() => undefined);
}

const pathOf = (url: string): string => url.split('?')[0] ?? '';
const under = (path: string, root: string): boolean => path === root || path.startsWith(`${root}/`);

function isMachinePath(url: string): boolean {
  const path = pathOf(url);
  return under(path, ICLOCK_PATH) || (under(path, AGENT_PATH) && path !== `${AGENT_PATH}/enrol`);
}

/** The same answers these paths give to an unknown terminal or connector. */
function refuseMachine(request: FastifyRequest, reply: FastifyReply): true {
  logger().warn({ ip: request.ip, url: request.url }, 'Terminal or connector belongs to no tenant; refused');
  if (under(pathOf(request.url), ICLOCK_PATH)) void reply.status(404).type('text/plain').send('');
  else void reply.status(401).send({ error: 'Kredensial connector tidak sah atau tiada', code: 'unauthorized' });
  return true;
}

/** The people and integrations of a closed tenant are refused; its terminals are not. */
function open(tenant: TenantRecord | null): TenantRecord | undefined {
  return tenant === null || closedBecause(tenant) !== null ? undefined : tenant;
}

async function placeByCredential(request: FastifyRequest): Promise<void> {
  const path = pathOf(request.url);

  if (under(path, ICLOCK_PATH)) {
    const serial = (request.query as Record<string, unknown>)['SN'];
    if (typeof serial === 'string' && serial.trim() !== '' && serial.length <= 96) {
      request.tenant = (await locate('terminalSerial', serial.trim())) ?? undefined;
    }
    return;
  }
  if (path === INGEST_PATH) {
    request.tenant = (await tenantOfDigest(request.headers.authorization)) ?? undefined;
    return;
  }
  if (under(path, AGENT_PATH)) {
    const credential = readAgentCredential(request.headers);
    if (credential !== null) request.tenant = (await locate('agentSecret', hashCredential(credential))) ?? undefined;
    return;
  }
  // The page itself and its files. Nothing to place.
  if (!path.startsWith('/api/')) return;

  if (path.startsWith('/api/public/')) {
    const token = readTokenFromHeaders(request.headers);
    if (token !== null) request.tenant = open(await locate('apiToken', hashApiToken(token)));
    return;
  }
  const offer = /^\/api\/tawaran\/([^/]{1,200})(?:\/|$)/.exec(path)?.[1];
  if (offer !== undefined) {
    request.tenant = open(await locate('offerLink', hashAnswerToken(decodeURIComponent(offer))));
    return;
  }

  const cookie = request.cookies[SESSION_COOKIE];
  if (cookie) return placeBySession(request, cookie, path);

  const bearer = readAppBearer(request.headers.authorization);
  if (bearer !== null) request.tenant = open(await locate('appAccess', hashAppToken(bearer)));
}

async function placeBySession(request: FastifyRequest, cookie: string, path: string): Promise<void> {
  const owned = /^t(\d{1,9})\./.exec(cookie);
  if (owned !== null) {
    // The number only says which database to look in; the token must be found there.
    request.tenant = open(await findTenant(Number(owned[1])));
    return;
  }
  if (!cookie.startsWith('a.')) return;

  const session = await resolveAdministrator(cookie.slice(2));
  if (session === null) return;
  request.administrator = session;
  const { tenant } = session;
  if (tenant === null) return;

  /*
   * The account a visit acts through is nobody's own. A request filed from it, or a password set
   * on it, would be a record about a person who does not exist.
   */
  const own = under(path, '/api/saya') || under(path, '/api/profile');
  if (own && request.method !== 'GET' && request.method !== 'HEAD') {
    throw new HttpError(403, LABELS['error.tenant.ownPage'], 'forbidden', 'error.tenant.ownPage');
  }
  request.tenant = tenant;
  request.user = await runInTenant(tenant, () => visitingUser(session.administrator));
}

async function placeByBody(request: FastifyRequest): Promise<void> {
  const path = pathOf(request.url);
  const body = (request.body ?? {}) as Record<string, unknown>;
  const text = (key: string): string | null => {
    const value = typeof body === 'object' ? body[key] : undefined;
    return typeof value === 'string' && value.length > 0 && value.length <= 300 ? value : null;
  };

  if (path === '/api/app/token') {
    const email = text('email');
    if (email !== null) request.tenant = open(await tenantForEmail(email));
  } else if (path === '/api/app/token/refresh' || path === '/api/app/logout') {
    const token = text('refreshToken');
    if (token !== null) request.tenant = open(await locate('appRefresh', hashAppToken(token)));
  } else if (path === '/api/app/config') {
    const client = (request.query as Record<string, unknown>)['clientId'];
    // The published app's id is in several tenants and names none of them.
    if (typeof client === 'string' && client.length <= 64 && !isStoreApp(client)) request.tenant = open(await locate('appClient', client));
  } else if (path === `${AGENT_PATH}/enrol`) {
    const token = text('token');
    if (token !== null) request.tenant = (await locate('agentEnrol', hashCredential(token))) ?? undefined;
  }
}
