import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { toSen } from '../hr/money.js';
import { ALLOWANCE_KINDS, type AllowanceKind } from '../hr/ot-rules/allowances.js';
import { computeOtAllowance, loadAllowanceRules } from '../hr/ot-rules/period.js';
import {
  ALLOWANCES_ENABLED_KEY,
  MAX_DAY_MINUTES,
  MAX_PERIOD_MINUTES,
  MAX_ROUND_BLOCK,
  OT_SETTING_KEYS,
  ROUND_MODES,
  otSettingsRefusal,
  otSettingsRows,
  type OtRuleSettings,
} from '../hr/ot-rules/settings.js';
import { loadOtAllowSettings, saveOtAllowRows } from '../hr/ot-rules/store.js';
import { isRebuildable } from '../hr/payroll.js';
import { conflict, forUpdate, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { parsePeriod } from '../reports/aggregate.js';
import { dateOnlyKey, zonedDateOnly } from '../time.js';

/**
 * Overtime rules, automatic allowances, and the preview of both before payroll.
 *
 * Three screens, three existing permissions — no new screen key:
 *
 *   overtime rules       `hr.overtime`: view to read, `configure` to change (like the OT rates)
 *   automatic allowances `hr.allowances`: view / create / edit / delete (like standing allowances)
 *   preview              `hr.payrollPeriods`: view (the same people who read the payslips)
 *
 * Every change is written to the activity log and the audit log with what moved.
 */
export async function otAllowanceRoutes(app: FastifyInstance): Promise<void> {
  // ------------------------------------------------------------ overtime rules

  app.get(
    '/api/ot-allowance/ot-settings',
    { preHandler: requirePermission('hr.overtime', 'view') },
    async () => {
      const { ot } = await loadOtAllowSettings();
      return {
        settings: ot,
        limits: { maxDay: MAX_DAY_MINUTES, maxPeriod: MAX_PERIOD_MINUTES, maxRound: MAX_ROUND_BLOCK },
      };
    },
  );

  const minutes = (max: number) => z.coerce.number().int().min(0).max(max);
  const clock = z.union([z.literal(''), z.string().trim().regex(/^([01]\d|2[0-3]):[0-5]\d$/)]);
  const otSchema = z.object({
    enabled: z.boolean(),
    roundBlock: minutes(MAX_ROUND_BLOCK),
    roundMode: z.enum(ROUND_MODES),
    minDailyMinutes: minutes(MAX_DAY_MINUTES),
    maxDailyMinutes: minutes(MAX_DAY_MINUTES),
    maxPeriodMinutes: minutes(MAX_PERIOD_MINUTES),
    earlyEnabled: z.boolean(),
    earlyMinMinutes: minutes(MAX_DAY_MINUTES),
    lateOffsetEnabled: z.boolean(),
    midnightEnabled: z.boolean(),
    // The column of every overtime rate is DECIMAL(4,2); above 10 is a typo, not a policy.
    midnightMultiplier: z.union([z.null(), z.coerce.number().gt(0).max(10)]),
    dinnerEnabled: z.boolean(),
    dinnerFrom: clock,
    dinnerTo: clock,
    dinnerMinutes: minutes(MAX_DAY_MINUTES),
  });

  app.put(
    '/api/ot-allowance/ot-settings',
    { preHandler: requirePermission('hr.overtime', 'configure') },
    async (request) => {
      const user = userOf(request);
      const body = parseBody(otSchema, request.body);
      const next: OtRuleSettings = {
        ...body,
        midnightMultiplier: body.midnightMultiplier === null ? null : toSen(body.midnightMultiplier),
      };
      const refusal = otSettingsRefusal(next);
      if (refusal !== null) throw conflict(OT_REFUSALS[refusal] ?? 'Tetapan lebih masa tidak sah.', refusal);

      const before = (await loadOtAllowSettings()).ot;
      await saveOtAllowRows(otSettingsRows(next), user.accountId);
      const changes = diff(before, next);
      await audit(request, 'OtRuleSettings', OT_SETTING_KEYS.enabled, changes);
      await recordActivity({
        request,
        action: 'otAllow.ot.saved',
        category: 'settings',
        // A switch that changes pay is a warning, not routine information.
        level: before.enabled !== next.enabled ? 'warn' : 'info',
        detail: `Peraturan lebih masa: ${describeChanges(changes)}`,
      });
      return { settings: (await loadOtAllowSettings()).ot };
    },
  );

  // ------------------------------------------------------ automatic allowances

  app.get(
    '/api/ot-allowance/rules',
    { preHandler: requirePermission('hr.allowances', 'view') },
    async () => {
      const [settings, rows, shifts, used] = await Promise.all([
        loadOtAllowSettings(),
        db().attendanceAllowanceRule.findMany({ orderBy: [{ active: 'desc' }, { kind: 'asc' }, { code: 'asc' }] }),
        db().shift.findMany({ orderBy: [{ active: 'desc' }, { code: 'asc' }], select: { id: true, code: true, name: true, active: true } }),
        db().payslipLine.groupBy({ by: ['sourceId'], where: { source: 'autoAllowance' }, _count: { _all: true } }),
      ]);
      const shiftById = new Map(shifts.map((shift) => [shift.id, shift]));
      const usedById = new Map(used.map((row) => [row.sourceId, row._count._all]));
      return jsonSafe({
        enabled: settings.allowancesEnabled,
        rules: rows.map((row) => ({
          ...row,
          amount: Number(row.amount),
          shift: row.shiftId === null ? null : (shiftById.get(row.shiftId) ?? null),
          /** A shift rule whose shift is gone or inactive pays nothing; the screen says so. */
          shiftMissing: row.kind === 'shift' && (row.shiftId === null || shiftById.get(row.shiftId)?.active !== true),
          usedOnPayslips: usedById.get(row.id) ?? 0,
        })),
        shifts,
      });
    },
  );

  app.put(
    '/api/ot-allowance/rules-enabled',
    { preHandler: requirePermission('hr.allowances', 'edit') },
    async (request) => {
      const user = userOf(request);
      const body = parseBody(z.object({ enabled: z.boolean() }), request.body);
      const before = (await loadOtAllowSettings()).allowancesEnabled;
      await saveOtAllowRows({ [ALLOWANCES_ENABLED_KEY]: body.enabled ? '1' : '0' }, user.accountId);
      if (before !== body.enabled) {
        await audit(request, 'OtRuleSettings', ALLOWANCES_ENABLED_KEY, {
          allowancesEnabled: { before, after: body.enabled },
        });
        await recordActivity({
          request,
          action: 'otAllow.allowances.switched',
          category: 'settings',
          level: 'warn',
          detail: body.enabled
            ? 'Elaun automatik DIHIDUPKAN untuk larian gaji seterusnya'
            : 'Elaun automatik DIMATIKAN',
        });
      }
      return { enabled: body.enabled };
    },
  );

  const ruleSchema = z.object({
    code: z.string().trim().min(1).max(16),
    name: z.string().trim().min(1).max(120),
    kind: z.enum(ALLOWANCE_KINDS),
    amount: z.coerce.number().gt(0).max(99_999.99),
    shiftId: z.union([z.null(), z.number().int().positive()]).optional(),
    minOtMinutes: z.union([z.null(), z.number().int().min(1).max(MAX_DAY_MINUTES)]).optional(),
    onWeekday: z.boolean(),
    onRestDay: z.boolean(),
    onHoliday: z.boolean(),
    epfLiable: z.boolean(),
    active: z.boolean(),
    note: z.union([z.null(), z.string().trim().max(500)]).optional(),
  });
  type RuleBody = z.infer<typeof ruleSchema>;

  /** The rule as it will be stored, with each kind's own field required and the others cleared. */
  async function checkedRule(body: RuleBody, exceptId?: number) {
    const code = body.code.toUpperCase();
    const clash = await db().attendanceAllowanceRule.findUnique({ where: { code } });
    if (clash !== null && clash.id !== exceptId) throw conflict(`Kod "${code}" sudah digunakan.`);
    if (!body.onWeekday && !body.onRestDay && !body.onHoliday) {
      throw conflict('Pilih sekurang-kurangnya satu jenis hari.');
    }
    const kind: AllowanceKind = body.kind;
    let shiftId: number | null = null;
    let minOtMinutes: number | null = null;
    if (kind === 'shift') {
      if (body.shiftId == null) throw conflict('Elaun syif memerlukan syif.');
      const shift = await db().shift.findUnique({ where: { id: body.shiftId }, select: { id: true } });
      if (shift === null) throw conflict('Syif tidak dijumpai.');
      shiftId = shift.id;
    }
    if (kind === 'meal') {
      if (body.minOtMinutes == null) throw conflict('Elaun makan memerlukan minimum minit lebih masa.');
      minOtMinutes = body.minOtMinutes;
    }
    return {
      code,
      name: body.name,
      kind,
      amount: toSen(body.amount),
      shiftId,
      minOtMinutes,
      onWeekday: body.onWeekday,
      onRestDay: body.onRestDay,
      onHoliday: body.onHoliday,
      epfLiable: body.epfLiable,
      active: body.active,
      note: body.note ? body.note : null,
    };
  }

  app.post(
    '/api/ot-allowance/rules',
    { preHandler: requirePermission('hr.allowances', 'create') },
    async (request) => {
      const user = userOf(request);
      const data = await checkedRule(parseBody(ruleSchema, request.body));
      const row = await db().attendanceAllowanceRule.create({
        data: { ...data, createdBy: user.accountId, updatedBy: user.accountId },
      });
      await audit(request, 'AttendanceAllowanceRule', String(row.id), { created: { before: null, after: data } }, 'create');
      await recordActivity({
        request,
        action: 'otAllow.rule.created',
        category: 'settings',
        level: data.active ? 'warn' : 'info',
        detail: `Peraturan elaun ${data.code} (${data.kind}, RM${data.amount.toFixed(2)}) ditambah${data.active ? ', aktif' : ''}`,
      });
      return jsonSafe({ ...row, amount: Number(row.amount) });
    },
  );

  app.patch(
    '/api/ot-allowance/rules/:id',
    { preHandler: requirePermission('hr.allowances', 'edit') },
    async (request) => {
      const user = userOf(request);
      const id = idParam(request.params);
      const existing = await db().attendanceAllowanceRule.findUnique({ where: { id } });
      if (existing === null) throw notFound('Peraturan elaun tidak dijumpai');
      const partial = parseBody(forUpdate(ruleSchema), request.body);
      const merged: RuleBody = {
        code: partial.code ?? existing.code,
        name: partial.name ?? existing.name,
        kind: partial.kind ?? (existing.kind as AllowanceKind),
        amount: partial.amount ?? Number(existing.amount),
        shiftId: partial.shiftId === undefined ? existing.shiftId : partial.shiftId,
        minOtMinutes: partial.minOtMinutes === undefined ? existing.minOtMinutes : partial.minOtMinutes,
        onWeekday: partial.onWeekday ?? existing.onWeekday,
        onRestDay: partial.onRestDay ?? existing.onRestDay,
        onHoliday: partial.onHoliday ?? existing.onHoliday,
        epfLiable: partial.epfLiable ?? existing.epfLiable,
        active: partial.active ?? existing.active,
        note: partial.note === undefined ? existing.note : partial.note,
      };
      const data = await checkedRule(merged, id);
      const row = await db().attendanceAllowanceRule.update({
        where: { id },
        data: { ...data, updatedBy: user.accountId },
      });
      const before = { ...existing, amount: Number(existing.amount) };
      const changes = diff(pick(before, Object.keys(data)), data);
      await audit(request, 'AttendanceAllowanceRule', String(id), changes);
      await recordActivity({
        request,
        action: 'otAllow.rule.updated',
        category: 'settings',
        level: 'amount' in changes || 'active' in changes ? 'warn' : 'info',
        detail: `Peraturan elaun ${row.code}: ${describeChanges(changes)}`,
      });
      return jsonSafe({ ...row, amount: Number(row.amount) });
    },
  );

  app.delete(
    '/api/ot-allowance/rules/:id',
    { preHandler: requirePermission('hr.allowances', 'delete') },
    async (request) => {
      const id = idParam(request.params);
      const existing = await db().attendanceAllowanceRule.findUnique({ where: { id } });
      if (existing === null) throw notFound('Peraturan elaun tidak dijumpai');
      // A payslip line names the rule that produced it; keep the rule so the line stays answerable.
      const used = await db().payslipLine.count({ where: { source: 'autoAllowance', sourceId: id } });
      if (used > 0) {
        throw conflict(
          `${String(used)} baris slip gaji merujuk peraturan ini. Nyahaktifkan peraturan itu sebagai ganti.`,
        );
      }
      await db().attendanceAllowanceRule.delete({ where: { id } });
      await audit(request, 'AttendanceAllowanceRule', String(id), { deleted: { before: existing.code, after: null } }, 'delete');
      await recordActivity({
        request,
        action: 'otAllow.rule.deleted',
        category: 'settings',
        level: 'warn',
        detail: `Peraturan elaun ${existing.code} dibuang`,
      });
      return { ok: true };
    },
  );

  // ------------------------------------------------------------------ preview

  /**
   * What the rules would do to a payroll period, person by person, with the reason for each line.
   *
   * Always worked out with every rule on, so the effect can be read before anything is switched on;
   * `applied` says which parts the next payroll run will actually use. Reads only.
   */
  app.get(
    '/api/ot-allowance/preview',
    { preHandler: requirePermission('hr.payrollPeriods', 'view') },
    async (request) => {
      const query = z.object({ periodId: z.coerce.number().int().positive() }).safeParse(request.query);
      if (!query.success) throw notFound('Tempoh gaji tidak dijumpai');
      const period = await db().payrollPeriod.findUnique({ where: { id: query.data.periodId } });
      if (period === null) throw notFound('Tempoh gaji tidak dijumpai');

      const timeZone = loadEnv().ORG_TIMEZONE;
      const range = parsePeriod(dateOnlyKey(period.fromDate), dateOnlyKey(period.toDate), timeZone);
      const settings = await loadOtAllowSettings();
      const rules = await loadAllowanceRules(true);

      // The people a payroll run builds a payslip for: active, with a basic salary.
      const staff = await db().staff.findMany({
        where: { active: true, basicSalary: { gt: 0 } },
        orderBy: [{ employeeNo: 'asc' }],
        select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
      });
      const results = await computeOtAllowance(
        staff.map((row) => row.id),
        range,
        { ot: { ...settings.ot, enabled: true }, allowancesEnabled: true },
        rules,
      );

      const rows = staff
        .map((person) => {
          const entry = results.get(person.id);
          if (entry === undefined) return null;
          const totals = entry.overtime.totals;
          const allowanceAmount = entry.allowances.reduce((sum, line) => toSen(sum + line.amount), 0);
          if (entry.overtime.days.length === 0 && entry.allowances.length === 0 && entry.misses.length === 0) {
            return null;
          }
          return {
            staffId: person.id,
            employeeNo: person.employeeNo,
            fullName: person.fullName,
            departmentName: person.department?.name ?? null,
            overtime: { ...totals, days: entry.overtime.days },
            allowances: entry.allowances,
            allowanceAmount,
            misses: entry.misses,
            /** What the rules add or take away against approved overtime alone. */
            difference: toSen(totals.amount - totals.approvedAmount + allowanceAmount),
          };
        })
        .filter((row) => row !== null);

      const today = zonedDateOnly(new Date(), timeZone);
      return jsonSafe({
        period: {
          id: period.id,
          code: period.code,
          name: period.name,
          fromDate: range.fromKey,
          toDate: range.toKey,
          status: period.status,
          rebuildable: isRebuildable(period.status),
        },
        /** The period has days still to come, so attendance (and these figures) can still move. */
        notFinished: period.toDate >= today,
        applied: { overtime: settings.ot.enabled, allowances: settings.allowancesEnabled },
        settings: settings.ot,
        ruleCount: rules.length,
        rows,
        totals: {
          staffCount: rows.length,
          approvedAmount: rows.reduce((sum, row) => toSen(sum + row.overtime.approvedAmount), 0),
          overtimeAmount: rows.reduce((sum, row) => toSen(sum + row.overtime.amount), 0),
          allowanceAmount: rows.reduce((sum, row) => toSen(sum + row.allowanceAmount), 0),
          difference: rows.reduce((sum, row) => toSen(sum + row.difference), 0),
        },
      });
    },
  );
}

const OT_REFUSALS: Record<string, string> = {
  minAboveMax: 'Minimum harian tidak boleh melebihi had harian.',
  dayAbovePeriod: 'Had harian tidak boleh melebihi had setiap tempoh.',
  midnightRate: 'Masukkan pengganda selepas tengah malam sebelum menghidupkannya.',
  dinnerTime: 'Masukkan masa mula dan tamat rehat makan malam (HH:MM).',
  dinnerOrder: 'Masa tamat rehat makan malam mesti selepas masa mula, pada hari yang sama.',
  dinnerMinutes: 'Minit rehat mesti lebih daripada 0 dan tidak melebihi panjang tetingkap.',
};

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return parsed.data.id;
}

