import { z } from 'zod';

import { AgentStatus, DeviceStatus, PunchDirection, RawEventKind, VerifyMethod } from '../enums.js';

/**
 * Wire contract between an on-site connector and the cloud.
 *
 * Lives in `shared` because both sides read it, and a second copy is the failure this whole
 * file exists to prevent: an agent posting a field the cloud silently drops looks exactly like
 * a site where nobody scanned. One definition, parsed on arrival, and a mismatch becomes a 400
 * naming the field instead of a quiet gap in the attendance record.
 *
 * ## Direction of travel
 *
 * Everything is agent-initiated. The cloud never opens a connection to a site, which is what
 * lets a hospital publish one outbound firewall rule and no inbound one at all. So "pull
 * commands" here is an HTTP request *from* the agent, and the cloud's replies are ordinary
 * response bodies.
 */

/**
 * One terminal event as JSON.
 *
 * Mirrors `TerminalEvent` in the server's driver layer, with `at` as an ISO string because JSON
 * has no date. The parsed result is deliberately assigned to `TerminalEvent[]` at the route, so
 * if this schema and that interface ever drift the build fails — rather than the extra field
 * being dropped and the event stored incomplete.
 *
 * Every nullable field here is nullable there for the same reason: null means "this protocol
 * has no such concept", not "reading it failed". Collapsing those two would leave a screen
 * unable to tell an operator which one they are looking at.
 */
export const terminalEventWireSchema = z.strictObject({
  /** Dedup identity. This is what makes a retried batch harmless. */
  eventKey: z.string().min(1).max(96),
  kind: z.enum(RawEventKind),
  verifyMethod: z.enum(VerifyMethod).nullable(),
  /** ISO 8601 with offset. Coerced to a Date so the route hands `storeEvents` what it expects. */
  at: z.coerce.date(),
  employeeNo: z.string().max(32).nullable(),
  personName: z.string().max(128).nullable(),
  /**
   * Monotonic sequence where the protocol has one, null for callback protocols.
   *
   * Hikvision's serial exceeds signed INT32, which is why the column behind it is BIGINT. It
   * stays a JSON number here because it is still well inside the range JavaScript integers
   * represent exactly.
   */
  sequence: z.number().int().nonnegative().nullable(),
  direction: z.enum(PunchDirection).nullable(),
  cardNo: z.string().max(32).nullable(),
  doorNo: z.number().int().nullable(),
  readerNo: z.number().int().nullable(),
  pictureUrl: z.string().max(255).nullable(),
  native: z.strictObject({
    major: z.number().int().nullable(),
    minor: z.number().int().nullable(),
    verifyMode: z.string().max(48).nullable(),
    maskWorn: z.string().max(8).nullable(),
    direction: z.string().max(16).nullable(),
  }),
  /** Original vendor payload, kept verbatim as evidence. Shape is deliberately unconstrained. */
  payload: z.unknown(),
});

/**
 * The event after parsing: `at` is a `Date`.
 *
 * Structurally compatible with the server's `TerminalEvent`, which is asserted at the route by
 * assignment so the two cannot drift apart silently.
 */
export type TerminalEventWire = z.infer<typeof terminalEventWireSchema>;

/**
 * The event as it exists **on the wire**: `at` is an ISO string.
 *
 * A separate type because the difference is real and has a sharp edge. The connector spools
 * events to disk as JSON, so anything read back has a string there — while `z.infer` says
 * `Date`, because that is what the schema produces on the receiving side. Using the output type
 * for stored rows would typecheck and then throw at the first `.at.getTime()`, in a process
 * running unattended on a machine in a corridor.
 *
 * Spelled out rather than taken from `z.input`, which resolves `at` to `unknown` because
 * `z.coerce.date()` accepts anything. `unknown` would typecheck a connector that spooled a Date,
 * a number, or nothing at all into that field — so the one thing this type exists to pin down
 * would be the one thing it left open.
 */
