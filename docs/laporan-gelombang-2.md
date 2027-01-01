# Laporan Gelombang 2 (Peringkat 2), 1 Jan 2027

Semua kerja tempatan sahaja. Tiada push, main dan VPS tidak disentuh, dan production kekal 8f6e541.
Setiap modul berada pada cawangan tempatan sendiri dari 8f6e541 dan diuji dengan pangkalan data
sendiri (`agent_b1`–`agent_b3`, salinan dev). Dalam pangkalan data itu, e-mel, SMS, Telegram, push dan
semua terminal dimatikan. Sandaran semua cawangan:
`F:\Backup\attendance\2027-01-01\attendance-gelombang-2.bundle`.

## Ringkasan

| Perkara | Cawangan / fail | Commit | Migrasi | Kebenaran baharu | Ujian modul |
|---|---|---|---|---|---|
| Kos Projek | `g2-kos-projek` | 11 | 021 (4 jadual + `projectId` boleh-null pada tuntutan dan perbelanjaan) | 8 (302 → 310) | 133 lulus |
| Latihan Dalam Talian (LMS) | `g2-lms` | 8 | 022 (7 jadual) | 7 (302 → 309) | 137 + 21 lulus |
| Kumpulan Akses Pintu | `g2-akses-pintu` | 11 | 023 (5 jadual) | 5 (302 → 307) | 135 lulus |
| OCR resit | `docs/reka-bentuk-ocr-resit.md` | dokumen sahaja | — | — | — |
| Aplikasi Flutter | `docs/reka-bentuk-aplikasi-flutter.md` | dokumen sahaja | — | — | — |

Jika ketiga-tiga modul digabung kemudian, Super Admin memerlukan 322 kotak semak (302 + 8 + 7 + 5).

Tidak dimulakan, seperti arahan: berbilang syarikat, pembantu AI, integrasi perakaunan / e-Invoice /
CRM. Jadual caruman, PCB dan fail bank kekal MATI. API telefon kekal MATI.

## Semakan yang saya buat sendiri (bukan hanya laporan agent)

Bagi setiap cawangan:
- **Kod dan fail:** commit dan fail yang berubah disemak. Tiada `docs/`, `.env`, sandaran, `apps/agent`
  atau `packages/terminal-drivers`. Setiap commit ada baris Co-Authored-By. Ralat pelayan baharu
  semuanya berkunci mesej (tiada teks Melayu mentah).
- **Migrasi:** menambah sahaja.
- **Ujian:** ujian modul dijalankan semula sendiri, dengan keputusan yang sama seperti laporan agent.
  `test-nav-structure` lulus.
- **Pelayar:** pelayan binaan dijalankan pada salinan dengan data demo, Super Admin disegerakkan dan
  terjemahan Inggeris diisi melalui langkah tambah-sahaja yang sama seperti production. Skrin dibuka
  sebagai Super Admin, HR, penyelia dan staf, dalam paparan Inggeris dan Melayu, pada 1366 dan 1024.
  Tiada ralat konsol, tiada permintaan keluar, dan sidebar muat. Selepas itu salinan dipulihkan ke
  keadaan sebelum semakan dan fail log masuk demo sementara dipadam.

### Kos Projek
- Senarai, butiran projek (Ahli & Jam, Kos Lain, Tuntutan & Perbelanjaan, Laporan), Tetapan, dan
  "Projek Saya" untuk staf berfungsi.
- Penyelia hanya melihat projeknya sendiri, dan kos buruh disembunyikan daripadanya.
- CSV laporan bertajuk dalam bahasa pembaca (EN: "Month, Hours, Estimated Labour Cost (RM)…";
  BM: "Bulan, Jam, Kos Buruh Anggaran (RM)…").
- Dialog rekod jam staf memaparkan peraturan jam hadir.
- **Dibetulkan oleh saya (commit b8d09db):** nama projek terpecah enam baris dalam senarai pada 1366.
  Lajur itu kini lebih lebar, dan pada 1024 jadual ditatal mendatar seperti Rekod Kehadiran.

### LMS
- Senarai kursus, butiran kursus (Pelajaran, Kuiz, Tugasan, Kemajuan) dan CSV kemajuan dalam kedua-dua
  bahasa berfungsi.
- Butang Buang dinyahdayakan selepas ada cubaan.
- **Aliran staf penuh dicuba dalam pelayar:** loceng "1 kursus lewat", tandakan pelajaran selesai,
  kuiz 5 soalan termasuk satu soalan pelbagai jawapan, keputusan "Lulus 100%", dan sijil direkodkan
  (sah hingga 31/12/2027). Selepas itu amaran loceng hilang.

### Akses Pintu
- Tab Kumpulan, Jadual Mingguan dan Pelan Berkesan berfungsi, termasuk semakan "boleh lalu pada masa
  ini?". Kad akses pintu staf dalam Rekod Saya juga berfungsi.
- Sepanduk "Belum dihantar ke terminal" ada pada setiap skrin.
- Selepas semua larian: 0 arahan terminal, dan peranti kekal tidak aktif.

## Kecacatan yang tinggal (boleh tunggu)

- Kata jamak: "1 projects", "1 groups" (sama seperti "1 days" sedia ada).
- **Akses Pintu:**
  - Peranan tanpa kebenaran yang membuka URL terus melihat tab dan sepanduk bersama mesej kebenaran,
    dan bukan mesej sahaja.
  - Cip pintu dalam senarai kumpulan agak sempit ("Rumah Mayat · door 1 / Terminal inactive").
