# Phone app API (API Aplikasi Telefon)

For the developer of the Flutter app (Android first, then Huawei and iOS). Everything here is served
by the same server as the web panel, over HTTPS, as JSON. This file describes the server as built on
branch `p6-api-telefon`; the code is the final word (`src/routes/mobile.ts`, `src/mobile/*`).

## 1. Before anything works

Everything is **off** until an administrator turns it on, in *Tetapan › Pengguna*:

0. The published app (`apps/mobile`, one build for every organisation) needs no client to be created.
   It sends `pintams-android` or `pintams-ios`, and the organisation gets its own row for it on the
   **Klien App** tab at the first sign-in, where it can be suspended or given a minimum version.
   On a server with several organisations, `GET /api/app/config` cannot tell whose app is asking
   before anybody has signed in, so call it with a bearer token. Step 1 is for a build of your own.
1. Tab **Klien App**: create a client for the build (name, platform `android` or `ios`, optional
   minimum version). Its **Client ID** is compiled into the app. The client secret shown there is
   *not* used by the phone app: anything built into an app can be read from its installation file.
2. Tab **Aplikasi Telefon › Tetapan**: switch on *Hidupkan aplikasi telefon*. Selfies and push have
   their own switches and stay off unless turned on.
3. For each person who may punch from the phone: tab **Staf**, edit the account, tick
   *Benarkan check-in melalui app*. Their work location (Staf › Jabatan) needs coordinates and a
   radius for the distance check to mean anything.
4. Push only: tab **Aplikasi Telefon › Push**, enter the provider credentials and switch the provider on.

Administrator accounts (and any account with two-factor sign-in) cannot use the app at all.

## 2. Conventions

- **Base URL**: the organisation's server, e.g. `https://hr.example.my`. HTTPS only.
- **Times**: ISO 8601. Send them **with an offset** (`2027-01-05T08:01:12+08:00` or `...Z`).
  Responses use UTC (`...Z`).
- **Errors**: every refusal is `{"error": "<Malay sentence for the user>", "code": "<stable code>"}`.
  Show `error` to the person; branch on `code`. A validation failure is `400` with `code`
  `validation` and the failing fields named in `error`. A rate-limit `429` may come without `code`;
  respect the `retry-after` header. During server maintenance every call answers `503`, `code`
  `maintenance`.
- **Do not send cookies.** The app authenticates with a bearer token only. If a request carries the
  web session cookie, the cookie wins and the bearer token is ignored.

## 3. Tokens

| Token | Prefix | Lifetime (default, setting) | Used for |
|---|---|---|---|
| Access | `hkm_` | 15 minutes (5–60) | `Authorization: Bearer hkm_...` on every call |
| Refresh | `hkr_` | 30 days (1–90) | Only `POST /api/app/token/refresh` and logout |

- The server keeps only a SHA-256 hash of each token. Store both in secure storage
  (`flutter_secure_storage`: Android Keystore, iOS Keychain). Never log them, never put them in a URL.
- The access token is accepted only on the staff self-service paths: `/api/saya/*`, `/api/profile`,
  `/api/profile/*`, `/api/auth/me` and `/api/app/*`. Every other path answers `401` to it.
- **Refresh rotates**: each refresh returns a new pair and ends the old pair. Using an old refresh
  token again is treated as theft: every token of that installation is ended (`401 refresh_reused`)
  and the person must sign in again. So:
  - Run **one refresh at a time** (a single-flight lock). Requests that got `401` wait for that one
    refresh, then retry once with the new access token.
  - Write the new pair to storage **before** using it.
  - If the refresh response is lost (network cut after sending), the old refresh token is spent. The
    next attempt with it answers `refresh_reused`; send the person to sign in. This is deliberate.
- Refresh proactively when the access token has under a minute left (`accessExpiresAt`), or
  reactively on any `401` from a normal call.
- A normal call with a token that is no longer valid gets a plain `401 unauthorized`. The reason
  comes from the refresh call: tokens end when the password is changed (anywhere, including from
  the app), the account is suspended, the phone binding is released, an administrator ends them, or
  the app is switched off (`403 mobile_disabled`, which does not end them).

### Installation id and phone binding

- On first launch generate a random UUID v4 and keep it in secure storage: that is the
  `installationId`. Never derive it from hardware ids, the phone number or anything personal.
- An account is bound to the first installation that signs in. Signing in from another installation
  answers `409 device_mismatch`; an administrator must release the binding (Staf tab, *Lepaskan ikatan
  peranti*), which also ends the old phone's tokens. Reinstalling the app makes a new installation id,
  so it needs the same release.
