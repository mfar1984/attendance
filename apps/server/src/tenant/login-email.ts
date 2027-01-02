import { currentTenant } from './context.js';
import { releaseEmail, reserveEmail } from './control.js';

/** Keeps the central list of sign-in emails in step with this tenant's accounts. */
export async function reserveLogin(email: string): Promise<void> {
  const tenant = currentTenant();
  if (tenant !== null) await reserveEmail(tenant.id, email);
}

export async function releaseLogin(email: string): Promise<void> {
  const tenant = currentTenant();
  if (tenant !== null) await releaseEmail(tenant.id, email);
}
