# Roadmap: menutup jurang dengan HRMS Info-Tech

Dikemas kini: 31/12/2026. main 8f6e541 di-push dan **live di production sejak 31/12 16:52** untuk demo 5/1/2027 (melalui `docs/blok-pasang-teks-inggeris.txt`; Super Admin 302/302 melalui skrin 15:35; semakan laman live 17:33 lulus). Langkah terjemahan dalam semua blok diperbetulkan selepas pemasangan ini (label disahkan berdaftar sebelum seed).
Fail ini di `docs/` dan **tidak di-commit**. Ia dikemas kini setiap kali satu perkara siap.

**Status:** siap · sedang dibuat · menunggu keputusan · menunggu dokumen · kemudian
**Saiz:** K (kecil, kurang sehari) · S (sederhana, 1–3 hari) · B (besar, lebih 3 hari atau berisiko)

## Peta branch

| Branch | Isi | Di mana |
|---|---|---|
| `main` (8f6e541) | Semua Pusingan 1 hingga 4A, Gelombang 1, F5/F6/F9/F11, data demo hospital, D1, D2 dan pembetulan pasca pasang | GitHub (push 31/12/2026: 28be850, f047997, f402a44, kemudian 8f6e541). Production 8f6e541 sejak 31/12/2026 16:52 (sandaran pelayan `/var/backups/attendance/pra-8f6e541-2026-12-31-164820.sql`) |
| `panel-admin-1` hingga `panel-admin-5` | Pusingan 1 hingga 4A, setiap satu dibina di atas yang sebelumnya | PC ini sahaja |
| `panel-admin-6` | Branch integrasi Gelombang 1; kini sama dengan `main` | PC ini sahaja |
| `p6-*` (5 branch) | Kerja setiap agent, digabung satu demi satu ke `panel-admin-6` | PC ini sahaja |
| `pembetulan-demo-5jan` (f047997) | Di atas `main`: resit PDF untuk perbelanjaan demo, dan enjin kehadiran tidak menulis "tidak hadir" sebelum syif bermula | Kini sama dengan `main` (fast-forward dan push 31/12/2026) |
| `pembetulan-pasca-pasang` | Di atas `main`: status "masih bekerja" bukan "tidak lengkap", dapatan tidak berganda dan tulis rekod tahan perlumbaan, nama pola kerja dalam Rekod Kehadiran, mesej kebenaran ikut bahasa paparan, OT demo dalam tetingkap imbasan, arahan `kemas` | Kini sama dengan `main` (fast-forward dan push 31/12/2026). Blok pelayan: `docs/blok-pasca-pasang.txt` (A: Super Admin, B: kod f402a44) |
| `terjemah-butiran-dapatan` | Di atas `main` f402a44 (tidak termasuk `pembetulan-kemas`): c418ffa butiran Rekod Bermasalah ikut bahasa paparan (termasuk baris lama, tiada migrasi), 9c4bfd6 loceng amaran ikut bahasa paparan; ujian `test-exception-detail`, `test-alert-words`; suite 69/69 | Digabung dengan 007c315 dalam `pasang-teks-inggeris` (cherry-pick: 2fa53b1, 92b021a, + 8f6e541 pembetulan jenis ujian) dan di-push ke main 31/12/2026 |
| `pembetulan-kemas` | Di atas `main` f402a44: arahan `kemas` diterima (jadual arahan tunggal), ujian baris arahan `scripts/test-data-demo-cli.mts` | Dalam main 8f6e541 (push 31/12/2026) |
| `pembetulan-raptai-5jan` (a365b2a) | Di atas `main` 8f6e541, 17 commit: kosmetik raptai demo 5 Jan (11), keputusan atas permohonan/rekod sendiri ditolak bagi Sebab Lewat, KPI, bonus/komisen dan pinjaman/pendahuluan (ef0c7e5, 56de7f8, 3b1433e), 2FA admin Wajib/Pilihan di Tetapan > Integrasi > Keselamatan, lalai kekal Wajib (1957579, 74af6b9, a365b2a). Tiada migrasi; 65 terjemahan baharu | PC ini sahaja, BELUM di-push; blok `docs/blok-pasang-pembetulan-raptai.txt` menunggu kata "push" pemilik |

