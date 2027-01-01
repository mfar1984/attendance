# Review — conditional device delete (round 2)

Verdict: **APPROVED**. The two blockers from round 1 are fixed, and the fixes are correct against
the source they name. No new blockers.

Reviewed: `git status --porcelain` + `git diff`, the two untracked source files
(`apps/server/src/devices/removal.ts`, `scripts/test-device-removal.mts`), and the recorded
verification at `.agents/tasks/device-delete/verification.md`.

---

## Round-1 blockers: both resolved

### 1. `device.remove.blocked.active` named a tab that does not exist — fixed

`packages/shared/src/labels.ts:4502` now reads `… dalam tab Sambungan editornya.`, and
`scripts/translations/en.ts` reads `… under the Connection tab of its editor.`

Verified the named tab is the one holding the control:

- `ConnectionTab` spans `DeviceEditorPage.tsx:620` to `:1185` (where `IdentityTab` begins), and the
  Active switch renders at `:1146-1153` (`device.editor.field.active` + `Switch`). So the switch is
  under Connection.
- The `'connection'` tab is unconditional in the strip (`DeviceEditorPage.tsx:207-230`), not
  capability-gated, so it is present on every device including one no driver can reach.
- Both wordings match the tab's own labels: `device.editor.tab.connection` is `'Sambungan'`
  (`labels.ts:4778`) and `'Connection'` (`en.ts:5408`).

### 2. `device.remove.blocked.enrolments` prescribed a remediation no screen offers — fixed

Now states the fact and stops: `… Rekodnya tidak boleh dibuang selagi pemetaan itu ada.` /
`… Its record cannot be removed while they are there.` The direction to Pemetaan ID Terminal is
gone, which is the minimum the finding asked for, and the same shape the `rawEvents` and `punches`
blockers already used.

The block-vs-sweep decision for `device_enrolments` stands as `blocks`. That was delegated to the
coder by the task and the round-1 report named the wording as the blocker, not the decision. The
accepted consequence — a duplicate row that auto-paired staff during a user-list import is
permanently undeletable — is now written in both `removal.ts` and the verification report, which is
what makes it a recorded trade-off rather than a surprise.

Both label comments that asserted the disproved reasoning were corrected alongside the strings
(`labels.ts` block comment; the `device_enrolments` row of the policy table in `removal.ts`), so no
comment now contradicts the string beside it.

---

## Fresh checks this pass

**Every table carrying `deviceId` is accounted for.** Grepping `schema.prisma` for `deviceId`
returns exactly eight models — `DeviceCommand:547`, `DeviceSyncState:595`, `DeviceSnapshot:650`,
`DeviceEnrolment:695`, `UnmappedDeviceUser:738`, `RawEvent:772`, `Punch:861`,
`AttendanceException:969` — and all eight are named in `removal.ts`: four block, four are deleted by
name in one `$transaction`. `UserAccount.boundDeviceId` (`:239`) is a `VarChar(128)` app-install
identifier, not a terminal reference. Nothing is left to the cascade.

**The list fallback is unreachable, not a disagreement.** `removal.get(row.id) ?? { removable:
false, blockers: [] }` (`devices/routes.ts:271`) would read as enabled on the web, which keys off
`blockers[0]`. `removalForAll` sets an entry for every candidate id it is given, and it is given
`devices.map(...)`, so the fallback cannot fire.

**`releaseClient` after the delete matches existing practice.** Unguarded `await releaseClient(id)`
is what the edit path (`routes.ts:442`) and the reboot path (`terminal.ts:604`) already do, and it
returns early when no driver is cached (`registry.ts:221-226`).

**No activity-log omission.** `recordActivity` is not used anywhere under `apps/server/src/devices`,
so the pino `warn` line is the module's own convention rather than a skipped step.

**UI matches the named reference.** The greyed `Trash2` + blocker-as-`label` shape is the same as
`LeaveTypesPanel` (`LeaveRequestsPage.tsx:1458-1470`), which uses `disabled` plus a `label` naming
the count. The device version adds the `RemoveDialog` + `DialogFooter` confirmation the task
required; no `window.confirm` appears in the diff. `t()` is used for the tooltip because `title`
and `aria-label` need strings, per the translation steering.

**Key arithmetic settled.** Measured against HEAD: `HEAD=4449 NOW=4460`, added exactly the 11 new
`device.*` keys, dropped none. The coder's correction is right; the round-1 closing note ("11 added
and 1 dropped") was wrong.

**Shared `dist/` is current.** `packages/shared/dist/labels.js:3678-3679` carries both reworded
strings, so downstream imports resolve the round-2 wording rather than a stale build.

---

## Recorded verification, judged against what the task required

| Required gate | Recorded | Accepted |
|---|---|---|
| `packages\shared` build | exit 0, re-run after round-2 edits | yes, plus `dist/` content spot-checked |
| `apps\server` `tsc --noEmit` | exit 0 | yes |
| `apps\web` `tsc --noEmit` + `vite build` | exit 0, built in 2.73s | yes |
| `scripts/missing-en.mts` | `missing=0 stale=0 placeholderDrift=0` | yes |
| orphan one-liner | `KUNCI=4460 YATIM=0` | yes, consistent with the measured +11 |
| route exercised in-process | `scripts/test-device-removal.mts`, 39 checks, exit 0, real DB | yes |

The exercise proves the thing compiling cannot: the refusal path leaves the evidence in place. It
asserts the raw event count is still 1, the punch still names its device, the exception still
carries its `deviceId`, and the enrolment survives, each after a 409 — so a route that refused
*after* cascading would fail it. The success path asserts the device row, its `device_sync_state`,
commands, snapshots and unmapped identifiers are all gone, a repeat delete is 404, and the row is
absent from the list. Neither round-2 reworded label is asserted on by text, so the re-run claim is
coherent: the script's text assertions are on server prose (`Nyahaktifkannya dahulu`) and a count
(`1 log scan mentah`), both unchanged, with blocker assertions comparing registry keys.

Cleanup is in a `finally` that reports its own failures, and the post-run database counts are
recorded as zero for every prefixed fixture.

---

## Accepted deviations, carried over

- **`delete` rather than a literal `remove` action.** `STANDARD_ACTIONS` (`permissions.ts:27-35`)
  is a fixed seven-action list rendered as matrix columns on ~45 screens; `delete` is the registry's
  existing word and `action.delete` already reads *Buang*. The substance of decision 6 — deletion
  is its own grant and `edit` does not imply it — is implemented and proven by the 403 assertion.
  Accepted in round 1; no new evidence to reopen.
- **Nobody can delete until the action is granted, Super Admin included.** Reported plainly in the
  verification (§5) with the two ways to grant it, which is what the task asked for.
- **No commit.** This step reviews the working tree by instruction; committing is a later step.

No schema change and no `AGENT_VERSION` change: `git status --porcelain` lists only
`auth/permissions.ts`, `devices/routes.ts`, `DevicesPage.tsx`, `labels.ts`, `en.ts` as modified,
plus the two untracked new files.
