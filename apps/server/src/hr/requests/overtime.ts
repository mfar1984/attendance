import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { db } from '../../db.js';
import { loadEnv } from '../../env.js';
import {
  claimedMinutesInMonth,
  measuredOvertimeMinutes,
  resolveOvertimeDay,
  yearMonthOf,
} from '../overtime-day.js';
import {
  MONTHLY_OVERTIME_CAP_MINUTES,
  checkOvertimeClaim,
  hourlyRateFrom,
  overtimeAmount,
} from '../overtime.js';
import { REQUEST_PREFIX, highestSequence, nextRequestNo } from '../request-number.js';
import { conflict, notFound, unauthorized } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { asDateOnly, dateOnlyKey, zonedDateOnly } from '../../time.js';
import type { CancelScope } from './leave.js';

/**
 * Overtime rules, shared by the back-office screen and a person's own claims.
 *
 * Moved out of `routes/overtime.ts` so `/api/overtime-requests` and `/api/saya/lebih-masa` check
 * the same things: no future date, an active person with a salary to price against, one live claim
 * per day, measured minutes and the monthly cap. The caller supplies whose claim it is.
 */

/** The measured minutes, the rate the day falls under, and an estimate. Nothing is written. */
export async function quoteOvertime(staffId: number, rawWorkDate: Date) {
  const workDate = asDateOnly(rawWorkDate);

  const staff = await db().staff.findUnique({
    where: { id: staffId },
    select: { fullName: true, basicSalary: true, active: true },
  });
  if (!staff) throw notFound('Staf tidak dijumpai');

  const [day, measured, monthMinutes] = await Promise.all([
    resolveOvertimeDay(staffId, workDate),
    measuredOvertimeMinutes(staffId, workDate),
    claimedMinutesInMonth(staffId, workDate),
  ]);

  const hourlyRate = staff.basicSalary === null ? null : hourlyRateFrom(Number(staff.basicSalary));

  return {
    workDate: dateOnlyKey(workDate),
    staffName: staff.fullName,
    staffActive: staff.active,
    hasSalary: staff.basicSalary !== null,
    hourlyRate,
    measuredMinutes: measured,
    monthMinutes,
    monthCapMinutes: MONTHLY_OVERTIME_CAP_MINUTES,
    dayType: day.dayType,
    holidayName: day.holidayName,
    rateId: day.rateId,
    rateName: day.rateName,
    multiplier: day.multiplier,
    usingStatutoryFloor: day.usingStatutoryFloor,
    // An estimate, stated as one. The approver confirms the rate.
    estimate: hourlyRate === null ? null : overtimeAmount(hourlyRate, day.multiplier, measured),
  };
}

/** The fields of a claim. The person is not in here: the caller supplies it. */
export const overtimeSubmitBody = z.object({
  workDate: z.coerce.date(),
  requestedMinutes: z.number().int().positive(),
  task: z.string().trim().min(1).max(190),
  reason: z.string().trim().min(1).max(500),
});

export type OvertimeSubmitInput = z.infer<typeof overtimeSubmitBody>;

