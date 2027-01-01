# Panduan pasang Panel Admin di VPS

Panduan ini untuk memasang kerja panel admin (Pusingan 1 hingga 4A dan Gelombang 1) pada pelayan
cloud yang menjalankan versi `main` sekarang. Kerja itu kini berada di branch tempatan
`panel-admin-1` hingga `panel-admin-6`, yang belum di-push. Branch itu bertindan:
`panel-admin-6` sudah mengandungi semua kerja Pusingan 1 hingga 4A dan Gelombang 1, dan `main` terkini (termasuk hotfix) sudah
digabungkan ke dalamnya. Gunakan panduan ini **selepas** anda memutuskan untuk
menggabungkannya ke `main` dan push.

Pusingan 3B (surat tawaran, senarai semak mula/berhenti kerja, carta organisasi) menambah
migrasi 013 dan empat skrin baharu dalam senarai kebenaran. Langkah 3 dan 6 merangkumi
kedua-duanya.

Pusingan 4A (aduan staf, latihan dan sijil, tempahan bilik) menambah migrasi 014 (13 jadual
baharu, tiada perubahan pada jadual sedia ada) dan tujuh skrin baharu dalam senarai kebenaran.
Lampiran aduan disimpan dalam folder `complaints` di bawah `STORAGE_DIR`; folder itu dicipta
sendiri semasa aduan pertama dihantar.

Gelombang 1 (lebih masa dan elaun, syif dan cuti, gaji berkanun, rekod staf, API aplikasi
telefon) menambah migrasi 015 hingga 019: 29 jadual baharu dan tiga lajur boleh-null pada
`hr_approval_records`. Tiada data sedia ada diubah. Lapan skrin baharu masuk ke senarai
kebenaran. Setiap ciri yang mengubah gaji, baki cuti atau kehadiran (peraturan OT, elaun
automatik, waktu anjal, pengesanan syif automatik, PCB, punch aplikasi telefon) **MATI**
secara lalai, jadi memasang kod ini tidak mengubah sebarang kiraan sehingga suisnya dihidupkan.
Dokumen staf disimpan dalam folder `staff-documents` di bawah `STORAGE_DIR`, dan swafoto
punch (jika dihidupkan) dalam `app-selfies`; kedua-duanya dicipta sendiri apabila perlu.

Hotfix keselamatan (papan pemuka, foto profil, statistik ingest) sudah berada dalam `main`
sejak 30/12/2026 dan dipasang dengan panduan berasingan. Jika ia sudah dipasang, tiada apa
yang perlu diulang untuknya di sini.

Nilai dalam `<...>` ialah nilai pelayan anda. Jangan tulis kata laluan dalam fail.

---

## 0. Sebelum mula

- Pilih masa senyap, iaitu bukan semasa gaji sedang diproses. Maklumkan pengguna bahawa sistem
  akan ditutup sekitar 15 minit.
- Log masuk ke **mesin cloud**, bukan mesin agent. Kedua-duanya ada `/opt/attendance`.
- Cari nama unit dan direktori; jangan teka:

```bash
systemctl list-units --type=service --all | grep -i attend
systemctl cat <unit> | grep -E 'WorkingDirectory|ExecStart'
cd <direktori>
```

- Catat commit yang sedang berjalan. Ini yang anda kembali kepadanya jika perlu undur:

```bash
git log --oneline -1          # contoh: 544823c
git status --short            # mesti kosong; jika tidak, berhenti dan semak dahulu
df -h .                       # pastikan ruang cukup untuk sandaran
```

- Ambil angka "sebelum" untuk dibandingkan di langkah 7:

```bash
mysql -u <pengguna_db> -p <nama_db> -e "
  SELECT (SELECT COUNT(*) FROM staff) AS staf,
         (SELECT COUNT(*) FROM leave_requests) AS cuti,
         (SELECT COUNT(*) FROM payroll_payslips) AS slip,
         (SELECT COUNT(*) FROM attendance_records) AS rekod;
  SELECT pp.code, pp.status, COUNT(*) AS slip, SUM(p.netPay) AS jumlah_bersih
    FROM payroll_payslips p JOIN payroll_periods pp ON pp.id = p.periodId
   GROUP BY pp.code, pp.status ORDER BY pp.code;" | tee sebelum-$(date +%F).txt
```

