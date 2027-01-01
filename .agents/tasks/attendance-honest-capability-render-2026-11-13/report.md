# Honest capability rendering — report

**Commit:** `fe594c7` — *fix: notis pembuangan berhenti bercanggah dengan dirinya, dan had kapasiti dinamakan seperti yang sebenarnya*
**Previous iteration:** `f28390c` (the first pass at both defects; this commit fixes the six review findings against it)
**Base:** `89f3ff2`
**Not pushed.**

Working-tree changes in this commit: **6 files** — `apps/web` (2), `packages/shared/src/labels.ts`,
`scripts/translations/en.ts`, and the two proof scripts. **No server source touched.**
Cumulative against `89f3ff2`: 13 files, all web / registry / scripts.

---

## Review findings, and what each one became

| # | Finding | Blocking | Fix |
|---|---|---|---|
| 1 | Removal notice contradicts itself | yes | `reportRemoval` counts **confirmed** rows; new count-free label when none confirmed |
| 2 | Provenance sentence misstates the Hikvision limit | yes | reworded to the claim true on both protocols; two sibling strings and two code comments corrected with it |
| 3 | "belum mengesahkan" collides with the `BELUM DISAHKAN` badge | no | whole pending family moved to "belum mengutip" (collected), the deployment's own vocabulary |
| 4 | A stored default can still appear under "Dibaca dari unit" | no | denominator omitted when the probe read none; new note names the enforced limit instead |
| 5 | A queued-only save is reported in a success-toned strip | no | decision recorded in the registry docblock, both languages |
| 6 | Two `pending` call sites unproven at runtime | no | both injected; +11 checks, and +2 for finding 4's dependency |

### 1 — The removal notice no longer argues with itself

