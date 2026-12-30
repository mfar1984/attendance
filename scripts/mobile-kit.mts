/**
 * Shared fixtures for the phone app tests (`test-mobile-*.mts`). Not a test itself.
 *
 * Builds the routes in-process behind the REAL auth hook (cookie and bearer), so what is tested is
 * the same path a request takes in production. Creates its own roles, staff, accounts, sessions,
 * app client and location with a unique stamp, and removes them in `cleanup()`. The phone app
 * settings (`hr_module_settings`, module `mobile`) are put back exactly as they were.
 *
 * No message leaves this machine: the push tests use a recording transport.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';

import cookie from '@fastify/cookie';
import Fastify, { type FastifyInstance } from 'fastify';

const { db } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { registerAuthHooks, SESSION_COOKIE } = await import('../apps/server/src/auth/plugin.js');
const { hashPassword } = await import('../apps/server/src/auth/service.js');
const { hashSessionToken, newSessionToken } = await import('../apps/server/src/crypto.js');
const { invalidateMobileSettings } = await import('../apps/server/src/mobile/settings.js');
const { invalidateAppClients } = await import('../apps/server/src/mobile/tokens.js');
const { selfieDirectory } = await import('../apps/server/src/mobile/selfie.js');

export let passes = 0;
export let failures = 0;
export function check(label: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes += 1;
  else failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[GAGAL]'} ${label}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}
export function section(title: string): void {
  console.log(`\n${title}`);
}
export function finish(): void {
  console.log(`\n${passes} lulus, ${failures} gagal`);
  if (failures > 0) process.exit(1);
  console.log('Semua semakan lulus.');
}

export type Who = 'staffA' | 'staffB' | 'staffC' | 'admin' | 'viewer' | 'clerk';

/** Roles: staff hold nothing; `admin` holds the phone app screen and staff accounts; `viewer` only views. */
const ROLE_DEFS: Record<Who, Record<string, string[]>> = {
  staffA: {},
  staffB: {},
  staffC: {},
  admin: {
    'settings.users.mobile': ['view', 'edit', 'suspend', 'selfie'],
    'settings.users.staff': ['create', 'view', 'edit', 'delete', 'suspend', 'activate', 'reset', 'unbind'],
  },
  viewer: { 'settings.users.mobile': ['view'] },
  clerk: { 'schedule.leave': ['view'] },
};

export interface Person {
  accountId: number;
  staffId: number;
  roleId: number;
  email: string;
  employeeNo: string;
  fullName: string;
  /** Raw session cookie value. */
  session: string;
}

export interface Reply {
  status: number;
  body: Record<string, any>;
  headers: Record<string, unknown>;
  raw: Buffer;
}

export interface CallOptions {
  payload?: unknown;
  bearer?: string;
  /** A person's session cookie, or a raw cookie value. */
  as?: Who;
  cookie?: string;
  headers?: Record<string, string>;
  /** Defaults to a random address, so the route rate limits only bite where a test asks them to. */
  remoteAddress?: string;
}

export interface Kit {
  app: FastifyInstance;
  prisma: ReturnType<typeof db>;
  stamp: string;
  password: string;
  people: Record<Who, Person>;
  clientId: string;
  appClientDbId: number;
  locationId: number;
  location: { latitude: number; longitude: number; radiusM: number };
  call(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, options?: CallOptions): Promise<Reply>;
  setMobile(values: Record<string, string>): Promise<void>;
  newInstallation(): string;
  login(who: Who, installationId: string, extra?: Record<string, unknown>): Promise<Reply>;
  cleanup(): Promise<void>;
}

