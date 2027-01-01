# Skrip demo — Selasa 5 Januari 2027 (production)

Demo kira-kira 20 minit dengan tiga peranan. Semua nama, No. KP, telefon, alamat dan akaun bank
dalam data demo adalah rekaan. Emel demo menggunakan domain simpanan (`.example`), jadi tiada
mesej sampai kepada sesiapa.

## Akaun demo

Kata laluan dan kunci 2FA ada dalam fail akaun di pelayan (laluan yang diberi kepada
`--fail-akaun`). Fail itu tidak disimpan dalam git dan tidak dipaparkan dalam chat.

| Peranan | Nama (rekaan) | Jawatan | Log masuk |
|---|---|---|---|
| HR | Dayang Nurfarhana binti Abang Sulaiman | Pegawai Sumber Manusia, Pentadbiran | admin, perlu 2FA |
| Penyelia | Christina anak Sanggau | Ketua Jururawat, Wad | admin, perlu 2FA |
| Staf | Ling Siew Hua | Jururawat Terlatih, Wad | ruang staf, tanpa 2FA |

## Senarai semak PAGI 5 JAN (satu halaman)

T = masa demo bermula. Kod di pelayan: 8f6e541 (dipasang 31 Dis, 16:52). Tiada pull atau build pagi itu.

**Bila.** `sambung` membekukan papan pemuka pada saat ia berjalan, kerana imbasan tidak bertambah
selepas itu. Terbaik pada **09:20 atau lebih lewat, dan sekurang-kurangnya 15 minit sebelum T**.
Jangan jalankan sebelum 08:30.

| `sambung` pada | Hadir / Present | Lewat / Late | Tidak hadir / Absent | Sebab |
|---|---|---|---|---|
| 08:30–09:00 | 23 | 0 | 3 | 3 staf waktu anjal belum masuk (dalam simulasi mereka masuk 09:03–09:17) |
| 09:15 (raptai 1 Jan) | 25 | 2 | 1 | Mohd Rizal bin Jemat (HS1005, waktu anjal) masuk 09:17; Siapa Masuk menunjukkan "1j 18m lewat" dikira dari 08:00 |
| 09:20 atau lebih lewat | 26 | 3 | 0 | 3 staf itu masuk selepas 09:00, jadi lewat (raptai 1 Jan pada 09:25: sama tepat) |

Kedua-dua masa: Cuti / On leave 4. Tiada "Tidak lengkap" hari ini. Syif petang (10 orang) dan malam
(7) belum mula: tidak dikira dan bukan tidak hadir. Jika `sambung` sudah dijalankan awal dan masih
ada masa, ia boleh dijalankan sekali lagi selepas 09:20 (langkah 1–4 semula) untuk mendapat Lewat 3.
Angka ini dikira daripada penjana yang sama pada salinan raptai (31 Dis). Production sepatutnya
sama, melainkan jadual atau cuti staf demo diubah selepas `jana`. Staf sebenar yang mengimbas di
terminal sebenar akan menambah angka Hadir.

**Langkah, untuk Claude di pelayan (servis berhenti kira-kira 5 minit; terminal menyimpan imbasan dan
menghantarnya semula):**
1. `source <S>/vars.sh; git log --oneline -1` -> 8f6e541 (jika lain: BERHENTI dan laporkan)
2. `source <S>/vars.sh; sudo systemctl stop $UNIT`
3. `source <S>/vars.sh; F=$S/pra-sambung-$(date +%F-%H%M).sql; $D > $F && tail -1 $F && node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/data-demo.mts sambung --sahkan --sandaran $F`
   -> "-- Dump completed ...", "Sandaran disahkan", "Rekod bermasalah demo: 0 baris berganda ...",
   "Disambung: N imbasan baharu ... kehadiran 2026-12-30 (atau lebih awal) hingga 2027-01-05 dikira semula", dan
   "Sambungan keluar yang disekat sepanjang larian: 0"
4. `source <S>/vars.sh; sudo systemctl start $UNIT; sleep 5; curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:$PORT/api/health` -> 200

