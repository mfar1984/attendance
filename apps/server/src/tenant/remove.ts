import { access, cp, mkdir, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

import { databaseConnection, disconnectFrom } from '../db.js';
import { loadEnv } from '../env.js';
import { logger } from '../logger.js';
import { hasMysqldump, runMysqldump } from '../routes/backup.js';
import { backupPath, forgetTenantState, runInTenant, storagePath } from './context.js';
import {
  controlPool,
  controlRun,
  controlTransaction,
  invalidateTenants,
  isOriginal,
  quoteName,
  refusal,
  type TenantRecord,
} from './control.js';
import { lettersPath } from './letters.js';

/**
 * Removes a tenant from the system, and keeps one last copy of everything it had.
 *
 * A complete backup is taken first and its files are moved beside it, into `deleted/` under the
 * backup folder. The database is dropped only once all of that is there. Nothing in the system
 * reads that folder: bringing a tenant back, or destroying the copy, is done on the server.
 *
 * Only a suspended tenant, so this is never the first thing that happens to one. Never the
 * organisation the installation itself began with, whose database other parts of the server use.
 */
export async function removeTenant(tenant: TenantRecord): Promise<void> {
  if (tenant.status !== 'suspended') throw refusal(409, 'error.tenant.deleteOpen', 'conflict');
  if (isOriginal(tenant.databaseName)) throw refusal(409, 'error.tenant.deleteOriginal', 'conflict');
  if (!(await hasMysqldump())) throw refusal(409, 'error.tenant.deleteNoBackup', 'conflict');

  // No longer ready, so no request or background pass opens it while the last copy is made.
  const claimed = await controlRun("UPDATE tenants SET ready = 0 WHERE id = ? AND ready = 1 AND status = 'suspended'", [tenant.id]);
  if (claimed.affectedRows !== 1) throw refusal(404, 'error.tenant.missing', 'not_found');
  invalidateTenants();

  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15);
  const archive = resolve(process.cwd(), loadEnv().BACKUP_DIR, 'deleted', `${tenant.slug}-${stamp}`);
  const moved: Array<{ from: string; to: string }> = [];
  try {
    await mkdir(archive, { recursive: true, mode: 0o700 });
    await runInTenant(tenant, async () => {
      await runMysqldump(databaseConnection(), join(archive, `${tenant.databaseName}.sql`));
      for (const [from, name] of [
        [storagePath(), 'storage'],
        [backupPath(), 'backups'],
        [lettersPath(tenant.id), 'letters'],
      ] as const) {
        const to = join(archive, name);
        if (await moveFolder(from, to)) moved.push({ from, to });
      }
    });
    await disconnectFrom(tenant.databaseName);
    await controlPool().query(`DROP DATABASE ${quoteName(tenant.databaseName)}`);
  } catch (error) {
    logger().error({ err: error, tenant: tenant.id }, 'Removing a tenant failed; putting it back');
    for (const { from, to } of moved) await moveFolder(to, from);
    await controlRun('UPDATE tenants SET ready = 1 WHERE id = ?', [tenant.id]);
    invalidateTenants();
    throw error;
  }

  await controlTransaction(async (connection) => {
    // The row stays for the access log. Its name and its emails can be used again.
    await connection.query("UPDATE tenants SET status = 'deleted', name = ? WHERE id = ?", [
      `${tenant.name.slice(0, 145)} #${String(tenant.id)}`,
      tenant.id,
    ]);
    for (const table of ['tenant_emails', 'tenant_invitations', 'tenant_letters']) {
      await connection.query(`DELETE FROM ${table} WHERE tenant_id = ?`, [tenant.id]);
    }
  });
  invalidateTenants();
  forgetTenantState(tenant.id);
  logger().warn({ tenant: tenant.id, archive }, 'A tenant was removed');
}

/** Whether there was anything to move. */
async function moveFolder(from: string, to: string): Promise<boolean> {
  const exists = await access(from).then(() => true, () => false);
  if (!exists) return false;
  await mkdir(dirname(to), { recursive: true });
  try {
    await rename(from, to);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EXDEV') throw error;
    // Another disk. The original goes only once the copy is whole.
    await cp(from, to, { recursive: true, preserveTimestamps: true });
    await rm(from, { recursive: true });
  }
  return true;
}
