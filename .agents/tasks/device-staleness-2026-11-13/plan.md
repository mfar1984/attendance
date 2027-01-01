# Per-terminal staleness behind a live connector

A terminal served by a connector reports `online` forever once it has been observed once. The
connector's own rule has no staleness bound (`apps/agent/src/state.ts:130-137`), and for a
callback protocol (`ta-push`) nothing probes the unit, so the absence of contact is invisible.
Device 6 `Pejabat Faeez` has been green for ~18 hours on the strength of one hand-run handshake.

This closes it **in the cloud**, at the one place a connector report is written.

---

## Settled design

### 1. Chosen layer: cloud-only. No change to `apps/agent`.

The heartbeat already carries the evidence. `agentDeviceReportSchema`
(`packages/shared/src/schemas/agent.ts:130-141`) has `lastSeenAt: z.coerce.date().nullable()`
per device, and the route writes it straight onto the row at
`apps/server/src/agent/routes.ts:219`. So the cloud holds, on every beat, both the claim
(`report.status`) and the evidence for it (`report.lastSeenAt`), and can refuse a claim the
evidence does not support.

**It must be applied at heartbeat ingest, not in a sweep.** A second sweep alongside
`strandSilentAgentDevices` would fight the heartbeat: the sweep writes `offline`, then the next
beat (≤ 60 s later) writes the connector's unbounded `online` back. The badge would flap every
minute, which is worse than no rule. The heartbeat route is the only writer of these columns for
an agent terminal — `health.ts:65-71` returns early for them and `syncDevice` no-ops them, both
deliberately — so the fix belongs inside that one writer. The two layers then compose cleanly:

| Failure | Who notices | Where |
|---|---|---|
| connector goes silent | `strandSilentAgentDevices` on the sync timer | `agent-liveness.ts:113` |
| connector alive, one terminal mute | the heartbeat route, on arrival | `agent/routes.ts:214` (this change) |

Nothing in `apps/agent` is touched, so no `AGENT_VERSION` bump and no coordinated deploy.

### 2. The staleness rule, and where the bound comes from

The bound is **derived from the poll interval the connector actually tells the unit to use**, not
invented. `apps/agent/src/listener.ts:401` sends `Delay=30` in the handshake reply — "seconds
between polls for queued work" — and the cloud's own direct route sends the identical line at
`apps/server/src/ingest/iclock.ts:153`. Every one of those polls hits `state.notePush()`
(`listener.ts` handlers for `/iclock/cdata` GET+POST, `/iclock/getrequest`, `/iclock/devicecmd`),
so for a `ta-push` unit the poll *is* the liveness signal and its cadence is known: 30 seconds.

That number becomes one named constant, `TA_PUSH_POLL_SECONDS`, in
`packages/terminal-drivers/src/zkteco/protocol.ts` — the module whose own docblock says ADMS wire
facts are isolated there so a correction is one edit. The bound is a multiple of it:

```
TERMINAL_SILENCE_POLLS = 30
TERMINAL_SILENCE_MS    = TA_PUSH_POLL_SECONDS * TERMINAL_SILENCE_POLLS * 1000   // 15 minutes
```

The rule, per reported device. It returns both fields the route writes, so a pass-through branch
hands back the connector's own `lastError` untouched and only the stale branch substitutes prose —
that way `lastError: verdict.lastError` at the call site is identical to today's behaviour
everywhere the rule does not fire:

```
reportedDeviceStatus(report, protocol, now, windowMs) -> { status, lastError }
  not a callback protocol      → { report.status,  report.lastError }   exempt, see case 4
  report.status !== 'online'   → { report.status,  report.lastError }   offline/degraded/unknown pass through
  report.lastSeenAt === null   → { 'unknown',      report.lastError }   no evidence; cannot claim online
  now - lastSeenAt <= window   → { 'online',       report.lastError }   within 30 polls
  otherwise                    → { 'offline',      terminalSilenceReason(report.lastSeenAt, windowMs) }
```

