import { HikvisionClient } from '@attendance/hik-isapi';
import { DeviceProtocol, type AgentDeviceAssignment } from '@attendance/shared';
import { HikvisionDriver, type TerminalDriver } from '@attendance/terminal-drivers';

import { logger } from './logging.js';
import type { CachedIdentity } from './spool.js';

/**
 * The terminals this connector serves, and one long-lived driver per terminal.
 *
 * The roster arrives with every heartbeat rather than being configured locally. That means a
 * terminal added, moved or re-credentialled on the devices screen reaches the site without
 * anybody visiting it — and it means there is one place where the answer lives, so a connector
 * and the cloud cannot hold different ideas about which units exist.
 *
 * ## Driver caching is not an optimisation
 *
 * Each driver holds a cached Digest challenge, a connection pool, a serialised request queue and
 * the local lockout gate. Losing that gate is how a loop over five thousand staff locks an
 * operator out of their own door controller, because this firmware locks the account for thirty
 * minutes after a handful of refused credentials. So drivers are kept and only rebuilt when the
 * connection details actually change — which is the same reason, and the same fingerprint, as
 * the server's own registry.
 */

interface Entry {
  assignment: AgentDeviceAssignment;
  /**
   * Null for a protocol the connector does not dial.
   *
   * TA Push has the terminal collecting its own work, so there is genuinely nothing to call — and
   * a stub driver that rejected every method would be a lie with a shape, which the puller and
   * the snapshot sweep would both have to interrogate anyway. Null says it once.
   */
  driver: TerminalDriver | null;
  fingerprint: string;
}

/**
 * Where the identity half of the roster is remembered between restarts.
 *
 * An interface rather than the `Spool` itself, so this module can be exercised without a database
 * and so the dependency points the right way: the roster knows it has somewhere to persist, not
 * what that somewhere is.
 */
export interface RosterCache {
  saveRosterIdentity(entries: readonly CachedIdentity[]): void;
  cachedRosterIdentity(): CachedIdentity[];
}

/** Enough to attribute a push to a device. Never enough to reach one. */
export interface Attribution {
  deviceId: number;
  serialNumber: string | null;
  /** True when this came from the cache rather than from a live roster. */
  cached: boolean;
}

export class Roster {
  private entries = new Map<number, Entry>();

  /**
   * The last roster the cloud reported, identity only.
   *
   * Consulted for attribution when the live roster has no answer, which is the state a connector
   * boots into when the cloud is unreachable. Without it the listener refuses every push — and
   * this firmware never resends, so the scan is gone rather than late.
   */
  private cached = new Map<number, CachedIdentity>();

  /**
   * @param cache Where to remember identities. Optional so a caller that genuinely has no state
   * directory — a test, a dry run — still works, rather than being forced to invent one.
   */
  constructor(private readonly cache?: RosterCache) {
    if (!cache) return;

    try {
      for (const entry of cache.cachedRosterIdentity()) this.cached.set(entry.deviceId, entry);
      if (this.cached.size > 0) {
        logger().info(
          { devices: this.cached.size },
          'Loaded cached terminal identities, so pushes can be attributed before the first heartbeat',
        );
      }
    } catch (error) {
      /*
       * Swallowed. A cache that cannot be read is a worse connector, not a broken one — and
       * failing to start over it would turn a corrupt file into the outage the cache exists to
       * prevent.
       */
      logger().warn({ err: error }, 'Could not read cached terminal identities');
    }
  }

