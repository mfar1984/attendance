import { LABELS, type LabelKey } from '@attendance/shared';
import { Prisma } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import { requirePermission } from '../auth/plugin.js';
import type { AuthenticatedUser } from '../auth/service.js';
import { db, jsonSafe } from '../db.js';
import { capabilitiesFor } from '../devices/registry.js';
import { conflict, notFound, parseBody, unauthorized } from '../http.js';
import { importDeviceUsers, mapDeviceUser } from './resolve.js';
import {
  RosterReadingStatus,
  beginRosterReading,
  rosterReadable,
  rosterRefusalMessage,
  rosterVerdict,
  runRosterPull,
  settleAbandonedReadings,
} from './roster.js';

export async function identityRoutes(app: FastifyInstance): Promise<void> {
  /**
   * Reads a terminal's roster and builds mappings from it.
   *
   * Run when adopting a terminal that somebody else populated. Exact identifier
   * matches are paired automatically but left unconfirmed; the rest are queued
   * for review rather than guessed at.
   */
  app.post(
    '/api/devices/:id/import-users',
    { preHandler: requirePermission('staff.mapping', 'import') },
    async (request) => {
      const device = await db().device.findUnique({ where: { id: idParam(request.params) } });
      if (!device) throw notFound('Peranti tidak dijumpai');
      return jsonSafe(await importDeviceUsers(device));
    },
  );

  /**
   * Terminals, with how much of each one's roster is paired.
   *
   * The import tab's own list. It read the shell's dashboard payload before, which is another
   * screen's data: the day that endpoint is gated to its own screen, somebody who maps terminal
   * ids would be left with an import tab that lists nothing. The counts are what decide which
   * terminal to read — the one with forty ids still unpaired is the one to start with.
   */
  app.get(
    '/api/identity/devices',
    { preHandler: requirePermission('staff.mapping', 'view') },
    async () => {
      const prisma = db();
      const [devices, enrolments, unmapped] = await Promise.all([
        prisma.device.findMany({
          where: { active: true },
          orderBy: { name: 'asc' },
          select: {
            id: true,
            name: true,
            host: true,
            status: true,
            agentId: true,
            location: { select: { name: true } },
          },
        }),
        prisma.deviceEnrolment.groupBy({
          by: ['deviceId', 'confirmed'],
          _count: { _all: true },
        }),
        prisma.unmappedDeviceUser.groupBy({
          by: ['deviceId'],
          where: { dismissedAt: null },
          _count: { _all: true },
        }),
      ]);

      const paired = (deviceId: number, confirmed: boolean): number =>
        enrolments.find((row) => row.deviceId === deviceId && row.confirmed === confirmed)?._count
          ._all ?? 0;

      return jsonSafe({
        generatedAt: new Date().toISOString(),
        devices: devices.map(({ agentId, location, ...device }) => ({
          ...device,
          location: location?.name ?? null,
          viaConnector: agentId !== null,
          mapped: paired(device.id, true),
          unconfirmed: paired(device.id, false),
          unmapped: unmapped.find((row) => row.deviceId === device.id)?._count._all ?? 0,
        })),
      });
    },
  );

  /** Device identifiers awaiting a human pairing, busiest first. */
  app.get(
    '/api/identity/unmapped',
    { preHandler: requirePermission('staff.mapping', 'view') },
    async () => {
      const rows = await db().unmappedDeviceUser.findMany({
        where: { dismissedAt: null },
        // Highest scan count first: those are people clocking in every day whose
        // attendance is currently going nowhere.
        orderBy: [{ scanCount: 'desc' }, { lastSeenAt: 'desc' }],
        include: { device: { select: { id: true, name: true } } },
      });
      return jsonSafe(rows);
    },
  );

  /** Mappings that were auto-paired on import and still need a human to agree. */
  app.get(
    '/api/identity/unconfirmed',
    { preHandler: requirePermission('staff.mapping', 'view') },
    async () => {
      const rows = await db().deviceEnrolment.findMany({
        where: { confirmed: false },
        orderBy: { createdAt: 'asc' },
        include: {
          device: { select: { id: true, name: true } },
          staff: { select: { id: true, employeeNo: true, fullName: true } },
        },
      });
      return jsonSafe(rows);
    },
  );

  /**
   * Pairs a terminal identifier with a staff record.
   *
   * Also regenerates punches for scans that arrived before the mapping existed,
   * so resolving a mapping recovers the history rather than only fixing tomorrow.
   */
  app.post(
    '/api/identity/map',
    { preHandler: requirePermission('staff.mapping', 'create') },
    async (request) => {
      if (!request.user) throw unauthorized();

      const body = parseBody(
        z.object({
          deviceId: z.coerce.number().int().positive(),
          deviceEmployeeNo: z.string().trim().min(1).max(32),
          staffId: z.coerce.number().int().positive(),
        }),
        request.body,
      );

      return jsonSafe(await acceptMapping(request.user, body));
    },
  );

  /** Removes a mapping. Existing punches are kept; only future scans stop resolving. */
  app.delete(
    '/api/identity/map/:deviceId/:deviceEmployeeNo',
    { preHandler: requirePermission('staff.mapping', 'delete') },
    async (request) => {
      const params = z
        .object({
          deviceId: z.coerce.number().int().positive(),
          deviceEmployeeNo: z.string().trim().min(1).max(32),
        })
        .safeParse(request.params);
      if (!params.success) throw notFound('Pemetaan tidak dijumpai');

      await db().deviceEnrolment.deleteMany({
        where: {
          deviceId: params.data.deviceId,
          deviceEmployeeNo: params.data.deviceEmployeeNo,
        },
      });
      return { ok: true };
    },
  );

  /**
   * Staff lookup for the mapping picker.
   *
   * Returns whether each candidate already holds an identity on the terminal in
   * question, so the operator can see the clash before attempting the pairing
   * rather than after being refused.
   */
  app.get(
    '/api/identity/staff-search',
    { preHandler: requirePermission('staff.mapping', 'view') },
    async (request) => {
      const query = z
        .object({
          q: z.string().trim().max(128).default(''),
          deviceId: z.coerce.number().int().positive().optional(),
          limit: z.coerce.number().int().min(1).max(50).default(20),
        })
        .parse(request.query);

      const rows = await db().staff.findMany({
        where: {
          active: true,
          ...(query.q.length > 0
            ? {
                OR: [
                  { fullName: { contains: query.q } },
                  { employeeNo: { contains: query.q } },
                  { icNo: { contains: query.q } },
                ],
              }
            : {}),
        },
        orderBy: { fullName: 'asc' },
        take: query.limit,
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          department: { select: { name: true } },
          enrolments: query.deviceId
            ? {
                where: { deviceId: query.deviceId },
                select: { deviceEmployeeNo: true },
              }
            : false,
        },
      });

      return jsonSafe(
        rows.map(({ enrolments, ...staff }) => ({
          ...staff,
          existingDeviceEmployeeNo:
            Array.isArray(enrolments) && enrolments[0] ? enrolments[0].deviceEmployeeNo : null,
        })),
      );
    },
  );

  /**
   * Dismisses an identifier that will never belong to anybody.
   *
   * Audited on the terminal. A dismissed id stays hidden however often it scans afterwards, so a
   * dismissal made by mistake is somebody's attendance going nowhere with nothing on any screen —
   * the trail is the only place left to find who did it.
   */
  app.post(
    '/api/identity/unmapped/:id/dismiss',
    { preHandler: requirePermission('staff.mapping', 'delete') },
    async (request) => {
      if (!request.user) throw unauthorized();
      const id = idParam(request.params);

      const row = await db().unmappedDeviceUser.findUnique({
        where: { id },
        select: { deviceId: true, deviceEmployeeNo: true, dismissedAt: true },
      });
      if (!row) throw notFound('ID terminal tidak dijumpai');
      if (row.dismissedAt !== null) return { ok: true };

      await db().unmappedDeviceUser.update({
        where: { id },
        data: { dismissedAt: new Date() },
      });
      await db().auditLog.create({
        data: {
          accountId: request.user.accountId,
          actorLabel: request.user.fullName,
          action: 'update',
          entityType: 'Device',
          entityId: String(row.deviceId),
          changes: { [`#${row.deviceEmployeeNo}`]: { before: 'belum dipetakan', after: 'diketepikan' } },
        },
      });
      return { ok: true };
    },
  );

  /**
   * Every terminal identity held by one person.
   *
   * This is the view that answers "which id is this person on each door", which
   * is otherwise impossible to see once the numbers differ per unit.
   */
  app.get(
    '/api/staff/:id/identities',
    { preHandler: requirePermission('staff.directory', 'view') },
    async (request) => {
      const staffId = idParam(request.params);

      const staff = await db().staff.findUnique({
        where: { id: staffId },
        select: {
          id: true,
          employeeNo: true,
          fullName: true,
          numOfFace: true,
          numOfFp: true,
          numOfCard: true,
          enrolments: {
            include: { device: { select: { id: true, name: true, host: true, status: true } } },
          },
        },
      });
      if (!staff) throw notFound('Staf tidak dijumpai');

      return jsonSafe({
        staffId: staff.id,
        canonicalEmployeeNo: staff.employeeNo,
        fullName: staff.fullName,
        credentials: {
          face: staff.numOfFace,
          fingerprint: staff.numOfFp,
          card: staff.numOfCard,
        },
        identities: staff.enrolments.map((enrolment) => ({
          deviceId: enrolment.device.id,
          deviceName: enrolment.device.name,
          deviceStatus: enrolment.device.status,
          deviceEmployeeNo: enrolment.deviceEmployeeNo,
          confirmed: enrolment.confirmed,
          faceEnrolledAt: enrolment.faceEnrolledAt,
        })),
      });
    },
  );

  // -------------------------------------------------------------------------
  // Reading a terminal's own user list
  //
  // Gated on `staff.mapping` throughout, not on `staff.directory`. Accepting a person here writes
  // `device_enrolments`, which is that screen's table, and its existing custom `import` action
  // already means "read a terminal's roster" — so the grant somebody already holds for the mapping
  // screen is the grant this needs, and no new permission key is invented for the same decision.
  // -------------------------------------------------------------------------

  /**
   * Terminals, each with whether its user list can be read and what the last read found.
   *
   * Its own endpoint rather than extra fields on `/api/identity/devices`. That one answers "how
   * much of this terminal's roster is paired" for the mapping screen, and it reads a narrow
   * `select` of six columns — which is exactly what `capabilitiesFor` cannot work from.
   */
  app.get(
    '/api/identity/roster/devices',
    { preHandler: requirePermission('staff.mapping', 'view') },
    async () => {
      const prisma = db();

      /*
       * Read without a `select`, the way `GET /api/devices` does, and stripped on the way out.
       *
       * `capabilitiesFor` calls `driverFor`, which reads protocol, agentId, host, port, useHttps,
       * verifyTls, username, passwordEncrypted, firmware and serialNumber. A `select` that misses
       * one of those compiles, and then the driver is built from a row with holes in it — the
       * failure `tsc` does not catch. The password is removed below because nothing in the UI needs
       * it and an endpoint that emits it becomes the weak point.
       */
      const devices = await prisma.device.findMany({
        where: { active: true },
        orderBy: { name: 'asc' },
        include: { location: { select: { id: true, name: true } } },
      });

      /*
       * Abandoned attempts are settled as the list is read.
       *
       * The stale takeover inside `beginRosterReading` is reachable only by pressing read, and the
       * screen greys that control out while an attempt is pending — so a reading left behind by a
       * restart stayed "Sedang membaca" with its own recovery disabled. Settling here is what makes
       * the badge say "Bacaan gagal" with a reason and the control live again, and it repairs the
       * row for somebody who never presses read at all.
       */
      const readings = await settleAbandonedReadings(
        await prisma.deviceRosterReading.findMany({
          where: { deviceId: { in: devices.map((device) => device.id) } },
          orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        }),
      );

      /*
       * Two rows per device, reported as two things, and that is deliberate.
       *
       * A failed re-read leaves the previous reading in place — losing a list somebody is halfway
       * through accepting would make a flaky link erase work — so a device can hold a succeeded
       * reading and a newer failed or pending attempt at the same time. Collapsing them into one
       * "current reading" would make the list row read "never read, 0 people" while the detail view
       * still serves fifteen hundred, which is the screen disagreeing with itself.
       */
      const perDevice = devices.map((device) => {
        const mine = readings.filter((reading) => reading.deviceId === device.id);
        return {
          device,
          read: mine.find((reading) => reading.status === RosterReadingStatus.succeeded),
          attempt: mine[0],
        };
      });

      /*
       * One query for the whole page, before the rows are built.
       *
       * This was a count per device inside a `Promise.all`, each one preceded by a read of every
       * `device_enrolments` identifier on that terminal to build an `IN` list — about 22,500
       * identifiers and thirty counts on a fully mapped fifteen-terminal site, on a route the panel
       * polls every six seconds for as long as a read is running.
       */
      const tallies = await rosterTallies(
        perDevice.flatMap(({ read }) => (read === undefined ? [] : [read.id])),
      );

      const rows = perDevice.map(({ device, read, attempt }) => {
        const { passwordEncrypted: _omitted, location, ...row } = device;
        /** A reading every row of which has been accepted has no tally row, which is zero held. */
        const tally = read === undefined ? EMPTY_TALLY : (tallies.get(read.id) ?? EMPTY_TALLY);

        return {
          ...row,
          location: location?.name ?? null,
          viaConnector: row.agentId !== null,
          /** What this unit's driver says it can do, derived per row — see `capabilitiesFor`. */
          capabilities: capabilitiesFor(device),
          /**
           * Null when the list can be read, and `{ key, vars }` when it cannot.
           *
           * A key rather than a sentence: this is served to a list and rendered twice, as the
           * label of the disabled read action and as the table's own empty state.
           */
          readable: rosterVerdict(device),
          reading:
            read === undefined
              ? null
              : {
                  id: read.id,
                  readAt: read.readAt,
                  /** What the terminal reported, frozen. The screen renders `held`; see below. */
                  peopleRead: read.peopleRead,
                  /**
                   * What the reading still holds, which is the figure the column "Dalam senarai"
                   * shows.
                   *
                   * An accepted identifier is deleted from the reading while `peopleRead` stays at
                   * what the terminal said, so the two part company by one on every accept — and
                   * the unmapped count beside this one is derived from held rows. One row cannot
                   * carry both bases under two labels without disagreeing with itself.
                   */
                  held: tally.held,
                  unmatched: tally.held - tally.matched,
                },
          attempt:
            attempt === undefined
              ? null
              : {
                  id: attempt.id,
                  status: attempt.status,
                  startedAt: attempt.startedAt,
                  error: attempt.error,
                },
        };
      });

      return jsonSafe({ generatedAt: new Date().toISOString(), devices: rows });
    },
  );

  /**
   * Starts a read of one terminal's user list.
   *
   * Answers **200** with `pending: true` rather than 202. That is the vocabulary the rest of this
   * system already uses for a write that is recorded but not confirmed — `DeviceSyncOutcome.pending`,
   * `FaceEnrolOutcome.pending`, both rendered as `app.status.pendingTerminal` — and a status code
   * saying the same thing would be a third way to say "not yet".
   */
  app.post(
    '/api/identity/roster/:deviceId/pull',
    { preHandler: requirePermission('staff.mapping', 'import') },
    async (request) => {
      if (!request.user) throw unauthorized();

      const deviceId = deviceIdParam(request.params);
      const device = await db().device.findUnique({ where: { id: deviceId } });
      if (!device) throw notFound('Peranti tidak dijumpai');

      /*
       * Refused with a reason rather than started and left to fail.
       *
       * The label key travels in `code` and the source wording in the message, which is the
       * exception `screenLabel()` in `auth/permissions.ts` already makes: prose needs words, and a
       * screen resolves the key into the reader's own language. No reading row is created, because
       * a refusal is not an attempt and a `failed` row here would put a fault on the terminal.
       */
      const verdict = rosterReadable(device);
      if (!verdict.ok) throw conflict(rosterRefusalMessage(verdict), verdict.key);

      const claim = await beginRosterReading(device.id, request.user.accountId);
      if (!claim.ok) {
        throw conflict(
          LABELS['terminalRoster.pull.busy'],
          'terminalRoster.pull.busy' satisfies LabelKey,
        );
      }

      /*
       * Started and not awaited. The read is slower than any browser request can wait for, and
       * `runRosterPull` records its own failure rather than throwing — see its docblock for why a
       * throw here would be an unhandled rejection with nothing to catch it.
       */
      void runRosterPull(device, claim.readingId);

      return { readingId: claim.readingId, status: RosterReadingStatus.pending, pending: true };
    },
  );

  /**
   * One terminal's last read list, and whether each identifier is already somebody's.
   *
   * The dated reading, not a live view: nothing here is re-read on request. `matched` counts are
   * over the whole reading and ignore the filter, so choosing "not yet mapped" does not make the
   * other chip read as though there were none.
   */
  app.get(
    '/api/identity/roster/:deviceId',
    { preHandler: requirePermission('staff.mapping', 'view') },
    async (request) => {
      const prisma = db();
      const deviceId = deviceIdParam(request.params);

      const query = z
        .object({
          q: z.string().trim().max(128).default(''),
          /** `unmatched` is the working set: identifiers nobody has claimed yet. */
          filter: z.enum(['all', 'matched', 'unmatched']).default('all'),
          page: z.coerce.number().int().min(1).default(1),
          pageSize: z.coerce.number().int().min(1).max(200).default(25),
        })
        .parse(request.query);

      const device = await prisma.device.findUnique({
        where: { id: deviceId },
        select: { id: true, name: true, protocol: true, agentId: true },
      });
      if (!device) throw notFound('Peranti tidak dijumpai');

      const [read, newest] = await Promise.all([
        prisma.deviceRosterReading.findFirst({
          where: { deviceId, status: RosterReadingStatus.succeeded },
          orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        }),
        prisma.deviceRosterReading.findFirst({
          where: { deviceId },
          orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        }),
      ]);

      /*
       * Settled here as well as on the terminal list, because this view polls on the same field.
       *
       * Somebody who opens a terminal while its read is running would otherwise sit on a six-second
       * poll for a pull that died, with nothing on the screen ever changing. `read` is the succeeded
       * reading and cannot be pending, so only the newest attempt is offered.
       */
      const [attempt] = await settleAbandonedReadings(newest === null ? [] : [newest]);

      const attemptSummary =
        attempt === undefined
          ? null
          : {
              id: attempt.id,
              status: attempt.status,
              startedAt: attempt.startedAt,
              error: attempt.error,
            };

      if (read === null) {
        return jsonSafe({
          device,
          reading: null,
          attempt: attemptSummary,
          rows: [],
          total: 0,
          counts: { matched: 0, unmatched: 0 },
          generatedAt: new Date().toISOString(),
        });
      }

      /*
       * Every mapping on this terminal, fetched once.
       *
       * At most one row per person on the unit — fifteen hundred on a full one — and it answers
       * both the chip counts and the per-row annotation. Scoped to this device because an
       * identifier is local to a terminal: 1001 on one unit and 1001 on another are different
       * people, and matching across devices would annotate a row with a stranger's name.
       */
      const enrolments = await prisma.deviceEnrolment.findMany({
        where: { deviceId },
        select: {
          deviceEmployeeNo: true,
          confirmed: true,
          staff: { select: { id: true, employeeNo: true, fullName: true } },
        },
      });
      const byIdentifier = new Map(enrolments.map((row) => [row.deviceEmployeeNo, row]));
      const claimed = [...byIdentifier.keys()];

      const where = {
        readingId: read.id,
        ...(query.q.length > 0
          ? {
              OR: [
                { deviceEmployeeNo: { contains: query.q } },
                { deviceName: { contains: query.q } },
              ],
            }
          : {}),
        ...(query.filter === 'matched' ? { deviceEmployeeNo: { in: claimed } } : {}),
        ...(query.filter === 'unmatched' ? { deviceEmployeeNo: { notIn: claimed } } : {}),
      };

      const [people, total, matched, held] = await Promise.all([
        prisma.deviceRosterPerson.findMany({
          where,
          orderBy: [{ deviceEmployeeNo: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
        prisma.deviceRosterPerson.count({ where }),
        claimed.length === 0
          ? Promise.resolve(0)
          : prisma.deviceRosterPerson.count({
              where: { readingId: read.id, deviceEmployeeNo: { in: claimed } },
            }),
        /*
         * What the reading still holds, which is not `peopleRead` once anything has been accepted.
         *
         * `peopleRead` is frozen at what the terminal reported, and an accepted identifier is
         * deleted from the reading — so `peopleRead - matched` counts a decided row as still
         * undecided, because the row it would have been matched against is gone. One accept and
         * the chip reads one higher than the table underneath it, and higher than the same
         * terminal's row on the device list, which computes this from the rows it holds.
         *
         * Unfiltered by `q` and `filter` on purpose; `total` above is the filtered count, and a
         * chip derived from it would read zero whenever the other chip was selected.
         */
        prisma.deviceRosterPerson.count({ where: { readingId: read.id } }),
      ]);

      /** The reading's own rows minus the claimed ones — the same base `rosterTallies` uses. */
      const unmatched = held - matched;

      return jsonSafe({
        device,
        reading: {
          id: read.id,
          readAt: read.readAt,
          /** What the terminal reported, which does not move as rows are decided. */
          peopleRead: read.peopleRead,
          /**
           * What the reading still holds, and the figure this view's heading renders.
           *
           * The chips, the table and the footer are all over held rows, so a heading over
           * `peopleRead` disagreed with everything beneath it by one for every accepted
           * identifier — the title reading 201 people above a footer reading 200.
           */
          held,
          unmatched,
        },
        attempt: attemptSummary,
        rows: people.map((person) => {
          const mapping = byIdentifier.get(person.deviceEmployeeNo);
          return {
            id: person.id,
            deviceEmployeeNo: person.deviceEmployeeNo,
            /** As held on the terminal. Editable at the keypad — a hint, never a match. */
            deviceName: person.deviceName,
            numOfFace: person.numOfFace,
            numOfFp: person.numOfFp,
            numOfCard: person.numOfCard,
            /** Null when nobody has claimed this identifier on this terminal yet. */
            matched:
              mapping === undefined
                ? null
                : {
                    staffId: mapping.staff.id,
                    employeeNo: mapping.staff.employeeNo,
                    fullName: mapping.staff.fullName,
                    confirmed: mapping.confirmed,
                  },
          };
        }),
        total,
        counts: { matched, unmatched },
        generatedAt: new Date().toISOString(),
      });
    },
  );

  /**
   * Accepts one identifier from a reading as belonging to a staff record that already exists.
   *
   * Delegates to the same `acceptMapping` as `POST /api/identity/map`, so the clash refusal, the
   * punch backfill and the audit lines are the existing ones rather than a second copy that can
   * disagree with them.
   *
   * It **cannot** create a staff record. `mapDeviceUser` answers 404 for a `staffId` that does not
   * exist, and that is the whole safety property of this screen: a terminal's user list is whoever
   * somebody put on it, and turning it into staff rows unattended would invent employees out of a
   * cache. Creating somebody is the staff form's job, with a person filling it in.
   */
  app.post(
    '/api/identity/roster/:deviceId/accept',
    { preHandler: requirePermission('staff.mapping', 'create') },
    async (request) => {
      if (!request.user) throw unauthorized();

      const deviceId = deviceIdParam(request.params);
      const body = parseBody(
        z.object({
          deviceEmployeeNo: z.string().trim().min(1).max(32),
          staffId: z.coerce.number().int().positive(),
        }),
        request.body,
      );

      const result = await acceptMapping(request.user, { deviceId, ...body });

      /*
       * The accepted identifier leaves the reading, after the mapping is written.
       *
       * A reading is the list of identifiers still to be decided, so a row that has been decided
       * does not belong in it — and leaving it would invite somebody to accept it again for a
       * different person. Deleted after `acceptMapping` rather than before, so a refusal leaves the
       * row where the operator can see it.
       */
      await db().deviceRosterPerson.deleteMany({
        where: { deviceEmployeeNo: body.deviceEmployeeNo, reading: { deviceId } },
      });

      return jsonSafe(result);
    },
  );
}

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Rekod tidak dijumpai');
  return parsed.data.id;
}

function deviceIdParam(params: unknown): number {
  const parsed = z.object({ deviceId: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Peranti tidak dijumpai');
  return parsed.data.deviceId;
}

/** How much of one reading is held and how much of it is already somebody's. */
interface RosterTally {
  held: number;
  matched: number;
}

/** A reading whose rows are all gone — accepted or deleted — rather than a missing figure. */
const EMPTY_TALLY: RosterTally = { held: 0, matched: 0 };

/**
 * How many of each reading's identifiers are held, and how many are already somebody's.
 *
 * One query for every reading on the page. It was a count per device, each preceded by a read of
 * every `device_enrolments` identifier on that terminal to build an `IN` list — which on a fully
 * mapped fifteen-terminal site is roughly 22,500 identifiers and thirty counts, on a route the
 * panel polls every six seconds for as long as a read is running. A list screen must not read
 * fifteen hundred rows to draw a chip, and reading them from the other table is the same cost.
 *
 * Raw SQL because the intersection is between two tables Prisma holds no relation between: an
 * enrolment is keyed by `(deviceId, deviceEmployeeNo)` and a roster row by `(readingId,
 * deviceEmployeeNo)`, so there is nothing to `include` and no `groupBy` that spans them. Declaring
 * a relation would mean a schema change for a figure, and the identifier is deliberately not a
 * foreign key — a terminal reports whatever is on it, including ids nobody has claimed.
 *
 * The join goes through `device_roster_readings` for the device, because an identifier is local to
 * a terminal: 1001 on one unit and 1001 on another are different people, and matching an id
 * against every device's enrolments would count one as claimed because the other was.
 *
 * Table and column names are literal here, so `tsc` cannot catch a rename of either model. What
 * catches it is `scripts/test-terminal-roster.mts`, which asserts this figure through the route
 * against a reading it accepted an identifier from.
 */
async function rosterTallies(readingIds: number[]): Promise<Map<number, RosterTally>> {
  if (readingIds.length === 0) return new Map();

  /*
   * `COUNT(e.id)` rather than `COUNT(*)` on the outer join: it counts the rows that found a
   * mapping, which is what makes one pass answer both figures.
   */
  const rows = await db().$queryRaw<
    Array<{ readingId: number; held: bigint | number; matched: bigint | number }>
  >`
    SELECT p.readingId AS readingId,
           COUNT(*) AS held,
           COUNT(e.id) AS matched
      FROM device_roster_people p
      JOIN device_roster_readings r ON r.id = p.readingId
      LEFT JOIN device_enrolments e
             ON e.deviceId = r.deviceId
            AND e.deviceEmployeeNo = p.deviceEmployeeNo
     WHERE p.readingId IN (${Prisma.join(readingIds)})
     GROUP BY p.readingId
  `;

  // MySQL answers `COUNT` as BIGINT, which the driver hands over as a BigInt.
  return new Map(
    rows.map((row) => [
      Number(row.readingId),
      { held: Number(row.held), matched: Number(row.matched) },
    ]),
  );
}

/**
 * Pairs one terminal identifier with a staff record, and writes the trail.
 *
 * Shared by `POST /api/identity/map` and the roster tab's accept, which are the same decision
 * reached from two screens. A second copy would be a second set of audit lines free to drift from
 * this one — and the trail is the only place a remapping can be found afterwards, because the
 * enrolment row keeps nothing but the latest `confirmedBy`.
 */
async function acceptMapping(
  user: AuthenticatedUser,
  input: { deviceId: number; deviceEmployeeNo: string; staffId: number },
): Promise<{ enrolmentId: number; backfilled: number; noteKey: LabelKey }> {
  const prisma = db();

  const [device, previous] = await Promise.all([
    prisma.device.findUnique({ where: { id: input.deviceId }, select: { name: true } }),
    prisma.deviceEnrolment.findUnique({
      where: {
        deviceId_deviceEmployeeNo: {
          deviceId: input.deviceId,
          deviceEmployeeNo: input.deviceEmployeeNo,
        },
      },
      select: { staffId: true, confirmed: true },
    }),
  ]);
  if (!device) throw notFound('Peranti tidak dijumpai');

  const result = await mapDeviceUser({ ...input, confirmedBy: user.accountId });

  /*
   * Audited on the person, so it shows in their own history beside the face enrolment.
   *
   * A mapping decides whose attendance a terminal's scans become, and confirming one rewrites
   * past scans into punches. The enrolment row keeps only the latest `confirmedBy`, so a
   * remapping overwrote the one record of who had paired it before.
   */
  const identity = `${device.name} #${input.deviceEmployeeNo}`;
  if (previous === null || previous.staffId !== input.staffId) {
    await auditMapping(user, input.staffId, 'create', {
      [identity]: { before: null, after: 'dipetakan' },
    });
  } else if (!previous.confirmed) {
    await auditMapping(user, input.staffId, 'update', {
      [identity]: { before: 'belum disahkan', after: 'disahkan' },
    });
  }
  if (previous !== null && previous.staffId !== input.staffId) {
    await auditMapping(user, previous.staffId, 'delete', {
      [identity]: { before: 'dipetakan', after: null },
    });
  }

  /**
   * A key and its count, not a finished sentence.
   *
   * The screen renders this beside the staff name, so it has to resolve in the reader's
   * language. The count travels separately because the sentence puts it in a different
   * place in different languages.
   */
  return {
    ...result,
    noteKey: result.backfilled > 0
      ? 'mapping.confirmed.backfilled'
      : 'mapping.confirmed.nothingToBackfill',
  };
}

/**
 * One terminal identity moving on or off a person, in their own trail.
 *
 * Keyed by the terminal and its id, so the history line reads `Pintu A #1001: — → dipetakan`
 * without the screen knowing anything about mappings. The words are source-language history, as
 * every other audit value is: a record cannot be translated after the fact.
 */
async function auditMapping(
  user: AuthenticatedUser,
  staffId: number,
  action: 'create' | 'update' | 'delete',
  changes: Record<string, { before: string | null; after: string | null }>,
): Promise<void> {
  await db().auditLog.create({
    data: {
      accountId: user.accountId,
      actorLabel: user.fullName,
      action,
      entityType: 'Staff',
      entityId: String(staffId),
      changes,
    },
  });
}
