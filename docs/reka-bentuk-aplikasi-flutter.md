# Reka Bentuk Aplikasi Telefon (Flutter): Kehadiran, HR dan Gaji

| Perkara | Nilai |
|---|---|
| Tarikh | 1 Januari 2027 |
| Status | **Reka bentuk sahaja.** Tiada kod Flutter dan tiada kod pelayan ditulis. API telefon kekal **MATI**. |
| Kod yang dibaca | cawangan `pembetulan-raptai-5jan` (e395851), hanya dibaca: `apps/server/src/routes/mobile.ts`, `apps/server/src/mobile/*`, migrasi `019-api-telefon.sql`, `schema.prisma` (`AppToken`, `AppPunch`, `PushDevice`, `PushProvider`, `AppClient`, `UserAccount`), ujian `scripts/test-mobile-*.mts`, `apps/server/API-APLIKASI-TELEFON.md`, laluan `/api/saya/*`, `/api/profile*`, `/api/auth/*`, `/api/translations/*`, skrin web `apps/web/src/pages/self/`, `packages/shared/src/labels.ts`, `apps/server/src/http.ts` |
| Turutan platform | Android (dengan Google) dahulu, kemudian Huawei tanpa perkhidmatan Google, kemudian iPhone |
| Tanda dalam dokumen | **ADA** = sudah wujud dalam kod hari ini. **CADANGAN** = belum wujud, perlu dibina. |

---

## English summary

This is a design for one Flutter app (stable channel) for staff and supervisors of the hospital
attendance/HR/payroll system. Android with Google services comes first, then Huawei phones
without Google services (same code, a separate "hms" build), then iPhone. The server already has
a complete, switched-off phone API: app sign-in with short access tokens and rotating refresh
tokens, one-phone binding, GPS punches checked by the server (doubtful punches are stored and
flagged, never refused; every offline punch is flagged `app_time_suspect`), an optional selfie,
and push via FCM, APNs and Huawei Push Kit. Staff self-service (attendance, leave, overtime,
claims with receipts, payslips, announcements, profile) already works with the app token.

Gaps the app needs before version 1: a 2FA step at app sign-in (today any account with 2FA is
refused), a narrow approver token so supervisors can approve from the phone, a roster endpoint,
a notifications inbox, an app dictionary plus `messageKey` on every phone error (today the app
can only fetch the login labels), per-account rate limiting (a whole hospital may share one IP),
and stripping photo metadata from receipt uploads. One existing server gap was found: the
justification decision route does not refuse a supervisor deciding their own justification.

Estimate: about 84 to 120 working days in total for one Flutter developer plus part-time server
work, with assumptions in section 7. Store fees are quoted only from official pages read on
1 January 2027 (Google Play: US$25 one-time; Apple: 99 USD per year). The Huawei page did not
load, so its fee must be checked. Legal points on location and photos must be confirmed by the
owner or a legal adviser; none are stated as law here.

---

## Ringkasan untuk pemilik (satu muka)

1. **Pelayan sudah hampir sedia.** API telefon wujud dan diuji, tetapi MATI. Ia boleh dihidupkan
   untuk beberapa staf perintis sahaja, dan dimatikan semula serta-merta dengan satu suis.
2. **Versi 1 untuk staf:** log masuk, punch masuk/keluar dengan GPS, syif hari ini, kehadiran,
   cuti, lebih masa, tuntutan dengan foto resit, slip gaji, pengumuman, notifikasi.
   **Untuk penyelia:** kelulusan.
3. **Yang perlu dibina di pelayan dahulu** (anggaran 13 hingga 19 hari): langkah 2FA dalam aplikasi,
   token khas penyelia untuk kelulusan, jadual bertugas staf, peti notifikasi, terjemahan untuk
   aplikasi, had kadar ikut akaun, dan buang metadata (termasuk lokasi GPS) dari foto resit.
4. **Jumlah anggaran:** 84 hingga 120 hari bekerja (bahagian 7).
5. **Yang anda perlu sediakan:** akaun pembangun Google, Huawei dan Apple; Mac atau perkhidmatan
   binaan awan untuk iPhone; nama, ikon dan warna aplikasi; URL dasar privasi; telefon ujian
   (termasuk satu Huawei tanpa Google); kunci push; dasar lokasi; alamat HTTPS awam pelayan; dan
   siapa yang menyokong pengguna (bahagian 8).
6. **Keputusan privasi** (lokasi, swafoto, laporan ranap ke pihak ketiga) perlu dibuat oleh anda
   mengikut dasar PDPA organisasi, dan disahkan oleh penasihat undang-undang (bahagian 6).

---

## 1. Skop versi 1

### 1.1 Prinsip yang tidak berubah

Diambil dari kod pelayan dan `docs/rancangan-setara-infotech.md` bahagian 6.1:

- **Pelayan yang memutuskan, telefon hanya mengumpul.** Jarak ke lokasi kerja, ketepatan GPS,
  masa, pendua dan kebenaran disemak di pelayan (`mobile/punch.ts`).
- **Punch yang meragukan tidak ditolak.** Ia disimpan, ditanda, dan masuk *Kehadiran › Rekod
  Bermasalah* untuk penyelia. Yang ditolak hanya permintaan tidak sah (token salah, aplikasi MATI,
  staf tidak dibenarkan punch, telefon lain).
- **Lokasi diambil hanya semasa punch, semasa aplikasi dibuka.** Tiada penjejakan latar belakang.
- **Tiada padanan muka, tiada templat biometrik**, di pelayan atau di telefon. Cap jari atau muka
  untuk *membuka aplikasi* dibuat oleh sistem telefon sendiri; aplikasi hanya menerima "ya/tidak".

### 1.2 Staf

| Ciri | Skrin | API |
|---|---|---|
| Sambung ke organisasi | imbas kod QR (alamat pelayan + Client ID), papar nama dan logo | `GET /api/app/config` **ADA**; kod QR di skrin pentadbir **CADANGAN** (G9) |
| Log masuk | emel, kata laluan, langkah kod 2FA jika akaun ada 2FA; mesej jelas jika telefon lain | `POST /api/app/token` **ADA**; langkah 2FA **CADANGAN** (G1) |
| Kunci aplikasi | cap jari / muka / PIN telefon selepas aplikasi tidak digunakan | tiada API (di telefon sahaja) |
| Utama | syif hari ini, status masuk/keluar, butang Punch, jarak ke lokasi sebagai petunjuk, kiraan "belum dihantar" | `GET /api/saya/punch/hari-ini` **ADA**; nama syif hari ini dan jadual **CADANGAN** (G3); ringkasan satu panggilan **CADANGAN** (G6) |
| Punch | GPS, hantar, keputusan pelayan (dikira / ditanda / sebab) | `POST /api/saya/punch` **ADA** |
| Swafoto (pilihan, MATI) | kamera hadapan selepas punch, jika organisasi menghidupkannya | `POST /api/saya/punch/{id}/foto` **ADA** |
| Belum dihantar | baris gilir punch luar talian dan statusnya | peraturan **ADA** (bahagian 4.11) |
| Jadual bertugas | syif minggu ini dan minggu depan | `GET /api/saya/jadual` **CADANGAN** (G3) |
| Kehadiran Saya | senarai hari, ringkasan, hantar justifikasi lewat/tidak hadir | `GET /api/saya/kehadiran`, `/ringkasan`, `GET/POST /api/saya/justifikasi` **ADA** |
| Cuti | baki, sebut harga hari, mohon, batal, lampir dokumen | `/api/saya/cuti/*` **ADA** |
| Lebih masa | anggaran, mohon, batal | `/api/saya/lebih-masa/*` **ADA** |
| Tuntutan dan perbelanjaan | borang berbilang baris, foto resit dari kamera, batal | `/api/saya/tuntutan/*`, `/api/saya/perbelanjaan/*` **ADA**; buang metadata foto di pelayan **CADANGAN** (G7) |
| Permohonan Saya | semua permohonan dan statusnya | `GET /api/saya/permohonan` **ADA** |
| Slip gaji | senarai dan butiran (tempoh dibayar atau ditutup sahaja) | `GET /api/saya/slip-gaji`, `/{id}` **ADA** |
| Pengumuman | senarai, baca, sahkan sudah dibaca, lampiran PDF | `/api/saya/pengumuman/*` **ADA** |
| Notifikasi | push, dan peti notifikasi dalam aplikasi | push `PUT /api/saya/peranti/push` **ADA**; peti **CADANGAN** (G4) |
| Profil | butiran sendiri, foto, bahasa, tukar kata laluan, log keluar | `/api/profile*`, `POST /api/app/logout` **ADA** |

### 1.3 Penyelia (kelulusan)

| Ciri | API |
|---|---|
| Kiraan menunggu bagi cuti, lebih masa, tuntutan, perbelanjaan, justifikasi | logik **ADA** (`GET /api/approvals/pending`) tetapi **tidak boleh dicapai dengan token aplikasi** |
| Senarai "menunggu saya", butiran, lampiran, lulus / tolak dengan sebab | laluan keputusan **ADA** di web; akses dari aplikasi **CADANGAN** (G2) |
| Push "ada permohonan menunggu anda" | **CADANGAN** (G12) |

Halangan hari ini: akaun penyelia dalam sistem ini ialah akaun jenis `admin` dengan 2FA (lihat
`scripts/demo/penjana.mts`), dan pelayan menolak akaun sebegitu di aplikasi
(`403 admin_not_allowed`, `mobile/tokens.ts`). Kelulusan dari telefon memerlukan G1 dan G2, dan
keputusan anda (bahagian 8, soalan K3).

### 1.4 Ditangguhkan (bukan versi 1)

| Perkara | Sebab |
|---|---|
| Mod kiosk (tablet di wad) | aliran log masuk peranti berasingan |
| Padanan muka | data biometrik; perlu penilaian undang-undang |
| Semakan integriti peranti (Play Integrity, App Attest, Huawei) | fasa 2, selepas data perintis (bahagian 5.4) |
| PDF slip gaji | versi 1 papar slip dari JSON; PDF kemudian (G11) |
| Aduan, tempahan bilik, latihan, penilaian KPI, rekod staf, cukai, kalendar cuti | laluan **ADA**, skrin aplikasi kemudian |
| Staf yang bekerja di beberapa lokasi | staf hanya ada satu `locationId` hari ini |
| Pembantu AI, pelbagai syarikat | menunggu keputusan berasingan (`docs/roadmap.md`) |

---

## 2. Pilihan teknologi

