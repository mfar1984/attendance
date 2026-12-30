/**
 * Room booking.
 *
 *  - `/api/saya/bilik*`: anybody signed in books for themselves and cancels their own. Other
 *    people's bookings show as busy time only, without a title or a name: what a meeting is about
 *    is not everybody's business.
 *  - `/api/bilik/tempahan*` (`schedule.roomBookings`): the whole calendar with details; `create`
 *    books in somebody else's name, `edit` cancels anybody's.
 *  - `/api/bilik*` (`schedule.rooms`): the rooms themselves.
 *
 * A cancelled booking is kept with who cancelled it and why.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';

import { requireAuth, requirePermission } from '../auth/plugin.js';
import { can } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { BOOKING_REFUSAL_TEXT, bookingRefusal, bookingWindow, cancellable } from '../hr/rooms.js';
import { conflict, forbidden, notFound, parseBody, unauthorized } from '../http.js';
import { recordActivity } from '../logging/activity.js';
import { addDateOnlyDays, dateOnlyFromKey, timeOnDateOnly, zonedDateOnly } from '../time.js';

function userOf(request: FastifyRequest) {
  if (!request.user) throw unauthorized();
  return request.user;
}

function idParam(params: unknown, name = 'id'): number {
  const parsed = z.object({ [name]: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return (parsed.data as Record<string, number>)[name]!;
}

/**
 * A UTC `DATETIME` literal for a raw query. Prisma stores instants in UTC; the driver would
 * otherwise turn a `Date` parameter into the machine's local time.
 */
function sqlTime(value: Date): string {
  return value.toISOString().slice(0, 23).replace('T', ' ');
}

const dayKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** A range of local days as instants: from the first day's midnight to the day after the last. */
function range(from: string | undefined, to: string | undefined): { from: Date; to: Date; days: number } {
  const zone = loadEnv().ORG_TIMEZONE;
  const first = from ? dateOnlyFromKey(from) : zonedDateOnly(new Date(), zone);
  const last = to ? dateOnlyFromKey(to) : addDateOnlyDays(first, 6);
  const days = Math.round((last.getTime() - first.getTime()) / 86_400_000) + 1;
  if (days < 1 || days > 62) throw conflict('Julat tarikh mesti antara 1 dan 62 hari.');
  return { from: timeOnDateOnly(first, '00:00', zone), to: timeOnDateOnly(addDateOnlyDays(last, 1), '00:00', zone), days };
}

const rangeQuery = z.object({
  from: dayKey.optional(),
  to: dayKey.optional(),
  roomId: z.coerce.number().int().positive().optional(),
});

const ROOM_SELECT = {
  id: true,
  name: true,
  capacity: true,
  facilities: true,
  location: { select: { id: true, name: true } },
} as const;

async function activeRooms() {
  return db().room.findMany({ where: { active: true }, select: ROOM_SELECT, orderBy: { name: 'asc' } });
}

const bookingSchema = z.object({
  roomId: z.coerce.number().int().positive(),
  date: dayKey,
  start: z.string(),
  end: z.string(),
  title: z.string().trim().min(1).max(190),
  attendees: z.union([z.null(), z.coerce.number().int().min(1).max(10000)]).optional().transform((v) => v ?? null),
});

/**
 * Writes a booking unless it would overlap one already confirmed for the room.
 *
 * The room's row is locked first (`FOR UPDATE`), so every booking of one room passes through here
 * one at a time; the overlap check is itself a locking read, which sees committed rows rather than
 * the transaction's snapshot. Without the lock, two requests could both find the slot free and
 * both write.
 */