function pick(source: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(keys.map((key) => [key, source[key]]));
}

/** Only the fields that moved, as the audit log stores them. */
function diff(
  before: Record<string, unknown> | OtRuleSettings,
  after: Record<string, unknown> | OtRuleSettings,
): Record<string, { before: unknown; after: unknown }> {
  const result: Record<string, { before: unknown; after: unknown }> = {};
  const from = before as Record<string, unknown>;
  const to = after as Record<string, unknown>;
  for (const key of Object.keys(to)) {
    if (JSON.stringify(from[key]) !== JSON.stringify(to[key])) result[key] = { before: from[key] ?? null, after: to[key] };
  }
  return result;
}

function describeChanges(changes: Record<string, { before: unknown; after: unknown }>): string {
  const keys = Object.keys(changes);
  if (keys.length === 0) return 'tiada perubahan';
  return keys
    .map((key) => `${key} ${JSON.stringify(changes[key]?.before)} → ${JSON.stringify(changes[key]?.after)}`)
    .join(', ')
    .slice(0, 400);
}

async function audit(
  request: FastifyRequest,
  entityType: string,
  entityId: string,
  changes: Record<string, unknown>,
  action: 'create' | 'update' | 'delete' = 'update',
): Promise<void> {
  if (Object.keys(changes).length === 0) return;
  await db().auditLog.create({
    data: {
      accountId: request.user?.accountId ?? null,
      actorLabel: request.user?.fullName ?? 'sistem',
      action,
      entityType,
      entityId,
      changes: JSON.parse(JSON.stringify(changes)) as object,
    },
  });
}
