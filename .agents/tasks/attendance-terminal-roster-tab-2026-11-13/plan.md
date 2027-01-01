# Implementation Plan — "Dari Terminal" tab in the Staff Directory

HEAD `fe594c7`. Main tree, no worktree. Windows PowerShell: `;` never `&&`. Never start `npm run dev`.

---

## Decisions, with the reading behind each

### (a) `AgentProxyDriver` does not declare `listPeople`, and its `list()` refuses on iteration

`apps/server/src/devices/drivers/agent-proxy.ts` builds its `operations` array in the constructor
(lines ~100–155). It lists five writes, ten reads, five queued settings writes, and two
declared-but-refused writes (`openDoor`, `setClockManually`). **`listPeople` is not in it.** Its
`people.list()` (~line 386) returns an iterable whose `next()` rejects with the shared
`unreachable('membaca senarai pengguna terminal')` 409, and the docblock explains the choice:
rejecting on the first `next()` rather than at construction keeps the refusal in the same place as
every other unavailable read.

`packages/terminal-drivers/src/hikvision/driver.ts:199` implements `list()` over
`client.persons.iterate()` and the driver declares `Object.values(DriverOperation)`, so ISAPI
declares it. `apps/server/src/devices/drivers/zkteco/driver.ts:~240` returns a generator that throws,
and its `operations` omits `listPeople`.

Routing closes the matrix. `apps/server/src/devices/registry.ts` `build()` tests
`protocol === taPush` **before** the connector test (and says why: TA Push is relay-not-execute
through a connector), then tests `agentId !== null`. So:

| | driver | `declares(listPeople)` | what the tab shows |
|---|---|---|---|
| **Hikvision direct** | `HikvisionDriver` | yes | the pull works; a dated reading and its people |
| **Hikvision via connector** | `AgentProxyDriver` | **no** | `terminalRoster.unavailable.connector` — the connector carries commands and does not answer reads |
| **ZKTeco via connector** | `ZktecoTaPushDriver` (not the proxy) | **no** | `terminalRoster.unavailable.protocol` — the terminal tells us things and we cannot ask it |
| ZKTeco direct | `ZktecoTaPushDriver` | no | same as above |
| no driver / ISAPI with no stored credential | `capabilitiesFor` → `null` | — | `terminalRoster.unavailable.noDriver` |

No driver's `operations` array changes. A live enumeration through a connector is **not possible**
and the tab says so; it does not hang and it does not show an empty table.

Order of the checks matters: `agentId` is tested **before** the protocol, so a Hikvision row behind
a connector gets the connector sentence rather than "this protocol cannot be asked" — the protocol
can, which is the whole point of `AgentProxyDriver` existing.

