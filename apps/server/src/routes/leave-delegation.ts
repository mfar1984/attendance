/**
 * Delegate approvers for leave: who stands in for whom, from when to when.
 *
 * Anybody who may approve leave can name a delegate for their own decisions; naming one for
 * somebody else, and seeing everybody's, takes `configure`. The rules that keep a delegation from
 * becoming a way round the approval chain are in `hr/shift-leave/delegation.ts`.
 *
 * Records of other people's delegations answer 404 to somebody who may not see them, the same as
 * a record that does not exist.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { conflict, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import {
  accountLabel,
  DELEGATION_SCREEN,
  delegationRefusal,
  roleGrants,
} from '../hr/shift-leave/delegation.js';
import { todayInZone } from '../hr/shift-leave/settings.js';
import { dateOnlyFromKey, dateOnlyKey } from '../time.js';

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarikh mesti YYYY-MM-DD');
const SCREEN = DELEGATION_SCREEN.leave;
const MAX_DAYS = 366;

const REFUSALS = {
  self: 'Anda tidak boleh menamakan diri sendiri sebagai pelulus ganti.',
  delegatorBusy: 'Sudah ada pelulus ganti bagi tarikh yang bertindih. Batalkan yang itu dahulu.',
  delegateAway: 'Pelulus ganti yang dipilih sendiri telah menyerahkan kelulusannya kepada orang lain pada tarikh itu.',
  delegatorActing: 'Pada tarikh itu anda sendiri ialah pelulus ganti bagi orang lain. Delegasi tidak boleh disambung kepada orang ketiga.',
} as const;

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

const accountSelect = {
  id: true,
  status: true,
  email: true,
  roleId: true,
  staffId: true,
  role: { select: { permissions: true } },
  staff: { select: { fullName: true, employeeNo: true, department: { select: { name: true } } } },
} as const;

export async function leaveDelegationRoutes(app: FastifyInstance): Promise<void> {
  /** Mine (as either side), or everybody's with `configure`. */
  app.get('/api/cuti/ganti', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const all = can(user, SCREEN, 'configure');
    const rows = await db().approvalDelegation.findMany({
      where: {
        module: 'leave',
        ...(all ? {} : { OR: [{ delegatorAccountId: user.accountId }, { delegateAccountId: user.accountId }] }),
      },
      orderBy: [{ status: 'asc' }, { fromDate: 'desc' }],
      take: 300,
    });
    const ids = [...new Set(rows.flatMap((row) => [row.delegatorAccountId, row.delegateAccountId]))];
    const accounts = await db().userAccount.findMany({
      where: { id: { in: ids } },
      select: { id: true, email: true, staff: { select: { fullName: true, employeeNo: true } } },
    });
    const byId = new Map(accounts.map((row) => [row.id, row]));
    const used = await db().hrApprovalRecord.groupBy({
      by: ['delegationId'],
      where: { delegationId: { in: rows.map((row) => row.id) } },
      _count: { _all: true },
    });
    const decisions = new Map(used.map((row) => [row.delegationId, row._count._all]));
    const today = todayInZone();
    const person = (id: number) => {
      const account = byId.get(id);
      return { accountId: id, label: account ? accountLabel(account) : '—', employeeNo: account?.staff?.employeeNo ?? null };
    };
    return jsonSafe({
      today: dateOnlyKey(today),
      accountId: user.accountId,
      mayCreate: can(user, SCREEN, 'approve'),
      mayManageOthers: all,
      rows: rows.map((row) => ({
        id: row.id,
        delegator: person(row.delegatorAccountId),
        delegate: person(row.delegateAccountId),
        fromDate: dateOnlyKey(row.fromDate),
        toDate: dateOnlyKey(row.toDate),
        reason: row.reason,
        status: row.status === 'active' && row.toDate < today ? 'expired' : row.status,
        inForce: row.status === 'active' && row.fromDate <= today && row.toDate >= today,
        createdByLabel: row.createdByLabel,
        createdAt: row.createdAt,
        revokedByLabel: row.revokedByLabel,
        revokedAt: row.revokedAt,
        revokeNote: row.revokeNote,
        decisions: decisions.get(row.id) ?? 0,
      })),
    });
  });

  /** Accounts that may be named: active, and already able to approve leave. */
  app.get('/api/cuti/ganti/calon', { preHandler: requirePermission(SCREEN, 'approve') }, async (request) => {
    const user = userOf(request);
    const query = z.object({ q: z.string().trim().max(128).default('') }).parse(request.query);
    const roles = await db().role.findMany({ select: { id: true, permissions: true } });
    const roleIds = roles.filter((role) => roleGrants(role.permissions, SCREEN, 'approve')).map((role) => role.id);
    const rows = await db().userAccount.findMany({
      where: {
        status: 'active',
        roleId: { in: roleIds },
        id: { not: user.accountId },
        ...(query.q.length > 0
          ? { staff: { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] } }
          : {}),
      },
      orderBy: { staff: { fullName: 'asc' } },
      take: 20,
      select: { id: true, email: true, staff: { select: { fullName: true, employeeNo: true, department: { select: { name: true } } } } },
    });
    return jsonSafe(
      rows.map((row) => ({
        accountId: row.id,
        label: accountLabel(row),
        employeeNo: row.staff?.employeeNo ?? null,
        department: row.staff?.department?.name ?? null,
      })),
    );
  });

  app.post('/api/cuti/ganti', { preHandler: requirePermission(SCREEN, 'approve') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(
      z.object({
        delegatorAccountId: z.number().int().positive().optional(),
        delegateAccountId: z.number().int().positive(),
        fromDate: DAY,
        toDate: DAY,
        reason: z.string().trim().min(3, 'Nyatakan sebab').max(255),
      }),
      request.body,
    );
    const delegatorId = body.delegatorAccountId ?? user.accountId;
    if (delegatorId !== user.accountId && !can(user, SCREEN, 'configure')) {
      throw forbidden('Hanya pentadbir tetapan cuti boleh menamakan pelulus ganti bagi orang lain.');
    }

    const from = dateOnlyFromKey(body.fromDate);
    const to = dateOnlyFromKey(body.toDate);
    const today = todayInZone();
    if (to < from) throw conflict('Tarikh tamat sebelum tarikh mula.');
    if (from < today) throw conflict('Tarikh mula tidak boleh lebih awal daripada hari ini.');
    if (Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1 > MAX_DAYS) {
      throw conflict(`Tempoh paling panjang ${String(MAX_DAYS)} hari.`);
    }

    const [delegator, delegate] = await Promise.all([
      db().userAccount.findUnique({ where: { id: delegatorId }, select: accountSelect }),
      db().userAccount.findUnique({ where: { id: body.delegateAccountId }, select: accountSelect }),
    ]);
    if (!delegator || !delegate) throw notFound('Akaun tidak dijumpai');
    if (delegator.id === delegate.id) throw conflict(REFUSALS.self, 'delegation_self');
    if (delegator.status !== 'active' || !roleGrants(delegator.role.permissions, SCREEN, 'approve')) {
      throw conflict(`${accountLabel(delegator)} tidak meluluskan cuti, jadi tiada apa untuk diserahkan.`);
    }
    if (delegate.status !== 'active' || !roleGrants(delegate.role.permissions, SCREEN, 'approve')) {
      throw conflict(`${accountLabel(delegate)} tidak mempunyai kebenaran meluluskan cuti. Pilih pelulus lain.`, 'delegate_not_approver');
    }

    const existing = await db().approvalDelegation.findMany({
      where: {
        module: 'leave',
        status: 'active',
        fromDate: { lte: to },
        toDate: { gte: from },
        OR: [
          { delegatorAccountId: { in: [delegator.id, delegate.id] } },
          { delegateAccountId: delegator.id },
        ],
      },
      select: { delegatorAccountId: true, delegateAccountId: true },
    });
    const refusal = delegationRefusal({ delegatorAccountId: delegator.id, delegateAccountId: delegate.id, existing });
    if (refusal !== null) throw conflict(REFUSALS[refusal], `delegation_${refusal}`);

    const row = await db().approvalDelegation.create({
      data: {
        module: 'leave',
        delegatorAccountId: delegator.id,
        delegateAccountId: delegate.id,
        fromDate: from,
        toDate: to,
        reason: body.reason,
        createdBy: user.accountId,
        createdByLabel: user.fullName.slice(0, 150),
      },
    });
    const summary = `${accountLabel(delegator)} → ${accountLabel(delegate)}, ${body.fromDate} hingga ${body.toDate}`;
    await db().auditLog.create({
      data: {
        accountId: user.accountId,
        actorLabel: user.fullName,
        action: 'create',
        entityType: 'ApprovalDelegation',
        entityId: String(row.id),
        changes: {
          delegator: { before: null, after: accountLabel(delegator) },
          delegate: { before: null, after: accountLabel(delegate) },
          fromDate: { before: null, after: body.fromDate },
          toDate: { before: null, after: body.toDate },
        },
        reason: body.reason,
        ipAddress: request.ip ?? null,
      },
    });
    await recordActivity({ request, action: 'shiftLeave.delegation.create', category: 'schedule', level: 'warn', detail: summary });
    return jsonSafe({ id: row.id });
  });

  /** Ended early by either side, or by `configure`. Nobody else sees the record at all. */
  app.post('/api/cuti/ganti/:id/batal', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(request.params);
    if (!parsed.success) throw notFound('Rekod tidak dijumpai');
    const body = parseBody(z.object({ note: z.string().trim().max(255).optional() }), request.body ?? {});
    const row = await db().approvalDelegation.findUnique({ where: { id: parsed.data.id } });
    const party = row !== null && (row.delegatorAccountId === user.accountId || row.delegateAccountId === user.accountId);
    if (!row || (!party && !can(user, SCREEN, 'configure'))) throw notFound('Rekod tidak dijumpai');
    if (row.status !== 'active') throw conflict('Delegasi ini sudah dibatalkan.');

    await db().approvalDelegation.update({
      where: { id: row.id },
      data: {
        status: 'revoked',
        revokedBy: user.accountId,
        revokedByLabel: user.fullName.slice(0, 150),
        revokedAt: new Date(),
        revokeNote: body.note && body.note.length > 0 ? body.note : null,
      },
    });
    await db().auditLog.create({
      data: {
        accountId: user.accountId,
        actorLabel: user.fullName,
        action: 'update',
        entityType: 'ApprovalDelegation',
        entityId: String(row.id),
        changes: { status: { before: 'active', after: 'revoked' } },
        reason: body.note ?? null,
        ipAddress: request.ip ?? null,
      },
    });
    await recordActivity({
      request,
      action: 'shiftLeave.delegation.revoke',
      category: 'schedule',
      level: 'warn',
      detail: `Delegasi #${String(row.id)} dibatalkan`,
    });
    return { ok: true };
  });
}