Production memerlukan migrasi 005 hingga 020. Panduan demo: `docs/panduan-production-demo.md`, blok untuk
Claude di pelayan: `docs/blok-claude-production.txt`, skrip demo: `docs/demo-selasa.md`. Bundle sebelum gabung:
`F:\Backup\attendance\2026-12-31\attendance-pra-gabung-main.bundle`; selepas push f047997:
`F:\Backup\attendance\2026-12-31\attendance-pasca-push-f047997.bundle`; selepas push f402a44:
`F:\Backup\attendance\2026-12-31\attendance-pasca-push-f402a44.bundle`; selepas push 8f6e541:
`F:\Backup\attendance\2026-12-31\attendance-pasca-push-8f6e541.bundle`.

## Sudah siap (sebelum Gelombang 1)

| Perkara | Status | Branch |
|---|---|---|
| Sidebar padat 1366x768, kiraan kelulusan | siap, di production | `main` |
| Pembaikan keselamatan (papan pemuka, foto profil, statistik ingest) dan angka gaji | siap, di production | `main` |
| Pusingan 1: label tempoh, LINDUNG 24 Jam, medan gaji staf, tuntutan melalui slip, cuti separuh hari dan prorata | siap | `panel-admin-1` |
| Pusingan 2A: jadual julat PERKESO/SIP/LINDUNG sebagai data (lalai MATI) | siap | `panel-admin-2` |
| Pusingan 3A: ruang Saya (layan diri staf), penilaian kendiri KPI | siap | `panel-admin-3` |
| Pusingan 3B: surat tawaran, senarai semak masuk/keluar, carta organisasi | siap | `panel-admin-4` |
| Pusingan 4A: aduan staf, latihan dan sijil, tempahan bilik | siap | `panel-admin-5` |

## Gelombang 1: lima agent serentak

### Peruntukan

| Agent | Branch | Worktree | DB ujian | Port (pelayan / ingest) | Migrasi | Awalan label |
|---|---|---|---|---|---|---|
| 1 Lebih masa dan elaun | `p6-ot-elaun` | `F:\Programming\attendance-wt\a1` | `agent_a1` | 8181 / 8281 | `015-ot-elaun.sql` | `otAllow.` |
| 2 Syif dan cuti | `p6-syif-cuti` | `...\a2` | `agent_a2` | 8182 / 8282 | `016-syif-cuti.sql` | `shiftLeave.` |
| 3 Payroll berkanun | `p6-gaji-berkanun` | `...\a3` | `agent_a3` | 8183 / 8283 | `017-gaji-berkanun.sql` | `statutory.` |
| 4 Rekod staf | `p6-rekod-staf` | `...\a4` | `agent_a4` | 8184 / 8284 | `018-rekod-staf.sql` | `staffRec.` |
| 5 API aplikasi telefon | `p6-api-telefon` | `...\a5` | `agent_a5` | 8185 / 8285 | `019-api-telefon.sql` | `mobile.` |

Fail kongsi (`schema.prisma`, `labels.ts`, `en.ts`, `nav.ts`, `permissions.ts`, `payroll-run.ts`) digabung
oleh penyelaras. Agent hanya menjalankan typecheck dan ujian sendiri (PC ini ada 6 teras logik). Suite penuh,
semakan pelayar dan semakan bebas dibuat semasa penggabungan.

### Agent 1: Lebih masa dan elaun (`p6-ot-elaun`)

| Perkara | Status | Saiz | Kebergantungan |
|---|---|---|---|
| Pembundaran OT (contoh: ke 15/30 minit) | siap (lalai MATI; digabung 535b799) | K | peraturan OT sedia ada |
| Had minimum dan maksimum OT (sehari, sebulan) | siap (lalai MATI; digabung 535b799) | K | |
| OT awal sebelum syif | siap (lalai MATI; digabung 535b799) | S | jadual syif |
| OT ditolak dengan masa lewat | siap (lalai MATI; digabung 535b799) | K | enjin kehadiran |
| Kadar berbeza selepas tengah malam | siap (lalai MATI; digabung 535b799) | S | syif merentas hari |
| Rehat makan malam ditolak dari OT | siap (lalai MATI; digabung 535b799) | K | |
| Elaun automatik ikut kehadiran (syif, makan, kehadiran penuh; hari biasa / hujung minggu / cuti umum) | siap (lalai MATI; digabung 535b799) | B | cuti umum, rekod kehadiran |
| Pratonton elaun dan OT sebelum masuk gaji | siap (lalai MATI; digabung 535b799) | S | `payroll-run.ts` |

Semua lalai MATI. Slip dan tempoh yang terkunci tidak disentuh.

### Agent 2: Syif dan cuti (`p6-syif-cuti`)