## 1. Sandaran

Hentikan servis supaya tiada tulisan berlaku semasa sandaran dan migrasi:

```bash
sudo systemctl stop <unit>
```

Sandarkan pangkalan data:

```bash
mysqldump -u <pengguna_db> -p --single-transaction --routines --no-tablespaces <nama_db> \
  > /root/sandaran/pra-panel-admin-$(date +%F-%H%M).sql
tail -1 /root/sandaran/pra-panel-admin-*.sql   # mesti berbunyi "-- Dump completed on ..."
ls -lh /root/sandaran/                        # saiz munasabah, bukan 0
```

Sandarkan juga `.env` dan folder `STORAGE_DIR`, yang menyimpan avatar, resit dan dokumen
cuti (dan selepas ini, lampiran aduan). Kedua-duanya tiada dalam git:

```bash
cp .env /root/sandaran/env-$(date +%F)
grep -E '^STORAGE_DIR' .env
tar czf /root/sandaran/storage-$(date +%F).tgz -C <STORAGE_DIR> .
```

Salin fail sandaran keluar dari pelayan, contohnya dengan `scp` ke PC anda, sebelum meneruskan.

## 2. Kemas kini kod

```bash
git fetch
git pull --ff-only            # main yang sudah mengandungi kerja panel admin
git log --oneline -1          # catat commit baharu
npm ci                        # bukan npm install
```

## 3. Migrasi 005 hingga 019

Peraturan:

- Jalankan mengikut urutan.
- **Jangan** guna `prisma db push` atau `prisma migrate` di pelayan.
- Setiap fail hanya menambah jadual dan lajur. Setiap fail juga dilindungi semakan
  `information_schema`, jadi menjalankannya semula tidak mengubah apa-apa.

```bash
for f in apps/server/prisma/migrations/0{05,06,07,08,09,10,11,12,13,14,15,16,17,18,19}-*.sql; do
  echo "== $f"
  mysql -u <pengguna_db> -p <nama_db> < "$f" || { echo "BERHENTI: $f gagal"; break; }
done
```

Kata laluan diminta sekali bagi setiap fail. Jika mana-mana fail gagal, **berhenti**. Jangan
mula servis; rujuk bahagian "Cara undur".

Sahkan lajur baharu. Pertanyaan ini mesti memulangkan **34**:

```bash
mysql -u <pengguna_db> -p <nama_db> -e "
SELECT COUNT(*) AS lajur_baharu FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND (TABLE_NAME, COLUMN_NAME) IN (
  ('staff','lindungStatus'),('staff','lindungStatusFrom'),('staff','bankAccountEncrypted'),
  ('staff','bankName'),('staff','childrenCount'),('staff','citizenship'),('staff','dateOfBirth'),
  ('staff','epfNo'),('staff','maritalStatus'),('staff','socsoNo'),('staff','spouseWorking'),
  ('staff','taxNo'),('payroll_payslips','lindungEmployee'),('payroll_payslips','reimbursementAmount'),
  ('payroll_payslips','halfDayLeaves'),('payroll_payslips','halfDayAbsences'),
  ('payroll_payslips','unpaidLeaveDays'),('payroll_payslips','unpaidLeaveDeduction'),
  ('payroll_payslips','statutoryBasis'),('payroll_payslips','statutoryNotes'),
  ('claim_requests','payslipId'),('expense_requests','payslipId'),('leave_types','allowHalfDay'),
  ('leave_types','prorata'),('leave_types','deductPay'),('leave_requests','halfDay'),
  ('attendance_records','leaveHalf'),('roster_entries','leaveHalf'),
  ('payroll_lindung_rates','phaseEndsOn'),('kpi_periods','selfAssessment'),
  ('kpi_assignments','selfStatus'),('kpi_assignments','selfSubmittedAt'),
  ('kpi_scores','selfScore'),('kpi_scores','selfComment'));
SELECT COUNT(*) AS julat_caruman FROM payroll_contribution_bands;   -- 260
SELECT COUNT(*) AS kadar_lindung FROM payroll_lindung_rates;        -- sekurang-kurangnya 1"
```

Sahkan migrasi 013 (Pusingan 3B). Jawapan yang dijangka ditulis di hujung setiap baris:

```bash
mysql -u <pengguna_db> -p <nama_db> -e "
SELECT COUNT(*) AS jadual_3b FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('offer_letter_templates','offer_letters',
  'checklist_templates','checklist_template_items','staff_checklists','staff_checklist_tasks');  -- 6
SELECT COUNT(*) AS melapor_kepada FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff' AND COLUMN_NAME = 'reportsToId';      -- 1
SELECT COUNT(*) AS indeks FROM information_schema.STATISTICS
 WHERE TABLE_SCHEMA = DATABASE() AND INDEX_NAME = 'staff_reportsToId_idx';                      -- 1
SELECT COUNT(*) AS kunci_asing FROM information_schema.TABLE_CONSTRAINTS
 WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_NAME = 'staff_reportsToId_fkey';                -- 1
SELECT COUNT(*) AS staf_ada_ketua FROM staff WHERE reportsToId IS NOT NULL;                     -- 0"
```

Sahkan migrasi 014 (Pusingan 4A). Semua 13 jadual wujud dan masih kosong:

```bash
mysql -u <pengguna_db> -p <nama_db> -e "
SELECT COUNT(*) AS jadual_4a FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('complaint_categories','complaint_handlers',
  'complaint_handler_history','complaints','complaint_attachments','complaint_actions',
  'complaint_access_logs','training_courses','training_sessions','training_attendees',
  'staff_certificates','rooms','room_bookings');                                                -- 13
SELECT (SELECT COUNT(*) FROM complaints) + (SELECT COUNT(*) FROM staff_certificates)
     + (SELECT COUNT(*) FROM room_bookings) AS baris;                                           -- 0"
```

Sahkan migrasi 015 hingga 019 (Gelombang 1). Semua 29 jadual wujud, tiga lajur baharu ada,
dan tiada token aplikasi:

```bash
mysql -u <pengguna_db> -p <nama_db> -e "
SELECT COUNT(*) AS jadual_g1 FROM information_schema.TABLES
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN ('attendance_allowance_rules',
  'shift_flexi_rules','shift_detect_groups','shift_detect_group_shifts','shift_detect_members',
  'shift_detections','approval_delegations','staff_bulk_batches','statutory_tax_years',
  'statutory_tax_reliefs','statutory_pcb_suggestions','statutory_file_templates',
  'statutory_file_logs','staff_documents','staff_document_access_logs','staff_permits',
  'staff_probations','company_assets','asset_loans','staff_insurances','staff_career_entries',
  'announcements','announcement_targets','announcement_acks','app_tokens','app_punches',
  'app_photo_access_logs','push_devices','push_providers');                                   -- 29
SELECT COUNT(*) AS lajur_g1 FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'hr_approval_records'
   AND COLUMN_NAME IN ('onBehalfOfAccountId','onBehalfOfLabel','delegationId');                -- 3
SELECT COUNT(*) AS token_aplikasi FROM app_tokens;                                              -- 0"
```

## 4. Bina

```bash
npm run build:prod
ls -l apps/server/dist/main.js apps/web/dist/index.html   # kedua-duanya baru dikemas kini
```

Langkah `prisma generate` sudah termasuk dalam `build:prod`. Jika bina gagal, jangan mula
servis dengan binaan separuh; rujuk "Cara undur".

## 5. Mula semula

```bash
sudo systemctl start <unit>
sudo systemctl status <unit> --no-pager
journalctl -u <unit> -n 50 --no-pager      # tiada ralat Prisma "Unknown column"
curl -s http://127.0.0.1:<port>/api/health
```

## 6. Terjemahan Inggeris dan kebenaran Super Admin

