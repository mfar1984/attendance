# Reka bentuk: menulis pelan akses pintu ke terminal

Disediakan oleh Agent B3 (gelombang 2), 1 Januari 2027. Cawangan `g2-akses-pintu`.

> **Status:** gelombang ini hanya modul web. Pelan akses pintu dikira dan dipaparkan di
> *Tetapan › Terminal › Akses Pintu*, dan boleh dieksport sebagai CSV, tetapi **tiada apa-apa
> dihantar ke mana-mana terminal**. Nota ini menerangkan cara pelan itu boleh ditulis ke terminal
> dalam gelombang kemudian, apa yang mesti diuji dahulu, dan apa yang pemilik perlu sediakan.
> Ia bukan arahan untuk menulis apa-apa sekarang.

## 1. Apa yang dibina dalam gelombang ini

| Bahagian | Jadual DB | Peraturan |
|---|---|---|
| Jadual mingguan | `door_access_schedules`, `door_access_schedule_ranges` | Paling banyak **3 julat sehari**. Setiap julat `mula < tamat` dalam hari yang sama (00:00 hingga 24:00). **Tiada julat melintasi tengah malam**: syif malam ditulis sebagai dua julat (contohnya 20:30–24:00 dan 00:00–07:30). Julat dalam sehari tidak boleh bertindih. Julat yang bersentuh (08:00–12:00, 12:00–17:00) dibenarkan dan dicantum dalam pelan. Pilihan "24 jam" bermaksud buka sepanjang hari tanpa julat. |
| Cuti umum | (hari 7 dalam `door_access_schedule_ranges`) | Tiga mod: **tutup** (lalai), **hari biasa** (ikut julat hari minggu itu) dan **jadual cuti** (julat hari 7). Tarikh cuti datang daripada kalendar cuti sedia ada, ditapis oleh tetapan negeri `integration.holidays.includeStates`, sama seperti skrin Cuti Umum. |
| Kumpulan | `door_access_groups`, `door_access_doors` | Nama, keterangan, aktif, satu jadual, dan senarai pintu (terminal + nombor pintu 1–8). Kumpulan tidak aktif tidak memberi akses. |
| Keahlian | `door_access_rules` | Semua staf, staf tertentu, jabatan (**jabatan itu sahaja, bukan subjabatan**) atau jawatan (tanpa beza huruf besar). |
| Pelan berkesan | (dikira, tidak disimpan) | Bagi setiap pintu dan setiap staf: **gabungan** semua kumpulan yang memberinya pintu itu. Staf tidak aktif, yang tempoh sahnya telah tamat, atau yang belum bermula, dikecualikan secara automatik. |

Kod rujukan: `apps/server/src/door-access/schedule.ts` (peraturan tulen), `data.ts`,
`apps/server/src/routes/door-access.ts`, dan ujian `scripts/test-door-access.mts`.

## 2. Cara terminal dikonfigurasi hari ini (daripada kod repo)

- Setiap baris `devices` ada satu `doorNo` (lalai 1). `apps/server/src/staff/sync.ts` menghantar
  staf ke terminal dengan nombor pintu itu.
- **Hikvision** (`packages/hik-isapi/src/modules/persons.ts`, `buildPayload`): setiap orang
  dihantar dengan `Valid {enable, beginTime, endTime}`, `doorRight` = nombor pintu, dan
  `RightPlan: [{ doorNo, planTemplateNo: '1' }]`. Maknanya hari ini setiap orang mendapat
  **templat pelan 1** pada satu pintu sahaja. Tiada kod dalam repo yang membaca atau menulis
  pelan minggu, templat pelan atau kumpulan cuti.
- **ZKTeco** (`packages/terminal-drivers/src/zkteco/protocol.ts`, `userInfoCommand`): badan
  `DATA UPDATE USERINFO` menghantar `Grp=1` dan `TZ=0000000000000000`, tanpa sebarang zon masa
  atau tahap akses. Ulasan dalam fail itu menyatakan medan diambil daripada transkripsi, dan
  ia belum disahkan pada SenseFace 3A.
