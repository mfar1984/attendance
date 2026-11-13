import {
  DriverOperation,
  LABELS,
  declares,
  unavailableReason,
  type LabelKey,
  type UnavailableReason,
} from '@attendance/shared';
import type { TerminalPerson } from '@attendance/terminal-drivers';
import type { Device } from '@prisma/client';

import { db } from '../db.js';
import { capabilitiesFor, driverFor } from '../devices/registry.js';
import { logger } from '../logger.js';

/**
 * Reading a terminal's own user list, and holding the result as a dated reading.
 *
 * ## What this is not
 *
 * Not staff data, and not a second identity table. A terminal holds whoever somebody put on it —
 * another tool, by hand at the keypad, years before we arrived — so reading the list says what the
 * unit believes and not who works here. `device_enrolments` stays the only link between an
 * identifier and a person, and a row lands there only when somebody accepts one.
 *
 * Not the import path either. `importDeviceUsers` in `./resolve.js` reads the same list and pairs
 * exact identifier matches into `device_enrolments` unattended; it is synchronous, it is what
 * `verify-identity` exercises, and it is deliberately left alone. This path reads and shows,
 * decides nothing, and writes to `device_enrolments` only through the same `mapDeviceUser` the
 * mapping screen uses.
 *
 * ## Why the pull is a background job and not a request
 *
 * A full unit holds up to 1500 people and the link to a hospital site drops roughly one request in
 * four with multi-second latency, so no browser request can wait for the answer. Rejected
 * alternatives, with their reasons:
 *
 * - **A queued device command.** `CommandKind.peopleQuery` exists and has no executor anywhere,
 *   which is not an accident: the queue is for units that collect their own work, and the only
 *   driver that can answer `listPeople` is ISAPI-direct, where nothing collects. Queueing would
 *   mean inventing a collector for a protocol whose whole point is that the server makes the call.
 * - **A streaming or progress endpoint.** It ties the pull's lifetime to one browser connection:
 *   close the tab mid-roster and the reading is half written. It also contradicts the streaming
 *   contract's own reason for existing — the point is not to show progress, it is to never hold
 *   1500 people in memory.
 *
 * So the shape is the one `sync/worker.ts` `syncDevice` already uses for this class of work: a
 * `pending` row, `void runRosterPull(...)`, and the row itself as the single-flight guard with the
 * same five-minute stale takeover. A flag cleared only in a catch block is never cleared when the
 * process dies, and that left the live reconcile pull dead for three weeks.
 */

/** `device_roster_readings.status`. A const rather than bare strings, as `CommandStatus` is. */
export const RosterReadingStatus = {
  pending: 'pending',
  succeeded: 'succeeded',
  failed: 'failed',
} as const;
export type RosterReadingStatus =
  (typeof RosterReadingStatus)[keyof typeof RosterReadingStatus];

/**
 * How long a `pending` reading is believed before it is treated as abandoned.
 *
 * The same window and the same reasoning as `STALE_SYNC_FLAG_MS` in `sync/worker.ts`: far longer
 * than any real pull, and short enough that a process killed mid-read costs one interval rather
 * than leaving a terminal unreadable forever.
 */
const STALE_PENDING_MS = 5 * 60_000;

/**
 * What is recorded against a reading nobody finished.
 *
 * Source words in a database column, for the reason `decisionNote` and `resolutionNote` are: this
 * is the history of one attempt, and translating it afterwards is not possible. The screen renders
 * it through `terminalRoster.failed.reason`, which is where the driver's own prose lands too.
 *
 * One constant rather than a string per writer, because two writers of the same fact drift and the
 * reader cannot tell which code path produced the row in front of them.
 */
export const ABANDONED_READING_ERROR =
  'Bacaan ditinggalkan — proses berhenti sebelum ia selesai.';

/**
 * People written per round trip.
 *
 * The memory ceiling is this batch and not the roster, which is the whole point of the streaming
 * contract at `packages/terminal-drivers/src/contract.ts`. One `create` per person would be 1500
 * round trips over the link that is already the slow part.
 */
const BATCH = 200;

