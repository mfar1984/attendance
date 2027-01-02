# Pin TAMs, the staff phone app

Flutter, Android first. It talks only to this repository's server, through the API described in
`apps/server/API-APLIKASI-TELEFON.md`.

```sh
flutter pub get
flutter analyze && flutter test
flutter build apk --release --dart-define=PINTAMS_SERVER=https://hr.example.my
```

- **One build for every organisation.** Nobody types a server or a company: the email decides.
- **Three languages.** `tr('Melayu', 'English')` where the words are used, Chinese in
  `lib/core/zh.dart`. A test fails when a sentence has no Chinese.
- **Punches are never lost.** `lib/core/punches.dart` writes a punch down before sending it, and
  sends what is waiting oldest first, with the same id, until the server has answered for it.
- **What the phone keeps**, encrypted by the phone: the tokens, punches not yet sent, the language,
  the fingerprint choice. No attendance, pay or profile data.
- **Location** is read once while a punch is being made, never in the background. The circle on the
  punch screen is drawn on the phone; no map company is asked.
- **Every screen is tested** on a small phone with large text in all three languages
  (`test/screens_test.dart`), from replies recorded in `test/data/replies.json`.

The web platform is there for checking screens in a browser only
(`--dart-define=PINTAMS_SERVER=same-origin`, served from the same address as the API).

## Signing

The published app needs one key, kept for as long as the app exists: a phone refuses an update signed
with another. Put `key.properties` (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) in
`android/`; git ignores it. Without it the build is signed with a debug key, for testing only.
