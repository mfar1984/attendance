# Review — per-terminal staleness behind a live connector

Base: `89f3ff230e6976abf3c9bf4c20961b21ccff861c`
Reviewed commit: `20aad03` — "fix: terminal yang bisu di belakang connector hidup tidak lagi kekal ONLINE"

**Verdict: APPROVED. No blockers.**

## Files in the commit

```
apps/server/src/agent/routes.ts
apps/server/src/devices/agent-liveness.ts
apps/server/src/ingest/iclock.ts
packages/terminal-drivers/src/index.ts
packages/terminal-drivers/src/zkteco/protocol.ts
scripts/test-agent-listener.mts
scripts/test-agent-liveness.mts
```

No `apps/agent`, no `apps/web`, no `packages/shared/src/labels.ts`, no `scripts/translations/en.ts`,
no `apps/server/prisma/**`, no `*.sql`. Matches the plan's "Not changed, deliberately" list
(`plan.md:383-385`) exactly.

## The rule is reachable on the writing path

`agent/routes.ts:236` calls `reportedDeviceStatus(report, owned.protocol)` and the `prisma.device.update`
at `:238` writes `verdict.status` (`:240`) and `verdict.lastError` (`:252`). It is not merely defined.

`owned` comes from `agentDevice()` (`devices/agents.ts:373`), a `findFirst` with no `select`, so it
returns the whole `Device` row — `owned.protocol` and `owned.lastError` are both genuinely populated,
not a Prisma `select` omission that `tsc` would have let through.

The docblock's claim that the heartbeat route is the only writer of these columns for an agent terminal
holds on inspection of every `device.update`/`updateMany` in the server:

| Writer | Agent terminal? |
|---|---|
| `devices/health.ts:131,187` | returns early at `:65` when `device.agentId !== null` |
| `ingest/iclock.ts:525` | returns early at `:498-512` for `agentId !== null` |
| `sync/worker.ts:186,191,219` | returns early at `:83` for `agentId !== null` |
| `agent/routes.ts:539` (`withholdUnreadable`) | writes `offline` only — never `online` |
| `devices/agent-liveness.ts:142` (the sweep) | writes `offline` only |
| `devices/routes.ts:416,587`, `devices/terminal.ts:203,613` | clock fields, or `offline` on reboot |
| `ingest/routes.ts:149,207` | Hikvision `/hik/events` push; ISAPI only, and ISAPI is exempt |

So nothing writes `online` over the bound.

The prose reaches the operator: `DevicesPage.tsx:859-861` renders `row.lastError` raw on the expanded
row, and `routes/alerts.ts:49` counts devices whose status is `offline`, so the bell fires.

## The five cases are proven by assertions that would fail if the rule were removed

Pure, in `scripts/test-agent-liveness.mts` (section "Keputusan laporan"):

- case 1 — `reportedDeviceStatus(online, 30s ago, taPush)` ⇒ `online`, `lastError === null`
- case 2 — `(online, 1h ago, taPush)` ⇒ `offline` **and** message contains `2026-11-12 09:00`
- case 3/5 — `(unknown, null, taPush)` ⇒ `unknown`, `lastError === null`
- case 4 — `(online, 45m ago, isapi)` ⇒ `online`; also `dahuaCgi` ⇒ `online`, so the exemption follows
  `REQUEST_RESPONSE_PROTOCOLS` rather than a hardcoded string
- plus `(online, null, taPush)` ⇒ `unknown` (claim with no evidence is downgraded, not killed)

Through the real route, via `buildApp()` + `inject('/agent/heartbeat')`:

- case 2 — `muteRow.status === offline` after a beat claiming `online` with an 18-hour-old `lastSeenAt`,
  and `muteRow.lastError.includes('tidak melaporkan apa-apa sejak')`
- case 1 — `pollingRow.status === online && lastError === null`
- case 4 — `pulledRow.status === online` with a 45-minute-old pull
- case 5 — a second beat with `status: unknown, lastSeenAt: null` for all three devices:
  `afterRestart.every(row => row.status !== offline)`, `mute` reads `unknown`, and
  `mute.lastSeenAt !== null` (the prior contact survives)
- case 3 — a freshly created device never reported on: `status === unknown && lastSeenAt === null`

