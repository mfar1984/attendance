import { loadEnv } from '../env.js';
import { currentTenant } from './context.js';
import { ingestCredentials } from './control.js';

/** What a Hikvision terminal of the current organisation signs its pushes with. */
export function ingestLogin(): { username: string; password: string } {
  const tenant = currentTenant();
  if (tenant !== null) return ingestCredentials(tenant.id);
  const env = loadEnv();
  return { username: env.INGEST_USERNAME, password: env.INGEST_PASSWORD };
}
