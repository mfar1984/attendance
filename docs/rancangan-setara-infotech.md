# Rancangan: menjadikan Attendance setara modul HRMS biasa

Disediakan 30 Disember 2026, berdasarkan kod pada `main` (`1344236`) dan perubahan sidebar yang
belum di-commit. **Rancangan sahaja. Tiada kod, tiada migrasi pangkalan data.**

Setiap bahagian menyatakan: apa yang sudah ada (disemak dalam kod, dengan nama fail), apa yang
belum ada, perubahan pangkalan data yang diperlukan, anggaran saiz (kecil / sederhana / besar),
dan risiko.

Saiz dianggarkan begini: **kecil** = satu skrin atau satu laluan API, beberapa hari;
**sederhana** = beberapa skrin dengan logik baharu, 1–3 minggu; **besar** = modul baharu atau
apa-apa yang mesti betul dari segi undang-undang, lebih sebulan termasuk pengesahan.

---

## Perkara segera: sebelum apa-apa yang lain

Tiga perkara dalam modul gaji sekarang memberi angka yang **tidak akan sepadan dengan penyata
rasmi**. Ia bukan ciri baharu. Ia jurang dalam apa yang sudah ada.

1. **LINDUNG 24 Jam tidak dipotong.** Menurut siaran media rasmi PERKESO bertarikh 1 Jun 2026,
   skim ini berkuat kuasa mulai 1 Jun 2026 di bawah Akta 4, caruman **ditanggung sepenuhnya oleh
   pekerja** pada **0.75% gaji bulanan** untuk permulaan, tertakluk siling gaji RM6,000, dan
   majikan bertanggungjawab memotong gaji dan membayarnya kepada PERKESO setiap bulan.
   `apps/server/src/hr/payroll.ts` hanya ada KWSP, PERKESO (Akta 4 biasa) dan SIP. Setiap slip gaji
   bagi tempoh selepas 1 Jun 2026 yang dijana sistem ini kurang satu potongan.
2. **PERKESO dan SIP dikira sebagai peratus, bukan jadual.** Kod sendiri menyatakannya
   (`payroll.ts`, komen pembukaan): caruman sebenar ialah jumlah tetap ikut julat gaji dalam
   Jadual Ketiga Akta 4 dan Jadual Kedua Akta 800. Peratus itu hampir, tetapi tidak sepadan ke sen.
3. **KWSP juga dikira sebagai peratus ke sen** (`computePayslip`, `epfWages * rate / 100`).
   Jadual Ketiga Akta KWSP 1991 memberi jumlah ikut julat gaji. Kod juga tiada kategori umur
   (60 tahun ke atas) atau warganegara, yang mempunyai kadar berbeza dalam jadual itu.

Kadar dalam `STATUTORY_DEFAULTS` disimpan sebagai tetapan yang boleh diubah, dan ada bendera
`ratesReviewed` yang belum ditanda. Skrin tetapan gaji sudah memberi amaran. Tetapi amaran itu
tidak menyebut LINDUNG 24 Jam, sebab skim itu lebih baharu daripada kod.

**Keputusan untuk anda:** jika gaji sebenar sudah diproses dengan sistem ini untuk tempoh
Jun–Disember 2026, potongan LINDUNG 24 Jam yang tertinggal perlu diselesaikan dengan PERKESO.
Jika belum digunakan untuk gaji sebenar, cukup betulkan sebelum digunakan.

---

## 1. Permohonan layan-diri staf, cuti separuh hari, prorata

### Sudah ada

- `apps/server/src/routes/self.ts`, laluan `/api/saya/*`, tanpa kebenaran skrin. Staff id
  **tidak pernah** diambil dari permintaan; ia diambil dari sesi. Ini asas yang betul.
  - `GET /api/saya/kehadiran` dan `/kehadiran/ringkasan`: kehadiran sendiri.
  - `GET` dan `POST /api/saya/justifikasi`: staf boleh **menghantar** alasan lewat/tidak hadir.
  - `GET /api/saya/permohonan`: senarai cuti, lebih masa, tuntutan dan perbelanjaan sendiri,
    **baca sahaja**. Komen dalam kod menyatakan sebabnya: menghantar dari sini akan menyalin
    peraturan cuti dari `routes/leave.ts`.
  - `GET /api/saya/tetapan`.
- Cuti: kelayakan ikut tempoh perkhidmatan (tiga julat: bawah 2 tahun, 2–5, lebih 5) dan bawa
  ke hadapan dengan had (`entitlementFor` dalam `routes/leave.ts`). Sebut harga baki sebelum
  menghantar (`GET /api/leave-requests/quote`).
- Lebih masa dan tuntutan ada aliran kelulusan berperingkat (`hr/approval.ts`,
  `HrApprovalLevel`).

### Belum ada

- **Staf tidak boleh menghantar cuti, lebih masa atau tuntutan sendiri.** `POST
  /api/leave-requests` memerlukan `schedule.leave: create`, iaitu kebenaran pentadbir. Sekarang
  pentadbir menghantar bagi pihak staf.
- **Tiada skrin web layan-diri** selain Profil Saya. `/api/saya/*` ditulis untuk aplikasi
  Android yang belum wujud (lihat bahagian 2).
- **Cuti separuh hari:** `LeaveRequest.days` ialah `Int`. Tiada sesi pagi/petang.
- **Prorata:** staf yang masuk bulan Oktober mendapat kelayakan setahun penuh
  (`serviceYearsAt` memulangkan 0, julat pertama penuh). Tiada prorata untuk staf yang berhenti.

### Cadangan

- Pisahkan peraturan cuti dari `routes/leave.ts` ke `hr/leave.ts` (seperti `hr/claim.ts` dan
  `hr/overtime.ts` yang sudah wujud), kemudian panggil dari dua tempat: laluan pentadbir dan
  `POST /api/saya/permohonan/cuti`. Sama untuk lebih masa dan tuntutan. Ini mengelakkan dua
  salinan peraturan, iaitu kebimbangan dalam komen kod itu sendiri.
