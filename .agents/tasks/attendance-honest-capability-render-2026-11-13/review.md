# Honest capability rendering — second pass over `f28390c` + `fe594c7`

`fe594c7` closes all six findings from the first review of `f28390c`, touching six files and no server source. The two blockers are gone: `reportRemoval` now counts the terminals that confirmed and falls back to a count-free sentence, so a single queued ZKTeco removal no longer says "removed from 1 terminal" and "1 terminal has not collected the removal" in one notice; and the List-tab provenance sentence no longer claims the limit was not reported by the terminal, which was false on ISAPI. The three non-blocking findings are also addressed rather than deferred — the pending family moved off the verb the `BELUM DISAHKAN` badge already owns, the Health denominator stopped back-filling from the stored column, and both previously unexercised `pending` call sites are now injected (21 → 32 checks). Verified against the tree and the dev database, not the report: `AGENT_VERSION` is `0.3.2`, `apps/server/prisma` is untouched across the whole range, `packages/shared/dist` carries the four new keys, and the proof scripts left no fixtures behind.

**Watch for:** the device editor's reboot still reports a queued restart as under way — `POST /api/devices/:id/terminal/reboot` returns `pending: !ack.confirmed` and `DiagnosticsTab` types the reply without it (confirmed, pre-existing and unchanged by this diff, so out of scope as a blocker, but absent from the report's call-site accounting in both columns).

**Verdict**: APPROVED

## High-level view

The removal count is fixed in the shared helper rather than per screen, so the deactivate dialog and the staff form's switch-off branch move together — which matters because the server runs one `removeStaffFromDevices` for both, and the divergent copy would have been the one still reporting a queued removal as done.

The reworded provenance sentence is the better answer to a question the screen genuinely cannot resolve. `health.ts` writes `Device.faceCapacity` from `driver.identity.capacity()`, so ISAPI fills it from the unit's own `FDRecordDataMaxNum` while ZKTeco answers from a datasheet constant, and a probed row is byte-identical to a never-probed one. Naming it as the ceiling this system enforces is the one claim true on both protocols, and it is what `assertCapacity` actually compares.

The Health cell no longer fills half a reading from the stored column, and the nullability that distinction depends on is proved on the wire rather than assumed: an unreachable ISAPI probe answers `faceCapacity: null` with the key present. The limit stays reachable through a new note in the expanded row instead of being quietly substituted behind a slash.

The vocabulary change went wider than the one colliding string. Five labels moved from "belum mengesahkan" to "belum mengutip", which is this deployment's own word for a callback protocol and names the thing that will change the state. Leaving four siblings on the other verb would have been the same divergence one screen further away.

Runtime coverage now reaches every route the browser branches on, including the face removal and the `active: false` branch of `PATCH /api/staff/:id`. The switch-off needed a second staff row because `removeStaffFromDevices` deletes the enrolment rows — whichever removal route ran first would otherwise leave the other with nothing to remove, which is the kind of fixture interaction that makes a passing assertion meaningless.

One residual: the note that renders on rows without `readCounts` still calls the List tab's denominator a model figure. It is correct for every row that can currently reach it, and proved so, but the gate is a declaration about the user count while the claim is about the capacity.

<details>
<summary>Issues (2)</summary>

1. **Reboot reports a queued restart as under way** (confirmed, pre-existing, out of the diff) — `DiagnosticsTab.reboot()` types the reply as `{ ok, connectionDropped }` and renders `device.editor.reboot.sent` ("{name} sedang restart…") for every protocol, while the route returns `pending: !ack.confirmed` and the ZKTeco driver queues the command. Identical class and identical mechanism to `DeviceSyncOutcome.pending`. Declare the field and either give the queued case its own wording or record why it is left; the report's "call sites changed vs left" table lists it in neither column.
2. **`device.health.counts.undeclared.note` infers capacity provenance from a `readCounts` gate** (confirmed, latent) — the note renders when the protocol lacks `readCounts` and asserts the List tab's denominator is "had model" / "a model limit". That holds only because the one driver without `readCounts` is also the one whose capacity is a datasheet constant. State the dependency in the registry docblock so a future driver that lacks the count but publishes a real limit does not inherit a false sentence.

</details>

<details>
<summary>Details</summary>

### The removal notice, fixed where both routes meet

`reportRemoval` now partitions the rows rather than counting them:

```ts
const failed = removal.filter((row) => !row.ok);
const waiting = removal.filter((row) => row.ok && row.pending === true);
const confirmed = removal.length - failed.length - waiting.length;
```

`staff.deactivate.done` takes `confirmed`, and `staff.deactivate.done.recordOnly` ("{name} dinyahaktifkan.") carries the case where nothing confirmed — which is also what somebody assigned to no terminal gets, where the old wording read "dibuang dari 0 terminal".

The proof pins the exact input: `PATCH /api/staff/:id` with `active: false` answers `{ sync: [], removal: [1 row] }` with `ok: true, pending: true`, and the script asserts **zero** rows are both `ok` and not pending — the state the count-free sentence exists for, rather than a reply that merely happens not to contradict it.

### The limit is named, not attributed

The first draft asserted the ceiling was "bukan laporan dari terminal". The chain that makes that false on ISAPI was checked end to end: `health.ts:108` assigns `faceCapacity` from `driver.identity.capacity()`, `health.ts:148` writes it to the column, the Hikvision driver answers from `/ISAPI/Intelligent/FDLib/capabilities` (`FDRecordDataMaxNum`), and the schema documents the column as read from the device.