export async function createKit(options: {
  register: Array<(app: FastifyInstance) => Promise<void>>;
  rateLimit?: boolean;
}): Promise<Kit> {
  const prisma = db();
  const stamp = `${String(Date.now()).slice(-6)}${randomBytes(2).toString('hex')}`;
  const password = `Ujian-${randomBytes(9).toString('base64url')}`;
  const passwordHash = await hashPassword(password);

  const priorMobile = await prisma.hrModuleSetting.findMany({ where: { module: 'mobile' } });
  const created = { roles: [] as number[], staff: [] as number[], locationId: 0, appClientId: 0 };

  const pattern = await prisma.workPattern.findFirst({ select: { id: true } });
  // Hospital car park, Sibu: any fixed point will do, these are the coordinates the tests measure from.
  const location = { latitude: 2.2873, longitude: 111.8305, radiusM: 200 };
  const loc = await prisma.location.create({
    data: { name: `Ujian Telefon ${stamp}`, latitude: location.latitude, longitude: location.longitude, geofenceRadiusM: location.radiusM },
  });
  created.locationId = loc.id;

  const people = {} as Record<Who, Person>;
  for (const who of Object.keys(ROLE_DEFS) as Who[]) {
    const role = await prisma.role.create({ data: { name: `Ujian Telefon ${who} ${stamp}`, permissions: ROLE_DEFS[who] } });
    created.roles.push(role.id);
    const staff = await prisma.staff.create({
      data: {
        employeeNo: `TEL-${who}-${stamp}`.slice(0, 32),
        fullName: `Ujian Telefon ${who} ${stamp}`,
        ...(pattern === null ? {} : { workPatternId: pattern.id }),
        // staffC has no work location, for the "geofence not set" case.
        ...(who === 'staffC' ? {} : { locationId: loc.id }),
      },
    });
    created.staff.push(staff.id);
    const email = `tel-${who.toLowerCase()}-${stamp}@ujian.invalid`;
    const account = await prisma.userAccount.create({
      data: {
        staffId: staff.id,
        email,
        roleId: role.id,
        accountType: who === 'admin' ? 'admin' : 'staff',
        status: 'active',
        passwordHash,
        allowAppCheckIn: who.startsWith('staff'),
      },
    });
    const session = newSessionToken();
    await prisma.session.create({
      data: { tokenHash: hashSessionToken(session), accountId: account.id, expiresAt: new Date(Date.now() + 3_600_000) },
    });
    people[who] = {
      accountId: account.id,
      staffId: staff.id,
      roleId: role.id,
      email,
      employeeNo: staff.employeeNo,
      fullName: staff.fullName,
      session,
    };
  }

  const clientId = `app_and_ujian${stamp}`;
  const client = await prisma.appClient.create({
    data: { name: `Ujian Telefon ${stamp}`, platform: 'android', clientId, secretHash: 'tidak-digunakan', minVersion: '1.0.0' },
  });
  created.appClientId = client.id;
  invalidateAppClients();

  const app = Fastify();
  await app.register(cookie);
  if (options.rateLimit === true) {
    const { default: rateLimit } = await import('@fastify/rate-limit');
    await app.register(rateLimit, { max: 1000, timeWindow: '1 minute' });
  }
  registerAuthHooks(app);
  app.setErrorHandler((error, _request, reply) =>
    error instanceof HttpError
      ? sendError(reply, error)
      : reply.status((error as { statusCode?: number }).statusCode ?? 500).send({ error: String(error) }),
  );
  for (const plugin of options.register) await app.register(plugin);
  await app.ready();

  const kit: Kit = {
    app,
    prisma,
    stamp,
    password,
    people,
    clientId,
    appClientDbId: client.id,
    locationId: loc.id,
    location,
    async call(method, url, call = {}) {
      const headers: Record<string, string> = { ...(call.headers ?? {}) };
      if (call.bearer !== undefined) headers.authorization = `Bearer ${call.bearer}`;
      const cookieValue = call.as !== undefined ? people[call.as].session : call.cookie;
      if (cookieValue !== undefined) headers.cookie = `${SESSION_COOKIE}=${cookieValue}`;
      const response = await app.inject({
        method,
        url,
        headers,
        remoteAddress: call.remoteAddress ?? `10.${String(randomBytes(1)[0])}.${String(randomBytes(1)[0])}.${String(randomBytes(1)[0])}`,
        ...(call.payload === undefined ? {} : { payload: call.payload as never }),
      });
      let body: Record<string, any> = {};
      try {
        body = response.json();
      } catch {
        body = {};
      }
      return { status: response.statusCode, body, headers: response.headers as Record<string, unknown>, raw: response.rawPayload };
    },
    async setMobile(values) {
      for (const [key, value] of Object.entries(values)) {
        await prisma.hrModuleSetting.upsert({
          where: { module_key: { module: 'mobile', key } },
          create: { module: 'mobile', key, value },
          update: { value },
        });
      }
      invalidateMobileSettings();
    },
    newInstallation() {
      return `ujian-${randomUUID()}`;
    },
    async login(who, installationId, extra = {}) {
      return kit.call('POST', '/api/app/token', {
        payload: {
          clientId,
          email: people[who].email,
          password,
          installationId,
          deviceName: 'Telefon Ujian',
          platform: 'android',
          appVersion: '1.0.0',
          ...extra,
        },
      });
    },
    async cleanup() {
      await app.close();
      // Selfie files of the run's punches: the rows go with the punches, the files would not.
      const photos = await prisma.appPunch.findMany({
        where: { staffId: { in: created.staff }, photoName: { not: null } },
        select: { photoName: true },
      });
      for (const photo of photos) {
        await unlink(resolve(selfieDirectory(), photo.photoName!)).catch(() => undefined);
      }
      await prisma.appPhotoAccessLog.deleteMany({ where: { staffId: { in: created.staff } } });
      // What the run's own accounts wrote to the audit and activity logs.
      const accountIds = Object.values(people).map((person) => person.accountId);
      await prisma.auditLog.deleteMany({ where: { accountId: { in: accountIds } } });
      await prisma.activityLog.deleteMany({ where: { accountId: { in: accountIds } } });
      // Accounts first (their tokens, sessions and push devices cascade), then staff (punches cascade).
      await prisma.userAccount.deleteMany({ where: { staffId: { in: created.staff } } });
      await prisma.attendanceException.deleteMany({ where: { staffId: { in: created.staff } } });
      await prisma.attendanceRecord.deleteMany({ where: { staffId: { in: created.staff } } });
      await prisma.staff.deleteMany({ where: { id: { in: created.staff } } });
      await prisma.role.deleteMany({ where: { id: { in: created.roles } } });
      await prisma.appClient.deleteMany({ where: { id: created.appClientId } });
      await prisma.location.deleteMany({ where: { id: created.locationId } });
      await prisma.hrModuleSetting.deleteMany({ where: { module: 'mobile' } });
      for (const row of priorMobile) {
        await prisma.hrModuleSetting.create({
          data: { module: row.module, key: row.key, value: row.value, updatedBy: row.updatedBy },
        });
      }
      invalidateMobileSettings();
      invalidateAppClients();
    },
  };
  return kit;
}
