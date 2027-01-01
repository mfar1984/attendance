# Review — fleet tabs made protocol-aware (`89f3ff2`)

Verdict: **APPROVED**. No blockers.

## Scope of the change

`git show --stat HEAD` — one commit, four files, 755 insertions:

| File | What |
|---|---|
| `apps/web/src/pages/DevicesPage.tsx` | +305 / −21, the whole behaviour change |
| `packages/shared/src/labels.ts` | +71, 11 new keys |
| `scripts/translations/en.ts` | +32, the same 11 keys |
| `scripts/test-device-capabilities.mts` | new, 368 lines, `buildApp()` + `app.inject()` |

Constraints held, verified against the diff rather than the claim:

- `apps/server/src/devices/health.ts` — **not in the diff**. The gating is untouched; the fix is in the rendering, as required.
- No protocol switch in the browser. `grep ta-push|taPush` in `DevicesPage.tsx` returns only the pre-existing `isCallbackProtocol` calls at lines 224 and 1447, which decide *which listener block a terminal belongs to* — the split the task itself calls right in principle. Every control and cell decision goes through `canDo` / `why` / `undeclared` / `noClockOnProtocol`, which are pass-throughs to `declares` / `supports` / `unavailableReason` in `@attendance/shared` (exported from `packages/shared/src/index.ts:6-15`) and carry no list of their own. Same three names and same bodies as `DeviceEditorPage.tsx:349-374`.
- `git diff HEAD~1 HEAD --stat -- packages/shared/src/schemas/agent.ts apps/server/prisma/schema.prisma apps/agent` — empty. `AGENT_VERSION` is still `'0.3.2'`. No schema change, so no migration.
- `git status --short` — clean apart from untracked `.agents/`, left alone.

## The field the two tabs now depend on

`DeviceRow.capabilities` is declared non-optional (`DriverCapabilities | null`, line 192). The task's warning about `tsc` certifying an absent field applies exactly here, and the implementer did not stop at compiling:

- Source: `apps/server/src/devices/routes.ts:269` sets `capabilities: capabilitiesFor(row)` inside the `/api/devices` map, and `capabilitiesFor` (`devices/registry.ts:76`) returns a list or `null`, never `undefined`.
- Exercised: `scripts/test-device-capabilities.mts` builds the app in-process and asserts `'capabilities' in entry` for every row, then the per-protocol answers for five device shapes — ISAPI direct, ISAPI via connector, ta-push direct, ta-push via connector, and `dahua-cgi`. Recorded result 24/24 `ok`, `Semua lulus`. It also asserts `pushedEvents` / `pulledEvents` are numbers and `lastContactAt` is present as timestamp-or-null, which is what picks the new "last contact" wording.

I checked the three capability sources the test asserts against, independently of the test: `HikvisionDriver` declares `Object.values(DriverOperation)` with no `unavailable` map (`packages/terminal-drivers/src/hikvision/driver.ts:74-78`); `ZktecoTaPushDriver` declares eight operations, none of them `readClock`, `configureNtp` or `configureCallback` (`apps/server/src/devices/drivers/zkteco/driver.ts:92-106`); `AgentProxyDriver` declares `readClock` and `configureNtp` but deliberately omits `configureCallback` (`drivers/agent-proxy.ts:103-148`). The route's answers and the screen's decisions line up.

## What the screen does now, per defect

**Defect 1 — clock cells.** For a Hikvision ISAPI terminal nothing changes: `drift !== null` is still tested first, and the `—` remains for a declared-but-unmeasured reading. For a ta-push terminal (direct or via a connector, since `driverFor` keeps the real TA Push driver either way) the blank `JAM` and `MOD JAM` cells now render `Tiada pada protokol` with the full sentence as `title`, plus an info-toned note in the expanded row. The marker is reached only when the value is absent, so a stored handshake drift would still be shown. `capabilities === null` (a `dahua-cgi` row) deliberately answers `false` and keeps the dash, which is right — that row already carries the driver's refusal in Warnings.

**Defect 2 — fleet NTP field.** Gated per row *and* scoped in the hint. The clock `RowAction` is drawn only where `configureNtp` is declared, disabled carrying `ntpReason` where declared-but-unavailable, and the field itself disappears when no row declares it. `ntpReachable` uses `!undeclared` rather than `canDo` so a disabled-with-reason button still gets its field — consistent with the shared contract's own three-state rule.

**Defect 3 — dial-out counters.** The block is still guarded by `callbackTerminals.length > 0` (line 1620), so the `callbackDirect.length === 0` subtitle swap cannot fire on a Hikvision-only site where it would be false; when it fires, `callbackViaAgent` is non-empty by construction. The note names each connector-attached terminal with its connector, says the handshakes land on the connector's listener and are forwarded in batches, and points at Raw Scan Log and the Connector tab — which satisfies "name where they are counted instead". The displayed `/iclock/cdata` address is explained rather than left as a trap: `viaAgent.only` states the real address is the connector's own LAN address, and it renders above the counters, so "alamat di bawah" reads correctly.

**Push-target buttons.** `pushTargets` adds `canDo(configureCallback)` to `agentId === null`. For direct ISAPI this is identical to before (all operations declared, no `unavailable` entries). It removes the button only from rows where the route would have failed: ta-push has no push target, and `capabilities === null` means nothing can drive the unit at all.

## Recorded verification

All DONE gates are reported in the commit message with results, and I did not re-run them: `packages/shared` `tsc --build` exit 0; `apps/server` `tsc --noEmit` exit 0; `apps/web` `tsc --noEmit` + `vite build` exit 0; `missing-en.mts` → `registry=4471 english=4471 missing=0 stale=0 placeholderDrift=0 identical=178`; orphan one-liner → `KUNCI=4471 YATIM=0`. The label counts are consistent with the diff: 11 keys added to `labels.ts` and the same 11 to `en.ts`, each with a call site in the diff. What was not run is stated: no hardware verification, and the List tab was left alone.

## Non-blocking observations

Recorded, not findings; none of these authorises a change on its own.

1. The commit message states that a `capabilities` field arriving `undefined` "tidak akan membaling". That is not true of the helpers as written — `canDo`, `why`, `undeclared` and `noClockOnProtocol` all pass `undefined` straight into `supports` / `declares` / `unavailableReason`, which would dereference it. It is unreachable because the route provably always sends the key, and the same shape already exists in `DeviceEditorPage`, so the claim is wrong without the code being wrong.
2. The ingest-block diagnosis names the restart as the whole cause. On this deployment both terminals sit behind connectors, so `/hik/events` has had no contact at all and the 1127 push events arrived through `/agent/events` (`agent/routes.ts:306` passes `body.arrivedVia` into the same `storeEvents`, and `/api/ingest/stats` counts `raw_events` globally). The new wording stays literally true and the per-tile scope hints do remove the self-contradiction, so there is no false statement on screen — the diagnosis is just narrower than the deployment.
3. `device.health.ntp.excluded` attributes the exclusion to "protokol terminal itu tiada konfigurasi NTP". For a `dahua-cgi` row the real reason is that no driver exists for it. Only reachable once somebody registers a Dahua terminal.
4. The required before/after is described per defect and the per-protocol declarations are listed, but not laid out as an explicit Hikvision-versus-ZKTeco-via-connector matrix. Derivable from what is written.