- Skrin web "Permohonan Saya" untuk staf yang log masuk tanpa kebenaran pentadbir: senarai,
  borang cuti / lebih masa / tuntutan, muat naik resit (laluan resit sudah ada,
  `routes/hr-receipts.ts`).
- Separuh hari: `days` jadi perpuluhan, tambah `session` (`full` / `am` / `pm`) pada hari
  pertama dan terakhir. Kiraan baki, laporan bulanan dan potongan gaji semua membaca `days`, jadi
  semuanya mesti diuji semula.
- Prorata: pilihan per jenis cuti (`prorata: none | join | joinAndLeave`), dibundarkan mengikut
  peraturan yang syarikat pilih (ke bawah ke 0.5 hari ialah amalan biasa, tetapi ini keputusan
  HR, bukan undang-undang yang saya sahkan).

### Perubahan pangkalan data

- `leave_requests.days` → `DECIMAL(5,1)`; tambah `startSession`, `endSession`.
- `leave_types.prorataMode`, `leave_types.prorataRounding`.
- `staff.leaveDate` (tarikh berhenti) jika prorata untuk yang berhenti dikehendaki.

### Saiz dan risiko

- Layan-diri (API + skrin): **sederhana**. Risiko rendah, kerana skop staf id sudah betul.
- Separuh hari: **sederhana**. Risiko sederhana: `days` dibaca di banyak tempat (baki, roster,
  laporan, potongan gaji kehadiran). Perlu ujian penuh.
- Prorata: **kecil**. Risiko rendah, tetapi mengubah baki staf sedia ada pada hari ia
  dihidupkan. Perlu tarikh mula yang jelas.

---

## 2. Punch masuk melalui telefon (GPS, geofence, muka, luar talian, kiosk)

### Sudah ada

Lebih banyak dari yang dijangka. Kerangka data sudah disediakan:

- `Punch.latitude`, `Punch.longitude`, `Punch.distanceM` (skema), dan `PunchSource.app` dalam
  `packages/shared/src/enums.ts`.
- `ExceptionKind.outsideGeofence` (`outside_geofence`), dengan label dan warna di skrin Rekod
  Bermasalah.
- `Location.latitude`, `longitude`, `geofenceRadiusM` (lalai 200 m, 20–5000), dengan peta di
  skrin Jabatan & Lokasi (`components/LocationMap.tsx`).
- `AppClient` (skema) dan skrin pendaftarannya di Tetapan › Pengguna (`routes/settings.ts`):
  daftar aplikasi, `clientId`, rahsia, versi minimum.
- `UserAccount.allowAppCheckIn`: kebenaran punch dari aplikasi, per akaun, ditetapkan di skrin
  Pengguna dan direkod dalam log audit.
- `UserAccount.boundDeviceId` dan `boundDeviceAt`: satu akaun diikat kepada satu telefon, dengan
  pilihan "set semula ikatan peranti" di skrin Pengguna (`resetDeviceBinding`).
- `/api/saya/*` sudah direka untuk telefon.

### Belum ada

- **Tiada projek aplikasi telefon.** `apps/` hanya ada `agent`, `server`, `web`.
- **Log masuk hanya melalui cookie** (`auth/plugin.ts`). `AppClient` didaftar tetapi tiada
  aliran token yang menggunakannya. `allowAppCheckIn` dan `boundDeviceId` disimpan tetapi belum
  disemak oleh mana-mana laluan, kerana laluan punch belum wujud.
- **Tiada laluan untuk menerima punch dari telefon.** Tiada kod yang mencipta `Punch` dengan
  `source: 'app'`. `outside_geofence` ditakrif tetapi tiada kod yang menaikkannya.
- Tiada pengesahan muka di telefon, tiada baris gilir luar talian, tiada mod kiosk.

### Cadangan

1. **Token untuk aplikasi**: `POST /api/app/token` (AppClient + nama pengguna/kata laluan + 2FA
   jika dihidupkan) memberi token akses pendek dan token segar semula, disimpan dicincang seperti
   `Session`. Middleware yang sama menerima cookie atau `Authorization: Bearer`.
2. **`POST /api/saya/punch`**: menerima masa peranti, koordinat, ketepatan GPS, dan id unik
   punch (untuk luar talian). Pelayan mengira `distanceM` ke lokasi staf, menyimpan punch, dan
   menaikkan `outside_geofence` jika di luar radius, **tanpa menolak punch itu**. Menolak di
   telefon menyebabkan staf tidak boleh merekod langsung bila GPS lemah; pengecualian
   membolehkan penyelia memutuskan.
3. **Luar talian**: telefon menyimpan punch dengan id unik dan masa peranti, hantar bila ada
   rangkaian. Pelayan menolak id berulang (sama seperti `RawEvent.eventKey`). Hanyutan jam
   peranti direkod seperti `deviceDriftS`.
4. **Muka**: dua pilihan, perlu keputusan anda.
   - (a) Swafoto disimpan bersama punch, disemak manusia bila perlu. Murah, tiada biometrik
     di pelayan.
   - (b) Padanan muka sebenar. Memerlukan model di peranti atau perkhidmatan luar. Sejak
     pindaan Akta A1727, **data biometrik ialah data peribadi sensitif** di bawah Akta 709. Besar
     dan berisiko. Lihat 6.6 dan 6.10.
5. **Kiosk**: tablet di lokasi, log masuk sebagai peranti (bukan staf), staf pilih nama +
   PIN atau imbas kod QR. Boleh guna semula `Device` dengan `vendor: 'kiosk'`.
6. **Aplikasi**: Flutter, Android dahulu kemudian iOS. Butiran penuh di **bahagian 6**.

### Perubahan pangkalan data

- `app_tokens` (cincangan token, akaun, AppClient, tamat tempoh, peranti).
- `punches.clientPunchId` (unik per staf), `punches.accuracyM`, `punches.photoPath`.
- Kebenaran punch per staf **tidak perlu medan baharu**: `UserAccount.allowAppCheckIn` sudah ada.
- Pilihan (b) untuk muka: jadual templat muka, dengan penyulitan dan dasar penyimpanan.