- Kontrak driver (`packages/terminal-drivers/src/contract.ts`) ada `door(doorNo)`,
  `setDoor(doorNo, patch)` dan `open(doorNo)`, tetapi tiada operasi untuk jadual atau tahap
  akses. Gelombang kemudian perlu menambah operasi baharu dalam kontrak dan dalam
  `capabilities.ts`, supaya terminal yang tidak menyokongnya ditolak dengan jelas, bukan
  diteka.

## 3. Pemetaan ke Hikvision

Sumber rasmi yang dapat dibaca (semuanya diakses pada 1 Januari 2027):

- [H1] HikCentral, *Set Access Schedule Template*:
  https://enpinfo.hikvision.com/hkwsen/unzip/20230830144955_12918_doc/GUID-D3B3020F-1EFD-4359-99FB-ED362553F8D7.html
- [H2] HikCentral Professional Web Client, halaman yang sama:
  https://enpinfo.hikvision.com/unzip/20200731103027_05278_doc/GUID-D3B3020F-1EFD-4359-99FB-ED362553F8D7.html
- [H3] Manual DS-K1T606, *Add Template*:
  https://enpinfo.hikvision.com/unzip/20201102205526_84041_doc/GUID-BE32C468-722A-4FE1-BA26-6779C682E357.html
- [H4] Manual DS-K1T606, *Add Holiday*:
  https://enpinfo.hikvision.com/unzip/20201102205526_84041_doc/GUID-DAABFC52-9D6E-44BD-85BE-CD4D44FD76F8.html
- [H5] Manual DS-K1T606, *Set Access Group to Assign Access Authorization to Persons*:
  https://enpinfo.hikvision.com/unzip/20201102205526_84041_doc/GUID-9903D425-98A3-4D48-A15E-55D58552AAFB.html

Apa yang sumber itu nyatakan:

- Satu templat terdiri daripada jadual minggu dan cuti. Setiap hari boleh ada **sehingga 8
  tempoh masa** [H1][H3].
- **Jadual cuti mendahului jadual minggu** pada hari cuti [H1].
- Templat lalai: *All-day* (sepanjang hari), *Weekday* dan *Weekend* dalam HikCentral [H1];
  pada peranti, templat dibenarkan sepanjang hari dan ditolak sepanjang hari [H3].
- Sehingga **255 templat**, dan **4 cuti bagi setiap templat** [H3].
- Sehingga **64 cuti**, setiap cuti **16 tempoh cuti**, setiap tempoh **8 julat masa** [H4].
- Seorang boleh berada dalam **4 kumpulan akses bagi setiap titik akses pada setiap peranti**,
  dan **128 kumpulan akses** semuanya [H5].
- *Apply All to Devices* **memadam semua kumpulan akses sedia ada pada peranti** sebelum
  menulis yang baharu. *Apply Changes* hanya menghantar perbezaan. Selepas kumpulan diubah,
  kebenaran mesti dihantar semula [H5].

Cadangan pemetaan:

| Konsep kita | Hikvision | Catatan |
|---|---|---|
| Jadual mingguan (hari 0–6) | Pelan minggu dalam satu templat | 3 julat kita muat dalam 8 tempoh Hikvision. |
| Cuti umum, mod *jadual cuti* | Pelan cuti + kumpulan cuti dalam templat yang sama | Had 4 kumpulan cuti bagi setiap templat dan 64 cuti. Kalendar cuti kita (sekitar 15–20 setahun) mesti dimasukkan ke dalam satu kumpulan cuti, bukan satu cuti setiap tarikh. |
| Cuti umum, mod *tutup* | Pelan cuti tanpa julat | Kerana jadual cuti mendahului jadual minggu [H1], pelan cuti kosong menutup pintu. |
| Cuti umum, mod *hari biasa* | Tiada pelan cuti dalam templat | Terminal kemudian menggunakan jadual minggu. Mesti diuji di tapak. |
| 24 jam | Templat lalai sepanjang hari, atau templat dengan 00:00–24:00 setiap hari | Templat lalai yang sebenar mesti disahkan pada model di tapak. |
| Pintu kumpulan (terminal + nombor pintu) | `RightPlan[].doorNo` | Hari ini hanya satu pintu bagi setiap terminal dihantar. |
| Ahli (pelan berkesan seorang staf) | `RightPlan[].planTemplateNo` | Lihat "templat gabungan" di bawah. |
| Staf berhenti, tamat, belum bermula | `Valid.beginTime` / `endTime`, atau buang orang itu | Kod hari ini sudah menghantar `Valid`. |

