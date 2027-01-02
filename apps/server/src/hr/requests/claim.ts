import type { FastifyRequest } from 'fastify';
import { z } from 'zod';

import { db, jsonSafe } from '../../db.js';
import { loadEnv } from '../../env.js';
import {
  checkClaim,
  checkClaimLine,
  checkClaimTotal,
  claimAmountFor,
  type Refusal,
} from '../claim.js';
import { toSen } from '../money.js';
import { REQUEST_PREFIX, highestSequence, nextRequestNo, yearMonthOf } from '../request-number.js';
import { conflict, notFound, unauthorized } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';
import { asDateOnly, dateOnlyKey, zonedDateOnly } from '../../time.js';
import type { CancelScope } from './leave.js';

/**
 * Claim and expense rules, shared by the back-office screens and a person's own applications.
 *
 * Moved out of `routes/claims.ts` so `/api/claim-requests` and `/api/saya/tuntutan` (and the two
 * expense routes) price lines, cap totals, refuse future and stale dates and number requests the
 * same way. The caller supplies whose request it is; a self-service caller takes it from the
 * session.
 */

/** Today where the organisation is, as a calendar key, for the rule library which has no clock of its own. */
export function todayKey(): string {
  return dateOnlyKey(zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE));
}

/** Turns a rule refusal into the sentence the caller reads. */
export function claimRefusalMessage(refusal: Refusal): string {
  const v = refusal.vars ?? {};
  switch (refusal.key) {
    case 'claim.refuse.badDate':
      return 'Masukkan tarikh yang sah.';
    case 'claim.refuse.future':
      return 'Tarikh tidak boleh pada masa hadapan — tuntutan dibuat untuk kos yang sudah berlaku.';
    case 'claim.refuse.tooOld':
      return `Tarikh itu lebih daripada ${String(v.days ?? '?')} hari lalu.`;
    case 'claim.refuse.noQuantity':
      return 'Kategori ini dikira mengikut kadar, jadi kuantiti diperlukan.';
    case 'claim.refuse.noAmount':
      return 'Jumlah mesti lebih daripada sifar.';
    case 'claim.refuse.tooLarge':
      return `Jumlah melebihi had ${String(v.max ?? '?')}.`;
    case 'claim.refuse.overCap':
      return `RM ${String(v.amount ?? '?')} melebihi had kategori RM ${String(v.cap ?? '?')}.`;
    case 'claim.refuse.noReceipt':
      return 'Kategori ini memerlukan resit. Muat naik resit dahulu, kemudian hantar.';
    case 'claim.refuse.noApprovedAmount':
      return 'Jumlah yang diluluskan mesti lebih daripada sifar.';
    case 'claim.refuse.aboveClaimed':
      return (
        `Tidak boleh meluluskan RM ${String(v.approved ?? '?')} untuk tuntutan RM ` +
        `${String(v.claimed ?? '?')} — itu bukan lagi permohonan yang difailkan.`
      );
    default:
      return 'Permohonan ini tidak sah.';
  }
}


/** The fields of a claim. The person is not in here: the caller supplies it. */
export const claimSubmitBody = z.object({
  claimTypeId: z.number().int().positive(),
  /** The date on the claim. Each line carries the date its own cost was incurred. */
  incurredOn: z.coerce.date(),
  description: z.string().trim().min(1).max(500),
  remarks: z.union([z.literal(''), z.string().trim().max(500)]).optional(),
  /**
   * One or more lines, which is what a claim now is.
   *
   * Capped at fifty. A claim with more lines than that is a spreadsheet, and the cap is what
   * stops one request holding a month of somebody's spending in a single approval decision.
   */
  items: z
    .array(
      z.object({
        incurredOn: z.coerce.date(),
        description: z.string().trim().min(1).max(255),
        category: z.union([z.literal(''), z.string().trim().max(120)]).optional(),
        /** Required for a rated category, ignored for a flat one. */
        quantity: z.number().positive().optional(),
        /** Required for a flat category, ignored for a rated one. */
        amount: z.number().positive().optional(),
      }),
    )
    .min(1)
    .max(50),
});

