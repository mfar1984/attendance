/**
 * Expiry dates (`staff.records`): passports, work permits and visas, probation, and the combined
 * reminder list that also reads insurance end dates and training certificates.
 *
 *  - Passport and permit numbers are stored encrypted. Lists show the last four characters; the
 *    whole number is a separate request, logged in the activity log each time.
 *  - How many days before a date the reminder starts is a setting per kind (`staffRecords` module
 *    settings). Certificates keep the training module's own setting and are only read here, and
 *    only for a role that may see certificates.
 *  - The bell gets counts, never names. Nothing is mailed, texted or pushed.
 *
 * Nothing here changes pay, leave or attendance. Confirming a probation records a date; it does
 * not change an entitlement.
 */
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../../auth/plugin.js';
import { can, type AuthenticatedUser } from '../../auth/service.js';
import { decryptSecret, encryptSecret } from '../../crypto.js';
import { db, jsonSafe } from '../../db.js';
import {
  DEFAULT_WARN_DAYS,
  EXPIRY_KINDS,
  PERMIT_KINDS,
  PROBATION_STATUSES,
  daysUntil,
  expiryState,
  originalEndDate,
  parseWarnDay,
  permitExpiryKind,
  probationOpen,
  probationRefusal,
  sortExpiries,
  type ExpiryKind,
  type ExpiryState,
} from '../../hr/staff-records/rules.js';
import { conflict, forbidden, notFound, parseBody } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { addDateOnlyDays } from '../../time.js';
import { certificateWarnDays } from '../training.js';
import { SCREENS, STAFF_REF, dateField, existingStaff, idParam, optionalDate, optionalText, today, userOf } from './shared.js';

const SCREEN = SCREENS.records;
const MODULE = 'staffRecords';

// ---------------------------------------------------------------- settings

export async function warnDays(): Promise<Record<ExpiryKind, number>> {
  const rows = await db().hrModuleSetting.findMany({ where: { module: MODULE, key: { startsWith: 'warnDays.' } } });
  const result = { ...DEFAULT_WARN_DAYS };
  for (const kind of EXPIRY_KINDS) {
    result[kind] = parseWarnDay(rows.find((row) => row.key === `warnDays.${kind}`)?.value, DEFAULT_WARN_DAYS[kind]);
  }
  return result;
}

// ---------------------------------------------------------------- numbers

export function maskNumber(encrypted: string | null): string | null {
  if (encrypted === null) return null;
  try {
    const plain = decryptSecret(encrypted);
    return plain.length <= 4 ? '•'.repeat(plain.length) : `•••• ${plain.slice(-4)}`;
  } catch {
    return '••••';
  }
}

// ---------------------------------------------------------------- the combined list

export interface ExpiryRow {
  kind: ExpiryKind | 'certificate';
  sourceId: number;
  staffId: number;
  label: string;
  expiresOn: Date | null;
  state: ExpiryState;
  daysLeft: number | null;
  staff: { id: number; employeeNo: string; fullName: string; active: boolean; department: { name: string } | null };
}

/**
 * Every dated record, with its state today.
 *
 * Without `staffId`, active staff only: a reminder about somebody who has left is noise. With it,
 * that person whatever their status. Certificates only when `withCertificates` is set.
 */
