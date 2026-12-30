/**
 * Offer letters: templates, letters, sending, and the candidate's answer link.
 *
 * Two kinds of caller:
 *  - staff with `hr.offerLetters` / `hr.offerTemplates`, through the admin routes;
 *  - a candidate holding a link, through `/api/tawaran/:token`, with no session at all.
 *
 * Nothing is mailed by itself. A letter goes out only when somebody with the `send` action presses
 * send, and then either by email through the recruitment module's email profile, or as a link shown
 * once to that person to pass on by hand.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { moduleSettings } from '../hr/approval.js';
import { textToHtml } from '../hr/email-template.js';
import {
  DEFAULT_OFFER_TEMPLATE,
  OFFER_PLACEHOLDERS,
  answerRefusal,
  checkOfferTerms,
  displayStatus,
  fillOffer,
  hashAnswerToken,
  newAnswerToken,
  offerLetterNo,
  offerPdf,
  offerSequence,
  offerVars,
  plausibleToken,
  unknownOfferPlaceholders,
  type OfferLetterFields,
  type OfferRefusal,
} from '../hr/offer-letter.js';
import { yearMonthOf } from '../hr/request-number.js';
import { HttpError, badRequest, conflict, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { sendMail } from '../notify/email.js';
import { zonedDateOnly } from '../time.js';

function today(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

const gone = (message: string, code: string): HttpError => new HttpError(410, message, code);

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Surat tidak dijumpai');
  return parsed.data.id;
}

async function organisationName(): Promise<string> {
  const row = await db().setting.findUnique({ where: { key: 'organisation.name' } });
  return typeof row?.value === 'string' ? row.value : '';
}

/**
 * The address the candidate's link points at.
 *
 * `PUBLIC_URL` when set. Otherwise the origin of the browser that pressed send: in development
 * that is the Vite page (the API's own `Host` is rewritten by the proxy), and in production it is
 * the same origin the server serves the bundle from.
 */
function publicOrigin(request: FastifyRequest): string {
  const configured = loadEnv().PUBLIC_URL;
  const candidates = [configured, request.headers.origin];
  for (const value of candidates) {
    if (typeof value !== 'string' || value.trim() === '') continue;
    try {
      return new URL(value.includes('://') ? value : `https://${value}`).origin;
    } catch {
      // try the next one
    }
  }
  const host = request.headers['x-forwarded-host'] ?? request.headers.host;
  return `${request.protocol}://${String(host)}`;
}

const REFUSAL_WORDS: Record<OfferRefusal, string> = {
  badSalary: 'Gaji ditawar mesti nombor positif, paling banyak dua tempat perpuluhan.',
  expiresBeforeToday: 'Tarikh luput tidak boleh sebelum hari ini.',
  startBeforeExpiry:
    'Tarikh mula mesti pada atau selepas tarikh luput, supaya calon sempat menjawab dahulu.',
};

const templateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  subject: z.string().trim().min(1).max(190),
  body: z.string().trim().min(1).max(20_000),
  active: z.boolean().default(true),
});

const letterSchema = z.object({
  applicantId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
  templateId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
  departmentId: z.union([z.null(), z.coerce.number().int().positive()]).optional(),
  candidateName: z.string().trim().min(1).max(190),
  candidateEmail: z.union([z.null(), z.literal(''), z.string().trim().email().max(190)]).optional(),
  position: z.string().trim().min(1).max(190),
  offeredSalary: z.coerce.number(),
  startDate: z.coerce.date(),
  expiresOn: z.coerce.date(),
  subject: z.string().trim().min(1).max(190).optional(),
  body: z.string().trim().min(1).max(20_000).optional(),
});

function assertPlaceholders(...texts: string[]): void {
  const unknown = [...new Set(texts.flatMap((text) => unknownOfferPlaceholders(text)))];
  if (unknown.length > 0) {
    throw badRequest(
      `Templat menggunakan ruang isian yang tidak dikenali: ${unknown.map((name) => `{{${name}}}`).join(', ')}. ` +
        `Yang dibenarkan: ${OFFER_PLACEHOLDERS.map((name) => `{{${name}}}`).join(', ')}.`,
    );
  }
}

type LetterRow = NonNullable<Awaited<ReturnType<typeof findLetter>>>;