**Semak di pelayar (HR demo):**
- Papan pemuka menunjukkan angka dalam jadual di atas.
- Rekod Kehadiran 5/1: staf yang sudah masuk berstatus "still at work".
- 31/12 dan 1–4/1 tidak lagi "Tidak lengkap" atau "Tidak hadir" bagi staf demo.
- Rekod Bermasalah: kira-kira 10–15, tanpa baris berganda. 8 daripadanya data sebenar lama (staf
  no. 1, dan 7 "muka tidak dikenali" dari Rumah Mayat).

**Jika gagal:**
- **"DITOLAK: ..." sebelum "Sandaran disahkan":** tiada apa-apa ditulis. Betulkan sebab yang
  disebut (biasanya sandaran: buat semula dengan langkah 3), dan jalankan sekali lagi.
- **Ralat selepas "Sandaran disahkan":** mungkin separuh ditulis. Jangan jalankan semula terus, kerana
  larian kedua bermula dari imbasan terakhir dan akan melangkau hari yang lebih awal. Pulihkan dahulu:
  `source <S>/vars.sh; F=$(ls -t $S/pra-sambung-*.sql | head -1); echo $F; $M < $F`.
  Kemudian jalankan `sambung` sekali lagi dengan `--sandaran $F`.
- **Gagal kali kedua:** pulihkan `$F` sekali lagi, jalankan langkah 4, dan bawa output kepada Claude di
  PC. Demo masih boleh diteruskan dengan cuti, tuntutan, gaji, aduan dan latihan. Elakkan skrin
  kehadiran hari ini: 31/12 kelihatan "Tidak lengkap" dan 1–4/1 "Tidak hadir".
- **Servis tidak hidup atau kesihatan bukan 200:** `sudo journalctl -u $UNIT -n 40 --no-pager`. Kod
  tidak berubah, jadi memulihkan `$F` dan memulakan servis sekali lagi mengembalikan keadaan sebelum
  `sambung`.
- Walau apa pun berlaku, servis MESTI hidup semula sebelum T.

## Persediaan (pagi 5 Jan)

1. Di pelayan, jalankan `sambung` mengikut **Senarai semak PAGI 5 JAN** di atas (terbaik 09:20 atau
   lebih lewat, sekurang-kurangnya 15 minit sebelum demo). Ia menambah imbasan staf demo sehingga
   waktu itu, supaya "Siapa Masuk Hari Ini" dan papan pemuka menunjukkan hari itu. Imbasan tidak
   bertambah secara langsung semasa demo. Jangan jalankan sebelum 08:30: staf pejabat mula 08:00,
   dan jika `sambung` berjalan terlalu awal mereka tiada imbasan masuk dan kelihatan "belum masuk"
   sepanjang demo.
2. Masukkan kunci 2FA HR dan penyelia ke dalam aplikasi pengesah (Google Authenticator, Microsoft
   Authenticator atau seumpamanya) **sebelum** demo, daripada fail akaun.
3. Buka tiga tetingkap pelayar berasingan (contoh: Chrome biasa untuk HR, tetingkap Inkognito untuk
   penyelia, Edge untuk staf), supaya tiada log keluar/log masuk di depan penonton.
4. Pada papan pemuka HR **dan penyelia** (setiap tetingkap pelayar), klik **Sembunyikan** / **Hide** pada kotak "Mula di sini" /
   "Start here". Kotak itu menunjukkan staf demo belum dipetakan ke terminal (memang begitu, kerana staf demo tidak dihantar
   ke terminal sebenar). Hide hanya disimpan dalam pelayar itu (localStorage): tiada apa-apa ditulis ke pelayan, dan pengguna
   atau pelayar lain masih melihatnya. Tetingkap Inkognito melupakannya apabila ditutup, jadi klik Hide selepas membukanya pada
   pagi demo. Kotak itu muncul semula hanya jika langkah baharu menjadi belum siap.
4a. Staf bukan demo no. 1 dan 5001 (pola "Pejabat 8:00-17:00", tiada imbasan) muncul paling atas dalam Who's In Today sebagai
   "overdue". Cara paling selamat, tanpa menyentuh tetapan, pengguna atau peranan: **Work Schedule › Duty Roster**, cari nama atau
   No. Staf, pergi ke Januari 2027, klik sel **5 Jan** bagi kedua-dua staf, kemudian klik **Rest**. Hari rehat dikecualikan
   daripada Who's In Today dan dikira "Rest day", bukan "Absent". Tiada notifikasi dihantar dan tiada arahan ke terminal.
   Selepas demo: pilih sel yang sama dan klik **Clear**. (Pilihan: lakukan juga 31/12–4/1 jika Rekod Kehadiran hari-hari itu
   akan ditunjukkan.)
