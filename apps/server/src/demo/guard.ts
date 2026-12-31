import dns from 'node:dns';
import net from 'node:net';

import { parseDatabaseUrl } from '../env.js';

/**
 * Outbound network guard for the demo copy.
 *
 * A demo database is a copy, and a copy can carry settings nobody remembered: an SMTP profile,
 * a Telegram bot, a webhook, a terminal's address. Clearing them in the copy is the first line;
 * this is the one that does not depend on the copy being clean.
 *
 * It works at `net.Socket.prototype.connect` because every client this server uses ends there:
 * nodemailer, `fetch` (undici), the ISAPI digest client, TLS (a `TLSSocket` is a `Socket`). One
 * patch covers channels that do not exist yet. Loopback stays open, which is where the database
 * and the browser are.
 *
 * Some clients resolve a name themselves before connecting (nodemailer does), so the resolver is
 * guarded too: a name that is not this machine is refused before it is looked up, and nothing
 * leaves the machine even as a DNS query for an SMTP host.
 *
 * Refused connections fail the way an unreachable host fails — the socket emits an error — so
 * callers take the paths they already have for a dead server, and every refusal is counted and
 * reported on the console.
 */

const LOOPBACK_NAMES = new Set(['localhost', '127.0.0.1', '::1', '[::1]', '::ffff:127.0.0.1']);

export function isLoopbackHost(host: string | undefined): boolean {
  // Node's own default when no host is given.
  if (host === undefined || host === '') return true;
  const lower = host.toLowerCase();
  return LOOPBACK_NAMES.has(lower) || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(lower);
}

interface Target {
  host: string | undefined;
  port: unknown;
  /** A named pipe or Unix socket: local by construction. */
  path: boolean;
}

/**
 * Reads the destination out of every shape `Socket#connect` accepts.
 *
 * Node's own `net.connect` normalises its arguments into an array before calling this method, so
 * the first argument may be that array rather than the options object.
 */
export function connectTarget(args: unknown[]): Target {
  const first = Array.isArray(args[0]) ? (args[0] as unknown[])[0] : args[0];
  // Node's rule (`isPipeName`): a string that is not a number is a pipe path; a number, or a
  // string of digits, is a port with the host in the next argument.
  if (typeof first === 'number' || (typeof first === 'string' && /^\d+$/.test(first))) {
    const host = typeof args[1] === 'string' ? args[1] : undefined;
    return { host, port: first, path: false };
  }
  if (typeof first === 'string') return { host: undefined, port: undefined, path: true };
  if (first !== null && typeof first === 'object') {
    const options = first as { host?: unknown; port?: unknown; path?: unknown };
    if (typeof options.path === 'string') return { host: undefined, port: undefined, path: true };
    return { host: typeof options.host === 'string' ? options.host : undefined, port: options.port, path: false };
  }
  return { host: undefined, port: undefined, path: false };
}

let installed = false;
let refusals = 0;
/** Hosts besides this machine that may be reached: the database, for a script run on a server. */
const extraHosts = new Set<string>();

function hostAllowed(host: string | undefined): boolean {
  return isLoopbackHost(host) || (host !== undefined && extraHosts.has(host.toLowerCase()));
}

export function demoRefusals(): number {
  return refusals;
}

export interface GuardOptions {
  /**
   * Named hosts that stay reachable, by exact name or address. For `scripts/data-demo.mts`, which
   * runs on the production server and must reach its database (which may be on another machine)
   * and nothing else: not a terminal, not a mail relay, not a webhook.
   */
  allowHosts?: readonly string[];
}

export function installOutboundGuard(
  report: (message: string) => void = (message) => console.warn(message),
  options: GuardOptions = {},
): void {
  for (const host of options.allowHosts ?? []) if (host.trim() !== '') extraHosts.add(host.trim().toLowerCase());
  if (installed) return;
  installed = true;

  const original = net.Socket.prototype.connect;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (net.Socket.prototype as any).connect = function guardedConnect(this: net.Socket, ...args: unknown[]) {
    const target = connectTarget(args);
    if (target.path || hostAllowed(target.host)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (original as any).apply(this, args);
    }
    refusals += 1;
    const message = `DATA DEMO: sambungan keluar ke ${target.host}:${String(target.port)} disekat`;
    report(message);
    const error = Object.assign(new Error(message), { code: 'EDEMOBLOCKED' });
    process.nextTick(() => this.destroy(error));
    return this;
  };

  guardResolver(report);
}

const RESOLVER_FUNCTIONS = [
  'lookup',
  'resolve',
  'resolve4',
  'resolve6',
  'resolveAny',
  'resolveCname',
  'resolveMx',
  'resolveSrv',
  'resolveTxt',
] as const;

/** The resolver half: callback and promise forms of every lookup a client might use. */
function guardResolver(report: (message: string) => void): void {
  const refusal = (hostname: unknown): Error => {
    refusals += 1;
    const message = `DATA DEMO: carian DNS untuk ${String(hostname)} disekat`;
    report(message);
    return Object.assign(new Error(message), { code: 'EDEMOBLOCKED', hostname });
  };
  const allowed = (hostname: unknown): boolean =>
    typeof hostname === 'string' && (hostAllowed(hostname) || net.isIP(hostname) !== 0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const callbacks = dns as any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const promises = dns.promises as any;
  for (const name of RESOLVER_FUNCTIONS) {
    const original = callbacks[name];
    if (typeof original === 'function') {
      callbacks[name] = function guarded(hostname: unknown, ...rest: unknown[]) {
        if (allowed(hostname)) return original.call(dns, hostname, ...rest);
        const callback = [...rest].reverse().find((value) => typeof value === 'function') as
          | ((error: Error) => void)
          | undefined;
        const error = refusal(hostname);
        if (callback) process.nextTick(() => callback(error));
        return undefined;
      };
    }
    const originalPromise = promises[name];
    if (typeof originalPromise === 'function') {
      promises[name] = function guarded(hostname: unknown, ...rest: unknown[]) {
        if (allowed(hostname)) return originalPromise.call(dns.promises, hostname, ...rest);
        return Promise.reject(refusal(hostname));
      };
    }
  }
}

/**
 * The demo only ever runs against its own copy.
 *
 * A mistyped `DATABASE_URL` would otherwise start a rehearsal, with its workers off and its
 * settings copied, against a real database.
 */
export function assertDemoDatabase(databaseUrl: string): void {
  const { host, database } = parseDatabaseUrl(databaseUrl);
  if (database !== 'attendance_demo') {
    throw new Error(`DEMO_MODE hanya boleh dijalankan pada pangkalan data attendance_demo (bukan ${database}).`);
  }
  if (!isLoopbackHost(host)) {
    throw new Error('DEMO_MODE hanya boleh dijalankan pada pangkalan data di mesin ini.');
  }
}