**Templat gabungan.** Terminal menilai templat bagi setiap orang. Cara paling selamat dan
paling mudah diuji ialah *satu templat bagi setiap set kumpulan yang berbeza*. Pelan berkesan
kita sudah mengira `planOf(groupIds)` bagi setiap gabungan, jadi penulis kemudian boleh:

1. mengumpul set kumpulan yang berbeza bagi setiap pintu (contohnya {Farmasi}, {Farmasi, Stor
   Ubat});
2. menukar setiap set kepada satu templat (gabungan julat, sudah dicantum);
3. memberi setiap orang satu `RightPlan` dengan nombor templat set itu.

Ini mengelakkan had "4 kumpulan bagi setiap orang bagi setiap pintu" [H5] dan memastikan apa
yang terminal buat sama dengan apa yang skrin tunjuk. Bilangan templat mesti kekal di bawah
255 [H3]. Penulis mesti menolak (bukan memotong) jika had itu dilepasi.

**Nama titik hujung ISAPI.** Panduan pembangun ISAPI rasmi untuk kawalan akses berasaskan orang
hanya ada di portal rakan kongsi Hikvision (TPP), yang memerlukan log masuk. Ia tidak dapat
dibaca, jadi nota ini tidak menamakan titik hujung untuk pelan minggu, templat atau kumpulan
cuti. Jangan ambil nama itu daripada blog, forum atau ingatan. Lihat bahagian 7.

## 4. Pemetaan ke ZKTeco

Sumber rasmi yang dapat dibaca:

- [Z1] Halaman produk SenseFace 3 Series, diakses 1 Januari 2027:
  https://www.zkteco.com/en/SenseFaceSeries/SenseFace_3_Series

Halaman itu menyenaraikan tahap akses (*Access Levels*), cuti, ADMS, dan pertukaran antara
protokol *AC Push* dan *TA Push*, dengan kapasiti 6,000 pengguna. Manual pengguna
(*ZK_SenseFace 3 Series_User Manual_20250804*) hanya boleh dimuat turun selepas log masuk ahli,
jadi ia tidak dibaca.

Apa yang boleh dikatakan dengan selamat:

- Kod hari ini menggunakan bentuk **TA Push** (`DATA UPDATE USERINFO` dengan `Grp` dan `TZ`).
  Dalam mod itu, akses pintu ikut masa mungkin tidak disokong langsung, atau terhad kepada
  zon masa ringkas. Ini **belum disahkan**.
- Tahap akses yang disenaraikan dalam [Z1] mungkin hanya ada dalam mod **AC Push**, yang
  memerlukan protokol berbeza dan pelayan yang memahaminya. Menukar mod pada terminal yang
  sedang digunakan untuk kehadiran boleh menghentikan rekod kehadiran. **Jangan tukar mod tanpa
  ujian pada terminal ujian.**
- Pemetaan yang dicadangkan, jika AC Push digunakan: jadual mingguan → zon masa, cuti → cuti
  ZKTeco, kumpulan → tahap akses, pintu → nombor pintu terminal. Butiran medan mesti diambil
  daripada dokumen protokol rasmi ZKTeco (bahagian 7), bukan daripada salinan pihak ketiga.
  Dokumen protokol PUSH yang dijumpai dalam talian semuanya salinan pihak ketiga, jadi ia
  tidak digunakan.

## 5. Peraturan untuk penulis dalam gelombang kemudian

