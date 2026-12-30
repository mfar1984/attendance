/**
 * The organisation chart: who reports to whom.
 *
 * Read with `staff.directory` view and changed with its `edit`, the same grants as the rest of a
 * staff record. The chart shows only active staff who are in a reporting line — somebody with a
 * manager, or somebody with reports — because five thousand unconnected names is a list, not a
 * chart. How many are left out is returned so the screen can say so.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { reportingRefusal } from '../hr/org-chart.js';
import { badRequest, conflict, notFound, parseBody } from '../http.js';
import { recordActivity } from '../logging/activity.js';

/**
 * Refuses a manager who does not exist, is inactive, or would close a loop.
 *
 * `staffId` is null for a record not yet created, which cannot be anybody's manager yet, so only
 * the manager's existence is checked.
 */
export async function assertReportingLine(staffId: number | null, managerId: number | null): Promise<void> {
  if (managerId === null) return;
  const manager = await db().staff.findUnique({ where: { id: managerId }, select: { id: true, active: true } });
  if (!manager) throw badRequest('Ketua yang dipilih tidak dijumpai.');
  if (!manager.active) throw badRequest('Ketua yang dipilih tidak aktif.');
  if (staffId === null) return;

  const refusal = await reportingRefusal(staffId, managerId, async (id) => {
    const row = await db().staff.findUnique({ where: { id }, select: { reportsToId: true } });
    return row?.reportsToId ?? null;
  });
  if (refusal === 'self') throw conflict('Seseorang tidak boleh melapor kepada dirinya sendiri.');
  if (refusal === 'cycle') {
    throw conflict(
      'Pilihan ini membentuk kitaran: ketua yang dipilih sudah melapor (secara langsung atau melalui orang lain) kepada staf ini.',
    );
  }
}

export async function orgChartRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/staff/org-chart',
    { preHandler: requirePermission('staff.directory', 'view') },
    async (request) => {
      const query = z
        .object({ departmentId: z.coerce.number().int().positive().optional() })
        .parse(request.query);

      const linked = await db().staff.findMany({
        where: {
          active: true,
          OR: [{ reportsToId: { not: null } }, { reports: { some: { active: true } } }],
        },
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          reportsToId: true,
          departmentId: true,
          department: { select: { id: true, name: true } },
        },
        orderBy: { fullName: 'asc' },
      });

      /*
       * A department filter keeps each matching person's chain up to the top, so a nurse in the
       * ward still sits under the director who is in another department, instead of floating loose.
       */
      let nodes = linked;
      if (query.departmentId !== undefined) {
        const byId = new Map(linked.map((node) => [node.id, node]));
        const keep = new Set<number>();
        for (const node of linked) {
          if (node.departmentId !== query.departmentId) continue;
          let current: (typeof linked)[number] | undefined = node;
          while (current && !keep.has(current.id)) {
            keep.add(current.id);
            current = current.reportsToId === null ? undefined : byId.get(current.reportsToId);
          }
        }
        nodes = linked.filter((node) => keep.has(node.id));
      }

      const active = await db().staff.count({ where: { active: true } });
      return jsonSafe({ nodes, unlinked: active - linked.length, total: active });
    },
  );

  app.put(
    '/api/staff/:id/reports-to',
    { preHandler: requirePermission('staff.directory', 'edit') },
    async (request) => {
      const params = z.object({ id: z.coerce.number().int().positive() }).safeParse(request.params);
      if (!params.success) throw notFound('Staf tidak dijumpai');
      const id = params.data.id;
      const body = parseBody(
        z.object({ reportsToId: z.union([z.null(), z.coerce.number().int().positive()]) }),
        request.body,
      );
      const staff = await db().staff.findUnique({
        where: { id },
        select: { id: true, fullName: true, employeeNo: true, reportsToId: true },
      });
      if (!staff) throw notFound('Staf tidak dijumpai');
      await assertReportingLine(id, body.reportsToId);

      await db().staff.update({ where: { id }, data: { reportsToId: body.reportsToId } });
      await recordActivity({
        request,
        action: 'staff.reportsTo.changed',
        category: 'staff',
        detail: `${staff.employeeNo} ${staff.fullName}: ketua #${String(staff.reportsToId ?? '-')} → #${String(body.reportsToId ?? '-')}`,
      });
      return { ok: true };
    },
  );
}