export type TerminalEventPayload = Omit<TerminalEventWire, 'at'> & {
  /** ISO 8601 with offset. */
  at: string;
};

/**
 * Upper bound on one batch.
 *
 * `storeEvents` runs a lookup, an insert and a punch derivation per event, serially and
 * without a transaction, so cost scales linearly and a large batch becomes a long-held
 * request. Two hundred keeps a worst case around a few seconds while being far above the
 * normal case, which is nought to thirty.
 *
 * The agent chunks anything larger. It has to anyway: a site catching up after a day offline
 * has thousands spooled, and one request carrying all of them would fail on the body limit
 * before it ever reached this check.
 */
export const AGENT_EVENT_BATCH_MAX = 200;

export const agentEventBatchSchema = z.strictObject({
  deviceId: z.number().int().positive(),
  /**
   * Whether the agent received these or went and fetched them.
   *
   * Passed straight through to `RawEvent.arrivedVia`, which already means exactly this and is
   * how the devices screen shows whether push delivery is keeping up. Deliberately not a third
   * value like `agent`: that would answer "which connector" in a column that answers "did push
   * work", and the existing counters read exactly two values.
   */
  arrivedVia: z.enum(['push', 'pull']),
  events: z.array(terminalEventWireSchema).min(1).max(AGENT_EVENT_BATCH_MAX),
});

export type AgentEventBatch = z.infer<typeof agentEventBatchSchema>;

/**
 * What the agent reports about one terminal on each heartbeat.
 *
 * The cloud cannot probe these itself — that is the entire reason an agent exists — so this is
 * the only source for them. It is a snapshot from the agent's last contact with the unit, not
 * a live reading, and the screen has to say so.
 */
export const agentDeviceReportSchema = z.strictObject({
  deviceId: z.number().int().positive(),
  status: z.enum(DeviceStatus),
  /** Seconds the terminal's clock is away from the agent's. Null when not measured. */
  clockDriftS: z.number().int().nullable(),
  lastSeenAt: z.coerce.date().nullable(),
  lastError: z.string().max(500).nullable(),
  serialNumber: z.string().max(96).nullable(),
  firmware: z.string().max(32).nullable(),
  model: z.string().max(64).nullable(),
});

export type AgentDeviceReport = z.infer<typeof agentDeviceReportSchema>;

/** What the heartbeat carries and `device_agents.updateError` stores. */
const UPDATE_ERROR_MAX = 500;

/**
 * Where a connector's self-update stopped.
 *
 * Carried as a prefix on `updateError` (`fetch: git pull --ff-only (exit 128): …`) rather than in a
 * field of its own, and that is a compatibility decision. The heartbeat schema is strict, so a
 * connector that sent a new field to a cloud not yet updated would have that heartbeat refused —
 * and the one carrying an error is retried until it is delivered, so every heartbeat after it would
 * be refused too. A prefix travels through any cloud: one that knows it shows the stage as a label
 * in the reader's language, one that does not shows the line as written.
 *
 * Only the stage is translated. The rest is what git or npm printed, which no translation could
 * improve and which is what somebody at the machine will search for.
 */
export const AGENT_UPDATE_STAGES = [
  /** The service cannot write where the update has to: its checkout, or npm's cache. */
  'preflight',
  'fetch',
  /** The fetched code is not the build the cloud asked for, so building it would only loop. */
  'source',
  /** Too little disk for `npm ci`, which deletes `node_modules` before it reinstalls. */
  'space',
  'install',
  'packages',
  'build',
  'entry',
] as const;

export type AgentUpdateStage = (typeof AGENT_UPDATE_STAGES)[number];

export function formatAgentUpdateFailure(stage: AgentUpdateStage, detail: string): string {
  return `${stage}: ${detail}`.slice(0, UPDATE_ERROR_MAX);
}

/**
 * The stage and the tool output, or no stage for the sentence a build before 0.2.2 sent.
 *
 * Matched against the known stages rather than any word before a colon, so prose that happens to
 * open with one is not mistaken for a code.
 */
