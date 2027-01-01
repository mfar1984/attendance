# Laporan raptai demo 5 Jan (Peringkat 1), 1 Jan 2027

Laptop, salinan `attendance_demo`, binaan 8f6e541, jam palsu Selasa 5 Jan. Tiada push, main dan VPS
tidak disentuh, tiada kata laluan atau kod 2FA digunakan (sesi raptai dicipta terus dalam salinan).

## Keputusan

- **Pemasangan sebelum demo: TIDAK diperlukan.** Tiada kecacatan yang menghalang demo. Satu risiko
  prosedur (Tandakan dibayar) diselesaikan dalam `docs/demo-selasa.md`.
- Pembetulan tahap (ii): cawangan tempatan `pembetulan-raptai-5jan`, 11 commit atas 8f6e541, belum
  di-push. Blok pilihan jika pemilik mahu memasangnya: `docs/blok-pasang-pembetulan-raptai.txt`
  (tiada migrasi; 22 terjemahan baharu; servis berhenti 3–5 minit).

## Apa yang dijalankan

1. `tutup` pada 08:45, kemudian PAGI 5 JAN langkah 1–4 tepat seperti dokumen pada 09:15, dan sekali lagi
   pada 09:25 dari sandaran yang sama. Output langkah 3 seperti dijangka, 0 sambungan keluar.
   Papan pemuka: 09:15 = Hadir 25, Lewat 2, Tidak hadir 1, Bercuti 4; 09:25 = 26/3/0/4 (sama dengan
   jadual dokumen). Baris 09:15 ditambah ke dokumen.
2. Skrip 20 minit penuh sebagai HR, penyelia, staf dan Super Admin, Inggeris dan Melayu, 1366×768 dan
   1024×768: Sembunyikan, Rehat staf 1 dan 5001 ("2 hari dikemas kini ..."), Rekod Bermasalah,
   pengumuman, mohon cuti, slip PDF, aras 1 dan 2 bagi cuti/OT/tuntutan/perbelanjaan, proses, lulus dan
   bayar gaji Disember, semua skrin HR. Semua langkah berjaya. Super Admin 74/74 laluan tanpa ralat
   konsol, API gagal atau limpahan dalam kedua-dua bahasa. Tiada limpahan pada 1024×768.
3. `buang` selepas larian penuh: 0 tempoh gaji, 0 slip (termasuk slip staf bukan demo), 4 resit
   dipadam, rantaian dan 2 tetapan dipulihkan.

## Kecacatan mengikut tahap

### (i) Menghalang demo

Tiada kecacatan kod. Satu risiko:

- **Tandakan dibayar di production** menghantar notifikasi "Gaji ... sudah dibayar" kepada setiap staf
  dalam tempoh, termasuk staf no. 1 dan 5001 (bukan demo, dikekalkan), melalui SMS/Telegram/e-mel jika
  saluran hidup. Gerbang demo hanya menyekat staf demo. Tindakan: dokumen demo kini berkata berhenti
  pada Lulus dan jangan tekan Tandakan dibayar di production.

### (ii) Kelihatan semasa demo, kosmetik — dibetulkan pada `pembetulan-raptai-5jan`

