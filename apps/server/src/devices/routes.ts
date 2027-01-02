import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

import {
  AgentStatus,
  DEVICE_LIMITS,
  DeviceProtocol,
  DeviceVendor,
  VENDOR_PROTOCOLS,
  defaultProtocolFor,
  protocolHasDriver,
  isProtocolFor,
  usesStoredCredentials,
} from '@attendance/shared';

import { requirePermission } from '../auth/plugin.js';
import { encryptSecret } from '../crypto.js';
import { db, jsonSafe } from '../db.js';
import { loadEnv } from '../env.js';
import { badRequest, conflict, forUpdate, notFound, parseBody } from '../http.js';
import { logger } from '../logger.js';
import { syncDevice } from '../sync/worker.js';
import { toHikvisionTimeZone, zoneOffsetMinutes } from '../time.js';
import { checkAllDevices, checkDevice } from './health.js';
import { CommandKind, enqueueReplacing } from './driver/commands.js';
import { capabilitiesFor, clientFor, driverFor, releaseClient } from './registry.js';
import { assertRemovable, removalForAll, removeDevice } from './removal.js';
import { serialUsedElsewhere } from '../tenant/control.js';
import { ingestLogin } from '../tenant/ingest-login.js';

const deviceInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  /**
   * Manufacturer, and the protocol to speak to it with.
   *
   * Two fields rather than one because a manufacturer can ship several transports that are
   * not interchangeable. ZKTeco alone has TA Push, AC Push, BEST and a legacy binary
   * protocol, and a SenseFace 3A supports a different subset than an older unit — so
   * collapsing them would mean a vendor choice silently deciding a protocol the hardware may
   * not speak.
   */
  vendor: z.enum([DeviceVendor.hikvision, DeviceVendor.zkteco, DeviceVendor.dahua]),
  protocol: z
    .enum([DeviceProtocol.isapi, DeviceProtocol.taPush, DeviceProtocol.dahuaCgi])
    .optional(),
  host: z.string().trim().min(1).max(190),
  port: z.coerce.number().int().min(1).max(65535).default(443),
  useHttps: z.boolean().default(true),
  verifyTls: z.boolean().default(false),
  /**
   * Credentials, required only for a protocol that authenticates with them.
   *
   * Optional here and checked against the protocol below, rather than always required. A
   * callback protocol has no credential to give: TA Push identifies a unit by its serial
   * number, so demanding a password would mean inventing one and then showing a screen that
   * claims it protects something.
   */
  username: z.string().trim().min(1).max(64).optional(),
  password: z.string().min(1).optional(),
  /**
   * The unit's own serial number, and on a callback protocol its only identity.
   *
   * Asked for rather than always discovered, because discovery runs the wrong way round here.
   * On ISAPI the health probe reads it from the unit and fills this in, so it is optional. On
   * TA Push nothing can be read — the terminal calls us — and `resolveBySerial` matches an
   * incoming scan against this column and nothing else. A row without one therefore rejects
   * every scan its own terminal sends, which the driver reports as `device.warning.noSerial`
   * while the record otherwise looks complete.
   *
   * There was no way to set it from any screen. A ZKTeco terminal added through the form could
   * not record attendance at all, and the only symptom was a degraded badge.
   */
  serialNumber: z.string().trim().min(1).max(96).optional(),
  /**
   * Which on-site connector reaches this terminal. Null means this server reaches it itself.
   *
   * Nullable rather than absent-means-direct, because on a PATCH those are different instructions:
   * an absent key leaves the assignment alone, and `null` moves the terminal back to being reached
   * from here. Without the distinction there would be no way to undo an assignment.
   */
  agentId: z.number().int().positive().nullable().optional(),
  locationId: z.number().int().positive().nullable().optional(),
  doorNo: z.coerce.number().int().min(1).default(1),
  /**
   * Whether the scheduled health sweep and the roster push consider this terminal.
   *
   * The column has existed since the first migration with nothing able to write it, so a
   * unit taken off the wall stayed in every sweep and reported offline forever — which is
   * indistinguishable from one that broke this morning, and that is the alert nobody can
   * afford to learn to ignore.
   */
  active: z.boolean().default(true),
});