export function parseAgentUpdateFailure(text: string): {
  stage: AgentUpdateStage | null;
  detail: string;
} {
  const colon = text.indexOf(': ');
  if (colon > 0) {
    const head = text.slice(0, colon);
    const stage = AGENT_UPDATE_STAGES.find((candidate) => candidate === head);
    if (stage !== undefined) return { stage, detail: text.slice(colon + 2) };
  }
  return { stage: null, detail: text };
}

export const agentHeartbeatSchema = z.strictObject({
  version: z.string().max(32),
  /**
   * LAN address the terminals at this site are pointed at.
   *
   * Reported rather than configured centrally because only the agent knows which interface it
   * is reachable on, and a DHCP lease can move it. The devices screen shows this instead of the
   * cloud address for any terminal behind this agent.
   */
  lanHost: z.string().max(190).nullable(),
  lanPort: z.number().int().min(1).max(65535).nullable(),
  /** Events held on disk that have not been accepted yet. A rising number means trouble. */
  spooled: z.number().int().nonnegative(),
  /**
   * Age of the oldest event still held, in seconds. Null when nothing is held.
   *
   * The count alone cannot tell a site that is a few seconds behind from one that has been
   * unable to deliver since yesterday, and those need different responses. Optional for the
   * same rollout reason as `protocols` below.
   */
  spooledOldestSeconds: z.number().int().nonnegative().nullable().optional(),
  /**
   * The credential marks this connector already holds, by device id.
   *
   * A mark is an opaque label the cloud handed out with a password; the connector echoes it and
   * never computes it. When the mark still matches, the cloud leaves the password out of its
   * reply — so a terminal's door credential crosses the wire when it is first needed or has
   * changed, and not once a minute for as long as the site runs.
   *
   * Optional: a connector that sends none is sent every password, exactly as before.
   */
  credentialMarks: z.record(z.string().regex(/^\d{1,10}$/), z.string().max(64)).optional(),
  devices: z.array(agentDeviceReportSchema).max(200),

  /**
   * Why the last requested self-update did not happen.
   *
   * Reported here rather than through a separate endpoint, because the success case has no report
   * to make: a connector that updated successfully has already exited, and systemd brought it back
   * on the new code — so the proof is the `version` field above changing. Only failure needs
   * words, and a failed update leaves the process running, which means the next heartbeat can
   * carry them.
   *
   * From 0.2.2 this is `<stage>: <tool output>` (see `formatAgentUpdateFailure`). Earlier builds
   * sent a sentence of their own, which is still accepted and shown as written.
   */
  updateError: z.string().max(UPDATE_ERROR_MAX).nullable().optional(),

  /**
   * Protocols this build can actually drive.
   *
   * Derived from the code rather than typed by an operator, which is the whole point. A
   * connector "type" chosen in a form would be a second source of truth beside `Device.protocol`,
   * free to disagree with the terminal assigned to it — and the disagreement would present as a
   * site reading healthy while recording nothing, which is the failure this field exists to make
   * impossible.
   *
   * One build serves a mixed site: the listener answers both paths at once and the roster picks a
   * driver per assignment. So there is nothing to choose, only something to report.
   *
   * **Optional, and that matters for the rollout.** This schema is `strictObject`, so a connector
   * sending a field an older cloud does not know is rejected — and a rejected heartbeat is
   * retried, so every one after it is rejected too and the site goes dark. Optional means an
   * older connector still validates here; the cloud must still be deployed first, which is
   * already the documented order and is separately enforced by `selfupdate` refusing to build a
   * version the cloud did not ask for.
   */
  protocols: z.array(z.string().max(32)).max(8).optional(),
});

export type AgentHeartbeat = z.infer<typeof agentHeartbeatSchema>;

export const agentEnrolSchema = z.strictObject({
  token: z.string().min(1).max(128),
  version: z.string().max(32),
  lanHost: z.string().max(190).nullable(),
  lanPort: z.number().int().min(1).max(65535).nullable(),
});