1. **Tiada tulis tanpa capability.** Tambah keupayaan baharu dalam `capabilities.ts` (contohnya
   jadual akses). Terminal tanpa keupayaan itu ditolak dengan mesej, tidak diteka.
2. **Jangan guna *tulis semua*.** Pada Hikvision, *Apply All to Devices* memadam semua kumpulan
   akses sedia ada [H5]. Penulis mesti membaca keadaan terminal dahulu, mengira perbezaan,
   dan hanya menulis perbezaan. Templat yang tidak dicipta oleh sistem ini tidak disentuh.
3. **Satu terminal, satu pintu dahulu.** Jalankan pada satu pintu ujian, kemudian satu pintu
   bukan kritikal, kemudian baharu yang lain. Jangan mulakan dengan Farmasi, Stor Ubat, Dewan
   Bedah atau Kecemasan.
4. **Pratonton sebelum tulis.** Skrin mesti menunjukkan apa yang akan berubah pada setiap
   terminal (templat ditambah atau diubah, orang yang berubah) dan memerlukan pengesahan.
5. **Data demo tidak pernah ditulis.** Baris yang didaftar dalam `demo_data_rows` (jadual
   `door_access_*`) mesti dilangkau oleh penulis. Data demo sengaja menggunakan terminal sedia
   ada secara bergilir apabila tiada nama sepadan, jadi ia tidak mencerminkan pintu sebenar.
6. **Kunci keluar.** Sebelum menulis, kira bilangan orang yang **hilang akses** pada setiap
   pintu. Jika bilangan itu tinggi (contohnya lebih 10% atau mana-mana pintu kritikal menjadi
   kosong), berhenti dan minta pengesahan kedua.
7. **Audit.** Setiap penulisan direkod dengan `recordActivity`, termasuk terminal, pintu,
   templat, dan bilangan orang yang berubah.
8. **Zon waktu.** Julat kita dalam waktu tempatan Malaysia. Terminal mesti ditetapkan ke zon
   waktu yang sama (kod sudah membaca `timeZone` terminal untuk pengesanan drift).

## 6. Apa yang mesti diuji pada terminal sebenar

Gunakan **satu pintu ujian** yang bukan laluan kritikal, dengan seorang staf ujian dan seorang
yang memegang kunci fizikal di tapak.

1. **Templat lalai.** Baca templat 1 pada terminal: adakah ia "sepanjang hari dibenarkan"?
   Itulah yang setiap orang dapat hari ini.
2. **Satu templat, satu julat.** Isnin–Jumaat 08:00–17:00. Imbas pada 07:59, 08:00, 16:59,
   17:00. Jangkaan: tolak, buka, buka, tolak (hujung julat tidak termasuk dalam pelan kita;
   sahkan sama ada terminal mengira 17:00 sebagai dalam atau luar).
3. **Tiga julat sehari** dan julat 00:00–24:00 (adakah terminal menerima 24:00, atau perlu
   23:59?).
4. **Syif malam** sebagai dua julat merentas tengah malam.
5. **Cuti dalam setiap mod:** tutup, hari biasa, jadual cuti, pada tarikh cuti ujian.
6. **Gabungan:** seorang dalam dua kumpulan dengan julat berbeza pada pintu yang sama.
7. **Staf tidak aktif:** `Valid.endTime` semalam, atau orang dibuang. Pastikan imbasan ditolak.
8. **Kemas kini perbezaan:** ubah satu julat dan pastikan hanya templat itu berubah, orang lain
   dan kumpulan lain tidak terjejas.
9. **Kehadiran masih direkod** selepas setiap langkah (akses pintu tidak boleh merosakkan
   kehadiran).
10. **But semula terminal** dan pastikan templat kekal.
11. **ZKTeco:** sahkan sama ada mod TA Push menerima apa-apa zon masa. Jangan tukar ke AC Push
    pada terminal yang sedang digunakan.

## 7. Undur semula (rollback)