export async function submitOvertime(
  request: FastifyRequest,
  staffId: number,
  body: OvertimeSubmitInput,
) {
  if (!request.user) throw unauthorized();

  const workDate = asDateOnly(body.workDate);

  // Overtime is claimed for work already done, and the engine clamps its own range
  // at today, so a future date has nothing measured behind it either way. Today is the
  // organisation's: in UTC, a claim filed before 08:00 in Malaysia for the day just begun was refused.
  if (workDate.getTime() > zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE).getTime()) {
    throw conflict('Tarikh lebih masa tidak boleh pada masa hadapan');
  }

  const staff = await db().staff.findUnique({
    where: { id: staffId },
    select: { fullName: true, basicSalary: true, active: true },
  });
  if (!staff) throw notFound('Staf tidak dijumpai');
  if (!staff.active) throw conflict(`${staff.fullName} tidak aktif`);
  if (staff.basicSalary === null) {
    throw conflict(`${staff.fullName} tiada gaji bulanan direkodkan. Kadar sejam dikira daripadanya.`);
  }

  // Two live claims on one day would each be priced against the same measured
  // minutes, so together they would claim the day twice.
  const existing = await db().overtimeRequest.findFirst({
    where: { staffId, workDate, status: { in: ['pending', 'approved'] } },
    select: { requestNo: true, status: true },
  });
  if (existing) {
    throw conflict(`Permohonan ${existing.requestNo} sudah ada untuk tarikh itu (${existing.status}).`);
  }

  const [day, measured, monthMinutes] = await Promise.all([
    resolveOvertimeDay(staffId, workDate),
    measuredOvertimeMinutes(staffId, workDate),
    claimedMinutesInMonth(staffId, workDate),
  ]);

  const refusal = checkOvertimeClaim({
    measuredMinutes: measured,
    requestedMinutes: body.requestedMinutes,
    monthMinutes,
  });
  if (refusal) throw conflict(overtimeRefusalMessage(refusal));

  const hourlyRate = hourlyRateFrom(Number(staff.basicSalary));

  /*
   * The sequence is read and the row written inside one transaction, and the unique
   * index on `requestNo` is the backstop. Two people filing in the same second would
   * otherwise read the same highest number.
   */
  const yearMonth = yearMonthOf(workDate);
  const row = await db().$transaction(async (tx) => {
    const latest = await tx.overtimeRequest.findMany({
      where: { requestNo: { startsWith: `${REQUEST_PREFIX.overtime}-${yearMonth}-` } },
      select: { requestNo: true },
    });
    const highest = highestSequence(latest.map((item) => item.requestNo));

    return tx.overtimeRequest.create({
      data: {
        requestNo: nextRequestNo(REQUEST_PREFIX.overtime, yearMonth, highest),
        staffId,
        workDate,
        measuredMinutes: measured,
        requestedMinutes: body.requestedMinutes,
        hourlyRate,
        dayType: day.dayType,
        task: body.task,
        reason: body.reason,
        status: 'pending',
      },
    });
  });

  await recordActivity({
    request,
    action: 'overtime.created',
    category: 'schedule',
    level: 'info',
    detail:
      `${row.requestNo}: ${staff.fullName}, ${dateOnlyKey(workDate)}, ` +
      `${body.requestedMinutes} minit daripada ${measured} minit diukur`,
  });

  return {
    ...serialiseOvertimeRequest({ ...row, staff: null, rate: null }),
    estimate: overtimeAmount(hourlyRate, day.multiplier, body.requestedMinutes),
    multiplier: day.multiplier,
    rateConfirmedOnApproval: true,
  };
}

/**
 * Withdraws a claim nobody has decided yet.
 *
 * Pending only, for both callers: overtime has always been withdrawable only before a decision.
 * A scoped caller gets "not found" for somebody else's claim.
 */
export async function cancelOvertime(request: FastifyRequest, id: number, scope: CancelScope = {}) {
  if (!request.user) throw unauthorized();

  const existing = await db().overtimeRequest.findUnique({ where: { id } });
  if (!existing) throw notFound('Permohonan tidak dijumpai');
  if (scope.staffId !== undefined && existing.staffId !== scope.staffId) {
    throw notFound('Permohonan tidak dijumpai');
  }
  if (existing.status !== 'pending') {
    throw conflict(`Hanya permohonan yang belum diputuskan boleh ditarik. Ini sudah ${existing.status}.`);
  }

  await db().overtimeRequest.update({ where: { id }, data: { status: 'cancelled' } });
  /*
   * The trail is left in place on purpose.
   *
   * Withdrawing does not undo the signatures already given — somebody approved this at
   * rung 1, and erasing that would make the history read as though they never did.
   * `deleteTrail` exists for a request that is actually deleted, where the id becomes
   * reusable and an orphan trail would attach itself to the next one.
   */
  await recordActivity({
    request,
    action: 'overtime.cancelled',
    category: 'schedule',
    level: 'warn',
    detail: `${existing.requestNo} ditarik`,
  });

  return { ok: true };
}

