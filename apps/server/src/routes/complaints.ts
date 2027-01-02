/**
 * Staff complaints.
 *
 *  - `/api/saya/aduan*`: any signed-in person files a complaint, follows their named complaints and,
 *    with the code shown once, an anonymous one.
 *  - `/api/aduan*`: appointed handlers. The screen grant `staff.complaints` opens the screen, but a
 *    complaint is shown only to an account listed in `complaint_handlers`, and never to the person
 *    complained about or to the named complainant. Every open, download and change is written to
 *    `complaint_access_logs`, which the handlers read on the complaint itself.
 *  - `/api/aduan/tetapan*`: categories and handler appointments (`staff.complaintSettings`). An
 *    account cannot appoint itself; every appointment and removal is kept.
 *
 * Nothing about a complaint goes to the general activity log, the request log or the mail: the
 * filing route and the follow-up routes log nothing, notifications are counts on the bell, and
 * only settings changes are recorded as activity. See `hr/complaints.ts` for what an anonymous
 * complaint does and does not store.
 */
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAuth, requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import {
  COMPLAINT_FILE_TYPES,
  COMPLAINT_STATUSES,
  MAX_COMPLAINT_FILE_BYTES,
  MAX_COMPLAINT_FILES,
  UnreadableImage,
  acceptedKinds,
  cleanComplaintFile,
  complaintFileDisplayName,
  complaintRefNo,
  handlerConflict,
  hashFollowUpCode,
  isClosed,
  newFollowUpCode,
  plausibleFollowUpCode,
  sniffComplaintFile,
  statusRefusal,
  storedComplaintFileName,
  type ComplaintFileKind,
  type ComplaintStatus,
} from '../hr/complaints.js';
import { conflict, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { zonedDateOnly } from '../time.js';
import { storagePath } from '../tenant/context.js';

const SCREEN = 'staff.complaints';
const SETTINGS = 'staff.complaintSettings';

/** Requests that must leave no trace in the server's own request log. */
const quiet = { logLevel: 'silent' as const };

function today(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

function storageDir(): string {
  return storagePath('complaints');
}

function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Aduan tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

const STAFF_REF = {
  id: true,
  employeeNo: true,
  fullName: true,
  department: { select: { name: true } },
} as const;

// ---------------------------------------------------------------- handlers

/** Accounts that may be appointed: active, and holding `view` on the complaints screen. */
async function eligibleAccounts() {
  const accounts = await db().userAccount.findMany({
    where: { status: 'active', role: { status: 'active' } },
    select: {
      id: true,
      email: true,
      staffId: true,
      staff: { select: { fullName: true, employeeNo: true, active: true } },
      role: { select: { name: true, permissions: true } },
    },
    orderBy: { staff: { fullName: 'asc' } },
  });
  return accounts.filter(
    (account) =>
      account.staff.active &&
      can({ permissions: (account.role.permissions ?? {}) as Record<string, string[]> }, SCREEN, 'view'),
  );
}

/** The handlers who can still act: appointed, active and still holding the screen. */
async function activeHandlers() {
  const [rows, eligible] = await Promise.all([
    db().complaintHandler.findMany({ select: { accountId: true, appointedAt: true } }),
    eligibleAccounts(),
  ]);
  const byId = new Map(eligible.map((account) => [account.id, account]));
  return rows
    .map((row) => ({ ...row, account: byId.get(row.accountId) }))
    .filter((row): row is typeof row & { account: NonNullable<typeof row.account> } => row.account !== undefined);
}

async function isHandler(accountId: number): Promise<boolean> {
  return (await db().complaintHandler.count({ where: { accountId } })) > 0;
}

/** The complaint, if this handler may see it; "not found" otherwise, whatever the reason. */
async function visibleComplaint(request: FastifyRequest, id: number) {
  const user = userOf(request);
  if (!(await isHandler(user.accountId))) throw forbidden('Anda bukan pengendali aduan yang dilantik.');
  const complaint = await db().complaint.findUnique({ where: { id } });
  if (!complaint || handlerConflict(user.staffId, complaint) !== null) throw notFound('Aduan tidak dijumpai');
  return complaint;
}

async function logAccess(request: FastifyRequest, complaintId: number, action: string, detail?: string): Promise<void> {
  const user = userOf(request);
  await db().complaintAccessLog.create({
    data: {
      complaintId,
      accountId: user.accountId,
      actorLabel: user.fullName,
      action,
      detail: detail?.slice(0, 190) ?? null,
    },
  });
}

/**
 * Open complaints that no current handler may see: nobody is appointed, or every handler is the
 * person complained about or the complainant. Counted only, never listed.
 */
export async function complaintsWithoutHandler(): Promise<number> {
  const [handlers, open] = await Promise.all([
    activeHandlers(),
    db().complaint.findMany({
      where: { status: { in: ['new', 'in_review'] } },
      select: { accusedStaffId: true, complainantStaffId: true },
    }),
  ]);
  return open.filter((complaint) => handlers.every((handler) => handlerConflict(handler.account.staffId, complaint) !== null)).length;
}

/** New complaints this account would see as a handler. Zero for anybody else. */
export async function newComplaintsFor(user: { accountId: number; staffId: number; permissions: Record<string, string[]> }): Promise<number> {
  if (!can(user, SCREEN, 'view') || !(await isHandler(user.accountId))) return 0;
  const rows = await db().complaint.findMany({
    where: { status: 'new' },
    select: { accusedStaffId: true, complainantStaffId: true },
  });
  return rows.filter((row) => handlerConflict(user.staffId, row) === null).length;
}

// ---------------------------------------------------------------- the complainant's view

type Timeline = Array<{
  kind: string;
  body: string | null;
  toStatus: string | null;
  onDate: Date;
  createdAt: Date | null;
  actorLabel: string;
}>;

/** What the complainant reads: replies, status changes and their own messages, never notes or names. */
function complainantTimeline(actions: Timeline) {
  return actions
    .filter((action) => action.kind === 'reply' || action.kind === 'status' || action.kind === 'message')
    .map((action) => ({
      kind: action.kind,
      body: action.body,
      toStatus: action.toStatus,
      onDate: action.onDate,
      fromComplainant: action.kind === 'message',
    }));
}

async function complainantView(complaintId: number) {
  const complaint = await db().complaint.findUniqueOrThrow({
    where: { id: complaintId },
    include: {
      category: { select: { name: true } },
      accused: { select: { fullName: true } },
      attachments: { select: { id: true, displayName: true, mime: true, sizeBytes: true }, orderBy: { id: 'asc' } },
      actions: { orderBy: { id: 'asc' } },
    },
  });
  return {
    refNo: complaint.refNo,
    subject: complaint.subject,
    description: complaint.description,
    category: complaint.category?.name ?? null,
    accused: complaint.accused?.fullName ?? null,
    anonymous: complaint.anonymous,
    status: complaint.status,
    submittedOn: complaint.submittedOn,
    closedOn: complaint.closedOn,
    outcome: complaint.outcome,
    attachments: complaint.attachments,
    timeline: complainantTimeline(complaint.actions),
  };
}

const messageSchema = z.object({ body: z.string().trim().min(1).max(2000) });

async function addComplainantMessage(complaintId: number, status: string, body: string): Promise<void> {
  if (isClosed(status)) throw conflict('Aduan ini sudah ditutup. Hantar aduan baharu jika perlu.');
  // A date and no time, no account: the same for a named complaint as for an anonymous one.
  await db().complaintAction.create({
    data: { complaintId, kind: 'message', body, actorLabel: 'Pengadu', onDate: today(), createdAt: null },
  });
}

// ---------------------------------------------------------------- routes

export async function complaintRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------- self service

  app.get('/api/saya/aduan', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const [categories, items, handlers] = await Promise.all([
      db().complaintCategory.findMany({
        where: { active: true },
        select: { id: true, name: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      db().complaint.findMany({
        where: { complainantStaffId: user.staffId },
        select: {
          id: true,
          refNo: true,
          subject: true,
          status: true,
          submittedOn: true,
          closedOn: true,
          category: { select: { name: true } },
        },
        orderBy: { id: 'desc' },
      }),
      activeHandlers(),
    ]);
    return jsonSafe({
      categories,
      items,
      handlersAppointed: handlers.length > 0,
      limits: { files: MAX_COMPLAINT_FILES, fileBytes: MAX_COMPLAINT_FILE_BYTES },
    });
  });

  /** Colleagues to name as the person complained about. Names only, as on any staff list. */
  app.get('/api/saya/aduan/staf', { preHandler: requireAuth }, async (request) => {
    const query = z.object({ q: z.string().trim().max(120).default('') }).parse(request.query);
    if (query.q.length < 2) return { items: [] };
    const items = await db().staff.findMany({
      where: { active: true, OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] },
      select: STAFF_REF,
      orderBy: { fullName: 'asc' },
      take: 10,
    });
    return jsonSafe({ items });
  });

  app.get('/api/saya/aduan/:id', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const own = await db().complaint.findFirst({ where: { id, complainantStaffId: user.staffId }, select: { id: true } });
    if (!own) throw notFound('Aduan tidak dijumpai');
    return jsonSafe({ id, ...(await complainantView(id)) });
  });

  app.post('/api/saya/aduan/:id/mesej', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const body = parseBody(messageSchema, request.body);
    const own = await db().complaint.findFirst({ where: { id, complainantStaffId: user.staffId } });
    if (!own) throw notFound('Aduan tidak dijumpai');
    await addComplainantMessage(id, own.status, body.body);
    return { ok: true };
  });

  app.get('/api/saya/aduan/:id/lampiran/:fileId', { preHandler: requireAuth }, async (request, reply) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const fileId = idParam(request.params, 'fileId');
    const file = await db().complaintAttachment.findFirst({
      where: { id: fileId, complaintId: id, complaint: { complainantStaffId: user.staffId } },
    });
    if (!file) throw notFound('Lampiran tidak dijumpai');
    return sendFile(reply, file);
  });

  /*
   * Anonymous follow-up. The code is the only key, so these answer the same "not found" for a
   * wrong code as for a missing complaint, are rate limited, and log nothing.
   */
  const followUp = { ...quiet, preHandler: requireAuth, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } };
  const codeSchema = z.object({ code: z.string().trim().min(1).max(40) });

  async function byCode(code: string) {
    if (!plausibleFollowUpCode(code)) throw notFound('Kod susulan tidak sah.');
    const complaint = await db().complaint.findUnique({ where: { followUpHash: hashFollowUpCode(code) } });
    if (!complaint) throw notFound('Kod susulan tidak sah.');
    return complaint;
  }

  app.post('/api/saya/aduan/susulan', followUp, async (request) => {
    const body = parseBody(codeSchema, request.body);
    const complaint = await byCode(body.code);
    return jsonSafe(await complainantView(complaint.id));
  });

  app.post('/api/saya/aduan/susulan/mesej', followUp, async (request) => {
    const body = parseBody(codeSchema.merge(messageSchema), request.body);
    const complaint = await byCode(body.code);
    await addComplainantMessage(complaint.id, complaint.status, body.body);
    return { ok: true };
  });

  // -------------------------------------------------------------- handlers

  const listQuery = z.object({
    status: z.enum(COMPLAINT_STATUSES).optional(),
    search: z.string().trim().max(120).optional(),
  });

  app.get('/api/aduan', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const query = listQuery.parse(request.query);
    if (!(await isHandler(user.accountId))) return { isHandler: false, items: [], counts: {} };
    const rows = await db().complaint.findMany({
      select: {
        id: true,
        refNo: true,
        subject: true,
        status: true,
        anonymous: true,
        submittedOn: true,
        closedOn: true,
        lastActionAt: true,
        accusedStaffId: true,
        complainantStaffId: true,
        category: { select: { name: true } },
        handler: { select: { id: true, staff: { select: { fullName: true } } } },
        _count: { select: { attachments: true } },
      },
      orderBy: { id: 'desc' },
    });
    const visible = rows.filter((row) => handlerConflict(user.staffId, row) === null);
    const counts: Record<string, number> = {};
    for (const row of visible) counts[row.status] = (counts[row.status] ?? 0) + 1;
    const needle = query.search?.toLowerCase();
    const items = visible
      .filter((row) => query.status === undefined || row.status === query.status)
      .filter(
        (row) =>
          needle === undefined ||
          needle === '' ||
          row.refNo.toLowerCase().includes(needle) ||
          row.subject.toLowerCase().includes(needle),
      )
      .map(({ accusedStaffId: _a, complainantStaffId: _c, _count, ...row }) => ({ ...row, attachments: _count.attachments }));
    return jsonSafe({ isHandler: true, items, counts });
  });

  app.get('/api/aduan/:id', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const complaint = await visibleComplaint(request, idParam(request.params));
    await logAccess(request, complaint.id, 'view');
    const [full, handlers] = await Promise.all([
      db().complaint.findUniqueOrThrow({
        where: { id: complaint.id },
        include: {
          category: { select: { id: true, name: true } },
          complainant: { select: STAFF_REF },
          accused: { select: STAFF_REF },
          handler: { select: { id: true, staff: { select: { fullName: true } } } },
          attachments: { select: { id: true, displayName: true, mime: true, sizeBytes: true }, orderBy: { id: 'asc' } },
          actions: {
            select: { id: true, kind: true, body: true, fromStatus: true, toStatus: true, actorLabel: true, onDate: true, createdAt: true },
            orderBy: { id: 'asc' },
          },
          accessLogs: { select: { id: true, actorLabel: true, action: true, detail: true, createdAt: true }, orderBy: { id: 'desc' }, take: 100 },
        },
      }),
      activeHandlers(),
    ]);
    const { followUpHash: _hash, ...rest } = full;
    return jsonSafe({
      ...rest,
      nextStatuses: COMPLAINT_STATUSES.filter((to) => statusRefusal(complaint.status as ComplaintStatus, to, 'x') === null),
      // Handlers who may take it: no conflict with this complaint.
      assignable: handlers
        .filter((handler) => handlerConflict(handler.account.staffId, complaint) === null)
        .map((handler) => ({ id: handler.accountId, fullName: handler.account.staff.fullName })),
      mayEdit: can(user, SCREEN, 'edit'),
    });
  });

  app.get('/api/aduan/:id/lampiran/:fileId', { preHandler: requirePermission(SCREEN, 'view') }, async (request, reply) => {
    const complaint = await visibleComplaint(request, idParam(request.params));
    const file = await db().complaintAttachment.findFirst({
      where: { id: idParam(request.params, 'fileId'), complaintId: complaint.id },
    });
    if (!file) throw notFound('Lampiran tidak dijumpai');
    await logAccess(request, complaint.id, 'download', file.displayName);
    return sendFile(reply, file);
  });

  const statusSchema = z.object({
    status: z.enum(COMPLAINT_STATUSES),
    outcome: z.union([z.null(), z.string().trim().max(4000)]).optional(),
  });

  app.post('/api/aduan/:id/status', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const complaint = await visibleComplaint(request, idParam(request.params));
    const body = parseBody(statusSchema, request.body);
    const from = complaint.status as ComplaintStatus;
    const refusal = statusRefusal(from, body.status, body.outcome);
    if (refusal === 'same') throw conflict('Aduan sudah berstatus itu.');
    if (refusal === 'notAllowed') throw conflict('Status itu tidak boleh dipilih dari status semasa.');
    if (refusal === 'outcomeRequired') throw conflict('Tulis keputusan sebelum menutup aduan. Pengadu akan membacanya.');
    const closing = isClosed(body.status);
    const now = new Date();
    await db().$transaction([
      db().complaint.update({
        where: { id: complaint.id },
        data: {
          status: body.status,
          outcome: closing ? body.outcome!.trim() : complaint.outcome,
          closedOn: closing ? today() : null,
          lastActionAt: now,
        },
      }),
      db().complaintAction.create({
        data: {
          complaintId: complaint.id,
          kind: 'status',
          fromStatus: from,
          toStatus: body.status,
          body: closing ? body.outcome!.trim() : null,
          accountId: user.accountId,
          actorLabel: user.fullName,
          onDate: today(),
          createdAt: now,
        },
      }),
    ]);
    await logAccess(request, complaint.id, 'status', `${from} → ${body.status}`);
    return { ok: true };
  });

  const actionSchema = z.object({ kind: z.enum(['note', 'reply']), body: z.string().trim().min(1).max(4000) });

  app.post('/api/aduan/:id/tindakan', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const complaint = await visibleComplaint(request, idParam(request.params));
    const body = parseBody(actionSchema, request.body);
    const now = new Date();
    await db().$transaction([
      db().complaintAction.create({
        data: {
          complaintId: complaint.id,
          kind: body.kind,
          body: body.body,
          accountId: user.accountId,
          actorLabel: user.fullName,
          onDate: today(),
          createdAt: now,
        },
      }),
      db().complaint.update({ where: { id: complaint.id }, data: { lastActionAt: now } }),
    ]);
    await logAccess(request, complaint.id, body.kind);
    return { ok: true };
  });

  const patchSchema = z.object({
    handlerAccountId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
    accusedStaffId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
    categoryId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
  });

  app.patch('/api/aduan/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const complaint = await visibleComplaint(request, idParam(request.params));
    const body = parseBody(patchSchema, request.body);
    const accusedStaffId = body.accusedStaffId === undefined ? complaint.accusedStaffId : body.accusedStaffId;
    const handlerAccountId = body.handlerAccountId === undefined ? complaint.handlerAccountId : body.handlerAccountId;
    const next = { accusedStaffId, complainantStaffId: complaint.complainantStaffId };

    if (accusedStaffId !== null && body.accusedStaffId !== undefined) {
      const staff = await db().staff.findUnique({ where: { id: accusedStaffId }, select: { id: true } });
      if (!staff) throw notFound('Staf tidak dijumpai');
    }
    if (body.categoryId !== undefined && body.categoryId !== null) {
      const category = await db().complaintCategory.findUnique({ where: { id: body.categoryId } });
      if (!category) throw notFound('Kategori tidak dijumpai');
    }
    if (handlerAccountId !== null) {
      const handler = (await activeHandlers()).find((row) => row.accountId === handlerAccountId);
      if (!handler) throw conflict('Akaun itu bukan pengendali aduan yang aktif.');
      if (handlerConflict(handler.account.staffId, next) !== null) {
        throw conflict('Orang yang diadu atau pengadu tidak boleh menjadi pengendali aduan ini.');
      }
    }
    if (handlerConflict(user.staffId, next) === 'accused') {
      throw conflict('Anda tidak boleh menamakan diri sendiri sebagai orang yang diadu; minta pengendali lain.');
    }

    const changes: string[] = [];
    if (body.handlerAccountId !== undefined && body.handlerAccountId !== complaint.handlerAccountId) changes.push('pengendali');
    if (body.accusedStaffId !== undefined && body.accusedStaffId !== complaint.accusedStaffId) changes.push('orang diadu');
    if (body.categoryId !== undefined && body.categoryId !== complaint.categoryId) changes.push('kategori');
    if (changes.length === 0) return { ok: true };

    const now = new Date();
    await db().$transaction([
      db().complaint.update({
        where: { id: complaint.id },
        data: {
          handlerAccountId,
          accusedStaffId,
          ...(body.categoryId !== undefined ? { categoryId: body.categoryId } : {}),
          lastActionAt: now,
        },
      }),
      db().complaintAction.create({
        data: {
          complaintId: complaint.id,
          kind: 'update',
          body: `Dikemas kini: ${changes.join(', ')}`,
          accountId: user.accountId,
          actorLabel: user.fullName,
          onDate: today(),
          createdAt: now,
        },
      }),
    ]);
    await logAccess(request, complaint.id, 'update', changes.join(', '));
    return { ok: true };
  });

  // -------------------------------------------------------------- settings

  app.get('/api/aduan/tetapan', { preHandler: requirePermission(SETTINGS, 'view') }, async () => {
    const [categories, handlers, eligible, history, unhandled] = await Promise.all([
      db().complaintCategory.findMany({
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        include: { _count: { select: { complaints: true } } },
      }),
      db().complaintHandler.findMany({
        include: { account: { select: { id: true, email: true, staff: { select: { fullName: true, employeeNo: true } } } } },
        orderBy: { appointedAt: 'asc' },
      }),
      eligibleAccounts(),
      db().complaintHandlerHistory.findMany({ orderBy: { id: 'desc' }, take: 50 }),
      complaintsWithoutHandler(),
    ]);
    const eligibleIds = new Set(eligible.map((account) => account.id));
    const appointed = new Set(handlers.map((handler) => handler.accountId));
    return jsonSafe({
      categories: categories.map(({ _count, ...category }) => ({ ...category, used: _count.complaints })),
      handlers: handlers.map((handler) => ({
        accountId: handler.accountId,
        fullName: handler.account.staff.fullName,
        employeeNo: handler.account.staff.employeeNo,
        appointedAt: handler.appointedAt,
        // Appointed, but the role no longer opens the screen: sees nothing until it does again.
        lacksScreen: !eligibleIds.has(handler.accountId),
      })),
      candidates: eligible
        .filter((account) => !appointed.has(account.id))
        .map((account) => ({ id: account.id, fullName: account.staff.fullName, employeeNo: account.staff.employeeNo, role: account.role.name })),
      history,
      unhandled,
    });
  });

  const categorySchema = z.object({
    name: z.string().trim().min(1).max(120),
    active: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  });

  app.post('/api/aduan/kategori', { preHandler: requirePermission(SETTINGS, 'create') }, async (request) => {
    const body = parseBody(categorySchema, request.body);
    const clash = await db().complaintCategory.findUnique({ where: { name: body.name } });
    if (clash) throw conflict('Kategori dengan nama itu sudah ada.');
    const row = await db().complaintCategory.create({ data: body });
    await recordActivity({ request, action: 'complaint.category.created', category: 'staff', detail: body.name });
    return jsonSafe(row);
  });

  /** The usual kinds, added only where missing, so a fresh install has something to choose from. */
  app.post('/api/aduan/kategori/asas', { preHandler: requirePermission(SETTINGS, 'create') }, async (request) => {
    const names = [
      'Buli atau gangguan',
      'Gangguan seksual',
      'Diskriminasi',
      'Keselamatan dan kesihatan pekerjaan',
      'Integriti atau salah guna kuasa',
      'Layanan pengurusan',
      'Lain-lain',
    ];
    const existing = new Set((await db().complaintCategory.findMany({ select: { name: true } })).map((row) => row.name));
    const missing = names.filter((name) => !existing.has(name));
    if (missing.length > 0) {
      await db().complaintCategory.createMany({
        data: missing.map((name) => ({ name, sortOrder: names.indexOf(name) * 10 })),
        skipDuplicates: true,
      });
      await recordActivity({ request, action: 'complaint.category.created', category: 'staff', detail: missing.join(', ') });
    }
    return { added: missing.length };
  });

  app.put('/api/aduan/kategori/:id', { preHandler: requirePermission(SETTINGS, 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(categorySchema, request.body);
    const clash = await db().complaintCategory.findFirst({ where: { name: body.name, id: { not: id } } });
    if (clash) throw conflict('Kategori dengan nama itu sudah ada.');
    const exists = await db().complaintCategory.findUnique({ where: { id } });
    if (!exists) throw notFound('Kategori tidak dijumpai');
    const row = await db().complaintCategory.update({ where: { id }, data: body });
    await recordActivity({ request, action: 'complaint.category.updated', category: 'staff', detail: body.name });
    return jsonSafe(row);
  });

  app.delete('/api/aduan/kategori/:id', { preHandler: requirePermission(SETTINGS, 'delete') }, async (request) => {
    const id = idParam(request.params);
    const row = await db().complaintCategory.findUnique({ where: { id }, include: { _count: { select: { complaints: true } } } });
    if (!row) throw notFound('Kategori tidak dijumpai');
    if (row._count.complaints > 0) {
      throw conflict('Kategori ini sudah digunakan oleh aduan. Nyahaktifkan sahaja supaya rekod lama kekal.');
    }
    await db().complaintCategory.delete({ where: { id } });
    await recordActivity({ request, action: 'complaint.category.deleted', category: 'staff', level: 'warn', detail: row.name });
    return { ok: true };
  });

  const appointSchema = z.object({ accountId: z.coerce.number().int().positive() });

  app.post('/api/aduan/pengendali', { preHandler: requirePermission(SETTINGS, 'edit') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(appointSchema, request.body);
    if (body.accountId === user.accountId) {
      throw conflict('Anda tidak boleh melantik diri sendiri. Minta pentadbir lain melantik anda.');
    }
    const account = (await eligibleAccounts()).find((row) => row.id === body.accountId);
    if (!account) {
      throw conflict('Akaun itu tidak aktif atau peranannya tidak membuka skrin Aduan. Beri kebenaran skrin dahulu.');
    }
    if (await isHandler(body.accountId)) throw conflict('Akaun itu sudah menjadi pengendali.');
    await db().$transaction([
      db().complaintHandler.create({ data: { accountId: body.accountId, appointedBy: user.accountId } }),
      db().complaintHandlerHistory.create({
        data: {
          accountId: body.accountId,
          accountLabel: account.staff.fullName,
          action: 'appointed',
          byAccountId: user.accountId,
          byLabel: user.fullName,
        },
      }),
    ]);
    await recordActivity({ request, action: 'complaint.handler.appointed', category: 'staff', level: 'warn', detail: account.staff.fullName });
    return { ok: true };
  });

  app.delete('/api/aduan/pengendali/:accountId', { preHandler: requirePermission(SETTINGS, 'edit') }, async (request) => {
    const user = userOf(request);
    const accountId = idParam(request.params, 'accountId');
    const row = await db().complaintHandler.findUnique({
      where: { accountId },
      include: { account: { select: { staff: { select: { fullName: true } } } } },
    });
    if (!row) throw notFound('Pengendali tidak dijumpai');
    await db().$transaction([
      db().complaintHandler.delete({ where: { accountId } }),
      // The complaints they were given go back to the pool rather than pointing at somebody who
      // can no longer open them.
      db().complaint.updateMany({ where: { handlerAccountId: accountId }, data: { handlerAccountId: null } }),
      db().complaintHandlerHistory.create({
        data: {
          accountId,
          accountLabel: row.account.staff.fullName,
          action: 'removed',
          byAccountId: user.accountId,
          byLabel: user.fullName,
        },
      }),
    ]);
    await recordActivity({ request, action: 'complaint.handler.removed', category: 'staff', level: 'warn', detail: row.account.staff.fullName });
    return { ok: true };
  });
}