  /**
   * Replaces the roster with what the cloud just reported.
   *
   * Terminals no longer listed have their drivers closed, which releases sockets to a unit this
   * connector is no longer responsible for. Leaving them open would keep a session occupied on
   * a device that another connector may now be serving, and these units cap concurrent sessions.
   */
  replace(reported: AgentDeviceAssignment[]): void {
    const next = new Map<number, Entry>();

    /*
     * A withheld password is put back from the one already held.
     *
     * The cloud leaves the password out when this connector said it holds the current one. That
     * null must never reach the code below as it stands: there, a null password means the
     * terminal has no credential, and the terminal would be dropped while perfectly reachable.
     *
     * If the held one is somehow gone, the terminal keeps whatever entry it had and is logged.
     * It then carries no mark on the next heartbeat, so the cloud sends the password in full —
     * the gap closes itself within one beat rather than needing a restart.
     */
    const assignments: AgentDeviceAssignment[] = [];
    for (const incoming of reported) {
      if (incoming.passwordWithheld !== true) {
        assignments.push(incoming);
        continue;
      }

      const held = this.entries.get(incoming.deviceId);
      if (held && held.assignment.password !== null && held.assignment.credentialMark === incoming.credentialMark) {
        assignments.push({ ...incoming, password: held.assignment.password, passwordWithheld: false });
        continue;
      }

      logger().warn(
        { deviceId: incoming.deviceId },
        'The cloud withheld a terminal password this connector does not hold; asking for it again',
      );
      if (held) {
        // Kept as it was, minus the mark, so the next heartbeat asks for the password in full.
        const { credentialMark: _dropped, ...assignment } = held.assignment;
        next.set(incoming.deviceId, { ...held, assignment });
      }
    }

    for (const assignment of assignments) {
      const fingerprint = fingerprintOf(assignment);
      const existing = this.entries.get(assignment.deviceId);

      if (existing && existing.fingerprint === fingerprint) {
        // Same connection, so keep the driver and its lockout gate; refresh the cursor only.
        next.set(assignment.deviceId, { ...existing, assignment });
        continue;
      }

      if (existing) void existing.driver?.close();

      const built = buildDriver(assignment);
      if (!built.served) continue;

      next.set(assignment.deviceId, { assignment, driver: built.driver, fingerprint });
    }

    for (const [deviceId, entry] of this.entries) {
      if (!next.has(deviceId)) {
        logger().info({ deviceId }, 'Terminal is no longer assigned to this connector');
        void entry.driver?.close();
      }
    }

    this.entries = next;

    /*
     * The identity half is remembered, including for terminals that were not served.
     *
     * A unit withheld because its credential would not decrypt, or a callback unit with no serial,
     * still belongs to this site — and if it is pushing, those events are worth spooling even
     * while the reason it cannot be dialled is being fixed. Attribution and reachability are
     * different questions, and this table answers only the first.
     */
    const identities: CachedIdentity[] = reported.map((assignment) => ({
      deviceId: assignment.deviceId,
      name: assignment.name,
      protocol: assignment.protocol,
      host: assignment.host,
      serialNumber: assignment.serialNumber,
    }));

    this.cached = new Map(identities.map((entry) => [entry.deviceId, entry]));

    try {
      this.cache?.saveRosterIdentity(identities);
    } catch (error) {
      // A cache that cannot be written must not fail the heartbeat that supplied it.
      logger().warn({ err: error }, 'Could not store terminal identities');
    }
  }

  get(deviceId: number): Entry | undefined {
    return this.entries.get(deviceId);
  }

  all(): Entry[] {
    return [...this.entries.values()];
  }

  /**
   * Finds a terminal by the address a push arrived from.
   *
   * Push bodies carry the unit's own view of its address, and the cloud resolves a device by MAC
   * first for that reason. Here the connector has less to go on, so both the reported address
   * and the socket's peer address are tried — a unit behind nothing on a flat LAN will match on
   * either, and a mismatch is worth a log line rather than a silent drop.
   */
  findByAddress(...candidates: Array<string | undefined>): Entry | undefined {
    for (const candidate of candidates) {
      if (!candidate) continue;
      const bare = candidate.replace(/^::ffff:/, '');
      for (const entry of this.entries.values()) {
        if (entry.assignment.host === bare) return entry;
      }
    }
    return undefined;
  }

  /** Finds a terminal by serial number, which is how callback protocols identify themselves. */
  findBySerial(serial: string): Entry | undefined {
    const wanted = serial.trim();
    for (const entry of this.entries.values()) {
      if (entry.assignment.serialNumber === wanted) return entry;
    }
    return undefined;
  }

  /**
   * Which device sent this, for the ingest paths only.
   *
   * Separate from `findByAddress` and `findBySerial` because it answers a different question and
   * is allowed a weaker source. Those two return a served entry, which is what the pull, the
   * snapshot sweep and the executor need — they are going to *use* the driver and the credential.
   * This one only needs to know whose event it is, so it falls back to the cached identity and
   * says so in `cached`.
   *
   * That distinction is the whole safety property: a cached answer can get an event written to the
   * spool, and can never get a socket opened to a terminal.
   */
  identify(options: {
    serial?: string | undefined;
    addresses?: Array<string | undefined>;
  }): Attribution | undefined {
    const { serial, addresses = [] } = options;

    if (serial !== undefined && serial.trim() !== '') {
      const wanted = serial.trim();

      const live = this.findBySerial(wanted);
      if (live) {
        return {
          deviceId: live.assignment.deviceId,
          serialNumber: live.assignment.serialNumber,
          cached: false,
        };
      }

      for (const entry of this.cached.values()) {
        if (entry.serialNumber === wanted) {
          return { deviceId: entry.deviceId, serialNumber: entry.serialNumber, cached: true };
        }
      }

      /*
       * A serial that matched nothing is not retried against the address. On a callback protocol
       * the serial *is* the identity, and falling back to whichever device happens to share an
       * address would file one terminal's attendance against another.
       */
      return undefined;
    }

    const live = this.findByAddress(...addresses);
    if (live) {
      return {
        deviceId: live.assignment.deviceId,
        serialNumber: live.assignment.serialNumber,
        cached: false,
      };
    }

    for (const candidate of addresses) {
      if (!candidate) continue;
      const bare = candidate.replace(/^::ffff:/, '');
      for (const entry of this.cached.values()) {
        if (entry.host === bare) {
          return { deviceId: entry.deviceId, serialNumber: entry.serialNumber, cached: true };
        }
      }
    }

    return undefined;
  }