| Perkara | Status | Saiz | Kebergantungan |
|---|---|---|---|
| Waktu kerja anjal (flexi) | siap (lalai MATI; digabung 46bf250) | S | pola kerja |
| Pengesanan syif automatik ikut waktu masuk | siap (lalai MATI; digabung 46bf250) | S | enjin kehadiran |
| Kalendar cuti bulanan | siap (paparan staf di Saya lalai MATI; digabung 46bf250) | K | |
| Amaran siapa lagi bercuti di jabatan yang sama semasa meluluskan | siap (maklumat sahaja, tidak menghalang; digabung 46bf250) | K | |
| Pelulus ganti dengan tempoh | siap untuk cuti sahaja (OT, tuntutan, perbelanjaan: kemudian; digabung 46bf250) | S | aliran kelulusan |
| Kemas kini pukal yang direkod dalam audit | siap (kebenaran baharu; gaji dan baki cuti tidak termasuk; digabung 46bf250) | S | log aktiviti |

### Agent 3: Payroll berkanun (`p6-gaji-berkanun`)

| Perkara | Status | Saiz | Kebergantungan |
|---|---|---|---|
| PCB mengikut Spesifikasi Kaedah Pengiraan Berkomputer LHDN 2026, diuji dengan contoh rasmi | sebahagian: aliran cadangan, terima dan ganti siap (lalai MATI); formula menunggu dokumen LHDN (laman menolak muat turun automatik) | B | dokumen LHDN; medan staf (Pusingan 1) |
| Maklumat TP1 / TP3 | siap (staf lihat sendiri di Saya) | S | PCB |
| Borang EA | sebahagian: PDF "Ringkasan Saraan Tahunan" yang menyatakan ia bukan Borang EA rasmi; borang rasmi menunggu panduan LHDN | S | slip setahun |
| Fail CP39 | menunggu dokumen: manual e-CP39 / spesifikasi PCB 2027 | S | format rasmi LHDN |
| Notis CP21 | menunggu dokumen: sejak 1 Jan 2024 dihantar dalam talian melalui MyTax e-SPC; manual e-SPC disekat | K | |
| Fail caruman KWSP dan PERKESO | PERKESO siap (spesifikasi rasmi v2.1, sama dengan contoh rasmi); KWSP menunggu panduan CSV e-Caruman | S | format rasmi |
| Fail bank melalui templat yang boleh ditetapkan | siap (tiada format bank disertakan; pentadbir isi dari dokumen bank) | S | |
| Jadual KWSP (Jadual Ketiga, Oktober 2025) | menunggu dokumen: fail PDF belum ada | S | fail daripada anda |

PCB lalai MATI, masukan tangan kekal, dan sistem tidak mendakwa disahkan LHDN.

### Agent 4: Rekod staf (`p6-rekod-staf`)

| Perkara | Status | Saiz | Kebergantungan |
|---|---|---|---|
| Dokumen staf dengan kebenaran dan log akses | siap (digabung 935e06c) | S | storan fail |
| Peringatan tamat pasport, permit, tempoh percubaan dan sijil | siap (digabung 935e06c) | S | loceng amaran |
| Aset syarikat dipinjam staf | siap (digabung 935e06c) | S | |
| Insurans | siap (digabung 935e06c) | K | |
| Sejarah pangkat dan gaji | siap (digabung 935e06c) | S | medan gaji staf |
| Pengumuman, memo dan polisi dengan pengesahan sudah dibaca | siap (digabung 935e06c) | S | ruang Saya |

### Agent 5: API aplikasi telefon (`p6-api-telefon`)

| Perkara | Status | Saiz | Kebergantungan |
|---|---|---|---|
| Token akses dan segar semula untuk aplikasi | siap (lalai MATI; digabung a121c2b) | S | log masuk sedia ada |
| Ikatan peranti | siap (lalai MATI; digabung a121c2b) | K | token |
| Clock-in GPS dengan geofence disemak di pelayan | siap (lalai MATI; digabung a121c2b) | S | koordinat lokasi |
| Punch luar talian tanpa pendua | siap (lalai MATI; digabung a121c2b) | S | |
| GPS palsu ditanda sebagai pengecualian | siap (lalai MATI; digabung a121c2b) | K | jenis pengecualian |
| Swafoto pilihan dengan tempoh simpan | siap (lalai MATI; digabung a121c2b) | S | storan, tetapan simpanan |
| Asas notifikasi push (FCM, APNs, Huawei Push Kit) | siap (lalai MATI; digabung a121c2b) | S | saluran notifikasi |
| Dokumentasi API untuk Flutter | siap (lalai MATI; digabung a121c2b) | K | semua di atas |

