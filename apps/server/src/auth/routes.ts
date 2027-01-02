import { isSelfServiceOnly } from '@attendance/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { db } from '../db.js';
import { clientIp, parseBody, unauthorized, userAgent } from '../http.js';
import { administratorLogin, endAdministratorSession, findAdministrator, type Administrator } from '../tenant/administrators.js';
import { hasTenantContext, runInTenant, tenancyEnabled } from '../tenant/context.js';
import { closedBecause, findTenant, refusal, tenantForEmail, today } from '../tenant/control.js';
import { SESSION_COOKIE, sessionCookieOptions, sessionToken } from './plugin.js';
import { login, revokeSession, type AuthenticatedUser } from './service.js';

const loginSchema = z.object({
  email: z.email('Emel tidak sah'),
  password: z.string().min(1, 'Kata laluan diperlukan'),
  /** Required for administrator accounts; ignored for staff app logins. */
  totp: z
    .string()
    .regex(/^\d{6}$/, 'Kod 2FA mesti 6 digit')
    .optional(),
});

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/auth/login', async (request, reply) => {
    const body = parseBody(loginSchema, request.body);

    const result = await signIn({
      email: body.email,
      password: body.password,
      ...(body.totp ? { totp: body.totp } : {}),
      ...(clientIp(request) ? { ipAddress: clientIp(request) } : {}),
      ...(userAgent(request) ? { userAgent: userAgent(request) } : {}),
    });

    reply.setCookie(SESSION_COOKIE, result.token, sessionCookieOptions(result.expiresAt));
    if (result.user === null) {
      return { user: null, administrator: result.administrator, managing: null, display: CONSOLE_DISPLAY };
    }
    return {
      user: result.user,
      /** The staff menu rather than the back office. See `isSelfServiceOnly`. */
      selfServiceOnly: isSelfServiceOnly(result.user.permissions),
      expiresAt: result.expiresAt,
      endsOn: isSelfServiceOnly(result.user.permissions) ? null : result.endsOn,
      display: result.display,
    };
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const token = sessionToken(request);
    if (request.administrator !== undefined) await endAdministratorSession(request.administrator);
    else if (token && hasTenantContext()) await revokeSession(token);
    reply.clearCookie(SESSION_COOKIE, { path: '/' });
    return { ok: true };
  });

  /** Lets the web client restore state on reload without storing anything itself. */
  app.get('/api/auth/me', async (request) => {
    const administrator = request.administrator?.administrator;
    if (administrator !== undefined && !request.user) {
      return { user: null, administrator, managing: null, display: CONSOLE_DISPLAY };
    }
    if (!request.user) throw unauthorized();
    return {
      ...(administrator === undefined
        ? {}
        : { administrator, managing: { id: request.tenant?.id, name: request.tenant?.name } }),
      user: request.user,
      selfServiceOnly: isSelfServiceOnly(request.user.permissions),
      endsOn: isSelfServiceOnly(request.user.permissions) ? null : await endingSoon(request.tenant?.id),
      display: await displayPreferences(request.user.locale),
    };
  });
}

const WARNING_DAYS = 30;

/** The tenant's last day once it is near, so that its own people see it coming. */
async function endingSoon(tenantId: number | undefined): Promise<string | null> {
  const endsOn = tenantId === undefined ? null : ((await findTenant(tenantId))?.endsOn ?? null);
  if (endsOn === null) return null;
  return Date.parse(endsOn) - Date.parse(today()) <= WARNING_DAYS * 86_400_000 ? endsOn : null;
}

type DisplayPreferences = Awaited<ReturnType<typeof displayPreferences>>;

/** The administrator's own screens belong to no organisation, so they follow the product's defaults. */
const CONSOLE_DISPLAY: Omit<DisplayPreferences, 'locale'> & { locale: string | null } = {
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12',
  weekStart: '1',
  organisationName: null,
  logoUrl: null,
  // Null: the browser keeps the language it last used.
  locale: null,
};