### Saiz dan risiko

- Token + laluan punch + geofence: **sederhana**. Risiko: keselamatan token, dan GPS palsu
  (aplikasi "mock location"). Tidak boleh dihalang sepenuhnya; laporan dan pengecualian adalah
  kawalannya.
- Aplikasi telefon: **besar**. Perlu akaun pembangun Google Play (dan Apple jika iPhone).
- Muka (b): **besar**, risiko tinggi (PDPA, ketepatan, kos). Cadangan: mula dengan (a).

---

## 3. Gaji berkanun

### Sudah ada

- `hr/payroll.ts`: KWSP (pekerja, majikan dua kadar ikut ambang gaji), PERKESO dan SIP (peratus
  dengan siling), semuanya sebagai tetapan yang boleh diubah dengan bendera `ratesReviewed`.
- `hr/payroll-run.ts`: jana slip gaji per tempoh, elaun, lebih masa, bonus, komisen,
  pinjaman, pendahuluan, potongan kehadiran (diuji: `test-payroll.mts`,
  `test-payroll-attendance.mts`).
- `Payslip.taxDeduction`: PCB dimasukkan **dengan tangan** per slip. Kod sengaja tidak meneka,
  dengan alasan yang betul: anggaran yang salah membebankan pekerja semasa taksiran.
- Tempoh gaji dengan aliran draf → diproses → diluluskan → dibayar → ditutup, dan rekod
  `paymentMethod` / `paymentReference`.

### Belum ada

- LINDUNG 24 Jam (lihat "Perkara segera").
- Jadual julat KWSP, PERKESO, SIP (sekarang peratus).
- Kategori: umur 60 tahun ke atas, bukan warganegara. **Tarikh lahir tiada**, walaupun
  `staff.icNo` (MyKad) ada; tarikh lahir boleh dibaca dari MyKad, tetapi tidak untuk pasport.
- **PCB dikira**: tiada. Memerlukan maklumat yang tiada dalam `Staff`: nombor cukai, taraf
  perkahwinan, pasangan bekerja atau tidak, bilangan anak, OKU, zakat, potongan TP1/TP3.
- **Nombor berkanun staf**: tiada `epfNo`, `socsoNo`, `taxNo`.
- **Bank staf**: tiada nama bank atau nombor akaun. Oleh itu tiada fail bayaran pukal bank.
- **Tuntutan dibayar melalui gaji**: tiada. `routes/claims.ts` menyatakan sendiri "Approved is
  not paid. Nothing here pays yet." Tuntutan yang diluluskan tidak masuk slip gaji.
- **Fail penghantaran**: tiada fail CP39 / e-PCB Plus, tiada Borang EA, tiada e-Data Praisi
  (C.P.8D), tiada fail caruman KWSP atau PERKESO.

### Cadangan, mengikut urutan

1. **LINDUNG 24 Jam** sebagai potongan keempat, kadar dan siling sebagai tetapan, dengan tarikh
   kuat kuasa per kadar (supaya fasa seterusnya ialah tetapan, bukan kod). Baris slip:
   "PERKESO LINDUNG 24 Jam (pekerja)".
2. **Jadual julat** sebagai data, bukan kod: jadual `statutory_bands` (skim, kategori, berkuat
   kuasa dari, gaji dari, gaji hingga, amaun pekerja, amaun majikan). Diisi dari dokumen rasmi
   dan disemak oleh kewangan. Peratus kekal sebagai sandaran untuk gaji di atas julat terakhir
   KWSP, yang dikira sebagai peratus menurut jadual itu.
3. **Medan staf**: tarikh lahir, warganegara, nombor KWSP / PERKESO / cukai, bank dan akaun,
   taraf perkahwinan, pasangan bekerja, bilangan anak (dengan pecahan yang LHDN perlukan), OKU.
   Nombor akaun bank disulitkan seperti `doorPinEncrypted`.
4. **Tuntutan ke slip gaji**: tuntutan yang diluluskan sebelum tarikh tutup tempoh masuk sebagai
   baris bayaran balik yang berasingan dari upah, supaya tidak tercampur dalam asas KWSP,
   PERKESO dan cukai. Jenis tuntutan yang dikira sebagai upah atau pendapatan bercukai (contohnya
   elaun tetap yang dinamakan tuntutan) perlu disahkan oleh kewangan per jenis.
   `ClaimRequest.payslipId` menandakan sudah dibayar supaya tidak dibayar dua kali.
5. **PCB dikira** mengikut Spesifikasi Kaedah Pengiraan Berkomputer LHDN 2026. Ini tugas
   paling berisiko. LHDN menerbitkan senarai perisian gaji yang telah disahkan menepati
   spesifikasi; untuk dijual sebagai sistem gaji, perisian ini patut melalui proses pengesahan
   itu. Sehingga itu, kekalkan PCB sebagai masukan tangan dengan pautan ke Kalkulator PCB LHDN.
6. **Fail keluaran**: fail teks CP39 (e-PCB Plus), Borang EA (PDF, setiap Februari),
   e-Data Praisi / C.P.8D, fail caruman KWSP dan PERKESO, dan fail bayaran pukal bank. **Format
   fail bank berbeza mengikut bank** dan tiada format kebangsaan tunggal; perlu spesifikasi dari
   bank yang digunakan oleh pelanggan.

### Perubahan pangkalan data

- `statutory_bands` (baharu), `statutory_rates` dengan `effectiveFrom` (gantikan tetapan rata).
- `payroll_payslips.lindungEmployee` (atau baris `PayslipLine` sahaja; keputusan reka bentuk).
- `staff`: `birthDate`, `citizenship`, `epfNo`, `socsoNo`, `taxNo`, `bankCode`,
  `bankAccountEncrypted`, `maritalStatus`, `spouseWorking`, `childrenCount` (atau jadual anak),
  `disabled`.
- `claim_requests.payslipId`, `expense_requests.payslipId`.
- `pcb_declarations` (TP1/TP3 per staf per tahun) untuk langkah 5.

### Saiz dan risiko