export type AgentEnrol = z.infer<typeof agentEnrolSchema>;

/**
 * Outcome of one command the agent collected and ran.
 *
 * `ok` is a boolean and not a vendor return code on purpose. ZKTeco's TA Push reports success
 * as `Return=0`, which is inverted from the usual convention and has already been read the
 * obvious way once — recording every success as a failure and leaving a queue that never
 * appeared to drain. The driver resolves that; the wire carries the decision.
 */
export const agentCommandOutcomeSchema = z.strictObject({
  ok: z.boolean(),
  result: z.string().max(500),
});

export type AgentCommandOutcome = z.infer<typeof agentCommandOutcomeSchema>;

/**
 * The connector build this repository contains.
 *
 * Shared rather than declared in `apps/agent`, because both sides need it and for different
 * reasons. The agent reports it on every heartbeat; the cloud compares that report against this
 * value to answer "is that site running old code".
 *
 * That comparison is why "latest" is defined as *what this installation would install* rather than
 * a number fetched from anywhere. The cloud serves the installer and the update runs `git pull` in
 * the same repository, so this constant is the only honest definition of current — and it cannot
 * disagree with reality the way a hardcoded remote version could.
 *
 * Raise it when a change to `apps/agent` is worth pushing out. Leaving it alone means the update
 * button stays grey, which is correct for a cloud-only change.
 *
 * 0.2.0 — the connector updates itself when the cloud asks (3e3550d). A site running a build from
 * before that commit cannot read the request and needs one manual update. A site already on it
 * reports 0.1.0 too, because the constant was not raised with it, but it can read the request and
 * the button updates it like any other.
 *
 * 0.2.1 — undici 7.30.0, the HTTP client the connector reaches its terminals with. No behaviour
 * change; raised so every site shows as behind until it has the patched client.
 *
 * 0.2.2 — a self-update checks it can write before touching anything, reports where it stopped
 * with what git or npm actually printed, and refuses to build code that is not the build asked
 * for. The first real update, from 0.2.0, could not even fetch: the unit the installer wrote made
 * the checkout read-only, and the screen said only that `git pull --ff-only` failed. Sites
 * installed before the unit was fixed need two lines added to it by hand, once (deployment
 * steering, "Connector tapak").
 *
 * 0.2.3 — the listener stops logging nonce rotation as a refused push. Every five and a half
 * minutes a working terminal's push carried the nonce that had just expired, and the journal read
 * "Refused a terminal push" for a retry that succeeded a moment later. The first release
 * delivered by the update button rather than by hand.
 *
 * 0.3.0 — ZKTeco TA Push. The connector answers `/iclock/*` as well as the Hikvision push path, so
 * a callback terminal posts to the Pi on its LAN and never needs a route to the internet. Writes
 * are relayed rather than executed, because on that protocol the terminal collects its own work.
 * One build serves a mixed site; `protocols` on the heartbeat is what the cloud compares against
 * each assignment. **Deploy the cloud first** — the reply now carries the organisation's UTC
 * offset, and a connector that never receives one refuses to decode attendance rather than
 * guessing the zone.
 *
 * 0.3.1 — a failed call to the cloud says why. `fetch` rejects with a bare "fetch failed" and puts
 * the reason in `cause`, which was being discarded — so a real site reported every heartbeat as
 * unreachable for minutes while `curl` from the same machine answered 200, and the journal named
 * nothing. The cause chain is now walked, including `AggregateError.errors`, which is the only
 * place a per-address failure is visible and therefore the only way an IPv6 route that does not
 * work is distinguishable from a firewall.
 *
 * 0.3.2 — a connector that cannot reach the cloud no longer refuses attendance. Attribution needs
 * the roster and the roster only arrives on a heartbeat, so a restart during an upstream outage
 * came up serving nothing and answered 404 to every push — and this firmware keeps no queue, so
 * those scans stopped existing rather than arriving late. The identity half of the roster is now
 * remembered on disk: enough to attribute an event and spool it, and deliberately not enough to
 * dial a terminal, so no credential is written. Found on a site whose link drops a quarter of its
 * requests, which made that window routine rather than theoretical.
 *
 * 0.3.3 — a callback terminal's firmware is reported. The unit names it on every poll and the
 * heartbeat already had a field for it, but nothing filled the field in, so every ZKTeco unit
 * behind a connector showed a blank version and the cloud could not decide what it supported.
 * Also in this build: terminal clock drift is measured against the cloud's clock and reported
 * (it was never measured behind a connector at all), a hand-set terminal clock can be corrected
 * from the cloud's time when `CLOCK_CORRECT` is switched on, the age of the oldest undelivered
 * event is reported, and a terminal password is no longer re-sent on every heartbeat.
 */