5. Saiz projektor: semua skrin diuji pada 1366×768, 1280×720 dan 1024×768 tanpa limpahan. Jika
   projektor 1024×768 terasa sempit, gunakan zum pelayar 90%.
6. Bahasa: lalai sistem ialah Inggeris. Untuk demo dalam Bahasa Melayu, tukar bahasa melalui menu
   profil (penjuru kanan atas) bagi setiap akaun.

## Jangan lakukan semasa demo

- **Jangan tekan "Recompute this range" pada 5/1** sebelum langkah 4a. Ia mengira semua staf, termasuk dua staf bukan demo,
  dan menanda mereka "Absent" pada papan pemuka.
- **Jangan pilih terminal** semasa menambah atau menyunting staf. Memilih terminal menghantar staf itu
  ke peranti sebenar di hospital.
- Jangan tambah staf baharu dengan emel atau telefon sebenar. Mod demo tidak hidup di production, jadi
  emel/SMS kepada alamat sebenar akan dihantar. Jika perlu tunjuk "tambah staf", gunakan emel
  `nama@contoh.example`.
- Jangan buka peta lokasi (perlukan internet dan lambat di projektor).
- Jangan buka Tetapan › Integrasi atau Terminal di depan penonton (tetapan sebenar).
- Sepanduk merah "Terminal offline: Rumah Mayat" muncul pada setiap halaman (terminal sebenar itu
  kali terakhir dilihat 14/11). **Keputusan pemilik (31 Dis): biarkan.** Tunjukkan sebagai ciri amaran:
  "beginilah sistem memberi amaran apabila terminal terputus; imbasan semasa terputus tidak diterima
  sehingga sambungan pulih". Tiada perubahan kod dan tetapan terminal tidak disentuh. "Pejabat Faeez"
  belum pernah disemak, jadi statusnya "tidak diketahui" dan tiada sepanduk.
- Biar penyelia meluluskan dahulu. Akaun HR boleh melangkau aras 1 (ia memegang kebenaran
  konfigurasi), jadi jika HR meluluskan permohonan yang masih di aras 1, aliran dua aras tidak
  kelihatan.

## Aliran 20 minit

### 0:00–2:00 Pengenalan (HR)

- Papan pemuka: hadir, lewat, tidak hadir, **bercuti (4 orang pada 5 Jan)**, kelulusan menunggu.
- Lencana di sidebar: Kelulusan dan Rekod Bermasalah menunjukkan apa yang perlu tindakan.
- Loceng notifikasi.

### 2:00–6:00 Kehadiran dan jadual (HR)

- **Kehadiran › Siapa Masuk Hari Ini**: siapa dijangka, siapa sudah masuk, siapa lewat. Syif pagi,
  petang dan malam.
- **Rekod Kehadiran**: sebulan rekod bagi 60 staf, tapis ikut jabatan. Hari ini: staf yang belum
  keluar menunjukkan "sedang bekerja" dalam lajur Keluar, dan statusnya Lewat atau Tepat masa (bukan
  "Tidak lengkap"). Lajur Syif menunjukkan nama pola kerja bagi staf pejabat tanpa jadual syif.
- **Rekod Bermasalah**: dapatan demo lebih tujuh hari sudah diselesaikan oleh HR demo dengan catatan.
  Raptai 1 Jan: selepas `sambung` **tiada dapatan demo yang terbuka**; 12 yang terbuka semuanya data
  sebenar lama (UJIANOPS1 ×2, muka tidak dikenali Rumah Mayat ×7, staf no. 1 tiada imbasan keluar ×3).
  Jika mahu menunjukkan penyelesaian secara langsung, pilih satu baris **UJIANOPS1** (ID ujian lama),
  sebab "Bukan staf, tiada tindakan diperlukan". Itu mengubah data sebenar pada production (satu
  rekod ujian ditanda selesai); jika tidak mahu, tunjuk dialog dan tekan Batal. Pada 8f6e541 toast
  selepas itu berbunyi "... bagi — diselesaikan" (nama kosong): kosmetik.