1. **Sebelum menulis:** baca dan simpan keadaan setiap terminal (orang, `RightPlan`, templat,
   cuti) ke fail sandaran bertarikh. Penulis mesti enggan meneruskan jika sandaran gagal.
2. **Undur:** tulis semula templat dan `RightPlan` daripada sandaran. Bagi Hikvision, cara
   paling ringkas ialah memulangkan setiap orang kepada `planTemplateNo: '1'` pada pintunya,
   iaitu keadaan hari ini.
3. **Kecemasan di tapak:** pintu boleh dibuka dari skrin terminal (operasi `open(doorNo)` sedia
   ada) atau dengan kunci fizikal. Pastikan pentadbir terminal di tapak tahu kata laluan menu
   tempatan sebelum ujian.
4. **Dalam sistem:** menyahaktifkan kumpulan atau membuang pintu daripada kumpulan mengubah
   pelan. Penulis kemudian mesti memaparkan perbezaan dan menulisnya; ia tidak berlaku
   automatik.
5. Konektor tapak menarik kodnya dari `main`. Penulis mesti dihantar di belakang suis tetapan
   yang mati secara lalai, supaya penggabungan kod tidak terus menulis ke terminal.

## 8. Apa yang pemilik perlu sediakan

1. **Model dan firmware** setiap terminal yang akan mengawal pintu (dari menu maklumat peranti
   atau label belakang), termasuk sama ada setiap terminal mengawal satu atau lebih pintu.
2. **Satu pintu ujian** yang bukan laluan kritikal, dengan orang di tapak semasa ujian.
3. **Senarai pintu kritikal** (Farmasi, Stor Ubat, Dewan Bedah, Kecemasan, wad) dan siapa yang
   boleh meluluskan perubahan pada setiap satu.
4. **Bagi ZKTeco:** mod protokol sekarang (TA Push atau AC Push) pada setiap terminal.
5. **Dokumen rasmi** yang tidak dapat dibaca oleh agent (perlu log masuk atau tidak dijumpai):
   - Hikvision, *ISAPI Developer Guide: Person-Based Access Control* (dan bahagian *Access
     Control* yang berkaitan). Portal rakan kongsi Hikvision, perlu log masuk:
     https://tpp.hikvision.com/
   - Hikvision, *DS-K1T342 Series Face Recognition Terminal User Manual* (V4.0 atau yang sepadan
     dengan firmware di tapak). URL di laman maklumat produk Hikvision memberi ralat 404:
     https://enpinfo.hikvision.com/ (cari "DS-K1T342").
   - ZKTeco, *ZK_SenseFace 3 Series_User Manual_20250804*, dari halaman produk [Z1], perlu log
     masuk ahli (*Silver and above*).
   - ZKTeco, dokumen protokol PUSH/ADMS rasmi (*PUSH SDK / Security PUSH Communication
     Protocol*) bagi mod TA Push dan AC Push. Tiada salinan rasmi dijumpai di
     https://www.zkteco.com/. Minta daripada pengedar ZKTeco tempatan.

## 9. Ringkasan keputusan selamat dalam gelombang ini

- Cuti umum lalai: **tutup**.
- Peraturan jabatan meliputi **jabatan itu sahaja**, bukan subjabatan.
- Tiada julat melintasi tengah malam; paling banyak 3 julat sehari (Hikvision benarkan 8).
- Staf tidak aktif, tamat atau belum bermula dikecualikan automatik. Menambah staf tidak aktif
  secara terus ditolak; ahli sedia ada yang kemudian berhenti kekal dalam peraturan tetapi
  dikecualikan.
- Jadual yang digunakan oleh kumpulan tidak boleh dibuang. Terminal yang dinamakan dalam
  kumpulan tidak boleh dibuang dari senarai terminal.
- Export CSV direkod dalam log aktiviti, dan setiap baris bertanda "belum dihantar ke terminal".
- Sel CSV yang bermula dengan `=`, `+`, `-` atau `@` diberi awalan `'` supaya hamparan tidak
  menjalankannya sebagai formula.