| Perkara | Pilihan | Sebab | Nota |
|---|---|---|---|
| Rangka kerja | **Flutter, saluran stable** | Satu kod untuk Android, Huawei dan iPhone. Dokumentasi Flutter: *"We recommend the stable channel for new users and for production app releases."* dan saluran stable dikemas kini *"about every three months"* (docs.flutter.dev/release/upgrade, dibaca 1 Jan 2027) | Kunci versi Flutter dalam projek; naik taraf sekali setiap suku tahun selepas ujian |
| Pengurusan keadaan | **Riverpod** | Diuji tanpa skrin, tidak bergantung pada `BuildContext`, sesuai untuk keadaan global seperti token dan baris gilir | Alternatif: Bloc. Pilih satu dan kekal |
| Klien HTTP | **dio** | Pemintas (interceptor) untuk: pasang token, satu segar semula pada satu masa (single-flight), ulang sekali selepas 401, muat naik multipart, batal permintaan | Jangan hantar kuki (pelayan mengutamakan kuki dan mengabaikan token) |
| Simpan token | **flutter_secure_storage** | Menggunakan Keychain di iOS; di Android data disulitkan (RSA OAEP + AES-GCM) (pub.dev, versi 11.2.0 dilihat 1 Jan 2027) | Halaman pakej memberi amaran bahawa sandaran Android boleh merosakkan data dan mencadangkan `android:allowBackup="false"`. Wajib ditetapkan |
| Pangkalan data tempatan (baris gilir punch luar talian) | **drift** (atas SQLite; pub.dev, versi 2.36.0 dilihat 1 Jan 2027) | Transaksi, migrasi skema, pertanyaan reaktif untuk skrin "Belum dihantar" | Halaman pakej tidak menyebut penyulitan. Pilihan penyulitan (contoh SQLCipher, atau sulitkan medan dengan kunci dalam secure storage) perlu disahkan semasa pembinaan |
| Biometrik (kunci aplikasi) | **local_auth** (penerbit flutter.dev) | Pengesahan di peranti melalui sistem telefon; `authenticate()` memulangkan boolean (pub.dev, 1 Jan 2027) | Hanya membuka aplikasi. Tidak menggantikan token, tidak menghantar apa-apa ke pelayan |
| Lokasi (Android dengan Google) | **geolocator** | README: *"FusedLocationProviderClient or if not available the LocationManager on Android"* (pub.dev, 1 Jan 2027) | `Position.isMocked`: *"Will be true on Android (starting from API lvl 18) when the location came from the mocked provider."* (dokumentasi API pakej, 1 Jan 2027) |
| Lokasi (Huawei tanpa Google) | **geolocator** yang sama, dengan `AndroidSettings(forceLocationManager: true)` pada binaan Huawei | README menunjukkan tetapan ini; LocationManager Android tidak memerlukan Google | Ketepatan dalam bangunan perlu diuji pada telefon Huawei sebenar. Huawei Location Kit hanya jika ujian gagal |
| Lokasi (iPhone) | **geolocator** + saluran natif kecil untuk `CLLocation.sourceInformation.isSimulatedBySoftware` | Dokumentasi `isMocked` hanya menyebut Android; dokumen API pelayan meminta iOS 15+ menghantar nilai ini | Kebenaran "semasa digunakan" sahaja (`NSLocationWhenInUseUsageDescription`) |
| Masa sejak but | saluran natif kecil | Pelayan memerlukan `elapsedMs` dan `bootCount` (Android `SystemClock.elapsedRealtime()`, `Settings.Global.BOOT_COUNT`; iOS seperti dalam `API-APLIKASI-TELEFON.md`) | Tanpa nilai ini, umur punch luar talian diambil dari jam telefon (`timeBasis: device`) |
| Kamera resit dan swafoto | pakej kamera / pemilih imej Flutter, kemudian kecilkan dan **buang EXIF** di telefon | Foto telefon membawa lokasi GPS dan model telefon dalam EXIF | Untuk galeri, gunakan pemilih foto sistem. Dasar Google Play: `READ_MEDIA_IMAGES` hanya *"if system pickers (like the Android Photo Picker), are not sufficient"* (support.google.com/googleplay/android-developer/answer/14115180, 1 Jan 2027) |
| Push Android (Google) | **firebase_messaging** (FCM) | Pelayan sudah menghantar melalui FCM HTTP v1 (`mobile/push.ts`) | Firebase memproses ID pemasangan Firebase (firebase.google.com/support/privacy, 1 Jan 2027) |
| Push Huawei | **huawei_push** | Penerbit disahkan `developer.huawei.com`, versi 6.15.0+301 (pub.dev, 1 Jan 2027). Pelayan sudah menghantar melalui Huawei Push Kit | Binaan Huawei tidak memasukkan pustaka Firebase (perisa binaan berasingan, di bawah) |
| Push iPhone | token APNs mentah, melalui saluran natif atau pakej kecil | Pelayan menghantar terus ke APNs (`api.push.apple.com`), **bukan** melalui Firebase | Jadi aplikasi iOS tidak perlu SDK Firebase |
| Bahasa Melayu / Inggeris | label pelayan sendiri: teks Melayu dari `packages/shared/src/labels.ts`, Inggeris dari pangkalan data | Satu sumber perkataan untuk web dan aplikasi; pentadbir boleh membetulkan terjemahan tanpa keluaran aplikasi baharu | Salinan label dibungkus dalam aplikasi sebagai sandaran; dikemas kini dari pelayan (G5). Bahagian 4.12 |
| Laporan ranap | **Keputusan pemilik.** Cadangan versi 1: titik akhir pelayan sendiri, MATI secara lalai (G14). Pilihan lain: Firebase Crashlytics | Crashlytics memproses UUID pemasangan, ID pemasangan Firebase, model peranti, OS, dan sama ada peranti di-root/jailbreak; data ranap disimpan 90 hari; perkhidmatan global yang *"could process data at any of the Google Cloud Platform locations"* (firebase.google.com/support/privacy, 1 Jan 2027) | Kesan privasi: data teknikal staf keluar ke pihak ketiga, mungkin di luar Malaysia. Perlu keputusan anda (bahagian 6) |
| Perisa binaan (build flavors) | `gms` (Google Play) dan `hms` (AppGallery) | Binaan Huawei tanpa Firebase dan dengan LocationManager; binaan Google tanpa SDK Huawei | Setiap perisa ada `AppClient` sendiri di pelayan, jadi versi minimum boleh dipaksa berasingan |
| Sasaran Android | API 36 | *"New apps and app updates must target Android 16 (API level 36) or higher to be submitted to Google Play"*, berkuat kuasa 31 Ogos 2026 (support.google.com/googleplay/android-developer/answer/11926878, 1 Jan 2027) | Versi Android minimum: keputusan selepas melihat telefon staf; `local_auth` memerlukan Android SDK 24+ |
| Sasaran iOS | Xcode 26, SDK iOS 26; sasaran pemasangan iOS 13 atau lebih | *"Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26"* (28 Apr 2026) dan *"must target iOS 13 or later"* (9 Sep 2026) (developer.apple.com/news/upcoming-requirements, 1 Jan 2027) | `local_auth` memerlukan iOS 13.0+ |

---

## 3. Pengedaran

| Saluran | Sesuai untuk | Fakta dari halaman rasmi (dibaca 1 Jan 2027) | Cadangan |
|---|---|---|---|
| **Google Play, ujian dalaman** | pasukan pembangun dan perintis kecil | *"An internal test can have up to 100 testers per app."* Kemas kini sampai *"within minutes"*; ujian dalaman *"might not be subject to standard Play policy or security reviews"* (answer/9845334) | Fasa perintis Android |
| **Google Play, ujian tertutup** | perintis lebih besar (satu jabatan) | Senarai e-mel atau Google Groups; *"Each list can contain up to 2,000 testers"*; Google Groups tiada had saiz (answer/9845334) | Jika akaun **peribadi** dibuat selepas 13 Nov 2023: perlu **12 penguji** dalam ujian tertutup selama **14 hari berturut-turut** sebelum boleh ke produksi (answer/14151465). Halaman itu tidak menyebut akaun organisasi |
| **Google Play, produksi (awam)** | semua staf dengan telefon sendiri | Yuran pendaftaran *"US$25 one-time"* (answer/6112435). Akaun organisasi memerlukan nombor D-U-N-S (answer/13634885) | Disenaraikan di Play, tetapi hanya staf yang ada akaun boleh log masuk |
| **Google Play, aplikasi peribadi (managed Google Play)** | telefon milik hospital di bawah EMM / Android Enterprise | Aplikasi terhad kepada organisasi sasaran, *"up to 1,000 organizations per app"*; untuk menjadikannya awam kemudian perlu aplikasi baharu dengan nama pakej lain (answer/6145139) | Hanya jika hospital ada EMM. Pilih awam atau peribadi **sebelum** keluaran pertama |
| **Huawei AppGallery** | telefon Huawei tanpa Google | Halaman AppGallery: *"Register a HUAWEI ID and get verified"*, dan pautan dasar privasi diminta semasa keluaran (developer.huawei.com/consumer/en/appgallery). Halaman pendaftaran dan pengesahan tidak memaparkan kandungan semasa dibaca. **Yuran: sila semak** | Selepas Android stabil |
| **Apple App Store (awam)** | staf dengan iPhone sendiri | *"The Apple Developer Program is 99 USD per membership year. Prices may vary by region and are listed in local currency during the enrollment process."* (developer.apple.com/programs/enroll) | Perlu akaun demo untuk penyemak Apple |
| **Apple TestFlight** | perintis iPhone | *"up to 100 members of your development team"* sebagai penguji dalaman, *"up to 10,000 external testers"*; binaan untuk penguji luar dihantar untuk semakan App Review (developer.apple.com/testflight) | Fasa perintis iOS. Tempoh hayat binaan: sila semak (halaman tidak menyatakannya) |
| **Apple aplikasi tersuai (Custom apps, Apple Business)** | iPhone milik hospital, edaran peribadi | Pilih *Private* dalam App Store Connect, beri Organization ID; organisasi mengedar melalui MDM atau kod tebusan; aplikasi masih diluluskan oleh App Review; tiada yuran berasingan disebut (developer.apple.com/custom-apps) | Pilihan iOS peribadi yang disyorkan jika hospital guna Apple Business |
| **Apple Developer Enterprise Program** | kes khas sahaja | *"299 USD per membership year"*, *"Have 100 or more employees"*, hanya jika App Store, aplikasi tersuai, Ad Hoc atau TestFlight tidak sesuai (developer.apple.com/programs/enterprise) | **Tidak disyorkan** |
| **APK terus / MDM (Android)** | telefon milik hospital tanpa gedung | tiada halaman rasmi dibaca | Mungkin untuk perintis tertutup; tiada kemas kini automatik; kunci tandatangan mesti disimpan selamat |

Keperluan gedung yang berkaitan:

- **Google Play Data safety:** *"All developers that have an app published on Google Play must
  complete the Data safety form"*; trek ujian dalaman sahaja dikecualikan; dasar privasi *"is
  required to complete the Data safety form"*. Lokasi tepat (`ACCESS_FINE_LOCATION`) diisytiharkan
  sebagai *Precise location*; foto sebagai *Photos* (answer/10787469, 1 Jan 2027).
- **Apple App Privacy:** maklumat privasi termasuk SDK pihak ketiga diperlukan untuk menghantar
  aplikasi; *"Privacy Policy (Required)"*; data yang dikumpul hanya untuk fungsi aplikasi masih
  perlu diisytiharkan (developer.apple.com/app-store/app-privacy-details, 1 Jan 2027). Apple juga
  memerlukan sebab yang diluluskan untuk API tertentu, termasuk dari SDK pihak ketiga, sejak 1 Mei
  2024 (developer.apple.com/news/upcoming-requirements, 1 Jan 2027).
- **Akaun demo untuk penyemak:** halaman aplikasi tersuai Apple meminta *"sample data and
  authentication for the App Store Review team"* untuk aplikasi dengan data sensitif. Untuk sistem
  ini, ia bermakna pelayan demo yang boleh dicapai dari internet dan akaun demo (keputusan K12).

---

## 4. Kontrak API telefon

### 4.1 Konvensyen (ADA)

| Perkara | Peraturan |
|---|---|
| Alamat | Pelayan organisasi sendiri, HTTPS sahaja, contoh `https://hr.contoh.my`. Sama pelayan dengan panel web |
| Format | JSON. Muat naik fail: `multipart/form-data` (satu fail). Swafoto: badan permintaan ialah imej itu sendiri |
| Masa | ISO 8601. Telefon **mesti** hantar dengan ofset (`2027-01-05T08:01:12+08:00`). Jawapan dalam UTC (`…Z`). Tarikh kerja (`YYYY-MM-DD`) ikut zon waktu organisasi (`ORG_TIMEZONE`), bukan telefon |
| Pengesahan | `Authorization: Bearer hkm_…`. **Jangan hantar kuki**: jika ada kuki sesi, kuki menang dan token diabaikan (`auth/plugin.ts`) |
| Laluan yang boleh dicapai token | hanya `/api/saya/*`, `/api/app/*`, `/api/profile`, `/api/profile/*`, `/api/auth/me` (`appPathAllowed`, `mobile/tokens.ts`). Laluan lain menjawab `401` |
| Ralat | `{"error": "<ayat Melayu>", "code": "<kod tetap>"}`, dan bagi sesetengah ralat `"messageKey"` + `"messageParams"` (`http.ts`). Tunjuk `error` (atau terjemahan `messageKey`); buat keputusan ikut `code` |
| Kod yang tiada | Banyak penolakan layan diri (`409` dari `conflict()`) **tiada `code`**, hanya `error`. `429` dari had kadar umum juga tiada `code`; hormati pengepala `retry-after` |
| Penyelenggaraan | `503`, `code` `maintenance` |
| Versi | **Tiada segmen versi dalam URL hari ini** (tiada `/api/v1`). Versi aplikasi dikawal oleh `AppClient.minVersion` dan `appVersion` yang dihantar semasa log masuk dan segar semula (`426 app_outdated`) |