Removal check: if `reportedDeviceStatus` were deleted and `status: report.status` restored, the route
would write `online` for `mute`, failing `muteRow.status === DeviceStatus.offline`; the pure case-2
assertion and the `lastError` prose assertion would fail as well. The assertions are load-bearing, not
tautological.

Two further assertions worth noting because they guard the design rather than the happy path:
`lastErrorAt` does not move across two identical beats (so the record of when silence began survives
the 60-second cadence), and `early.lastError === later.lastError` twenty minutes apart (the message
quotes an instant, never an elapsed duration — which is what makes the previous guard work).

## Constraint 1: a fresh or 60-second-old connector cannot flip terminals offline

`apps/agent/src/state.ts` is untouched and holds its observations in memory only — `lastPushAt` /
`lastPullAt` are never persisted (`state.ts:18-19,32-33,72,82`). So a restarted connector reports
`status: unknown, lastSeenAt: null` for every terminal.

`reportedDeviceStatus` then returns on its second branch (`report.status !== online`) with the
connector's own values, writing `unknown`. `terminalIsSilent` additionally returns `false` for a null
timestamp (`agent-liveness.ts:253`), so there is no path from an empty connector memory to `offline`.
Asserted both purely and through the route.

The `lastSeenAt` write is now conditional (`routes.ts:245`), so the restart also no longer erases the
column that answers "how long has attendance been missing". That is a behaviour change, and it is in
the safe direction.

## Device 6 can no longer read ONLINE

`Pejabat Faeez` is `ta-push` on connector 7 with `lastSeenAt = 12/11 19:38`:

- connector 7 still holding that observation ⇒ `online` claim, 18h-old evidence, past the 15-minute
  bound ⇒ **OFFLINE**, SEEN unchanged, staleness prose on the expanded row, counted by the alert bell.
- connector 7 restarted since ⇒ `unknown` claim with null evidence ⇒ **BELUM DIPERIKSA**, SEEN still
  `12/11 19:38`.