Semua lalai MATI. Tiada padanan muka biometrik.

### Penyelaras (saya)

| Perkara | Status | Saiz |
|---|---|---|
| Sandaran: git bundle, docs dan dump dev di `F:\Backup\attendance\2026-12-31` | siap | K |
| Lengkapkan data 5000 "Staf Ujian" di dev (jawatan, gaji, jantina, tarikh lahir, KWSP/PERKESO/cukai, bank, pola kerja, ketua) | siap: `scripts/dev-isi-staf-ujian.mts`, commit 49e42ac di `panel-admin-6`; No. KP sedia ada (semua 900101) tidak diubah | S |
| Gabung setiap agent ke `panel-admin-6`, typecheck, build, suite penuh | siap: kelima-lima digabung (535b799, 46bf250, 6e1792c, 935e06c, a121c2b) | S |
| Semakan pelayar laptop dan telefon | siap pada laptop 1366x768 (pentadbir dan staf): 15 skrin pentadbir dan 5 skrin staf dibuka tanpa ralat, tiada limpahan, tiada gelung permintaan; sidebar muat (bawah 640 px); 16 laluan pentadbir ditolak 403 untuk staf. Telefon (390 px): 15 skrin pentadbir dan 4 skrin staf tanpa limpahan selepas baris tab dibetulkan supaya boleh ditatal (7a579bf). Inggeris: 15 skrin tanpa teks Melayu tertinggal | K |
| Semakan bebas kiraan wang dan keselamatan | siap: 12 dapatan; F1, F2, F3, F4, F7, F10 dibetulkan dengan ujian (lihat "Dapatan semakan bebas"); laluan Bearer dan token tidak dapat dipintas (35 helah laluan) | S |
| Pembetulan semakan bebas | siap: 6bb9d15 (F1, F2), 32949eb (F3), b901fc2 (F4), 98eb66f (F7), 8304aa7 (F10); typecheck, build web dan suite penuh 62/62 lulus | S |
| Buang worktree a1 hingga a5 dan pangkalan data agent_a1 hingga agent_a5 | siap; branch p6-* kekal tempatan (sudah digabung). Folder nota agent di `F:\Programming\attendance-wt` (skrip probe, dokumen PERKESO rasmi) disimpan untuk rujukan | K |
| Raptai pemasangan 005 hingga 019 dan kemas kini panduan | siap: `raptai_p6`, 72 jadual asal tidak berubah, 50 jadual dan 37 lajur baharu, kali kedua 0 perubahan, undur B pulih sepenuhnya; panduan dikemas kini (langkah 3, 6, 7, 8 dan rekod raptai) | K |

## Gelombang 2: dimulakan 1 Jan 2027 atas arahan pemilik (setiap modul pada cawangan tempatan sendiri dari 8f6e541, tiada push)

| Perkara | Status | Saiz | Kebergantungan |
|---|---|---|---|
| Aplikasi Flutter: Android dahulu, kemudian Huawei dan iOS | dokumen reka bentuk siap 1 Jan (`docs/reka-bentuk-aplikasi-flutter.md`): API telefon sedia ada didokumenkan, 15 jurang pelayan (G1–G15) dicadangkan, anggaran 84–120 hari kerja, 15 soalan untuk pemilik. API telefon kekal MATI; tiada kod Flutter | B | API Agent 5 |
| Kos projek | siap 1 Jan pada cawangan tempatan `g2-kos-projek` (11 commit, migrasi 021, 8 kebenaran); ujian 133 lulus; disemak di pelayar; belum digabung (lihat `docs/laporan-gelombang-2.md`) | S | gaji, kehadiran |
| Latihan dalam talian dengan video dan kuiz | siap 1 Jan pada cawangan tempatan `g2-lms` (8 commit, migrasi 022, 7 kebenaran); ujian 137 + 21 lulus; aliran staf hingga sijil dicuba di pelayar; belum digabung | S | modul latihan (Pusingan 4A) |
| Imbas resit automatik | dokumen reka bentuk siap 1 Jan (`docs/reka-bentuk-ocr-resit.md`): cadangan OCR di pelayan sendiri (Tesseract), awan hanya selepas keputusan PDPA pemilik; anggaran kira-kira 25 hari kerja; 10 soalan untuk pemilik dalam dokumen. Tiada kod | B (dahulu S) | tuntutan; perkhidmatan OCR (data keluar dari pelayan) |
| Jadual akses pintu mengikut kumpulan | modul web siap 1 Jan pada cawangan tempatan `g2-akses-pintu` (11 commit, migrasi 023, 5 kebenaran); ujian 135 lulus; tiada tulisan ke terminal atau perubahan connector; reka bentuk penulisan ke terminal: `docs/reka-bentuk-akses-pintu-terminal.md`; belum digabung | S | terminal, connector |