**Why 30 polls, stated the way `AGENT_SILENCE_MS` states thirty minutes.** The report is judged the
moment it arrives, against a timestamp the connector composed seconds earlier — `cloud.ts` makes
one `fetch` with a 30 s timeout and retries by recomposing on the next tick, so no stale body is
replayed. The heartbeat interval therefore does **not** have to fit inside this bound, which is why
it can be half of `AGENT_SILENCE_MS` instead of larger. The 30× margin over one poll buys three
things that are each real: a dropped poll on the terminal→Pi hop, a unit busy applying an enrolment
(`Delay` is a floor, not a guarantee), and up to fourteen minutes of Pi clock skew — the Pi has no
battery-backed clock and `report.lastSeenAt` is a Pi-side `new Date()` compared against the cloud's.
It also survives `Delay` being raised to 2 minutes without crying wolf. Being late costs a delayed
alert; being early costs an operator who learns to ignore the badge, and device 6 has been green
for 18 hours, so the asymmetry is not close.

**The one drift risk, named rather than hidden.** `listener.ts:401` keeps its literal `30`;
converging it would mean touching `apps/agent` for a version bump and two site updates with no
behaviour change. Instead the suite *pins* it: `test-agent-listener.mts` builds the real listener
and asserts the advertised `Delay=` equals `TA_PUSH_POLL_SECONDS`, so changing one end fails a test
that names the other.

### 3. How constraint 1 is preserved

`SiteState.report()` returns `status: unknown, lastSeenAt: null` for any device it has observed
nothing about (`state.ts:127-137` — `empty()` on a cache miss). A connector that just started has
observed nothing, so **every** device in its roster is reported `unknown` with a null timestamp.

The rule never looks at those: the second gate is `report.status !== 'online'`, and `unknown` exits
there unchanged. Nothing can flip offline on a restart, and that holds **regardless of how long the
restart took** — there is no arithmetic involving the restart duration anywhere in the rule. The
docblock at `state.ts:122-125` stays true, and the dashboard behaviour on restart is byte-for-byte
what it is today: grey for at most one poll (ta-push) or one pull (isapi), then green again.

A knock-on worth having: the route currently nulls the stored `Device.lastSeenAt` whenever a report
carries none (`routes.ts:219`), so a connector restart erases the evidence of when a terminal last
really reported. That is the exact mistake `strandSilentAgentDevices` documents avoiding
(`agent-liveness.ts:96-101`), and the same `data` block already has the don't-overwrite-with-null
pattern on the three lines below it (`serialNumber`, `firmware`, `model`). Item 6 applies it here.

### 4. The five cases

`now` is the moment the heartbeat lands. Window = 15 min.

| # | Situation | Connector reports | Rule outcome | Stored status | Why |
|---|---|---|---|---|---|
| 1 | ZKTeco `ta-push` polling normally | `online`, `lastSeenAt` ≤ ~30 s old | callback · online · fresh | **`online`** | the poll it just made is the liveness signal; 30× margin on the bound |
| 2 | ZKTeco `ta-push` unplugged an hour ago | `online`, `lastSeenAt` 60 min old | callback · online · stale | **`offline`** + prose, bell rings | 120 missed polls; on a callback protocol silence past the interval is positive evidence, not absent evidence |
| 3 | ZKTeco `ta-push` that has never dialled in | `unknown`, `lastSeenAt: null` | not `online` → pass through | **`unknown`** (BELUM DIPERIKSA) | nothing has been observed, and from the report alone this is indistinguishable from a fresh restart — which constraint 1 forbids calling dead. Not green, and `SEEN` is empty. Bell stays quiet: a stated limitation, below |
| 4 | Hikvision via connector, pulled normally | `online`, `lastSeenAt` ≤ `PULL_SECONDS` old | not a callback protocol → exempt | **`online`** | the connector *dials* this unit, so a failure is observable and already flips it (`puller.ts:137` → `notePullFailure` → `errorSeq > contactSeq` → `offline`). And `PULL_SECONDS` is configurable to 3600 (`agent/config.ts:74`), so silence here is not evidence — a 15 min bound would mark a unit being successfully pulled every half hour as dead |
| 5 | Connector restarted 60 s ago | every device `unknown`, `lastSeenAt: null` | not `online` → pass through | **`unknown`** | no false alarm on restart; the first poll or pull inside one beat restores `online` |