**Peraturan untuk laluan CADANGAN:** kekal dalam ruang nama sedia ada (`/api/app/*` untuk perkara
khusus aplikasi, `/api/saya/*` untuk data sendiri). Hanya **tambah** medan dan laluan; jangan ubah
makna medan sedia ada. Jika satu hari kontrak terpaksa dipecahkan, buat laluan baharu dan naikkan
`minVersion`, bukan ubah laluan lama.

### 4.2 Laluan khusus aplikasi (ADA, `routes/mobile.ts`)

#### `GET /api/app/config?clientId=…` (tanpa token) **ADA**

Dipanggil semasa aplikasi bermula dan sebelum log masuk.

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

- `client` ialah `null` jika Client ID tidak dikenali atau digantung.
- `enabled: false`: aplikasi papar "organisasi belum menghidupkan aplikasi", tiada borang log masuk.
- Versi binaan di bawah `client.minVersion`: minta pengguna kemas kini.
- Had kadar 30 seminit setiap alamat.

#### `POST /api/app/token` (tanpa token): log masuk **ADA**

```json
{
  "clientId": "app_and_1a2b3c4d5e6f7a8b",
  "email": "jururawat@contoh.my",
  "password": "…",
  "installationId": "3f1c2a9e-1d7b-4c35-9a51-2b8f0c6e7d11",
  "deviceName": "Samsung A15",
  "platform": "android",
  "appVersion": "1.2.0"
}
```

`installationId`: 8–128 aksara `A-Z a-z 0-9 . _ : -`. `platform`: `android` atau `ios`, mesti sama
dengan platform klien. `deviceName` pilihan, hanya dilihat pentadbir (cadangan: hantar model telefon
sahaja, bukan nama yang pengguna beri pada telefon).

`200`:

```json
{
  "tokenType": "Bearer",
  "accessToken": "hkm_…",
  "accessExpiresAt": "2027-01-05T00:16:12.000Z",
  "refreshToken": "hkr_…",
  "refreshExpiresAt": "2027-02-04T00:01:12.000Z",
  "user": {
    "staffId": 123, "employeeNo": "S0123", "fullName": "…", "email": "…",
    "locale": null, "allowAppCheckIn": true
  }
}
```

Ralat: `401 unauthorized` (emel atau kata laluan salah, mesej sama untuk kedua-duanya),
`403 account_locked` (kunci dikongsi dengan web), `403 account_suspended`, `403 account_pending`,
`403 role_inactive`, `403 admin_not_allowed` (akaun admin **atau mana-mana akaun yang ada 2FA**),
`403 mobile_disabled`, `403 client_inactive`, `426 app_outdated`, `409 device_mismatch`,
`400 validation`. Had kadar 20 seminit setiap alamat.

#### `POST /api/app/token/refresh` (tanpa token) **ADA**

```json
{ "refreshToken": "hkr_…", "appVersion": "1.2.0" }
```

`200`: pasangan baharu, bentuk sama tanpa `user`. Ralat: `401 refresh_invalid`,
`401 refresh_reused`, `401 password_changed`, `401 device_reset`, `403 account_suspended`,
`403 account_inactive`, `403 role_inactive`, `403 admin_not_allowed`, `403 mobile_disabled`,
`403 client_inactive`, `426 app_outdated`. Had kadar 60 seminit setiap alamat.

#### `POST /api/app/logout` **ADA**

Dengan `Authorization: Bearer hkm_…`, atau jika token akses sudah tamat, badan
`{"refreshToken": "hkr_…"}`. Sentiasa `200 {"ok": true, "revoked": 1}`. Menamatkan token pemasangan
ini dan membuang token push-nya. Ikatan telefon **kekal**. Had kadar 30 seminit.

#### `GET /api/saya/punch/hari-ini` (token; kuki web boleh baca) **ADA**

```json
{
  "today": "2027-01-05",
  "serverTime": "2027-01-05T00:01:12.345Z",
  "canPunch": true,
  "reasons": [],
  "location": { "name": "Hospital Contoh", "latitude": 2.2873, "longitude": 111.8305, "radiusM": 200 },
  "record": {
    "status": "present", "checkInAt": "2027-01-05T00:01:12.000Z", "checkOutAt": null,
    "scheduledStart": "2027-01-05T00:00:00.000Z", "scheduledEnd": "2027-01-05T09:00:00.000Z",
    "lateMinutes": 1, "earlyLeaveMinutes": 0, "workedMinutes": 0
  },
  "punches": [
    { "punchAt": "2027-01-05T00:01:12.000Z", "source": "app", "direction": "in", "counted": true,
      "distanceM": 42, "clientPunchId": "b0f6c1f2-…", "flags": [] }
  ],
  "limits": { "minAccuracyM": 100, "selfie": false }
}
```

- `reasons`: `mobile_disabled`, `checkin_not_allowed`, `app_token_required`.
- `location` boleh `null` atau tanpa koordinat.
- `record` ialah `null` sehingga hari itu dikira, **dan juga sebelum syif bermula jika belum ada
  imbasan** (pembetulan D1 dalam `docs/roadmap.md`). Skrin Utama mesti menerima `null`.
- `punches` termasuk punch terminal (`source: terminal`) dan manual.
- Jarak boleh dipaparkan sebagai petunjuk sahaja. **Pelayan yang memutuskan.**
- Tiada nama syif dalam jawapan ini (lihat G3).

#### `POST /api/saya/punch` (token aplikasi sahaja) **ADA**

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

| Medan | Maksud |
|---|---|
| `clientPunchId` | UUID dibuat **semasa punch diambil**, dihantar sama pada setiap cubaan. 8–64 aksara `A-Z a-z 0-9 -` |
| `deviceTime` | jam telefon semasa punch diambil |
| `sentAt` | jam telefon semasa permintaan ini dihantar (ditetapkan setiap cubaan) |
| `elapsedMs`, `sentElapsedMs` | pilihan: masa sejak but semasa diambil dan dihantar |
| `bootCount`, `sentBootCount` | pilihan: berubah setiap kali telefon dihidupkan semula |
| `latitude`, `longitude` | kedua-dua atau tiada; `null` jika tiada GPS atau tiada kebenaran (punch tetap direkod, dan ditanda) |
| `accuracyM` | ketepatan mendatar dalam meter |
| `isMock` | bendera lokasi palsu dari sistem; lalai `false` |
| `direction` | pilihan `in` / `out` |

Medan lain ditolak (`400`).

`200`:

```json
{
  "clientPunchId": "b0f6c1f2-…",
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

- **Punch meragukan tidak ditolak.** `flagged: true`, `flags` menyenaraikan jenis
  (`outside_geofence`, `gps_low_accuracy`, `geofence_unset`, `app_time_suspect`, `fake_gps`), dan
  `messages` memberi ayat **Melayu sahaja** untuk dipaparkan (lihat G5).
- `counted: false`: disimpan tetapi tidak dikira (ketukan kedua dalam tetingkap ulangan, lalai 60 s;
  atau tarikh dalam tempoh gaji yang sudah diluluskan, dibayar atau ditutup).
- `timeBasis`: `server` (dihantar dalam 2 minit), `monotonic` (luar talian, umur dari masa sejak but),
  `device` (luar talian, umur dari dua bacaan jam telefon).
- **Setiap punch luar talian ditanda `app_time_suspect`** (semakan bebas F4), walaupun masanya
  konsisten. Ia tetap dikira.
- Hantar semula `clientPunchId` yang sama: jawapan asal dengan `duplicate: true`, tiada punch kedua.
  Anggap berjaya.
- Ralat (tiada apa disimpan): `401 unauthorized`, `403 app_token_required`, `403 mobile_disabled`,
  `403 checkin_not_allowed`, `409 device_mismatch`, `400 validation`, `429 rate_limited` (lebih 30
  punch dan swafoto seminit bagi satu akaun).

#### `POST /api/saya/punch/{clientPunchId}/foto` (token aplikasi): swafoto pilihan **ADA**

Hanya jika `config.features.selfie` benar, selepas punch mendapat `200`. Badan permintaan ialah imej
(`Content-Type: image/jpeg` atau `image/png`), paling besar 2 MB. Kecilkan dahulu (sekitar 640 px,
kualiti JPEG 70).

`200 {"uploaded": true, "bytes": 48211}`. Pelayan menyemak jenis dari bait, membuang semua metadata,
menyimpan disulitkan, dan memadam selepas tempoh simpan (lalai 90 hari). Ralat: `403 selfie_disabled`,
`404 punch_not_found`, `409 selfie_exists`, `410 selfie_too_late`, `413 selfie_too_large`,
`415 selfie_type`, `422 selfie_unreadable`, `400 selfie_empty`, serta ralat punch di atas.

#### `PUT /api/saya/peranti/push` dan `DELETE /api/saya/peranti/push` (token aplikasi) **ADA**

```json
{ "provider": "fcm", "token": "<token dari SDK penyedia>" }
```

| Telefon | `provider` |
|---|---|
| Android dengan Google | `fcm` |
| Huawei tanpa Google | `hms` |
| iPhone | `apns` (token peranti APNs mentah, heks) |

`200 {"ok": true, "provider": "fcm"}`. Ralat: `403 push_disabled`, `403 mobile_disabled`,
`403 app_token_required`, `409 device_mismatch`, `400 provider_platform`, `400 validation`.
`DELETE` → `200 {"ok": true, "removed": 1}`.

Kandungan push yang tiba: tajuk `Makluman HR`, ayat umum Melayu (contoh *"Ada kemas kini pada
tuntutan anda. Buka aplikasi untuk butiran."*), dan data `{"trigger": "claim.approved"}` (pada Huawei,
`data` ialah JSON sebagai rentetan). Tiada nama, amaun, gaji atau sebab.

### 4.3 Laluan layan diri yang digunakan versi 1 (ADA)

Semua laluan ini bekerja pada staf yang memegang token. **Id staf tidak pernah diambil dari
permintaan**; id dalam laluan milik orang lain menjawab `404` (`routes/self.ts`,
`routes/self-requests.ts`). Ralat biasa: `401`, `403` (akaun tidak aktif), `404`, `400 validation`,
`409` dengan ayat Melayu (sering tanpa `code`).

#### Pengguna dan profil

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `GET /api/auth/me` | - | `{"user": {"accountId", "staffId", "employeeNo", "fullName", "email", "accountType", "roleName", "roleId", "permissions", "locale"}, "selfServiceOnly": true, "display": {"dateFormat": "DD/MM/YYYY", "timeFormat": "24", "weekStart": "1", "organisationName", "logoUrl", "locale": "ms"}}` |
| `GET /api/profile` | - | `{"editable": {"phone", "position", "addressLine1", "addressLine2", "city", "state", "postcode", "country", "contactEmail"}, "managed": {"employeeNo", "fullName", "icNo", "department", "location", "hireDate", "basicSalary", "loginEmail", "accountType", "roleName", "lastLoginAt", "twoFactorEnabled", "biometrics"}, "photo", "language", "limits": {"maxPhotoBytes": 524288, "passwordMinLength"}}` |
| `PUT /api/profile` | **ketat**: kesemua 9 medan `editable` wajib, `locale` pilihan (`""` = ikut lalai) | `{"ok": true}`; `409` jika bahasa tidak ditawarkan; `400` menamakan medan yang tidak dibenarkan |
| `POST /api/profile/password` | `{"currentPassword": "…", "newPassword": "…"}` | `{"ok": true, "note": "…"}`; `409` kata laluan semasa salah. **Menamatkan token aplikasi ini juga**: log masuk semula |
| `GET /api/profile/photo/{staffId}` | - | imej (staf biasa: foto sendiri sahaja) |
| `POST /api/profile/photo` | multipart, satu fail, ≤ 512 KB | `{"url": "/api/profile/photo/123?v=…", "bytes", "format"}` |
| `DELETE /api/profile/photo` | - | `{"ok": true}` |

#### Kehadiran dan justifikasi

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `GET /api/saya/tetapan` | - | `{"backdateWindowDays": 90, "minReason": 10, "maxReason": 1000, "justifiableStatuses": ["late", "early_leave", "incomplete", "absent"], "today": "2027-01-05", "defaultFrom": "2026-12-07", "defaultTo": "2027-01-05"}` |
| `GET /api/saya/kehadiran?dari=YYYY-MM-DD&hingga=YYYY-MM-DD` | lalai 30 hari terakhir | `{"from", "to", "justifiableStatuses", "backdateWindowDays", "rows": [{"workDate", "status", "shiftName", "scheduledStart", "scheduledEnd", "checkInAt", "checkOutAt", "workedMinutes", "lateMinutes", "earlyLeaveMinutes", "overtimeMinutes", "justifiable", "justifications": {"late": {"id", "reason", "status", "decisionNote", "submittedAt", "decidedAt"}}}], "generatedAt"}` |
| `GET /api/saya/kehadiran/ringkasan?dari&hingga` | - | `{"from", "to", "summary": {"scheduledDays", "presentDays", "lateDays", "absentDays", "leaveDays", …}, "earlyLeaveDays", "justified", "pending", "generatedAt"}` |
| `GET /api/saya/justifikasi?status&jenis` | `status`: `pending`/`approved`/`rejected`/`reverted` | `{"rows": [{"id", "workDate", "statusKind", "reason", "status", "decisionNote", "submittedAt", "decidedAt"}], "counts": {"pending": 1}, "generatedAt"}` |
| `POST /api/saya/justifikasi` | `{"workDate": "2027-01-04", "statusKind": "late", "reason": "Kereta rosak di jalan …"}` (10–1000 aksara) | `{"id": 55, "status": "pending"}`; `409` dengan sebab (hari belum berlaku, lebih 90 hari, status tidak sepadan, sudah menunggu, dsb.) |

#### Permohonan

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `GET /api/saya/permohonan` | - | `{"leave": [{"id", "typeName", "fromDate", "toDate", "days", "halfDay", "status", "reason", "decisionNote", "hasDocument", "requiresDocument", "createdAt"}], "overtime": [{"id", "requestNo", "workDate", "requestedMinutes", "dayType", "amount", "task", "status", "decisionNote", "createdAt"}], "claims": [{"id", "requestNo", "typeName", "incurredOn", "amount", "approvedAmount", "itemCount", "receiptRequired", "receiptsMissing", "status", "decisionNote", "createdAt"}], "expenses": [{"id", "requestNo", "categoryName", "incurredOn", "amount", "approvedAmount", "payee", "hasReceipt", "status", "decisionNote", "createdAt"}], "generatedAt"}` (50 terkini setiap jenis) |
| `GET /api/saya/permohonan/pilihan` | - | `{"today", "maxUploadBytes": 4194304, "genderMissing", "genderPending", "leaveTypes": [{"id", "code", "name", "paid", "allowHalfDay", "allowBackdated", "requiresDocument", "requiresApproval", "countedIn"}], "claimTypes": [{"id", "code", "name", "ratePerUnit", "unitLabel", "maxAmount", "requiresReceipt"}], "expenseCategories": [{"id", "code", "name", "maxAmount"}], "overtime": {"hasSalary", "active", "monthCapMinutes"}}` |

#### Cuti

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `GET /api/saya/cuti/baki?year=2027` | - | `{"year": 2027, "balances": [{"type": {"id", "code", "name", "paid"}, "annualDays", "entitlementBase", "carriedIn", "taken", "pending", "remaining", "prorataNoStartDate", "genderPending"}]}` |
| `GET /api/saya/cuti/sebut-harga?leaveTypeId=3&from=2027-01-10&to=2027-01-12&halfDay=am` | `halfDay` pilihan `am`/`pm` | `{"days": 3, …, "type": {…}, "annualDays", "taken", "pending", "remaining", "wouldExceed", "overlaps": [], "backdated", "allowBackdated", "halfDay", "prorataNoStartDate"}`. Tiada apa ditulis |
| `POST /api/saya/cuti` | `{"leaveTypeId": 3, "fromDate": "2027-01-10", "toDate": "2027-01-12", "reason": "…", "remarks": "", "halfDay": null}` | `{"id": 812, "days": 3, "halfDay": null, "status": "pending"}`. Melebihi kelayakan ditolak di sini |
| `POST /api/saya/cuti/{id}/batal` | `{"note": ""}` | `{"id": 812, "rosterRemoved": 0, "note": "…"}`; hanya permohonan yang masih menunggu |
| `POST`, `GET`, `DELETE /api/saya/cuti/{id}/dokumen` | `POST`: multipart, satu fail ≤ 4 MB, PDF/PNG/JPEG/WEBP | `{"ok": true, "contentType": "application/pdf"}`; `409` selepas keputusan |

#### Lebih masa

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `GET /api/saya/lebih-masa/sebut-harga?workDate=2027-01-04` | - | `{"workDate", "staffName", "staffActive", "hasSalary", "hourlyRate", "measuredMinutes", "monthMinutes", "monthCapMinutes", "dayType", "holidayName", "rateId", "rateName", "multiplier", "usingStatutoryFloor", "estimate"}` |
| `POST /api/saya/lebih-masa` | `{"workDate": "2027-01-04", "requestedMinutes": 90, "task": "…", "reason": "…"}` | permohonan yang disimpan (`id`, `requestNo`, …) + `{"estimate", "multiplier", "rateConfirmedOnApproval": true}`; `409` tarikh hadapan, tiada gaji, sudah ada permohonan hari itu |
| `POST /api/saya/lebih-masa/{id}/batal` | - | `{"ok": true}` |

#### Tuntutan dan perbelanjaan

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `POST /api/saya/tuntutan` | `{"claimTypeId": 2, "incurredOn": "2027-01-04", "description": "…", "remarks": "", "items": [{"incurredOn": "2027-01-04", "description": "Teksi", "category": "", "amount": 25.5}]}` (1–50 baris; `quantity` untuk kategori berkadar, `amount` untuk kategori tetap) | `{"id": 301, "requestNo": "…", "amount": 25.5, "receiptRequired": true, "itemIds": [901]}` |
| `GET /api/saya/tuntutan/{id}` | - | `{"id", "requestNo", "typeName", "unitLabel", "receiptRequired", "incurredOn", "description", "amount", "approvedAmount", "status", "decisionNote", "items": [{"id", "incurredOn", "description", "category", "quantity", "amount", "hasReceipt"}]}` |
| `POST /api/saya/tuntutan/{id}/batal` | - | `{"ok": true}` |
| `POST`, `GET`, `DELETE /api/saya/tuntutan/baris/{id}/resit` | `POST`: multipart, satu fail ≤ 4 MB, PDF/PNG/JPEG/WEBP | `{"ok": true, "contentType": "image/jpeg"}`; `409` selepas keputusan |
| `POST /api/saya/perbelanjaan` | `{"categoryId": 1, "incurredOn": "2027-01-04", "amount": 120.0, "payee": "…", "description": "…"}` | `{"id", "requestNo", "amount"}` |
| `POST /api/saya/perbelanjaan/{id}/batal` | - | `{"ok": true}` |
| `POST`, `GET`, `DELETE /api/saya/perbelanjaan/{id}/resit` | seperti resit tuntutan | `{"ok": true, "contentType": …}` |

Nota: fail resit disimpan **seperti dihantar**; pelayan tidak membuang EXIF pada lampiran ini
(`hr/requests/attachments.ts`). Aplikasi mesti membuang EXIF sebelum muat naik; pelayan juga patut
(G7).

#### Slip gaji dan pengumuman

| Kaedah dan laluan | Permintaan | Jawapan (dipendekkan) |
|---|---|---|
| `GET /api/saya/slip-gaji` | - | `{"rows": [{"id", "payslipNo", "periodCode", "periodName", "periodStatus", "paymentDate", "gross", "totalDeductions", "netPay"}]}` (tempoh `paid` atau `closed` sahaja, 60 terkini) |
| `GET /api/saya/slip-gaji/{id}` | - | `{"id", "payslipNo", "period": {…}, "staff": {"employeeNo", "fullName", "departmentName"}, "earnings": {"basicSalary", "allowanceAmount", "overtimeAmount", "bonusAmount", "commissionAmount", "gross"}, "deductions": {"epfEmployee", "socsoEmployee", "eisEmployee", "lindungEmployee", "taxDeduction", "loanDeduction", "advanceDeduction", "otherDeductions", "unpaidLeaveDays", "unpaidLeaveDeduction", "totalDeductions"}, "reimbursementAmount", "netPay", "employer": {…}, "attendance": {…}, "lines": [{"kind", "label", "amount"}]}` |
| `GET /api/saya/pengumuman` | - | `{"items": [{"id", "kind", "title", "body", "audience", "requiresAck", "status", "expiresOn", "attachmentName", "attachmentBytes", "publishedAt", "publishedByLabel", …, "acknowledgedAt"}], "pending": 1}` |
| `POST /api/saya/pengumuman/{id}/baca` | `{}` | `{"acknowledgedAt": "…"}` (idempoten); `409` jika tidak memerlukan pengesahan |
| `GET /api/saya/pengumuman/{id}/lampiran` | - | PDF |

### 4.4 Laluan layan diri lain (ADA, tidak dalam skrin versi 1)

`GET /api/saya/cuti-kalendar?month=YYYY-MM`, `GET /api/saya/rekod`,
`GET /api/saya/rekod/dokumen/{id}/fail`, `GET /api/saya/cukai?year=`, `GET /api/saya/latihan`,
`GET /api/saya/bilik?from&to`, `POST /api/saya/bilik`, `POST /api/saya/bilik/{id}/batal`,
`GET /api/saya/aduan`, `POST /api/saya/aduan` (multipart), `GET /api/saya/aduan/staf?q=`,
`GET /api/saya/aduan/{id}`, `POST /api/saya/aduan/{id}/mesej`,
`GET /api/saya/aduan/{id}/lampiran/{fileId}`, `POST /api/saya/aduan/susulan`,
`POST /api/saya/aduan/susulan/mesej`, `GET /api/saya/penilaian`, `GET /api/saya/penilaian/{id}`,
`PUT /api/saya/penilaian/{id}`, `POST /api/saya/penilaian/{id}/hantar`.

### 4.5 Laluan awam dan pentadbiran (ADA, bukan untuk token aplikasi)

| Laluan | Kegunaan | Token aplikasi? |
|---|---|---|
| `GET /api/translations/public?locale=en` | label `login.*`, `offerPublic.*`, `app.brand`, `app.loading` sahaja | tanpa token (boleh dipanggil) |
| `GET /api/branding/logo` | logo organisasi | tanpa token |
| `GET /api/translations/dictionary?locale=en` | semua label | **tidak**: perlu sesi, dan tiada dalam senarai laluan token |
| `GET /api/approvals/pending` | kiraan kelulusan | **tidak** |
| `GET`, `PUT /api/mobile/settings` | tetapan aplikasi telefon (pentadbir) | tidak |
| `GET /api/mobile/devices`, `POST /api/mobile/devices/{id}/revoke` | telefon terikat, tamatkan token | tidak |
| `GET /api/mobile/punches`, `GET /api/mobile/punches/{id}/selfie`, `GET /api/mobile/punches/{id}/selfie-log` | punch aplikasi dan swafoto (kebenaran khas, setiap buka dilog) | tidak |
| `GET /api/mobile/push`, `PUT /api/mobile/push/{provider}` | kelayakan penyedia push | tidak |
| `GET`, `POST /api/app-clients`, `PATCH /api/app-clients/{id}` | klien aplikasi (Client ID, versi minimum, gantung) | tidak |
| `PATCH /api/users/{id}` dengan `allowAppCheckIn`, `resetDeviceBinding` | benarkan punch dari aplikasi, lepaskan ikatan telefon | tidak |

### 4.6 Perbezaan antara `API-APLIKASI-TELEFON.md` dan kod

1. Dokumen menyebut keputusan cuti dan lebih masa "akan menyusul" untuk push. Dalam kod,
   `leave.approved/rejected` dan `overtime.approved/rejected` **sudah** dihantar melalui `notify()`
   dengan `recipientStaffId` (`routes/leave.ts`, `routes/overtime.ts`).
2. Dokumen tidak menyenaraikan `400 selfie_empty`.
3. Dokumen tidak menyebut bahawa `record` boleh `null` sebelum syif bermula (pembetulan D1).

### 4.7 Jurang: laluan dan perubahan CADANGAN

Semua di bawah ialah **CADANGAN**. Tiada satu pun wujud hari ini.

#### G1. Langkah 2FA semasa log masuk aplikasi **CADANGAN**

Hari ini akaun dengan 2FA ditolak (`admin_not_allowed`). Cadangan paling kecil, sama seperti log
masuk web (`auth/routes.ts`): tambah medan pilihan `totp` pada `POST /api/app/token`.

```json
{ "clientId": "…", "email": "…", "password": "…", "totp": "123456", "installationId": "…", "platform": "android", "appVersion": "1.3.0" }
```

| Keadaan | Jawapan |
|---|---|
| Akaun ada 2FA, tiada `totp` | `401 {"code": "totp_required", "error": "Masukkan kod 2FA.", "messageKey": "mobile.error.totpRequired"}`; kata laluan **tidak** dikira gagal |
| Kod salah | `401 totp_invalid`; dikira dalam kiraan gagal yang dikongsi dengan web |
| Kod betul | `200` seperti biasa; token membawa `scope: "approver"` jika akaun admin (G2) |

Staf biasa tiada 2FA hari ini, dan komen kod menyatakan 2FA untuk ribuan telefon tidak praktikal;
ikatan telefon ialah faktor kedua mereka. Sama ada staf juga perlu 2FA ialah keputusan anda (K2).

#### G2. Kelulusan penyelia dari aplikasi **CADANGAN**

Dua pilihan:

| Pilihan | Cara | Kebaikan | Keburukan |
|---|---|---|---|
| **A (disyorkan)** | Token dengan `scope: "approver"` (dikeluarkan hanya selepas 2FA) dibenarkan pada senarai laluan sedia ada yang tepat: `GET /api/approvals/pending`; `GET /api/leave-requests`, `GET /api/leave-requests/{id}`, `POST /api/leave-requests/{id}/decide`; padanan bagi `overtime-requests`, `claim-requests`, `expense-requests`; `GET /api/justifications`, `POST /api/justifications/{id}/decision`; dan laluan lihat resit/dokumen | Satu pelaksanaan peraturan kelulusan (aras rantaian, larangan putus permohonan sendiri, dokumen wajib, kadar OT) | Jawapan dibentuk untuk web; aplikasi perlu membaca bentuk itu |
| B | Laluan baharu `/api/app/kelulusan/{jenis}`, `/api/app/kelulusan/{jenis}/{id}`, `POST /api/app/kelulusan/{jenis}/{id}/keputusan` yang memanggil fungsi yang sama | Bentuk ringkas untuk telefon | Kod tambahan yang boleh menyimpang dari web |

Untuk kedua-dua pilihan:

- Kebenaran peranan semasa **tetap** disemak pada setiap permintaan (`requirePermission`).
- Token `approver` **tidak** boleh mencapai skrin lain (tetapan, gaji, staf).
- Tambah penapis "menunggu saya" (`?menunggu=saya`): hari ini senarai dan kiraan adalah semua yang
  menunggu dalam organisasi (`routes/approvals.ts`), bukan yang menunggu tandatangan orang ini.
- **Betulkan dahulu:** `POST /api/justifications/{id}/decision` **tiada** larangan memutuskan
  justifikasi sendiri; laluan cuti, lebih masa, tuntutan dan perbelanjaan memanggil
  `assertNotOwnRequest`. Ini jurang sedia ada di web juga.

Contoh keputusan (bentuk sedia ada, pilihan A):

```json
POST /api/leave-requests/812/decide
{ "decision": "rejected", "note": "Kekurangan staf pada tarikh itu" }
```

Tolak tanpa sebab (kurang 3 aksara) dijawab `409`.

#### G3. Jadual bertugas dan syif hari ini **CADANGAN**

```json
GET /api/saya/jadual?dari=2027-01-05&hingga=2027-01-18
{
  "from": "2027-01-05", "to": "2027-01-18",
  "rows": [
    { "workDate": "2027-01-05", "entryType": "work", "leaveHalf": null,
      "shift": { "code": "PAGI", "name": "Pagi", "colour": "#2E7D32" },
      "blocks": [ { "start": "07:00", "end": "15:00", "endsNextDay": false, "breakMinutes": 60 } ],
      "notes": null },
    { "workDate": "2027-01-06", "entryType": "rest", "shift": null, "blocks": [] }
  ]
}
```

Dibaca dari `RosterEntry`, `Shift`, `TimeBlock`; hari tanpa roster ikut pola kerja staf. Had julat
(contoh 62 hari). Tambahan kecil pada `GET /api/saya/punch/hari-ini`: medan `shift` hari ini
(tambah sahaja).

#### G4. Peti notifikasi **CADANGAN**

Hari ini tiada jadual notifikasi (`routes/alerts.ts` menyatakannya). Cadangan: jadual tambah-sahaja
`app_notifications` (`staffId`, `trigger`, `entityType`, `entityId`, `createdAt`, `readAt`), **tanpa
kandungan**; ditulis bersama push (walaupun push MATI).

```json
GET /api/saya/notifikasi?selepas=2027-01-01T00:00:00Z
{ "rows": [ { "id": 77, "trigger": "claim.approved", "entity": { "type": "claim", "id": 301 },
              "createdAt": "2027-01-05T03:00:00Z", "readAt": null } ], "unread": 1 }

