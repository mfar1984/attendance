/**
 * Bulk staff updates (Staf › Senarai Staf › Kemas Kini Pukal).
 *
 * Its own screen grant, `staff.bulkUpdate`, because changing five hundred records at once is not
 * the same trust as correcting one phone number. Changing the default work pattern also needs the
 * roster's `edit`: it decides how every unrostered day of those people is measured.
 *
 * Nothing is recomputed here. Records already computed keep their figures until somebody
 * recomputes them, which the screen says.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { conflict, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { BULK_FIELDS, BULK_MAX, previewBulk, type BulkChanges, type BulkField } from '../hr/shift-leave/bulk.js';

const SCREEN = 'staff.bulkUpdate';

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

const changesSchema = z
  .object({
    departmentId: z.number().int().positive().nullable().optional(),
    locationId: z.number().int().positive().nullable().optional(),
    workPatternId: z.number().int().positive().nullable().optional(),
    reportsToId: z.number().int().positive().nullable().optional(),
  })
  .strict();

const previewBody = z.object({
  staffIds: z.array(z.number().int().positive()).min(1, 'Pilih sekurang-kurangnya seorang staf').max(BULK_MAX),
  changes: changesSchema,
});

function cleanChanges(input: z.infer<typeof changesSchema>): BulkChanges {
  const out: BulkChanges = {};
  for (const field of BULK_FIELDS) if (input[field] !== undefined) out[field] = input[field];
  return out;
}

function assertFieldGrants(user: Parameters<typeof can>[0], changes: BulkChanges): void {
  if (Object.keys(changes).length === 0) throw conflict('Pilih sekurang-kurangnya satu medan untuk diubah.');
  if ('workPatternId' in changes && !can(user, 'schedule.roster', 'edit')) {
    throw forbidden('Menukar pola kerja memerlukan kebenaran mengubah Jadual Bertugas.');
  }
}

/** Names for the ids in a preview, so the screen and the audit read as words. */
async function namesFor(ids: Record<BulkField, Set<number>>) {
  const [departments, locations, patterns, managers] = await Promise.all([
    db().department.findMany({ where: { id: { in: [...ids.departmentId] } }, select: { id: true, name: true } }),
    db().location.findMany({ where: { id: { in: [...ids.locationId] } }, select: { id: true, name: true } }),
    db().workPattern.findMany({ where: { id: { in: [...ids.workPatternId] } }, select: { id: true, name: true } }),
    db().staff.findMany({ where: { id: { in: [...ids.reportsToId] } }, select: { id: true, fullName: true } }),
  ]);
  return {
    departmentId: new Map(departments.map((row) => [row.id, row.name])),
    locationId: new Map(locations.map((row) => [row.id, row.name])),
    workPatternId: new Map(patterns.map((row) => [row.id, row.name])),
    reportsToId: new Map(managers.map((row) => [row.id, row.fullName])),
  } satisfies Record<BulkField, Map<number, string>>;
}

