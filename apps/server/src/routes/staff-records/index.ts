/**
 * Staff records (Agent 4): documents, expiry dates, company assets, insurance, rank and salary
 * history, and announcements with read acknowledgement.
 *
 * Two plugins, because uploads need a multipart scope of their own (see `app.ts`):
 *
 *  - `staffRecordRoutes`: every JSON route, back office (`/api/rekod-staf/*`) and self service
 *    (`/api/saya/rekod*`, `/api/saya/pengumuman*`);
 *  - `staffRecordUploadRoutes`: the document upload and the announcement attachment.
 *
 * Nothing here changes pay, leave or attendance, and nothing sends a message to anybody.
 */
import type { FastifyInstance } from 'fastify';

import { announcementRoutes, announcementUploadRoutes } from './announcements.js';
import { assetRoutes } from './assets.js';
import { careerRoutes } from './career.js';
import { documentRoutes, documentUploadRoutes } from './documents.js';
import { expiryRoutes } from './expiry.js';
import { insuranceRoutes } from './insurance.js';
import { selfRecordRoutes } from './self.js';

export async function staffRecordRoutes(app: FastifyInstance): Promise<void> {
  await app.register(documentRoutes);
  await app.register(expiryRoutes);
  await app.register(assetRoutes);
  await app.register(insuranceRoutes);
  await app.register(careerRoutes);
  await app.register(announcementRoutes);
  await app.register(selfRecordRoutes);
}

export async function staffRecordUploadRoutes(app: FastifyInstance): Promise<void> {
  await app.register(documentUploadRoutes);
  await app.register(announcementUploadRoutes);
}
