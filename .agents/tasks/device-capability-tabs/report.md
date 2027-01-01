# Terminal editor tabs driven by driver capabilities

Commit: **`af58206`** — `fix: penolakan connector kekal boleh dibaca, dan AcsCfg yang tidak dibaca tidak terbaca mati`
(on top of `8a79c16`, which is where the capability plumbing itself landed)

Iteration 2. This round fixed the four blockers in
`.agents/tasks/device-capability-tabs/review.json` plus one item the review recorded as a
non-blocker. Five files, 256 insertions / 122 deletions.

---

## What this round changed

### 1. Diagnostics tab threw and blanked the editor (blocker 1)

`apps/web/src/pages/DeviceEditorPage.tsx`

`TerminalDiagnostics.capabilities` was declared non-optional while the route no longer sends
that key — it spreads whatever `driver.diagnostics()` returned, and only one of the three
drivers puts one there. Verified by reading each:

| Driver | `diagnostics()` returns |
|---|---|
| `packages/terminal-drivers/src/hikvision/driver.ts:466` | `{ acsConfig, capabilities }` ✔ |
| `apps/server/src/devices/drivers/zkteco/driver.ts:362` | `{ reported: {…} }` ✘ |
| `apps/server/src/devices/drivers/agent-proxy.ts:558` | `{ reachedVia, agentId, note }` ✘ |

So `tsc` certified a field that is absent at runtime, and the one unguarded read of it —
`Object.keys(data.capabilities)` — threw `TypeError: Cannot convert undefined or null to
object` during render. There is no error boundary in `apps/web/src`, so the React root
unmounted and the page went blank. The field is now `capabilities?:` and the read is
`Object.keys(data.capabilities ?? {})`, matching the sibling read two lines above it.

### 2. Two connector refusals had reasons no control could show (blocker 2)

`apps/server/src/devices/drivers/agent-proxy.ts`

`declares()` consults `operations` only. `openDoor` and `setClockManually` were in
`unavailable` but not in `operations`, so the browser **removed** their controls instead of
disabling them — the Door tab rendered with no remote release and no explanation, the Clock
tab with no manual-set group and no explanation. Both are now in `operations`. `supports()`
still answers false because `unavailable` holds them, so no write path opens.

**`configureCallback` was handled the other way: removed from `unavailable`, and
`device.capability.agent.configureCallback` retired from the registry.** Its control is not
greyed out on a connector terminal, it is *replaced* — the push tab swaps this server's
host/port form for the connector's own "Tuding ke connector" group, which works, and
`device.editor.push.agent.group.subtitle` already states the reason while naming the
connector. `declares()`'s own contract says that is exactly when nothing should be drawn:
"not declared — draw nothing. There is no concept to explain." Keeping a second sentence
that said the same thing without the connector's name would have left a label nothing
renders, which is how a registry starts to drift.

This is a deliberate departure from the review's literal correction ("add the three
operations"), and it is flagged here for that reason. Both routes satisfy the stated goal —
no control silently absent, no unrenderable label — and the asymmetry is now documented in
the driver's docblock so nobody "fixes" it back.

### 3. Door tab stated an unread setting as off (blocker 3)

`apps/web/src/pages/DeviceEditorPage.tsx`

`readAcsConfig` returns null rather than throwing since `8a79c16`, so `GET /terminal/door`
now succeeds for a connector terminal with `acs: null` where it used to 409. Nothing guarded
that null: the "Pengesahan jauh" group drew a green `off` badge with a live switch, the
display switches stayed interactive (`undefined === null` is false), and `submit()` omits
`acs` entirely when it is null — so every toggle wrote nothing and reported nothing. On the
same terminal the health probe can be raising `device.warning.remoteCheck` saying remote
verification is **on**.