function findLetter(id: number) {
  return db().offerLetter.findUnique({
    where: { id },
    include: {
      department: { select: { id: true, name: true } },
      applicant: { select: { id: true, applicantNo: true, fullName: true, status: true } },
      template: { select: { id: true, name: true } },
    },
  });
}

async function fieldsOf(letter: LetterRow): Promise<OfferLetterFields> {
  return {
    letterNo: letter.letterNo,
    candidateName: letter.candidateName,
    position: letter.position,
    department: letter.department?.name ?? null,
    offeredSalary: Number(letter.offeredSalary),
    startDate: letter.startDate,
    expiresOn: letter.expiresOn,
    issuedOn: letter.sentAt === null ? today() : zonedDateOnly(letter.sentAt, loadEnv().ORG_TIMEZONE),
    organisation: await organisationName(),
  };
}

function present(letter: LetterRow, now: Date) {
  const { tokenHash, ...rest } = letter;
  return {
    ...rest,
    offeredSalary: Number(letter.offeredSalary),
    displayStatus: displayStatus(letter.status, letter.expiresOn, now),
    // Whether a live link exists, never the hash itself.
    hasLink: tokenHash !== null && letter.status === 'sent',
  };
}

async function nextLetterNo(): Promise<string> {
  const yearMonth = yearMonthOf(new Date());
  const rows = await db().offerLetter.findMany({
    where: { letterNo: { startsWith: `ST-${yearMonth}-` } },
    select: { letterNo: true },
  });
  const highest = rows.reduce((max, row) => Math.max(max, offerSequence(row.letterNo)), 0);
  return offerLetterNo(yearMonth, highest);
}

function pdfReply(reply: import('fastify').FastifyReply, pdf: Buffer, name: string) {
  return reply
    .header('Content-Type', 'application/pdf')
    .header('Content-Disposition', `inline; filename="${name.replace(/[^A-Za-z0-9_.-]/g, '_')}.pdf"`)
    .header('Cache-Control', 'no-store')
    .send(pdf);
}