**Terjemahan.** Langkah ini mesti dibuat **selepas** servis dimulakan. Pelayan mendaftarkan
label baharu dalam pangkalan data apabila kamus pertama kali dibaca, dan arahan seed hanya
mengisi label yang sudah didaftarkan. Jika seed dijalankan lebih awal, ia tetap berkata
"Setiap label diterjemah" tetapi label baharu tertinggal (ini berlaku semasa ujian di PC).

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:<port>/api/translations/public?locale=en"   # daftar label; mesti 200
node --input-type=module -e "const m = await import('@attendance/shared'); console.log(m.labelEntries().length)"   # label dalam kod
mysql ... -N -e "SELECT COUNT(*) FROM translation_labels WHERE retiredAt IS NULL"   # label dalam DB; mesti sama
node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/seed-translations.mts en --tambah-sahaja
```

Semak output: "ditulis" sama dengan bilangan label baharu, dan **tiada** baris "kunci dalam fail TIADA dalam DB".
"Liputan 100.0%" dan "Setiap label diterjemah" **bukan** bukti: kedua-duanya dikira atas label yang sudah
berdaftar sahaja, dan tetap muncul (dengan kod keluar 0) walaupun 0 ditulis. Pemasangan production 31 Dis 2026
perlu dua larian kerana seed pertama berjalan sebelum label baharu didaftarkan. Gunakan `--tambah-sahaja` pada
pelayan yang terjemahannya pernah disunting di Alih Bahasa. Arahan ini menambah dan mengemas kini terjemahan
sahaja. `tsx` ialah devDependency, dan `npm ci` memasangnya selagi `NODE_ENV` tidak
ditetapkan kepada `production` semasa pemasangan.

**Kebenaran Super Admin.** Kebenaran peranan disimpan dalam pangkalan data, jadi skrin baharu
**tidak** muncul secara automatik, termasuk untuk Super Admin. Skrin baharu Pusingan 3B:
Surat Tawaran, Templat Surat Tawaran, Mula & Berhenti Kerja dan Templat Senarai Semak.
Carta Organisasi menggunakan kebenaran Senarai Staf yang sedia ada. Skrin baharu Pusingan 4A:
Aduan Staf dan Tetapan Aduan (kumpulan Staf), Tempahan Bilik dan Bilik (kumpulan Jadual Kerja),
serta Sesi Latihan, Kursus Latihan dan Sijil Staf (kumpulan Prestasi). Skrin baharu Gelombang 1:
Kemas Kini Pukal, Dokumen Staf, Tarikh Tamat & Rekod, Aset Syarikat dan Pengumuman & Memo
(kumpulan Staf), Cukai & Berkanun dan Fail Bayaran (Gaji), serta Pengguna: Aplikasi Telefon
(Tetapan). Tab Kalendar, Pelulus Ganti dan Anjal & Auto-Syif menggunakan kebenaran sedia ada.
Pilih satu cara:

- **Cara A (disyorkan):** log masuk sebagai Super Admin, buka Tetapan › Peranan › Super Admin,
  tandakan skrin baharu itu, dan simpan. Ulang untuk peranan lain yang patut mendapatnya,
  contohnya peranan HR.
- **Cara B (skrip):** jadikan Super Admin sama dengan senarai kebenaran penuh. Peranan lain
  tidak disentuh.

  ```bash
  node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/sync-super-admin.mts
  less scripts/sync-super-admin.sql          # satu UPDATE untuk peranan 'Super Admin' sahaja
  mysql -u <pengguna_db> -p <nama_db> < scripts/sync-super-admin.sql
  rm scripts/sync-super-admin.sql            # supaya git status kekal bersih
  ```

Selepas itu, log keluar dan log masuk semula supaya menu dikemas kini.

**Pengendali aduan.** Kebenaran skrin Aduan Staf hanya membuka skrin. Aduan hanya kelihatan
kepada akaun yang **dilantik** di Staf › Aduan › Tetapan, termasuk untuk Super Admin, dan
skrip Cara B tidak melantik sesiapa. Seseorang tidak boleh melantik diri sendiri, jadi dua
pentadbir diperlukan: A melantik B, kemudian B melantik A jika perlu. Lantik sekurang-kurangnya
dua orang supaya aduan tentang seorang pengendali masih ada pembacanya. Sehingga pengendali
dilantik, staf masih boleh menghantar aduan dan loceng pemegang Tetapan Aduan menunjukkan
bilangan aduan tanpa pengendali.

**Had perlindungan tanpa nama (keputusan polisi, untuk makluman).** Sistem tidak menyimpan
identiti pengadu tanpa nama dalam jadual, log aktiviti, nama fail atau notifikasi, dan log
permintaan pelayan aplikasi tidak merekod laluan penghantaran aduan. Tetapi pelayan web atau
proksi di hadapan aplikasi (contohnya nginx) mungkin merekod alamat IP dan masa bagi setiap
permintaan, termasuk `POST /api/saya/aduan`. Skrin aduan memberitahu staf tentang had ini.
Mematikan log akses untuk laluan `/api/saya/aduan` di pelayan web adalah pilihan polisi
syarikat; panduan ini tidak mengubahnya.

**Saiz muat naik dokumen staf.** Dokumen staf boleh sehingga 8 MB. Jika nginx berada di
hadapan aplikasi, nilai `client_max_body_size` lalainya ialah 1 MB dan muat naik yang lebih besar
ditolak sebelum sampai ke aplikasi. Semak dengan `grep -R client_max_body_size /etc/nginx`.
Jika tiada atau kurang, tetapkan `client_max_body_size 10m;` dalam blok `server` sistem ini,
kemudian `sudo nginx -t && sudo systemctl reload nginx`. Perubahan nginx ialah keputusan
anda; panduan ini tidak membuatnya secara automatik.

**API aplikasi telefon.** API ini MATI sehingga dihidupkan di Tetapan › Pengguna › Aplikasi
Telefon; sebelum itu tiada aplikasi boleh log masuk. Had cubaan log masuk dikira mengikut alamat
IP. Jika ramai staf berkongsi satu alamat IP awam (contohnya Wi-Fi hospital), semak had itu
sebelum menghidupkannya. Tiada penyedia push (FCM, APNs, Huawei) ditetapkan, jadi tiada push
dihantar sehingga kunci penyedia dimasukkan.

**Pautan surat tawaran.** Pautan jawapan calon dibina daripada `PUBLIC_URL` dalam `.env`.
Jika tiada, alamat pelayar pentadbir digunakan. Tetapkan `PUBLIC_URL` kepada alamat awam
sistem (contoh: `https://<domain>`), kemudian `sudo systemctl restart <unit>`. Untuk
menghantar surat melalui emel, profil emel mesti dipilih di tetapan Ambil Pekerja; jika
tiada, butang hantar emel ditolak dengan mesej yang jelas dan surat kekal sebagai draf.