## Dapatan dari kod semasa menulis dokumen reka bentuk (1 Jan 2027, belum dibetulkan)

| Dapatan | Kesan | Cadangan |
|---|---|---|
| `POST /api/justifications/:id/decision` tidak memanggil `assertNotOwnRequest` (cuti, OT, tuntutan dan perbelanjaan memanggilnya) | Pegawai yang memegang `attendance.justifications › approve` dan dipautkan kepada rekod staf boleh meluluskan sebab lewat miliknya sendiri. Disahkan dalam kod 8f6e541 | DIBETULKAN 1 Jan pada `pembetulan-raptai-5jan` (ef0c7e5; juga KPI, bonus dan pinjaman dalam 56de7f8; ujian `test-keputusan-sendiri`). Belum di-push |
| Tiada skrin untuk mendaftar 2FA sendiri (TOTP hanya dicipta oleh seed dan skrip demo) | Dengan 2FA Pilihan, akaun yang mematikan 2FA atau 2FA-nya ditetapkan semula tidak boleh mendaftar semula dari web; jika tetapan kembali Wajib, atau kod diundur ke 8f6e541, akaun itu tidak boleh log masuk | Skrin daftar 2FA di Profil (kod QR + pengesahan satu kod) selepas demo |
| Resit tuntutan/perbelanjaan dan dokumen cuti menyimpan metadata foto (EXIF, boleh termasuk GPS); swafoto sudah dibuang (`stripJpeg`/`stripPng`) | Privasi staf | Buang metadata semasa muat naik |
| Ralat muat naik resit tiada `messageKey` | Teks Melayu pada paparan Inggeris | Bersama kerja ralat pelayan (iii) |

## Menunggu keputusan anda: jangan bina

| Perkara | Status | Nota |
|---|---|---|
| Banyak syarikat dalam satu pelayan atau pemasangan berasingan | menunggu keputusan | Perbandingan: `docs/perbandingan-banyak-syarikat.md` |
| Pembantu AI | menunggu keputusan | Melibatkan penghantaran data HR ke pihak luar; perlu dasar PDPA dan persetujuan |
| Perakaunan, e-Invois dan CRM | menunggu keputusan | Cadangan anda: integrasi (eksport / API), bukan bina sendiri |

## Menunggu dokumen

| Dokumen | Untuk | Status |
|---|---|---|
| KWSP Jadual Ketiga, versi Oktober 2025 (`BM-Third_Schedule_From_October2025.pdf`) | Jadual KWSP | belum ada di Downloads atau docs/ |
| Format fail bank daripada bank yang digunakan | Fail bank | belum ada |
| Format rasmi CP21 | Notis CP21 | dihantar melalui MyTax e-SPC; manual: https://mytax.hasil.gov.my/assets/pdf/e-SPC.pdf |
| LHDN: Spesifikasi Kaedah Pengiraan Berkomputer PCB 2026 | Formula PCB | https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf |
| LHDN: Spesifikasi Kaedah Pengiraan Berkomputer PCB 2027 (dilaporkan mengandungi format teks CP39) | PCB 2027, CP39 | https://www.hasil.gov.my/wp-content/uploads/Spesifikasi-Kaedah-Pengiraan-Berkomputer-PCB-2027.pdf |
| LHDN: GPHDN 1/2024 Potongan Cukai Bulanan | PCB | https://www.hasil.gov.my/wp-content/uploads/20240102-gpo-1-2024-potongan-cukai-bulanan-di-bawah-kaedah-kaedah-cukai-pendapatan-potongan-daripada-saraan-1994.pdf |
| LHDN: Tatacara Pengisian Penyata EA | Borang EA | https://www.hasil.gov.my/wp-content/uploads/T2025_tatacara-pengisian-ea_edatapraisi_ecp8d_ee-tt2024.pdf |
| LHDN: Manual Pengguna e-CP39 | Fail CP39 | https://www.hasil.gov.my/wp-content/uploads/T2025_manual-pengguna-e-cp39.pdf |
| LHDN: Tanggungjawab Majikan 2026 | Rujukan umum | https://www.hasil.gov.my/wp-content/uploads/T2026_majikan-2026.pdf |
| KWSP: Easy Guide, Preparing CSV File for e-Caruman | Fail KWSP | laman kwsp.gov.my (muat turun sendiri) |