- Signing in again on the same installation is allowed and replaces that installation's tokens.

## 4. Endpoints for the app

### `GET /api/app/config?clientId=...` (no token)

Call at start-up and before sign-in.

```json
{
  "enabled": true,
  "organisationName": "Hospital Contoh",
  "logoUrl": "/api/branding/logo",
  "client": { "name": "Android 1.x", "platform": "android", "minVersion": "1.2.0" },
  "features": { "selfie": false, "push": false, "offlineQueue": true },
  "limits": { "offlineMaxAgeHours": 72, "minAccuracyM": 100, "selfieMaxBytes": 2097152 },
  "serverTime": "2027-01-05T00:01:12.345Z"
}
```

`client` is `null` when the Client ID is unknown or suspended. If `enabled` is false, show that the
organisation has not turned the app on, and do not offer sign-in. If the build's version is below
`client.minVersion`, ask the person to update.

### `POST /api/app/token` (no token) — sign in

```json
{
  "clientId": "app_and_1a2b3c4d5e6f7a8b",
  "email": "nurse@example.my",
  "password": "...",
  "installationId": "3f1c2a9e-1d7b-4c35-9a51-2b8f0c6e7d11",
  "deviceName": "Samsung A15",
  "platform": "android",
  "appVersion": "1.2.0"
}
```

`installationId`: 8–128 characters of `A-Z a-z 0-9 . _ : -`. `platform` must match the client's
(otherwise `403 client_inactive`).
`deviceName` is optional and shown to administrators only.

`200`:

```json
{
  "tokenType": "Bearer",
  "accessToken": "hkm_...",
  "accessExpiresAt": "2027-01-05T00:16:12.000Z",
  "refreshToken": "hkr_...",
  "refreshExpiresAt": "2027-02-04T00:01:12.000Z",
  "user": {
    "staffId": 123, "employeeNo": "S0123", "fullName": "...", "email": "...",
    "locale": null, "allowAppCheckIn": true
  }
}
```

Failures: `401 unauthorized` (wrong email or password, same message for both), `403 account_locked`
(too many failures; the counter and the lock are shared with the web sign-in), `403
account_suspended`, `403 account_pending`, `403 role_inactive`, `403 admin_not_allowed`, `403
mobile_disabled`, `403 client_inactive`, `426 app_outdated`, `409 device_mismatch`.

### `POST /api/app/token/refresh` (no token)

```json
{ "refreshToken": "hkr_...", "appVersion": "1.2.0" }
```

`200`: a new pair, same shape as sign-in without `user`. Failures: `401 refresh_invalid` (unknown,
expired or ended: sign in again), `401 refresh_reused` (see above), `401 password_changed`,
`401 device_reset`, `403 account_suspended`, `403 account_inactive`, `403 role_inactive`,
`403 admin_not_allowed`, `403 mobile_disabled`, `403 client_inactive`, `426 app_outdated`.

### `POST /api/app/logout`

With `Authorization: Bearer hkm_...`, or, if the access token has expired, body
`{"refreshToken": "hkr_..."}`. Always `200 {"ok": true, "revoked": n}`. Ends this installation's
tokens and forgets its push token. The binding stays. Delete both tokens from storage either way.

### `GET /api/auth/me` (bearer)

The same user object the web panel gets (`user`, `selfServiceOnly`, `display`). Use it to check a
stored token at start-up.

### `GET /api/saya/punch/hari-ini` (bearer)

The home screen: today in the organisation's time zone.

```json
{
  "today": "2027-01-05",
  "serverTime": "2027-01-05T00:01:12.345Z",
  "canPunch": true,
  "reasons": [],
  "location": { "name": "Hospital Contoh", "latitude": 2.2873, "longitude": 111.8305, "radiusM": 200 },
  "record": { "status": "present", "checkInAt": "...", "checkOutAt": null, "scheduledStart": "...",
              "scheduledEnd": "...", "lateMinutes": 0, "earlyLeaveMinutes": 0, "workedMinutes": 0 },
  "punches": [
    { "punchAt": "...", "source": "app", "direction": "in", "counted": true, "distanceM": 42,
      "clientPunchId": "...", "flags": [] }
  ],
  "limits": { "minAccuracyM": 100, "selfie": false }
}
```

`reasons` lists why `canPunch` is false: `mobile_disabled`, `checkin_not_allowed`,
`app_token_required`. `location` may be `null` or have null coordinates. `record` is `null` until the
day has been computed. `punches` includes terminal punches (`source` `terminal`) and manual ones.
The distance to `location` may be shown as a hint, but **the server decides**.