**Stated limitation, case 3 and its cousin.** A terminal whose connector restarted *after* it died
reverts from `offline` to `unknown`, because the connector's state is in memory and its report then
carries no evidence either way. Grey, not green, and with item 6 the `SEEN` column still shows the
last real contact — but the bell does not ring. Closing that needs the cloud to judge on the stored
column rather than the report, which pulls the heartbeat interval and the restart duration into the
bound and puts constraint 1 at risk. Not done here, deliberately.

### 5. What device 6 will read

Device 6: `ta-push`, connector 7 (alive and heartbeating), `Device.lastSeenAt` = `2026-11-12 19:38`
from the one hand-run handshake, nothing since.

On the first heartbeat after deploy (≤ 60 s): protocol is callback, report says `online`, age ≈ 18 h
> 15 min → **`status = 'offline'`**, `lastError` = the staleness prose naming `2026-11-12 19:38 UTC`,
`lastErrorAt` = now (written once). `lastSeenAt` stays `12/11 19:38` — it is the evidence of how long
attendance has been missing.

On screen: the Device List badge reads **OFFLINE** (`device.status.offline`), the SEEN column still
reads `12/11 19:38`, the expanded row shows the prose (`DevicesPage.tsx:859-863` renders `lastError`
verbatim), and the alert bell counts it — `routes/alerts.ts:49` filters `status === 'offline'`, which
is the bell that stayed silent through Sibu's twenty-two days.

If connector 7 is restarted afterwards, it reads **BELUM DIPERIKSA** with SEEN still `12/11 19:38`.
Either way it is never green again until the terminal actually dials in.

### 6. `AGENT_VERSION`: does not move. Deploy is cloud-only.

`AGENT_VERSION` stays `0.3.2` (`packages/shared/src/schemas/agent.ts:334`). Nothing under
`apps/agent` changes, no heartbeat field is added or removed, and the wire contract is byte-identical
in both directions — so the strict-object rejection trap does not apply and an old connector talking
to the new cloud is unaffected.

`packages/terminal-drivers` gains one exported constant. The connector does not import it, so its
compiled behaviour is unchanged and no site needs to rebuild. Raising `AGENT_VERSION` would be wrong
here: it would grey-to-blue the update button at both sites and ask for two rebuilds that change
nothing, which is two chances for a build to fail at a machine nobody is standing at.

**Per-site steps: none.** Cloud only, and the order question does not arise.

```bash
# PELAYAN KEHADIRAN
systemctl list-units --type=service --all | grep -i attend
cd /var/www/attendance.maximumbuilders.my/html
git log --oneline -1
git pull
npm ci
npm run build:prod
chown -R www-data:www-data .
sudo systemctl restart attendance
```

No migration. Confirm after restart: device 6's badge turns OFFLINE within one minute and the alert
bell gains an entry.

### 7. Schema / migration: not required

No Prisma schema change. The rule writes `Device.status`, `lastError`, `lastErrorAt` and leaves
`lastSeenAt` alone — all four columns exist and are already written by this exact route. Nothing is
added to a heartbeat schema either. If the implementer finds a reason a column is needed, stop and
report it rather than writing a migration.

### 8. Labels: none

`Device.lastError` is prose stored in the source language and rendered verbatim, exactly as
`silenceReason()` (`agent-liveness.ts:74-86`) already does for the layer above. That is the documented
exception for server prose and history columns, so **no new keys in
`packages/shared/src/labels.ts` and none in `scripts/translations/en.ts`**. The status badge reuses
`device.status.offline` / `device.status.unknown`, which exist (`labels.ts:610-613`). `missing=0` and
`YATIM=0` should therefore be unchanged, not newly satisfied — if either moves, something was added
that should not have been.

