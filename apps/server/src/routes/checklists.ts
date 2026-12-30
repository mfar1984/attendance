/**
 * Joining and leaving checklists.
 *
 * Templates (`staff.checklistTemplates`) are the lists HR prepares; checklists (`staff.checklists`)
 * are the copies started for one person. Each task can name the account responsible for it, and
 * that person may tick their own task without holding `edit` on the screen — assigning a task is
 * how the work is handed out, and asking for a second grant to finish it would undo that.
 *
 * A task can be assigned only to an account that can open the checklist screen, so nobody is given
 * work they cannot see.
 *
 * Nothing here changes the staff record. Completing a leaving checklist does not deactivate the
 * person and deletes nothing.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import {
  CHECKLIST_KINDS,
  TASK_STATUSES,
  progress,
  rolledUpStatus,
  taskDueOn,
  taskOverdue,
} from '../hr/checklist.js';
import { badRequest, conflict, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { asDateOnly, zonedDateOnly } from '../time.js';

function today(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

const itemSchema = z.object({
  title: z.string().trim().min(1).max(190),
  detail: z.union([z.null(), z.string().trim().max(500)]).optional(),
  assigneeAccountId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
  dueOffsetDays: z.coerce.number().int().min(-365).max(365).default(0),
});

const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  kind: z.enum(CHECKLIST_KINDS),
  active: z.boolean().default(true),
  items: z.array(itemSchema).min(1).max(60),
});

const ACCOUNT_SELECT = {
  id: true,
  email: true,
  staff: { select: { fullName: true, employeeNo: true } },
} as const;

/** Accounts that may be given a task: active, with a role that can open the checklist screen. */
async function assignableAccounts() {
  const roles = await db().role.findMany({ select: { id: true, name: true, status: true, permissions: true } });
  const roleIds = roles
    .filter((role) => role.status === 'active')
    .filter((role) => can({ permissions: (role.permissions ?? {}) as Record<string, string[]> }, 'staff.checklists', 'view'))
    .map((role) => role.id);
  if (roleIds.length === 0) return [];
  const accounts = await db().userAccount.findMany({
    where: { roleId: { in: roleIds }, status: 'active' },
    select: { ...ACCOUNT_SELECT, role: { select: { name: true } } },
    orderBy: { id: 'asc' },
    take: 500,
  });
  return accounts;
}

async function assertAssignable(ids: Array<number | null | undefined>): Promise<void> {
  const wanted = [...new Set(ids.filter((id): id is number => typeof id === 'number'))];
  if (wanted.length === 0) return;
  const allowed = new Set((await assignableAccounts()).map((account) => account.id));
  const refused = wanted.filter((id) => !allowed.has(id));
  if (refused.length > 0) {
    throw badRequest(
      'Tugasan hanya boleh diberi kepada akaun aktif yang boleh membuka skrin Mula & Berhenti Kerja.',
    );
  }
}

function presentTask(
  task: {
    id: number;
    sortOrder: number;
    title: string;
    detail: string | null;
    assigneeAccountId: number | null;
    dueOn: Date | null;
    status: string;
    note: string | null;
    doneAt: Date | null;
    assignee: { id: number; email: string; staff: { fullName: string; employeeNo: string } } | null;
  },
  now: Date,
) {
  return { ...task, overdue: taskOverdue(task, now) };
}

const TASK_INCLUDE = { assignee: { select: ACCOUNT_SELECT } } as const;

