# Reka bentuk: imbas resit automatik (OCR)

Ditulis pada 1/1/2027. **Dokumen reka bentuk sahaja: tiada kod, tiada migrasi dan tiada tetapan diubah.**
Baris roadmap: Gelombang 2, "Imbas resit automatik" (`docs/roadmap.md`). Fail ini di `docs/` dan tidak di-commit.

---

## English summary

**What it is.** When a person attaches a receipt to a claim line or an expense, the system can read it and
suggest the merchant, date, total, SST/tax and receipt number, so the form fills itself in. It works from the
web forms first, and later from the phone app through the same `/api/saya/*` endpoints.

**The rule that does not bend.** OCR only *suggests*. A person checks every value and ticks a confirmation
before submitting. OCR never creates, submits, changes or approves a request. All existing server rules
(rates, caps, date limits, "no approval without a receipt") stay exactly as they are.

**Recommendation.** Start with OCR **on the organisation's own server** (an open-source engine, Tesseract
with Malay and English, run as a small isolated helper service next to the server; PaddleOCR compared in the
same test). No staff receipt leaves the server, there is no vendor account or bill, and it works on a
hospital LAN install without internet. Keep a switchable "engine adapter" so a cloud service can be turned on
later *only if* the sample test shows the local engine is not good enough *and* the owner approves sending
receipts to a third party under their PDPA policy. Of the cloud services checked today, Azure's receipt model
is the only one whose documentation lists Malay for thermal receipts; AWS AnalyzeExpense is English-only and
Google's Expense Parser does not list Malay. Reading on the phone (ML Kit / Apple Vision) is a later, optional
step, because the server must still receive and check the receipt, and Huawei phones without Google services
need a separate check.

**Design in one paragraph.** Upload creates a scan job (queued, processing, done, failed, attached,
discarded). A background worker reads it. Each field has a confidence score; only high-confidence fields are
pre-filled, medium ones are pre-filled and marked "please check", low ones are only offered as a suggestion.
Exact duplicates are found by SHA-256 of the file, probable duplicates by merchant + date + total or receipt
number; both warn by default. The module is OFF by default, every step is logged, and failure always falls
back to today's manual form. The data change is additive only (one new table, four new nullable columns).