- **Sebab Lewat & Tidak Hadir**: justifikasi yang dihantar staf. **Pada 8f6e541 julat lalai hanya dari
  1 Jan**, jadi skrin berkata "Tiada justifikasi" walaupun lencana menunjukkan 4: keempat-empatnya
  bertarikh 28–30 Dis. Tukar **Dari** kepada 28/12/2026 dahulu.
- **Jadual Kerja › Syif / Jadual Bertugas**: jadual empat minggu ke hadapan.

### 6:00–9:00 Ruang staf (Ling Siew Hua)

- Laman utama: penilaian kendiri yang menunggu, pengumuman yang perlu diakui, ringkasan kehadiran
  bulan ini, baki cuti, slip gaji terkini.
- **Akui** satu pengumuman (contoh "Pemakaian pas keselamatan di kawasan wad").
- **Permohonan Saya › Mohon cuti**: hantar satu permohonan cuti tahunan untuk minggu hadapan.
- **Slip Gaji Saya**: buka slip, tunjuk PDF. Pada 8f6e541, dalam paparan Inggeris baris sistem slip
  kekal Melayu ("Gaji asas", "KWSP (pekerja)", "Kerja lebih masa diluluskan (3.50 jam)"); bahagian
  caruman majikan Inggeris. Tunjuk slip dalam paparan Melayu, atau sebut bahawa ia dibetulkan dalam
  cawangan tempatan `pembetulan-raptai-5jan` (belum dipasang).
- Pada 8f6e541, paparan Inggeris menulis masa pengumuman sebagai "09:30 PG" (format tarikh dikunci
  Melayu); paparan Melayu betul.
- Latihan & sijil, tempah bilik, aduan, tarikh tamat dokumen.

### 9:00–12:00 Penyelia (Christina anak Sanggau): aras 1

Untuk demo, cuti, lebih masa, tuntutan dan perbelanjaan melalui dua aras: **Penyelia Jabatan (aras 1)**,
kemudian **Pegawai Sumber Manusia (aras 2)**. Selepas penyelia meluluskan, status kekal "menunggu"
dan kini menunggu aras 2.

- **Kelulusan › Cuti**: permohonan Ling yang baru dihantar muncul di sini. Luluskan aras 1. Pada 8f6e541
  toast berbunyi "Cuti ... diluluskan — 0 hari ditulis ke kalendar": itu aras 1 sahaja, status kekal
  Menunggu sehingga HR meluluskan aras 2 (kemudian "2 hari ditulis").
- **Kelulusan › Lebih Masa**: pilih kadar lebih masa (wajib: jumlah bergantung padanya), kemudian
  luluskan aras 1. Tunjuk kiraan pembundaran (tidak melebihi minit yang diluluskan).
- **Kelulusan › Tuntutan**: luluskan aras 1 satu tuntutan (contoh perbatuan Muhammad Hafiz, 38 km).
  Pada 8f6e541 dialog memberi amaran merah "memerlukan resit ... akan ditolak" bagi perbatuan; amaran
  itu salah (perbatuan tidak perlu resit) dan kelulusan berjaya.
- **Kelulusan › Tuntutan**, tab **Perbelanjaan**: buka resit PDF (lajur Resit: "Ada"), kemudian luluskan aras 1 (contoh Yong Chee Keong,
  suis dan kabel RM 415.00). Perbelanjaan tidak boleh diluluskan tanpa resit.
- Jika masa ada: **Sebab Lewat & Tidak Hadir** (terima atau tolak justifikasi) dan **Prestasi ›
  Semakan**.

### 12:00–17:00 HR

- **Kelulusan** (aras 2): empat permohonan yang penyelia luluskan tadi kini menunggu HR. Luluskan
  setiap satu; statusnya menjadi "Diluluskan". Bagi cuti, jadual Ling dikemas kini.