| Skrin | Kecacatan pada 8f6e541 | Pembetulan |
|---|---|---|
| Slip Gaji Saya, slip HR | Baris sistem Melayu dalam paparan Inggeris: "Gaji asas", "KWSP (pekerja)", "Kerja lebih masa diluluskan (3.50 jam)", "(8 hari × RM20.00)" | Dibaca semula ke label ikut bahasa (corak butiran Rekod Bermasalah); slip Melayu tidak berubah |
| Pengumuman, rekod staf, Sebab Lewat, statutori, terminal | "09:30 PG", nama bulan Melayu | Format tarikh/masa ikut bahasa pembaca |
| Lebih Masa, Tuntutan, Perbelanjaan, Import, Tetapan Gaji, Aplikasi | Teks Inggeris lama dalam DB: "Nothing in this system pays anybody yet" (OT dan tuntutan) walaupun gaji kini membayarnya; 3 lagi | 5 label diberi kunci baharu supaya tambah-sahaja membawa teks semasa |
| Toast aras (OT, tuntutan, perbelanjaan) | "level 1 of 2 signed.Awaiting level 2" | Ruang ditambah oleh kod; seed memangkas teks (5 label dibetulkan) |
| Kelulusan cuti aras 1 | "diluluskan — 0 hari ditulis ke kalendar" | Notis aras: "Ling Siew Hua’s leave: level 1 of 2 signed. Awaiting level 2 (...)" |
| Kelulusan tuntutan | Amaran "memerlukan resit ... akan ditolak" bagi perbatuan (tidak perlu resit), kemudian lulus | Amaran ikut kategori dan baris tanpa resit, sama dengan semakan pelayan |
| Gaji › Proses | X di penjuru meninggalkan baris DRAF/0; angka "294400.52" | X menyegar; "294,400.52" |
| Sebab Lewat & Tidak Hadir | Lencana 4, skrin "No justifications" (julat dari 1 Jan; sebab bertarikh 28–30 Dis) | Julat lalai bermula pada sebab menunggu tertua |
| Mohon cuti (staf) | "Baki selepas semua permohonan: 12" untuk 2 hari daripada baki 12 | Permohonan ini ditolak (10) |
| Dialog OT | "HOURS 1h 30m hours" | "1h 30m" |
| Rekod Bermasalah | Toast "... exception for — resolved." | "... for ID UJIANOPS1 resolved." |

Dokumen demo (tanpa kod): Rekod Bermasalah tiada dapatan demo yang terbuka minggu ini (12 terbuka
semuanya data sebenar lama); cara menunjuk penyelesaian ditulis semula. Nota bagi setiap kecacatan
(ii) di atas ditambah supaya pembentang tahu apa yang dilihat pada 8f6e541.

### (iii) Boleh tunggu

- Mesej ralat pelayan tanpa kunci mesej: 575 `badRequest/conflict/notFound/forbidden` + 15 `HttpError`
  dalam 65 fail (contoh "Peranan tidak dijumpai", "Tarikh tamat sebelum tarikh mula") muncul dalam
  Melayu pada paparan Inggeris. Tiada satu pun dicetuskan oleh aliran demo dalam raptai. Ralat
  kebenaran (403) sudah berkunci dan diterjemah.
