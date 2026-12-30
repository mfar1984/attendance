/**
 * Reading and writing the `otAllow` module settings, and the one rule the claim form needs.
 */
import { db } from '../../db.js';
import { earlyMinutesOf } from './facts.js';
import { OT_ALLOW_MODULE, parseOtAllowSettings, type OtAllowSettings } from './settings.js';

/** Every `otAllow` row, parsed. With none stored, everything is off. */
export async function loadOtAllowSettings(): Promise<OtAllowSettings> {
  const rows = await db().hrModuleSetting.findMany({
    where: { module: OT_ALLOW_MODULE },
    select: { key: true, value: true },
  });
  return parseOtAllowSettings(Object.fromEntries(rows.map((row) => [row.key, row.value])));
}

/** Writes the given rows (key → text), each upserted, in one transaction. */
export async function saveOtAllowRows(rows: Record<string, string>, accountId: number | null): Promise<void> {
  await db().$transaction(
    Object.entries(rows).map(([key, value]) =>
      db().hrModuleSetting.upsert({
        where: { module_key: { module: OT_ALLOW_MODULE, key } },
        create: { module: OT_ALLOW_MODULE, key, value, updatedBy: accountId },
        update: { value, updatedBy: accountId },
      }),
    ),
  );
}

/**
 * Minutes before the shift that may be claimed as overtime on this day: 0 unless the overtime
 * rules and early overtime are both on.
 *
 * Added to the measured minutes a claim is checked against (`measuredOvertimeMinutes`), so with
 * the setting off the claim form, the quote and the ceiling are exactly what they were. Paid only
 * through an approved claim, like any other overtime.
 */
export async function earlyOvertimeMinutes(staffId: number, workDate: Date): Promise<number> {
  const { ot } = await loadOtAllowSettings();
  if (!ot.enabled || !ot.earlyEnabled) return 0;
  const record = await db().attendanceRecord.findUnique({
    where: { staffId_workDate: { staffId, workDate } },
    select: {
      blocks: {
        select: {
          blockOrder: true,
          scheduledStart: true,
          scheduledEnd: true,
          checkInAt: true,
          checkOutAt: true,
          overtimeMinutes: true,
        },
      },
    },
  });
  return record === null ? 0 : earlyMinutesOf(record.blocks, ot.earlyMinMinutes);
}
