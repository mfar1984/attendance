/**
 * Announcements, memos and company policies with "Saya sudah baca" (`staff.announcements`).
 *
 *  - Written as a draft, then published by somebody with the separate `publish` action. A
 *    published one is not edited — what people acknowledged must stay what they read — it is
 *    archived and written again.
 *  - For everybody, or for chosen departments and locations (a person matches either). The
 *    audience is worked out from each person's current department and location when it is read,
 *    so somebody who joins the department later sees it too.
 *  - An optional PDF attachment, with the same checks as a staff document (`hr/staff-records/files.ts`).
 *  - The person presses "Saya sudah baca" once; who and when is recorded and cannot be undone by
 *    them. Admins see who has and has not acknowledged.
 *
 * Nothing is emailed, texted or pushed. People see it in Saya, on their home page and as a count
 * on the bell.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requireAuth, requirePermission } from '../../auth/plugin.js';
import { can } from '../../auth/service.js';
import { db, jsonSafe } from '../../db.js';
import {
  ATTACHMENT_KINDS,
  MAX_ATTACHMENT_BYTES,
  RefusedFile,
  downloadName,
  prepareFile,
  refusalMessage,
  removeFile,
  sendStoredFile,
  storeFile,
} from '../../hr/staff-records/files.js';
import { ANNOUNCEMENT_KINDS, ANNOUNCEMENT_STATUSES, ackRate, announcementLive, inAudience, publishRefusal } from '../../hr/staff-records/rules.js';
import { conflict, forbidden, notFound, parseBody } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { readUpload } from './documents.js';
import { SCREENS, STAFF_REF, idParam, optionalDate, today, userOf } from './shared.js';

const SCREEN = SCREENS.announcements;

const ANNOUNCEMENT_SELECT = {
  id: true,
  kind: true,
  title: true,
  body: true,
  audience: true,
  requiresAck: true,
  status: true,
  expiresOn: true,
  attachmentName: true,
  attachmentBytes: true,
  publishedAt: true,
  publishedByLabel: true,
  archivedAt: true,
  createdByLabel: true,
  createdAt: true,
  updatedAt: true,
  targets: { select: { departmentId: true, locationId: true } },
} as const;

type Targets = Array<{ departmentId: number | null; locationId: number | null }>;

/** The `where` for the active staff an announcement reaches. */
function audienceWhere(announcement: { audience: string; targets: Targets }) {
  if (announcement.audience === 'all') return { active: true };
  const departmentIds = announcement.targets.flatMap((target) => (target.departmentId === null ? [] : [target.departmentId]));
  const locationIds = announcement.targets.flatMap((target) => (target.locationId === null ? [] : [target.locationId]));
  return {
    active: true,
    OR: [
      ...(departmentIds.length > 0 ? [{ departmentId: { in: departmentIds } }] : []),
      ...(locationIds.length > 0 ? [{ locationId: { in: locationIds } }] : []),
      // An empty OR matches nothing, which is right for a selected audience with no targets.
      ...(departmentIds.length === 0 && locationIds.length === 0 ? [{ id: -1 }] : []),
    ],
  };
}

async function ackCounts(announcement: { id: number; audience: string; targets: Targets }) {
  const where = audienceWhere(announcement);
  const [audience, acknowledged] = await Promise.all([
    db().staff.count({ where }),
    db().staff.count({ where: { ...where, announcementAcks: { some: { announcementId: announcement.id } } } }),
  ]);
  return { audience, acknowledged, rate: ackRate(acknowledged, audience) };
}

/** Published, not expired, and for this person. Everything the self routes may show. */
async function liveFor(staffId: number) {
  const staff = await db().staff.findUnique({ where: { id: staffId }, select: { departmentId: true, locationId: true, active: true } });
  if (!staff) return [];
  const now = today();
  const rows = await db().announcement.findMany({
    where: { status: 'published', OR: [{ expiresOn: null }, { expiresOn: { gte: now } }] },
    select: {
      ...ANNOUNCEMENT_SELECT,
      attachmentStoredName: true,
      acks: { where: { staffId }, select: { acknowledgedAt: true } },
    },
    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
    take: 300,
  });
  return rows.filter((row) => announcementLive(row, now) && inAudience(row, staff));
}

/** For the bell and the home page: published ones that ask for an acknowledgement this person has not given. */
export async function unacknowledgedCount(staffId: number): Promise<number> {
  return (await liveFor(staffId)).filter((row) => row.requiresAck && row.acks.length === 0).length;
}