`reportRemoval` passed `count: removal.length` to `staff.deactivate.done` ("dibuang dari {count}
terminal") and then appended `staff.deactivate.pending`. With one queued ZKTeco terminal both
numbers were `1`: the notice asserted the removal landed and then denied it, on the one pending
state whose consequence is a leaver who can still open a door.

It now counts the confirmed rows, as `reportSync` and both face paths already did, and falls back to
a count-free sentence when nothing is confirmed — the shape `staffForm.saved` has beside
`staffForm.saved.enrolled`.

```
failed > 0        → staff.deactivate.partial    (counts failures, unchanged)
confirmed > 0     → staff.deactivate.done       (counts CONFIRMED, was removal.length)
otherwise         → staff.deactivate.done.recordOnly   ← new, no count
```

| Case | Before | After |
|---|---|---|
| 1 ZKTeco, queued | "Ali dinyahaktifkan dan dibuang dari **1** terminal. **1** terminal belum mengesahkan pembuangan: Pejabat Faeez…" | "Ali dinyahaktifkan. **1** terminal belum mengutip arahan pembuangan: Pejabat Faeez…" |
| 1 Hikvision confirmed + 1 ZKTeco queued | "…dibuang dari **2** terminal. **1** terminal belum mengesahkan…" | "…dibuang dari **1** terminal. **1** terminal belum mengutip arahan pembuangan…" |
| assigned to no terminal | "Ali dinyahaktifkan dan dibuang dari **0** terminal." | "Ali dinyahaktifkan." |

Fixed in the shared helper, so the dialog and the staff form's switch-off branch move together —
the server runs one `removeStaffFromDevices` for both, and the divergent copy would have been the
one still reporting a queued removal as done. **Both routes are now injected** (finding 6).

### 2 — The limit is named for what it is, not for where it came from

The first draft said the ceiling was "angka model … **bukan laporan dari terminal**". That is false
on ISAPI, and the review is right about why:

```
devices/health.ts:108   faceCapacity = (await driver.identity.capacity()).faces;
devices/health.ts:148   ...(faceCapacity !== null ? { faceCapacity } : {}),
hikvision/driver.ts:122 const capacity = await this.client.faces.capacity();
hik-isapi faces.ts:22   GET /ISAPI/Intelligent/FDLib/capabilities?format=json
hik-isapi faces.ts:26   maxRecords: Number(dig(body,'FDRecordDataMaxNum')) || DEVICE_LIMITS.faceLibraryCapacity
schema.prisma           /// Face capacity read from the device, used to warn before enrolment fails.
```

So on a probed Hikvision row the 1500 is most likely the unit's own published library ceiling, and
an operator told the ceiling is ours could try to raise it — moving the refusal from this system to
the terminal, which is a worse place to discover it.

**And the screen genuinely cannot tell.** `Rumah Mayat` in this dev database has been probed
(`status: online`, `lastSeenAt` set) and holds `1500`; a row nothing has ever contacted holds `1500`
too, because the schema default equals `DEVICE_LIMITS.faceLibraryCapacity` for this model. The two
are indistinguishable by construction.

What is true on both protocols is that it is **the ceiling this system enforces** — which is what
`assertCapacity` compares — read off the unit where the protocol publishes one and a model figure
where it does not. That is now what the sentence says, and it is the claim
`dashboard.devices.capacity.aria` was already making.

| String | Before | After |
|---|---|---|
| `device.detail.enrolled.source` | "…Had 1500 ialah **angka model**, dan ia yang menolak pendaftaran seterusnya apabila dicapai — **bukan laporan dari terminal**." | "…Had 1500 ialah **had yang sistem ini kuatkuasakan**, dan ia yang menolak pendaftaran seterusnya apabila dicapai. Ia **dibaca dari unit pada protokol yang menerbitkan hadnya dan angka model pada yang tidak** — skrin ini tidak dapat membezakan yang mana." |
| `dashboard.devices.subtitle` | "…terhadap had **setiap model**…" | "…terhadap had **yang ia kuatkuasakan bagi setiap terminal**…" |
| `DevicesPage` List-cell comment | "neither is read from the terminal … a model figure" | names the mixed provenance and says the cell cannot claim either way |
| `test-device-capabilities.mts` comment | "And that neither is a reading" | the count never is; the limit's provenance is per-protocol, fixture is a never-probed row |
| `/api/devices faceCapacity` row in this report's source table | "**No** — model figure" | corrected below |

**Left as written:** `device.health.counts.undeclared.note` keeps "had model". It renders only on
rows whose protocol lacks `readCounts`, where the denominator really is `SENSEFACE_3A.faces` — the
proof script probes a TA Push row for a terminal that does not exist, contacts nothing, and still
gets `faceCapacity: 3000`.

### 3 — One verb, one concept

`staff.view.terminal.resynced.pending` read "{count} terminal belum **mengesahkan**", rendered in
the `Feedback` at the top of the staff Terminal tab. Further down that same `SettingsStack`, each
identity row carries `<Badge tone="warning">BELUM DISAHKAN</Badge>` from `!row.confirmed` — which
the schema defines as a **human** having confirmed an ID pairing. Two unrelated facts under one verb
on one screen: an operator who reads the notice and then confirms the pairings has done nothing
about the queued command.

Changed on the notice side, and across the whole family rather than only the colliding one — the
registry's rule is one wording per concept, and leaving four siblings on the other verb would be the
same divergence one screen further away. "Dikutip" is the deployment's own vocabulary for a callback
protocol (*"Arahan **dikutip**, tidak pernah dihantar"*, `deployment` steering) and it names the
thing that will change the state.

| Label | Before | After |
|---|---|---|
| `staff.view.terminal.resynced.pending` | "belum mengesahkan" | "belum mengutip arahan ini" |
| `staff.deactivate.pending` | "belum mengesahkan pembuangan" | "belum mengutip arahan pembuangan" |
| `staffForm.saved.pending` | "belum mengesahkan" | "belum mengutip arahan ini" |
| `biometrics.done.pending` | "belum mengesahkan" | "belum mengutip gambar ini" |
| `biometrics.done.removed.pending` | "belum mengesahkan pembuangan" | "belum mengutip arahan pembuangan" |

`app.status.pendingTerminal` ('Menunggu terminal') and the `BELUM DISAHKAN` badge are both
unchanged. English counterparts moved from "have not confirmed" to "have not collected".

### 4 — The Health cell no longer fills half a reading from the stored column

`health.ts` treats capacity as advisory — *"a firmware that hides it should not fail the check"* —
so it catches a failed `capacity()` while keeping a successful `counts()`. The cell kept
`check.faceCapacity ?? device.faceCapacity`, so that row rendered a real count over the stored
column (possibly the never-probed schema default) in a column now headed **Dibaca dari unit**.
Narrower than the numerator substitution already removed, and the same class.

The denominator is now drawn **only when this probe read one**, with no cross-source fallback, and
a new note names the enforced limit so it stays reachable:

```tsx
{check.enrolled}
{check.faceCapacity !== null && <span className="text-slate-400">/{check.faceCapacity}</span>}
```

New `device.health.capacity.unread.note` (`tone="info"`, in the expanded row, beside the two notes
already there): the unit answered with its user count but not its limit, so only the count is shown;
the limit this system enforces is `{capacity}`, from the terminal's record rather than from this
probe, and it is what refuses the next enrolment.

**Proved nullable on the wire** rather than assumed: an unreachable ISAPI probe answers
`faceCapacity: null` with the key present, so `check.faceCapacity !== null` is a real distinction
and not a branch that never runs.

### 5 — The closing-dialog trade-off is written down

Any `pending` row still closes the dialog, so on a ZKTeco-only site the amber badge and
`staffForm.sync.pending.note` are never seen and the hand-off sentence inside `Feedback`'s emerald
notice is the only surviving signal. The review accepted the trade and asked for it to be recorded
where the next reader will find it. It is now in the docblock of `staffForm.sync.pending.note`
(pointing out the strip is unreachable on that path and why holding the dialog open is worse), in
`staffForm.saved.pending` (the sentence that has to carry the state alone), and as a comment on the
English side.

### 6 — Both remaining `pending` call sites are injected

`scripts/test-staff-sync-pending.mts`: **21 → 32 checks**, all pass.

- `DELETE /api/staff/:id/face` → `ok: true`, `pending: true`, key present, and `"pending":true`
  present in the raw body for this route too.
- `PATCH /api/staff/:id` with `active: false` — the staff form's switch-off branch — answers
  `{ sync: [], removal: [1 row] }` with `ok: true, pending: true`, and **no row confirmed**, which
  is exactly the case the new count-free notice exists for.

A second staff row is created for the switch-off, because `removeStaffFromDevices` deletes the
enrolment rows: whichever of the two removal routes ran first would leave the other with nothing to
remove.

---

## What the numbers are (source table, corrected)

| Figure | Source | Is it a terminal reading? |
|---|---|---|
| `/api/devices` row `enrolled` | `device._count.enrolments` (`devices/routes.ts:271`) | **No**, on either protocol |
| `/api/devices` row `faceCapacity` | `Device.faceCapacity` column, which `health.ts:148` overwrites from `driver.identity.capacity()` | **Mixed, and indistinguishable here** — ISAPI fills it from the unit's `FDRecordDataMaxNum`, ZKTeco from `SENSEFACE_3A.faces`, and an unprobed row holds the schema default. It is reliably the ceiling this system enforces. |
| `/api/dashboard` device `enrolled` | `device._count.enrolments` (`routes/dashboard.ts:129`) | **No** |
| `/api/dashboard` device `capacity` | `Device.faceCapacity` | same as above |
| `/api/devices/health` `enrolled` | `counts?.people ?? null` via `driver.identity.counts()`, wrapped in `supports()` | **Yes** — null where undeclared or unread |
| `/api/devices/health` `faceCapacity` | `driver.identity.capacity().faces`, wrapped in `supports()`; **null when the probe failed** | Yes where non-null; no longer back-filled from the column |

The task's framing — "Hikvision declares `readCounts`, so its `3` is a real reading" — is true of
the **Health & Clock** tab and not of the List tab. On the List tab `3` and `0` are both counts of
`device_enrolments` rows, written by `staff/sync.ts` (a push we made) or `identity/resolve.ts` (an
identifier learned from a scan). `assertCapacity` counts exactly those rows against exactly that
`faceCapacity` to refuse the next enrolment, which is why the pair is kept and named as a limit
rather than removed.

**The denominator decision, as asked:** stop implying it was measured, keep the figure, name it the
ceiling this system enforces. Gating on `declares(readCapacity)` would be theatre — ZKTeco declares
it and answers from a datasheet constant, and a probed Hikvision row is identical to an unprobed
one — so the honest move is naming, not gating. That is unchanged from the previous iteration; what
changed is that the sentence no longer asserts the terminal did not report it.

---

## Defect A — before / after, everywhere capacity is shown

`Rumah Mayat`: Hikvision ISAPI, `faceCapacity` 1500, 3 enrolment rows, direct, probed.
`Pejabat Faeez`: ZKTeco `ta-push`, `faceCapacity` 3000, 0 enrolment rows, behind the `zktecodev`
connector. (This dev database holds only `Rumah Mayat`; the ZKTeco figures are from the task
statement and the live install in the steering, and the TA Push behaviour is reproduced from a
synthetic row in the proof script.)

### 1. Device List › tab Senarai — `device.column.enrolled`

| | Before (`89f3ff2`) | After |
|---|---|---|
| Header | `DIDAFTAR` | `DIDAFTAR / HAD` |
| Rumah Mayat | `3/1500` | `3`**`/1500`** (limit dimmed `text-slate-400`) |
| Pejabat Faeez | `0/3000` | `0`**`/3000`** (limit dimmed) |
| Expanded row | *(no such entry)* | **Didaftar / had** — "3 daripada rekod sistem ini, bukan kiraan yang dibaca dari unit. Had 1500 ialah had yang sistem ini kuatkuasakan, dan ia yang menolak pendaftaran seterusnya apabila dicapai. Ia dibaca dari unit pada protokol yang menerbitkan hadnya dan angka model pada yang tidak — skrin ini tidak dapat membezakan yang mana." |

### 2. Device List › tab Health & Clock — `device.health.column.capacity`

The genuine collapse: `check?.enrolled ?? device.enrolled` substituted this system's enrolment
record for an absent measurement. Capability-gated now, in the exact shape of the clock column
beside it (`noCountsOnProtocol`, modelled on `noClockOnProtocol`).

| | Before | After |
|---|---|---|
| Header | `KAPASITI` | `DIBACA DARI UNIT` |
| Rumah Mayat, probe succeeded | `3/1500` | `3`**`/1500`** — unchanged, limit dimmed |
| Rumah Mayat, counts read, **capacity probe failed** | `3/1500` ← stored column behind the slash | `3` alone, plus the new expanded note naming the enforced 1500 **(this iteration)** |
| Rumah Mayat, probe failed / offline | `3/1500` ← **the lie**: our DB count as a reading | `—` (declared, no reading obtained) |
| Pejabat Faeez | `0/3000` ← **the lie**: no reading exists at all | *Tiada pada protokol* (italic marker; `title`/`aria-label` = "Dibaca dari unit: protokol terminal ini tiada endpoint yang menyenaraikan penggunanya, jadi tiada kiraan boleh dibaca daripadanya.") |
| Expanded row, Pejabat Faeez | — | `PanelNote tone="info"`: no endpoint lists its users, nothing to call, and the List tab's figure is this system's record against a model limit — "jadi sifar di situ bermakna tiada siapa diagihkan ke terminal ini, bukan terminal ini kosong." |

The two absent states stay distinguishable, as required: marker = the protocol has no such call;
dash = it has the call and no reading was obtained. **Both arrive as `enrolled: null`** — proved at
runtime — so `declares(readCounts)` is the only thing separating them, which is why the cell must
not fall back across sources. As of this iteration the denominator does not either.

### 3. Dashboard › Terminal card — `CapacityBar`

| | Before | After |
|---|---|---|
| Header | `KAPASITI` | `DIDAFTAR / HAD` |
| Rumah Mayat | bar + `3/1500`, aria `"0% penuh"` | bar + `3`**`/1500`**, aria `"3 didaftar daripada had 1500 — 0% daripada had yang sistem ini kuatkuasakan"` |
| Pejabat Faeez | bar + `0/3000`, aria `"0% penuh"` | bar + `0`**`/3000`**, aria `"0 didaftar daripada had 3000 — 0% daripada had yang sistem ini kuatkuasakan"` |
| Card subtitle | "Kapasiti muka dan sasaran jam…" | "Pendaftaran yang sistem ini rekodkan terhadap **had yang ia kuatkuasakan bagi setiap terminal**, dan sasaran jam. Had itulah yang menolak pendaftaran seterusnya apabila dicapai…" |

**No capabilities are consulted here, deliberately, and this is why no server change was needed.**
`/api/dashboard` sends no `capabilities` — and sends no reading either. Both figures are this
system's record and an enforced ceiling on every protocol, so the fix is naming, not gating.

### 4. Device editor › tab Sambungan — Placement group heading

| | Before | After |
|---|---|---|
| Rumah Mayat | `3/1500 DIDAFTAR` (`device.editor.enrolled`) | `3/1500 DIAGIHKAN` (`device.editor.assigned`) |
| Pejabat Faeez | `0/3000 DIDAFTAR` | `0/3000 DIAGIHKAN` |

One label was carrying two facts: this heading renders the record-and-limit pair, while the Identity
tab's heading of the same name renders `driver.identity.counts()` — a reading. The Identity tab is
**unchanged**: `8a79c16` already made it honest (`countsUnreadable` → `device.editor.capacityOnly` +
`Unsupported`), and that is the pattern this work matched.

---

## Defect B — before / after per protocol

Root cause, web-side: `apps/web/src/lib/api.ts` `DeviceSyncOutcome` never declared `pending`, and
`BiometricsPage`'s `FaceResult` never declared it either. The server has always sent it. Same class
as the `DeviceRow.active` omission documented on that type.

### Add / edit staff (`StaffFormDialog`)

| | Before | After |
|---|---|---|
| Hikvision, confirmed | green tick + `BERJAYA` | unchanged |
| Hikvision, unreachable | rose alert + error text | unchanged |
| **ZKTeco, queued** | **green tick + `BERJAYA`** | amber clock + `MENUNGGU TERMINAL`, plus one `PanelNote tone="warn"`: the command is held here, the unit collects its own work, nothing to retry from this screen, and until then they cannot scan there |
| Hand-off, all confirmed | "Ali disimpan dan didaftar pada 2 terminal." | unchanged (count is the confirmed rows) |
| Hand-off, 1 of 2 queued | "Ali disimpan dan didaftar pada **2** terminal." | "Ali disimpan dan didaftar pada **1** terminal. **1 terminal belum mengutip arahan ini: Pejabat Faeez. Setiap satu mengutipnya pada tinjauan berikutnya, dan orang ini tidak boleh scan di situ sebelum itu.**" |
| Hand-off, all queued | "Ali disimpan dan didaftar pada 1 terminal." | "Ali disimpan. 1 terminal belum mengutip arahan ini: Pejabat Faeez. …" |

### Re-push (`StaffDetailPage` › Terminal tab)

| | Before | After |
|---|---|---|
| ZKTeco, queued | "Ditolak semula ke 1 terminal." | "Ditolak semula ke 1 terminal. **1 terminal belum mengutip arahan ini: Pejabat Faeez. Ia mengutipnya pada tinjauan berikutnya, dan sehingga itu unit itu masih memegang nilai lama.**" |

"Pushed again" reading as "corrected" is the specific failure: the unit still holds the old name or
door PIN. The verb is "mengutip" so it cannot be mistaken for the `BELUM DISAHKAN` badge below it.

### Deactivate (`StaffDeactivateDialog`, and the switch-off path in `StaffFormDialog`)

| | Before (`89f3ff2`) | `f28390c` | After |
|---|---|---|---|
| 1 ZKTeco, queued | "Ali dinyahaktifkan dan dibuang dari 1 terminal." | "…dibuang dari **1** terminal. **1** terminal belum mengesahkan pembuangan…" ← self-contradicting | "Ali dinyahaktifkan. **1 terminal belum mengutip arahan pembuangan: Pejabat Faeez. Ia mengutipnya pada tinjauan berikutnya, jadi orang ini mungkin masih boleh membuka pintu di situ sebelum itu.**" |
| 1 confirmed + 1 queued | "…dibuang dari 2 terminal." | "…dibuang dari 2 terminal. 1 terminal belum mengesahkan…" | "…dibuang dari **1** terminal. 1 terminal belum mengutip arahan pembuangan…" |

### Face enrolment and removal (`BiometricsPage`)

| | Before | After |
|---|---|---|
| ZKTeco, queued enrolment | green tick, "Muka Ali didaftar pada 1 terminal." | amber clock + `MENUNGGU TERMINAL`; "Muka Ali didaftar pada 0 terminal. **1 terminal belum mengutip gambar ini: Pejabat Faeez. Ia mengutipnya pada tinjauan berikutnya, dan orang ini tidak boleh scan dengan muka di situ sebelum itu.**" |
| ZKTeco, queued removal | "Muka Ali dibuang dari 1 terminal." | "Muka Ali dibuang dari 0 terminal. **1 terminal belum mengutip arahan pembuangan: Pejabat Faeez. … jadi muka itu masih dipadankan di situ sebelum itu.**" |

Removal gets its own sentence: the wait is the same, the consequence is the reverse (the template
still matches, so the person can still scan). One label with a swappable verb would have put the
wrong consequence on one of the two. This also makes the dialog agree with the directory, which was
already right — `faces.ts` mirrors `staff.numOfFace` only for a **confirmed** enrolment, proved at
runtime.

---

## Call sites changed vs left

### Changed in this commit (6 files)

| File | What |
|---|---|
| `apps/web/src/components/StaffDeactivateDialog.tsx` | `reportRemoval` counts confirmed rows; count-free fallback (finding 1) |
| `apps/web/src/pages/DevicesPage.tsx` | Health denominator no longer falls back + new note (4); List-cell comment corrected (2) |
| `packages/shared/src/labels.ts` | +2 keys, 9 values reworded, docblocks for findings 1–5 |
| `scripts/translations/en.ts` | the English counterpart of every one |
| `scripts/test-staff-sync-pending.mts` | +11 checks: face removal and the switch-off branch (6) |
| `scripts/test-device-capabilities.mts` | +2 checks: `faceCapacity` nullable on the wire (4); comment corrected (2) |

### Changed in `f28390c`, carried forward

`apps/web/src/lib/api.ts` (`DeviceSyncOutcome.pending`), `StaffFormDialog`, `StaffDetailPage`,
`BiometricsPage`, `BulkImportPage`, `DashboardPage`, `DeviceEditorPage`.

### Left, with reasons

| Left alone | Why |
|---|---|
| **`device.health.counts.undeclared.note`'s "had model"** | Renders only on rows lacking `readCounts`, where the denominator really is the datasheet constant — proved: a TA Push probe contacts nothing and still answers `faceCapacity: 3000`. Correct as written; changing it would weaken a true claim. |
| **Bulk import's `pushed` counter** | `run()` in `staff/import.ts` does `if (outcome.ok) job.pushed += 1`, and `ImportProgress` carries no per-row outcomes. The distinction is destroyed on the server before the browser sees it, so there is no number the screen can render differently. Answering per terminal needs `ImportProgress` to grow a counter — a server change, out of scope. The tile hint stops the figure asserting confirmation, which is the whole move available web-side. |
| **Dashboard capability gating** | `/api/dashboard` sends no `capabilities` and needs none: neither figure is a reading on any protocol, so there is no per-protocol question for a lookup to answer. |
| **`apps/server/src/staff/sync.ts`, `devices/health.ts`, every driver's `operations`** | Correct as they are; the defect was the rendering. Untouched. |
| **`Feedback`'s single notice tone** | Finding 5 accepted the trade; it is now recorded in the registry docblock instead of re-derived. A strip whose colour depends on a flag inside its message is harder to read than a sentence. |
| **`staff.view.terminal.unconfirmed` badge** | Correct as it is — `DeviceEnrolment.confirmed`, a human confirming a pairing. The collision was resolved by changing the notice's verb, not the badge's: the badge is the older, more widely read string and its wording is accurate for what it reports. |
| **`app.status.pendingTerminal`** | 'Menunggu terminal' shares no verb with either, and one badge renders it on both screens. |
| **Device editor › Identity tab** | Already honest from `8a79c16`. |
| **`FaceEnrolOutcome.mustEnrolAtTerminal`** | Already rendered — the server puts the driver's own reason in `error`, which the rose branch shows. |

---

## No migration, no agent bump, coordination respected

- **No schema change, therefore no migration.** `Device.faceCapacity`, `device_enrolments` and
  `DeviceSyncOutcome.pending` all already exist; nothing was added, removed or retyped.
  `git diff --stat 89f3ff2 -- apps/server/prisma` is empty across the whole range.
- **`AGENT_VERSION` unchanged at `0.3.2`** (`packages/shared/src/schemas/agent.ts`), matching
  `agent-version-before.txt`. `apps/agent` is untouched across the range.
- **Coordination respected.** This commit touches no `apps/server` path at all — the diff is
  `apps/web` (2 files), `packages/shared/src/labels.ts`, `scripts/translations/en.ts` and two
  scripts. `agent-liveness.ts`, `agent-capabilities.ts`, the agent heartbeat route and
  `sync/worker.ts` are all unmodified by this work; the first and the heartbeat route appear in the
  base-to-HEAD range only because they belong to `20aad03`, the parallel workflow's commit.
- **No protocol gate in the browser.** The only mentions of `ta-push` under `apps/web` remain
  comments explaining why one must not be written.

---

## Verification

All DONE MEANS checks, run once each on this tree:

| Check | Result |
|---|---|
| `cd packages\shared; npx tsc --build` | exit 0 |
| `cd apps\server; npx tsc --noEmit` | exit 0 |
| `cd apps\web; npx tsc --noEmit` | exit 0 |
| `cd apps\web; npx vite build` | exit 0, built in 1.33s |
| `node node_modules/tsx/dist/cli.mjs scripts/missing-en.mts` | `registry=4486 english=4486 missing=0 stale=0 placeholderDrift=0 identical=178` |
| orphan-label one-liner (`.kiro/steering/translation.md`) | **`KUNCI=4486 YATIM=0`** |

Registry growth: 4471 → 4486 across the range, i.e. **15 new keys** — 13 in `f28390c` and 2 here
(`staff.deactivate.done.recordOnly`, `device.health.capacity.unread.note`). The previous report said
15 for `f28390c` alone, which the review correctly measured as 13.

### Runtime proof — compiling is not evidence

Both scripts use `buildApp()` + `app.inject()`: no port, no `npm run dev`, no admin password. Rows
are prefixed `ujian-` and swept, and cleanup reports its own failures.

**`scripts/test-staff-sync-pending.mts` — 32 checks, all pass** (was 21; +11 here). Every route the
browser branches on is now injected:

- `POST /api/staff` across one ZKTeco and one unreachable Hikvision terminal in one reply: ZKTeco
  `ok: true`, **`pending: true`**, key present; Hikvision `ok: false` with a string `error` and
  **no** `pending`. Three states in one response, distinguishable.
- **Nothing collapses it:** the raw body literally contains `"pending":true`, **exactly once** — so
  a flag lost in `jsonSafe`, or true for every row and therefore meaningless, both fail.
- `pending` is not cosmetic: `device_enrolments.syncedAt` null, a `device_commands` row queued, and
  `staff.numOfFace` still 0 after a queued face.
- `POST /api/staff/:id/resync` → `pending: true`.
- `POST /api/staff/:id/face` → `ok: true, pending: true` (firmware `V1.5.0`, so `enrolFace` is
  supported rather than refused — the fourth state, a different test).
- **`DELETE /api/staff/:id/face` → `ok: true, pending: true`**, key present, `"pending":true` in the
  raw body for this route too. **(new)**
- **`PATCH /api/staff/:id` with `active: false` → `{ sync: [], removal: [1 row] }`,
  `ok: true, pending: true`, and zero confirmed rows** — the switch-off branch, and the exact input
  the count-free notice exists for. **(new)**
- `DELETE /api/staff/:id` → removal `ok: true, pending: true`.

**`scripts/test-device-capabilities.mts` — 44 checks, all pass** (was 40; +2 here, +2 corrected
wording). Defect A's dependencies, proved sent:

- Hikvision ISAPI declares `readCounts`, direct and through a connector; ZKTeco TA Push does **not**,
  direct **or** through a connector — the case that matters, since `Pejabat Faeez` is behind one.
- ZKTeco **does** declare `readCapacity`, and a probe of a terminal that does not exist still
  answers `faceCapacity: 3000` without contacting anything.
- Every `/api/devices` row carries `enrolled` and `faceCapacity` as numbers — the fields the
  dimmed-limit cell would otherwise render as `3/undefined`.
- A never-probed Hikvision row reports `faceCapacity: 1500, enrolled: 0`, indistinguishable from a
  measurement — the evidence behind the reworded sentence in finding 2.
- Health probed per device (`POST /api/devices/:id/check`), never the fleet sweep, so real terminal
  rows are not written `offline` with a fresh `lastError`: unreachable ISAPI → `enrolled: null`,
  `status: offline` (the dash); TA Push → `enrolled: null` with `faceCapacity: 3000` (the marker);
  connector row → `viaAgent: true, enrolled: null`.
- **Unreachable ISAPI also answers `faceCapacity: null` with the key present** — so `null` really
  travels on that field, which is what makes the new `check.faceCapacity !== null` branch a real
  distinction. **(new)**
