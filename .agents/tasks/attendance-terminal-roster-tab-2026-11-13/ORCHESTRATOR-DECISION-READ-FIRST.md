# Orchestrator decision — read this before touching verdict.json

The user has chosen, and this file overrides any reading of the two options the
reviewer offered in `verdict.json`.

## Finding 1 (medium) — implement option (b), NOT option (a)

The reviewer offered two fixes. **Option (a) — adding a note or a prefill-specific
hint — is REJECTED.** Do not implement it as the fix. A warning that the field must
stay as the terminal holds it relies on an operator reading a hint that contradicts
a field which is focused and editable, on a feature whose entire premise is that the
terminal identifier and the staff number are different values.

**Implement option (b): carry the terminal identifier through to the enrolment
independently of `staff.employeeNo`.** This requires `POST /api/staff` to accept a
per-device identifier.

The reason this is the right end to fix, and it is not a matter of taste: the data
model already separates these two values. `device_enrolments.deviceEmployeeNo` and
`staff.employeeNo` are distinct columns precisely because they are distinct things.
The **accept** path already posts `deviceEmployeeNo` explicitly and has none of this
defect. Option (b) makes "Buat staf baharu" behave the way "terima" already does,
rather than adding prose to paper over the difference.

What must be true when you are done:

- Creating a staff record from a roster reading enrols the person on the unit under
  **the identifier the terminal holds**, whatever the operator types into `No. Staf`.
- Correcting `No. Staf` to the real staff number must NOT create a second device user,
  must NOT leave the clicked roster row unmatched, and must NOT report success while
  either of those happened.
- `assertIdentifierFree` must stop firing backwards. Right now it refuses when the
  prefilled identifier is already in `unmapped_device_users` — true once that person
  has scanned — so keeping the correct value can be refused while changing it to the
  wrong one succeeds silently. Whatever guard replaces it must refuse the harmful case
  and allow the correct one.
- `POST /api/staff` is reached by the mobile client and the public API as well as this
  screen. The new field must be OPTIONAL and absent must mean exactly what it means
  today, so no existing caller changes behaviour. Prove that, do not assume it.

## Finding 2 (low) — do it, it is one line

Add `GET /api/identity/roster/devices` to the fixed endpoint list that the
credential-leak pass in `scripts/verify-screens.mts` sweeps. There is no leak today
(`passwordEncrypted` is destructured off before the reply, and it is the only secret
column on `Device`), so this is coverage, not a vulnerability — but the check exists
to catch the next one and it does not currently cover the newest surface.

## Also required

`verify-screens` was not run for any of the five commits in this range. It needs a
live server, so it may not be runnable from the step session. If it is not, say so
explicitly in the report rather than reporting it as passed or omitting it.

## Unchanged constraints

Everything the original brief forbade still stands: `apps/agent` untouched,
`AGENT_VERSION` stays `0.3.2`, no change to `apps/server/src/devices/health.ts`,
`apps/server/src/staff/sync.ts`'s outcome shape, `apps/server/src/devices/terminal.ts`,
or any driver's declared `operations`. Stage files individually by name; never
`git add .`. Do not push. Leave `.agents/` untracked.
