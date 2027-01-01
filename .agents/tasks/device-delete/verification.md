# Buang terminal — verifikasi

Conditional delete for terminals on the Device List screen. Every gate below was run against the
final working tree, in the order listed, after the last edit.

No commit was made: a later step commits after review.

---

## 0. Review round 2 — the two findings, and what changed

`review.json` returned **CHANGES_REQUESTED** with two blockers, both in new label text that sent
the operator to a control that does not exist. The server side was reviewed and found sound, so
nothing in the refusal logic or the sweep set moved. Only wording and the comments that justify it.

### Finding 1 — `device.remove.blocked.active` named a tab that does not exist

Verified before editing, not taken on trust:

- The tab strip is `'connection'` plus `liveTabs` (`DeviceEditorPage.tsx:207-230`), and
  `'connection'` is unconditional — the call site comments say it is never capability-gated.
- The registered tab labels are the only seven that exist (`labels.ts:4778-4784`): Sambungan,
  Identiti, Jam, Kehadiran, Pintu, Push, Diagnostik. There is no Butiran/Details tab.
- The Active switch renders at `DeviceEditorPage.tsx:1146`, inside `ConnectionTab` (line 620 to
  line 1185 where `IdentityTab` begins). So the switch is under **Sambungan**.

Fixed by naming the tab that actually holds the switch:

| | |
|---|---|
| ms | `… dalam tab Butiran editornya.` → `… dalam tab Sambungan editornya.` |
| en | `… under the Details tab of its editor.` → `… under the Connection tab of its editor.` |

This is the only blocker with an instruction in it and the hinge of the two-step design, so it is
the one that had to be right.

### Finding 2 — `device.remove.blocked.enrolments` prescribed a remediation no screen offers

Both of the review's reasons were re-checked against the source and both hold:

- **No control removes a mapping.** A scan of `apps/web/src/**/*.{ts,tsx}` for `identity/map/`,
  `unmap(` and `removeMap` returns **zero matches**. `DELETE /api/identity/map/:deviceId/:deviceEmployeeNo`
  exists on the server with no caller in the web app, and `mapDeviceUser` upserts, so re-pairing
  does not lower the count either.
- **The terminal is not even on that screen by then.** `GET /api/identity/devices` filters
  `active: true`, and deletion is only offered after deactivation.

Fixed by stating the fact and stopping, which is what the `rawEvents` and `punches` blockers
already do:

| | |
|---|---|
| ms | `… — buang pemetaan di Pemetaan ID Terminal dahulu.` → `… Rekodnya tidak boleh dibuang selagi pemetaan itu ada.` |
| en | `… — remove the mappings under Terminal ID Mapping first.` → `… Its record cannot be removed while they are there.` |

**The block/sweep decision for `device_enrolments` was deliberately left as `blocks`.** The review
noted that revisiting it was open, and it was considered: switching to sweep would make deletion
destroy a human-confirmed pairing record, which changes what the operator's action does to data.
That is a product decision, not a wording fix, and the review named the wording as the minimum. So
the conservative behaviour stands and the honest consequence is now written down in both places —
see the per-table table in section 4.

The path that *does* clear an enrolment is deactivating the **staff member**
(`apps/server/src/staff/sync.ts`, `removeStaffFromDevices`, which deletes the row). It is
deliberately **not** in the label: deactivating a real employee to tidy up a duplicate device row
is worse advice than no advice.

### Comments corrected alongside the wording

Two doc comments asserted the reasoning the findings disproved, and a comment that contradicts the
string beside it is the next person's bug:

- `labels.ts` — the block comment said these labels "say what refuses it **and what to do
  instead**". It now records that only `active` carries an instruction because it is the only
  blocker with a control behind it, and why naming a screen for the others would be the
  broken-feature reading arriving by another route.
- `apps/server/src/devices/removal.ts` — the policy table's `device_enrolments` row ended "remove
  the mappings first". It now records that the blocker names no remedy on purpose, with the three
  facts behind that (no caller, upsert, `active: true` filter), the staff-deactivation path that
  does clear it, and the accepted consequence: a duplicate that auto-paired staff during a
  user-list import stays undeletable.

No other file changed in this round.

---

## 1. Gates

All re-run after the round-2 edits.