- Notifikasi dan e-mel: teks dibina di pelayan dalam Melayu tanpa pembaca (contoh "Cuti AL anda ...
  DILULUSKAN", "Gaji ... sudah dibayar"). Skrin Profil sendiri menyatakannya. Loceng dalam aplikasi
  sudah Inggeris.
- Eksport: CSV gaji (komen "hingga", "Dijana", "slip"), Ringkasan Bulanan (nama fail "ringkasan-...",
  tajuk lajur "No. Staf, Nama, Jabatan, Hadir, Lewat ..."), eksport laporan gaji (komen Melayu).
- Log Aktiviti: butiran dijana pelayan dalam Melayu ("62 slip, bersih RM...", "aras 1/2").
- "1 days" / "2 days" tatabahasa; tarikh tanpa tahun dalam Rekod Bermasalah ("12/10"); "RM294,400.52"
  tanpa ruang; penapis tahun gaji menyenaraikan 2028; staf waktu anjal "lewat" dikira dari 08:00.
- Tuntutan berkategori perlu resit tetapi tanpa baris boleh diluluskan (0 baris = 0 tanpa resit).
- Ujian `test-mobile-punch` gagal sebelum subuh (04:06, sama pada 8f6e541; lulus dengan jam +5 jam).
- Data yang ditaip dalam Melayu (nama elaun, jenis cuti, bilik, aduan, gred KPI, nama tempoh "Gaji
  November 2026", keterangan peranan) kekal Melayu dalam paparan Inggeris: itu data, bukan antara muka.

## Data demo (hospital)

Masuk akal secara keseluruhan:
- Papan pemuka: 64 staf aktif, 8 jabatan klinikal dan sokongan, syif pagi/petang/malam, 4 bercuti.
  Kad "Mula di sini" menunjukkan "3 daripada 64 staf dipetakan" kerana staf demo sengaja tidak dihantar
  ke terminal: tekan Sembunyikan sebelum demo (dokumen sudah menyatakannya).
- Toast "1 terminal offline: Rumah Mayat" muncul pada setiap halaman HR/penyelia: terminal sebenar.
- Slip November Ling Siew Hua (Wad): asas RM3,400, elaun rumah dan kritikal, elaun syif malam 8 hari,
  OT 3.5 jam, KWSP 11% dan majikan 13% atas RM4,200, bersih RM3,762.95: munasabah bagi jururawat.
- Kelulusan menunggu: cuti, 3 OT, 3 tuntutan (perbatuan, perubatan, perjalanan), perbelanjaan dengan
  resit PDF. Latihan BLS dan kebakaran, sijil hampir tamat; 11 tempahan bilik (2 pada hari demo);
  5 aduan (akaun HR); iklan Jururawat Terlatih, Juruteknologi Makmal, Pemandu Ambulans dan surat tawaran.
- Carta organisasi: "4 daripada 64 tiada dalam carta" (staf bukan demo). Gaji Disember: 2 staf aktif
  tanpa gaji asas dilangkau (bukan demo).
- Dokumen Staf: 0 dokumen dalam data demo (skrin kosong jika dibuka).

## Ujian

- Ujian baharu `scripts/test-raptai-5jan.mts`: 67 semakan lulus.
- Semakan jenis: akar (`tsc --build`), web dan pelayan bersih. `build:prod` lulus.
- Suite penuh: 70 daripada 71 lulus pada 04:00; satu yang gagal (`test-mobile-punch`, semakan rekod
  hari ini) gagal sama pada 8f6e541 pada jam itu dan lulus 76/76 dengan jam +5 jam: bergantung pada
  waktu, bukan kesan pembetulan ini.
- Pelayar selepas pembetulan (binaan baharu, paparan Inggeris): setiap baris jadual (ii) disahkan;
  Super Admin diulang selepas pembetulan: 82/82 laluan (termasuk ruang staf) tanpa ralat konsol, API
  gagal atau limpahan. Seed tambah-sahaja pada salinan raptai: P7a 200, kod=6657 db=6657, ditulis 22,
  tiada teks "dikekalkan".
- HR: tujuh laluan Tetapan/Staf yang dibuka terus melalui URL menjawab 403; menu HR (64 laluan, dikira
  dengan fungsi menu sebenar) tidak mengandungi satu pun daripadanya.

## Kemas kini 1 Jan (selepas 09:20): Sebab Lewat dan 2FA Pilihan

Atas `pembetulan-raptai-5jan`, tempatan sahaja, tiada push, main dan VPS tidak disentuh. Tip baharu
a365b2a (17 commit atas 8f6e541; 6 commit baharu atas e395851). Tiada migrasi, tiada perubahan
apps/agent, AGENT_VERSION atau install-agent.sh.

- ef0c7e5: pemohon tidak boleh meluluskan, menolak atau mengembalikan Sebab Lewat sendiri (403,
  `own_request`, mesej berkunci BM/EN). Justifikasi tiada wakil pelulus; wakil cuti sudah melangkau
  permohonan pewakil sendiri.
- 56de7f8: corak yang sama pada KPI (muktamad/buka semula; gred memberi bonus KPI), bonus/komisen
  (lulus/batal) dan pinjaman/pendahuluan (lulus/batal).
- 3b1433e: `scripts/test-keputusan-sendiri.mts`, 50 semakan (gagal 7 pada laluan Sebab Lewat lama).
- 1957579 + 74af6b9 + a365b2a: 2FA Wajib/Pilihan (lihat di bawah), `scripts/test-2fa-pilihan.mts`
  (45 semakan), dan satu tanda baca yang dilihat semasa semakan skrin.

Kelulusan lain yang disemak: cuti, OT, tuntutan, perbelanjaan sudah dilindungi. Tiada langkah kelulusan
bagi tempahan bilik (tempah terus), latihan/sijil (HR mendaftar) dan surat tawaran (kepada pemohon luar).
Corak lain, dilapor sahaja: tutup dapatan Rekod Bermasalah (nota teknikal, tiada angka berubah),
kelulusan tempoh gaji (kolektif), status aduan (pengendali), pemohon pengambilan (orang luar).

### 2FA Pilihan

- Tempat: Tetapan > Integrasi > tab Keselamatan, kumpulan "Pengesahan Dua Faktor (2FA)". Hanya peranan
  dengan `settings.security` (ubah) boleh menukarnya; dalam data demo hanya Super Admin.
- Lalai kekal: tiada baris tetapan, jadi REQUIRE_ADMIN_2FA memutuskan (production: Wajib).
- Pilihan: admin tanpa 2FA log masuk dengan kata laluan sahaja; akaun yang ada 2FA masih diminta kod dan
  boleh mematikannya sendiri di Profil dengan kata laluan semasa; admin dengan kebenaran `reset` boleh
  menetapkan semula 2FA akaun lain. Semua dicatat dalam log audit dan log aktiviti.
- Jurang: tiada skrin untuk mendaftar 2FA. Akaun yang 2FA-nya dimatikan atau ditetapkan semula tidak
  boleh mendaftar semula dari web; jika tetapan kembali Wajib, akaun itu tidak boleh log masuk.
- Perubahan kelakuan di dev sahaja (REQUIRE_ADMIN_2FA=false): akaun admin yang ada 2FA kini sentiasa
  diminta kod. Di production (true) tiada perubahan. Blok P0 berhenti jika production ada false.

### Ujian dan raptai (1 Jan, 10:00–10:45)

- Semakan jenis akar, web dan pelayan bersih; `build:prod` lulus (juga dalam worktree raptai).
- Suite penuh pada 74af6b9 (10:00–10:20): 71/73. Dua yang gagal tidak berulang: `test-staff-records`
  (satu semakan aset `/api/saya/rekod`) dan `test-unpaid-leave-pay` (tamat masa 600 s). Kedua-duanya
  lulus sendiri (314/314; 25 s) dan dalam urutan suite yang sama (10/10). Tiada transaksi MySQL terbuka
  selepas itu. Suite akhir pada a365b2a
  (10:35–10:43, tanpa beban lain): 73/73 lulus, termasuk kedua-dua ujian itu.
- Raptai pasang dan undur pada `attendance_demo`: lihat hujung `docs/blok-pasang-pembetulan-raptai.txt`
  (kod 6700, ditulis 65, berubah 0, ANGKA SAMA 302, undur ke 8f6e541 bersih). Pangkalan data dipulihkan.
- Pelayar (Edge tanpa kepala, salinan raptai, Melayu dan Inggeris, 1366 dan 1024): tab Keselamatan
  (kumpulan 2FA, amaran, simpan, sumber), HR tidak nampak tab dan PUT 403; dalam Pilihan HR dan penyelia
  masih diminta kod, staf tidak; penyelia mematikan 2FA di Profil (kata laluan salah ditolak dahulu);
  akaun sementara berperanan Super Admin menetapkan semula 2FA HR (butang tiada pada baris sendiri dan
  pada akaun tanpa 2FA); kembali Wajib: HR dan penyelia ditolak `totp_setup_required`. Tiada ralat
  konsol, tiada limpahan, tiada perkataan Melayu dalam kumpulan 2FA paparan Inggeris. Log audit: 2
  perubahan tetapan, 1 dimatikan sendiri, 1 set semula; log aktiviti sama.
- Petunjuk medan kod di halaman log masuk kini neutral untuk kedua-dua mod ("If your account has 2FA,
  enter the 6-digit code ..."), kerana halaman itu tidak boleh tahu mod tanpa memberitahu pelawat yang
  belum log masuk sama ada akaun admin mungkin tanpa 2FA.