## 7. Semakan selepas pasang

Ulang pertanyaan "sebelum" dari langkah 0 dan bandingkan:

```bash
mysql -u <pengguna_db> -p <nama_db> -e "<pertanyaan sama seperti langkah 0>" | tee selepas-$(date +%F).txt
diff sebelum-*.txt selepas-*.txt     # mesti tiada perbezaan
```

Dalam pelayar:

1. Log masuk sebagai pentadbir. Papan pemuka, Staf, Gaji dan Cuti dibuka tanpa ralat.
2. Gaji: tempoh yang sudah dibayar atau ditutup menunjukkan jumlah bersih yang sama seperti
   sebelum ini.
3. Cuti: baki seorang staf contoh sama seperti sebelum ini.
4. Prestasi, Tempoh: lajur "Penilaian kendiri" ada dan semuanya **Mati**.
5. Log masuk sebagai akaun staf biasa yang peranannya tiada kebenaran. Menu yang muncul ialah
   Utama, Kehadiran Saya, Permohonan Saya, Slip Gaji Saya, Rekod Saya, Latihan Saya,
   Tempah Bilik, Aduan Saya dan Profil Saya. Halaman pentadbir dilencongkan ke `/saya`.
6. Loceng amaran: jika ada staf tanpa jantina, amaran "staf belum ada rekod jantina" muncul.
7. Ambil Pekerja › Surat Tawaran: senarai dibuka (kosong pada kali pertama). Cipta satu draf
   ujian, buka PDF, kemudian padam draf itu. Jangan hantar kepada alamat emel sebenar.
8. Staf › Mula & Berhenti Kerja: senarai dibuka. Tab Templat boleh dibuka.
9. Staf › Senarai Staf › tab Carta Organisasi: dibuka dengan nota bahawa belum ada staf
   dalam carta. Medan "Melapor kepada" ada dalam borang staf.
10. Sidebar pada skrin 1366x768 muat tanpa tatal walaupun satu kumpulan dibuka.
11. Staf › Aduan: sebelum dilantik, skrin menunjukkan nota "belum dilantik". Lantik pengendali
    di tab Tetapan (lihat langkah 6). Jangan hantar aduan ujian dengan nama staf sebenar; jika
    perlu menguji, gunakan akaun ujian dan padam aduan itu terus dari pangkalan data selepas
    itu bersama failnya di `STORAGE_DIR/complaints`.