  /**
   * Which terminal passwords this connector holds, as the labels the cloud gave them.
   *
   * Only for a terminal actually held with a password. Anything else is left out, which is how
   * the connector asks for a password: no mark, so the cloud sends it.
   */
  credentialMarks(): Record<string, string> {
    const marks: Record<string, string> = {};
    for (const entry of this.entries.values()) {
      const { deviceId, credentialMark, password } = entry.assignment;
      if (credentialMark !== undefined && password !== null) marks[String(deviceId)] = credentialMark;
    }
    return marks;
  }

  /** How many identities are remembered, for the health endpoint and the startup log. */
  cachedCount(): number {
    return this.cached.size;
  }

  async closeAll(): Promise<void> {
    const drivers = this.all()
      .map((entry) => entry.driver)
      .filter((driver): driver is TerminalDriver => driver !== null);
    this.entries.clear();
    await Promise.all(drivers.map((driver) => driver.close()));
  }
}

/**
 * Keyed on everything a connection depends on.
 *
 * The cursor is deliberately excluded: it changes on every heartbeat, and rebuilding the driver
 * each time would discard the lockout gate sixty times an hour.
 */
function fingerprintOf(assignment: AgentDeviceAssignment): string {
  return [
    assignment.protocol,
    assignment.host,
    assignment.port,
    assignment.useHttps,
    assignment.verifyTls,
    assignment.username,
    assignment.password,
    assignment.firmware,
    assignment.serialNumber,
  ].join('|');
}

/** Protocols this build can serve. Reported on every heartbeat so the cloud can flag a mismatch. */
export const SUPPORTED_PROTOCOLS: readonly string[] = [
  DeviceProtocol.isapi,
  DeviceProtocol.taPush,
];

/**
 * Whether this connector serves the terminal at all, and the driver to reach it with.
 *
 * Two outcomes rather than one, because "served with no driver" is a real state. A callback
 * terminal belongs on this roster — the listener matches its serial to find it, and the relay
 * holds its commands — while nothing here ever dials it. Collapsing that into a null driver
 * meaning "not served" is what kept TA Push units off the roster entirely, so their pushes were
 * discarded as coming from a terminal this connector does not serve.
 */
function buildDriver(
  assignment: AgentDeviceAssignment,
): { served: boolean; driver: TerminalDriver | null } {
  /**
   * Served, with nothing to dial.
   *
   * The terminal posts its scans to this connector's own listener and collects its own work, so
   * the connector needs its serial number and nothing else. A unit with no serial cannot be
   * matched to anything it sends, which is a cloud-side configuration gap rather than a connector
   * one — so it is named here and left off the roster, because serving it would mean accepting
   * pushes that can never be attributed.
   */
  if (assignment.protocol === DeviceProtocol.taPush) {
    if (assignment.serialNumber === null || assignment.serialNumber.trim() === '') {
      logger().warn(
        { deviceId: assignment.deviceId },
        'Callback terminal has no serial number, so its pushes could not be matched; not served',
      );
      return { served: false, driver: null };
    }
    return { served: true, driver: null };
  }

  if (assignment.protocol !== DeviceProtocol.isapi) {
    logger().warn(
      { deviceId: assignment.deviceId, protocol: assignment.protocol },
      'This connector has no driver for that protocol, so the terminal is not served here',
    );
    return { served: false, driver: null };
  }

  if (assignment.username === null || assignment.password === null) {
    logger().warn(
      { deviceId: assignment.deviceId },
      'Terminal has no stored credential, so it cannot be reached',
    );
    return { served: false, driver: null };
  }

  const scheme = assignment.useHttps ? 'https' : 'http';
  return {
    served: true,
    driver: new HikvisionDriver(
      new HikvisionClient({
        baseUrl: `${scheme}://${assignment.host}:${assignment.port}`,
        username: assignment.username,
        password: assignment.password,
        verifyTls: assignment.verifyTls,
        timeoutMs: 15_000,
      }),
    ),
  };
}