| Langkah | Saiz | Risiko |
|---|---|---|
| LINDUNG 24 Jam | kecil | rendah dari segi kod; **tinggi jika gaji sebenar sudah dibayar tanpanya** |
| Jadual julat | sederhana | sederhana: mesti disemak baris demi baris dengan dokumen rasmi |
| Medan staf | kecil | rendah; data peribadi baharu perlu dilindungi (PDPA) |
| Tuntutan ke slip | kecil | rendah |
| PCB dikira | besar | **tinggi**: salah kira = pekerja atau majikan menanggung kekurangan |
| Fail keluaran | sederhana setiap satu | sederhana: format berubah setiap tahun |

### Sumber rasmi

Kadar **tidak** dinyatakan dalam rancangan ini kecuali yang telah saya baca sendiri dalam
dokumen rasmi (LINDUNG 24 Jam dan siling RM6,000). Semua kadar lain mesti diambil dari dokumen
berikut semasa pelaksanaan, dan disemak oleh kewangan:

- **KWSP, Jadual Ketiga Akta KWSP 1991 (versi mulai Oktober 2025):**
  <https://www.kwsp.gov.my/documents/d/guest/bm-third_schedule_from_october2025>.
  Pelayan KWSP menolak muat turun automatik (HTTP 403); perlu dibuka di pelayar.
- **PERKESO, Kadar Caruman (Akta 4 dan Akta 800):** <https://www.perkeso.gov.my/kadar-caruman>.
  Siling gaji caruman RM6,000 sebulan mulai 1 Oktober 2024. Jadual julat dalam PDF yang dipaut
  dari halaman itu (Jadual Ketiga Akta 4, Jadual Kedua Akta 800).