### `POST /api/saya/punch` (bearer) — record a punch

```json
{
  "clientPunchId": "b0f6c1f2-8a51-4f0e-9d0b-6a1d2c3e4f50",
  "deviceTime": "2027-01-05T08:01:12+08:00",
  "sentAt": "2027-01-05T08:01:13+08:00",
  "elapsedMs": 523411234,
  "sentElapsedMs": 523412001,
  "bootCount": 41,
  "sentBootCount": 41,
  "latitude": 2.28731,
  "longitude": 111.83049,
  "accuracyM": 12.5,
  "isMock": false,
  "direction": "in"
}
```

| Field | Meaning |
|---|---|
| `clientPunchId` | UUID made **when the punch is taken**, stored with it, and sent unchanged on every retry. 8–64 of `A-Z a-z 0-9 -`. |
| `deviceTime` | Phone clock when the punch was taken. |
| `sentAt` | Phone clock when this request is sent (set at each attempt). |
| `elapsedMs`, `sentElapsedMs` | Optional. Time since boot, including sleep, at capture and at sending. Android `SystemClock.elapsedRealtime()`; iOS `clock_gettime(CLOCK_MONOTONIC)` (counts sleep on iOS). The person cannot change it, so it is the most reliable age of a queued punch. |
| `bootCount`, `sentBootCount` | Optional integers that change on every restart. Android `Settings.Global.BOOT_COUNT`; iOS the boot time in whole seconds (`sysctl kern.boottime`). If they differ, the elapsed values are ignored. |
| `latitude`, `longitude` | Both or neither. Send `null` for both when there is no fix or no permission: the punch is still recorded, and flagged. |
| `accuracyM` | Horizontal accuracy in metres from the location API. |
| `isMock` | Android `Location.isMock()` (API 31+) or `isFromMockProvider()`; iOS 15+ `CLLocation.sourceInformation.isSimulatedBySoftware`. Default `false`. |
| `direction` | Optional `in` or `out` if the person chose one; otherwise omit. |

Unknown fields are refused (`400`).

`200`:

```json
{
  "clientPunchId": "b0f6c1f2-...",
  "duplicate": false,
  "punchId": 98765,
  "punchAt": "2027-01-05T00:01:12.345Z",
  "receivedAt": "2027-01-05T00:01:12.345Z",
  "timeBasis": "server",
  "counted": true,
  "distanceM": 42,
  "radiusM": 200,
  "accuracyM": 12,
  "location": { "name": "Hospital Contoh" },
  "flagged": false,
  "flags": [],
  "messages": [],
  "selfie": { "uploaded": false, "enabled": false }
}
```

