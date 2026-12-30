/**
 * Staff documents (`staff.documents`), and the person's own view of the ones HR shared with them.
 *
 *  - `/api/rekod-staf/dokumen*`: list, upload, change, remove, open and download. Every upload,
 *    change, open, download and removal is written to `staff_document_access_logs`, which is read
 *    on the document itself and kept after the document is removed.
 *  - `/api/saya/rekod/dokumen/:id/fail`: the person's own document, only where HR ticked
 *    "visible to staff". Another person's id, or one not shared, answers "not found".
 *
 * See `hr/staff-records/files.ts` for what is checked before a file is written.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAnyPermission, requireAuth, requirePermission } from '../../auth/plugin.js';
import { db, jsonSafe } from '../../db.js';
import {
  DOCUMENT_KINDS,
  MAX_DOCUMENT_BYTES,
  RefusedFile,
  downloadName,
  multipartRefusal,
  prepareFile,
  refusalMessage,
  removeFile,
  sendStoredFile,
  storeFile,
} from '../../hr/staff-records/files.js';
import { DOCUMENT_CATEGORIES } from '../../hr/staff-records/rules.js';
import { conflict, notFound, parseBody } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { ALL_SCREENS, SCREENS, STAFF_REF, existingStaff, idParam, optionalText, searchStaff, userOf } from './shared.js';

const SCREEN = SCREENS.documents;

const DOCUMENT_SELECT = {
  id: true,
  staffId: true,
  category: true,
  title: true,
  mime: true,
  sizeBytes: true,
  visibleToStaff: true,
  note: true,
  uploadedByLabel: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function logDocumentAccess(
  request: FastifyRequest,
  document: { id: number | null; staffId: number; title: string },
  action: 'upload' | 'update' | 'view' | 'download' | 'delete' | 'selfView',
): Promise<void> {
  const user = userOf(request);
  await db().staffDocumentAccessLog.create({
    data: {
      documentId: document.id,
      staffId: document.staffId,
      documentLabel: document.title.slice(0, 190),
      accountId: user.accountId,
      actorLabel: user.fullName.slice(0, 190),
      action,
    },
  });
}

export async function documentRoutes(app: FastifyInstance): Promise<void> {
  /** Staff for the pickers on any staff-records screen. Inactive people are listed after active ones. */
  app.get('/api/rekod-staf/staf', { preHandler: requireAnyPermission(ALL_SCREENS, 'view') }, async (request) => {
    const query = z.object({ q: z.string().trim().max(120).default('') }).parse(request.query);
    return jsonSafe({ items: await searchStaff(query.q, false) });
  });

  const listQuery = z.object({
    staffId: z.coerce.number().int().positive().optional(),
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    search: z.string().trim().max(120).optional(),
  });

  app.get('/api/rekod-staf/dokumen', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = listQuery.parse(request.query);
    const where = {
      ...(query.staffId ? { staffId: query.staffId } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search } },
              { staff: { fullName: { contains: query.search } } },
              { staff: { employeeNo: { contains: query.search } } },
            ],
          }
        : {}),
    };
    const [rows, grouped] = await Promise.all([
      db().staffDocument.findMany({
        where: { ...where, ...(query.category ? { category: query.category } : {}) },
        select: { ...DOCUMENT_SELECT, staff: { select: STAFF_REF } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 500,
      }),
      db().staffDocument.groupBy({ by: ['category'], where, _count: { _all: true } }),
    ]);
    const counts: Record<string, number> = {};
    for (const row of grouped) counts[row.category] = row._count._all;
    return jsonSafe({ items: rows, counts, limits: { fileBytes: MAX_DOCUMENT_BYTES } });
  });

  const patchSchema = z.object({
    title: z.string().trim().min(1).max(190).optional(),
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    visibleToStaff: z.boolean().optional(),
    note: optionalText(500),
  });

  app.patch('/api/rekod-staf/dokumen/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params, 'id', 'Dokumen tidak dijumpai');
    const body = parseBody(patchSchema, request.body);
    const document = await db().staffDocument.findUnique({ where: { id } });
    if (!document) throw notFound('Dokumen tidak dijumpai');
    const row = await db().staffDocument.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.category !== undefined ? { category: body.category } : {}),
        ...(body.visibleToStaff !== undefined ? { visibleToStaff: body.visibleToStaff } : {}),
        ...((request.body as Record<string, unknown> | null)?.note !== undefined ? { note: body.note } : {}),
      },
      select: DOCUMENT_SELECT,
    });
    await logDocumentAccess(request, { id, staffId: document.staffId, title: row.title }, 'update');
    await recordActivity({ request, action: 'staffRecord.document.updated', category: 'staff', detail: `#${String(id)} ${row.title}` });
    return jsonSafe(row);
  });

  app.delete('/api/rekod-staf/dokumen/:id', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const id = idParam(request.params, 'id', 'Dokumen tidak dijumpai');
    const document = await db().staffDocument.findUnique({ where: { id } });
    if (!document) throw notFound('Dokumen tidak dijumpai');
    // The log line is written first and keeps the title; the row's removal sets its link to null.
    await logDocumentAccess(request, { id, staffId: document.staffId, title: document.title }, 'delete');
    await db().staffDocument.delete({ where: { id } });
    await removeFile('staff-documents', document.storedName);
    await recordActivity({ request, action: 'staffRecord.document.deleted', category: 'staff', level: 'warn', detail: `#${String(id)} ${document.title}` });
    return { ok: true };
  });

  app.get('/api/rekod-staf/dokumen/:id/fail', { preHandler: requirePermission(SCREEN, 'view') }, async (request, reply) => {
    const id = idParam(request.params, 'id', 'Dokumen tidak dijumpai');
    const query = z.object({ muat: z.enum(['0', '1']).optional() }).parse(request.query);
    const document = await db().staffDocument.findUnique({ where: { id } });
    if (!document) throw notFound('Dokumen tidak dijumpai');
    const download = query.muat === '1';
    await logDocumentAccess(request, document, download ? 'download' : 'view');
    return sendStoredFile(
      reply,
      'staff-documents',
      { storedName: document.storedName, mime: document.mime, name: downloadName(document.title, document.mime) },
      download ? 'attachment' : 'inline',
    );
  });

  app.get('/api/rekod-staf/dokumen/:id/log', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const id = idParam(request.params, 'id', 'Dokumen tidak dijumpai');
    const document = await db().staffDocument.findUnique({ where: { id }, select: { id: true } });
    if (!document) throw notFound('Dokumen tidak dijumpai');
    const items = await db().staffDocumentAccessLog.findMany({
      where: { documentId: id },
      select: { id: true, actorLabel: true, action: true, createdAt: true },
      orderBy: { id: 'desc' },
      take: 200,
    });
    return jsonSafe({ items });
  });

  /** Everything logged against one person's documents, including documents since removed. */
  app.get('/api/rekod-staf/dokumen/log-staf/:staffId', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const staffId = idParam(request.params, 'staffId', 'Staf tidak dijumpai');
    await existingStaff(staffId);
    const items = await db().staffDocumentAccessLog.findMany({
      where: { staffId },
      select: { id: true, documentId: true, documentLabel: true, actorLabel: true, action: true, createdAt: true },
      orderBy: { id: 'desc' },
      take: 300,
    });
    return jsonSafe({ items });
  });

  // -------------------------------------------------------------- self service

  app.get('/api/saya/rekod/dokumen/:id/fail', { preHandler: requireAuth }, async (request, reply) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Dokumen tidak dijumpai');
    const document = await db().staffDocument.findFirst({ where: { id, staffId: user.staffId, visibleToStaff: true } });
    if (!document) throw notFound('Dokumen tidak dijumpai');
    await logDocumentAccess(request, document, 'selfView');
    return sendStoredFile(
      reply,
      'staff-documents',
      { storedName: document.storedName, mime: document.mime, name: downloadName(document.title, document.mime) },
      'inline',
    );
  });
}

