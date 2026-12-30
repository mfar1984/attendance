/**
 * Who may read the dashboard, profile photos and ingest statistics.
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-route-permissions.mts
 *
 * Each route is called through Fastify's inject with a stand-in session: a staff login whose role
 * grants nothing, a clerk with one permission, and an administrator. Writes two staff rows, one
 * avatar file and nothing else, and removes them at the end.
 *
 * - `/api/dashboard`: needs at least one permission.
 * - `/api/profile/photo/:staffId`: an account with no permission gets its own photo only; another
 *   person's id answers "not found".
 * - `/api/ingest/stats`: needs the terminals screen's permission.
 */
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import Fastify from 'fastify';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { HttpError, sendError } = await import('../apps/server/src/http.js');
const { loadEnv } = await import('../apps/server/src/env.js');
const { dashboardRoutes } = await import('../apps/server/src/routes/dashboard.js');
const { profileRoutes } = await import('../apps/server/src/routes/profile.js');
const { ingestRoutes } = await import('../apps/server/src/ingest/routes.js');

let failures = 0;
let passes = 0;
function check(label: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes += 1;
  else failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[GAGAL]'} ${label}${ok ? '' : ` — dapat ${JSON.stringify(actual)}, jangka ${JSON.stringify(expected)}`}`);
}
function section(name: string): void {
  console.log(`\n${name}`);
}

const prisma = db();
const stamp = String(Date.now()).slice(-6);
const pattern = await prisma.workPattern.findFirst({ select: { id: true } });
if (!pattern) throw new Error('Tiada corak kerja dalam pangkalan data ini.');

const staffA = await prisma.staff.create({ data: { employeeNo: `LK-A-${stamp}`, fullName: 'Ujian Bocor A', workPatternId: pattern.id } });
const staffB = await prisma.staff.create({ data: { employeeNo: `LK-B-${stamp}`, fullName: 'Ujian Bocor B', workPatternId: pattern.id } });

// A real file for B, so "not found" for A cannot be the missing-file answer.
const avatars = resolve(process.cwd(), loadEnv().STORAGE_DIR, 'avatars');
const photoName = `ujian-foto-${stamp}.png`;
await mkdir(avatars, { recursive: true });
await writeFile(join(avatars, photoName), Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 1)]));
await prisma.staff.update({ where: { id: staffB.id }, data: { photoPath: photoName } });
await prisma.staff.update({ where: { id: staffA.id }, data: { photoPath: photoName } });

const users = {
  staff: { staffId: staffA.id, permissions: {} as Record<string, string[]> },
  admin: { staffId: staffB.id, permissions: { 'settings.devices': ['view'], 'staff.directory': ['view'] } as Record<string, string[]> },
  clerk: { staffId: staffB.id, permissions: { 'schedule.leave': ['view'] } as Record<string, string[]> },
};
type Who = keyof typeof users;

const app = Fastify();
app.decorateRequest('user', null);
app.addHook('onRequest', async (request) => {
  const who = (request.headers['x-as'] as Who | undefined) ?? 'staff';
  const u = users[who];
  (request as unknown as { user: unknown }).user = {
    accountId: 0,
    staffId: u.staffId,
    employeeNo: 'x',
    fullName: 'x',
    email: 'x@ujian.invalid',
    accountType: who === 'staff' ? 'staff' : 'admin',
    roleName: 'ujian',
    roleId: 0,
    permissions: u.permissions,
    locale: null,
  };
});
app.setErrorHandler((error, _request, reply) =>
  error instanceof HttpError ? sendError(reply, error) : reply.status(500).send({ error: String(error) }),
);
await app.register(dashboardRoutes);
await app.register(profileRoutes);
await app.register(ingestRoutes);
await app.ready();

async function status(who: Who, url: string): Promise<number> {
  return (await app.inject({ method: 'GET', url, headers: { 'x-as': who } })).statusCode;
}

try {
  section('Papan pemuka');
  check('staf tanpa kebenaran: 403', await status('staff', '/api/dashboard'), 403);
  check('pentadbir: 200', await status('admin', '/api/dashboard'), 200);
  check('kerani dengan satu kebenaran: masih 200 (seperti sebelum ini)', await status('clerk', '/api/dashboard'), 200);

  section('Foto profil');
  check('staf: foto sendiri dihidangkan', await status('staff', `/api/profile/photo/${staffA.id}`), 200);
  check('staf: foto rakan sekerja dijawab tidak dijumpai', await status('staff', `/api/profile/photo/${staffB.id}`), 404);
  check('pentadbir: foto rakan sekerja dihidangkan', await status('admin', `/api/profile/photo/${staffA.id}`), 200);
  check('kerani: foto rakan sekerja dihidangkan (ada skrin yang menyenaraikan orang)', await status('clerk', `/api/profile/photo/${staffA.id}`), 200);

  section('Statistik ingest');
  check('staf tanpa kebenaran: 403', await status('staff', '/api/ingest/stats'), 403);
  check('kerani tanpa kebenaran terminal: 403', await status('clerk', '/api/ingest/stats'), 403);
  check('pentadbir terminal: 200', await status('admin', '/api/ingest/stats'), 200);
} finally {
  await app.close();
  await prisma.staff.deleteMany({ where: { id: { in: [staffA.id, staffB.id] } } });
  await unlink(join(avatars, photoName)).catch(() => undefined);
  await disconnectDb();
}

console.log(`\n${passes} lulus, ${failures} gagal`);
if (failures > 0) process.exit(1);
console.log('Semua semakan lulus.');