| Gate | Command | Result |
|---|---|---|
| shared build | `cd packages\shared; npx tsc --build` | **exit 0** |
| server typecheck | `cd apps\server; npx tsc --noEmit` | **exit 0** |
| web typecheck | `cd apps\web; npx tsc --noEmit` | **exit 0** |
| web bundle | `cd apps\web; npx vite build` | **exit 0** — `✓ built in 2.73s` |
| English coverage | `node node_modules/tsx/dist/cli.mjs scripts/missing-en.mts` | **exit 0** — `registry=4460 english=4460 missing=0 stale=0 placeholderDrift=0 identical=178` |

`missing=0` is the required figure. `identical=178` is the pre-existing count of keys whose English
matches the Malay (`Terminal`, `PIN`, `OT` and similar); it is reported, not failed on, and it did
not move.

The `vite build` line prints its chunk-size advisory on stderr, which PowerShell renders as a
`NativeCommandError`. The exit code is 0 and the advisory is pre-existing.

The shared build was run **first**, before either typecheck, because `labels.ts` changed and a
stale `dist/` makes downstream imports fail with keys that appear not to exist. Confirmed the new
wording reached the build:

```
packages\shared\dist\labels.js
  'device.remove.blocked.enrolments': '{count} staf dipetakan kepada terminal ini, dan pemetaan
      itu satu-satunya rekod siapa yang didaftarkan pada unit itu. Rekodnya tidak boleh dibuang
      selagi pemetaan itu ada.',
  'device.remove.blocked.active': 'Nyahaktifkan terminal ini dahulu, dalam tab Sambungan
      editornya. Buang hanya ditawarkan selepas ia tidak lagi merekod.',
```

### Orphan-label one-liner (`.kiro/steering/translation.md`)

```
KUNCI=4460 YATIM=0
```

No orphans. Both edits reworded existing keys, so the registry count is unchanged from round 1
(4460) and every key still has a call site.

---

## 2. The route was actually run

Script: `scripts/test-device-removal.mts`, built on the `test-agent-routes.mts` pattern —
`buildApp()` plus `app.inject()`, so it needs no port, no dev server and no admin password.
Sessions are written straight into `sessions` with `hashSessionToken`, which is the only part of
login that matters for a guard.

```
node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-device-removal.mts
→ 39 checks, all ok, "Semua lulus", exit 0
```

Re-run after the round-2 edits. 39 assertions, matching the 39 `check(` calls in the file. Run
against the real `hospital` database. Neither reworded label is asserted on by text — the two text
assertions are on server prose (`Nyahaktifkannya dahulu`) and on a count (`1 log scan mentah`),
and the blocker assertions compare registry **keys**.

### What it proves

**The gate**
- an unauthenticated `DELETE` is refused (**401**)
- a session whose role holds `settings.devices: ['view','edit']` is refused **403** — `edit` does
  not imply deletion
- the terminal still exists after that refusal
- an unknown id is **404**

**An active terminal is refused — two steps**
- `GET /api/devices` reports `removal.removable === false`
- the first blocker is `device.remove.blocked.active`
- `DELETE` answers **409**, and the message says to deactivate it first
- the row still exists

**A terminal holding raw events is refused, and keeps them**
- the list reports `removable === false` with `device.remove.blocked.rawEvents` first
- `DELETE` answers **409** naming the count (`1 log scan mentah`)
- **the raw event is still there afterwards**, and so is the device row

That last assertion is the reason this script exists. A naive `prisma.device.delete()` would have
answered 200 and taken the log with it; one that refuses *after* cascading would still satisfy a
test that only read the status code.

**A punch blocks, despite its relation being `SetNull`**
- blocker `device.remove.blocked.punches`, **409**, and the punch still names the terminal that
  recorded it

**An exception blocks, and nothing in the database would have**
- blocker `device.remove.blocked.exceptions`, **409**, and the row still carries its `deviceId`

**A staff mapping blocks**
- blocker `device.remove.blocked.enrolments`, **409**, mapping intact

**A terminal nothing refers to is deleted, with its bookkeeping**
- the list reports `removable === true` and an empty `blockers`
- `DELETE` answers **200** with `swept: { syncState: 1, commands: 1, snapshots: 1, unmapped: 1 }`
- the device row is gone
- **its `device_sync_state` row is gone**
- its `device_commands`, `device_snapshots` and `unmapped_device_users` rows are gone
- deleting it again is **404**, and it is absent from the list

### Cleanup verified