/**
 * Resolves and checks the vendor/protocol pair.
 *
 * Kept as a function rather than a `superRefine` on the schema because `forUpdate` strips the
 * schema down to optional fields for the PATCH path, and a refinement written for the create
 * shape would then see an absent vendor and reject every partial edit.
 */
function resolveProtocol(vendor: DeviceVendor, protocol: string | undefined): DeviceProtocol {
  if (protocol === undefined) return defaultProtocolFor(vendor);

  if (!isProtocolFor(vendor, protocol)) {
    throw badRequest(
      `Protokol "${protocol}" tidak sah untuk ${vendor}. Pilihan: ` +
        VENDOR_PROTOCOLS[vendor].join(', '),
      'protocol',
    );
  }
  return protocol as DeviceProtocol;
}

/**
 * Refuses a terminal that cannot be reached with what was supplied.
 *
 * Checked before the row is written, because a device record with no usable credentials is one
 * that appears in the list, joins the health sweep, and reports offline forever — which is
 * indistinguishable from hardware that broke, and that is the alert nobody can afford to learn
 * to ignore.
 */
/**
 * Refuses an assignment to a connector that cannot serve the terminal.
 *
 * A revoked connector holds no credential, so it will never collect a command or post an event. A
 * terminal pointed at one is stranded in the worst way available: the reconcile worker stops
 * touching it the moment it is assigned, so nothing marks it offline and nothing explains the
 * silence. Better to refuse the assignment while somebody is looking at the form.
 *
 * A *pending* connector is allowed. Creating the connector, assigning terminals, then installing is
 * the normal order — refusing it would force the operator to do the three steps in the one sequence
 * that happens to suit the database.
 */
async function assertAgentAssignable(agentId: number | null | undefined): Promise<void> {
  if (agentId === null || agentId === undefined) return;

  const agent = await db().deviceAgent.findUnique({ where: { id: agentId } });
  if (!agent) throw badRequest('Connector tidak dijumpai.', 'agentId');

  if (agent.status === AgentStatus.revoked) {
    throw conflict(
      `Connector "${agent.name}" sudah dibatalkan, jadi ia tidak akan mengutip apa-apa. ` +
        'Daftarkannya semula atau pilih connector lain.',
    );
  }
}

/**
 * Refuses a callback terminal with no serial number.
 *
 * The serial is how a callback protocol identifies itself, so a row without one cannot be matched
 * to anything the terminal sends. Those scans are counted as coming from an unregistered terminal
 * and dropped — a unit that looks configured, answers nothing, and records nothing.
 *
 * Checked on the edit path too, so the field cannot be cleared back into that state.
 */
function assertIdentityMatchesProtocol(
  protocol: DeviceProtocol,
  serialNumber: string | null | undefined,
): void {
  if (usesStoredCredentials(protocol)) return;

  if (serialNumber === undefined || serialNumber === null || serialNumber === '') {
    throw badRequest(
      `Protokol "${protocol}" mengenali terminal melalui nombor sirinya, jadi ia diperlukan. ` +
        'Tanpa nombor siri, setiap scan yang dihantar terminal itu akan ditolak sebagai ' +
        'datang dari terminal tidak berdaftar.',
      'serialNumber',
    );
  }
}

/** One terminal per serial, named rather than left to the unique index and a 500. */
async function assertSerialFree(serialNumber: string, exceptId?: number): Promise<void> {
  const clash = await db().device.findFirst({
    where: { serialNumber, ...(exceptId === undefined ? {} : { id: { not: exceptId } }) },
    select: { name: true },
  });
  if (clash) {
    throw conflict(
      `Nombor siri ${serialNumber} sudah digunakan oleh "${clash.name}". ` +
        'Satu terminal satu nombor siri — dua rekod yang berkongsi satu siri akan ' +
        'menuntut scan yang sama.',
      'serialNumber',
    );
  }
  /*
   * Across tenants too. A terminal that calls in is placed by its serial alone, so one registered
   * twice would be refused by both: a tenant could silence another's terminal by typing its number.
   */
  if (await serialUsedElsewhere(serialNumber)) {
    throw conflict(`Nombor siri ${serialNumber} sudah didaftarkan dalam sistem ini.`, 'serialNumber');
  }
}

