/**
 * The official documents behind statutory payroll: the ones read and used, and the ones still
 * needed.
 *
 * Every layout and figure in `hr/statutory/*` comes from a document in `OBTAINED`, cited by page
 * where it is used. Nothing here comes from a blog, a vendor or memory.
 *
 * `NEEDED` lists what could not be downloaded from here. The LHDN site answered every automated
 * download with a block page ("The URL you requested has been blocked") and PERKESO's HTML pages
 * with HTTP 403; neither was worked around. KWSP is never fetched from here at all. The screens
 * show this list so whoever opens them knows which file to download by hand.
 */

export interface StatutorySource {
  id: string;
  /** What the document is, as its own cover names it. */
  title: string;
  url: string;
  /** Which feature waits for it, or uses it. */
  usedFor: string;
}

/** Downloaded and read. Kept outside the repository; never committed. */
export const OBTAINED: readonly StatutorySource[] = [
  {
    id: 'perkeso-textfile-2.1',
    title:
      'PERKESO — Combine SOCSO + EIS Contribution Text File Format, Versi 2.1, 13 Februari 2026 ' +
      '(fail bertarikh 28 Julai 2026): jadual medan halaman 2, contoh fail halaman 3',
    url: 'https://perkeso.gov.my/images/borang/lindung24jam/28072026-formatteksfail.pdf',
    usedFor: 'Fail caruman PERKESO + SIP + SKBBK (LINDUNG 24 Jam) untuk ASSIST 2.0',
  },
  {
    id: 'perkeso-textfile-faq',
    title: 'PERKESO — Soalan-Soalan Lazim (FAQ) Format Teks Fail Caruman Pekerja (30 Mei 2026)',
    url: 'https://www.perkeso.gov.my/images/lindung/lindung-24-jam/SoalanLazimFormatTeksFail_BM.pdf',
    usedFor: 'Medan mandatori (S2), Akta tanpa potongan diisi 0 (S6), format lama tamat 30 Sep 2026 (S7)',
  },
  {
    id: 'akta-4',
    title: 'Akta Keselamatan Sosial Pekerja 1969 (Akta 4), cetakan semula sebagaimana pada 1 Julai 2021: seksyen 2(24) "gaji", halaman 17-18',
    url: 'https://www.perkeso.gov.my/images/imej/akta_dan_peraturan/141022_-_Akta_4_Muktamad_sebagaimana_1_Julai_2021.pdf',
    usedFor: 'Bayaran lebih masa termasuk dalam gaji bercaruman PERKESO (tetapan socsoIncludeOvertime)',
  },
  {
    id: 'akta-800',
    title: 'Akta Sistem Insurans Pekerjaan 2017 (Akta 800), sebagaimana pada 1 September 2022: seksyen 2 "gaji", halaman 11',
    url: 'https://www.perkeso.gov.my/images/akta/ACT%20800/Akta%20800%20(BM)-AKTA%20SISTEM%20INSURANS%20PEKERJAAN%20(SEBAGAIMANA%201%20SEPTEMBER%202022).pdf',
    usedFor: 'Bayaran lebih masa termasuk dalam gaji bercaruman SIP (tetapan socsoIncludeOvertime)',
  },
  {
    id: 'lindung-faq',
    title: 'PERKESO — Soalan-Soalan Lazim Skim LINDUNG 24 Jam: soalan 26, takrif gaji sama seperti Akta 4 s.2(24)',
    url: 'https://www.perkeso.gov.my/images/lindung/lindung-24-jam/020626-FAQ_Skim_LINDUNG_24.pdf',
    usedFor: 'Bayaran lebih masa termasuk dalam gaji bercaruman LINDUNG 24 Jam (tetapan socsoIncludeOvertime)',
  },
];

/** Not obtainable from here. The owner downloads these by hand. */
export const NEEDED: readonly StatutorySource[] = [
  {
    id: 'lhdn-pcb-2026',
    title: 'LHDN — Spesifikasi Kaedah Pengiraan Berkomputer PCB 2026',
    url: 'https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf',
    usedFor: 'Formula PCB, jadual kadar dan contoh rasmi untuk ujian',
  },
  {
    id: 'lhdn-pcb-2027',
    title: 'LHDN — Spesifikasi Kaedah Pengiraan Berkomputer PCB 2027 (pindaan)',
    url: 'https://www.hasil.gov.my/wp-content/uploads/Spesifikasi-Kaedah-Pengiraan-Berkomputer-PCB-2027.pdf',
    usedFor:
      'PCB bagi gaji Januari 2027 dan seterusnya; dilaporkan memuatkan format fail teks CP39 (belum dibaca)',
  },
  {
    id: 'lhdn-gpo-1-2024',
    title: 'LHDN — Garis Panduan Operasi GPHDN 1/2024 (Potongan Cukai Bulanan)',
    url: 'https://www.hasil.gov.my/wp-content/uploads/20240102-gpo-1-2024-potongan-cukai-bulanan-di-bawah-kaedah-kaedah-cukai-pendapatan-potongan-daripada-saraan-1994.pdf',
    usedFor: 'Peraturan PCB, TP1 dan TP3',
  },
  {
    id: 'lhdn-ea-guide',
    title: 'LHDN — Tatacara Pengisian Penyata EA / e-Data Praisi / e-C.P.8D',
    url: 'https://www.hasil.gov.my/wp-content/uploads/T2025_tatacara-pengisian-ea_edatapraisi_ecp8d_ee-tt2024.pdf',
    usedFor: 'Susun atur rasmi Borang EA',
  },
  {
    id: 'lhdn-ecp39-manual',
    title: 'LHDN — Manual Pengguna e-PCB Plus: e-CP39 (2025)',
    url: 'https://www.hasil.gov.my/wp-content/uploads/T2025_manual-pengguna-e-cp39.pdf',
    usedFor: 'Format fail CP39 untuk e-PCB Plus',
  },
  {
    id: 'lhdn-employer-2026',
    title: 'LHDN — Tanggungjawab Majikan 2026',
    url: 'https://www.hasil.gov.my/wp-content/uploads/T2026_majikan-2026.pdf',
    usedFor: 'Tarikh akhir CP39, EA dan CP21',
  },
  {
    id: 'lhdn-espc-manual',
    title: 'LHDN — Manual Pengguna e-SPC (CP21, CP22A, CP22B dihantar dalam talian melalui MyTax)',
    url: 'https://mytax.hasil.gov.my/assets/pdf/e-SPC.pdf',
    usedFor: 'Notis CP21',
  },
  {
    id: 'kwsp-third-schedule',
    title: 'KWSP — Jadual Ketiga, Akta KWSP 1991 (berkuat kuasa Oktober 2025)',
    url: 'https://www.kwsp.gov.my/documents/d/guest/jadual-ketiga-bm-1-okt-2025',
    usedFor: 'Jadual caruman KWSP (simpan sebagai BM-Third_Schedule_From_October2025.pdf dalam Downloads)',
  },
  {
    id: 'kwsp-ecaruman-csv',
    title: 'KWSP — i-Akaun (Majikan) Easy Guide: Preparing CSV File for e-Caruman',
    url: 'https://www.kwsp.gov.my/documents/d/guest/easy-guide_preparing-csv-file-for-e-caruman',
    usedFor: 'Format fail caruman KWSP (Borang A, e-Caruman)',
  },
];
