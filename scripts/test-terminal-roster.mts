/**
 * Reading a terminal's own user list, exercised through the real route stack.
 *
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-terminal-roster.mts
 *
 * Uses `app.inject()` rather than a listening server, so this needs no port, no `npm run dev` and
 * no admin password — the same pattern as `test-device-removal.mts` and `test-staff-sync-pending.mts`.
 * Sessions are written straight into `sessions`, which is the only part of login that matters here.
 *
 * ## Why this has to be run and not merely compiled
 *
 * Three failure modes, none of them visible to `tsc`.
 *
 * **A background job that throws into the void.** `runRosterPull` is started with `void`, so nothing
 * awaits it and nothing would report a rejection. A pull that dies silently leaves its reading
 * `pending` for ever and a screen that says a read is running — so the proof is that a failure is
 * *recorded*, which can only be checked by letting it fail and then reading the row.
 *
 * **A refusal that renders as an empty list.** A protocol that cannot be asked for its user list has
 * no list, which is a different fact from having an empty one — and the second is what an operator
 * would conclude while deciding the terminal was broken. So the ZKTeco and connector cases are
 * checked for a *named reason* and for **no** reading row, not merely for a non-200.
 *
 * **A consumer that drains the iterable before writing.** `people.list()` is an `AsyncIterable`
 * because a full unit holds fifteen hundred people; a consumer that collected them into an array
 * first would pass every row-count assertion ever written. The generator below counts what is in
 * the database at the moment it yields its last value, which is the one check that distinguishes
 * the two.
 *
 * Every row is prefixed `ujian-roster-` and removed at the end.
 */
import {
  AgentStatus,
  DeviceProtocol,
  DeviceStatus,
  DeviceVendor,
  RawEventKind,
  VerifyMethod,
} from '@attendance/shared';
import type { TerminalPerson } from '@attendance/terminal-drivers';

import { buildApp } from '../apps/server/src/app.js';
import { encryptSecret, hashSessionToken, newSessionToken } from '../apps/server/src/crypto.js';
import { db, disconnectDb } from '../apps/server/src/db.js';
import { beginRosterReading, runRosterPull } from '../apps/server/src/identity/roster.js';

let failures = 0;

function check(label: string, passed: boolean): void {
  if (passed) {
    console.log(`  ok   ${label}`);
    return;
  }
  failures += 1;
  console.log(`  FAIL ${label}`);
}

function section(name: string): void {
  console.log(`\n=== ${name} ===`);
}

const stamp = Date.now();
const app = await buildApp();

const roles: number[] = [];
const staffIds: number[] = [];
const devices: number[] = [];
const agents: number[] = [];

/** A session for a role holding exactly these grants, as a cookie header. */
async function sessionFor(
  label: string,
  permissions: Record<string, string[]>,
): Promise<string> {
  const role = await db().role.create({
    data: { name: `ujian-roster-${label}-${String(stamp)}`, permissions },
  });
  roles.push(role.id);

  // `staff.employeeNo` is capped at 32 characters, which is the terminal's own limit.
  const staff = await db().staff.create({
    data: {
      employeeNo: `UR-${label.toUpperCase()}-${String(stamp)}`,
      fullName: `Ujian Roster ${label}`,
    },
  });
  staffIds.push(staff.id);

  const account = await db().userAccount.create({
    data: {
      staffId: staff.id,
      accountType: 'admin',
      status: 'active',
      email: `ujian-roster-${label}-${String(stamp)}@contoh.local`,
      roleId: role.id,
    },
  });

  const token = newSessionToken();
  await db().session.create({
    data: {
      tokenHash: hashSessionToken(token),
      accountId: account.id,
      expiresAt: new Date(Date.now() + 3_600_000),
    },
  });

  return `attendance_session=${token}`;
}

/**
 * An ISAPI terminal with a stored credential, pointed at a port nothing is listening on.
 *
 * Loopback with a refused connection rather than a private address off this network, and
 * deliberately: an unroutable host makes the driver sit on its fifteen-second connect timeout,
 * which would make the poll below a race against the clock. A refused connection fails in
 * milliseconds and fails for the same reason — the terminal cannot be reached — which is all the
 * assertion needs.
 */
async function isapiDevice(label: string, agentId: number | null = null): Promise<number> {
  const device = await db().device.create({
    data: {
      name: `ujian-roster-${label}-${String(stamp)}`,
      vendor: DeviceVendor.hikvision,
      protocol: DeviceProtocol.isapi,
      agentId,
      host: '127.0.0.1',
      port: 1,
      serialNumber: `UJIANROSTER-${label.toUpperCase()}-${String(stamp)}`,
      status: DeviceStatus.unknown,
      active: true,
      username: 'admin',
      passwordEncrypted: encryptSecret('ujian-roster'),
    },
  });
  devices.push(device.id);
  return device.id;
}

