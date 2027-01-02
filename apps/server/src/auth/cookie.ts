import type { FastifyRequest } from 'fastify';

export const SESSION_COOKIE = 'attendance_session';

/**
 * The session token inside the cookie.
 *
 * With several tenants the cookie also says whose session it is, `t<id>.` before the token, so
 * the right database can be opened. A single-organisation installation stores the token alone.
 */
export function sessionToken(request: FastifyRequest): string | undefined {
  return request.cookies[SESSION_COOKIE]?.replace(/^(?:t\d{1,9}|a)\./, '');
}