export const AGENT_VERSION = '0.3.3';

/**
 * What a connector reports about one terminal's own settings.
 *
 * Keyed by editor tab rather than by ISAPI endpoint, because the tab is what an operator opens
 * and what has to be either populated or honestly empty. One tab can need several vendor reads,
 * and grouping by endpoint would leave the screen assembling a picture from parts that arrived at
 * different times.
 */
export const SnapshotKind = {
  identity: 'identity',
  clock: 'clock',
  attendance: 'attendance',
  door: 'door',
  push: 'push',
  diagnostics: 'diagnostics',
} as const;
export type SnapshotKind = (typeof SnapshotKind)[keyof typeof SnapshotKind];

/**
 * One reported snapshot: either what the terminal said, or why it could not be asked.
 *
 * Both are useful and they are not exclusive on the receiving side — the cloud keeps the last
 * good payload alongside the newest error, so a terminal that was readable an hour ago and
 * refuses now leaves both facts on screen. Clearing the values on a failed read would turn one
 * bad attempt into an empty tab, which is the behaviour this whole path exists to remove.
 *
 * `payload` is `unknown` on the wire on purpose. Its shape is the driver contract — `TerminalIdentity`,
 * `ClockReading`, `DoorSettings` and the rest — and re-declaring those here as Zod schemas would be
 * a second copy of a contract that already exists, with the copy that drifts being the one the
 * screen renders. The cloud stores it and the screen types it; nothing in between needs to know.
 */
export const agentSnapshotSchema = z.strictObject({
  kind: z.enum(SnapshotKind),
  /** Present when the read succeeded. Serialised by the caller, so any JSON value is valid. */
  payload: z.unknown().optional(),
  /** When the agent read the terminal, not when this arrived. */
  readAt: z.coerce.date().nullable(),
  /** Present when the read failed. */
  error: z.string().max(500).nullable(),
});

export type AgentSnapshot = z.infer<typeof agentSnapshotSchema>;

/**
 * A batch of snapshots for one terminal.
 *
 * Its own endpoint rather than riding the heartbeat, because these are large and change rarely.
 * Identity, door, reader and the option lists together run to several kilobytes per unit, and
 * attaching that to a request which arrives every sixty seconds from every site would spend
 * bandwidth continuously to carry a value that moves when somebody edits a setting.
 */
export const agentSnapshotBatchSchema = z.strictObject({
  deviceId: z.number().int().positive(),
  snapshots: z.array(agentSnapshotSchema).min(1).max(12),
});

export type AgentSnapshotBatch = z.infer<typeof agentSnapshotBatchSchema>;

// ---------------------------------------------------------------------------
// Responses. Produced by the cloud, so these are types rather than schemas.
// ---------------------------------------------------------------------------

/**
 * Connection details for one terminal the agent is responsible for.
 *
 * ## This carries the terminal credential, and that is a deliberate trade
 *
 * The agent has to authenticate to the unit — there is no way to perform a reconcile pull or
 * push a face without it. So the password is decrypted by the cloud and sent here over TLS,
 * and the agent holds it for as long as it runs.
 *
 * What that costs: a compromised connector yields the door credentials for its own site. What
 * bounds it: the roster only ever contains devices assigned to this agent, so one site cannot
 * obtain another's. That per-site scoping is the reason `Device.agentId` is the scope rather
 * than a stored permission list.
 *
 * The alternative — keeping credentials only on the Pi and never in the cloud — was not
 * available, because the same credentials are needed by a direct installation and by every
 * device-editing screen.
 */