- **PERKESO, siaran media LINDUNG 24 Jam (1 Jun 2026):**
  <https://www.perkeso.gov.my/images/kenyataan_media/2026/010626-PR%20LINDUNG%2024%20JAM%20BERKUATKUASA%20Final.pdf>.
  Dibaca penuh: berkuat kuasa 1 Jun 2026, ditanggung pekerja, 0.75% untuk permulaan, siling
  RM6,000, potongan dan bayaran bulanan oleh majikan. Kadar fasa seterusnya disebut dalam Soalan
  Lazim PERKESO (<https://www.perkeso.gov.my/images/lindung/lindung-24-jam/130726-FAQ_LINDUNG_24_JAM.pdf>),
  yang belum saya baca penuh; sahkan sebelum dimasukkan.
- **LHDN, Spesifikasi Kaedah Pengiraan Berkomputer PCB 2026:**
  <https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf>.
- **LHDN, Garis Panduan Operasi GPHDN 1/2024 (Potongan Cukai Bulanan):**
  <https://www.hasil.gov.my/wp-content/uploads/20240102-gpo-1-2024-potongan-cukai-bulanan-di-bawah-kaedah-kaedah-cukai-pendapatan-potongan-daripada-saraan-1994.pdf>.
- **LHDN, senarai pembekal perisian gaji yang disahkan (setakat 12 Oktober 2026):**
  <https://www.hasil.gov.my/wp-content/uploads/List-of-Software-Provider-of-Payroll-System-approved-as-at-12-October-2026.pdf>.
- **LHDN, tatacara Penyata EA / e-Data Praisi / e-C.P.8D:**
  <https://www.hasil.gov.my/wp-content/uploads/T2025_tatacara-pengisian-ea_edatapraisi_ecp8d_ee-tt2024.pdf>.
- **LHDN, tanggungjawab majikan (CP39, e-PCB Plus, tarikh akhir):**
  <https://www.hasil.gov.my/wp-content/uploads/T2025_tanggungjawab-majikan.pdf> dan
  <https://www.hasil.gov.my/wp-content/uploads/T2026_majikan-2026.pdf>.

---

## 4. Penilaian kendiri dan surat tawaran

### Sudah ada

- KPI: templat, tempoh, penugasan dengan **seorang** penilai bernama
  (`KpiAssignment.reviewerAccountId`), skor per kompetensi (`KpiScore.score`, `comment`), gred,
  dan bonus ikut KPI (`kpiBonusAmount`). Diuji: `test-kpi.mts`.
- Pengambilan: iklan, pemohon, aliran `new → screening → interview → offered → hired`
  (`hr/recruitment.ts`). Langkah `hired` mencipta rekod staf (`JobApplicant.staffId`). Templat
  e-mel boleh diubah untuk peristiwa permohonan (`hr/email-template.ts`).

### Belum ada

- **Penilaian kendiri**: `KpiScore` hanya ada satu skor, iaitu skor penilai. Tiada skor staf,
  tiada peringkat "staf isi dulu, kemudian penilai".
- **Surat tawaran**: status `offered` wujud, tetapi tiada dokumen. Tiada perpustakaan PDF dalam
  projek. Tiada medan gaji ditawarkan, tarikh mula, atau tarikh tamat tawaran.

### Cadangan

- Penilaian kendiri: `KpiScore.selfScore`, `selfComment`; status penugasan baharu `self`
  sebelum `pending`. Staf mengisi melalui `/api/saya/kpi` (skop sesi, seperti bahagian 1).
  Penilai melihat skor kendiri di sebelah skornya sendiri. Skor akhir kekal skor penilai.
- Surat tawaran: templat dengan pemegang tempat (guna semula enjin `{{...}}` dalam
  `email-template.ts`), dijana sebagai PDF, dihantar melalui e-mel, dan disimpan pada pemohon.
  Pemohon menerima atau menolak melalui pautan bertoken (tanpa akaun).

### Perubahan pangkalan data

- `kpi_scores.selfScore`, `kpi_scores.selfComment`; `kpi_assignments.selfSubmittedAt`.
- `job_applicants.offeredSalary`, `offerStartDate`, `offerExpiresAt`, `offerLetterPath`,
  `offerRespondedAt`, `offerTokenHash`.
- `hr_document_templates` (jenis, nama, kandungan).

### Saiz dan risiko

- Penilaian kendiri: **kecil–sederhana**. Risiko rendah.
- Surat tawaran: **sederhana** (perpustakaan PDF baharu, pautan awam bertoken). Risiko: pautan
  awam mesti tamat tempoh dan sekali guna.

---

## 5. Modul lain

| Modul | Sudah ada | Belum ada | Pangkalan data | Saiz | Risiko |
|---|---|---|---|---|---|
| **Onboarding** | `hired` mencipta rekod staf | senarai semak (dokumen, akaun, pendaftaran terminal, latihan), tugasan kepada orang tertentu | `onboarding_templates`, `onboarding_tasks` | sederhana | rendah |
| **Latihan** | tiada | kursus, sesi, kehadiran latihan, sijil, tarikh tamat sijil | `trainings`, `training_sessions`, `training_attendees`, `staff_certificates` | sederhana | rendah |
| **Aduan** | tiada | aduan staf (boleh tanpa nama), kategori, status, tindakan | `complaints`, `complaint_actions` | sederhana | **sederhana–tinggi**: aduan gangguan memerlukan akses sangat terhad dan log audit |
| **Carta organisasi** | pokok jabatan (`Department.parentId`) | carta mengikut orang (siapa melapor kepada siapa) | `staff.reportsToId` | kecil (jabatan) / sederhana (orang) | rendah; `reportsToId` juga boleh menggantikan kelulusan ikut peranan dengan "ketua saya" |
| **Tempahan bilik** | tiada | bilik, tempahan, pertembungan masa | `rooms`, `room_bookings` | kecil–sederhana | rendah |
| **Kos projek** | tiada | projek, jam per projek per staf, kos dari gaji | `projects`, `timesheet_entries` | besar | sederhana: kos per jam bergantung pada gaji yang tepat (bahagian 3) |
| **Pembantu AI** | tiada | soal jawab dasar HR, ringkasan kehadiran, draf surat | tiada (atau log perbualan) | sederhana | **tinggi**: data gaji dan peribadi dihantar ke pembekal luar; perlu persetujuan dan had akses mengikut kebenaran pengguna |

---

## 6. Aplikasi telefon (Flutter)

**Keputusan:** Flutter, satu kod untuk kedua-dua platform. Android dahulu, kemudian iOS. Rancangan
sahaja: belum ada kod Flutter.

### 6.1 Prinsip

- **Pelayan yang memutuskan, telefon hanya mengumpul.** Setiap semakan (akaun aktif,
  `allowAppCheckIn`, ikatan peranti, geofence, masa, pendua) dibuat di pelayan. Apa sahaja yang
  diputuskan di telefon boleh dipintas oleh telefon yang diubah suai.
- **Punch tidak ditolak kerana syak.** Punch yang meragukan disimpan dan menaikkan pengecualian
  di Kehadiran › Rekod Bermasalah, supaya penyelia memutuskan. Menolak di telefon bermakna staf yang
  benar-benar hadir tidak dapat merekod bila GPS lemah. Yang ditolak hanyalah permintaan yang
  tidak sah: token salah, akaun digantung, peranti lain, atau `allowAppCheckIn` dimatikan.
- **Aplikasi staf, bukan aplikasi pentadbir.** Fasa awal hanya `/api/saya/*` dan `/api/profile`.
  Kelulusan oleh penyelia di telefon datang kemudian (fasa 5), menggunakan kebenaran peranan sedia
  ada.
- **Satu aplikasi, banyak pemasangan.** Setiap hospital atau syarikat ada pelayan sendiri. Aplikasi
  bermula dengan mengimbas kod QR dari Tetapan › Pengguna › Apps yang mengandungi alamat pelayan dan
  `clientId`, jadi staf tidak menaip alamat.

### 6.2 Skrin

| Skrin | Isi | Fasa |
|---|---|---|
| Sambung ke organisasi | imbas kod QR, papar nama dan logo organisasi | 1 |
| Log masuk | emel, kata laluan; mesej jelas bila akaun diikat pada telefon lain | 1 |
| Utama | syif hari ini, status masuk/keluar, butang **Punch Masuk / Keluar**, jarak ke lokasi | 1 |
| Punch | keputusan GPS (ketepatan, jarak), hantar, keputusan dari pelayan | 1 |
| Kehadiran Saya | senarai bulanan dan ringkasan (lewat, tidak hadir, cuti) | 1 |
| Alasan | hantar alasan lewat/tidak hadir untuk hari tertentu | 1 |
| Belum dihantar | punch dalam baris gilir luar talian, dengan status | 1 |
| Profil | maklumat sendiri, tukar kata laluan, foto, bahasa | 1 |
| Swafoto | kamera hadapan semasa punch, jika organisasi menghidupkannya | 2 |
| Notifikasi | peti masuk notifikasi push | 2 |
| Permohonan Saya | senarai, kemudian borang cuti / lebih masa / tuntutan dan resit | 3 (perlu bahagian 1) |
| Kelulusan (penyelia) | senarai menunggu dan keputusan | 5 |
| Mod kiosk | tablet di lokasi; staf pilih nama dan PIN atau imbas QR | 5 |

### 6.3 API: sudah ada dan perlu dibina

**Sudah ada** (sesi cookie sahaja buat masa ini; perlu menerima token, lihat 6.4):

| Laluan | Kegunaan |
|---|---|
| `GET /api/saya/kehadiran`, `GET /api/saya/kehadiran/ringkasan` | Kehadiran Saya |
| `GET /api/saya/justifikasi`, `POST /api/saya/justifikasi` | Alasan |
| `GET /api/saya/permohonan` | Permohonan Saya (baca sahaja) |
| `GET /api/saya/tetapan` | tetapan yang aplikasi perlukan |
| `GET /api/profile`, `PUT /api/profile`, `POST /api/profile/password` | Profil |
| `GET /api/profile/photo/:staffId`, `POST` dan `DELETE /api/profile/photo` | foto profil |

**Perlu dibina:**

| Laluan | Kegunaan |
|---|---|
| `GET /api/app/config` | nama organisasi, logo, versi minimum, ciri yang dihidupkan (swafoto, luar talian) |
| `POST /api/app/token` | log masuk aplikasi, pulangkan token akses dan token segar semula |
| `POST /api/app/token/refresh` | tukar token segar semula (diputar setiap kali) |
| `POST /api/app/logout` | batalkan token peranti ini |
| `GET /api/saya/punch/hari-ini` | status hari ini untuk skrin Utama |
| `POST /api/saya/punch` | terima punch (6.5) |
| `POST /api/saya/punch/:clientPunchId/foto` | muat naik swafoto selepas punch (fasa 2) |
| `POST /api/saya/peranti/push` | daftar token FCM peranti (fasa 2) |
| `GET /api/saya/notifikasi` | peti masuk (fasa 2) |
| `POST /api/saya/permohonan/{cuti,lebih-masa,tuntutan}` | bahagian 1 (fasa 3) |
| `POST /api/kiosk/token`, `POST /api/kiosk/punch` | mod kiosk (fasa 5) |

Middleware `requireAuth` diubah untuk menerima sama ada cookie (web) atau
`Authorization: Bearer` (aplikasi), dan menghasilkan `request.user` yang sama. Semua laluan
`/api/saya/*` kemudian berfungsi untuk kedua-duanya tanpa diubah.

### 6.4 Token log masuk untuk aplikasi

- **`AppClient` mengenal pasti aplikasi, bukan membuktikannya.** Rahsia yang dibina ke dalam
  aplikasi boleh diekstrak oleh sesiapa yang memuat turunnya. Jadi `clientId` dan `minVersion`
  digunakan untuk mengenal pasti dan memaksa kemas kini, dan pengesahan sebenar ialah kata laluan
  pengguna ditambah ikatan peranti.
- **Aliran:** `POST /api/app/token` dengan `clientId`, emel, kata laluan, id pemasangan, nama
  peranti, platform dan versi aplikasi. Pelayan:
  1. menolak jika `AppClient` tidak aktif atau versi di bawah `minVersion`;
  2. menyemak kata laluan dengan peraturan yang sama seperti web, termasuk kiraan gagal dan kunci
     sementara (`failedLoginCount`, `lockedUntil`);
  3. jika `boundDeviceId` kosong, mengikat akaun kepada peranti ini; jika berbeza, menolak dengan
     mesej "akaun ini diikat pada telefon lain, minta pentadbir set semula" (butang set semula
     sudah ada di skrin Pengguna);
  4. mengeluarkan **token akses pendek** (contohnya 15 minit) dan **token segar semula** (contohnya
     30 hari), kedua-duanya disimpan **dicincang** dalam `app_tokens`, sama seperti
     `Session.tokenHash`.
- **Token segar semula diputar** setiap kali digunakan. Token lama yang digunakan semula
  menandakan kecurian, jadi semua token peranti itu dibatalkan.
- **Dibatalkan automatik** bila kata laluan ditukar, akaun digantung, atau ikatan peranti diset
  semula.
- **Di telefon:** disimpan dalam Android Keystore / iOS Keychain (pakej `flutter_secure_storage`),
  tidak dalam storan biasa.
- **Akaun admin** (yang perlukan 2FA) tidak dibenarkan log masuk ke aplikasi pada fasa 1.
- **Id pemasangan** berubah bila aplikasi dipasang semula. Itu disengajakan: ikatan perlu diset
  semula oleh pentadbir, yang menghalang akaun dipindahkan ke telefon orang lain secara senyap.

### 6.5 Punch GPS dan geofence, disemak di pelayan

**Telefon menghantar:** `clientPunchId` (UUID dijana di telefon), masa di telefon, masa sejak but
(untuk mengesan jam diubah), latitud, longitud, ketepatan (meter), bendera lokasi palsu, dan arah
yang dipilih (masuk/keluar) jika ada.

**Pelayan, mengikut urutan:**

1. Token sah, akaun aktif, `allowAppCheckIn` dihidupkan, peranti sepadan dengan `boundDeviceId`.
   Gagal = ditolak (bukan pengecualian).
2. Pendua: `(staffId, clientPunchId)` unik. Hantar semula = pulangkan keputusan asal, bukan punch
   kedua. Ini yang menjadikan baris gilir luar talian selamat.
3. Masa: dalam talian, masa pelayan digunakan. Luar talian, masa telefon diterima tetapi beza
   dengan masa pelayan direkod (seperti `deviceDriftS` untuk terminal), dan punch yang terlalu
   lama (had dalam tetapan) atau pada masa hadapan menaikkan pengecualian.
4. Lokasi: jarak dari lokasi staf (`Staff.locationId` → `Location.latitude/longitude`) dikira
   dengan formula haversine dan disimpan dalam `Punch.distanceM`. Di luar `geofenceRadiusM` →
   punch disimpan dan pengecualian `outside_geofence` (jenis ini sudah wujud) dinaikkan.
5. Ketepatan GPS lebih buruk dari had (tetapan) → pengecualian baharu "ketepatan rendah". Lokasi
   staf tiada koordinat → pengecualian baharu "lokasi belum ditetapkan".
6. Bendera lokasi palsu atau keputusan semakan integriti yang gagal → pengecualian (6.9).
7. Punch disimpan dengan `source: 'app'` (nilai sudah ada dalam `PunchSource`), kemudian rekod
   kehadiran hari itu dikira semula dengan enjin sedia ada.
8. Jawapan kepada telefon: diterima, jarak, dan sama ada ia ditanda untuk semakan, supaya skrin
   memberitahu staf dengan jujur.

**Had sekarang:** staf hanya ada satu `locationId`. Staf yang bekerja di beberapa tapak memerlukan
jadual `staff_locations` (kemudian).

**Hanya lokasi semasa aplikasi dibuka.** Aplikasi tidak menjejak lokasi di latar belakang. Itu
lebih mudah diluluskan oleh Google Play dan Apple, dan lebih mudah dijelaskan kepada staf.

### 6.6 Pengesahan muka

| Peringkat | Cara | Data biometrik? | Cadangan |
|---|---|---|---|
| 1 | Swafoto kamera hadapan disimpan bersama punch; penyelia melihatnya bila punch ditanda, atau secara rawak | Foto, tanpa pemprosesan teknikal untuk padanan | **Fasa 2** |
| 2 | Pengesanan "orang hidup" di telefon (kelip mata / pusing kepala) sebelum swafoto | Tidak disimpan jika hanya digunakan untuk pengesanan di telefon | selepas fasa 2, jika penipuan foto berlaku |
| 3 | Padanan muka sebenar (templat dibandingkan dengan templat berdaftar), di telefon atau di pelayan / perkhidmatan luar | **Ya**: templat muka ialah "data biometrik" di bawah takrif Akta A1727 | hanya selepas penilaian PDPA (6.10) |

Templat muka pada terminal ZKTeco dalam format pembekal dan tidak boleh digunakan oleh aplikasi
telefon.

### 6.7 Baris gilir luar talian

- Punch disimpan dahulu di pangkalan data tempatan yang disulitkan (contohnya pakej `drift` dengan
  SQLCipher), bersama `clientPunchId`, masa telefon, dan masa sejak but. Swafoto disimpan di
  storan aplikasi yang disulitkan sehingga dihantar.
- Dihantar mengikut urutan bila ada rangkaian, dengan cubaan semula berkala (WorkManager di
  Android). Penghantaran semula selamat kerana pelayan menolak pendua (6.5 langkah 2).
- Skrin "Belum dihantar" dan lencana pada Utama menunjukkan bilangan, supaya staf tahu punch belum
  sampai.
- Jam telefon boleh diubah oleh pengguna. Masa sejak but tidak boleh. Beza antara keduanya, dicatat
  semasa punch dan semasa sambungan terakhir ke pelayan, membolehkan pelayan mengesan jam yang
  diubah.
- Had umur punch luar talian (contohnya 72 jam) ialah tetapan organisasi. Yang lebih lama
  diterima tetapi ditanda.
- Log keluar dengan punch belum dihantar memberi amaran dahulu.

### 6.8 Notifikasi push

- **Firebase Cloud Messaging (FCM)** untuk Android dan iOS (iOS melalui kunci APNs yang didaftar di
  Firebase). Pelayan menghantar melalui FCM HTTP v1 API dengan akaun servis.
- Dicetuskan oleh peristiwa yang sudah ada dalam `notify/triggers.ts` dan `notify/dispatch.ts`:
  saluran keempat "push" di sebelah e-mel, SMS dan Telegram. Contoh: permohonan diluluskan atau
  ditolak, alasan diterima, punch ditanda untuk semakan, peringatan punch keluar.
- Token FCM disimpan per peranti dan dibuang bila FCM melaporkannya tidak sah.
- **Kandungan minimum.** Notifikasi melalui pelayan Google. Jangan masukkan amaun gaji atau
  butiran peribadi; tulis "Permohonan cuti anda telah diputuskan" dan biar butiran dibaca dalam
  aplikasi.

### 6.9 Pengesanan GPS palsu

Tiada satu kaedah yang tidak boleh dipintas. Lapisan-lapisan berikut menaikkan kos penipuan, dan
setiap satu menaikkan pengecualian, bukan menolak punch:

1. **Bendera sistem:** Android menanda lokasi dari aplikasi "mock location"
   (`Location.isMock()`; pakej `geolocator` memaparkannya sebagai `isMocked`). iOS 15 ke atas ada
   `CLLocationSourceInformation.isSimulatedBySoftware`.
2. **Integriti peranti dan aplikasi:** Google Play Integrity API (Android) dan App Attest (iOS).
   Token disahkan di pelayan, bukan di telefon. Mengesan telefon yang di-root atau aplikasi yang
   diubah suai.
3. **Heuristik di pelayan:** perjalanan mustahil antara dua punch (jarak / masa), ketepatan yang
   sentiasa sama tepat, koordinat yang sama hingga digit terakhir merentas hari.
4. **Swafoto** (6.6) sebagai bukti tambahan bila punch ditanda.

### 6.10 Keperluan PDPA untuk data biometrik dan lokasi

Disemak terhadap teks **Akta Perlindungan Data Peribadi (Pindaan) 2024, Akta A1727** (dibaca
penuh):

- **Data biometrik ialah data peribadi sensitif.** Seksyen 4 dipinda: takrif baharu "data
  biometrik" (data peribadi hasil pemprosesan teknikal ciri fizikal, fisiologi atau tingkah laku
  seseorang), dan "data biometrik" dimasukkan ke dalam takrif "data peribadi sensitif".
