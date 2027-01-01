# Panduan production: pasang panel admin dan data demo (demo Selasa 5 Jan 2027)

Panduan ini untuk pemilik. Blok di bahagian "Blok untuk Claude di pelayan" ditampal kepada Claude
yang berjalan di **mesin cloud** production (bukan mesin agent/connector). Claude di PC
pembangunan tidak log masuk ke VPS.

Sasaran: production siap selewat-lewatnya **Sabtu 2 Januari 2027**, supaya ada masa untuk undur.

## Apa yang berubah

| Perkara | Tindakan |
|---|---|
| Kod | `git pull --ff-only` ke main `f047997` (dari `e3df0de`). |
| Pakej | Tiada perubahan `package-lock.json` sejak `e3df0de`; `npm ci` tidak diperlukan (selamat jika dijalankan). |
| Pangkalan data | Migrasi 005 hingga 020, menambah sahaja (tiada DROP, MODIFY atau NOT NULL tanpa lalai). |
| Connector / terminal | Tiada perubahan pada `apps/agent`, skema protokol agent, atau laluan ingest/peranti/identiti. `AGENT_VERSION` sama, jadi connector tidak ditawarkan kemas kini dan terminal tidak terputus. |
| Terjemahan | Mod `--tambah-sahaja`: hanya label yang belum ada teks Inggeris diisi; suntingan Alih Bahasa kekal. |
| Super Admin | Diberi skrin baharu (tambahan sahaja). |
| Enjin kehadiran | Tiada rekod "tidak hadir" bagi hari ini sebelum syif bermula (commit `f047997`); dari mula syif, peraturan sama seperti sebelum ini. |

### Dikekalkan sepenuhnya

Tetapan Umum dan jenama; Terminal & Connector (peranti, agent, pendaftaran dan pemetaan terminal,
keadaan sync); Integrasi (emel, SMS, Telegram, API, webhook, keselamatan); akaun pengguna dan
peranan sedia ada; log audit; suntingan Alih Bahasa; dan **staf yang terikat kepada akaun sedia
ada, pendaftaran terminal atau imbasan terminal sebenar** (bersama rekod mereka sendiri).

### Digantikan dengan data demo

Staf lain (staf ujian), kehadiran, jadual, cuti, OT, tuntutan, gaji dan slip, KPI, pengambilan,
surat tawaran, aduan, latihan, tempahan bilik, rekod staf, pengumuman, aset. Setiap baris demo
dicatat dalam jadual `demo_data_rows`, jadi `buang` boleh membuang semuanya kemudian.

### Tambahan (disenaraikan)

- Peranan baharu: "Pegawai Sumber Manusia", "Penyelia Jabatan", "Kakitangan" (nama diberi akhiran
  "(Demo)" jika nama itu sudah wujud).
- 3 akaun demo: HR dan penyelia (admin, 2FA wajib), staf (akaun staf). Kata laluan dan kunci 2FA
  dijana semasa skrip berjalan dan ditulis hanya ke fail di luar git (`<S>/akaun-demo.txt`, contohnya `/root/sandaran/akaun-demo.txt`;
  mod 600).
- Suis ciri yang demo perlukan: Peraturan OT (`otRulesEnabled`, blok pembundaran 30 minit ke
  bawah, minimum harian 30 minit), elaun automatik (`allowancesEnabled`), syif anjal
  (`flexiEnabled`, `flexiFrom`) dan kalendar staf (`staffCalendarEnabled`). Nilai asal disimpan
  dan dipulihkan oleh `buang`.
- 2 peraturan elaun (ELAUN-MALAM, ELAUN-MAKAN) dan data rujukan yang belum ada: jenis cuti, jenis
  tuntutan, pola kerja, syif PAGI/PETANG/MALAM, jabatan hospital, kategori aduan, bilik, kursus,
  templat surat tawaran.
- Tetapan baharu "OT sebagai gaji PERKESO, SIP dan LINDUNG" (lalai **MATI**).
- 4 resit PDF rekaan untuk perbelanjaan demo, dalam `STORAGE_DIR/receipts` (nama `expense-<id>-<masa>.pdf`,
  seperti muat naik biasa). Setiap fail dicatat dalam `demo_data_rows` dan dipadam oleh `buang`.
- Rantaian kelulusan demo (lihat di bawah).
- **Kekal MATI**: jadual caruman, PCB, API aplikasi telefon.

### Rantaian kelulusan demo (`--rantaian-demo`, dipilih oleh pemilik)