// ---------------------------------------------------------------------------
// Moved from routes/overtime.ts
// ---------------------------------------------------------------------------

export type OvertimeRequestRow = {
  id: number;
  requestNo: string;
  currentLevel: number;
  staffId: number;
  workDate: Date;
  measuredMinutes: number;
  requestedMinutes: number;
  hourlyRate: unknown;
  dayType: string;
  overtimeRateId: number | null;
  amount: unknown;
  task: string;
  reason: string;
  status: string;
  decidedBy: number | null;
  decidedAt: Date | null;
  decisionNote: string | null;
  createdAt: Date;
  staff: {
    id: number;
    employeeNo: string;
    fullName: string;
    department: { name: string } | null;
  } | null;
  rate: { code: string; name: string; multiplier: unknown } | null;
};

/**
 * Decimals out as numbers, and the calendar date as its key.
 *
 * `workDate` is a `@db.Date`, so it goes out as `YYYY-MM-DD` rather than an instant.
 * Serialising it as an ISO timestamp would put it on the previous day for any reader
 * west of the server.
 */
export function serialiseOvertimeRequest(row: OvertimeRequestRow): Record<string, unknown> {
  return {
    id: row.id,
    requestNo: row.requestNo,
    /** How far up the chain this has climbed, so the list can say who is still waiting. */
    currentLevel: row.currentLevel,
    staffId: row.staffId,
    employeeNo: row.staff?.employeeNo ?? null,
    staffName: row.staff?.fullName ?? null,
    departmentName: row.staff?.department?.name ?? null,
    workDate: dateOnlyKey(row.workDate),
    measuredMinutes: row.measuredMinutes,
    requestedMinutes: row.requestedMinutes,
    hourlyRate: Number(row.hourlyRate),
    dayType: row.dayType,
    rateCode: row.rate?.code ?? null,
    rateName: row.rate?.name ?? null,
    multiplier: row.rate === null ? null : Number(row.rate.multiplier),
    amount: Number(row.amount),
    task: row.task,
    reason: row.reason,
    status: row.status,
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decisionNote: row.decisionNote,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Turns a rule refusal into the sentence the caller reads. */
export function overtimeRefusalMessage(refusal: { key: string; vars?: Record<string, string | number> }): string {
  const vars = refusal.vars ?? {};
  switch (refusal.key) {
    case 'overtime.refuse.noMinutes':
      return 'Masukkan bilangan minit lebih masa yang dituntut.';
    case 'overtime.refuse.noneMeasured':
      return (
        'Tiada lebih masa diukur pada tarikh itu. Enjin kehadiran mengira jam dari scan ' +
        'sebenar, jadi tiada bukti untuk dituntut.'
      );
    case 'overtime.refuse.aboveMeasured':
      return (
        `Dituntut ${vars.requested ?? '?'} jam tetapi hanya ${vars.measured ?? '?'} jam ` +
        'diukur dari scan pada hari itu.'
      );
    case 'overtime.refuse.tooLong':
      return `Lebih daripada ${vars.max ?? '?'} jam dalam satu tuntutan. Pecahkan ikut hari.`;
    case 'overtime.refuse.monthlyCap':
      return (
        `Lebih masa dihadkan ${vars.cap ?? '?'} jam sebulan di bawah Peraturan Kerja ` +
        `(Pembatasan Kerja Lebih Masa) 1980. ${vars.already ?? '?'} jam sudah direkodkan ` +
        `untuk bulan itu, jadi paling banyak ${vars.left ?? '?'} jam boleh ditambah.`
      );
    default:
      return 'Permohonan lebih masa ini tidak sah.';
  }
}