---

## Implementation plan

- [ ] 1. Name the ADMS poll interval in the protocol module.
      Add `export const TA_PUSH_POLL_SECONDS = 30;` to
      `packages/terminal-drivers/src/zkteco/protocol.ts` (beside `ICLOCK_PATH` at line 26), with a
      docblock saying it is the `Delay=` the handshake advertises, that it is what the cloud's
      staleness bound is derived from, and naming **both** writers of the number —
      `apps/agent/src/listener.ts:401` and `apps/server/src/ingest/iclock.ts:153` — so whoever
      changes one finds the other. Add `TA_PUSH_POLL_SECONDS` to the existing
      `} from './zkteco/protocol.js';` export list in `packages/terminal-drivers/src/index.ts`
      (alphabetically, after `ICLOCK_PATH`).
      Files: `packages/terminal-drivers/src/zkteco/protocol.ts`,
      `packages/terminal-drivers/src/index.ts`
      Verify: `cd f:\Programming\attendance; npx tsc --build` exits 0 and
      `packages/terminal-drivers/dist/index.d.ts` declares the constant (the server resolves it from
      `dist`, so an unbuilt package fails item 3 as "has no exported member").

- [ ] 2. Use the constant in the cloud's own handshake.
      In `apps/server/src/ingest/iclock.ts`, add `TA_PUSH_POLL_SECONDS` to the existing
      `import { decodeAttlogLine } from '@attendance/terminal-drivers';` (line 6) and replace the
      literal at line 153 with `` `Delay=${String(TA_PUSH_POLL_SECONDS)}`. `` Keep the comment above
      it. Leave `ErrorDelay=30` (line 150) alone — it is a different number with a different job.
      Depends on item 1.
      Files: `apps/server/src/ingest/iclock.ts`
      Verify: `cd apps\server; npx tsc --noEmit` exits 0.

- [ ] 3. Add the per-terminal rule to the liveness module.
      In `apps/server/src/devices/agent-liveness.ts`, under a new section header after
      `strandSilentAgentDevices`, add:
      `TERMINAL_SILENCE_POLLS = 30`; `TERMINAL_SILENCE_MS = TA_PUSH_POLL_SECONDS *
      TERMINAL_SILENCE_POLLS * 1000`; `terminalIsSilent(report: { lastSeenAt: Date | null }, now =
      new Date(), windowMs = TERMINAL_SILENCE_MS): boolean` returning `false` for a null timestamp
      and `false` for a future one; `terminalSilenceReason(lastSeenAt: Date, windowMs: number):
      string` — Malay prose quoting the **absolute** timestamp
      (`toISOString().slice(0,16).replace('T',' ')`) and the window in whole minutes, never an
      elapsed duration, because a message that changes every beat would keep moving `lastErrorAt`;
      and `reportedDeviceStatus(report: Pick<AgentDeviceReport, 'status' | 'lastSeenAt' |
      'lastError'>, protocol: string, now?, windowMs?): { status: DeviceStatus; lastError: string |
      null }` implementing the five-line rule in §2 above. Imports to add:
      `isCallbackProtocol`, `type AgentDeviceReport` from `@attendance/shared`,
      `TA_PUSH_POLL_SECONDS` from `@attendance/terminal-drivers`. Document why this layer exists
      beside the sweep (connector alive, terminal mute) and why it is applied on arrival rather than
      on a timer (a sweep would fight the heartbeat and the badge would flap).
      Depends on item 1.
      Files: `apps/server/src/devices/agent-liveness.ts`
      Verify: `cd apps\server; npx tsc --noEmit` exits 0.