## Pilihan paling selamat yang dibuat agent (boleh diubah)

### Agent 1: Lebih masa dan elaun

1. Setiap peraturan elaun automatik ditanda "dikira KWSP" secara lalai. Sahkan dengan KWSP dan PERKESO; tanda ini juga menentukan gaji PERKESO/SIP.
2. Pembundaran lalai ialah ke bawah. Ke atas atau terdekat boleh membayar lebih daripada minit yang diluluskan.
3. Kadar selepas tengah malam hanya dipakai jika lebih tinggi daripada kadar yang diluluskan.
4. Had OT "sebulan" dikira bagi setiap tempoh gaji, bukan bulan kalendar.
5. Elaun kehadiran penuh gagal jika ada lewat, tidak hadir atau cuti tanpa gaji. Balik awal dan hari tidak lengkap tidak menggagalkannya. Hari tidak lengkap tidak dapat elaun syif.
6. Elaun makan dikira daripada OT hari itu sebelum had sebulan.
7. Cuti umum yang jatuh pada hari rehat layak jika salah satu tanda dihidupkan.
8. OT awal hanya dikesan dalam tetingkap "awal sebelum" blok pertama pola kerja.
9. Tetingkap rehat makan malam tidak boleh merentas tengah malam.
10. Peraturan yang sudah ada dalam slip tidak boleh dipadam; nyahaktifkan sahaja.
11. Apabila peraturan OT dihidupkan, minit OT dalam slip ialah minit yang dikira; kedua-dua angka ditunjukkan dalam label baris.

### Agent 2: Syif dan cuti

1. Waktu anjal hanya untuk pola satu blok yang tidak merentas tengah malam; tidak dipakai pada hari cuti separuh hari atau dalam tempoh gaji yang diluluskan, dibayar atau ditutup. OT tidak bermula lebih awal daripada pola tetap.
2. Pengesanan syif hanya untuk hari tanpa roster; jika seri, syif yang lebih lewat dipilih; imbasan di luar toleransi kekal pada pola asal. Seorang staf hanya dalam satu kumpulan.
3. Pelulus ganti hanya untuk cuti; pelulus ganti mesti sudah boleh meluluskan cuti; tiada rantai; tidak boleh memutuskan permohonan prinsipal sendiri; tiada tandatangan dua kali. **Perlu keputusan anda:** adakah pelulus ganti juga mengambil aras kelulusan yang ditetapkan ikut peranan (bukan nama akaun) prinsipal? Kini: ya.
4. Kalendar cuti untuk staf (Saya) lalai MATI; jika dihidupkan, hanya "Cuti" dan tanda separuh hari, tanpa jenis atau sebab.
5. Kemas kini pukal: maksimum 500 staf; menukar pola kerja juga perlu kebenaran Jadual Bertugas; tiada pengiraan semula automatik selepas perubahan.

### Agent 3: Gaji berkanun

1. Medan SKBBK (LINDUNG) ditulis sebagai medan ke-11 sendiri dalam fail PERKESO, seperti spesifikasi v2.1 dan contohnya. FAQ PERKESO 30 Mei 2026 (S8) membayangkan SKBBK dikira bersama PERKESO. **Sahkan dengan PERKESO.**
2. Fail PERKESO: hujung baris CRLF; amaun kosong "0000"; nama dengan aksara bukan ASCII ditolak (bukan diubah); slip tanpa caruman dilangkau; seluruh fail ditolak jika satu rekod tidak lengkap.
3. PCB: tiada formula dari ingatan; senarai enjin kosong sehingga spesifikasi rasmi diperoleh. Menghidupkan PCB perlu kebenaran Ubah pada Tetapan Gaji dan direkod sebagai amaran.
4. Borang EA diganti sementara dengan PDF ringkasan yang jelas berlabel bukan borang rasmi.
5. Fail bank: staf tanpa nombor akaun hanya dikecualikan jika pegawai menanda pilihan itu; yang dikecualikan disenaraikan dalam log.

### Agent 4: Rekod staf

