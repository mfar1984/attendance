import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { removeAttachment, serveAttachment, uploadAttachment } from '../hr/requests/attachments.js';
import { notFound } from '../http.js';

/**
 * Receipt files for claims and expenses, and supporting documents for leave.
 *
 * A plugin of its own so it can live in the multipart scope alongside the branding and avatar
 * uploads. `@fastify/multipart` installs a parser for `multipart/form-data`, and the ingest
 * route installs its own raw parser for the same type — two parsers for one type is a boot
 * failure, so the encapsulation is load-bearing rather than tidiness.
 *
 * The rules live in `hr/requests/attachments.ts`, shared with a person's own uploads under
 * `/api/saya/*`:
 *
 *   type decided from the leading bytes, not from the declared content-type or the filename,
 *   because both are strings the client chose
 *
 *   SVG refused — it is an XML document that can carry a script, and it would be served from
 *   this origin where CSP allows scripts from 'self'
 *
 *   filename derived by the server, never accepted, so nothing can point the stored path at
 *   somewhere else on disk
 *
 * These are the back-office routes: behind each module's permission and unscoped. Reading a file
 * needs the module's `view`, unlike an avatar which needs none — a receipt is a financial document
 * naming a payee and an amount, not a picture of a colleague.
 */

function idParam(params: unknown, missing: string): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound(missing);
  return parsed.data.id;
}

/** Attached to a claim's line, not to the claim. */
export async function hrReceiptRoutes(app: FastifyInstance): Promise<void> {
  const id = (params: unknown): number => idParam(params, 'Tuntutan tidak dijumpai');

  app.post(
    '/api/claim-items/:id/receipt',
    { preHandler: requirePermission('hr.claims', 'create') },
    async (request) => uploadAttachment(request, 'claimReceipt', id(request.params)),
  );
  app.get(
    '/api/claim-items/:id/receipt',
    { preHandler: requirePermission('hr.claims', 'view') },
    async (request, reply) => serveAttachment(reply, 'claimReceipt', id(request.params)),
  );
  app.delete(
    '/api/claim-items/:id/receipt',
    { preHandler: requirePermission('hr.claims', 'edit') },
    async (request) => removeAttachment(request, 'claimReceipt', id(request.params)),
  );
}

/**
 * Expense receipts: the same three endpoints over a different table, behind the expense
 * module's own permission screen.
 */
export async function expenseReceiptRoutes(app: FastifyInstance): Promise<void> {
  const id = (params: unknown): number => idParam(params, 'Permohonan perbelanjaan tidak dijumpai');

  app.post(
    '/api/expense-requests/:id/receipt',
    { preHandler: requirePermission('hr.expenses', 'create') },
    async (request) => uploadAttachment(request, 'expenseReceipt', id(request.params)),
  );
  app.get(
    '/api/expense-requests/:id/receipt',
    { preHandler: requirePermission('hr.expenses', 'view') },
    async (request, reply) => serveAttachment(reply, 'expenseReceipt', id(request.params)),
  );
  app.delete(
    '/api/expense-requests/:id/receipt',
    { preHandler: requirePermission('hr.expenses', 'edit') },
    async (request) => removeAttachment(request, 'expenseReceipt', id(request.params)),
  );
}

/** A medical certificate or other supporting document on a leave request. */
export async function leaveDocumentRoutes(app: FastifyInstance): Promise<void> {
  const id = (params: unknown): number => idParam(params, 'Permohonan cuti tidak dijumpai');

  app.post(
    '/api/leave-requests/:id/document',
    { preHandler: requirePermission('schedule.leave', 'create') },
    async (request) => uploadAttachment(request, 'leaveDocument', id(request.params)),
  );
  app.get(
    '/api/leave-requests/:id/document',
    { preHandler: requirePermission('schedule.leave', 'view') },
    async (request, reply) => serveAttachment(reply, 'leaveDocument', id(request.params)),
  );
  app.delete(
    '/api/leave-requests/:id/document',
    { preHandler: requirePermission('schedule.leave', 'edit') },
    async (request) => removeAttachment(request, 'leaveDocument', id(request.params)),
  );
}