export type ClaimSubmitInput = z.infer<typeof claimSubmitBody>;

export async function submitClaim(request: FastifyRequest, staffId: number, body: ClaimSubmitInput) {
  if (!request.user) throw unauthorized();


  const incurredOn = asDateOnly(body.incurredOn);

  const [staff, type] = await Promise.all([
    db().staff.findUnique({
      where: { id: staffId },
      select: { fullName: true, active: true },
    }),
    db().claimType.findUnique({ where: { id: body.claimTypeId } }),
  ]);

  if (!staff) throw notFound('Staf tidak dijumpai');
  if (!staff.active) throw conflict(`${staff.fullName} tidak aktif`);
  if (!type) throw notFound('Jenis tuntutan tidak dijumpai');
  if (!type.active) throw conflict(`${type.name} tidak aktif. Pilih jenis yang aktif.`);

  const ratePerUnit = type.ratePerUnit === null ? null : Number(type.ratePerUnit);
  const today = todayKey();

  /*
   * Each line is priced on the server, and a rated category refuses a typed figure.
   *
   * Accepting the figure would make the rate decorative, and the rate is the whole control: it
   * is the difference between a mileage claim somebody can check and a number somebody wrote
   * down. The rate is the claim's, frozen at filing; the quantity it multiplies is the line's.
   */
  const lines = body.items.map((item, index) => {
    const derived = claimAmountFor({ ratePerUnit, quantity: item.quantity ?? null });
    const amount = derived === null ? toSen(item.amount ?? Number.NaN) : derived;
    const lineDate = asDateOnly(item.incurredOn);

    const refusal = checkClaimLine({
      incurredOn: dateOnlyKey(lineDate),
      today,
      amount,
      /*
       * The receipt rule is switched OFF here, not satisfied with a lie.
       *
       * The receipt is attached after the row exists, because an upload needs something to attach
       * to. Filing first is also the kinder order: an upload that fails must not discard
       * everything already typed. So the rule cannot bite at filing — it bites at the decide
       * endpoint, which refuses to approve a claim with any line still missing the paper its
       * category demands, and that is the last point before money is owed.
       *
       * This previously read `requiresReceipt: type.requiresReceipt` with
       * `hasReceipt: !type.requiresReceipt`, which is the same rule *enabled* and then failed:
       * every category demanding a receipt refused every claim at the moment of filing. It is why
       * the claims table was empty — the feature had never been usable.
       */
      requiresReceipt: false,
      hasReceipt: true,
      ratePerUnit,
      quantity: item.quantity ?? null,
    });
    // Numbered from one, because the message is read against a form where line 1 is the first.
    if (refusal) throw conflict(`Baris ${String(index + 1)}: ${claimRefusalMessage(refusal)}`);

    return {
      incurredOn: lineDate,
      description: item.description,
      category: item.category && item.category.length > 0 ? item.category : null,
      quantity: item.quantity ?? null,
      amount,
    };
  });

  /**
   * Summed as integer cents, then back to ringgit.
   *
   * Each line's amount is already rounded to two places, so `× 100` is exact and the sum cannot
   * drift. Adding the ringgit figures directly would: three lines of 48.50, 12.00 and 95.30 is a
   * float sum, and the total that reaches the database has to be the total the screen showed.
   *
   * Note `toSen` returns RINGGIT rounded to two places despite its name — it does not scale to
   * cents. An earlier version of this line divided its result by 100 and stored RM 1.44 for a
   * RM 144.00 mileage claim: a hundredfold error, on money, in the direction nobody queries.
   */
  const amount =
    lines.reduce((total, line) => total + Math.round(line.amount * 100), 0) / 100;
  const quantity = ratePerUnit === null
    ? null
    : lines.reduce((total, line) => total + (line.quantity ?? 0), 0);

  const totalRefusal = checkClaimTotal({
    lineCount: lines.length,
    amount,
    // A ceiling per claim, so it is checked against the sum. Per line, four RM900 lines would
    // pass a RM1,000 cap.
    maxAmount: type.maxAmount === null ? null : Number(type.maxAmount),
  });
  if (totalRefusal) throw conflict(claimRefusalMessage(totalRefusal));

  const yearMonth = yearMonthOf(incurredOn);
  const row = await db().$transaction(async (tx) => {
    const latest = await tx.claimRequest.findMany({
      where: { requestNo: { startsWith: `${REQUEST_PREFIX.claim}-${yearMonth}-` } },
      select: { requestNo: true },
    });

    return tx.claimRequest.create({
      data: {
        requestNo: nextRequestNo(
          REQUEST_PREFIX.claim,
          yearMonth,
          highestSequence(latest.map((item) => item.requestNo)),
        ),
        staffId: staffId,
        claimTypeId: body.claimTypeId,
        incurredOn,
        // Derived sums, never typed. See the notes on the columns.
        quantity,
        // Frozen at filing, so a later rate change cannot move a decided claim.
        ratePerUnit,
        amount,
        description: body.description,
        /*
          Lines written in the same transaction as the claim, so there is never a moment where a
          claim exists with a total but no lines to account for it.
        */
        items: { create: lines },
        /*
         * A category that needs no approval is recorded as approved on submit, matching
         * `LeaveType.requiresApproval`.
         *
         * `approvedAmount` stays zero and `decidedAt` stays null, because nothing has been paid
         * and nobody signed. The claim is allowed, not settled — payment is a separate step
         * whichever way this flag is set, and conflating the two would make an auto-approved
         * category look like money already out the door.
         */
        status: type.requiresApproval ? 'pending' : 'approved',
      },
      /*
       * The line ids come back with the claim.
       *
       * The form collects a receipt per line while somebody is typing, but a receipt has to be
       * attached to a row that exists — so the upload happens immediately after this call, and
       * without the ids it would need a second round trip to discover what the lines are called.
       *
       * Ordered explicitly. The mapping back is positional: the file held against line 3 of the
       * form belongs to `items[2]`. Ids are autoincrement within the one `create` so insertion
       * order and id order already agree, but the ordering says so rather than assuming it.
       */
      include: { items: { orderBy: { id: 'asc' }, select: { id: true } } },
    });
  });

  await recordActivity({
    request,
    action: 'claim.created',
    category: 'schedule',
    detail: `${row.requestNo}: ${staff.fullName}, ${type.code}, RM ${amount.toFixed(2)}`,
  });

  return jsonSafe({
    id: row.id,
    requestNo: row.requestNo,
    amount,
    /** Tells the form whether it still has to collect a file before this can be decided. */
    receiptRequired: type.requiresReceipt,
    /** In the order the lines were sent, so the form can post each line's file against its row. */
    itemIds: row.items.map((item) => item.id),
  });
}