Tapak ini ditunjukkan sebagai demo, jadi `jana` dijalankan dengan `--rantaian-demo`: rantaian Cuti,
Lebih Masa, Tuntutan dan Perbelanjaan menjadi **Penyelia Jabatan (aras 1)** kemudian **Pegawai
Sumber Manusia (aras 2)**.

Di mana rantaian asal disimpan:

1. **Jadual `demo_data_rows`**, baris dengan `tableName = 'hr_approval_levels#lama'`: satu baris bagi
   setiap aras asal yang diganti, `rowId` = id asal dalam `hr_approval_levels`, dan `payload` (JSON)
   = `module`, `level`, `approverAccountId`, `approverRoleId`, `active`, `note`. Inilah yang `buang`
   gunakan: ia memadam aras demo bagi modul dan aras itu, kemudian mencipta semula aras asal dengan
   id yang sama.
2. **`<S>/rantaian-sebelum.txt`**: salinan teks semua baris `hr_approval_levels` sebelum `jana`
   (blok langkah 0), untuk dibandingkan selepas `buang`.
3. **Sandaran penuh** `<S>/pra-production-demo-<TS>.sql` dan `<S>/pra-demo-<TS2>.sql`.

Pada salinan raptai, rantaian asal ialah 2 baris (Cuti aras 1 dan Tuntutan aras 1, kedua-duanya satu
akaun sedia ada); OT dan Perbelanjaan tiada rantaian. Tanpa `--rantaian-demo`, penyelia demo
mendapat 403 "anda tiada pada mana-mana arasnya". Dengan `--rantaian-demo`: penyelia aras 1 → 200,
HR aras 2 → 200 bagi keempat-empat modul; `buang` kemudian memulihkan 2 baris asal sama tepat.

## Raptai di laptop (31 Dis 2026)

Pangkalan data `attendance_demo` dipulihkan daripada sandaran dev sebelum 005, migrasi 005–020
dijalankan mengikut urutan, kemudian:

- `semak`: 4 staf dikekalkan (akaun 4, pendaftaran 3, imbasan 1), 4998 staf ujian akan dibuang.
- `jana` / `set-semula --hari-demo 2027-01-05`: 61 saat; 60 staf, ~5,100 imbasan, ~3,600 rekod
  kehadiran, 4,155 entri jadual, gaji bulan lepas dibayar (60 slip), bulan semasa draf.
  0 sambungan keluar.
- `sambung`: imbasan demo sejak 30 Dis dibuang dan dijana semula; 131 imbasan dan status kehadiran
  sama tepat (cap jari padan).
- `buang` kemudian `jana` kemudian `buang`: hanya kursor imbasan berbeza, dan kursor dihadkan kepada
  MAX(id) supaya imbasan sebenar tidak terlangkau.
- Terjemahan `--tambah-sahaja`: label baharu diisi, 5 suntingan sedia ada dikekalkan, larian kedua
  menulis 0.
- Pelayar (Edge tanpa kepala): HR 36 skrin, penyelia 6, staf 10, pada 1366×768, 1280×720 dan
  1024×768; tiada ralat konsol, tiada API gagal, tiada limpahan, sidebar muat.
- `--rantaian-demo` dan resit: lihat bahagian rantaian di atas; 4 resit dijana, dibuka oleh penyelia
  (PDF, 200), dan dipadam oleh `buang`.
- Enjin kehadiran: ujian `scripts/test-shift-not-started.mts` (syif pejabat, syif malam, imbasan
  awal, separuh hari, cuti umum, rehat, cuti, pekerja imbasan dan butang kira semula pada masa
  sebenar). Kod lama gagal 7 semakan; kod baharu lulus semua.

## Blok untuk Claude di pelayan

Tampal blok dalam fail `docs/blok-claude-production.txt` (salinan sama ada dalam laporan chat).
Ringkasnya, Claude di pelayan akan:

1. Mencari unit systemd, direktori, pengguna dan nama pangkalan data (tanpa mencetak rahsia).
2. Sandaran penuh pangkalan data dan `STORAGE_DIR`, disahkan, disalin ke `/root/sandaran`.
3. `git pull --ff-only`, semak commit, `npm ci` hanya jika `package-lock.json` berubah.
4. Migrasi 005–020 mengikut urutan, dengan semakan selepasnya.
5. `npm run build:prod`, mula semula, semak kesihatan.
6. Terjemahan Inggeris (`--tambah-sahaja`) selepas servis hidup: baca `/api/translations/public` (status 200),
   sahkan bilangan label kod = DB, baru seed; "ditulis" mesti sama dengan bilangan label baharu dan tiada
   "kunci TIADA dalam DB". "Liputan 100.0%" sahaja bukan bukti (pemasangan 31 Dis perlu dua larian kerana ini).