export async function expiryRows(options: { staffId?: number; withCertificates: boolean; onlyDue?: boolean }): Promise<ExpiryRow[]> {
  const now = today();
  const days = await warnDays();
  const certificateDays = options.withCertificates ? await certificateWarnDays() : 0;
  const staffWhere = options.staffId !== undefined ? { staffId: options.staffId } : { staff: { active: true } };
  // For the bell and the "due" chip: only what is inside the longest window, or already past.
  const horizon = addDateOnlyDays(now, Math.max(...Object.values(days), certificateDays));
  const dueOnly = options.onlyDue === true;

  const [permits, probations, insurances, certificates] = await Promise.all([
    db().staffPermit.findMany({
      where: { ...staffWhere, expiresOn: dueOnly ? { lte: horizon } : { not: null } },
      select: { id: true, staffId: true, kind: true, issuer: true, expiresOn: true, staff: { select: STAFF_REF } },
    }),
    db().staffProbation.findMany({
      where: { ...staffWhere, status: { in: ['onProbation', 'extended'] }, ...(dueOnly ? { endsOn: { lte: horizon } } : {}) },
      select: { id: true, staffId: true, status: true, endsOn: true, staff: { select: STAFF_REF } },
    }),
    db().staffInsurance.findMany({
      where: { ...staffWhere, endsOn: dueOnly ? { lte: horizon } : { not: null } },
      select: { id: true, staffId: true, insurer: true, policyNo: true, endsOn: true, staff: { select: STAFF_REF } },
    }),
    options.withCertificates
      ? db().staffCertificate.findMany({
          where: { ...staffWhere, expiresOn: dueOnly ? { lte: horizon } : { not: null } },
          select: { id: true, staffId: true, title: true, expiresOn: true, staff: { select: STAFF_REF } },
        })
      : Promise.resolve([]),
  ]);

  const rows: ExpiryRow[] = [];
  const push = (kind: ExpiryRow['kind'], window: number, row: { id: number; staffId: number; staff: ExpiryRow['staff'] }, label: string, expiresOn: Date | null) => {
    rows.push({
      kind,
      sourceId: row.id,
      staffId: row.staffId,
      label,
      expiresOn,
      state: expiryState(expiresOn, now, window),
      daysLeft: expiresOn === null ? null : daysUntil(expiresOn, now),
      staff: row.staff,
    });
  };
  for (const row of permits) {
    const kind = permitExpiryKind(row.kind);
    push(kind, days[kind], row, row.issuer ?? '', row.expiresOn);
  }
  for (const row of probations) {
    if (probationOpen(row.status)) push('probation', days.probation, row, row.status, row.endsOn);
  }
  for (const row of insurances) push('insurance', days.insurance, row, `${row.insurer} · ${row.policyNo}`, row.endsOn);
  for (const row of certificates) push('certificate', certificateDays, row, row.title, row.expiresOn);
  return sortExpiries(rows);
}

/** For the bell: how many are past and how many are inside their window. Counts only. */
export async function expiryCounts(options: { staffId?: number; withCertificates: boolean; includeProbation: boolean }): Promise<{ expired: number; expiring: number }> {
  const rows = await expiryRows({ staffId: options.staffId, withCertificates: options.withCertificates, onlyDue: true });
  const counted = rows.filter((row) => options.includeProbation || row.kind !== 'probation');
  return {
    expired: counted.filter((row) => row.state === 'expired').length,
    expiring: counted.filter((row) => row.state === 'expiring').length,
  };
}

export function mayReadCertificates(user: AuthenticatedUser): boolean {
  return can(user, 'hr.certificates', 'view');
}

// ---------------------------------------------------------------- routes

const PERMIT_SELECT = {
  id: true,
  staffId: true,
  kind: true,
  numberEncrypted: true,
  issuer: true,
  issuedOn: true,
  expiresOn: true,
  documentId: true,
  note: true,
  createdAt: true,
  updatedAt: true,
} as const;

function permitOut<T extends { numberEncrypted: string | null; expiresOn: Date | null; kind: string }>(row: T, days: Record<ExpiryKind, number>) {
  const { numberEncrypted, ...rest } = row;
  const now = today();
  const kind = permitExpiryKind(row.kind);
  return {
    ...rest,
    numberMasked: maskNumber(numberEncrypted),
    state: expiryState(row.expiresOn, now, days[kind]),
    daysLeft: row.expiresOn === null ? null : daysUntil(row.expiresOn, now),
  };
}

/** A document named on a permit must be on the same person's record. */
async function assertOwnDocument(documentId: number | null, staffId: number): Promise<void> {
  if (documentId === null) return;
  const document = await db().staffDocument.findFirst({ where: { id: documentId, staffId }, select: { id: true } });
  if (!document) throw conflict('Dokumen itu bukan milik staf ini.');
}