type SignedIn = { token: string; expiresAt: Date } & (
  | { user: AuthenticatedUser; display: DisplayPreferences; endsOn: string | null }
  | { user: null; administrator: Administrator }
);

/**
 * One sign-in page for everybody: the email says whether this is an administrator or whose tenant.
 *
 * An email nobody has is refused in the words a wrong password is, as it always was.
 */
async function signIn(input: Parameters<typeof login>[0]): Promise<SignedIn> {
  const here = async (): Promise<Extract<SignedIn, { user: AuthenticatedUser }>> => {
    const result = await login(input);
    return { ...result, display: await displayPreferences(result.user.locale), endsOn: null };
  };
  if (!tenancyEnabled()) return here();

  const row = await findAdministrator(input.email);
  if (row !== null) {
    const result = await administratorLogin(row, input);
    return { ...result, token: `a.${result.token}`, user: null };
  }
  const tenant = await tenantForEmail(input.email);
  if (tenant === null) throw unauthorized('Emel atau kata laluan tidak betul');
  const closed = closedBecause(tenant);
  if (closed !== null) throw refusal(403, `error.tenant.${closed}`, `tenant_${closed}`);
  const result = await runInTenant(tenant, here);
  return { ...result, endsOn: await endingSoon(tenant.id), token: `t${String(tenant.id)}.${result.token}` };
}

/**
 * Display preferences, carried on the session rather than read from `/api/settings`.
 *
 * Every screen formats a time, and only a handful of roles may view the settings bundle.
 * Reading them from there would mean a clerk sees 24-hour clocks because they cannot open
 * the page that says 12. The date and time formats are not secrets and not per-user — they
 * describe how this deployment writes a date.
 *
 * `locale` is the exception: it is per-person, and `chosen` is the code stored on the
 * account. Resolved here rather than on the client so there is one answer to "which
 * language is this session in" and the client cannot hold a different one.
 */
async function displayPreferences(chosen: string | null): Promise<{
  dateFormat: string;
  timeFormat: '12' | '24';
  weekStart: '0' | '1';
  organisationName: string | null;
  logoUrl: string | null;
  locale: string;
}> {
  const rows = await db().setting.findMany({
    where: {
      key: {
        in: [
          'organisation.dateFormat',
          'organisation.timeFormat',
          'organisation.weekStart',
          'organisation.name',
          'organisation.logoPath',
        ],
      },
    },
  });
  const values = new Map(rows.map((row) => [row.key, row.value]));
  const text = (key: string): string | null =>
    typeof values.get(key) === 'string' ? String(values.get(key)) : null;

  /**
   * The language this session reads the interface in.
   *
   * The person's own choice where they made one, the deployment default otherwise, and the
   * source language if neither resolves — there is always a source, and it is the only
   * language guaranteed to be complete.
   *
   * The stored choice is checked against `active` on every read, not just when it was
   * saved. A language can be switched off after somebody picked it, and honouring a stale
   * choice would show that person the half-and-half screen `active` exists to prevent —
   * except silently, and only to them, which is the hardest version of it to diagnose.
   */
  const [picked, fallback] = await Promise.all([
    chosen === null
      ? Promise.resolve(null)
      : db()
          .translationLocale.findFirst({
            where: { code: chosen, active: true },
            select: { code: true },
          })
          .catch(() => null),
    db()
      .translationLocale.findFirst({ where: { isDefault: true, active: true }, select: { code: true } })
      .catch(() => null),
  ]);

  return {
    dateFormat: text('organisation.dateFormat') ?? 'DD/MM/YYYY',
    timeFormat: text('organisation.timeFormat') === '12' ? '12' : '24',
    weekStart: text('organisation.weekStart') === '0' ? '0' : '1',
    organisationName: text('organisation.name'),
    // The URL, never the filename. Absent rather than broken when nothing is uploaded.
    logoUrl: text('organisation.logoPath') === null ? null : '/api/branding/logo',
    locale: picked?.code ?? fallback?.code ?? 'ms',
  };
}