/** The fields of an expense. The person is not in here: the caller supplies it. */
export const expenseSubmitBody = z.object({
  categoryId: z.number().int().positive(),
  incurredOn: z.coerce.date(),
  amount: z.number().positive(),
  payee: z.string().trim().min(1).max(190),
  description: z.string().trim().min(1).max(500),
});

export type ExpenseSubmitInput = z.infer<typeof expenseSubmitBody>;

export async function submitExpense(request: FastifyRequest, staffId: number, body: ExpenseSubmitInput) {
  if (!request.user) throw unauthorized();


  const incurredOn = asDateOnly(body.incurredOn);

  const [staff, category] = await Promise.all([
    db().staff.findUnique({
      where: { id: staffId },
      select: { fullName: true, active: true },
    }),
    db().expenseCategory.findUnique({ where: { id: body.categoryId } }),
  ]);

  if (!staff) throw notFound('Staf tidak dijumpai');
  if (!staff.active) throw conflict(`${staff.fullName} tidak aktif`);
  if (!category) throw notFound('Kategori tidak dijumpai');
  if (!category.active) {
    throw conflict(`${category.name} tidak aktif. Pilih kategori yang aktif.`);
  }

  const amount = toSen(body.amount);

  const refusal = checkClaim({
    incurredOn: dateOnlyKey(incurredOn),
    today: todayKey(),
    amount,
    maxAmount: category.maxAmount === null ? null : Number(category.maxAmount),
    /*
     * An expense always needs a receipt, but it is attached after the row exists — the
     * upload needs something to attach to. So the check passes here and the decide
     * endpoint enforces it, which is the last point before money is owed.
     */
    requiresReceipt: false,
    hasReceipt: false,
    ratePerUnit: null,
    quantity: null,
  });
  if (refusal) throw conflict(claimRefusalMessage(refusal));

  const yearMonth = yearMonthOf(incurredOn);
  const row = await db().$transaction(async (tx) => {
    const latest = await tx.expenseRequest.findMany({
      where: { requestNo: { startsWith: `${REQUEST_PREFIX.expenses}-${yearMonth}-` } },
      select: { requestNo: true },
    });

    return tx.expenseRequest.create({
      data: {
        requestNo: nextRequestNo(
          REQUEST_PREFIX.expenses,
          yearMonth,
          highestSequence(latest.map((item) => item.requestNo)),
        ),
        staffId: staffId,
        categoryId: body.categoryId,
        incurredOn,
        amount,
        payee: body.payee,
        description: body.description,
        status: 'pending',
      },
    });
  });

  await recordActivity({
    request,
    action: 'expense.created',
    category: 'schedule',
    detail: `${row.requestNo}: ${staff.fullName}, ${category.code}, RM ${amount.toFixed(2)}`,
  });

  return jsonSafe({ id: row.id, requestNo: row.requestNo, amount });
}

