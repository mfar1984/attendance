import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAuth } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import {
  SCORE_MAX,
  checkComplete,
  checkScore,
  selfAssessmentOpen,
  weightedScore,
  type AssignmentStatus,
  type PeriodStatus,
} from '../hr/kpi.js';
import { conflict, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { dateOnlyKey } from '../time.js';
import { refusalMessage } from './kpi.js';
import { ownStaffId } from './self.js';

/**
 * A person's own KPI self-assessment.
 *
 * Only in a period where HR switched it on (`KpiPeriod.selfAssessment`, off by default). The
 * person scores each line of their own appraisal and may comment on it; the reviewer then reads
 * those answers beside their own. **The self scores never enter the total or the grade**: those
 * are still computed from the reviewer's `score` alone, in `routes/kpi.ts`.
 *
 * What the person sees is their own answers and the lines' names and weights. The reviewer's
 * scores and comments are not returned here, at any stage.
 *
 * Same session rule as `routes/self.ts`: the staff id comes from the session, and an assignment
 * that is somebody else's, or in a period that does not ask for this, answers "not found".
 */

const idParams = z.object({ id: z.coerce.number().int().positive() });

async function me(request: FastifyRequest): Promise<number> {
  if (!request.user) throw unauthorized();
  return ownStaffId(request.user.accountId);
}

/** The caller's own assignment in a self-assessment period, with its lines. */
async function ownAssignment(request: FastifyRequest) {
  const staffId = await me(request);
  const parsed = idParams.safeParse(request.params);
  if (!parsed.success) throw notFound('Penilaian tidak dijumpai');

  const row = await db().kpiAssignment.findUnique({
    where: { id: parsed.data.id },
    include: {
      period: {
        select: { code: true, name: true, status: true, dueOn: true, selfAssessment: true },
      },
      template: { select: { name: true } },
      scores: { orderBy: { sortOrder: 'asc' } },
    },
  });
  if (!row || row.staffId !== staffId || !row.period.selfAssessment) {
    throw notFound('Penilaian tidak dijumpai');
  }
  return row;
}

type OwnAssignment = Awaited<ReturnType<typeof ownAssignment>>;

function openRefusal(row: OwnAssignment) {
  return selfAssessmentOpen({
    selfAssessment: row.period.selfAssessment,
    periodStatus: row.period.status as PeriodStatus,
    assignmentStatus: row.status as AssignmentStatus,
    selfStatus: row.selfStatus,
  });
}

function selfTotal(row: OwnAssignment): number | null {
  const value = weightedScore(
    row.scores.map((score) => ({
      score: score.selfScore === null ? null : Number(score.selfScore),
      weight: Number(score.weight),
    })),
  );
  return Number.isFinite(value) ? value : null;
}

export async function selfAppraisalRoutes(app: FastifyInstance): Promise<void> {
  /** Own appraisals in periods that ask for a self-assessment, newest period first. */
  app.get('/api/saya/penilaian', { preHandler: requireAuth }, async (request) => {
    const staffId = await me(request);
    const rows = await db().kpiAssignment.findMany({
      where: { staffId, period: { selfAssessment: true } },
      orderBy: [{ period: { fromDate: 'desc' } }, { id: 'desc' }],
      include: {
        period: { select: { code: true, name: true, status: true, dueOn: true, selfAssessment: true } },
        template: { select: { name: true } },
        _count: { select: { scores: true } },
      },
    });

    return jsonSafe({
      rows: rows.map((row) => ({
        id: row.id,
        periodCode: row.period.code,
        periodName: row.period.name,
        periodStatus: row.period.status,
        dueOn: dateOnlyKey(row.period.dueOn),
        templateName: row.template.name,
        lineCount: row._count.scores,
        selfStatus: row.selfStatus,
        selfSubmittedAt: row.selfSubmittedAt?.toISOString() ?? null,
        editable:
          selfAssessmentOpen({
            selfAssessment: row.period.selfAssessment,
            periodStatus: row.period.status as PeriodStatus,
            assignmentStatus: row.status as AssignmentStatus,
            selfStatus: row.selfStatus,
          }) === null,
      })),
    });
  });

  app.get('/api/saya/penilaian/:id', { preHandler: requireAuth }, async (request) => {
    const row = await ownAssignment(request);
    const refusal = openRefusal(row);
    return jsonSafe({
      id: row.id,
      periodCode: row.period.code,
      periodName: row.period.name,
      periodStatus: row.period.status,
      dueOn: dateOnlyKey(row.period.dueOn),
      templateName: row.template.name,
      scoreMax: SCORE_MAX,
      selfStatus: row.selfStatus,
      selfSubmittedAt: row.selfSubmittedAt?.toISOString() ?? null,
      editable: refusal === null,
      /** Why it cannot be edited, as a sentence. Null while it can. */
      lockedReason: refusal === null ? null : refusalMessage(refusal),
      selfTotal: selfTotal(row),
      items: row.scores.map((score) => ({
        scoreId: score.id,
        competencyName: score.competencyName,
        description: score.description,
        weight: Number(score.weight),
        selfScore: score.selfScore === null ? null : Number(score.selfScore),
        selfComment: score.selfComment,
      })),
    });
  });

  const answers = z.object({
    scores: z
      .array(
        z.object({
          scoreId: z.number().int().positive(),
          // `null` clears a line; `z.null()` first so it is not coerced into a zero nobody gave.
          score: z.union([z.null(), z.coerce.number()]),
          comment: z.union([z.literal(''), z.string().trim().max(500)]).optional(),
        }),
      )
      .max(50),
  });

  /** Saves answers without sending them. Partial saves are expected. */
  app.put('/api/saya/penilaian/:id', { preHandler: requireAuth }, async (request) => {
    const row = await ownAssignment(request);
    const refusal = openRefusal(row);
    if (refusal) throw conflict(refusalMessage(refusal));

    const body = parseBody(answers, request.body);
    const ownLines = new Set(row.scores.map((score) => score.id));
    for (const entry of body.scores) {
      if (!ownLines.has(entry.scoreId)) {
        throw conflict('Satu markah merujuk baris yang bukan pada penilaian ini.');
      }
      if (entry.score === null) continue;
      const bad = checkScore(entry.score);
      if (bad) throw conflict(refusalMessage(bad));
    }

    await db().$transaction(async (tx) => {
      for (const entry of body.scores) {
        // Only the self columns. The reviewer's `score` and `comment` are not reachable from here.
        await tx.kpiScore.update({
          where: { id: entry.scoreId },
          data: { selfScore: entry.score, selfComment: entry.comment ? entry.comment : null },
        });
      }
      if (row.selfStatus === null) {
        await tx.kpiAssignment.update({ where: { id: row.id }, data: { selfStatus: 'draft' } });
      }
    });

    return { ok: true, saved: body.scores.length };
  });

  /** Sends the self-assessment. Every line needs a score; after this it is fixed. */
  app.post('/api/saya/penilaian/:id/hantar', { preHandler: requireAuth }, async (request) => {
    const row = await ownAssignment(request);
    const refusal = openRefusal(row);
    if (refusal) throw conflict(refusalMessage(refusal));

    const incomplete = checkComplete({
      lineCount: row.scores.length,
      scoredCount: row.scores.filter((score) => score.selfScore !== null).length,
    });
    if (incomplete) throw conflict(refusalMessage(incomplete));

    await db().kpiAssignment.update({
      where: { id: row.id },
      data: { selfStatus: 'submitted', selfSubmittedAt: new Date() },
    });

    await recordActivity({
      request,
      action: 'kpi.self.submitted',
      category: 'schedule',
      detail: `${row.period.code} · penilaian #${String(row.id)} · kendiri ${String(selfTotal(row) ?? '-')}`,
    });

    return { ok: true, selfStatus: 'submitted', selfTotal: selfTotal(row) };
  });
}
