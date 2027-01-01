# Review — device editor tabs driven by driver capabilities (pass 2)

Verdict: **APPROVED**. No blockers remain.

Commits reviewed: `8a79c16` (capability plumbing) and `af58206` (fixes for the four blockers in
the previous `review.json`). `apps/server/src/ingest/iclock.ts` is still unstaged and was excluded
from review as instructed.

## Prior findings, re-verified

**1. Diagnostics tab threw and blanked the editor.** Fixed at both reads, not one.
`TerminalDiagnostics.capabilities` is now optional (`DeviceEditorPage.tsx:3690`), the map is
`Object.entries(data?.capabilities ?? {})` (:3233) and the emptiness test is
`Object.keys(data.capabilities ?? {}).length === 0` (:3240). Checked the three `diagnostics()`
implementations that feed the spread: only `hikvision/driver.ts:468` sets the key;
`zkteco/driver.ts` returns `{ reported }` and `agent-proxy.ts:558` returns
`{ reachedVia, agentId, note }` — confirmed `agent-proxy.diagnostics()` does **not** spread the
agent snapshot payload, so the agent's own `capabilities` key (written at
`apps/agent/src/snapshots.ts:205`) cannot reach this group either. `acsConfig` is optional too
(:3685) and `RawDocument` accepts `undefined`.

**2. Connector refusals with no control to appear on.** `openDoor` and `setClockManually` are now
in `AgentProxyDriver.capabilities.operations` (`agent-proxy.ts:149-150`) while `unavailable` still
holds both (:164-165), so `declares()` is true and `supports()` false. The controls they re-enable
do render and carry the reason: Clock manual group gated on `!manualUndeclared` with
`<Reason reason={manualReason}>` in the row hint (`DeviceEditorPage.tsx:1721-1760`), remote release
gated on `!undeclared(openDoor)` with its reason in the hint (:2541-2560). No write path opened:
`door.open` and `clock.setManually` still call `unreachable()` (`agent-proxy.ts:312, 470`), and no
route gates those writes on `declares()` — the only capability gates in server code are
`supports()` (checked `terminal.ts:84/657`, `health.ts:81`, `sync/worker.ts:138`, `faces.ts:83`).

The deviation on `configureCallback` (left undeclared, label retired) is documented in
`agent-proxy.ts:86-91` and `labels.ts:4404-4411`, and holds up: a connector terminal takes the
`viaAgent` branch of the Push tab (:2969-3005), which replaces the host/port form with a working
"Tuding ke connector" group plus its own `PanelActions`, so no control is silently missing. The
Push tab still renders for a connector because `readCallbackTargets` and `clearCallback` remain
declared. The retired key is gone from `labels.ts`, `scripts/translations/en.ts` and the built
`packages/shared/dist/labels.js`, so no orphan and no stale English entry.

**3. ACS read as off on connector terminals.** Both `AcsCfg`-backed groups are now gated on
`data !== null && data.acs === null` with `<Unsupported>` (`DeviceEditorPage.tsx:2383, 2569`), and
the remote group's state badge falls back to `—` instead of green (:2367). `submit()` still omits
`acs` when null (:2098-2112), which is now consistent with not rendering the switches. New label
`device.editor.door.acs.unread` is registered in both languages.

**4. `scripts/test-agent-e2e.mts` TypeError.** Now asserts
`unavailableReason(...)?.key === 'device.capability.agent.openDoor'` plus
`declares(proxy.capabilities, DriverOperation.openDoor)` (:446-458). `declares` is exported at
runtime from the built packages (`terminal-drivers/dist/index.js:29`,
`shared/dist/capabilities.js:102`). The unrelated assertion at :628 reads the **agent-side**
snapshot payload, which this diff does not touch, so it still holds.

## Checks I made beyond the prior findings

- **No second capability list in the browser.** The web reads `device.capabilities` only
  (`DeviceEditorPage.tsx:152, 350, 361, 372, 822`); no protocol switch. `capabilitiesFor`
  (`registry.ts:76-82`) derives per row via `driverFor`, whose cache fingerprint includes
  `firmware` and `agentId` (:171-191), so the per-device requirement holds and a firmware change
  rebuilds the driver.
- **Derived value wins over the stored column.** `routes.ts:239-253` spreads the row then sets
  `capabilities:` after it. `devices.capabilities` is `Json?` (`schema.prisma:501`), so dropping
  the write in `health.ts` needs no migration, and grep found no reader of that column anywhere in
  `apps/`, `packages/` or `scripts/`.
- **No field the route omits is read unguarded.** Checked the remaining live reads: door `options`
  is always an object (`terminal.ts:296` `.catch(() => ({}))`), the identity route always sends
  `info`/`record` (:114-124), the diagnostics route builds `cursor`/`lastError` itself (:678-690).
- **Write guards unchanged elsewhere**; `usesStoredCredentials` on the Connection tab is intact
  (:662), so that behaviour is not regressed.
- **No wire-compat break with deployed connectors.** `packages/shared/src/schemas/agent.ts` is
  untouched, the heartbeat and snapshot schemas are unchanged, and the only shape change
  (`unavailable` prose → `{ key, vars }`) is consumed on the cloud by `faces.ts:148-153` and the
  editor. `git diff 4306b9d..af58206` touches no file under `apps/agent` or `apps/server/prisma`.

## Verification evidence (read, not re-run)

The commit message for `af58206` records: `packages/shared tsc --build` 0; `apps/server tsc
--noEmit` 0; `apps/web tsc --noEmit` 0; `apps/web vite build` 0; `missing-en` registry=4449
english=4449 missing=0 stale=0 placeholderDrift=0; orphan one-liner KUNCI=4449 YATIM=0. I
confirmed the built output matches the final source (new keys present in
`packages/shared/dist/labels.js`, retired key absent, `declares` exported from both dists), which
is the one thing a stale `dist/` would have hidden.

The report states which tabs render and which are hidden for all three required cases plus two
more, and states plainly that the matrix is derived by reading `LIVE_TABS` against each driver's
`operations` array rather than observed against a running server, and that
`scripts/test-agent-e2e.mts` was not executed. That is the disclosure the task asked for in place
of a claim. The judgement call (convert `unavailable` to label keys) and the `dahua-cgi` finding
(Connection tab only, `device.editor.scope.none` in amber, not fixed) are both stated with
reasoning.

## Non-blocking observations

- `packages/shared/src/labels.ts:5305-5315` still says three connector operations stay refused and
  that per-operation disabling "is not built". Both sentences went stale with `af58206`, which left
  two reasons and built the disabling. Comment only.
- Three Malay prose strings from `AgentProxyDriver` still reach the browser (`unreachable()` 409
  bodies, the `fromSnapshot` messages, `diagnostics().note`). Pre-existing, acknowledged in the
  report as the next change on this screen.
- `ConnectorManagedNote` fires on `agentId !== null`, so a ta-push unit behind a connector reads
  "values come from the connector's last sweep" while its identity values come from the stored
  record. Pre-existing wording, unchanged by this diff.