/** Withdraws a claim nobody has decided yet. A scoped caller gets "not found" for another's. */
export async function cancelClaim(request: FastifyRequest, id: number, scope: CancelScope = {}) {
  if (!request.user) throw unauthorized();

  const existing = await db().claimRequest.findUnique({ where: { id } });
  if (!existing) throw notFound('Tuntutan tidak dijumpai');
  if (scope.staffId !== undefined && existing.staffId !== scope.staffId) {
    throw notFound('Tuntutan tidak dijumpai');
  }
  if (existing.status !== 'pending') {
    throw conflict(
      `Hanya tuntutan yang belum diputuskan boleh ditarik. Ini sudah ${existing.status}.`,
    );
  }

  await db().claimRequest.update({ where: { id }, data: { status: 'cancelled' } });
  await recordActivity({
    request,
    action: 'claim.cancelled',
    category: 'schedule',
    level: 'warn',
    detail: `${existing.requestNo} ditarik`,
  });
  return { ok: true };
}

/** Withdraws an expense nobody has decided yet. A scoped caller gets "not found" for another's. */
export async function cancelExpense(request: FastifyRequest, id: number, scope: CancelScope = {}) {
  if (!request.user) throw unauthorized();

  const existing = await db().expenseRequest.findUnique({ where: { id } });
  if (!existing) throw notFound('Permohonan perbelanjaan tidak dijumpai');
  if (scope.staffId !== undefined && existing.staffId !== scope.staffId) {
    throw notFound('Permohonan perbelanjaan tidak dijumpai');
  }
  if (existing.status !== 'pending') {
    throw conflict(
      `Hanya permohonan yang belum diputuskan boleh ditarik. Ini sudah ${existing.status}.`,
    );
  }

  await db().expenseRequest.update({ where: { id }, data: { status: 'cancelled' } });
  await recordActivity({
    request,
    action: 'expense.cancelled',
    category: 'schedule',
    level: 'warn',
    detail: `${existing.requestNo} ditarik`,
  });
  return { ok: true };
}