Every row the script creates is prefixed `ujian-padam-` / `UJIANPADAM-` and swept in a `finally`
block whose cleanup reports its own failures. Checked against the database afterwards:

```
devices LIKE 'ujian-padam-%'        → 0
roles   LIKE 'ujian-padam-%'        → 0
staff   LIKE 'UJIANPADAM-%'         → 0
device_sync_state with no device    → 0
devices remaining: id 1 "Rumah Mayat" (active)
```

---

## 3. Correction to the brief: `attendance_exceptions` has no foreign key

The brief lists `attendance_exceptions` among the tables that relate to `Device` with
`onDelete: Cascade`. It does not relate to `Device` at all. `AttendanceException.deviceId` is a
plain `Int?` column: the model declares no `device` relation, `Device` declares no `exceptions`, and
there is no index on it either.

Two consequences, both load-bearing:

1. **Nothing in the database would refuse, and nothing would cascade.** A delete would leave the
   exception rows pointing at an id that no longer resolves. `routes/operations.ts` maps device ids
   to names with its own `device.findMany`, so a reviewed exception would silently stop naming the
   terminal that raised it — the provenance of a written `resolutionNote` gone with no error
   anywhere. The explicit check is the only guard.
2. **It is the one blocker that cannot be probed cheaply per row.** See the query note below.

---

## 4. Per-table decisions

The line drawn: **does a row hold something a human wrote, or something a terminal reported, that
nothing can reconstruct?** Full reasoning lives in the doc comment on
`apps/server/src/devices/removal.ts`, where somebody adding a relation to `Device` will read it.

### Blocks deletion

| Table | Why |
|---|---|
| `raw_events` | The verbatim device log. No update or delete path exists for it anywhere in the application, by design (`project.md`, "Log mentah tidak boleh diubah"). Unconditional. |
| `punches` | What the terminal reported, as attendance. Its relation is `SetNull`, so a cascade would not delete these — it would **orphan** them, and a punch that no longer says which terminal recorded it is evidence with its provenance stripped. Unconditional. |
| `attendance_exceptions` | Carries `resolutionNote`, written by a person, which is what answers a payroll dispute later. Not re-derivable, and not protected by a constraint (section 3). Unconditional. |
| `device_enrolments` | **Judgement call → blocks.** Not derived from anything: each row carries `confirmed`, `confirmedBy`, `confirmedAt` — a human confirmed that pairing — and it is the only record of who was pushed onto a unit that may still be on a wall holding those face templates. **Accepted consequence, after review:** no screen clears a mapping, so a duplicate row that auto-paired staff during a user-list import is permanently undeletable. Sweeping instead would make this route destroy a human-confirmed record, which is the thing the whole module exists to refuse; the blocker therefore states the fact and offers no remedy rather than pretending one exists. The count is visible on screen as the `Didaftar` column, so the number in the tooltip is one the operator recognises. |

### Deleted with the terminal

| Table | Why |
|---|---|
| `device_commands` | **Judgement call → deleted.** A work queue and its receipts. Every row is either a command nothing will ever collect or the acknowledgement of one already applied to hardware being taken off the register. Nothing derives from it, and a write can simply be queued again. The authoritative record that a face was enrolled is `device_enrolments.faceEnrolledAt`, which blocks. |
| `device_snapshots` | **Judgement call → deleted.** The schema declares it a cache: what a connector last read, kept only because the cloud cannot open a socket to a hospital LAN. Re-readable by definition, and the same comment says a cache beside a live read is a second version of the truth. |
| `unmapped_device_users` | **Judgement call → deleted.** A review queue of identifiers from the terminal's own user list. The only evidence-like field is `scanCount`, and that is a counter, not a record — the scans it counted are raw events, which block unconditionally while they exist. The queue points at a terminal that will not exist. The one human act on these rows is `dismissedAt`, and dismissing something attached to a deleted terminal is moot. |
| `device_sync_state` | Decided in the brief, implemented as specified. The pull cursor and the single-flight flag, one row per device, recreated on demand. It is deleted **explicitly** rather than left to the cascade, and the test asserts it is gone. |

Every dependent is deleted by name inside one `$transaction`, not left to the cascade, so the set
is written down where it can be reviewed and the reply can report what went. The refusal does the
real work: a MySQL `ON DELETE CASCADE` fires whether or not it was intended, so **a new relation to
`Device` has to be decided in `removal.ts`** — that is stated in the module's doc comment, because
adding one with `Cascade` and not naming it there means it is destroyed without anybody choosing
that.