- **Pemproses data juga terikat dengan Prinsip Keselamatan** (seksyen 5(1A) dan 9 yang dipinda).
  Jika syarikat anda mengehos pelayan untuk pelanggan, syarikat anda kemungkinan besar pemproses
  data, dan pelanggan ialah pengawal data. Denda di bawah seksyen 5(2) dinaikkan kepada satu juta
  ringgit atau tiga tahun penjara.
- **Pegawai perlindungan data** mesti dilantik oleh pengawal data, dan oleh pemproses data yang
  memproses bagi pihaknya (seksyen 12A). Pelantikan dimaklumkan kepada Pesuruhjaya.
- **Pelanggaran data** mesti dimaklumkan kepada Pesuruhjaya "dengan secepat yang dapat
  dilaksanakan", dan kepada subjek data jika ia berkemungkinan mendatangkan kemudaratan yang ketara
  (seksyen 12B). Sistem perlu boleh menjawab "data siapa yang terdedah", jadi log audit akses
  kepada swafoto dan templat diperlukan.
- **Hak kemudahalihan data** (seksyen 43A baharu).
- **Pemindahan ke luar Malaysia** (seksyen 129 dipinda): senarai tempat oleh Menteri dibuang;
  pengawal data sendiri mesti memastikan syarat seksyen itu dipenuhi. Ini terpakai jika padanan
  muka menggunakan perkhidmatan awan di luar negara, **dan kepada FCM**.