Neither is green. The 18-hour case is asserted directly (`terminalIsSilent({lastSeenAt: ago(18h)})`
and the route test's `MUTE_FOR_MS = 18 * 3600_000`).

## The bound is derived, not guessed

`TA_PUSH_POLL_SECONDS = 30` is introduced in `packages/terminal-drivers/src/zkteco/protocol.ts:28-47`
as the `Delay=` the handshake advertises, and `ingest/iclock.ts:154` now emits it from the constant.
`TERMINAL_SILENCE_MS = 30 × 30s = 15 min`.

`apps/agent/src/listener.ts:401` deliberately keeps its literal `Delay=30` — touching `apps/agent`
would force an `AGENT_VERSION` bump and a two-site connector update. The link is held by an assertion
instead: `test-agent-listener.mts` now checks the handshake body contains `Delay=${TA_PUSH_POLL_SECONDS}`,
so changing either end fails a test naming the other. That is a sound substitute for the shared import.

Margins are asserted rather than trusted: `TERMINAL_SILENCE_MS` equals the product, is at least ten
polls, and is `< AGENT_SILENCE_MS` (15 min vs 30 min) so a mute terminal surfaces before a dark site.

The ISAPI/Dahua exemption's stated reason checks out — `apps/agent/src/config.ts:74` caps
`PULL_SECONDS` at 3600, so a 15-minute bound would indeed mark a healthily-pulled terminal dead.

## The sweep was not duplicated or broken

The diff to `agent-liveness.ts` is an append after line 165 plus the import block. `AGENT_SILENCE_MS`,
`agentIsSilent`, `silenceReason` and `strandSilentAgentDevices` are byte-identical. The pre-existing
sweep assertions in `test-agent-liveness.mts` are retained and still run.

The division is clean and the arrival-time placement is correct: a second sweep would write `offline`
and the next heartbeat (≤60s) would write the connector's unbounded `online` back over it. Recovery
still needs no code — a terminal dialling in refreshes `lastSeenAt`, the rule passes the claim through,
and `lastError` is cleared (asserted).

## AGENT_VERSION, heartbeat schema, migration

- `AGENT_VERSION` stays `'0.3.2'` (`packages/shared/src/schemas/agent.ts:334`) and `apps/agent/**` is
  not in the diff. Moved if and only if `apps/agent` changed — satisfied in the negative direction.
- `packages/shared/src/schemas/agent.ts` is not in the diff at all. No field was added to the
  `strictObject` heartbeat or to `agentDeviceReportSchema`; the rule reads only `status`, `lastSeenAt`
  and `lastError`, which have been on the wire since before the base. Nothing an older cloud rejects.
- No `prisma/schema.prisma` and no `*.sql` in the diff. All four columns written
  (`status`, `lastSeenAt`, `lastError`, `lastErrorAt`) were already written by this same route.

## Labels

The commit registers no new label keys, which is what the plan specified (`plan.md:178-184`): the badge
reuses existing `device.status.offline` / `device.status.unknown`.

The staleness message is Malay prose written into the `devices.lastError` column by
`terminalSilenceReason`, following the precedent of `silenceReason` and `UNREADABLE_CREDENTIAL` in the
same file. That matches the translation steering's carve-out for DB columns, and the orphan check
confirms nothing unused was added.

## Test hygiene

Cleanup for the route section is registered **before** the first row is created and reads the id arrays
at run time, so a mid-suite assertion failure still takes its rows with it. It removes
`device_commands`, `attendance_exceptions`, `unmapped_device_users`, `raw_events`, `device_sync_state`,
the devices, then the connector — and the new `sweep()` wrapper counts a blocked delete as a failure
instead of swallowing it. `app.close()` runs in `finally` before the connection is released. The
connector row is enrolled before its devices exist, so a concurrent `strandSilentAgentDevices` on the
user's dev server cannot strand them mid-run.

Recorded evidence: 67 checks, run twice, `devices`/`agents LIKE 'UJIAN-LIVE-%' = 0` afterwards.

## Recorded verification (read, not re-run)

All DONE gates are present in the commit message with results:

```
packages\shared  npx tsc --build                 0
apps\server      npx tsc --noEmit                0
apps\web         npx tsc --noEmit                0
apps\web         npx vite build                  0 (1.32s)
apps\agent       npx tsc --noEmit                0
scripts/missing-en.mts        registry=4471 english=4471 missing=0 stale=0
orphan one-liner              KUNCI=4471 YATIM=0
scripts/test-agent-liveness.mts   pass (67 checks, run twice, rows cleaned)
scripts/test-agent-listener.mts   pass
scripts/test-agent-routes.mts     pass
```

Corroborated: the committed `labels.ts` contains exactly **4471** registry keys, matching the recorded
`registry=4471` and `KUNCI=4471`. The gates were run against the committed state.

## Working tree — unrelated concurrent edits, not attributable to this change

`git status --short` reports:

```
 M packages/shared/src/labels.ts
 M scripts/translations/en.ts
?? .agents/
```

`.agents/` is untracked and unstaged, as required.

The two modified files are **not** part of this commit and not part of this task. Evidence:

- Content is entirely device-enrolment counts, capacity columns and sync-pending states
  (`device.detail.enrolled`, `device.health.counts.undeclared`, `device.editor.assigned`,
  `staffForm.saved.pending`, `app.status.pendingTerminal`, …) — 12 added keys, nothing about staleness
  or silence.
- The plan lists both files as "Not changed, deliberately" (`plan.md:384-385`), and the committed
  `labels.ts` is byte-identical to the base.
- `scripts/translations/en.ts` appeared as modified *between two `git status` calls minutes apart
  during this review*, so a concurrent workstream is writing these files now; the reviewed step has
  already ended.

Flagged for the operator rather than as a blocker on this commit: on the working tree as it stands,
`node node_modules/tsx/dist/cli.mjs scripts/missing-en.mts` exits 1 with `registry=4483 english=4478
missing=5`, and `packages/shared/dist` has not been rebuilt since that edit. That belongs to whoever
owns the enrolment-counts work.

## Deploy

Cloud only. `AGENT_VERSION` did not move, so no connector update at either site, no staged deploy, no
migration:

```bash
# PELAYAN KEHADIRAN
cd /var/www/attendance.maximumbuilders.my/html
git pull; npm run build:prod; chown -R www-data:www-data .; systemctl restart attendance
```