export async function checklistRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- templates

  app.get(
    '/api/checklist-templates',
    { preHandler: requirePermission('staff.checklistTemplates', 'view') },
    async () => {
      const rows = await db().checklistTemplate.findMany({
        include: { items: { orderBy: { sortOrder: 'asc' }, include: TASK_INCLUDE } },
        orderBy: [{ kind: 'asc' }, { name: 'asc' }],
      });
      return jsonSafe({ items: rows });
    },
  );

  app.post(
    '/api/checklist-templates',
    { preHandler: requirePermission('staff.checklistTemplates', 'create') },
    async (request) => {
      const body = parseBody(templateSchema, request.body);
      await assertAssignable(body.items.map((item) => item.assigneeAccountId));
      const row = await db().checklistTemplate.create({
        data: {
          name: body.name,
          kind: body.kind,
          active: body.active,
          items: {
            create: body.items.map((item, index) => ({
              sortOrder: index,
              title: item.title,
              detail: item.detail ?? null,
              assigneeAccountId: item.assigneeAccountId ?? null,
              dueOffsetDays: item.dueOffsetDays,
            })),
          },
        },
      });
      await recordActivity({ request, action: 'checklist.template.created', category: 'staff', detail: row.name });
      return jsonSafe({ id: row.id });
    },
  );

  /** Replaces the items. Checklists already started keep their own copy and do not move. */
  app.put(
    '/api/checklist-templates/:id',
    { preHandler: requirePermission('staff.checklistTemplates', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(templateSchema, request.body);
      const existing = await db().checklistTemplate.findUnique({ where: { id } });
      if (!existing) throw notFound('Templat tidak dijumpai');
      await assertAssignable(body.items.map((item) => item.assigneeAccountId));
      await db().$transaction([
        db().checklistTemplateItem.deleteMany({ where: { templateId: id } }),
        db().checklistTemplate.update({
          where: { id },
          data: {
            name: body.name,
            kind: body.kind,
            active: body.active,
            items: {
              create: body.items.map((item, index) => ({
                sortOrder: index,
                title: item.title,
                detail: item.detail ?? null,
                assigneeAccountId: item.assigneeAccountId ?? null,
                dueOffsetDays: item.dueOffsetDays,
              })),
            },
          },
        }),
      ]);
      await recordActivity({ request, action: 'checklist.template.updated', category: 'staff', detail: body.name });
      return { ok: true };
    },
  );

  app.delete(
    '/api/checklist-templates/:id',
    { preHandler: requirePermission('staff.checklistTemplates', 'delete') },
    async (request) => {
      const id = idParam(request.params);
      const existing = await db().checklistTemplate.findUnique({ where: { id } });
      if (!existing) throw notFound('Templat tidak dijumpai');
      await db().checklistTemplate.delete({ where: { id } });
      await recordActivity({ request, action: 'checklist.template.deleted', category: 'staff', detail: existing.name });
      return { ok: true };
    },
  );

  // ---------------------------------------------------------------- shared lookups

  app.get(
    '/api/checklists/assignees',
    { preHandler: requirePermission('staff.checklists', 'view') },
    async () => jsonSafe({ items: await assignableAccounts() }),
  );

  /** Staff to start a checklist for, on this screen's own grant rather than the directory's. */
  app.get(
    '/api/checklists/staff-search',
    { preHandler: requirePermission('staff.checklists', 'create') },
    async (request) => {
      const query = z.object({ q: z.string().trim().max(120).default('') }).parse(request.query);
      const rows = await db().staff.findMany({
        where: query.q
          ? { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] }
          : {},
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          active: true,
          hireDate: true,
          department: { select: { name: true } },
        },
        orderBy: [{ active: 'desc' }, { fullName: 'asc' }],
        take: 20,
      });
      return jsonSafe(rows);
    },
  );

  // ---------------------------------------------------------------- checklists

  app.get(
    '/api/checklists',
    { preHandler: requirePermission('staff.checklists', 'view') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const query = z
        .object({
          kind: z.enum(CHECKLIST_KINDS).optional(),
          status: z.enum(['open', 'completed', 'cancelled']).optional(),
          mine: z.enum(['1']).optional(),
          search: z.string().trim().max(120).optional(),
        })
        .parse(request.query);
      const now = today();
      const rows = await db().staffChecklist.findMany({
        where: {
          ...(query.kind ? { kind: query.kind } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(query.mine ? { tasks: { some: { assigneeAccountId: request.user.accountId, status: 'pending' } } } : {}),
          ...(query.search
            ? {
                OR: [
                  { title: { contains: query.search } },
                  { staff: { fullName: { contains: query.search } } },
                  { staff: { employeeNo: { contains: query.search } } },
                ],
              }
            : {}),
        },
        include: {
          staff: { select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } } },
          tasks: { select: { status: true, dueOn: true, assigneeAccountId: true } },
        },
        orderBy: [{ status: 'asc' }, { referenceDate: 'desc' }, { id: 'desc' }],
        take: 300,
      });
      const items = rows.map(({ tasks, ...row }) => ({
        ...row,
        progress: progress(tasks),
        overdue: tasks.filter((task) => taskOverdue(task, now)).length,
        myPending: tasks.filter(
          (task) => task.assigneeAccountId === request.user!.accountId && task.status === 'pending',
        ).length,
      }));
      return jsonSafe({ items });
    },
  );

  app.get(
    '/api/checklists/:id',
    { preHandler: requirePermission('staff.checklists', 'view') },
    async (request) => {
      const id = idParam(request.params);
      const row = await db().staffChecklist.findUnique({
        where: { id },
        include: {
          staff: {
            select: {
              id: true,
              employeeNo: true,
              fullName: true,
              active: true,
              department: { select: { name: true } },
            },
          },
          template: { select: { id: true, name: true } },
          tasks: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: TASK_INCLUDE },
        },
      });
      if (!row) throw notFound('Senarai semak tidak dijumpai');
      const now = today();
      return jsonSafe({ ...row, tasks: row.tasks.map((task) => presentTask(task, now)), progress: progress(row.tasks) });
    },
  );

  app.post(
    '/api/checklists',
    { preHandler: requirePermission('staff.checklists', 'create') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const body = parseBody(
        z.object({
          staffId: z.coerce.number().int().positive(),
          templateId: z.coerce.number().int().positive(),
          referenceDate: z.coerce.date(),
          note: z.string().trim().max(500).optional(),
        }),
        request.body,
      );
      const [staff, template] = await Promise.all([
        db().staff.findUnique({ where: { id: body.staffId }, select: { id: true, fullName: true, employeeNo: true } }),
        db().checklistTemplate.findUnique({
          where: { id: body.templateId },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        }),
      ]);
      if (!staff) throw notFound('Staf tidak dijumpai');
      if (!template) throw notFound('Templat tidak dijumpai');
      if (!template.active) throw conflict('Templat ini tidak aktif.');

      const open = await db().staffChecklist.findFirst({
        where: { staffId: staff.id, kind: template.kind, status: 'open' },
        select: { id: true },
      });
      if (open) {
        throw conflict(
          template.kind === 'onboarding'
            ? 'Staf ini sudah ada senarai semak mula kerja yang masih dibuka.'
            : 'Staf ini sudah ada senarai semak berhenti kerja yang masih dibuka.',
        );
      }

      const reference = asDateOnly(body.referenceDate);
      const row = await db().staffChecklist.create({
        data: {
          staffId: staff.id,
          templateId: template.id,
          kind: template.kind,
          title: template.name,
          referenceDate: reference,
          note: body.note ?? null,
          createdBy: request.user.accountId,
          tasks: {
            create: template.items.map((item) => ({
              sortOrder: item.sortOrder,
              title: item.title,
              detail: item.detail,
              assigneeAccountId: item.assigneeAccountId,
              dueOn: taskDueOn(reference, item.dueOffsetDays),
            })),
          },
        },
      });
      await recordActivity({
        request,
        action: 'checklist.started',
        category: 'staff',
        detail: `${template.name}: ${staff.employeeNo} ${staff.fullName}`,
      });
      return jsonSafe({ id: row.id });
    },
  );

  app.post(
    '/api/checklists/:id/tasks',
    { preHandler: requirePermission('staff.checklists', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(
        z.object({
          title: z.string().trim().min(1).max(190),
          detail: z.string().trim().max(500).optional(),
          assigneeAccountId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
          dueOn: z.union([z.null(), z.coerce.date()]).optional(),
        }),
        request.body,
      );
      const list = await db().staffChecklist.findUnique({ where: { id }, include: { tasks: { select: { sortOrder: true } } } });
      if (!list) throw notFound('Senarai semak tidak dijumpai');
      if (list.status === 'cancelled') throw conflict('Senarai semak ini telah dibatalkan.');
      await assertAssignable([body.assigneeAccountId]);
      const next = list.tasks.reduce((max, task) => Math.max(max, task.sortOrder), -1) + 1;
      await db().staffChecklistTask.create({
        data: {
          checklistId: id,
          sortOrder: next,
          title: body.title,
          detail: body.detail ?? null,
          assigneeAccountId: body.assigneeAccountId ?? null,
          dueOn: body.dueOn ? asDateOnly(body.dueOn) : null,
        },
      });
      // A new pending task reopens a finished list.
      if (list.status === 'completed') {
        await db().staffChecklist.update({ where: { id }, data: { status: 'open', completedAt: null } });
      }
      return { ok: true };
    },
  );

  /**
   * Updates one task.
   *
   * The assignee may change the status and the note of their own task. Re-assigning it or moving its
   * date is the screen's `edit`, because that is deciding who does the work, not doing it.
   */
  app.patch(
    '/api/checklists/tasks/:taskId',
    { preHandler: requirePermission('staff.checklists', 'view') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const user = request.user;
      const taskId = idParam(request.params, 'taskId');
      const body = parseBody(
        z.object({
          status: z.enum(TASK_STATUSES).optional(),
          note: z.union([z.null(), z.string().trim().max(500)]).optional(),
          assigneeAccountId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
          dueOn: z.union([z.null(), z.coerce.date()]).optional(),
        }),
        request.body,
      );
      const task = await db().staffChecklistTask.findUnique({
        where: { id: taskId },
        include: { checklist: { select: { id: true, status: true } } },
      });
      if (!task) throw notFound('Tugasan tidak dijumpai');

      const mayEdit = can(user, 'staff.checklists', 'edit');
      const isAssignee = task.assigneeAccountId !== null && task.assigneeAccountId === user.accountId;
      if (!mayEdit && !isAssignee) {
        throw forbidden('Hanya orang yang diberi tugasan ini, atau pengguna dengan kebenaran Ubah, boleh mengemas kininya.');
      }
      if (!mayEdit && (body.assigneeAccountId !== undefined || body.dueOn !== undefined)) {
        throw forbidden('Menukar orang bertanggungjawab atau tarikh akhir memerlukan kebenaran Ubah.');
      }
      if (task.checklist.status === 'cancelled') throw conflict('Senarai semak ini telah dibatalkan.');
      if (body.assigneeAccountId !== undefined) await assertAssignable([body.assigneeAccountId]);

      await db().staffChecklistTask.update({
        where: { id: taskId },
        data: {
          ...(body.status !== undefined
            ? {
                status: body.status,
                doneAt: body.status === 'pending' ? null : new Date(),
                doneBy: body.status === 'pending' ? null : user.accountId,
              }
            : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
          ...(body.assigneeAccountId !== undefined ? { assigneeAccountId: body.assigneeAccountId } : {}),
          ...(body.dueOn !== undefined ? { dueOn: body.dueOn ? asDateOnly(body.dueOn) : null } : {}),
        },
      });

      const tasks = await db().staffChecklistTask.findMany({
        where: { checklistId: task.checklistId },
        select: { status: true },
      });
      const status = rolledUpStatus(task.checklist.status, tasks);
      if (status !== task.checklist.status) {
        await db().staffChecklist.update({
          where: { id: task.checklistId },
          data: { status, completedAt: status === 'completed' ? new Date() : null },
        });
      }
      if (body.status !== undefined && body.status !== task.status) {
        await recordActivity({
          request,
          action: 'checklist.task.updated',
          category: 'staff',
          detail: `${task.title}: ${body.status}`,
        });
      }
      return { ok: true, checklistStatus: status };
    },
  );

  app.post(
    '/api/checklists/:id/cancel',
    { preHandler: requirePermission('staff.checklists', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const result = await db().staffChecklist.updateMany({
        where: { id, status: { in: ['open', 'completed'] } },
        data: { status: 'cancelled' },
      });
      if (result.count === 0) {
        const exists = await db().staffChecklist.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw notFound('Senarai semak tidak dijumpai');
        throw conflict('Senarai semak ini sudah dibatalkan.');
      }
      await recordActivity({ request, action: 'checklist.cancelled', category: 'staff', detail: `Senarai #${String(id)}` });
      return { ok: true };
    },
  );

  /** Removal is for a list started by mistake: refused once any task has been ticked. */
  app.delete(
    '/api/checklists/:id',
    { preHandler: requirePermission('staff.checklists', 'delete') },
    async (request) => {
      const id = idParam(request.params);
      const list = await db().staffChecklist.findUnique({ where: { id }, include: { tasks: { select: { status: true } } } });
      if (!list) throw notFound('Senarai semak tidak dijumpai');
      if (list.tasks.some((task) => task.status !== 'pending')) {
        throw conflict('Senarai ini sudah ada tugasan yang ditanda. Batalkan sahaja supaya rekodnya kekal.');
      }
      await db().staffChecklist.delete({ where: { id } });
      await recordActivity({ request, action: 'checklist.deleted', category: 'staff', detail: list.title });
      return { ok: true };
    },
  );
}