export async function createBooking(input: {
  roomId: number;
  staffId: number;
  accountId: number;
  title: string;
  attendees: number | null;
  date: string;
  start: string;
  end: string;
}) {
  const window = bookingWindow(input.date, input.start, input.end, loadEnv().ORG_TIMEZONE);
  const refusal = bookingRefusal({ start: input.start, end: input.end, ...window, now: new Date() });
  if (refusal !== null) throw conflict(BOOKING_REFUSAL_TEXT[refusal]);

  return db().$transaction(async (tx) => {
    const rooms = await tx.$queryRaw<Array<{ id: number; active: number | boolean; capacity: number | null; name: string }>>`
      SELECT id, active, capacity, name FROM rooms WHERE id = ${input.roomId} FOR UPDATE`;
    const room = rooms[0];
    if (!room || !Number(room.active)) throw notFound('Bilik tidak dijumpai atau tidak aktif.');
    if (room.capacity !== null && input.attendees !== null && input.attendees > Number(room.capacity)) {
      throw conflict(`Bilik ini memuatkan ${String(room.capacity)} orang sahaja.`);
    }
    const clash = await tx.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM room_bookings
       WHERE roomId = ${input.roomId} AND status = 'confirmed'
         AND startsAt < ${sqlTime(window.endsAt)} AND endsAt > ${sqlTime(window.startsAt)}
       LIMIT 1 FOR UPDATE`;
    if (clash.length > 0) throw conflict('Bilik ini sudah ditempah pada masa itu. Pilih masa atau bilik lain.', 'BOOKING_CLASH');
    return tx.roomBooking.create({
      data: {
        roomId: input.roomId,
        staffId: input.staffId,
        accountId: input.accountId,
        title: input.title,
        attendees: input.attendees,
        startsAt: window.startsAt,
        endsAt: window.endsAt,
      },
      select: { id: true, startsAt: true, endsAt: true, roomId: true },
    });
  });
}

const cancelSchema = z.object({ reason: z.union([z.null(), z.string().trim().max(300)]).optional() });

async function cancelBooking(request: FastifyRequest, id: number, mayCancelAny: boolean) {
  const user = userOf(request);
  const body = parseBody(cancelSchema, request.body ?? {});
  const booking = await db().roomBooking.findUnique({ where: { id }, include: { room: { select: { name: true } } } });
  if (!booking) throw notFound('Tempahan tidak dijumpai');
  if (!mayCancelAny && booking.staffId !== user.staffId) throw notFound('Tempahan tidak dijumpai');
  if (!cancellable(booking, new Date())) {
    throw conflict(booking.status === 'cancelled' ? 'Tempahan ini sudah dibatalkan.' : 'Tempahan yang sudah tamat tidak boleh dibatalkan.');
  }
  await db().roomBooking.update({
    where: { id },
    data: { status: 'cancelled', cancelledAt: new Date(), cancelledBy: user.accountId, cancelReason: body.reason ?? null },
  });
  await recordActivity({
    request,
    action: 'room.booking.cancelled',
    category: 'schedule',
    detail: `${booking.room.name}: ${booking.title}`,
  });
  return { ok: true };
}

export async function roomRoutes(app: FastifyInstance): Promise<void> {
  // -------------------------------------------------------------- self service

  app.get('/api/saya/bilik', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const query = rangeQuery.parse(request.query);
    const window = range(query.from, query.to);
    const [rooms, bookings, mine] = await Promise.all([
      activeRooms(),
      db().roomBooking.findMany({
        where: {
          status: 'confirmed',
          startsAt: { lt: window.to },
          endsAt: { gt: window.from },
          room: { active: true },
          ...(query.roomId ? { roomId: query.roomId } : {}),
        },
        select: { id: true, roomId: true, staffId: true, title: true, startsAt: true, endsAt: true, attendees: true },
        orderBy: { startsAt: 'asc' },
      }),
      db().roomBooking.findMany({
        where: { staffId: user.staffId, endsAt: { gt: new Date() } },
        include: { room: { select: { id: true, name: true } } },
        orderBy: { startsAt: 'asc' },
        take: 50,
      }),
    ]);
    return jsonSafe({
      rooms,
      from: window.from,
      to: window.to,
      // Somebody else's booking is busy time and nothing more.
      busy: bookings.map((row) =>
        row.staffId === user.staffId
          ? { id: row.id, roomId: row.roomId, startsAt: row.startsAt, endsAt: row.endsAt, mine: true, title: row.title }
          : { roomId: row.roomId, startsAt: row.startsAt, endsAt: row.endsAt, mine: false },
      ),
      mine,
    });
  });

  app.post('/api/saya/bilik', { preHandler: requireAuth }, async (request) => {
    const user = userOf(request);
    const body = parseBody(bookingSchema, request.body);
    const booking = await createBooking({ ...body, staffId: user.staffId, accountId: user.accountId });
    await recordActivity({ request, action: 'room.booking.created', category: 'schedule', detail: `#${String(booking.id)} ${body.title}` });
    return jsonSafe(booking);
  });

  app.post('/api/saya/bilik/:id/batal', { preHandler: requireAuth }, async (request) =>
    cancelBooking(request, idParam(request.params), false),
  );

  // -------------------------------------------------------------- the whole calendar

  app.get('/api/bilik/tempahan', { preHandler: requirePermission('schedule.roomBookings', 'view') }, async (request) => {
    const query = rangeQuery.extend({ cancelled: z.enum(['0', '1']).default('0') }).parse(request.query);
    const window = range(query.from, query.to);
    const [rooms, items] = await Promise.all([
      db().room.findMany({ select: { ...ROOM_SELECT, active: true }, orderBy: [{ active: 'desc' }, { name: 'asc' }] }),
      db().roomBooking.findMany({
        where: {
          startsAt: { lt: window.to },
          endsAt: { gt: window.from },
          ...(query.cancelled === '1' ? {} : { status: 'confirmed' }),
          ...(query.roomId ? { roomId: query.roomId } : {}),
        },
        include: {
          room: { select: { id: true, name: true } },
          staff: { select: { id: true, fullName: true, employeeNo: true, department: { select: { name: true } } } },
        },
        orderBy: { startsAt: 'asc' },
      }),
    ]);
    return jsonSafe({ rooms, from: window.from, to: window.to, items });
  });

  app.get('/api/bilik/staf', { preHandler: requirePermission('schedule.roomBookings', 'create') }, async (request) => {
    const query = z.object({ q: z.string().trim().max(120).default('') }).parse(request.query);
    const rows = await db().staff.findMany({
      where: { active: true, ...(query.q ? { OR: [{ fullName: { contains: query.q } }, { employeeNo: { contains: query.q } }] } : {}) },
      select: { id: true, employeeNo: true, fullName: true, department: { select: { name: true } } },
      orderBy: { fullName: 'asc' },
      take: 20,
    });
    return jsonSafe(rows);
  });

  app.post('/api/bilik/tempahan', { preHandler: requirePermission('schedule.roomBookings', 'create') }, async (request) => {
    const user = userOf(request);
    const body = parseBody(bookingSchema.extend({ staffId: z.coerce.number().int().positive().optional() }), request.body);
    const staffId = body.staffId ?? user.staffId;
    const staff = await db().staff.findFirst({ where: { id: staffId, active: true }, select: { fullName: true } });
    if (!staff) throw notFound('Staf tidak dijumpai atau tidak aktif.');
    const booking = await createBooking({ ...body, staffId, accountId: user.accountId });
    await recordActivity({
      request,
      action: 'room.booking.created',
      category: 'schedule',
      detail: `#${String(booking.id)} ${body.title} (${staff.fullName})`,
    });
    return jsonSafe(booking);
  });

  app.post('/api/bilik/tempahan/:id/batal', { preHandler: requirePermission('schedule.roomBookings', 'view') }, async (request) => {
    const user = userOf(request);
    const id = idParam(request.params);
    const booking = await db().roomBooking.findUnique({ where: { id }, select: { staffId: true } });
    if (!booking) throw notFound('Tempahan tidak dijumpai');
    const mayCancelAny = can(user, 'schedule.roomBookings', 'edit');
    if (!mayCancelAny && booking.staffId !== user.staffId) throw forbidden('Hanya pemilik tempahan atau pemegang kebenaran Ubah boleh membatalkan.');
    return cancelBooking(request, id, mayCancelAny);
  });

  // -------------------------------------------------------------- rooms

  const roomSchema = z.object({
    name: z.string().trim().min(1).max(120),
    locationId: z.union([z.null(), z.coerce.number().int().positive()]).optional().transform((v) => v ?? null),
    capacity: z.union([z.null(), z.coerce.number().int().min(1).max(10000)]).optional().transform((v) => v ?? null),
    facilities: z.union([z.null(), z.string().trim().max(300)]).optional().transform((v) => (v ? v : null)),
    active: z.boolean().default(true),
  });

  app.get('/api/bilik', { preHandler: requirePermission('schedule.rooms', 'view') }, async () => {
    const now = new Date();
    const [rooms, locations] = await Promise.all([
      db().room.findMany({
        include: {
          location: { select: { id: true, name: true } },
          _count: { select: { bookings: { where: { status: 'confirmed', endsAt: { gt: now } } } } },
        },
        orderBy: [{ active: 'desc' }, { name: 'asc' }],
      }),
      db().location.findMany({ select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    ]);
    return jsonSafe({
      items: rooms.map(({ _count, ...room }) => ({ ...room, upcoming: _count.bookings })),
      locations,
    });
  });

  async function checkRoom(body: z.infer<typeof roomSchema>, id?: number): Promise<void> {
    const clash = await db().room.findFirst({ where: { name: body.name, ...(id ? { id: { not: id } } : {}) } });
    if (clash) throw conflict('Bilik dengan nama itu sudah ada.');
    if (body.locationId !== null) {
      const location = await db().location.findUnique({ where: { id: body.locationId } });
      if (!location) throw notFound('Lokasi tidak dijumpai');
    }
  }

  app.post('/api/bilik', { preHandler: requirePermission('schedule.rooms', 'create') }, async (request) => {
    const body = parseBody(roomSchema, request.body);
    await checkRoom(body);
    const row = await db().room.create({ data: body });
    await recordActivity({ request, action: 'room.created', category: 'schedule', detail: body.name });
    return jsonSafe(row);
  });

  app.put('/api/bilik/:id', { preHandler: requirePermission('schedule.rooms', 'edit') }, async (request) => {
    const id = idParam(request.params);
    const body = parseBody(roomSchema, request.body);
    const exists = await db().room.findUnique({ where: { id } });
    if (!exists) throw notFound('Bilik tidak dijumpai');
    await checkRoom(body, id);
    const row = await db().room.update({ where: { id }, data: body });
    await recordActivity({ request, action: 'room.updated', category: 'schedule', detail: body.name });
    return jsonSafe(row);
  });

  app.delete('/api/bilik/:id', { preHandler: requirePermission('schedule.rooms', 'delete') }, async (request) => {
    const id = idParam(request.params);
    const room = await db().room.findUnique({ where: { id }, include: { _count: { select: { bookings: true } } } });
    if (!room) throw notFound('Bilik tidak dijumpai');
    if (room._count.bookings > 0) throw conflict('Bilik ini ada sejarah tempahan. Nyahaktifkan sahaja supaya rekod kekal.');
    await db().room.delete({ where: { id } });
    await recordActivity({ request, action: 'room.deleted', category: 'schedule', level: 'warn', detail: room.name });
    return { ok: true };
  });
}