- **Gaji › Tempoh & Slip**: November sudah dibayar (60 slip). Disember dalam draf dengan 0 slip, dengan
  sengaja: tekan **Proses** di depan penonton (kurang daripada satu saat di laptop; raptai 1 Jan: 0.55 s,
  62 slip, kasar RM294,400.52), kemudian **Lulus** jika masa ada. Tutup dialog keputusan dengan butang
  **Tutup** di bawah: pada 8f6e541 butang X di penjuru tidak menyegar baris (kekal DRAF/0 sehingga Muat
  semula). **Jangan tekan "Tandakan dibayar" di production**: ia menghantar notifikasi "Gaji ... sudah
  dibayar" kepada setiap staf dalam tempoh itu termasuk dua staf bukan demo yang dikekalkan (staf no. 1
  dan 5001), melalui SMS/Telegram/e-mel jika saluran itu hidup. Gerbang demo hanya menyekat staf demo.
  Di laptop Tandakan dibayar berfungsi dan `buang` memadam tempoh dan slip itu sepenuhnya (raptai
  1 Jan: 0 tempoh, 0 slip selepas `buang`). Larian langsung merangkumi setiap staf aktif yang ada gaji asas, termasuk staf
  bukan demo yang dikekalkan (raptai: 2 staf, 62 slip). Semak bilangannya di pelayan dahulu (blok
  pasca-pasang, B1); jika ada, slip mereka akan kelihatan dalam senarai.
  Tunjuk sepanduk kuning "kadar berkanun belum disahkan" dan terangkan (lihat soalan di bawah).
- **Gaji › Elaun**: elaun syif malam dan elaun makan automatik.
- **Prestasi › Keputusan**: markah KPI tahunan.
- **Pengambilan**: iklan (Jururawat Terlatih, Juruteknologi Makmal, Pemandu Ambulans), pemohon,
  surat tawaran.
- **Latihan**: sesi BLS dan latihan kebakaran yang dijadualkan; sijil yang hampir tamat.
- **Staf**: senarai staf, carta organisasi, rekod (dokumen, tarikh tamat, insurans, aset),
  mula & berhenti kerja.
- **Aduan Staf: tunjukkan melalui akaun HR demo** (keputusan pemilik, 31 Dis). Akaun itu satu-satunya
  pengendali yang dilantik dan melihat 5 aduan demo. Jangan buka Aduan sebagai Super Admin: senarainya
  kosong, dengan sengaja, kerana aduan sulit dan hanya pengendali melihatnya. Jangan lantik Super Admin.
- **Pengumuman**: siapa sudah mengakui.
- **Tempahan Bilik**: dua mesyuarat pada hari demo.
- **Laporan › Ringkasan Bulanan**.

### 17:00–20:00 Soalan

## Soalan yang mungkin ditanya, dan jawapan jujur

| Soalan | Jawapan |
|---|---|
| Kadar KWSP betul? | Jadual Ketiga KWSP (Oktober 2025) belum dimuatkan kerana fail rasmi belum diperoleh. Kadar sekarang ialah nilai lalai; sistem memaparkan amaran sehingga pentadbir mengesahkannya. |
| PCB dikira automatik? | Kiraan PCB ada tetapi **dimatikan** sehingga disahkan. Jika PCB melebihi gaji bersih, kelulusan tempoh disekat untuk semakan pentadbir; sistem tidak menghadkannya secara senyap. |
| Sistem disahkan LHDN? | **Belum.** Sistem ini belum disahkan oleh LHDN. Format e-PCB/CP39 belum diuji dengan LHDN. |
| Borang EA? | Ringkasan EA tahunan dijana daripada gaji yang benar-benar dibayar (potongan cuti tanpa gaji ditolak). Perlu semakan akauntan sebelum diedarkan. |
| Fail bank untuk bayaran gaji? | Ada skrin Fail Bayaran, tetapi format fail belum diuji dengan mana-mana bank. |
| PERKESO atas OT? | Tetapan baharu ("OT sebagai gaji PERKESO, SIP dan LINDUNG"), **lalai MATI**. Sumber: Akta 4 s.2(24), Akta 800 s.2 dan FAQ LINDUNG 24 Jam, semuanya dari laman PERKESO. KWSP tidak berubah. |
| Aplikasi telefon? | API aplikasi telefon wujud tetapi dimatikan; aplikasi Flutter belum dimulakan. |
| Penyelia hanya nampak jabatannya? | **Belum.** Penyelia demo nampak dan boleh meluluskan aras 1 bagi semua jabatan. Kelulusan ditetapkan mengikut peranan atau akaun dalam rantaian; penapisan mengikut jabatan penyelia belum ada. |
| Rantaian kelulusan sebenar diubah? | Untuk demo, rantaian cuti, OT, tuntutan dan perbelanjaan diganti dengan Penyelia Jabatan → Pegawai Sumber Manusia. Rantaian asal disimpan dalam jadual registri demo dan dipulihkan oleh `buang`. |
| Masuk 08:50 tetapi tidak lewat? | Staf pentadbiran memakai **Waktu Anjal Pentadbiran**: masuk antara 07:30 dan 09:00, waktu teras 09:00–16:00, lapan jam bekerja. Masuk selepas 09:00 dikira lewat. |
| Boleh HR melangkau penyelia? | Ya. Peranan yang memegang kebenaran konfigurasi modul boleh memutuskan pada aras yang sedang menunggu. |
| Terminal sebenar terjejas? | Tidak. Staf demo tidak dihantar ke terminal; terminal, connector dan pemetaan sebenar tidak diubah. |
| Data ini benar? | Semuanya rekaan, ditanda dalam pangkalan data, dan boleh dibuang sepenuhnya dengan satu arahan (`buang`). |