export interface AgentDeviceAssignment {
  deviceId: number;
  name: string;
  vendor: string;
  protocol: string;
  host: string;
  port: number;
  useHttps: boolean;
  verifyTls: boolean;
  username: string | null;
  /** Plaintext, for this site's own terminals only. Never logged, never persisted by the agent. */
  password: string | null;
  /**
   * An opaque label for the stored credential, which changes whenever the password is re-saved.
   * The connector echoes it in `credentialMarks` to say "I already hold this one".
   */
  credentialMark?: string;
  /**
   * True when `password` is null because the connector reported holding the current one — as
   * opposed to null because the terminal has no stored password at all. The two must not be
   * confused: treating a withheld password as an absent one would have the connector drop a
   * terminal it can reach perfectly well.
   */
  passwordWithheld?: boolean;
  serialNumber: string | null;
  firmware: string | null;
  doorNo: number;
  /** Where the reconcile pull should resume from, so the agent does not refetch history. */
  cursor: { sequence: number | null; since: string | null };
}

export interface AgentHeartbeatReply {
  /**
   * The cloud's own time, ISO 8601.
   *
   * The agent sets terminal clocks from this and never from its own. A Raspberry Pi has no
   * battery-backed clock: booted without a network it starts at an arbitrary time, and an agent
   * that wrote that to fifteen terminals would corrupt every attendance timestamp at the site
   * while looking authoritative. Until this value has been seen, the agent refuses to set a
   * clock at all.
   */
  now: string;

  /**
   * The organisation's current offset from UTC, in minutes east.
   *
   * Sent for the same reason `now` is, and refused the same way when absent. A callback terminal
   * reports its attendance as `YYYY-MM-DD HH:mm:ss` with nothing to say which zone that is, so
   * decoding a row needs an offset — and a connector that used its own would shift every punch at
   * a site by whole hours whenever the Pi was left on UTC. That reads as staff arriving at dawn
   * rather than as a configuration mistake, and raw events have no delete path.
   *
   * A number rather than a zone name, and refreshed on every beat rather than cached. Computed
   * through `Intl` on the cloud, so a zone that observes daylight saving stays correct and the
   * connector picks the change up within one heartbeat — without a second copy of the time
   * arithmetic living on the Pi.
   *
   * Optional, because an older cloud does not send it. A connector that has never received one
   * refuses to decode rather than guessing; the terminal keeps the records and re-sends, which is
   * what `ErrorDelay` in the handshake options is for.
   */
  timeZoneOffsetMinutes?: number;

  /** Terminals this agent serves, with what it needs to reach them. */
  devices: AgentDeviceAssignment[];

  /**
   * An operator has asked this connector to update itself.
   *
   * Carried here rather than as a queued command, and that is a shape decision. `device_commands`
   * is keyed on a terminal, but an update is about the connector — so an agent with no terminals
   * assigned could not be sent one, which is exactly the connector most likely to be freshly
   * installed and behind.
   *
   * It also survives naturally. The flag lives on the agent row, so a connector that was offline
   * when the operator pressed the button finds the request waiting on its next heartbeat rather
   * than needing the request re-queued.
   */
  updateRequested?: boolean;

  /**
   * The build the cloud would install, so the connector can decide rather than obey.
   *
   * A connector already running this version does nothing and reports that, which makes a stale
   * request harmless: pressing the button twice, or a request that outlived the update it asked
   * for, cannot cause a second pointless rebuild and restart.
   */
  targetVersion?: string;
}

