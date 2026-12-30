/**
 * Rank and salary history (`staff.records`; the salary columns under `staff.directory` › `salary`).
 *
 * A dated list of what a person was paid and what they were called: an entry is written
 * automatically when the staff form changes the basic salary (`recordSalaryHistory`, called from
 * `staff/routes.ts`), and by hand for anything before that or for a promotion, transfer or regrade.
 *
 * ## What this never does
 *
 * It never changes the staff record, a payslip or a payroll period. Payroll reads
 * `staff.basicSalary`, as it always has; nothing in payroll reads this table. A manual entry with a
 * salary is history — typing next year's increment here does not pay it.
 *
 * ## Who sees the money
 *
 * Without `staff.directory` › `salary`, the salary fields are removed from every answer, and an
 * entry that carries a salary cannot be written, changed or removed. Position and grade stay
 * visible to anybody with `staff.records` › `view`. The person sees their own history in Saya.
 */
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../../auth/plugin.js';
import { can, type AuthenticatedUser } from '../../auth/service.js';
import { db, jsonSafe } from '../../db.js';
import { CAREER_KINDS, autoSalaryEntry, currentRank, salaryChange } from '../../hr/staff-records/rules.js';
import { conflict, forbidden, notFound, parseBody } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { SCREENS, dateField, existingStaff, idParam, optionalText, today, userOf } from './shared.js';

const SCREEN = SCREENS.records;

const ENTRY_SELECT = {
  id: true,
  staffId: true,
  effectiveOn: true,
  kind: true,
  position: true,
  grade: true,
  basicSalary: true,
  previousSalary: true,
  source: true,
  note: true,
  createdByLabel: true,
  createdAt: true,
} as const;

type EntryRow = {
  id: number;
  staffId: number;
  effectiveOn: Date;
  kind: string;
  position: string | null;
  grade: string | null;
  basicSalary: { toString(): string } | null;
  previousSalary: { toString(): string } | null;
  source: string;
  note: string | null;
  createdByLabel: string;
  createdAt: Date;
};

const money = (value: { toString(): string } | null): number | null => (value === null ? null : Number(value.toString()));

/** An entry as the reader may see it: the money only with the salary grant. */
export function entryOut(row: EntryRow, withSalary: boolean) {
  const basicSalary = money(row.basicSalary);
  const previousSalary = money(row.previousSalary);
  const base = {
    id: row.id,
    staffId: row.staffId,
    effectiveOn: row.effectiveOn,
    kind: row.kind,
    position: row.position,
    grade: row.grade,
    source: row.source,
    note: row.note,
    createdByLabel: row.createdByLabel,
    createdAt: row.createdAt,
    hasSalary: basicSalary !== null,
  };
  if (!withSalary) return base;
  return { ...base, basicSalary, previousSalary, change: salaryChange(previousSalary, basicSalary) };
}

export function maySeeSalary(user: AuthenticatedUser): boolean {
  return can(user, 'staff.directory', 'salary');
}

/**
 * Called by the staff form after it saved a new basic salary. Writes one `auto` entry, or nothing
 * when the figure did not move.
 *
 * Never throws: the salary is already saved by the time this runs, and a missing history line is
 * a smaller harm than telling the person the save failed when it did not. A failure is logged.
 */
export async function recordSalaryHistory(input: {
  staffId: number;
  before: number | null;
  after: number | null;
  user: AuthenticatedUser;
  effectiveOn?: Date | null;
  log?: FastifyBaseLogger;
}): Promise<void> {
  const entry = autoSalaryEntry(input.before, input.after);
  if (entry === null) return;
  try {
    await db().staffCareerEntry.create({
      data: {
        staffId: input.staffId,
        effectiveOn: input.effectiveOn ?? today(),
        kind: entry.kind,
        basicSalary: entry.basicSalary,
        previousSalary: entry.previousSalary,
        source: 'auto',
        note: 'Borang staf',
        createdBy: input.user.accountId,
        createdByLabel: input.user.fullName.slice(0, 190),
      },
    });
  } catch (error) {
    input.log?.error({ err: error, staffId: input.staffId }, 'sejarah gaji tidak dapat direkodkan');
  }
}

/** The person's own history for Saya, salary included: it is their own pay. */
export async function ownCareer(staffId: number) {
  const rows = await db().staffCareerEntry.findMany({
    where: { staffId },
    select: ENTRY_SELECT,
    orderBy: [{ effectiveOn: 'desc' }, { id: 'desc' }],
  });
  return rows.map((row) => {
    const { createdByLabel: _by, ...rest } = entryOut(row, true);
    return rest;
  });
}

const entrySchema = z.object({
  effectiveOn: dateField,
  kind: z.enum(CAREER_KINDS),
  position: optionalText(120),
  grade: optionalText(40),
  basicSalary: z.union([z.null(), z.coerce.number().positive().max(1_000_000)]).optional().transform((value) => value ?? null),
  previousSalary: z.union([z.null(), z.coerce.number().positive().max(1_000_000)]).optional().transform((value) => value ?? null),
  note: optionalText(500),
});

