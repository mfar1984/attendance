import { logger } from '../logger.js';
import { runInTenant, tenancyEnabled } from './context.js';
import { listTenants } from './control.js';

/** How many tenants a background pass works on at once. Each has its own small connection pool. */
const AT_ONCE = 4;
const running = new Set<string>();

/**
 * Runs one background pass for every tenant.
 *
 * Suspended tenants are included: their terminals still record, so the work that turns scans into
 * attendance still has to happen. One tenant failing does not stop the next, and the last failure
 * is returned for a caller, such as cron, that has to report it.
 */
export async function everyTenant(job: string, work: () => Promise<void>): Promise<unknown> {
  if (!tenancyEnabled()) {
    await work();
    return null;
  }
  // With many tenants a pass can outlast its interval. The next one waits rather than piling up.
  if (running.has(job)) return null;
  running.add(job);
  let failure: unknown = null;
  try {
    const waiting = [...(await listTenants())];
    const lane = async (): Promise<void> => {
      for (let tenant = waiting.shift(); tenant !== undefined; tenant = waiting.shift()) {
        const { id } = tenant;
        try {
          await runInTenant(tenant, work);
        } catch (error) {
          failure = error;
          logger().error({ err: error, job, tenant: id }, 'Background work failed for a tenant');
        }
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, lane));
  } catch (error) {
    failure = error;
    logger().error({ err: error, job }, 'Background work could not read the tenants');
  } finally {
    running.delete(job);
  }
  return failure;
}