export interface AgentCommandItem {
  commandId: string;
  deviceId: number;
  /** Neutral intent: `person.upsert`, `face.enroll`, `reboot`, and so on. */
  kind: string;
  /**
   * Arguments as JSON, validated against the schemas below.
   *
   * For a terminal behind a connector this is neutral — the connector holds the real driver and
   * performs the operation itself. That is different from a ZKTeco TA Push unit, where the same
   * column carries a protocol command string the terminal executes directly, because there the
   * terminal is the thing collecting the work. One column, two readers, and `kind` plus the
   * device's protocol is what says which.
   */
  payload: string;
}

// ---------------------------------------------------------------------------
// Command arguments, for a terminal reached through a connector.
// ---------------------------------------------------------------------------

/**
 * What the cloud asks a connector to do, per command kind.
 *
 * Neutral rather than protocol-shaped, and that is the whole point of routing through a
 * connector: the agent holds the same `TerminalDriver` the server would have used directly, so
 * what travels is the intent and its arguments. A protocol string would tie this to one vendor
 * and put the mapping in two places.
 *
 * Every schema is strict. An argument the cloud added and the connector does not understand has
 * to fail loudly and be reported as a failed command, not be dropped so the operation appears to
 * have succeeded — an enrolment silently missing a field is somebody who cannot scan tomorrow.
 */
export const agentPersonUpsertArgs = z.strictObject({
  employeeNo: z.string().min(1).max(32),
  name: z.string().min(1).max(128),
  validFrom: z.string().optional(),
  validTo: z.string().optional(),
  /**
   * Door PIN in cleartext. Terminals store it that way and nothing here can change that.
   *
   * It reaches the connector over TLS, the same exposure the terminal credential in the roster
   * already has, and bounded the same way: only for devices assigned to that connector.
   */
  pin: z.string().optional(),
  doorNo: z.number().int().optional(),
});
export type AgentPersonUpsertArgs = z.infer<typeof agentPersonUpsertArgs>;

export const agentPersonRemoveArgs = z.strictObject({
  employeeNos: z.array(z.string().min(1).max(32)).min(1).max(64),
});
export type AgentPersonRemoveArgs = z.infer<typeof agentPersonRemoveArgs>;

export const agentFaceEnrolArgs = z.strictObject({
  employeeNo: z.string().min(1).max(32),
  /**
   * The photograph, base64.
   *
   * Carried in the command rather than fetched by the connector from a URL. A fetch would need
   * the connector to hold a second credential for the cloud's avatar route, and it would make the
   * command meaningless on its own — a queue row that cannot be executed without another call is
   * a queue row whose failure mode nobody has seen.
   *
   * The firmware caps a face at 200 KB, so base64 keeps this comfortably inside the 8 MB body
   * limit even batched with others.
   */
  jpegBase64: z.string().min(1),
});
export type AgentFaceEnrolArgs = z.infer<typeof agentFaceEnrolArgs>;

export const agentFaceRemoveArgs = z.strictObject({
  employeeNo: z.string().min(1).max(32),
});
export type AgentFaceRemoveArgs = z.infer<typeof agentFaceRemoveArgs>;

export const agentRebootArgs = z.strictObject({});
export type AgentRebootArgs = z.infer<typeof agentRebootArgs>;

/**
 * "Set this terminal's clock to the time now" — and deliberately no timestamp.
 *
 * Setting a clock through a connector was refused because a queued timestamp is stale by the
 * time it is collected, and that reasoning still holds. This command avoids it by carrying no
 * instant at all: the connector writes the cloud's time as of the moment it executes, so the
 * delay in the queue costs nothing. A specific time of somebody's choosing still cannot be sent
 * this way, and the proxy refuses one.
 *
 * `timeZone` is the terminal's own spelling. Absent means "leave the zone the unit reports".
 */
export const agentClockSyncArgs = z.strictObject({
  timeZone: z.string().max(64).optional(),
});
export type AgentClockSyncArgs = z.infer<typeof agentClockSyncArgs>;

/** Switches off Hikvision remote verification. A setting, so as correct later as when queued. */
export const agentRemoteCheckDisableArgs = z.strictObject({});

