/**
 * Statutory payroll, the tax side: module settings, TP1/TP3 per staff per year, and each person's
 * own TP1/TP3 in Saya. PCB suggestions are in `statutory-pcb.ts`, the yearly summary in
 * `statutory-yearly.ts`, the payment files in `statutory-files.ts` and `statutory-perkeso.ts`.
 *
 * Screens: `hr.statutory` for TP1/TP3; `hr.payrollSettings` (edit) to change the settings, because
 * turning PCB on is a pay decision and the statutory rates already live behind that grant. TP1 and
 * TP3 change no payslip by themselves: they are inputs a PCB suggestion is computed from.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAnyPermission, requireAuth, requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { pcbEngineFor } from '../hr/statutory/pcb.js';
import {
  STATUTORY_MODULE,
  STATUTORY_SETTING_KEYS,
  checkStatutorySettings,
  parseStatutorySettings,
  pcbIsOn,
  type StatutorySettings,
} from '../hr/statutory/settings.js';
import { NEEDED, OBTAINED } from '../hr/statutory/sources.js';
import {
  RELIEF_KINDS,
  RESIDENCIES,
  checkRelief,
  checkTaxYear,
  validYear,
  type TaxYearInput,
} from '../hr/statutory/tax-declarations.js';
import { badRequest, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { dateOnlyFromKey, dateOnlyKey, zonedDateOnly } from '../time.js';

export function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

/**
 * Nobody enters or changes their own TP1/TP3: those figures lower their own tax once PCB is
 * calculated. Same rule as deciding one's own request (independent review F10).
 */
function refuseOwnTaxRecord(staffId: number, user: { staffId: number }): void {
  if (staffId === user.staffId) {
    throw forbidden('Anda tidak boleh mengubah rekod TP1/TP3 anda sendiri. Pegawai lain perlu mengemas kininya.');
  }
}

export function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

export const num = (value: unknown): number => Number(value ?? 0);

export async function statutorySettings(): Promise<StatutorySettings> {
  const rows = await db().hrModuleSetting.findMany({ where: { module: STATUTORY_MODULE } });
  return parseStatutorySettings(rows);
}

/** `organisation.name` from the general settings, as the offer letter reads it. */
export async function organisationName(): Promise<string> {
  const row = await db().setting.findUnique({ where: { key: 'organisation.name' } });
  return typeof row?.value === 'string' ? row.value : '';
}

export function yearOf(params: unknown): number {
  const parsed = z.object({ year: z.coerce.number().int() }).safeParse(params);
  if (!parsed.success || !validYear(parsed.data.year)) throw notFound('Tahun tidak sah');
  return parsed.data.year;
}

const amountField = z.coerce.number().min(0).max(10_000_000).default(0);
const optionalBool = z.union([z.boolean(), z.null()]).default(null);
const optionalCount = z.union([z.coerce.number().int(), z.null()]).default(null);
const optionalText = (max: number) =>
  z
    .union([z.null(), z.string().trim().max(max)])
    .default(null)
    .transform((value) => (value ? value : null));
const optionalDate = z
  .union([z.null(), z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)])
  .default(null)
  .transform((value) => (value ? value : null));

const taxYearSchema = z.object({
  residency: z.union([z.enum(RESIDENCIES), z.null()]).default(null),
  disabledSelf: optionalBool,
  spouseDisabled: optionalBool,
  childrenUnder18: optionalCount,
  childrenStudying: optionalCount,
  childrenDisabled: optionalCount,
  prevEmployerName: optionalText(190),
  prevEmployerTaxNo: optionalText(32),
  prevFrom: optionalDate,
  prevTo: optionalDate,
  prevGross: amountField,
  prevEpf: amountField,
  prevPcb: amountField,
  prevZakat: amountField,
  prevOtherDeductions: amountField,
  note: optionalText(500),
});

const reliefSchema = z.object({
  month: z.coerce.number().int(),
  kind: z.enum(RELIEF_KINDS),
  category: z.string().trim().max(120),
  amount: z.coerce.number(),
  note: optionalText(500),
});

function faultsOrThrow(faults: Record<string, string>): void {
  const keys = Object.keys(faults);
  if (keys.length > 0) {
    throw badRequest(`Medan tidak sah: ${keys.join(', ')}`, Object.values(faults)[0]);
  }
}

