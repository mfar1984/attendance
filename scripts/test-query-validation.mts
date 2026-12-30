/**
 * A query string that fails its schema answers 400 naming the field, not 500.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-query-validation.mts
 *
 * Most list and report routes read their query with a bare `schema.parse(request.query)`. That
 * throws a `ZodError`, which `sendError` used to treat as an unrecognised fault, so opening a
 * report without `from` answered "Ralat dalaman pelayan" and logged a stack trace for what was
 * the caller's mistake. `sendError` now turns a `ZodError` into the same 400 `parseBody` gives.
 *
 * Driven through `buildApp()` + `inject()` with a session written straight into `sessions`, the
 * same pattern as `test-device-capabilities.mts`. Every row is prefixed `ujian-pertanyaan-` and
 * removed at the end.
 */
import { buildApp } from '../apps/server/src/app.js';
import { fullPermissions } from '../apps/server/src/auth/permissions.js';
import { hashSessionToken, newSessionToken } from '../apps/server/src/crypto.js';
import { db, disconnectDb } from '../apps/server/src/db.js';

let failures = 0;

function check(label: string, passed: boolean): void {
  if (passed) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}`);
}

const stamp = Date.now();
const role = await db().role.create({
  data: { name: `ujian-pertanyaan-${String(stamp)}`, permissions: fullPermissions() },
});
const staff = await db().staff.create({
  data: { employeeNo: `UJIANPERTANYAAN-${String(stamp)}`, fullName: 'Ujian Pertanyaan' },
});

try {
  const account = await db().userAccount.create({
    data: {
      staffId: staff.id,
      accountType: 'admin',
      status: 'active',
      email: `ujian-pertanyaan-${String(stamp)}@contoh.local`,
      roleId: role.id,
    },
  });
  const token = newSessionToken();
  await db().session.create({
    data: {
      tokenHash: hashSessionToken(token),
      accountId: account.id,
      expiresAt: new Date(Date.now() + 600_000),
    },
  });
  const cookie = `attendance_session=${token}`;
  const app = await buildApp();

  const cases: Array<{ url: string; field: string }> = [
    { url: '/api/reports/monthly', field: 'from' },
    { url: '/api/reports/payroll/preview', field: 'from' },
    { url: '/api/reports/payroll/export', field: 'from' },
    { url: '/api/roster', field: 'from' },
    { url: '/api/attendance/day', field: 'staffId' },
    { url: '/api/attendance/day?staffId=abc&date=2026-01-01', field: 'staffId' },
  ];

  for (const { url, field } of cases) {
    console.log(`\n=== GET ${url} ===`);
    const res = await app.inject({ method: 'GET', url, headers: { cookie } });
    const body = res.json<{ error?: string; code?: string }>();
    check(`answers 400, not 500 (got ${String(res.statusCode)})`, res.statusCode === 400);
    check('carries the validation code', body.code === 'validation');
    check(`names the field \`${field}\``, body.error?.includes(field) === true);
  }

  console.log('\n=== a valid query is unaffected ===');
  const ok = await app.inject({
    method: 'GET',
    url: '/api/reports/monthly?from=2026-12-01&to=2026-12-31',
    headers: { cookie },
  });
  check(`answers 200 (got ${String(ok.statusCode)})`, ok.statusCode === 200);

  await app.close();
} finally {
  // Accounts and their sessions cascade from the staff row.
  await db().staff.deleteMany({ where: { id: staff.id } });
  await db().role.deleteMany({ where: { id: role.id } });
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua lulus' : `\n${String(failures)} semakan GAGAL`);
process.exitCode = failures === 0 ? 0 : 1;