12. Prestasi › Latihan: tab Sesi, Sijil, Kursus dan Laporan dibuka (kosong pada kali pertama).
13. Jadual Kerja › Tempahan Bilik: tambah bilik di tab Bilik, kemudian kalendar minggu dibuka.
14. Akaun staf biasa: Tempah Bilik menunjukkan tempahan orang lain sebagai "Sudah ditempah"
    sahaja, tanpa tujuan atau nama.
15. Staf › Rekod Staf: tab Dokumen, Tarikh Tamat, Insurans, Aset dan Pengumuman dibuka
    (kosong pada kali pertama). Staf › Kemas Kini Pukal dibuka.
16. Gaji › Cukai & Berkanun: PCB ditunjukkan **MATI**. Gaji › Fail Bayaran dibuka tanpa
    templat bank (format bank perlu dokumen rasmi bank itu).
17. Permohonan › Lebih Masa › Tetapan, Gaji › Elaun automatik, dan Jadual Kerja › Syif ›
    Anjal & Auto-Syif: setiap suis **MATI**.
18. Tetapan › Pengguna › tab Aplikasi Telefon: API **MATI**.

## 8. Cara undur

### A. Undur kod sahaja (disyorkan)

Migrasi hanya menambah. Kod lama terus berfungsi pada pangkalan data yang sudah dimigrasi;
raptai di bawah mengesahkannya. Jangan buang lajur. Jadual 013 (surat tawaran dan senarai
semak), jadual 014 (aduan, latihan, bilik), jadual 015 hingga 019 (Gelombang 1) serta lajur
`staff.reportsToId` dibiarkan; kod lama
tidak membacanya, dan data yang dimasukkan di dalamnya kekal untuk percubaan seterusnya.
Aduan yang dihantar selepas pemasangan kekal tersimpan tetapi tidak boleh dibaca dengan kod
lama; maklumkan pengendali aduan jika undur dibuat.

```bash
sudo systemctl stop <unit>
git checkout <commit lama dari langkah 0>
npm ci
npm run build:prod
sudo systemctl start <unit>
```

Data yang dimasukkan selepas pemasangan kekal. Apabila mahu cuba semula, kembali ke `main`
dan ulang dari langkah 2. Migrasi boleh dijalankan semula dengan selamat.

### B. Undur penuh pangkalan data (hanya jika data rosak)

Semua data yang dimasukkan **selepas sandaran langkah 1 akan hilang**. Gunakan hanya jika
pilihan A tidak mencukupi.

```bash
sudo systemctl stop <unit>
mysqldump -u <pengguna_db> -p --single-transaction <nama_db> > /root/sandaran/sebelum-undur-$(date +%F-%H%M).sql
mysql -u <pengguna_db> -p -e "DROP DATABASE <nama_db>; CREATE DATABASE <nama_db> CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u <pengguna_db> -p <nama_db> < /root/sandaran/pra-panel-admin-<tarikh>.sql
git checkout <commit lama dari langkah 0>
npm ci && npm run build:prod
sudo systemctl start <unit>
```

Sandaran `sebelum-undur` diambil supaya data selepas pemasangan masih boleh diselamatkan
kemudian jika perlu.

---

## Rekod raptai (30/12/2026, PC pembangunan)

Raptai dibuat dalam pangkalan data ujian berasingan `raptai_panel_admin`, bukan dev dan bukan
VPS. Pangkalan data itu dibuang selepas selesai.

| Langkah | Keputusan |
|---|---|
| Pulih sandaran dev sebelum migrasi 005 (`dev-pre-panel-admin-1`) | 72 jadual, 5,002 staf, 10 permohonan cuti; tiada lajur 005+ |
| Slip gaji terkunci dicipta dengan kod production (`main` 544823c) | 2 tempoh (Okt ditutup, Nov dibayar), 4 slip, 16 baris |
| Migrasi 005–012, kali pertama | Semua lulus. 72 jadual sedia ada: bilangan baris dan data lajur asal **tidak berubah langsung**. 2 jadual baharu (julat caruman 260 baris, kadar LINDUNG 1 baris). 33 lajur baharu pada 11 jadual sedia ada, dan 1 lagi pada jadual LINDUNG yang baharu (jumlah 34). |
| Migrasi 005–012, kali kedua | Tiada ralat, tiada perubahan pada data atau struktur |
| Kod baharu membaca selepas migrasi | 50 bacaan baki cuti (2026 dan 2027) dan 4 slip terkunci: **0 perbezaan** berbanding kod lama sebelum migrasi |
| Undur A: kod lama pada pangkalan data dimigrasi | Bacaan baki dan slip: 0 perbezaan. Tulisan berjaya: permohonan cuti, staf baharu (lajur baharu mengambil nilai lalai) dan proses gaji baharu (2 slip). Data ujian dipadam semula. |
| Undur B: pulih dari sandaran pra-migrasi | Sama sepenuhnya seperti sebelum migrasi (jadual, baris, lajur, data); kod lama membaca 0 perbezaan |