function taxYearView(row: Awaited<ReturnType<ReturnType<typeof db>['statutoryTaxYear']['findUnique']>>) {
  if (row === null) return null;
  return {
    id: row.id,
    residency: row.residency,
    disabledSelf: row.disabledSelf,
    spouseDisabled: row.spouseDisabled,
    childrenUnder18: row.childrenUnder18,
    childrenStudying: row.childrenStudying,
    childrenDisabled: row.childrenDisabled,
    prevEmployerName: row.prevEmployerName,
    prevEmployerTaxNo: row.prevEmployerTaxNo,
    prevFrom: row.prevFrom === null ? null : dateOnlyKey(row.prevFrom),
    prevTo: row.prevTo === null ? null : dateOnlyKey(row.prevTo),
    prevGross: num(row.prevGross),
    prevEpf: num(row.prevEpf),
    prevPcb: num(row.prevPcb),
    prevZakat: num(row.prevZakat),
    prevOtherDeductions: num(row.prevOtherDeductions),
    note: row.note,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function reliefsOf(staffId: number, year: number) {
  const rows = await db().statutoryTaxRelief.findMany({
    where: { staffId, year },
    orderBy: [{ month: 'asc' }, { id: 'asc' }],
  });
  return rows.map((row) => ({
    id: row.id,
    month: row.month,
    kind: row.kind,
    category: row.category,
    amount: num(row.amount),
    note: row.note,
  }));
}

export async function statutoryRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- settings

  app.get(
    '/api/statutory/settings',
    { preHandler: requireAnyPermission(['hr.statutory', 'hr.statutoryFiles'], 'view') },
    async (request) => {
      const user = userOf(request);
      const settings = await statutorySettings();
      const year = zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE).getUTCFullYear();
      return jsonSafe({
        settings,
        mayEdit: can(user, 'hr.payrollSettings', 'edit'),
        pcb: {
          enabled: pcbIsOn(settings),
          engineThisYear: pcbEngineFor(year)?.title ?? null,
          engineNextYear: pcbEngineFor(year + 1)?.title ?? null,
        },
        sources: { obtained: OBTAINED, needed: NEEDED },
      });
    },
  );

  app.put(
    '/api/statutory/settings',
    { preHandler: requirePermission('hr.payrollSettings', 'edit') },
    async (request) => {
      const user = userOf(request);
      const shape = Object.fromEntries(
        STATUTORY_SETTING_KEYS.map((key) => [key, z.string().trim().max(60).optional()]),
      ) as Record<(typeof STATUTORY_SETTING_KEYS)[number], z.ZodOptional<z.ZodString>>;
      const body = parseBody(z.object(shape).strict(), request.body);
      const faults = checkStatutorySettings(body);
      faultsOrThrow(faults as Record<string, string>);

      const before = await statutorySettings();
      const changed: string[] = [];
      for (const key of STATUTORY_SETTING_KEYS) {
        const value = body[key];
        if (value === undefined || value === before[key]) continue;
        await db().hrModuleSetting.upsert({
          where: { module_key: { module: STATUTORY_MODULE, key } },
          create: { module: STATUTORY_MODULE, key, value, updatedBy: user.accountId },
          update: { value, updatedBy: user.accountId },
        });
        changed.push(key === 'pcbEnabled' ? `pcbEnabled=${value}` : key);
      }
      if (changed.length > 0) {
        await recordActivity({
          request,
          action: 'statutory.settings.updated',
          category: 'settings',
          // Turning PCB on is a pay decision, so it is a warning, not routine information.
          level: body.pcbEnabled === '1' && before.pcbEnabled !== '1' ? 'warn' : 'info',
          detail: changed.join(', '),
        });
      }
      return jsonSafe({ settings: await statutorySettings() });
    },
  );

  // ---------------------------------------------------------------- staff search

  app.get('/api/statutory/staff-search', { preHandler: requirePermission('hr.statutory', 'view') }, async (request) => {
    const query = z.object({ q: z.string().trim().max(128).default('') }).parse(request.query);
    const rows = await db().staff.findMany({
      where: query.q
        ? { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] }
        : {},
      orderBy: [{ active: 'desc' }, { fullName: 'asc' }],
      take: 20,
      select: { id: true, employeeNo: true, fullName: true, active: true, department: { select: { name: true } } },
    });
    return jsonSafe(rows);
  });

  // ---------------------------------------------------------------- TP1 / TP3

  async function staffForTax(staffId: number) {
    const staff = await db().staff.findUnique({
      where: { id: staffId },
      select: {
        id: true,
        employeeNo: true,
        fullName: true,
        active: true,
        taxNo: true,
        citizenship: true,
        maritalStatus: true,
        spouseWorking: true,
        childrenCount: true,
      },
    });
    if (!staff) throw notFound('Staf tidak dijumpai');
    return staff;
  }

  app.get(
    '/api/statutory/tax/:staffId/:year',
    { preHandler: requirePermission('hr.statutory', 'view') },
    async (request) => {
      const staffId = idParam(request.params, 'staffId');
      const year = yearOf(request.params);
      const staff = await staffForTax(staffId);
      const row = await db().statutoryTaxYear.findUnique({ where: { staffId_year: { staffId, year } } });
      return jsonSafe({ staff, year, declaration: taxYearView(row), reliefs: await reliefsOf(staffId, year) });
    },
  );

  app.put(
    '/api/statutory/tax/:staffId/:year',
    { preHandler: requirePermission('hr.statutory', 'edit') },
    async (request) => {
      const user = userOf(request);
      const staffId = idParam(request.params, 'staffId');
      refuseOwnTaxRecord(staffId, user);
      const year = yearOf(request.params);
      const staff = await staffForTax(staffId);
      const body = parseBody(taxYearSchema, request.body) as TaxYearInput;
      faultsOrThrow(checkTaxYear(year, body));

      const data = {
        ...body,
        prevFrom: body.prevFrom === null ? null : dateOnlyFromKey(body.prevFrom),
        prevTo: body.prevTo === null ? null : dateOnlyFromKey(body.prevTo),
        updatedBy: user.accountId,
      };
      const row = await db().statutoryTaxYear.upsert({
        where: { staffId_year: { staffId, year } },
        create: { staffId, year, ...data },
        update: data,
      });
      await recordActivity({
        request,
        action: 'statutory.tax.saved',
        category: 'staff',
        detail: `${staff.employeeNo} ${String(year)}: TP1/TP3`,
      });
      return jsonSafe({ declaration: taxYearView(row) });
    },
  );

  app.post(
    '/api/statutory/tax/:staffId/:year/reliefs',
    { preHandler: requirePermission('hr.statutory', 'create') },
    async (request) => {
      const user = userOf(request);
      const staffId = idParam(request.params, 'staffId');
      refuseOwnTaxRecord(staffId, user);
      const year = yearOf(request.params);
      const staff = await staffForTax(staffId);
      const body = parseBody(reliefSchema, request.body);
      faultsOrThrow(checkRelief(body));
      const row = await db().statutoryTaxRelief.create({
        data: { staffId, year, ...body, createdBy: user.accountId, updatedBy: user.accountId },
      });
      await recordActivity({
        request,
        action: 'statutory.relief.created',
        category: 'staff',
        detail: `${staff.employeeNo} ${String(year)}-${String(body.month).padStart(2, '0')}: ${body.kind} RM${body.amount.toFixed(2)}`,
      });
      return jsonSafe({ id: row.id });
    },
  );

  async function reliefOr404(id: number) {
    const row = await db().statutoryTaxRelief.findUnique({ where: { id } });
    if (!row) throw notFound('Rekod TP1 tidak dijumpai');
    return row;
  }

  app.put('/api/statutory/reliefs/:id', { preHandler: requirePermission('hr.statutory', 'edit') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const existing = await reliefOr404(id);
    refuseOwnTaxRecord(existing.staffId, user);
    const body = parseBody(reliefSchema, request.body);
    faultsOrThrow(checkRelief(body));
    await db().statutoryTaxRelief.update({ where: { id }, data: { ...body, updatedBy: user.accountId } });
    await recordActivity({
      request,
      action: 'statutory.relief.updated',
      category: 'staff',
      detail: `#${String(id)} staf ${String(existing.staffId)} ${String(existing.year)}: ${body.kind} RM${body.amount.toFixed(2)}`,
    });
    return jsonSafe({ ok: true });
  });

  app.delete('/api/statutory/reliefs/:id', { preHandler: requirePermission('hr.statutory', 'delete') }, async (request) => {
    const id = idParam(request.params);
    const existing = await reliefOr404(id);
    refuseOwnTaxRecord(existing.staffId, userOf(request));
    await db().statutoryTaxRelief.delete({ where: { id } });
    await recordActivity({
      request,
      action: 'statutory.relief.deleted',
      category: 'staff',
      detail: `#${String(id)} staf ${String(existing.staffId)} ${String(existing.year)}: ${existing.kind} RM${num(existing.amount).toFixed(2)}`,
    });
    return jsonSafe({ ok: true });
  });

  /** The person's own TP1/TP3 for a year. Read only: HR enters it. */
  app.get('/api/saya/cukai', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const now = zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE).getUTCFullYear();
    const query = z.object({ year: z.coerce.number().int().default(now) }).parse(request.query);
    if (!validYear(query.year)) throw notFound('Tahun tidak sah');
    const row = await db().statutoryTaxYear.findUnique({
      where: { staffId_year: { staffId: user.staffId, year: query.year } },
    });
    const staff = await db().staff.findUnique({
      where: { id: user.staffId },
      select: { taxNo: true, maritalStatus: true, spouseWorking: true, childrenCount: true },
    });
    return jsonSafe({
      year: query.year,
      staff,
      declaration: taxYearView(row),
      reliefs: await reliefsOf(user.staffId, query.year),
    });
  });

}