const announcementSchema = z.object({
  kind: z.enum(ANNOUNCEMENT_KINDS),
  title: z.string().trim().min(1).max(190),
  body: z.string().trim().min(1).max(20_000),
  audience: z.enum(['all', 'selected']),
  departmentIds: z.array(z.coerce.number().int().positive()).max(200).default([]),
  locationIds: z.array(z.coerce.number().int().positive()).max(200).default([]),
  requiresAck: z.boolean().default(true),
  expiresOn: optionalDate,
});

async function checkTargets(departmentIds: number[], locationIds: number[]): Promise<void> {
  const [departments, locations] = await Promise.all([
    departmentIds.length > 0 ? db().department.count({ where: { id: { in: departmentIds } } }) : 0,
    locationIds.length > 0 ? db().location.count({ where: { id: { in: locationIds } } }) : 0,
  ]);
  if (departments !== new Set(departmentIds).size) throw conflict('Jabatan yang dipilih tidak wujud.');
  if (locations !== new Set(locationIds).size) throw conflict('Lokasi yang dipilih tidak wujud.');
}

function targetRows(audience: string, departmentIds: number[], locationIds: number[]) {
  if (audience === 'all') return [];
  return [
    ...[...new Set(departmentIds)].map((departmentId) => ({ departmentId, locationId: null })),
    ...[...new Set(locationIds)].map((locationId) => ({ departmentId: null, locationId })),
  ];
}