export async function expiryRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------- settings

  app.get('/api/rekod-staf/tarikh-tamat/tetapan', { preHandler: requirePermission(SCREEN, 'view') }, async () => ({
    warnDays: await warnDays(),
    certificateWarnDays: await certificateWarnDays(),
  }));

  const settingsSchema = z.object({
    warnDays: z.object(Object.fromEntries(EXPIRY_KINDS.map((kind) => [kind, z.coerce.number().int().min(1).max(730)])) as Record<ExpiryKind, z.ZodNumber>),
  });

  app.put('/api/rekod-staf/tarikh-tamat/tetapan', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(settingsSchema, request.body);
    for (const kind of EXPIRY_KINDS) {
      const value = String(body.warnDays[kind]);
      await db().hrModuleSetting.upsert({
        where: { module_key: { module: MODULE, key: `warnDays.${kind}` } },
        create: { module: MODULE, key: `warnDays.${kind}`, value, updatedBy: user.accountId },
        update: { value, updatedBy: user.accountId },
      });
    }
    await recordActivity({
      request,
      action: 'staffRecord.settings.updated',
      category: 'staff',
      detail: EXPIRY_KINDS.map((kind) => `${kind} ${String(body.warnDays[kind])}`).join(', '),
    });
    return { warnDays: await warnDays() };
  });

  // -------------------------------------------------------------- the combined list

  const listQuery = z.object({
    staffId: z.coerce.number().int().positive().optional(),
    state: z.enum(['due', 'expired', 'expiring', 'valid', 'all']).default('due'),
    kind: z.enum([...EXPIRY_KINDS, 'certificate']).optional(),
  });

  app.get('/api/rekod-staf/tarikh-tamat', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const query = listQuery.parse(request.query);
    const rows = await expiryRows({ staffId: query.staffId, withCertificates: mayReadCertificates(user) });
    const counts = { expired: 0, expiring: 0, valid: 0 } as Record<string, number>;
    const kinds: Record<string, number> = {};
    for (const row of rows) {
      if (row.state in counts) counts[row.state]! += 1;
      if (row.state === 'expired' || row.state === 'expiring') kinds[row.kind] = (kinds[row.kind] ?? 0) + 1;
    }
    const items = rows.filter(
      (row) =>
        (query.kind === undefined || row.kind === query.kind) &&
        (query.state === 'all' ||
          (query.state === 'due' ? row.state === 'expired' || row.state === 'expiring' : row.state === query.state)),
    );
    return jsonSafe({ items: items.slice(0, 1000), counts, kinds, warnDays: await warnDays(), certificates: mayReadCertificates(user) });
  });

  // -------------------------------------------------------------- passports, permits, visas

  app.get('/api/rekod-staf/permit', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const query = z.object({ staffId: z.coerce.number().int().positive() }).safeParse(request.query);
    if (!query.success) throw notFound('Staf tidak dijumpai');
    await existingStaff(query.data.staffId);
    const days = await warnDays();
    const rows = await db().staffPermit.findMany({
      where: { staffId: query.data.staffId },
      select: { ...PERMIT_SELECT, document: { select: { id: true, title: true } } },
      orderBy: [{ expiresOn: 'asc' }, { id: 'asc' }],
    });
    return jsonSafe({ items: rows.map((row) => permitOut(row, days)) });
  });

  const permitSchema = z.object({
    kind: z.enum(PERMIT_KINDS),
    number: optionalText(60),
    issuer: optionalText(120),
    issuedOn: optionalDate,
    expiresOn: optionalDate,
    documentId: z.union([z.null(), z.coerce.number().int().positive()]).optional().transform((value) => value ?? null),
    note: optionalText(500),
  });

  const checkDates = (issuedOn: Date | null, expiresOn: Date | null) => {
    if (issuedOn !== null && expiresOn !== null && expiresOn.getTime() < issuedOn.getTime()) {
      throw conflict('Tarikh tamat sebelum tarikh dikeluarkan.');
    }
  };

  app.post('/api/rekod-staf/permit', { preHandler: requirePermission(SCREEN, 'create') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(permitSchema.extend({ staffId: z.coerce.number().int().positive() }), request.body);
    await existingStaff(body.staffId);
    checkDates(body.issuedOn, body.expiresOn);
    await assertOwnDocument(body.documentId, body.staffId);
    const row = await db().staffPermit.create({
      data: {
        staffId: body.staffId,
        kind: body.kind,
        numberEncrypted: body.number === null ? null : encryptSecret(body.number),
        issuer: body.issuer,
        issuedOn: body.issuedOn,
        expiresOn: body.expiresOn,
        documentId: body.documentId,
        note: body.note,
        createdBy: user.accountId,
      },
      select: PERMIT_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.permit.created', category: 'staff', detail: `#${String(row.id)} ${row.kind} staf #${String(row.staffId)}` });
    return jsonSafe(permitOut(row, await warnDays()));
  });

  app.patch('/api/rekod-staf/permit/:id', { preHandler: requirePermission(SCREEN, 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(permitSchema.partial(), request.body);
    const existing = await db().staffPermit.findUnique({ where: { id } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    const raw = (request.body ?? {}) as Record<string, unknown>;
    const has = (key: string) => Object.prototype.hasOwnProperty.call(raw, key);
    const issuedOn = has('issuedOn') ? (body.issuedOn ?? null) : existing.issuedOn;
    const expiresOn = has('expiresOn') ? (body.expiresOn ?? null) : existing.expiresOn;
    checkDates(issuedOn, expiresOn);
    if (has('documentId')) await assertOwnDocument(body.documentId ?? null, existing.staffId);
    const row = await db().staffPermit.update({
      where: { id },
      data: {
        ...(body.kind !== undefined ? { kind: body.kind } : {}),
        // An omitted number keeps the stored one; an empty one clears it.
        ...(has('number') ? { numberEncrypted: body.number ? encryptSecret(body.number) : null } : {}),
        ...(has('issuer') ? { issuer: body.issuer ?? null } : {}),
        issuedOn,
        expiresOn,
        ...(has('documentId') ? { documentId: body.documentId ?? null } : {}),
        ...(has('note') ? { note: body.note ?? null } : {}),
      },
      select: PERMIT_SELECT,
    });
    await recordActivity({ request, action: 'staffRecord.permit.updated', category: 'staff', detail: `#${String(id)} ${row.kind} staf #${String(row.staffId)}` });
    return jsonSafe(permitOut(row, await warnDays()));
  });

  app.delete('/api/rekod-staf/permit/:id', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const id = idParam(request.params);
    const existing = await db().staffPermit.findUnique({ where: { id } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    await db().staffPermit.delete({ where: { id } });
    await recordActivity({ request, action: 'staffRecord.permit.deleted', category: 'staff', level: 'warn', detail: `#${String(id)} ${existing.kind} staf #${String(existing.staffId)}` });
    return { ok: true };
  });

  /** The whole number, on purpose and on the record: every read is a line in the activity log. */
  app.get('/api/rekod-staf/permit/:id/nombor', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const id = idParam(request.params);
    const row = await db().staffPermit.findUnique({ where: { id }, select: { id: true, staffId: true, kind: true, numberEncrypted: true } });
    if (!row) throw notFound('Rekod tidak dijumpai');
    await recordActivity({ request, action: 'staffRecord.permit.numberViewed', category: 'staff', detail: `#${String(id)} ${row.kind} staf #${String(row.staffId)}` });
    return { number: row.numberEncrypted === null ? null : decryptSecret(row.numberEncrypted) };
  });

  // -------------------------------------------------------------- probation

  const PROBATION_SELECT = {
    id: true,
    staffId: true,
    startsOn: true,
    endsOn: true,
    originalEndsOn: true,
    status: true,
    confirmedOn: true,
    note: true,
    updatedAt: true,
  } as const;

  const probationOut = async <T extends { status: string; endsOn: Date }>(row: T | null) => {
    if (row === null) return null;
    const days = await warnDays();
    const now = today();
    const open = probationOpen(row.status);
    return { ...row, state: open ? expiryState(row.endsOn, now, days.probation) : ('noExpiry' as const), daysLeft: open ? daysUntil(row.endsOn, now) : null };
  };

  app.get('/api/rekod-staf/percubaan/:staffId', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const staffId = idParam(request.params, 'staffId', 'Staf tidak dijumpai');
    await existingStaff(staffId);
    const row = await db().staffProbation.findUnique({ where: { staffId }, select: PROBATION_SELECT });
    return jsonSafe({ probation: await probationOut(row) });
  });

  const probationSchema = z.object({
    startsOn: optionalDate,
    endsOn: dateField,
    status: z.enum(PROBATION_STATUSES),
    confirmedOn: optionalDate,
    note: optionalText(500),
  });

  app.put('/api/rekod-staf/percubaan/:staffId', { preHandler: requirePermission(SCREEN, 'view') }, async (request) => {
    const user = userOf(request);
    const staffId = idParam(request.params, 'staffId', 'Staf tidak dijumpai');
    const body = parseBody(probationSchema, request.body);
    await existingStaff(staffId);
    const before = await db().staffProbation.findUnique({ where: { staffId } });
    // Writing the first one is "create"; changing it afterwards is "edit".
    if (!can(user, SCREEN, before === null ? 'create' : 'edit')) {
      throw forbidden(`Peranan anda tiada kebenaran "${before === null ? 'create' : 'edit'}" untuk ${SCREEN}`);
    }
    const confirmedOn = body.status === 'confirmed' ? body.confirmedOn : null;
    const refusal = probationRefusal({ startsOn: body.startsOn, endsOn: body.endsOn, status: body.status, confirmedOn });
    if (refusal === 'endBeforeStart') throw conflict('Tarikh tamat percubaan sebelum tarikh mula.');
    if (refusal === 'confirmedOnRequired') throw conflict('Nyatakan tarikh pengesahan jawatan.');
    if (refusal === 'confirmedOnBeforeStart') throw conflict('Tarikh pengesahan sebelum tarikh mula percubaan.');
    const originalEndsOn = originalEndDate(before, { endsOn: body.endsOn, status: body.status });
    const data = {
      startsOn: body.startsOn,
      endsOn: body.endsOn,
      originalEndsOn,
      status: body.status,
      confirmedOn,
      note: body.note,
      updatedBy: user.accountId,
    };
    const row = await db().staffProbation.upsert({ where: { staffId }, create: { staffId, ...data }, update: data, select: PROBATION_SELECT });
    await recordActivity({ request, action: 'staffRecord.probation.saved', category: 'staff', detail: `staf #${String(staffId)} ${body.status}` });
    return jsonSafe({ probation: await probationOut(row) });
  });

  app.delete('/api/rekod-staf/percubaan/:staffId', { preHandler: requirePermission(SCREEN, 'delete') }, async (request) => {
    const staffId = idParam(request.params, 'staffId', 'Staf tidak dijumpai');
    const existing = await db().staffProbation.findUnique({ where: { staffId } });
    if (!existing) throw notFound('Rekod tidak dijumpai');
    await db().staffProbation.delete({ where: { staffId } });
    await recordActivity({ request, action: 'staffRecord.probation.deleted', category: 'staff', level: 'warn', detail: `staf #${String(staffId)}` });
    return { ok: true };
  });
}

/** The person's own dated records, for Saya. Numbers masked; no other person's row can match. */
export async function ownExpiries(staffId: number) {
  const days = await warnDays();
  const rows = await expiryRows({ staffId, withCertificates: true });
  const permits = await db().staffPermit.findMany({
    where: { staffId },
    select: { id: true, kind: true, numberEncrypted: true, issuer: true, issuedOn: true, expiresOn: true },
    orderBy: [{ expiresOn: 'asc' }, { id: 'asc' }],
  });
  const probation = await db().staffProbation.findUnique({
    where: { staffId },
    select: { startsOn: true, endsOn: true, status: true, confirmedOn: true },
  });
  return {
    warnDays: days,
    items: rows.map(({ staff: _staff, staffId: _id, ...row }) => row),
    permits: permits.map((row) => permitOut(row, days)),
    probation,
  };
}