/** Whether this terminal's user list can be read, or the reason it cannot, as a label key. */
export type RosterReadable = { ok: true } | ({ ok: false } & UnavailableReason);

/**
 * Decides whether a terminal can be asked for its user list.
 *
 * Four refusals, and the order between them is load-bearing.
 *
 * `agentId` is tested **before** the protocol so a Hikvision row behind a connector is told it is
 * behind a connector, rather than that its protocol cannot be asked — the protocol can, which is
 * the whole reason `AgentProxyDriver` exists. A connector carries commands and does not answer
 * reads, and that is a fact about the route to the unit rather than about the unit.
 *
 * The consequence for a ZKTeco row behind a connector is that it gets the connector sentence too,
 * even though its protocol could not be asked either way. Both statements are true for it; the
 * connector one is the one that stops being true if somebody moves the terminal.
 *
 * Returns a key rather than a sentence because this is read by a list request with no reader whose
 * language could be consulted, and because the screen renders the verdict twice — as the label of
 * the disabled read action, and as the table's empty state.
 */
export function rosterReadable(device: Device): RosterReadable {
  const capabilities = capabilitiesFor(device);
  if (capabilities === null) return { ok: false, key: 'terminalRoster.unavailable.noDriver' };

  if (device.agentId !== null) return { ok: false, key: 'terminalRoster.unavailable.connector' };

  if (!declares(capabilities, DriverOperation.listPeople)) {
    return {
      ok: false,
      key: 'terminalRoster.unavailable.protocol',
      vars: { protocol: device.protocol },
    };
  }

  /*
   * Declared but unavailable on this unit — a firmware limit rather than a protocol one. The
   * driver's own reason is passed through unchanged, because it is the actionable one: no driver
   * currently reports this for `listPeople`, and one that starts to must not have its wording
   * replaced by a guess made here.
   */
  const reason = unavailableReason(capabilities, DriverOperation.listPeople);
  if (reason !== null) return { ok: false, ...reason };

  return { ok: true };
}

/**
 * The source wording for a verdict, for the prose half of an HTTP refusal.
 *
 * The established exception to "the server sends keys, never words": a refusal explains itself in
 * prose and prose needs words, so the source string is resolved here exactly as `screenLabel()` in
 * `auth/permissions.ts` does. The key travels beside it in `HttpError.code`, so a screen renders
 * the reader's own language and only a `curl` sees the Malay.
 */
export function rosterRefusalMessage(reason: UnavailableReason): string {
  const source: string = LABELS[reason.key];
  if (reason.vars === undefined) return source;

  return source.replace(/\{([A-Za-z0-9_]+)\}/g, (whole, name: string) => {
    const value = reason.vars?.[name];
    return value === undefined ? whole : String(value);
  });
}

/**
 * Claims the right to read one terminal, or reports that a read is already running.
 *
 * The claim is the `pending` row rather than a flag in memory, and what that buys is recovery: the
 * row is still there after the restart that killed the pull, where a variable would be gone and
 * the next request would cheerfully start a second read of the same terminal.
 *
 * A pending row older than the stale window is taken over rather than obeyed, for the reason
 * `syncDevice` takes over its flag: the row is only trustworthy while the process that wrote it is
 * alive, and the failure is recorded in a catch block that never runs when the process is killed.
 * Without the takeover one crash makes a terminal permanently unreadable, and "a read is already
 * running" reads as transient when it is permanent.
 *
 * **What it does not buy is mutual exclusion.** The pair below is a read and then a write with
 * nothing serialising them, so two requests that interleave there both obtain a claim: the first
 * to finish deletes the loser's rows in its supersede transaction, and the loser then either fails
 * on the foreign key — logged by `runRosterPull`, harmless — or records a succeeded reading whose
 * people are already gone, which reads as fifteen hundred people above an empty table until the
 * next read. The window is the few milliseconds between the two statements, `syncDevice` has the
 * same shape, and the screen disables the control while an attempt is pending, so the only way in
 * is two clients racing. Stated rather than closed, because a claim documented as exclusive is one
 * somebody will rely on being exclusive.
 */