// ---------------------------------------------------------------- upload (multipart)

const uploadSchema = z.object({
  staffId: z.coerce.number().int().positive(),
  category: z.enum(DOCUMENT_CATEGORIES),
  title: z.string().trim().min(1).max(190),
  visibleToStaff: z.enum(['0', '1']).default('0'),
  note: z.string().trim().max(500).optional(),
});

/** Reads one file and its fields from a multipart request; the file's own name is ignored. */
export async function readUpload(request: FastifyRequest, maxBytes: number): Promise<{ fields: Record<string, string>; file: Buffer | null }> {
  const fields: Record<string, string> = {};
  let file: Buffer | null = null;
  try {
    for await (const part of request.parts()) {
      if (part.type === 'file') {
        const bytes = await part.toBuffer();
        if (file !== null) throw conflict('Satu fail sahaja bagi setiap muat naik.');
        file = bytes;
      } else if (typeof part.value === 'string') {
        fields[part.fieldname] = part.value;
      }
    }
  } catch (error) {
    const message = multipartRefusal(error, maxBytes);
    if (message !== null) throw conflict(message);
    throw error;
  }
  return { fields, file };
}

/**
 * Registered inside a multipart scope of its own (see `app.ts`), with the transport limit at the
 * largest file these routes take; each route still checks its own.
 */
export async function documentUploadRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/rekod-staf/dokumen', { preHandler: requirePermission(SCREEN, 'create') }, async (request) => {
    const user = userOf(request);
    const { fields, file } = await readUpload(request, MAX_DOCUMENT_BYTES);
    const form = parseBody(uploadSchema, fields);
    await existingStaff(form.staffId);
    if (file === null) throw conflict('Pilih fail untuk dimuat naik.');

    let prepared: ReturnType<typeof prepareFile>;
    try {
      prepared = prepareFile(file, DOCUMENT_KINDS, MAX_DOCUMENT_BYTES);
    } catch (error) {
      if (error instanceof RefusedFile) throw conflict(refusalMessage(error.reason, DOCUMENT_KINDS, MAX_DOCUMENT_BYTES));
      throw error;
    }

    const storedName = await storeFile('staff-documents', prepared.kind, prepared.bytes);
    try {
      const row = await db().staffDocument.create({
        data: {
          staffId: form.staffId,
          category: form.category,
          title: form.title,
          storedName,
          mime: prepared.mime,
          sizeBytes: prepared.bytes.length,
          sha256: prepared.sha256,
          visibleToStaff: form.visibleToStaff === '1',
          note: form.note ? form.note : null,
          uploadedBy: user.accountId,
          uploadedByLabel: user.fullName.slice(0, 190),
        },
        select: DOCUMENT_SELECT,
      });
      await logDocumentAccess(request, { id: row.id, staffId: row.staffId, title: row.title }, 'upload');
      await recordActivity({ request, action: 'staffRecord.document.uploaded', category: 'staff', detail: `#${String(row.id)} ${row.title}` });
      return jsonSafe(row);
    } catch (error) {
      await removeFile('staff-documents', storedName);
      throw error;
    }
  });
}