export async function careerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/rekod-staf/kerjaya', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const query = z.object({ staffId: z.coerce.number().int().positive() }).safeParse(request.query);
    if (!query.success) throw notFound('Staf tidak dijumpai');
    await existingStaff(query.data.staffId);
    const rows = await db().staffCareerEntry.findMany({
      where: { staffId: query.data.staffId },
      select: ENTRY_SELECT,
      orderBy: [{ effectiveOn: 'desc' }, { id: 'desc' }],
    });
    const withSalary = maySeeSalary(user);
    return jsonSafe({
      items: rows.map((row) => entryOut(row, withSalary)),
      current: currentRank(rows, today()),
      salary: withSalary,
    });
  });

  const assertSalaryGrant = (user: AuthenticatedUser) => {
    if (!maySeeSalary(user)) throw forbidden('Gaji hanya boleh direkod oleh peranan dengan kebenaran "Gaji Bulanan" pada Senarai Staf.');
  };

  app.post('/api/rekod-staf/kerjaya', { preHandler: requirePermission(SCREEN, 'create') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(entrySchema.extend({ staffId: z.coerce.number().int().positive() }), request.body);
    await existingStaff(body.staffId);
    if (body.basicSalary !== null || body.previousSalary !== null) assertSalaryGrant(user);
    if (body.position === null && body.grade === null && body.basicSalary === null) {
      throw conflict('Nyatakan jawatan, gred atau gaji.');
    }
    if (body.effectiveOn.getTime() > today().getTime() + 366 * 86_400_000) throw conflict('Tarikh berkuat kuasa terlalu jauh ke hadapan.');
    const row = await db().staffCareerEntry.create({
      data: {
        staffId: body.staffId,
        effectiveOn: body.effectiveOn,
        kind: body.kind,
        position: body.position,
        grade: body.grade,
        basicSalary: body.basicSalary,
        previousSalary: body.previousSalary,
        source: 'manual',
        note: body.note,
        createdBy: user.accountId,
        createdByLabel: user.fullName.slice(0, 190),
      },
      select: ENTRY_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.career.created', category: 'staff', detail: `#${String(row.id)} staf #${String(row.staffId)} ${row.kind}` });
    return jsonSafe(entryOut(row, maySeeSalary(user)));
  });

  app.patch('/api/rekod-staf/kerjaya/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const body = parseBody(entrySchema.partial(), request.body);
    const existing = await db().staffCareerEntry.findUnique({ where: { id } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    const raw = (request.body ?? {}) as Record<string, unknown>;
    const has = (key: string) => Object.prototype.hasOwnProperty.call(raw, key);
    const touchesSalary = has('basicSalary') || has('previousSalary');
    if (existing.basicSalary !== null || existing.previousSalary !== null || touchesSalary) assertSalaryGrant(user);
    if (existing.source === 'auto' && (touchesSalary || has('effectiveOn'))) {
      throw conflict('Gaji dan tarikh rekod automatik mengikut borang staf dan tidak boleh diubah di sini.');
    }
    const position = has('position') ? (body.position ?? null) : existing.position;
    const grade = has('grade') ? (body.grade ?? null) : existing.grade;
    const basicSalary = has('basicSalary') ? (body.basicSalary ?? null) : existing.basicSalary;
    if (position === null && grade === null && basicSalary === null) throw conflict('Nyatakan jawatan, gred atau gaji.');
    const row = await db().staffCareerEntry.update({
      where: { id },
      data: {
        ...(body.effectiveOn !== undefined && has('effectiveOn') ? { effectiveOn: body.effectiveOn } : {}),
        ...(body.kind !== undefined ? { kind: body.kind } : {}),
        position,
        grade,
        ...(has('basicSalary') ? { basicSalary: body.basicSalary ?? null } : {}),
        ...(has('previousSalary') ? { previousSalary: body.previousSalary ?? null } : {}),
        ...(has('note') ? { note: body.note ?? null } : {}),
      },
      select: ENTRY_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.career.updated', category: 'staff', detail: `#${String(id)} staf #${String(row.staffId)}` });
    return jsonSafe(entryOut(row, maySeeSalary(user)));
  });

  app.delete('/api/rekod-staf/kerjaya/:id', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const existing = await db().staffCareerEntry.findUnique({ where: { id } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    if (existing.basicSalary !== null || existing.previousSalary !== null) assertSalaryGrant(user);
    if (existing.source === 'auto') throw conflict('Rekod automatik daripada borang staf tidak boleh dibuang.');
    await db().staffCareerEntry.delete({ where: { id } });
    await recordActivity({ request, action: 'staffRecord.career.deleted', category: 'staff', level: 'warn', detail: `#${String(id)} staf #${String(existing.staffId)}` });
    return { ok: true };
  });
}