## Perkara diketahui (bukan pepijat demo)

- Staf yang syifnya belum bermula pada hari itu kelihatan "tidak hadir" jika hari itu dikira semula
  (imbasan baharu staf itu, butang Kira semula, perubahan jadual, cuti yang ditolak atau pembetulan
  imbasan). Pada 5 Jan ia menjejaskan 17 staf demo (10 syif PETANG 14:00, 7 syif MALAM 21:00), dan
  staf sebenar yang bersyif kemudian. **Dibetulkan dalam commit f047997** (enjin tidak lagi menulis
  "tidak hadir" sebelum syif bermula). Jika commit itu belum dipasang: jangan tekan **Kira semula**
  untuk hari ini, jangan ubah jadual hari ini, dan jangan tolak cuti yang meliputi hari ini.
- Ditemui selepas pemasangan (31 Dis) dan dibetulkan dalam f402a44 (di-push ke main 31 Dis; dipasang
  melalui Bahagian B `docs/blok-pasca-pasang.txt`): staf yang masih bekerja dipaparkan "Tidak lengkap" sehingga syif tamat, jadi papan pemuka
  menunjukkan Lewat 0; dapatan "tiada imbasan keluar" berganda apabila dua kiraan semula berjalan
  serentak; OT simulasi keluar selepas tetingkap imbasan (punca kebanyakan "tiada imbasan keluar");
  lajur Syif memaparkan "default"; mesej kebenaran dalam Bahasa Melayu pada paparan Inggeris. Sebelum
  dipasang: rekod hari ini kekal "Tidak lengkap" bagi staf yang belum keluar.
- Pasca pasang (31 Dis, 12:25): f402a44 live melalui Bahagian B; Rekod Bermasalah 119 -> 13. Bahagian A
  (Super Admin 302) belum dijalankan: blok berdiri sendiri `docs/blok-bahagian-a.txt`. `kemas` ditolak
  sebagai "Arahan tidak dikenali" pada f402a44 (tertinggal daripada senarai arahan; `jana`, `sambung`,
  `buang`, `set-semula` tidak terjejas); dibetulkan dalam 007c315.
- Keputusan pemilik (31 Dis, 16:23): pasang sebelum demo. main 8f6e541 (di-push 31 Dis) = 007c315 + butiran
  Rekod Bermasalah dan loceng amaran ikut bahasa paparan (termasuk baris lama; tiada migrasi). Blok pelayan:
  `docs/blok-pasang-teks-inggeris.txt` (servis berhenti 3–5 minit, 44 terjemahan Inggeris ditambah).
