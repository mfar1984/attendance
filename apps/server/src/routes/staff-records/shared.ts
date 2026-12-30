/**
 * Pieces every staff-records route file uses.
 */
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { db } from '../../db.js';
import { loadEnv } from '../../env.js';
import { notFound, unauthorized } from '../../http.js';
import { asDateOnly, zonedDateOnly } from '../../time.js';

export const SCREENS = {
  documents: 'staff.documents',
  records: 'staff.records',
  assets: 'staff.assets',
  announcements: 'staff.announcements',
} as const;

export const ALL_SCREENS = Object.values(SCREENS);

export function today(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

export function idParam(params: unknown, name = 'id', message = 'Rekod tidak dijumpai'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound(message);
  return (parsed.data as Record<string, number>)[name]!;
}

export function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

export const STAFF_REF = {
  id: true,
  employeeNo: true,
  fullName: true,
  active: true,
  department: { select: { name: true } },
} as const;

export const dateField = z.coerce.date().transform(asDateOnly);
export const optionalDate = z.union([z.null(), z.literal(''), dateField]).optional().transform((value) => (value instanceof Date ? value : null));
export const optionalText = (max: number) =>
  z.union([z.null(), z.string().trim().max(max)]).optional().transform((value) => (value ? value : null));

/** The staff member a record is written against; "not found" for an id that does not exist. */
export async function existingStaff(staffId: number) {
  const staff = await db().staff.findUnique({ where: { id: staffId }, select: { id: true, fullName: true, active: true } });
  if (!staff) throw notFound('Staf tidak dijumpai');
  return staff;
}

/** Staff search for the pickers on these screens, by name or staff number. */
export async function searchStaff(q: string, activeOnly: boolean) {
  return db().staff.findMany({
    where: {
      ...(activeOnly ? { active: true } : {}),
      ...(q ? { OR: [{ fullName: { contains: q } }, { employeeNo: { contains: q } }] } : {}),
    },
    select: STAFF_REF,
    orderBy: [{ active: 'desc' }, { fullName: 'asc' }],
    take: 20,
  });
}