Nota: staf baharu yang dicipta selepas migrasi mendapat `lindungStatus = participating`
secara lalai (keputusan Pusingan 1).

### Raptai tambahan untuk migrasi 013 (30/12/2026)

Dibuat dalam pangkalan data ujian berasingan `raptai_3b` daripada sandaran yang sama
(`dev-pre-panel-admin-1`), kemudian dibuang.

| Langkah | Keputusan |
|---|---|
| Migrasi 005–013, kali pertama | Semua lulus. 72 jadual asal: bilangan baris dan data lajur asal **tidak berubah**. 8 jadual baharu (2 dari 005 dan 011, 6 dari 013). `staff.reportsToId`, indeks dan kunci asingnya wujud. |
| Migrasi 005–013, kali kedua | Tiada ralat; 0 jadual berubah (data dan struktur) |
| Undur B: pulih dari sandaran | Sama sepenuhnya seperti sebelum migrasi (72 jadual) |

Kod tidak pernah memadam staf secara kekal, jadi kunci asing `RESTRICT` pada senarai semak
tidak menghalang apa-apa yang dilakukan oleh kod lama selepas undur A.

### Raptai tambahan untuk migrasi 014 (30/12/2026)

Dibuat dalam pangkalan data ujian berasingan `raptai_4a` daripada sandaran yang sama
(`dev-pre-panel-admin-1`), kemudian dibuang.

| Langkah | Keputusan |
|---|---|
| Migrasi 005–014, kali pertama | Semua lulus. 72 jadual asal: bilangan baris dan data lajur asal **tidak berubah**. 21 jadual baharu (2 dari 005 dan 011, 6 dari 013, 13 dari 014). 34 lajur baharu pada jadual sedia ada, sama seperti sebelum 014. |
| Migrasi 005–014, kali kedua | Tiada ralat; 0 jadual berubah (data dan struktur) |
| Undur B: pulih dari sandaran | Sama sepenuhnya seperti sebelum migrasi (72 jadual) |

Migrasi 014 tidak mengubah jadual sedia ada; ia hanya mencipta jadual baharu. Kunci asing ke
`staff` pada peserta latihan, sijil dan tempahan bilik ialah `RESTRICT`, dan kod tidak pernah
memadam staf secara kekal, jadi kod lama selepas undur A tidak terhalang.

### Raptai tambahan untuk migrasi 015 hingga 019, Gelombang 1 (31/12/2026)

Dibuat dalam pangkalan data ujian berasingan `raptai_p6` daripada sandaran yang sama
(`dev-pre-panel-admin-1`), kemudian dibuang.

| Langkah | Keputusan |
|---|---|
| Migrasi 005–019, kali pertama | Semua 15 fail lulus. 72 jadual asal: bilangan baris dan data lajur asal **tidak berubah**. 50 jadual baharu (21 sebelum ini dan 29 dari 015–019). 37 lajur baharu pada jadual sedia ada (34 sebelum ini dan 3 pada `hr_approval_records`). |
| Migrasi 005–019, kali kedua | Tiada ralat; 0 jadual berubah (data dan struktur) |
| Undur B: pulih dari sandaran | Sama sepenuhnya seperti sebelum migrasi (72 jadual) |

Migrasi 015 hingga 019 tidak mengubah data sedia ada. Tiga lajur baharu pada
`hr_approval_records` boleh-null, jadi kod lama yang menulis kelulusan selepas undur A tidak
terhalang. Kunci asing `RESTRICT` ke `staff` (cukai, dokumen, aset, insurans, kerjaya,
pengumuman) tidak menghalang kod lama kerana kod tidak pernah memadam staf secara kekal.