- [ ] 4. Apply the verdict in the heartbeat route.
      In `apps/server/src/agent/routes.ts`, import `reportedDeviceStatus` from
      `../devices/agent-liveness.js` — and only that, since the window is the function's own
      default and an unused import fails the typecheck. Inside the loop at line 204, after
      the `if (!owned)` guard, compute
      `const verdict = reportedDeviceStatus(report, owned.protocol);` and change the `data` block
      (lines 216-225) so `status: verdict.status` replaces `status: report.status` and
      `lastError: verdict.lastError` replaces `lastError: report.lastError`. Leave
      `clockDriftS` and the three conditional identity fields untouched. Add a comment saying the
      connector's claim is bounded by the evidence in the same report, and why that is the cloud's
      job and not the connector's.
      Depends on item 3.
      Files: `apps/server/src/agent/routes.ts`
      Verify: `cd apps\server; npx tsc --noEmit` exits 0; the route assertions in item 7 are what
      actually prove the wiring.

- [ ] 5. Stop `lastErrorAt` moving on every beat.
      Same `data` block. Replace `lastErrorAt: report.lastError === null ? null : new Date()` with a
      write that only fires when the message actually changed:
      `...(verdict.lastError === owned.lastError ? {} : { lastErrorAt: verdict.lastError === null ?
      null : new Date() })`. `owned` is the full `Device` row (`devices/agents.ts:373`), so
      `owned.lastError` is in scope. Comment it with the reason: the beat repeats every sixty
      seconds, and rewriting the timestamp each time destroys when the condition began — the same
      guard `withholdUnreadable` already applies at `agent/routes.ts:505` and the sweep applies via
      its status filter.
      Depends on item 4.
      Files: `apps/server/src/agent/routes.ts`
      Verify: `cd apps\server; npx tsc --noEmit` exits 0; asserted by the two-identical-beats check
      in item 7.

- [ ] 6. Stop a connector restart erasing a terminal's last-seen evidence.
      Same `data` block: replace `lastSeenAt: report.lastSeenAt` (line 219) with
      `...(report.lastSeenAt === null ? {} : { lastSeenAt: report.lastSeenAt })`, matching the
      pattern the next three lines already use. Comment: `lastSeenAt` is when this terminal last
      really reported and is the number somebody uses to work out how long attendance has been
      missing — the connector's memory being empty after a restart does not un-happen it.
      Depends on item 4.
      Files: `apps/server/src/agent/routes.ts`
      Verify: `cd apps\server; npx tsc --noEmit` exits 0; asserted in item 7.