function assertCredentialsMatchProtocol(
  protocol: DeviceProtocol,
  credentials: { username?: string | undefined; password?: string | undefined },
  { passwordAlreadyStored = false }: { passwordAlreadyStored?: boolean } = {},
): void {
  if (!usesStoredCredentials(protocol)) return;

  if (credentials.username === undefined || credentials.username === '') {
    throw badRequest(
      `Protokol "${protocol}" memerlukan nama pengguna peranti.`,
      'username',
    );
  }
  if (!passwordAlreadyStored && (credentials.password === undefined || credentials.password === '')) {
    throw badRequest(`Protokol "${protocol}" memerlukan kata laluan peranti.`, 'password');
  }
}

export async function deviceRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    '/api/devices',
    { preHandler: requirePermission('settings.devices', 'view') },
    async () => {
      const devices = await db().device.findMany({
        orderBy: { name: 'asc' },
        include: {
          location: { select: { id: true, name: true } },
          /**
           * The connector's own state, carried on every terminal it serves.
           *
           * Needed because a terminal behind a connector that has never enrolled is not a broken
           * terminal, and `status` alone cannot say so: the reconcile worker stops touching the row
           * the moment it is assigned, so whatever `status` and `lastError` held at that moment are
           * frozen there. Without the connector's state beside it, the screen shows a stale network
           * error as though the unit were at fault.
           */
          agent: {
            select: { id: true, name: true, status: true, lastSeenAt: true, lanHost: true, lanPort: true },
          },
          syncState: true,
          _count: { select: { enrolments: true } },
        },
      });

      /**
       * Whether each row may be deleted, and what refuses it.
       *
       * Sent with the list because the control has to be greyed out with its reason already on
       * it. Offering a trash icon and answering 409 teaches the operator that the screen guesses;
       * and the reason is not something the browser can work out — it is four tables it cannot
       * see. Asked for the whole list in a fixed number of queries; see `removalForAll`.
       */
      const removal = await removalForAll(
        devices.map((row) => ({
          id: row.id,
          active: row.active,
          enrolled: row._count.enrolments,
        })),
      );

      // The stored password is never returned, not even encrypted: nothing in the
      // UI needs it, and an endpoint that emits it becomes the weak point.
      return jsonSafe(
        devices.map((row) => {
          const { passwordEncrypted: _omitted, ...device } = row;
          return {
            ...device,
            /**
             * What this unit's driver says it can do, overriding the stored column of the
             * same name.
             *
             * The editor renders its tabs from this: a tab whose every operation is absent on
             * the protocol is not drawn at all, and a control the firmware cannot perform is
             * disabled with the driver's own reason beside it. Sent on the list rather than
             * from a tab's own read, because a tab that learned its capabilities from its own
             * failed read would have to be drawn first in order to find out it should not be —
             * and the tab strip would visibly collapse a moment after the page appeared.
             *
             * Derived per row, never per protocol: `ZktecoTaPushDriver` decides face upload
             * from `device.firmware`, so two ZKTeco units on one site can legitimately answer
             * differently. See `capabilitiesFor` for why the stored column is not the source.
             */
            capabilities: capabilitiesFor(row),
            enrolled: device._count.enrolments,
            removal: removal.get(row.id) ?? { removable: false, blockers: [] },
          };
        }),
      );
    },
  );

  app.post(
    '/api/devices',
    { preHandler: requirePermission('settings.devices', 'create') },
    async (request) => {
      const body = parseBody(deviceInputSchema, request.body);

      const clash = await db().device.findFirst({ where: { host: body.host, port: body.port } });
      if (clash) throw conflict(`Peranti lain sudah menggunakan ${body.host}:${body.port}`);

      const protocol = resolveProtocol(body.vendor, body.protocol);

      /*
       * Refused here, before anything is stored. A terminal with no driver could be created,
       * was probed, failed, and then could not be removed once anything referred to it — a row
       * that does nothing and stays. Existing rows are untouched; this only stops new ones.
       */
      if (!protocolHasDriver(protocol)) {
        throw conflict(
          `Protokol "${protocol}" belum ada pemandu dalam sistem ini, jadi terminal jenis ini ` +
            'belum boleh ditambah.',
        );
      }

      assertCredentialsMatchProtocol(protocol, body);
      assertIdentityMatchesProtocol(protocol, body.serialNumber);
      if (body.serialNumber !== undefined) await assertSerialFree(body.serialNumber);
      await assertAgentAssignable(body.agentId);

      const device = await db().device.create({
        data: {
          name: body.name,
          vendor: body.vendor,
          protocol,
          host: body.host,
          port: body.port,
          useHttps: body.useHttps,
          verifyTls: body.verifyTls,
          /**
           * Null rather than an empty string for a protocol with no credentials.
           *
           * Null is a state the schema describes — "this protocol has none" — and an empty
           * string is a credential that would reach the wire, fail, and count towards the
           * firmware's lockout threshold.
           */
          username: body.username ?? null,
          passwordEncrypted:
            body.password === undefined ? null : encryptSecret(body.password),
          /**
           * Null rather than empty, for the same reason as the username.
           *
           * On ISAPI the probe below overwrites this with what the unit reports, so an operator
           * who leaves it blank gets the real value a second later. On a callback protocol it is
           * required above, because nothing will ever fill it in.
           */
          serialNumber: body.serialNumber ?? null,
          agentId: body.agentId ?? null,
          doorNo: body.doorNo,
          locationId: body.locationId ?? null,
          active: body.active,
        },
      });

      // Probed immediately so a typo in the address or credentials surfaces now
      // rather than as silently missing attendance tomorrow.
      const health = await checkDevice(device);
      return jsonSafe({ id: device.id, health });
    },
  );

  app.patch(
    '/api/devices/:id',
    { preHandler: requirePermission('settings.devices', 'edit') },
    async (request) => {
      const id = idParam(request.params);
      const body = parseBody(forUpdate(deviceInputSchema), request.body);

      const existing = await db().device.findUnique({ where: { id } });
      if (!existing) throw notFound('Peranti tidak dijumpai');

      /**
       * Vendor and protocol are fixed once the record exists.
       *
       * Not a convenience restriction. Every raw event and every ID mapping on this row was
       * produced under one protocol's semantics — `eventKey` is namespaced by it, and the
       * identifiers in `device_enrolments` are that protocol's own. Repointing the field would
       * reinterpret history rather than change a connection, and the history is the evidence
       * every attendance figure is derived from.
       *
       * The way to change a terminal's protocol is to add the new record and retire the old
       * one, which keeps both sets of events attributable to what actually produced them.
       */
      if (body.vendor !== undefined && body.vendor !== existing.vendor) {
        throw conflict(
          `Vendor tidak boleh ditukar selepas peranti dicipta (sekarang: ${existing.vendor}). ` +
            'Setiap event mentah dan pemetaan ID pada rekod ini milik vendor itu. ' +
            'Tambah rekod baharu untuk terminal baharu, dan nyahaktifkan yang lama.',
        );
      }
      if (body.protocol !== undefined && body.protocol !== existing.protocol) {
        throw conflict(
          `Protokol tidak boleh ditukar selepas peranti dicipta (sekarang: ${existing.protocol}). ` +
            'Kunci event pada rekod ini dinamaruangkan oleh protokol itu, jadi menukarnya akan ' +
            'menafsir semula sejarah dan bukan menukar sambungan.',
        );
      }

      /**
       * The same address check the create path makes.
       *
       * Two records pointing at one terminal both pull from it and both advance their
       * own cursor, so each sees roughly half the scans and neither is short in a way
       * anybody would notice.
       */
      const host = body.host ?? existing.host;
      const port = body.port ?? existing.port;
      if (host !== existing.host || port !== existing.port) {
        const clash = await db().device.findFirst({
          where: { host, port, id: { not: id } },
        });
        if (clash) throw conflict(`Peranti lain sudah menggunakan ${host}:${String(port)}`);
      }

      /**
       * Credentials re-checked against the protocol on edit, not only on create.
       *
       * Clearing a username on an ISAPI unit would leave a row that appears in the list, joins
       * the health sweep, and reports offline forever. `passwordAlreadyStored` is what lets an
       * edit leave the password field blank and keep the stored one — blank means "keep",
       * because the value is encrypted and never returned so it cannot mean "remove".
       */
      assertCredentialsMatchProtocol(
        existing.protocol as DeviceProtocol,
        {
          username: body.username ?? existing.username ?? undefined,
          password: body.password,
        },
        { passwordAlreadyStored: existing.passwordEncrypted !== null },
      );

      /*
        The serial, re-checked against the protocol so it cannot be cleared back into a row that
        rejects its own terminal's scans. An absent key keeps what is stored.
      */
      const serialNumber = body.serialNumber ?? existing.serialNumber;
      assertIdentityMatchesProtocol(existing.protocol as DeviceProtocol, serialNumber);
      if (body.serialNumber !== undefined && body.serialNumber !== existing.serialNumber) {
        await assertSerialFree(body.serialNumber, id);
      }

      await assertAgentAssignable(body.agentId);

      const device = await db().device.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.host !== undefined ? { host: body.host } : {}),
          ...(body.port !== undefined ? { port: body.port } : {}),
          ...(body.useHttps !== undefined ? { useHttps: body.useHttps } : {}),
          ...(body.verifyTls !== undefined ? { verifyTls: body.verifyTls } : {}),
          ...(body.username !== undefined ? { username: body.username } : {}),
          ...(body.password !== undefined
            ? { passwordEncrypted: encryptSecret(body.password) }
            : {}),
          ...(body.serialNumber !== undefined ? { serialNumber: body.serialNumber } : {}),
          ...(body.doorNo !== undefined ? { doorNo: body.doorNo } : {}),
          /**
           * Absent leaves the assignment alone; `null` moves the terminal back to being reached from
           * here. Both spellings are needed, which is why the field is nullable rather than
           * relying on absence to mean direct.
           */
          ...(body.agentId !== undefined ? { agentId: body.agentId } : {}),
          ...(body.locationId !== undefined ? { locationId: body.locationId } : {}),
          ...(body.active !== undefined ? { active: body.active } : {}),
        },
      });

      // The cached client holds the old address and challenge.
      await releaseClient(id);

      /**
       * Re-probed for the same reason the create path probes: a typo in the address or
       * credentials has to surface now rather than as silently missing attendance
       * tomorrow. Editing is in fact the likelier place to introduce one.
       *
       * Skipped for a terminal being deactivated. A unit taken off the wall is expected
       * to be unreachable, so probing it spends the connect timeout and then reports the
       * deactivation as if it had failed.
       */
      const health = device.active ? await checkDevice(device) : null;
      return jsonSafe({ id: device.id, health });
    },
  );

  /**
   * Removes a terminal record.
   *
   * There was no delete path for a device anywhere in the application, which meant the one stale
   * duplicate row that needed removing was removed by hand, over SSH, with raw SQL against the
   * production database. This is that operation with the checks written down.
   *
   * ## Its own grant, not `edit`
   *
   * `settings.devices:delete`. Renaming a terminal and removing its record are different jobs:
   * `edit` is handed to whoever maintains the list, and `edit` must not quietly include the one
   * action that has no undo. No existing role holds the new action until somebody grants it —
   * `can()` reads the permissions stored on the role, and nothing is a wildcard, including Super
   * Admin.
   *
   * ## Two steps
   *
   * The terminal must already be deactivated. Deactivating is reversible and visible, it takes the
   * unit out of the health sweep and the roster push, and it is the decision that actually matters;
   * this is the cleanup afterwards. Same shape as a leave type with history, and as the connector
   * delete beside it.
   *
   * The refusal is in `removal.ts`, with the per-table reasoning. Nothing here relies on the
   * cascade: that is the hazard, not the guard.
   */
  app.delete(
    '/api/devices/:id',
    { preHandler: requirePermission('settings.devices', 'delete') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));

      await assertRemovable(device);
      const swept = await removeDevice(device.id);

      /*
       * The cached driver outlives the row it was built from. Autoincrement does not reuse ids, so
       * a stale entry cannot answer for a later terminal — but it holds an open connection to an
       * address nobody maintains any more.
       */
      await releaseClient(device.id);

      /**
       * Logged at `warn`, like a password change.
       *
       * This is the only operation in the application that removes a device record, and the row is
       * gone afterwards — so this line is the only place that says it existed, what it was, and
       * what went with it.
       */
      logger().warn(
        {
          deviceId: device.id,
          // `deviceName`, not `name`: pino treats `name` as the logger's own binding, so the
          // terminal would be printed as the logger label and vanish from the fields.
          deviceName: device.name,
          host: device.host,
          serialNumber: device.serialNumber,
          swept,
        },
        'Removed a terminal',
      );

      return { ok: true, swept };
    },
  );

  app.get(
    '/api/devices/health',
    { preHandler: requirePermission('settings.devices', 'view') },
    async () => jsonSafe(await checkAllDevices()),
  );

  app.post(
    '/api/devices/:id/check',
    { preHandler: requirePermission('settings.devices', 'test') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));
      return jsonSafe(await checkDevice(device));
    },
  );

  app.post(
    '/api/devices/:id/sync',
    { preHandler: requirePermission('settings.devices', 'sync') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));
      return jsonSafe(await syncDevice(device));
    },
  );

  /**
   * Hands the terminal clock over to NTP.
   *
   * Writing the server alone is not enough: `timeMode` stays on `manual` and the
   * device keeps ignoring it, which is the state the test terminal shipped in.
   */
  app.post(
    '/api/devices/:id/clock/ntp',
    { preHandler: requirePermission('settings.devices', 'clock') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));
      const body = parseBody(
        z.object({
          host: z.string().trim().min(1).max(64),
          // Hikvision's inverted POSIX notation: CST-8:00:00 means UTC+8.
          timeZone: z.string().trim().max(64).optional(),
          intervalMinutes: z.coerce.number().int().min(1).max(10080).default(60),
        }),
        request.body,
      );

      /*
        Absent means the organisation's zone at this moment, derived from ORG_TIMEZONE.

        The default used to be the literal `CST-8:00:00`, and the health tab sent the same literal
        for every terminal it fixed — right for UTC+8 and for nowhere else, so an installation in
        another zone had its terminals moved to Malaysian time by the button meant to correct them.
        The editor still sends the terminal's own zone, which wins; an empty one — a terminal that
        reported none — falls back here rather than writing a blank zone to the unit.
      */
      const timeZone =
        body.timeZone !== undefined && body.timeZone !== ''
          ? body.timeZone
          : toHikvisionTimeZone(zoneOffsetMinutes(new Date(), loadEnv().ORG_TIMEZONE));

      const driver = driverFor(device);
      await driver.clock.configureNtp({ ...body, timeZone });

      // Read back, so the reply reports the resulting state rather than "accepted".
      const clock = await driver.clock.read();
      await db().device.update({
        where: { id: device.id },
        data: { clockDriftS: clock.driftSeconds, clockMode: clock.source },
      });

      return { driftSeconds: clock.driftSeconds, timeMode: clock.source };
    },
  );

  /** Turns off remote verification, which otherwise delays every single scan. */
  app.post(
    '/api/devices/:id/remote-check/disable',
    { preHandler: requirePermission('settings.devices', 'edit') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));
      /**
       * Still reaches for the ISAPI client directly, and deliberately so.
       *
       * Remote verification is a Hikvision concept with no neutral equivalent — no other
       * vendor here has a channel that delays every scan waiting for an external decision.
       * Giving the driver contract a method for it would put one vendor's setting into the
       * interface every vendor has to implement, which is the mistake this layer exists to
       * avoid. `clientFor` refuses a non-ISAPI unit with a message naming its protocol.
       */
      /*
       * Queued for a terminal behind a connector. This call dials the unit from here, and such a
       * unit is not reachable from here by definition — it used to fail with a timeout that read
       * as the terminal being broken. It is a setting, so it is as correct when the connector
       * collects it as it was when pressed.
       */
      if (device.agentId !== null) {
        await enqueueReplacing(device.id, CommandKind.disableRemoteCheck, 'remote-check', '{}');
        return { ok: true, pending: true };
      }

      await clientFor(device).system.disableRemoteCheck();
      return { ok: true };
    },
  );

  /**
   * Points the terminal's push notification at this server.
   *
   * Authentication is always configured. The firmware defaults to `none`, which
   * leaves anyone who can reach the endpoint able to post forged punches.
   */
  app.post(
    '/api/devices/:id/push',
    { preHandler: requirePermission('settings.devices', 'sync') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));
      const env = loadEnv();

      const body = parseBody(
        z.object({
          host: z.string().trim().min(1).max(64),
          port: z.coerce.number().int().min(1).max(65535),
          path: z.string().trim().max(DEVICE_LIMITS.ingestPathMaxLength).default('/hik/events'),
          useHttps: z.boolean().default(false),
          slot: z.coerce.number().int().min(1).max(DEVICE_LIMITS.notificationHostSlots).default(1),
        }),
        request.body,
      );

      await driverFor(device).lifecycle.configureCallback({
        ...body,
        auth: ingestLogin(),
        heartbeatSeconds: 30,
      });

      return { ok: true, configured: `${body.host}:${body.port}${body.path}` };
    },
  );

  app.get(
    '/api/devices/:id/push',
    { preHandler: requirePermission('settings.devices', 'view') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));
      // Credentials are dropped inside the driver, so no caller here can reach them.
      return driverFor(device).lifecycle.callbackTargets();
    },
  );

  /**
   * Points a terminal at its own connector's listener.
   *
   * Its own route rather than a branch inside `POST /api/devices/:id/push`, because the two take
   * genuinely different arguments. That one needs a host, a port and the ingest credentials this
   * server holds. This one must not accept a host at all: the target is the connector's own
   * listener, and only the connector knows which interface it is reachable on — it may have
   * several, and a DHCP lease can move it — and what Digest password its installer generated.
   *
   * ## Why this route had to exist
   *
   * Without it the only way to point a connector-served terminal at its connector was a
   * hand-written `curl` against the unit's ISAPI endpoint, with the Digest password copied out of
   * the installer's output. Every new site meant somebody on the LAN with a terminal password and a
   * command to assemble correctly.
   *
   * Pressing the existing Push button did not do it and could not: it writes the cloud's own ingest
   * credentials, which the connector's listener would refuse.
   */
  app.post(
    '/api/devices/:id/push/via-agent',
    { preHandler: requirePermission('settings.devices', 'sync') },
    async (request) => {
      const device = await requireDevice(idParam(request.params));

      if (device.agentId === null) {
        throw conflict(
          `"${device.name}" dicapai terus oleh pelayan ini, bukan melalui connector. Guna ` +
            'tetapan push biasa — ia menulis alamat dan kredensial pelayan ini.',
        );
      }

      const body = parseBody(
        z.object({
          slot: z.coerce.number().int().min(1).max(DEVICE_LIMITS.notificationHostSlots).default(1),
          path: z.string().trim().max(DEVICE_LIMITS.ingestPathMaxLength).default('/hik/events'),
        }),
        request.body,
      );

      /**
       * Keyed on the slot so asking twice leaves one pending change.
       *
       * The address is deliberately absent from both the payload and this reply. There is nothing
       * here for an operator to get wrong, and nothing for a log to leak.
       */
      const ack = await enqueueReplacing(
        device.id,
        CommandKind.configurePush,
        `push:${String(body.slot)}`,
        JSON.stringify({ slot: body.slot, path: body.path }),
      );

      // `WriteAck` is a union: a queued one carries the row id, an applied one does not.
      return {
        queued: true,
        commandId: ack.confirmed ? null : ack.commandId,
        slot: body.slot,
      };
    },
  );
}

async function requireDevice(id: number) {
  const device = await db().device.findUnique({ where: { id } });
  if (!device) throw notFound('Peranti tidak dijumpai');
  return device;
}

function idParam(params: unknown): number {
  const parsed = z.object({ id: z.coerce.number().int().positive() }).safeParse(params);
  if (!parsed.success) throw notFound('Peranti tidak dijumpai');
  return parsed.data.id;
}