Both ACS-backed groups are now guarded on `data !== null && data.acs === null` with
`<Unsupported>`, the way the door and reader groups beside them already were, and the group's
state badge falls back to `—` instead of green. New label `device.editor.door.acs.unread`,
worded to distinguish this from the two existing "this firmware does not have it" lines: here
the terminal **has** the setting and this server did not read it.

### 4. `scripts/test-agent-e2e.mts` died on the new reason shape (blocker 4)

The assertion called `.includes('connector')` on an `UnavailableReason`, which is now an
object. Asserted on `.key` instead, with a second check that the operation is still
`declares()`d — which is the condition that makes the reason appear at all, so the regression
in blocker 2 would now be caught here.

### 5. Identity header asserted a count nobody read (review non-blocker)

The credentials group heading rendered `0/{capacity}` from `counts?.people ?? 0`, directly
above `device.editor.identity.noCounts` saying this protocol has no endpoint that enumerates
its users. The zero was not a reading. New `device.editor.capacityOnly` gives the capacity
alone when `readCounts` is undeclared. Same defect class as blocker 3, which is why it was
worth the six lines.

---

## Tab matrix

Derived by resolving `LIVE_TABS` in `DeviceEditorPage.tsx:271` against each driver's literal
`operations` array. A tab renders when **any** of its listed operations is `declares()`d;
Connection is never capability-gated.

| | Connection | Identiti | Jam | Kehadiran | Pintu | Push | Diagnostik |
|---|---|---|---|---|---|---|---|
| **1. Hikvision ISAPI, direct** | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| **2. ZKTeco `ta-push`, firmware null or < V1.5** | ✔ | ✔ | — | — | — | — | ✔ |
| **3. ZKTeco `ta-push`, firmware ≥ V1.5** | ✔ | ✔ | — | — | — | — | ✔ |
| **4. Hikvision ISAPI via connector** | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |
| **5. `dahua-cgi`, or ISAPI with no stored credential** | ✔ | — | — | — | — | — | — |

### Case 1 — Hikvision ISAPI, reached directly

`HikvisionDriver.capabilities.operations = Object.values(DriverOperation)`
(`packages/terminal-drivers/src/hikvision/driver.ts:75-79`) with no `unavailable`. All seven
tabs, every control enabled subject to the permission check, no reason strips anywhere. No
`PanelNote` on the Connection tab, because `hiddenTabs` is empty.

### Cases 2 and 3 — ZKTeco `ta-push`

`ZktecoTaPushDriver` declares exactly eight operations (`driver.ts:92-106`): `readIdentity`,
`readCapacity`, `upsertPerson`, `removePerson`, `removeFace`, `reboot`, `enrolFace`,
`readDiagnostics`. Against `LIVE_TABS` that satisfies Identiti (`readIdentity`,
`readCapacity`) and Diagnostik (`readDiagnostics`, `reboot`) and nothing else — Clock,
Attendance, Door and Push have no overlap at all and are dropped whole. Three tabs. The
Connection tab carries `device.editor.scope.limited`, naming the protocol and the four
dropped tabs from the same label keys the strip would have used.

**Firmware does not change which tabs render, and the matrix says so.** `enrolFace` is the
only operation the firmware gate touches, and it is deliberately absent from every
`LIVE_TABS` entry — it belongs to the Biometrics and Staff screens. What the firmware changes
is inside the Identity tab:

- firmware `null` → `faceReason` renders `device.capability.faceFirmwareUnknown`
- firmware below V1.5 → `device.capability.faceFirmwareOld`, carrying the version in `vars`
- firmware V1.5 or newer → `supportsPushedFace` is true, the `unavailable` spread is empty,
  `faceReason` is null and no strip renders

Within Identiti in both cases: `readCounts` is undeclared, so the credential breakdown is
replaced by `device.editor.identity.noCounts` and the group header shows
`device.editor.capacityOnly` (fix 5); `readFaceStores` is undeclared, so the face-library
group is omitted entirely.