- [ ] 7. Extend `scripts/test-agent-liveness.mts` with the per-terminal layer, pure rule first and
      then the real route. One suite for both layers, because they compose and a change to either
      should run the other's assertions. Reuse the existing `check()` harness, `NOW`/`ago()`
      fixtures and `cleanup` array; add `buildApp()` + `app.inject()` the way
      `scripts/test-agent-routes.mts` does (no port, no password), and `await app.close()` before
      `disconnectDb()`.

      *Section "Aturan satu terminal" — pure, no database:* 10 s ago → not silent; exactly one poll
      interval ago → not silent; `TERMINAL_SILENCE_MS - 1000` → not silent; `+ 1000` → silent;
      18 h ago (device 6) → silent; `lastSeenAt: null` → **not** silent; 5 min in the future (Pi
      clock ahead) → not silent; `TERMINAL_SILENCE_MS >= TA_PUSH_POLL_SECONDS * 1000 * 10` (the
      margin is at least ten polls, asserted not trusted); `TERMINAL_SILENCE_MS < AGENT_SILENCE_MS`
      (a mute terminal surfaces before a dark site).

      *Section "Keputusan laporan" — pure:* `ta-push` + `online` + stale → `offline` and a
      non-null reason that contains the stale timestamp; `ta-push` + `online` + fresh → `online`
      with reason `null`; `ta-push` + `unknown` + null → `unknown`, reason `null` (**cases 3 and
      5**); `ta-push` + `offline` + stale → `offline` keeping the connector's **own** message (an
      explicit failure report is better information than a timestamp); `isapi` + `online` + stale
      45 min → `online` (**case 4**, proven with a stale timestamp so the exemption is shown to be
      real rather than merely not triggered); `isapi` + `online` + fresh → `online`;
      `dahua-cgi` + `online` + stale → `online` (the exemption follows
      `REQUEST_RESPONSE_PROTOCOLS`, not a hardcoded `'isapi'`); the reason computed at two
      different `now` values is byte-identical (so item 5 writes `lastErrorAt` once).

      *Section "Melalui route" — `buildApp()` + `inject('/agent/heartbeat')`:* create a
      `deviceAgent` with `issueEnrolToken()`/`issueAgentKey()`, `POST /agent/enrol` for the `hkag_`
      secret, then three devices on it — `ta-push` stale, `ta-push` fresh, `isapi` stale (no
      `passwordEncrypted` is safe: `rosterFor` maps null to null at `agent/routes.ts:553`). Assert:
      the stale `ta-push` row lands `status === 'offline'` (**case 2**, the wiring `tsc` cannot
      certify); its `lastSeenAt` is still the stale instant, neither `now` nor null; its
      `lastError` is the staleness prose; the fresh `ta-push` row lands `online` (**case 1**); the
      stale `isapi` row lands `online` (**case 4** through the real route); a second identical
      heartbeat leaves `lastErrorAt` unchanged (item 5); a heartbeat reporting `online` with a
      fresh timestamp recovers the row to `online` with `lastError === null`; and finally a
      heartbeat reporting **every** device as `unknown`/`lastSeenAt: null` — which is literally what
      a just-restarted connector sends — leaves no row `offline`, leaves the `ta-push` row
      `unknown`, and leaves its stored `lastSeenAt` intact (**case 5** and items 1/6).

      Cleanup: collect ids and remove in reference order with the reporting `sweep()` helper from
      `test-agent-routes.mts` (deviceCommand, attendanceException, unmappedDeviceUser, rawEvent,
      deviceSyncState, device, deviceAgent) — failures counted, never swallowed.
      Depends on items 3-6.
      Files: `scripts/test-agent-liveness.mts`
      Verify: `cd f:\Programming\attendance; node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-agent-liveness.mts`
      prints `Semua lulus` and exits 0, with every new check listed `[ok]`. Re-run it a second time:
      it must pass again (no rows left behind).

- [ ] 8. Pin the interval the bound is derived from, at the connector end.
      In `scripts/test-agent-listener.mts`, in the existing "ZKTeco callback, attributed from
      memory" block that already injects `GET /iclock/cdata?SN=VGU6262300102&Stamp=77` (line ~309),
      assert `handshake.body.includes(\`Delay=${String(TA_PUSH_POLL_SECONDS)}\`)` — the connector
      advertises the interval the cloud's staleness bound is derived from — importing the constant
      from `@attendance/terminal-drivers`. Then add one assertion that a fresh `SiteState` given a
      single `notePush(1)` reports `status === 'online'` with a non-null `lastSeenAt` — the
      connector's claim is unconditional, with no staleness term anywhere in it — and comment that
      this is deliberately left as it is: the bound lives in the cloud, which is what makes this
      fix need no `AGENT_VERSION` bump, and the cloud must therefore never take `status` on trust.
      (Do not try to age the observation here; `notePush` stamps `new Date()` and there is no clock
      injection in `state.ts`. The aged cases are covered by the pure rule in item 7.)
      Depends on item 1.
      Files: `scripts/test-agent-listener.mts`
      Verify: `cd f:\Programming\attendance; node node_modules/tsx/dist/cli.mjs scripts/test-agent-listener.mts`
      exits 0 (this script sets its own env; no `--env-file`).

