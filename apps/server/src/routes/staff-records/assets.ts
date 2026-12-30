/**
 * Company assets lent to staff (`staff.assets`): the register, lending and taking back, and the
 * history of every loan.
 *
 *  - An asset is out to one person at a time. Lending and returning lock the asset's row inside a
 *    transaction, so two people pressing "lend" on the same laptop at once cannot both succeed,
 *    and one loan cannot be returned twice.
 *  - An asset with any loan in its history is not deleted; it is retired, so the history stays.
 *  - "Belum dipulangkan" lists what is still out with somebody who has left or has an open
 *    leaving checklist — the list HR walks through on the last day.
 *
 * Nothing here changes pay. A lost or damaged asset is recorded; any deduction is a payroll
 * decision taken elsewhere, by a person.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../../auth/plugin.js';
import { db, jsonSafe } from '../../db.js';
import { ASSET_CONDITIONS, ASSET_STATUSES, lendRefusal, loanOverdue, returnRefusal } from '../../hr/staff-records/rules.js';
import { conflict, notFound, parseBody } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { SCREENS, STAFF_REF, dateField, existingStaff, idParam, optionalDate, optionalText, today, userOf } from './shared.js';

const SCREEN = SCREENS.assets;

const ASSET_SELECT = {
  id: true,
  assetType: true,
  tag: true,
  name: true,
  serialNo: true,
  condition: true,
  status: true,
  note: true,
  createdAt: true,
  updatedAt: true,
} as const;

const LOAN_SELECT = {
  id: true,
  assetId: true,
  staffId: true,
  lentOn: true,
  dueOn: true,
  lentCondition: true,
  lentNote: true,
  lentByLabel: true,
  returnedOn: true,
  returnCondition: true,
  returnNote: true,
  receivedByLabel: true,
} as const;

/** Open loans of people who have left, or who have an open leaving checklist. */
export async function outstandingForLeavers() {
  return db().assetLoan.findMany({
    where: {
      returnedOn: null,
      staff: { OR: [{ active: false }, { checklists: { some: { kind: 'offboarding', status: 'open' } } }] },
    },
    select: {
      ...LOAN_SELECT,
      asset: { select: { id: true, tag: true, name: true, assetType: true } },
      staff: { select: STAFF_REF },
    },
    orderBy: [{ staffId: 'asc' }, { lentOn: 'asc' }],
  });
}

export async function outstandingForLeaversCount(): Promise<number> {
  return db().assetLoan.count({
    where: {
      returnedOn: null,
      staff: { OR: [{ active: false }, { checklists: { some: { kind: 'offboarding', status: 'open' } } }] },
    },
  });
}

/** The person's own loans for Saya, open first. Nothing about anybody else's. */
export async function ownLoans(staffId: number) {
  const now = today();
  const rows = await db().assetLoan.findMany({
    where: { staffId },
    select: {
      id: true,
      lentOn: true,
      dueOn: true,
      lentCondition: true,
      returnedOn: true,
      returnCondition: true,
      asset: { select: { tag: true, name: true, assetType: true, serialNo: true } },
    },
    orderBy: [{ lentOn: 'desc' }, { id: 'desc' }],
    take: 100,
  });
  return rows
    .map((row) => ({ ...row, overdue: loanOverdue(row, now) }))
    .sort((a, b) => Number(a.returnedOn !== null) - Number(b.returnedOn !== null));
}