export async function beginRosterReading(
  deviceId: number,
  requestedBy: number | null,
): Promise<{ ok: true; readingId: number } | { ok: false }> {
  const prisma = db();

  const pending = await prisma.deviceRosterReading.findFirst({
    where: { deviceId, status: RosterReadingStatus.pending },
    orderBy: { startedAt: 'desc' },
  });

  if (pending !== null) {
    const heldForMs = Date.now() - pending.startedAt.getTime();
    if (heldForMs < STALE_PENDING_MS) return { ok: false };

    logger().warn(
      { deviceId, readingId: pending.id, heldForMinutes: Math.round(heldForMs / 60_000) },
      'Taking over a roster reading left pending by a pull that never finished',
    );
    await prisma.deviceRosterReading.update({
      where: { id: pending.id },
      data: { status: RosterReadingStatus.failed, error: ABANDONED_READING_ERROR },
    });
  }

  const reading = await prisma.deviceRosterReading.create({
    data: { deviceId, status: RosterReadingStatus.pending, requestedBy },
    select: { id: true },
  });

  return { ok: true, readingId: reading.id };
}

/**
 * Settles readings left `pending` by a pull that never finished, and reports them as settled.
 *
 * Called where a reading is **read**, not only where one is started. `beginRosterReading` takes
 * over a stale claim, but the only way to reach that takeover is to press read — and the screen
 * disables exactly that control while an attempt is pending, because a pending attempt is what it
 * draws as "Sedang membaca". So a reading abandoned by a restart left its terminal amber with its
 * one recovery greyed out, and the list polled every six seconds for a write nothing was
 * performing. The durable row is only worth more than an in-memory flag if the recovery is
 * reachable from the screen, and the screen is a read.
 *
 * Takes the rows the caller has already fetched and hands back the same rows with the abandoned
 * ones carrying their failure, so a reply is never a poll behind the write it just made.
 *
 * `status` is re-checked in the `where`, so a pull that settles itself between the caller's read
 * and this write keeps its own outcome instead of having a failure written over it. In that case
 * the row returned here is one poll out of date, which the next six seconds correct.
 */
export async function settleAbandonedReadings<
  T extends { id: number; status: string; startedAt: Date; error: string | null },
>(readings: T[]): Promise<T[]> {
  const cutoff = Date.now() - STALE_PENDING_MS;
  const abandoned = readings.filter(
    (reading) =>
      reading.status === RosterReadingStatus.pending && reading.startedAt.getTime() <= cutoff,
  );
  if (abandoned.length === 0) return readings;

  const ids = abandoned.map((reading) => reading.id);
  logger().warn(
    { readingIds: ids },
    'Settling roster readings left pending by a pull that never finished',
  );

  await db().deviceRosterReading.updateMany({
    where: { id: { in: ids }, status: RosterReadingStatus.pending },
    data: { status: RosterReadingStatus.failed, error: ABANDONED_READING_ERROR },
  });

  return readings.map((reading) =>
    ids.includes(reading.id)
      ? { ...reading, status: RosterReadingStatus.failed, error: ABANDONED_READING_ERROR }
      : reading,
  );
}

/**
 * Writes a terminal's people into one reading, in batches, as they arrive.
 *
 * Consumes the iterable and never materialises it. `skipDuplicates` covers the duplicate the ISAPI
 * iterator's own "MORE without advancing" guard implies is possible — one person must not become
 * two rows in a list somebody is reviewing, with no way to tell which is real.
 *
 * Returns the number of people the terminal reported, which is not necessarily the number of rows
 * written: a repeated identifier is counted once by the unique key and skipped here.
 */