7. Kebenaran skrin baharu untuk Super Admin.
8. Data demo: `semak` dahulu, kemudian `jana` sebenar dengan servis dihentikan seketika.
9. Semakan selepas pasang, dan laporan.

## Selepas pemasangan (31 Dis 2026)

Dapatan semakan laman live dan pembetulannya: `docs/blok-pasca-pasang.txt`. Bahagian A (kebenaran
Super Admin, dengan semakan ROW_COUNT dan kiraan 76/302) boleh dijalankan sekarang dengan kod f047997.
Bahagian B (pembetulan kod di branch `pembetulan-pasca-pasang`, tanpa migrasi) hanya selepas pemilik
membenarkan push; ia termasuk `data-demo.mts kemas` (buang dapatan berganda, selesaikan dapatan demo
lebih 7 hari dengan catatan). `sambung` pada pagi demo juga menjalankan kemas.

## Pagi hari demo (5 Jan, terbaik 09:20 atau lebih lewat, sekurang-kurangnya 15 minit sebelum demo)

Senarai semak satu halaman, dengan angka papan pemuka yang dijangka dan langkah jika gagal:
`docs/demo-selasa.md`, bahagian "Senarai semak PAGI 5 JAN".

Jangan lebih awal: 16 staf demo bekerja waktu pejabat dari 08:00. `sambung` hanya menjana imbasan
sehingga saat ia berjalan, jadi jika ia berjalan sebelum 08:00 mereka kelihatan "belum masuk".

```bash
sudo systemctl stop <unit>
mysqldump ... <nama_db> > /root/sandaran/pra-sambung-$(date +%F-%H%M).sql   # lihat blok
node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/data-demo.mts sambung \
  --sahkan --sandaran /root/sandaran/pra-sambung-<masa>.sql
sudo systemctl start <unit>
```

Servis dihentikan kerana `sambung` menetapkan kursor imbasan; jika pekerja latar berjalan pada masa
sama, imbasan sebenar yang tiba di antara semakan dan tulisan boleh terlangkau. Terminal menyimpan
imbasan dan menghantarnya semula apabila servis hidup.

## Cara undur

**A. Buang data demo sahaja** (selepas demo, atau jika data demo bermasalah). Staf ujian lama
tidak kembali; untuk itu gunakan C.

```bash
sudo systemctl stop <unit>
mysqldump ... > /root/sandaran/pra-buang-$(date +%F-%H%M).sql
node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/data-demo.mts buang \
  --sahkan --sandaran /root/sandaran/pra-buang-<masa>.sql
sudo systemctl start <unit>
```

`buang` memadam setiap baris yang dicatat, memulihkan suis modul dan rantaian kelulusan asal
(daripada `demo_data_rows`), memadam resit demo dalam `STORAGE_DIR/receipts`, dan menghadkan kursor
pekerja kepada MAX(id). Semak rantaian: bandingkan `hr_approval_levels` dengan
`<S>/rantaian-sebelum.txt` (perintah dalam blok, UNDUR A); mesti sama.

**B. Undur kod sahaja.** Migrasi hanya menambah, jadi kod lama berjalan dengan skema baharu.

```bash
sudo systemctl stop <unit>
git checkout e3df0de && npm ci && npm run build:prod
sudo systemctl start <unit>
```

**C. Undur penuh** (pangkalan data dan storan kepada keadaan sebelum pemasangan).

```bash
sudo systemctl stop <unit>
mysqldump ... > /root/sandaran/sebelum-undur-$(date +%F-%H%M).sql
mysql ... <nama_db> < /root/sandaran/pra-production-demo-<masa>.sql
tar xzf /root/sandaran/storage-pra-production-demo-<masa>.tgz -C <STORAGE_DIR>
git checkout e3df0de && npm ci && npm run build:prod
sudo systemctl start <unit>
```

Imbasan sebenar yang masuk selepas sandaran pra-pemasangan hilang daripada pangkalan data dengan C.
Terminal mungkin masih menyimpannya, tetapi ini belum diuji: pilih A atau B dahulu, dan C hanya
jika data rosak.