This holds whether the unit is direct or behind a connector. `driverFor` tests
`protocol === taPush` **before** `agentId !== null` (`registry.ts:101`, deliberately — the
connector is a relay for this protocol, not an executor), so device 6 gets
`ZktecoTaPushDriver` either way.

### Case 4 — Hikvision ISAPI assigned to a connector

`AgentProxyDriver`, which after this commit declares every read, the queued settings writes,
`clearCallback`, and `openDoor`/`setClockManually` as declared-but-unavailable. All seven
tabs, with:

- **Jam** — the manual-set group renders, its button disabled, the row hint carrying
  `device.capability.agent.setClock`. NTP is queued and writable.
- **Pintu** — the remote-release row renders, disabled, hint
  `device.capability.agent.openDoor`. The two `AcsCfg` groups render
  `device.editor.door.acs.unread` (fix 3). Door and reader settings read from the connector's
  last sweep and write queued.
- **Push** — the `viaAgent` branch: the "Tuding ke connector" group with a working button,
  and this server's host/port form absent. Slot release is available.
- **Diagnostik** — the capability-documents group shows `device.editor.diag.noCapabilities`
  rather than crashing (fix 1).

### Case 5 — no driver at all

`capabilitiesFor` catches the `build()` throw and returns null (`registry.ts:76-82`), so
`liveTabs` is `[]`. Connection only, with `device.editor.scope.none` in amber naming the
protocol.

---

## Judgement call: `labelKey` versus prose in `DriverCapabilities.unavailable`

**Converted to label keys.** `UnavailableReason` is `{ key: LabelKey; vars?: Record<string,
string | number> }` (`packages/shared/src/capabilities.ts`), and the five reasons that
existed as inline Malay prose are now registry entries. That conversion was made in
`8a79c16`; this round removed one of them (`device.capability.agent.configureCallback`, see
fix 2 above), leaving four: `faceFirmwareUnknown`, `faceFirmwareOld`,
`agent.openDoor`, `agent.setClock`.

Three reasons, in the order they decided it:

1. **A driver is constructed where there is no reader.** `driverFor` is called by the health
   probe, the heartbeat handler, the reconcile pull and every device list request. None of
   those has a session whose locale could be consulted, which is precisely the condition
   `.kiro/steering/translation.md` names for sending keys. Resolving to Malay in the driver
   would put the same words in front of every reader regardless of language.
2. **`device.warning.*` was already keyed, and these two sit beside it.** The health probe's
   warnings travel as `{ key, vars }` and render through the same `<T>`. Having the editor's
   capability reasons arrive as prose while the warning on the same terminal arrives as a key
   would be two conventions for one kind of sentence, and the undocumented one would win by
   accident.
3. **`vars` is load-bearing.** `faceFirmwareOld` carries the firmware version. A sentence
   split around a number assumes every language puts the number in the same place, which is
   the reason `format()` takes `vars` rather than call sites concatenating.

The cost is real and worth naming: the reasons are no longer readable where they are written.
Somebody reading `agent-proxy.ts` sees `{ key: 'device.capability.agent.openDoor' }` and has
to open `labels.ts` to find out what it says. That is mitigated by the driver's docblock,
which states all three refusals in prose for the reader of the code, with the registry
holding the version the operator reads.

The user's immediate complaint — English interface, Malay hints on this screen — is fixed by
this for the registered strings: each has an English counterpart in `scripts/translations/en.ts`,
and `missing-en` enforces that both ways. **It is not fully fixed for this screen.** Three
prose sentences in `AgentProxyDriver` still reach the browser as Malay text, not keys: the
`unreachable()` refusal message, the two `fromSnapshot` messages, and the `note` field in
`diagnostics()`. They are 409 error bodies and a free-form diagnostics value rather than
labels, and converting them is a separate change with its own surface — out of scope here and
recorded as the next thing on this screen.

---

## `dahua-cgi`: investigated, reported, not changed