export async function storeRosterReading(
  deviceId: number,
  readingId: number,
  people: AsyncIterable<TerminalPerson>,
): Promise<number> {
  const prisma = db();

  let batch: Array<{
    readingId: number;
    deviceEmployeeNo: string;
    deviceName: string | null;
    numOfFace: number;
    numOfFp: number;
    numOfCard: number;
  }> = [];
  let read = 0;

  const flush = async (): Promise<void> => {
    if (batch.length === 0) return;
    await prisma.deviceRosterPerson.createMany({ data: batch, skipDuplicates: true });
    batch = [];
  };

  for await (const person of people) {
    read += 1;
    batch.push({
      readingId,
      deviceEmployeeNo: person.employeeNo,
      deviceName: person.name,
      numOfFace: person.credentials.faces ?? 0,
      numOfFp: person.credentials.fingerprints ?? 0,
      numOfCard: person.credentials.cards ?? 0,
    });
    if (batch.length >= BATCH) await flush();
  }
  await flush();

  logger().info({ deviceId, readingId, people: read }, 'Stored a terminal roster reading');
  return read;
}

/**
 * Reads one terminal and settles its reading. Never throws.
 *
 * Started with `void`, exactly as `dispatchWebhooks` is: the caller is a route that has already
 * answered, and a throw here would be an unhandled rejection in a path nothing is awaiting.
 * A failure is therefore **recorded** — `status: failed` with the driver's own message — because a
 * pull that dies silently leaves a row pending forever and a screen that says a read is running.
 *
 * `people` is a parameter rather than fetched inside, which is what makes the streaming contract
 * assertable from a test: a generator can count how many values were requested before the first
 * row appeared. That is the single thing protecting the 1500-person case, and a consumer that
 * drained the iterable first would pass every other check.
 *
 * On success the previous reading for this device is deleted in the same transaction that marks
 * this one succeeded, so the pair is never briefly two readings or briefly none. Superseded whole
 * rather than merged: somebody deleted at the keypad would stay in a merged list forever, and "who
 * is on this unit now" is the only question a reading answers. Nothing a human wrote is lost —
 * their decision lives in `device_enrolments`, which the delete does not touch.
 */
export async function runRosterPull(
  device: Device,
  readingId: number,
  people?: AsyncIterable<TerminalPerson>,
): Promise<void> {
  const prisma = db();

  try {
    /*
     * Resolved inside the `try`, not as a parameter default. `driverFor` throws for a protocol with
     * no driver and for an ISAPI row with no stored credential, and a throw during parameter
     * binding would escape this function — the one thing it promises not to do.
     */
    const read = await storeRosterReading(
      device.id,
      readingId,
      people ?? driverFor(device).people.list(),
    );

    await prisma.$transaction([
      prisma.deviceRosterReading.update({
        where: { id: readingId },
        data: {
          status: RosterReadingStatus.succeeded,
          readAt: new Date(),
          peopleRead: read,
          error: null,
        },
      }),
      /*
       * People before readings, as `removal.ts` does it. The reverse order works only by cascade,
       * and leaving a 1500-row delete to a constraint means the set that goes is inherited from
       * the schema rather than written down where somebody adding a table will read it.
       */
      prisma.deviceRosterPerson.deleteMany({
        where: { reading: { deviceId: device.id, id: { not: readingId } } },
      }),
      prisma.deviceRosterReading.deleteMany({
        where: { deviceId: device.id, id: { not: readingId } },
      }),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger().warn({ deviceId: device.id, readingId, err: message }, 'Terminal roster read failed');

    /*
     * The previous reading is deliberately left in place. A failed attempt to re-read a terminal
     * is not a reason to throw away the last list that was read from it — the operator still has
     * identifiers to accept, and losing them would make a flaky link erase work.
     */
    await prisma.deviceRosterReading
      .update({
        where: { id: readingId },
        data: { status: RosterReadingStatus.failed, error: message.slice(0, 500) },
      })
      .catch((cause: unknown) => {
        // A status that cannot be written must not become an unhandled rejection on a timer path.
        logger().error({ err: cause, readingId }, 'Could not record a roster read failure');
      });
  }
}

/** The verdict in the shape the screen reads, or null when the terminal can be asked. */
export function rosterVerdict(device: Device): { key: LabelKey; vars?: UnavailableReason['vars'] } | null {
  const verdict = rosterReadable(device);
  if (verdict.ok) return null;
  return verdict.vars === undefined ? { key: verdict.key } : { key: verdict.key, vars: verdict.vars };
}