- Dipasang (31 Dis): pelayan 8f6e541 sejak 16:52:18 (servis berhenti 16:48:23–16:52:18). Terjemahan 44
  ditambah, 0 berubah, liputan 100%; Super Admin 302/302 dan rekod demo tidak berubah. Sandaran di
  `/var/backups/attendance/` (pra-8f6e541-2026-12-31-164820.sql, dist-f402a44-2026-12-31-164820.tgz).
  Semakan laman live 17:33 (Inggeris, Super Admin): butiran Problem Records, kad Home dan loceng Inggeris;
  kiraan rekod 24/12–31/12 sama; 82 laluan menu, 179 panggilan /api/ tanpa 4xx/5xx, tiada ralat konsol.
  Langkah terjemahan perlu dua larian: larian pertama seed berjalan ketika 44 label baharu belum didaftarkan
  (seed tetap berkata "liputan 100.0%"). Blok dan panduan kini mengesahkan label berdaftar sebelum seed
  dan menolak output dengan kunci tiada; lihat nota di hujung `docs/blok-pasang-teks-inggeris.txt`.
- Rekod 31/12 yang dikira sebelum restart kekal "Tidak lengkap" sehingga dikira semula: butang "Kira
  semula julat ini" (Rekod Kehadiran, 31/12 hingga 31/12) membetulkannya tanpa sentuh pelayan. Malam ini
  penutupan hari automatik akan menanda staf demo yang tiada imbasan keluar simulasi sebagai "Tidak
  lengkap" dan 1 hingga 4 Jan akan kelihatan tidak hadir; `sambung` PAGI 5 JAN mengisi imbasan itu,
  mengira semula dari 30/12 dan mengemas rekod bermasalah, jadi semuanya pulih secara automatik.
- Dua staf yang dikekalkan (terikat kepada akaun sedia ada) membawa rekod ujian lama mereka sendiri,
  contohnya beberapa cuti "dibatalkan". Ia tidak diubah oleh skrip demo.

## Yang sudah diraptai di laptop (31 Dis 2026)

- Salinan pangkalan data dipulihkan, migrasi 005–020 dijalankan mengikut urutan, terjemahan Inggeris
  ditambah dengan `--tambah-sahaja` (5 suntingan sedia ada dikekalkan).
- `semak`, `jana`, `set-semula --hari-demo 2027-01-05`, `sambung` dan `buang`: semuanya berjalan,
  0 sambungan keluar. `sambung` menjana semula imbasan yang sama tepat (131 imbasan, cap jari padan).
- `--rantaian-demo`: penyelia meluluskan aras 1 dan HR aras 2 bagi cuti, OT, tuntutan dan
  perbelanjaan (disahkan melalui API raptai; penyelia mengulang selepas aras 1 ditolak 409).
  `buang` memulihkan rantaian asal sama tepat (perbandingan baris demi baris) dan memadam 4 resit
  demo.
- Pelayar: HR (36 skrin), penyelia (6) dan staf (10) pada tiga saiz skrin; tiada ralat konsol,
  tiada API gagal, tiada limpahan, sidebar muat pada 1366×768.

## Raptai penuh di laptop (1 Jan 2027, binaan 8f6e541)

- Salinan `attendance_demo`, jam palsu 5 Jan. `tutup` pada 08:45 (3–4 Jan ditutup), kemudian PAGI 5 JAN
  langkah 1–4 tepat seperti di atas pada 09:15 dan sekali lagi (dari sandaran yang sama) pada 09:25.
  Output langkah 3 sama seperti dijangka; 0 sambungan keluar.
- Skrip 20 minit dari mula hingga habis sebagai HR, penyelia, staf dan Super Admin, dalam paparan
  Inggeris dan Melayu, pada 1366×768 dan 1024×768, termasuk Sembunyikan dan Rehat bagi staf 1 dan 5001.
  Semua langkah berjaya. Super Admin: 74/74 laluan tanpa ralat konsol, API gagal atau limpahan, dalam
  kedua-dua bahasa. HR membuka 7 laluan Tetapan/Staf terus melalui URL dan mendapat 403; tiada satu pun dalam
  menu HR (64 laluan), jadi dijangka.
- Selepas larian penuh (termasuk Tandakan dibayar), `buang` memadam semua: 0 tempoh gaji, 0 slip, 4
  resit, rantaian dan 2 tetapan dipulihkan.
- Dapatan dan pembetulan: `docs/laporan-raptai-5jan.md`. Pembetulan tahap (ii) ada pada cawangan
  tempatan `pembetulan-raptai-5jan` (11 commit atas 8f6e541, belum di-push). Pemasangan sebelum demo
  **tidak diperlukan**; blok pilihan: `docs/blok-pasang-pembetulan-raptai.txt`.