- **Tarikh kuat kuasa** (P.U. (B) 522/2024): peruntukan pindaan berkuat kuasa berperingkat pada
  1 Januari, 1 April dan 1 Jun 2025. Semuanya sudah berkuat kuasa sekarang.

Yang belum saya baca dalam teks asal Akta 709 dan **perlu disahkan sebelum pelaksanaan**: syarat
memproses data peribadi sensitif (seksyen 40, termasuk kebenaran nyata), notis bertulis kepada
subjek data (seksyen 7), dan tempoh penyimpanan (seksyen 10).

Langkah reka bentuk yang dicadangkan, apa pun keputusan undang-undang:

- Swafoto dan templat disulitkan semasa disimpan, diasingkan dari data lain, dan hanya boleh
  dibuka oleh kebenaran khas. Setiap akses direkod dalam log audit.
- Tempoh simpan swafoto ialah tetapan (contohnya 90 hari). Templat dipadam bila staf berhenti.
- Notis dan persetujuan dalam aplikasi sebelum swafoto atau padanan muka dihidupkan, dalam
  Bahasa Melayu dan Inggeris, dengan rekod bila persetujuan diberi atau ditarik balik.
- **Alternatif untuk yang tidak bersetuju** (terminal, PIN di kiosk), kerana persetujuan seorang
  pekerja kepada majikannya hanya bermakna jika menolak tidak membawa akibat.
