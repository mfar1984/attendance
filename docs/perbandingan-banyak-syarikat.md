# Banyak syarikat: satu pelayan atau pemasangan berasingan

Perbandingan ringkas untuk keputusan anda. Tiada apa-apa dibina. Ditulis pada 31/12/2026.

## Dua pilihan

- **A. Satu pemasangan, banyak syarikat (multi-tenant).** Satu pelayan, satu pangkalan data dan satu
  laman. Setiap rekod membawa nombor syarikat, dan setiap pertanyaan mesti menapis mengikut syarikat.
- **B. Satu pemasangan bagi setiap syarikat.** Kod yang sama, tetapi setiap syarikat ada pangkalan data,
  subdomain dan fail `.env` sendiri. Boleh berkongsi satu VPS atau menggunakan VPS berasingan.

## Perbandingan

| Perkara | A. Satu pemasangan | B. Pemasangan berasingan |
|---|---|---|
| Pengasingan data (PDPA) | Bergantung pada setiap pertanyaan yang menapis syarikat. Satu kesilapan boleh mendedahkan data syarikat lain. | Kuat: pangkalan data berasingan. Kesilapan kod tidak boleh merentas syarikat. |
| Kerja untuk sistem sekarang | Besar: lajur syarikat pada kira-kira 100 jadual, setiap laluan dan laporan, ujian akses silang antara syarikat, dan pemindahan data. Berisiko tinggi. | Kecil: sistem sudah berfungsi begini. Perlu skrip pemasangan dan dokumentasi sahaja. |
| Kemas kini versi | Sekali untuk semua. Jika rosak, semua pelanggan terjejas serentak. | Satu demi satu: boleh dicuba pada satu pelanggan dahulu. Lebih banyak kerja jika pelanggan ramai. |
| Sandaran dan pemulihan | Pemulihan untuk satu syarikat sukar, kerana semuanya dalam satu pangkalan data. | Mudah: satu dump bagi setiap syarikat. |
| Tetapan khusus (kadar, jadual, label) | Semua tetapan perlu ditambah dimensi syarikat. | Sudah berasingan secara semula jadi. |
| Kos pelayan | Paling rendah. | Lebih tinggi sedikit, tetapi beberapa syarikat kecil masih boleh berkongsi satu VPS. |
| Terminal dan connector | Semua terminal melapor ke satu pelayan; pemetaan terminal mesti mengikut syarikat. | Setiap syarikat dengan terminal dan connector sendiri, seperti sekarang. |
| Pelanggan mahu data di pelayan sendiri (hospital, kerajaan) | Tidak sesuai. | Sesuai. |

## Cadangan

**B (pemasangan berasingan) untuk sekarang.** Sistem ini direka untuk satu organisasi, datanya data HR
dan biometrik yang sensitif, dan pelanggan seperti hospital lazimnya mahu data mereka diasingkan.
Pertimbangkan semula A hanya jika bilangan pelanggan kecil menjadi ramai (contohnya lebih 10) dan
kos penyelenggaraan setiap pemasangan menjadi beban. Pada masa itu, rancang A sebagai projek tersendiri
dengan ujian akses silang antara syarikat.

Langkah kecil jika B dipilih: skrip pemasangan baharu (pangkalan data, `.env`, akaun Super Admin pertama),
dan senarai semak naik taraf untuk semua pemasangan.