export async function staffBulkRoutes(app: FastifyInstance): Promise<void> {
  /** Staff matching the filters, with what they hold now. No salary, no personal details. */
  app.get('/api/staf/pukal/calon', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = z
      .object({
        q: z.string().trim().max(128).default(''),
        departmentId: z.coerce.number().int().positive().optional(),
        locationId: z.coerce.number().int().positive().optional(),
        workPatternId: z.coerce.number().int().positive().optional(),
        inactive: z.enum(['0', '1']).default('0'),
      })
      .parse(request.query);
    const where = {
      ...(query.inactive === '1' ? {} : { active: true }),
      ...(query.departmentId === undefined ? {} : { departmentId: query.departmentId }),
      ...(query.locationId === undefined ? {} : { locationId: query.locationId }),
      ...(query.workPatternId === undefined ? {} : { workPatternId: query.workPatternId }),
      ...(query.q.length > 0 ? { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] } : {}),
    };
    const [total, rows] = await Promise.all([
      db().staff.count({ where }),
      db().staff.findMany({
        where,
        orderBy: { fullName: 'asc' },
        take: BULK_MAX,
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          active: true,
          department: { select: { name: true } },
          location: { select: { name: true } },
          workPattern: { select: { name: true } },
          reportsTo: { select: { fullName: true } },
        },
      }),
    ]);
    return jsonSafe({ total, limit: BULK_MAX, rows });
  });

  app.get('/api/staf/pukal/pilihan', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const [departments, locations, workPatterns] = await Promise.all([
      db().department.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      db().location.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
      db().workPattern.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    ]);
    return jsonSafe({
      departments,
      locations,
      workPatterns,
      mayEdit: can(user, SCREEN, 'edit'),
      mayChangePattern: can(user, 'schedule.roster', 'edit'),
      limit: BULK_MAX,
    });
  });

  app.post('/api/staf/pukal/pratonton', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(previewBody, request.body);
    const changes = cleanChanges(body.changes);
    assertFieldGrants(user, changes);
    const preview = await previewBulk(body.staffIds, changes);
    if (preview.missing.length > 0) throw notFound('Staf tidak dijumpai');

    const ids = { departmentId: new Set<number>(), locationId: new Set<number>(), workPatternId: new Set<number>(), reportsToId: new Set<number>() };
    for (const row of preview.rows) {
      for (const field of BULK_FIELDS) {
        for (const value of [row.before[field], row.after[field]]) if (value !== null) ids[field].add(value);
      }
    }
    const names = await namesFor(ids);
    const named = (field: BulkField, value: number | null) => (value === null ? null : (names[field].get(value) ?? `#${String(value)}`));
    return jsonSafe({
      hash: preview.hash,
      unchanged: preview.unchanged,
      refusals: preview.refusals,
      rows: preview.rows.map((row) => ({
        ...row,
        beforeNames: Object.fromEntries(row.changed.map((field) => [field, named(field, row.before[field])])),
        afterNames: Object.fromEntries(row.changed.map((field) => [field, named(field, row.after[field])])),
      })),
    });
  });

  app.post('/api/staf/pukal/terap', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(
      previewBody.extend({
        hash: z.string().length(64),
        confirm: z.literal(true, { message: 'Sahkan perubahan dahulu' }),
        reason: z.string().trim().min(3, 'Nyatakan sebab').max(255),
      }),
      request.body,
    );
    const changes = cleanChanges(body.changes);
    assertFieldGrants(user, changes);
    const preview = await previewBulk(body.staffIds, changes);
    if (preview.missing.length > 0) throw notFound('Staf tidak dijumpai');
    if (preview.hash !== body.hash) {
      throw conflict('Data staf telah berubah sejak pratonton dibuat. Buat pratonton semula sebelum mengesahkan.', 'preview_stale');
    }
    if (preview.refusals.length > 0) throw conflict(preview.refusals[0]!.message, 'bulk_refused');
    if (preview.rows.length === 0) return jsonSafe({ batchId: null, updated: 0, unchanged: preview.unchanged });

    const ids = { departmentId: new Set<number>(), locationId: new Set<number>(), workPatternId: new Set<number>(), reportsToId: new Set<number>() };
    for (const row of preview.rows) {
      for (const field of row.changed) for (const value of [row.before[field], row.after[field]]) if (value !== null) ids[field].add(value);
    }
    const names = await namesFor(ids);
    const named = (field: BulkField, value: number | null) => (value === null ? null : (names[field].get(value) ?? `#${String(value)}`));
    const fields = BULK_FIELDS.filter((field) => field in changes);

    const batch = await db().$transaction(async (tx) => {
      const batchRow = await tx.staffBulkBatch.create({
        data: {
          fields: fields.join(','),
          staffCount: preview.rows.length,
          reason: body.reason,
          accountId: user.accountId,
          actorLabel: user.fullName.slice(0, 150),
        },
      });
      for (const row of preview.rows) {
        const data: Partial<Record<BulkField, number | null>> = {};
        for (const field of row.changed) data[field] = row.after[field];
        await tx.staff.update({ where: { id: row.id }, data });
        const audit: Record<string, { before: unknown; after: unknown }> = {};
        for (const field of row.changed) {
          audit[field] = { before: row.before[field], after: row.after[field] };
          audit[`${field}Name`] = { before: named(field, row.before[field]), after: named(field, row.after[field]) };
        }
        audit.bulkBatch = { before: null, after: batchRow.id };
        await tx.auditLog.create({
          data: {
            accountId: user.accountId,
            actorLabel: user.fullName,
            action: 'update',
            entityType: 'Staff',
            entityId: String(row.id),
            changes: JSON.parse(JSON.stringify(audit)) as object,
            reason: body.reason,
            ipAddress: request.ip ?? null,
          },
        });
      }
      return batchRow;
    });

    for (const row of preview.rows) {
      await recordActivity({
        request,
        action: 'staff.bulkUpdate',
        category: 'staff',
        detail: `${row.employeeNo} ${row.fullName}: ${row.changed
          .map((field) => `${field} ${named(field, row.before[field]) ?? '—'} → ${named(field, row.after[field]) ?? '—'}`)
          .join('; ')} (kelompok #${String(batch.id)})`.slice(0, 500),
      });
    }
    return jsonSafe({ batchId: batch.id, updated: preview.rows.length, unchanged: preview.unchanged });
  });
}