POST /api/saya/notifikasi/77/baca      → { "readAt": "…" }
POST /api/saya/notifikasi/baca-semua   → { "updated": 3 }
```

Aplikasi memaparkan teks dari label (`mobile.notify.claim.approved`), dalam bahasa pembaca.

#### G5. Terjemahan untuk aplikasi dan `messageKey` **CADANGAN**

| Jurang hari ini | Cadangan |
|---|---|
| Token aplikasi tidak boleh membaca `/api/translations/dictionary`; `/api/translations/public` hanya memberi label log masuk | `GET /api/app/terjemahan?locale=en` (tanpa token, seperti `public`) yang memulangkan label kumpulan yang digunakan aplikasi (contoh `mobile.*`, `self.*`, `my.*`, `exception.*`, `error.*`, `leave.*`, `claim.*`), dengan `ETag` dan `304 Not Modified` |
| Ralat telefon (`mobile_disabled`, `device_mismatch`, `checkin_not_allowed`, dsb.) tiada `messageKey` | Tambah `messageKey` dan `messageParams` pada setiap `HttpError` di `mobile/*` dan `routes/mobile.ts` (medan tambahan; `error` kekal) |
| `messages` punch dan penolakan layan diri dalam Melayu sahaja | Tambah `messageKeys: [{"key": "exception.outsideGeofence.detail", "params": {"distance": "300", "place": "…", "radius": "200"}}]` bersebelahan `messages` |
| Push sentiasa `Makluman HR` dalam Melayu | Pelayan memilih teks ikut `UserAccount.locale` penerima |

```json
GET /api/app/terjemahan?locale=en   (If-None-Match: "v42")
{ "locale": "en", "isSource": false, "version": "v43",
  "entries": { "mobile.home.punchIn": { "id": 6701, "text": "Clock in", "translated": true } } }
```

#### G6. Utama dalam satu panggilan dan had kadar ikut akaun **CADANGAN**

Had umum ialah 300 permintaan seminit **setiap alamat IP** (`app.ts`). Di Wi-Fi hospital, ramai
telefon mungkin kelihatan dari satu alamat. Jika setiap buka aplikasi membuat 5 panggilan, kira-kira
60 orang seminit sudah mencapai had pada pertukaran syif.

- `GET /api/app/utama`: gabungan `hari-ini`, kiraan permohonan menunggu, slip terkini, pengumuman
  belum dibaca, notifikasi belum dibaca, kiraan kelulusan (jika `approver`).
- Had kadar untuk permintaan bertoken dikira **ikut akaun** (bukan IP), contoh 120 seminit setiap
  akaun, dengan had IP yang lebih tinggi untuk laluan aplikasi.

#### G7. Buang metadata foto lampiran **CADANGAN**

Gunakan semula `stripJpeg`/`stripPng` (sudah digunakan untuk swafoto dan aduan) pada resit tuntutan,
resit perbelanjaan dan dokumen cuti yang berupa imej. Aplikasi juga membuang EXIF sebelum hantar.

#### G8. Tukar bahasa sahaja **CADANGAN (kecil)**

`PUT /api/profile` memerlukan kesemua sembilan medan butiran. Cadangan:
`PUT /api/saya/bahasa {"locale": "en"}` → `{"ok": true, "locale": "en"}`. Tanpa ini, aplikasi
mesti `GET` profil dahulu dan menghantar semula semua medan.

#### G9. Kod QR "sambung ke organisasi" **CADANGAN (skrin web)**

Di *Tetapan › Pengguna › Klien App*: papar kod QR berisi
`{"server": "https://hr.contoh.my", "clientId": "app_and_…"}`. Tiada laluan API baharu. Jika satu
binaan untuk satu hospital sahaja, alamat dan Client ID boleh dibina terus ke dalam aplikasi
(keputusan K1).

#### G10. Semakan integriti peranti **CADANGAN (fasa 2)**

Medan pilihan `integrityToken` pada `POST /api/saya/punch`; pelayan mengesahkannya dan menaikkan
jenis pengecualian baharu `device_untrusted`. **Tidak menolak punch.** Butiran bahagian 5.4.

#### G11. PDF slip gaji **CADANGAN (kemudian)**

`GET /api/saya/slip-gaji/{id}/pdf`.

#### G12. Push untuk penyelia **CADANGAN**

Pencetus baharu `approval.pending` kepada pelulus aras semasa apabila permohonan dihantar atau naik
aras. Teks umum ("Ada permohonan menunggu keputusan anda"), tiada nama atau amaun.

#### G13. Huawei **tiada perubahan pelayan diperlukan**

Binaan Huawei menghantar `platform: "android"` dengan `AppClient` sendiri (contoh "Android Huawei
1.x") dan push `provider: "hms"`. Pilihan: medan `store` (`play`/`appgallery`) untuk statistik
sokongan.

#### G14. Laporan ranap ke pelayan sendiri **CADANGAN (jika pemilik tidak mahu pihak ketiga)**

`POST /api/app/laporan-ralat` dengan versi aplikasi, platform, model, jejak tindanan yang dibersihkan
(tiada token, e-mel, nama atau koordinat). Suis tetapan MATI secara lalai. Disimpan terhad (contoh 30
hari).

#### G15. Kod pada penolakan layan diri **CADANGAN**

Tambah `code` dan `messageKey` pada penolakan `409` dalam `hr/requests/*` dan `routes/self.ts`
(contoh `leave_exceeds_balance`, `ot_future_date`, `request_not_pending`), supaya aplikasi boleh
bertindak tanpa membaca ayat.

### 4.8 Kitaran hayat token (ADA)

| Token | Awalan | Hayat lalai (julat tetapan) |
|---|---|---|
| Akses | `hkm_` | 15 minit (5–60) |
| Segar semula | `hkr_` | 30 hari (1–90) |

Algoritma aplikasi:

1. Simpan kedua-dua token dalam secure storage. Jangan log, jangan letak dalam URL.
2. Segar semula **sebelum** token akses tinggal kurang seminit (`accessExpiresAt`), atau selepas
   `401` pada panggilan biasa.
3. **Satu segar semula pada satu masa.** Permintaan lain yang dapat `401` menunggu, kemudian ulang
   sekali dengan token baharu.
4. Tulis pasangan baharu ke storan **sebelum** menggunakannya.
5. Segar semula berputar: token lama tamat. Token lama yang digunakan semula dianggap dicuri: semua
   token pemasangan itu tamat (`401 refresh_reused`), dan staf log masuk semula. Ini juga berlaku jika
   jawapan segar semula hilang dalam rangkaian. Disengajakan.
6. Token tamat jika kata laluan ditukar (di mana-mana), akaun digantung, ikatan telefon dilepaskan,
   atau pentadbir menamatkannya. Suis aplikasi MATI menolak token tanpa menamatkannya.
7. Telefon yang tidak digunakan lebih lama dari hayat token segar semula perlu log masuk semula.

### 4.9 Ikatan telefon (ADA)

- Pada pelancaran pertama, jana UUID v4 rawak sebagai `installationId` dan simpan dalam secure
  storage. Jangan terbitkan dari IMEI, nombor telefon atau apa-apa peribadi.
- Akaun diikat pada pemasangan pertama yang log masuk. Pemasangan lain: `409 device_mismatch`.
  Pentadbir melepaskan ikatan di skrin Pengguna (kebenaran `unbind`), yang juga menamatkan token
  telefon lama.
- Pasang semula aplikasi = pemasangan baharu = perlu dilepaskan semula. **Perlu diuji pada iPhone:**
  item Keychain mungkin kekal selepas aplikasi dibuang. Cadangan: simpan penanda "pemasangan
  pertama" dalam storan biasa; jika penanda tiada, jana `installationId` baharu.
- Log keluar tidak melepaskan ikatan.

### 4.10 Had kadar (ADA, `API-APLIKASI-TELEFON.md` bahagian 6)

| Panggilan | Had |
|---|---|
| `GET /api/app/config` | 30 seminit setiap alamat |
| `POST /api/app/token` | 20 seminit setiap alamat, ditambah kunci akaun selepas gagal berulang |
| `POST /api/app/token/refresh` | 60 seminit setiap alamat |
| `POST /api/app/logout` | 30 seminit setiap alamat |
| `POST /api/saya/punch` | 600 seminit setiap alamat; 30 seminit setiap akaun (punch dan swafoto bersama) |
| `POST /api/saya/punch/{id}/foto` | 120 seminit setiap alamat |
| `PUT /api/saya/peranti/push` | 120 seminit setiap alamat |
| lain-lain | had umum 300 seminit setiap alamat |

Aplikasi **tidak membuat tinjauan berkala** (polling). Segar semula skrin bila pengguna menarik ke
bawah atau aplikasi kembali ke hadapan. Lihat G6.

### 4.11 Peraturan luar talian (ADA)

1. Ambil punch secara tempatan dahulu (`clientPunchId`, `deviceTime`, `elapsedMs`, `bootCount`,
   kedudukan), kemudian cuba hantar.
2. Hantar baris gilir **yang tertua dahulu, satu demi satu**. Tetapkan `sentAt`, `sentElapsedMs`,
   `sentBootCount` setiap cubaan; medan lain tidak diubah.
3. Ralat rangkaian atau `5xx`: simpan, cuba lagi dengan selang yang makin panjang. `200` (pendua
   atau tidak): buang dari baris gilir. `401`: segar semula dan ulang. `429`: tunggu `retry-after`.
4. `403 mobile_disabled`, `403 checkin_not_allowed`, `409 device_mismatch`: berhenti menghantar,
   simpan baris gilir, papar mesej. `400`: asingkan item itu dan paparkan; ia tidak akan berjaya.
5. Punch yang lebih lama dari had umur (lalai 72 jam) tetap direkod dan ditanda. **Jangan buang di
   telefon.**
6. Setiap punch luar talian ditanda `app_time_suspect` untuk semakan penyelia, walaupun dikira.
   Skrin perlu menyatakan ini dengan jujur.
7. Swafoto (jika hidup) dihantar selepas punch mendapat `200`, dalam tempoh had umur.
8. Log keluar dengan punch belum dihantar: beri amaran dahulu.
9. Penghantaran latar belakang: Android boleh menjadualkan cubaan; iPhone tidak menjamin tugas latar
   belakang, jadi hantar semasa aplikasi dibuka atau kembali ke hadapan.

### 4.12 Bahasa (ADA dan CADANGAN)

| Perkara | Cara |
|---|---|
| Sumber perkataan | Melayu dari `packages/shared/src/labels.ts` (lebih 6,600 label); Inggeris disimpan dalam pangkalan data dan boleh disunting pentadbir **ADA** |
| Bahasa pengguna | `user.locale` semasa log masuk dan `display.locale` dari `/api/auth/me` (pilihan sendiri, atau lalai organisasi, atau `ms`) **ADA** |
| Tukar bahasa | `PUT /api/profile` dengan `locale` **ADA**; atau G8 **CADANGAN** |
| Label dalam aplikasi | salinan dibungkus semasa binaan (Melayu + Inggeris), kemudian dikemas kini dari `GET /api/app/terjemahan` dengan `ETag` (G5) **CADANGAN** |
| Mesej ralat | papar terjemahan `messageKey` jika dikenali, jika tidak papar `error` (sama seperti web, `apps/web/src/lib/api.ts`) **ADA** untuk sebilangan ralat; G5 untuk ralat telefon |
| Sebelum log masuk | `/api/translations/public?locale=` **ADA** |
| Tarikh, masa, wang | format dari `display` (contoh `DD/MM/YYYY`, 24 jam); tarikh kerja dari pelayan; `RM 1,234.50` dengan pemisah ribuan |
| Label khusus aplikasi | kumpulan baharu `mobile.*` dalam `labels.ts`, supaya penterjemah melihatnya di skrin Terjemahan yang sama **CADANGAN** |

### 4.13 Kod ralat untuk aplikasi (ADA)

| HTTP | `code` | Bila | Aplikasi |
|---|---|---|---|
| 400 | `validation` | medan tiada atau salah | betulkan; jangan ulang sama |
| 400 | `provider_platform` | penyedia push salah untuk platform | guna penyedia betul |
| 400 | `selfie_empty` | swafoto kosong | ambil semula |
| 401 | `unauthorized` | token tiada / tidak sah; emel atau kata laluan salah | segar semula sekali, kemudian log masuk |
| 401 | `refresh_invalid`, `refresh_reused`, `password_changed`, `device_reset` | token segar semula tidak boleh digunakan | log masuk |
| 403 | `mobile_disabled` | aplikasi dimatikan organisasi | papar mesej; simpan baris gilir |
| 403 | `client_inactive` | Client ID tidak dikenali, digantung, atau platform lain | papar mesej |
| 403 | `account_locked` | terlalu banyak gagal | tunggu masa dalam mesej |
| 403 | `account_suspended`, `account_inactive`, `account_pending`, `role_inactive` | akaun tidak boleh log masuk | papar mesej |
| 403 | `admin_not_allowed` | akaun admin atau akaun dengan 2FA | papar mesej (sehingga G1) |
| 403 | `app_token_required` | panggilan punch tanpa token aplikasi | guna token |
| 403 | `checkin_not_allowed` | staf tidak dibenarkan punch dari aplikasi | papar mesej; simpan baris gilir |
| 403 | `selfie_disabled`, `push_disabled` | ciri MATI | sembunyikan ciri |
| 403 | `forbidden` | tiada kebenaran (dengan `messageKey`) | papar mesej |
| 404 | `punch_not_found`, `not_found` | rekod tiada atau milik orang lain | hantar punch dahulu / segar senarai |
| 409 | `device_mismatch` | akaun diikat pada telefon lain | papar mesej; hubungi pentadbir |
| 409 | `selfie_exists` | swafoto sudah diterima | anggap selesai |
| 409 | (tiada kod) | penolakan peraturan permohonan | papar `error` |
| 410 | `selfie_too_late` | swafoto terlalu lewat | buang swafoto |
| 413 | `selfie_too_large` | lebih 2 MB | kecilkan |
| 415 | `selfie_type` | bukan JPEG/PNG | hantar JPEG |
| 422 | `selfie_unreadable` | imej rosak | ambil semula |
| 426 | `app_outdated` | di bawah versi minimum | minta kemas kini |
| 429 | `rate_limited` atau tiada | terlalu banyak | tunggu `retry-after` |
| 503 | `maintenance` | penyelenggaraan | cuba kemudian |

---

## 5. Keselamatan

### 5.1 Di telefon

| Perkara | Reka bentuk |
|---|---|
| Token | secure storage sahaja; `android:allowBackup="false"`; dibuang semasa log keluar dan selepas `refresh_*` |
| Log aplikasi | tiada token, kata laluan, kod 2FA, koordinat atau amaun dalam log atau laporan ranap |
| Kunci aplikasi | cap jari / muka / PIN sistem selepas aplikasi tidak aktif (tempoh: keputusan K10); hanya kunci tempatan |
| Skrin sensitif | slip gaji: sembunyikan kandungan dalam senarai aplikasi terkini; sekat tangkapan skrin hanya jika anda mahukannya (K10) |
| Baris gilir luar talian | disulitkan; kunci dalam secure storage |
| Foto | buang EXIF sebelum hantar; fail sementara dipadam selepas dihantar |
| HTTPS | HTTPS sahaja; trafik teks biasa dimatikan dalam konfigurasi keselamatan rangkaian Android dan ATS iOS; pengesahan sijil standard sistem |
| Penyematan sijil (pinning) | **Tidak dalam versi 1.** Jika sijil pelayan bertukar dan pin tidak sepadan, semua telefon berhenti bersambung sehingga aplikasi dikemas kini. Pertimbangkan kemudian dengan kunci awam sandaran dan pelan putaran yang dipersetujui |

### 5.2 Ikatan telefon dan pembatalan

- Satu akaun, satu pemasangan (ADA). Dua ikatan untuk satu orang ialah tanda log masuk dikongsi.
- Cara membatalkan (ADA): lepaskan ikatan di skrin Pengguna (token telefon lama tamat); "Tamatkan
  token" di *Aplikasi Telefon › Peranti* (`POST /api/mobile/devices/{id}/revoke`, ikatan kekal);
  gantung akaun; tukar kata laluan; gantung `AppClient` (semua telefon binaan itu); naikkan
  `minVersion` (paksa kemas kini); suis utama MATI (semua token ditolak serta-merta, tanpa
  ditamatkan).
- Telefon hilang: pentadbir lepaskan ikatan dan tamatkan token; staf tukar kata laluan dari web.

### 5.3 Lokasi palsu, telefon root / jailbreak

| Lapisan | Status | Tindakan |
|---|---|---|
| Bendera lokasi palsu dari sistem (`isMock`) | pelayan **ADA** (`fake_gps`); aplikasi hantar dari Android `isMocked` dan saluran natif iOS | ditanda, tidak ditolak |
| Perjalanan mustahil antara dua punch | **ADA** (lalai 200 km/j, selepas ditolak ketepatan) | ditanda |
| Koordinat sama hingga digit terakhir merentas hari | **ADA** | ditanda |
| Ketepatan lemah / tiada GPS | **ADA** (`gps_low_accuracy`) | ditanda |
| Telefon root / jailbreak | **CADANGAN**: semakan heuristik di telefon dilaporkan sebagai isyarat, bukan sekatan | pakej pengesan boleh dipintas; jangan sekat staf berdasarkan ini sahaja |
| Integriti peranti | **CADANGAN fasa 2** (5.4) | ditanda `device_untrusted` |
| Swafoto | **ADA**, MATI | bukti tambahan jika anda hidupkan |

### 5.4 Semakan integriti (fasa 2)

- **Android dengan Google: Play Integrity API.** Ia menyemak bahawa permintaan datang dari aplikasi
  asli *"installed by Google Play, running on a genuine and certified Android-powered device"*;
  lalai *"up to 10,000 total requests per day across all installs"*, boleh dipohon naik; Google
  mencadangkan ia digunakan bersama isyarat lain, dan keputusan diperiksa di pelayan
  (developer.android.com/google/play/integrity/overview, 1 Jan 2027). Untuk 5,000 staf yang punch dua
  kali sehari, 10,000 sehari akan dicapai: guna hanya pada punch yang sudah meragukan, atau mohon had
  lebih tinggi.
- **Huawei tanpa Google:** Play Integrity tidak dijangka berfungsi (ia bergantung pada Google Play).
  Pilihan Huawei sendiri: sila semak dokumentasi Huawei.
- **iPhone:** App Attest. Sila semak dokumentasi Apple; tidak dibaca hari ini.

### 5.5 Yang pelayan mesti terus kuatkuasakan, apa pun aplikasinya

Semua ini **ADA** dan tidak boleh dilonggarkan kerana aplikasi "sudah menyemak":

1. Token disemak pada setiap permintaan: hash, tamat tempoh, putaran, cap kata laluan, ikatan
   pemasangan, status akaun dan peranan, klien aktif, suis aplikasi (`checkHolder`).
2. Token hanya pada laluan layan diri (`appPathAllowed`); token `approver` (G2) hanya pada senarai
   laluan kelulusan yang tepat, dengan kebenaran peranan.
3. Id staf dari token, tidak pernah dari permintaan.
4. Jarak, ketepatan, masa, pendua, perjalanan mustahil dan koordinat berulang dikira di pelayan.
5. Punch luar talian sentiasa ditanda; punch dalam tempoh gaji dikunci tidak dikira.
6. Had kadar setiap akaun untuk punch (30 seminit) dan setiap alamat.
7. Larangan memutuskan permohonan sendiri (**perlu ditambah untuk justifikasi**, G2).
8. Kandungan push minimum; push hanya ke telefon yang terikat sekarang.
9. Swafoto: jenis dari bait, metadata dibuang, disulitkan, akses dilog, dipadam ikut tempoh simpan.
10. Muat naik: jenis dari bait (PDF/PNG/JPEG/WEBP), saiz maksimum, hanya semasa permohonan masih
    menunggu.
11. Kunci log masuk dikongsi antara web dan aplikasi.
12. `Client ID` tidak dianggap rahsia (ia boleh diekstrak dari fail pemasangan).

---

## 6. Privasi

**Peraturan dokumen ini:** tiada keperluan undang-undang dinyatakan di sini, kerana tiada sumber
undang-undang rasmi dibaca hari ini. `docs/rancangan-setara-infotech.md` bahagian 6.10 mengandungi
bacaan Akta A1727 dari sesi lebih awal; ia **tidak** disemak semula hari ini dan tidak dijadikan asas.
Setiap perkara undang-undang di bawah: **perlu disahkan oleh pemilik / penasihat undang-undang.**

### 6.1 Data yang aplikasi kumpul

| Data | Bila | Di mana disimpan | Tempoh simpan dalam kod |
|---|---|---|---|
| Koordinat, ketepatan, bendera lokasi palsu | setiap punch sahaja | `punches`, `app_punches` | **tiada tempoh dalam kod** (kekal bersama punch). Keputusan K6 |
| Masa telefon, masa sejak but | setiap punch | `app_punches` | kekal bersama punch |
| Swafoto | jika anda hidupkan; setiap punch, pilihan | fail disulitkan, `STORAGE_DIR/selfies` | lalai 90 hari (7–365), dipadam walaupun ciri dimatikan |
| Foto resit dan dokumen cuti | semasa staf melampirkan | storan lampiran | ikut rekod permohonan; EXIF **tidak** dibuang di pelayan hari ini (G7) |
| Nama / model peranti, platform, versi aplikasi, alamat IP | log masuk dan penggunaan | `app_tokens` | baris token kekal selepas dibatalkan (tiada pembersihan dalam kod) |
| Token push | jika push hidup | `push_devices`, disulitkan | dibuang semasa log keluar atau bila penyedia menolaknya |
| Data ranap | jika anda pilih penyedia pihak ketiga | penyedia itu | Crashlytics: 90 hari (firebase.google.com/support/privacy, 1 Jan 2027) |

### 6.2 Keputusan anda di bawah dasar PDPA organisasi

| # | Soalan | Status hari ini |
|---|---|---|
| P1 | Adakah punch dari aplikasi dengan lokasi dibenarkan, untuk siapa, dan dengan notis apa? | MATI; dibenarkan ikut orang (`allowAppCheckIn`) |
| P2 | Radius dan ketepatan GPS setiap lokasi; siapa menyemak punch bertanda dan dalam berapa hari | lalai 200 m dan 100 m |
| P3 | Swafoto: hidup atau tidak; tempoh simpan; siapa boleh melihat (kebenaran "Lihat Swafoto") | MATI |
| P4 | Alternatif bagi staf yang tidak mahu menggunakan telefon sendiri (terminal sedia ada) | terminal ada |
| P5 | Tempoh simpan koordinat punch | tiada tempoh dalam kod |
| P6 | Penggunaan pihak ketiga yang memproses data di luar organisasi: Google (FCM), Apple (APNs), Huawei (Push Kit), dan penyedia laporan ranap. Firebase menyatakan perkhidmatan global *"could process data at any of the Google Cloud Platform locations"* | push MATI |
| P7 | Notis privasi dalam aplikasi (Melayu dan Inggeris) dan URL dasar privasi awam | belum ada |
| P8 | Telefon peribadi staf atau telefon milik hospital | belum diputuskan |

Status undang-undang setiap perkara di atas (contoh sama ada foto atau lokasi ialah data sensitif,
keperluan persetujuan, pemindahan ke luar Malaysia, tempoh simpan): **perlu disahkan oleh pemilik /
penasihat undang-undang.**

### 6.3 Langkah reka bentuk yang dicadangkan, apa pun keputusan undang-undang

- Lokasi hanya semasa punch; tiada kebenaran lokasi latar belakang.
- Notis ringkas sebelum permintaan kebenaran lokasi dan kamera pertama.
- Push tanpa nama, amaun atau sebab (ADA).
- Buang EXIF pada semua foto (telefon dan pelayan).
- Tiada SDK analitik atau iklan dalam versi 1.
- Borang Data safety Google Play dan label privasi Apple diisi sama dengan dasar privasi anda.

---

## 7. Anggaran usaha (hari bekerja)

| Fasa | Isi | Rendah | Tinggi |
|---|---|---|---|
| **A. Jurang pelayan** | G1 2FA (1–2); G2 token penyelia, senarai laluan, "menunggu saya", larangan justifikasi sendiri (3–4); G3 jadual (1); G4 peti notifikasi dan G12 push penyelia (2–3); G5 terjemahan dan `messageKey` (2–3); G6 utama dan had ikut akaun (1–2); G7 EXIF (1); G9 kod QR (1); ujian dan dokumen (1–2) | 13 | 19 |
| **B. Android (Google)** | rangka projek dan seni bina (4–5); log masuk, 2FA, ikatan, token (4–5); Utama, punch, lokasi, baris gilir luar talian, swafoto pilihan (8–10); kehadiran dan justifikasi (3–4); cuti, lebih masa, tuntutan, perbelanjaan, kamera, muat naik (7–9); slip gaji (2–3); pengumuman, notifikasi, push FCM (3–4); profil, bahasa, terjemahan (2–3); kelulusan penyelia (4–5); kemasan dan kebolehcapaian (1–2) | 38 | 50 |
| **C. Huawei tanpa Google** | perisa `hms`, Huawei Push Kit, LocationManager, ujian pada telefon Huawei, pakej AppGallery | 6 | 10 |
| **D. iPhone** | tandatangan dan profil, APNs, saluran natif (masa sejak but, lokasi simulasi), Keychain, teks kebenaran, manifest privasi, penyesuaian skrin | 10 | 15 |
| **E. Ujian** | senarai telefon, senario luar talian, masa diubah, lokasi palsu, ujian keselamatan token, perintis UAT 1–2 jabatan | 12 | 18 |
| **F. Keluaran gedung** | penyenaraian, tangkapan skrin, Data safety, label privasi, akaun demo, pembetulan selepas semakan (tiga gedung) | 5 | 8 |
| **Jumlah** | | **84** | **120** |

Andaian:

1. Seorang pembangun Flutter berpengalaman sepenuh masa; kerja pelayan oleh pembangun sistem sedia
   ada secara separuh masa (fasa A boleh berjalan selari dengan permulaan fasa B).
2. Reka bentuk skrin mengikut skrin web Saya sedia ada; tiada pereka grafik berasingan.
3. Dua bahasa sahaja (Melayu, Inggeris). Tiada kiosk, padanan muka atau lokasi latar belakang.
4. Keputusan pemilik dijawab dalam 2 hari bekerja; telefon ujian dan akaun gedung tersedia sebelum
   fasa memerlukannya; pelayan ujian dengan HTTPS awam tersedia dari hari pertama.
5. Paling banyak satu penolakan semakan bagi setiap gedung.
6. **Masa menunggu tidak dikira sebagai usaha:** semakan gedung, pengesahan akaun organisasi,
   pengeluaran D-U-N-S, dan (jika akaun Google peribadi selepas 13 Nov 2023) ujian tertutup 12 penguji
   selama 14 hari berturut-turut.
7. Anggaran ini tidak termasuk kos wang (gaji pembangun, Mac, perkhidmatan binaan).

---

## 8. Apa pemilik perlu sediakan atau putuskan

### 8.1 Akaun dan yuran (hanya dari halaman rasmi, dibaca 1 Jan 2027)

| Perkara | Yuran | Syarat penting | Sumber |
|---|---|---|---|
| Google Play Console | *"US$25 one-time registration fee"* | Akaun organisasi memerlukan D-U-N-S; halaman Google menyatakan permohonan melalui Dun & Bradstreet percuma; akaun organisasi wajib untuk perkhidmatan tertentu termasuk *health apps* (sama ada aplikasi HR hospital termasuk: sila semak) | support.google.com/googleplay/android-developer/answer/6112435 dan /answer/13634885 |
| Apple Developer Program | *"99 USD per membership year"*, harga boleh berbeza ikut wilayah dalam mata wang tempatan | Entiti sah, D-U-N-S (kecuali entiti kerajaan), laman web awam dengan domain organisasi, e-mel kerja domain itu, Apple Account dengan 2FA, orang yang berkuasa mengikat organisasi. Pengecualian yuran boleh dipohon oleh badan bukan untung, institusi pendidikan bertauliah atau entiti kerajaan yang memenuhi syarat | developer.apple.com/programs/enroll |
| Apple Developer Enterprise Program | *"299 USD per membership year"* | 100 pekerja atau lebih; tidak disyorkan | developer.apple.com/programs/enterprise |
| Huawei AppGallery Connect | **sila semak** (halaman pendaftaran tidak memaparkan kandungan semasa dibaca; halaman AppGallery tidak menyebut yuran) | HUAWEI ID dan pengesahan; pautan dasar privasi semasa keluaran | developer.huawei.com/consumer/en/appgallery |

### 8.2 Mac atau perkhidmatan binaan awan (untuk iPhone)

- Aplikasi iPhone mesti dibina dengan **Xcode 26 dan SDK iOS 26** (sejak 28 Apr 2026). Halaman Xcode
  menerangkan kerja *"all from your Mac"*. Jadi perlu Mac sendiri, atau perkhidmatan awan dengan
  mesin macOS.
- **Xcode Cloud:** keahlian Apple Developer Program termasuk *"25 compute hours per month"*; pelan
  tambahan US$49.99 sebulan (100 jam), US$99.99 (250 jam), US$399.99 (1,000 jam)
  (developer.apple.com/xcode-cloud, 1 Jan 2027). Sokongan untuk projek Flutter: sila semak (biasanya
  perlu skrip tambahan).
- **Codemagic:** *"250 free macOS M2 minutes / month"* untuk individu; bayar ikut guna Mac mini M2
  $0.095 seminit; halaman tidak menyatakan kod mata wang (codemagic.io/pricing, 1 Jan 2027).

### 8.3 Senarai semak pemilik

| # | Perkara | Untuk |
|---|---|---|
| S1 | Akaun Google Play Console (disyorkan akaun **organisasi**, dengan D-U-N-S) | fasa B |
| S2 | Akaun Huawei AppGallery Connect (disahkan) | fasa C |
| S3 | Akaun Apple Developer Program (organisasi) | fasa D |
| S4 | Mac, atau langganan perkhidmatan binaan awan | fasa D |
| S5 | Nama aplikasi (Melayu dan Inggeris), ikon (sekurang-kurangnya 1024 × 1024), warna jenama | fasa B |
| S6 | URL dasar privasi awam (diperlukan Google, Apple dan Huawei) | sebelum gedung |
| S7 | Telefon ujian: satu Android dengan Google (baharu), satu Android murah/lama, **satu Huawei tanpa perkhidmatan Google**, satu iPhone | fasa B–D |
| S8 | Kunci push: FCM (`projectId`, `clientEmail`, `privateKey` akaun servis), APNs (`teamId`, `keyId`, `bundleId`, kunci `.p8`, sandbox atau tidak), Huawei (`appId`, `clientSecret`) | sebelum push dihidupkan |
| S9 | Dasar lokasi: koordinat dan radius setiap lokasi kerja, had ketepatan, had umur luar talian, siapa menyemak punch bertanda | perintis |
| S10 | Alamat HTTPS awam pelayan yang boleh dicapai dari telefon (bukan alamat LAN sahaja), dengan sijil sah; `client_max_body_size` nginx sekurang-kurangnya 10 MB (panduan pasang sudah menyebutnya) | fasa B |
| S11 | Pelayan ujian / demo dan akaun demo untuk penyemak gedung | fasa F |
| S12 | Siapa menyokong pengguna: siapa melepaskan ikatan telefon (kebenaran `unbind`), set semula kata laluan, waktu sokongan, soalan lazim | perintis |
| S13 | Senarai staf perintis (5–10 orang, 1–2 jabatan) | perintis |

### 8.4 Keputusan yang diperlukan

| # | Soalan |
|---|---|
| K1 | Satu aplikasi untuk banyak pelanggan (sambung melalui kod QR) atau binaan khas untuk hospital ini sahaja? |
| K2 | Adakah staf biasa juga perlu 2FA, atau ikatan telefon sudah memadai? |
| K3 | Adakah penyelia (akaun admin) dibenarkan menggunakan aplikasi untuk kelulusan, dengan 2FA dan token terhad? |
| K4 | Edaran: Play awam, atau aplikasi peribadi untuk telefon hospital (EMM)? Pilih sebelum keluaran pertama |
| K5 | Telefon peribadi staf atau telefon milik hospital? |
| K6 | Tempoh simpan koordinat punch |
| K7 | Swafoto hidup atau MATI |
| K8 | Laporan ranap: pelayan sendiri, pihak ketiga, atau tiada |
| K9 | Versi Android dan iOS minimum yang disokong (selepas melihat telefon staf) |
| K10 | Tempoh kunci aplikasi, dan sama ada tangkapan skrin slip gaji disekat |
| K11 | Siapa menyemak punch bertanda, dan dalam berapa lama |
| K12 | Pelayan dan akaun demo untuk penyemak Apple, Google dan Huawei |

---

## 9. Risiko dan rancangan berfasa

### 9.1 Risiko

| # | Risiko | Kesan | Langkah |
|---|---|---|---|
| R1 | Ramai telefon berkongsi satu alamat IP di Wi-Fi hospital | had 300 seminit dicapai semasa pertukaran syif; staf dapat `429` | G6 (had ikut akaun, panggilan Utama tunggal), tiada tinjauan berkala |
| R2 | GPS lemah dalam bangunan; setiap punch luar talian ditanda | banyak rekod bermasalah untuk penyelia | perintis dahulu; laras radius dan ketepatan; laporan bilangan punch bertanda |
| R3 | Huawei tanpa Google: lokasi dan push berbeza | punch tanpa koordinat, push tidak sampai | perisa `hms`, ujian pada telefon Huawei sebenar sebelum AppGallery |
| R4 | Penggunaan semula token segar semula yang ketat | staf terpaksa log masuk semula bila rangkaian terputus semasa segar semula | mesej jelas; satu segar semula pada satu masa; tulis token sebelum guna |
| R5 | Tukar telefon / pasang semula | beban sokongan untuk melepaskan ikatan | S12; prosedur bertulis; iPhone Keychain diuji (4.9) |
| R6 | Akaun admin di telefon | permukaan serangan lebih besar | G1 + G2: 2FA, token terhad kepada laluan kelulusan, keputusan K3 |
| R7 | Penolakan gedung | kelewatan | akaun demo, teks kebenaran yang jelas, borang privasi lengkap |
| R8 | Push belum pernah diuji dengan pelayan FCM / APNs / Huawei sebenar (`docs/roadmap.md`, Agent 5 butir 6) | push tidak sampai pada hari pertama | uji pada pelayan ujian dengan kunci sebenar sebelum perintis |
| R9 | Ujian `test-mobile-punch` bergantung pada waktu (gagal sebelum subuh; `docs/laporan-raptai-5jan.md`) | suite gagal palsu, perubahan sebenar terlepas | betulkan ujian (jam tetap) dalam fasa A |
| R10 | Mesej punch dan penolakan dalam Melayu sahaja | pengguna Inggeris melihat Melayu | G5, G15 |
| R11 | Lokasi palsu di iPhone tidak dikesan oleh pakej lokasi | lebih sukar mengesan penipuan | saluran natif `isSimulatedBySoftware`; heuristik pelayan |
| R12 | Staf hanya ada satu lokasi kerja | staf berbilang tapak sentiasa `outside_geofence` | dasar sementara; jadual lokasi staf kemudian |
| R13 | Justifikasi sendiri boleh diputuskan oleh penyelia | keputusan berkepentingan sendiri | betulkan dalam G2 sebelum kelulusan aplikasi |
| R14 | Ketidakpastian undang-undang (lokasi, foto, pihak ketiga) | kelewatan atau perubahan reka bentuk | bahagian 6, nasihat undang-undang awal |
| R15 | Tiada Mac atau pembangun iOS | fasa D tertangguh | S4 awal |
| R16 | Punch ke tempoh gaji yang dikunci tidak dikira | staf keliru | mesej jelas dalam aplikasi (sudah ada dalam `messages`) |

### 9.2 Rancangan berfasa

| Fasa | Isi | Keluar fasa bila |
|---|---|---|
| **0. Keputusan dan akaun** | K1–K12, S1–S13 dimulakan; nasihat undang-undang (bahagian 6) | akaun Google sedia, dasar lokasi dipersetujui |
| **1. Jurang pelayan (A)** | G1–G9, G12, G15, pembetulan R9 dan R13, pada cawangan tempatan; migrasi tambah sahaja (jadual notifikasi); API kekal MATI | suite penuh lulus; dokumen API dikemas kini |
| **2. Android (B)** | aplikasi staf, kemudian kelulusan penyelia; ujian dalaman Google Play; **pelayan ujian sahaja, bukan produksi** | semua senario bahagian 4.11 lulus pada telefon sebenar |
| **3. Perintis di produksi** | menghidupkan API dengan selamat (9.3) | 2 minggu tanpa isu menyekat; bilangan punch bertanda difahami |
| **4. Huawei (C)** | perisa `hms`, AppGallery | punch dan push berfungsi pada telefon Huawei tanpa Google |
| **5. iPhone (D)** | TestFlight, kemudian App Store atau aplikasi tersuai | perintis iPhone lulus |
| **6. Lanjutan** | integriti peranti (G10), PDF slip (G11), skrin layan diri lain, kiosk | ikut keputusan |

### 9.3 Menghidupkan API telefon di produksi dengan selamat

1. **Sandaran** pangkalan data dan storan; pasang versi pelayan dengan jurang fasa 1 mengikut panduan
   pasang (migrasi mengikut turutan, terjemahan `--tambah-sahaja`, semakan kiraan label).
2. Sahkan alamat HTTPS awam, sijil sah, dan `client_max_body_size` nginx.
3. Sahkan `TRUSTED_PROXY_IPS` sepadan dengan proksi di hadapan pelayan, supaya had kadar dan log
   melihat alamat telefon sebenar, bukan alamat proksi.
4. Cipta `AppClient` untuk binaan Android (dan kemudian Huawei, iOS) dengan `minVersion`.
5. Tetapkan koordinat dan radius lokasi kerja bagi jabatan perintis.
6. Hidupkan *Hidupkan aplikasi telefon* dengan **swafoto MATI dan push MATI**.
7. Tandakan *Benarkan check-in melalui app* untuk 5–10 staf perintis sahaja.
8. Pantau setiap hari: *Aplikasi Telefon › Punch* (bertanda / tidak), *Rekod Bermasalah*, log aktiviti
   (`mobile.login`, `mobile.device_refused`, `mobile.refresh_reused`), dan bandingkan dengan imbasan
   terminal staf yang sama.
9. Hidupkan push selepas kunci penyedia diuji pada pelayan ujian; satu penyedia pada satu masa.
10. Luaskan ikut jabatan.
11. **Undur:** suis utama MATI menolak semua token serta-merta tanpa memadam data; atau gantung
    `AppClient`; atau naikkan `minVersion`. Punch yang sudah direkod kekal dan boleh disemak.

---

## Lampiran A: Halaman rasmi yang dibaca pada 1 Januari 2027

| URL | Digunakan untuk |
|---|---|
| https://support.google.com/googleplay/android-developer/answer/6112435 | yuran Google Play US$25 sekali |
| https://support.google.com/googleplay/android-developer/answer/13634885 | akaun peribadi / organisasi, D-U-N-S |
| https://support.google.com/googleplay/android-developer/answer/14151465 | 12 penguji, 14 hari (akaun peribadi selepas 13 Nov 2023) |
| https://support.google.com/googleplay/android-developer/answer/9845334 | had ujian dalaman, tertutup, terbuka |
| https://support.google.com/googleplay/android-developer/answer/6145139 | aplikasi peribadi managed Google Play |
| https://support.google.com/googleplay/android-developer/answer/11926878 | sasaran API 36 |
| https://support.google.com/googleplay/android-developer/answer/10787469 | Data safety, dasar privasi |
| https://support.google.com/googleplay/android-developer/answer/14115180 | dasar kebenaran foto |
| https://developer.android.com/google/play/integrity/overview | Play Integrity, had 10,000 sehari |
| https://developer.apple.com/programs/ | yuran Apple (mata wang tidak dinyatakan di halaman ini) |
| https://developer.apple.com/programs/enroll/ | 99 USD setahun, syarat organisasi, pengecualian yuran |
| https://developer.apple.com/programs/enterprise/ | Enterprise 299 USD, 100 pekerja |
| https://developer.apple.com/testflight/ | had TestFlight |
| https://developer.apple.com/custom-apps/ | aplikasi tersuai peribadi |
| https://developer.apple.com/app-store/app-privacy-details/ | label privasi, dasar privasi wajib |
| https://developer.apple.com/news/upcoming-requirements/ | Xcode 26 / SDK iOS 26, iOS 13 minimum, sebab API |
| https://developer.apple.com/xcode/ | Xcode di Mac |
| https://developer.apple.com/xcode-cloud/ | 25 jam sebulan, harga pelan |
| https://developer.huawei.com/consumer/en/appgallery/ | langkah AppGallery, pautan dasar privasi |
| https://developer.huawei.com/consumer/en/doc/start/registration-and-verification-0000001053628148 | **tiada kandungan dipaparkan**; yuran Huawei tidak diketahui |
| https://firebase.google.com/support/privacy | data Crashlytics dan FCM |
| https://docs.flutter.dev/release/upgrade | saluran stable |
| https://pub.dev/packages/geolocator | LocationManager bila tiada Fused, kebenaran |
| https://pub.dev/packages/geolocator_android | pelaksanaan Android rasmi |
| https://pub.dev/documentation/geolocator_platform_interface/latest/geolocator_platform_interface/Position-class.html | `isMocked` (Android) |
| https://pub.dev/packages/huawei_push | penerbit developer.huawei.com, versi |
| https://pub.dev/packages/flutter_secure_storage | Keychain / penyulitan Android, amaran sandaran |
| https://pub.dev/packages/local_auth | pengesahan di peranti, platform |
| https://pub.dev/packages/drift | pangkalan data tempatan |
| https://codemagic.io/pricing/ | harga binaan macOS |

Tidak dibuka: kwsp.gov.my. Tiada sekatan laman dipintas.

## Lampiran B: Fail sistem yang menjadi asas

`apps/server/src/routes/mobile.ts`, `apps/server/src/mobile/tokens.ts`, `punch.ts`, `push.ts`,
`selfie.ts`, `settings.ts`, `apps/server/prisma/migrations/019-api-telefon.sql`,
`apps/server/prisma/schema.prisma`, `apps/server/API-APLIKASI-TELEFON.md`,
`apps/server/src/routes/self.ts`, `self-requests.ts`, `profile.ts`, `approvals.ts`, `alerts.ts`,
`translations.ts`, `justifications.ts`, `leave.ts`, `overtime.ts`, `claims.ts`,
`staff-records/announcements.ts`, `apps/server/src/hr/requests/*`, `apps/server/src/auth/*`,
`apps/server/src/http.ts`, `apps/server/src/app.ts`, `scripts/test-mobile-punch.mts`,
`test-mobile-tokens.mts`, `test-mobile-push.mts`, `test-mobile-selfie.mts`,
`apps/web/src/pages/self/*`, `apps/web/src/lib/self-api.ts`, `apps/web/src/lib/api.ts`,
`apps/web/src/lib/message-labels.ts`, `packages/shared/src/labels.ts`, `docs/roadmap.md`,
`docs/rancangan-setara-infotech.md`, `docs/laporan-raptai-5jan.md`.
