/**
 * What has to be done to a multi-tenant installation from the server itself.
 *
 *   node dist/tenant/cli.js administrator <email> <name...>      a new administrator
 *   node dist/tenant/cli.js administrator-password <email>       a new password for one
 *   node dist/tenant/cli.js migrate                              every tenant to this version
 *   node dist/tenant/cli.js adopt <type> <owner's email> <name...>
 *                                                                the organisation in DATABASE_URL
 *                                                                becomes a tenant; service stopped
 *
 * The first administrator is made here, by whoever holds the server. That one invites the others
 * from the screen. The password command is the way back in when nobody can sign in any more.
 */
import { randomBytes } from 'node:crypto';

import { loadDotEnvIfNeeded } from '../bootstrap.js';

loadDotEnvIfNeeded();

const { createAdministrator, resetAdministrator } = await import('./administrators.js');
const { TENANT_TYPES, closeControl, listTenants } = await import('./control.js');
const { adoptExisting, migrateTenant } = await import('./provision.js');
const { disconnectDb } = await import('../db.js');

const [command, email, ...rest] = process.argv.slice(2);
const newPassword = (): string => randomBytes(12).toString('base64url');

async function run(): Promise<number> {
  if (command === 'administrator' && email !== undefined && rest.length > 0) {
    const password = newPassword();
    const { totpKey } = await createAdministrator({ email, name: rest.join(' '), password, twoFactor: true });
    console.log(`Email    : ${email}\nPassword : ${password}\nTOTP key : ${totpKey ?? ''}`);
    console.log('Record these now: the password is not recoverable. Enter the key in an authenticator app.');
    return 0;
  }
  if (command === 'administrator-password' && email !== undefined) {
    const password = newPassword();
    const done = await resetAdministrator(email, password);
    if (done === null) {
      console.error('No administrator has that email.');
      return 1;
    }
    console.log(`Password : ${password}`);
    if (done.totpKey !== null) console.log(`TOTP key : ${done.totpKey}`);
    return 0;
  }
  if (command === 'migrate') {
    let failed = 0;
    for (const tenant of await listTenants()) {
      try {
        await migrateTenant(tenant);
        console.log(`${tenant.slug}: up to date`);
      } catch (error) {
        failed += 1;
        console.error(error);
      }
    }
    return failed === 0 ? 0 : 1;
  }
  if (command === 'adopt') {
    const [type, ownerEmail, ...name] = process.argv.slice(3);
    const known = TENANT_TYPES.find((each) => each === type);
    if (known !== undefined && ownerEmail !== undefined && name.length > 0) {
      const tenant = await adoptExisting({ type: known, ownerEmail, name: name.join(' ') });
      console.log(`${tenant.name} is tenant ${String(tenant.id)}; its files are in tenants/${tenant.slug}`);
      return 0;
    }
  }
  console.error('Usage: administrator <email> <name> | administrator-password <email> | adopt <type> <owner email> <name> | migrate');
  return 2;
}

try {
  process.exitCode = await run();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await disconnectDb();
  await closeControl();
}