### Query cost, since the list is a hot path

Three tabs on that screen each call `GET /api/devices`.

- `raw_events`, `punches` — existence probe (`findFirst … select: { id }`), one per row. `deviceId`
  is the leading column of an index on both, so each is an index seek that stops at the first row.
  A `COUNT(*)` there would be an unbounded range scan over a terminal's whole event history, which
  is why **those two blockers name no number**.
- `attendance_exceptions` — no index on `deviceId`, so a per-row probe would be one table scan per
  row. Asked **once for the whole list** with a `groupBy`, which also hands over the count for free.
- `device_enrolments` — the count is already in the list query (`_count: { select: { enrolments }}`),
  so it costs nothing extra and the blocker carries its number.

The `DELETE` route counts all four exactly, because that runs once on a deliberate action and the
refusal is prose a person reads. Same reasoning as the connector delete beside it: a refusal that
names no number is not actionable.

---

## 5. The new `remove`/`delete` permission action

### What was implemented, and a deliberate reading of the brief

`settings.devices` now declares `actions: ['create', 'view', 'edit', 'delete']`.

The brief says "Add `remove`". That was read as *deletion must be its own grant, separate from
`edit`* — which is implemented exactly — using the registry's existing `delete` action rather than
a literal `remove`, for two reasons:

1. `actions` is typed `StandardAction[]`, and `STANDARD_ACTIONS` is
   `create view edit delete approve suspend activate`, documented as "Fixed and ordered, so the
   columns stay in the same place on every row". Adding `remove` there would add an eighth matrix
   column to all ~45 screens, duplicating the DELETE column that already means this.
   `action.delete` is `'Buang'` in Malay — the matrix would then show two columns both reading
   *Buang*.
2. A `custom` action with id `remove` would put deletion in the OTHERS column while the DELETE
   column on the same row showed a dash — and `custom` is documented as "An action specific to one
   screen", which deletion is not. `staff.directory`, `settings.integration.email`,
   `settings.roles` and `schedule.leave` all use standard `delete` for exactly this.

If `remove` as a literal identifier is wanted, it is a one-line change plus a new label; nothing
else in the design depends on the spelling.

### What it does to existing roles

**Super Admin is not a wildcard.** `can()` in `apps/server/src/auth/service.ts` is:

```ts
const granted = user.permissions[module];
return Array.isArray(granted) && granted.includes(action);
```

It reads the JSON array stored on the role row — there is no wildcard on either side, and the web
mirror in `apps/web/src/lib/auth.tsx` reads the same stored array. `fullPermissions()` is derived
from the registry, but it is only ever *called* by `seed.ts` and `scripts/sync-super-admin.mts`. So:

- **No existing role can delete a terminal until somebody grants it — including Super Admin.**
  That is correct and intended, but it means the trash icon is **absent from every row for
  everybody** until the action is ticked. Stated plainly so nobody hunts for a button that is
  hidden by permission.