- **A doubtful punch is never refused.** Outside the radius, a weak or missing fix, a work location
  without coordinates, a mock location, impossible travel, a doubtful time: the punch is stored,
  `flagged` is true, `flags` lists the kinds and `messages` gives Malay sentences to show ("Punch
  direkod, tetapi: ..."). A supervisor reviews it in *Kehadiran › Rekod Bermasalah*.
- `counted: false` means stored but not counted: a second tap within the repeat window of the
  previous punch (the same setting as the terminals, default 60 s), or a date inside a payroll period
  that is already approved, paid or closed.
- `timeBasis`: `server` (sent within 2 minutes of being taken, or a future time: the server's clock
  is used), `monotonic` (queued; age from the elapsed values), `device` (queued without usable
  elapsed values; age from the two phone clock readings).
- **Resending** the same `clientPunchId` returns the first answer with `duplicate: true` and records
  nothing. Treat it as success. Two people can use the same id without clashing.

Flag kinds: `outside_geofence`, `gps_low_accuracy`, `geofence_unset`, `app_time_suspect`, `fake_gps`.

Refusals (nothing is stored): `401 unauthorized` (refresh, then retry), `403 app_token_required`
(sent with a web session instead of the app token), `403 mobile_disabled`, `403 checkin_not_allowed`,
`409 device_mismatch`, `400 validation`, `429 rate_limited` (more than 30 punches and selfies per
account per minute).

#### Offline queue rules

1. Take the punch locally first (with its `clientPunchId`, `deviceTime`, `elapsedMs`, `bootCount`,
   position), then try to send it.
2. Send the queue **oldest first, one at a time**. Set `sentAt`, `sentElapsedMs`, `sentBootCount` at
   each attempt; never change the other fields.
3. On a network error or `5xx`, keep it and retry later with backoff. On `200` (duplicate or not),
   remove it. On `401`, refresh and retry. On `429`, wait for `retry-after`.
4. On `403 mobile_disabled`, `403 checkin_not_allowed` or `409 device_mismatch`, stop sending, keep
   the queue and show the message. On `400`, move the item aside and show it: it will never succeed.
5. A punch older than the *offline age* setting (default 72 hours) when it arrives is still recorded
   and flagged; do not drop it on the phone.

### `POST /api/saya/punch/{clientPunchId}/foto` (bearer) — optional selfie

Only when `config.features.selfie` is true, after the punch got its `200`. The body is the image
itself, `Content-Type: image/jpeg` or `image/png`, at most 2 MB. Scale it down on the phone first
(about 640 px, JPEG quality 70 is plenty).

`200 {"uploaded": true, "bytes": 48211}`. The server recognises the type from the bytes, removes all
metadata (EXIF with GPS position, phone model, times), stores it encrypted, and deletes it after the
retention setting (default 90 days). There is no face matching of any kind.

Failures: `403 selfie_disabled`, `404 punch_not_found` (send the punch first; another person's id is
also "not found"), `409 selfie_exists` (one per punch, never replaced), `410 selfie_too_late` (more
than the offline age after the punch arrived), `413 selfie_too_large`, `415 selfie_type`,
`422 selfie_unreadable`, plus the punch refusals above. A punch without a selfie is complete.

### `PUT /api/saya/peranti/push` (bearer) — register for push

Only when `config.features.push` is true. Send at every start and whenever the provider gives a new
token.

```json
{ "provider": "fcm", "token": "<token from the provider SDK>" }
```

| Phone | `provider` |
|---|---|
| Android with Google services | `fcm` (Firebase Cloud Messaging) |
| Huawei without Google services | `hms` (Huawei Push Kit) |
| iPhone | `apns` (the raw APNs device token, hex) |

`200 {"ok": true, "provider": "fcm"}`. Failures: `403 push_disabled`, `403 mobile_disabled`,
`409 device_mismatch`, `400 provider_platform` (APNs from Android or FCM/HMS from iOS),
`400 validation`.

`DELETE /api/saya/peranti/push` forgets this installation's token (for a person who turns
notifications off in the app). Logout does the same.

**What arrives**: a notification with title `Makluman HR` and a generic Malay sentence such as "Ada
kemas kini pada tuntutan anda. Buka aplikasi untuk butiran.", and data `{"trigger": "claim.approved"}`
(on Huawei, `data` is that JSON as a string). It never carries names, amounts, salary or reasons.
On tap, open the app and fetch the details over the API. Triggers wired so far:
`justification.decided`, `claim.approved`, `claim.rejected`, `expense.approved`, `expense.rejected`;
leave and overtime decisions are to follow.

### `GET /api/saya/jadual?dari=&hingga=` (bearer)

The caller's own duty roster, one row per date, at most 62 days (default: today and 13 more).

```json
{
  "today": "2027-01-05", "from": "2027-01-05", "to": "2027-01-05",
  "rows": [
    { "workDate": "2027-01-05", "rostered": true, "entryType": "work", "leaveHalf": null,
      "holidayName": null, "shift": { "code": "MALAM", "name": "Malam", "colour": "#1e3a8a" },
      "patternName": null,
      "blocks": [{ "start": "21:00", "end": "07:00", "endsNextDay": true, "breakMinutes": 60 }] }
  ]
}
```

`entryType` is `work`, `rest`, `leave` or `none`. `rostered` is `false` when nobody has written a
roster for that date and the person's ordinary work pattern is shown instead. The times are wall-clock
times where the organisation is; do not convert them.

### Existing self-service endpoints

The bearer token also works on the endpoints the web *Saya* pages already use, with the same
requests and responses, for example: `GET /api/saya/kehadiran`, `GET /api/saya/kehadiran/ringkasan`,
`GET /api/saya/cuti/baki`, `POST /api/saya/cuti`, `GET /api/saya/permohonan`,
`POST /api/saya/justifikasi`, `POST /api/saya/lebih-masa`, `POST /api/saya/tuntutan`,
`GET /api/saya/slip-gaji`, `GET /api/saya/slip-gaji/{id}`, `GET /api/saya/latihan`,
`GET/POST /api/saya/bilik`, `GET/POST /api/saya/aduan`, `GET/PUT /api/profile`,
`POST /api/profile/password`. Changing the password from the app ends the app's own tokens too, so
sign in again with the new password afterwards. File uploads on those endpoints are
`multipart/form-data` as on the web.

## 5. Settings (Tetapan › Pengguna › Aplikasi Telefon)