**Rendering follows the established mechanism, not a second one.** `declares()` false means "draw
nothing" for a *control* (`packages/shared/src/capabilities.ts`, `declares` docblock). Here the
subject is a whole terminal chosen from a list, so the verdict renders in the two places the
operator actually looks: the per-row pull action is **disabled with the verdict as its `RowAction`
label** (tooltip and `aria-label` in one — `ui-layout`: "Tindakan memusnah dimatikan dengan sebab
dalam tooltip. Bukan hidup lalu pulangkan 409"), and when such a terminal is opened the
`RecordTable`'s `empty` node *is* the verdict sentence. Same `declares()`/`supports()`/
`unavailableReason()` triple, same `{ key, vars }` shape `DeviceWarning` and
`DriverCapabilities.unavailable` already use.

### (b) The pull is a background job with a DB-backed single-flight guard

Rejected, with reasons:

- **Queued device command.** `CommandKind.peopleQuery` already exists in
  `apps/server/src/devices/driver/commands.ts:28` and **has no executor anywhere** — a grep for
  `peopleQuery` finds only the enum member. That is not an accident: the queue exists for units
  that *collect* their own work, and the only driver that can answer `listPeople` is ISAPI-direct,
  where nothing collects. Queueing would mean inventing a collector for a protocol whose whole
  point is that the server makes the call.
- **Progress-reporting / streaming endpoint.** It ties the pull's lifetime to one browser
  connection: close the tab mid-roster and the reading is half written. The Sibu link drops roughly
  one request in four with multi-second latency (`sites-and-machines`), which makes a long-lived
  stream the worst available shape. It also contradicts the streaming contract's own reason for
  existing — the point is not to show progress, it is not to hold 1500 people in memory.

**Chosen:** the shape `apps/server/src/sync/worker.ts` `syncDevice` already uses for exactly this
class of work. `POST /api/identity/roster/:deviceId/pull` creates a `pending` reading row, starts
`void runRosterPull(...)`, and answers **200** with `{ readingId, status: 'pending', pending: true }`.
The guard is the reading row itself (`status = 'pending'` for that device), with the five-minute
stale-takeover `syncDevice` uses for `device_sync_state.syncingSince` and for the same recorded
reason: a flag cleared only in a catch block is never cleared when the process dies, and that left
the live reconcile pull dead for three weeks.

200 rather than 202, and one signal rather than two: `pending: true` is the vocabulary
`f28390c`/`fe594c7` established (`DeviceSyncOutcome.pending`, `FaceEnrolOutcome.pending`, rendered
as the shared `app.status.pendingTerminal`), and a status code saying the same thing would be a
third way to say "not confirmed yet".

**Streaming is honoured by the consumer, not by the transport.** `storeRosterReading` consumes the
`AsyncIterable<TerminalPerson>` and flushes with `createMany({ skipDuplicates: true })` every 200
people. The memory ceiling is the batch, not the roster; `skipDuplicates` covers the duplicate the
ISAPI iterator's own "MORE without advancing" guard implies is possible. One `create` per person
would be 1500 round trips.

### (c) `DeviceRosterReading` + `DeviceRosterPerson`, both SWEPT

Two tables, because the pull's own status must be durable — an in-memory flag shows a dead pull as
running forever, which is the lesson `device_sync_state.syncingSince` was added for — and because
"a row records what a given terminal said at a given time" is a reading header, not a property
smeared across person rows. The people rows then need no status columns at all.

Supersede is a **delete of the previous reading**, not a `supersededAt` flag: the approved decision
calls a reading "a snapshot superseded by the next pull", and 1500 rows per pull per device makes
retention a growth problem with no reader. After a successful pull there is exactly one succeeded
reading per device.

`requestedBy` is a bare `Int?` with **no** foreign key, following `DeviceEnrolment.confirmedBy`
(`schema.prisma:708`). The row is disposable; a dangling account id costs nothing here and the
guarded-FK block it saves in the migration is real.

**Which side of `apps/server/src/devices/removal.ts`: SWEPT (deleted with the terminal).** Both
tables go in the docblock table on the `deleted` side, `RemovalSweep` gains `rosterReadings` and
`rosterPeople`, and `removeDevice` deletes them by name inside the existing transaction — people
first, because the reverse order works only by cascade and this module deliberately leaves nothing
to the cascade. The reason, in that module's own terms: the line it draws is "whether a row holds
something a human wrote or a terminal reported that nothing can reconstruct". A reading is neither
— it is a cache of what a terminal said, re-readable by definition, and it is explicitly *not*
attendance evidence. The human's decision lands in `device_enrolments`, which **blocks**, and
accepting a person consumes the reading row. So nothing a human wrote is lost. Identical reasoning
to the `device_snapshots` entry ("Declared a cache in the schema… Re-readable by definition") and
the `unmapped_device_users` entry ("A review queue of identifiers on the terminal's own user
list… The queue points at a terminal that will not exist").

No blocker is added to `blockersFor` or `assertRemovable`: blocking a delete on a cache would make
a mistyped terminal row permanently undeletable for holding a reading nobody asked for.

**`apps/web/src/pages/DevicesPage.tsx:1002`** declares `swept` as a non-optional four-field object
and sums exactly those four into the `device.removed` notice. Growing `RemovalSweep` without
touching it would under-report the sweep — the same web-type-disagrees-with-server-reply class as
`DeviceSyncOutcome.pending`. It is in scope.

### (d) Migration file

`apps/server/prisma/migrations/004-device-roster-readings.sql`

`001-device-agents.sql`, `002-device-snapshots.sql`, `003-agent-self-update.sql` exist, so `004-` is
next. Modelled line for line on `002`: two `CREATE TABLE IF NOT EXISTS`, and **every** FK and index
guarded separately through `information_schema` with `SET @sql := IF(...)` + `PREPARE`/`EXECUTE`,
because MySQL 8 has no `ADD ... IF NOT EXISTS` and because — as `002`'s own header records — a
half-applied first run leaves the table present and `CREATE TABLE IF NOT EXISTS` then reports
success without creating anything. Additive only: no `ALTER` of an existing table, no `DROP`.

**Deploy sequence to report (cloud, `/var/www/attendance.maximumbuilders.my/html`):**

```bash
# PELAYAN KEHADIRAN
cd /var/www/attendance.maximumbuilders.my/html
git log --oneline -1
git pull
npm ci
mysqldump -u <user> -p <db> > pre-migration-$(date +%F).sql
mysql -u <user> -p <db> < apps/server/prisma/migrations/004-device-roster-readings.sql
npm run build:prod
chown -R www-data:www-data .
systemctl restart attendance
```

`mysqldump` first, every time. `<db>` is whatever `DATABASE_URL` names — `attendance` on a fresh
install, `hospital` on this development machine. **No agent deploy and no `AGENT_VERSION` bump:**
`apps/agent` is untouched, so the Kemas kini connector button stays grey, which is correct.

### (e) Label keys and Malay wording

New group: `terminalRoster: 'Senarai Pengguna Terminal'` in `LABEL_GROUPS`. Not `roster` — that is
taken by the work calendar (`roster: 'Kalendar Kerja'`), and a translator opening one expecting the
other is exactly what the per-subject groups exist to prevent.

Tab-strip keys live in `staff.*`, because they belong to the Staff Directory's own tab bar:

| key | Malay |
|---|---|
| `staff.tabs.aria` | `Bahagian direktori staf` |
| `staff.tab.directory` | `Direktori` |
| `staff.tab.terminal` | `Dari Terminal` |

Everything inside the tab:

| key | Malay |
|---|---|
| `terminalRoster.subtitle` | `Siapa yang terminal simpan dalam senarai penggunanya sendiri, dibaca pada satu masa tertentu. Ini bacaan terminal, bukan rekod staf — ia diganti sepenuhnya oleh bacaan berikutnya, dan tiada apa di sini menjadi staf sampai seseorang menerimanya.` |
| `terminalRoster.device.count` | `{count} terminal` |
| `terminalRoster.device.subtitle` | `Baca satu terminal, kemudian semak senarainya. Membaca tidak menulis apa-apa kepada terminal dan tidak mencipta sesiapa.` |
| `terminalRoster.device.search` | `Cari terminal, alamat atau lokasi…` |
| `terminalRoster.device.empty` | `Tiada terminal aktif berdaftar.` |
| `terminalRoster.column.readAt` | `Dibaca pada` |
| `terminalRoster.column.people` | `Dalam senarai` |
| `terminalRoster.never` | `Belum dibaca` |
| `terminalRoster.row.pull` | `Baca senarai pengguna terminal` |
| `terminalRoster.row.open` | `Buka senarai yang dibaca` |
| `terminalRoster.status.pending` | `Sedang membaca` |
| `terminalRoster.status.succeeded` | `Siap dibaca` |
| `terminalRoster.status.failed` | `Bacaan gagal` |
| `terminalRoster.failed.reason` | `Bacaan terakhir gagal: {error}` |
| `terminalRoster.unavailable.protocol` | `Protokol {protocol} tidak boleh ditanya senarai penggunanya. Terminal itu yang menghantar kepada kami dan kami tidak boleh bertanya kepadanya, jadi tiada senarai untuk dibaca — bukan senarai yang kosong.` |
| `terminalRoster.unavailable.connector` | `Terminal ini dicapai melalui connector tapak, yang menghantar arahan dan tidak menjawab bacaan. Senarai penggunanya tidak boleh dibaca dari sini.` |
| `terminalRoster.unavailable.noDriver` | `Tiada pemandu untuk protokol terminal ini, jadi senarai penggunanya tidak boleh dibaca.` |
| `terminalRoster.people.count` | `{count} orang dalam senarai {device}` |
| `terminalRoster.people.subtitle` | `Dibaca {when}. Nama datang dari terminal dan boleh disunting pada papan kekunci — ia petunjuk carian, bukan padanan.` |
| `terminalRoster.people.empty` | `Terminal ini melaporkan senarai pengguna yang kosong.` |
| `terminalRoster.empty` | `Terminal ini belum pernah dibaca.` |
| `terminalRoster.back` | `Kembali ke senarai terminal` |
| `terminalRoster.chip.unmatched` | `Belum dipetakan` |
| `terminalRoster.chip.matched` | `Sudah dipetakan` |
| `terminalRoster.row.accept` | `Petakan kepada staf yang sudah ada` |
| `terminalRoster.row.createStaff` | `Buka borang staf baharu — tiada apa disimpan sampai anda hantar` |
| `terminalRoster.row.alreadyMapped` | `Sudah dipetakan kepada {name}` |
| `terminalRoster.pull.title` | `Baca senarai pengguna {device}` |
| `terminalRoster.pull.note` | `Bacaan berjalan di latar belakang: unit penuh memegang sampai 1500 orang, dan membacanya atas pautan hospital mengambil masa lebih lama daripada mana-mana permintaan pelayar boleh tunggu. Anda boleh menutup halaman ini — bacaan diteruskan.` |
| `terminalRoster.pull.supersedes` | `Bacaan ini {emphasis} bacaan sebelumnya bagi terminal ini. Pemetaan yang sudah diterima tidak terjejas — ia tinggal dalam Pemetaan ID Terminal.` |
| `terminalRoster.pull.supersedes.emphasis` | `menggantikan sepenuhnya` |
| `terminalRoster.pull.started` | `Bacaan {device} sedang berjalan. Ia muncul di sini bila siap.` |
| `terminalRoster.pull.busy` | `Bacaan bagi terminal ini sedang berjalan.` |
| `terminalRoster.pull.error` | `Bacaan tidak dapat dimulakan` |

**Reused, not minted** — this is the "reuse its review vocabulary" requirement, and each of these
already says the thing: `mapping.column.terminal`, `mapping.column.terminalId`,
`mapping.column.terminalName`, `mapping.column.biometrics`, `mapping.column.matchedTo`,
`mapping.column.unmapped`, `mapping.unmapped.search`, `mapping.detail.nameWarning`,
`mapping.dialog.*` and `mapping.confirm.*` (through the lifted accept dialog),
`mapping.import.dialog.description`, `mapping.import.dialog.submit`, `staff.column.location`,
`staff.chip.noBiometrics`, `panel.column.status`, `panel.column.actions`, `app.refresh`,
`app.status.pendingTerminal`.

English counterparts go in a new `EN_LABELS_TERMINAL_ROSTER` export in `scripts/translations/en.ts`
after `EN_LABELS_ENROLMENT` (line 1231), with placeholders matching exactly — `missing-en.mts`
fails on a drifted placeholder as loudly as on a missing key.

**Overlap with the existing mapping screen, stated rather than silently duplicated.**
`mapping.tab.import` is already called `Baca Dari Terminal` and `POST /api/devices/:id/import-users`
already calls `people.list()` (`apps/server/src/identity/resolve.ts:106`) — so `listPeople` is not
quite unused. That path is left alone: it is synchronous, it auto-pairs exact matches into
`device_enrolments` unattended (against approved decision 2), and it is what `verify-identity`
exercises. Converting it is a separate change with its own review; this plan adds the reviewed path
the user asked for and says so in the report. Not a hidden omission — a scoped one.

### (f) Test scripts

Two, both in-process (`buildApp()` + `app.inject()`), no port, no password, every fixture cleaned
up with the `sweep()` helper that reports its own failures:

- **`scripts/test-terminal-roster.mts`** — nine proofs, listed in `FEAT-001.json`. The load-bearing
  ones: the ZKTeco refusal names a reason and writes **no** reading row; the connector refusal is
  reached through a real `DeviceAgent` fixture; `staff.count` is identical before and after both the
  accept and the 404'd accept, which is how "does not create staff unattended" is proved rather
  than asserted; a second pull leaves **one** reading; and `DELETE /api/devices/:id` reports the two
  new tables in `swept` and leaves them empty, which proves the `removal.ts` classification is wired
  and not merely documented.
- **`scripts/test-device-reboot-pending.mts`** — the reboot fix, separate on purpose.

**The one honest limitation, decided rather than skipped.** The roster script cannot drive a real
Hikvision unit: the fixture host is unroutable and there is no ISAPI/Digest stand-in anywhere in
`scripts/` (the loopback precedents — `verify-sms`, `verify-telegram`, `verify-webhooks` — are all
plain HTTP). So the pull is proved in two halves, and the split is what makes the stronger assertion
possible:

1. Through the route, on a real ISAPI device row: the gate passes, a `pending` reading is created,
   and the background pull **records its own failure** (`status: failed`, non-null `error`) instead
   of throwing into the void — which is the behaviour that matters in production and could not be
   checked at all if the pull were awaited inline.
2. Directly against `storeRosterReading` with a hand-written async generator of three
   `TerminalPerson` values: three rows written, `readAt` set, supersede verified — and the generator
   **counts how many values were requested before the first row appeared**, which asserts the
   consumer does not drain the iterable before writing. That is the streaming contract at
   `packages/terminal-drivers/src/contract.ts:126`, it is the single thing protecting the
   1500-person case, and it is only assertable because the iterable is a parameter.

The reboot script needs no such split: seeding a `device_snapshots` row of kind `identity` makes
`AgentProxyDriver.identity.read()` answer from cache, so the route's reachability probe passes and
the queued reboot is exercised end to end in-process.

### (g) The reboot `pending` fix — separate feature, separate commit

`apps/server/src/devices/terminal.ts` (~line 621) already returns
`{ ok: true, connectionDropped, pending: !ack.confirmed }`. The server is correct and is not
touched. `apps/web/src/pages/DeviceEditorPage.tsx:3129` types the reply as
`{ ok: boolean; connectionDropped: boolean }` and drops `pending`, then sets
`device.editor.reboot.sent` — "*{name} sedang restart*" — unconditionally. For a terminal behind a
connector, `AgentProxyDriver.lifecycle.reboot()` only calls `enqueue`, so `ack.confirmed` is false
and nothing has reached the unit. Same defect class and same type omission as
`DeviceSyncOutcome.pending` in `f28390c`, on a path that diff did not touch.

Fix: widen the type, branch the notice on `result.pending`, and add one label:

| key | Malay |
|---|---|
| `device.editor.reboot.queued` | `{name} dicapai melalui connector, jadi arahan restart dibariskan dan belum dihantar. Terminal restart selepas connector mengutipnya — biasanya dalam satu minit. Tekan Periksa selepas itu untuk mengesahkan ia kembali.` |

A second full sentence, not a swappable verb in the existing one: `device.saved.*` is four full
labels for the same reason — "dibariskan" and "sedang restart" are not interchangeable words in one
frame in every language.

---

## Plan

- [ ] 1. Add `DeviceRosterReading` and `DeviceRosterPerson` to the schema, after `model UnmappedDeviceUser`, and add `rosterReadings DeviceRosterReading[]` to `model Device`'s relation block. Columns and rationale in decision (c); write the docblocks in the register the file already uses.
      Files: `apps/server/prisma/schema.prisma`
      Verify: `cd apps\server; npx prisma format` then `npx tsc --noEmit` — formats clean, no type errors yet (the client is regenerated in step 3).

- [ ] 2. Write the additive migration, modelled on `002-device-snapshots.sql`: two `CREATE TABLE IF NOT EXISTS`, four guarded objects (two FKs, one index, one unique index) through `information_schema` + `PREPARE`/`EXECUTE`, `mysqldump` note in the header.
      Files: `apps/server/prisma/migrations/004-device-roster-readings.sql`
      Verify: `Select-String -Path apps\server\prisma\migrations\004-device-roster-readings.sql -Pattern 'ALTER TABLE `(devices|staff|punches|raw_events)`|DROP '` returns nothing.

- [ ] 3. Back up the development database, apply the migration by hand, regenerate the Prisma client. This is the only step that touches the database; it is safe because the SQL is additive and creates only new tables. Never `prisma db push`.
      Files: none (a `pre-migration-*.sql` dump outside the work tree)
      Verify: `cd apps\server; npx tsc --noEmit` succeeds with the new models referenced from a scratch import, and `mysql ... -e "SHOW TABLES LIKE 'device_roster%'"` lists both tables.

- [ ] 4. Create the roster module: `rosterReadable()`, `storeRosterReading()` (batched 200, `skipDuplicates`, never materialises), `runRosterPull()` (succeed → set `readAt`/`peopleRead` and delete the previous reading in one transaction; fail → record the error and leave the previous reading; never throws to its caller).
      Files: `apps/server/src/identity/roster.ts`
      Verify: `cd apps\server; npx tsc --noEmit` succeeds.

- [ ] 5. Add the four routes to `identityRoutes` (no `app.ts` change — it is registered at `app.ts:219`). Gate on `staff.mapping` (`view`/`import`/`create`); read device rows with **no** `select` and strip `passwordEncrypted`, as `GET /api/devices` does, because `capabilitiesFor` needs ten fields a narrow `select` would silently drop. The accept delegates to `mapDeviceUser` and never creates staff.
      Files: `apps/server/src/identity/routes.ts`
      Verify: `cd apps\server; npx tsc --noEmit` succeeds.

- [ ] 6. Classify the new tables in `removal.ts` on the SWEPT side: two rows in the docblock table with the reason, `RemovalSweep` gains `rosterReadings`/`rosterPeople`, `removeDevice` deletes people then readings by name inside the existing transaction. No blocker added. Then update the web's `swept` type and its sum so the delete notice does not under-report.
      Files: `apps/server/src/devices/removal.ts`, `apps/web/src/pages/DevicesPage.tsx`
      Verify: `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-device-removal.mts` prints `Semua lulus`.

- [ ] 7. Write the roster test script — the nine proofs in decision (f) and `FEAT-001.json`, fixtures prefixed `ujian-roster-`, full cleanup.
      Files: `scripts/test-terminal-roster.mts`
      Verify: `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-terminal-roster.mts` prints `Semua lulus` and exits 0.

- [ ] 8. Add the label group and every key from decision (e) to the registry, then rebuild `packages/shared` (mandatory — without it `dist/` is stale and the keys look non-existent). Add the matching `EN_LABELS_TERMINAL_ROSTER` export to the English file.
      Files: `packages/shared/src/labels.ts`, `scripts/translations/en.ts`
      Verify: `cd packages\shared; npx tsc --build` then `node node_modules/tsx/dist/cli.mjs scripts/missing-en.mts` reports missing=0 with no stale keys and no drifted placeholders.

- [ ] 9. Lift `MapDialog` (+ `MapTarget`) out of `IdentityMappingPage` into a shared component and import it back, with no markup or label change — the move `DraftReceipt` and `StaffPicker` already made, so the accept control cannot exist in two copies that disagree. Add the additive `prefill` prop to `StaffFormDialog`, applied only when `staffId === null`.
      Files: `apps/web/src/components/TerminalIdDialog.tsx` (new), `apps/web/src/pages/IdentityMappingPage.tsx`, `apps/web/src/components/StaffFormDialog.tsx`
      Verify: `cd apps\web; npx tsc --noEmit; npx vite build` succeeds.

- [ ] 10. Add the client calls and types (`terminalRosterApi`, row/reading/verdict interfaces) beside `identityApi`.
      Files: `apps/web/src/lib/api.ts`
      Verify: `cd apps\web; npx tsc --noEmit` succeeds.

- [ ] 11. Build the panel: terminal list → people view, `PanelSection` → `ChipBar` → `FilterRow` → `RecordTable framed` → `PanelFooter`, the disabled pull action carrying the verdict as its label, the verdict as the table's `empty` node, `formatDateTime` for the reading stamp, `Badge className="uppercase"`, the pull dialog with one `PanelNote` and `pb-2` on the last block, and polling while a reading is pending.
      Files: `apps/web/src/components/TerminalRosterPanel.tsx` (new)
      Verify: `cd apps\web; npx tsc --noEmit; npx vite build` succeeds.

- [ ] 12. Wire the tab into the Staff Directory: `PanelTabs` inside the existing `PanelCard`, the current body unchanged under the first tab, the second tab rendered only when `can('staff.mapping', 'view')`.
      Files: `apps/web/src/pages/StaffDirectoryPage.tsx`
      Verify: `cd apps\web; npx tsc --noEmit; npx vite build` succeeds, and the orphan-label one-liner reports `YATIM=0`.

- [ ] 13. Fix the reboot notice: add `device.editor.reboot.queued` (ms + en), rebuild `packages/shared`, widen the reply type in `reboot()` and branch on `result.pending`. Do not touch the server.
      Files: `packages/shared/src/labels.ts`, `scripts/translations/en.ts`, `apps/web/src/pages/DeviceEditorPage.tsx`
      Verify: `cd packages\shared; npx tsc --build`; `cd apps\web; npx tsc --noEmit; npx vite build`; `git diff --stat -- apps/server/src/devices/terminal.ts` is empty.

- [ ] 14. Write the reboot test script: `DeviceAgent` + agent-assigned ISAPI device + a seeded `identity` snapshot so the reachability probe passes; assert 200, `"pending":true` in the raw body, a `pending` `device_commands` row of kind `reboot`, the device marked offline, and 403 without the `terminal` action.
      Files: `scripts/test-device-reboot-pending.mts`
      Verify: `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-device-reboot-pending.mts` prints `Semua lulus` and exits 0.

- [ ] 15. Full suite, then stage by name and commit — the feature and the reboot fix as separate commits. Do not push. Leave `.agents/` alone.
      Files: none
      Verify: all of `cd packages\shared; npx tsc --build`; `cd apps\server; npx tsc --noEmit`; `cd apps\web; npx tsc --noEmit; npx vite build`; `scripts/missing-en.mts` (missing=0); the orphan one-liner (`YATIM=0`); `scripts/test-terminal-roster.mts`; `scripts/test-device-reboot-pending.mts`; `scripts/test-device-removal.mts`; `scripts/test-device-capabilities.mts`. Leave `Start-Sleep -Seconds 8` between scripts (300 req/min global rate limit in `app.ts`). Finally `git diff --stat -- apps/agent packages/shared/src/schemas/agent.ts` must be empty.

---

## Digest

| File | Block to change | Covered by | Verified today |
|---|---|---|---|
| `apps/server/prisma/schema.prisma` | after `model UnmappedDeviceUser` (736–767, `@@map("unmapped_device_users")` then the `// Raw device log` banner); `model Device` relation block ~516–525 (`unmapped UnmappedDeviceUser[]`, `commands DeviceCommand[]`) | `test-terminal-roster.mts` (new) | read; 2488 lines; models at Device:436, DeviceCommand:545, DeviceSyncState:594, DeviceSnapshot:649, DeviceEnrolment:693 (`confirmedBy Int?` at 708, no relation), UnmappedDeviceUser:736 |
| `apps/server/prisma/migrations/004-device-roster-readings.sql` | new file | step 2 grep; step 3 `SHOW TABLES` | `002-device-snapshots.sql` read in full — the guarded-FK/index template, and the recorded reason `CREATE TABLE IF NOT EXISTS` alone is not enough |
| `apps/server/src/identity/roster.ts` | new file: `rosterReadable`, `storeRosterReading`, `runRosterPull` | `test-terminal-roster.mts` proofs 1,2,5,6 | sources read: `registry.ts` `capabilitiesFor`/`build()`; `capabilities.ts` `declares`/`supports`/`unavailableReason`; `sync/worker.ts` `syncDevice` single-flight + `STALE_SYNC_FLAG_MS` |
| `apps/server/src/identity/routes.ts` | append four routes after `GET /api/staff/:id/identities` (ends ~line 330, before `idParam`) | `test-terminal-roster.mts` proofs 1,3,4,7,8 | read in full (380 lines); `importDeviceUsers` is already wired at line 20–26; registered at `app.ts:219` |
| `apps/server/src/devices/removal.ts` | docblock markdown table (~lines 30–48); `RemovalSweep` (~line 62); `removeDevice` transaction (~lines 196–210) | `test-device-removal.mts` (existing, extended) | read in full; four blockers, four swept, `removeDevice` deletes commands/snapshots/unmapped/syncState by name |
| `apps/web/src/pages/DevicesPage.tsx` | `swept` type + sum at 1000–1012 | `test-device-removal.mts` asserts the server side; web side is `tsc`+`vite build` | read 480–570 and 985–1030; `importUsers` at 520–543 (left alone) |
| `packages/shared/src/labels.ts` | `LABEL_GROUPS` (top, `roster:`/`mapping:` entries); new block after `mapping.*` (1577–~1700); `device.editor.reboot.*` 5605–5633 | `missing-en.mts`; orphan one-liner | read: group map, `staff.view.tab.*` 1065–1073, `mapping.*` 1577–1651, reboot block 5609–5633 (`reboot.sent` at 5623) |
| `scripts/translations/en.ts` | new `EN_LABELS_TERMINAL_ROSTER` after `EN_LABELS_ENROLMENT` (1231); `EN_LABELS_DEVICE_DIAG` (5858) for the reboot key | `missing-en.mts` | export list read (37 exports); `missing-en.mts` read — fails on missing, stale and drifted placeholders |
| `apps/web/src/components/TerminalIdDialog.tsx` | new file — `MapDialog` + `MapTarget` moved verbatim | `tsc` + `vite build`; IdentityMappingPage renders unchanged | `MapDialog` read in full (`IdentityMappingPage.tsx` ~755–900), including the clash check and `submitTitle` |
| `apps/web/src/pages/IdentityMappingPage.tsx` | delete `MapDialog`/`MapTarget` (~55–66 and ~755–900), import from the new component | `tsc` + `vite build` | read in full (1058 lines): three panels, `ImportPanel`/`ImportDialog`, `ConfirmDialog`, `DismissDialog` |
| `apps/web/src/components/StaffFormDialog.tsx` | props block (lines 1–30 of the component) + initial `useState` | `tsc` + `vite build` | props read: `staffId`, `lookups`, `reactivate`; `app.status.pendingTerminal` already rendered at 577 |
| `apps/web/src/lib/api.ts` | after `identityApi` (524–546) | `tsc` + `vite build` | read 505–560: `MappingDevice`, `identityApi` incl. `map`/`importUsers` |
| `apps/web/src/components/TerminalRosterPanel.tsx` | new file | `tsc` + `vite build` | pattern sources read: `RecordPanel.tsx` (inlined in steering), `LeaveRequestsPage` (inlined in steering), `ImportPanel` in `IdentityMappingPage` |
| `apps/web/src/pages/StaffDirectoryPage.tsx` | `PanelCard` body (105–140 onwards) | `tsc` + `vite build`; orphan one-liner | read 1–140 of 415; currently no `PanelTabs`; `can()` from `useAuth` already in scope |
| `apps/web/src/pages/DeviceEditorPage.tsx` | `reboot()` 3124–3141 — the `api.post<{ ok; connectionDropped }>` type and the `setNotice` line | `test-device-reboot-pending.mts` (server side) + `tsc`/`vite build` | read 3100–3180 and 240–360 (`LIVE_TABS`, `canDo`, `why`); reboot group render at 3265–3330 |
| `scripts/test-terminal-roster.mts` | new file | itself | models read in full: `test-device-removal.mts` (408 lines), `test-staff-sync-pending.mts` (382 lines), `test-device-capabilities.mts` (first 150 of 466) |
| `scripts/test-device-reboot-pending.mts` | new file | itself | `SnapshotKind` values confirmed (`identity`/`clock`/`attendance`/`door`/`push`/`diagnostics`); `AgentProxyDriver.fromSnapshot` and `identity.read` read; reboot route read at `terminal.ts` 553–625 |

**Build and test commands, as discovered.** Build: `cd packages\shared; npx tsc --build` then
`cd apps\server; npx tsc --noEmit` then `cd apps\web; npx tsc --noEmit; npx vite build`. Tests are
hand-written scripts, no runner: `node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/<n>.mts`.

**Passing today (confirmed by reading, not run — nothing was executed against the database):**
`test-device-removal.mts`, `test-device-capabilities.mts` and `test-staff-sync-pending.mts` are the
three in-process scripts this plan models on and extends; `test-device-removal.mts` is the one this
plan changes the inputs of, via `RemovalSweep`.

**Untouched by construction:** `apps/agent/**`, `AGENT_VERSION` (`0.3.2`,
`packages/shared/src/schemas/agent.ts`), `apps/server/src/devices/health.ts`,
`apps/server/src/staff/sync.ts`, and every driver's declared `operations` array.