export async function assetRoutes(app: FastifyInstance): Promise<void> {
  const listQuery = z.object({
    status: z.enum([...ASSET_STATUSES, 'onLoan', 'available', 'overdue']).optional(),
    search: z.string().trim().max(120).optional(),
  });

  app.get('/api/rekod-staf/aset', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = listQuery.parse(request.query);
    const now = today();
    const rows = await db().companyAsset.findMany({
      where: query.search
        ? {
            OR: [
              { tag: { contains: query.search } },
              { name: { contains: query.search } },
              { serialNo: { contains: query.search } },
              { assetType: { contains: query.search } },
              { loans: { some: { returnedOn: null, staff: { fullName: { contains: query.search } } } } },
            ],
          }
        : {},
      select: {
        ...ASSET_SELECT,
        loans: { where: { returnedOn: null }, select: { ...LOAN_SELECT, staff: { select: STAFF_REF } }, take: 1 },
        _count: { select: { loans: true } },
      },
      orderBy: [{ tag: 'asc' }],
      take: 2000,
    });
    const items = rows.map(({ loans, _count, ...asset }) => {
      const loan = loans[0] ?? null;
      return { ...asset, loanCount: _count.loans, loan: loan === null ? null : { ...loan, overdue: loanOverdue(loan, now) } };
    });
    const counts = {
      active: items.filter((row) => row.status === 'active').length,
      onLoan: items.filter((row) => row.loan !== null).length,
      available: items.filter((row) => row.status === 'active' && row.loan === null).length,
      overdue: items.filter((row) => row.loan?.overdue === true).length,
      retired: items.filter((row) => row.status === 'retired').length,
      lost: items.filter((row) => row.status === 'lost').length,
    };
    const filtered = items.filter((row) => {
      switch (query.status) {
        case undefined:
          return true;
        case 'onLoan':
          return row.loan !== null;
        case 'available':
          return row.status === 'active' && row.loan === null;
        case 'overdue':
          return row.loan?.overdue === true;
        default:
          return row.status === query.status;
      }
    });
    return jsonSafe({ items: filtered, counts, leavers: await outstandingForLeaversCount() });
  });

  const assetSchema = z.object({
    assetType: z.string().trim().min(1).max(60),
    tag: z.string().trim().min(1).max(60),
    name: z.string().trim().min(1).max(190),
    serialNo: optionalText(80),
    condition: z.enum(ASSET_CONDITIONS).default('good'),
    note: optionalText(500),
  });

  const duplicateTag = (error: unknown) => (error as { code?: string }).code === 'P2002';

  app.post('/api/rekod-staf/aset', { preHandler: requirePermission(SCREEN, 'create') }, async (request) => {
    const body = parseBody(assetSchema, request.body);
    try {
      const row = await db().companyAsset.create({ data: { ...body, status: 'active' }, select: ASSET_SELECT });
      await recordActivity({ request, action: 'staffRecord.asset.created', category: 'staff', detail: `${row.tag} ${row.name}` });
      return jsonSafe(row);
    } catch (error) {
      if (duplicateTag(error)) throw conflict('Tag aset itu sudah digunakan.');
      throw error;
    }
  });

  app.patch('/api/rekod-staf/aset/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params, 'id', 'Aset tidak dijumpai');
    const body = parseBody(assetSchema.partial().extend({ status: z.enum(ASSET_STATUSES).optional() }), request.body);
    const raw = (request.body ?? {}) as Record<string, unknown>;
    const has = (key: string) => Object.prototype.hasOwnProperty.call(raw, key);
    const row = await db().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM company_assets WHERE id = ${id} FOR UPDATE`;
      const asset = await tx.companyAsset.findUnique({ where: { id }, select: { id: true, status: true } });
      if (!asset) throw notFound('Aset tidak dijumpai');
      if (body.status !== undefined && body.status !== 'active') {
        const open = await tx.assetLoan.count({ where: { assetId: id, returnedOn: null } });
        if (open > 0) throw conflict('Aset ini masih dipinjam. Rekod pemulangan dahulu.');
      }
      return tx.companyAsset.update({
        where: { id },
        data: {
          ...(body.assetType !== undefined ? { assetType: body.assetType } : {}),
          ...(body.tag !== undefined ? { tag: body.tag } : {}),
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(has('serialNo') ? { serialNo: body.serialNo ?? null } : {}),
          ...(body.condition !== undefined && has('condition') ? { condition: body.condition } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
          ...(has('note') ? { note: body.note ?? null } : {}),
        },
        select: ASSET_SELECT,
      });
    }).catch((error: unknown) => {
      if (duplicateTag(error)) throw conflict('Tag aset itu sudah digunakan.');
      throw error;
    });
    await recordActivity({ request, action: 'staffRecord.asset.updated', category: 'staff', detail: `${row.tag} ${row.status}` });
    return jsonSafe(row);
  });

  app.delete('/api/rekod-staf/aset/:id', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const id = idParam(request.params, 'id', 'Aset tidak dijumpai');
    const asset = await db().companyAsset.findUnique({ where: { id }, select: { id: true, tag: true, _count: { select: { loans: true } } } });
    if (!asset) throw notFound('Aset tidak dijumpai');
    if (asset._count.loans > 0) throw conflict('Aset ini ada sejarah pinjaman. Tukar status kepada "Dilupuskan" supaya sejarahnya kekal.');
    await db().companyAsset.delete({ where: { id } });
    await recordActivity({ request, action: 'staffRecord.asset.deleted', category: 'staff', level: 'warn', detail: asset.tag });
    return { ok: true };
  });

  app.get('/api/rekod-staf/aset/:id/sejarah', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const id = idParam(request.params, 'id', 'Aset tidak dijumpai');
    const asset = await db().companyAsset.findUnique({ where: { id }, select: ASSET_SELECT });
    if (!asset) throw notFound('Aset tidak dijumpai');
    const now = today();
    const loans = await db().assetLoan.findMany({
      where: { assetId: id },
      select: { ...LOAN_SELECT, staff: { select: STAFF_REF } },
      orderBy: [{ lentOn: 'desc' }, { id: 'desc' }],
    });
    return jsonSafe({ asset, loans: loans.map((loan) => ({ ...loan, overdue: loanOverdue(loan, now) })) });
  });

  /** One person's loans, open first, for the "Rekod" tab on their page. */
  app.get('/api/rekod-staf/pinjaman', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = z.object({ staffId: z.coerce.number().int().positive() }).safeParse(request.query);
    if (!query.success) throw notFound('Staf tidak dijumpai');
    await existingStaff(query.data.staffId);
    const now = today();
    const loans = await db().assetLoan.findMany({
      where: { staffId: query.data.staffId },
      select: { ...LOAN_SELECT, asset: { select: { id: true, tag: true, name: true, assetType: true } } },
      orderBy: [{ lentOn: 'desc' }, { id: 'desc' }],
    });
    return jsonSafe({
      items: loans
        .map((loan) => ({ ...loan, overdue: loanOverdue(loan, now) }))
        .sort((a, b) => Number(a.returnedOn !== null) - Number(b.returnedOn !== null)),
    });
  });

  app.get('/api/rekod-staf/aset/belum-pulang', { preHandler: requirePermission(SCREEN, 'view') }, async () => {
    const now = today();
    return jsonSafe({ items: (await outstandingForLeavers()).map((loan) => ({ ...loan, overdue: loanOverdue(loan, now) })) });
  });

  const lendSchema = z.object({
    staffId: z.coerce.number().int().positive(),
    lentOn: dateField,
    dueOn: optionalDate,
    condition: z.enum(ASSET_CONDITIONS),
    note: optionalText(500),
  });

  app.post('/api/rekod-staf/aset/:id/pinjam', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Aset tidak dijumpai');
    const body = parseBody(lendSchema, request.body);
    const staff = await existingStaff(body.staffId);
    const loan = await db().$transaction(async (tx) => {
      // The row lock is the rule "one person at a time": a second lend waits here, then sees the first.
      await tx.$queryRaw`SELECT id FROM company_assets WHERE id = ${id} FOR UPDATE`;
      const asset = await tx.companyAsset.findUnique({ where: { id }, select: { id: true, status: true, tag: true } });
      if (!asset) throw notFound('Aset tidak dijumpai');
      const open = await tx.assetLoan.count({ where: { assetId: id, returnedOn: null } });
      const refusal = lendRefusal({
        assetStatus: asset.status,
        openLoan: open > 0,
        staffActive: staff.active,
        lentOn: body.lentOn,
        dueOn: body.dueOn,
        today: today(),
      });
      if (refusal === 'notActive') throw conflict('Aset ini telah dilupuskan atau hilang.');
      if (refusal === 'onLoan') throw conflict('Aset ini sedang dipinjam oleh orang lain.');
      if (refusal === 'staffInactive') throw conflict('Staf ini tidak aktif.');
      if (refusal === 'future') throw conflict('Tarikh pinjam tidak boleh pada masa hadapan.');
      if (refusal === 'dueBeforeLent') throw conflict('Tarikh pulang dijangka sebelum tarikh pinjam.');
      await tx.companyAsset.update({ where: { id }, data: { condition: body.condition } });
      return tx.assetLoan.create({
        data: {
          assetId: id,
          staffId: body.staffId,
          lentOn: body.lentOn,
          dueOn: body.dueOn,
          lentCondition: body.condition,
          lentNote: body.note,
          lentBy: user.accountId,
          lentByLabel: user.fullName.slice(0, 190),
        },
        select: LOAN_SELECT,
      });
    });
    await recordActivity({ request, action: 'staffRecord.asset.lent', category: 'staff', detail: `aset #${String(id)} → staf #${String(body.staffId)}` });
    return jsonSafe(loan);
  });

  const returnSchema = z.object({ returnedOn: dateField, condition: z.enum(ASSET_CONDITIONS), note: optionalText(500) });

  app.post('/api/rekod-staf/pinjaman/:id/pulang', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params, 'id', 'Pinjaman tidak dijumpai');
    const body = parseBody(returnSchema, request.body);
    const found = await db().assetLoan.findUnique({ where: { id }, select: { assetId: true } });
    if (!found) throw notFound('Pinjaman tidak dijumpai');
    const loan = await db().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM company_assets WHERE id = ${found.assetId} FOR UPDATE`;
      const current = await tx.assetLoan.findUnique({ where: { id }, select: { lentOn: true, returnedOn: true } });
      if (!current) throw notFound('Pinjaman tidak dijumpai');
      if (current.returnedOn !== null) throw conflict('Aset ini telah dipulangkan.');
      const refusal = returnRefusal({ returnedOn: body.returnedOn, lentOn: current.lentOn, today: today() });
      if (refusal === 'beforeLent') throw conflict('Tarikh pulang sebelum tarikh pinjam.');
      if (refusal === 'future') throw conflict('Tarikh pulang tidak boleh pada masa hadapan.');
      await tx.companyAsset.update({ where: { id: found.assetId }, data: { condition: body.condition } });
      return tx.assetLoan.update({
        where: { id },
        data: {
          returnedOn: body.returnedOn,
          returnCondition: body.condition,
          returnNote: body.note,
          receivedBy: user.accountId,
          receivedByLabel: user.fullName.slice(0, 190),
        },
        select: LOAN_SELECT,
      });
    });
    await recordActivity({ request, action: 'staffRecord.asset.returned', category: 'staff', detail: `pinjaman #${String(id)} ${body.condition}` });
    return jsonSafe(loan);
  });
}