export async function announcementRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------- back office

  app.get('/api/rekod-staf/pengumuman', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = z.object({ status: z.enum(ANNOUNCEMENT_STATUSES).optional() }).parse(request.query);
    const [rows, grouped, departments, locations] = await Promise.all([
      db().announcement.findMany({
        where: query.status ? { status: query.status } : {},
        select: ANNOUNCEMENT_SELECT,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 200,
      }),
      db().announcement.groupBy({ by: ['status'], _count: { _all: true } }),
      db().department.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
      db().location.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    const counts: Record<string, number> = {};
    for (const row of grouped) counts[row.status] = row._count._all;
    const items = [];
    for (const row of rows) {
      const { body: _body, ...rest } = row;
      items.push({ ...rest, acks: row.status === 'draft' ? null : await ackCounts(row) });
    }
    return jsonSafe({ items, counts, departments, locations, limits: { fileBytes: MAX_ATTACHMENT_BYTES } });
  });

  app.get('/api/rekod-staf/pengumuman/:id', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const row = await db().announcement.findUnique({ where: { id }, select: ANNOUNCEMENT_SELECT });
    if (!row) throw notFound('Pengumuman tidak dijumpai');
    return jsonSafe({ ...row, acks: row.status === 'draft' ? null : await ackCounts(row) });
  });

  /** Who has and has not acknowledged, among the people it reaches now. */
  app.get('/api/rekod-staf/pengumuman/:id/pengesahan', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const query = z
      .object({ status: z.enum(['sudah', 'belum']).default('belum'), search: z.string().trim().max(120).optional() })
      .parse(request.query);
    const row = await db().announcement.findUnique({ where: { id }, select: ANNOUNCEMENT_SELECT });
    if (!row) throw notFound('Pengumuman tidak dijumpai');
    const where = {
      AND: [
        audienceWhere(row),
        query.status === 'sudah' ? { announcementAcks: { some: { announcementId: id } } } : { announcementAcks: { none: { announcementId: id } } },
        ...(query.search ? [{ OR: [{ fullName: { contains: query.search } }, { employeeNo: { contains: query.search } }] }] : []),
      ],
    };
    const [people, total] = await Promise.all([
      db().staff.findMany({
        where,
        select: { ...STAFF_REF, announcementAcks: { where: { announcementId: id }, select: { acknowledgedAt: true } } },
        orderBy: [{ fullName: 'asc' }],
        take: 300,
      }),
      db().staff.count({ where }),
    ]);
    return jsonSafe({
      counts: await ackCounts(row),
      total,
      items: people.map(({ announcementAcks, ...person }) => ({ ...person, acknowledgedAt: announcementAcks[0]?.acknowledgedAt ?? null })),
    });
  });

  app.post('/api/rekod-staf/pengumuman', { preHandler: requirePermission(SCREEN, 'create') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(announcementSchema, request.body);
    await checkTargets(body.departmentIds, body.locationIds);
    const row = await db().announcement.create({
      data: {
        kind: body.kind,
        title: body.title,
        body: body.body,
        audience: body.audience,
        requiresAck: body.requiresAck,
        expiresOn: body.expiresOn,
        status: 'draft',
        createdBy: user.accountId,
        createdByLabel: user.fullName.slice(0, 190),
        targets: { create: targetRows(body.audience, body.departmentIds, body.locationIds) },
      },
      select: ANNOUNCEMENT_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.announcement.created', category: 'staff', detail: `#${String(row.id)} ${row.title}` });
    return jsonSafe(row);
  });

  app.patch('/api/rekod-staf/pengumuman/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const body = parseBody(announcementSchema, request.body);
    const existing = await db().announcement.findUnique({ where: { id }, select: { status: true } });
    if (!existing) throw notFound('Pengumuman tidak dijumpai');
    if (existing.status !== 'draft') throw conflict('Pengumuman yang telah diterbitkan tidak boleh diubah. Arkibkan dan tulis yang baharu.');
    await checkTargets(body.departmentIds, body.locationIds);
    const row = await db().$transaction(async (tx) => {
      await tx.announcementTarget.deleteMany({ where: { announcementId: id } });
      return tx.announcement.update({
        where: { id },
        data: {
          kind: body.kind,
          title: body.title,
          body: body.body,
          audience: body.audience,
          requiresAck: body.requiresAck,
          expiresOn: body.expiresOn,
          targets: { create: targetRows(body.audience, body.departmentIds, body.locationIds) },
        },
        select: ANNOUNCEMENT_SELECT,
      });
    });
    await recordActivity({ request, action: 'staffRecord.announcement.updated', category: 'staff', detail: `#${String(id)} ${row.title}` });
    return jsonSafe(row);
  });

  app.post('/api/rekod-staf/pengumuman/:id/terbit', { preHandler: requirePermission(SCREEN, 'publish') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const row = await db().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM announcements WHERE id = ${id} FOR UPDATE`;
      const existing = await tx.announcement.findUnique({ where: { id }, select: { status: true, audience: true, expiresOn: true, targets: true } });
      if (!existing) throw notFound('Pengumuman tidak dijumpai');
      const refusal = publishRefusal({ ...existing, today: today() });
      if (refusal === 'notDraft') throw conflict('Pengumuman ini telah diterbitkan atau diarkibkan.');
      if (refusal === 'noTargets') throw conflict('Pilih sekurang-kurangnya satu jabatan atau lokasi.');
      if (refusal === 'expired') throw conflict('Tarikh akhir paparan telah berlalu.');
      return tx.announcement.update({
        where: { id },
        data: { status: 'published', publishedAt: new Date(), publishedBy: user.accountId, publishedByLabel: user.fullName.slice(0, 190) },
        select: ANNOUNCEMENT_SELECT,
      });
    });
    await recordActivity({ request, action: 'staffRecord.announcement.published', category: 'staff', detail: `#${String(id)} ${row.title}` });
    return jsonSafe(row);
  });

  app.post('/api/rekod-staf/pengumuman/:id/arkib', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const existing = await db().announcement.findUnique({ where: { id }, select: { status: true } });
    if (!existing) throw notFound('Pengumuman tidak dijumpai');
    if (existing.status === 'archived') throw conflict('Pengumuman ini telah diarkibkan.');
    const row = await db().announcement.update({ where: { id }, data: { status: 'archived', archivedAt: new Date() }, select: ANNOUNCEMENT_SELECT });
    await recordActivity({ request, action: 'staffRecord.announcement.archived', category: 'staff', detail: `#${String(id)} ${row.title}` });
    return jsonSafe(row);
  });

  app.delete('/api/rekod-staf/pengumuman/:id', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const existing = await db().announcement.findUnique({ where: { id }, select: { status: true, title: true, attachmentStoredName: true } });
    if (!existing) throw notFound('Pengumuman tidak dijumpai');
    if (existing.status !== 'draft') throw conflict('Hanya draf boleh dibuang. Pengumuman yang telah diterbitkan diarkibkan supaya rekod bacaan kekal.');
    await db().announcement.delete({ where: { id } });
    await removeFile('announcements', existing.attachmentStoredName);
    await recordActivity({ request, action: 'staffRecord.announcement.deleted', category: 'staff', level: 'warn', detail: `#${String(id)} ${existing.title}` });
    return { ok: true };
  });

  app.get('/api/rekod-staf/pengumuman/:id/lampiran', { preHandler: requirePermission(SCREEN, 'view') }, async (request, reply) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const row = await db().announcement.findUnique({ where: { id }, select: { title: true, attachmentStoredName: true } });
    if (!row || row.attachmentStoredName === null) throw notFound('Lampiran tidak dijumpai');
    return sendStoredFile(reply, 'announcements', { storedName: row.attachmentStoredName, mime: 'application/pdf', name: downloadName(row.title, 'application/pdf') }, 'inline');
  });

  app.delete('/api/rekod-staf/pengumuman/:id/lampiran', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const row = await db().announcement.findUnique({ where: { id }, select: { status: true, attachmentStoredName: true } });
    if (!row) throw notFound('Pengumuman tidak dijumpai');
    if (row.status !== 'draft') throw conflict('Lampiran pengumuman yang telah diterbitkan tidak boleh diubah.');
    await db().announcement.update({ where: { id }, data: { attachmentStoredName: null, attachmentName: null, attachmentBytes: null, attachmentSha256: null } });
    await removeFile('announcements', row.attachmentStoredName);
    return { ok: true };
  });

  // -------------------------------------------------------------- self service

  app.get('/api/saya/pengumuman', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const rows = await liveFor(user.staffId);
    const items = rows.map(({ acks, targets: _targets, attachmentStoredName: _stored, createdByLabel: _by, ...row }) => ({
      ...row,
      acknowledgedAt: acks[0]?.acknowledgedAt ?? null,
    }));
    return jsonSafe({ items, pending: items.filter((row) => row.requiresAck && row.acknowledgedAt === null).length });
  });

  app.post('/api/saya/pengumuman/:id/baca', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const row = (await liveFor(user.staffId)).find((candidate) => candidate.id === id);
    if (!row) throw notFound('Pengumuman tidak dijumpai');
    if (!row.requiresAck) throw conflict('Pengumuman ini tidak memerlukan pengesahan.');
    // Idempotent: a second press keeps the first time, so the record says when they first confirmed.
    const ack = await db().announcementAck.upsert({
      where: { announcementId_staffId: { announcementId: id, staffId: user.staffId } },
      create: { announcementId: id, staffId: user.staffId },
      update: {},
      select: { acknowledgedAt: true },
    });
    return jsonSafe(ack);
  });

  app.get('/api/saya/pengumuman/:id/lampiran', { preHandler: requireAuth }, async (request, reply) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const row = (await liveFor(user.staffId)).find((candidate) => candidate.id === id);
    if (!row || row.attachmentStoredName === null) throw notFound('Lampiran tidak dijumpai');
    return sendStoredFile(reply, 'announcements', { storedName: row.attachmentStoredName, mime: 'application/pdf', name: downloadName(row.title, 'application/pdf') }, 'inline');
  });
}

