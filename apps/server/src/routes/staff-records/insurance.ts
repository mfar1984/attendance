/**
 * Insurance policies covering staff (`staff.records`): insurer, policy number, kind, coverage,
 * the period, and optionally the beneficiaries or dependants named on it. The end date feeds the
 * expiry reminders (`expiry.ts`).
 *
 * A record only: nothing here deducts a premium or changes pay.
 */
import type { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../../auth/plugin.js';
import { db, jsonSafe } from '../../db.js';
import { BENEFICIARY_ROLES, INSURANCE_KINDS, cleanBeneficiaries, daysUntil, expiryState } from '../../hr/staff-records/rules.js';
import { conflict, notFound, parseBody } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { warnDays } from './expiry.js';
import { SCREENS, STAFF_REF, dateField, existingStaff, idParam, optionalDate, optionalText, today, userOf } from './shared.js';

const SCREEN = SCREENS.records;

const INSURANCE_SELECT = {
  id: true,
  staffId: true,
  insurer: true,
  policyNo: true,
  kind: true,
  coverage: true,
  startsOn: true,
  endsOn: true,
  beneficiaries: true,
  note: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Stored as a JSON array of plain objects. */
function beneficiaryJson(input: Parameters<typeof cleanBeneficiaries>[0]): Prisma.InputJsonArray {
  return cleanBeneficiaries(input).map((row) => ({ name: row.name, relationship: row.relationship, role: row.role }));
}

async function withState<T extends { endsOn: Date | null }>(rows: T[]) {
  const days = (await warnDays()).insurance;
  const now = today();
  return rows.map((row) => ({
    ...row,
    state: expiryState(row.endsOn, now, days),
    daysLeft: row.endsOn === null ? null : daysUntil(row.endsOn, now),
  }));
}

/** The person's own policies for Saya. */
export async function ownInsurances(staffId: number) {
  const rows = await db().staffInsurance.findMany({
    where: { staffId },
    select: { id: true, insurer: true, policyNo: true, kind: true, coverage: true, startsOn: true, endsOn: true, beneficiaries: true },
    orderBy: [{ startsOn: 'desc' }, { id: 'desc' }],
  });
  return withState(rows);
}

const beneficiarySchema = z.object({
  name: z.string().trim().max(120),
  relationship: z.union([z.null(), z.string().trim().max(60)]).optional().transform((value) => value ?? null),
  role: z.enum(BENEFICIARY_ROLES).default('beneficiary'),
});

const insuranceSchema = z.object({
  insurer: z.string().trim().min(1).max(120),
  policyNo: z.string().trim().min(1).max(80),
  kind: z.enum(INSURANCE_KINDS),
  coverage: optionalText(300),
  startsOn: dateField,
  endsOn: optionalDate,
  beneficiaries: z.array(beneficiarySchema).max(20).optional(),
  note: optionalText(500),
});

export async function insuranceRoutes(app: FastifyInstance): Promise<void> {
  const listQuery = z.object({
    staffId: z.coerce.number().int().positive().optional(),
    search: z.string().trim().max(120).optional(),
  });

  app.get('/api/rekod-staf/insurans', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = listQuery.parse(request.query);
    if (query.staffId !== undefined) await existingStaff(query.staffId);
    const rows = await db().staffInsurance.findMany({
      where: {
        ...(query.staffId !== undefined ? { staffId: query.staffId } : {}),
        ...(query.search
          ? {
              OR: [
                { insurer: { contains: query.search } },
                { policyNo: { contains: query.search } },
                { staff: { fullName: { contains: query.search } } },
                { staff: { employeeNo: { contains: query.search } } },
              ],
            }
          : {}),
      },
      select: { ...INSURANCE_SELECT, staff: { select: STAFF_REF } },
      orderBy: [{ endsOn: 'asc' }, { id: 'asc' }],
      take: 2000,
    });
    return jsonSafe({ items: await withState(rows) });
  });

  const checkPeriod = (startsOn: Date, endsOn: Date | null) => {
    if (endsOn !== null && endsOn.getTime() < startsOn.getTime()) throw conflict('Tarikh tamat polisi sebelum tarikh mula.');
  };

  app.post('/api/rekod-staf/insurans', { preHandler: requirePermission(SCREEN, 'create') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(insuranceSchema.extend({ staffId: z.coerce.number().int().positive() }), request.body);
    await existingStaff(body.staffId);
    checkPeriod(body.startsOn, body.endsOn);
    const row = await db().staffInsurance.create({
      data: {
        staffId: body.staffId,
        insurer: body.insurer,
        policyNo: body.policyNo,
        kind: body.kind,
        coverage: body.coverage,
        startsOn: body.startsOn,
        endsOn: body.endsOn,
        beneficiaries: beneficiaryJson(body.beneficiaries),
        note: body.note,
        createdBy: user.accountId,
      },
      select: INSURANCE_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.insurance.created', category: 'staff', detail: `#${String(row.id)} staf #${String(row.staffId)} ${row.insurer}` });
    return jsonSafe((await withState([row]))[0]);
  });

  app.patch('/api/rekod-staf/insurans/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(insuranceSchema.partial(), request.body);
    const existing = await db().staffInsurance.findUnique({ where: { id } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    const raw = (request.body ?? {}) as Record<string, unknown>;
    const has = (key: string) => Object.prototype.hasOwnProperty.call(raw, key);
    const startsOn = body.startsOn ?? existing.startsOn;
    const endsOn = has('endsOn') ? (body.endsOn ?? null) : existing.endsOn;
    checkPeriod(startsOn, endsOn);
    const row = await db().staffInsurance.update({
      where: { id },
      data: {
        ...(body.insurer !== undefined ? { insurer: body.insurer } : {}),
        ...(body.policyNo !== undefined ? { policyNo: body.policyNo } : {}),
        ...(body.kind !== undefined ? { kind: body.kind } : {}),
        ...(has('coverage') ? { coverage: body.coverage ?? null } : {}),
        startsOn,
        endsOn,
        ...(body.beneficiaries !== undefined ? { beneficiaries: beneficiaryJson(body.beneficiaries) } : {}),
        ...(has('note') ? { note: body.note ?? null } : {}),
      },
      select: INSURANCE_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.insurance.updated', category: 'staff', detail: `#${String(id)} staf #${String(row.staffId)}` });
    return jsonSafe((await withState([row]))[0]);
  });

  app.delete('/api/rekod-staf/insurans/:id', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const id = idParam(request.params);
    const existing = await db().staffInsurance.findUnique({ where: { id } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    await db().staffInsurance.delete({ where: { id } });
    await recordActivity({ request, action: 'staffRecord.insurance.deleted', category: 'staff', level: 'warn', detail: `#${String(id)} staf #${String(existing.staffId)} ${existing.insurer}` });
    return { ok: true };
  });
}