- Lokasi hanya diambil semasa punch, tidak dijejak.
- Borang "Data safety" Google Play dan label privasi App Store mesti mengisytiharkan lokasi, foto
  dan (jika ada) biometrik.

Ini bukan nasihat undang-undang. Pengawal data perlu mengesahkan dengan peguam atau dengan
Jabatan Perlindungan Data Peribadi sebelum peringkat 3 pengesahan muka.

Sumber rasmi:

- Akta A1727 (teks Bahasa Melayu, dibaca penuh):
  <https://www.pdp.gov.my/ppdpv1/wp-content/uploads/2024/11/Akta-A1727-bm.pdf>
- Penetapan tarikh permulaan kuat kuasa, P.U. (B) 522/2024:
  <https://www.pdp.gov.my/ppdpv1/wp-content/uploads/2024/12/PENETAPAN-TARIKH-PERMULAAN-KUAT-KUASA.pdf>
- Akta 709, cetakan semula 2026 (untuk seksyen 7, 10, 40):
  <https://www.pdp.gov.my/wp-content/uploads/2026/10/Akta-709-cetakan-semula-2026-BM.pdf>

### 6.11 Fasa kerja

| Fasa | Kandungan | Saiz | Risiko |
|---|---|---|---|
| **0. Pelayan** | `app_tokens`, Bearer dalam `requireAuth`, `POST /api/app/token` dan refresh, `POST /api/saya/punch` dengan geofence dan pengecualian, `GET /api/app/config`, kod QR di Tetapan › Pengguna › Apps, ujian | sederhana | sederhana: keselamatan token |
| **1. Android MVP** | sambung QR, log masuk dan ikatan, Utama, punch GPS, Kehadiran Saya, Alasan, Profil, baris gilir luar talian, bendera lokasi palsu; diedar melalui trek ujian dalaman Google Play | besar | sederhana: kepelbagaian telefon Android dan ketepatan GPS dalam bangunan hospital |
| **2. Bukti dan notifikasi** | swafoto, FCM, Play Integrity, paparan swafoto dan peta pada Rekod Bermasalah | sederhana | sederhana: PDPA untuk foto, kandungan notifikasi |
| **3. Permohonan dalam aplikasi** | borang cuti / lebih masa / tuntutan dan resit (selepas bahagian 1 di pelayan) | sederhana | rendah |
| **4. iOS** | Apple Developer Program, kunci APNs, App Attest, teks kebenaran lokasi dan kamera, TestFlight, semakan App Store | sederhana | sederhana: semakan Apple boleh menolak dan meminta perubahan |
| **5. Lanjutan** | kelulusan penyelia, mod kiosk, padanan muka (selepas penilaian PDPA) | besar | **tinggi** untuk padanan muka |

Fasa 0 boleh bermula sekarang tanpa menunggu keputusan PDPA, kerana ia tidak menyentuh data
biometrik.

---

## Urutan yang dicadangkan

1. **Perkara segera**: LINDUNG 24 Jam (kecil) dan semakan kadar oleh kewangan.
2. **Bahagian 1**: layan-diri web dan separuh hari. Ia asas untuk aplikasi telefon dan
   penilaian kendiri.
3. **Bahagian 3, langkah 2–4**: jadual julat, medan staf, tuntutan ke slip.
4. **Bahagian 2 dan 6**: fasa 0 di pelayan (token, laluan punch, geofence), kemudian Android
   (fasa 1–2), kemudian iOS (fasa 4).
5. **Bahagian 4**.
6. **Bahagian 3, langkah 5–6**: PCB dikira dan fail keluaran, bersama pengesahan LHDN.
7. **Bahagian 5**, mengikut permintaan pelanggan.

## Keputusan yang perlu dibuat

- Sama ada gaji sebenar sudah diproses dengan sistem ini selepas 1 Jun 2026 (LINDUNG 24 Jam).
- Muka di telefon: swafoto disemak manusia (a), atau padanan biometrik (b).
- Aplikasi telefon: **diputuskan Flutter, Android dahulu kemudian iOS** (bahagian 6). Masih perlu
  diputuskan: siapa pemegang akaun Google Play dan Apple Developer (syarikat anda atau setiap
  pelanggan), dan siapa pengawal data dan pemproses data bagi setiap pemasangan (6.10).
- Peraturan pembundaran prorata cuti.
- Sama ada perisian ini akan dihantar untuk pengesahan PCB oleh LHDN.
- Bank yang digunakan pelanggan untuk bayaran gaji pukal (format fail).
- Pembantu AI: dibenarkan menghantar data ke pembekal luar atau tidak.

Senarai modul di atas mengikut senarai yang diminta. Ia tidak dibandingkan satu persatu dengan
laman web pembekal HRMS mana-mana.