1. Dokumen tersembunyi daripada staf secara lalai; setiap paparan, muat turun dan padam direkod.
2. Nombor pasport dan permit disulitkan dan dipaparkan bertopeng; memaparkan nombor penuh direkod.
3. Sijil latihan hanya dalam senarai tarikh tamat bagi peranan yang boleh melihat sijil; percubaan dan sijil tidak masuk loceng peribadi (elak pendua dengan amaran latihan).
4. Aset yang pernah dipinjam tidak boleh dipadam, hanya dipersarakan atau ditanda hilang; aset yang sedang dipinjam tidak boleh dipersarakan.
5. Sejarah gaji perlu kebenaran gaji; entri automatik tidak boleh diubah atau dipadam; penurunan gaji dari borang direkod sebagai "lain-lain", bukan "turun pangkat". Staf melihat sejarah sendiri di Saya, termasuk gaji sendiri.
6. Pengumuman yang diterbitkan tidak boleh diubah atau dipadam, hanya diarkibkan. Sasaran ikut jabatan dan lokasi semasa staf.
7. Jurang: staf yang dicipta melalui import hamparan tidak mendapat entri gaji "mula"; borang staf HR tiada medan jawatan, jadi sejarah jawatan hanya melalui entri tangan.
8. Saiz muat naik sehingga 8 MB: semak `client_max_body_size` nginx di VPS sebelum pasang.

### Agent 5: API aplikasi telefon

1. Client secret aplikasi tidak diperlukan semasa log masuk; Client ID hanya mengenal pasti binaan aplikasi (rahsia dalam aplikasi boleh diekstrak).
2. Token Bearer hanya diterima pada laluan layan diri staf (`/api/saya/*`, `/api/profile*`, `/api/auth/me`, `/api/app/*`); jika ada kuki sesi, kuki menang.
3. Penggunaan semula token segar semula adalah ketat: jika jawapan hilang dalam rangkaian, staf perlu log masuk semula.
4. Menukar kata laluan (dari aplikasi atau web) menamatkan token aplikasi itu.
5. Swafoto hanya boleh dimuat naik dalam tempoh `offlineMaxAgeHours` selepas punch tiba; disimpan disulitkan; dipadam selepas tempoh simpan walaupun swafoto dimatikan kemudian.
6. Pendaftaran push ditolak semasa push MATI; tiada butang hantar ujian. Push tidak pernah diuji dengan pelayan FCM/APNs/Huawei sebenar.
7. Punch berulang (dalam tetingkap ketik berulang) ditanda tetapi tidak dikira.
8. Had kadar ikut alamat IP: jika semua telefon di Wi-Fi hospital berkongsi satu alamat, had global 300 seminit mungkin dicapai. Laluan punch membenarkan 600 seminit setiap IP dan 30 setiap akaun.
9. Tab "Klien App" yang dahulu tersembunyi kini dipaparkan kepada pemegang kebenaran `settings.users.apps`, kerana log masuk aplikasi membacanya.

## Dapatan semakan bebas (31/12/2026)

Semakan dibuat oleh agent berasingan pada salinan dev (`agent_a1`), dengan skrip probe. Dibetulkan di `panel-admin-6`:

| Id | Perkara | Tindakan |
|---|---|---|
| F1 | Rekod kehadiran dalam tempoh gaji yang dikunci boleh berubah apabila dikira semula selepas waktu anjal atau auto-syif dimatikan (contoh: tepat masa menjadi lewat 420 minit) | Dibetulkan: apabila peraturan anjal atau kumpulan auto-syif wujud, rekod sedia ada dalam tempoh diluluskan/dibayar/ditutup tidak dikira semula (peraturan sama seperti pembetulan punch). Pemasangan yang tidak menggunakannya tidak berubah. |
| F2 | Waktu anjal + OT awal: jam biasa sebelum mula pola dikira sebagai OT awal | Dibetulkan: mula yang dicatat pada hari anjal ialah awal tetingkap anjal (contoh 07:00), jadi OT awal hanya sebelum itu. Laporan kini menunjukkan mula 07:00 bagi hari anjal. |
| F3 | Kadar selepas tengah malam dikenakan pada OT pagi selepas syif malam | Dibetulkan: kadar malam hanya 00:00 hingga 06:00 selepas tarikh kerja. Label skrin dikemas kini. |
| F4 | Punch aplikasi boleh diundur masanya (sehingga 72 jam) tanpa tanda jika nilai jam telefon konsisten | Dibetulkan: setiap punch yang masanya diambil daripada telefon (luar talian) ditanda `app_time_suspect` untuk semakan; ia tetap dikira. |
| F7 | Fail bank: nilai staf bermula `=`, `+`, `-`, `@` boleh menjadi formula jika dibuka dalam hamparan | Dibetulkan: fail ditolak dengan mesej "betulkan rekod staf"; nilai tidak diubah senyap. |
| F10 | Pegawai Cukai & Berkanun boleh mengubah TP1/TP3 sendiri | Dibetulkan: simpan, tambah, ubah dan padam rekod sendiri ditolak 403. |