/**
 * Settings writes a connector can carry, and the ones it deliberately cannot.
 *
 * Queued like every other write, so the screen says "queued" rather than "done" — and the editor
 * shows the queue so a change nobody collected is visible rather than assumed.
 *
 * Three writes stay refused at the proxy and are absent here on purpose, each for a reason that
 * queueing would break rather than solve:
 *
 * - **Setting the clock by hand.** The connector already sets terminal clocks from the cloud time
 *   it receives on every heartbeat. A queued timestamp is stale by the time it is collected, and
 *   writing a stale time to a clock bakes in the drift this was meant to fix.
 * - **Releasing the door.** Fifteen seconds late is not a slow success; it is a door opening when
 *   nobody expects it.
 * - **Setting the push target.** For a terminal behind a connector that address is the
 *   connector's own, which the connector knows and the cloud does not. Queueing an address from
 *   here would point the unit at a host it cannot reach.
 */
export const agentNtpArgs = z.strictObject({
  host: z.string().min(1).max(190),
  timeZone: z.string().min(1).max(64),
  port: z.number().int().min(1).max(65535).optional(),
  intervalMinutes: z.number().int().min(1).max(10080).optional(),
});
export type AgentNtpArgs = z.infer<typeof agentNtpArgs>;

/**
 * A partial door patch, mirroring `DoorPatch` on the driver contract.
 *
 * Partial because these documents are read-modify-write on the firmware: sending a whole object
 * back also sends fields the unit reports but refuses to be told, which fails the write for a
 * setting nobody was changing.
 */
export const agentDoorArgs = z.strictObject({
  doorNo: z.number().int().min(1),
  patch: z.record(z.string(), z.unknown()),
});
export type AgentDoorArgs = z.infer<typeof agentDoorArgs>;

export const agentReaderArgs = z.strictObject({
  readerNo: z.number().int().min(1),
  patch: z.record(z.string(), z.unknown()),
});
export type AgentReaderArgs = z.infer<typeof agentReaderArgs>;

export const agentAttendanceModeArgs = z.strictObject({
  mode: z.string().min(1).max(32),
});
export type AgentAttendanceModeArgs = z.infer<typeof agentAttendanceModeArgs>;

/**
 * Clearing a push slot is allowed where setting one is not.
 *
 * Asymmetric on purpose. Setting needs an address the cloud does not know; clearing needs only the
 * slot number, and it is how a decommissioned listener stops being pushed to.
 */
export const agentCallbackClearArgs = z.strictObject({
  slot: z.number().int().min(1).max(8),
});
export type AgentCallbackClearArgs = z.infer<typeof agentCallbackClearArgs>;

/**
 * Point a terminal at its own connector.
 *
 * Carries no address and no credential, and that absence is the entire design. The target is the
 * connector's own listener: it knows which interface it is reachable on — it may have several, and
 * a DHCP lease can move it — and it knows the Digest password its installer generated. The cloud
 * knows neither and should not.
 *
 * So `configureCallback` stays refused on the proxy, because a config assembled in the cloud would
 * name a host the terminal cannot reach. This is the command that replaces it: the operator asks
 * for the slot to be pointed home, and the connector fills in where home is.
 *
 * Before this existed the only way to do it was a hand-written `curl` against the unit's ISAPI
 * endpoint, with the Digest password copied out of the installer's output.
 */
export const agentPushConfigureArgs = z.strictObject({
  slot: z.number().int().min(1).max(8),
  /** Path on the connector's listener. Kept settable because the connector's own route could move. */
  path: z.string().min(1).max(128).default('/hik/events'),
});
export type AgentPushConfigureArgs = z.infer<typeof agentPushConfigureArgs>;

export interface AgentEnrolReply {
  agentKey: string;
  name: string;
  /** Shown once. There is no endpoint that returns it again; losing it means re-enrolling. */
  secret: string;
  status: typeof AgentStatus.active;
}
