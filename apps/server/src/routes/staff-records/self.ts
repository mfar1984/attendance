/**
 * Saya › Rekod Saya: what the company keeps about the person signed in, read-only.
 *
 * Scoped to `request.user.staffId` and nothing else; no id in the URL picks whose record it is.
 * Each part is only what HR chose to share or what the person needs to act on:
 *
 *  - documents HR marked "visible to staff" (never the rest, and not that others exist);
 *  - their own dated records (passport, permit, probation, insurance, certificates), numbers masked;
 *  - company assets lent to them, open loans first;
 *  - insurance policies covering them;
 *  - their own rank and salary history (their own pay, so the salary is included).
 */
import type { FastifyInstance } from 'fastify';

import { requireAuth } from '../../auth/plugin.js';
import { db, jsonSafe } from '../../db.js';
import { ownLoans } from './assets.js';
import { ownCareer } from './career.js';
import { ownExpiries } from './expiry.js';
import { ownInsurances } from './insurance.js';
import { userOf } from './shared.js';

export async function ownDocuments(staffId: number) {
  return db().staffDocument.findMany({
    where: { staffId, visibleToStaff: true },
    select: { id: true, category: true, title: true, mime: true, sizeBytes: true, createdAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
}

export async function selfRecordRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/saya/rekod', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const [documents, expiries, assets, insurances, career] = await Promise.all([
      ownDocuments(user.staffId),
      ownExpiries(user.staffId),
      ownLoans(user.staffId),
      ownInsurances(user.staffId),
      ownCareer(user.staffId),
    ]);
    return jsonSafe({ documents, expiries, assets, insurances, career });
  });
}
