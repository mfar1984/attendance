/**
 * PCB suggestions for a payroll period: list, calculate, accept, override. Screen `hr.statutory`,
 * plus `hr.payrollPeriods` (edit) to write a figure onto a payslip — the grant the manual PCB entry
 * needs, so this screen is never a way round it.
 *
 * OFF unless `pcbEnabled` is on. Calculates nothing until an implementation of the LHDN
 * specification exists for the period's year (`pcbEngineFor`), and writes nothing until a person
 * accepts or overrides. Approved, paid and closed periods are refused, as the manual entry refuses
 * them, and the period row is locked while the figure is written.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { isWritable } from '../hr/payroll.js';
import { applyTaxDeduction, gatherPeriodInputs } from '../hr/statutory/pcb-run.js';
import { cleanResult, pcbDigest, pcbEngineFor } from '../hr/statutory/pcb.js';
import { pcbIsOn } from '../hr/statutory/settings.js';
import { badRequest, conflict, forbidden, notFound, parseBody } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { idParam, num, statutorySettings, userOf } from './statutory.js';

export async function statutoryPcbRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- PCB suggestions

  app.get('/api/statutory/pcb/periods', { preHandler: requirePermission('hr.statutory', 'view') }, async () => {
    const rows = await db().payrollPeriod.findMany({
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }, { id: 'desc' }],
      take: 36,
      select: { id: true, code: true, name: true, status: true, periodYear: true, periodMonth: true },
    });
    return jsonSafe({ periods: rows });
  });

  app.get('/api/statutory/pcb/periods/:id', { preHandler: requirePermission('hr.statutory', 'view') }, async (request) => {
    const id = idParam(request.params);
    const exists = await db().payrollPeriod.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw notFound('Tempoh payroll tidak dijumpai');
    const settings = await statutorySettings();
    const { period, inputs } = await gatherPeriodInputs(id);
    const payslipIds = [...inputs.keys()];
    const [payslips, suggestions] = await Promise.all([
      db().payslip.findMany({
        where: { id: { in: payslipIds } },
        select: {
          id: true,
          taxDeduction: true,
          gross: true,
          staff: { select: { employeeNo: true, fullName: true, taxNo: true } },
        },
      }),
      db().statutoryPcbSuggestion.findMany({ where: { payslipId: { in: payslipIds } } }),
    ]);
    const payslipOf = new Map(payslips.map((row) => [row.id, row]));
    const suggestionOf = new Map(suggestions.map((row) => [row.payslipId, row]));
    const engine = pcbEngineFor(period.periodYear);
    return jsonSafe({
      period,
      writable: isWritable(period.status),
      enabled: pcbIsOn(settings),
      engine: engine === null ? null : { id: engine.id, title: engine.title, source: engine.source },
      rows: [...inputs.entries()].map(([payslipId, entry]) => {
        const payslip = payslipOf.get(payslipId)!;
        const suggestion = suggestionOf.get(payslipId);
        return {
          payslipId,
          payslipNo: entry.payslipNo,
          employeeNo: payslip.staff.employeeNo,
          fullName: payslip.staff.fullName,
          taxNo: payslip.staff.taxNo,
          gross: num(payslip.gross),
          taxDeduction: num(payslip.taxDeduction),
          hasDeclaration: entry.input.declaration !== null,
          suggestion:
            suggestion === undefined
              ? null
              : {
                  id: suggestion.id,
                  amount: num(suggestion.amount),
                  status: suggestion.status,
                  decidedAmount: suggestion.decidedAmount === null ? null : num(suggestion.decidedAmount),
                  engine: suggestion.engine,
                  stale: suggestion.inputDigest !== pcbDigest(entry.input),
                  computedAt: suggestion.computedAt.toISOString(),
                  breakdown: suggestion.breakdown === null ? [] : (JSON.parse(suggestion.breakdown) as unknown),
                },
        };
      }),
    });
  });

  /** The three refusals every PCB write shares, in the order a person can act on them. */
  async function assertPcbUsable(periodYear: number, status: string, code: string): Promise<void> {
    const settings = await statutorySettings();
    if (!pcbIsOn(settings)) {
      throw conflict('Pengiraan PCB dimatikan dalam Tetapan. PCB masih boleh dimasukkan sendiri pada slip gaji.', 'pcb_disabled');
    }
    if (!isWritable(status)) {
      throw conflict(
        `Tempoh ${code} sudah "${status}". Slip gaji yang telah diluluskan, dibayar atau ditutup tidak diubah.`,
        'period_locked',
      );
    }
    if (pcbEngineFor(periodYear) === null) {
      throw conflict(
        `Pengiraan PCB bagi tahun ${String(periodYear)} belum tersedia: Spesifikasi Kaedah Pengiraan ` +
          'Berkomputer PCB LHDN belum diperoleh dan dilaksanakan. Masukkan PCB sendiri pada slip gaji.',
        'pcb_spec_pending',
      );
    }
  }

  app.post(
    '/api/statutory/pcb/periods/:id/suggest',
    { preHandler: requirePermission('hr.statutory', 'edit') },
    async (request) => {
      const user = userOf(request);
      const id = idParam(request.params);
      const exists = await db().payrollPeriod.findUnique({ where: { id }, select: { id: true } });
      if (!exists) throw notFound('Tempoh payroll tidak dijumpai');
      const { period, inputs } = await gatherPeriodInputs(id);
      await assertPcbUsable(period.periodYear, period.status, period.code);
      const engine = pcbEngineFor(period.periodYear)!;

      const existing = await db().statutoryPcbSuggestion.findMany({ where: { periodId: id } });
      const existingOf = new Map(existing.map((row) => [row.payslipId, row]));
      let computed = 0;
      let kept = 0;
      const failed: string[] = [];
      for (const [payslipId, entry] of inputs) {
        const digest = pcbDigest(entry.input);
        const previous = existingOf.get(payslipId);
        // A decision made on the same figures stands; anything else is recomputed.
        if (previous !== undefined && previous.status !== 'suggested' && previous.inputDigest === digest) {
          kept += 1;
          continue;
        }
        const result = cleanResult(engine.compute(entry.input));
        if (result === null) {
          failed.push(entry.payslipNo);
          continue;
        }
        const data = {
          staffId: entry.staffId,
          periodId: id,
          amount: result.amount,
          engine: engine.id,
          inputDigest: digest,
          breakdown: JSON.stringify(result.breakdown),
          status: 'suggested',
          decidedAmount: null,
          decidedBy: null,
          decidedAt: null,
          computedBy: user.accountId,
          computedAt: new Date(),
        };
        await db().statutoryPcbSuggestion.upsert({ where: { payslipId }, create: { payslipId, ...data }, update: data });
        computed += 1;
      }
      await recordActivity({
        request,
        action: 'statutory.pcb.suggested',
        category: 'settings',
        detail: `${period.code}: ${String(computed)} cadangan (${engine.id}), ${String(kept)} keputusan dikekalkan` +
          (failed.length > 0 ? `, ${String(failed.length)} gagal` : ''),
      });
      return jsonSafe({ computed, kept, failed });
    },
  );

  async function decide(
    request: FastifyRequest,
    id: number,
    kind: 'accepted' | 'overridden',
    amountOverride: number | null,
  ): Promise<{ amount: number }> {
    const user = userOf(request);
    // Writing the payslip needs the payslip grant too, exactly as the manual entry does.
    if (!can(user, 'hr.payrollPeriods', 'edit')) {
      throw forbidden('Menulis PCB pada slip gaji memerlukan kebenaran Ubah bagi Tempoh & Slip Gaji');
    }
    const suggestion = await db().statutoryPcbSuggestion.findUnique({ where: { id } });
    if (!suggestion) throw notFound('Cadangan PCB tidak dijumpai');
    const { period, inputs } = await gatherPeriodInputs(suggestion.periodId);
    await assertPcbUsable(period.periodYear, period.status, period.code);
    const entry = inputs.get(suggestion.payslipId);
    if (entry === undefined) throw conflict('Slip gaji ini sudah dibatalkan.', 'payslip_cancelled');
    if (kind === 'accepted' && suggestion.inputDigest !== pcbDigest(entry.input)) {
      throw conflict(
        'Angka slip gaji atau TP1/TP3 telah berubah sejak cadangan ini dikira. Kira semula dahulu.',
        'pcb_stale',
      );
    }
    const amount = kind === 'accepted' ? num(suggestion.amount) : amountOverride!;

    await db().$transaction(async (tx) => {
      // The period's row is held until the write ends, so an approval cannot slip in between the
      // check above and the payslip update.
      const locked = await tx.$queryRaw<Array<{ status: string }>>`SELECT status FROM payroll_periods WHERE id = ${period.id} FOR UPDATE`;
      if (!isWritable(locked[0]?.status ?? '')) {
        throw conflict(`Tempoh ${period.code} baru sahaja dikunci. Tiada apa ditulis.`, 'period_locked');
      }
      await applyTaxDeduction(tx, suggestion.payslipId, amount);
      await tx.statutoryPcbSuggestion.update({
        where: { id },
        data: { status: kind, decidedAmount: amount, decidedBy: user.accountId, decidedAt: new Date() },
      });
    });

    await recordActivity({
      request,
      action: kind === 'accepted' ? 'statutory.pcb.accepted' : 'statutory.pcb.overridden',
      category: 'settings',
      detail:
        `${entry.payslipNo}: PCB RM${amount.toFixed(2)}` +
        (kind === 'overridden' ? ` (cadangan RM${num(suggestion.amount).toFixed(2)})` : ''),
    });
    return { amount };
  }

  app.post(
    '/api/statutory/pcb/suggestions/:id/accept',
    { preHandler: requirePermission('hr.statutory', 'edit') },
    async (request) => jsonSafe(await decide(request, idParam(request.params), 'accepted', null)),
  );

  app.post(
    '/api/statutory/pcb/suggestions/:id/override',
    { preHandler: requirePermission('hr.statutory', 'edit') },
    async (request) => {
      const body = parseBody(z.object({ amount: z.coerce.number().min(0).max(1_000_000) }), request.body);
      if (Math.abs(Math.round(body.amount * 100) - body.amount * 100) > 1e-6) {
        throw badRequest('Amaun mesti dalam sen', 'statutory.pcb.fault.amount');
      }
      return jsonSafe(await decide(request, idParam(request.params), 'overridden', body.amount));
    },
  );

}