**Effort.** About **25 working days** for the test phase and the web release with a local engine (the
roadmap's size "S" is too small; this is "B"). Phone support on the server side is about 1 more day; the
Flutter app work is estimated separately.

**What the owner must decide or provide.** Local or cloud; the staff notice / consent wording under their
PDPA policy; 50 to 100 anonymised sample receipts; server resources; and, only if cloud, a vendor account,
billing and region.

---

## Kandungan

1. Tujuan dan skop
2. Aliran resit sekarang (dalam kod)
3. Pilihan teknologi dan cadangan
4. Privasi
5. Reka bentuk
6. Kontrak API (web dan telefon)
7. Cadangan model data
8. Keselamatan
9. Anggaran kerja
10. Apa yang pemilik perlu sediakan atau putuskan
11. Risiko dan rancangan berfasa
12. Lampiran A: label BM / EN
13. Lampiran B: sumber yang dibaca pada 1/1/2027

---

## 1. Tujuan dan skop

### Tujuan

Mengurangkan taip semula semasa memfailkan tuntutan dan perbelanjaan, dan membantu pelulus mengesan resit
yang digunakan dua kali. Masa yang dijimatkan ialah masa pemohon; kawalan kewangan tidak dilonggarkan.

### Apa yang dibaca

| Medan | Contoh pada resit | Diisi ke dalam |
|---|---|---|
| Peniaga | baris atas resit, nama syarikat | Tuntutan: `Keterangan` baris. Perbelanjaan: `Penerima bayaran` (`payee`) |
| Tarikh resit | `03/01/2027`, `3 JAN 2027` | `Tarikh` baris tuntutan / tarikh perbelanjaan |
| Jumlah | `JUMLAH`, `TOTAL`, `GRAND TOTAL`, selepas `Rounding Adj` | `Amaun` (kategori rata sahaja; lihat 5.5) |
| SST / cukai | `SST`, `Service Tax`, `Cukai Perkhidmatan`, `Sales Tax` | tiada medan borang hari ini: disimpan dan ditunjuk kepada pelulus |
| No. resit | `No. Resit`, `Receipt No`, `Invoice No`, `No. Bil` | tiada medan borang hari ini: disimpan, dan digunakan untuk pengesanan pendua |

Sistem **tidak** mengira atau menyemak kadar SST. Ia hanya membaca angka yang tercetak. Kadar dan peraturan
cukai tidak dinilai dalam dokumen ini.

### Dari mana

| Saluran | Bila | Laluan |
|---|---|---|
| Web, ruang Saya (staf memfailkan sendiri) | Fasa 1 | `/api/saya/resit/imbas` |
| Web, pejabat belakang (kerani HR memfailkan bagi pihak staf) | Fasa 1 | `/api/receipt-scans` |
| Aplikasi telefon (Flutter) | Fasa 2, selepas aplikasi wujud | `/api/saya/resit/imbas` dengan token Bearer, sama seperti web |

API telefon (migrasi `019-api-telefon.sql`) **MATI secara lalai** dan kekal MATI. Imbasan dari telefon
memerlukan dua suis hidup: aplikasi telefon (modul `mobile`, kunci `enabled`) dan saluran aplikasi bagi
imbasan resit (lihat 5.8).

### Peraturan: manusia sentiasa mengesahkan

1. OCR hanya mencadangkan nilai dalam borang yang sedang diisi oleh seseorang.
2. Pemohon mesti menanda "Saya sudah menyemak butiran yang diisi daripada resit" sebelum menghantar, apabila
   mana-mana nilai datang daripada imbasan.
3. OCR tidak pernah mencipta, menghantar, mengubah, membatalkan atau meluluskan permohonan. Kerja latar
   imbasan tidak menulis ke jadual tuntutan atau perbelanjaan langsung; ia hanya menulis baris imbasannya.
4. Semua peraturan pelayan sedia ada kekal: harga ikut kadar, had kategori, tarikh masa hadapan dan tarikh
   lama, dan "tidak boleh lulus tanpa resit". Nilai daripada OCR melalui semakan yang sama seperti nilai
   yang ditaip.
5. Jika OCR gagal, MATI atau lambat, borang berfungsi tepat seperti hari ini.

### Bukan dalam skop

- Kelulusan automatik, penghantaran automatik, atau penolakan automatik.
- Baris item satu demi satu pada resit.
- Tulisan tangan (boleh dicuba, tetapi tiada janji ketepatan).
- Penukaran mata wang.
- Pengesahan e-Invois. Jika resit membawa kod QR e-Invois, membaca kod QR mungkin lebih tepat daripada OCR;
  ini idea Fasa 3 dan peraturan e-Invois tidak dinilai di sini.
- Model AI generatif (LLM). Ia termasuk dalam keputusan "Pembantu AI" yang masih menunggu dalam roadmap.

---

## 2. Aliran resit sekarang (dalam kod)

### Langkah demi langkah

| # | Apa berlaku | Fail |
|---|---|---|
| 1 | Borang memegang fail resit dalam pelayar sehingga rekod wujud. Had 4 MB disemak di pelayar (`MAX_RECEIPT_BYTES`). Jenis yang ditawarkan: `application/pdf,image/png,image/jpeg,image/webp`. | `apps/web/src/components/DraftReceipt.tsx`, `apps/web/src/pages/ClaimsPage.tsx`, `apps/web/src/pages/ExpensesPage.tsx`, `apps/web/src/pages/self/MyRequestsPage.tsx` |
| 2 | Borang dihantar sebagai JSON. Tuntutan: `POST /api/claim-requests` (pejabat belakang, `hr.claims` › `create`) atau `POST /api/saya/tuntutan` (staf sendiri). Perbelanjaan: `POST /api/expense-requests` atau `POST /api/saya/perbelanjaan`. | `apps/server/src/routes/claims.ts`, `apps/server/src/routes/self-requests.ts` |
| 3 | `submitClaim` menentukan harga setiap baris di pelayan, menolak tarikh masa hadapan dan lama, menghadkan jumlah, dan memulangkan `itemIds` mengikut susunan baris. Syarat resit **dimatikan** semasa memfailkan (`requiresReceipt: false`) kerana resit hanya boleh dilampirkan selepas baris wujud. `submitExpense` menerima kategori, tarikh, amaun, penerima bayaran dan keterangan. | `apps/server/src/hr/requests/claim.ts` |
| 4 | Borang memuat naik resit selepas itu, satu per baris (mengikut kedudukan): `POST /api/claim-items/:id/receipt` atau `/api/saya/tuntutan/baris/:id/resit`; perbelanjaan: `POST /api/expense-requests/:id/receipt` atau `/api/saya/perbelanjaan/:id/resit`. | `apps/server/src/routes/hr-receipts.ts`, `apps/server/src/routes/self-requests.ts` |
| 5 | `uploadAttachment`: hanya permohonan `pending`; satu fail; had 4 MB (`MAX_ATTACHMENT_BYTES`); fail kosong ditolak; jenis ditentukan daripada bait pertama (PNG, JPEG, WEBP, PDF); SVG ditolak; nama fail dicipta pelayan (`claim-<idTuntutan>-<idBaris>-<ms>.<ext>`, `expense-<id>-<ms>.<ext>`) di `STORAGE_DIR/receipts`; fail lama dibuang selepas rekod menunjuk fail baharu; log aktiviti `claim.receipt.uploaded` / `expense.receipt.uploaded`. | `apps/server/src/hr/requests/attachments.ts` |
| 6 | Skop multipart: had pengangkutan 4 MB, 1 fail, 4 medan setiap permintaan. Had badan JSON global 2 MB. Had kadar global 300 seminit bagi setiap alamat. | `apps/server/src/app.ts` |
| 7 | Membuka resit: dihidang `inline` dengan `cache-control: private, max-age=0, must-revalidate` dan `x-content-type-options: nosniff`. `receiptPath` tidak pernah dipulangkan dalam JSON; skrin hanya menerima `hasReceipt`. | `attachments.ts` (`serveAttachment`), `claims.ts` (`serialiseClaim`, `serialiseExpense`) |
| 8 | Layan diri: id staf diambil daripada sesi (`ownStaffId`), bukan daripada permintaan. Id milik orang lain menjawab "tidak dijumpai". | `apps/server/src/routes/self-requests.ts` |
| 9 | Kelulusan: tuntutan yang kategorinya `requiresReceipt` tidak boleh diluluskan jika ada baris tanpa resit. Perbelanjaan **sentiasa** memerlukan resit. Keputusan ditulis ke `audit_log`. | `apps/server/src/routes/claims.ts` (`/decide`) |
| 10 | Data: `claim_items.receiptPath` VARCHAR(190), `expense_requests.receiptPath`, `expense_requests.payee` VARCHAR(190), `claim_items.description` VARCHAR(255), amaun DECIMAL(10,2). | `apps/server/prisma/schema.prisma` (`ClaimItem`, `ExpenseRequest`) |

### Ralat dan terjemahan hari ini

- `HttpError` membawa `status`, `message` (BM), `code`, dan pilihan `messageKey` + `messageParams`
  (`apps/server/src/http.ts`). `sendError` memulangkan `{ error, code, messageKey, messageParams }`.
- Web menukar `messageKey` kepada bahasa pembaca melalui `apps/web/src/lib/api.ts` dan
  `apps/web/src/lib/message-labels.ts`. Kunci mesti wujud dalam `packages/shared/src/labels.ts` (perkataan BM
  sumber); teks Inggeris dalam `scripts/translations/en.ts`, dipasang dengan `scripts/seed-translations.mts`.
  Peraturan: `.kiro/steering/translation.md`.
- Hari ini hanya ralat kebenaran menggunakan `messageKey` (`error.forbidden.*`, `error.unauthorized.default`).
  Penolakan resit dalam `attachments.ts` ialah ayat BM biasa melalui `conflict(...)`, **tanpa `code` dan tanpa
  `messageKey`**, jadi skrin Inggeris memaparkan ayat Melayu. API telefon pula memulangkan `{ error, code }`
  (`apps/server/API-APLIKASI-TELEFON.md`, bahagian 2 dan 7).

### Jurang yang penting untuk OCR

| Jurang | Kesan pada reka bentuk |
|---|---|
| Resit hanya boleh dilampirkan selepas rekod wujud | OCR perlu membaca **sebelum** rekod wujud, jadi perlu storan sementara untuk fail imbasan, dan langkah "lampir daripada imbasan" selepas rekod dicipta (5.4) |
| Tiada cincangan (hash) fail resit | Resit yang sama boleh dilampirkan dua kali tanpa disedari (5.6) |
| Metadata foto resit (EXIF, termasuk GPS) disimpan seperti asal | Swafoto sudah membuang metadata dengan `stripJpeg` / `stripPng` (`apps/server/src/hr/complaints.ts`, digunakan oleh `mobile/selfie.ts`); fail imbasan patut berbuat sama (8.4) |
| Tiada tempoh simpan bagi resit | `apps/server/src/retention/purge.ts` hanya meliputi log mentah dan gambar terminal. Tempoh simpan resit ialah keputusan pemilik (8.6) |
| Ralat resit tanpa `code` / `messageKey` | Semua laluan OCR baharu membawa `code` dan `messageKey` dari hari pertama (6.6). Membetulkan `attachments.ts` sendiri ialah kerja kecil berasingan (pilihan) |
| Token aplikasi hanya diterima pada `/api/saya/*`, `/api/app/*`, `/api/profile*`, `/api/auth/me` (`APP_PATH_PREFIXES`, `apps/server/src/mobile/tokens.ts`) | Laluan imbasan untuk telefon mesti di bawah `/api/saya/` |

---

## 3. Pilihan teknologi dan cadangan

Fakta pembekal di bawah diambil daripada halaman rasmi yang dibaca pada **1/1/2027** (senarai penuh dalam
Lampiran B). Jika sesuatu tidak dinyatakan pada halaman yang dibaca, ia ditulis "perlu disemak" atau "perlu
diuji". **Ketepatan sebenar pada resit terma Malaysia tidak diketahui bagi mana-mana pilihan sehingga diuji
dengan sampel anda** (Fasa 0).

### 3.1 Perbandingan

| Pilihan | Ketepatan pada resit terma Malaysia (BM/BI) | Privasi (data keluar pelayan?) | Kos | Keperluan perkakasan | Tanpa internet | Usaha |
|---|---|---|---|---|---|---|
| **A1. Tesseract di pelayan sendiri** (sidecar tempatan) | OCR am, bukan model resit: medan dicari oleh penghurai kita. Data bahasa Melayu `msa` tersedia (halaman data Tesseract). Dijangka lemah pada foto condong, kertas pudar dan kontras rendah tanpa prapemprosesan. **Perlu diuji.** | Tidak. Kekal di pelayan. | Tiada yuran. Lesen Apache 2.0. | CPU sahaja, tiada GPU. Memori dan masa setiap resit **mesti diukur** dalam Fasa 0 pada mesin setara VPS. | Ya | Sederhana: pemasangan mudah, penghurai resit perlu ditulis |
| **A2. PaddleOCR di pelayan sendiri** (sidecar tempatan) | OCR am berbilang bahasa ("100+ languages"), ada pilihan perkhidmatan HTTP. Sokongan khusus bahasa Melayu **tidak disahkan** pada halaman yang dibaca. Dijangka lebih baik daripada Tesseract pada foto, tetapi **perlu diuji**. | Tidak. Kekal di pelayan. | Tiada yuran. Lesen Apache 2.0. | Persekitaran Python dan fail model; lebih berat daripada Tesseract. Keperluan minimum tidak dinyatakan; **mesti diukur**. | Ya | Sederhana-tinggi: persekitaran Python, model, penghurai sendiri |
| **B1. Google Cloud Vision** (`DOCUMENT_TEXT_DETECTION`) | OCR sahaja; Melayu (`ms`) disenaraikan. Medan resit dicari oleh penghurai kita. **Perlu diuji.** | **Ya**, imej ke Google. Halaman data Google: permintaan dalam talian diproses dalam memori dan tidak disimpan ke cakera; kandungan tidak digunakan untuk melatih model Vision. Lokasi pemprosesan tidak dinyatakan pada halaman yang dibaca: **perlu disemak**. | 1,000 unit pertama sebulan percuma, kemudian USD 1.50 bagi setiap 1,000 unit (1,000 hingga 5 juta). Satu unit = satu imej atau satu halaman PDF. | Tiada di pelayan; perlu internet keluar | Tidak | Rendah-sederhana: penyesuai + penghurai sendiri |
| **B2. Google Document AI, Expense Parser** | Model resit. Medan: `supplier_name`, `receipt_date`, `total_amount`, `total_tax_amount` (tiada medan nombor resit). Bahasa disenaraikan: de, en, es, fr, ja, nl (versi kemudian tambah it, pt). **Melayu tidak disenaraikan.** | **Ya**, imej ke Google. Lokasi disenaraikan: `us`, `eu`, `asia-southeast1`, `australia-southeast1`, `northamerica-northeast1`; tiada lokasi Malaysia dalam senarai itu. | USD 0.10 bagi setiap "count" (bayar ikut guna); 1 count = sehingga 10 halaman satu dokumen. Tiada peringkat percuma disenaraikan bagi pemproses ini. | Tiada di pelayan | Tidak | Rendah |
| **B3. AWS Textract, AnalyzeExpense** | Model resit dengan skor keyakinan setiap medan: `VENDOR_NAME`, `INVOICE_RECEIPT_DATE`, `TOTAL`, `TAX`, `INVOICE_RECEIPT_ID`. **AnalyzeExpense: bahasa Inggeris sahaja** (Kategori 1). | **Ya**, imej ke AWS. Senarai endpoint: tiada rantau Malaysia; Singapura (`ap-southeast-1`) ada. FAQ AWS: input boleh disimpan dan digunakan untuk menambah baik perkhidmatan; boleh menolak melalui dasar "AI services opt-out" AWS Organizations. | USD 0.01 sehalaman (1 juta halaman pertama), USD 0.008 selepas itu (contoh harga US West, Oregon). Percuma 100 halaman sebulan selama 3 bulan bagi pelanggan baharu. | Tiada di pelayan | Tidak | Rendah |
| **B4. Azure AI Document Intelligence, model resit (`prebuilt-receipt`)** | Model resit: peniaga, telefon, tarikh, cukai, jumlah; v4.0 menambah `TaxDetails` dan `CountryRegion`. Senarai bahasa resit terma **menyenaraikan Melayu (`ms`)**. Calon awan paling sesuai di atas kertas; **perlu diuji**. | **Ya**, imej ke Microsoft. Rantau dan dasar penggunaan data: **perlu disemak** (tidak dibaca hari ini). | **Perlu disemak**: harga tidak dipaparkan dalam teks halaman harga yang dibaca (dimuat secara dinamik). Peringkat percuma F0 wujud; F0 hanya membaca 2 halaman pertama dan had fail 4 MB. | Tiada di pelayan | Tidak | Rendah |
| **C1. Di telefon: Google ML Kit Text Recognition v2** | OCR skrip Latin (Melayu tidak dinamakan; Melayu ialah skrip Latin). Medan resit perlu dihurai sendiri dalam aplikasi atau pelayan. **Perlu diuji.** | Imej untuk OCR kekal di telefon, tetapi imej tetap dimuat naik ke pelayan sebagai resit (seperti hari ini). | Tiada yuran dinyatakan pada halaman yang dibaca: **perlu disemak**. | Model terbenam: kira-kira 4 MB setiap skrip setiap seni bina dalam saiz aplikasi; atau dimuat turun melalui Google Play services. | Ya (model terbenam) | Sederhana, dalam aplikasi Flutter |
| **C2. Di telefon: Apple Vision (iOS)** | **Perlu disahkan**: halaman dokumentasi Apple tidak dapat dibaca hari ini. | Seperti C1 | Perlu disahkan | Perlu disahkan | Perlu disahkan | Sederhana, dalam aplikasi |
| **C3. Telefon Huawei tanpa Google services** | ML Kit melalui Google Play services tidak tersedia pada telefon tanpa GMS. Sama ada model terbenam ML Kit berfungsi tanpa GMS **tidak dinyatakan** pada halaman yang dibaca: **perlu diuji**. Huawei ML Kit: halaman Huawei tidak dapat dibaca hari ini, **perlu disahkan**. | Seperti C1 | Perlu disahkan | Perlu disahkan | Perlu disahkan | Sederhana-tinggi: laluan berasingan untuk Huawei |

Contoh kos awan, **hanya andaian isi padu** (500 dan 2,000 resit sebulan, satu halaman setiap satu), dikira
daripada harga yang dibaca hari ini, tanpa cukai atau caj lain:

| Perkhidmatan | 500 sebulan | 2,000 sebulan |
|---|---|---|
| Google Vision OCR | USD 0 (dalam 1,000 percuma) | USD 1.50 (1,000 berbayar) |
| Google Document AI Expense Parser | USD 50 | USD 200 |
| AWS Textract AnalyzeExpense | USD 5 | USD 20 |
| Azure model resit | perlu disemak | perlu disemak |

Harga boleh berubah. Semak semula di halaman rasmi sebelum memilih, dan dalam mata wang bil anda.

### 3.2 Cadangan

**Mulakan dengan OCR di pelayan sendiri (A1 Tesseract, dengan A2 PaddleOCR sebagai pesaing dalam ujian
Fasa 0), di belakang "penyesuai enjin" yang membolehkan enjin awan dihidupkan kemudian.**

Sebab:

1. **Tiada resit staf keluar dari pelayan.** Tiada keputusan pemindahan data kepada pihak ketiga diperlukan
   untuk bermula. Roadmap sendiri menanda kebergantungan "perkhidmatan OCR (data keluar dari pelayan)".
2. **Bentuk pemasangan yang dihantar ialah standalone dalam LAN hospital** (`.kiro/steering/deployment.md`).
   Pelayan seperti itu mungkin tiada internet keluar; enjin tempatan tetap berfungsi.
3. **Tiada akaun pembekal, kunci, bil bulanan atau had kuota** untuk diurus.
4. **Medan yang diperlukan sedikit dan kebanyakannya nombor** (tarikh, jumlah, cukai, nombor resit) dengan
   kata kunci yang terhad (`JUMLAH`, `TOTAL`, `SST`, `CUKAI`, `NO. RESIT`). Penghurai sendiri yang ditala pada
   sampel Malaysia berpeluang baik; Fasa 0 akan membuktikan atau menolaknya.
5. **Pengesahan manusia sentiasa ada**, jadi ketepatan sederhana masih berguna: isian awal yang betul
   menjimatkan masa, dan yang salah dibetulkan oleh pemohon sebelum menghantar.

Jika Fasa 0 menunjukkan enjin tempatan tidak mencapai sasaran (cadangan: jumlah dan tarikh betul pada
sekurang-kurangnya 85% sampel, untuk dipersetujui), maka **B4 Azure** ialah calon awan pertama untuk diuji,
kerana hanya dokumentasinya menyenaraikan Melayu bagi resit terma. Itu memerlukan keputusan PDPA pemilik
dahulu (bahagian 4), dan sampel yang dihantar untuk ujian pun mesti dinyahnamakan.

OCR di telefon (C1 hingga C3) **ditangguhkan ke Fasa 3** sebagai petunjuk pilihan sahaja: pelayan tetap
menerima dan menyemak resit, jadi OCR telefon tidak menggantikan kerja pelayan, dan telefon Huawei tanpa GMS
memerlukan laluan berasingan.

---

## 4. Privasi

### 4.1 Kenyataan terus terang

**OCR awan menghantar imej resit staf kepada pihak ketiga (Google, Amazon atau Microsoft).** Bagi sebahagian
pembekal, pemprosesan mungkin di luar Malaysia: senarai endpoint Textract tidak menyenaraikan rantau
Malaysia, dan senarai lokasi Expense Parser Google tidak menyenaraikan Malaysia. Rantau Azure perlu disemak.

Ini **memerlukan keputusan pemilik di bawah dasar PDPA organisasi**. Sama ada pemindahan ini dibenarkan,
syarat apa yang terpakai, notis atau persetujuan apa yang perlu, dan sama ada perjanjian pemprosesan data
dengan pembekal mencukupi: **perlu disahkan oleh pemilik / penasihat undang-undang**. Dokumen ini tidak
menyatakan sebarang keperluan undang-undang.

Rujukan rasmi untuk dibawa kepada penasihat: laman Jabatan Perlindungan Data Peribadi,
https://www.pdp.gov.my/ (dibaca 1/1/2027). Laman itu mempunyai bahagian berkaitan garis panduan pemindahan data
merentas sempadan (notis bengkel bertarikh 26/8/2024), pelaporan pemberitahuan pelanggaran data (DBN) dan
pendaftaran Pegawai Perlindungan Data (DPO). Kandungannya tidak dinilai di sini.

### 4.2 Apa yang mungkin ada pada resit

- Nama staf (bil hotel, invois), nombor telefon, alamat.
- Empat digit akhir kad bank (Expense Parser Google menyenaraikan medan `credit_card_last_four_digits`).
- **Maklumat kesihatan**: di hospital, resit farmasi atau klinik boleh mendedahkan ubat atau rawatan. Status
  data ini di bawah undang-undang: **perlu disahkan oleh pemilik / penasihat undang-undang**.
- Lokasi: metadata GPS dalam foto telefon (dibuang oleh reka bentuk ini, 8.4).

### 4.3 Apa yang pembekal katakan tentang data (halaman yang dibaca hari ini)

| Pembekal | Kenyataan |
|---|---|
| Google Vision | Permintaan dalam talian diproses dalam memori dan tidak disimpan ke cakera; permintaan kelompok tak segerak disimpan sebentar. Kandungan tidak digunakan untuk melatih ciri Vision. Metadata permintaan dilog sementara. |
| AWS Textract | Input dokumen dan imej boleh disimpan dan digunakan untuk menyediakan dan menambah baik perkhidmatan; boleh menolak melalui dasar "AI services opt-out" dalam AWS Organizations. |
| Azure | Tidak dibaca hari ini: **perlu disemak**. |
| Google Document AI | Tidak dibaca hari ini: **perlu disemak**. |

### 4.4 Mod tempatan juga pemprosesan data peribadi

Walaupun data tidak keluar, membaca resit tetap pemprosesan data peribadi oleh organisasi. Dasar PDPA sedia
ada organisasi terpakai. Reka bentuk ini mengurangkan risiko dengan: teks mentah **tidak disimpan** secara
lalai, fail sementara dibuang dalam 24 jam jika tidak dilampirkan, metadata foto dibuang, dan akses dihadkan
(8.7). Teks notis kepada staf ialah keputusan pemilik (10).

### 4.5 Jika awan dipilih kemudian

- Hantar **imej sahaja**: tiada nama staf, nombor pekerja atau id permohonan dalam metadata panggilan.
- Kelayakan pembekal disimpan **disulitkan dan tulis-sahaja** (corak `push_providers` dalam migrasi 019 dan
  peraturan "kredensial write-only" dalam `.kiro/steering/api-security.md`).
- Pilih rantau terdekat yang disahkan; hidupkan penolakan penggunaan data jika pembekal menawarkannya.
- Had bulanan wajib (5.8), supaya kos tidak lari.
- Mod demo menyekat semua sambungan keluar (`installOutboundGuard` dalam `apps/server/src/main.ts`), jadi enjin
  awan tidak akan berfungsi pada salinan demo. Itu betul dan dikekalkan.

---

## 5. Reka bentuk

### 5.1 Gambaran

| Komponen | Tugas |
|---|---|
| Laluan muat naik imbasan | Menyemak fail (jenis, saiz, dimensi, PDF), mengira SHA-256, membuang metadata, menyimpan fail sementara, mencipta baris `receipt_scans` berstatus `queued`, menyemak pendua tepat, menjawab `202` serta-merta |
| Pekerja latar imbasan | Mengambil satu kerja pada satu masa, menghantar fail kepada enjin, menghurai teks kepada medan dan keyakinan, menulis hasil. Dimulakan bersama pekerja sedia ada apabila `RUN_WORKERS` benar (`apps/server/src/main.ts`); jika tidak, skrip sekali-jalan dari cron, sama seperti simpanan dan sandaran |
| Penyesuai enjin | Satu antara muka: "fail masuk, teks + kotak + keyakinan perkataan keluar" (enjin tempatan) atau "medan + keyakinan keluar" (enjin resit awan). Enjin ditukar melalui tetapan, bukan kod |
| Sidecar enjin tempatan | Perkhidmatan kecil berasingan pada `127.0.0.1` (unit systemd sendiri), pengguna sistem sendiri, tanpa rangkaian keluar, had memori dan masa. Ia yang menyahmampat imej, jadi kerosakan atau eksploit penyahkod tidak menyentuh proses pelayan yang memegang kata laluan pangkalan data |
| Penghurai resit | Mencari peniaga, tarikh, jumlah, cukai dan nombor resit dalam teks, dengan peraturan Malaysia (format tarikh hari dahulu, `RM`, koma ribuan, `Rounding Adj`, kata kunci BM/BI) |
| Laluan "lampir daripada imbasan" | Selepas rekod dicipta, memindahkan fail imbasan menjadi resit baris atau perbelanjaan, menggunakan peraturan `attachments.ts` yang sama |
| Borang web | Butang "Isi daripada resit", lencana keyakinan, tanda pengesahan, amaran pendua |
| Paparan pelulus | Nilai yang dibaca, beza dengan nilai dihantar, amaran pendua. Maklumat sahaja |

### 5.2 Kerja tak segerak dan status

Membaca resit mengambil masa beberapa saat (enjin tempatan pada CPU, atau panggilan rangkaian ke awan). Laluan
HTTP tidak menunggu; ia mencipta kerja dan menjawab `202`. Pelanggan bertanya status dengan "tunggu panjang"
(`?tunggu=5`: pelayan menunggu sehingga 5 saat sebelum menjawab), jadi biasanya satu atau dua pertanyaan sudah
cukup.

| Status | BM | EN | Seterusnya |
|---|---|---|---|
| `queued` | Menunggu giliran | Waiting in queue | `processing`, `discarded` |
| `processing` | Sedang membaca resit | Reading the receipt | `done`, `failed`, `queued` (cuba semula) |
| `done` | Siap dibaca, sila semak | Read, please check | `attached`, `discarded` |
| `failed` | Resit tidak dapat dibaca | The receipt could not be read | `attached` (fail tetap boleh dilampirkan), `queued` (baca semula sekali), `discarded` |
| `attached` | Dilampirkan | Attached | akhir |
| `discarded` | Dibuang | Discarded | akhir |

Peraturan kerja:

- Pekerja mengambil kerja dengan kemas kini bersyarat (`status = 'queued'` kepada `processing`, dengan
  `lockedAt`), supaya dua pekerja tidak mengambil kerja yang sama.
- Had masa: 60 saat bagi enjin tempatan, 30 saat bagi panggilan awan (cadangan, boleh ditala).
- `processing` yang `lockedAt` lebih 5 minit (pelayan dimulakan semula di tengah jalan) dikembalikan ke `queued`.
- Maksimum 3 cubaan bagi ralat sementara (enjin tidak menjawab, had masa). Ralat kekal (fail tidak boleh
  dibaca, tiada teks, PDF berkunci) gagal serta-merta tanpa cuba semula.
- Keserentakan lalai: 1 kerja serentak bagi enjin tempatan, supaya CPU kekal untuk aplikasi utama pada hujung
  bulan. Bagi Textract, kuota AnalyzeExpense di "Other Regions" (termasuk Singapura) ialah 1 transaksi sesaat
  (halaman endpoint AWS), jadi penyesuai mesti menghormatinya.
- Pemohon boleh menekan "Baca semula" sekali bagi kerja `failed` yang ralatnya sementara.
- Jika enjin gagal 3 kali berturut-turut kerana tidak menjawab, satu amaran dihantar ke loceng amaran pentadbir
  ("Enjin imbasan resit tidak menjawab" / "The receipt scanning engine is not responding").

### 5.3 Keyakinan setiap medan

Setiap medan membawa keyakinan 0 hingga 100.

- Enjin tempatan: keyakinan perkataan daripada enjin, dikali dengan keyakinan penghurai. Contoh: jumlah yang
  bersebelahan kata `JUMLAH` atau `TOTAL` dan sama dengan jumlah kecil + cukai + pelarasan bundar mendapat
  keyakinan lebih tinggi; tarikh yang boleh dibaca dua cara (`03/04/2027`) mendapat keyakinan sederhana dan
  amaran.
- Enjin resit awan: keyakinan pembekal (Textract memulangkan `Confidence` bagi setiap medan), disemak semula
  oleh peraturan yang sama (contoh: tarikh masa hadapan diturunkan).

| Aras | Ambang lalai (tetapan) | Dalam borang |
|---|---|---|
| Tinggi | 85 ke atas | Diisi, dengan tanda "Diisi daripada resit, sila semak" |
| Sederhana | 50 hingga 84 | Diisi, diserlah kuning, dengan tanda "Sila semak" |
| Rendah | bawah 50 | **Tidak diisi.** Ditunjuk sebagai cadangan "Guna RM 45.60?" yang perlu ditekan |

Ambang ini cadangan awal; ia ditala selepas ujian sampel Fasa 0.

### 5.4 Isian awal borang tuntutan dan perbelanjaan

Aliran web (sama bagi Saya dan pejabat belakang):

1. Pemohon memilih fail dalam `DraftReceipt` seperti hari ini.
2. Jika modul HIDUP, butang **"Isi daripada resit"** muncul di sebelah fail. Imbasan bermula hanya apabila butang
   ditekan (tindakan yang jelas, bukan automatik).
3. Status dipaparkan; pemohon boleh terus menaip pada bila-bila masa. Nilai yang sudah ditaip **tidak ditimpa**
   oleh OCR; OCR hanya mengisi medan kosong dan menawarkan cadangan bagi yang lain.
4. Selepas `done`: medan diisi ikut 5.3; setiap medan yang diisi ada butang "Kembalikan nilai asal".
5. Amaran pendua (jika ada) dipaparkan sebagai jalur kuning di atas baris itu.
6. Tanda pengesahan muncul dan wajib jika mana-mana nilai datang daripada imbasan.
7. Hantar: rekod dicipta melalui laluan sedia ada (tiada perubahan kontrak). Bagi setiap baris yang fail
   datangnya daripada imbasan, borang memanggil **lampir daripada imbasan** (`scanId`), bukan muat naik semula.
   Fail dihantar sekali sahaja, penting untuk data telefon.
8. Baris tanpa imbasan dimuat naik seperti hari ini.

Pemetaan medan:

| Medan imbasan | Baris tuntutan, kategori rata | Baris tuntutan, kategori berkadar (contoh perbatuan) | Perbelanjaan |
|---|---|---|---|
| Tarikh | `incurredOn` baris | `incurredOn` baris | `incurredOn` |
| Peniaga | `description` baris (dipotong 255 aksara) | `description` baris | `payee` (dipotong 190 aksara) |
| Jumlah | `amount` baris | **tidak digunakan**: amaun = kuantiti × kadar, ditunjuk sebagai maklumat sahaja dengan nota | `amount` |
| SST / cukai | disimpan pada imbasan, ditunjuk kepada pelulus | sama | sama |
| No. resit | disimpan pada imbasan, untuk pendua dan pelulus | sama | sama |

Semakan pelayan sedia ada (`checkClaimLine`, `checkClaimTotal`, `checkClaim`) tetap menolak tarikh masa hadapan,
tarikh terlalu lama dan amaun melebihi had, tidak kira nilai datang dari mana.

### 5.5 Paparan pelulus

Pada butiran tuntutan dan perbelanjaan (respons sedia ada ditambah medan pilihan, tiada medan dibuang):

- "Dibaca daripada resit: RM 45.60, 3/1/2027, KEDAI ABC (keyakinan 92)".
- Jika amaun dihantar berbeza daripada jumlah yang dibaca: nota kuning "Jumlah dihantar RM 456.00 berbeza
  daripada jumlah yang dibaca pada resit (RM 45.60)". **Maklumat sahaja; ia tidak menghalang kelulusan**, kerana
  OCR boleh salah, dan kelulusan separa sudah wujud untuk kes sebenar.
- Amaran pendua dengan nombor permohonan yang sepadan.

### 5.6 Pengesanan resit pendua

| Jenis | Bagaimana | Skop |
|---|---|---|
| **Tepat** | SHA-256 bait fail yang dimuat naik (sebelum metadata dibuang dan selepas, kedua-duanya disimpan supaya fail yang sama dari web dan dari telefon tetap sepadan) | Semua resit pada permohonan yang belum `cancelled` atau `rejected`, semua staf |
| **Kemungkinan** | Peniaga yang dinormalkan + tarikh + jumlah sama; atau nombor resit + peniaga sama | Imbasan lain, dan nilai yang ditaip pada perbelanjaan (`payee`, `incurredOn`, `amount`) dan baris tuntutan (`incurredOn`, `amount`), dalam 12 bulan (tetapan) |

- SHA-256 resit **direkod pada setiap muat naik mulai binaan ini**, walaupun modul MATI (tiada mesej, tiada
  perubahan tingkah laku), supaya apabila modul dihidupkan, resit lama juga boleh dibandingkan. Skrip pengisian
  balik sekali-jalan untuk resit sedia ada adalah pilihan. Ini keputusan reka bentuk yang boleh ditolak pemilik.
- Mod lalai: **amaran**. Mod "sekat" (tetapan, MATI) menolak lampiran pendua tepat sahaja, tidak pernah yang
  "kemungkinan".
- Kepada pemohon: jika pendua ialah permohonannya sendiri, nombor permohonan ditunjuk. Jika milik staf lain,
  hanya "permohonan staf lain", tanpa nama atau nombor.
- Kepada pelulus (pemegang `view`): nombor permohonan yang sepadan.
- Setiap pendua yang ditemui ditulis ke log aktiviti aras `warn`.

### 5.7 Apabila gagal

| Keadaan | Apa yang pengguna lihat | Apa yang berlaku |
|---|---|---|
| Modul MATI | Tiada butang. Borang seperti hari ini | Tiada |
| Fail ditolak semasa muat naik (jenis, saiz, dimensi) | Mesej segera dengan sebab (6.6) | Tiada kerja dicipta |
| Enjin tidak menjawab / had masa | "Resit tidak dapat dibaca sekarang. Isi butiran sendiri; fail tetap boleh dilampirkan." | Cuba semula sehingga 3 kali; kemudian `failed`; amaran kepada pentadbir jika berulang |
| Tiada teks / bukan resit / PDF berkunci | Mesej khusus dan cadangan (ambil gambar semula dengan cahaya lebih baik) | `failed`, tanpa cuba semula |
| Sebahagian medan sahaja dibaca | Medan yang dibaca diisi ikut keyakinan; yang lain kosong | `done` |
| Had harian / bulanan dicapai | "Had imbasan dicapai. Isi butiran sendiri." | Tiada kerja dicipta |
| Pemohon menutup borang | Tiada | Fail sementara dibuang selepas 24 jam; baris imbasan ditanda `discarded` |
| Permohonan sudah diputuskan sebelum lampiran | Mesej yang sama seperti hari ini ("sudah ... tidak boleh ditukar selepas keputusan") | Lampiran ditolak |

Dalam setiap kes, **pemohon boleh menyelesaikan permohonan secara manual**. OCR tidak pernah menjadi syarat.

### 5.8 Tetapan modul (lalai MATI)

Disimpan dalam `hr_module_settings` (model `HrModuleSetting`), modul **`receiptOcr`**, satu baris setiap kunci,
nilai teks, `'1'` / `'0'` bagi boolean, seperti modul `mobile` (`apps/server/src/mobile/settings.ts`). Tiada
baris = lalai, dan setiap lalai ialah yang selamat. Nombor dihadkan semasa baca dan tulis.

| Kunci | Lalai | Julat | BM | EN |
|---|---|---|---|---|
| `enabled` | `0` | | Hidupkan imbasan resit automatik | Turn on automatic receipt scanning |
| `channelWeb` | `1` | | Benarkan dari web | Allow from the web |
| `channelOffice` | `1` | | Benarkan kerani HR mengimbas bagi pihak staf | Allow HR clerks to scan on behalf of staff |
| `channelApp` | `0` | | Benarkan dari aplikasi telefon (aplikasi telefon juga mesti hidup) | Allow from the phone app (the phone app must also be on) |
| `engine` | `local` | `local` atau id pembekal awan | Enjin bacaan | Reading engine |
| `prefillMin` | `85` | 50–100 | Keyakinan minimum untuk diisi terus | Minimum confidence to fill in directly |
| `suggestMin` | `50` | 0–`prefillMin` | Keyakinan minimum untuk dicadangkan | Minimum confidence to offer as a suggestion |
| `duplicateMode` | `warn` | `warn`, `block` | Resit pendua tepat: amaran atau sekat | Exact duplicate receipt: warn or block |
| `duplicateMonths` | `12` | 1–36 | Tempoh semakan pendua (bulan) | Duplicate check period (months) |
| `perAccountPerDay` | `50` | 5–500 | Had imbasan setiap akaun sehari | Scans per account per day |
| `monthlyCap` | `0` | 0–100000 | Had imbasan awan sebulan (0 = awan tidak dibenarkan) | Monthly cloud scan cap (0 = cloud not allowed) |
| `stagingHours` | `24` | 1–168 | Fail imbasan yang tidak dilampirkan dibuang selepas (jam) | Unattached scan files are deleted after (hours) |
| `maxPdfPages` | `2` | 1–5 | Halaman PDF maksimum untuk dibaca | Maximum PDF pages to read |
| `keepRawText` | `0` | | Simpan teks mentah untuk pembaikan | Keep raw text for troubleshooting |
| `rawTextDays` | `7` | 1–30 | Teks mentah dibuang selepas (hari) | Raw text is deleted after (days) |

Skrin: tab borang **"Imbas Resit"** dalam tetapan Tuntutan, mengikut corak tab borang
(`PanelSection` → `SettingsStack` → `SettingsGroup` → `PanelActions`, `.kiro/steering/settings-tab-pattern.md`).
Melihat dan mengubah memerlukan `hr.claims` › `configure`. Menghidupkan enjin awan dan memasukkan kelayakan
pembekal direkod sebagai amaran dalam log.

### 5.9 Log audit

| Peristiwa | Di mana | Isi |
|---|---|---|
| `ocr.scan.created` | `activity_log` (sumber `web` / `app`) | id imbasan, jenis fail, saiz KB, saluran |
| `ocr.scan.done` | `activity_log` | id, enjin, tempoh ms, aras setiap medan (tanpa teks peniaga) |
| `ocr.scan.failed` | `activity_log`, aras `warn` | id, kod kegagalan |
| `ocr.scan.attached` | `activity_log` | id imbasan → nombor permohonan dan baris |
| `ocr.scan.discarded`, `ocr.scan.purged` | `activity_log` (sumber `system` bagi pembersihan) | id, sebab |
| `ocr.duplicate.found` | `activity_log`, aras `warn` | id imbasan, jenis pendua, nombor permohonan sepadan |
| `ocr.settings.updated`, `ocr.provider.updated` | `activity_log` kategori `settings` + `audit_log` (sebelum / selepas) | kunci yang berubah; kelayakan tidak pernah dilog |
| Nilai dicadangkan dan nilai dihantar | baris `receipt_scans` (`confirmedValues`, `confirmedAt`, `confirmedBy`) | bukti "OCR mencadangkan X, pemohon menghantar Y", disimpan selagi permohonan wujud |

Keputusan kelulusan kekal ditulis ke `audit_log` seperti hari ini; OCR tidak mengubahnya.

---

## 6. Kontrak API (web dan telefon)

### 6.1 Ringkasan laluan

| Kaedah dan laluan | Untuk | Kebenaran |
|---|---|---|
| `POST /api/saya/resit/imbas` | Staf sendiri (web dan telefon) | sesi atau Bearer; modul + saluran hidup |
| `GET /api/saya/resit/imbas/:id?tunggu=0..10` | Status dan hasil | imbasan sendiri sahaja; orang lain = 404 |
| `DELETE /api/saya/resit/imbas/:id` | Buang imbasan yang belum dilampirkan | imbasan sendiri sahaja |
| `POST /api/saya/resit/imbas/:id/semula` | Baca semula sekali (gagal sementara) | imbasan sendiri sahaja |
| `POST /api/saya/tuntutan/baris/:id/resit/dari-imbasan` | Lampir imbasan pada baris tuntutan sendiri | baris sendiri, permohonan `pending` |
| `POST /api/saya/perbelanjaan/:id/resit/dari-imbasan` | Lampir imbasan pada perbelanjaan sendiri | permohonan sendiri, `pending` |
| `POST /api/receipt-scans` | Kerani HR bagi pihak staf (medan `staffId`) | `hr.claims` › `create` atau `hr.expenses` › `create`; `channelOffice` hidup |
| `GET /api/receipt-scans/:id?tunggu=0..10` | Status dan hasil | pembuat imbasan; atau `view` pada permohonan yang dilampirkan |
| `DELETE /api/receipt-scans/:id` | Buang | pembuat imbasan |
| `POST /api/claim-items/:id/receipt/from-scan` | Lampir pada baris tuntutan | `hr.claims` › `create` (sama dengan muat naik hari ini) |
| `POST /api/expense-requests/:id/receipt/from-scan` | Lampir pada perbelanjaan | `hr.expenses` › `create` |
| `GET /api/receipt-scans/stats?from&to` | Statistik untuk tab tetapan | `hr.claims` › `configure` |

Laluan muat naik didaftarkan dalam skop multipart sedia ada (`app.ts`: 4 MB, 1 fail, 4 medan), sama seperti
resit hari ini. Laluan layan diri di bawah `/api/saya/` supaya token aplikasi diterima. Respons membaca/hidang
fail resit kekal di laluan resit sedia ada selepas lampiran; fail sementara tidak dihidang semula kepada
sesiapa kecuali pembuatnya (pratonton dalam borang).

Tambahan kecil pada respons sedia ada (tiada medan dibuang):

- `GET /api/app/config`: `features.receiptOcr` (boolean) dan `limits.receiptMaxBytes`, `limits.receiptMaxPixels`.
- `GET /api/saya/permohonan/pilihan`: `ocr: { "enabled": false, "prefillMin": 85, "suggestMin": 50 }`.
- Butiran tuntutan dan perbelanjaan: `items[].scan` / `scan` (5.5).

### 6.2 Muat naik imbasan

Permintaan (web: kuki sesi; telefon: `Authorization: Bearer hkm_...`), `multipart/form-data`:

| Bahagian | Wajib | Isi |
|---|---|---|
| `file` | ya | bait resit |
| `untuk` | tidak | `claim` atau `expense`, untuk pemetaan `prefill` |
| `staffId` | hanya `/api/receipt-scans` | staf yang resitnya |

Jawapan `202`:

```json
{
  "id": 4812,
  "status": "queued",
  "pollAfterMs": 1500,
  "expiresAt": "2027-01-06T02:15:00.000Z",
  "duplicates": [
    {
      "kind": "exact",
      "own": true,
      "requestNo": "TT-202701-004",
      "code": "duplicate_exact",
      "messageKey": "ocr.duplicate.exactOwn",
      "messageParams": { "requestNo": "TT-202701-004" },
      "message": "Fail yang sama sudah dilampirkan pada TT-202701-004."
    }
  ]
}
```

(Nombor permohonan ikut `REQUEST_PREFIX` dalam `apps/server/src/hr/request-number.ts`: `TT` tuntutan,
`PB` perbelanjaan.)

### 6.3 Status dan hasil

`GET /api/saya/resit/imbas/4812?tunggu=5`, jawapan `200` apabila siap:

```json
{
  "id": 4812,
  "status": "done",
  "engine": "tesseract",
  "fields": {
    "merchant":  { "value": "KEDAI MAKAN CONTOH SDN BHD", "confidence": 88, "level": "high" },
    "date":      { "value": "2027-01-03", "confidence": 95, "level": "high" },
    "total":     { "value": 45.60, "currency": "MYR", "confidence": 93, "level": "high" },
    "tax":       { "value": 2.40, "label": "SST", "confidence": 71, "level": "medium" },
    "receiptNo": { "value": "INV-000123", "confidence": 44, "level": "low" }
  },
  "prefill": {
    "claimItem": { "incurredOn": "2027-01-03", "description": "KEDAI MAKAN CONTOH SDN BHD", "amount": 45.60 },
    "expense":   { "incurredOn": "2027-01-03", "payee": "KEDAI MAKAN CONTOH SDN BHD", "amount": 45.60 }
  },
  "suggestions": [],
  "warnings": [
    { "code": "date_ambiguous", "messageKey": "ocr.warning.dateAmbiguous", "messageParams": {},
      "message": "Tarikh boleh dibaca dua cara. Semak hari dan bulan." }
  ],
  "duplicates": [],
  "failure": null,
  "canAttach": true,
  "createdAt": "2027-01-05T02:15:00.000Z",
  "finishedAt": "2027-01-05T02:15:04.120Z"
}
```

Angka contoh sahaja. `prefill` hanya mengandungi medan pada aras `high` dan `medium`; medan `low` di atas
`suggestMin` masuk `suggestions`. Teks mentah **tidak pernah** dipulangkan.

Masih berjalan selepas tempoh tunggu: `200` dengan `"status": "processing"`, `"fields": null`, `"pollAfterMs": 2000`.

Gagal:

```json
{
  "id": 4813,
  "status": "failed",
  "fields": null,
  "prefill": null,
  "failure": {
    "code": "no_text",
    "retryable": false,
    "messageKey": "ocr.failure.noText",
    "messageParams": {},
    "message": "Tiada teks dapat dibaca pada gambar ini. Ambil gambar semula dengan cahaya yang lebih baik, atau isi butiran sendiri."
  },
  "canAttach": true
}
```

### 6.4 Lampir daripada imbasan

`POST /api/saya/tuntutan/baris/9876/resit/dari-imbasan`

```json
{ "scanId": 4812, "confirmed": true }
```

Jawapan `200`:

```json
{ "ok": true, "contentType": "image/jpeg", "scanId": 4812, "differs": false }
```

- `confirmed` mesti `true` (tanda pengesahan dalam borang); jika tidak, `400 ocr_confirm_required`.
- Pelayan merekod nilai baris semasa (tarikh, keterangan, amaun) sebagai `confirmedValues`, dan `differs`
  jika amaun berbeza daripada jumlah yang dibaca.
- Fail dipindahkan ke `STORAGE_DIR/receipts` dengan nama standard dan `receiptPath` ditetapkan melalui peraturan
  `attachments.ts` yang sama (hanya `pending`, fail lama dibuang selepas penunjuk berubah, log aktiviti). Laluan
  membuka dan membuang resit sedia ada terus berfungsi tanpa perubahan.

### 6.5 Had saiz, jenis dan kadar

| Had | Nilai | Sebab |
|---|---|---|
| Jenis | PDF, PNG, JPEG, WEBP, dikenal daripada bait pertama (`SIGNATURES` sedia ada) | Sama dengan resit hari ini. SVG, HEIC, TIFF, GIF ditolak; aplikasi telefon menukar foto kepada JPEG dahulu |
| Saiz | 4 MB (`MAX_ATTACHMENT_BYTES`) | Sama dengan resit hari ini dan had skop multipart |
| Dimensi imej | sisi 300 hingga 10,000 piksel, jumlah maksimum 40 megapiksel (cadangan) | Dibaca daripada pengepala sebelum nyahmampat. Had 10,000 piksel sepadan dengan had yang dinyatakan Textract dan Azure |
| PDF | `maxPdfPages` (lalai 2) halaman dibaca; PDF berkata laluan ditolak untuk OCR (masih boleh dilampirkan secara manual) | Resit biasanya satu halaman |
| Panduan telefon | JPEG, sisi panjang sekitar 2,000 piksel, kualiti sekitar 80 | Jimat data. ML Kit menyatakan setiap aksara idealnya sekurang-kurangnya 16×16 piksel |
| `POST .../imbas` | 60 seminit setiap alamat; 10 seminit dan `perAccountPerDay` sehari setiap akaun | Dikira selepas pengesahan supaya kuncinya akaun sebenar (corak `assertPunchPace` dalam `mobile/punch.ts`) |
| `GET .../imbas/:id` | 120 seminit setiap alamat; `tunggu` maksimum 10 saat | Tunggu panjang mengurangkan tinjauan |
| Laluan lain | had global 300 seminit setiap alamat | Sedia ada |
| Awan | `monthlyCap` imbasan sebulan | Kawalan kos |

Telefon di Wi-Fi hospital mungkin berkongsi satu alamat (`API-APLIKASI-TELEFON.md` bahagian 6, dan roadmap
Agent 5 nota 8), sebab itu had setiap akaun lebih ketat daripada had setiap alamat. Aplikasi hanya meninjau
semasa skrin imbasan terbuka, dan berhenti selepas 20 tinjauan.

### 6.6 Kod ralat dengan `messageKey`

Setiap penolakan: `{ "error": "<ayat BM>", "code": "<kod tetap>", "messageKey": "<kunci label>", "messageParams": {...} }`,
melalui `HttpError` sedia ada. Web menterjemah `messageKey`; aplikasi yang belum membawa kamus label memaparkan
`error` dan bercabang pada `code`.

| HTTP | `code` | `messageKey` | BM | EN |
|---|---|---|---|---|
| 403 | `ocr_disabled` | `ocr.error.disabled` | Imbasan resit automatik tidak dihidupkan oleh organisasi. | Automatic receipt scanning has not been turned on by your organisation. |
| 403 | `ocr_channel_disabled` | `ocr.error.channelDisabled` | Imbasan resit tidak dibenarkan dari {channel}. | Receipt scanning is not allowed from {channel}. |
| 400 | `validation` | (sedia ada) | (sedia ada) | (sedia ada) |
| 400 | `ocr_empty` | `ocr.error.empty` | Fail kosong. | The file is empty. |
| 400 | `ocr_confirm_required` | `ocr.error.confirmRequired` | Tandakan pengesahan bahawa butiran sudah disemak sebelum menghantar. | Tick the confirmation that you have checked the details before submitting. |
| 404 | `ocr_scan_not_found` | `ocr.error.notFound` | Imbasan tidak dijumpai. | Scan not found. |
| 409 | `ocr_scan_used` | `ocr.error.used` | Imbasan ini sudah dilampirkan. | This scan has already been attached. |
| 409 | `ocr_request_decided` | `ocr.error.decided` | {subject} ini sudah {status}. Resit tidak boleh ditukar selepas keputusan. | This {subject} is already {status}. The receipt cannot be changed after the decision. |
| 409 | `ocr_duplicate_blocked` | `ocr.error.duplicateBlocked` | Resit ini sudah digunakan pada permohonan lain. Hubungi HR jika ini satu kesilapan. | This receipt has already been used on another request. Contact HR if this is a mistake. |
| 410 | `ocr_scan_expired` | `ocr.error.expired` | Imbasan ini sudah tamat tempoh. Pilih fail sekali lagi. | This scan has expired. Choose the file again. |
| 413 | `ocr_too_large` | `ocr.error.tooLarge` | Fail melebihi {max} MB. | The file is larger than {max} MB. |
| 415 | `ocr_type` | `ocr.error.type` | Hanya PDF, PNG, JPEG atau WEBP diterima. | Only PDF, PNG, JPEG or WEBP files are accepted. |
| 422 | `ocr_pixels_too_many` | `ocr.error.pixelsTooMany` | Gambar terlalu besar untuk dibaca ({width} × {height} piksel). Kecilkan atau ambil semula. | The image is too large to read ({width} × {height} pixels). Make it smaller or take it again. |
| 422 | `ocr_pixels_too_few` | `ocr.error.pixelsTooFew` | Gambar terlalu kecil untuk dibaca. Ambil gambar lebih dekat. | The image is too small to read. Take the photo closer. |
| 422 | `ocr_pdf_locked` | `ocr.error.pdfLocked` | PDF ini dikunci dengan kata laluan, jadi ia tidak boleh dibaca. Anda masih boleh melampirkannya. | This PDF is password-locked, so it cannot be read. You can still attach it. |
| 422 | `ocr_unreadable` | `ocr.error.unreadable` | Fail ini rosak atau tidak boleh dibuka. | This file is damaged or cannot be opened. |
| 429 | `ocr_rate_limited` | `ocr.error.rateLimited` | Terlalu banyak imbasan. Cuba lagi dalam {seconds} saat. | Too many scans. Try again in {seconds} seconds. |
| 429 | `ocr_daily_limit` | `ocr.error.dailyLimit` | Had imbasan hari ini telah dicapai. Isi butiran sendiri. | Today's scan limit has been reached. Fill in the details yourself. |
| 429 | `ocr_quota_reached` | `ocr.error.quota` | Had imbasan bulan ini telah dicapai. Isi butiran sendiri. | This month's scan limit has been reached. Fill in the details yourself. |
| 503 | `maintenance` | (sedia ada) | (sedia ada) | (sedia ada) |

Kod kegagalan kerja (dalam `failure`, bukan ralat HTTP):

| `code` | `messageKey` | Cuba semula | BM | EN |
|---|---|---|---|---|
| `engine_unavailable` | `ocr.failure.engineUnavailable` | ya | Resit tidak dapat dibaca sekarang. Isi butiran sendiri; fail tetap boleh dilampirkan. | The receipt cannot be read right now. Fill in the details yourself; the file can still be attached. |
| `timeout` | `ocr.failure.timeout` | ya | Bacaan resit mengambil masa terlalu lama. Cuba sekali lagi atau isi sendiri. | Reading the receipt took too long. Try once more or fill it in yourself. |
| `no_text` | `ocr.failure.noText` | tidak | Tiada teks dapat dibaca pada gambar ini. Ambil gambar semula dengan cahaya yang lebih baik, atau isi butiran sendiri. | No text could be read in this image. Take the photo again in better light, or fill in the details yourself. |
| `not_receipt` | `ocr.failure.notReceipt` | tidak | Fail ini tidak kelihatan seperti resit. Semak fail yang dipilih. | This file does not look like a receipt. Check the file you chose. |
| `too_many_pages` | `ocr.failure.tooManyPages` | tidak | Hanya {max} halaman pertama dibaca. | Only the first {max} pages were read. |

`{channel}` dan `{subject}` dihantar sebagai kunci label (contoh `ocr.channel.app`, `claim.subject`), supaya ia
diterjemah juga (`messageFromKey` dalam `message-labels.ts` menterjemah nilai slot yang ialah kunci label).

---

## 7. Cadangan model data

**Tambah sahaja.** Tiada jadual dibuang, tiada jenis lajur diubah, tiada baris sedia ada ditulis semula. Fail
migrasi: **`<NNN>-imbas-resit.sql`**, dengan `<NNN>` nombor bebas seterusnya semasa dibina (021, 022 dan 023
sudah diambil oleh kerja Gelombang 2 lain, jadi sekurang-kurangnya 024). `CREATE TABLE IF NOT EXISTS` dan
semakan lajur sebelum `ADD COLUMN`, supaya dijalankan semula dengan selamat, seperti 019. Raptai pada salinan
pangkalan data sebelum pemasangan, seperti raptai 005 hingga 019.

### 7.1 Jadual baharu `receipt_scans`

| Lajur | Jenis | Null | Maksud |
|---|---|---|---|
| `id` | INT AUTO_INCREMENT | tidak | kunci utama |
| `staffId` | INT | tidak | staf yang resitnya (dari sesi, atau `staffId` kerani) |
| `accountId` | INT | ya | akaun yang memuat naik |
| `channel` | VARCHAR(8) | tidak | `web`, `office`, `app` |
| `status` | VARCHAR(16) | tidak | 5.2; lalai `queued` |
| `engine`, `engineVersion` | VARCHAR(24), VARCHAR(48) | ya | enjin yang membaca |
| `storedName` | VARCHAR(64) | ya | fail sementara di `STORAGE_DIR/receipt-scans`; null selepas dilampirkan atau dibuang |
| `mime` | VARCHAR(40) | tidak | daripada bait pertama |
| `sizeBytes` | INT | tidak | |
| `sha256Original`, `sha256Stored` | CHAR(64) | tidak | sebelum dan selepas metadata dibuang (5.6) |
| `widthPx`, `heightPx`, `pageCount` | INT | ya | |
| `attempts` | INT | tidak | lalai 0 |
| `lockedAt`, `startedAt`, `finishedAt` | DATETIME(3) | ya | |
| `failureCode` | VARCHAR(32) | ya | 6.6 |
| `merchantName` | VARCHAR(190) | ya | |
| `receiptDate` | DATE | ya | |
| `totalAmount`, `taxAmount` | DECIMAL(10,2) | ya | sama ketepatan dengan amaun tuntutan |
| `taxLabel` | VARCHAR(32) | ya | label yang tercetak, contoh `SST` |
| `currency` | CHAR(3) | ya | |
| `receiptNo` | VARCHAR(64) | ya | |
| `merchantConf`, `dateConf`, `totalConf`, `taxConf`, `receiptNoConf` | TINYINT UNSIGNED | ya | 0–100 |
| `fingerprint` | CHAR(64) | ya | cincangan peniaga dinormal + tarikh + jumlah, untuk pendua kemungkinan |
| `rawText` | MEDIUMTEXT | ya | hanya jika `keepRawText` hidup; dibuang selepas `rawTextDays` |
| `targetType`, `targetId` | VARCHAR(16), INT | ya | `claimItem` atau `expense`, selepas lampiran |
| `attachedAt`, `confirmedAt` | DATETIME(3) | ya | |
| `confirmedBy` | INT | ya | akaun yang menanda pengesahan |
| `confirmedValues` | JSON | ya | nilai yang dihantar pada masa lampiran |
| `discardedAt` | DATETIME(3) | ya | |
| `createdAt`, `updatedAt` | DATETIME(3) | tidak | |

Indeks: `(status, createdAt)`, `(staffId, createdAt)`, `(sha256Original)`, `(sha256Stored)`, `(fingerprint)`,
`(receiptNo)`, `(targetType, targetId)`. Kunci asing `staffId` → `staff` (`ON DELETE CASCADE`, sama seperti
permohonan).

### 7.2 Lajur baharu pada jadual sedia ada (semua boleh null)

| Jadual | Lajur | Jenis | Maksud |
|---|---|---|---|
| `claim_items` | `receiptSha256` | CHAR(64) NULL, berindeks | cincangan resit yang dilampirkan, direkod pada setiap muat naik |
| `claim_items` | `receiptScanId` | INT NULL | imbasan yang menjadi resit baris ini; kunci asing `ON DELETE SET NULL` |
| `expense_requests` | `receiptSha256` | CHAR(64) NULL, berindeks | sama |
| `expense_requests` | `receiptScanId` | INT NULL | sama |

### 7.3 Jadual baharu `ocr_providers` (hanya jika awan dipilih)

Bentuk sama dengan `push_providers` dalam migrasi 019: `provider` (kunci utama), `enabled` (lalai 0),
`region`, `configEncrypted` (disulitkan dengan kunci sedia ada dalam `crypto.ts`), `updatedAt`, `updatedBy`.
Setiap pembekal bermula MATI tanpa kelayakan. Jika pemilik memilih tempatan sahaja, jadual ini boleh
ditinggalkan daripada migrasi.

### 7.4 Tetapan

Tiada jadual baharu: baris dalam `hr_module_settings` modul `receiptOcr` (5.8). Lebar lajur sedia ada
mencukupi (`module` 24, `key` 48, `value` 500 aksara).

### 7.5 Prisma

Model `ReceiptScan` (dan `OcrProvider` jika awan), dan medan pilihan pada `ClaimItem` dan `ExpenseRequest`
ditambah dalam `apps/server/prisma/schema.prisma`, digabung oleh penyelaras seperti fail kongsi Gelombang 1.

---

## 8. Keselamatan

### 8.1 Jenis fail

- Dikenal daripada bait pertama, bukan nama atau `content-type` pelanggan, menggunakan `SIGNATURES` sedia ada
  dalam `attachments.ts`. SVG ditolak (dokumen XML yang boleh membawa skrip, dihidang dari origin yang sama).
- Fail poliglot (contohnya PDF yang juga ZIP): enjin hanya menerima imej yang sudah dinyahkod semula oleh
  sidecar ke format dalaman (PNG kelabu), bukan fail asal.
- PDF: dirasterkan pada DPI tetap oleh alat yang tidak menjalankan JavaScript; PDF bertulisan (bukan imbasan)
  dibaca teksnya terus dahulu, tanpa OCR. PDF berkata laluan ditolak untuk OCR.

### 8.2 Saiz

4 MB, disemak dua kali seperti hari ini: had pengangkutan skop multipart dan had laluan yang menjawab dengan
ayat. Fail kosong ditolak.

### 8.3 Bom penyahmampatan imej

Fail kecil boleh mengembang menjadi gigabait piksel apabila dinyahkod (PNG atau JPEG berdimensi besar, PDF
dengan halaman gergasi).

1. **Sebelum nyahmampat**, pelayan membaca dimensi daripada pengepala sahaja (PNG `IHDR`, JPEG `SOFn`, WEBP
   `VP8` / `VP8L` / `VP8X`) dan menolak di luar had 6.5.
2. **Semasa nyahmampat**, sidecar menetapkan had piksel maksimum dalam penyahkodnya, dan unit systemd sidecar
   ada had memori, had CPU dan had masa. Jika had dilanggar, kerja `failed` dengan `unreadable`; pelayan utama
   tidak terjejas.
3. PDF: had halaman (`maxPdfPages`) dan had saiz halaman sebelum dirasterkan.
4. Satu kerja pada satu masa (lalai), jadi banjir muat naik hanya memanjangkan baris gilir.

### 8.4 Metadata

Sebelum disimpan, metadata JPEG dan PNG dibuang dengan `stripJpeg` / `stripPng` sedia ada
(`apps/server/src/hr/complaints.ts`), seperti swafoto: foto telefon membawa GPS, model telefon dan masa.
WEBP memerlukan fungsi kecil baharu untuk membuang ketulan `EXIF` / `XMP`. PDF disimpan seperti asal.

### 8.5 Lokasi storan

- `STORAGE_DIR/receipt-scans/` untuk fail sementara; selepas lampiran, dipindah ke `STORAGE_DIR/receipts/`
  seperti resit biasa. `STORAGE_DIR` mesti di luar klon git (`.kiro/steering/deployment.md`).
- Nama fail rawak, dicipta pelayan, disemak dengan corak tetap sebelum dibuka (seperti `storedPath` dalam
  `mobile/selfie.ts`), jadi tiada nama boleh menunjuk ke tempat lain pada cakera.
- Tidak pernah dihidang sebagai fail statik. Hanya melalui API, `private`, `nosniff`, seperti resit hari ini.
- Sidecar membaca fail melalui permintaan dari pelayan sahaja (bait dihantar, bukan laluan), mendengar pada
  `127.0.0.1` sahaja, dengan rahsia kongsi dalam `.env`.

### 8.6 Tempoh simpan

| Data | Cadangan lalai | Nota |
|---|---|---|
| Fail imbasan yang tidak dilampirkan | dibuang selepas `stagingHours` (24 jam) | oleh pas pembersihan setiap jam |
| Baris imbasan `discarded` / `failed` yang tidak dilampirkan | dibuang selepas 30 hari | menyimpan statistik kegagalan sahaja |
| Teks mentah | tidak disimpan; jika `keepRawText` hidup, dibuang selepas `rawTextDays` | |
| Medan imbasan yang dilampirkan | selagi permohonan wujud | sebahagian bukti permohonan |
| Fail resit itu sendiri | seperti hari ini: tiada tempoh simpan | tempoh simpan rekod kewangan: **perlu disahkan oleh pemilik / penasihat undang-undang** |

Pembersihan berjalan dengan pekerja latar sedia ada, atau dari cron apabila `RUN_WORKERS` palsu, dan setiap
pas direkod dalam log aktiviti (corak `retention/purge.ts`).

### 8.7 Siapa boleh melihat data yang dibaca

| Siapa | Apa |
|---|---|
| Pemohon (Saya) | Imbasan sendiri sahaja: medan, keyakinan, amaran pendua tanpa nama staf lain. Id orang lain menjawab 404 |
| Kerani HR yang mengimbas bagi pihak staf | Imbasan yang dibuatnya, sehingga dilampirkan |
| Pelulus dan pemegang `view` permohonan | Medan imbasan yang dilampirkan, beza dengan nilai dihantar, amaran pendua dengan nombor permohonan |
| Pentadbir tetapan (`hr.claims` › `configure`) | Statistik sahaja (bilangan, kadar gagal, purata keyakinan, masa). Tiada imej, tiada medan |
| Teks mentah | Tiada sesiapa melalui API |
| Pembekal awan | Imej resit sahaja, dan hanya jika enjin awan dipilih |

Token aplikasi hanya diterima pada `/api/saya/*` (sedia ada), jadi laluan pejabat belakang tidak boleh dicapai
dari telefon.

---

## 9. Anggaran kerja (hari bekerja)

| # | Bahagian | Hari |
|---|---|---|
| 0 | Fasa 0: ujian perbandingan Tesseract dan PaddleOCR pada sampel, ukur ketepatan setiap medan, masa dan memori; laporan | 3 |
| 1 | Migrasi tambah sahaja, model Prisma, tetapan modul dan had nombor | 1 |
| 2 | Muat naik imbasan: jenis, saiz, dimensi pengepala, PDF, SHA-256, buang metadata, storan sementara | 2 |
| 3 | Baris gilir kerja, pekerja latar, skrip cron, cuba semula, had masa, pemulihan selepas mula semula | 1.5 |
| 4 | Sidecar enjin tempatan: pemasangan Debian, prapemprosesan imej, unit systemd berkotak pasir | 2 |
| 5 | Penghurai resit Malaysia (peniaga, tarikh, jumlah, SST, no. resit) dan keyakinan | 3 |
| 6 | Pengesanan pendua (tepat dan kemungkinan), mod amaran/sekat | 1 |
| 7 | API: layan diri, pejabat belakang, lampir daripada imbasan, tambahan config aplikasi | 1.5 |
| 8 | Web: butang, isian awal, lencana keyakinan, tanda pengesahan, amaran pendua, pada tiga skrin borang | 3 |
| 9 | Paparan pelulus (beza dan pendua) | 1 |
| 10 | Tab tetapan, label BM dan terjemahan EN (anggaran 70 label) | 1.5 |
| 11 | Log audit dan pas pembersihan | 1 |
| 12 | Ujian automatik: penghurai (sampel dinyahnama), keselamatan (bom, poliglot, laluan fail), skop akses, "OCR tidak menulis permohonan" | 2.5 |
| 13 | Dokumentasi: bahagian baharu `API-APLIKASI-TELEFON.md`, panduan pasang sidecar, raptai migrasi | 1 |
| | **Jumlah Fasa 0 dan 1 (web, enjin tempatan)** | **25** |

Tambahan pilihan:

| Bahagian | Hari |
|---|---|
| Fasa 2: pelayan untuk aplikasi telefon (saluran, config, ujian Bearer) | 1 |
| Aplikasi Flutter: kamera, potong, mampat, muat naik, tinjau, isian awal (projek aplikasi, bukan pelayan) | 3–4 |
| PaddleOCR sebagai enjin pengeluaran dan bukan Tesseract | +2 |
| Penyesuai satu pembekal awan (kelayakan disulitkan, rantau, pemetaan ralat, had bulanan) | 2–3 |
| Fasa 3: OCR di telefon (Android, Huawei tanpa GMS, iOS) sebagai petunjuk | 4–6 |
| Membetulkan ralat resit sedia ada supaya membawa `code` dan `messageKey` | 0.5 |

Andaian:

- Seorang pembangun yang sudah mengenali kod ini; ujian dan semakan bebas seperti Gelombang 1.
- Sampel resit tersedia pada hari pertama Fasa 0.
- Pemilik atau operator boleh memasang pakej dan unit systemd pada pelayan (sidecar).
- Tiada perubahan pada peraturan kelulusan, kadar atau had.
- Anggaran ±30%. Penghurai (bahagian 5) paling tidak pasti; ia bergantung pada kepelbagaian resit sampel.
- Roadmap menanda saiz "S" (1–3 hari). Anggaran sebenar ialah **"B"** (lebih 3 hari). Roadmap patut dikemas kini.

---

## 10. Apa yang pemilik perlu sediakan atau putuskan

| # | Perkara | Pilihan | Cadangan |
|---|---|---|---|
| 1 | **Tempatan atau awan** | tempatan; awan (pembekal mana, rantau mana) | Tempatan dahulu; awan hanya jika Fasa 0 gagal |
| 2 | **Teks notis / persetujuan PDPA** kepada staf | teks daripada organisasi | Teks daripada pemilik / penasihat undang-undang. Untuk mod tempatan, notis ringkas cadangan: "Resit dibaca oleh pelayan organisasi ini sahaja. Tiada apa dihantar atau diluluskan secara automatik." / "The receipt is read by this organisation's server only. Nothing is submitted or approved automatically." Untuk awan: teks mesti daripada pemilik |
| 3 | **50 hingga 100 resit sampel, dinyahnamakan** | | Campuran: resit terma (stesen minyak, tol, parkir, restoran, kedai), bil hotel, resit farmasi, invois PDF, foto condong dan pudar, BM dan BI. Hitamkan nama, nombor kad dan nombor telefon. Sertakan jawapan betul bagi setiap satu (peniaga, tarikh, jumlah, cukai, no. resit) dalam hamparan |
| 4 | **Sumber pelayan** | VPS sedia ada; mesin kecil berasingan | Spesifikasi VPS production (CPU, memori, ruang cakera, OS) untuk Fasa 0. Jika pelayan sudah sibuk pada hujung bulan, sidecar pada mesin lain dalam rangkaian yang sama |
| 5 | **Akaun pembekal dan bil** (awan sahaja) | | Akaun atas nama organisasi, had perbelanjaan di pihak pembekal, siapa memegang kunci, semakan perjanjian pemprosesan data |
| 6 | Pendua: amaran atau sekat | `warn`, `block` | `warn` |
| 7 | Rekod SHA-256 resit walaupun modul MATI | ya, tidak | Ya (tiada kesan yang kelihatan) |
| 8 | Kerani HR boleh mengimbas bagi pihak staf | ya, tidak | Ya |
| 9 | Tempoh simpan resit dan data imbasan | | Lihat 8.6; tempoh rekod kewangan **perlu disahkan oleh pemilik / penasihat undang-undang** |
| 10 | Sasaran ketepatan Fasa 0 | | Jumlah dan tarikh betul pada sekurang-kurangnya 85% sampel |
| 11 | Siapa boleh mengubah tetapan | `hr.claims` › `configure`; peranan lain | `hr.claims` › `configure` |

---

## 11. Risiko dan rancangan berfasa

### 11.1 Risiko

| Risiko | Kesan | Langkah |
|---|---|---|
| Ketepatan rendah pada kertas terma pudar, foto condong atau berkedut | Isian awal salah atau kosong | Fasa 0 dengan sampel sebenar; prapemprosesan; ambang keyakinan; pengesahan manusia |
| Pemohon mempercayai isian awal tanpa menyemak | Amaun salah dihantar | Tanda pengesahan wajib; medan sederhana diserlah; pelulus melihat beza OCR dengan nilai dihantar |
| Campuran BM/BI, singkatan tempatan | Medan tidak ditemui | Kata kunci BM/BI dalam penghurai, ditala pada sampel |
| Tarikh hari/bulan terbalik | Tarikh salah | Andaian hari dahulu; keyakinan sederhana dan amaran bila boleh dibaca dua cara |
| Pendua palsu (dua resit sah yang serupa) | Pemohon keliru | Mod amaran sahaja secara lalai; "kemungkinan" tidak pernah menyekat |
| Data keluar ke awan tanpa keputusan PDPA | Risiko undang-undang dan reputasi | Lalai tempatan; awan memerlukan suis, kelayakan dan `monthlyCap` > 0; dilog sebagai amaran |
| Kos awan melonjak | Bil tidak dijangka | `monthlyCap`, had harian setiap akaun, had di pihak pembekal |
| Beban CPU pada hujung bulan | Aplikasi utama perlahan | Satu kerja serentak; sidecar dengan had CPU; pilihan mesin berasingan |
| Kelemahan penyahkod imej | Pelayan terdedah | Sidecar berkotak pasir, had memori/masa, pemeriksaan pengepala dahulu |
| Pembekal mengubah atau menamatkan model | Penyesuai rosak | Penyesuai enjin boleh ditukar. Contoh: halaman Google menyatakan Expense Parser v1.4 dihentikan di US dan EU mulai 30/4/2025 |
| Telefon Huawei tanpa GMS | OCR telefon tidak berfungsi | Fasa 3 sahaja; pelayan sentiasa membaca, jadi Huawei tetap disokong melalui pelayan |
| Alamat IP berkongsi di Wi-Fi hospital | Had kadar tercapai | Had setiap akaun; tunggu panjang; tiada tinjauan berterusan |
| Nombor migrasi bertembung dengan kerja lain | Pemasangan gagal | Nombor ditetapkan semasa dibina; raptai pada salinan |
| Tekanan untuk "lulus automatik jika keyakinan tinggi" | Kawalan kewangan hilang | Di luar skop secara kekal; ujian automatik memastikan kerja imbasan tidak menulis permohonan |

### 11.2 Rancangan berfasa

| Fasa | Isi | Syarat masuk | Syarat selesai |
|---|---|---|---|
| **0. Keputusan dan ujian sampel** (3 hari) | Keputusan 10.1–10.4; Tesseract dan PaddleOCR pada sampel, di mesin tempatan (tiada data keluar); ukur ketepatan, masa, memori | Sampel dan jawapan betul diterima | Laporan Fasa 0; enjin dipilih; sasaran tercapai, atau keputusan untuk menguji awan |
| **0b. Ujian awan** (pilihan, 1–2 hari) | Satu pembekal (cadangan Azure) pada sampel dinyahnama | Keputusan PDPA bertulis pemilik untuk ujian; akaun pembekal | Perbandingan dengan enjin tempatan |
| **1. Web, enjin tempatan** (sekitar 22 hari) | Bahagian 1–13 dalam jadual 9; modul MATI | Fasa 0 selesai | Suite ujian lulus; raptai migrasi; panduan pasang; percubaan dengan kerani HR (saluran pejabat belakang) dahulu, kemudian staf |
| **2. Aplikasi telefon** (1 hari pelayan + kerja Flutter) | Saluran aplikasi, config, dokumentasi API | Aplikasi Flutter wujud; API telefon dihidupkan oleh pemilik | Imbasan dari Android berfungsi melalui `/api/saya/resit/imbas` |
| **3. Pilihan** | OCR di telefon sebagai petunjuk; penyesuai awan; bacaan kod QR e-Invois | Keputusan pemilik setiap satu | |

Kemas kini roadmap selepas dokumen ini diterima: saiz "S" kepada "B", dan status "menunggu keputusan" bagi
perkara 10.1 hingga 10.4.

---

## 12. Lampiran A: label BM / EN

Kumpulan label baharu **`ocr`** ("Imbas Resit" / "Receipt Scanning"). Bukan `scan.`: kumpulan itu ialah imbasan
terminal, dan penterjemah yang membuka satu sambil menjangka yang lain ialah apa yang kumpulan berasingan
cuba elakkan. BM ditulis dalam `packages/shared/src/labels.ts`, EN dalam `scripts/translations/en.ts`.
Pemegang tempat (`{max}`, `{requestNo}`) disalin tepat. `SST`, `RM`, `PDF` kekal.

Kod ralat dan kegagalan: lihat jadual 6.6. Label lain:

| Kunci | BM | EN |
|---|---|---|
| `ocr.action.scan` | Isi daripada resit | Fill in from receipt |
| `ocr.action.cancel` | Batal imbasan | Cancel scan |
| `ocr.action.retry` | Baca semula | Read again |
| `ocr.action.use` | Guna {value} | Use {value} |
| `ocr.action.restore` | Kembalikan nilai asal | Restore the original value |
| `ocr.status.queued` | Menunggu giliran | Waiting in queue |
| `ocr.status.processing` | Sedang membaca resit… | Reading the receipt… |
| `ocr.status.done` | Siap dibaca, sila semak | Read, please check |
| `ocr.status.failed` | Resit tidak dapat dibaca | The receipt could not be read |
| `ocr.status.attached` | Dilampirkan | Attached |
| `ocr.status.discarded` | Dibuang | Discarded |
| `ocr.level.high` | Keyakinan tinggi | High confidence |
| `ocr.level.medium` | Sila semak | Please check |
| `ocr.level.low` | Tidak pasti | Uncertain |
| `ocr.field.merchant` | Peniaga | Merchant |
| `ocr.field.date` | Tarikh resit | Receipt date |
| `ocr.field.total` | Jumlah | Total |
| `ocr.field.tax` | SST / cukai | SST / tax |
| `ocr.field.receiptNo` | No. resit | Receipt no. |
| `ocr.prefilled` | Diisi daripada resit, sila semak | Filled in from the receipt, please check |
| `ocr.confirm.tick` | Saya sudah menyemak butiran yang diisi daripada resit dan ia betul. | I have checked the details filled in from the receipt and they are correct. |
| `ocr.notice.local` | Resit dibaca oleh pelayan organisasi ini sahaja. Tiada apa dihantar atau diluluskan secara automatik. | The receipt is read by this organisation's server only. Nothing is submitted or approved automatically. |
| `ocr.notice.cloud` | (teks daripada organisasi) | (text from the organisation) |
| `ocr.channel.web` | web | the web |
| `ocr.channel.office` | pejabat HR | the HR office |
| `ocr.channel.app` | aplikasi telefon | the phone app |
| `ocr.duplicate.exactOwn` | Fail yang sama sudah dilampirkan pada {requestNo}. | The same file is already attached to {requestNo}. |
| `ocr.duplicate.exactOther` | Fail yang sama sudah dilampirkan pada permohonan staf lain. | The same file is already attached to another staff member's request. |
| `ocr.duplicate.probable` | Resit dengan peniaga, tarikh dan jumlah yang sama sudah dituntut ({requestNo}). | A receipt with the same merchant, date and total has already been claimed ({requestNo}). |
| `ocr.duplicate.probableOther` | Resit dengan peniaga, tarikh dan jumlah yang sama sudah dituntut oleh staf lain. | A receipt with the same merchant, date and total has already been claimed by another staff member. |
| `ocr.warning.dateAmbiguous` | Tarikh boleh dibaca dua cara. Semak hari dan bulan. | The date can be read two ways. Check the day and the month. |
| `ocr.warning.dateOutOfRange` | Tarikh yang dibaca di luar julat yang dibenarkan untuk tuntutan. | The date read is outside the range allowed for claims. |
| `ocr.warning.totalMismatch` | Jumlah kecil dan cukai tidak sepadan dengan jumlah besar. Semak jumlah. | The subtotal and tax do not add up to the total. Check the total. |
| `ocr.warning.rated` | Kategori ini dikira ikut kadar; jumlah resit tidak digunakan sebagai amaun. | This category is priced by rate; the receipt total is not used as the amount. |
| `ocr.approver.read` | Dibaca daripada resit: RM {total}, {date}, {merchant} (keyakinan {confidence}) | Read from the receipt: RM {total}, {date}, {merchant} (confidence {confidence}) |
| `ocr.approver.differs` | Jumlah dihantar RM {submitted} berbeza daripada jumlah yang dibaca pada resit (RM {read}). | The submitted amount RM {submitted} differs from the total read on the receipt (RM {read}). |
| `ocr.alert.engineDown` | Enjin imbasan resit tidak menjawab. | The receipt scanning engine is not responding. |
| `ocr.settings.tab` | Imbas Resit | Receipt Scanning |
| `ocr.settings.enabled` | Hidupkan imbasan resit automatik | Turn on automatic receipt scanning |
| `ocr.settings.enabled.note` | Resit hanya dibaca untuk mencadangkan nilai. Pemohon menyemak dan mengesahkan setiap nilai; tiada apa dihantar atau diluluskan secara automatik. | Receipts are only read to suggest values. The applicant checks and confirms every value; nothing is submitted or approved automatically. |
| `ocr.settings.engine` | Enjin bacaan | Reading engine |
| `ocr.settings.engine.local` | Pelayan ini (tiada data keluar) | This server (no data leaves) |
| `ocr.settings.engine.cloudWarn` | Enjin awan menghantar imej resit staf kepada pembekal luar. Pastikan keputusan PDPA organisasi sudah dibuat. | A cloud engine sends staff receipt images to an outside vendor. Make sure the organisation's PDPA decision has been made. |
| `ocr.settings.prefillMin` | Keyakinan minimum untuk diisi terus | Minimum confidence to fill in directly |
| `ocr.settings.suggestMin` | Keyakinan minimum untuk dicadangkan | Minimum confidence to offer as a suggestion |
| `ocr.settings.duplicateMode` | Resit pendua tepat | Exact duplicate receipt |
| `ocr.settings.duplicateMode.warn` | Beri amaran | Warn |
| `ocr.settings.duplicateMode.block` | Sekat lampiran | Block the attachment |
| `ocr.settings.perAccountPerDay` | Had imbasan setiap akaun sehari | Scans per account per day |
| `ocr.settings.monthlyCap` | Had imbasan awan sebulan (0 = awan tidak dibenarkan) | Monthly cloud scan cap (0 = cloud not allowed) |
| `ocr.settings.stagingHours` | Fail imbasan yang tidak dilampirkan dibuang selepas (jam) | Unattached scan files are deleted after (hours) |
| `ocr.settings.keepRawText` | Simpan teks mentah untuk pembaikan | Keep raw text for troubleshooting |
| `ocr.settings.stats` | {count} imbasan, {failed} gagal, purata {seconds} saat | {count} scans, {failed} failed, {seconds} seconds on average |

Label tetapan saluran (`channelWeb`, `channelOffice`, `channelApp`), `duplicateMonths`, `maxPdfPages` dan
`rawTextDays` mengikut jadual 5.8.

---

## 13. Lampiran B: sumber yang dibaca pada 1/1/2027

Hanya halaman rasmi pembekal atau projek. Tiada blog. kwsp.gov.my tidak dibuka.

| URL | Untuk | Catatan |
|---|---|---|
| https://cloud.google.com/vision/pricing | Harga Vision OCR | |
| https://cloud.google.com/document-ai/pricing | Harga Expense Parser | |
| https://docs.cloud.google.com/document-ai/docs/processors-list | Bahasa, lokasi, medan Expense Parser | alamat lama `cloud.google.com/...` mengalih ke sini |
| https://docs.cloud.google.com/vision/docs/languages | Bahasa Vision (Melayu `ms`) | |
| https://docs.cloud.google.com/vision/docs/supported-files | Format dan had imej Vision | |
| https://docs.cloud.google.com/vision/docs/data-usage | Penggunaan data Vision | |
| https://aws.amazon.com/textract/pricing/ | Harga AnalyzeExpense | |
| https://docs.aws.amazon.com/textract/latest/dg/invoices-receipts.html | Medan AnalyzeExpense dan keyakinan | |
| https://docs.aws.amazon.com/textract/latest/dg/limits-document.html | Had fail dan imej Textract | |
| https://docs.aws.amazon.com/textract/latest/dg/supported-languages.html | Bahasa Textract | |
| https://docs.aws.amazon.com/general/latest/gr/textract.html | Rantau dan kuota Textract | |
| https://aws.amazon.com/textract/faqs/ | Penggunaan data Textract | |
| https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/receipt | Model resit Azure, keperluan input | |
| https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/language-support/prebuilt | Bahasa model resit Azure | |
| https://azure.microsoft.com/en-us/pricing/details/ai-document-intelligence/ | Harga Azure | harga tidak kelihatan dalam teks halaman: perlu disemak |
| https://tesseract-ocr.github.io/tessdoc/Data-Files-in-different-versions.html | Data bahasa Tesseract (`msa`) | |
| https://github.com/tesseract-ocr/tesseract | Lesen dan enjin Tesseract | |
| https://github.com/PaddlePaddle/PaddleOCR | Lesen, versi dan penghantaran PaddleOCR | |
| https://developers.google.com/ml-kit/vision/text-recognition/v2 | Skrip ML Kit | |
| https://developers.google.com/ml-kit/vision/text-recognition/v2/android | Model terbenam ML Kit, panduan imej | |
| https://developer.apple.com/documentation/vision/vnrecognizetextrequest | Apple Vision | tidak dapat dibaca: perlu disahkan |
| https://developer.huawei.com/consumer/en/doc/development/hiai-Guides/text-recognition-0000001050040053 | Huawei ML Kit | tidak dapat dibaca: perlu disahkan |
| https://www.pdp.gov.my/ | Laman rasmi JPDP | tajuk bahagian sahaja; kandungan tidak dinilai |
