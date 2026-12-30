/**
 * Training: courses (`hr.trainingCourses`), sessions and attendance (`hr.training`), certificates
 * (`hr.certificates`), a summary report, and each person's own record in Saya.
 *
 * A certificate is issued from a completed session to those marked attended, with the expiry the
 * course states; certificates from outside bodies are entered by hand. Expiry reminders are counts
 * on the bell (see `routes/alerts.ts`); nothing is mailed.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAuth, requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import {
  ATTENDANCE_STATUSES,
  SESSION_STATUSES,
  attendanceRate,
  attendanceRefusal,
  certificateExpiry,
  certificateRecipients,
  certificateState,
  daysUntil,
  parseWarnDays,
  seatsLeft,
  sessionDatesRefusal,
  type CertificateState,
} from '../hr/training.js';
import { conflict, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { addDateOnlyDays, asDateOnly, zonedDateOnly } from '../time.js';

function today(): Date {
  return zonedDateOnly(new Date(), loadEnv().ORG_TIMEZONE);
}

function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

type Tx = Parameters<Parameters<ReturnType<typeof db>['$transaction']>[0]>[0];

/** Holds the session's row until the transaction ends; a missing session is reported by the caller. */
async function lockSession(tx: Tx, id: number): Promise<void> {
  await tx.$queryRaw`SELECT id FROM training_sessions WHERE id = ${id} FOR UPDATE`;
}

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

const dateField = z.coerce.date().transform(asDateOnly);
const optionalText = (max: number) => z.union([z.null(), z.string().trim().max(max)]).optional().transform((value) => (value ? value : null));

const STAFF_REF = {
  id: true,
  employeeNo: true,
  fullName: true,
  active: true,
  department: { select: { name: true } },
} as const;

export async function certificateWarnDays(): Promise<number> {
  const row = await db().hrModuleSetting.findUnique({
    where: { module_key: { module: 'training', key: 'certificateWarnDays' } },
  });
  return parseWarnDays(row?.value);
}

/** Certificates of active staff inside the reminder window, for the bell. */
export async function expiringCertificates(staffId?: number): Promise<number> {
  const warnDays = await certificateWarnDays();
  const now = today();
  return db().staffCertificate.count({
    where: {
      expiresOn: { gte: now, lte: addDateOnlyDays(now, warnDays) },
      staff: { active: true },
      ...(staffId !== undefined ? { staffId } : {}),
    },
  });
}

function withState<T extends { expiresOn: Date | null }>(row: T, now: Date, warnDays: number) {
  return {
    ...row,
    state: certificateState(row.expiresOn, now, warnDays),
    daysLeft: row.expiresOn === null ? null : daysUntil(row.expiresOn, now),
  };
}