- The web hides the control rather than greying it when the grant is absent, following the existing
  rule for export buttons ("Export yang 403 mengajar operator bahawa laporan itu rosak, bukan
  bahawa mereka tiada kebenaran").
- The DELETE checkbox for Senarai Peranti appears in the role matrix with **no web change**:
  `/api/roles/matrix` serves `PERMISSION_SECTIONS` straight from the server registry.
- `totalPermissionCount()` grows by one. Nothing asserts a hardcoded total; `sync-super-admin.mts`
  prints it.

Two ways to grant it:

1. **Tetapan › Pengurusan Peranan**, tick DELETE on the Senarai Peranti row. Per-role, which is the
   normal path.
2. `node node_modules/tsx/dist/cli.mjs scripts/sync-super-admin.mts`, which writes
   `scripts/sync-super-admin.sql` — one `UPDATE roles SET permissions = … WHERE name = 'Super Admin'`
   regenerated from the registry. This overwrites the whole Super Admin grant, which that script
   documents as correct for that role, and touches no other role. **Not run here** — it is an
   operator decision and it writes a file.

Re-running `apps/server/src/seed.ts` would also do it, since `role.upsert` has
`update: { permissions, description }` for the three system roles. That is a bigger hammer.

---

## 6. No migration, no AGENT_VERSION change

- **No schema change.** `git diff --stat -- apps/server/prisma/schema.prisma` is **empty**. No new
  column, no new index, no new relation. The feature reads existing columns only.
- **Therefore no migration.** By `deployment.md`: a migration is needed only when a commit touches
  `schema.prisma`.
- **`AGENT_VERSION` unchanged at `0.3.2`.** `git diff --stat -- packages/shared/src/schemas/agent.ts`
  is **empty**. Nothing under `apps/agent` was touched, so the connector update button correctly
  stays grey.

`packages/shared` was rebuilt (`npx tsc --build`) after editing `labels.ts`, as required —
`dist/` is gitignored and not part of the change set.

---

## 7. Files changed

| File | |
|---|---|
| `apps/server/src/devices/removal.ts` | **new.** The policy: what blocks, what is swept, and why — per table. One module so the list and the route cannot answer the question differently. *Round 2: the `device_enrolments` row of the policy table now records that the blocker names no remedy, and why.* |
| `apps/server/src/devices/routes.ts` | `DELETE /api/devices/:id`; `removal` on each row of `GET /api/devices`. |
| `apps/server/src/auth/permissions.ts` | `delete` added to `settings.devices`, with the reasoning. |
| `apps/web/src/pages/DevicesPage.tsx` | `removal` on `DeviceRow`; the greyed `Trash2` row action; the `RemoveDialog` confirmation. |
| `packages/shared/src/labels.ts` | 11 new keys; `device.subtitle` and `perm.note.settings.devices` reworded. *Round 2: `device.remove.blocked.active` and `device.remove.blocked.enrolments` reworded, and the block comment corrected.* |

**Key count, measured rather than recalled.** The round-1 report said "9 added" and the review's
closing note said "11 added and 1 dropped". Both are wrong, and the arithmetic is worth settling
because it is the figure the orphan check is read against:

```
HEAD=4449  NOW=4460  DELTA=+11
```

**11 new keys, none dropped.** The registry at HEAD was 4449, not 4450. The 11 are
`device.row.remove`, the five `device.remove.blocked.*`, `device.remove.{title,description,note,submit}`
and `device.removed`. `device.remove.irreversible` was added and removed again within round 1, so it
never reached HEAD and is not part of the delta. The two reworded keys
(`device.subtitle`, `perm.note.settings.devices`) are value changes, not additions.
| `scripts/translations/en.ts` | English for all of the above, including both round-2 rewordings. |
| `scripts/test-device-removal.mts` | **new.** The in-process exercise. |

### Wording that was false and is now not

- `device.subtitle` said a terminal cannot be removed because the scan history refers to it. It now
  says removal is possible only while nothing refers to it, and that once one scan is recorded the
  record stays.
- `perm.note.settings.devices` said the same thing in the permission matrix. It now says Delete is
  separate from Edit and only succeeds while nothing refers to the terminal. **Not in the brief**,
  but it was the same false sentence on another screen.
- `device.remove.blocked.active` named a Butiran tab the device editor does not have. It now names
  Sambungan, which is where the Active switch is.
- `device.remove.blocked.enrolments` directed the operator to clear mappings on a screen that has
  no control for it and does not list deactivated terminals. It now states the fact and stops.

### The screen

- `RemoveDialog` + `DialogFooter`, the shared destructive-confirm component this codebase already
  uses in 20-odd places. No `window.confirm`.
- The icon is greyed with the reason in its `title`/`aria-label`, never enabled-then-409. Only the
  first blocker reaches the tooltip, so **each blocker label stands alone as a complete sentence** —
  none is a clause assembled with another.
- `blockers` is ordered **evidence first, deactivation last**, deliberately: telling somebody to
  deactivate a terminal that will refuse anyway spends the one step they were given. A live terminal
  reads its scan history as the reason; only a mistake row that is still switched on is told to
  deactivate — and now told the right tab.
- Both production terminals hold raw events, so their trash icon stays grey for good. The wording
  says why in those terms, so it reads as the intended outcome rather than a broken feature.

---

## 8. Not run, and why

- **`verify-screens.mts`, `verify-settings.mts` and the rest of `scripts/`** need a live dev server,
  which the user runs manually. `verify-screens` checks `/api/devices` with a *must-contain* field
  list and a credential-leak check over the body; `removal` is an added field, so neither is
  affected. Worth a run on the next live session regardless.
- **`sync-super-admin.mts`** — see section 5. It writes a file and the grant is the operator's call.