- **Data demo Akses Pintu:** salinan hanya ada satu terminal (Rumah Mayat), jadi semua kumpulan demo,
  termasuk "Pintu Utama Staf", menunjuk kepadanya. Elakkan modul ini dalam demo sehingga ada terminal
  pintu sebenar.

## Keputusan dasar yang dipilih paling selamat (pemilik perlu sahkan)

**Kos Projek**
- Kadar sejam = gaji asas ÷ 26 ÷ 8, tanpa kos tambahan majikan (boleh diubah dalam Tetapan).
- Semua angka buruh dilabel "anggaran", dan dikira daripada gaji asas semasa.
- Jam sehari melebihi jam hadir ditolak.
- Tempoh gaji yang bukan draf atau dalam proses mengunci jam.
- Hanya tuntutan dan perbelanjaan yang sudah lulus boleh ditanda kepada projek.

**LMS**
- Semua pelajaran perlu selesai sebelum kuiz.
- Cubaan dikira apabila kuiz dibuka.
- Tiada ulang selepas lulus.
- Soalan dikunci selepas cubaan pertama.
- Markah dibundar ke bawah.
- Soalan pelbagai jawapan dinilai semua-atau-tiada.
- Kursus tidak terbuka kepada semua secara lalai.
- Tiada muat naik video. Video hanya melalui pautan, dan dibenam hanya dari hos yang disenaraikan oleh
  pentadbir (kosong secara lalai).

**Akses Pintu**
- Cuti umum ditutup secara lalai.
- Peraturan jabatan meliputi jabatan itu sahaja.
- Maksimum 3 julat sehari dan tiada julat melepasi tengah malam.
- Staf tidak aktif dikecualikan.
- Terminal yang ada dalam kumpulan tidak boleh dibuang.
- Penulisan ke terminal tidak dibina dalam gelombang ini. Reka bentuknya ada dalam
  `docs/reka-bentuk-akses-pintu-terminal.md`.

## Dokumen yang pemilik perlu sediakan

- **Akses Pintu:**
  - Hikvision *ISAPI Developer Guide – Person-Based Access Control* (perlu log masuk rakan kongsi,
    https://tpp.hikvision.com/).
  - Manual DS-K1T342 untuk versi perisian tegar di tapak.
  - Manual ZKTeco SenseFace 3 dan dokumen protokol PUSH/ADMS (melalui pengedar tempatan).
- **OCR:** keputusan OCR tempatan atau awan, dan notis PDPA kepada staf; 50 hingga 100 sampel resit.
  Lihat 10 soalan dalam dokumen.
- **Flutter:**
  - Akaun pembangun (Google Play, Huawei AppGallery, Apple).
  - Domain HTTPS.
  - Dasar GPS dan swafoto.
  - Telefon ujian Huawei.
  - Lihat 15 soalan dalam dokumen.

## Dapatan daripada kod semasa menulis dokumen (sedia ada pada 8f6e541, belum dibetulkan)

- `POST /api/justifications/:id/decision` tidak menghalang pegawai meluluskan sebab lewat miliknya
  sendiri (cuti, OT, tuntutan dan perbelanjaan sudah menghalangnya). Disahkan dalam kod.
- Resit dan dokumen cuti menyimpan metadata foto (EXIF, boleh termasuk GPS).
- Ralat muat naik resit tiada kunci mesej.

## Keputusan ujian

| Cawangan | Typecheck (akar, pelayan, web) | build:prod | Suite penuh (oleh agent) |
|---|---|---|---|
| `g2-kos-projek` | lulus | lulus | 70/71 lulus; gagal: `test-mobile-punch` (05:00 dan 05:08) |
| `g2-lms` | lulus | lulus | 71/72 lulus; gagal: `test-mobile-punch` (05:05 dan 06:10; 8f6e541 gagal sama) |
| `g2-akses-pintu` | lulus | lulus | 69/71 lulus; gagal: `test-mobile-punch` (06:02 dan 06:05), dan `test-half-day-leave` sekali kerana proses tergantung selepas lulus (lulus apabila diulang) |

- **`test-mobile-punch`:** gagal pada 8f6e541 juga sebelum pagi, dan lulus 76/76 apabila jam dianjak ke
  sekitar 09:00. Ia bergantung pada waktu, bukan kesan cawangan ini.
- **`test-staff-records`:** gagal satu semakan sekali apabila dijalankan bersendirian pada `g2-lms`,
  tetapi lulus dalam suite. Kod itu tidak disentuh oleh cawangan tersebut.
- **Selepas commit b8d09db** pada `g2-kos-projek`: semakan jenis web lulus dan binaan web lulus.

## Langkah seterusnya (keputusan pemilik)

- Ketiga-tiga cawangan modul belum digabung antara satu sama lain atau ke main. Dijangka ada konflik
  kecil di hujung `labels.ts`, `en.ts`, `LABEL_GROUPS`, `schema.prisma` dan `penjana.mts`.
- **Pemasangan ke VPS kemudian memerlukan:**
  - migrasi 021–023
  - `build:prod`
  - terjemahan tambah-sahaja selepas laluan terjemahan dibaca
  - penyegerakan Super Admin
- Cadangan: gabung dan pasang selepas demo 5 Jan, bersama `pembetulan-raptai-5jan` dan pembetulan
  Sebab Lewat (pemohon sendiri).