`dahua-cgi` is selectable in the add-terminal dialog and has no driver. `build()`
(`registry.ts:115-131`) hits the `default` branch and throws a named `conflict`;
`capabilitiesFor` catches it and returns `null`.

**So a Dahua terminal now renders exactly one tab — Connection — and nothing else.** That is
reported plainly rather than hidden: the Connection tab shows `device.editor.scope.none` in
amber, naming the protocol, and saying nothing in this system can drive it. Capability-driven
tabs make this *more* visible than before, which is the right direction — previously the same
record rendered seven tabs that each failed on their first read.

Not fixed, and deliberately. The two candidate fixes are both wrong at this size: removing
`dahua-cgi` from the dialog would break any row already written with it (the enum stays in
`DeviceProtocol` either way, and a device whose protocol is no longer selectable cannot be
edited back out of that state), and writing a stub driver produces a terminal that reports
healthy, accepts enrolments and never sees anybody — the failure mode `build()`'s own comment
says it is avoiding. The honest state is the current one: the protocol is offered because the
vendor is on the roadmap, and a row created with it says on its own editor that nothing can
drive it yet.

---

## Verification

Every gate the task named, run from the repo root unless a `cd` is shown. All after the final
edit.

| Gate | Result |
|---|---|
| `cd packages\shared; npx tsc --build` | exit 0 |
| `cd apps\server; npx tsc --noEmit` | exit 0 |
| `cd apps\web; npx tsc --noEmit` | exit 0 |
| `cd apps\web; npx vite build` | exit 0, built in 1.38s |
| `node node_modules/tsx/dist/cli.mjs scripts/missing-en.mts` | `registry=4449 english=4449 missing=0 stale=0 placeholderDrift=0 identical=178` |
| orphan one-liner from `translation.md` | `KUNCI=4449 YATIM=0` |

`npx tsc --build` in `packages/shared` was run after the label edits, and the built output was
checked directly: `packages/shared/dist/labels.js` no longer carries
`device.capability.agent.configureCallback`, and `packages/terminal-drivers/dist/capabilities.{js,d.ts}`
export `declares`, which is what the e2e script's new import resolves to at runtime.

### What was **not** exercised

**Nothing was run against a live server or real hardware.** The matrix above is derived by
reading the four drivers' literal `operations` arrays, `LIVE_TABS`, and the render conditions
in each tab — not by loading
`https://attendance.maximumbuilders.my/tetapan/peranti/6` and counting tabs. The reasoning is
cited to file and line throughout so it can be checked, but it is reading, not observation.

`scripts/test-agent-e2e.mts` was **not executed**. It needs a database and `buildApp()`, and
it imports `apps/server/src/db.js`, which restarts the dev server the user runs manually. The
two assertions were changed and their types verified against the exported surface
(`unavailableReason` returns `UnavailableReason | null`, `.key` is a `LabelKey`, `declares` is
exported from `@attendance/terminal-drivers`), but `scripts/` is outside every tsconfig, so
that is argument rather than a passing gate. The script should be run once against a live
database before the next deploy.

---

## Deployment facts

- **Commit:** `af58206` on `main`, not pushed.
- **No migration needed.** Capabilities are derived from the driver per device row and never
  stored. `git diff --stat -- apps/server/prisma/schema.prisma` is empty for both this commit
  and `8a79c16`.
- **`AGENT_VERSION` not touched.** Still `0.3.2` in
  `packages/shared/src/schemas/agent.ts:334`; `git diff --stat` on that file is empty.
  `apps/agent` has no changes in either commit, so the connector update button stays grey,
  which is correct — nothing at a site changed.
- **`apps/server/src/ingest/iclock.ts` was left entirely alone** and is still modified and
  unstaged in the working tree, as instructed. Files were staged individually by name; no
  `git add .` or `git add -A` was used. `.agents/` remains untracked.