export async function offerLetterRoutes(app: FastifyInstance): Promise<void> {
  // ---------------------------------------------------------------- templates

  app.get(
    '/api/hr/offer-templates',
    { preHandler: requirePermission('hr.offerTemplates', 'view') },
    async () => {
      const rows = await db().offerLetterTemplate.findMany({ orderBy: [{ active: 'desc' }, { name: 'asc' }] });
      return jsonSafe({ items: rows, placeholders: OFFER_PLACEHOLDERS, starter: DEFAULT_OFFER_TEMPLATE });
    },
  );

  app.post(
    '/api/hr/offer-templates',
    { preHandler: requirePermission('hr.offerTemplates', 'create') },
    async (request) => {
      const body = parseBody(templateSchema, request.body);
      assertPlaceholders(body.subject, body.body);
      const row = await db().offerLetterTemplate.create({ data: body });
      await recordActivity({
        request,
        action: 'offer.template.created',
        category: 'staff',
        detail: `Templat surat tawaran: ${row.name}`,
      });
      return jsonSafe(row);
    },
  );

  app.put(
    '/api/hr/offer-templates/:id',
    { preHandler: requirePermission('hr.offerTemplates', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(templateSchema, request.body);
      assertPlaceholders(body.subject, body.body);
      const existing = await db().offerLetterTemplate.findUnique({ where: { id } });
      if (!existing) throw notFound('Templat tidak dijumpai');
      const row = await db().offerLetterTemplate.update({ where: { id }, data: body });
      await recordActivity({
        request,
        action: 'offer.template.updated',
        category: 'staff',
        detail: `Templat surat tawaran: ${row.name}`,
      });
      return jsonSafe(row);
    },
  );

  app.delete(
    '/api/hr/offer-templates/:id',
    { preHandler: requirePermission('hr.offerTemplates', 'delete') },
    async (request) => {
      const id = idParam(request.params);
      const existing = await db().offerLetterTemplate.findUnique({ where: { id } });
      if (!existing) throw notFound('Templat tidak dijumpai');
      // Letters keep their own copy of the wording, so removing the template changes no letter.
      await db().offerLetterTemplate.delete({ where: { id } });
      await recordActivity({
        request,
        action: 'offer.template.deleted',
        category: 'staff',
        detail: `Templat surat tawaran: ${existing.name}`,
      });
      return { ok: true };
    },
  );

  // ---------------------------------------------------------------- letters

  app.get(
    '/api/hr/offer-letters',
    { preHandler: requirePermission('hr.offerLetters', 'view') },
    async (request) => {
      const query = z
        .object({
          search: z.string().trim().max(120).optional(),
          status: z.enum(['draft', 'sent', 'accepted', 'declined', 'withdrawn', 'expired']).optional(),
        })
        .parse(request.query);
      const now = today();
      const rows = await db().offerLetter.findMany({
        where: {
          ...(query.search
            ? {
                OR: [
                  { candidateName: { contains: query.search } },
                  { letterNo: { contains: query.search } },
                  { position: { contains: query.search } },
                ],
              }
            : {}),
        },
        include: {
          department: { select: { id: true, name: true } },
          applicant: { select: { id: true, applicantNo: true, fullName: true, status: true } },
          template: { select: { id: true, name: true } },
        },
        orderBy: { id: 'desc' },
        take: 500,
      });
      const items = rows.map((row) => present(row, now));
      const counts: Record<string, number> = {};
      for (const item of items) counts[item.displayStatus] = (counts[item.displayStatus] ?? 0) + 1;
      return jsonSafe({
        items: query.status ? items.filter((item) => item.displayStatus === query.status) : items,
        counts,
      });
    },
  );

  /** Applicants a letter can be written for, to prefill the name, email and posting. */
  app.get(
    '/api/hr/offer-letters/candidates',
    { preHandler: requirePermission('hr.offerLetters', 'create') },
    async (request) => {
      const query = z.object({ search: z.string().trim().max(120).default('') }).parse(request.query);
      const rows = await db().jobApplicant.findMany({
        where: {
          status: { in: ['screening', 'interview', 'offered'] },
          ...(query.search
            ? { OR: [{ fullName: { contains: query.search } }, { applicantNo: { contains: query.search } }] }
            : {}),
        },
        select: {
          id: true,
          applicantNo: true,
          fullName: true,
          email: true,
          status: true,
          posting: {
            select: {
              title: true,
              salaryMin: true,
              department: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: { id: 'desc' },
        take: 20,
      });
      return jsonSafe({ items: rows });
    },
  );

  app.get(
    '/api/hr/offer-letters/:id',
    { preHandler: requirePermission('hr.offerLetters', 'view') },
    async (request) => {
      const letter = await findLetter(idParam(request.params));
      if (!letter) throw notFound('Surat tidak dijumpai');
      const fields = await fieldsOf(letter);
      const vars = offerVars(fields);
      return jsonSafe({
        ...present(letter, today()),
        rendered: { subject: fillOffer(letter.subject, vars), body: fillOffer(letter.body, vars) },
      });
    },
  );

  app.post(
    '/api/hr/offer-letters',
    { preHandler: requirePermission('hr.offerLetters', 'create') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const body = parseBody(letterSchema, request.body);
      const refusal = checkOfferTerms({ ...body, today: today() });
      if (refusal) throw badRequest(REFUSAL_WORDS[refusal]);

      let subject = body.subject;
      let text = body.body;
      if (body.templateId) {
        const template = await db().offerLetterTemplate.findUnique({ where: { id: body.templateId } });
        if (!template) throw notFound('Templat tidak dijumpai');
        subject ??= template.subject;
        text ??= template.body;
      }
      subject ??= DEFAULT_OFFER_TEMPLATE.subject;
      text ??= DEFAULT_OFFER_TEMPLATE.body;
      assertPlaceholders(subject, text);

      if (body.applicantId) {
        const applicant = await db().jobApplicant.findUnique({ where: { id: body.applicantId } });
        if (!applicant) throw notFound('Pemohon tidak dijumpai');
      }

      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          const row = await db().offerLetter.create({
            data: {
              letterNo: await nextLetterNo(),
              applicantId: body.applicantId ?? null,
              templateId: body.templateId ?? null,
              departmentId: body.departmentId ?? null,
              candidateName: body.candidateName,
              candidateEmail: body.candidateEmail || null,
              position: body.position,
              offeredSalary: body.offeredSalary,
              startDate: body.startDate,
              expiresOn: body.expiresOn,
              subject,
              body: text,
              createdBy: request.user.accountId,
            },
          });
          await recordActivity({
            request,
            action: 'offer.letter.created',
            category: 'staff',
            detail: `${row.letterNo}: ${row.candidateName}, ${row.position}`,
          });
          return jsonSafe({ id: row.id, letterNo: row.letterNo });
        } catch (cause) {
          const code = (cause as { code?: string }).code;
          if (code !== 'P2002' || attempt === 2) throw cause;
        }
      }
      throw conflict('Nombor surat bertembung. Cuba lagi.');
    },
  );

  /** Only a draft can be edited. A sent letter is what the candidate read; withdraw and rewrite. */
  app.put(
    '/api/hr/offer-letters/:id',
    { preHandler: requirePermission('hr.offerLetters', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(letterSchema, request.body);
      const existing = await db().offerLetter.findUnique({ where: { id } });
      if (!existing) throw notFound('Surat tidak dijumpai');
      if (existing.status !== 'draft') {
        throw conflict('Hanya draf boleh diubah. Surat yang sudah dihantar perlu ditarik balik dan ditulis semula.');
      }
      const refusal = checkOfferTerms({ ...body, today: today() });
      if (refusal) throw badRequest(REFUSAL_WORDS[refusal]);
      const subject = body.subject ?? existing.subject;
      const text = body.body ?? existing.body;
      assertPlaceholders(subject, text);

      const row = await db().offerLetter.update({
        where: { id },
        data: {
          applicantId: body.applicantId ?? null,
          departmentId: body.departmentId ?? null,
          candidateName: body.candidateName,
          candidateEmail: body.candidateEmail || null,
          position: body.position,
          offeredSalary: body.offeredSalary,
          startDate: body.startDate,
          expiresOn: body.expiresOn,
          subject,
          body: text,
        },
      });
      await recordActivity({
        request,
        action: 'offer.letter.updated',
        category: 'staff',
        detail: `${row.letterNo}: ${row.candidateName}`,
      });
      return { ok: true };
    },
  );

  app.delete(
    '/api/hr/offer-letters/:id',
    { preHandler: requirePermission('hr.offerLetters', 'delete') },
    async (request) => {
      const id = idParam(request.params);
      const existing = await db().offerLetter.findUnique({ where: { id } });
      if (!existing) throw notFound('Surat tidak dijumpai');
      // A letter a candidate has seen is a record of what was offered; it is withdrawn, not removed.
      if (existing.status !== 'draft') {
        throw conflict('Hanya draf boleh dipadam. Surat yang sudah dihantar kekal sebagai rekod; tarik balik jika perlu.');
      }
      await db().offerLetter.delete({ where: { id } });
      await recordActivity({
        request,
        action: 'offer.letter.deleted',
        category: 'staff',
        detail: `${existing.letterNo}: ${existing.candidateName}`,
      });
      return { ok: true };
    },
  );

  /**
   * Sends the letter, or sends it again.
   *
   * Every send makes a new token and replaces the stored hash, so a link sent earlier stops working
   * the moment a new one exists. The row is written only after the mail is accepted, so a failed
   * send leaves the letter as it was (and any earlier link still valid).
   */
  app.post(
    '/api/hr/offer-letters/:id/send',
    { preHandler: requirePermission('hr.offerLetters', 'send') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const id = idParam(request.params);
      const body = parseBody(z.object({ channel: z.enum(['email', 'manual']) }), request.body);
      const letter = await findLetter(id);
      if (!letter) throw notFound('Surat tidak dijumpai');
      if (letter.status !== 'draft' && letter.status !== 'sent') {
        throw conflict('Surat ini sudah dijawab atau ditarik balik, jadi tidak boleh dihantar lagi.');
      }
      const now = today();
      const refusal = checkOfferTerms({
        offeredSalary: Number(letter.offeredSalary),
        startDate: letter.startDate,
        expiresOn: letter.expiresOn,
        today: now,
      });
      if (refusal) throw badRequest(REFUSAL_WORDS[refusal]);

      const { token, hash } = newAnswerToken();
      const link = `${publicOrigin(request)}/tawaran/${token}`;
      let sentTo: string | null = null;

      if (body.channel === 'email') {
        if (!letter.candidateEmail) throw badRequest('Surat ini tiada alamat emel calon.');
        const settings = await moduleSettings('applicants');
        const profileKey = settings.emailProfileKey.trim();
        if (profileKey === '') {
          throw conflict(
            'Profil emel untuk Ambil Pekerja belum ditetapkan. Tetapkan di Ambil Pekerja › Tetapan, atau pilih "Salin pautan".',
          );
        }
        const fields = await fieldsOf({ ...letter, sentAt: new Date() });
        const vars = offerVars(fields);
        const text =
          `${fillOffer(letter.body, vars)}\n\n` +
          `Baca dan jawab tawaran ini (terima atau tolak) melalui pautan berikut sebelum atau pada ${vars.expiresOn}:\n${link}\n\n` +
          'Pautan ini untuk anda sahaja dan hanya boleh digunakan sekali.';
        try {
          await sendMail(profileKey, {
            to: letter.candidateEmail,
            subject: fillOffer(letter.subject, vars),
            text,
            html: textToHtml(text),
          });
        } catch (cause) {
          throw conflict(
            `Emel tidak dapat dihantar: ${cause instanceof Error ? cause.message : String(cause)}. Surat tidak ditandakan sebagai dihantar.`,
          );
        }
        sentTo = letter.candidateEmail;
      }

      await db().offerLetter.update({
        where: { id },
        data: {
          status: 'sent',
          tokenHash: hash,
          sentAt: new Date(),
          sentBy: request.user.accountId,
          sentTo,
        },
      });
      if (letter.applicantId && letter.applicant?.status !== 'hired') {
        // Recorded on the applicant too, so the pipeline shows the offer went out.
        await db().jobApplicant.updateMany({
          where: { id: letter.applicantId, status: { in: ['screening', 'interview'] } },
          data: { status: 'offered' },
        });
      }
      await recordActivity({
        request,
        action: 'offer.letter.sent',
        category: 'staff',
        detail: `${letter.letterNo}: ${body.channel === 'email' ? `emel kepada ${String(sentTo)}` : 'pautan disalin'}`,
      });
      // The link is returned only when it is to be passed on by hand; mailed links are not shown.
      return { ok: true, channel: body.channel, ...(body.channel === 'manual' ? { link } : {}) };
    },
  );

  app.post(
    '/api/hr/offer-letters/:id/withdraw',
    { preHandler: requirePermission('hr.offerLetters', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(z.object({ reason: z.string().trim().max(500).optional() }), request.body ?? {});
      const result = await db().offerLetter.updateMany({
        where: { id, status: { in: ['draft', 'sent'] } },
        data: { status: 'withdrawn', withdrawnAt: new Date(), responseNote: body.reason ?? null },
      });
      if (result.count === 0) {
        const exists = await db().offerLetter.findUnique({ where: { id }, select: { id: true } });
        if (!exists) throw notFound('Surat tidak dijumpai');
        throw conflict('Surat ini sudah dijawab atau ditarik balik.');
      }
      await recordActivity({ request, action: 'offer.letter.withdrawn', category: 'staff', detail: `Surat #${String(id)}` });
      return { ok: true };
    },
  );

  app.get(
    '/api/hr/offer-letters/:id/pdf',
    { preHandler: requirePermission('hr.offerLetters', 'view') },
    async (request, reply) => {
      const letter = await findLetter(idParam(request.params));
      if (!letter) throw notFound('Surat tidak dijumpai');
      const pdf = offerPdf({
        fields: await fieldsOf(letter),
        subject: letter.subject,
        body: letter.body,
        answer:
          letter.respondedAt && (letter.status === 'accepted' || letter.status === 'declined')
            ? {
                accepted: letter.status === 'accepted',
                on: zonedDateOnly(letter.respondedAt, loadEnv().ORG_TIMEZONE),
                note: letter.responseNote,
              }
            : null,
      });
      return pdfReply(reply, pdf, letter.letterNo);
    },
  );

  // ---------------------------------------------------------------- the candidate's link

  /*
   * No session. The token is the only credential, so every answer here is the same for a token that
   * never existed and one that was replaced: 404, without saying which. Rate-limited well below the
   * global allowance so the link space cannot be walked.
   */
  const publicLimit = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } };

  async function letterForToken(token: string) {
    if (!plausibleToken(token)) throw notFound('Pautan tidak sah.');
    const letter = await db().offerLetter.findUnique({
      where: { tokenHash: hashAnswerToken(token) },
      include: {
        department: { select: { id: true, name: true } },
        applicant: { select: { id: true, applicantNo: true, fullName: true, status: true } },
        template: { select: { id: true, name: true } },
      },
    });
    if (!letter) throw notFound('Pautan tidak sah.');
    return letter;
  }

  app.get('/api/tawaran/:token', publicLimit, async (request) => {
    const { token } = z.object({ token: z.string().max(100) }).parse(request.params);
    const letter = await letterForToken(token);
    const now = today();
    const refusal = answerRefusal(letter.status, letter.expiresOn, now);
    const organisation = await organisationName();

    // A withdrawn or lapsed offer says so and shows nothing else.
    if (refusal === 'withdrawn' || refusal === 'expired' || refusal === 'notSent') {
      return { state: refusal, organisation, letterNo: letter.letterNo };
    }
    const fields = await fieldsOf(letter);
    const vars = offerVars(fields);
    return jsonSafe({
      state: refusal === 'answered' ? letter.status : 'open',
      organisation,
      letterNo: letter.letterNo,
      candidateName: letter.candidateName,
      position: letter.position,
      department: letter.department?.name ?? null,
      offeredSalary: Number(letter.offeredSalary),
      startDate: letter.startDate,
      expiresOn: letter.expiresOn,
      respondedAt: letter.respondedAt,
      subject: fillOffer(letter.subject, vars),
      body: fillOffer(letter.body, vars),
    });
  });

  app.post('/api/tawaran/:token/jawapan', publicLimit, async (request) => {
    const { token } = z.object({ token: z.string().max(100) }).parse(request.params);
    const body = parseBody(
      z.object({ answer: z.enum(['accept', 'decline']), note: z.string().trim().max(500).optional() }),
      request.body,
    );
    const letter = await letterForToken(token);
    const refusal = answerRefusal(letter.status, letter.expiresOn, today());
    if (refusal === 'answered') throw gone('Tawaran ini sudah dijawab. Pautan hanya boleh digunakan sekali.', 'offer_used');
    if (refusal === 'withdrawn') throw gone('Tawaran ini telah ditarik balik.', 'offer_withdrawn');
    if (refusal === 'expired') throw gone('Tawaran ini sudah tamat tempoh.', 'offer_expired');
    if (refusal === 'notSent') throw notFound('Pautan tidak sah.');

    const status = body.answer === 'accept' ? 'accepted' : 'declined';
    // Conditional on the letter still being open with this very hash: two clicks, one answer.
    const result = await db().offerLetter.updateMany({
      where: { id: letter.id, status: 'sent', tokenHash: hashAnswerToken(token) },
      data: { status, respondedAt: new Date(), responseNote: body.note ?? null },
    });
    if (result.count === 0) throw gone('Tawaran ini sudah dijawab. Pautan hanya boleh digunakan sekali.', 'offer_used');

    await recordActivity({
      action: body.answer === 'accept' ? 'offer.letter.accepted' : 'offer.letter.declined',
      category: 'staff',
      actorLabel: letter.candidateName,
      detail: `${letter.letterNo}: ${status === 'accepted' ? 'diterima' : 'ditolak'} oleh calon`,
    });
    return { ok: true, state: status };
  });

  app.get('/api/tawaran/:token/pdf', publicLimit, async (request, reply) => {
    const { token } = z.object({ token: z.string().max(100) }).parse(request.params);
    const letter = await letterForToken(token);
    const refusal = answerRefusal(letter.status, letter.expiresOn, today());
    if (refusal === 'withdrawn' || refusal === 'expired' || refusal === 'notSent') {
      throw gone('Tawaran ini tidak lagi boleh dibuka.', `offer_${refusal}`);
    }
    const pdf = offerPdf({
      fields: await fieldsOf(letter),
      subject: letter.subject,
      body: letter.body,
      answer:
        letter.respondedAt && refusal === 'answered'
          ? {
              accepted: letter.status === 'accepted',
              on: zonedDateOnly(letter.respondedAt, loadEnv().ORG_TIMEZONE),
              note: letter.responseNote,
            }
          : null,
    });
    return pdfReply(reply, pdf, letter.letterNo);
  });
}