function sendFile(
  reply: import('fastify').FastifyReply,
  file: { storedName: string; mime: string; displayName: string },
) {
  return reply
    .header('content-type', file.mime)
    .header('content-disposition', `inline; filename="${file.displayName}"`)
    .header('cache-control', 'private, no-store')
    .header('x-content-type-options', 'nosniff')
    .send(createReadStream(join(storageDir(), file.storedName)));
}

// ---------------------------------------------------------------- filing (multipart)

const filingSchema = z.object({
  subject: z.string().trim().min(3).max(190),
  description: z.string().trim().min(10).max(5000),
  categoryId: z.union([z.literal(''), z.coerce.number().int().positive()]).optional(),
  accusedStaffId: z.union([z.literal(''), z.coerce.number().int().positive()]).optional(),
  anonymous: z.enum(['0', '1']).default('0'),
});

function multipartRefusal(error: unknown): string | null {
  const code = (error as { code?: string }).code ?? '';
  if (code === 'FST_REQ_FILE_TOO_LARGE') return `Setiap fail mesti tidak melebihi ${String(MAX_COMPLAINT_FILE_BYTES / 1024 / 1024)} MB.`;
  if (code === 'FST_FILES_LIMIT') return `Paling banyak ${String(MAX_COMPLAINT_FILES)} lampiran bagi satu aduan.`;
  if (code === 'FST_FIELDS_LIMIT' || code === 'FST_PARTS_LIMIT') return 'Borang mengandungi terlalu banyak medan.';
  if (code.startsWith('FST_')) return 'Borang tidak dapat dibaca.';
  return null;
}

