/**
 * Flexible hours, and the two switches (flexible hours, automatic shift detection).
 *
 * The rules and switches are part of the work-pattern screen's grant (`schedule.workPatterns`):
 * they change how a pattern's days are measured. Detection groups and what was detected are in
 * `shift-detect.ts`.
 *
 * Both switches start off and both need a start date no earlier than today, so switching one on
 * never reaches back into days already computed. Days in an approved, paid or closed payroll period
 * are never measured by these rules at all (see `hr/shift-leave/settings.ts`).
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { conflict, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { flexiOnDay, flexiRefusal, measureFlexi, type FlexiRefusal } from '../hr/shift-leave/flexi.js';
import {
  forgetShiftLeaveSettings,
  parseDayKey,
  saveShiftLeaveSettings,
  shiftLeaveSettings,
  todayInZone,
} from '../hr/shift-leave/settings.js';
import { loadEnv } from '../env.js';
import { dateOnlyKey, formatZonedTime, timeOnDateOnly } from '../time.js';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tarikh mesti YYYY-MM-DD');

const FLEXI_REFUSALS: Record<FlexiRefusal, string> = {
  badTime: 'Masa mesti dalam bentuk HH:mm.',
  windowOrder: 'Mula paling awal mesti sebelum atau sama dengan mula paling lewat.',
  coreOrder: 'Mula paling lewat mesti sebelum atau sama dengan mula waktu teras, dan waktu teras mesti tamat selepas ia bermula.',
  requiredRange: 'Minit bekerja sehari mesti antara 60 dan 960.',
  oneBlock: 'Waktu anjal hanya untuk pola kerja satu blok. Pola berpecah kekal dengan peraturan tetap.',
  crossesMidnight: 'Waktu anjal tidak untuk pola yang melepasi tengah malam.',
};

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

async function audit(
  request: FastifyRequest,
  entityType: string,
  entityId: string,
  action: 'create' | 'update' | 'delete',
  changes: Record<string, { before: unknown; after: unknown }>,
  reason: string | null = null,
): Promise<void> {
  const user = userOf(request);
  await db().auditLog.create({
    data: {
      accountId: user.accountId,
      actorLabel: user.fullName,
      action,
      entityType,
      entityId,
      changes: JSON.parse(JSON.stringify(changes)) as object,
      reason,
      ipAddress: request.ip ?? null,
    },
  });
}

const settingsBody = z.object({
  flexiEnabled: z.boolean().optional(),
  flexiFrom: DAY.nullable().optional(),
  autoShiftEnabled: z.boolean().optional(),
  autoShiftFrom: DAY.nullable().optional(),
});

const ruleBody = z.object({
  enabled: z.boolean().default(false),
  flexStartFrom: z.string().regex(HHMM, 'Format mesti HH:mm'),
  flexStartTo: z.string().regex(HHMM, 'Format mesti HH:mm'),
  coreStart: z.string().regex(HHMM, 'Format mesti HH:mm'),
  coreEnd: z.string().regex(HHMM, 'Format mesti HH:mm'),
  requiredMinutes: z.coerce.number().int(),
});

export async function shiftRuleRoutes(app: FastifyInstance): Promise<void> {
  const timeZone = loadEnv().ORG_TIMEZONE;

  // -------------------------------------------------------------------------
  // Everything the rules tab shows
  // -------------------------------------------------------------------------

  app.get(
    '/api/syif/peraturan',
    { preHandler: requirePermission('schedule.workPatterns', 'view') },
    async () => {
      const [settings, patterns, rules, groups, shifts] = await Promise.all([
        shiftLeaveSettings(),
        db().workPattern.findMany({
          orderBy: { name: 'asc' },
          include: { timeBlocks: { orderBy: { blockOrder: 'asc' } } },
        }),
        db().shiftFlexiRule.findMany(),
        db().shiftDetectGroup.findMany({
          orderBy: { name: 'asc' },
          include: { shifts: true, _count: { select: { members: true } } },
        }),
        db().shift.findMany({
          orderBy: { code: 'asc' },
          include: { workPattern: { include: { timeBlocks: { orderBy: { blockOrder: 'asc' } } } } },
        }),
      ]);
      const ruleByPattern = new Map(rules.map((rule) => [rule.workPatternId, rule]));
      return jsonSafe({
        today: dateOnlyKey(todayInZone()),
        settings: {
          flexiEnabled: settings.flexiEnabled === '1',
          flexiFrom: settings.flexiFrom || null,
          autoShiftEnabled: settings.autoShiftEnabled === '1',
          autoShiftFrom: settings.autoShiftFrom || null,
        },
        patterns: patterns.map((pattern) => ({
          id: pattern.id,
          name: pattern.name,
          active: pattern.active,
          blocks: pattern.timeBlocks.map((block) => ({
            startTime: block.startTime,
            endTime: block.endTime,
            endsNextDay: block.endsNextDay,
            breakMinutes: block.breakMinutes,
          })),
          eligible: flexiRefusal(
            { flexStartFrom: '00:00', flexStartTo: '00:00', coreStart: '00:00', coreEnd: '00:01', requiredMinutes: 60 },
            pattern.timeBlocks,
          ) === null,
          rule: ruleByPattern.get(pattern.id) ?? null,
        })),
        groups: groups.map(({ _count, shifts: rows, ...group }) => ({
          ...group,
          shiftIds: rows.map((row) => row.shiftId),
          memberCount: _count.members,
        })),
        shifts: shifts.map((shift) => ({
          id: shift.id,
          code: shift.code,
          name: shift.name,
          active: shift.active,
          start: shift.workPattern.timeBlocks[0]?.startTime ?? null,
          end: shift.workPattern.timeBlocks.at(-1)?.endTime ?? null,
        })),
      });
    },
  );

  // -------------------------------------------------------------------------
  // The two switches
  // -------------------------------------------------------------------------

  app.put(
    '/api/syif/peraturan/tetapan',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const user = userOf(request);
      const body = parseBody(settingsBody, request.body);
      const before = await shiftLeaveSettings();
      const today = todayInZone();

      const next: Record<string, string> = {};
      for (const [flag, dateKey] of [
        ['flexiEnabled', 'flexiFrom'],
        ['autoShiftEnabled', 'autoShiftFrom'],
      ] as const) {
        const wasOn = before[flag] === '1';
        const enabled = body[flag] ?? wasOn;
        const requested = body[dateKey];
        /*
         * Switching on starts today unless a date is named. Switching back on after a pause does
         * not inherit the old start date: that would reach back over the days it was off.
         */
        let from = requested === undefined ? (enabled && !wasOn ? '' : before[dateKey]) : (requested ?? '');
        if (enabled && parseDayKey(from) === null) from = dateOnlyKey(today);
        const start = parseDayKey(from);
        /*
         * Not before today. A start in the past would let the next recompute of an open period
         * measure days already settled by the fixed rules; the switch is for days still to come.
         */
        if (enabled && start !== null && start < today && (from !== before[dateKey] || !wasOn)) {
          throw conflict('Tarikh mula tidak boleh lebih awal daripada hari ini.');
        }
        next[flag] = enabled ? '1' : '0';
        next[dateKey] = from;
      }

      const saved = await saveShiftLeaveSettings(next, user.accountId);
      const changes: Record<string, { before: unknown; after: unknown }> = {};
      for (const key of Object.keys(next) as Array<keyof typeof before>) {
        if (before[key] !== saved[key]) changes[key] = { before: before[key], after: saved[key] };
      }
      if (Object.keys(changes).length > 0) {
        await audit(request, 'ShiftLeaveSetting', 'shiftLeave', 'update', changes);
        await recordActivity({
          request,
          action: 'shiftLeave.settings',
          category: 'schedule',
          level: 'warn',
          detail: Object.entries(changes)
            .map(([key, change]) => `${key}: ${String(change.before || '-')} → ${String(change.after || '-')}`)
            .join(' · '),
        });
      }
      return jsonSafe({
        flexiEnabled: saved.flexiEnabled === '1',
        flexiFrom: saved.flexiFrom || null,
        autoShiftEnabled: saved.autoShiftEnabled === '1',
        autoShiftFrom: saved.autoShiftFrom || null,
      });
    },
  );

  // -------------------------------------------------------------------------
  // Flexible-hours rule per pattern
  // -------------------------------------------------------------------------

  app.put(
    '/api/syif/anjal/:id',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const user = userOf(request);
      const id = idParam(request.params);
      const body = parseBody(ruleBody, request.body);
      const pattern = await db().workPattern.findUnique({ where: { id }, include: { timeBlocks: true } });
      if (!pattern) throw notFound('Pola kerja tidak dijumpai');
      const refusal = flexiRefusal(body, pattern.timeBlocks);
      if (refusal !== null) throw conflict(FLEXI_REFUSALS[refusal], `flexi_${refusal}`);

      const existing = await db().shiftFlexiRule.findUnique({ where: { workPatternId: id } });
      const row = await db().shiftFlexiRule.upsert({
        where: { workPatternId: id },
        create: { workPatternId: id, ...body, updatedBy: user.accountId },
        update: { ...body, updatedBy: user.accountId },
      });
      forgetShiftLeaveSettings();

      const changes: Record<string, { before: unknown; after: unknown }> = {};
      for (const key of Object.keys(body) as Array<keyof typeof body>) {
        const before = existing?.[key] ?? null;
        if (before !== row[key]) changes[key] = { before, after: row[key] };
      }
      if (Object.keys(changes).length > 0) {
        await audit(request, 'ShiftFlexiRule', String(id), existing ? 'update' : 'create', changes);
        await recordActivity({
          request,
          action: 'shiftLeave.flexiRule',
          category: 'schedule',
          detail:
            `${pattern.name}: ${row.enabled ? 'aktif' : 'tidak aktif'} · ${row.flexStartFrom}–${row.flexStartTo} · ` +
            `teras ${row.coreStart}–${row.coreEnd} · ${String(row.requiredMinutes)} minit`,
        });
      }
      return jsonSafe(row);
    },
  );

  app.delete(
    '/api/syif/anjal/:id',
    { preHandler: requirePermission('schedule.workPatterns', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const existing = await db().shiftFlexiRule.findUnique({ where: { workPatternId: id } });
      if (!existing) throw notFound('Peraturan waktu anjal tidak dijumpai');
      await db().shiftFlexiRule.delete({ where: { workPatternId: id } });
      forgetShiftLeaveSettings();
      await audit(request, 'ShiftFlexiRule', String(id), 'delete', {
        rule: {
          before: `${existing.flexStartFrom}–${existing.flexStartTo} teras ${existing.coreStart}–${existing.coreEnd} ${String(existing.requiredMinutes)}`,
          after: null,
        },
      });
      await recordActivity({ request, action: 'shiftLeave.flexiRule.delete', category: 'schedule', level: 'warn', detail: `Pola #${String(id)}` });
      return { ok: true };
    },
  );

  /**
   * What a rule would make of one arrival and departure, without saving anything. The tab uses it
   * so whoever writes a rule can see what it does to a real day before switching it on.
   */
  app.post(
    '/api/syif/anjal/cuba',
    { preHandler: requirePermission('schedule.workPatterns', 'view') },
    async (request) => {
      const body = parseBody(
        ruleBody.extend({
          workPatternId: z.number().int().positive(),
          checkIn: z.string().regex(HHMM),
          checkOut: z.string().regex(HHMM),
        }),
        request.body,
      );
      const pattern = await db().workPattern.findUnique({ where: { id: body.workPatternId }, include: { timeBlocks: true } });
      if (!pattern) throw notFound('Pola kerja tidak dijumpai');
      const refusal = flexiRefusal(body, pattern.timeBlocks);
      if (refusal !== null) throw conflict(FLEXI_REFUSALS[refusal], `flexi_${refusal}`);
      const day = todayInZone();
      const block = pattern.timeBlocks[0]!;
      const measured = measureFlexi({
        checkIn: timeOnDateOnly(day, body.checkIn, timeZone),
        checkOut: timeOnDateOnly(day, body.checkOut, timeZone),
        breakMinutes: block.breakMinutes,
        nominalEnd: timeOnDateOnly(day, block.endTime, timeZone),
        flexi: flexiOnDay(day, body, timeZone),
      });
      return jsonSafe({
        ...measured,
        expectedEnd: measured.expectedEnd === null ? null : formatZonedTime(measured.expectedEnd, timeZone),
      });
    },
  );
}