/** The attachment upload, inside the staff-records multipart scope (see `app.ts`). */
export async function announcementUploadRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/rekod-staf/pengumuman/:id/lampiran', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Pengumuman tidak dijumpai');
    const existing = await db().announcement.findUnique({ where: { id }, select: { status: true, title: true, attachmentStoredName: true, createdBy: true } });
    if (!existing) throw notFound('Pengumuman tidak dijumpai');
    // `edit` on any draft, or `create` on a draft this account wrote — so writing one with its PDF
    // needs no more than the right to write one.
    const mayAttach = can(user, SCREEN, 'edit') || (can(user, SCREEN, 'create') && existing.createdBy === user.accountId);
    if (!mayAttach) throw forbidden('Anda tiada kebenaran untuk mengubah pengumuman ini.');
    if (existing.status !== 'draft') throw conflict('Lampiran pengumuman yang telah diterbitkan tidak boleh diubah.');
    const { file } = await readUpload(request, MAX_ATTACHMENT_BYTES);
    if (file === null) throw conflict('Pilih fail PDF untuk dilampirkan.');
    let prepared: ReturnType<typeof prepareFile>;
    try {
      prepared = prepareFile(file, ATTACHMENT_KINDS, MAX_ATTACHMENT_BYTES);
    } catch (error) {
      if (error instanceof RefusedFile) throw conflict(refusalMessage(error.reason, ATTACHMENT_KINDS, MAX_ATTACHMENT_BYTES));
      throw error;
    }
    const storedName = await storeFile('announcements', prepared.kind, prepared.bytes);
    try {
      await db().announcement.update({
        where: { id },
        data: {
          attachmentStoredName: storedName,
          attachmentName: downloadName(existing.title, prepared.mime).slice(0, 120),
          attachmentBytes: prepared.bytes.length,
          attachmentSha256: prepared.sha256,
        },
      });
    } catch (error) {
      await removeFile('announcements', storedName);
      throw error;
    }
    await removeFile('announcements', existing.attachmentStoredName);
    await recordActivity({ request, action: 'staffRecord.announcement.attached', category: 'staff', detail: `#${String(id)}` });
    return { ok: true, attachmentBytes: prepared.bytes.length };
  });
}