/**
 * Registered inside a multipart scope of its own (see `app.ts`): it takes up to three files with
 * the form, which the scope shared by single-file uploads does not allow.
 */
export async function complaintFilingRoutes(app: FastifyInstance): Promise<void> {
  app.post('/api/saya/aduan', { ...quiet, preHandler: requireAuth, config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, async (request) => {
    const user = userOf(request);
    const fields: Record<string, string> = {};
    const files: Buffer[] = [];
    try {
      for await (const part of request.parts()) {
        if (part.type === 'file') {
          const bytes = await part.toBuffer();
          if (bytes.length > 0) files.push(bytes);
        } else if (typeof part.value === 'string') {
          fields[part.fieldname] = part.value;
        }
      }
    } catch (error) {
      const message = multipartRefusal(error);
      if (message !== null) throw conflict(message);
      throw error;
    }

    const form = parseBody(filingSchema, fields);
    const anonymous = form.anonymous === '1';
    const categoryId = typeof form.categoryId === 'number' ? form.categoryId : null;
    const accusedStaffId = typeof form.accusedStaffId === 'number' ? form.accusedStaffId : null;

    if (categoryId !== null) {
      const category = await db().complaintCategory.findFirst({ where: { id: categoryId, active: true } });
      if (!category) throw notFound('Kategori tidak dijumpai');
    }
    if (accusedStaffId !== null) {
      if (accusedStaffId === user.staffId) throw conflict('Anda tidak boleh mengadu tentang diri sendiri.');
      const staff = await db().staff.findFirst({ where: { id: accusedStaffId, active: true }, select: { id: true } });
      if (!staff) throw notFound('Staf tidak dijumpai');
    }
    if (files.length > MAX_COMPLAINT_FILES) {
      throw conflict(`Paling banyak ${String(MAX_COMPLAINT_FILES)} lampiran bagi satu aduan.`);
    }

    // Every file is checked and cleaned before anything is written.
    const allowed = acceptedKinds(anonymous);
    const cleaned: Array<{ kind: ComplaintFileKind; bytes: Buffer }> = [];
    for (const bytes of files) {
      const kind = sniffComplaintFile(bytes);
      if (kind === null || !allowed.includes(kind)) {
        throw conflict(
          anonymous
            ? 'Aduan tanpa nama hanya menerima gambar JPEG atau PNG. PDF boleh membawa nama pengarang yang tidak dapat dibuang dengan selamat.'
            : 'Lampiran mesti JPEG, PNG atau PDF.',
        );
      }
      try {
        cleaned.push({ kind, bytes: cleanComplaintFile(kind, bytes) });
      } catch (error) {
        if (error instanceof UnreadableImage) throw conflict('Satu gambar tidak dapat dibaca. Simpan semula gambar itu dan cuba lagi.');
        throw error;
      }
    }

    const day = today();
    const directory = storageDir();
    await mkdir(directory, { recursive: true });
    const written: Array<{ storedName: string; displayName: string; mime: string; sizeBytes: number }> = [];
    try {
      for (const [index, file] of cleaned.entries()) {
        const storedName = storedComplaintFileName(file.kind);
        const path = join(directory, storedName);
        await writeFile(path, file.bytes);
        // The file's own times say the day, not the moment it arrived.
        await utimes(path, day, day).catch(() => undefined);
        written.push({
          storedName,
          displayName: complaintFileDisplayName(index, file.kind),
          mime: COMPLAINT_FILE_TYPES[file.kind].mime,
          sizeBytes: file.bytes.length,
        });
      }

      const followUp = anonymous ? newFollowUpCode() : null;
      const created = await db().$transaction(async (tx) => {
        const row = await tx.complaint.create({
          data: {
            refNo: `TMP-${randomBytes(8).toString('hex')}`,
            categoryId,
            subject: form.subject,
            description: form.description,
            anonymous,
            complainantStaffId: anonymous ? null : user.staffId,
            accusedStaffId,
            followUpHash: followUp?.hash ?? null,
            submittedOn: day,
            attachments: { create: written },
          },
        });
        return tx.complaint.update({
          where: { id: row.id },
          data: { refNo: complaintRefNo(day.getUTCFullYear(), row.id) },
          select: { id: true, refNo: true },
        });
      });

      return anonymous
        ? { refNo: created.refNo, followUpCode: followUp!.code }
        : { refNo: created.refNo, id: created.id };
    } catch (error) {
      await Promise.all(written.map((file) => unlink(join(directory, file.storedName)).catch(() => undefined)));
      throw error;
    }
  });
}