The replacement states the enforced ceiling and says the screen cannot tell which provenance a given row has. The dev database makes the point concrete: `Rumah Mayat` is `online` with `lastSeenAt` set and holds `1500`, and a row nothing has ever contacted holds `1500` too, because the schema default equals `DEVICE_LIMITS.faceLibraryCapacity` for this model. The proof script asserts that second half directly — a never-probed Hikvision row reports `faceCapacity: 1500, enrolled: 0`.

Gating the figure on `declares(readCapacity)` was considered and rejected with a reason that holds: ZKTeco declares that operation and answers it from `SENSEFACE_3A.faces` without contacting anything, which the script proves by probing a terminal that does not exist and still getting `3000`. A gate on that declaration would hide the figure on neither protocol and explain nothing on either.

### The Health denominator, and the branch it depends on

```tsx
{check.enrolled}
{check.faceCapacity !== null && <span className="text-slate-400">/{check.faceCapacity}</span>}
```

`health.ts` treats capacity as advisory and catches a failed `capacity()` while keeping a successful `counts()`, so the two halves of this cell arrive separately. The old `?? device.faceCapacity` put a possibly never-probed schema default behind a slash in a column now headed "Dibaca dari unit".

The combination itself — a count read and a ceiling not — needs a live unit whose capability endpoint fails while its count endpoint works, so it is not reproduced end to end. What is proved is the part that makes the branch real rather than dead: `faceCapacity` travels as `null` with the key present on an unreachable ISAPI probe. The cell degrades to a bare count and `device.health.capacity.unread.note` names the enforced limit from the stored column, stating plainly that it is not what this probe read.

The condition is `check.enrolled !== null` rather than a truthiness test, so a genuine reading of zero still renders as `0/1500` — the one zero in this column that is honest.

`checkAllDevices()` maps `checkDevice()` with no reshaping, so the per-device probe the script injects is the same payload the sweep behind `GET /api/devices/health` returns. The prior pass noted that a connector row renders a permanent dash with no note explaining that nothing probed it; that is still true and still strictly better than the `3/1500` it used to show.

### What `pending` is worth, and where it still is not read

Every web consumer of `DeviceSyncOutcome` and `FaceResult` now branches on it: the staff form's rows and hand-off sentence, `reportRemoval`, the re-push notice, both face paths. Grepping the browser for outcome consumers turns up nothing else — the identity mapping screen reads `noteKey` and `backfilled`, and `refreshCredentials` returns counts.

The exception is outside those two types. `POST /api/devices/:id/terminal/reboot` returns `{ ok, connectionDropped, pending: !ack.confirmed }`; `DiagnosticsTab.reboot()` declares the first two and renders "sedang restart" on every protocol, then tells the operator to press Probe after two minutes. On a callback unit the command is queued and the route has already written `status: 'offline'`, so the screen asserts a restart that may not have begun and marks the terminal down for it. That path is unchanged by this diff — only the Connection tab's heading moved in that file — so it is a follow-up rather than a regression, but it belongs in the report's left-alone table, because the report is the record of how far the class was swept.

### Constraints

Checked against the tree. The two deliberate omissions hold up: `run()` in `staff/import.ts` does `if (outcome.ok) job.pushed += 1` and `ImportProgress` carries only aggregate counters, so the per-terminal distinction is destroyed before the browser sees it; and `/api/dashboard` sends neither `capabilities` nor any reading, so there is no per-protocol question there for a lookup to answer. This task's two commits touch no `apps/server` path at all; `agent-liveness.ts`, `agent/routes.ts` and `iclock.ts` appear in `89f3ff2...HEAD` only because they belong to `20aad03`, the parallel workflow's per-device staleness bound. `git diff 89f3ff2...HEAD -- apps/server/prisma` is empty, so no migration is implied; `apps/agent` and `schemas/agent.ts` are likewise empty and `AGENT_VERSION` reads `0.3.2`. `packages/shared/dist/labels.js` carries `app.status.pendingTerminal`, `staff.deactivate.done.recordOnly`, `device.health.capacity.unread.note` and `device.editor.assigned`, so the mandatory `tsc --build` ran. The only `ta-push` matches under `apps/web` are comments explaining why a protocol gate must not be written, plus the enum label map. Every new and reworded key has an English counterpart with matching placeholders, including the three the dashboard `aria-label` now takes. The renamed `device.editor.enrolled` keeps its call site on the Identity tab, so the rename did not orphan it. The dev database holds `Rumah Mayat` with `faceCapacity: 1500` and three enrolment rows, matching the `3/1500` in the before/after table, and no `ujian-` staff, roles or queued commands survive the proof runs.

</details>

<details>
<summary>Files changed</summary>

`fe594c7` (this pass):

| File | What |
|---|---|
| `apps/web/src/components/StaffDeactivateDialog.tsx` | `reportRemoval` counts confirmed rows, count-free fallback |
| `apps/web/src/pages/DevicesPage.tsx` | Health denominator drawn only when read, new expanded note, List-cell comment corrected |
| `packages/shared/src/labels.ts` | +2 keys, 9 values reworded, decisions recorded in docblocks |
| `scripts/translations/en.ts` | English counterpart of each |
| `scripts/test-staff-sync-pending.mts` | +11 checks: face removal, the switch-off branch |
| `scripts/test-device-capabilities.mts` | +2 checks: `faceCapacity` nullable on the wire |

Carried forward from `f28390c`: `apps/web/src/lib/api.ts`, `StaffFormDialog`, `StaffDetailPage`, `BiometricsPage`, `BulkImportPage`, `DashboardPage`, `DeviceEditorPage`.

Full diff for this task: `git -C f:/Programming/attendance diff 20aad03..HEAD`
</details>