| Setting | Default | Range | Meaning |
|---|---|---|---|
| Hidupkan aplikasi telefon | off | | Master switch. Off: sign-in refused, tokens refused at once (not ended). |
| Token akses (minit) | 15 | 5–60 | Access token lifetime. |
| Token segar semula (hari) | 30 | 1–90 | Refresh token lifetime: how long a phone stays signed in unused. |
| Had ketepatan GPS (m) | 100 | 10–1000 | A fix less accurate than this is flagged `gps_low_accuracy`. |
| Umur punch luar talian (jam) | 72 | 1–720 | Older on arrival is flagged `app_time_suspect`; also the selfie deadline. |
| Toleransi masa hadapan (saat) | 120 | 30–3600 | How far in the future a punch time may be before it is flagged and replaced by the server time. |
| Amaran jam telefon (saat) | 300 | 60–86400 | Phone clock off by more than this is flagged. |
| Kelajuan munasabah (km/j) | 200 | 50–1000 | Faster travel between two punches (after allowing for both accuracies) is flagged `fake_gps`. |
| Swafoto bersama punch | off | | Allows the optional selfie. |
| Simpan swafoto (hari) | 90 | 7–365 | Selfies older than this are deleted, even with selfies switched off. |
| Notifikasi push | off | | Allows push; a provider must also be on. |

The geofence radius is per work location (default 200 m), not here.

## 6. Rate limits

| Call | Limit |
|---|---|
| `GET /api/app/config` | 30 per minute per address |
| `POST /api/app/token` | 20 per minute per address, plus the account lock after repeated failures |
| `POST /api/app/token/refresh` | 60 per minute per address |
| `POST /api/app/logout` | 30 per minute per address |
| `POST /api/saya/punch` | 600 per minute per address; 30 per minute per account (punches and selfies together) |
| `POST /api/saya/punch/{id}/foto` | 120 per minute per address |
| `PUT /api/saya/peranti/push` | 120 per minute per address |
| everything else | the server-wide limit, 300 per minute per address |

"Per address" is the address the server sees. Phones on the hospital Wi-Fi may all share one, so the
app must not poll: refresh screens on user action or on resume, not on a timer.

## 7. Error codes

| HTTP | `code` | When | App should |
|---|---|---|---|
| 400 | `validation` | A field is missing or malformed | Fix the request; do not retry as is |
| 400 | `provider_platform` | Push provider does not match the platform | Use the provider for the platform |
| 401 | `unauthorized` | No or invalid token; wrong email or password at sign-in | Refresh once; if that fails, sign in |
| 401 | `refresh_invalid` | Refresh token unknown, expired or ended | Sign in |
| 401 | `refresh_reused` | An old refresh token was used again | Sign in |
| 401 | `password_changed` | The password changed since sign-in | Sign in |
| 401 | `device_reset` | The phone binding was released | Sign in |
| 403 | `mobile_disabled` | The organisation has the app off | Show the message; try later |
| 403 | `client_inactive` | The Client ID is unknown, suspended or for another platform | Show the message |
| 403 | `account_locked` | Too many failed sign-ins | Wait the time in the message |
| 403 | `account_suspended`, `account_inactive`, `account_pending`, `role_inactive` | Account cannot sign in | Show the message |
| 403 | `admin_not_allowed` | Administrator account | Show the message |
| 403 | `app_token_required` | Punch-side call without the app token | Use the bearer token |
| 403 | `checkin_not_allowed` | Account not allowed to punch from the app | Show the message; keep the queue |
| 403 | `selfie_disabled`, `push_disabled` | Feature off | Hide the feature |
| 404 | `punch_not_found` | Selfie for a punch the server does not have | Send the punch first |
| 409 | `device_mismatch` | Account bound to another phone | Show the message; ask the administrator |
| 409 | `selfie_exists` | Selfie already received | Treat as done |
| 410 | `selfie_too_late` | Selfie long after the punch | Drop the selfie |
| 413 | `selfie_too_large` | Over 2 MB | Scale down |
| 415 | `selfie_type` | Not JPEG or PNG | Send JPEG |
| 422 | `selfie_unreadable` | Image cannot be read | Retake |
| 426 | `app_outdated` | Below the client's minimum version | Ask to update |
| 429 | `rate_limited` or none | Too many calls | Wait (`retry-after`) |
| 503 | `maintenance` | Server in maintenance | Try later |

## 8. Not provided, on purpose

- No face recognition, face matching or biometric template, on the server or expected from the app.
- No geofence decision on the phone: the server checks distance and accuracy itself.
- No test-send button for push: nothing is sent to a real phone until an organisation switches push
  and a provider on with its own credentials.
