import type { FastifyRequest } from 'fastify';

import { loadEnv } from '../env.js';

/**
 * The address a link sent to somebody points at.
 *
 * `PUBLIC_URL` when set. Otherwise the origin of the browser that pressed send: in development
 * that is the Vite page (the API's own `Host` is rewritten by the proxy), and in production it is
 * the same origin the server serves the bundle from.
 */
export function publicOrigin(request: FastifyRequest): string {
  const configured = loadEnv().PUBLIC_URL;
  const candidates = [configured, request.headers.origin];
  for (const value of candidates) {
    if (typeof value !== 'string' || value.trim() === '') continue;
    try {
      return new URL(value.includes('://') ? value : `https://${value}`).origin;
    } catch {
      // try the next one
    }
  }
  const host = request.headers['x-forwarded-host'] ?? request.headers.host;
  return `${request.protocol}://${String(host)}`;
}