Selepas keputusan anda (31/12/2026), dibuat di `panel-admin-6`, kini di `main`: F5 (EA ikut gaji yang benar-benar
dibayar), F6 (tetapan OT sebagai gaji PERKESO/SIP/LINDUNG, lalai MATI, sumber Akta 4 s.2(24)), F9 (pembundaran
ke atas tidak melebihi minit diluluskan) dan F11 (PCB melebihi gaji bersih menyekat kelulusan). Jadual asal di bawah:

Tidak diubah, perlu keputusan anda:

| Id | Perkara | Cadangan |
|---|---|---|
| F5 | Ringkasan EA menjumlahkan gaji kasar tanpa menolak potongan cuti tanpa gaji/kehadiran | Sahkan takrif saraan EA dengan LHDN (Tatacara EA). Jika ditolak, saya ubah atau tambah baris berasingan. |
| F6 | Fail PERKESO: lajur gaji = gaji pokok + elaun ber-KWSP, tanpa OT | Sahkan takrif gaji PERKESO (OT biasanya termasuk untuk PERKESO). |
| F9 | Pembundaran "ke atas" boleh membayar lebih daripada minit yang diluluskan (50 → 60) | Dibiarkan kerana mod itu dipilih pentadbir dan lalai MATI. Boleh dihadkan pada minit diluluskan jika anda mahu. |
| F8 | Tetingkap rehat makan malam merentas tengah malam (23:30–00:30) tidak disokong | Simpanan sudah menolaknya dengan mesej; dibiarkan. |
| F11 | PCB melebihi gaji bersih boleh memberi gaji bersih negatif (laluan lama dan baharu sama) | PCB MATI; cadang tolak atau hadkan apabila PCB dihidupkan. |
| F12 | Kemas kini pukal: semakan semula di luar transaksi; keputusan cuti: semakan status di luar transaksi (lama) | Risiko kecil (perlumbaan serentak); cadang kunci baris semasa transaksi dalam pusingan kemudian. |

## Isu sedia ada yang dicatat (belum dibetulkan)

| Id | Perkara | Kesan sekarang | Cadangan |
|---|---|---|---|
| I1 | PCB dikira atas gaji kasar tanpa menolak potongan cuti tanpa gaji (F5 membetulkan EA sahaja) | Tiada selagi PCB MATI | Sebelum PCB dihidupkan: kira PCB atas saraan yang benar-benar dibayar (gaji kasar tolak cuti tanpa gaji), sama dengan takrif EA; sahkan dengan Kaedah Pengiraan Berkomputer LHDN. Saiz S. |
| I2 | `payslipNo` ialah `PS-YYYYMM-NNN` dan nombor bermula 001 bagi setiap tempoh, dengan indeks unik pada lajur itu. Dua tempoh dalam bulan yang sama (contoh tempoh tambahan atau bonus) bertembung, dan larian tempoh kedua gagal | Tiada jika satu tempoh sebulan (seperti demo) | Nombor ikut bulan kalendar (sambung dari nombor tertinggi bulan itu), atau tambah kod tempoh pada nombor. Perlu migrasi tambah sahaja jika panjang lajur berubah. Saiz K. |

## Dibetulkan untuk demo 5/1/2027 (`pembetulan-demo-5jan`, kini di `main` f047997)

| Id | Perkara | Tindakan |
|---|---|---|
| D1 | Syif yang belum bermula kelihatan "tidak hadir" selepas hari itu dikira semula. Pekerja imbasan mengira semula hari imbasan dan hari sebelumnya bagi staf yang mengimbas, jadi jururawat syif malam yang keluar 07:00 ditanda tidak hadir bagi syif 21:00 malam itu; butang Kira semula, perubahan jadual, cuti ditolak dan pembetulan imbasan berbuat sama. Pada 5/1, 17 staf demo (PETANG 14:00, MALAM 21:00) dan staf sebenar bersyif kemudian terjejas | Enjin tidak menulis apa-apa sebelum blok pertama bermula jika tiada imbasan, dan membuang rekod yang ditulis begitu. Dari mula syif peraturan sama. Ujian `scripts/test-shift-not-started.mts` (kod lama gagal 7 semakan). |
| D2 | Perbelanjaan demo tiada resit, jadi tidak boleh diluluskan ("tidak boleh diluluskan tanpa resit") | `jana --storan <STORAGE_DIR>` menulis 4 resit PDF rekaan di `receipts/`, dicatat dan dipadam oleh `buang`. Ujian dalam `scripts/test-demo-data.mts`. |