- [ ] 9. Run the full DONE list and the neighbouring suites, then commit.
      Commands, in order, with `Start-Sleep -Seconds 8` between the script runs (the global 300
      req/min limiter in `app.ts` makes back-to-back suites fail as if they were regressions):
      `cd f:\Programming\attendance; npx tsc --build` ·
      `cd packages\shared; npx tsc --build` ·
      `cd apps\server; npx tsc --noEmit` ·
      `cd apps\web; npx tsc --noEmit; npx vite build` ·
      `cd apps\agent; npx tsc --noEmit` ·
      `node node_modules/tsx/dist/cli.mjs scripts/missing-en.mts` (must read `missing=0`) ·
      the orphan one-liner from `.kiro/steering/translation.md` (must read `YATIM=0`) ·
      `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-agent-liveness.mts` ·
      `node node_modules/tsx/dist/cli.mjs scripts/test-agent-listener.mts` ·
      `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-agent-routes.mts` (it
      asserts the heartbeat applies a reported status and a reported drift — the suite most likely
      to be broken by items 4-6).
      Then stage the seven files **individually by name** and commit; never `git add .`, and leave
      the untracked `.agents/` directory alone. Do not push.
      Depends on items 1-8.
      Verify: every command above exits 0; `git status --short` shows no unintended file staged and
      `.agents/` still untracked.

---

## Digest

Baseline measured in this step on the current tree (no code changed):
`npx tsc --build` → 0 · `apps/server npx tsc --noEmit` → 0 · `apps/agent npx tsc --noEmit` → 0 ·
`scripts/missing-en.mts` → `registry=4471 english=4471 missing=0 stale=0 placeholderDrift=0
identical=178` · orphan one-liner → `KUNCI=4471 YATIM=0`. The suites named below were **not** run in
this step (design only); item 9 runs them.

| File | Block to change | Covered by |
|---|---|---|
| `packages/terminal-drivers/src/zkteco/protocol.ts` | new `export const TA_PUSH_POLL_SECONDS = 30;` beside `export const ICLOCK_PATH = '/iclock';` (line 26) | item 8 (`test-agent-listener.mts`), item 7 (margin assertions) |
| `packages/terminal-drivers/src/index.ts` | the `export { … } from './zkteco/protocol.js';` list containing `ICLOCK_PATH` | compile: item 3 resolves the constant from `dist/index.d.ts` |
| `apps/server/src/ingest/iclock.ts` | import at line 6; `'Delay=30'` at line 153 inside the `GET ${ICLOCK_PATH}/cdata` handler (line 129) | `cd apps\server; npx tsc --noEmit` |
| `apps/server/src/devices/agent-liveness.ts` | new section after `strandSilentAgentDevices(now = new Date()): Promise<StrandedSweep>` (line 113): `TERMINAL_SILENCE_POLLS`, `TERMINAL_SILENCE_MS`, `terminalIsSilent()`, `terminalSilenceReason()`, `reportedDeviceStatus()`. Existing `AGENT_SILENCE_MS` (48), `agentIsSilent` (60), `silenceReason` (74) untouched | `test-agent-liveness.mts` pure sections (items 7) |
| `apps/server/src/agent/routes.ts` | the `for (const report of body.devices)` loop, lines 204-227: `status:` (217), `lastSeenAt:` (219), `lastError:` (220), `lastErrorAt:` (221) inside `prisma.device.update` (214). `owned` is a full `Device` from `agentDevice()` (`devices/agents.ts:373`), so `owned.protocol` and `owned.lastError` are in scope | `test-agent-liveness.mts` route section; `test-agent-routes.mts` heartbeat section |
| `scripts/test-agent-liveness.mts` | add two pure sections and one `buildApp()`/`inject()` section; extend the existing `cleanup` array | itself |
| `scripts/test-agent-listener.mts` | the "ZKTeco callback, attributed from memory" block, `app.inject('GET /iclock/cdata?SN=VGU6262300102&Stamp=77')` at line ~309 | itself |

Not changed, deliberately: `apps/agent/**` (so `AGENT_VERSION` at
`packages/shared/src/schemas/agent.ts:334` stays `0.3.2`), `packages/shared/src/labels.ts`,
`scripts/translations/en.ts`, `apps/server/prisma/schema.prisma`, `apps/web/**`.
