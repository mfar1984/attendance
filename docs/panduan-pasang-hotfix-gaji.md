# Panduan pasang hotfix-gaji di VPS

Hotfix ini membawa `main` dari `544823c` ke `e3df0de` (5 commit). Isinya:

- skrin gaji tidak lagi berhenti apabila ada tempoh gaji (angka wang dihantar sebagai nombor);
- papan pemuka memerlukan sekurang-kurangnya satu kebenaran;
- foto profil staf lain hanya untuk akaun yang ada kebenaran;
- statistik ingest memerlukan kebenaran skrin Terminal;
- satu ujian baharu.

**Tiada migrasi pangkalan data** dan `package-lock.json` tidak berubah. Ada satu label baharu
(nota di skrin utama akaun staf).

**Connector di tapak tidak perlu dikemas kini.** Versi connector (`AGENT_VERSION` 0.3.3) tidak
berubah dan tiada fail agent atau pemacu terminal yang berubah. Cloud hanya meminta connector
mengemas kini diri apabila versi itu berubah, jadi tiada permintaan kemas kini akan dihantar.
Semua pembetulan berada pada pelayan cloud.

Nilai dalam `<...>` ialah nilai pelayan anda. Jangan tulis kata laluan dalam fail.

---

## 0. Sebelum mula

Log masuk ke **mesin cloud**, bukan mesin agent. Kedua-duanya ada `/opt/attendance`.

```bash
systemctl list-units --type=service --all | grep -i attend
systemctl cat <unit> | grep -E 'WorkingDirectory|ExecStart'
cd <direktori>
git log --oneline -1        # dijangka: 544823c
git status --short          # mesti kosong; jika tidak, berhenti dan semak dahulu
df -h .
```

## 1. Sandaran

Walaupun tiada migrasi, ambil sandaran dahulu. Servis dihentikan sekejap supaya sandaran
konsisten:

```bash
sudo systemctl stop <unit>
mysqldump -u <pengguna_db> -p --single-transaction --routines --no-tablespaces <nama_db> \
  > /root/sandaran/pra-hotfix-gaji-$(date +%F-%H%M).sql
tail -1 /root/sandaran/pra-hotfix-gaji-*.sql   # mesti berbunyi "-- Dump completed on ..."
ls -lh /root/sandaran/                         # saiz munasabah, bukan 0
cp .env /root/sandaran/env-$(date +%F)
```

## 2. Kemas kini kod

```bash
git fetch
git log --oneline HEAD..origin/main   # mesti 5 baris, yang teratas e3df0de
git pull --ff-only
git log --oneline -1                  # e3df0de
```

`npm ci` tidak perlu kerana `package-lock.json` tidak berubah.

## 3. Bina

```bash
npm run build:prod
ls -l apps/server/dist/main.js apps/web/dist/index.html   # kedua-duanya baru dikemas kini
```

Jika bina gagal, jangan mula servis dengan binaan separuh; terus ke "Cara undur".

## 4. Mula semula dan semakan health

```bash
sudo systemctl start <unit>
sudo systemctl status <unit> --no-pager
journalctl -u <unit> -n 50 --no-pager       # tiada ralat
curl -s http://127.0.0.1:<port>/api/health
```

## 5. Terjemahan Inggeris (satu label)

Buat selepas servis berjalan. Pelayan mendaftarkan label baharu apabila kamus dibaca, dan seed
hanya mengisi label yang sudah didaftarkan:

```bash
curl -s -o /dev/null -w "%{http_code}\n" "http://127.0.0.1:<port>/api/translations/public?locale=en"   # mesti 200
node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/seed-translations.mts en --tambah-sahaja
```

Output: "ditulis" 1 dan **tiada** baris "kunci dalam fail TIADA dalam DB". "Setiap label diterjemah" sahaja
bukan bukti (diperbetulkan 31 Dis 2026; cara penuh dengan semakan bilangan label: `docs/panduan-pasang-panel-admin.md` bahagian 6).

## 6. Semak bahawa ketiga-tiga pembetulan berkuat kuasa

Gunakan dua akaun sebenar: satu akaun staf yang peranannya **tiada sebarang kebenaran** (akaun
yang melihat menu staf), dan satu akaun pentadbir. Buka alamat di bawah dalam tab pelayar yang
sama selepas log masuk. `<domain>` ialah alamat sistem anda.

Sebagai akaun staf tanpa kebenaran:

| Alamat | Dijangka |
|---|---|
| `https://<domain>/` | Skrin utama dibuka dengan nota; tiada angka papan pemuka |
| `https://<domain>/api/dashboard` | Jawapan 403 |
| `https://<domain>/api/profile/photo/<ID staf sendiri>` | Foto sendiri dipaparkan (atau "tidak dijumpai" jika belum ada foto) |
| `https://<domain>/api/profile/photo/<ID staf lain>` | "Foto tidak dijumpai" (404) |
| `https://<domain>/api/ingest/stats` | Jawapan 403 |

ID staf sendiri boleh dilihat di Profil Saya, atau minta pentadbir. Untuk ID staf lain, guna
mana-mana ID staf yang anda tahu mempunyai foto.

Sebagai pentadbir:

| Semakan | Dijangka |
|---|---|
| Skrin utama | Papan pemuka penuh seperti biasa |
| Senarai Staf | Foto staf dipaparkan seperti biasa |
| Tetapan › Terminal | Statistik ingest dipaparkan seperti biasa |
| Gaji › Tempoh gaji | Senarai dan dialog slip dibuka tanpa ralat |

Akhir sekali, sahkan bahawa tiada skrip ujian dijalankan di pelayan production: skrip dalam
`scripts/test-*.mts` mencipta rekod ujian dan hanya untuk pangkalan data dev.

## 7. Cara undur

Hotfix ini tiada migrasi, jadi undur hanya melibatkan kod. Pangkalan data tidak perlu dipulihkan.

```bash
sudo systemctl stop <unit>
git checkout 544823c
npm run build:prod
sudo systemctl start <unit>
curl -s http://127.0.0.1:<port>/api/health
```

Label terjemahan yang ditambah tidak mengganggu kod lama. Apabila mahu cuba semula:

```bash
git checkout main && git pull --ff-only
```

Kemudian ulang dari langkah 3. Pulih pangkalan data dari sandaran langkah 1 hanya jika data
rosak atas sebab lain; semua data selepas sandaran akan hilang.