export async function trainingRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------- courses

  const courseSchema = z.object({
    title: z.string().trim().min(1).max(190),
    provider: optionalText(190),
    description: optionalText(4000),
    certificateMonths: z.union([z.null(), z.coerce.number().int().min(1).max(240)]).optional().transform((v) => v ?? null),
    active: z.boolean().default(true),
  });

  app.get('/api/latihan/kursus', { preHandler: requirePermission('hr.trainingCourses', 'view') }, async () => {
    const rows = await db().trainingCourse.findMany({
      orderBy: [{ active: 'desc' }, { title: 'asc' }],
      include: { _count: { select: { sessions: true, certificates: true } } },
    });
    return jsonSafe({
      items: rows.map(({ _count, ...row }) => ({ ...row, sessions: _count.sessions, certificates: _count.certificates })),
    });
  });

  app.post('/api/latihan/kursus', { preHandler: requirePermission('hr.trainingCourses', 'create') }, async (request) => {
    const body = parseBody(courseSchema, request.body);
    const row = await db().trainingCourse.create({ data: body });
    await recordActivity({ request, action: 'training.course.created', category: 'staff', detail: body.title });
    return jsonSafe(row);
  });

  app.put('/api/latihan/kursus/:id', { preHandler: requirePermission('hr.trainingCourses', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(courseSchema, request.body);
    const exists = await db().trainingCourse.findUnique({ where: { id } });
    if (!exists) throw notFound('Kursus tidak dijumpai');
    const row = await db().trainingCourse.update({ where: { id }, data: body });
    await recordActivity({ request, action: 'training.course.updated', category: 'staff', detail: body.title });
    return jsonSafe(row);
  });

  app.delete('/api/latihan/kursus/:id', { preHandler: requirePermission('hr.trainingCourses', 'delete') }, async (request) => {
    const id = idParam(request.params);
    const row = await db().trainingCourse.findUnique({ where: { id }, include: { _count: { select: { sessions: true, certificates: true } } } });
    if (!row) throw notFound('Kursus tidak dijumpai');
    if (row._count.sessions > 0 || row._count.certificates > 0) {
      throw conflict('Kursus ini sudah ada sesi atau sijil. Nyahaktifkan sahaja supaya rekod lama kekal.');
    }
    await db().trainingCourse.delete({ where: { id } });
    await recordActivity({ request, action: 'training.course.deleted', category: 'staff', level: 'warn', detail: row.title });
    return { ok: true };
  });

  // -------------------------------------------------------------- sessions

  /** Courses to schedule, on the session screen's own grant. */
  app.get('/api/latihan/sesi/pilihan', { preHandler: requirePermission('hr.training', 'view') }, async () => {
    const courses = await db().trainingCourse.findMany({
      where: { active: true },
      select: { id: true, title: true, provider: true, certificateMonths: true },
      orderBy: { title: 'asc' },
    });
    return jsonSafe({ courses });
  });

  app.get('/api/latihan/staf', { preHandler: requirePermission('hr.training', 'view') }, async (request) => {
    const query = z.object({ q: z.string().trim().max(120).default('') }).parse(request.query);
    const rows = await db().staff.findMany({
      where: { active: true, ...(query.q ? { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] } : {}) },
      select: STAFF_REF,
      orderBy: { fullName: 'asc' },
      take: 20,
    });
    return jsonSafe(rows);
  });

  const sessionQuery = z.object({
    status: z.enum(SESSION_STATUSES).optional(),
    courseId: z.coerce.number().int().positive().optional(),
    from: dateField.optional(),
    to: dateField.optional(),
  });

  app.get('/api/latihan/sesi', { preHandler: requirePermission('hr.training', 'view') }, async (request) => {
    const query = sessionQuery.parse(request.query);
    const rows = await db().trainingSession.findMany({
      where: {
        ...(query.status ? { status: query.status } : {}),
        ...(query.courseId ? { courseId: query.courseId } : {}),
        ...(query.from || query.to
          ? { startsOn: { ...(query.from ? { gte: query.from } : {}), ...(query.to ? { lte: query.to } : {}) } }
          : {}),
      },
      include: {
        course: { select: { id: true, title: true, provider: true } },
        attendees: { select: { status: true } },
        _count: { select: { certificates: true } },
      },
      orderBy: [{ startsOn: 'desc' }, { id: 'desc' }],
      take: 300,
    });
    return jsonSafe({
      items: rows.map(({ attendees, _count, ...row }) => ({
        ...row,
        registered: attendees.length,
        attended: attendees.filter((a) => a.status === 'attended').length,
        seatsLeft: seatsLeft(row.capacity, attendees.length),
        certificates: _count.certificates,
      })),
    });
  });

  const sessionSchema = z.object({
    courseId: z.coerce.number().int().positive(),
    startsOn: dateField,
    endsOn: dateField,
    location: optionalText(190),
    trainer: optionalText(190),
    capacity: z.union([z.null(), z.coerce.number().int().min(1).max(10000)]).optional().transform((v) => v ?? null),
    note: optionalText(500),
    status: z.enum(SESSION_STATUSES).default('scheduled'),
  });

  function checkDates(startsOn: Date, endsOn: Date): void {
    const refusal = sessionDatesRefusal(startsOn, endsOn);
    if (refusal === 'endBeforeStart') throw conflict('Tarikh tamat tidak boleh sebelum tarikh mula.');
    if (refusal === 'tooLong') throw conflict('Satu sesi tidak boleh melebihi 60 hari. Pecahkan kepada beberapa sesi.');
  }

  app.post('/api/latihan/sesi', { preHandler: requirePermission('hr.training', 'create') }, async (request) => {
    const body = parseBody(sessionSchema, request.body);
    checkDates(body.startsOn, body.endsOn);
    const course = await db().trainingCourse.findUnique({ where: { id: body.courseId } });
    if (!course) throw notFound('Kursus tidak dijumpai');
    const row = await db().trainingSession.create({ data: { ...body, status: 'scheduled' } });
    await recordActivity({ request, action: 'training.session.created', category: 'staff', detail: course.title });
    return jsonSafe(row);
  });

  app.put('/api/latihan/sesi/:id', { preHandler: requirePermission('hr.training', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(sessionSchema, request.body);
    checkDates(body.startsOn, body.endsOn);
    const session = await db().trainingSession.findUnique({ where: { id }, include: { _count: { select: { attendees: true } } } });
    if (!session) throw notFound('Sesi tidak dijumpai');
    if (body.capacity !== null && body.capacity < session._count.attendees) {
      throw conflict(`Had peserta tidak boleh kurang daripada ${String(session._count.attendees)} yang sudah didaftarkan.`);
    }
    if (body.status === 'completed' && asDateOnly(body.startsOn).getTime() > today().getTime()) {
      throw conflict('Sesi yang belum bermula tidak boleh ditanda selesai.');
    }
    const row = await db().trainingSession.update({ where: { id }, data: body });
    await recordActivity({ request, action: 'training.session.updated', category: 'staff', detail: `#${String(id)} ${body.status}` });
    return jsonSafe(row);
  });

  app.delete('/api/latihan/sesi/:id', { preHandler: requirePermission('hr.training', 'delete') }, async (request) => {
    const id = idParam(request.params);
    const session = await db().trainingSession.findUnique({
      where: { id },
      include: { attendees: { select: { status: true } }, _count: { select: { certificates: true } }, course: { select: { title: true } } },
    });
    if (!session) throw notFound('Sesi tidak dijumpai');
    if (session._count.certificates > 0 || session.attendees.some((a) => a.status !== 'registered')) {
      throw conflict('Sesi ini sudah ada kehadiran atau sijil. Batalkan sesi sahaja supaya rekod kekal.');
    }
    await db().trainingSession.delete({ where: { id } });
    await recordActivity({ request, action: 'training.session.deleted', category: 'staff', level: 'warn', detail: session.course.title });
    return { ok: true };
  });

  app.get('/api/latihan/sesi/:id', { preHandler: requirePermission('hr.training', 'view') }, async (request) => {
    const id = idParam(request.params);
    const session = await db().trainingSession.findUnique({
      where: { id },
      include: {
        course: { select: { id: true, title: true, provider: true, certificateMonths: true } },
        attendees: { include: { staff: { select: STAFF_REF } }, orderBy: { staff: { fullName: 'asc' } } },
        certificates: { select: { id: true, staffId: true, issuedOn: true, expiresOn: true } },
      },
    });
    if (!session) throw notFound('Sesi tidak dijumpai');
    const issued = new Set(session.certificates.map((c) => c.staffId));
    return jsonSafe({
      ...session,
      seatsLeft: seatsLeft(session.capacity, session.attendees.length),
      attendees: session.attendees.map((row) => ({ ...row, certificate: issued.has(row.staffId) })),
      pendingCertificates: certificateRecipients(session.attendees, issued).length,
      expiryPreview: certificateExpiry(session.endsOn, session.course.certificateMonths),
    });
  });

  app.post('/api/latihan/sesi/:id/peserta', { preHandler: requirePermission('hr.training', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(z.object({ staffIds: z.array(z.coerce.number().int().positive()).min(1).max(200) }), request.body);
    // The session's row is locked, so two people adding at once cannot both take the last seat.
    return db().$transaction(async (tx) => {
      await lockSession(tx, id);
      const session = await tx.trainingSession.findUnique({ where: { id }, include: { attendees: { select: { staffId: true } } } });
      if (!session) throw notFound('Sesi tidak dijumpai');
      if (session.status === 'cancelled') throw conflict('Sesi ini dibatalkan.');
      const already = new Set(session.attendees.map((a) => a.staffId));
      const fresh = [...new Set(body.staffIds)].filter((staffId) => !already.has(staffId));
      const staff = await tx.staff.findMany({ where: { id: { in: fresh }, active: true }, select: { id: true } });
      if (staff.length !== fresh.length) throw notFound('Seorang staf tidak dijumpai atau tidak aktif.');
      const left = seatsLeft(session.capacity, session.attendees.length);
      if (left !== null && fresh.length > left) throw conflict(`Hanya ${String(left)} tempat lagi dalam sesi ini.`);
      await tx.trainingAttendee.createMany({ data: fresh.map((staffId) => ({ sessionId: id, staffId })), skipDuplicates: true });
      return { added: fresh.length };
    });
  });

  app.delete('/api/latihan/sesi/:id/peserta/:staffId', { preHandler: requirePermission('hr.training', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const staffId = idParam(request.params, 'staffId');
    const certificate = await db().staffCertificate.findFirst({ where: { sessionId: id, staffId } });
    if (certificate) throw conflict('Sijil sudah dikeluarkan kepada peserta ini. Padam sijil dahulu jika ia tersilap.');
    const removed = await db().trainingAttendee.deleteMany({ where: { sessionId: id, staffId } });
    if (removed.count === 0) throw notFound('Peserta tidak dijumpai');
    return { ok: true };
  });

  const marksSchema = z.object({
    marks: z.array(z.object({ staffId: z.coerce.number().int().positive(), status: z.enum(ATTENDANCE_STATUSES) })).min(1).max(500),
  });

  app.post('/api/latihan/sesi/:id/kehadiran', { preHandler: requirePermission('hr.training', 'edit') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const body = parseBody(marksSchema, request.body);
    const session = await db().trainingSession.findUnique({ where: { id } });
    if (!session) throw notFound('Sesi tidak dijumpai');
    const now = today();
    for (const mark of body.marks) {
      const refusal = attendanceRefusal(session, mark.status, now);
      if (refusal === 'cancelled') throw conflict('Sesi ini dibatalkan; kehadiran tidak boleh ditanda.');
      if (refusal === 'notStarted') throw conflict('Sesi belum bermula; kehadiran boleh ditanda pada atau selepas tarikh mula.');
    }
    const stamp = new Date();
    await db().$transaction(
      body.marks.map((mark) =>
        db().trainingAttendee.updateMany({
          where: { sessionId: id, staffId: mark.staffId },
          data: { status: mark.status, markedBy: user.accountId, markedAt: stamp },
        }),
      ),
    );
    return { ok: true };
  });

  app.post('/api/latihan/sesi/:id/sijil', { preHandler: requirePermission('hr.certificates', 'create') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    // Locked, so a second click while the first is still writing finds the certificates already
    // there and issues nothing.
    const result = await db().$transaction(async (tx) => {
      await lockSession(tx, id);
      const session = await tx.trainingSession.findUnique({
        where: { id },
        include: { course: true, attendees: { select: { staffId: true, status: true } }, certificates: { select: { staffId: true } } },
      });
      if (!session) throw notFound('Sesi tidak dijumpai');
      if (session.status !== 'completed') throw conflict('Tanda sesi sebagai selesai dahulu, kemudian keluarkan sijil.');
      const recipients = certificateRecipients(session.attendees, session.certificates.map((c) => c.staffId));
      if (recipients.length === 0) return { session, recipients };
      const issuedOn = asDateOnly(session.endsOn);
      const expiresOn = certificateExpiry(issuedOn, session.course.certificateMonths);
      await tx.staffCertificate.createMany({
        data: recipients.map((staffId) => ({
          staffId,
          courseId: session.courseId,
          sessionId: session.id,
          title: session.course.title,
          issuer: session.course.provider,
          issuedOn,
          expiresOn,
          createdBy: user.accountId,
        })),
      });
      return { session, recipients };
    });
    const { session, recipients } = result;
    if (recipients.length === 0) return { issued: 0 };
    await recordActivity({
      request,
      action: 'training.certificates.issued',
      category: 'staff',
      detail: `${session.course.title}: ${String(recipients.length)} sijil`,
    });
    return { issued: recipients.length };
  });

  // -------------------------------------------------------------- certificates

  const certificateQuery = z.object({
    state: z.enum(['valid', 'expiring', 'expired', 'noExpiry']).optional(),
    search: z.string().trim().max(120).optional(),
    staffId: z.coerce.number().int().positive().optional(),
  });

  app.get('/api/latihan/sijil', { preHandler: requirePermission('hr.certificates', 'view') }, async (request) => {
    const query = certificateQuery.parse(request.query);
    const [warnDays, rows] = await Promise.all([
      certificateWarnDays(),
      db().staffCertificate.findMany({
        where: {
          ...(query.staffId ? { staffId: query.staffId } : {}),
          ...(query.search
            ? {
                OR: [
                  { title: { contains: query.search } },
                  { staff: { fullName: { contains: query.search } } },
                  { staff: { employeeNo: { contains: query.search } } },
                ],
              }
            : {}),
        },
        include: { staff: { select: STAFF_REF }, course: { select: { id: true, title: true } } },
        orderBy: [{ expiresOn: { sort: 'asc', nulls: 'last' } }, { id: 'desc' }],
        take: 1000,
      }),
    ]);
    const now = today();
    const all = rows.map((row) => withState(row, now, warnDays));
    const counts: Record<CertificateState, number> = { valid: 0, expiring: 0, expired: 0, noExpiry: 0 };
    for (const row of all) counts[row.state] += 1;
    return jsonSafe({ warnDays, counts, items: query.state ? all.filter((row) => row.state === query.state) : all });
  });

  const certificateSchema = z.object({
    staffId: z.coerce.number().int().positive(),
    courseId: z.union([z.null(), z.coerce.number().int().positive()]).optional().transform((v) => v ?? null),
    title: z.string().trim().min(1).max(190),
    certificateNo: optionalText(80),
    issuer: optionalText(190),
    issuedOn: dateField,
    expiresOn: z.union([z.null(), dateField]).optional().transform((v) => v ?? null),
    note: optionalText(500),
  });

  function checkCertificateDates(issuedOn: Date, expiresOn: Date | null): void {
    if (expiresOn !== null && expiresOn.getTime() < issuedOn.getTime()) {
      throw conflict('Tarikh tamat sijil tidak boleh sebelum tarikh dikeluarkan.');
    }
    if (issuedOn.getTime() > today().getTime()) throw conflict('Tarikh dikeluarkan tidak boleh pada masa hadapan.');
  }

  app.post('/api/latihan/sijil', { preHandler: requirePermission('hr.certificates', 'create') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(certificateSchema, request.body);
    checkCertificateDates(body.issuedOn, body.expiresOn);
    const staff = await db().staff.findUnique({ where: { id: body.staffId }, select: { fullName: true } });
    if (!staff) throw notFound('Staf tidak dijumpai');
    const row = await db().staffCertificate.create({ data: { ...body, createdBy: user.accountId } });
    await recordActivity({ request, action: 'training.certificate.created', category: 'staff', detail: `${staff.fullName}: ${body.title}` });
    return jsonSafe(row);
  });

  app.put('/api/latihan/sijil/:id', { preHandler: requirePermission('hr.certificates', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(certificateSchema, request.body);
    checkCertificateDates(body.issuedOn, body.expiresOn);
    const exists = await db().staffCertificate.findUnique({ where: { id } });
    if (!exists) throw notFound('Sijil tidak dijumpai');
    // The holder does not change: a certificate entered against the wrong person is deleted and
    // entered again, so the record never says one person held another's certificate.
    if (exists.staffId !== body.staffId) throw conflict('Pemegang sijil tidak boleh ditukar. Padam dan masukkan semula.');
    const row = await db().staffCertificate.update({ where: { id }, data: body });
    await recordActivity({ request, action: 'training.certificate.updated', category: 'staff', detail: `#${String(id)} ${body.title}` });
    return jsonSafe(row);
  });

  app.delete('/api/latihan/sijil/:id', { preHandler: requirePermission('hr.certificates', 'delete') }, async (request) => {
    const id = idParam(request.params);
    const row = await db().staffCertificate.findUnique({ where: { id }, include: { staff: { select: { fullName: true } } } });
    if (!row) throw notFound('Sijil tidak dijumpai');
    await db().staffCertificate.delete({ where: { id } });
    await recordActivity({ request, action: 'training.certificate.deleted', category: 'staff', level: 'warn', detail: `${row.staff.fullName}: ${row.title}` });
    return { ok: true };
  });

  app.get('/api/latihan/tetapan', { preHandler: requirePermission('hr.certificates', 'view') }, async () => ({
    warnDays: await certificateWarnDays(),
  }));

  app.put('/api/latihan/tetapan', { preHandler: requirePermission('hr.certificates', 'edit') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(z.object({ warnDays: z.coerce.number().int().min(1).max(365) }), request.body);
    await db().hrModuleSetting.upsert({
      where: { module_key: { module: 'training', key: 'certificateWarnDays' } },
      create: { module: 'training', key: 'certificateWarnDays', value: String(body.warnDays), updatedBy: user.accountId },
      update: { value: String(body.warnDays), updatedBy: user.accountId },
    });
    await recordActivity({ request, action: 'training.settings.updated', category: 'staff', detail: `${String(body.warnDays)} hari` });
    return { warnDays: body.warnDays };
  });

  // -------------------------------------------------------------- report

  app.get('/api/latihan/laporan', { preHandler: requirePermission('hr.training', 'view') }, async (request) => {
    const user = userOf(request);
    const now = today();
    const query = z.object({ from: dateField.optional(), to: dateField.optional() }).parse(request.query);
    const from = query.from ?? new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    const to = query.to ?? new Date(Date.UTC(now.getUTCFullYear(), 11, 31));
    const sessions = await db().trainingSession.findMany({
      where: { startsOn: { gte: from, lte: to }, status: { not: 'cancelled' } },
      include: { course: { select: { id: true, title: true } }, attendees: { select: { status: true, staffId: true } } },
    });

    const byCourse = new Map<number, { courseId: number; title: string; sessions: number; rows: Array<{ status: string }>; people: Set<number> }>();
    for (const session of sessions) {
      const entry = byCourse.get(session.courseId) ?? { courseId: session.courseId, title: session.course.title, sessions: 0, rows: [], people: new Set<number>() };
      entry.sessions += 1;
      entry.rows.push(...session.attendees);
      for (const attendee of session.attendees) if (attendee.status === 'attended') entry.people.add(attendee.staffId);
      byCourse.set(session.courseId, entry);
    }
    const count = (rows: Array<{ status: string }>, status: string) => rows.filter((row) => row.status === status).length;
    const courses = [...byCourse.values()]
      .map((entry) => ({
        courseId: entry.courseId,
        title: entry.title,
        sessions: entry.sessions,
        registered: entry.rows.length,
        attended: count(entry.rows, 'attended'),
        absent: count(entry.rows, 'absent'),
        excused: count(entry.rows, 'excused'),
        rate: attendanceRate(entry.rows),
        people: entry.people.size,
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
    const everyone = sessions.flatMap((session) => session.attendees);
    const totals = {
      sessions: sessions.length,
      registered: everyone.length,
      attended: count(everyone, 'attended'),
      rate: attendanceRate(everyone),
      people: new Set(everyone.filter((row) => row.status === 'attended').map((row) => row.staffId)).size,
    };

    let certificates: Record<CertificateState, number> | null = null;
    if (can(user, 'hr.certificates', 'view')) {
      const warnDays = await certificateWarnDays();
      const rows = await db().staffCertificate.findMany({ where: { staff: { active: true } }, select: { expiresOn: true } });
      certificates = { valid: 0, expiring: 0, expired: 0, noExpiry: 0 };
      for (const row of rows) certificates[certificateState(row.expiresOn, now, warnDays)] += 1;
    }
    return jsonSafe({ from, to, courses, totals, certificates });
  });

  // -------------------------------------------------------------- self service

  app.get('/api/saya/latihan', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const now = today();
    const [warnDays, sessions, certificates] = await Promise.all([
      certificateWarnDays(),
      db().trainingAttendee.findMany({
        where: { staffId: user.staffId },
        include: {
          session: {
            select: {
              id: true,
              startsOn: true,
              endsOn: true,
              location: true,
              trainer: true,
              status: true,
              course: { select: { title: true, provider: true } },
            },
          },
        },
        orderBy: { session: { startsOn: 'desc' } },
      }),
      db().staffCertificate.findMany({
        where: { staffId: user.staffId },
        select: { id: true, title: true, certificateNo: true, issuer: true, issuedOn: true, expiresOn: true },
        orderBy: [{ expiresOn: { sort: 'asc', nulls: 'last' } }, { issuedOn: 'desc' }],
      }),
    ]);
    return jsonSafe({
      warnDays,
      sessions: sessions.map((row) => ({ ...row.session, sessionStatus: row.session.status, status: row.status })),
      certificates: certificates.map((row) => withState(row, now, warnDays)),
    });
  });
}