/** `TerminalPerson` as a driver would hand one over. */
function person(employeeNo: string, name: string): TerminalPerson {
  return {
    employeeNo,
    name,
    validFrom: null,
    validTo: null,
    hasPin: false,
    credentials: { faces: 1, fingerprints: 0, cards: 0 },
    facePointer: null,
  };
}

/** Waits for a reading to leave `pending`, or gives up. */
async function settled(
  readingId: number,
  capMs = 10_000,
): Promise<{ status: string; error: string | null; readAt: Date | null } | null> {
  const until = Date.now() + capMs;
  while (Date.now() < until) {
    const row = await db().deviceRosterReading.findUnique({
      where: { id: readingId },
      select: { status: true, error: true, readAt: true },
    });
    if (row !== null && row.status !== 'pending') return row;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

try {
  const cookie = await sessionFor('petakan', {
    'staff.mapping': ['view', 'create', 'import'],
    'staff.directory': ['view'],
    'settings.devices': ['view', 'delete'],
  });

  /** The person an identifier is accepted onto. Never created by the accept route — see below. */
  const subject = await db().staff.create({
    data: {
      employeeNo: `UR-STAF-${String(stamp)}`,
      fullName: 'Ujian Roster Staf',
    },
  });
  staffIds.push(subject.id);

  // -------------------------------------------------------------------------
  section('the gate');

  const anonymous = await app.inject({ method: 'POST', url: '/api/identity/roster/1/pull' });
  check('an unauthenticated pull is refused', anonymous.statusCode === 401);

  const viewerOnly = await sessionFor('lihat', { 'staff.mapping': ['view'] });
  const hik = await isapiDevice('hik');
  const withoutImport = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(hik)}/pull`,
    headers: { cookie: viewerOnly },
  });
  check('`view` alone does not permit a read', withoutImport.statusCode === 403);
  check(
    'and no reading row was created by the refusal',
    (await db().deviceRosterReading.count({ where: { deviceId: hik } })) === 0,
  );

  const unknownDevice = await app.inject({
    method: 'POST',
    url: '/api/identity/roster/99999999/pull',
    headers: { cookie },
  });
  check('an unknown terminal is 404', unknownDevice.statusCode === 404);

  // -------------------------------------------------------------------------
  section('an ISAPI terminal is accepted, and the read runs in the background');

  const started = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(hik)}/pull`,
    headers: { cookie },
  });
  check('the pull answers 200', started.statusCode === 200);
  /*
    Read off the raw body, not the parsed object. `jsonSafe` walks the whole reply, and a `pending`
    lost in there would leave every check below passing against something the browser never sees —
    which is exactly how `DeviceSyncOutcome.pending` went missing for as long as it did.
  */
  check('the reply body literally carries `"pending":true`', started.body.includes('"pending":true'));

  const startedBody = started.json() as { readingId?: number; status?: string };
  check('it answers with the reading id', typeof startedBody.readingId === 'number');
  check('and reports the reading as pending', startedBody.status === 'pending');

  check(
    'exactly one reading row exists for that terminal',
    (await db().deviceRosterReading.count({ where: { deviceId: hik } })) === 1,
  );

  /*
    The assertion this script exists for. Nothing awaits `runRosterPull`, so a throw would be an
    unhandled rejection with no reader — and the reading would stay `pending` for ever while the
    screen reported a read in progress.
  */
  const outcome = await settled(startedBody.readingId ?? 0);
  check('the reading leaves `pending` on its own', outcome !== null);
  check('the failure is recorded as `failed`', outcome?.status === 'failed');
  check(
    'with the driver’s own reason, not an empty column',
    typeof outcome?.error === 'string' && outcome.error.length > 0,
  );
  check('and no `readAt`, because nothing was read', outcome?.readAt === null);

  // -------------------------------------------------------------------------
  section('a protocol that cannot be asked is refused with a reason');

  const zk = await db().device.create({
    data: {
      name: `ujian-roster-zk-${String(stamp)}`,
      vendor: DeviceVendor.zkteco,
      protocol: DeviceProtocol.taPush,
      host: `10.254.0.${String((stamp % 200) + 1)}`,
      serialNumber: `UJIANROSTER-ZK-${String(stamp)}`,
      firmware: 'V1.5.0',
      status: DeviceStatus.unknown,
      active: true,
    },
  });
  devices.push(zk.id);

  const zkRefused = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(zk.id)}/pull`,
    headers: { cookie },
  });
  check('a TA Push terminal is refused with 409', zkRefused.statusCode === 409);
  check(
    'and the body names the protocol verdict',
    zkRefused.body.includes('terminalRoster.unavailable.protocol'),
  );
  /*
    No reading row. A refusal is not an attempt: a `failed` row here would put a fault on a terminal
    that is working exactly as its protocol does.
  */
  check(
    'no reading row is created for a refusal',
    (await db().deviceRosterReading.count({ where: { deviceId: zk.id } })) === 0,
  );

  const listedForZk = await app.inject({
    method: 'GET',
    url: '/api/identity/roster/devices',
    headers: { cookie },
  });
  check('the terminal list answers 200', listedForZk.statusCode === 200);
  const listRows = (
    listedForZk.json() as {
      devices: Array<{
        id: number;
        readable: { key: string; vars?: Record<string, unknown> } | null;
        passwordEncrypted?: unknown;
        capabilities: unknown;
      }>;
    }
  ).devices;
  const zkRow = listRows.find((row) => row.id === zk.id);
  check('the list carries the same verdict as the refusal', zkRow?.readable?.key === 'terminalRoster.unavailable.protocol');
  check('and names the protocol in its vars', zkRow?.readable?.vars?.['protocol'] === DeviceProtocol.taPush);
  check('the list carries the derived capabilities', zkRow?.capabilities !== null && zkRow?.capabilities !== undefined);
  /*
    The row is read without a `select` so `capabilitiesFor` has every field it needs, which makes
    stripping the credential on the way out the thing that has to hold.
  */
  check(
    'and never the stored credential',
    zkRow !== undefined && !('passwordEncrypted' in zkRow) && !listedForZk.body.includes('passwordEncrypted'),
  );

  // -------------------------------------------------------------------------
  section('a Hikvision terminal behind a connector gets the connector reason');

  const agent = await db().deviceAgent.create({
    data: {
      name: `ujian-roster-connector-${String(stamp)}`,
      agentKey: `hka_ujianroster${String(stamp)}`,
      status: AgentStatus.active,
    },
  });
  agents.push(agent.id);

  const behindConnector = await isapiDevice('connector', agent.id);
  const connectorRefused = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(behindConnector)}/pull`,
    headers: { cookie },
  });
  check('it is refused with 409', connectorRefused.statusCode === 409);
  /*
    The ordering that matters. This row's protocol CAN be asked for a user list — only the thing
    holding the socket has moved — so telling somebody the protocol cannot would send them to look
    at the wrong thing entirely.
  */
  check(
    'and the body names the connector, not the protocol',
    connectorRefused.body.includes('terminalRoster.unavailable.connector') &&
      !connectorRefused.body.includes('terminalRoster.unavailable.protocol'),
  );
  check(
    'no reading row is created',
    (await db().deviceRosterReading.count({ where: { deviceId: behindConnector } })) === 0,
  );

  // -------------------------------------------------------------------------
  section('the reading is written as the people arrive, not after');

  const stream = await isapiDevice('aliran');
  /*
    The real row, read back rather than a stand-in object. `runRosterPull` takes a `Device`, and
    handing it a hand-made partial would type-check only with a cast — which would also hide the day
    it starts reading a field the fixture does not carry.
  */
  const streamDevice = await db().device.findUniqueOrThrow({ where: { id: stream } });

  const first = await beginRosterReading(stream, null);
  check('a reading can be claimed', first.ok);
  if (!first.ok) throw new Error('reading tidak dapat dituntut');
  const firstReadingId = first.readingId;

  /*
    A second claim while one is pending is refused, which is the single-flight guard. In the DB and
    not in memory: a flag held in a variable shows a dead pull as running for ever, and it would not
    survive the restart that killed the pull in the first place.
  */
  const whileRunning = await beginRosterReading(stream, null);
  check('a second claim on the same terminal is refused', !whileRunning.ok);

  const busy = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(stream)}/pull`,
    headers: { cookie },
  });
  check('and the route refuses it with 409', busy.statusCode === 409);
  check('naming the guard', busy.body.includes('terminalRoster.pull.busy'));

  async function* three(): AsyncGenerator<TerminalPerson> {
    yield person('1001', 'Ujian Roster Satu');
    yield person('1002', 'Ujian Roster Dua');
    yield person('1003', 'Ujian Roster Tiga');
  }

  await runRosterPull(streamDevice, firstReadingId, three());

  const afterThree = await db().deviceRosterReading.findUnique({
    where: { id: firstReadingId },
    select: { status: true, readAt: true, peopleRead: true },
  });
  check('the reading is marked succeeded', afterThree?.status === 'succeeded');
  check('and carries a `readAt` — the date in “a dated reading”', afterThree?.readAt !== null);
  check('with the number the terminal reported', afterThree?.peopleRead === 3);
  check(
    'three people were written',
    (await db().deviceRosterPerson.count({ where: { readingId: firstReadingId } })) === 3,
  );

  // -------------------------------------------------------------------------
  section('the consumer flushes mid-roster, which is what protects the 1500 case');

  const second = await beginRosterReading(stream, null);
  if (!second.ok) throw new Error('reading kedua tidak dapat dituntut');
  const secondReadingId = second.readingId;

  /*
    201 values against a batch of 200, so the last one is yielded after the first flush has already
    happened. The generator reads the table at that moment: if the consumer were materialising the
    iterable first, nothing would be there yet.

    This is only assertable because the iterable is a parameter of `runRosterPull`. A function that
    fetched it from the driver itself could not be given a generator that observes its progress, and
    the streaming contract at `packages/terminal-drivers/src/contract.ts` would be untested.
  */
  const BATCH = 200;
  const TOTAL = BATCH + 1;
  let writtenWhenLastYielded = -1;

  async function* manyPeople(): AsyncGenerator<TerminalPerson> {
    for (let index = 0; index < TOTAL; index += 1) {
      if (index === TOTAL - 1) {
        writtenWhenLastYielded = await db().deviceRosterPerson.count({
          where: { readingId: secondReadingId },
        });
      }
      yield person(String(1000 + index), `Ujian Roster ${String(index)}`);
    }
  }

  await runRosterPull(streamDevice, secondReadingId, manyPeople());

  check(
    'rows were already in the table before the iterable was exhausted',
    writtenWhenLastYielded === BATCH,
  );
  check(
    'every person was written',
    (await db().deviceRosterPerson.count({ where: { readingId: secondReadingId } })) === TOTAL,
  );

  // -------------------------------------------------------------------------
  section('the second reading supersedes the first rather than joining it');

  check(
    'exactly one reading remains for the terminal',
    (await db().deviceRosterReading.count({ where: { deviceId: stream } })) === 1,
  );
  check(
    'and it is the new one',
    (await db().deviceRosterReading.findFirst({ where: { deviceId: stream } }))?.id ===
      secondReadingId,
  );
  check(
    'the superseded reading’s people are gone with it',
    (await db().deviceRosterPerson.count({ where: { readingId: firstReadingId } })) === 0,
  );
  check(
    'so the terminal holds one set of people, not two',
    (await db().deviceRosterPerson.count({ where: { reading: { deviceId: stream } } })) === TOTAL,
  );

  // -------------------------------------------------------------------------
  section('the read list, and what it says about each identifier');

  const listed = await app.inject({
    method: 'GET',
    url: `/api/identity/roster/${String(stream)}?pageSize=5`,
    headers: { cookie },
  });
  check('the reading answers 200', listed.statusCode === 200);

  const page = listed.json() as {
    reading: { id: number; peopleRead: number; unmatched: number } | null;
    attempt: { status: string } | null;
    rows: Array<{ deviceEmployeeNo: string; matched: { staffId: number } | null }>;
    total: number;
    counts: { matched: number; unmatched: number };
  };
  check('it reports the succeeded reading', page.reading?.id === secondReadingId);
  check('and the attempt behind it', page.attempt?.status === 'succeeded');
  check('paged as asked', page.rows.length === 5);
  check('with the full count beside the page', page.total === TOTAL);
  check('nothing is mapped yet', page.counts.matched === 0 && page.counts.unmatched === TOTAL);
  check('so no row claims a person', page.rows.every((row) => row.matched === null));

  // -------------------------------------------------------------------------
  section('accepting an identifier maps it, and creates nobody');

  const staffBefore = await db().staff.count();

  const accepted = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(stream)}/accept`,
    headers: { cookie },
    payload: { deviceEmployeeNo: '1001', staffId: subject.id },
  });
  check('the accept answers 200', accepted.statusCode === 200);

  const acceptedBody = accepted.json() as { enrolmentId?: number; noteKey?: string };
  check('it reports the enrolment it wrote', typeof acceptedBody.enrolmentId === 'number');
  check(
    'and a note KEY, not a sentence',
    acceptedBody.noteKey === 'mapping.confirmed.nothingToBackfill',
  );

  const enrolment = await db().deviceEnrolment.findUnique({
    where: { deviceId_deviceEmployeeNo: { deviceId: stream, deviceEmployeeNo: '1001' } },
    select: { staffId: true, confirmed: true },
  });
  check('the mapping names the person it was accepted onto', enrolment?.staffId === subject.id);
  check('and is confirmed, because a human decided it', enrolment?.confirmed === true);

  /*
    The safety property of this whole screen. A terminal's user list is whoever somebody put on it,
    and turning those identifiers into staff rows unattended would invent employees out of a cache.
  */
  check('no staff record was created', (await db().staff.count()) === staffBefore);

  check(
    'the accepted identifier has left the reading',
    (await db().deviceRosterPerson.count({
      where: { readingId: secondReadingId, deviceEmployeeNo: '1001' },
    })) === 0,
  );

  const afterAccept = await app.inject({
    method: 'GET',
    url: `/api/identity/roster/${String(stream)}?filter=matched`,
    headers: { cookie },
  });
  const matchedPage = afterAccept.json() as {
    reading: { peopleRead: number; held: number; unmatched: number } | null;
    counts: { matched: number; unmatched: number };
    total: number;
  };
  check(
    'and the list no longer offers it, because it is decided',
    matchedPage.counts.matched === 0 && matchedPage.total === 0,
  );

  /*
    The chip has to agree with the table under it, and with the device list beside it.

    An accepted identifier is deleted from the reading, while `peopleRead` stays at what the
    terminal reported — so counting `peopleRead - matched` leaves a decided row counted as
    undecided, and the chip reads one higher than the rows that exist. Asserted after the accept
    because before one there is nothing to tell the two formulas apart.
  */
  check(
    'the unmatched chip counts the rows the reading still holds',
    matchedPage.counts.unmatched === TOTAL - 1,
  );
  check(
    'while the reported total stays at what the terminal said',
    matchedPage.reading?.peopleRead === TOTAL,
  );

  const listAfterAccept = await app.inject({
    method: 'GET',
    url: '/api/identity/roster/devices',
    headers: { cookie },
  });
  const streamRow = (
    listAfterAccept.json() as {
      devices: Array<{
        id: number;
        reading: { peopleRead: number; held: number; unmatched: number } | null;
      }>;
    }
  ).devices.find((row) => row.id === stream);
  check(
    'and the device list reports the same figure for that terminal',
    streamRow?.reading?.unmatched === matchedPage.counts.unmatched,
  );
  /*
    Both bases, named separately, because the screen renders one of them under a label that says
    "in the list" and the other is what the terminal said. Collapsing them would put the heading
    one ahead of the footer under it on every accept.
  */
  check(
    'the held count is the rows the reading still has',
    streamRow?.reading?.held === TOTAL - 1,
  );
  check(
    'while the reported total stays at what the terminal said',
    streamRow?.reading?.peopleRead === TOTAL,
  );
  check(
    'and the people view agrees with the row beside it',
    matchedPage.reading?.held === streamRow?.reading?.held,
  );

  // -------------------------------------------------------------------------
  section('a reading abandoned by a dead process is settled when the list is read');

  /*
    The state this exists for: a pull interrupted by a restart — `systemctl restart attendance` on
    a deploy, or `tsx watch` in development — leaves a `pending` row that no catch block will ever
    settle. The screen draws that as "Sedang membaca" and greys out the read action, which is the
    only control that reaches the takeover inside `beginRosterReading`. So the recovery has to
    happen where the row is READ, or the terminal stays unreadable while the list polls for a write
    nothing is performing.
  */
  const abandoned = await isapiDevice('terbiar');
  const staleReading = await db().deviceRosterReading.create({
    data: {
      deviceId: abandoned,
      status: 'pending',
      // Past the five-minute window `beginRosterReading` treats as abandoned.
      startedAt: new Date(Date.now() - 6 * 60_000),
    },
  });

  /** A claim made just now, to prove the sweep settles the stale one and not every pending row. */
  const live = await isapiDevice('segar');
  const liveReading = await db().deviceRosterReading.create({
    data: { deviceId: live, status: 'pending' },
  });

  const afterSweep = await app.inject({
    method: 'GET',
    url: '/api/identity/roster/devices',
    headers: { cookie },
  });
  const sweptRows = (
    afterSweep.json() as {
      devices: Array<{ id: number; attempt: { status: string; error: string | null } | null }>;
    }
  ).devices;

  const abandonedRow = sweptRows.find((row) => row.id === abandoned);
  check('the list reports the abandoned attempt as failed', abandonedRow?.attempt?.status === 'failed');
  check(
    'with a reason, so the badge is not a bare failure',
    typeof abandonedRow?.attempt?.error === 'string' && abandonedRow.attempt.error.length > 0,
  );
  /*
    Written, not merely reported. A reply that says `failed` over a row still `pending` would leave
    the read action live for one poll and disabled again on the next.
  */
  check(
    'and the row itself is settled, not just the reply',
    (await db().deviceRosterReading.findUnique({ where: { id: staleReading.id } }))?.status ===
      'failed',
  );

  const liveRow = sweptRows.find((row) => row.id === live);
  check('a claim inside the window is left alone', liveRow?.attempt?.status === 'pending');
  check(
    'and stays pending in the table',
    (await db().deviceRosterReading.findUnique({ where: { id: liveReading.id } }))?.status ===
      'pending',
  );

  /*
    The point of settling it: the terminal can be read again. Before this, the stale row refused
    every pull with the busy guard while the screen disabled the control that would have sent one.
  */
  const retried = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(abandoned)}/pull`,
    headers: { cookie },
  });
  check('the terminal accepts a read again', retried.statusCode === 200);

  const retryBody = retried.json() as { readingId?: number };
  await settled(retryBody.readingId ?? 0);

  const openedWhileStale = await app.inject({
    method: 'GET',
    url: `/api/identity/roster/${String(live)}`,
    headers: { cookie },
  });
  check(
    'and the people view reports the live attempt the same way',
    (openedWhileStale.json() as { attempt: { status: string } | null }).attempt?.status ===
      'pending',
  );

  // -------------------------------------------------------------------------
  section('the accept route cannot conjure a staff record');

  const orphan = await app.inject({
    method: 'POST',
    url: `/api/identity/roster/${String(stream)}/accept`,
    headers: { cookie },
    payload: { deviceEmployeeNo: '1002', staffId: 99999999 },
  });
  check('a staffId nobody holds is 404', orphan.statusCode === 404);
  check('still no staff record was created', (await db().staff.count()) === staffBefore);
  check(
    'and the identifier stays in the reading, where the operator can see it',
    (await db().deviceRosterPerson.count({
      where: { readingId: secondReadingId, deviceEmployeeNo: '1002' },
    })) === 1,
  );

  // -------------------------------------------------------------------------
  section('creating a staff record from a reading enrols under the terminal’s own identifier');

  /*
    The defect this section exists for.

    "Buat staf baharu" opens the staff form with the reading's identifier in `No. Staf`, which is
    editable — and correcting it is the expected move, because a unit adopted from another tool
    knows people by numbers that are not staff numbers. While that field was the only carrier of
    the identifier, `pushStaffToDevices` fell back to `staff.employeeNo`: the corrected number
    became a SECOND device user on the unit with no face against it, the roster row for the real
    identifier stayed unmatched, and the form reported the enrolment as a success.

    So the identifier travels on its own now, and these checks are over the two values differing.
  */
  const creator = await sessionFor('cipta', {
    'staff.directory': ['view', 'create'],
    'staff.mapping': ['view', 'create'],
  });

  /*
    The identifier is in the unmapped queue, which is its normal state: it is there because that
    person has been scanning. `assertIdentifierFree` counts that as taken — right for an identifier
    nobody has chosen, backwards for one being claimed deliberately — so keeping the prefilled
    value used to be refused with a conflict while changing it succeeded quietly.
  */
  await db().unmappedDeviceUser.create({
    data: {
      deviceId: stream,
      deviceEmployeeNo: '1003',
      deviceName: 'Ujian Roster Tiga',
      scanCount: 4,
    },
  });

  /** One scan from that identifier, made before anybody knew whose it was. */
  await db().rawEvent.create({
    data: {
      deviceId: stream,
      eventKey: `ujian-roster-${String(stamp)}-1003`,
      eventKind: RawEventKind.identified,
      verifyMethod: VerifyMethod.face,
      eventTime: new Date(Date.now() - 86_400_000),
      employeeNo: '1003',
      arrivedVia: 'pull',
    },
  });

  const correctedNo = `UR-BETUL-${String(stamp)}`;
  const createdFromReading = await app.inject({
    method: 'POST',
    url: '/api/staff',
    headers: { cookie: creator },
    payload: {
      // Deliberately NOT the identifier: this is the operator typing the real staff number over
      // the prefill, which is the move that used to go wrong.
      employeeNo: correctedNo,
      fullName: 'Ujian Roster Dicipta',
      active: true,
      deviceIds: [stream],
      deviceIdentifiers: [{ deviceId: stream, deviceEmployeeNo: '1003' }],
    },
  });
  check('the create answers 200', createdFromReading.statusCode === 200);

  const createdBody = createdFromReading.json() as {
    id?: number;
    sync?: Array<{ deviceId: number; deviceEmployeeNo: string }>;
    identities?: Array<{ deviceId: number; deviceEmployeeNo: string; backfilled: number }>;
  };
  if (typeof createdBody.id === 'number') staffIds.push(createdBody.id);
  const createdId = createdBody.id ?? 0;

  check(
    'the staff record keeps the corrected staff number',
    (
      await db().staff.findUnique({ where: { id: createdId }, select: { employeeNo: true } })
    )?.employeeNo === correctedNo,
  );
  /*
    The fix itself, read off the sync outcome because that is the value handed to `people.upsert`.
    The terminal here is unreachable, so the push fails — which is the point: the enrolment is
    written from the claim, not from a successful device write.
  */
  check(
    'the push is made under the identifier the terminal holds',
    createdBody.sync?.[0]?.deviceEmployeeNo === '1003',
  );

  const claimed = await db().deviceEnrolment.findUnique({
    where: { deviceId_deviceEmployeeNo: { deviceId: stream, deviceEmployeeNo: '1003' } },
    select: { staffId: true, confirmed: true },
  });
  check('the enrolment names the record just created', claimed?.staffId === createdId);
  check('and is confirmed, because a person decided it', claimed?.confirmed === true);

  check(
    'no second device user is created under the corrected staff number',
    (await db().deviceEnrolment.count({
      where: { deviceId: stream, deviceEmployeeNo: correctedNo },
    })) === 0,
  );
  check(
    'so this person holds exactly one identity on that terminal',
    (await db().deviceEnrolment.count({ where: { deviceId: stream, staffId: createdId } })) === 1,
  );
  check(
    'the identifier has left the unmapped queue rather than refusing the claim',
    (await db().unmappedDeviceUser.count({
      where: { deviceId: stream, deviceEmployeeNo: '1003' },
    })) === 0,
  );
  check(
    'the scan that identifier already made became this person’s punch',
    (await db().punch.count({ where: { staffId: createdId } })) === 1,
  );
  check(
    'and the reply reports that recovery instead of leaving it silent',
    createdBody.identities?.[0]?.backfilled === 1,
  );

  /** "Not left unmatched" means this: the clicked row now reports the person. */
  const afterCreate = await app.inject({
    method: 'GET',
    url: `/api/identity/roster/${String(stream)}?q=1003`,
    headers: { cookie },
  });
  const createdRow = (
    afterCreate.json() as {
      rows: Array<{ deviceEmployeeNo: string; matched: { staffId: number } | null }>;
    }
  ).rows.find((row) => row.deviceEmployeeNo === '1003');
  check('the reading row for that identifier is matched to the new record', createdRow?.matched?.staffId === createdId);

  // -------------------------------------------------------------------------
  section('the new field is optional, and absent still means the staff number');

  /*
    `POST /api/staff` is reached by the mobile client and the public API as well as this form, so
    absence has to mean exactly what it meant before the field existed.
  */
  const plainNo = `UR-BIASA-${String(stamp)}`;
  const createdPlain = await app.inject({
    method: 'POST',
    url: '/api/staff',
    headers: { cookie: creator },
    payload: {
      employeeNo: plainNo,
      fullName: 'Ujian Roster Biasa',
      active: true,
      deviceIds: [stream],
    },
  });
  check('a create that never mentions the field answers 200', createdPlain.statusCode === 200);

  const plainBody = createdPlain.json() as {
    id?: number;
    sync?: Array<{ deviceEmployeeNo: string }>;
    identities?: unknown[];
  };
  if (typeof plainBody.id === 'number') staffIds.push(plainBody.id);
  check(
    'and enrols under the staff number, as every existing caller expects',
    plainBody.sync?.[0]?.deviceEmployeeNo === plainNo,
  );
  check('with nothing claimed', plainBody.identities?.length === 0);

  // -------------------------------------------------------------------------
  section('an identifier that is already somebody’s is refused before anything is written');

  const staffBeforeRefusal = await db().staff.count();

  const stolen = await app.inject({
    method: 'POST',
    url: '/api/staff',
    headers: { cookie: creator },
    payload: {
      employeeNo: `UR-CURI-${String(stamp)}`,
      fullName: 'Ujian Roster Curi',
      active: true,
      deviceIds: [stream],
      // Accepted onto `subject` earlier in this script. Writing it here would move that person's
      // scans onto a different record, which is the case worth refusing.
      deviceIdentifiers: [{ deviceId: stream, deviceEmployeeNo: '1001' }],
    },
  });
  check('it answers 409', stolen.statusCode === 409);
  check('naming who holds the identifier', stolen.body.includes('Ujian Roster Staf'));
  /*
    Refused BEFORE `staff.create`. A 409 raised afterwards would report a failure over a record
    that exists, and the retry would then be refused as a duplicate staff number.
  */
  check('and creates nobody', (await db().staff.count()) === staffBeforeRefusal);
  check(
    'the existing mapping still names the person it was accepted onto',
    (
      await db().deviceEnrolment.findUnique({
        where: { deviceId_deviceEmployeeNo: { deviceId: stream, deviceEmployeeNo: '1001' } },
        select: { staffId: true },
      })
    )?.staffId === subject.id,
  );

  const unticked = await app.inject({
    method: 'POST',
    url: '/api/staff',
    headers: { cookie: creator },
    payload: {
      employeeNo: `UR-LUAR-${String(stamp)}`,
      fullName: 'Ujian Roster Luar',
      active: true,
      deviceIds: [],
      deviceIdentifiers: [{ deviceId: stream, deviceEmployeeNo: '1004' }],
    },
  });
  check(
    'an identifier for a terminal nothing will push to is refused rather than dropped',
    unticked.statusCode === 409,
  );
  check('and creates nobody either', (await db().staff.count()) === staffBeforeRefusal);

  // -------------------------------------------------------------------------
  section('a reading does not block the terminal being deleted');

  /*
    `removal.ts` classifies both tables on the swept side: a reading is a cache of what a terminal
    said, re-readable by definition, and the human's decision lives in `device_enrolments`, which
    blocks. Proving the classification is WIRED and not merely documented is the point — the
    docblock table and `removeDevice` are two separate things and only one of them runs.
  */
  const disposable = await isapiDevice('padam');
  await db().device.update({ where: { id: disposable }, data: { active: false } });

  const seeded = await db().deviceRosterReading.create({
    data: { deviceId: disposable, status: 'succeeded', readAt: new Date(), peopleRead: 2 },
  });
  await db().deviceRosterPerson.createMany({
    data: [
      { readingId: seeded.id, deviceEmployeeNo: '2001', deviceName: 'ujian roster padam' },
      { readingId: seeded.id, deviceEmployeeNo: '2002', deviceName: 'ujian roster padam' },
    ],
  });

  const deviceList = await app.inject({ method: 'GET', url: '/api/devices', headers: { cookie } });
  const deviceRow = (
    deviceList.json() as Array<{ id: number; removal?: { removable: boolean } }>
  ).find((row) => row.id === disposable);
  check('the device list still reports it as removable', deviceRow?.removal?.removable === true);

  const removed = await app.inject({
    method: 'DELETE',
    url: `/api/devices/${String(disposable)}`,
    headers: { cookie },
  });
  check('the delete succeeds', removed.statusCode === 200);

  const swept = (
    removed.json() as { swept?: { rosterReadings: number; rosterPeople: number } }
  ).swept;
  check('the reply reports the reading as swept', swept?.rosterReadings === 1);
  check('and the people in it', swept?.rosterPeople === 2);

  check(
    'the reading is gone',
    (await db().deviceRosterReading.count({ where: { deviceId: disposable } })) === 0,
  );
  check(
    'and so are its people',
    (await db().deviceRosterPerson.count({ where: { readingId: seeded.id } })) === 0,
  );
} finally {
  await app.close();

  /**
   * Cleanup reports what it could not remove.
   *
   * Dependents first and in reference order. The device delete cascades most of them, but naming
   * each keeps the failure specific when one does block — and a cleanup that hides its own
   * failures turns every leftover row into the same investigation later.
   */
  const sweep = async (what: string, run: () => Promise<unknown>): Promise<void> => {
    try {
      await run();
    } catch (error) {
      failures += 1;
      console.log(`  FAIL cleanup: ${what} — ${error instanceof Error ? error.message : 'ralat'}`);
    }
  };

  const prisma = db();
  if (devices.length > 0) {
    await sweep('roster people', () =>
      prisma.deviceRosterPerson.deleteMany({ where: { reading: { deviceId: { in: devices } } } }),
    );
    await sweep('roster readings', () =>
      prisma.deviceRosterReading.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    await sweep('enrolments', () =>
      prisma.deviceEnrolment.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    // Before the raw events they point at, and before the devices those cascade from. Named
    // rather than left to the cascade so a blocked delete says which table blocked it.
    await sweep('punches', () => prisma.punch.deleteMany({ where: { deviceId: { in: devices } } }));
    await sweep('raw events', () =>
      prisma.rawEvent.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    await sweep('commands', () =>
      prisma.deviceCommand.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    await sweep('unmapped identifiers', () =>
      prisma.unmappedDeviceUser.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    await sweep('sync state', () =>
      prisma.deviceSyncState.deleteMany({ where: { deviceId: { in: devices } } }),
    );
    // Before the connectors: `devices.agentId` is `Restrict`, so an agent with a terminal
    // still pointing at it refuses to go.
    await sweep('devices', () => prisma.device.deleteMany({ where: { id: { in: devices } } }));
  }
  if (agents.length > 0) {
    await sweep('connectors', () => prisma.deviceAgent.deleteMany({ where: { id: { in: agents } } }));
  }
  if (staffIds.length > 0) {
    // Accounts and their sessions cascade from the staff row.
    await sweep('staff', () => prisma.staff.deleteMany({ where: { id: { in: staffIds } } }));
  }
  if (roles.length > 0) {
    await sweep('roles', () => prisma.role.deleteMany({ where: { id: { in: roles } } }));
  }

  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua lulus' : `\n${String(failures)} semakan GAGAL`);
process.exit(failures === 0 ? 0 : 1);
