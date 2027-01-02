/**
 * Every translatable string in the interface.
 *
 * Shared rather than living in either app, because both need it and for different reasons:
 * the web renders from it and falls back to it, the server syncs it into the database to
 * assign each label the number an operator sees. Two copies would drift, and the first
 * symptom would be a translation attached to the wrong string.
 *
 * The key is the stable identity. The number an operator quotes is an autoincrement in
 * `translation_labels`, assigned once against the key and never reused — so renaming a key
 * here creates a new label and retires the old one, which is the right outcome: a renamed
 * key is a different string.
 *
 * The value is the Malay wording, and it is the single place that wording is written.
 * `<T>` reads it as the fallback, so a call site never repeats the text and the two cannot
 * disagree.
 *
 * Malay is not stored as a translation of itself. Correcting a word here corrects it
 * everywhere immediately; a stored Malay copy would win over the correction and the change
 * would appear to do nothing.
 */

/** Group names, keyed by the first segment of a label key. */
export const LABEL_GROUPS: Record<string, string> = {
  app: 'Umum',
  login: 'Log Masuk',
  admin: 'Administrator',
  invite: 'Jemputan Pemilik',
  nav: 'Navigasi',
  shell: 'Rangka Aplikasi',
  panel: 'Panel & Jadual',
  filter: 'Penapis',
  dialog: 'Dialog',
  exception: 'Jenis Pengecualian',
  exceptions: 'Skrin Rekod Bermasalah',
  records: 'Rekod Kehadiran',
  monitor: 'Siapa Masuk Hari Ini',
  rawlog: 'Log Imbasan',
  builder: 'Penjana Laporan',
  staff: 'Senarai Staf',
  staffForm: 'Borang Staf',
  biometrics: 'Daftar Muka & Kad',
  import: 'Import Pukal',
  mapping: 'Pemetaan ID Terminal',
  // Not `roster` — that is the work calendar, and a translator opening one expecting the other is
  // exactly what the per-subject groups exist to prevent.
  terminalRoster: 'Senarai Pengguna Terminal',
  org: 'Jabatan & Lokasi',
  weekday: 'Hari Dalam Minggu',
  holidays: 'Cuti Umum',
  roster: 'Jadual Bertugas',
  shifts: 'Shift & Waktu Kerja',
  patternKind: 'Jenis Pola Kerja',
  leave: 'Permohonan Cuti',
  overtime: 'Permohonan Lebih Masa',
  claim: 'Permohonan Tuntutan',
  expense: 'Permohonan Perbelanjaan',
  recruit: 'Pengambilan',
  kpi: 'KPI & Penilaian',
  hr: 'Aliran Kelulusan HR',
  // Two groups for the justification flow, on purpose. `self` is what a person reads about
  // themselves — and it is the whole Android surface, so whoever translates it is translating a
  // phone app. `justify` is the supervisor's queue. Different readers, different register.
  justify: 'Justifikasi Kehadiran',
  // The staff pages under /saya, for somebody signed in to see their own records. Its own group
  // because the reader is the employee, not the office.
  my: 'Ruang Staf',
  monthly: 'Ringkasan Bulanan',
  // Two payroll groups on purpose. `payroll` is the attendance export a payroll clerk reads;
  // `pay` is the module that pays people. Sharing one prefix would put "hari dijadualkan" and
  // "KWSP majikan" under one heading for whoever is translating, and they are different jobs.
  payroll: 'Export Payroll',
  pay: 'Payroll & Pampasan',
  reportField: 'Medan Laporan',
  reportDataset: 'Set Data Laporan',
  reportGroup: 'Cara Pengumpulan',
  action: 'Tindakan Kebenaran',
  userStatus: 'Status Akaun',
  logLevel: 'Aras Log',
  logCategory: 'Kategori Log',
  logSource: 'Sumber Log',
  entity: 'Jenis Entiti',
  encryption: 'Penyulitan Emel',
  tokenStatus: 'Status Token',
  auditAction: 'Tindakan Audit',
  logs: 'Skrin Log',
  perm: 'Registri Kebenaran',
  roles: 'Peranan & Kebenaran',
  backup: 'Backup & Restore',
  maintenance: 'Maintenance & Cache',
  users: 'Pengurusan Pengguna',
  translation: 'Alih Bahasa',
  integration: 'Integrasi',
  api: 'API & Webhook',
  token: 'Token API',
  trigger: 'Pencetus Notifikasi',
  channel: 'Borang Saluran',
  // One group per integration tab rather than everything under `integration`. A translator
  // working on the SMS gateway should not have to read past the webhook signature wording.
  sms: 'SMS melalui Infobip',
  telegram: 'Telegram',
  emailProfile: 'Profil Emel',
  webhook: 'Webhook',
  security: 'Dasar Keselamatan',
  profile: 'Profil Saya',
  method: 'Cara Pengesahan',
  status: 'Status Kehadiran',
  leaveStatus: 'Status Cuti',
  event: 'Kod Peristiwa Terminal',
  scan: 'Scan',
  device: 'Peranti',
  // Own group rather than `device.*`. A terminal and the machine that reaches one are different
  // subjects, and whoever translates the connector screen is writing about firewalls and
  // installers rather than about clocks and face enrolment.
  agent: 'Connector Tapak',
  dashboard: 'Dashboard',
  settings: 'Tetapan',
  // AGENT 2: shifts and leave.
  shiftLeave: 'Syif & Cuti',
};

export const LABELS = {
  // -------------------------------------------------------------------------
  // Dipakai di lebih satu tempat
  //
  // These are `app.*` rather than living under the first screen that happened to need
  // them. The product name appears on the login card and in the sidebar head; two labels
  // holding the same words would have to be translated twice and could disagree, and a
  // sidebar that disagrees with the login screen about what the product is called reads as
  // two applications.
  // -------------------------------------------------------------------------
  'app.brand': 'Pin TAMs',
  'app.loading': 'Memuatkan',
  /** The header control and the panel footer control are the same act, so one label. */
  'app.refresh': 'Muat semula',
  /** The month picker in a filter row: a person's attendance, the work calendar, the monthly summary. */
  'app.month': 'Bulan',
  /**
   * A length of time, as the tables show it: worked hours, lateness, overtime. Three shapes so a
   * whole hour reads `2j` rather than `2j 0m`, and under an hour reads `45m`. Templates rather
   * than a unit letter, because the letter is the word: `j` for jam is meaningless in English,
   * and a language may also order the parts differently.
   */
  'app.duration.hm': '{h}j {m}m',
  'app.duration.h': '{h}j',
  'app.duration.m': '{m}m',

  /**
   * The confirm button on every destructive dialog, and the fallback message when a save
   * or a delete fails without the server naming a reason.
   *
   * These began as `org.*` because the departments screen needed them first. That put
   * three strings that appear on six screens into the group a translator opens to work on
   * departments, where they would be read in that context. They are `app.*` for the same
   * reason as the product name: shared words, one label.
   */
  'app.remove': 'Buang',
  'app.error.save': 'Gagal menyimpan',
  'app.error.remove': 'Gagal membuang',

  /**
   * The hint under the description box of a master-data dialog whose description is shown only
   * in its own list — overtime rates and expense categories. Leave and claim types say more,
   * because theirs also appears on the application form.
   */
  'app.description.hint': 'Dipaparkan di bawah nama dalam senarai ini.',

  /**
   * The search box over a table of master data — leave types, overtime rates, expense categories.
   * Began as `leave.type.search`; moved here once three screens rendered it, so a translator
   * working through the leave group cannot make it name leave on the other two.
   */
  'app.search.codeName': 'Cari kod atau nama…',

  /**
   * The state badge, wherever a row is either in use or not.
   *
   * Staff, roles, languages and accounts all carry it, and it is the same two words meaning
   * the same thing. Upper case comes from the badge's own class, not from the string.
   *
   * The line drawn here: one label when the same UI idiom renders it — a badge or a chip.
   * Not shared with the lower-case runs of prose (`leave.type.inactive`) or with the
   * yes/no answers in a detail grid (`shifts.shift.detail.active.yes`), because those are
   * different registers and a language may not be able to change one into the other.
   */
  'app.status.active': 'Aktif',
  'app.status.inactive': 'Tidak aktif',

  /**
   * A write the driver accepted that the terminal has not confirmed.
   *
   * `DeviceSyncOutcome.pending` and `FaceEnrolOutcome.pending`, which both carry the same third
   * state: on a callback protocol the command is durably queued and the unit collects it when it
   * next polls, so `ok` means "recorded" and not "the terminal has it".
   *
   * One label because one badge renders it, in the register `app.status.*` already uses — the
   * staff form and the biometrics dialog show the same chip against a row, and two copies of two
   * words would need translating twice and could disagree about what the state is called. The
   * *consequence* is not shared and is not here: somebody who cannot scan yet, a leaver who can
   * still open a door, and a face that is not on the unit are three different sentences, and each
   * screen states its own.
   */
  'app.status.pendingTerminal': 'Menunggu terminal',

  // -------------------------------------------------------------------------
  // Log masuk
  // -------------------------------------------------------------------------
  'login.organisation': 'Hospital Sibu',
  'login.email': 'Emel',
  'login.email.placeholder': 'nama@hospital.local',
  'login.password': 'Kata Laluan',
  'login.totp': 'Kod 2FA',
  'login.totp.hint': 'Wajib untuk akaun admin. Biarkan kosong untuk akaun staf.',
  'login.totp.hintAny':
    'Jika akaun anda ada 2FA, masukkan kod 6 digit daripada aplikasi pengesah. Jika tiada, biarkan kosong.',
  'login.totp.prompt':
    'Kata laluan diterima. Akaun ini dilindungi 2FA: masukkan kod 6 digit daripada aplikasi pengesah anda.',
  'login.submit': 'Log Masuk',
  'login.title': 'Log masuk',
  'login.subtitle': 'Masukkan emel dan kata laluan akaun anda.',
  'login.hero.title': 'Kehadiran yang jelas, dari imbasan hingga slip gaji.',
  'login.hero.body': 'Satu tempat untuk terminal, jadual, cuti dan rekod kehadiran setiap staf.',
  'login.point.live': 'Pemantauan langsung',
  'login.point.live.body': 'Lihat siapa sudah masuk, siapa sudah keluar dan siapa belum tiba hari ini.',
  'login.point.records': 'Rekod dikira automatik',
  'login.point.records.body': 'Lewat, tidak hadir dan cuti dikira daripada imbasan dan jadual.',
  'login.point.audit': 'Setiap pembetulan dijejak',
  'login.point.audit.body': 'Perubahan manual disimpan bersama sebab dan nama orang yang membuatnya.',
  'login.footer': 'Akses untuk kakitangan yang dibenarkan sahaja.',
  'login.secure': 'Sambungan dan sesi anda dilindungi.',
  'login.password.show': 'Tunjuk kata laluan',
  'login.password.hide': 'Sembunyi kata laluan',
  'login.submit.pending': 'Sedang masuk…',

  /**
   * Validation messages are labels too.
   *
   * They are the sentences a person reads most often on this screen — nobody sees a login
   * form as much as they see its complaints — so leaving them untranslated would make the
   * screen bilingual exactly when somebody is already having trouble.
   */
  'login.error.email': 'Masukkan emel yang sah',
  'login.error.password': 'Kata laluan diperlukan',
  'login.error.totp': 'Kod 2FA mesti 6 digit',
  'login.error.unreachable': 'Tidak dapat menghubungi pelayan',

  // -------------------------------------------------------------------------
  // Navigasi
  //
  // The sidebar entries. `lib/nav.ts` holds these keys rather than the words, because the
  // nav is data: a structure that carried translated text would be built once at import and
  // keep whatever language was current then.
  //
  // A group's key doubles as its identity in the expanded-set stored in `localStorage`. That
  // is deliberate — using the visible title would reset every open group the moment somebody
  // switched language.
  // -------------------------------------------------------------------------
  'nav.dashboard': 'Utama',

  'nav.group.attendance': 'Kehadiran',
  'nav.attendance.monitor': 'Siapa Masuk Hari Ini',
  'nav.attendance.records': 'Rekod Kehadiran',
  'nav.attendance.rawLog': 'Log Imbasan',
  'nav.attendance.exceptions': 'Rekod Bermasalah',

  'nav.group.staff': 'Staf',
  'nav.staff.directory': 'Senarai Staf',
  'nav.staff.biometrics': 'Daftar Muka & Kad',
  'nav.staff.mapping': 'Pemetaan ID Terminal',
  'nav.staff.import': 'Import Pukal',
  'nav.staff.departments': 'Jabatan & Lokasi',

  'nav.group.schedule': 'Jadual Kerja',
  'nav.schedule.shifts': 'Syif',
  'nav.schedule.roster': 'Jadual Bertugas',
  'nav.schedule.holidays': 'Cuti Umum',
  /**
   * Leave keeps this key and the `/jadual/permohonan` URL even though the entry now sits
   * under Permohonan.
   *
   * The wording is what the header reads, and "Cuti" alone there could be taken for the
   * public holiday screen. The URL is what saved links and habits already point at.
   */
  'nav.schedule.leave': 'Permohonan Cuti',

  /**
   * Still the heading of the permission matrix section, no longer a sidebar group.
   *
   * The rail now carries one group per module — Cuti, Tuntutan, Lebih Masa, Perbelanjaan — each
   * holding its applications list and its settings, which matches the three HR groups beside it
   * that already end in Tetapan.
   *
   * The matrix keeps them as four rows under this one heading, and deliberately. Each module is a
   * single permission key, so four sections would be four heading rows introducing four data rows.
   * The rail navigates screens; the matrix grants actions on keys. Their natural granularity
   * differs, and the domain heading above both is what keeps them aligned.
   */
  'nav.group.requests': 'Kelulusan',

  'nav.group.leave': 'Cuti',
  'nav.group.claims': 'Tuntutan',
  'nav.group.overtime': 'Lebih Masa',
  'nav.group.expenses': 'Perbelanjaan',

  'nav.hr.claims': 'Permohonan Tuntutan',
  'nav.hr.overtime': 'Permohonan Lebih Masa',
  'nav.hr.expenses': 'Permohonan Perbelanjaan',

  /**
   * The settings entry under each request module.
   *
   * One word, because the group title beside it already names the module — "Cuti › Tetapan" reads
   * where "Cuti › Tetapan Cuti" stutters. The screen's own heading carries the full name.
   */
  'nav.hr.leaveSettings': 'Tetapan',
  'nav.hr.claimSettings': 'Tetapan',
  'nav.hr.overtimeSettings': 'Tetapan',
  'nav.hr.expenseSettings': 'Tetapan',

  'nav.group.recruitment': 'Ambil Pekerja',
  'nav.hr.career': 'Iklan Jawatan',
  // The sidebar row. One word, because the group title Ambil Pekerja beside it names the module;
  // `nav.hr.career` keeps the full name because it also reaches refusal prose.
  'nav.hr.postings': 'Iklan',
  'nav.hr.applicants': 'Pemohon',
  'nav.hr.careerArchive': 'Arkib Pengambilan',
  // One word, for the reason the request modules' entries are: the group title already names it.
  'nav.hr.careerSettings': 'Tetapan',

  'nav.group.kpi': 'Prestasi',
  'nav.hr.kpiTemplates': 'Templat KPI',
  'nav.hr.kpiPeriods': 'Tempoh Penilaian',
  'nav.hr.kpiAssignments': 'Penugasan KPI',
  'nav.hr.kpiReviews': 'Semakan Penilaian',
  'nav.hr.kpiResults': 'Keputusan KPI',
  'nav.hr.kpiSettings': 'Tetapan Prestasi',

  'nav.group.payroll': 'Gaji',
  'nav.hr.payrollPeriods': 'Proses Gaji',
  'nav.hr.allowances': 'Elaun',
  'nav.hr.bonuses': 'Bonus',
  'nav.hr.commissions': 'Komisen',
  'nav.hr.loans': 'Pinjaman',
  'nav.hr.advances': 'Pendahuluan Gaji',
  'nav.hr.payrollSettings': 'Tetapan Gaji',

  'nav.group.reports': 'Laporan',
  'nav.reports.monthly': 'Ringkasan Bulanan',
  'nav.reports.payroll': 'Export Payroll',
  'nav.reports.builder': 'Penjana Laporan',

  // -------------------------------------------------------------------------
  // Justifikasi kehadiran — barisan penyelia
  // -------------------------------------------------------------------------
  /**
   * The supervisor's queue, and why it is not the Pengecualian screen.
   *
   * Exceptions are the eight conditions the engine could not resolve — an unmatched face, a terminal
   * whose clock drifted — and resolving one corrects data. These are the four states the engine
   * resolved with confidence and that somebody wants to account for; deciding one changes no
   * attendance figure anywhere. One screen for both would ask the same person to decide a terminal's
   * clock drift and a sick child through the same form.
   *
   * There is no `self.*` group beside this. Staff do not log into this application —
   * `UserAccount.accountType` is documented as "`admin` administers the system; `staff` is the mobile
   * check-in app" — so the screens where somebody files an explanation belong to the Android client,
   * served by `/api/saya/*`. A four-entry REKOD SAYA group was added to the sidebar and removed
   * again; its labels went with it.
   */
  'nav.attendance.justifications': 'Alasan Lewat/Tidak Hadir',

  'justify.title': 'Alasan Lewat/Tidak Hadir',
  'justify.subtitle':
    'Sebab yang staf beri bagi hari yang direkodkan sebagai lewat, keluar awal, tidak lengkap atau tidak hadir. Keputusan di sini tidak mengubah mana-mana angka kehadiran — rekodnya betul, dan yang diputuskan ialah sama ada sebabnya diterima.',
  /** The queue's subtitle: how a decision travels, which is the one thing the heading cannot say. */
  'justify.note.noChain':
    'Tiada rantaian aras. Satu penghantaran, satu keputusan, satu mesej kepada orang yang menghantarnya.',

  'justify.kind.late': 'Lewat Masuk',
  'justify.kind.early_leave': 'Keluar Awal',
  'justify.kind.incomplete': 'Tidak Lengkap',
  'justify.kind.absent': 'Tidak Hadir',

  'justify.status.pending': 'Menunggu',
  'justify.status.approved': 'Diluluskan',
  'justify.status.rejected': 'Ditolak',
  /**
   * Not a rejection, and named so it cannot be read as one.
   *
   * "Your reason was not accepted" and "I cannot act on what you wrote" are different messages, and
   * only one of them means the person should try again. It is amber on screen, not red.
   */
  'justify.status.reverted': 'Dihantar Semula',

  'justify.column.staff': 'Staf',
  'justify.column.date': 'Tarikh',
  'justify.column.kind': 'Jenis',
  'justify.column.record': 'Rekod Hari Itu',
  'justify.column.reason': 'Sebab',
  'justify.column.submitted': 'Dihantar',
  'justify.column.decided': 'Diputuskan',
  'justify.empty': 'Tiada justifikasi dalam tempoh ini.',
  'justify.error.load': 'Senarai justifikasi tidak dapat dimuatkan.',

  'justify.search': 'Cari nama atau no. staf…',
  'justify.filter.department': 'Semua jabatan',
  'justify.filter.kind': 'Semua jenis',

  'justify.action.approve': 'Luluskan',
  'justify.action.reject': 'Tolak',
  'justify.action.revert': 'Hantar semula',
  /** On the greyed send-back action, so the reason is read where somebody reaches for it. */
  'justify.action.revert.already': 'Sudah dihantar semula — menunggu staf menulis sebab baharu',
  'justify.row.expand': 'butiran justifikasi',
  'justify.detail.decisionNote': 'Catatan keputusan: {note}',

  'justify.form.reason': 'Sebab',

  /**
   * Columns describing the attendance day the explanation is about.
   *
   * Under `justify.*` rather than `self.*`. They were written for a staff-facing screen that no
   * longer exists here, and a prefix naming a reader who never opens this application would send
   * whoever translates it looking for a screen they cannot find.
   */
  'justify.record.shift': 'Shift',
  'justify.record.scheduled': 'Jadual',
  'justify.record.actual': 'Sebenar',
  'justify.record.hours': 'Jam Kerja',
  'justify.record.late': 'Lewat {minutes} min',
  'justify.record.early': 'Awal {minutes} min',

  'justify.decision.note': 'Catatan',
  'justify.decision.note.hint':
    'Wajib untuk menolak dan untuk menghantar semula. Keputusan tanpa perkataan ialah keputusan yang orang itu tidak boleh terima atau perbaiki.',
  'justify.decision.note.optional': 'Pilihan untuk kelulusan — orang itu sudah menulis sebabnya.',
  'justify.decision.recordMissing':
    'Rekod kehadiran bagi hari ini sudah dikira semula dan tidak lagi sepadan. Baris ini kekal sebagai rekod apa yang ditanya dan dijawab.',
  /** The table cell's short form of the sentence above. */
  'justify.record.missing': 'Sudah dikira semula',

  /** One dialog per decision, as leave has, rather than one dialog holding all three. */
  'justify.decision.approve.title': 'Luluskan justifikasi',
  'justify.decision.reject.title': 'Tolak justifikasi',
  'justify.decision.revert.title': 'Hantar semula kepada staf',
  'justify.decision.description': '{kind} pada {date}, dihantar oleh {name}.',
  'justify.decision.approveNote':
    'Meluluskan tidak mengubah angka kehadiran — rekodnya kekal seperti yang enjin kira. Ringkasan bulanan mengira hari ini sebagai sudah dijelaskan.',
  'justify.decision.rejectNote':
    'Keputusan ini muktamad: ia tidak boleh diputuskan semula, dan staf tidak boleh menghantar sebab baharu bagi hari ini. Catatan anda ialah apa yang staf baca.',
  'justify.decision.revertNote':
    'Hari ini kembali kepada staf untuk sebab yang lebih jelas. Ia kekal terbuka, dan boleh diputuskan selepas staf menghantar semula.',
  'justify.notice.approved': 'Justifikasi {name} bagi {date} diluluskan.',
  'justify.notice.rejected': 'Justifikasi {name} bagi {date} ditolak.',
  'justify.notice.reverted': 'Justifikasi {name} bagi {date} dihantar semula kepadanya.',

  // Penolakan yang pelayan hantar sebagai prosa; didaftar di sini untuk sepanduk pada skrin.
  'justify.refuse.alreadyPending': 'Sudah ada sebab yang menunggu keputusan untuk hari itu.',

  'nav.group.settings': 'Tetapan',
  'nav.settings.general': 'Umum',
  'nav.settings.devices': 'Terminal',
  'nav.settings.integration': 'Integrasi',
  'nav.settings.roles': 'Peranan',
  'nav.settings.users': 'Pengguna',
  'nav.settings.logs': 'Log',

  /**
   * Sidebar entries that hold several screens, and the tabs that name those screens.
   *
   * A tab is one or two words, because the entry beside it already says the subject:
   * "Cuti › Tetapan" reads where "Cuti › Tetapan Cuti" stutters. The two settings tabs under
   * Tuntutan are the exception — there are two of them, so each has to say whose it is.
   */
  'nav.staff.identity': 'Daftar Muka & Kad',
  'nav.hr.kpiAppraisal': 'Penilaian',
  'nav.hr.kpiSetup': 'Borang & Tempoh',
  'nav.hr.rewards': 'Elaun & Bonus',
  'nav.hr.lending': 'Pinjaman & Pendahuluan',
  'nav.settings.access': 'Pengguna',
  'roles.editor.screen.menu': 'Menu:',
  'nav.tab.records': 'Rekod',
  'nav.tab.directory': 'Senarai',
  'nav.hr.offerLetters': 'Surat Tawaran',
  'nav.staff.checklists': 'Mula & Berhenti Kerja',
  'nav.tab.offerLetters': 'Surat',
  'nav.tab.offerTemplates': 'Templat',
  'nav.tab.checklists': 'Senarai Semak',
  'nav.tab.checklistTemplates': 'Templat',
  'nav.staff.complaints': 'Aduan',
  'nav.tab.complaints': 'Aduan',
  'nav.schedule.rooms': 'Tempahan Bilik',
  'nav.tab.roomBookings': 'Kalendar',
  'nav.tab.rooms': 'Bilik',
  'nav.hr.training': 'Latihan',
  'nav.tab.trainingSessions': 'Sesi',
  'nav.tab.certificates': 'Sijil',
  'nav.tab.trainingCourses': 'Kursus',
  'nav.tab.trainingReport': 'Laporan',
  'nav.tab.orgChart': 'Carta Organisasi',
  'nav.tab.enrolment': 'Pendaftaran',
  'nav.tab.mapping': 'Pemetaan ID',
  'nav.tab.requests': 'Permohonan',
  'nav.tab.settings': 'Tetapan',
  'nav.tab.staffClaims': 'Tuntutan Staf',
  'nav.tab.expenses': 'Perbelanjaan',
  'nav.tab.claimSettings': 'Tetapan Tuntutan',
  'nav.tab.expenseSettings': 'Tetapan Perbelanjaan',
  'nav.tab.archive': 'Arkib',
  'nav.tab.kpiAssignments': 'Penugasan',
  'nav.tab.kpiReviews': 'Semakan',
  'nav.tab.kpiResults': 'Keputusan',
  'nav.tab.kpiTemplates': 'Templat',
  'nav.tab.kpiPeriods': 'Tempoh',
  'nav.tab.payrollPeriods': 'Tempoh & Slip Gaji',
  'nav.tab.users': 'Pengguna',
  'nav.tab.roles': 'Peranan',

  /**
   * Screens reached from somewhere other than the sidebar.
   *
   * Registered because the header title comes from here. Without them the header falls back
   * to "Dashboard", so somebody on their own profile page is told they are looking at the
   * dashboard.
   */
  'nav.profile': 'Profil Saya',
  'nav.self.home': 'Utama',
  'nav.self.attendance': 'Kehadiran Saya',
  'nav.self.requests': 'Permohonan Saya',
  'nav.self.payslips': 'Slip Gaji Saya',
  'nav.self.training': 'Latihan Saya',
  'nav.self.rooms': 'Tempah Bilik',
  'nav.self.complaints': 'Aduan Saya',
  'nav.self.appraisal': 'Penilaian Kendiri',

  // -------------------------------------------------------------------------
  // Ruang staf: halaman `/saya` bagi orang yang log masuk sendiri
  // -------------------------------------------------------------------------
  'my.status.pending': 'Menunggu',
  'my.status.approved': 'Diluluskan',
  'my.status.rejected': 'Ditolak',
  'my.status.cancelled': 'Dibatalkan',
  'my.status.paid': 'Dibayar',
  'my.action.back': 'Kembali',
  'my.action.close': 'Tutup',
  'my.action.submit': 'Hantar',
  'my.action.withdraw': 'Batalkan',
  'my.error.generic': 'Tidak berjaya. Cuba sekali lagi.',
  'my.error.load': 'Maklumat tidak dapat dibaca. Tekan Muat Semula untuk mencuba lagi.',
  'my.decisionNote': 'Catatan pelulus',
  'my.withdraw.title': 'Batalkan permohonan ini?',
  'my.withdraw.body': 'Permohonan yang belum diputuskan akan dibatalkan dan pelulus tidak perlu memutuskannya. Jika perlu, hantar permohonan baharu kemudian.',
  'my.file.choose': 'Pilih fail',
  'my.file.change': 'Tukar fail',
  'my.file.remove': 'Buang',
  'my.file.tooLarge': 'Fail terlalu besar. Had saiz ialah {size} MB.',
  'my.file.hint': 'Gambar (PNG, JPEG, WEBP) atau PDF.',
  'my.file.label': 'Fail',
  'my.file.upload': 'Muat naik',
  'my.file.view': 'Lihat fail',
  'my.file.attachDocument': 'Lampirkan dokumen',
  'my.file.replaceDocument': 'Tukar dokumen',
  'my.file.attachReceipt': 'Lampirkan resit',
  'my.file.replaceReceipt': 'Tukar resit',
  'my.home.greeting': 'Selamat datang, {name}',
  'my.home.subtitle': 'Kehadiran, permohonan dan slip gaji anda di satu tempat.',
  'my.home.present': 'Hadir',
  'my.home.late': 'Lewat',
  'my.home.absent': 'Tidak hadir',
  'my.home.thisMonth': 'Bulan ini',
  'my.home.waiting': 'Permohonan menunggu',
  'my.home.waitingHint': 'Belum diputuskan',
  'my.home.balances': 'Baki cuti tahun ini',
  'my.home.applyLeave': 'Mohon cuti',
  'my.home.noBalances': 'Tiada kelayakan cuti direkodkan.',
  'my.home.balanceOf': '{used} / {total} digunakan',
  'my.home.lastPayslip': 'Slip gaji terkini',
  'my.home.allPayslips': 'Semua slip',
  'my.home.shortcuts': 'Pintasan',
  'my.home.apply': 'Buat permohonan',
  'my.attendance.month': 'Bulan',
  'my.attendance.leave': 'Cuti',
  'my.attendance.lateTotal': 'Jumlah {time}',
  'my.attendance.days': 'Rekod harian',
  'my.attendance.daysHint': 'Masa masuk dan keluar seperti yang direkod oleh terminal. Jika ada yang salah, maklumkan kepada penyelia anda.',
  'my.attendance.none': 'Tiada rekod kehadiran bagi bulan ini.',
  'my.attendance.in': 'Masuk',
  'my.attendance.out': 'Keluar',
  'my.attendance.worked': 'Bekerja',
  'my.attendance.lateBy': 'Lewat {time}',
  'my.requests.subtitle': 'Permohonan anda sendiri. Permohonan yang menunggu boleh dibatalkan sebelum diputuskan.',
  'my.tab.leave': 'Cuti',
  'my.tab.overtime': 'Lebih Masa',
  'my.tab.claims': 'Tuntutan',
  'my.tab.expenses': 'Perbelanjaan',
  'my.leave.new': 'Mohon Cuti',
  'my.leave.none': 'Belum ada permohonan cuti.',
  'my.leave.days': '{days} hari',
  'my.leave.daysLeft': 'baki daripada {total}',
  'my.leave.halfAm': 'Separuh hari (pagi)',
  'my.leave.halfPm': 'Separuh hari (petang)',
  'my.leave.fullDay': 'Sehari penuh',
  'my.leave.halfDay': 'Tempoh',
  'my.leave.documentMissing': 'Jenis cuti ini memerlukan dokumen sokongan. Lampirkan sebelum pelulus memutuskan.',
  'my.leave.noTypes': 'Tiada jenis cuti yang boleh dimohon. Hubungi HR.',
  'my.leave.genderMissing': 'Jantina anda belum direkodkan, jadi {types} belum boleh dimohon. Sila hubungi HR untuk mengemas kini rekod anda.',
  'my.leave.genderPendingShort': 'Jantina belum direkod. Hubungi HR.',
  'my.leave.genderPendingOption': '{name} (jantina belum direkod, hubungi HR)',
  'my.leave.type': 'Jenis cuti',
  'my.leave.from': 'Dari',
  'my.leave.to': 'Hingga',
  'my.leave.quote': 'Permohonan ini: {days} hari. Baki selepas semua permohonan: {remaining} hari.',
  'my.leave.exceeds': 'Melebihi baki cuti anda. Pilih tarikh yang lebih pendek atau hubungi HR.',
  'my.leave.overlaps': 'Bertindih dengan cuti lain yang sudah dipohon.',
  'my.leave.backdated': 'Jenis cuti ini tidak boleh dimohon untuk tarikh yang sudah lepas.',
  'my.leave.autoApproved': 'Jenis cuti ini diluluskan terus tanpa pelulus.',
  'my.leave.reason': 'Sebab',
  'my.leave.documentRequired': 'Dokumen sokongan (diperlukan)',
  'my.leave.documentOptional': 'Dokumen sokongan (jika ada)',
  'my.overtime.new': 'Mohon Lebih Masa',
  'my.overtime.none': 'Belum ada permohonan lebih masa.',
  'my.overtime.noSalary': 'Gaji asas anda belum direkodkan, jadi anggaran bayaran tidak dapat ditunjukkan. Permohonan masih boleh dihantar.',
  'my.overtime.date': 'Tarikh bekerja',
  'my.overtime.noneMeasured': 'Tiada masa lebih direkod pada tarikh ini. Lebih masa hanya boleh dipohon bagi masa yang direkod oleh terminal.',
  'my.overtime.measured': 'Masa lebih yang direkod: {time}.',
  'my.overtime.month': 'Bulan ini: {used} daripada had {cap}.',
  'my.overtime.estimate': 'Anggaran bayaran: {amount}. Pelulus mengesahkan kadarnya.',
  'my.overtime.minutes': 'Minit dipohon',
  'my.overtime.minutesHint': 'Tidak boleh melebihi masa yang direkod.',
  'my.overtime.task': 'Tugas',
  'my.overtime.reason': 'Sebab',
  'my.claim.new': 'Buat Tuntutan',
  'my.claim.none': 'Belum ada tuntutan.',
  'my.claim.lines': '{count} baris',
  'my.claim.approvedAmount': 'diluluskan {amount}',
  'my.claim.receiptsMissing': '{count} baris belum ada resit.',
  'my.claim.open': 'Butiran',
  'my.claim.noTypes': 'Tiada jenis tuntutan yang aktif. Hubungi HR.',
  'my.claim.type': 'Jenis tuntutan',
  'my.claim.description': 'Tujuan',
  'my.claim.rate': 'Kadar {rate} setiap {unit}.',
  'my.claim.cap': 'Had {amount}.',
  'my.claim.receiptNeeded': 'Resit diperlukan bagi setiap baris.',
  'my.claim.line': 'Baris {n}',
  'my.claim.removeLine': 'Buang baris',
  'my.claim.lineDate': 'Tarikh',
  'my.claim.lineDescription': 'Butiran',
  'my.claim.lineAmount': 'Amaun (RM)',
  'my.claim.lineQuantity': 'Kuantiti',
  'my.claim.lineReceipt': 'Resit',
  'my.claim.addLine': 'Tambah baris',
  'my.claim.total': 'Jumlah: {amount}',
  'my.expense.new': 'Tuntut Perbelanjaan',
  'my.expense.none': 'Belum ada perbelanjaan dituntut.',
  'my.expense.noCategories': 'Tiada kategori perbelanjaan yang aktif. Hubungi HR.',
  'my.expense.category': 'Kategori',
  'my.expense.date': 'Tarikh',
  'my.expense.amount': 'Amaun (RM)',
  'my.expense.payee': 'Dibayar kepada',
  'my.expense.description': 'Butiran',
  'my.expense.receipt': 'Resit',
  'my.submitted.leave': 'Permohonan cuti dihantar.',
  'my.submitted.overtime': 'Permohonan lebih masa dihantar.',
  'my.submitted.claim': 'Tuntutan {no} dihantar.',
  'my.submitted.expense': 'Perbelanjaan {no} dihantar.',
  'my.submitted.fileFailed': 'Permohonan dihantar, tetapi fail tidak dapat dimuat naik: {reason} Lampirkan semula dari senarai.',
  'my.payslip.subtitle': 'Slip bagi tempoh yang sudah dibayar atau ditutup sahaja.',
  'my.payslip.none': 'Belum ada slip gaji yang dibayar.',
  'my.payslip.paidOn': 'Dibayar {date}',
  'my.payslip.gross': 'Gaji kasar',
  'my.payslip.deductions': 'Potongan',
  'my.payslip.net': 'Gaji bersih',
  'my.payslip.back': 'Semua slip gaji',
  'my.payslip.print': 'Cetak',
  'my.payslip.title': 'Slip gaji',
  'my.payslip.earnings': 'Pendapatan',
  'my.payslip.basic': 'Gaji asas',
  'my.payslip.allowances': 'Elaun',
  'my.payslip.overtime': 'Lebih masa',
  'my.payslip.bonus': 'Bonus',
  'my.payslip.commission': 'Komisen',
  'my.payslip.epf': 'KWSP',
  'my.payslip.socso': 'PERKESO',
  'my.payslip.eis': 'SIP',
  'my.payslip.lindung': 'LINDUNG 24 Jam',
  'my.payslip.tax': 'PCB',
  'my.payslip.loan': 'Pinjaman',
  'my.payslip.advance': 'Pendahuluan gaji',
  'my.payslip.unpaidLeave': 'Cuti tanpa gaji ({days} hari)',
  'my.payslip.other': 'Potongan lain',
  'my.payslip.totalDeductions': 'Jumlah potongan',
  'my.payslip.reimbursement': 'Bayaran balik',
  'my.payslip.employer': 'Caruman majikan',
  'my.payslip.attendance': 'Kehadiran tempoh ini',
  'my.payslip.scheduled': 'Hari bekerja',
  'my.payslip.present': 'Hadir',
  'my.payslip.absent': 'Tidak hadir',
  'my.payslip.leave': 'Cuti',
  'my.payslip.overtimeTime': 'Lebih masa',
  'my.payslip.question': 'Ada pertanyaan tentang slip ini? Hubungi bahagian gaji atau HR.',
  'my.appraisal.homeHint': 'Anda diminta menilai diri sendiri sebelum penilai.',
  'my.appraisal.dueOn': 'Tarikh akhir {date}',
  'my.appraisal.state.todo': 'Belum diisi',
  'my.appraisal.state.draft': 'Deraf',
  'my.appraisal.state.submitted': 'Sudah dihantar',
  'my.appraisal.state.closed': 'Ditutup',
  'my.appraisal.subtitle': 'Tempoh penilaian yang meminta penilaian kendiri anda.',
  'my.appraisal.none': 'Tiada penilaian kendiri yang diminta buat masa ini.',
  'my.appraisal.back': 'Semua penilaian',
  'my.appraisal.explain': 'Beri skor 0 hingga {max} dan ulasan ringkas bagi setiap perkara. Penilai melihat jawapan anda bersebelahan dengan skornya sendiri. Skor anda tidak mengubah keputusan akhir.',
  'my.appraisal.sentOn': 'Dihantar pada {when}. Jawapan tidak boleh diubah lagi.',
  'my.appraisal.weight': 'Wajaran {weight}%',
  'my.appraisal.score': 'Skor (0–{max})',
  'my.appraisal.comment': 'Ulasan',
  'my.appraisal.total': 'Jumlah berwajaran anda: {total}',
  'my.appraisal.totalPending': 'Jumlah dikira apabila semua perkara diberi skor.',
  'my.appraisal.saveDraft': 'Simpan deraf',
  'my.appraisal.send': 'Hantar penilaian',
  'my.appraisal.saved': 'Deraf disimpan. Penilai belum melihatnya.',
  'my.appraisal.sent': 'Penilaian kendiri dihantar kepada penilai.',
  'my.appraisal.sendConfirm': 'Selepas dihantar, penilai boleh melihat jawapan anda dan jawapan tidak boleh diubah lagi.',
  'my.appraisal.range': 'Setiap skor mesti antara 0 dan {max}.',
  'my.complaint.subtitle':
    'Hantar aduan kepada pengendali aduan yang dilantik, dengan nama atau tanpa nama.',
  'my.complaint.new': 'Hantar aduan',
  'my.complaint.noHandlers':
    'Belum ada pengendali aduan dilantik. Aduan anda tetap disimpan dan akan dibaca apabila pengendali dilantik.',
  'my.complaint.list': 'Aduan bernama saya',
  'my.complaint.list.empty':
    'Tiada aduan bernama. Aduan tanpa nama tidak disenaraikan di sini; bukanya dengan kod susulan.',
  'my.complaint.view': 'Lihat',
  'my.complaint.followUp': 'Semak aduan tanpa nama',
  'my.complaint.followUp.hint':
    'Masukkan kod susulan yang diberi semasa anda menghantar aduan.',
  'my.complaint.followUp.code': 'Kod susulan',
  'my.complaint.followUp.open': 'Buka',
  'my.complaint.form.subject': 'Perkara',
  'my.complaint.form.description': 'Butiran',
  'my.complaint.form.descriptionHint':
    'Apa berlaku, bila dan di mana. Jika mahu kekal tanpa nama, elakkan butiran yang hanya anda tahu.',
  'my.complaint.form.category': 'Kategori',
  'my.complaint.form.categoryNone': 'Tiada kategori',
  'my.complaint.form.accused': 'Orang yang diadu (pilihan)',
  'my.complaint.form.accusedHint':
    'Orang ini tidak akan dapat melihat aduan ini, walaupun dia pengendali aduan.',
  'my.complaint.form.files':
    'Lampiran (pilihan, sehingga {count} fail, {mb} MB setiap satu): JPEG, PNG atau PDF',
  'my.complaint.form.filesAnon':
    'Lampiran (pilihan, sehingga {count} fail, {mb} MB setiap satu): gambar JPEG atau PNG sahaja',
  'my.complaint.form.tooBig': 'Setiap fail mesti tidak melebihi {mb} MB.',
  'my.complaint.form.anonymous': 'Hantar tanpa nama',
  'my.complaint.form.anonymousHint':
    'Baca had perlindungan di bawah sebelum menghantar.',
  'my.complaint.form.submit': 'Hantar aduan',
  'my.complaint.anon.title': 'Had perlindungan tanpa nama',
  'my.complaint.anon.stored':
    'Yang disimpan: perkara, butiran, kategori, orang yang diadu, lampiran dan tarikh (tanpa masa). Nama, nombor staf dan akaun anda tidak disimpan bersama aduan, dan penghantaran tidak dicatat dalam log aktiviti.',
  'my.complaint.anon.files':
    'Maklumat tersembunyi dalam gambar (lokasi GPS, model telefon, masa diambil) dibuang dan fail diberi nama umum. PDF tidak diterima kerana ia boleh membawa nama pengarang.',
  'my.complaint.anon.limits':
    'Yang tidak dapat disembunyikan oleh sistem: apa yang anda tulis dan apa yang kelihatan dalam gambar; hakikat bahawa hanya sedikit orang tahu tentang peristiwa itu; dan log di luar sistem ini (pelayan web, proksi, firewall atau rangkaian syarikat) yang mungkin merekod peranti yang menghubungi pelayan dan masanya. Anda perlu log masuk untuk menghantar, jadi pelayan tahu siapa yang sedang log masuk ketika itu walaupun ia tidak menyimpannya.',
  'my.complaint.anon.code':
    'Selepas menghantar, anda akan diberi kod susulan sekali sahaja. Simpan kod itu: ia satu-satunya cara untuk membaca jawapan, dan tiada sesiapa boleh memulihkannya.',
  'my.complaint.sent.title': 'Aduan dihantar',
  'my.complaint.sent.ref': 'No. rujukan: {ref}',
  'my.complaint.sent.code': 'Kod susulan anda',
  'my.complaint.sent.codeNote':
    'Salin dan simpan kod ini sekarang. Ia tidak akan dipaparkan lagi.',
  'my.complaint.timeline': 'Perkembangan',
  'my.complaint.timeline.empty': 'Belum ada jawapan.',
  'my.complaint.fromYou': 'Anda',
  'my.complaint.fromHandler': 'Pengendali aduan',
  'my.complaint.statusTo': 'Status ditukar kepada {status}',
  'my.complaint.message': 'Mesej kepada pengendali',
  'my.complaint.send': 'Hantar mesej',
  'my.complaint.sentMessage': 'Mesej dihantar.',
  'my.complaint.closed': 'Aduan ini sudah ditutup. Hantar aduan baharu jika perlu.',
  'my.training.certificates': 'Sijil saya',
  'my.training.certificates.empty': 'Tiada sijil direkodkan.',
  'my.training.expiringNote':
    'Sijil yang tamat dalam {count} hari ditanda Hampir tamat.',
  'my.training.sessions': 'Sesi latihan saya',
  'my.training.sessions.empty': 'Belum ada latihan direkodkan.',
  'my.rooms.subtitle': 'Pilih hari, lihat masa yang sudah ditempah, kemudian tempah.',
  'my.rooms.privacy':
    'Tempahan orang lain dipaparkan sebagai masa yang sudah ditempah sahaja, tanpa tujuan atau nama.',
  'my.rooms.mine': 'Tempahan saya',
  'my.rooms.mine.empty': 'Tiada tempahan akan datang.',
  'nav.staff.detail': 'Butiran Staf',
  'nav.settings.roles.new': 'Peranan Baharu',
  'nav.settings.roles.edit': 'Sunting Peranan',
  'nav.settings.devices.edit': 'Tetapan Terminal',

  // -------------------------------------------------------------------------
  // Rangka aplikasi — sidebar, header, loceng amaran, sepanduk
  // -------------------------------------------------------------------------
  'shell.nav.aria': 'Navigasi utama',
  'shell.sidebar.open': 'Buka sidebar',
  'shell.sidebar.close': 'Tutup sidebar',
  'shell.sidebar.attention': 'Ada perkara perlu perhatian di dalam',
  'shell.sidebar.pending': '{count} menunggu kelulusan',

  'shell.skipLink': 'Terus ke kandungan',
  'shell.menu.open': 'Buka menu',
  'shell.menu.close': 'Tutup menu',
  'notFound.title': 'Halaman tidak dijumpai',
  'notFound.body': 'Alamat ini tidak wujud dalam sistem. Mungkin ia sudah dipindahkan atau salah taip.',
  'notFound.broken.title': 'Halaman ini gagal dipaparkan',
  'notFound.broken.body': 'Sesuatu tidak kena semasa memaparkan halaman ini. Cuba muat semula; jika berulang, beritahu pentadbir sistem.',
  'notFound.back': 'Kembali ke Utama',
  'shell.error.load': 'Gagal memuatkan data',

  'shell.drift.one': 'Jam terminal "{name}" tersasar {drift}',
  'shell.drift.many': '{count} terminal mempunyai jam tersasar',
  'shell.drift.consequence': 'Rekod yang direkod sekarang mewarisi kesilapan ini.',
  'shell.drift.forward': 'ke hadapan',
  'shell.drift.backward': 'ke belakang',
  'shell.offline.short': '{count} terminal offline',
  'shell.drift.short': '{count} jam terminal salah',
  'shell.offline':
    '{count} terminal offline: {names}. Imbasan semasa ini tidak akan diterima sehingga sambungan kembali.',

  'shell.alerts.none': 'Tiada amaran',
  'shell.alerts.aria': '{count} perkara perlu perhatian',
  'shell.alerts.title': 'Perlu perhatian',
  'shell.alerts.empty': 'Tiada apa yang perlu perhatian.',
  'shell.alerts.unreadable': 'Tidak dapat dibaca.',
  'shell.alert.deviceOffline.one': 'Satu terminal offline',
  'shell.alert.deviceOffline.many': '{count} terminal offline',
  'shell.alert.deviceOffline.detail': 'Scan semasa tidak diterima sehingga sambungan kembali: {devices}',
  'shell.alert.deviceDrift.one': 'Jam terminal tersasar',
  'shell.alert.deviceDrift.many': '{count} jam terminal tersasar',
  'shell.alert.deviceDrift.detail': 'Rekod yang dibuat sekarang mewarisi kesilapan ini. {devices}',
  'shell.alert.exceptions.title': '{count} pengecualian belum selesai',
  'shell.alert.exceptions.detail':
    'Hari yang enjin tidak dapat selesaikan. Setiap satu adalah gaji yang belum boleh dikira.',
  'shell.alert.leavePending.title': '{count} permohonan cuti menunggu',
  'shell.alert.leavePending.detail':
    'Cuti yang belum diluluskan tidak ditulis ke roster, jadi hari itu masih dikira sebagai kerja.',
  'shell.alert.biometrics.title': '{count} staf tanpa kredensial',
  'shell.alert.biometrics.detail': 'Ada dalam sistem tetapi tidak boleh scan pada mana-mana terminal.',
  'shell.alert.genderMissing.title': '{count} staf belum ada rekod jantina',
  'shell.alert.genderMissing.detail': 'Mereka belum boleh memohon {types} sehingga jantina direkodkan.',
  'shell.alert.checklist.title': '{count} tugasan senarai semak menunggu anda',
  'shell.alert.checklist.late': '{late} daripadanya sudah lewat tarikh akhir.',
  'shell.alert.checklist.detail': 'Tugasan mula atau berhenti kerja yang diberikan kepada anda.',
  'shell.alert.complaintNew.title': '{count} aduan baharu menunggu semakan',
  'shell.alert.complaintNew.detail': 'Aduan staf yang belum disemak oleh pengendali aduan.',
  'shell.alert.complaintUnhandled.title': '{count} aduan tiada pengendali yang boleh menyemaknya',
  'shell.alert.complaintUnhandled.detail': 'Lantik pengendali yang bukan orang yang diadu atau pengadu.',
  'shell.alert.certificateExpiring.title': '{count} sijil staf hampir tamat tempoh',
  'shell.alert.certificateExpiring.detail': 'Tamat dalam {days} hari akan datang.',
  'shell.alert.certificateMine.title': '{count} sijil anda hampir tamat tempoh',
  'shell.alert.certificateMine.detail': 'Semak tarikh tamat dan rancang latihan semula.',
  'shell.alert.recordsExpired.title': '{count} rekod staf telah tamat tempoh',
  'shell.alert.recordsExpired.detail': 'Pasport, permit, visa, tempoh percubaan atau insurans staf aktif.',
  'shell.alert.recordsExpiring.title': '{count} rekod staf hampir tamat tempoh',
  'shell.alert.recordsExpiring.detail': 'Tarikh tamat dalam tempoh peringatan yang ditetapkan.',
  'shell.alert.recordsMine.title': '{count} dokumen anda hampir atau telah tamat tempoh',
  'shell.alert.recordsMine.detail': 'Pasport, permit, visa atau insurans. Semak dalam Rekod Saya.',
  'shell.alert.assetsLeavers.title': '{count} aset syarikat belum dipulangkan oleh staf yang berhenti',
  'shell.alert.assetsLeavers.detail':
    'Staf tidak aktif atau dengan senarai semak berhenti kerja yang masih terbuka.',
  'shell.alert.announcements.title': '{count} pengumuman menunggu pengesahan anda',
  'shell.alert.announcements.detail': 'Baca dan tekan "Saya sudah baca".',
  'shell.alert.backupMissing.title': 'Tiada backup',
  'shell.alert.backupMissing.detail':
    'Pangkalan data ini satu-satunya tempat sejarah kehadiran wujud, dan ia yang mengira gaji.',
  'shell.alert.backupStale.title': 'Backup berumur {days} hari',
  'shell.alert.backupStale.detail':
    'Kalau pangkalan data hilang hari ini, itulah jumlah kerja yang hilang bersamanya.',
  'shell.alerts.note':
    'Ini keadaan semasa, bukan mesej. Tiada apa untuk ditanda sudah dibaca — satu item hilang bila keadaannya sudah tidak benar.',

  'shell.user.profile': 'Profil',
  'shell.user.signOut': 'Log Keluar',

  'shell.placeholder.body':
    'Skrin ini belum dibina. Struktur navigasi sudah disediakan supaya susunan boleh disemak dahulu.',

  /*
   * No `shell.planned.*` keys any more: every nav entry has a real screen, so
   * `PLACEHOLDER_ROUTES` is empty and nothing renders one.
   *
   * `PlaceholderPage` and `shell.placeholder.body` above stay. They are the mechanism for the
   * next agreed-but-unbuilt screen, and the reason it exists is worth keeping: twenty identical
   * placeholders make the rail unreviewable, so a placeholder states what the screen will hold
   * and which existing data it reads. Add a `plannedNoteKey` beside the nav entry to use it.
   */

  // -------------------------------------------------------------------------
  // Panel rekod — kongsi oleh setiap skrin senarai
  //
  // The widest coverage per label in the application: `RecordPanel` is the shell every
  // list screen is built from, so one entry here is one entry on twenty screens.
  // -------------------------------------------------------------------------
  'panel.search': 'Cari',
  'panel.reset': 'Reset',
  'panel.export': 'Export',

  /**
   * Date-range bounds.
   *
   * Their own labels rather than a copy per screen: every list with a date range uses these
   * two words, and they mean the same thing on all of them.
   */
  'filter.from': 'Dari',
  'filter.to': 'Hingga',
  /**
   * Column headers that every list screen has.
   *
   * Ten screens carry an actions column, a status column and a created column, and the
   * words mean the same thing on all of them. Registered per screen, a translator would be
   * asked for "Actions" ten times and could answer differently each time.
   */
  'panel.column.status': 'Status',
  'panel.column.created': 'Dicipta',
  'panel.column.actions': 'Tindakan',

  'panel.expand.open': 'Buka {label}',
  'panel.expand.close': 'Tutup {label}',
  'panel.footer.showing': 'Memaparkan {shown} daripada {total}',
  'panel.footer.readAt': 'dibaca',
  'panel.footer.perPage': 'Per halaman',
  'panel.footer.pages': 'Halaman',
  'panel.footer.previous': 'Sebelum',
  'panel.footer.next': 'Seterusnya',

  // -------------------------------------------------------------------------
  // Dialog
  // -------------------------------------------------------------------------
  'dialog.close': 'Tutup',
  'dialog.cancel': 'Batal',
  'dialog.save': 'Simpan',

  /**
   * The credential dialog every issued secret is shown in once.
   *
   * `recorded` is not "Tutup": closing that dialog is an acknowledgement that the value has been
   * kept, and it is the only chance to keep it. These were literals in the component.
   */
  'dialog.copy': 'Salin',
  'dialog.copyBoth': 'Salin kedua-duanya',
  'dialog.copied': 'Disalin',
  'dialog.recorded': 'Saya sudah rekod',

  // -------------------------------------------------------------------------
  // Perbendaharaan kata domain
  //
  // The stored enum values, in words. These are not screen chrome — they are the vocabulary
  // the records are written in, and the same value is rendered on the dashboard, in the
  // exception queue, in the monthly report and in the payroll preview.
  //
  // The maps in `lib/operations-api.ts` now hold these keys instead of the words. Before
  // that, the dashboard carried its own copy of the exception wording, which is exactly the
  // divergence a registry exists to stop.
  // -------------------------------------------------------------------------
  'exception.missing_check_out': 'Tiada scan keluar',
  'exception.missing_check_in': 'Tiada scan masuk',
  'exception.duplicate_scan': 'Scan berulang',
  'exception.unrecognised_face': 'Muka tidak dikenali',
  'exception.unknown_employee': 'ID terminal belum dipetakan',
  'exception.outside_roster': 'Scan di luar jadual',
  'exception.clock_drift': 'Jam terminal tersasar',
  'exception.outside_geofence': 'Di luar kawasan dibenarkan',

  'status.on_time': 'Tepat masa',
  'status.late': 'Lewat',
  'status.early_leave': 'Keluar awal',
  'status.absent': 'Tidak hadir',
  'status.incomplete': 'Tidak lengkap',
  'status.on_leave': 'Bercuti',
  'status.rest_day': 'Hari rehat',
  'status.holiday': 'Cuti umum',

  'leaveStatus.pending': 'Menunggu',
  'leaveStatus.approved': 'Diluluskan',
  'leaveStatus.rejected': 'Ditolak',
  'leaveStatus.cancelled': 'Dibatalkan',

  /**
   * Event codes this hardware emits.
   *
   * Major 5 carries both person authentications and door events, so the minor code is what
   * separates a punch from a door opening.
   */
  'event.5:38': 'Kad sah',
  'event.5:75': 'Muka dikenali',
  'event.5:76': 'Muka gagal dikenali',
  'event.5:113': 'Cap jari sah',
  'event.5:27': 'Butang keluar',
  'event.5:22': 'Pintu dibuka',
  'event.major.1': 'Penggera',
  'event.major.2': 'Pengecualian',
  'event.major.3': 'Operasi',
  'event.major.5': 'Event',

  /**
   * What an event means, decided by the driver that decoded it.
   *
   * Separate from the `event.5:NN` codes above, which are Hikvision's own numbering. A
   * terminal whose protocol has no two-level code renders these instead, so the log
   * describes what happened rather than leaving a blank where an ISAPI row shows a label.
   */
  'event.kind.identified': 'Dikenali',
  'event.kind.unrecognised': 'Gagal dikenali',
  'event.kind.other': 'Peristiwa lain',

  /**
   * Domain headings, one layer above the nav groups.
   *
   * Rendered by both the sidebar and the permission matrix, from one shared mapping, so the
   * role editor's sections cannot disagree with the rail the role grants access to.
   *
   * Uppercase is applied in `className`, not here — `.toUpperCase()` is not safe in every
   * language, and these are the headings a translator reads while working.
   */
  'nav.domain.operations': 'Harian',
  'nav.domain.humanResources': 'Staf & Gaji',
  'nav.domain.system': 'Pengurusan',

  /** Scan direction and the dedup marker, shown as badges on three screens. */
  'scan.in': 'MASUK',
  'scan.out': 'KELUAR',
  'scan.undecided': 'BELUM DITENTUKAN',
  'scan.suppressed': 'PENDUA DITAPIS',

  /** Terminal reachability, shown as badges on the dashboard and the device list. */
  'device.status.online': 'ONLINE',
  'device.status.degraded': 'BERMASALAH',
  'device.status.offline': 'OFFLINE',
  'device.status.unknown': 'BELUM DIPERIKSA',

  /**
   * Manufacturer and transport, shown wherever a terminal is listed or configured.
   *
   * Proper nouns, so they are not translated — but they are registered rather than written as
   * literals, because the screens that show them would otherwise each hold their own copy and
   * the casing would drift between them.
   */
  'device.vendor.hikvision': 'Hikvision',
  'device.vendor.zkteco': 'ZKTeco',
  'device.vendor.dahua': 'Dahua',
  'device.protocol.isapi': 'ISAPI',
  'device.protocol.ta-push': 'TA Push (ADMS)',
  'device.protocol.dahua-cgi': 'CGI',

  /** Which side opens the connection. Decides whether a remote site needs a VPN. */
  'device.reach.inbound': 'PELAYAN MENGHUBUNGI',
  'device.reach.outbound': 'TERMINAL MENGHUBUNGI',

  // -------------------------------------------------------------------------
  // Dashboard
  // -------------------------------------------------------------------------
  'dashboard.empty': 'Tiada data untuk dipaparkan.',
  'dashboard.noAccess': 'Papan pemuka hanya untuk akaun pentadbir. Profil anda boleh dibuka dari menu avatar di penjuru kanan atas.',
  'dashboard.stat.present': 'Hadir',
  'dashboard.stat.present.hint': 'daripada {total} staf aktif',
  'dashboard.stat.late': 'Lewat',
  'dashboard.stat.absent': 'Tidak Hadir',
  'dashboard.stat.onLeave': 'Bercuti',
  'dashboard.stat.noBiometrics': 'Tiada Biometrik',
  'dashboard.stat.noBiometrics.hint': 'tidak boleh mengimbas sama sekali',

  'dashboard.scans.title': 'Imbasan Hari Ini',
  'dashboard.scans.none': 'Belum ada imbasan hari ini',
  'dashboard.scans.count': '{count} imbasan terkini',
  'dashboard.scans.subtitle':
    'Pendua yang ditapis turut dipaparkan supaya paparan ini tidak bercanggah dengan log terminal.',
  'dashboard.scans.monitor': 'Siapa Masuk Hari Ini',
  'dashboard.scans.empty': 'Belum ada imbasan direkodkan hari ini.',
  'dashboard.scans.column.time': 'Masa',
  'dashboard.scans.column.staff': 'Staf',
  'dashboard.scans.column.terminal': 'Terminal',
  'dashboard.scans.column.status': 'Status',

  'dashboard.exceptions.title': 'Rekod Bermasalah',
  'dashboard.exceptions.none': 'Tiada rekod bermasalah',
  'dashboard.exceptions.count': '{count} perlu semakan',
  'dashboard.exceptions.open': 'Buka barisan',
  'dashboard.exceptions.clear': 'Tiada pengecualian menunggu semakan.',

  'dashboard.devices.title': 'Terminal',
  'dashboard.devices.count': '{count} terminal',
  /**
   * What the bar beside each terminal is a ratio of, which is not how full the unit is.
   *
   * It said "kapasiti muka", and the number it drew was `_count.enrolments` over
   * `Device.faceCapacity` — this system's own enrolment rows against a ceiling of mixed
   * provenance. The numerator is certainly not from the terminal. The denominator is read from the
   * unit where the protocol publishes one and a datasheet constant where it does not: the ZKTeco
   * driver answers `readCapacity` from `SENSEFACE_3A`, while ISAPI reads `FDRecordDataMaxNum`, and
   * a row nothing has probed still holds the schema default. Drawing that as a fill level told an
   * operator how full a box was.
   *
   * The pair is still worth drawing, because it is exactly what `assertCapacity` in
   * `staff/sync.ts` compares to refuse the next enrolment. So it is named as the limit it is —
   * the one this system enforces, which is the claim that holds whichever protocol the row is.
   */
  'dashboard.devices.subtitle':
    'Pendaftaran yang sistem ini rekodkan terhadap had yang ia kuatkuasakan bagi setiap terminal, dan sasaran jam. Had itulah yang menolak pendaftaran seterusnya apabila dicapai, jadi ia dilukis di sini dan bukan ditemui ketika pendaftaran gagal.',
  'dashboard.devices.manage': 'Urus terminal',
  'dashboard.devices.empty': 'Belum ada terminal berdaftar.',
  'dashboard.devices.column.name': 'Nama',
  'dashboard.devices.column.host': 'Alamat',
  'dashboard.devices.column.status': 'Status',
  'dashboard.devices.column.capacity': 'Didaftar / had',
  'dashboard.devices.column.clock': 'Jam',
  'dashboard.devices.column.serial': 'Serial',
  'dashboard.devices.clock.exact': 'Tepat',
  'dashboard.devices.clock.exactManual': 'Tepat (manual)',
  /**
   * The bar's accessible name, which was `'{percent}% penuh'`.
   *
   * "Full" is the claim that cannot be made: nothing here read the unit. The reader gets both
   * numbers and what the percentage is of, because a bar is an image and this sentence is the
   * only thing a screen reader has.
   */
  'dashboard.devices.capacity.aria':
    '{enrolled} didaftar daripada had {capacity} — {percent}% daripada had yang sistem ini kuatkuasakan',

  // -------------------------------------------------------------------------
  // Kehadiran › Pengecualian
  // -------------------------------------------------------------------------
  'exceptions.title': 'Rekod Bermasalah',
  'exceptions.subtitle':
    'Perkara yang enjin tidak dapat selesaikan sendiri dan memerlukan semakan manusia.',
  'exceptions.none': 'Tiada pengecualian terbuka',
  'exceptions.outstanding': '{count} pengecualian belum diselesaikan',
  'exceptions.section.subtitle':
    'Setiap satu ditutup dengan sebab bertulis, kerana itulah yang menjawab pertikaian gaji kemudian.',
  'exceptions.error.load': 'Gagal memuatkan pengecualian',
  'exceptions.empty': 'Tiada pengecualian dalam julat ini.',

  'exceptions.search': 'Cari nama atau no. staf…',
  'exceptions.filter.allTerminals': 'Semua terminal',
  /** The status badge beside `exceptions.row.done`. */
  'exceptions.status.open': 'TERBUKA',
  'exceptions.filter.allStatuses': 'Semua status',
  'exceptions.filter.open': 'Belum diselesaikan',
  'exceptions.filter.resolved': 'Sudah diselesaikan',

  'exceptions.column.kind': 'Jenis',
  'exceptions.column.staff': 'Staf',
  'exceptions.column.terminal': 'Terminal',
  'exceptions.column.occurred': 'Berlaku',
  'exceptions.column.detail': 'Butiran',

  'exceptions.row.unmapped': 'tiada staf dipetakan',
  'exceptions.row.resolve': 'Selesaikan dengan sebab',
  'exceptions.row.done': 'SELESAI',
  'exceptions.row.expand': 'butiran pengecualian',

  'exceptions.detail.kind': 'Jenis',
  'exceptions.detail.internalCode': 'Kod dalaman',
  'exceptions.detail.workDate': 'Tarikh kerja',
  'exceptions.detail.occurred': 'Berlaku',
  'exceptions.detail.terminal': 'Terminal',
  'exceptions.detail.rawEvent': 'Log scan mentah',
  'exceptions.detail.rawEvent.none': 'Tiada',
  'exceptions.detail.heading': 'Butiran',
  'exceptions.text.missingCheckOut': 'Blok {block}: scan masuk {time} tanpa scan keluar',
  'exceptions.text.outsideRoster': 'Scan diterima tetapi tiada shift atau pola kerja untuk hari ini',
  'exceptions.text.unrecognisedFace': 'Terminal "{terminal}" gagal mengenali muka',
  'exceptions.text.unknownEmployee': 'ID "{id}" pada terminal "{terminal}" belum dipetakan ke Direktori Staf',
  'exceptions.text.unknownEmployeeNamed':
    'ID "{id}" pada terminal "{terminal}" belum dipetakan ke Direktori Staf (nama di terminal: {name})',
  'exceptions.detail.resolvedAt': 'Diselesaikan {when} — {note}',

  /*
   * Payslip lines as the payroll run words them (`packages/shared/src/payslip-line.ts`). Each must
   * render back to exactly the text the run stores, so a Malay slip does not change.
   */
  'pay.slipText.basic': 'Gaji asas',
  'pay.slipText.overtime': 'Kerja lebih masa diluluskan ({hours} jam)',
  'pay.slipText.overtimeRules': 'Kerja lebih masa diluluskan ({counted} jam ikut peraturan; {approved} jam diluluskan)',
  'pay.slipText.overtimeMidnight': 'Kerja lebih masa selepas tengah malam ({hours} jam)',
  'pay.slipText.overtimeMidnightRate': 'Kerja lebih masa selepas tengah malam ({hours} jam, {rate}×)',
  'pay.slipText.epfEmployee': 'KWSP (pekerja)',
  'pay.slipText.socsoEmployee': 'PERKESO (pekerja)',
  'pay.slipText.eisEmployee': 'SIP (pekerja)',
  'pay.slipText.lindungEmployee': 'LINDUNG 24 Jam (pekerja)',
  'pay.slipText.attendanceBoth': 'Potongan kehadiran ({days} hari tidak hadir, {minutes} minit lewat)',
  'pay.slipText.attendanceAbsent': 'Potongan kehadiran ({days} hari tidak hadir)',
  'pay.slipText.attendanceLate': 'Potongan kehadiran ({minutes} minit lewat)',
  'pay.slipText.unpaidLeave': 'Potongan cuti tanpa gaji ({days} hari: RM{basic} ÷ {divisor} × {times})',
  'pay.slipText.claim': 'Tuntutan {number}: {type}',
  'pay.slipText.expense': 'Perbelanjaan {number}: {category}',
  'pay.slipText.allowanceDays': '{name} ({count} hari × RM{rate})',
  'exceptions.detail.noReason': 'tiada sebab direkodkan',
  'exceptions.detail.unmappedWarning':
    'ID terminal ini belum dipetakan kepada sesiapa, jadi kehadiran orang itu tidak direkodkan. Selesaikan di Staf › Daftar Muka & Kad › Pemetaan ID — menutupnya di sini hanya menyembunyikan amaran, bukan membetulkan puncanya.',

  'exceptions.resolve.note': 'Sebab penyelesaian',
  'exceptions.resolve.placeholder':
    'Wajib. Rekod ini akan menjadi bukti jika kehadiran dipertikaikan.',
  'exceptions.resolve.submit': 'Selesaikan',
  'exceptions.resolve.done': 'Pengecualian {kind} bagi {name} diselesaikan.',
  'exceptions.resolve.error': 'Gagal menyimpan',
  'exceptions.resolve.preset.forgotOut': 'Staf lupa scan keluar, dikonfirmasi oleh penyelia',
  'exceptions.resolve.preset.fieldWork': 'Staf keluar tugas luar, tiada scan',
  'exceptions.resolve.preset.notStaff': 'Bukan staf, tiada tindakan diperlukan',
  'exceptions.resolve.preset.fixedManually': 'Sudah diperbetulkan secara manual',

  // -------------------------------------------------------------------------
  // Kehadiran › Rekod Kehadiran
  // -------------------------------------------------------------------------
  'records.title': 'Rekod Kehadiran',
  'records.subtitle':
    'Kehadiran seperti yang dikira oleh enjin. Setiap baris boleh dibina semula daripada log scan mentah.',
  'records.count': '{count} rekod',
  'records.range': '{from} hingga {to}',
  'records.recompute': 'Kira semula julat ini',
  'records.error.load': 'Gagal memuatkan rekod',
  'records.error.recompute': 'Kira semula gagal',
  'records.recompute.done':
    '{records} rekod dibina semula untuk {staff} staf, {exceptions} pengecualian dikemukakan.',
  'records.empty': 'Tiada rekod dalam julat ini. Jalankan kira semula jika scan sudah masuk.',
  'records.search': 'Cari nama atau no. staf…',

  'records.column.date': 'Tarikh',
  'records.column.staff': 'Staf',
  'records.column.shift': 'Shift',
  'records.column.scheduled': 'Jadual',
  'records.column.in': 'Masuk',
  'records.column.out': 'Keluar',
  'records.column.late': 'Lewat',
  'records.column.worked': 'Bekerja',
  'records.column.status': 'Status',

  'records.row.defaultShift': 'lalai',
  'records.row.working': 'sedang bekerja',
  'error.forbidden.permission': 'Peranan anda tiada kebenaran "{action}" untuk {screen}',
  'error.forbidden.anyScreen': 'Peranan anda tiada kebenaran "{action}" untuk mana-mana skrin berkenaan',
  'error.forbidden.default': 'Tiada kebenaran untuk tindakan ini',
  'error.unauthorized.default': 'Sesi tidak sah atau telah tamat',
  'error.approval.ownRequest':
    'Anda tidak boleh memutuskan permohonan anda sendiri. Pelulus lain perlu memutuskannya; batalkan permohonan ini jika ia tidak lagi diperlukan.',
  'error.approval.ownJustification':
    'Anda tidak boleh memutuskan justifikasi anda sendiri. Pelulus lain perlu memutuskannya.',
  'error.approval.ownRecord':
    'Anda tidak boleh memutuskan rekod tentang diri anda sendiri. Pegawai lain yang ada kebenaran perlu memutuskannya.',
  'records.row.blocks': '{count} blok',
  'records.row.expand': 'butiran rekod',
  'pay.settings.group.attendance': 'Potongan kehadiran',
  'pay.settings.attendance.note': 'Dimatikan secara lalai. Hidupkan hanya jika polisi majikan memang memotong gaji untuk tidak hadir atau lewat.',
  'pay.settings.deductAbsent': 'Potong gaji untuk hari tidak hadir',
  'pay.settings.deductAbsent.hint': 'Setiap hari berstatus Tidak Hadir dipotong sehari gaji asas. Hari bercuti yang diluluskan tidak dikira.',
  'pay.settings.deductLate': 'Potong gaji untuk minit lewat',
  'pay.settings.deductLate.hint': 'Jumlah minit lewat dalam tempoh itu dipotong mengikut kadar seminit. Tempoh ihsan syif sudah ditolak sebelum minit dikira.',
  'pay.settings.dayDivisor': 'Pembahagi hari',
  'pay.settings.dayDivisor.hint': 'Gaji asas sebulan dibahagi dengan nombor ini untuk mendapat gaji sehari. Akta Kerja menggunakan 26.',
  'pay.settings.hoursPerDay': 'Jam bekerja sehari',
  'pay.settings.hoursPerDay.hint': 'Digunakan untuk menukar gaji sehari kepada gaji seminit.',
  'pay.settings.caveat.attendance': 'Potongan ini ditolak selepas caruman berkanun dan tidak mengurangkan upah yang digunakan untuk mengira KWSP, PERKESO dan SIP. Sahkan dengan akauntan anda sama ada itu betul untuk organisasi ini. Jumlahnya masih boleh diubah pada setiap slip gaji sebelum diluluskan.',
  'pay.settings.fault.dayDivisor': 'Pembahagi hari mesti antara 1 dan 31.',
  'pay.settings.fault.hoursPerDay': 'Jam bekerja sehari mesti antara 1 dan 24.',
  'leave.document.title': 'Dokumen sokongan',
  'leave.document.view': 'Lihat dokumen',
  'leave.document.missing': 'Tiada dilampirkan',
  'leave.document.missing.required': 'Belum dilampirkan. Jenis cuti ini tidak boleh diluluskan tanpanya.',
  'leave.document.attach': 'Lampirkan fail',
  'leave.document.replace': 'Ganti fail',
  'leave.document.uploading': 'Memuat naik…',
  'exceptions.fix.addScan': 'Tambah imbasan yang tertinggal',
  'exceptions.fix.mapping': 'Petakan ID terminal ini',
  'exceptions.fix.enrol': 'Daftar wajah staf',
  'exceptions.fix.roster': 'Buka jadual bertugas',
  'exceptions.fix.clock': 'Semak jam terminal',
  'setup.title': 'Mula di sini',
  'setup.subtitle': 'Sistem ini disediakan mengikut urutan. Setiap langkah bergantung pada langkah sebelumnya.',
  'setup.progress': '{done} daripada {total} siap',
  'setup.next': 'Seterusnya',
  'setup.hide': 'Sembunyikan',
  'setup.hide.hint': 'Sembunyikan senarai ini di pelayar ini. Ia muncul semula apabila ada langkah yang belum siap bertambah.',
  'setup.organisation': 'Lokasi dan jabatan',
  'setup.organisation.why': 'Tempat staf bekerja dan unit mereka. Staf dan terminal merujuk kepada kedua-duanya.',
  'setup.organisation.partial': '{count} lokasi, {total} jabatan. Kedua-duanya diperlukan.',
  'setup.organisation.done': '{count} lokasi, {total} jabatan.',
  'setup.staff': 'Staf',
  'setup.staff.why': 'Tambah staf satu per satu atau import daripada fail.',
  'setup.staff.partial': '{count} staf.',
  'setup.staff.done': '{count} staf aktif.',
  'setup.terminals': 'Terminal',
  'setup.terminals.why': 'Sambungkan terminal kehadiran supaya imbasan sampai ke sistem.',
  'setup.terminals.partial': '{count} terminal.',
  'setup.terminals.done': '{count} terminal disambungkan.',
  'setup.mapping': 'ID terminal bagi setiap staf',
  'setup.mapping.why': 'Tanpa ini, imbasan seseorang tidak dapat dikaitkan dengan rekod stafnya dan tiada kehadiran dikira.',
  'setup.mapping.partial': '{count} daripada {total} staf dipetakan. Yang lain tidak akan mendapat rekod walaupun mengimbas.',
  'setup.mapping.done': 'Semua {total} staf dipetakan.',
  'setup.schedule': 'Waktu kerja',
  'setup.schedule.why': 'Tetapkan syif atau pola kerja supaya sistem tahu bila seseorang lewat atau tidak hadir.',
  'setup.schedule.partial': '{count} daripada {total} staf ada waktu kerja. Yang lain tidak dapat dinilai lewat atau tidak hadir.',
  'setup.schedule.done': 'Semua {total} staf ada waktu kerja.',
  'setup.scans': 'Imbasan pertama',
  'setup.scans.why': 'Imbas di terminal dan lihat ia muncul di Kehadiran › Siapa Masuk Hari Ini.',
  'setup.scans.partial': '{count} imbasan diterima.',
  'setup.scans.done': '{count} imbasan diterima.',
  'setup.exceptions': 'Selesaikan perkara yang perlu tindakan',
  'setup.exceptions.why': 'Selepas imbasan mula masuk, apa-apa yang sistem tidak dapat selesaikan sendiri muncul di sini.',
  'setup.exceptions.partial': '{count} perkara menunggu semakan.',
  'setup.exceptions.done': 'Tiada yang menunggu.',
  'monitor.tab.people': 'Siapa hari ini',
  'monitor.tab.scans': 'Imbasan langsung',
  'today.expected': '{count} orang dijangka hari ini',
  'today.subtitle': 'Dikemas kini setiap kali ada imbasan baharu.',
  'today.off': '{count} orang bercuti atau rehat hari ini dan tidak dikira.',
  'today.holiday': 'Hari ini cuti umum: {name}. Tiada sesiapa dijangka; hanya yang mengimbas dipaparkan.',
  'today.chip.notArrived': 'Belum sampai',
  'today.chip.in': 'Sudah masuk',
  'today.chip.out': 'Sudah keluar',
  'today.search': 'Cari nama atau no. staf…',
  'today.error': 'Senarai hari ini tidak dapat dimuatkan.',
  'today.empty.notArrived': 'Semua yang dijangka sudah mengimbas.',
  'today.empty.other': 'Tiada sesiapa dalam senarai ini lagi.',
  'today.column.staff': 'Staf',
  'today.column.department': 'Jabatan',
  'today.column.start': 'Mula',
  'today.column.in': 'Masuk',
  'today.column.out': 'Keluar',
  'today.column.note': 'Catatan',
  'today.overdue': 'Lewat {duration}',
  'today.notYetDue': 'Belum waktu mula',
  'today.scans': '{count} imbasan',
  'correction.title': 'Betulkan kehadiran',
  'correction.error': 'Tidak dapat memuatkan atau menyimpan pembetulan.',
  'correction.locked': 'Tarikh ini berada dalam tempoh gaji "{period}" yang sudah diluluskan, jadi rekodnya tidak boleh diubah lagi.',
  'correction.summary.in': 'Masuk',
  'correction.summary.out': 'Keluar',
  'correction.summary.status': 'Status',
  'correction.summary.none': 'Tiada rekod',
  'correction.scans.title': 'Imbasan pada hari ini',
  'correction.scans.none': 'Tiada imbasan direkodkan untuk hari ini.',
  'correction.source.manual': 'Ditambah manual',
  'correction.source.terminal': 'Terminal',
  'correction.state.excluded': 'Dikecualikan',
  'correction.state.duplicate': 'Ulangan',
  'correction.action.exclude': 'Kecualikan',
  'correction.action.restore': 'Pulihkan',
  'correction.confirm.exclude': 'Imbasan {time} tidak akan dikira lagi. Ia kekal dalam senarai dan boleh dipulihkan.',
  'correction.confirm.restore': 'Imbasan {time} akan dikira semula.',
  'correction.reason': 'Sebab',
  'correction.reason.hint': 'Wajib. Inilah yang dibaca jika rekod ini dipertikaikan kemudian.',
  'correction.cancel': 'Batal',
  'correction.close': 'Tutup',
  'correction.add.title': 'Tambah imbasan yang tidak direkodkan',
  'correction.add.time': 'Masa',
  'correction.add.nextDay': 'Imbasan ini pada hari berikutnya (keluar syif malam)',
  'correction.add.submit': 'Tambah imbasan',
  'correction.readOnly': 'Peranan anda boleh melihat imbasan ini tetapi tidak boleh membetulkannya.',
  'records.action.correct': 'Betulkan',
  'records.row.adjusted': 'Dilaraskan',

  'records.detail.shift': 'Shift',
  'records.detail.defaultPattern': 'Pola lalai',
  'records.detail.pattern': 'Pola kerja: {name}',
  'records.detail.earlyLeave': 'Keluar awal',
  'records.detail.overtime': 'Kerja lebih masa',
  'records.detail.origin': 'Sumber',
  /** `attendance_records.origin`. Shown as words: the raw value read `auto` on the screen. */
  'records.origin.auto': 'Dikira enjin',
  'records.origin.manual': 'Dimasukkan manual',
  'records.origin.adjusted': 'Dilaraskan',
  'records.detail.calculatedAt': 'Dikira pada',
  'records.detail.recordId': 'ID rekod',

  'records.block.column.block': 'Blok',
  'records.block.column.scheduled': 'Dijadualkan',
  'records.block.column.in': 'Masuk',
  'records.block.column.out': 'Keluar',
  'records.block.column.late': 'Lewat',
  'records.block.column.worked': 'Bekerja',

  'records.incomplete.note':
    'Hari ini tidak lengkap — biasanya imbasan keluar yang tiada. Semak Log Imbasan sebelum membetulkan: rekod ini dijana, jadi membetulkan puncanya dan mengira semula lebih tepat daripada menyunting hasilnya.',

  // -------------------------------------------------------------------------
  // Kehadiran › Monitor Hari Ini
  // -------------------------------------------------------------------------
  'monitor.title': 'Siapa Masuk Hari Ini',
  'monitor.subtitle':
    'Imbasan hari ini, dan yang baharu sebaik terminal melaporkannya. Rekod kekal disimpan dalam Log Imbasan walaupun sambungan terputus.',
  /** The heading is the count. `recent` once today goes back further than the list holds. */
  'monitor.count': '{count} imbasan hari ini',
  'monitor.count.recent': '{count} imbasan terkini hari ini',
  'monitor.connected': 'Bersambung',
  'monitor.disconnected': 'Sambungan terputus',
  'monitor.connected.hint': 'Imbasan baharu muncul di atas sebaik terminal melaporkannya.',
  'monitor.disconnected.hint':
    'Pelayar akan mencuba semula sendiri, dan imbasan yang terlepas dimuatkan semula bila ia bersambung. Tiada rekod hilang.',
  'monitor.waiting': 'menunggu imbasan',
  'monitor.lastAt': 'terakhir {time}',
  'monitor.error.load': 'Gagal memuatkan imbasan hari ini',
  /** Why a scan did not become anybody's punch. The server sends the code, never the words. */
  'monitor.problem.unrecognisedFace': 'Muka tidak dikenali',
  'monitor.problem.unmappedId': 'ID terminal belum dipetakan',

  'monitor.chip.accepted': 'Diterima',
  'monitor.chip.suppressed': 'Pendua',
  'monitor.chip.problem': 'Perlu perhatian',

  'monitor.idle': 'Menunggu imbasan. Berdiri depan terminal untuk menguji.',
  'monitor.empty': 'Tiada imbasan sepadan dengan penapis ini.',

  'monitor.column.time': 'Masa',
  'monitor.column.staff': 'Staf',
  'monitor.column.terminal': 'Terminal',
  'monitor.column.method': 'Cara',
  'monitor.column.outcome': 'Keputusan',

  'monitor.row.unknown': 'Tidak dikenali',
  'monitor.row.unmapped': 'ID terminal {employeeNo}, belum dipetakan',
  'monitor.row.recorded': 'DIREKOD',
  'monitor.row.expand': 'butiran imbasan',

  'monitor.detail.fullTime': 'Masa penuh',
  'monitor.detail.serial': 'Serial terminal',
  'monitor.detail.eventKey': 'Kunci event',
  'monitor.detail.rawEventId': 'ID event mentah',
  'monitor.detail.terminalId': 'ID di terminal',
  'monitor.detail.punch': 'Punch',
  'monitor.detail.punch.none': 'Tiada punch dijana',
  'monitor.detail.direction': 'Arah',
  'monitor.detail.unmappedWarning':
    'ID {employeeNo} pada {device} belum dipetakan kepada sesiapa, jadi kehadiran orang ini tidak direkodkan. Selesaikan di Staf › Daftar Muka & Kad › Pemetaan ID.',
  'monitor.detail.noPunchWarning':
    'Imbasan ini tidak menjadi punch. Semak Rekod Bermasalah untuk butirannya.',

  /** Verification method, shared with the raw scan log. */
  'method.face': 'Muka',
  'method.fingerprint': 'Cap jari',
  'method.card': 'Kad',
  'method.password': 'PIN',
  'method.unknown': 'Tidak diketahui',

  /**
   * Where a punch came from.
   *
   * Recorded rather than inferred: a terminal scan proves physical presence at a door, an
   * app check-in proves only that a token was held. Naming them differently on screen is
   * what keeps somebody from reading the two as the same evidence.
   */
  'punchSource.terminal': 'Terminal',
  'punchSource.app': 'App',
  'punchSource.manual': 'Manual',

  // -------------------------------------------------------------------------
  // Kehadiran › Log Scan Mentah
  // -------------------------------------------------------------------------
  'rawlog.title': 'Log Imbasan',
  'rawlog.subtitle':
    'Log terminal seperti yang dilaporkan. Tidak pernah disunting — inilah yang menjadi bukti apabila rekod kehadiran dipertikaikan.',
  'rawlog.count': '{count} event',
  'rawlog.section.subtitle':
    'Push adalah penghantaran realtime dari terminal; pull adalah pas penyelarasan yang menangkap apa yang push terlepas.',
  'rawlog.error.load': 'Gagal memuatkan log',
  'rawlog.empty': 'Tiada event dalam julat ini.',
  'rawlog.search': 'Cari ID atau nama di terminal…',

  'rawlog.chip.push': 'Push',
  'rawlog.chip.pull': 'Pull',
  'rawlog.filter.allDevices': 'Semua terminal',
  'rawlog.filter.allCategories': 'Semua kategori',


  'rawlog.column.serial': 'Serial',
  'rawlog.column.deviceTime': 'Masa terminal',
  'rawlog.column.event': 'Event',
  'rawlog.column.terminalId': 'ID terminal',
  'rawlog.column.terminalName': 'Nama di terminal',
  'rawlog.column.terminal': 'Terminal',
  'rawlog.column.punch': 'Punch',

  'rawlog.row.drift': 'jam {drift}s',
  'rawlog.row.noPunch': 'tiada',
  'rawlog.row.recorded': 'DIREKOD',
  'rawlog.row.picture': 'Lihat gambar yang dirakam',
  'rawlog.row.expand': 'butiran event',

  'rawlog.detail.serial': 'Serial terminal',
  'rawlog.detail.eventKey': 'Kunci event',
  'rawlog.detail.eventCode': 'Kod event',
  'rawlog.detail.verifyMode': 'Cara pengesahan',
  'rawlog.detail.cardNo': 'No. kad',
  'rawlog.detail.door': 'Pintu',
  'rawlog.detail.mask': 'Pelitup muka',
  /** The terminal's mask verdict, as words: the raw value used to print here. */
  'rawlog.mask.yes': 'Memakai',
  'rawlog.mask.no': 'Tidak memakai',
  'rawlog.mask.unknown': 'Tidak diketahui',
  'rawlog.detail.arrivedVia': 'Sampai melalui',
  'rawlog.detail.receivedAt': 'Diterima pelayan',
  'rawlog.detail.drift': 'Sasaran jam terminal',
  'rawlog.detail.drift.unmeasured': 'Tidak diukur',
  'rawlog.detail.eventId': 'ID event',
  'rawlog.detail.suppressed':
    'Punch #{punch} ditapis sebagai pendua — scan lain terlalu hampir dengan yang ini.',
  'rawlog.detail.recorded': 'Direkod sebagai punch #{punch}, arah "{direction}".',
  'rawlog.detail.noPunchWarning':
    'Event ini tidak menjadi punch. Punca biasa: ID terminal belum dipetakan kepada sesiapa, atau kod event ini bukan pengesahan orang (contohnya pintu dibuka).',

  'rawlog.picture.title': 'Gambar event #{serial}',
  'rawlog.picture.alt': 'Gambar yang dirakam terminal untuk event {serial}',
  'rawlog.picture.note':
    'Gambar disimpan pada terminal, bukan pada pelayan ini. Terminal menulis gantinya bila ruangnya penuh, jadi gambar lama akan hilang walaupun log eventnya kekal.',

  /**
   * Report builder status options.
   *
   * The rest of this screen is registered with the report screens; these two live here
   * because the option list is built from the same helper as the shared status vocabulary.
   */
  'builder.status.open': 'Belum selesai',
  'builder.status.resolved': 'Sudah selesai',

  // -------------------------------------------------------------------------
  // Staf › Direktori Staf
  // -------------------------------------------------------------------------
  'staff.title': 'Senarai Staf',
  'staff.subtitle':
    'Rekod staf dan keupayaan mereka untuk scan. Menyahaktifkan seseorang membuangnya dari terminal tetapi mengekalkan rekod kehadirannya.',

  /**
   * The directory's own tab strip.
   *
   * `staff.*` and not `terminalRoster.*`, because the strip names both halves of this screen and
   * only one of them is the terminal reading. A translator who opens the roster group to work on
   * the reading should not have to decide what the tab holding the staff list is called.
   *
   * Separate from `staff.view.tab.*`, which is the bar on one person's detail page. Same screen
   * family, different bar — one key for both would mean renaming a tab here renames one there.
   */
  'staff.tabs.aria': 'Bahagian direktori staf',
  'staff.tab.directory': 'Direktori',
  'staff.tab.terminal': 'Dari Terminal',

  'staff.count': '{count} staf',
  'staff.section.subtitle':
    'Staf boleh wujud pada terminal tanpa muka, cap jari atau kad — dalam keadaan itu mereka tidak boleh scan sama sekali dan tiada apa yang melaporkan ralat.',
  'staff.add': 'Tambah Staf',
  'staff.error.load': 'Gagal memuatkan senarai staf',
  'staff.empty': 'Tiada staf sepadan dengan penapis ini.',
  'staff.search': 'Cari nama atau no. staf…',

  'staff.chip.noBiometrics': 'Tiada biometrik',
  'staff.chip.noGender': 'Tiada jantina',
  'offer.title': 'Surat Tawaran',
  'offer.subtitle': 'Sediakan surat tawaran, hantar kepada calon, dan lihat jawapan mereka.',
  'offer.count': '{count} surat',
  'offer.action.new': 'Surat baharu',
  'offer.search': 'Cari nama, no. surat atau jawatan',
  'offer.empty': 'Belum ada surat tawaran.',
  'offer.column.letterNo': 'No. Surat',
  'offer.column.candidate': 'Calon',
  'offer.column.position': 'Jawatan',
  'offer.column.salary': 'Gaji ditawar',
  'offer.column.start': 'Tarikh mula',
  'offer.column.expires': 'Tarikh luput',
  'offer.status.draft': 'Draf',
  'offer.status.sent': 'Dihantar',
  'offer.status.accepted': 'Diterima',
  'offer.status.declined': 'Ditolak',
  'offer.status.expired': 'Tamat tempoh',
  'offer.status.withdrawn': 'Ditarik balik',
  'offer.action.view': 'Lihat',
  'offer.form.create': 'Surat tawaran baharu',
  'offer.form.edit': 'Ubah draf {letterNo}',
  'offer.form.applicant': 'Pemohon (pilihan)',
  'offer.form.applicant.hint': 'Pilih pemohon untuk mengisi nama, emel dan jawatan secara automatik.',
  'offer.form.applicant.search': 'Cari nama atau no. pemohon',
  'offer.form.applicant.none': 'Tiada pemohon yang sepadan.',
  'offer.form.applicant.clear': 'Buang pilihan',
  'offer.form.name': 'Nama calon',
  'offer.form.email': 'Emel calon',
  'offer.form.email.hint': 'Diperlukan hanya jika surat dihantar melalui emel.',
  'offer.form.position': 'Jawatan',
  'offer.form.department': 'Jabatan',
  'offer.form.department.none': 'Tiada',
  'offer.form.salary': 'Gaji ditawar (RM sebulan)',
  'offer.form.start': 'Tarikh mula bertugas',
  'offer.form.expires': 'Tarikh luput tawaran',
  'offer.form.expires.hint': 'Pautan jawapan berhenti berfungsi selepas tarikh ini.',
  'offer.form.template': 'Templat',
  'offer.form.template.none': 'Templat standard',
  'offer.form.subject': 'Tajuk surat',
  'offer.form.body': 'Isi surat',
  'offer.form.placeholders': 'Ruang isian yang boleh digunakan (diisi daripada maklumat surat apabila dipapar):',
  'offer.notice.saved': 'Surat {letterNo} disimpan sebagai draf.',
  'offer.notice.updated': 'Draf {letterNo} dikemas kini.',
  'offer.notice.removed': 'Draf {letterNo} dipadam.',
  'offer.notice.sentEmail': 'Surat {letterNo} dihantar ke emel calon.',
  'offer.notice.sentManual': 'Surat {letterNo} ditanda sebagai dihantar. Salin pautan dan berikan kepada calon.',
  'offer.notice.withdrawn': 'Surat {letterNo} ditarik balik. Pautan calon tidak lagi berfungsi.',
  'offer.detail.title': 'Surat {letterNo}',
  'offer.detail.preview': 'Pratonton surat',
  'offer.detail.sentAt': 'Dihantar',
  'offer.detail.sentTo': 'Dihantar kepada',
  'offer.detail.sentManual': 'Pautan diberi sendiri oleh HR',
  'offer.detail.respondedAt': 'Dijawab',
  'offer.detail.note': 'Catatan',
  'offer.detail.applicant': 'Pemohon',
  'offer.detail.expiredNote': 'Tempoh tawaran sudah tamat tanpa jawapan.',
  'offer.action.pdf': 'PDF',
  'offer.action.edit': 'Ubah',
  'offer.action.send': 'Hantar',
  'offer.action.resend': 'Hantar semula',
  'offer.action.withdraw': 'Tarik balik',
  'offer.action.delete': 'Padam draf',
  'offer.send.title': 'Hantar surat {letterNo}',
  'offer.send.email': 'Hantar ke emel calon ({email})',
  'offer.send.email.missing': 'Hantar ke emel calon (tiada emel pada surat ini)',
  'offer.send.manual': 'Jana pautan untuk saya berikan sendiri (WhatsApp, cetak, dan lain-lain)',
  'offer.send.note': 'Emel hanya dihantar apabila anda menekan Hantar. Setiap kali surat dihantar, pautan yang lama berhenti berfungsi.',
  'offer.link.title': 'Pautan untuk calon',
  'offer.link.once': 'Pautan ini dipaparkan sekali sahaja dan tidak disimpan dalam sistem. Salin sekarang.',
  'offer.link.copy': 'Salin',
  'offer.link.copied': 'Disalin',
  'offer.withdraw.title': 'Tarik balik surat {letterNo}?',
  'offer.withdraw.body': 'Calon tidak lagi boleh menjawab melalui pautannya. Surat kekal sebagai rekod.',
  'offer.withdraw.reason': 'Sebab (pilihan)',
  'offer.delete.title': 'Padam draf {letterNo}?',
  'offer.delete.body': 'Draf ini belum dihantar, jadi tiada calon yang pernah melihatnya.',
  'offer.ph.candidateName': 'Nama calon',
  'offer.ph.position': 'Jawatan',
  'offer.ph.department': 'Jabatan',
  'offer.ph.salary': 'Gaji (RM)',
  'offer.ph.startDate': 'Tarikh mula',
  'offer.ph.expiresOn': 'Tarikh luput',
  'offer.ph.letterNo': 'No. surat',
  'offer.ph.letterDate': 'Tarikh surat',
  'offer.ph.organisation': 'Nama organisasi',
  'offer.templates.title': 'Templat Surat Tawaran',
  'offer.templates.subtitle': 'Kata-kata surat tawaran. Setiap surat menyimpan salinannya sendiri, jadi mengubah templat tidak mengubah surat yang sudah ditulis.',
  'offer.templates.count': '{count} templat',
  'offer.templates.new': 'Templat baharu',
  'offer.templates.empty': 'Belum ada templat. Surat baharu akan menggunakan templat standard.',
  'offer.templates.column.name': 'Nama',
  'offer.templates.column.subject': 'Tajuk',
  'offer.templates.column.updated': 'Dikemas kini',
  'offer.templates.active': 'Aktif',
  'offer.templates.inactive': 'Tidak aktif',
  'offer.templates.form.create': 'Templat surat tawaran baharu',
  'offer.templates.form.edit': 'Ubah templat',
  'offer.templates.form.name': 'Nama templat',
  'offer.templates.form.active': 'Boleh dipilih untuk surat baharu',
  'offer.templates.notice.saved': 'Templat "{name}" disimpan.',
  'offer.templates.notice.removed': 'Templat "{name}" dibuang.',
  'offer.templates.delete.title': 'Buang templat "{name}"?',
  'offer.templates.delete.body': 'Surat yang pernah menggunakan templat ini tidak berubah.',
  'offerPublic.title': 'Tawaran Jawatan',
  'offerPublic.loading': 'Memuatkan tawaran…',
  'offerPublic.invalid': 'Pautan ini tidak sah, atau telah diganti dengan pautan yang lebih baharu.',
  'offerPublic.withdrawn': 'Tawaran ini telah ditarik balik oleh majikan.',
  'offerPublic.expired': 'Tempoh untuk menjawab tawaran ini sudah tamat.',
  'offerPublic.accepted': 'Anda telah menerima tawaran ini. Terima kasih.',
  'offerPublic.declined': 'Anda telah menolak tawaran ini.',
  'offerPublic.contact': 'Sila hubungi Bahagian Sumber Manusia jika ada pertanyaan.',
  'offerPublic.position': 'Jawatan',
  'offerPublic.department': 'Jabatan',
  'offerPublic.salary': 'Gaji pokok sebulan',
  'offerPublic.start': 'Tarikh mula',
  'offerPublic.expires': 'Jawab sebelum atau pada',
  'offerPublic.pdf': 'Muat turun PDF',
  'offerPublic.answer.title': 'Jawapan anda',
  'offerPublic.answer.once': 'Jawapan hanya boleh dihantar sekali dan tidak boleh diubah melalui pautan ini.',
  'offerPublic.note': 'Catatan kepada HR (pilihan)',
  'offerPublic.accept': 'Terima tawaran',
  'offerPublic.decline': 'Tolak tawaran',
  'offerPublic.confirm.accept': 'Sahkan: anda mahu menerima tawaran ini?',
  'offerPublic.confirm.decline': 'Sahkan: anda mahu menolak tawaran ini?',
  'offerPublic.confirm.yes': 'Ya, hantar jawapan',
  'offerPublic.confirm.no': 'Batal',
  'offerPublic.ref': 'Rujukan {letterNo}',
  'offerPublic.error': 'Jawapan tidak dapat dihantar. Cuba lagi.',
  'checklist.title': 'Mula & Berhenti Kerja',
  'checklist.subtitle': 'Senarai semak untuk staf yang mula bekerja atau berhenti. Menyelesaikan senarai tidak menyahaktifkan staf dan tidak membuang apa-apa data.',
  'checklist.count': '{count} senarai',
  'checklist.action.start': 'Mula senarai semak',
  'checklist.search': 'Cari nama atau no. staf',
  'checklist.empty': 'Belum ada senarai semak.',
  'checklist.kind.onboarding': 'Mula kerja',
  'checklist.kind.offboarding': 'Berhenti kerja',
  'checklist.kind.all': 'Semua jenis',
  'checklist.status.open': 'Dibuka',
  'checklist.status.completed': 'Selesai',
  'checklist.status.cancelled': 'Dibatalkan',
  'checklist.chip.mine': 'Tugasan saya',
  'checklist.column.staff': 'Staf',
  'checklist.column.kind': 'Jenis',
  'checklist.column.list': 'Senarai',
  'checklist.column.date': 'Tarikh rujukan',
  'checklist.column.progress': 'Kemajuan',
  'checklist.overdue': '{count} lewat',
  'checklist.myPending': '{count} untuk anda',
  'checklist.start.title': 'Mula senarai semak',
  'checklist.start.staff': 'Staf',
  'checklist.start.staff.hint': 'Cari nama atau no. staf.',
  'checklist.start.template': 'Templat',
  'checklist.start.template.none': 'Belum ada templat aktif. Sediakan templat dahulu di tab Templat.',
  'checklist.start.date.onboarding': 'Tarikh mula bekerja',
  'checklist.start.date.offboarding': 'Hari terakhir bekerja',
  'checklist.start.date.hint': 'Tarikh akhir setiap tugasan dikira daripada tarikh ini.',
  'checklist.start.note': 'Catatan (pilihan)',
  'checklist.notice.started': 'Senarai semak dimulakan untuk {name}.',
  'checklist.notice.cancelled': 'Senarai semak dibatalkan. Rekodnya kekal.',
  'checklist.notice.removed': 'Senarai semak dipadam.',
  'checklist.detail.noDeactivate': 'Menyelesaikan senarai berhenti kerja tidak menyahaktifkan staf ini. Nyahaktifkan sendiri di Senarai Staf jika perlu.',
  'checklist.detail.inactive': 'Staf ini sudah tidak aktif.',
  'checklist.task.done': 'Selesai',
  'checklist.task.skip': 'Langkau',
  'checklist.task.reset': 'Buka semula',
  'checklist.task.status.pending': 'Belum',
  'checklist.task.status.done': 'Selesai',
  'checklist.task.status.skipped': 'Dilangkau',
  'checklist.task.assignee': 'Bertanggungjawab',
  'checklist.task.assignee.none': 'Belum ditetapkan',
  'checklist.task.due': 'Tarikh akhir',
  'checklist.task.overdue': 'Lewat',
  'checklist.task.note': 'Catatan',
  'checklist.task.saveNote': 'Simpan catatan',
  'checklist.task.add': 'Tambah tugasan',
  'checklist.task.title': 'Tugasan',
  'checklist.task.yours': 'Tugasan anda',
  'checklist.task.locked': 'Hanya orang bertanggungjawab, atau pengguna dengan kebenaran Ubah, boleh menanda tugasan ini.',
  'checklist.action.cancel': 'Batalkan senarai',
  'checklist.action.delete': 'Padam senarai',
  'checklist.cancel.title': 'Batalkan senarai semak ini?',
  'checklist.cancel.body': 'Tugasan yang belum selesai tidak perlu dibuat lagi. Rekod senarai ini kekal.',
  'checklist.delete.title': 'Padam senarai semak ini?',
  'checklist.delete.body': 'Hanya untuk senarai yang dimulakan tersilap. Tidak boleh jika ada tugasan yang sudah ditanda.',
  'checklist.templates.title': 'Templat Senarai Semak',
  'checklist.templates.subtitle': 'Senarai tugasan yang disediakan sekali dan disalin setiap kali senarai semak dimulakan.',
  'checklist.templates.count': '{count} templat',
  'checklist.templates.new': 'Templat baharu',
  'checklist.templates.empty': 'Belum ada templat.',
  'checklist.templates.column.name': 'Nama',
  'checklist.templates.column.kind': 'Jenis',
  'checklist.templates.column.items': 'Tugasan',
  'checklist.templates.form.create': 'Templat senarai semak baharu',
  'checklist.templates.form.edit': 'Ubah templat',
  'checklist.templates.form.name': 'Nama templat',
  'checklist.templates.form.kind': 'Jenis',
  'checklist.templates.form.active': 'Boleh dipilih untuk senarai baharu',
  'checklist.templates.form.items': 'Tugasan',
  'checklist.templates.form.offset': 'Hari dari tarikh rujukan',
  'checklist.templates.form.offset.hint': 'Nombor negatif bermaksud sebelum tarikh itu.',
  'checklist.templates.form.addItem': 'Tambah tugasan',
  'checklist.templates.form.removeItem': 'Buang tugasan',
  'checklist.templates.form.note': 'Mengubah templat tidak mengubah senarai semak yang sudah dimulakan. Hanya akaun yang boleh membuka skrin Mula & Berhenti Kerja boleh diberi tugasan.',
  'checklist.templates.notice.saved': 'Templat "{name}" disimpan.',
  'checklist.templates.notice.removed': 'Templat "{name}" dibuang.',
  'checklist.templates.delete.title': 'Buang templat "{name}"?',
  'checklist.templates.delete.body': 'Senarai semak yang sudah dimulakan tidak berubah.',
  'orgChart.title': 'Carta Organisasi',
  'orgChart.subtitle': 'Siapa melapor kepada siapa. Hanya staf aktif yang berada dalam rantaian laporan dipaparkan.',
  'orgChart.allDepartments': 'Semua jabatan',
  'orgChart.empty': 'Belum ada rantaian laporan. Tetapkan "Melapor kepada" pada rekod staf, atau tekan Tetapkan ketua.',
  'orgChart.unlinked': '{count} daripada {total} staf aktif belum berada dalam carta.',
  'orgChart.reports': '{count} orang di bawah',
  'orgChart.expandAll': 'Buka semua',
  'orgChart.collapseAll': 'Tutup semua',
  'orgChart.action.add': 'Tetapkan ketua',
  'orgChart.action.change': 'Tukar ketua',
  'orgChart.dialog.title': 'Tetapkan ketua',
  'orgChart.dialog.staff': 'Staf',
  'orgChart.dialog.staff.hint': 'Staf yang ketuanya hendak ditetapkan.',
  'orgChart.dialog.manager': 'Melapor kepada',
  'orgChart.dialog.manager.hint': 'Biarkan kosong untuk meletakkan staf ini di puncak carta.',
  'orgChart.notice.saved': 'Ketua untuk {name} dikemas kini.',
  'complaint.title': 'Aduan Staf',
  'complaint.subtitle': 'Aduan yang boleh anda lihat sebagai pengendali yang dilantik.',
  'complaint.notHandler':
    'Anda belum dilantik sebagai pengendali aduan. Aduan hanya kelihatan kepada pengendali yang dilantik dalam Tetapan Aduan.',
  'complaint.count': '{count} aduan',
  'complaint.search': 'Cari no. rujukan atau perkara',
  'complaint.empty': 'Tiada aduan.',
  'complaint.status.new': 'Baharu',
  'complaint.status.in_review': 'Dalam Semakan',
  'complaint.status.resolved': 'Selesai',
  'complaint.status.dismissed': 'Tidak Diteruskan',
  'complaint.column.ref': 'No. Rujukan',
  'complaint.column.subject': 'Perkara',
  'complaint.column.category': 'Kategori',
  'complaint.column.date': 'Tarikh',
  'complaint.column.handler': 'Pengendali',
  'complaint.column.used': 'Digunakan',
  'complaint.anonymous': 'Tanpa nama',
  'complaint.unassigned': 'Belum ditetapkan',
  'complaint.detail.title': 'Aduan {ref}',
  'complaint.detail.complainant': 'Pengadu',
  'complaint.detail.accused': 'Orang yang diadu',
  'complaint.detail.accusedHint': 'Orang ini tidak lagi dapat melihat aduan ini.',
  'complaint.detail.change': 'Tukar',
  'complaint.detail.none': 'Tidak dinyatakan',
  'complaint.detail.attachments': 'Lampiran',
  'complaint.detail.noAttachments': 'Tiada lampiran.',
  'complaint.detail.outcome': 'Keputusan',
  'complaint.detail.timeline': 'Tindakan',
  'complaint.detail.access': 'Log akses',
  'complaint.action.kind.note': 'Nota dalaman',
  'complaint.action.kind.reply': 'Jawapan kepada pengadu',
  'complaint.action.kind.status': 'Status',
  'complaint.action.kind.message': 'Mesej pengadu',
  'complaint.action.kind.update': 'Kemas kini',
  'complaint.action.add': 'Tambah',
  'complaint.action.body': 'Nota atau jawapan',
  'complaint.action.noteHint':
    'Nota dalaman hanya dibaca oleh pengendali. Jawapan dibaca oleh pengadu.',
  'complaint.status.change': 'Tukar status',
  'complaint.status.outcome': 'Keputusan (dibaca oleh pengadu)',
  'complaint.status.apply': 'Simpan status',
  'complaint.assign': 'Pengendali bertanggungjawab',
  'complaint.assign.save': 'Simpan',
  'complaint.access.view': 'Dibuka',
  'complaint.access.download': 'Lampiran dibuka',
  'complaint.access.status': 'Status ditukar',
  'complaint.access.note': 'Nota ditambah',
  'complaint.access.reply': 'Jawapan dihantar',
  'complaint.access.update': 'Dikemas kini',
  'complaint.readOnly': 'Anda boleh membaca aduan ini tetapi tidak mengubahnya.',
  'complaint.notice.saved': 'Disimpan.',
  'complaint.settings.title': 'Tetapan Aduan',
  'complaint.settings.subtitle':
    'Kategori aduan dan pengendali yang boleh membaca aduan.',
  'complaint.settings.unhandled':
    '{count} aduan terbuka tidak dapat dilihat oleh mana-mana pengendali. Lantik pengendali yang bukan orang yang diadu atau pengadu.',
  'complaint.settings.handlers': 'Pengendali aduan',
  'complaint.settings.handlers.note':
    'Hanya akaun di sini boleh membaca aduan, dan tiada sesiapa boleh membaca aduan tentang dirinya. Akaun mesti ada kebenaran Lihat pada skrin Aduan. Anda tidak boleh melantik diri sendiri.',
  'complaint.settings.noHandlers': 'Belum ada pengendali.',
  'complaint.settings.lacksScreen': 'Peranan tidak lagi membuka skrin Aduan',
  'complaint.settings.remove': 'Buang',
  'complaint.settings.removeHandler': 'Buang pengendali?',
  'complaint.settings.appointPick': 'Lantik akaun',
  'complaint.settings.appoint': 'Lantik',
  'complaint.settings.candidatesNone':
    'Tiada akaun lain yang layak. Beri kebenaran Lihat pada skrin Aduan kepada peranan dahulu.',
  'complaint.settings.categories': 'Kategori',
  'complaint.settings.addCategory': 'Tambah kategori',
  'complaint.settings.editCategory': 'Ubah kategori',
  'complaint.settings.removeCategory': 'Padam kategori?',
  'complaint.settings.addDefaults': 'Tambah kategori asas',
  'complaint.settings.categoryName': 'Nama kategori',
  'complaint.settings.sortOrder': 'Susunan',
  'complaint.settings.noCategories':
    'Belum ada kategori. Staf masih boleh menghantar aduan tanpa kategori.',
  'complaint.settings.history': 'Sejarah lantikan',
  'complaint.settings.history.appointed': 'dilantik oleh {by}',
  'complaint.settings.history.removed': 'dibuang oleh {by}',
  'training.sessions.title': 'Sesi Latihan',
  'training.sessions.subtitle': 'Jadual latihan, peserta dan kehadiran.',
  'training.courses.title': 'Kursus Latihan',
  'training.courses.subtitle': 'Kursus dan tempoh sah sijilnya.',
  'training.certificates.title': 'Sijil Staf',
  'training.certificates.subtitle': 'Sijil latihan dan tarikh tamatnya.',
  'training.report.title': 'Laporan Latihan',
  'training.report.subtitle': 'Ringkasan sesi, kehadiran dan sijil.',
  'training.session.count': '{count} sesi',
  'training.session.add': 'Jadualkan sesi',
  'training.session.edit': 'Ubah sesi',
  'training.session.remove': 'Padam sesi?',
  'training.session.course': 'Kursus',
  'training.session.startsOn': 'Tarikh mula',
  'training.session.endsOn': 'Tarikh tamat',
  'training.session.location': 'Tempat',
  'training.session.trainer': 'Penceramah',
  'training.session.capacity': 'Had peserta',
  'training.session.note': 'Catatan',
  'training.session.status': 'Status',
  'training.session.status.scheduled': 'Dijadualkan',
  'training.session.status.completed': 'Selesai',
  'training.session.status.cancelled': 'Dibatalkan',
  'training.session.empty': 'Tiada sesi.',
  'training.session.noCourses': 'Tambah kursus dahulu dalam tab Kursus.',
  'training.column.course': 'Kursus',
  'training.column.dates': 'Tarikh',
  'training.column.place': 'Tempat',
  'training.column.people': 'Peserta',
  'training.column.staff': 'Staf',
  'training.column.certificate': 'Sijil',
  'training.column.attendance': 'Kehadiran',
  'training.column.issued': 'Dikeluarkan',
  'training.column.expires': 'Tamat',
  'training.column.used': 'Digunakan',
  'training.attendee.add': 'Tambah peserta',
  'training.attendee.hint': 'Cari staf aktif mengikut nama atau nombor staf.',
  'training.attendee.already': 'Sudah didaftarkan',
  'training.attendee.none': 'Belum ada peserta.',
  'training.attendee.remove': 'Keluarkan peserta',
  'training.attendee.seats': '{count} tempat lagi',
  'training.attendee.markAll': 'Tanda semua yang berdaftar sebagai hadir',
  'training.attendee.status.registered': 'Berdaftar',
  'training.attendee.status.attended': 'Hadir',
  'training.attendee.status.absent': 'Tidak hadir',
  'training.attendee.status.excused': 'Dikecualikan',
  'training.issue': 'Keluarkan sijil ({count})',
  'training.issue.note':
    'Sijil dikeluarkan kepada peserta yang hadir, bertarikh hari terakhir sesi, dan tamat pada {date}.',
  'training.issue.noExpiry':
    'Sijil dikeluarkan kepada peserta yang hadir, bertarikh hari terakhir sesi, tanpa tarikh tamat.',
  'training.issue.needsComplete': 'Tanda sesi sebagai Selesai untuk mengeluarkan sijil.',
  'training.notice.issued': '{count} sijil dikeluarkan.',
  'training.notice.removed': 'Dipadam.',
  'training.course.count': '{count} kursus',
  'training.course.add': 'Tambah kursus',
  'training.course.edit': 'Ubah kursus',
  'training.course.remove': 'Padam kursus?',
  'training.course.title': 'Nama kursus',
  'training.course.provider': 'Penganjur',
  'training.course.description': 'Keterangan',
  'training.course.months': 'Tempoh sah sijil (bulan)',
  'training.course.monthsHint': 'Kosongkan jika sijil tidak tamat.',
  'training.course.monthsValue': '{count} bulan',
  'training.course.noExpiry': 'Tiada tamat',
  'training.course.usage': '{sessions} sesi · {certificates} sijil',
  'training.course.empty': 'Belum ada kursus.',
  'training.certificate.count': '{count} sijil',
  'training.certificate.add': 'Tambah sijil',
  'training.certificate.edit': 'Ubah sijil',
  'training.certificate.remove': 'Padam sijil?',
  'training.certificate.staff': 'Pemegang',
  'training.certificate.titleField': 'Nama sijil',
  'training.certificate.no': 'No. sijil',
  'training.certificate.issuer': 'Dikeluarkan oleh',
  'training.certificate.issuedOn': 'Tarikh dikeluarkan',
  'training.certificate.expiresOn': 'Tarikh tamat',
  'training.certificate.expiresHint': 'Kosongkan jika sijil tidak tamat.',
  'training.certificate.search': 'Cari nama staf atau sijil',
  'training.certificate.empty': 'Tiada sijil.',
  'training.state.valid': 'Sah',
  'training.state.expiring': 'Hampir tamat',
  'training.state.expired': 'Tamat',
  'training.state.noExpiry': 'Tiada tamat',
  'training.daysLeft': '{count} hari lagi',
  'training.daysAgo': 'Tamat {count} hari lalu',
  'training.warnDays': 'Peringatan (hari)',
  'training.warnDays.note':
    'Sijil staf aktif yang tamat dalam {count} hari dikira pada loceng pentadbir sijil dan pemegangnya. Tiada emel dihantar.',
  'training.report.from': 'Dari',
  'training.report.to': 'Hingga',
  'training.report.sessions': 'Sesi',
  'training.report.registered': 'Berdaftar',
  'training.report.attended': 'Hadir',
  'training.report.absent': 'Tidak hadir',
  'training.report.excused': 'Dikecualikan',
  'training.report.rate': 'Kadar hadir',
  'training.report.rateNote':
    'Hadir ÷ (hadir + tidak hadir). Sesi dibatalkan tidak dikira.',
  'training.report.people': 'Staf terlatih',
  'training.report.certificates': 'Sijil staf aktif',
  'training.report.empty': 'Tiada sesi dalam julat ini.',
  'room.bookings.title': 'Tempahan Bilik',
  'room.bookings.subtitle': 'Kalendar tempahan semua bilik.',
  'room.rooms.title': 'Bilik',
  'room.rooms.subtitle': 'Bilik mesyuarat dan latihan yang boleh ditempah.',
  'room.count': '{count} bilik',
  'room.add': 'Tambah bilik',
  'room.edit': 'Ubah bilik',
  'room.remove': 'Padam bilik?',
  'room.name': 'Nama bilik',
  'room.location': 'Lokasi',
  'room.locationNone': 'Tiada lokasi',
  'room.capacity': 'Muatan (orang)',
  'room.facilities': 'Kemudahan',
  'room.facilitiesHint': 'Contoh: projektor, papan putih, sidang video',
  'room.active': 'Boleh ditempah',
  'room.inactive': 'Tidak aktif',
  'room.upcoming': '{count} tempahan akan datang',
  'room.empty': 'Belum ada bilik.',
  'room.noRooms': 'Belum ada bilik yang boleh ditempah.',
  'room.week.prev': 'Minggu lalu',
  'room.week.next': 'Minggu depan',
  'room.week.today': 'Minggu ini',
  'room.day.prev': 'Hari sebelum',
  'room.day.next': 'Hari berikut',
  'room.book': 'Tempah',
  'room.book.title': 'Tempah bilik',
  'room.book.room': 'Bilik',
  'room.book.date': 'Tarikh',
  'room.book.start': 'Mula',
  'room.book.end': 'Tamat',
  'room.book.purpose': 'Tujuan',
  'room.book.attendees': 'Bilangan hadirin',
  'room.book.for': 'Tempah untuk',
  'room.book.forHint': 'Biarkan kosong untuk menempah atas nama sendiri.',
  'room.booking.cancel': 'Batalkan',
  'room.booking.cancelTitle': 'Batalkan tempahan?',
  'room.booking.cancelReason': 'Sebab (pilihan)',
  'room.booking.cancelled': 'Dibatalkan',
  'room.booking.showCancelled': 'Papar tempahan yang dibatalkan',
  'room.busy': 'Sudah ditempah',
  'room.free': 'Kosong sepanjang hari',
  'room.notice.booked': 'Tempahan disimpan.',
  'room.notice.cancelled': 'Tempahan dibatalkan.',
  'staff.filter.allDepartments': 'Semua jabatan',
  'staff.filter.allLocations': 'Semua lokasi',

  'staff.column.employeeNo': 'No. Staf',
  'staff.column.name': 'Nama',
  'staff.column.department': 'Jabatan',
  'staff.column.location': 'Lokasi',
  'staff.column.biometrics': 'Biometrik',
  'staff.column.account': 'Akaun',

  /** Shown as a chip and as a row badge; one label because it is the same state. */
  'staff.status.cannotScan': 'Tidak boleh scan',

  'staff.biometric.face.present': 'Muka didaftar',
  'staff.biometric.face.absent': 'Muka tiada',
  'staff.biometric.fingerprint.present': 'Cap jari didaftar',
  'staff.biometric.fingerprint.absent': 'Cap jari tiada',
  'staff.biometric.card.present': 'Kad didaftar',
  'staff.biometric.card.absent': 'Kad tiada',
  /**
   * The fourth credential.
   *
   * Read from our own record rather than mirrored from the terminal, because the PIN is the
   * one credential this system writes rather than reads. The wording says "disimpan" instead
   * of "didaftar" for that reason.
   */
  'staff.biometric.pin.present': 'PIN pintu disimpan',
  'staff.biometric.pin.absent': 'PIN pintu tiada',

  'staff.row.noAccount': 'tiada',
  /**
   * Row actions.
   *
   * `staff.row.expand` is gone with the expanded row it opened. It could only render the
   * nine fields the list query already held, so the detail page replaced it rather than
   * growing it — and a key for a control that no longer exists is a string a translator is
   * asked to translate for nothing.
   */
  'staff.row.open': 'Buka butiran staf',
  'staff.row.edit': 'Kemas kini staf',
  'staff.row.deactivate': 'Nyahaktifkan dan buang dari terminal',
  'staff.row.reactivate': 'Aktifkan semula melalui borang kemas kini',

  'staff.detail.employeeNo': 'No. staf',
  'staff.detail.department': 'Jabatan',
  'staff.detail.location': 'Lokasi',
  'staff.detail.faces': 'Muka didaftar',
  'staff.detail.fingerprints': 'Cap jari didaftar',
  'staff.detail.cards': 'Kad didaftar',
  'staff.detail.doorPin': 'PIN pintu',
  'staff.detail.account': 'Akaun',
  'staff.detail.appCheckIn': 'Check-in app',
  'staff.detail.appCheckIn.allowed': 'Dibenarkan',
  'staff.detail.appCheckIn.denied': 'Tidak',
  'staff.detail.staffId': 'ID staf',
  'staff.detail.blockedWarning':
    'Orang ini tiada muka, cap jari mahupun kad pada terminal, jadi mereka tidak boleh mengimbas sama sekali — dan tiada apa yang melaporkan ralat apabila mereka mencuba. Daftarkan di Staf › Daftar Muka & Kad.',

  'staff.deactivate.title': 'Nyahaktifkan {name}?',
  'staff.deactivate.body':
    'Staf akan dibuang dari semua terminal supaya mereka tidak boleh scan lagi.',
  'staff.deactivate.kept': 'dikekalkan',
  'staff.deactivate.note':
    'Punch dan rekod kehadiran {emphasis}. Ia adalah bukti bagi gaji yang telah dibayar, jadi ia tidak dibuang bersama akses.',
  'staff.deactivate.submit': 'Nyahaktifkan',
  'staff.deactivate.error': 'Gagal menyahaktifkan',
  'staff.deactivate.done': '{name} dinyahaktifkan dan dibuang dari {count} terminal.',

  // -------------------------------------------------------------------------
  // Staf › Butiran Staf
  //
  // The per-person page at /staf/:id, replacing the expanded table row. Grouped under
  // `staff.view.*` rather than folded into `staff.*` because a translator opening this works
  // on one screen with six tabs, and mixing it with the directory list would put two screens'
  // worth of strings in one place.
  //
  // Five of the six tabs read filters the server already accepted and nothing had ever sent,
  // so most of the wording here is naming data that existed but was unreachable.
  // -------------------------------------------------------------------------
  'staff.view.back.aria': 'Kembali ke direktori staf',
  'staff.view.avatarAlt': 'Gambar {name}',
  'staff.view.edit': 'Kemas kini',
  'staff.view.deactivate': 'Nyahaktifkan',
  'staff.view.error.load': 'Gagal memuatkan butiran staf',

  'staff.view.tabs.aria': 'Bahagian butiran staf',
  'staff.view.tab.details': 'Butiran',
  'staff.view.tab.terminal': 'Terminal',
  'staff.view.tab.attendance': 'Kehadiran',
  'staff.view.tab.exceptions': 'Pengecualian',
  'staff.view.tab.roster': 'Jadual',
  'staff.view.tab.leave': 'Cuti',
  'staff.view.tab.scans': 'Log Scan',
  'staff.view.tab.audit': 'Audit',

  // Tab Butiran
  'staff.view.details.title': 'Butiran staf',
  'staff.view.details.subtitle':
    'Dipaparkan sahaja di sini. Suntingan melalui borang Kemas kini, di mana sempadan medan HR sudah dikuatkuasakan.',
  'staff.view.managedByHr': 'Diuruskan oleh HR',
  'staff.view.group.identity': 'Identiti',
  'staff.view.group.contact': 'Hubungan',
  'staff.view.group.access': 'Akses',
  'staff.view.group.notes': 'Nota',
  'staff.view.group.record': 'Rekod',
  'staff.view.employeeNo.hint':
    'Kunci antara sistem ini dengan setiap terminal dan setiap baris kehadiran. Tidak boleh ditukar selepas dicipta.',
  'staff.view.field.icNo': 'No. KP',
  'staff.view.field.position': 'Jawatan',
  'staff.view.field.posting': 'Penempatan',
  'staff.view.field.dates': 'Tarikh',
  'staff.view.field.dates.hint':
    'Tarikh mula ialah tarikh kalendar. Tempoh sah ialah cap masa yang ditulis ke terminal.',
  'staff.view.field.hireDate': 'Tarikh mula',
  'staff.view.field.basicSalary': 'Gaji bulanan',
  'staff.view.field.basicSalary.hint':
    'Kadar sejam lebih masa dikira daripadanya — gaji bulanan ÷ 26 ÷ 8, seperti s.60I Akta Kerja 1955. Kadar itu dibekukan pada permohonan semasa dihantar, jadi kenaikan gaji kemudian tidak mengubah tuntutan yang sudah diputuskan.',
  'staff.view.field.basicSalary.monthly': 'Sebulan',
  'staff.view.field.basicSalary.hourly': 'Sejam (dikira)',

  'staff.view.field.lindungStatus': 'Status',
  'staff.lindung.participating': 'Menyertai',
  'staff.lindung.optedOut': 'Menarik diri',
  'staff.lindung.otherEmployer': 'Dipotong majikan lain',
  'staff.view.field.personal': 'Butiran peribadi',
  'staff.view.field.personal.hint':
    'Tarikh lahir disahkan oleh pentadbir, bukan dibaca automatik daripada No. KP.',
  'staff.view.group.payroll': 'Gaji dan statutori',
  'staff.view.field.household': 'Isi rumah',
  'staff.view.field.household.hint':
    'Untuk PCB: taraf perkahwinan, sama ada pasangan bekerja, dan bilangan anak.',
  'staff.view.field.statutory': 'Nombor statutori',
  'staff.view.field.bank': 'Akaun bank',
  'staff.view.field.bank.hint':
    'Nombor disimpan bersulit dan dipaparkan bertopeng. Setiap kali nombor penuh dilihat, ia direkod dalam log audit.',
  'staff.view.bank.show': 'Tunjuk',
  'staff.view.bank.hide': 'Sembunyi',
  'staff.view.bank.error': 'Gagal membaca nombor akaun',
  'staff.citizenship.citizen': 'Warganegara',
  'staff.citizenship.pr': 'Pemastautin tetap (PR)',
  'staff.citizenship.foreign': 'Bukan warganegara',
  'staff.marital.single': 'Bujang',
  'staff.marital.married': 'Berkahwin',
  'staff.marital.divorced': 'Bercerai',
  'staff.marital.widowed': 'Balu / duda',
  'staff.view.field.validFrom': 'Sah dari',
  'staff.view.field.validTo': 'Sah hingga',
  'staff.view.field.workPattern': 'Pola kerja',
  'staff.view.field.workPattern.hint':
    'Menentukan waktu jadual apabila tiada baris roster untuk hari itu.',
  'staff.view.field.contact': 'Hubungan',
  'staff.view.field.phone': 'Telefon',
  'staff.view.field.email': 'Emel',
  'staff.view.field.address': 'Alamat',
  'staff.view.field.address.hint': 'Teks bebas — tiada apa dalam sistem mengira atasnya.',
  'staff.view.field.loginEmail': 'Emel log masuk',
  'staff.view.field.account.hint':
    'Kebanyakan staf tiada akaun. Kehadiran direkod dari terminal, bukan dari log masuk.',
  'staff.view.field.appCheckIn.hint':
    'Check-in app hanya membuktikan token dipegang, bukan kehadiran fizikal di pintu. Diberi per orang.',
  'staff.view.field.recordDates': 'Rekod pangkalan data',
  'staff.view.field.updatedAt': 'Dikemas kini',
  'staff.view.pin.set': 'PIN tersimpan',
  'staff.view.pin.unset': 'Tiada PIN',

  // Tab Terminal & Biometrik
  'staff.view.terminal.title': 'Terminal dan biometrik',
  'staff.view.terminal.subtitle':
    'Kredensial yang orang ini scan dengannya, dan ID yang dia bawa pada setiap pintu.',
  'staff.view.terminal.refresh': 'Baca semula dari terminal',
  'staff.view.terminal.refreshed':
    'Dibaca semula dari terminal: muka {face}, cap jari {fingerprint}, kad {card}.',
  'staff.view.terminal.refresh.error': 'Gagal membaca semula kiraan kredensial',
  'staff.view.terminal.group.credentials': 'Kredensial',
  'staff.view.terminal.counts': 'MUKA {face} · CAP JARI {fingerprint} · KAD {card}',
  'staff.view.terminal.face': 'Muka didaftar',
  'staff.view.terminal.face.hint':
    'Gambar disimpan pada terminal, bukan pada pelayan ini. Memaparkannya di sini adalah satu perjalanan pergi-balik ke unit.',
  'staff.view.terminal.face.present':
    'Dibaca semula dari terminal. Ini bukan avatar — avatar ialah gambar di sebelah nama pada skrin, dan menukarnya tidak mendaftar semula muka.',
  'staff.view.terminal.face.absent':
    'Tiada muka didaftar. Daftarkan di Staf › Daftar Muka & Kad — terminal mesti tahu orang ini dahulu.',
  'staff.view.terminal.credentialCounts': 'Kiraan kredensial',
  'staff.view.terminal.group.identities': 'Identiti per terminal',
  'staff.view.terminal.group.identities.subtitle':
    'ID berbeza pada setiap terminal adalah normal. Pemetaan inilah satu-satunya hubungan antara scan dan orang ini — baris yang salah mengkreditkan kehadiran seseorang kepada orang lain tanpa apa-apa ralat.',
  'staff.view.terminal.identity.detail': 'ID di terminal {employeeNo} · muka {face}',
  'staff.view.terminal.identity.noFace': 'belum didaftar',
  'staff.view.terminal.unconfirmed': 'Belum disahkan',
  'staff.view.terminal.noTerminals':
    'Staf ini belum diagihkan ke mana-mana terminal, jadi dia tidak boleh scan di mana-mana. Agihkan terminal melalui borang Kemas kini.',
  'staff.view.terminal.resync': 'Tolak semula ke terminal',
  'staff.view.terminal.resync.hint':
    'Menghantar semula nama, tempoh sah dan PIN pintu ke terminal yang sudah diagihkan. Ia tidak boleh menambah terminal baharu, dan ia tidak menghantar muka.',
  'staff.view.terminal.resynced': 'Ditolak semula ke {count} terminal.',
  'staff.view.terminal.resynced.partial': 'Ditolak ke {count} terminal, sebahagian gagal: {failed}',
  /**
   * The terminals that took the push but have not confirmed it.
   *
   * Its own sentence, joined to whichever of the two above applies. A re-push exists to correct a
   * name or a door PIN the unit is holding wrongly, so "pushed again" reading as "corrected" is
   * the whole failure: on a queued protocol the unit still has the old values until it polls.
   *
   * "Belum mengutip" and not "belum mengesahkan", because this notice renders in the Feedback at
   * the top of the very tab whose identity rows carry `staff.view.terminal.unconfirmed` — a badge
   * reading BELUM DISAHKAN, which is a human confirming an ID pairing and has nothing to do with
   * a collected command. Two unrelated facts under one verb on one screen sends somebody to
   * confirm the pairings, which does nothing about the queued push.
   */
  'staff.view.terminal.resynced.pending':
    '{count} terminal belum mengutip arahan ini: {devices}. Ia mengutipnya pada tinjauan berikutnya, dan sehingga itu unit itu masih memegang nilai lama.',
  'staff.view.terminal.resync.error': 'Gagal menolak semula',

  // Tab Kehadiran
  /** The list tabs head with their count, as every list does. */
  'staff.view.attendance.count': '{count} hari direkod',
  'staff.view.attendance.subtitle':
    'Hari kerja seperti yang dikira oleh enjin. Setiap baris boleh dibina semula daripada log scan mentah.',
  'staff.view.attendance.empty':
    'Tiada rekod untuk bulan ini. Jalankan kira semula jika scan sudah masuk.',

  // Tab Pengecualian
  'staff.view.exceptions.count': '{count} pengecualian',
  'staff.view.exceptions.subtitle':
    'Perkara yang enjin tidak dapat selesaikan sendiri untuk orang ini.',
  'staff.view.exceptions.empty': 'Tiada pengecualian untuk staf ini.',

  // Tab Jadual
  'staff.view.roster.count': '{count} hari dijadualkan',
  'staff.view.roster.subtitle':
    'Apa yang dijadualkan, berbeza daripada apa yang berlaku. Hari yang dijadualkan tanpa scan menjadi ketidakhadiran; scan pada hari rehat menjadi pengecualian.',
  'staff.view.roster.error': 'Gagal memuatkan jadual',
  'staff.view.roster.note':
    'Hari tanpa baris di sini bukan hari rehat — ia tidak dijadualkan sama sekali, dan enjin jatuh balik kepada pola kerja untuk hari itu.',
  /** The same sentence with the pattern named, when the person has one. */
  'staff.view.roster.note.pattern':
    'Hari tanpa baris di sini bukan hari rehat — ia tidak dijadualkan sama sekali, dan enjin jatuh balik kepada pola kerja "{pattern}" untuk hari itu.',
  'staff.view.roster.column.type': 'Jenis',
  'staff.view.roster.column.notes': 'Nota',
  'staff.view.roster.empty': 'Tiada baris jadual untuk bulan ini.',

  // Tab Cuti
  'staff.view.leave.title': 'Cuti',
  'staff.view.leave.subtitle': 'Baki tahunan dan setiap permohonan yang difailkan.',
  'staff.view.leave.error': 'Gagal memuatkan data cuti',
  'staff.view.leave.year': 'Tahun',
  'staff.view.leave.group.balance': 'Baki {year}',
  'staff.view.leave.group.balance.subtitle':
    'Hari yang masih menunggu keputusan dikira terhadap baki — kalau tidak, beberapa permohonan berasingan boleh masing-masing lulus semakan dan bersama melebihi kelayakan.',
  'staff.view.leave.balanceLine': 'hak {entitlement} · diambil {taken} · menunggu {pending}',
  'staff.view.leave.unlimited': 'tiada had',
  'staff.view.leave.unpaid': 'Tanpa gaji — baki bukan kawalannya',
  'staff.view.leave.noStartDate': 'Tidak diprorata: tiada tarikh mula bekerja',
  'staff.view.leave.noTypes': 'Tiada jenis cuti aktif.',
  'staff.view.leave.requests.count': '{count} permohonan',
  'staff.view.leave.group.requests.subtitle':
    'Hari yang dicaj sahaja ditulis ke roster. Hari rehat dan cuti umum dalam julat dilangkau, supaya baki dan laporan bulanan sepadan.',
  'staff.view.leave.column.days': 'Hari',
  'staff.view.leave.column.type': 'Jenis',
  'staff.view.leave.column.reason': 'Sebab',
  'staff.view.leave.empty': 'Tiada permohonan cuti untuk staf ini.',

  // Tab Log Scan
  //
  // The evidence tab. Guarded by the raw log permission, not the directory one, so the
  // wording assumes a reader who is allowed to see the untouched device log.
  'staff.view.scans.count': '{count} scan',
  'staff.view.scans.subtitle':
    'Apa yang terminal laporkan tentang orang ini, dan apa yang jadi kepadanya. Baris tanpa punch adalah yang dicari apabila sehari hilang.',
  'staff.view.scans.error': 'Gagal memuatkan log scan',
  'staff.view.scans.matchedOn': 'Dipadan pada ID',
  'staff.view.scans.matchedOn.hint':
    'ID tempatan terminal, bukan No. Staf. Menapis dengan No. Staf akan terlepas setiap scan dari terminal di mana orang ini membawa nombor berbeza.',
  'staff.view.scans.truncated':
    'Dihadkan kepada {limit} baris terkini, jadi ini bukan keseluruhan bulan. Persempitkan julat untuk melihat yang lebih awal.',
  'staff.view.scans.column.at': 'Masa',
  'staff.view.scans.column.outcome': 'Keputusan',
  'staff.view.scans.noPunch': 'TIADA PUNCH',
  'staff.view.scans.empty': 'Tiada scan untuk bulan ini.',

  // Tab Audit
  'staff.view.audit.count': '{count} perubahan',
  'staff.view.audit.subtitle':
    'Siapa menukar apa tentang orang ini, dan bila. Hanya medan yang benar-benar berubah direkodkan.',
  'staff.view.audit.error': 'Gagal memuatkan jejak audit',
  'staff.view.audit.column.when': 'Bila',
  'staff.view.audit.column.actor': 'Oleh',
  'staff.view.audit.column.action': 'Tindakan',
  'staff.view.audit.column.changes': 'Perubahan',
  'staff.view.audit.empty': 'Tiada perubahan direkodkan untuk staf ini.',
  'staff.deactivate.partial':
    '{name} dinyahaktifkan, tetapi {count} terminal tidak dapat dihubungi: {devices}. Pemetaan sudah dibuang, jadi scan dari ID itu akan masuk ke barisan semakan.',
  /**
   * The same act with no terminal named, for when no terminal has confirmed the removal.
   *
   * `staff.deactivate.done` counts the terminals that confirmed, so with a single queued unit that
   * count is nought — and "dibuang dari 0 terminal" immediately before the sentence below naming
   * one is a notice arguing with itself. The count-free form claims only what is certainly true:
   * this system's record is off. Same shape as `staffForm.saved` beside `staffForm.saved.enrolled`.
   *
   * It is also what a staff member assigned to no terminal at all gets, which used to read
   * "dibuang dari 0 terminal".
   */
  'staff.deactivate.done.recordOnly': '{name} dinyahaktifkan.',
  /**
   * A removal the terminal has not collected, which is the one pending state with a security
   * consequence.
   *
   * `staff.deactivate.done` reads "dibuang dari {count} terminal" — and on a queued protocol the
   * person is still on the unit when that sentence appears. Somebody who has left can still open
   * the door, and the screen that was meant to report exactly that said the opposite. Stated as
   * its own sentence because the clause is only sometimes true.
   *
   * "Belum mengutip", not "belum mengesahkan", throughout this family. The deployment's own
   * vocabulary for a callback protocol is that commands are collected rather than delivered
   * ("arahan dikutip, tidak pernah dihantar"), and it is the verb that says what will change the
   * state. The confirm verb is already spent on `staff.view.terminal.unconfirmed` — a human
   * confirming an identity pairing — which renders on the same tab as the re-push notice.
   */
  'staff.deactivate.pending':
    '{count} terminal belum mengutip arahan pembuangan: {devices}. Ia mengutipnya pada tinjauan berikutnya, jadi orang ini mungkin masih boleh membuka pintu di situ sebelum itu.',

  // -------------------------------------------------------------------------
  // Borang staf (dialog)
  // -------------------------------------------------------------------------
  'staffForm.title.edit': 'Kemas kini staf',
  'staffForm.title.reactivate': 'Aktifkan semula staf',
  'staffForm.submit.reactivate': 'Aktifkan semula',
  'staffForm.title.create': 'Tambah staf',
  'staffForm.description': 'Rekod staf dan terminal yang mereka boleh scan.',
  'staffForm.error.load': 'Gagal memuatkan',
  'staffForm.error.save': 'Gagal menyimpan',

  'staffForm.employeeNo': 'No. Staf',
  'staffForm.employeeNo.locked':
    'Tidak boleh ditukar — ia kunci ke terminal dan sejarah kehadiran',
  'staffForm.employeeNo.hint': 'Maksimum {max} aksara (had terminal)',
  /**
   * The hint when the form was opened from a terminal reading.
   *
   * It states what the save will do, not a rule to obey. The field starts as the identifier the
   * unit holds and the expected move is to replace it with the real staff number — a terminal
   * adopted from another tool knows people by numbers that are not staff numbers, which is the
   * whole reason that screen exists. The enrolment is written under the terminal's number either
   * way, so a hint telling somebody to leave the field alone would be asking them not to do the
   * one thing this path is for.
   */
  'staffForm.employeeNo.fromTerminal':
    'Pendaftaran pada {device} kekal di bawah ID {id} yang terminal itu pegang, walau apa pun nombor yang ditaip di sini. Tukar kepada no. staf sebenar jika perlu.',
  'staffForm.fullName': 'Nama Penuh',
  'staffForm.icNo': 'No. KP',
  'staffForm.gender': 'Jantina',
  'staffForm.gender.unset': 'Tidak direkodkan',
  'staffForm.gender.male': 'Lelaki',
  'staffForm.gender.female': 'Wanita',
  'staffForm.gender.hint':
    'Diperlukan hanya untuk cuti yang dihadkan kepada satu jantina, seperti Cuti Bersalin dan Cuti Bapa. Permohonan jenis itu ditolak jika medan ini kosong.',
  'staffForm.phone': 'Telefon',
  'staffForm.email': 'Emel',
  'staffForm.doorPin': 'PIN Pintu',
  'staffForm.doorPin.hint':
    '{min}–{max} digit. Jangan guna kata laluan akaun — terminal simpan PIN dalam teks jelas.',
  'staffForm.basicSalary': 'Gaji Bulanan (RM)',
  'staffForm.basicSalary.hint':
    'Kadar sejam lebih masa dikira daripadanya. Biarkan kosong jika tiada gaji direkodkan — permohonan lebih masa akan ditolak sampai ia diisi.',
  /** LINDUNG 24 Jam standing, beside the wage and under the same grant. */
  'staffForm.lindungStatus': 'LINDUNG 24 Jam',
  'staffForm.lindungStatus.hint.participating':
    'Dipotong setiap bulan mengikut kadar semasa. Lalai untuk semua pekerja.',
  'staffForm.lindungStatus.hint.optedOut':
    'Pekerja tempatan yang menarik diri di Portal Lindung Faedah. Gaji Jun 2026 tetap dipotong.',
  'staffForm.lindungStatus.hint.otherEmployer': 'Majikan lain yang memotong caruman ini, bukan kita.',
  'staffForm.lindungStatusFrom': 'Berkuat kuasa mulai',
  'staffForm.lindungStatusFrom.hint.optedOut':
    'Kosongkan untuk Julai 2026. Bulan sebelum tarikh ini tetap dipotong.',
  'staffForm.lindungStatusFrom.hint.otherEmployer':
    'Kosongkan jika sejak awal. Bulan sebelum tarikh ini dipotong di sini.',
  'staffForm.notRecorded': 'Tidak direkod',
  'staffForm.yes': 'Ya',
  'staffForm.no': 'Tidak',
  'staffForm.dateOfBirth': 'Tarikh lahir',
  'staffForm.dateOfBirth.hint': 'Diisi oleh pentadbir. Tidak diambil automatik daripada No. KP.',
  'staffForm.dateOfBirth.suggest': 'Dari No. KP: {date}.',
  'staffForm.dateOfBirth.use': 'Guna tarikh ini',
  'staffForm.citizenship': 'Warganegara',
  'staffForm.citizenship.hint': 'Bukan warganegara wajib mencarum LINDUNG 24 Jam.',
  'staffForm.lindungStatus.hint.foreign':
    'Bukan warganegara wajib dipotong. Menarik diri tidak terpakai.',
  'staffForm.payroll': 'Gaji dan statutori',
  'staffForm.payroll.hint':
    'Hanya peranan dengan kebenaran Gaji Bulanan boleh melihat dan mengubah bahagian ini.',
  'staffForm.maritalStatus': 'Taraf perkahwinan',
  'staffForm.spouseWorking': 'Pasangan bekerja',
  'staffForm.childrenCount': 'Bilangan anak',
  'staffForm.epfNo': 'No. KWSP',
  'staffForm.socsoNo': 'No. PERKESO',
  'staffForm.socsoNo.hint': 'Biasanya sama dengan No. KP.',
  'staffForm.taxNo': 'No. cukai pendapatan',
  'staffForm.taxNo.hint': 'Contoh: SG 1234567890',
  'staffForm.bankName': 'Nama bank',
  'staffForm.bankAccount': 'No. akaun bank',
  'staffForm.bankAccount.hint': 'Disimpan bersulit. Ruang dan sengkang dibuang.',
  'staffForm.bankAccount.stored': 'Tersimpan: {masked}. Biarkan kosong untuk kekalkan.',
  'staffForm.bankAccount.clear': 'Padam',
  'staffForm.bankAccount.willClear': 'Nombor akan dipadam semasa simpan.',
  'staffForm.bankAccount.keep': 'Batal',
  'staffForm.error.childrenCount': 'Nombor bulat 0 hingga 30',
  'staffForm.error.statutoryNo': 'Hanya huruf, nombor, ruang dan sengkang, maksimum 20 aksara',
  'staffForm.error.bankAccount': 'Nombor akaun mesti 6 hingga 20 digit',
  'staffForm.error.lindungForeign':
    'Bukan warganegara wajib mencarum. Pilih Menyertai atau Dipotong majikan lain.',
  'staffForm.department': 'Jabatan',
  'staffForm.location': 'Lokasi',
  'staffForm.reportsTo': 'Melapor kepada',
  'staffForm.reportsTo.hint': 'Ketua langsung untuk carta organisasi. Pilihan yang membentuk kitaran akan ditolak.',
  'staffForm.reportsTo.search': 'Cari nama atau no. staf ketua',
  'staffForm.none': 'Tiada',
  'staffForm.active': 'Aktif',
  /**
   * What the box does, both ways, because unticking it used to do less than it looked like: the
   * record went inactive and stayed on every terminal. The server now removes the person.
   */
  'staffForm.active.hint':
    'Staf aktif ditulis pada terminal yang dipilih di atas. Staf tidak aktif tidak berada pada mana-mana terminal.',
  'staffForm.active.removing':
    'Bila disimpan, orang ini dibuang daripada setiap terminal dan tidak lagi boleh membuka pintu.',
  'staffForm.devices.inactive':
    'Staf tidak aktif tidak ditulis pada mana-mana terminal. Tanda "Aktif" untuk memilih terminal.',

  'staffForm.devices': 'Terminal',
  'staffForm.devices.hint':
    'Staf hanya boleh scan pada terminal yang dipilih. Setiap unit menyimpan bilangan muka yang terhad, jadi agihkan merentas terminal.',
  'staffForm.devices.none': 'Tiada terminal berdaftar.',

  'staffForm.sync.heading': 'Keputusan pendaftaran',
  'staffForm.sync.ok': 'berjaya',

  /**
   * What makes a queued write confirm, read beside the rows that are waiting.
   *
   * The list used to badge every row that had not failed as `berjaya`, because the browser's
   * `DeviceSyncOutcome` never named `pending` — so a ZKTeco write, which is recorded here and
   * collected by the terminal later, was reported as done. That is how an operator is told
   * somebody can clock in tomorrow morning when they cannot.
   *
   * Says what will change it rather than only that it has not happened: the unit fetches its own
   * work, so there is nothing to retry from this screen and nobody should wait on it.
   *
   * **Only reachable when something else kept the dialog open.** A save where every row is queued
   * hands off and closes, so on a site whose terminals all dial out this strip is never seen and
   * `staffForm.saved.pending` is the whole signal. That is a deliberate trade and not an oversight:
   * holding the dialog open on a path where nothing failed would leave the directory behind it
   * without the row just created, which reads as the save having failed — one misleading
   * presentation swapped for another. `Feedback` is not growing a third tone for it, because the
   * notice it renders is also the one every other successful save on this screen produces, and a
   * strip whose colour depends on a flag inside the message is harder to read than a sentence.
   */
  'staffForm.sync.pending.note':
    'Terminal yang menunggu sudah ada arahannya, tersimpan di sini. Pada protokol dail-keluar unit itu yang mengutip kerjanya sendiri, jadi ia hanya memegang orang ini selepas tinjauan berikutnya — tiada apa untuk dicuba semula dari skrin ini. Sebelum itu mereka tidak boleh scan di situ.',

  'staffForm.saved': '{name} disimpan.',
  'staffForm.saved.enrolled': '{name} disimpan dan didaftar pada {count} terminal.',
  /**
   * A full sentence joined to the one above, not a slot inside it.
   *
   * It is only sometimes true, and a slot would leave its punctuation stranded on the saves where
   * every terminal confirmed. Same shape, and the same reason, as `backup.run.pruned`.
   *
   * This is the sentence that has to carry the state on its own, because a save with nothing failed
   * closes the dialog and the amber strip above goes with it. See `staffForm.sync.pending.note`.
   */
  'staffForm.saved.pending':
    '{count} terminal belum mengutip arahan ini: {devices}. Setiap satu mengutipnya pada tinjauan berikutnya, dan orang ini tidak boleh scan di situ sebelum itu.',
  'staffForm.submit.create': 'Tambah',

  /**
   * Validation messages.
   *
   * The limits are the terminal's, so the numbers are substituted rather than written into
   * the sentence: accepting a longer `employeeNo` here would push the failure all the way to
   * enrolment, after the record already exists.
   */
  'staffForm.error.employeeNo.required': 'No. Staf diperlukan',
  'staffForm.error.maxChars': 'Maksimum {max} aksara',
  'staffForm.error.employeeNo.charset': 'Hanya huruf, nombor, titik, sengkang',
  'staffForm.error.fullName.required': 'Nama diperlukan',
  'staffForm.error.email': 'Emel tidak sah',
  'staffForm.error.basicSalary': 'Gaji mesti nombor positif, maksimum 1,000,000',
  'staffForm.error.pin.digits': 'PIN mesti nombor',
  'staffForm.error.pin.min': 'Minimum {min} digit',
  'staffForm.error.pin.max': 'Maksimum {max} digit',

  // -------------------------------------------------------------------------
  // Staf › Pendaftaran Biometrik
  // -------------------------------------------------------------------------
  'biometrics.title': 'Daftar Muka & Kad',
  'biometrics.subtitle':
    'Gambar muka disimpan pada terminal, bukan dalam pangkalan data ini. Setiap terminal memadankan muka secara tempatan.',
  'biometrics.count.missing': '{count} staf belum boleh scan',
  /**
   * Three headings, not two.
   *
   * The enrolled chip used to fall through to the neutral "{count} staf", which named a
   * number without naming what it counted — and it did that while the chip beside it was
   * hardcoded to zero, so nothing on the screen said what was being looked at.
   */
  'biometrics.count.enrolled': '{count} staf sudah ada biometrik',
  'biometrics.count.all': '{count} staf',
  'biometrics.limits':
    'Had terminal: JPEG, maksimum {maxKb} KB, minimum {minPixels}×{minPixels} piksel. Gambar dipotong dan dimampatkan secara automatik.',
  'biometrics.error.load': 'Gagal memuatkan senarai',
  'biometrics.empty.missing': 'Semua staf sudah ada biometrik. Tiada apa yang perlu didaftarkan.',
  'biometrics.empty.all': 'Tiada staf sepadan.',

  'biometrics.chip.missing': 'Belum ada biometrik',
  'biometrics.chip.enrolled': 'Muka didaftar',

  'biometrics.column.face': 'Muka',
  'biometrics.column.canScan': 'Boleh scan',

  'biometrics.face.enrolled': 'Didaftar',
  'biometrics.face.none': 'Tiada',
  /** A mark's name, so it says which column it answers rather than a bare "ya". */
  'biometrics.canScan.yes': 'Boleh scan',
  'biometrics.canScan.no': 'Tidak boleh scan',
  'biometrics.row.replace': 'Ganti muka',
  'biometrics.row.enrol': 'Daftar muka',
  'biometrics.row.remove': 'Buang muka dari terminal',
  /** Removing a face, confirmed, with what it leaves the person able to do. */
  'biometrics.remove.title': 'Buang muka {name}?',
  'biometrics.remove.description': 'Muka dibuang daripada setiap terminal yang orang ini didaftarkan.',
  'biometrics.remove.otherCredentials':
    'Orang ini masih boleh scan dengan cap jari atau kad yang sudah didaftar.',
  'biometrics.remove.lastCredential':
    'Muka ialah satu-satunya kelayakan orang ini pada terminal, jadi selepas ini mereka tidak boleh scan langsung sehingga didaftar semula — dan terminal tidak akan melaporkan apa-apa ralat.',
  'biometrics.row.expand': 'butiran biometrik',
  'biometrics.row.faceAlt': 'Muka yang didaftar untuk {name}',

  'biometrics.detail.active': 'Aktif',
  'biometrics.detail.active.yes': 'Ya',
  'biometrics.detail.active.no': 'Tidak',
  'biometrics.detail.blockedWarning':
    'Tiada muka, cap jari mahupun kad pada terminal. Orang ini tidak boleh scan sama sekali, dan terminal tidak melaporkan apa-apa ralat apabila mereka mencuba — scan mereka hanya tidak akan sampai.',

  'biometrics.dialog.description': '{name} · No. Staf {employeeNo}',
  'biometrics.dialog.current': 'Muka semasa, dibaca terus dari terminal.',
  'biometrics.dialog.remove': 'Buang',
  'biometrics.dialog.pick': 'Pilih gambar',
  'biometrics.dialog.pick.hint':
    'Muka depan, seorang sahaja. Gambar akan dipotong dan dimampatkan secara automatik untuk memenuhi had terminal.',
  'biometrics.dialog.previewAlt': 'Pratonton gambar yang akan dihantar ke terminal',
  'biometrics.dialog.size': 'Saiz',
  'biometrics.dialog.dimensions': 'Dimensi',
  'biometrics.dialog.quality': 'Kualiti',
  'biometrics.dialog.zoom': 'Rapatkan potongan',
  'biometrics.dialog.submit': 'Daftar ke terminal',
  'biometrics.dialog.submit.pending': 'Menghantar…',
  'biometrics.dialog.sending': 'Menghantar ke setiap terminal yang staf ini diagihkan.',

  'biometrics.error.image': 'Gambar tidak dapat diproses',
  'biometrics.error.compress': 'Gagal memampatkan',
  'biometrics.error.send': 'Gagal menghantar',
  'biometrics.error.remove': 'Gagal membuang',
  'biometrics.error.status': 'Gagal ({status})',
  'biometrics.done.enrolled': 'Muka {name} didaftar pada {count} terminal.',
  'biometrics.done.removed': 'Muka {name} dibuang dari {count} terminal.',
  /**
   * Faces the terminal has accepted the command for but has not collected.
   *
   * The highest-stakes pending state in the application, and `faces.ts` says so where it sets the
   * flag: a face is what somebody scans with, so a queued enrolment reported as done means nobody
   * finds out until the person is standing at the door. `numOfFace` is deliberately only mirrored
   * for a **confirmed** enrolment, so the directory already tells the truth — this is the sentence
   * that makes the dialog agree with it.
   */
  'biometrics.done.pending':
    '{count} terminal belum mengutip gambar ini: {devices}. Ia mengutipnya pada tinjauan berikutnya, dan orang ini tidak boleh scan dengan muka di situ sebelum itu.',
  /**
   * The same wait, the opposite consequence, so not the same sentence.
   *
   * Removing a face queues a delete. Until the unit collects it, the template is still there and
   * still matches — so the person can still scan, which is the reverse of what the enrolment
   * clause says. One label with a swappable verb would have put the wrong consequence on one of
   * the two.
   */
  'biometrics.done.removed.pending':
    '{count} terminal belum mengutip arahan pembuangan: {devices}. Ia mengutipnya pada tinjauan berikutnya, jadi muka itu masih dipadankan di situ sebelum itu.',

  // -------------------------------------------------------------------------
  // Staf › Import Pukal
  // -------------------------------------------------------------------------
  'import.title': 'Import Pukal',
  'import.subtitle':
    'Cipta rekod staf daripada fail CSV. Pratonton mengesahkan setiap baris sebelum apa-apa ditulis.',

  'import.step1': '1. Muat naik fail',
  'import.step1.columns':
    'Kolum dikenali: No. Staf, Nama, No. KP, Telefon, Emel, Jabatan, Lokasi, PIN, Tarikh Lahir, Warganegara. Dengan kebenaran Gaji Bulanan juga: Gaji, Taraf Perkahwinan, Pasangan Bekerja, Bilangan Anak, No. KWSP, No. PERKESO, No. Cukai, Bank, No. Akaun. Hanya No. Staf dan Nama wajib.',
  'import.pick': 'Pilih fail CSV',
  'import.template': 'Muat turun template',
  'import.commas':
    'Nama yang mengandungi koma perlu dalam tanda petik. Parser ini menanganinya kerana nama di Malaysia kerap mengandungi koma — "Ali bin Abu, Dr" akan rosak dengan pemisah biasa.',
  'import.error.read': 'Gagal membaca fail',
  'import.error.status': 'Gagal ({status})',
  'import.error.start': 'Gagal memulakan import',

  'import.preview.count': '{count} baris dibaca',
  'import.preview.subtitle':
    'Tiada apa ditulis pada peringkat ini. Nombor baris sepadan dengan yang dipaparkan dalam Excel.',
  'import.preview.search': 'Cari No. Staf atau nama…',
  'import.preview.empty': 'Tiada baris sepadan.',
  /** Shown as a chip and as a row badge; one label because it is the same state. */
  'import.state.create': 'Akan dicipta',
  'import.state.existing': 'Sudah ada',
  'import.state.problem': 'Ralat',
  'import.column.line': 'Baris',
  /** `{field}` is one of the column names below. */
  'import.problem': '{field}: {message}',
  /**
   * The CSV columns, as the header row and the step-one subtitle name them. The server reports its
   * own field key, which used to reach the screen as `doorPin`.
   */
  'import.field.employeeNo': 'No. Staf',
  'import.field.fullName': 'Nama',
  'import.field.icNo': 'No. KP',
  'import.field.phone': 'Telefon',
  'import.field.email': 'Emel',
  'import.field.department': 'Jabatan',
  'import.field.location': 'Lokasi',
  'import.field.doorPin': 'PIN',
  'import.field.basicSalary': 'Gaji',
  'import.field.dateOfBirth': 'Tarikh Lahir',
  'import.field.citizenship': 'Warganegara',
  'import.field.maritalStatus': 'Taraf Perkahwinan',
  'import.field.spouseWorking': 'Pasangan Bekerja',
  'import.field.childrenCount': 'Bilangan Anak',
  'import.field.epfNo': 'No. KWSP',
  'import.field.socsoNo': 'No. PERKESO',
  'import.field.taxNo': 'No. Cukai',
  'import.field.bankName': 'Bank',
  'import.field.bankAccount': 'No. Akaun',
  'import.field.header': 'Baris pengepala',
  'import.field.row': 'Baris',


  'import.newRefs': 'Jabatan dan lokasi berikut akan dicipta secara automatik:',
  'import.newRefs.departments': 'Jabatan: {names}',
  'import.newRefs.locations': 'Lokasi: {names}',

  'import.step2': '2. Pilih terminal dan mulakan',
  'import.step2.subtitle':
    'Boleh dilangkau. Staf akan dicipta dalam direktori tetapi belum boleh scan sehingga diagihkan ke terminal dan didaftarkan muka.',
  'import.devices': 'Daftar ke terminal',
  'import.commit': 'Import {count} staf',
  'import.commit.hint': 'Staf dicipta dalam direktori, kemudian dihantar ke terminal yang dipilih.',
  'import.commit.hint.existing': '{count} baris yang sudah ada akan dilangkau, tidak ditulis ganti.',
  'import.blocked.problems':
    '{count} baris masih ada ralat. Betulkan dalam fail dan muat naik semula.',
  'import.allExisting': 'Semua baris dalam fail sudah ada dalam direktori.',

  'import.step3': '3. Kemajuan',
  'import.step3.subtitle':
    'Import berjalan di latar belakang dan selamat diulang — baris yang sudah ada dilangkau, bukan ditulis ganti.',
  'import.status.running': 'Berjalan',
  'import.status.done': 'Selesai',
  'import.status.failed': 'Gagal',
  'import.progress.aria': 'Kemajuan import',

  'import.stat.created': 'Dicipta',
  'import.stat.skipped': 'Dilangkau',
  'import.stat.pushed': 'Ke terminal',
  /**
   * What the counter beside it counts, which is not what its label implies.
   *
   * `run()` in `staff/import.ts` increments `pushed` for every outcome whose `ok` is true, and
   * `ok` on a queued protocol means the command was recorded rather than collected. The job
   * reply carries no per-row outcomes, so the browser cannot name which terminals are waiting —
   * it can only stop the figure asserting that all of them have the people. In the tile's own
   * hint rather than a strip, because it is a rule about this one number.
   */
  'import.stat.pushed.hint':
    'Penghantaran yang direkod. Terminal yang mengutip arahannya sendiri hanya memegang orang itu selepas tinjauan berikutnya, jadi angka ini bukan kiraan terminal yang sudah mengesahkan.',
  'import.stat.pushFailed': 'Gagal ke terminal',

  'import.failures.count': '{count} penghantaran ke terminal gagal',
  'import.failures.column.terminal': 'Terminal',
  'import.failures.column.error': 'Ralat',
  'import.failures.hint':
    'Guna butang segerak semula pada rekod staf selepas terminal dapat dihubungi.',
  'import.done':
    'Import selesai. Langkah seterusnya: daftarkan muka di skrin Daftar Muka & Kad — staf yang dicipta belum boleh mengimbas sehingga itu.',

  // -------------------------------------------------------------------------
  // Staf › Pemetaan ID Terminal
  // -------------------------------------------------------------------------
  'mapping.title': 'Pemetaan ID Terminal',
  'mapping.subtitle':
    'Terminal hanya melaporkan nombornya sendiri, bukan muka. Pemetaan ini satu-satunya penghubung antara scan dan orang.',
  'mapping.tabs.aria': 'Barisan pemetaan',
  'mapping.tab.unmapped': 'Belum Dipetakan',
  'mapping.tab.unconfirmed': 'Belum Disahkan',
  'mapping.tab.import': 'Baca Dari Terminal',
  'mapping.error.load': 'Gagal memuatkan data',

  'mapping.import.count': '{count} terminal',
  'mapping.import.subtitle':
    'Untuk terminal yang sudah diisi oleh alat lain atau secara manual di keypad.',
  'mapping.import.search': 'Cari terminal, alamat atau lokasi…',
  'mapping.import.viaConnector': 'melalui connector',
  'mapping.import.action': 'Baca senarai pengguna',
  'mapping.import.dialog.title': 'Baca senarai pengguna {device}',
  'mapping.import.dialog.description': 'Senarai dibaca dari terminal; tiada apa ditulis kepadanya.',
  'mapping.import.dialog.submit': 'Baca senarai',
  'mapping.import.dialog.pending': 'Membaca…',
  'mapping.import.unconfirmed': 'belum disahkan',
  'mapping.import.note':
    'ID yang sama tepat dengan No. Staf akan dipadan automatik tetapi kekal {emphasis} — padanan nombor yang tepat adalah bukti kuat, bukan bukti mutlak.',
  'mapping.import.noDevices': 'Tiada terminal berdaftar.',
  'mapping.import.error': 'Import gagal',
  'mapping.import.done':
    '{device}: {users} pengguna dibaca — {auto} dipadan automatik, {existing} sudah ada, {review} perlu semakan.',

  'mapping.unmapped.none': 'Semua ID terminal sudah dipetakan',
  'mapping.unmapped.count': '{count} ID belum dipetakan',
  'mapping.unmapped.subtitle':
    'Setiap ID di sini adalah orang yang scan tetapi kehadirannya tidak direkodkan ke mana-mana.',
  'mapping.unmapped.lostScans':
    '{scans} scan daripada {ids} ID sudah hilang. Kehadiran mereka tidak direkodkan — petakan ID itu dan sejarahnya akan dijana semula.',
  'mapping.unmapped.search': 'Cari ID atau nama di terminal…',
  'mapping.unmapped.empty': 'Semua ID terminal sudah dipetakan kepada seseorang.',

  'mapping.column.terminal': 'Terminal',
  'mapping.column.terminalId': 'ID di terminal',
  'mapping.column.terminalName': 'Nama di terminal',
  'mapping.column.biometrics': 'Biometrik',
  'mapping.column.lostScans': 'Scan hilang',
  'mapping.column.matchedTo': 'Dipadan kepada',
  'mapping.column.matchedAt': 'Dipadan pada',
  'mapping.column.mapped': 'Dipetakan',
  'mapping.column.unconfirmed': 'Belum disahkan',
  'mapping.column.unmapped': 'Belum dipetakan',

  'mapping.row.noName': 'tiada',
  'mapping.row.lost': '{count} hilang',
  'mapping.row.map': 'Petakan kepada staf',
  'mapping.row.dismiss': 'Ketepikan ID ini',
  'mapping.row.expand': 'butiran ID',

  'mapping.detail.firstSeen': 'Kali pertama dilihat',
  'mapping.detail.lastSeen': 'Kali terakhir dilihat',
  'mapping.detail.heldScans': 'Scan tertahan',
  'mapping.detail.face': 'Muka',
  'mapping.detail.fingerprint': 'Cap jari',
  'mapping.detail.card': 'Kad',
  'mapping.detail.nameWarning':
    'Nama di terminal tidak digunakan untuk memadan. Ia boleh disunting di keypad, dan nama tidak unik pada 5000 orang — satu baris yang salah akan mengkreditkan kehadiran seorang kepada orang lain tanpa apa-apa ralat timbul.',

  'mapping.unconfirmed.none': 'Tiada pemetaan menunggu pengesahan',
  'mapping.unconfirmed.count': '{count} pemetaan menunggu pengesahan',
  'mapping.unconfirmed.subtitle':
    'Dipadan kerana ID terminal sama tepat dengan No. Staf. Itu bukti kuat, bukan bukti mutlak.',
  'mapping.unconfirmed.empty': 'Tiada pemetaan menunggu pengesahan.',
  'mapping.unconfirmed.search': 'Cari ID, nama atau No. Staf…',
  'mapping.unconfirmed.confirm': 'Sahkan pemetaan ini',
  'mapping.unconfirmed.error': 'Pengesahan gagal',
  'mapping.unconfirmed.warning':
    'Sahkan hanya selepas memastikan orangnya betul. Selepas disahkan, scan lampau yang terlepas akan dijana semula menjadi punch — jadi pemetaan yang salah akan menulis sejarah kehadiran orang lain.',

  'mapping.confirm.title': 'Sahkan pemetaan ID {employeeNo}',
  'mapping.confirm.description': '{device} · dipadan kepada {name} ({staffNo})',
  'mapping.confirm.submit': 'Sahkan',

  'mapping.remap.action': 'Petakan kepada staf lain',
  'mapping.remap.description': '{device} · ID {employeeNo} · kini dipadan kepada {name}',
  'mapping.remap.note':
    '{name} kekal memegang punch yang sudah direkodkan melalui padanan ini. Hanya scan seterusnya, dan scan lampau yang belum menjadi punch, akan dikreditkan kepada pilihan baharu.',
  'mapping.remap.unchanged': 'Ini orang yang sudah dipadan',
  'mapping.remap.submit': 'Petakan semula',
  'mapping.remap.done': 'ID {employeeNo} kini dipetakan kepada {name}. {note}',

  'mapping.dismiss.title': 'Ketepikan ID {employeeNo}',
  'mapping.dismiss.note':
    'ID ini kekal pada terminal dan masih boleh scan. Ia hanya disembunyikan dari senarai ini, dan scan seterusnya tidak akan memaparkannya semula.',
  'mapping.dismiss.note.scanning':
    'ID ini sudah scan {count} kali, jadi ia mungkin seseorang yang kehadirannya sedang hilang. Ia kekal pada terminal; mengetepikannya hanya menyembunyikannya, dan scan seterusnya tidak akan memaparkannya semula.',
  'mapping.dismiss.submit': 'Ketepikan',
  'mapping.dismiss.done': 'ID {employeeNo} pada {device} diketepikan.',
  'mapping.dismiss.error': 'Gagal mengetepikan ID',

  'mapping.dialog.title': 'Petakan ID terminal',
  'mapping.dialog.description': '{device} · ID {employeeNo}',
  'mapping.dialog.description.named': '{device} · ID {employeeNo} · nama di terminal "{name}"',
  'mapping.dialog.pickHint':
    'Staf aktif sahaja, ikut nama, No. Staf atau No. KP. Nama di terminal hanya titik mula carian.',
  'mapping.dialog.pickFirst': 'Pilih staf dahulu',
  'mapping.dialog.clash.reason': 'Staf ini sudah memegang ID lain pada terminal ini',
  'mapping.dialog.clash.note':
    '{name} sudah memegang ID {employeeNo} pada terminal ini. Seorang tidak boleh memegang dua ID pada satu terminal — kehadirannya akan terbelah antara kedua-duanya.',
  'mapping.dialog.note':
    'Memetakan ID ini akan menjana semula punch untuk scan lampau yang terlepas, jadi sejarah kehadiran turut dipulihkan.',
  'mapping.dialog.submit': 'Petakan',
  'mapping.dialog.error': 'Pemetaan gagal',
  'mapping.dialog.done': '{name} dipetakan ke ID {employeeNo}. {note}',

  /**
   * What `POST /api/identity/map` reports it did with the held scans.
   *
   * Returned as a key with the count alongside, not as a finished sentence: the route has
   * no reader whose language to consult, and the number sits in a different place in
   * different languages.
   */
  'mapping.confirmed.backfilled':
    '{count} scan lampau telah dijana semula. Jalankan kira semula kehadiran untuk julat tarikh berkenaan.',
  'mapping.confirmed.nothingToBackfill': 'Tiada scan lampau untuk dijana semula.',
  'mapping.unconfirmed.done': 'Pemetaan ID {employeeNo} kepada {name} disahkan. {note}',

  // -------------------------------------------------------------------------
  // Staf › Direktori Staf › Dari Terminal
  //
  // Reading a terminal's own user list and holding it as a dated reading.
  //
  // The first four are the refusals the SERVER sends — `/api/identity/roster/*` answers with the
  // key in `code` and the source wording in the message, the same exception `screenLabel()` makes
  // for a refused permission. They are registered here rather than written inline in the route for
  // the usual reason: a route runs with no reader whose language could be consulted, and these
  // sentences end up on the screen beside the control they grey out. Everything after them is the
  // screen's own wording, in the same group because a translator opening it is working on one tab.
  //
  // A sentence rather than an empty table, deliberately. A terminal that cannot be asked for its
  // user list has no list — which is a different fact from having an empty one, and the second is
  // what an operator would otherwise conclude while deciding the unit was broken.
  // -------------------------------------------------------------------------
  /**
   * A protocol that cannot be asked.
   *
   * ZKTeco TA Push is dial-out: the terminal reports to us and we cannot ask it anything, so there
   * is nothing to call. `{protocol}` rather than a protocol-specific sentence, because the same
   * fact holds for every callback protocol added later.
   */
  'terminalRoster.unavailable.protocol':
    'Protokol {protocol} tidak boleh ditanya senarai penggunanya. Terminal itu yang menghantar kepada kami dan kami tidak boleh bertanya kepadanya, jadi tiada senarai untuk dibaca — bukan senarai yang kosong.',
  /**
   * Behind a connector, which is a fact about the route and not about the unit.
   *
   * Decided before the protocol for that reason: a Hikvision terminal behind a connector could
   * answer this perfectly well if the cloud could reach it, so telling somebody its protocol cannot
   * be asked would be false and would send them looking at the wrong thing.
   */
  'terminalRoster.unavailable.connector':
    'Terminal ini dicapai melalui connector tapak, yang menghantar arahan dan tidak menjawab bacaan. Senarai penggunanya tidak boleh dibaca dari sini.',
  'terminalRoster.unavailable.noDriver':
    'Tiada pemandu untuk protokol terminal ini, jadi senarai penggunanya tidak boleh dibaca.',
  /** The single-flight guard refusing a second read of the same terminal. */
  'terminalRoster.pull.busy': 'Bacaan bagi terminal ini sedang berjalan.',

  /**
   * What the tab itself says, in the two views it has: the terminals, then one terminal's people.
   *
   * The subtitle carries the whole safety property of the screen, which is why it is a sentence on
   * the panel and not a tooltip: a terminal's user list is whoever somebody put on the unit —
   * another tool, by hand at the keypad, years before this system arrived — so reading it says what
   * the unit believes and not who works here. Nothing in it becomes a staff record until a person
   * accepts it, and the wording says so where the list is read rather than where it is accepted.
   */
  'terminalRoster.subtitle':
    'Siapa yang terminal simpan dalam senarai penggunanya sendiri, dibaca pada satu masa tertentu. Ini bacaan terminal, bukan rekod staf — ia diganti sepenuhnya oleh bacaan berikutnya, dan tiada apa di sini menjadi staf sampai seseorang menerimanya.',

  'terminalRoster.device.count': '{count} terminal',
  'terminalRoster.device.subtitle':
    'Baca satu terminal, kemudian semak senarainya. Membaca tidak menulis apa-apa kepada terminal dan tidak mencipta sesiapa.',
  'terminalRoster.device.search': 'Cari terminal, alamat atau lokasi…',
  'terminalRoster.device.empty': 'Tiada terminal aktif berdaftar.',

  'terminalRoster.column.readAt': 'Dibaca pada',
  'terminalRoster.column.people': 'Dalam senarai',
  /** Both the empty date cell and the status badge for a terminal nothing has read yet. */
  'terminalRoster.never': 'Belum dibaca',

  'terminalRoster.row.pull': 'Baca senarai pengguna terminal',
  'terminalRoster.row.open': 'Buka senarai yang dibaca',

  /**
   * The state of the last read attempt, as a badge.
   *
   * Three states and not two, because a read runs in the background: without `pending` on the
   * screen there is nothing between pressing the action and the list appearing, and a terminal
   * being read looks identical to one nobody has touched.
   */
  'terminalRoster.status.pending': 'Sedang membaca',
  'terminalRoster.status.succeeded': 'Siap dibaca',
  'terminalRoster.status.failed': 'Bacaan gagal',
  /**
   * Why the last attempt failed, in the driver's own words.
   *
   * On the row rather than in a panel-wide note: it is true of one terminal, and a strip above the
   * table would make a single flaky unit read as the screen being broken. A failed re-read leaves
   * the previous reading in place, so this sits beside a people count that is still correct.
   */
  'terminalRoster.failed.reason': 'Bacaan terakhir gagal: {error}',

  'terminalRoster.people.count': '{count} orang dalam senarai {device}',
  'terminalRoster.people.subtitle':
    'Dibaca {when}. Nama datang dari terminal dan boleh disunting pada papan kekunci — ia petunjuk carian, bukan padanan.',
  'terminalRoster.people.empty': 'Terminal ini melaporkan senarai pengguna yang kosong.',
  /**
   * The table's own empty state for a readable terminal with no reading yet.
   *
   * Distinct from `terminalRoster.people.empty` on purpose: "nothing has been read" and "the
   * terminal said there is nobody" are different facts, and only one of them is answered by
   * pressing read. An unreadable terminal shows its refusal sentence here instead — an empty table
   * would read as "nobody is in there".
   */
  'terminalRoster.empty': 'Terminal ini belum pernah dibaca.',
  'terminalRoster.back': 'Kembali ke senarai terminal',

  'terminalRoster.chip.unmatched': 'Belum dipetakan',
  'terminalRoster.chip.matched': 'Sudah dipetakan',

  'terminalRoster.row.accept': 'Petakan kepada staf yang sudah ada',
  /**
   * Opening the staff form with the terminal's own identifier filled in.
   *
   * The wording says what pressing it does and does not do, because the row it sits on came from a
   * terminal and the thing somebody fears here is that the screen invents employees. It opens a
   * form; the save is the existing `POST /api/staff`, with a person filling it in.
   */
  'terminalRoster.row.createStaff': 'Buka borang staf baharu — tiada apa disimpan sampai anda hantar',
  /** On the greyed accept action, so the reason is read where somebody reaches for it. */
  'terminalRoster.row.alreadyMapped': 'Sudah dipetakan kepada {name}',

  'terminalRoster.pull.title': 'Baca senarai pengguna {device}',
  'terminalRoster.pull.note':
    'Bacaan berjalan di latar belakang: unit penuh memegang sampai 1500 orang, dan membacanya atas pautan hospital mengambil masa lebih lama daripada mana-mana permintaan pelayar boleh tunggu. Anda boleh menutup halaman ini — bacaan diteruskan.',
  'terminalRoster.pull.supersedes':
    'Bacaan ini {emphasis} bacaan sebelumnya bagi terminal ini. Pemetaan yang sudah diterima tidak terjejas — ia tinggal dalam Pemetaan ID Terminal.',
  'terminalRoster.pull.supersedes.emphasis': 'menggantikan sepenuhnya',
  'terminalRoster.pull.started': 'Bacaan {device} sedang berjalan. Ia muncul di sini bila siap.',
  'terminalRoster.pull.error': 'Bacaan tidak dapat dimulakan',

  // -------------------------------------------------------------------------
  // Staf › Jabatan & Lokasi
  // -------------------------------------------------------------------------
  'org.title': 'Jabatan & Lokasi',
  'org.subtitle':
    'Struktur organisasi dan tapak fizikal. Kedua-duanya dirujuk oleh rekod staf, jadi ia tidak boleh dibuang selagi masih digunakan.',
  'org.tabs.aria': 'Struktur organisasi',
  'org.tab.departments': 'Jabatan',
  'org.tab.locations': 'Lokasi',

  'org.dept.count': '{count} jabatan',
  'org.dept.subtitle':
    '{staff} staf diagihkan. Import pukal juga mencipta jabatan secara automatik.',
  'org.dept.add': 'Tambah Jabatan',
  'org.dept.search': 'Cari nama atau kod jabatan…',
  'org.dept.empty': 'Belum ada jabatan sepadan.',
  'org.dept.error.load': 'Gagal memuatkan jabatan',
  'org.dept.removed': 'Jabatan "{name}" dibuang.',
  'org.dept.saved': 'Jabatan "{name}" disimpan.',

  'org.dept.column.name': 'Nama',
  'org.dept.column.code': 'Kod',
  'org.dept.column.parent': 'Induk',
  'org.dept.column.children': 'Sub-jabatan',
  'org.dept.column.staff': 'Staf',

  'org.dept.row.edit': 'Kemas kini jabatan',
  'org.dept.row.remove': 'Buang jabatan',
  'org.dept.row.locked': '{staff} staf dan {children} sub-jabatan masih terikat',
  'org.dept.row.expand': 'butiran jabatan',

  'org.dept.detail.parent': 'Jabatan induk',
  'org.dept.detail.topLevel': 'Aras tertinggi',
  'org.dept.detail.staff': 'Staf diagihkan',
  'org.dept.detail.id': 'ID jabatan',
  'org.dept.detail.locked':
    'Tidak boleh dibuang selagi {staff} staf dan {children} sub-jabatan masih merujuknya. Pindahkan mereka dahulu — membuang jabatan ini tidak sepatutnya melepaskan ikatan staf sebagai efek sampingan.',

  'org.dept.remove.title': 'Buang jabatan "{name}"?',
  'org.dept.remove.body': 'Tiada staf atau sub-jabatan terikat padanya, jadi ia selamat dibuang.',

  'org.dept.dialog.edit': 'Kemas kini jabatan',
  'org.dept.dialog.create': 'Tambah jabatan',
  'org.dept.dialog.parent.none': 'Tiada — aras tertinggi',

  'org.loc.count': '{count} lokasi',
  'org.loc.subtitle':
    'Koordinat dan radius dikumpul sekarang walaupun check-in app belum dibina — nilai itu milik tapak, bukan milik app.',
  'org.loc.add': 'Tambah Lokasi',
  'org.loc.search': 'Cari nama atau alamat lokasi…',
  'org.loc.empty': 'Belum ada lokasi sepadan.',
  'org.loc.error.load': 'Gagal memuatkan lokasi',
  'org.loc.removed': 'Lokasi "{name}" dibuang.',
  'org.loc.saved': 'Lokasi "{name}" disimpan.',
  'org.loc.missingCoords':
    '{count} lokasi belum ada koordinat. Tanpanya, check-in melalui app tidak boleh dihadkan kepada kawasan itu — dan itu hanya akan disedari selepas app dibina.',

  'org.loc.column.coords': 'Koordinat',
  'org.loc.column.radius': 'Radius',
  'org.loc.column.devices': 'Terminal',
  'org.loc.coords.unset': 'belum ditetapkan',

  'org.loc.row.edit': 'Kemas kini lokasi',
  'org.loc.row.remove': 'Buang lokasi',
  'org.loc.row.locked': '{staff} staf dan {devices} terminal masih terikat',
  'org.loc.row.expand': 'butiran lokasi',

  'org.loc.detail.address': 'Alamat',
  'org.loc.detail.latitude': 'Latitud',
  'org.loc.detail.longitude': 'Longitud',
  'org.loc.detail.radius': 'Radius geofence',
  'org.loc.detail.devices': 'Terminal di sini',
  'org.loc.detail.id': 'ID lokasi',

  'org.loc.remove.title': 'Buang lokasi "{name}"?',
  'org.loc.remove.body': 'Tiada staf atau terminal terikat padanya, jadi ia selamat dibuang.',

  'org.loc.dialog.edit': 'Kemas kini lokasi',
  'org.loc.dialog.create': 'Tambah lokasi',
  'org.loc.dialog.radius': 'Radius geofence (meter)',
  'org.loc.map.search.placeholder': 'Cari tempat atau alamat…',
  'org.loc.map.search': 'Cari',
  'org.loc.map.search.none': 'Tiada tempat dijumpai. Cuba nama yang lebih umum, contohnya nama bandar.',
  'org.loc.map.search.failed': 'Carian tidak dapat dihubungi. Anda masih boleh klik pada peta atau taip koordinat.',
  'org.loc.map.hint': 'Klik pada peta untuk meletakkan penanda, atau seret penanda ke tempat yang betul. Bulatan biru ialah kawasan geofence.',
  'org.loc.dialog.radius.hint':
    'Digunakan nanti untuk check-in melalui aplikasi. Antara 20 dan 5000 meter.',
  'org.loc.dialog.note':
    'Tanpa koordinat, check-in melalui aplikasi tidak boleh dihadkan kepada kawasan ini.',

  // -------------------------------------------------------------------------
  // Hari dalam minggu
  //
  // Keyed by `getUTCDay()` so the index is the lookup. Shared because the holiday list
  // names the day and the general settings tab offers two of them as the week's first day.
  // -------------------------------------------------------------------------
  'weekday.0': 'Ahad',
  'weekday.1': 'Isnin',
  'weekday.2': 'Selasa',
  'weekday.3': 'Rabu',
  'weekday.4': 'Khamis',
  'weekday.5': 'Jumaat',
  'weekday.6': 'Sabtu',

  // -------------------------------------------------------------------------
  // Jadual › Cuti Umum
  // -------------------------------------------------------------------------
  'holidays.title': 'Cuti Umum',
  'holidays.subtitle':
    'Cuti mempengaruhi pengiraan gaji: hari cuti tanpa scan direkod sebagai bercuti, bukan tidak hadir.',
  'holidays.count': '{count} hari cuti dalam {year}',
  'holidays.section.subtitle':
    'Cuti Sarawak berbeza dari negeri lain, dan tarikh cuti Islam boleh berubah dengan pengumuman lewat.',
  'holidays.add': 'Tambah Cuti',
  'holidays.error.load': 'Gagal memuatkan cuti',
  'holidays.empty': 'Belum ada cuti direkod untuk {year}.',
  'holidays.search': 'Cari nama cuti…',

  'holidays.chip.public': 'Cuti umum',
  'holidays.chip.company': 'Cuti syarikat',
  'holidays.filter.allScopes': 'Semua negeri',

  'holidays.column.date': 'Tarikh',
  'holidays.column.day': 'Hari',
  'holidays.column.name': 'Nama',
  'holidays.column.scope': 'Liputan',
  'holidays.column.kind': 'Jenis',
  'holidays.weekend': 'hujung minggu',
  'holidays.row.remove': 'Buang cuti',

  'holidays.remove.title': 'Buang "{name}"?',
  'holidays.remove.body': '{date} akan menjadi hari kerja biasa semula.',
  'holidays.remove.gazetted':
    'Hari ini datang dari warta, jadi sync seterusnya untuk tahun itu akan memasukkannya semula.',
  'holidays.removed': '"{name}" dibuang.',
  /**
   * Appended as its own sentence only when the date has already been computed. The engine never
   * computes a day that has not happened, so a future change needs nothing further.
   */
  'holidays.recompute':
    'Kehadiran {date} sudah dikira — jalankan kira semula untuk tarikh itu supaya rekodnya mengikut perubahan ini.',

  'holidays.dialog.title': 'Tambah cuti',
  'holidays.dialog.description':
    'Cuti umum atau hari yang diisytiharkan oleh organisasi sendiri.',
  'holidays.dialog.name.placeholder': 'cth. Hari Gawai',
  'holidays.dialog.company': 'Cuti syarikat',
  'holidays.dialog.company.hint':
    'Hari yang diisytiharkan sendiri, bukan cuti umum. Sync warta tidak pernah menyentuhnya.',
  'holidays.dialog.company.hint.off':
    'Tanpa tanda ini hari ini dianggap warta, dan sync seterusnya untuk {year} akan menggantikannya.',
  'holidays.dialog.submit': 'Tambah',
  'holidays.error.add': 'Gagal menambah',
  'holidays.added': '"{name}" ditambah pada {date}.',

  // -------------------------------------------------------------------------
  // Jadual › Kalendar Kerja
  // -------------------------------------------------------------------------
  'roster.title': 'Jadual Bertugas',
  'roster.subtitle':
    'Pilih sel, kemudian pilih shift atau rehat. Klik nama untuk memilih seluruh bulan. Cuti datang dari Permohonan Cuti, bukan dari sini.',
  'roster.count': '{count} staf dalam paparan ini',
  'roster.search': 'Cari nama atau No. Staf…',
  'roster.error.load': 'Gagal memuatkan jadual',
  'roster.error.save': 'Gagal menyimpan jadual',
  'roster.error.clear': 'Gagal mengosongkan',
  'roster.empty': 'Tiada staf untuk dipaparkan.',

  'roster.selected': '{count} hari dipilih',
  'roster.apply.shift': 'Jadualkan {code} ({name})',
  'roster.apply.rest': 'Rehat',
  'roster.apply.clear': 'Kosongkan',
  'roster.selection.drop': 'Buang pilihan',
  'roster.saved': '{count} hari dikemas kini dan kehadirannya dikira semula.',
  'roster.cleared': '{count} hari dikosongkan dan kehadirannya dikira semula.',
  /** Appended as its own sentence when an approved leave request held some of the chosen days. */
  'roster.kept':
    '{count} hari cuti yang diluluskan tidak diubah — batalkan permohonan cuti untuk menukarnya.',

  'roster.caption': 'Kalendar kerja bulanan. Klik sel untuk memilih, kemudian pilih shift.',
  'roster.column.staff': 'Staf',
  'roster.selectMonth': 'Pilih seluruh bulan untuk {name}',

  /**
   * The accessible name for one grid cell.
   *
   * Built from two labels because the state part varies: a scheduled cell names its shift,
   * an empty one says so. Both go in the same slot.
   */
  'roster.cell.aria': '{name}, {day} {month}, {state}',
  'roster.cell.unscheduled': 'belum dijadualkan',
  'roster.cell.work': 'kerja',
  'roster.cell.rest': 'rehat',
  'roster.cell.leave': 'cuti',
  'roster.cell.halfLeave.am': 'cuti pagi',
  'roster.cell.halfLeave.pm': 'cuti petang',
  'roster.cell.held':
    'Cuti diluluskan, permohonan {ref}. Batalkan permohonan itu untuk menukar hari ini.',
  /** One letter each, drawn in a 28px cell. Translated, because the letter is the first one of the word. */
  'roster.cell.rest.short': 'R',
  'roster.cell.leave.short': 'C',
  'roster.cell.work.short': 'K',
  /** An entry type named on its own: the calendar's key and the badge on a person's roster tab. */
  'roster.entry.work': 'Kerja',
  'roster.entry.rest': 'Rehat',
  'roster.entry.leave': 'Cuti',
  'roster.legend.unscheduled': 'Belum dijadualkan',

  'roster.legend.halfLeave': 'Cuti separuh hari (jalur atas: pagi, bawah: petang)',
  // -------------------------------------------------------------------------
  // Jadual › Shift & Waktu Kerja
  // -------------------------------------------------------------------------
  'shifts.title': 'Syif',
  'shifts.subtitle':
    'Pola waktu kerja menentukan bila seseorang sepatutnya bekerja. Shift memberi pola itu satu kod untuk digunakan pada kalendar.',
  'shifts.tabs.aria': 'Definisi jadual',
  'shifts.tab.patterns': 'Pola Waktu Kerja',
  'shifts.tab.shifts': 'Shift',

  /** Work-pattern kind, stored as an enum. */
  'patternKind.regular': 'Biasa',
  'patternKind.shift': 'Shift',
  'patternKind.standby': 'Bersedia',

  'shifts.pattern.count': '{count} pola waktu kerja',
  'shifts.pattern.subtitle':
    '{overnight} melintasi tengah malam. Setiap pola boleh mempunyai beberapa blok masa — perlu untuk shift berpecah.',
  'shifts.pattern.add': 'Tambah Pola',
  'shifts.pattern.search': 'Cari nama pola…',
  'shifts.pattern.empty': 'Belum ada pola waktu kerja.',
  'shifts.pattern.error.load': 'Gagal memuatkan pola',
  'shifts.pattern.removed': 'Pola "{name}" dibuang.',
  'shifts.pattern.saved': 'Pola "{name}" disimpan.',
  /** Returned as a key by `routes/schedule.ts` when a pattern's time blocks were rewritten. */
  'shifts.pattern.blocksChanged':
    'Blok masa diubah. Jalankan kira semula kehadiran untuk tarikh terjejas supaya rekod lama mencerminkan peraturan baharu.',

  'shifts.pattern.column.name': 'Nama',
  'shifts.pattern.column.kind': 'Jenis',
  'shifts.pattern.column.blocks': 'Blok masa',
  'shifts.pattern.column.dailyHours': 'Jam sehari',
  'shifts.pattern.column.staff': 'Staf',
  'shifts.pattern.column.shifts': 'Shift',

  'shifts.pattern.overnight': 'tengah malam',
  'shifts.pattern.row.edit': 'Kemas kini pola',
  'shifts.pattern.row.remove': 'Buang pola',
  'shifts.pattern.row.locked': '{staff} staf dan {shifts} shift masih merujuknya',
  'shifts.pattern.row.expand': 'butiran pola',

  'shifts.block.column.block': 'Blok',
  'shifts.block.column.start': 'Mula',
  'shifts.block.column.end': 'Tamat',
  'shifts.block.column.break': 'Rehat',
  'shifts.block.column.graceBefore': 'Toleransi sebelum',
  'shifts.block.column.graceAfter': 'Toleransi selepas',
  'shifts.block.nextDay': '+1 hari',

  'shifts.pattern.detail.overnight':
    'Pola ini melintasi tengah malam. Shift 22:00–07:00 difailkan pada tarikh kerja ia dimulakan, bukan tarikh ia berakhir — kalau tidak, satu malam kerja akan berpecah antara dua hari dalam laporan.',

  'shifts.pattern.remove.title': 'Buang pola "{name}"?',
  'shifts.pattern.remove.body': 'Tiada staf atau shift merujuknya, jadi ia selamat dibuang.',

  'shifts.pattern.dialog.edit': 'Kemas kini pola waktu kerja',
  'shifts.pattern.dialog.create': 'Tambah pola waktu kerja',
  'shifts.pattern.dialog.description': 'Blok masa menentukan bila kehadiran diukur terhadapnya.',
  'shifts.pattern.dialog.blocks': 'Blok masa',
  'shifts.pattern.dialog.blockLabel': 'Blok {order}',
  'shifts.pattern.dialog.removeBlock': 'Buang blok {order}',
  'shifts.pattern.field.description': 'Keterangan',
  'shifts.pattern.dialog.break': 'Rehat (min)',
  'shifts.pattern.dialog.endsNextDay': 'Tamat hari esok',
  'shifts.pattern.dialog.endsNextDay.hint': 'Difailkan pada tarikh blok ini bermula.',
  'shifts.pattern.dialog.graceBefore': 'Toleransi sebelum (min)',
  'shifts.pattern.dialog.graceAfter': 'Toleransi selepas (min)',
  'shifts.pattern.dialog.addBlock': 'Tambah blok',
  /** One title for the active box in both dialogs on this screen; the hints say what each means. */
  'shifts.dialog.active': 'Aktif',
  'shifts.pattern.dialog.active.hint':
    'Pola tidak aktif tidak ditawarkan untuk shift baharu. Staf dan shift yang sudah merujuknya tidak berubah.',
  'shifts.shift.dialog.active.hint':
    'Shift tidak aktif tidak ditawarkan pada kalendar kerja. Hari yang sudah dijadualkan dengannya tidak berubah.',
  'shifts.pattern.dialog.overlapWarning':
    'Tetingkap toleransi tidak boleh bertindih antara blok. Jika bertindih, satu scan boleh memenuhi dua blok dan pilihan menjadi bergantung pada susunan pemprosesan. Pelayan akan menolaknya.',

  'shifts.shift.count': '{count} shift',
  'shifts.shift.subtitle':
    'Kod pendek yang digunakan pada kalendar kerja. Setiap satu merujuk satu pola waktu kerja.',
  'shifts.shift.add': 'Tambah Shift',
  'shifts.shift.search': 'Cari kod atau nama shift…',
  'shifts.shift.empty': 'Belum ada shift.',
  'shifts.shift.error.load': 'Gagal memuatkan shift',
  'shifts.shift.removed': 'Shift "{code}" dibuang.',
  'shifts.shift.saved': 'Shift "{code}" disimpan.',
  'shifts.shift.needPattern':
    'Cipta pola waktu kerja dahulu — shift merujuk kepada pola untuk mengetahui waktunya, jadi ia tidak boleh wujud tanpa satu.',

  'shifts.shift.column.code': 'Kod',
  'shifts.shift.column.name': 'Nama',
  'shifts.shift.column.pattern': 'Pola waktu kerja',
  'shifts.shift.column.hours': 'Waktu',
  'shifts.shift.column.rosterDays': 'Hari dijadualkan',

  'shifts.shift.row.edit': 'Kemas kini shift',
  'shifts.shift.row.remove': 'Buang shift',
  'shifts.shift.row.locked': '{count} hari kalendar masih menggunakannya',

  'shifts.shift.remove.title': 'Buang shift "{code}"?',
  'shifts.shift.remove.body': 'Tiada hari kalendar menggunakannya, jadi ia selamat dibuang.',

  'shifts.shift.dialog.edit': 'Kemas kini shift',
  'shifts.shift.dialog.create': 'Tambah shift',
  'shifts.shift.dialog.description': 'Kod pendek dan warna yang muncul pada kalendar kerja.',
  'shifts.shift.dialog.code.hint': 'cth. P, M, N',
  'shifts.shift.dialog.colour': 'Warna',

  // -------------------------------------------------------------------------
  // Jadual › Permohonan Cuti
  // -------------------------------------------------------------------------
  'leave.title': 'Permohonan Cuti',
  'leave.subtitle':
    'Kelulusan menulis hari cuti ke kalendar kerja dan mengira semula kehadiran — tanpa itu, orang yang diluluskan cutinya masih dilaporkan tidak hadir.',
  'leave.tab.types': 'Jenis Cuti',

  'leave.request.subtitle':
    'Hari rehat dan cuti umum tidak dikira terhadap kelayakan — mengenakan cuti tahunan untuk hari Ahad adalah ralat yang muncul sebagai rungutan, bukan sebagai pepijat.',
  'leave.request.add': 'Permohonan Baharu',
  'leave.request.search': 'Cari nama, no. staf atau sebab…',
  'leave.request.empty': 'Tiada permohonan sepadan dengan penapis ini.',
  'leave.request.error.load': 'Gagal memuatkan permohonan',
  'leave.filter.allTypes': 'Semua jenis cuti',

  'leave.column.staff': 'Staf',
  'leave.column.type': 'Jenis cuti',
  'leave.column.period': 'Tempoh',
  'leave.column.days': 'Hari',
  'leave.column.status': 'Status',
  'leave.column.appliedAt': 'Dimohon',

  'leave.row.unpaid': 'tanpa gaji',
  'leave.row.approve': 'Luluskan — menulis hari cuti ke kalendar',
  'leave.row.reject': 'Tolak dengan sebab',
  'leave.row.cancelApproved': 'Batalkan — membuang hari cuti dari kalendar',
  'leave.row.cancelPending': 'Batalkan permohonan',
  'leave.row.expand': 'butiran permohonan',

  'leave.detail.paid': 'Dibayar',
  'leave.detail.paid.yes': 'Ya',
  'leave.detail.paid.no': 'Tidak',
  'leave.detail.period': '{from} hingga {to}',
  'leave.detail.workingDays': 'Hari bekerja dikira',
  'leave.detail.decidedAt': 'Diputuskan',
  'leave.detail.decidedAt.pending': 'Belum',
  'leave.detail.requestId': 'ID permohonan',
  'leave.detail.reasonHeading': 'Sebab permohonan',
  'leave.detail.decisionNote': 'Nota keputusan: {note}',
  'leave.detail.notRestored': 'tidak',
  'leave.detail.replacedRoster':
    'Kelulusan ini menggantikan shift yang sudah ada pada kalendar. Jika permohonan dibatalkan, shift asal {emphasis} dipulihkan — kalendar tidak menyimpan sejarah apa yang digantikan.',

  'leave.new.title': 'Permohonan cuti baharu',
  'leave.new.description':
    'Pilih staf, jenis cuti dan tempoh. Hari bekerja dikira secara automatik.',
  'leave.new.searchStaff': 'Cari staf',
  'leave.new.searchStaff.placeholder': 'Nama atau no. staf',
  'leave.new.searching': 'Mencari',
  'leave.new.noMatch': 'Tiada staf sepadan.',
  'leave.new.change': 'Tukar',
  'leave.new.type': 'Jenis cuti',
  'leave.new.type.annual': '{code} — {name} ({days} hari/tahun)',
  'leave.new.type.unlimited': '{code} — {name} (tiada had)',
  'leave.new.type.unpaidSuffix': '· tanpa gaji',
  'leave.new.portion': 'Tempoh',
  'leave.new.portion.full': 'Sehari penuh atau lebih',
  'leave.new.portion.am': 'Separuh hari: pagi',
  'leave.new.portion.pm': 'Separuh hari: petang',
  'leave.new.portion.hint': 'Separuh hari untuk satu tarikh sahaja dan dicaj 0.5 hari.',
  'leave.new.portion.date': 'Tarikh',
  'leave.halfDay.am': 'pagi',
  'leave.halfDay.pm': 'petang',
  'leave.new.noBackdated': 'Jenis ini tidak boleh dimohon untuk tarikh yang sudah lepas.',
  /*
    Wajib pada borang, pilihan pada route.
    Klien mudah alih dan API awam menghantar ke endpoint yang sama, jadi mengetatkan medan di pelayan
    akan menolak setiap pemanggil yang sudah berfungsi. Label ini tidak lagi berkata '(pilihan)'.
  */
  'leave.new.reason': 'Sebab',
  'leave.new.reason.hint': 'Asas permohonan. Pihak yang meluluskan membaca ini dahulu.',
  'leave.new.reason.placeholder': 'Mengapa cuti ini diperlukan',
  'leave.new.remarks': 'Catatan',
  'leave.new.remarks.hint': 'Butiran praktikal — serah tugas, nombor untuk dihubungi. Pilihan.',
  'leave.new.remarks.placeholder': 'Catatan tambahan…',

  'leave.new.searchStaff.hint':
    'Memilih staf memuatkan baki mereka, dan kelayakan setiap jenis cuti bagi orang itu.',

  /*
    Baris Baki berdiri sendiri, tidak menunggu julat tarikh.
    Ia menjawab "bolehkah orang ini ambil cuti ini" dan soalan itu datang sebelum memilih tarikh.
  */
  'leave.new.balance': 'Baki',
  'leave.new.balance.waiting': 'Pilih staf dan jenis cuti.',
  'leave.new.balance.unlimited': 'Tiada had — baki bukan kawalan bagi kategori ini.',
  'leave.new.balance.remaining': '{days} hari lagi',
  'leave.new.balance.breakdown': 'daripada {entitled} · {taken} diambil · {pending} menunggu',
  'leave.new.balance.carried': '{days} dibawa dari tahun lepas',
  'leave.new.submit': 'Rekod permohonan',
  'leave.new.error': 'Gagal merekod permohonan',
  'leave.new.saved': 'Permohonan {days} hari untuk {name} direkodkan ({status}).',
  'leave.new.saved.applied':
    'Permohonan {days} hari untuk {name} direkodkan ({status}) — {roster} hari kalendar ditulis dan kehadiran dikira semula.',

  'leave.quote.workingDays': 'Hari bekerja',
  'leave.quote.restDays': 'Hari rehat dilangkau',
  'leave.quote.holidays': 'Cuti umum dilangkau',
  'leave.quote.entitlement': 'Kelayakan',
  'leave.quote.unlimited': 'Tiada had',
  'leave.quote.perYear': '{days} hari/tahun',
  'leave.quote.taken': 'Sudah diambil',
  'leave.quote.remaining': 'Baki selepas ini',
  'leave.quote.noWorkingDays':
    'Julat ini tiada hari bekerja — semuanya hari rehat atau cuti umum. Tiada apa yang perlu dimohon.',
  'leave.quote.overlap':
    'Sudah ada permohonan {status} yang bertindih dengan tempoh ini. Dua permohonan atas hari yang sama akan menulis baris kalendar yang sama, dan yang kedua akan menimpa yang pertama tanpa amaran.',
  'leave.quote.wouldExceed':
    'Ini melebihi kelayakan tahunan. Ia masih boleh direkodkan — sesetengah organisasi membenarkannya sebagai pendahuluan — tetapi bakinya akan menjadi negatif.',
  'leave.quote.backdated':
    'Tarikh mula sudah lepas dan jenis cuti ini tidak membenarkan permohonan ke belakang.',

  'leave.decision.approve.title': 'Luluskan permohonan cuti',
  'leave.decision.reject.title': 'Tolak permohonan cuti',
  'leave.decision.description': '{name} · {code} · {days} hari',
  'leave.decision.applicantReason': 'Sebab pemohon: {reason}',
  'leave.decision.approveWarning':
    'Meluluskan akan menulis {days} hari cuti ke kalendar kerja dan mengira semula kehadiran bagi tempoh itu. Shift yang sudah ditetapkan pada hari-hari tersebut akan digantikan.',
  'leave.decision.rejectWarning':
    'Penolakan memerlukan sebab bertulis. Tanpanya pemohon tiada apa yang boleh ditindaklanjuti, dan pertikaian kemudian tiada rujukan.',
  'leave.decision.note.approve': 'Nota (pilihan)',
  'leave.decision.note.reject': 'Sebab penolakan',
  'leave.decision.note.approve.placeholder': 'Konteks untuk rekod',
  'leave.decision.note.reject.placeholder': 'Wajib — apa yang perlu pemohon tahu',
  'leave.decision.submit.approve': 'Luluskan',
  'leave.decision.submit.reject': 'Tolak',
  'leave.decision.error': 'Gagal menyimpan keputusan',
  'leave.decision.rejected': 'Permohonan {name} ditolak.',
  /**
   * The approval outcome, assembled from optional clauses.
   *
   * Kept as separate labels rather than one sentence with empty slots: a clause that does not
   * apply is dropped entirely, and a slot substituted with an empty string would leave the
   * punctuation around it stranded.
   */
  'leave.decision.approved': 'Cuti {name} diluluskan — {roster} hari ditulis ke kalendar',
  /** What `hr.decision.signed` names when one level of several has signed a leave request. */
  'leave.decision.signedSubject': 'Cuti {name}',
  'leave.decision.approved.replaced': ', {count} shift digantikan',
  'leave.decision.approved.skipped': ', {count} hari rehat/cuti umum dilangkau',
  'leave.decision.approved.recomputed': ', {count} rekod kehadiran dikira semula.',

  'leave.cancel.title': 'Batalkan permohonan cuti',
  'leave.cancel.notRestored': 'tidak dipulihkan',
  'leave.cancel.approvedWarning':
    'Hari cuti akan dibuang dari kalendar dan kehadiran dikira semula. Shift yang ada sebelum kelulusan {emphasis} — kalendar tidak menyimpan sejarah apa yang digantikan, jadi tetapkan semula shift secara manual jika perlu.',
  'leave.cancel.pendingNote':
    'Permohonan ini belum diluluskan, jadi tiada apa pada kalendar yang perlu dibuang.',
  'leave.cancel.note': 'Sebab (pilihan)',
  'leave.cancel.submit': 'Batalkan permohonan',
  'leave.cancel.error': 'Gagal membatalkan',
  'leave.cancel.done': 'Permohonan {name} dibatalkan.',
  'leave.cancel.done.removed':
    'Permohonan {name} dibatalkan — {count} hari cuti dibuang dari kalendar dan kehadiran dikira semula.',

  'leave.type.count': '{count} jenis cuti',
  'leave.type.subtitle':
    'Kelayakan yang diseed adalah minimum statutori sebagai titik permulaan, bukan polisi — setiap organisasi menyesuaikannya.',
  'leave.type.add': 'Tambah Jenis',
  'leave.type.empty': 'Belum ada jenis cuti.',
  'leave.type.error.load': 'Gagal memuatkan jenis cuti',
  'leave.type.removed': 'Jenis cuti "{code}" dibuang.',
  'leave.type.saved': 'Jenis cuti "{code}" disimpan.',

  'leave.type.column.code': 'Kod',
  'leave.type.column.name': 'Nama',
  'leave.type.column.entitlement': 'Kelayakan',
  'leave.type.column.countedIn': 'Dikira dalam',
  'leave.type.column.eligibility': 'Kelayakan pemohon',
  'leave.type.column.paid': 'Dibayar',
  'leave.type.column.backdated': 'Ke belakang',
  'leave.type.column.approval': 'Perlu kelulusan',
  'leave.type.column.document': 'Dokumen',

  'leave.type.countedIn.working': 'Hari bekerja',
  'leave.type.countedIn.calendar': 'Hari kalendar',
  /*
    'Lelaki sahaja' — a restriction on a category.
    Deliberately not shared with `staffForm.gender.*`, which is 'Lelaki' — a fact about a person.
    Same word, different register: a staff member is male, a leave type is male-only. Merging them
    would put "Lelaki sahaja" in a dropdown that answers "what is this person".
  */
  'leave.type.eligibility.all': 'Semua pekerja',
  'leave.type.eligibility.male': 'Lelaki sahaja',
  'leave.type.eligibility.female': 'Wanita sahaja',

  'leave.type.unlimited': 'tiada had',
  'leave.type.days': '{days} hari',
  'leave.type.tiers.tooltip': 'Bawah 2 tahun / 2 hingga 5 tahun / lebih 5 tahun perkhidmatan',
  'leave.type.carry.badge': 'baki dibawa',

  'leave.type.halfDay.badge': 'separuh hari dibenarkan',
  'leave.type.prorata.badge': 'prorata tahun mula',
  'leave.type.deductPay.badge': 'potong gaji',
  /*
    Names for the yes/no marks in the table, not words drawn in the cell.
    Each one says which column it belongs to, because the mark is read out on its own — a cell
    that announces "ya" tells somebody nothing about what is being answered. So they are not
    shareable with `app.status.*` or with each other.
  */
  'leave.type.paid.yes': 'Berbayar',
  'leave.type.paid.no': 'Tanpa gaji',
  'leave.type.backdated.yes': 'Tarikh lepas dibenarkan',
  'leave.type.backdated.no': 'Tarikh lepas ditolak',
  'leave.type.approval.yes': 'Perlukan kelulusan',
  'leave.type.approval.auto': 'Lulus serta-merta',
  'leave.type.document.yes': 'Dokumen sokongan diperlukan',
  'leave.type.document.no': 'Tiada dokumen diperlukan',

  'leave.type.row.edit': 'Kemas kini jenis cuti',
  'leave.type.row.remove': 'Buang jenis cuti',

  'leave.type.dialog.edit': 'Kemas kini jenis cuti',
  'leave.type.dialog.create': 'Tambah jenis cuti',
  'leave.type.dialog.code.hint': 'cth. AL, MC, EL',
  'leave.type.dialog.description': 'Keterangan',
  'leave.type.dialog.description.placeholder': 'cth. Cuti sakit dengan sijil perubatan',
  'leave.type.dialog.description.hint':
    'Dipaparkan kepada staf pada borang permohonan, dan di bawah nama dalam senarai ini.',
  'leave.type.dialog.countedIn.hint': 'Kalendar mengira hari rehat dan cuti umum.',
  'leave.type.dialog.eligibility.hint': 'Ditolak jika jantina staf tiada.',
  'leave.type.dialog.serviceTiers': 'Kelayakan naik mengikut tempoh perkhidmatan',
  'leave.type.dialog.serviceTiers.hint':
    'Akta Kerja menggredkan cuti tahunan 8/12/16 hari (s.60E) dan cuti sakit 14/18/22 hari (s.60F), melangkah pada dua dan lima tahun perkhidmatan.',
  'leave.type.dialog.tier1': 'Bawah 2 tahun',
  'leave.type.dialog.tier1.hint': 'Diambil dari Hari setahun di atas.',
  'leave.type.dialog.tier2': '2 hingga 5 tahun',
  'leave.type.dialog.tier3': 'Lebih 5 tahun',
  'leave.type.dialog.carryForward': 'Bawa baki ke tahun hadapan',
  'leave.type.dialog.carryForward.hint':
    'Dikira dari tahun sebelum apabila baki dibaca, bukan disimpan — jadi tiada kerja hujung tahun yang boleh terlepas. Ia hanya dibawa satu tahun ke hadapan.',
  'leave.type.dialog.carryMax': 'Had hari dibawa',
  'leave.type.dialog.carryMax.placeholder': 'Tiada had',
  'leave.type.dialog.carryMax.hint': 'Biarkan kosong untuk bawa semua baki.',
  'leave.type.dialog.document': 'Perlukan dokumen sokongan',
  'leave.type.dialog.document.hint':
    'Disemak semasa kelulusan, bukan semasa memohon — supaya cuti sakit boleh difailkan dahulu dan sijil dilampirkan kemudian. Penolakan tetap dibenarkan tanpa dokumen.',
  'leave.type.dialog.halfDay': 'Benarkan cuti separuh hari',
  'leave.type.dialog.halfDay.hint':
    'Pagi atau petang pada satu tarikh, dicaj 0.5 hari. Shift hari itu kekal, dan kehadiran diukur pada separuh yang bekerja: cuti pagi tidak dikira lewat, cuti petang tidak dikira balik awal.',
  'leave.type.dialog.prorata': 'Prorata pada tahun mula bekerja',
  'leave.type.dialog.prorata.hint':
    'Kelayakan tahun pertama mengikut bulan lengkap berkhidmat hingga akhir tahun (Akta Kerja s.60E): pecahan bawah setengah hari diabaikan, setengah atau lebih dikira sehari. Menghidupkannya mengurangkan baki staf yang mula bekerja tahun ini; staf lama tidak berubah.',
  'leave.type.dialog.deductPay': 'Potong gaji bagi hari cuti ini',
  'leave.type.dialog.deductPay.hint':
    'Hari cuti yang diluluskan ditolak dalam slip gaji tempoh itu, termasuk separuh hari. Hari yang sama tidak dipotong dua kali: hari cuti tidak dikira tidak hadir. Mati secara lalai.',
  'leave.type.dialog.deductPay.formula':
    'Kadar sehari = gaji pokok ÷ {divisor} (pembahagi hari dalam tetapan gaji) × hari cuti. Contoh gaji pokok RM3,000: RM{day} sehari, RM{half} bagi separuh hari.',
  'leave.type.dialog.deductPay.locked': 'Hanya peranan yang boleh mengubah tetapan gaji boleh menukar pilihan ini.',
  'leave.type.dialog.prorata.gaps':
    '{count} staf aktif tiada tarikh mula bekerja, jadi kelayakan mereka tidak diprorata (diberi penuh) sehingga tarikh itu diisi: {names}',
  'leave.new.prorata.noStartDate':
    'Jenis cuti ini diprorata pada tahun mula bekerja, tetapi staf ini tiada tarikh mula bekerja dalam rekod. Kelayakan penuh digunakan, tidak diprorata. Isi tarikh mula dalam rekod staf jika dia mula bekerja tahun ini.',
  /*
    Short on purpose, all four of these.
    They label a five-across row, and a label that wraps to two lines pushes its own input below the
    ones beside it — the row then reads as ragged rather than dense. The reasoning that used to sit
    in these hints moved to where it belongs: the statutory detail is on the schema and in the
    `countedIn` hint, which is the one consequence somebody must see while choosing.
  */
  'leave.type.dialog.annualDays': 'Hari setahun',
  'leave.type.dialog.annualDays.hint': '0 bermaksud tiada had.',
  'leave.type.dialog.paid': 'Cuti berbayar',
  'leave.type.dialog.paid.hint':
    'Hari tanpa gaji tetap menghilangkan status tidak hadir, tetapi payroll perlu boleh membezakannya.',
  'leave.type.dialog.backdated': 'Benarkan permohonan ke belakang',
  'leave.type.dialog.backdated.hint':
    'Perlu untuk cuti sakit dan kecemasan — kedua-duanya difailkan selepas berlaku.',
  'leave.type.dialog.approval': 'Perlukan kelulusan',
  'leave.type.dialog.approval.hint':
    'Jika dimatikan, permohonan diluluskan serta-merta dan kalendar ditulis pada masa permohonan direkodkan.',

  // -------------------------------------------------------------------------
  // Laporan › Ringkasan Bulanan
  // -------------------------------------------------------------------------
  'monthly.title': 'Ringkasan Bulanan',
  'monthly.subtitle':
    'Kiraan hari dan jumlah minit setiap staf, dikira dari rekod kehadiran.',
  'monthly.tabs.aria': 'Paparan ringkasan',
  'monthly.tab.staff': 'Staf',
  'monthly.tab.departments': 'Jabatan',
  'monthly.count': '{count} staf',
  /** `{month}` comes from `Intl`, so it is already in the reader's language. */
  'monthly.period': '{month} · {days} hari kalendar dalam tempoh',
  'monthly.error.load': 'Gagal menjana ringkasan',
  'monthly.empty': 'Tiada staf sepadan dengan penapis ini.',

  'monthly.stat.presentDays': 'Hari hadir',
  'monthly.stat.presentDays.hint': 'daripada {total} hari dijadualkan',
  'monthly.stat.lateDays': 'Hari lewat',
  'monthly.stat.lateDays.hint': '{hours} terkumpul',
  'monthly.stat.absentDays': 'Hari tidak hadir',
  'monthly.stat.workedHours': 'Jam bekerja',
  'monthly.stat.workedHours.hint': 'OT {hours}',
  'monthly.stat.incompleteDays': 'Hari tidak lengkap',
  'monthly.stat.incompleteDays.hint': 'biasanya tiada scan keluar',

  'monthly.unresolved.count': '{count} pengecualian belum diselesaikan',
  /**
   * The caveat that travels with the figures.
   *
   * `{kinds}` is empty when the breakdown is unavailable, so the leading separator lives in
   * the substituted value rather than in the sentence.
   */
  'monthly.unresolved.note':
    '{emphasis} dalam tempoh ini{kinds}. Jam bekerja bagi hari tersebut mungkin kurang daripada yang sebenar. Selesaikan di {link} sebelum menggunakan angka ini.',
  'monthly.unresolved.link': 'Kehadiran › Rekod Bermasalah',

  'monthly.column.staff': 'Staf',
  'monthly.column.department': 'Jabatan',
  'monthly.column.present': 'Hadir',
  'monthly.column.late': 'Lewat',
  'monthly.column.absent': 'Tidak hadir',
  'monthly.column.onLeave': 'Bercuti',
  'monthly.column.workedHours': 'Jam bekerja',
  'monthly.column.overtime': 'OT',
  'monthly.row.expand': 'butiran staf',

  'monthly.byDept.count': '{count} jabatan',
  'monthly.byDept.subtitle':
    '{month} · disusun mengikut hari tidak hadir, yang paling perlu diperhatikan di atas.',
  'monthly.byDept.empty': 'Tiada jabatan.',
  'monthly.byDept.column.incomplete': 'Tidak lengkap',
  'monthly.byDept.column.exceptions': 'Pengecualian',

  'monthly.detail.scheduledDays': 'Hari dijadualkan',
  'monthly.detail.presentDays': 'Hari hadir',
  'monthly.detail.lateDays': 'Hari lewat',
  'monthly.detail.absentDays': 'Hari tidak hadir',
  'monthly.detail.incompleteDays': 'Hari tidak lengkap',
  'monthly.detail.leaveDays': 'Hari bercuti',
  'monthly.detail.restDays': 'Hari rehat',
  'monthly.detail.holidayDays': 'Hari cuti umum',
  'monthly.detail.workedHours': 'Jam bekerja',
  'monthly.detail.lateMinutes': 'Minit lewat',
  'monthly.detail.earlyLeaveMinutes': 'Minit keluar awal',
  'monthly.detail.overtimeHours': 'Jam kerja lebih masa',
  'monthly.detail.exceptions': 'Pengecualian belum selesai',

  'monthly.detail.noRecords':
    'Tiada satu pun rekod kehadiran dalam tempoh ini. Biasanya bermakna orang ini tidak boleh scan sama sekali — bukan bahawa mereka tidak bekerja. Semak biometrik dan pemetaan ID terminal.',
  'monthly.detail.openExceptions':
    '{count} pengecualian belum diselesaikan untuk orang ini dalam tempoh ini. Jam bekerja di atas mungkin kurang daripada yang sebenar.',
  'monthly.detail.incompleteNote':
    '{count} hari tidak lengkap — hampir selalunya scan keluar yang tiada. Betulkan puncanya dan jalankan kira semula, jangan sunting hasilnya.',

  // -------------------------------------------------------------------------
  // Laporan › Export Payroll
  // -------------------------------------------------------------------------
  'payroll.title': 'Export Payroll',
  'payroll.subtitle':
    'Satu baris setiap staf: hari dijadualkan, hari hadir, dan jumlah minit untuk tempoh yang dipilih. Jam dieksport sebagai jam perpuluhan, bentuk yang sistem gaji terima.',
  'payroll.period.withDays': '{from} hingga {to} · {days} hari kalendar',
  'payroll.staffCount': '{count} staf aktif dalam tempoh ini',
  'payroll.error.load': 'Gagal membaca pratonton payroll',

  'payroll.stat.scheduledDays': 'Hari dijadualkan',
  'payroll.stat.scheduledDays.hint': 'tidak termasuk hari rehat dan cuti umum',
  'payroll.stat.presentDays': 'Hari hadir',
  'payroll.stat.presentDays.hint': '{late} daripadanya lewat',
  'payroll.stat.absentDays': 'Hari tidak hadir',
  'payroll.stat.absentDays.hint': '{leave} hari bercuti diluluskan',
  'payroll.stat.workedHours': 'Jam bekerja',
  'payroll.stat.workedHours.hint': '{decimal} jam perpuluhan dalam fail',
  'payroll.stat.overtimeHours': 'Jam kerja lebih masa',
  'payroll.stat.overtimeHours.hint': 'minit lewat {minutes}',

  'payroll.safe':
    'Semua semakan lulus. Tiada pengecualian tertunggak, setiap staf aktif ada rekod, dan tiada scan direkod ketika jam terminal tersasar.',
  'payroll.unsafe.count': '{failing} daripada {total} semakan gagal.',
  'payroll.unsafe.note':
    '{emphasis} Export tetap dibenarkan — payroll ada tarikh akhir — dan amaran ini ditulis sebagai baris komen di dalam fail CSV. Tetapi angka bagi hari yang terlibat mungkin kurang daripada yang sebenar.',

  'payroll.filter.previousMonth': 'Bulan sebelum',
  'payroll.filter.nextMonth': 'Bulan seterusnya',
  'payroll.filter.fromDate': 'Dari tarikh',
  'payroll.filter.toDate': 'Hingga tarikh',
  'payroll.filter.between': 'hingga',

  'payroll.check.empty': 'Tiada semakan untuk tempoh ini.',
  'payroll.check.column.name': 'Semakan',
  'payroll.check.column.count': 'Kiraan',
  'payroll.check.column.effect': 'Kesan pada fail',

  /**
   * The checks the server runs, named on the client.
   *
   * Held here so a check the server stops reporting still appears — at zero — rather than
   * silently dropping off the list somebody signs off against. `detail` for a failing check
   * comes from the server and is not a label.
   */
  'payroll.check.unresolvedExceptions': 'Pengecualian belum diselesaikan',
  'payroll.check.unresolvedExceptions.clear':
    'Tiada pengecualian tertunggak dalam tempoh ini.',
  'payroll.check.staffWithoutRecords': 'Staf tanpa sebarang rekod',
  'payroll.check.staffWithoutRecords.clear':
    'Setiap staf aktif ada sekurang-kurangnya satu rekod dalam tempoh ini.',
  'payroll.check.pendingOvertime': 'Lebih masa belum diputuskan',
  'payroll.check.pendingOvertime.clear':
    'Setiap permohonan lebih masa dalam tempoh ini sudah diluluskan atau ditolak.',
  'payroll.check.clockDrift': 'Scan ketika jam terminal tersasar',
  'payroll.check.clockDrift.clear':
    'Tiada scan direkod ketika jam terminal tersasar melebihi ambang.',

  /**
   * What a failing check means, sent by `GET /api/reports/payroll/preview` as `detailKey` and written
   * in source wording into the CSV's comment rows. They were sentences composed on the server.
   */
  'payroll.blocker.unresolvedExceptions':
    'Setiap satu adalah hari yang enjin tidak dapat selesaikan. Yang paling kerap ialah tiada scan keluar, yang menjadikan hari itu pendek — dan gaji pendek.',
  'payroll.blocker.staffWithoutRecords':
    'Staf aktif tanpa satu pun rekod dalam tempoh ini. Biasanya bermakna mereka tidak boleh scan sama sekali, bukan bahawa mereka tidak bekerja.',
  'payroll.blocker.clockDrift':
    'Scan yang direkod ketika jam terminal tersasar melebihi ambang. Cap masanya mewarisi kesilapan itu, dan membetulkan jam kemudian tidak membetulkan rekod ini.',
  'payroll.blocker.pendingOvertime':
    '{hours} jam lebih masa dalam tempoh ini masih menunggu keputusan. Export hanya membawa yang diluluskan, jadi jam itu tidak akan dibayar sampai seseorang memutuskannya.',
  'payroll.check.status.clear': 'Lulus',
  'payroll.check.status.failing': 'Perlu perhatian',
  /** `{screen}` is the name of the screen where the failure is fixed, from the navigation. */
  'payroll.check.open': 'Buka {screen}',
  'payroll.check.breakdown': 'Mengikut jenis',


  'payroll.export.hint':
    'Fail membawa BOM UTF-8 supaya Excel tidak merosakkan nama Melayu, dan baris komen {hash} di atas pengepala yang menyatakan tempoh, bilangan staf, dan amaran pengecualian.',
  'payroll.export.zone': 'Hari dipotong mengikut zon waktu {zone}.',
  'payroll.exceptions.note':
    'Setiap satu adalah hari yang enjin tidak dapat selesaikan sendiri. Betulkan puncanya dan jalankan kira semula — jangan sunting hasilnya.',
  'payroll.export.submit': 'Export CSV payroll',
  'payroll.export.permission': 'Export Payroll › export',
  'payroll.export.denied':
    'Anda boleh membaca pratonton ini tetapi tidak menjananya sebagai fail. Minta kebenaran {permission} jika perlu.',

  // -------------------------------------------------------------------------
  // Medan penjana laporan
  //
  // These are the only labels the SERVER holds keys for. `/api/reports/fields` describes the
  // picker, and the wording has to come from the registry like everything else — otherwise
  // turning label numbers on would show a hole exactly where somebody is choosing columns.
  //
  // The server sends `labelKey`; the client resolves it. CSV headers are resolved on the
  // server from the source wording, because the file is written there and has no reader.
  // -------------------------------------------------------------------------
  'reportField.workDate': 'Tarikh',
  'reportField.workDateOfWork': 'Tarikh kerja',
  'reportField.employeeNo': 'No. Staf',
  'reportField.fullName': 'Nama',
  'reportField.department': 'Jabatan',
  'reportField.location': 'Lokasi',
  'reportField.shift': 'Shift',
  'reportField.status': 'Status',
  'reportField.scheduledStart': 'Jadual mula',
  'reportField.scheduledEnd': 'Jadual tamat',
  'reportField.checkInAt': 'Masuk',
  'reportField.checkOutAt': 'Keluar',
  'reportField.lateMinutes': 'Minit lewat',
  'reportField.earlyLeaveMinutes': 'Minit keluar awal',
  'reportField.workedMinutes': 'Minit bekerja',
  'reportField.overtimeMinutes': 'Minit OT',
  'reportField.occurredAt': 'Berlaku',
  'reportField.kind': 'Jenis',
  'reportField.deviceName': 'Terminal',
  'reportField.detail': 'Butiran',
  'reportField.resolvedAt': 'Diselesaikan',
  'reportField.resolutionNote': 'Sebab penyelesaian',
  'reportField.fromDate': 'Dari',
  'reportField.toDate': 'Hingga',
  'reportField.leaveType': 'Jenis cuti',
  'reportField.days': 'Hari',
  'reportField.reason': 'Sebab',
  'reportField.decisionNote': 'Nota keputusan',
  'reportField.count': 'Bilangan',
  'reportField.group': 'Kumpulan',

  'reportDataset.attendance.note':
    'Satu baris setiap staf setiap hari. Dijana oleh enjin dari log scan.',
  'reportDataset.exceptions.note':
    'Perkara yang enjin tidak dapat selesaikan. Berguna untuk laporan audit.',
  'reportDataset.leave.note': 'Permohonan dan keputusannya.',

  'reportGroup.none.attendance': 'Tiada — satu baris setiap rekod',
  'reportGroup.none.exceptions': 'Tiada — satu baris setiap pengecualian',
  'reportGroup.none.leave': 'Tiada — satu baris setiap permohonan',
  'reportGroup.staff': 'Per staf',
  'reportGroup.department': 'Per jabatan',
  'reportGroup.status': 'Per status',
  'reportGroup.workDate': 'Per tarikh',
  'reportGroup.kind': 'Per jenis',
  'reportGroup.leaveType': 'Per jenis cuti',

  // -------------------------------------------------------------------------
  // Laporan › Penjana Laporan
  // -------------------------------------------------------------------------
  'builder.title': 'Penjana Laporan',
  'builder.subtitle':
    'Pilih set data, lajur, dan cara pengumpulan. Tiada formula sendiri di sini — setiap lajur adalah nilai yang sudah tersimpan, supaya laporan ini tidak menjadi enjin kiraan kedua.',
  'builder.tabs.aria': 'Set data',
  'builder.error.fields': 'Gagal membaca senarai medan',
  'builder.error.run': 'Gagal menjana laporan',
  'builder.error.export': 'Gagal export laporan',
  'builder.run': 'Jana pratonton',

  'builder.columns': 'Lajur',
  'builder.columns.full': 'Had {max} lajur dicapai',
  'builder.groupBy': 'Kumpulkan',
  'builder.groupBy.none': 'Tiada',
  'builder.limit': 'Had pratonton',
  'builder.limit.rows': '{count} baris',

  'builder.grouped.note':
    'Dikumpulkan: setiap baris menjadi satu kumpulan dengan bilangan rekod{totals}. Pengumpulan dikira atas baris yang dibaca sahaja, bukan seluruh pangkalan data.',
  'builder.grouped.withTotals': 'dan jumlah bagi {count} lajur angka yang dipilih',
  'builder.grouped.noNumeric':
    '. Tiada lajur angka dipilih, jadi hanya bilangan dipaparkan — pilih lajur seperti minit bekerja untuk mendapatkan jumlah',
  'builder.needColumn': 'Pilih sekurang-kurangnya satu lajur sebelum menjana.',

  'builder.search.exceptions': 'Cari jenis pengecualian…',
  'builder.filter.allStatuses': 'Semua status',

  'builder.stale': 'Pilihan berubah selepas jadual ini dijana. Jana semula sebelum membacanya.',
  'builder.empty.notRun': 'Belum dijana. Pilih lajur dan tekan Jana pratonton.',
  'builder.empty.noMatch': 'Tiada baris sepadan dengan penapis ini.',

  'builder.truncated':
    'Had {limit} baris dicapai, jadi ini adalah sebahagian dan bukan keseluruhan{grouped}. Sempitkan tempoh atau penapis, atau export — fail mengambil lebih banyak baris daripada pratonton ini.',
  'builder.truncated.grouped': '. Jumlah dalam setiap kumpulan juga sebahagian',

  'builder.count': '{count} baris',
  'builder.count.truncated': '{count} baris pertama — bukan keseluruhan',
  'builder.count.notRun': 'Belum dijana',
  'builder.export.hint':
    'Pratonton dibaca sehingga had yang dipilih. Export mengambil sehingga 20,000 baris dan menyatakan di dalam fail jika had itu dicapai.',
  'builder.export': 'Export CSV',

  // -------------------------------------------------------------------------
  // Perbendaharaan kata tetapan
  //
  // The stored enum values behind the roles matrix, the account list and the two log
  // screens. Shared because the same value is rendered in a permission checkbox, a status
  // badge and a log row.
  // -------------------------------------------------------------------------
  'action.create': 'Cipta',
  'action.view': 'Lihat',
  'action.edit': 'Ubah',
  'action.delete': 'Buang',
  'action.approve': 'Sahkan',
  'action.suspend': 'Gantung',
  'action.activate': 'Aktifkan',
  'action.export': 'Export',

  'userStatus.pending': 'Menunggu',
  'userStatus.suspended': 'Digantung',

  /** Log severity. Upper case in the source because it is a severity code, not a word. */
  'logLevel.info': 'INFO',
  'logLevel.warn': 'WARN',
  'logLevel.error': 'ERROR',
  'logLevel.debug': 'DEBUG',

  'logCategory.auth': 'Auth',
  'logCategory.attendance': 'Kehadiran',
  'logCategory.staff': 'Staf',
  'logCategory.schedule': 'Jadual',
  'logCategory.reports': 'Laporan',
  'logCategory.devices': 'Terminal',
  'logCategory.users': 'Pengguna',
  'logCategory.roles': 'Peranan',
  'logCategory.settings': 'Tetapan',
  'logCategory.backup': 'Backup',
  'logCategory.retention': 'Simpanan',
  'logCategory.system': 'Sistem',
  'logCategory.integration': 'Integrasi',

  'logSource.web': 'Web',
  'logSource.terminal': 'Terminal',
  'logSource.app': 'App',
  'logSource.system': 'Sistem',

  /** Audited entity types. Keyed by the Prisma model name the audit row stores. */
  'entity.Setting': 'Tetapan',
  'entity.Role': 'Peranan',
  'entity.UserAccount': 'Akaun pengguna',
  'entity.AppClient': 'Klien app',
  'entity.Staff': 'Staf',
  'entity.StaffFace': 'Biometrik muka',
  'entity.AttendanceRecord': 'Rekod kehadiran',
  'entity.Exception': 'Pengecualian',
  'entity.Device': 'Terminal',
  'entity.Punch': 'Punch',
  'entity.RawEvent': 'Imbasan terminal',
  'entity.AttendanceException': 'Rekod bermasalah',
  'entity.LeaveRequest': 'Permohonan cuti',
  'entity.OvertimeRequest': 'Permohonan OT',
  'entity.ClaimRequest': 'Permohonan tuntutan',
  'entity.ExpenseRequest': 'Permohonan perbelanjaan',
  'entity.ApprovalDelegation': 'Wakil kelulusan',
  'entity.ShiftLeaveSetting': 'Tetapan cuti syif',
  'entity.KpiAssignment': 'Penilaian KPI',
  'entity.JobApplicant': 'Calon',
  'entity.AppToken': 'Token app',
  'entity.MobileSettings': 'Tetapan app telefon',
  'entity.PushProvider': 'Penyedia push',
  'entity.SecurityConfig': 'Tetapan keselamatan',

  'encryption.none': 'Tiada',
  'encryption.tls': 'TLS',
  'encryption.ssl': 'SSL',

  'tokenStatus.active': 'AKTIF',
  'tokenStatus.grace': 'TEMPOH RAHMAT',
  'tokenStatus.superseded': 'DIGANTI',
  'tokenStatus.expired': 'LUPUT',
  'tokenStatus.revoked': 'DIBATALKAN',

  /** Audit action, shown as a chip and as a row badge on the audit log. */
  'auditAction.create': 'Cipta',
  'auditAction.update': 'Kemas kini',
  'auditAction.delete': 'Buang',
  'auditAction.view': 'Lihat',

  // -------------------------------------------------------------------------
  // Tetapan › Log
  // -------------------------------------------------------------------------
  'logs.title': 'Log',
  'logs.subtitle': 'Pantau aktiviti sistem, tindakan pengguna dan jejak audit keselamatan.',
  'logs.tabs.aria': 'Jenis log',
  'logs.tab.activity': 'Log Aktiviti',
  'logs.tab.audit': 'Log Audit',

  'logs.activity.subtitle':
    'Apa yang dilakukan dalam sistem, termasuk log masuk dan bacaan. Apa yang berubah pada rekod ada dalam Log Audit.',

  'logs.activity.error.load': 'Gagal memuatkan log aktiviti',
  'logs.activity.search': 'Cari mesej, pengguna, IP, laluan…',
  'logs.activity.empty': 'Tiada aktiviti sepadan dengan penapis ini.',
  'logs.filter.allCategories': 'Semua kategori',
  'logs.filter.allSources': 'Semua sumber',
  'logs.filter.allActors': 'Semua pengguna',
  'logs.filter.allEntities': 'Semua jenis rekod',
  /** A facet option carries its own row count, so the two are one label. */
  'logs.facet.withCount': '{label} ({count})',

  'logs.activity.column.time': 'Masa',
  'logs.activity.column.level': 'Tahap',
  'logs.activity.column.category': 'Kategori',
  'logs.activity.column.message': 'Mesej',
  'logs.activity.column.actor': 'Pengguna',
  'logs.activity.column.ip': 'IP',
  'logs.activity.row.expand': 'butiran aktiviti',

  'logs.activity.detail.action': 'Tindakan',
  'logs.activity.detail.source': 'Sumber',
  'logs.activity.detail.path': 'Laluan',
  'logs.activity.detail.entryId': 'ID entri',
  'logs.activity.detail.accountId': 'ID akaun',
  'logs.activity.detail.system': 'Sistem',
  'logs.activity.detail.fullTime': 'Masa penuh',

  'logs.audit.error.load': 'Gagal memuatkan log audit',
  'logs.audit.search': 'Cari pelaku, jenis rekod, sebab, IP…',
  'logs.audit.empty': 'Tiada perubahan sepadan dengan penapis ini.',
  'logs.audit.redacted': '[redacted]',
  'logs.audit.appendOnly':
    'Hanya boleh ditambah. Tiada laluan dalam sistem ini untuk mengubah atau membuangnya, termasuk untuk Super Admin. Nilai rahsia direkodkan sebagai {redacted} — hakikat perubahan itu yang penting, bukan nilainya.',

  'logs.audit.column.action': 'Tindakan',
  'logs.audit.column.record': 'Rekod',
  'logs.audit.column.changes': 'Perubahan',
  'logs.audit.column.actor': 'Pelaku',
  'logs.audit.fieldCount': '({count} medan)',
  'logs.audit.row.expand': 'butiran perubahan',

  'logs.audit.noFields': 'Tiada medan direkodkan untuk entri ini.',
  'logs.audit.change.field': 'Medan',
  'logs.audit.change.before': 'Sebelum',
  'logs.audit.change.after': 'Selepas',
  'logs.audit.detail.reason': 'Sebab',

  /** Rendering of a stored JSON value in the before/after grid. */
  'logs.value.true': 'ya',
  'logs.value.false': 'tidak',

  // -------------------------------------------------------------------------
  // Registri kebenaran (pelayan)
  //
  // `apps/server/src/auth/permissions.ts` holds these keys. The permission matrix is a
  // screen somebody reads, and the same wording appears in the forbidden message the server
  // returns, so it belongs in the registry like anything else.
  //
  // Most screen names reuse a key that already exists — the matrix row for the exceptions
  // queue is the same words as that screen's own title, and two labels holding the same
  // words would have to be translated twice.
  // -------------------------------------------------------------------------
  'perm.screen.dashboard': 'Utama',
  'perm.screen.staff.departments': 'Jabatan',
  'perm.screen.staff.locations': 'Lokasi',
  'perm.screen.schedule.workPatterns': 'Pola Waktu Kerja',
  'perm.screen.schedule.shifts': 'Shift',
  'perm.screen.settings.general': 'Tetapan Umum: Umum',
  'perm.screen.settings.translation': 'Tetapan Umum: Alih Bahasa',
  'perm.screen.settings.backup': 'Tetapan Umum: Backup & Restore',
  'perm.screen.settings.maintenance': 'Tetapan Umum: Maintenance & Cache',
  'perm.screen.settings.integration.email': 'Integrasi: Emel',
  'perm.screen.settings.integration.sms': 'Integrasi: SMS',
  'perm.screen.settings.integration.telegram': 'Integrasi: Telegram',
  'perm.screen.settings.integration.api': 'Integrasi: API & Webhook',
  'perm.screen.settings.security': 'Keselamatan',
  'perm.screen.settings.integration.holidays': 'Integrasi: Cuti Umum',
  'perm.screen.settings.users.admin': 'Pengguna: Administrator',
  'perm.screen.settings.users.staff': 'Pengguna: Staff',
  'perm.screen.settings.users.apps': 'Pengguna: Apps',
  'perm.screen.settings.logs.activity': 'Log: Aktiviti',
  'perm.screen.settings.logs.audit': 'Log: Audit',

  /** Screen-specific actions, shown in the matrix under OTHERS. */
  'perm.action.resync': 'Sync Terminal',
  'perm.action.resync.note': 'Tolak semula rekod staf ke terminal',
  'perm.action.salary': 'Gaji Bulanan',
  'perm.action.salary.note':
    'Baca dan tulis gaji. Berasingan daripada Ubah — ia mengharga setiap tuntutan lebih masa.',
  'perm.action.import': 'Import Pengguna',
  'perm.action.import.note': 'Tarik senarai pengguna dari terminal',
  'perm.action.template': 'Muat Turun Templat',
  'perm.action.download': 'Muat Turun',
  'perm.action.download.note': 'Fail dump mengandungi setiap rekod kehadiran',
  'perm.action.recompute': 'Kira Semula',
  'perm.action.recompute.note': 'Bina semula rekod kehadiran dari log mentah',
  'perm.action.purge': 'Buang Data Lapuk',
  'perm.action.purge.note':
    'Memadam log scan yang melebihi tempoh simpanan. Tidak boleh dibatalkan.',
  'perm.action.maintenanceMode': 'Mod Penyelenggaraan',
  'perm.action.maintenanceMode.note':
    'Menolak setiap permintaan operator. Push terminal tetap diterima.',
  'perm.action.clearCache': 'Kosongkan Cache',
  'perm.action.clearCache.note':
    'Memaksa konfigurasi dibaca semula dan klien terminal berjabat tangan semula',
  'perm.action.test.connection': 'Uji Sambungan',
  'perm.action.sync.push': 'Sync & Push',
  'perm.action.clock': 'Set Jam',
  'perm.action.clock.note': 'Jam yang salah merosakkan setiap rekod selepasnya',
  'perm.action.terminalConfig': 'Tetapan Terminal',
  'perm.action.terminalConfig.note':
    'Mod pengesahan, tempoh pintu terbuka, dan buka pintu dari jauh — berasingan daripada Ubah',
  'perm.action.test.email': 'Hantar Ujian',
  'perm.action.test': 'Uji',
  'perm.action.test.webhook': 'Hantar Ujian Webhook',
  'perm.action.sync': 'Sync',
  'perm.action.reset': 'Set Semula Kata Laluan',
  'perm.action.unbind': 'Lepas Ikatan Peranti',
  'perm.action.rotate': 'Putar Secret',
  /**
   * Each request type is one tabbed screen: the queue, then its types, approval chain and
   * notifications. Deciding an application and changing the rules it is decided by are
   * different jobs, so the settings tabs are gated apart from Ubah.
   */
  'perm.action.configure': 'Tetapan Modul',
  'perm.action.configure.note': 'Jenis, aliran kelulusan dan notifikasi — bukan permohonan',

  /** Why a screen's action list is shaped the way it is. */
  'perm.note.attendance.records': 'Rekod dijana oleh enjin, jadi tiada cipta atau buang manual.',
  'perm.note.attendance.rawLog': 'Tidak boleh diubah oleh sesiapa, termasuk Super Admin.',
  'perm.note.attendance.exceptions': 'Sahkan = tandakan selesai.',
  'perm.note.attendance.justifications':
    'Sebab dihantar oleh staf sendiri melalui Rekod Saya, jadi tiada tindakan Cipta. Sahkan = luluskan, tolak, atau hantar semula.',
  'perm.note.staff.biometrics': 'Muka digantikan, bukan diubah — jadi tiada tindakan Ubah.',
  'perm.note.schedule.roster':
    'Menetapkan shift menulis ganti hari yang sama, jadi ia Ubah bukan Cipta.',
  'perm.note.schedule.leave':
    'Kelulusan menulis hari cuti ke kalendar dan mengira semula kehadiran.',
  'perm.note.hr.overtime':
    'Jam datang dari scan yang enjin sudah ukur, bukan dari nombor yang dimohon.',
  'perm.note.hr.expenses':
    'Perbelanjaan tidak boleh diluluskan tanpa resit — resit itulah asas jumlahnya, bukan pilihan kategori.',
  'perm.note.hr.claims':
    'Tetapan Modul mengawal jenis tuntutan dan kadarnya — itu yang menentukan harga, berasingan daripada meluluskan satu tuntutan.',
  'perm.note.hr.applicants': 'Data pemohon adalah data orang luar — buang bermakna buang terus.',
  'perm.action.offerSend': 'Hantar',
  'perm.action.offerSend.note': 'Hantar surat kepada calon dan buka pautan jawapan',
  'perm.note.hr.offerLetters': 'Gaji yang ditawar boleh dilihat oleh sesiapa yang boleh membuka skrin ini.',
  'perm.note.staff.checklists': 'Orang yang diberi tugasan boleh menandakannya dengan kebenaran Lihat sahaja.',
  'perm.note.staff.complaints':
    'Membuka skrin sahaja. Aduan hanya kelihatan kepada akaun yang dilantik sebagai pengendali dalam Tetapan Aduan, dan tidak kepada orang yang diadu.',
  'perm.note.staff.complaintSettings':
    'Mengurus kategori dan melantik pengendali. Seseorang tidak boleh melantik diri sendiri, dan setiap lantikan direkodkan.',
  'perm.note.schedule.roomBookings':
    'Staf menempah untuk diri sendiri melalui Saya tanpa kebenaran ini. Cipta: tempah bagi pihak orang lain. Ubah: batalkan tempahan sesiapa.',
  'perm.note.hr.training':
    'Sesi, peserta dan kehadiran. Mengeluarkan sijil memerlukan kebenaran Cipta pada Sijil Staf.',
  'perm.note.hr.kpiResults':
    'Keputusan adalah fakta berasingan daripada semakan yang menghasilkannya.',
  'perm.note.hr.payrollPeriods': 'Tempoh memakan Export Payroll; ia tidak mengira jam sendiri.',
  'perm.note.hr.loans': 'Baki hutang seseorang — lebih terhad daripada gaji itu sendiri.',
  'perm.note.reports.payroll':
    'Export ini menjadi gaji. Ia menyatakan pengecualian yang belum diselesaikan.',
  'perm.note.settings.backup':
    'Restore tiada di sini dengan sengaja — ia arahan yang dijalankan pada pelayan.',
  // Buang berasingan daripada Ubah, dan ia tetap ditolak selagi ada apa-apa merujuk terminal itu.
  'perm.note.settings.devices':
    'Buang berasingan daripada Ubah, dan ia hanya berjaya selagi tiada scan, punch, pengecualian atau pemetaan staf merujuk kepada terminal itu.',
  'perm.note.settings.integration.email':
    'Menghantar ujian menghantar emel sebenar melalui relay yang dikonfigurasikan.',
  'perm.note.settings.integration.api':
    'Mencipta token bermakna mengeluarkan kredensial yang boleh membaca data staf dari luar sistem.',
  'perm.note.settings.security': 'Dasar log masuk dan kata laluan untuk keseluruhan sistem.',
  'perm.note.settings.users.admin': 'Akaun admin boleh mengubah kehadiran ribuan orang.',
  'perm.note.settings.users.apps': 'Klien mesti digantung dahulu sebelum boleh dibuang.',
  'perm.note.settings.logs.audit':
    'Hanya boleh ditambah. Tiada laluan untuk mengubah atau membuang.',

  // -------------------------------------------------------------------------
  // Permohonan › Aliran Kelulusan & Notifikasi (dikongsi setiap modul)
  // -------------------------------------------------------------------------
  /*
    No `hr.approval.title`. The section heading is the rung count — "3 aras kelulusan" — the same way
    the leave types tab heads its list with "6 jenis cuti". The tab beside it is already named
    Aliran Kelulusan, and a heading that repeats the tab it sits under is a line nobody reads.
  */
  'hr.approval.subtitle':
    'Siapa menandatangani, dan dalam susunan apa. Tanpa aras dikonfigurasikan, satu keputusan menyelesaikan permohonan — itu kelakuan lalai dan ia kekal begitu.',
  'hr.approval.tab': 'Aliran Kelulusan',

  'hr.approval.column.level': 'Aras',
  'hr.approval.column.approver': 'Pelulus',
  'hr.approval.column.kind': 'Jenis',
  'hr.approval.column.note': 'Catatan',

  'hr.approval.kind.account': 'Pengguna',
  'hr.approval.kind.role': 'Peranan',

  'hr.approval.empty': 'Tiada aras dikonfigurasikan. Satu keputusan menyelesaikan permohonan.',
  'hr.approval.empty.hint':
    'Tambah aras untuk memerlukan lebih daripada satu tandatangan. Aras pertama memutuskan dahulu, dan hanya aras terakhir meluluskan permohonan.',

  'hr.approval.action.add': 'Tambah Aras',
  'hr.approval.action.up': 'Naik',
  'hr.approval.action.down': 'Turun',
  'hr.approval.action.remove': 'Buang aras',
  'hr.approval.action.suspend': 'Gantung aras',
  'hr.approval.action.resume': 'Aktifkan aras',

  'hr.approval.suspended': 'Digantung',
  'hr.approval.suspended.note':
    'Aras yang digantung dilangkau sepenuhnya — rantaian menjadi lebih pendek, bukan tersekat pada aras yang tiada sesiapa.',

  'hr.approval.blocked': '{count} permohonan sudah separuh melalui rantaian ini',
  'hr.approval.blocked.note':
    'Permohonan yang sudah ditandatangani sebahagian tidak boleh dialih arasnya. Membuang satu aras akan menjadikannya diluluskan secara retroaktif; menambah satu akan meminta aras menandatangani selepas permohonan sudah melepasinya. Selesaikan atau tolaknya dahulu.',

  'hr.approval.chainLength': 'Rantaian: {count} aras',
  'hr.approval.chainLength.none': 'Rantaian: satu langkah',

  'hr.approval.form.title': 'Aras Kelulusan',
  'hr.approval.form.by': 'Ditandatangani oleh',
  'hr.approval.form.byAccount': 'Seorang pengguna',
  'hr.approval.form.byRole': 'Sesiapa dengan peranan',
  'hr.approval.form.byRole.hint':
    'Aras yang menamakan peranan kekal berfungsi apabila orang bertukar. Aras yang menamakan seseorang lebih tepat tetapi tersekat apabila mereka berhenti.',
  'hr.approval.form.account': 'Pengguna',
  'hr.approval.form.role': 'Peranan',
  'hr.approval.form.note': 'Catatan',
  'hr.approval.form.note.hint': 'Untuk aras yang tujuannya tidak jelas dari namanya.',
  'hr.approval.form.candidates.empty':
    'Tiada pengguna atau peranan mempunyai kebenaran Luluskan untuk modul ini. Berikan kebenaran itu dahulu di Tetapan › Pengguna › Peranan — aras yang menamakan seseorang yang tidak boleh meluluskan akan menyekat setiap permohonan yang sampai kepadanya.',
  'hr.approval.form.override':
    'Pemegang kebenaran Tetapan Modul boleh melangkau susunan ini. Itu jalan pulih apabila seorang pelulus berhenti — tanpanya permohonan tersekat selama-lamanya.',

  'hr.approval.trail.title': 'Sejarah Keputusan',
  'hr.approval.trail.level': 'Aras {level}',
  'hr.approval.trail.approved': 'Diluluskan',
  'hr.approval.trail.rejected': 'Ditolak',
  'hr.approval.trail.empty': 'Belum ada keputusan.',
  'hr.approval.progress': 'Aras {level} daripada {total}',

  'hr.approval.selfOnly': 'Aras {levels} hanya boleh diluluskan oleh pemohon sendiri, yang tidak dibenarkan. Tetapkan pelulus lain dalam Aliran Kelulusan.',
  /**
   * The notices the request modules raise after an act, shared because every module with a queue
   * says the same sentence about the same act. `{number}` is the record's own number — a request,
   * or an applicant.
   *
   * `signed` is a rung that did not settle the request, and it must not read as one that did.
   * Its `{awaiting}` slot carries its own leading space and full stop, so a chain whose next rung
   * has no name leaves no dangling separator.
   */
  /**
   * The heading of every request queue — leave, claims, overtime, expenses. It counts what is
   * waiting across all dates, not inside the list's date window: a request filed three months back
   * is still waiting, and a heading that says nothing is would be the line an approver trusts.
   * Began as `leave.request.*`; moved here once four modules rendered it.
   */
  'hr.queue.none': 'Tiada permohonan menunggu keputusan',
  'hr.queue.pending': '{count} menunggu keputusan',

  /**
   * Why the bin on a row of master data is disabled: applications refer to it. Two wordings,
   * because the advice differs — an active row can be deactivated instead, an inactive one
   * already has been and simply stays as the record those applications name.
   */
  'hr.row.locked': '{count} permohonan menggunakannya — nyahaktifkan sebaliknya',
  'hr.row.locked.inactive': '{count} permohonan menggunakannya, jadi ia kekal sebagai rekod',

  'hr.record.created': '{number} direkodkan.',
  'hr.request.withdrawn': '{number} ditarik.',
  'hr.decision.rejected': '{number} ditolak.',
  'hr.decision.approved': '{number} diluluskan — {amount}.',
  'hr.decision.signed': '{number}: aras {level} daripada {total} ditandatangani.{awaiting}',
  'hr.decision.signed.awaiting': 'Menunggu aras {level} ({name}).',

  'hr.notify.title': 'Notifikasi',
  'hr.notify.subtitle':
    'Siapa diberitahu tentang keputusan. Saluran itu sendiri — emel, SMS, Telegram — dikonfigurasikan di Tetapan › Integrasi; ini menentukan bila modul ini bercakap.',
  'hr.notify.tab': 'Notifikasi',
  'hr.notify.applicant': 'Beritahu pemohon',
  'hr.notify.applicant.hint': 'Apabila permohonan mereka diluluskan atau ditolak.',
  'hr.notify.approver': 'Beritahu pelulus seterusnya',
  'hr.notify.approver.hint': 'Apabila permohonan sampai ke aras mereka.',
  'hr.notify.everyLevel': 'Beritahu pada setiap aras',
  'hr.notify.everyLevel.hint':
    'Dimatikan secara lalai. Memberitahu seseorang "diluluskan" pada aras 1 daripada 3 memberitahu mereka sesuatu yang tidak benar — permohonan masih menunggu dan masih boleh ditolak.',
  'hr.notify.everyLevel.notApplicable':
    'Tiada kesan sementara modul ini satu langkah. Tambah aras pada Aliran Kelulusan dahulu.',
  'hr.notify.profile': 'Profil emel',
  'hr.notify.profile.hint':
    'Profil mana yang menghantar emel modul ini. Dikonfigurasikan di Tetapan › Integrasi › Emel. Kosong bermakna modul ini tidak menghantar emel sama sekali.',
  'hr.notify.profile.none': 'Tiada — jangan hantar emel',
  'hr.notify.profile.empty':
    'Belum ada profil emel dikonfigurasikan. Cipta satu di Tetapan › Integrasi › Emel dahulu — tanpanya tiada penghantar untuk dinamakan, dan emel tidak boleh dihantar.',
  'hr.notify.profile.inactive': '(tidak aktif)',
  'hr.notify.profile.notSending':
    'Modul ini tidak menghantar emel. SMS dan Telegram masih berfungsi jika salurannya dihidupkan.',

  'hr.template.tab': 'Templat Emel',
  'hr.template.title': 'Templat Emel',
  'hr.template.subtitle':
    'Perkataan yang setiap notifikasi bawa. Disimpan sebagai data, bukan kod — supaya menukar satu ayat bukan satu keluaran.',
  'hr.template.event.submitted': 'Permohonan diterima',
  'hr.template.event.levelApproved': 'Diluluskan pada aras pertengahan',
  'hr.template.event.approved': 'Diluluskan sepenuhnya',
  'hr.template.event.rejected': 'Ditolak',
  'hr.template.event.cancelled': 'Ditarik',
  'hr.template.event.awaitingApprover': 'Menunggu kelulusan anda',

  /*
   * Payroll and KPI raise their own events, not the request six.
   *
   * A payroll period is not applied for and is not refused, and an appraisal is finalised rather
   * than granted. `MODULE_EVENTS` in `hr/email-template.ts` decides which of these the editor
   * offers, so neither screen shows a switch nothing can flip.
   */
  'hr.template.event.payslipReady': 'Slip gaji sedia',
  'hr.template.event.awardApproved': 'Bonus atau komisen diluluskan',
  'hr.template.event.awardCancelled': 'Bonus atau komisen dibatalkan',
  'hr.template.event.lendingApproved': 'Pinjaman atau pendahuluan diluluskan',
  'hr.template.event.reviewAssigned': 'Penilaian ditugaskan kepada penilai',
  'hr.template.event.appraisalFinalised': 'Penilaian dimuktamadkan',
  'hr.template.audience.applicant': 'Kepada pemohon',
  'hr.template.audience.approver': 'Kepada pelulus',
  'hr.template.customised': 'Diubah',
  'hr.template.default': 'Lalai',
  'hr.template.disabled': 'Dimatikan',
  'hr.template.column.event': 'Peristiwa',
  'hr.template.column.subject': 'Subjek',
  'hr.template.column.state': 'Keadaan',
  'hr.template.empty': 'Tiada peristiwa notifikasi untuk modul ini.',
  'hr.template.action.edit': 'Ubah templat',
  'hr.template.action.revert': 'Kembali ke lalai',
  'hr.template.action.preview': 'Pratonton',
  'hr.template.form.subject': 'Subjek',
  'hr.template.form.body': 'Badan emel',
  'hr.template.form.enabled': 'Hantar emel untuk peristiwa ini',
  'hr.template.form.enabled.hint':
    'Bila dimatikan, peristiwa ini tetap berlaku dan direkodkan — cuma tiada emel dihantar untuknya.',
  'hr.template.form.placeholders': 'Medan yang boleh digunakan',
  'hr.template.form.placeholders.hint':
    'Klik untuk menyisip. Medan yang modul ini tidak boleh isi akan ditolak semasa simpan — itu satu-satunya masa kesilapan itu murah.',
  'hr.template.form.unknown': 'Medan tidak dikenali: {names}',
  'hr.template.preview.title': 'Pratonton',
  'hr.template.preview.hint':
    'Dirender di pelayan dengan nilai contoh, melalui penggantian yang sama yang menghantar emel sebenar. Tiada emel dihantar.',
  'hr.template.saved': 'Templat disimpan.',
  'hr.template.reverted': 'Templat dikembalikan ke lalai.',
  'hr.template.note.paragraphs':
    'Baris kosong menjadi perenggan. Tiada pemformatan lain — notis keputusan perlukan perenggan dan tiada yang lain, dan setiap keupayaan tambahan ialah satu lagi cara emel terpapar berbeza dalam Outlook.',

  'hr.notify.cc': 'Salinan kepada',
  'hr.notify.cc.hint': 'Satu alamat disalin pada setiap keputusan. Kosongkan untuk tiada.',
  'hr.notify.saved': 'Tetapan notifikasi disimpan.',
  'hr.notify.channels':
    'Notifikasi adalah kesan sampingan sesuatu yang sudah berjaya, jadi ia tidak pernah menggagalkan keputusan. Tiada outbox — kalau gateway mati ketika keputusan dibuat, mesej itu hilang.',

  // -------------------------------------------------------------------------
  // KPI & Penilaian
  // -------------------------------------------------------------------------
  /**
   * The competency catalogue.
   *
   * Its own screen because the vocabulary is organisation-wide. Free text on each form was what
   * made it necessary: "Komunikasi" became ten spellings of itself, and two questions became
   * unanswerable — what does this competency average across everybody, and which forms ask about it.
   */
  'kpi.competency.subtitle':
    'Perkataan yang setiap borang penilaian pilih daripadanya. Satu kompetensi, satu ejaan — tanpa katalog, "Komunikasi" ditaip sepuluh kali dengan sepuluh ejaan dan tiada siapa boleh bertanya purata markahnya.',
  'kpi.competency.category.core': 'Teras',
  'kpi.competency.category.functional': 'Fungsian',
  'kpi.competency.category.leadership': 'Kepimpinan',
  'kpi.competency.category.core.hint': 'Dikenakan pada semua staf, apa pun tugasnya.',
  'kpi.competency.category.functional.hint': 'Kerja itu sendiri — prosedur, peralatan, bidang tugas.',
  'kpi.competency.category.leadership.hint':
    'Hanya untuk yang mempertanggungjawabkan orang lain.',
  'kpi.competency.column.name': 'Kompetensi',
  'kpi.competency.column.category': 'Kategori',
  'kpi.competency.column.used': 'Digunakan',
  'kpi.competency.used': '{count} borang',
  'kpi.competency.used.none': 'Belum digunakan',
  'kpi.competency.empty': 'Katalog masih kosong.',
  'kpi.competency.error.load': 'Katalog kompetensi tidak dapat dimuatkan.',
  'kpi.competency.action.new': 'Kompetensi Baharu',
  'kpi.competency.action.edit': 'Ubah kompetensi',
  'kpi.competency.action.delete': 'Buang kompetensi',
  'kpi.competency.count': '{count} kompetensi',
  'kpi.competency.search': 'Cari kompetensi…',
  /** Why the bin is grey, on the bin. Deactivating is done in the dialog's status field. */
  'kpi.competency.row.locked': '{count} borang bertanya tentangnya — nyahaktifkan sebaliknya',
  'kpi.competency.row.locked.inactive':
    '{count} borang bertanya tentangnya, jadi ia kekal sebagai rekod',
  'kpi.competency.notice.saved': 'Kompetensi "{name}" disimpan.',
  'kpi.competency.notice.removed': 'Kompetensi "{name}" dibuang.',
  'kpi.competency.form.create': 'Kompetensi baharu',
  'kpi.competency.form.edit': 'Kemas kini kompetensi',
  'kpi.competency.form.inUse':
    '{count} borang bertanya tentang kompetensi ini. Menamakannya semula mengemas kini borang itu; penilaian yang sudah dicipta kekal dengan perkataan yang dipersoalkan kepada mereka.',
  /**
   * What deactivating does, on the field that does it.
   *
   * It used to be a strip above the table — "deactivate, do not delete" — read by somebody scanning
   * rows rather than by the person choosing the status.
   */
  'kpi.competency.form.status.hint':
    'Tidak aktif: hilang dari pilihan borang baharu, tetapi kekal pada borang yang sudah bertanya tentangnya.',
  'kpi.competency.form.name': 'Nama',
  'kpi.competency.form.name.hint':
    'Ruang di hujung dan ruang berganda dibuang sebelum disimpan — jika tidak, satu ruang tambahan menghasilkan kompetensi kedua yang membaca serupa.',
  'kpi.competency.form.category': 'Kategori',
  'kpi.competency.form.category.hint':
    'Mengumpulkan senarai pilihan sahaja. Ia tidak mempengaruhi aritmetik: kompetensi kepimpinan pada 10% bernilai sama dengan kompetensi teras pada 10%.',
  'kpi.competency.form.description': 'Keterangan',
  'kpi.competency.form.description.hint':
    'Apa yang penilai patut fikirkan ketika memberi markah baris ini.',
  'kpi.competency.renamed':
    'Dinamakan semula. {count} borang yang bertanya tentangnya turut dikemas kini; penilaian yang sudah dicipta kekal dengan perkataan yang dipersoalkan kepada mereka.',

  'kpi.template.title': 'Borang Penilaian',
  'kpi.template.subtitle':
    'Kompetensi yang ditanya dan pemberat setiap satu. Setiap kompetensi diberi markah 0–100 dan pemberat ialah peratusnya, jadi jumlahnya 100.',
  'kpi.template.column.code': 'Kod',
  'kpi.template.column.name': 'Nama',
  'kpi.template.column.items': 'Kompetensi',
  'kpi.template.column.weight': 'Jumlah Pemberat',
  'kpi.template.column.used': 'Digunakan',
  'kpi.template.empty': 'Tiada borang penilaian.',
  'kpi.template.error.load': 'Senarai borang tidak dapat dimuatkan.',
  'kpi.template.action.new': 'Borang Baharu',
  'kpi.template.action.edit': 'Ubah borang',
  'kpi.template.action.delete': 'Buang borang',
  'kpi.template.action.view': 'Lihat',
  'kpi.template.weightOff': 'Berjumlah {total}, bukan 100',
  /** The section heading is the count, as on every master-data list (see `leave.type.count`). */
  'kpi.template.count': '{count} borang penilaian',
  /** Why the bin is grey, on the bin itself. Two wordings because the remedy differs. */
  'kpi.template.row.locked': '{count} penilaian menggunakannya — nyahaktifkan sebaliknya',
  'kpi.template.row.locked.inactive':
    '{count} penilaian menggunakannya, jadi ia kekal sebagai rekod',
  'kpi.template.saved': 'Borang "{code}" disimpan.',
  'kpi.template.removed': 'Borang "{code}" dibuang.',
  /**
   * Why editing a form in use is now allowed.
   *
   * It used to be refused, and the refusal was correct for the model underneath it: scores read
   * their weight through a foreign key, so an edit regraded appraisals somebody had signed. It also
   * meant a typo could never be corrected, so the wrong wording was asked for another year. Each
   * appraisal now takes its own copy of the questions and weights when it is created.
   */
  'kpi.template.note.editable':
    'Borang boleh disunting walaupun sudah digunakan. Setiap penilaian menyimpan salinan soalan dan pemberatnya sendiri ketika dicipta, jadi menyunting borang tidak mengubah penilaian yang sudah ditandatangani — dan salah taip masih boleh dibetulkan.',
  'kpi.template.note.catalogue':
    'Kompetensi dipilih dari katalog di Tetapan Prestasi, bukan ditaip. Itu yang membolehkan satu kompetensi dibandingkan merentas borang.',
  'kpi.template.retiredItem':
    'Kompetensi ini sudah dinyahaktifkan dalam katalog. Perkataannya kekal di sini; ia tidak boleh dipilih pada borang baharu.',

  'kpi.template.form.create': 'Borang penilaian baharu',
  'kpi.template.form.edit': 'Kemas kini borang penilaian',
  'kpi.template.form.code': 'Kod',
  'kpi.template.form.name': 'Nama',
  'kpi.template.form.description': 'Keterangan',
  'kpi.template.form.items': 'Kompetensi',
  'kpi.template.form.item.competency': 'Kompetensi',
  'kpi.template.form.item.competency.placeholder': 'Pilih dari katalog',
  'kpi.template.form.item.weight': 'Pemberat (%)',
  'kpi.template.form.item.add': 'Tambah kompetensi',
  'kpi.template.form.item.remove': 'Buang',
  'kpi.template.form.item.lastRow': 'Borang perlukan sekurang-kurangnya satu kompetensi',
  /** The same refusal the server gives, said on the line before the save is pressed. */
  'kpi.template.form.retired':
    '"{name}" sudah dinyahaktifkan dalam katalog. Buang baris itu atau pilih kompetensi lain sebelum menyimpan.',
  'kpi.template.form.equalise': 'Pemberat sama rata',
  'kpi.template.form.equalise.hint':
    'Baki dibundarkan pada baris terakhir, jadi jumlahnya tepat 100.',
  'kpi.template.form.total': 'Jumlah: {total}%',
  'kpi.template.form.total.ok': 'Jumlah: {total}% — betul',
  'kpi.template.form.catalogueEmpty':
    'Katalog kompetensi masih kosong. Tambah kompetensi di Tetapan Prestasi › Kompetensi dahulu — borang dibina daripada katalog, bukan daripada teks bebas.',

  /**
   * Form faults, keyed exactly as the server emits them.
   *
   * `auditTemplateItems` returns `{ key, vars }` and the web resolves it here, so the banner is one
   * label rather than a sentence assembled on the screen. The refusal prose on a 409 is longer and
   * lives in the route: a banner names the problem, a refusal explains it.
   */
  'kpi.audit.noItems': 'Borang ini tiada kompetensi, jadi tiada apa untuk diberi markah.',
  'kpi.audit.weightOver':
    'Pemberat berjumlah {total}% — {difference}% terlebih. Dua orang hanya berada pada skala yang sama jika kedua-dua borang dibaca atas jumlah yang sama.',
  'kpi.audit.weightUnder':
    'Pemberat berjumlah {total}% — {difference}% terkurang. Dua orang hanya berada pada skala yang sama jika kedua-dua borang dibaca atas jumlah yang sama.',
  'kpi.audit.duplicateCompetency':
    '"{name}" disenaraikan lebih daripada sekali. Ia akan diberi pemberat dua kali dan terbaca sebagai dua soalan.',

  'kpi.period.title': 'Tempoh Penilaian',
  'kpi.period.subtitle':
    'Tarikh jatuh tempo ialah bila penilaian dijangka, bukan bila tempoh berakhir. Kitaran Januari–Jun biasanya dinilai pada Julai.',
  'kpi.period.status.open': 'Dibuka',
  'kpi.period.status.closed': 'Ditutup',
  'kpi.period.column.code': 'Kod',
  'kpi.period.column.name': 'Nama',
  'kpi.period.column.span': 'Tempoh Dinilai',
  'kpi.period.column.due': 'Jatuh Tempo',
  'kpi.period.column.assignments': 'Penilaian',
  'kpi.period.column.outstanding': 'Belum Hantar',
  'kpi.period.column.self': 'Penilaian kendiri',
  'kpi.period.self.on': 'Hidup',
  'kpi.period.self.off': 'Mati',
  'kpi.period.self.turnOn': 'Minta staf menilai diri sendiri dahulu dalam tempoh ini',
  'kpi.period.self.turnOff': 'Berhenti meminta penilaian kendiri dalam tempoh ini',
  'kpi.period.self.notice.on': 'Penilaian kendiri dihidupkan bagi {code}. Staf melihatnya di halaman Utama mereka.',
  'kpi.period.self.notice.off': 'Penilaian kendiri dimatikan bagi {code}. Jawapan yang sudah dihantar tidak dipadam.',
  'kpi.period.self.failed': 'Penilaian kendiri tidak dapat ditukar.',
  'kpi.period.form.self': 'Minta staf menilai diri sendiri dahulu',
  'kpi.period.form.self.hint': 'Pilihan. Staf mengisi skor dan ulasan sendiri; penilai melihatnya bersebelahan. Skor staf tidak dikira dalam keputusan akhir.',
  'kpi.period.empty': 'Tiada tempoh penilaian.',
  'kpi.period.error.load': 'Senarai tempoh tidak dapat dimuatkan.',
  'kpi.period.action.new': 'Tempoh Baharu',
  'kpi.period.action.close': 'Tutup tempoh',
  'kpi.period.action.delete': 'Buang tempoh',
  'kpi.period.count': '{count} tempoh penilaian',
  'kpi.period.delete.closed': 'Tempoh yang ditutup ialah rekod sejarah dan tidak boleh dibuang',
  'kpi.period.notice.saved': 'Tempoh {code} disimpan.',
  'kpi.period.notice.closed': 'Tempoh {code} ditutup.',
  'kpi.period.notice.removed': 'Tempoh {code} dibuang.',
  /**
   * Why there is no draft state, stated where a period is made.
   *
   * There was one, and every period sat in it until somebody remembered to press Open — a state
   * whose only behaviour was to refuse the thing the screen was for. This used to be a strip under
   * the list; it is a caveat about creating one, so it is the create dialog's description.
   */
  'kpi.period.form.create.description':
    'Tempoh dicipta terus dibuka, jadi penilaian boleh ditugaskan serta-merta. Ia bergerak ke hadapan sahaja: dibuka → ditutup.',
  'kpi.period.close.title': 'Tutup tempoh {code}',
  'kpi.period.close.final':
    'Tempoh yang ditutup tidak dibuka semula: gred di dalamnya sudah dibaca, dan mungkin sudah memacu bonus.',
  'kpi.period.close.outstanding':
    '{count} penilaian belum dihantar. Menutup tempoh sekarang meninggalkan mereka tanpa gred secara kekal.',
  'kpi.period.close.confirm': 'Saya faham — tutup juga',
  'kpi.period.delete.hasAssignments':
    'Tempoh ini mengandungi {count} penilaian. Membuangnya akan membuang penilaian itu juga.',
  'kpi.period.form.create': 'Tempoh penilaian baharu',
  'kpi.period.form.code': 'Kod',
  'kpi.period.form.name': 'Nama',
  'kpi.period.form.from': 'Tempoh dinilai dari',
  'kpi.period.form.to': 'Hingga',
  'kpi.period.form.due': 'Penilaian jatuh tempo',
  'kpi.period.form.due.hint':
    'Selepas hujung tempoh — sebelum itu bermakna menilai kerja yang belum berlaku.',

  'kpi.assignment.title': 'Penugasan Penilaian',
  'kpi.assignment.subtitle':
    'Siapa dinilai, oleh siapa, atas borang yang mana. Seorang tidak boleh menilai dirinya sendiri, dan satu orang hanya boleh dinilai sekali dalam satu tempoh.',
  'kpi.assignment.status.pending': 'Belum Bermula',
  'kpi.assignment.status.inProgress': 'Sedang Dibuat',
  'kpi.assignment.status.submitted': 'Dihantar',
  'kpi.assignment.status.finalised': 'Dimuktamadkan',
  'kpi.assignment.column.period': 'Tempoh',
  'kpi.assignment.column.staff': 'Dinilai',
  'kpi.assignment.column.template': 'Borang',
  'kpi.assignment.column.progress': 'Kemajuan',
  'kpi.assignment.column.score': 'Markah',
  'kpi.assignment.column.grade': 'Gred',
  'kpi.assignment.progress': '{scored} drpd {total}',
  'kpi.assignment.empty': 'Tiada penugasan.',
  'kpi.assignment.error.load': 'Senarai penugasan tidak dapat dimuatkan.',
  'kpi.assignment.action.new': 'Tugaskan Penilaian',
  'kpi.assignment.action.open': 'Buka borang',
  'kpi.assignment.action.delete': 'Buang penugasan',
  'kpi.assignment.count': '{count} penilaian',
  'kpi.assignment.search': 'Cari nama atau no. staf…',
  'kpi.assignment.filter.allPeriods': 'Semua tempoh',
  'kpi.assignment.column.reviewer': 'Penilai',
  'kpi.assignment.delete.finalised':
    'Penilaian yang dimuktamadkan ialah rekod gred dan tidak boleh dibuang',
  'kpi.assignment.notice.removed': 'Penilaian {name} dibuang.',
  'kpi.assignment.notice.created': 'Penilaian {name} ditugaskan kepada {reviewer}.',
  'kpi.assignment.form.create': 'Tugaskan penilaian',
  'kpi.assignment.form.period': 'Tempoh',
  'kpi.assignment.form.staff.hint':
    'Taip nama atau no. staf. Seorang hanya boleh dinilai sekali dalam satu tempoh.',
  'kpi.assignment.form.template': 'Borang',
  'kpi.assignment.form.reviewer': 'Penilai',
  'kpi.assignment.form.nothingToAssign':
    'Tiada tempoh yang dibuka atau borang yang aktif. Cipta tempoh di Tempoh Penilaian dan borang di Templat KPI dahulu.',
  'kpi.assignment.form.reviewer.none':
    'Tiada akaun yang boleh mengisi penilaian. Beri satu peranan kebenaran Ubah pada Semakan Penilaian dahulu.',
  'kpi.assignment.form.selfReview':
    'Seseorang tidak boleh menilai dirinya sendiri. Pilih penilai lain.',
  /**
   * The second step of removing an appraisal somebody has started scoring.
   *
   * Only asked when there are scores to lose; an untouched appraisal is removed at once.
   */
  'kpi.assignment.remove.title': 'Buang penilaian {name}',
  'kpi.assignment.remove.body':
    '{count} markah yang sudah diisi akan dibuang bersama penilaian ini. Ia tidak boleh dikembalikan.',
  /**
   * One reviewer, and why.
   *
   * There was a second, and a level chain behind it, and both were removed. A chain says "anybody
   * holding level 2 may sign this"; the entire claim an appraisal makes is that a particular person
   * who observed the work signed it.
   */
  'kpi.assignment.form.reviewer.hint':
    'Seorang, dinamakan. Penilaian tiada rantaian aras kelulusan: ia disemak oleh orang yang dinamakan di sini, bukan oleh sesiapa yang memegang aras tertentu.',
  'kpi.assignment.note.snapshot':
    'Menugaskan penilaian menyalin soalan dan pemberat borang ke penilaian itu, di situ dan ketika itu. Menyunting borang selepas ini tidak mengubah penilaian yang sudah ditugaskan.',

  'kpi.review.title': 'Semakan Penilaian',
  'kpi.review.subtitle':
    'Setiap kompetensi diberi markah 0–100. Borang boleh disimpan separuh siap; kelengkapan disemak semasa hantar.',
  'kpi.review.filter.mine': 'Hanya penilaian saya',
  'kpi.review.filter.all': 'Semua penilaian',
  'kpi.review.form.title': 'Penilaian — {staffName}',
  'kpi.review.form.item': 'Kompetensi',
  'kpi.review.form.items.hint':
    'Markah 0–100 bagi setiap kompetensi. Simpan bila-bila masa; semua mesti dijawab sebelum dihantar.',
  'kpi.review.form.weightOf': 'Pemberat {weight}%',
  'kpi.review.form.score': 'Markah (0–100)',
  'kpi.review.form.score.range': 'Antara 0 dan {max}.',
  'kpi.review.form.comment': 'Catatan',
  'kpi.review.self.label': 'Penilaian kendiri staf',
  'kpi.review.self.sent': 'Staf menghantar penilaian kendiri pada {when}, jumlah berwajaran {total}. Ditunjukkan pada setiap baris untuk perbandingan sahaja; keputusan dikira daripada skor anda.',
  'kpi.review.self.notSent': 'Tempoh ini meminta penilaian kendiri, tetapi staf belum menghantarnya. Anda tidak perlu menunggu.',
  'kpi.review.form.total': 'Jumlah berpemberat',
  /** Shown once submitted: the grade on the row is the one resolved then, not a live reading. */
  'kpi.review.form.gradeFrozen': 'Gred {grade}, dibekukan semasa dihantar.',
  'kpi.review.form.reopenedBecause': 'Dibuka semula: {note}',
  'kpi.review.form.decisionNote': 'Catatan keputusan: {note}',
  /**
   * Why the running total ignores what is not yet answered.
   *
   * Counting an unanswered line as zero would show a reviewer 12% after their first answer of 60 —
   * a figure that is not wrong so much as about a different question.
   */
  'kpi.review.form.running.hint':
    'Dikira atas kompetensi yang sudah dijawab sahaja. Baris yang belum dijawab tidak dikira sebagai sifar — jika tidak, jawapan pertama 60 akan memaparkan 12%.',
  'kpi.review.form.unanswered': 'Belum dijawab',
  'kpi.review.action.save': 'Simpan',
  'kpi.review.action.submit': 'Hantar',
  'kpi.review.action.reopen': 'Buka semula',
  'kpi.review.action.finalise': 'Muktamadkan',
  /** One row action, two readings: amber to fill in, blue to read. */
  'kpi.review.action.fill': 'Isi borang',
  'kpi.review.action.view': 'Lihat borang',
  'kpi.review.notice.saved': 'Markah {name} disimpan — {scored} drpd {total} dijawab.',
  'kpi.review.notice.submitted': 'Penilaian {name} dihantar: {total}% — gred {grade}.',
  'kpi.review.notice.finalised': 'Penilaian {name} dimuktamadkan — gred {grade}.',
  'kpi.review.notice.reopened': 'Penilaian {name} dibuka semula untuk penilainya.',
  'kpi.review.finalise.title': 'Muktamadkan penilaian {name}',
  'kpi.review.finalise.warning':
    'Selepas dimuktamadkan, gred ini menjadi rekod: ia tidak boleh dibuka semula atau dibuang, dan ia muncul dalam Keputusan KPI.',
  'kpi.review.finalise.note': 'Catatan keputusan',
  'kpi.review.finalise.note.hint':
    'Pilihan. Disimpan bersama gred, dan dihantar kepada staf yang dinilai jika notifikasi dihidupkan.',
  'kpi.review.reopen.title': 'Buka semula penilaian {name}',
  'kpi.review.reopen.note': 'Sebab dibuka semula',
  'kpi.review.reopen.note.hint':
    'Penilai membaca sebab ini pada borang. Sekurang-kurangnya 3 aksara.',
  'kpi.review.reopen.closed':
    'Tempoh sudah ditutup — penilaian ini hanya boleh dimuktamadkan, bukan dibuka semula',
  'kpi.review.reopen.hint':
    'Markah dan gred dikosongkan, kerana memaparkan angka bagi penilaian yang sedang diubah akan mengelirukan. Jawapan yang sudah diisi kekal — penilai diminta melihat semula, bukan bermula dari kosong.',
  'kpi.review.note.reviewerOnly':
    'Hanya penilai yang ditugaskan boleh mengisi borang ini. Kebenaran skrin membenarkan mengisi penilaian; ia tidak menetapkan penilaian yang mana.',
  'kpi.review.note.locked': 'Penilaian yang dimuktamadkan tidak boleh diubah — ia rekod gred.',
  /**
   * Why the form is read-only, in the order the server checks. Exactly one shows.
   *
   * `submitted` was missing from that order: a reviewer could save scores after submission, under a
   * total and grade frozen from the earlier answers, and the person finalising signed a grade the
   * form beside it contradicted.
   */
  'kpi.review.note.periodClosed': 'Tempoh {code} sudah ditutup — markah tidak boleh ditulis lagi.',
  'kpi.review.note.submitted':
    'Penilaian ini sudah dihantar dan menunggu dimuktamadkan. Markah hanya boleh diubah selepas ia dibuka semula.',
  'kpi.review.note.noEdit': 'Peranan anda boleh membaca penilaian tetapi tidak mengisinya.',
  'kpi.review.note.snapshot':
    'Soalan dan pemberat pada borang ini ialah salinan yang diambil ketika penilaian ditugaskan. Ia tidak berubah walaupun borang asalnya disunting.',
  'kpi.review.incomplete':
    '{scored} drpd {total} kompetensi diberi markah. Kompetensi yang belum dijawab tercicir dari pengiraan, jadi menghantar sekarang mengira jumlah atas borang yang separuh dibaca.',

  'kpi.result.title': 'Keputusan Penilaian',
  'kpi.result.subtitle':
    'Gred yang sudah dimuktamadkan sahaja. Skrin berasingan dengan kebenaran berasingan: gred membawa bonus, dan yang boleh membacanya bukan yang boleh membuka semula penilaian di belakangnya.',
  'kpi.result.column.period': 'Tempoh',
  'kpi.result.column.staff': 'Staf',
  'kpi.result.column.department': 'Jabatan',
  'kpi.result.column.score': 'Markah',
  'kpi.result.column.grade': 'Gred',
  'kpi.result.column.bonus': 'Bonus',
  'kpi.result.column.finalised': 'Dimuktamadkan',
  'kpi.result.empty': 'Tiada keputusan dimuktamadkan.',
  'kpi.result.error.load': 'Keputusan tidak dapat dimuatkan.',
  'kpi.result.distribution': 'Sebaran gred',
  'kpi.result.filter.grade': 'Semua gred',
  'kpi.result.filter.period': 'Semua tempoh',
  /**
   * Bonus stated in months, and why it is not an amount.
   *
   * It was `bonusFactor` and the screen showed `1.5`, which states a multiplier without saying of
   * what, over what period. And it stays months here: the bonus is only money once a payroll period
   * freezes it onto a bonus row, so an amount on this screen would be a figure nothing has approved
   * that moves whenever the person's basic salary does.
   */
  'kpi.result.bonusMonths': '{months} bulan gaji asas',
  'kpi.result.bonusNone': 'Tiada bonus',
  'kpi.result.count': '{count} keputusan',

  'kpi.grade.title': 'Tetapan Prestasi',
  'kpi.settings.tab.competencies': 'Kompetensi',
  'kpi.settings.tab.grades': 'Jalur Gred',
  /**
   * There is no approval-flow tab here, unlike the request modules.
   *
   * An appraisal moves through scoring rather than signatures, so no rung is ever waiting and a
   * chain would configure nothing.
   */
  'kpi.settings.subtitle':
    'Katalog kompetensi, jalur gred, notifikasi dan templat emel modul ini. Tiada tab Aliran Kelulusan: penilaian bergerak melalui pemarkahan, bukan tandatangan, jadi tiada aras yang menunggu.',
  'kpi.grade.subtitle':
    'Gred dan jalur markahnya. Jalur mesti melitupi 0–100 tepat sekali — jurang bermakna markah yang tidak mendapat gred sama sekali, dan tindihan bermakna markah sama mendapat gred berbeza bergantung susunan bacaan.',
  'kpi.grade.column.code': 'Gred',
  'kpi.grade.column.name': 'Nama',
  'kpi.grade.column.band': 'Jalur Markah',
  'kpi.grade.column.bonus': 'Bonus',
  'kpi.grade.band': '{min}% – {max}%',
  'kpi.grade.empty': 'Tiada gred dikonfigurasikan.',
  'kpi.grade.error.load': 'Gred tidak dapat dimuatkan.',
  'kpi.grade.action.add': 'Gred Baharu',
  'kpi.grade.action.edit': 'Ubah gred',
  /**
   * The consequence on the bin itself. A finalised appraisal stores its grade as a code, not a
   * reference, so removing a band regrades nobody — said here instead of in a strip over the table.
   */
  'kpi.grade.row.remove':
    'Buang dari set — penilaian yang dimuktamadkan kekal menamakan gred ini',
  'kpi.grade.count': '{count} gred',
  'kpi.grade.action.save': 'Simpan set gred',
  'kpi.grade.form.create': 'Gred baharu',
  'kpi.grade.form.edit': 'Kemas kini gred',
  /** The dialog edits a draft of the set; the button and this line say so. */
  'kpi.grade.form.description':
    'Ditambah ke set di bawah dahulu. Set disimpan sekali dengan Simpan set gred, kerana jalur hanya sah bersama.',
  'kpi.grade.form.apply.add': 'Tambah ke set',
  'kpi.grade.form.apply.update': 'Kemas kini set',
  'kpi.grade.form.code': 'Kod',
  'kpi.grade.form.name': 'Nama',
  'kpi.grade.form.min': 'Minimum (%)',
  'kpi.grade.form.max': 'Maksimum (%)',
  'kpi.grade.form.bonus': 'Bonus (bulan gaji asas)',
  'kpi.grade.form.bonus.hint':
    'Kosongkan jika gred ini tidak membawa bonus. Siling {max} bulan ialah penjaga tersalah taip, bukan dasar — sifar tersasar menukar satu bulan menjadi sepuluh, dan ia hanya kelihatan selepas penyata gaji dijana.',
  'kpi.grade.form.color': 'Warna',
  'kpi.grade.form.color.hint':
    'Warna cip di belakang huruf gred. Gred dipandang sekilas, bukan dibaca — satu lajur A/B/C/D/E dalam satu warna memaksa seseorang mengiranya.',
  'kpi.grade.bonusMonths': '{months} bulan',
  'kpi.grade.bonusNone': 'Tiada',
  'kpi.grade.notice.saved': 'Set gred disimpan — {count} gred.',
  'kpi.grade.unsaved':
    'Ada perubahan yang belum disimpan. Set gred hanya disimpan apabila butang ini ditekan.',
  'kpi.grade.faults': 'Jalur gred bermasalah',
  'kpi.grade.note.set':
    'Gred disimpan sebagai satu set kerana jalur hanya sah bersama. Menyimpan satu gred sahaja boleh meninggalkan jurang yang tidak kelihatan sampai seseorang cuba menghantar penilaian.',
  'kpi.grade.note.boundary':
    'Gred dicari dengan jalur tertinggi yang markahnya mencapai lantainya. Markah tepat pada sempadan mendapat gred yang lebih baik — jawapan yang sama pada setiap skrin, dan jawapan yang boleh dipertahankan dengan lisan.',

  /**
   * Band faults, keyed exactly as the server emits them.
   *
   * `auditBands` returns every fault rather than the first, because a banner that reveals its
   * second problem only after you fix the first is a banner that gets ignored.
   */
  'kpi.refuse.noBands': 'Sekurang-kurangnya satu jalur gred diperlukan.',
  'kpi.refuse.badBand': 'Gred {code} mempunyai nombor tidak sah.',
  'kpi.refuse.bandOrder': 'Gred {code}: markah minimum melebihi maksimum.',
  'kpi.refuse.bandRange': 'Gred {code} berada di luar 0–100.',
  'kpi.refuse.bandDuplicate': 'Kod gred "{code}" digunakan lebih daripada sekali.',
  'kpi.refuse.bandStart':
    'Jalur terendah bermula pada {lowest}%, bukan 0. Markah di bawah itu tidak mendapat gred sama sekali.',
  'kpi.refuse.bandEnd':
    'Jalur tertinggi berakhir pada {highest}%, bukan 100. Markah di atas itu tiada jalur yang memilikinya.',
  'kpi.refuse.bandOverlap':
    'Gred {first} dan {second} bertindih. Markah yang sama akan mendapat gred berbeza bergantung susunan bacaan.',
  'kpi.refuse.bandGap':
    'Jurang antara gred {first} dan {second}: markah {from}% hingga {to}% tidak mendapat gred.',

  // -------------------------------------------------------------------------
  // Pengambilan
  // -------------------------------------------------------------------------
  'recruit.posting.title': 'Iklan Jawatan',
  'recruit.posting.subtitle':
    'Iklan dicipta sebagai draf. Menerbitkan ialah tindakan berasingan, dan menutup bukan membuang — pemohon masih perlu menamakan iklan yang mereka pohon.',
  /*
    `recruit.posting.tab.list` ('Iklan') dibuang: tajuk seksyen mengulang tajuk kad di atasnya.
    Tajuk seksyen ialah kiraan, seperti setiap senarai lain.
  */
  'recruit.posting.count': '{count} iklan',
  'recruit.posting.search': 'Cari kod atau jawatan…',

  'recruit.posting.status.draft': 'Draf',
  'recruit.posting.status.published': 'Diterbitkan',
  'recruit.posting.status.closed': 'Ditutup',

  'recruit.posting.column.code': 'Kod',
  'recruit.posting.column.title': 'Jawatan',
  'recruit.posting.column.department': 'Jabatan',
  'recruit.posting.column.positions': 'Kekosongan',
  'recruit.posting.column.applicants': 'Pemohon',
  'recruit.posting.column.opened': 'Dibuka',
  'recruit.posting.column.closes': 'Tutup',

  'recruit.posting.filled': '{hired} drpd {positions}',
  'recruit.posting.empty': 'Tiada iklan jawatan.',
  'recruit.posting.error.load': 'Senarai iklan tidak dapat dimuatkan.',

  'recruit.posting.action.new': 'Iklan Baharu',
  'recruit.posting.action.publish': 'Terbitkan',
  'recruit.posting.action.close': 'Tutup iklan',
  'recruit.posting.action.edit': 'Ubah iklan',
  'recruit.posting.action.delete': 'Buang iklan',
  'recruit.posting.action.view': 'Lihat',
  'recruit.posting.row.locked': '{count} pemohon merujuk iklan ini — tutup iklan itu sebaliknya',
  // The same refusal on a posting that is already closed, where "close it instead" is advice already taken.
  'recruit.posting.row.lockedClosed': '{count} pemohon merujuk iklan ini, jadi ia kekal sebagai rekod',

  'recruit.posting.notice.saved': 'Iklan {code} disimpan.',
  'recruit.posting.notice.published': 'Iklan {code} diterbitkan.',
  'recruit.posting.notice.closed': 'Iklan {code} ditutup.',
  'recruit.posting.notice.removed': 'Iklan {code} dibuang.',

  'recruit.posting.note.forward':
    'Kitaran hayat iklan bergerak ke hadapan sahaja: draf → diterbitkan → ditutup. Iklan yang ditutup tidak dibuka semula, kerana itu akan memanjangkan tarikh tutup yang sebahagian calon sudah diberitahu telah berlalu.',
  'recruit.posting.note.locked':
    'Iklan yang ditutup tidak boleh disunting — calon memohon berdasarkan apa yang tertulis padanya.',

  'recruit.posting.form.create': 'Iklan jawatan baharu',
  'recruit.posting.form.edit': 'Kemas kini iklan jawatan',
  'recruit.posting.form.code': 'Kod iklan',
  'recruit.posting.form.code.hint': 'Pendek dan tetap — ini yang calon sebut di telefon.',
  'recruit.posting.form.jobTitle': 'Jawatan',
  'recruit.posting.form.department': 'Jabatan',
  'recruit.posting.form.location': 'Lokasi',
  'recruit.posting.form.positions': 'Bilangan kekosongan',
  'recruit.posting.form.employmentType': 'Jenis pekerjaan',
  'recruit.posting.form.salaryMin': 'Gaji minimum (RM)',
  'recruit.posting.form.salaryMax': 'Gaji maksimum (RM)',
  'recruit.posting.form.salary.hint': 'Kosongkan kedua-duanya jika julat tidak diiklankan.',
  'recruit.posting.form.openedOn': 'Tarikh buka',
  'recruit.posting.form.closesOn': 'Tarikh tutup',
  'recruit.posting.form.closesOn.hint': 'Kosongkan untuk iklan tanpa tarikh tutup.',
  'recruit.posting.form.summary': 'Ringkasan tugas',
  'recruit.posting.form.requirements': 'Kelayakan',

  'recruit.employment.permanent': 'Tetap',
  'recruit.employment.contract': 'Kontrak',
  'recruit.employment.temporary': 'Sementara',
  'recruit.employment.internship': 'Latihan Industri',

  'recruit.applicant.title': 'Pemohon',
  'recruit.applicant.subtitle':
    'Calon ialah orang luar, bukan staf — mereka tiada no. pekerja, jabatan atau kehadiran. Mengambil seorang mencipta rekod staf daripada data yang sudah ada di sini.',

  'recruit.applicant.status.new': 'Baharu',
  'recruit.applicant.status.screening': 'Saringan',
  'recruit.applicant.status.interview': 'Temuduga',
  'recruit.applicant.status.offered': 'Ditawarkan',
  'recruit.applicant.status.hired': 'Diambil',
  'recruit.applicant.status.rejected': 'Tidak Berjaya',
  'recruit.applicant.status.withdrawn': 'Tarik Diri',

  'recruit.applicant.column.applicantNo': 'No. Pemohon',
  'recruit.applicant.column.name': 'Nama',
  'recruit.applicant.column.posting': 'Iklan',
  'recruit.applicant.column.contact': 'Hubungan',
  'recruit.applicant.column.interview': 'Temuduga',
  'recruit.applicant.column.staff': 'Rekod Staf',

  'recruit.applicant.count': '{count} pemohon',
  'recruit.applicant.search': 'Cari no. pemohon, nama, no. KP, emel atau telefon…',
  'recruit.applicant.filter.allPostings': 'Semua iklan',
  'recruit.applicant.empty': 'Tiada pemohon.',
  'recruit.applicant.error.load': 'Senarai pemohon tidak dapat dimuatkan.',
  'recruit.applicant.action.new': 'Rekod Pemohon',
  'recruit.applicant.action.advance': 'Gerakkan peringkat',
  'recruit.applicant.action.hire': 'Ambil sebagai staf',
  'recruit.applicant.action.delete': 'Buang pemohon',
  'recruit.applicant.action.view': 'Lihat',
  'recruit.applicant.row.locked': 'Sudah diambil sebagai staf — rekod staf merujuk permohonan ini',

  'recruit.applicant.remove.title': 'Buang pemohon {number}',
  'recruit.applicant.notice.removed': 'Pemohon {number} dibuang.',

  'recruit.applicant.note.offer':
    'Tawaran dibuat melalui aliran kelulusan, bukan dengan menukar peringkat. Sehingga aras terakhir menandatangani, calon kekal pada peringkat temuduga — memberitahu mereka "ditawarkan" sebelum itu ialah tawaran yang belum dibuat.',
  'recruit.applicant.note.delete':
    'Membuang pemohon memadamkan data peribadi orang luar terus, bersama jejak keputusannya. Ia tidak boleh dibatalkan.',
  'recruit.applicant.note.hired':
    'Rekod staf dicipta sebagai TIDAK AKTIF. Aktifkannya selepas mendaftarkan biometrik pada terminal — staf aktif yang tidak boleh scan dilaporkan tidak hadir dari hari pertama.',

  'recruit.applicant.form.title': 'Rekod Pemohon',
  'recruit.applicant.form.posting': 'Iklan',
  'recruit.applicant.form.posting.hint': 'Hanya iklan yang diterbitkan menerima permohonan.',
  'recruit.applicant.form.fullName': 'Nama penuh',
  'recruit.applicant.form.icNo': 'No. kad pengenalan',
  'recruit.applicant.form.icNo.hint': 'Tidak wajib semasa memohon, tetapi wajib sebelum diambil.',
  'recruit.applicant.form.email': 'Emel',
  'recruit.applicant.form.phone': 'Telefon',
  'recruit.applicant.form.coverNote': 'Nota permohonan',

  'recruit.advance.title': 'Gerakkan {applicantNo}',
  'recruit.advance.description':
    'Hanya peringkat yang saluran benarkan dipaparkan. Ditolak dan tarik diri adalah keadaan akhir.',
  'recruit.advance.status': 'Peringkat baharu',
  'recruit.advance.interviewAt': 'Tarikh dan masa temuduga',
  'recruit.advance.note': 'Catatan',
  'recruit.advance.note.required': 'Penolakan memerlukan sebab bertulis.',
  'recruit.advance.done': '{number}: {status}.',

  'recruit.decide.title': 'Keputusan tawaran — {applicantNo}',
  'recruit.decide.description':
    'Meluluskan bermakna menawarkan jawatan. Kekosongan disemak dahulu, kerana menawarkan jawatan yang sudah penuh ialah janji yang seseorang perlu tarik balik.',
  'recruit.decide.approve': 'Luluskan tawaran',
  'recruit.decide.reject': 'Tolak',
  'recruit.decide.done.rejected': '{number} tidak berjaya.',
  'recruit.decide.done.offered': '{number} ditawarkan jawatan.',

  'recruit.hire.title': 'Ambil {name} sebagai staf',
  'recruit.hire.description':
    'Nama, no. KP, emel dan telefon dibawa dari permohonan. No. pekerja anda bekalkan — ia kunci ke setiap terminal dan mesti sepadan dengan penomboran organisasi.',
  'recruit.hire.employeeNo': 'No. pekerja',
  'recruit.hire.hireDate': 'Tarikh mula kerja',
  'recruit.hire.position': 'Jawatan',
  'recruit.hire.position.hint': 'Kosongkan untuk menggunakan tajuk iklan.',
  'recruit.hire.department': 'Jabatan',
  'recruit.hire.location': 'Lokasi',
  'recruit.hire.submit': 'Cipta rekod staf',
  'recruit.hire.done': '{name} dicipta sebagai staf {employeeNo}, tidak aktif.',

  'recruit.archive.title': 'Arkib Pengambilan',
  'recruit.archive.subtitle':
    'Iklan yang sudah ditutup berserta pemohonnya, disimpan berasingan supaya senarai aktif kekal boleh dibaca.',
  'recruit.archive.tab.postings': 'Iklan Ditutup',
  'recruit.archive.tab.applicants': 'Pemohon',
  'recruit.archive.count': '{count} iklan ditutup',
  'recruit.archive.noAccess':
    'Peranan anda tidak boleh melihat iklan atau pemohon. Arkib ini memaparkan kedua-duanya, jadi ia memerlukan kebenaran Lihat pada Iklan Jawatan atau Pemohon.',

  /**
   * Headings for the four request-module settings screens.
   *
   * Each says who signs and who is told, because that is what all four hold beyond their own
   * master data — and it is the sentence that distinguishes this screen from the list it was
   * split out of.
   */
  'leave.settings.title': 'Tetapan Cuti',
  'leave.settings.subtitle':
    'Jenis cuti, siapa meluluskan permohonan, dan siapa diberitahu keputusannya.',
  'claim.settings.title': 'Tetapan Tuntutan',
  'claim.settings.subtitle':
    'Jenis tuntutan, siapa meluluskannya, dan siapa diberitahu keputusannya.',
  'overtime.settings.title': 'Tetapan Lebih Masa',
  'overtime.settings.subtitle':
    'Kadar yang mengalikan jam bekerja, siapa meluluskan permohonan, dan siapa diberitahu keputusannya.',
  'expense.settings.title': 'Tetapan Perbelanjaan',
  'expense.settings.subtitle':
    'Kategori perbelanjaan, siapa meluluskannya, dan siapa diberitahu keputusannya.',

  'recruit.settings.title': 'Tetapan Pengambilan',
  'recruit.settings.subtitle':
    'Siapa menandatangani tawaran, dan apa yang calon diberitahu. Perkataannya penting di sini — penerima ialah orang luar, bukan staf.',

  // -------------------------------------------------------------------------
  // Permohonan › Perbelanjaan
  // -------------------------------------------------------------------------
  'expense.title': 'Permohonan Perbelanjaan',
  'expense.subtitle':
    'Wang yang staf keluarkan sendiri dan tuntut balik. Tiada kadar di sini — resit itulah asas jumlahnya, jadi ia tidak pernah pilihan.',

  'expense.tab.categories': 'Kategori',

  'expense.column.requestNo': 'No. Permohonan',
  'expense.column.payee': 'Dibayar Kepada',
  'expense.column.category': 'Kategori',

  'expense.empty': 'Tiada permohonan perbelanjaan dalam julat ini.',
  'expense.error.load': 'Senarai perbelanjaan tidak dapat dimuatkan.',
  'expense.action.new': 'Rekod Perbelanjaan',

  'expense.note.receipt':
    'Perbelanjaan tidak boleh diluluskan tanpa resit. Ia boleh difailkan dahulu, kemudian resit dilampirkan — muat naik yang gagal tidak patut membuang segala yang sudah ditaip.',

  'expense.new.title': 'Rekod Perbelanjaan',
  'expense.new.description':
    'Jumlah diambil dari resit. Pilih fail resit di sini — ia dimuat naik sebaik perbelanjaan direkodkan.',
  'expense.new.category': 'Kategori',
  'expense.new.payee': 'Dibayar kepada',
  'expense.new.payee.hint': 'Resit tanpa nama penerima sukar disemak terhadap penyata bank.',
  'expense.new.detail.hint': 'Untuk apa wang itu dibelanjakan — penyemak membacanya bersama resit.',
  'expense.new.overCap': 'Melebihi had kategori {cap}. Pelayan akan menolaknya.',
  /*
    Dua ayat berasingan dan bukan satu: yang pertama nota dalam borang sebelum dihantar, yang kedua
    notis selepasnya. Kedua-duanya menyatakan akibat yang sama pada dua saat yang berbeza.
  */
  'expense.new.noReceipt':
    'Tanpa resit, perbelanjaan ini boleh direkodkan tetapi tidak boleh diluluskan.',
  'expense.new.receiptNext':
    'Tiada resit dilampirkan — ia tidak boleh diluluskan sehingga resit dimuat naik dari senarai.',
  'expense.new.uploadFailed':
    'Resit gagal dimuat naik. Perbelanjaan sudah direkodkan — lampirkan semula dari senarai.',
  'expense.receipt.removed': 'Resit {number} dibuang.',

  'expense.decide.noReceipt':
    'Tiada resit dilampirkan. Perbelanjaan tidak boleh diluluskan tanpanya — resit itulah asas jumlahnya.',

  'expense.categories.count': '{count} kategori perbelanjaan',
  'expense.categories.subtitle':
    'Had per permohonan sahaja. Tiada kadar — kategori perbelanjaan mengelaskan kos, ia tidak menetapkan harganya.',
  'expense.categories.empty': 'Tiada kategori dikonfigurasikan.',
  'expense.categories.action.new': 'Tambah Kategori',
  'expense.categories.row.edit': 'Kemas kini kategori',
  'expense.categories.row.remove': 'Buang kategori',
  'expense.categories.saved': 'Kategori "{code}" disimpan.',
  'expense.categories.removed': 'Kategori "{code}" dibuang.',
  'expense.categories.form.create': 'Tambah kategori perbelanjaan',
  'expense.categories.form.edit': 'Kemas kini kategori perbelanjaan',

  // -------------------------------------------------------------------------
  // Permohonan › Tuntutan
  // -------------------------------------------------------------------------
  'claim.title': 'Permohonan Tuntutan',
  'claim.subtitle':
    'Kategori berkadar mengira jumlahnya sendiri daripada kuantiti — kadar itulah kawalannya. Kategori rata mengambil angka dari resit.',

  'claim.tab.types': 'Jenis Tuntutan',

  'claim.status.pending': 'Menunggu',
  'claim.status.approved': 'Diluluskan',
  'claim.status.rejected': 'Ditolak',
  'claim.status.cancelled': 'Ditarik',

  'claim.column.requestNo': 'No. Tuntutan',
  'claim.column.staff': 'Staf',
  'claim.column.type': 'Jenis',
  'claim.column.incurredOn': 'Tarikh Kos',
  'claim.column.amount': 'Dituntut',
  'claim.column.approved': 'Diluluskan',
  'claim.column.receipt': 'Resit',
  'claim.column.items': 'Baris',

  'claim.empty': 'Tiada tuntutan dalam julat ini.',
  'claim.error.load': 'Senarai tuntutan tidak dapat dimuatkan.',

  'claim.action.new': 'Rekod Tuntutan',
  'claim.action.view': 'Lihat',
  'claim.action.cancel': 'Tarik',

  'claim.receipt.present': 'Ada',
  'claim.receipt.missing': 'Tiada',
  /*
    Kiraan, bukan pautan. Resit kini bergantung pada baris, jadi satu sel tidak boleh membuka "resit
    itu" — dan apa yang pelulus perlukan dari lajur itu ialah sama ada ada lagi yang tertunggak.
  */
  'claim.receipt.allPresent': '{count} resit',
  'claim.receipt.someMissing': '{missing} daripada {count} tiada resit',
  'claim.receipt.removed': 'Resit baris itu dibuang.',
  /*
    Tiada `claim.receipt.required` lagi. Ia teks lencana ambar dalam lajur Resit jadual jenis, di
    mana "wajib" menyerlah dan "tidak wajib" hilang jadi sembilan baris terbaca sebagai satu nilai
    dan lapan kosong. Lajur itu kini `BoolMark`, dan faktanya hidup dalam `claim.types.receipt.yes`
    yang menyatakan sepenuhnya: 'Resit diperlukan pada setiap baris'.
  */
  'claim.receipt.open': 'Buka resit',
  'claim.receipt.upload': 'Muat naik resit',
  'claim.receipt.remove': 'Buang resit',
  'claim.receipt.hint':
    'PDF, PNG, JPEG atau WEBP, maksimum 4 MB. Jenis fail ditentukan dari baitnya, bukan dari namanya.',
  'claim.receipt.locked':
    'Resit tidak boleh ditukar selepas keputusan — ia bukti yang keputusan itu dibuat terhadapnya.',
  'claim.receipt.uploaded': 'Resit dimuat naik.',

  'claim.note.receipt':
    'Kategori yang memerlukan resit tidak boleh diluluskan tanpa satu. Tuntutan boleh difailkan dahulu, kemudian resit dilampirkan — muat naik yang gagal tidak patut membuang segala yang sudah ditaip.',
  'claim.note.paidByPayroll':
    'Diluluskan bukan bermakna dibayar. Yang diluluskan dibayar balik melalui larian gaji yang berikutnya, tanpa KWSP, PERKESO, SIP atau LINDUNG, dan ditanda dibayar apabila tempoh itu dibayar.',

  'claim.new.title': 'Rekod Tuntutan',
  'claim.new.description':
    'Pilih jenis dahulu — kategori berkadar akan meminta kuantiti, bukan jumlah.',
  'claim.new.type': 'Jenis tuntutan',
  'claim.new.incurredOn': 'Tarikh kos ditanggung',
  'claim.new.quantity': 'Kuantiti ({unit})',
  'claim.new.quantity.hint': 'Jumlah dikira: {amount}',
  'claim.new.amount': 'Jumlah (RM)',
  'claim.new.detail': 'Keterangan',
  'claim.new.detail.hint': 'Untuk apa tuntutan ini secara keseluruhan. Setiap baris menerangkan dirinya sendiri.',
  'claim.new.staff.hint': 'Taip nama atau no. staf. Senarai ditapis di pelayan.',
  'claim.new.incurredOn.hint': 'Tarikh tuntutan difailkan. Setiap baris membawa tarikh kosnya sendiri.',
  'claim.new.remarks.hint': 'Butiran praktikal — no. pesanan, nama projek. Pilihan.',

  /*
    Satu tuntutan, beberapa baris, satu hantar.
    Seminggu perjalanan ialah empat tol, dua parkir dan satu hotel — setiap satu tarikh berbeza dan
    kertas berbeza. Memfailkannya sebagai tuntutan berasingan bermakna empat nombor permohonan dan
    empat pusingan rantaian kelulusan untuk satu perjalanan.
  */
  'claim.new.items': 'Baris Tuntutan',
  'claim.new.items.hint': 'Satu baris satu kos. Tambah seberapa banyak yang perlu, sehingga 50.',
  'claim.new.items.receiptHint':
    'Satu baris satu kos, dan kategori ini memerlukan resit pada SETIAP baris sebelum tuntutan boleh diluluskan.',
  'claim.new.items.add': 'Tambah Baris',
  'claim.new.items.row': 'Baris {index}',
  'claim.new.items.remove': 'Buang baris ini',
  'claim.new.items.lastRow': 'Tuntutan perlukan sekurang-kurangnya satu baris',
  'claim.new.items.date': 'Tarikh',
  'claim.new.items.description': 'Keterangan baris',
  'claim.new.items.description.placeholder': 'cth. Tol Kanowit–Sibu',
  'claim.new.items.category': 'Kategori',
  'claim.new.items.category.placeholder': 'Pilihan',
  /*
    Resit dipilih semasa menaip, dimuat naik selepas baris itu wujud.

    Input fail memegang pemegang kepada sesuatu pada cakera pengguna, bukan nilai dalam borang — jadi
    ia tidak boleh dihantar bersama JSON tuntutan. Borang menyimpan fail itu, menghantar tuntutan,
    kemudian memuat naik satu per baris. Perkataan di sini mesti menyatakan urutan itu, sebab
    'Lampirkan' yang tidak memuat naik apa-apa sampai Hantar ditekan adalah kawalan yang menipu.
  */
  'claim.new.items.receipt': 'Resit',
  'claim.new.items.receipt.attach': 'Pilih fail resit',
  'claim.new.items.receipt.replace': 'Tukar fail',
  'claim.new.items.receipt.clear': 'Buang fail yang dipilih',
  'claim.new.items.receipt.none': 'Belum ada fail dipilih',
  'claim.new.items.receipt.pending': 'Akan dimuat naik selepas hantar',
  'claim.new.items.receipt.formats': 'PDF, PNG, JPEG atau WEBP, maksimum 4 MB.',
  'claim.new.items.receipt.tooBig': '{name} melebihi 4 MB. Pilih fail yang lebih kecil.',
  'claim.new.uploaded': '{count} resit dilampirkan.',
  'claim.new.uploadFailed':
    '{count} resit gagal dimuat naik. Tuntutan sudah direkodkan — lampirkan semula dari senarai.',

  'claim.new.total': 'Jumlah Keseluruhan',
  'claim.new.total.overCap':
    'Melebihi had kategori {cap}. Had itu dikenakan pada jumlah tuntutan, bukan setiap baris — pelayan akan menolaknya.',
  'claim.new.submit': 'Hantar',
  'claim.new.cap': 'Had kategori ini: {cap}',
  'claim.new.receiptNext':
    'Selepas dihantar, lampirkan resit pada baris tuntutan itu. Tanpa resit ia tidak boleh diluluskan.',

  'claim.decide.title': 'Putuskan {requestNo}',
  'claim.decide.description':
    'Meluluskan boleh dengan jumlah yang lebih rendah — resit melebihi had kategori diluluskan pada had itu.',
  'claim.decide.claimed': 'Dituntut',
  'claim.decide.approvedAmount': 'Jumlah diluluskan (RM)',
  'claim.decide.approvedAmount.hint':
    'Biarkan sama untuk meluluskan penuh. Lebih rendah bermakna sebahagian tidak dibenarkan, dan catatan patut menyatakan sebabnya.',
  'claim.decide.note': 'Catatan',
  'claim.decide.noteRequired': 'Penolakan memerlukan sebab bertulis.',
  'claim.decide.approve': 'Luluskan',
  'claim.decide.reject': 'Tolak',
  'claim.decide.noReceipt':
    'Kategori ini memerlukan resit dan tiada resit dilampirkan. Kelulusan akan ditolak.',

  /*
    Kiraan dalam tajuk, sama bentuk dengan '6 jenis cuti'.
    `claim.types.title` dibuang: tab di atasnya sudah bernama Jenis Tuntutan.
  */
  'claim.types.count': '{count} jenis tuntutan',
  'claim.types.subtitle':
    'Kadar per unit menjadikan kategori itu berkadar: pemohon memasukkan kuantiti dan pelayan mengira jumlahnya. Biarkan kosong untuk kategori yang mengambil angka dari resit.',
  'claim.types.column.code': 'Kod',
  'claim.types.column.name': 'Nama',
  'claim.types.column.rate': 'Kadar',
  'claim.types.column.cap': 'Had',
  'claim.types.column.receipt': 'Resit',
  'claim.types.column.approval': 'Perlu kelulusan',

  /*
    Nama bagi tanda, bukan perkataan dalam sel. Setiap satu menyebut lajur mana yang dijawab —
    sel yang melaporkan 'tidak' bersendirian tidak memberitahu apa yang dinafikan.
  */
  'claim.types.receipt.yes': 'Resit diperlukan pada setiap baris',
  'claim.types.receipt.no': 'Resit tidak diperlukan',
  'claim.types.approval.yes': 'Perlukan kelulusan',
  'claim.types.approval.auto': 'Direkod lulus semasa dihantar',
  'claim.types.column.used': 'Digunakan',
  'claim.types.flat': 'Rata',
  'claim.types.empty': 'Tiada jenis tuntutan dikonfigurasikan.',
  'claim.types.action.new': 'Tambah Jenis',
  'claim.types.form.title': 'Jenis Tuntutan',
  'claim.types.form.code': 'Kod',
  'claim.types.form.name': 'Nama',
  'claim.types.form.description': 'Keterangan',
  'claim.types.form.rate': 'Kadar per unit (RM)',
  'claim.types.form.rate.hint': 'Kosongkan untuk kategori rata.',
  'claim.types.form.unit': 'Nama unit',
  'claim.types.form.unit.hint': 'km, hari, malam. Wajib apabila ada kadar.',
  'claim.types.form.cap': 'Had per tuntutan (RM)',
  'claim.types.form.cap.hint': 'Kosongkan untuk tiada had.',
  'claim.types.form.description.hint':
    'Dipaparkan kepada staf pada borang tuntutan, dan di bawah nama dalam senarai ini.',
  'claim.types.form.requiresReceipt': 'Perlukan resit',
  'claim.types.form.requiresReceipt.hint':
    'Tuntutan tanpa resit tidak boleh diluluskan. Disemak semasa kelulusan, bukan semasa dihantar — supaya borang boleh disimpan dahulu dan resit dilampirkan kemudian.',
  'claim.types.form.requiresApproval': 'Perlukan kelulusan',
  'claim.types.form.requiresApproval.hint':
    'Jika dimatikan, tuntutan direkodkan sebagai lulus semasa dihantar. Ia tetap BELUM dibayar — pembayaran direkodkan berasingan sama ada cara pun.',
  'claim.types.saved': 'Jenis tuntutan "{code}" disimpan.',

  // -------------------------------------------------------------------------
  // Permohonan › Lebih Masa
  // -------------------------------------------------------------------------
  'overtime.title': 'Permohonan Lebih Masa',
  'overtime.subtitle':
    'Jam datang dari scan yang enjin kehadiran sudah ukur, bukan dari nombor yang ditaip. Soalan yang penyemak jawab ialah sama ada ia dibenarkan, bukan sama ada ia berlaku.',

  'overtime.tab.rates': 'Kadar',

  'overtime.dayType.weekday': 'Hari bekerja biasa',
  'overtime.dayType.restDay': 'Hari rehat',
  'overtime.dayType.holiday': 'Kelepasan am',
  'overtime.dayType.holidayRestDay': 'Kelepasan am pada hari rehat',

  'overtime.status.pending': 'Menunggu',
  'overtime.status.approved': 'Diluluskan',
  'overtime.status.rejected': 'Ditolak',
  'overtime.status.cancelled': 'Ditarik',

  'overtime.column.requestNo': 'No. Permohonan',
  'overtime.column.staff': 'Staf',
  'overtime.column.workDate': 'Tarikh Kerja',
  'overtime.column.dayType': 'Jenis Hari',
  'overtime.column.hours': 'Jam',
  'overtime.column.rate': 'Kadar',
  'overtime.column.amount': 'Jumlah',

  /** The claimed figure beside what the engine measured, so the gap is readable. */
  'overtime.hours.claimed': '{claimed} drpd {measured}',
  /** A figure of hours with its unit, in the detail grids. The unit is a word and is translated. */
  'overtime.hours.value': '{hours} jam',

  'overtime.empty': 'Tiada permohonan lebih masa dalam julat ini.',
  'overtime.error.load': 'Senarai permohonan lebih masa tidak dapat dimuatkan.',

  'overtime.action.new': 'Rekod Lebih Masa',
  'overtime.action.cancel': 'Tarik',
  'overtime.action.view': 'Lihat',

  /** Key kept from when nothing paid overtime; the text now says how the payroll run pays it. */
  'overtime.note.paidByPayroll':
    'Lebih masa yang diluluskan dibayar dalam slip gaji tempoh yang mengandungi tarikh kerjanya, pada amaun yang ditetapkan semasa kelulusan, tanpa KWSP, PERKESO, SIP atau LINDUNG. Hanya staf yang ada gaji pokok mendapat slip. Lebih masa yang diluluskan selepas slip tempoh itu diluluskan tidak dimasukkan secara automatik dan perlu dibayar secara manual dalam tempoh berikutnya.',
  'overtime.note.cap':
    'Lebih masa dihadkan 104 jam sebulan di bawah Peraturan Kerja (Pembatasan Kerja Lebih Masa) 1980. Permohonan yang menunggu dikira terhadap had itu, jika tidak sedozen permohonan berasingan akan melepasinya satu demi satu.',

  // Dialog: rekod baharu
  'overtime.new.title': 'Rekod Lebih Masa',
  'overtime.new.description':
    'Pilih staf dan tarikh dahulu. Jam yang boleh dituntut datang dari ukuran enjin untuk hari itu.',
  'overtime.new.staff.hint':
    'Memilih staf memuatkan jam yang enjin ukur pada tarikh kerja, dan kadar sejam orang itu.',
  'overtime.new.workDate': 'Tarikh kerja',
  'overtime.new.minutes': 'Minit dituntut',
  'overtime.new.minutesHint':
    'Boleh kurang daripada yang diukur apabila hanya sebahagian dibenarkan. Tidak boleh lebih.',
  'overtime.new.task': 'Tugas atau projek',
  'overtime.new.reason': 'Sebab',
  'overtime.new.submit': 'Hantar',

  'overtime.quote.heading': 'Hari itu',
  'overtime.quote.measured': 'Diukur dari scan',
  'overtime.quote.hourlyRate': 'Kadar sejam',
  'overtime.quote.hourlyRateHint': 'Gaji bulanan ÷ 26 ÷ 8, seperti s.60I Akta Kerja 1955.',
  'overtime.quote.multiplier': 'Pengganda',
  'overtime.quote.estimate': 'Anggaran',
  'overtime.quote.estimateHint': 'Anggaran sahaja. Penyemak yang mengesahkan kadar.',
  'overtime.quote.monthUsed': 'Bulan ini',
  'overtime.quote.monthUsedValue': '{used} drpd {cap} jam',
  'overtime.quote.noneMeasured':
    'Tiada lebih masa diukur pada tarikh itu, jadi tiada apa untuk dituntut.',
  'overtime.quote.noSalary':
    'Staf ini tiada gaji bulanan direkodkan. Kadar sejam dikira daripadanya, jadi permohonan tidak boleh dihargakan.',
  'overtime.quote.statutoryFloor':
    'Tiada kadar dikonfigurasikan untuk jenis hari itu, jadi minimum statutori digunakan sementara.',
  'overtime.quote.holiday': 'Kelepasan am: {name}',

  // Dialog: keputusan
  'overtime.decide.title': 'Putuskan {requestNo}',
  'overtime.decide.description':
    'Meluluskan menetapkan jumlah yang perlu dibayar, kerana meluluskan ialah bila kadar dipilih.',
  'overtime.decide.ratePlaceholder': 'Pilih kadar',
  'overtime.decide.note': 'Catatan',
  'overtime.decide.noteRequired': 'Penolakan memerlukan sebab bertulis.',
  'overtime.decide.approve': 'Luluskan',
  'overtime.decide.reject': 'Tolak',
  'overtime.decide.willPay': 'Akan dibayar: {amount}',
  'overtime.decide.mismatch':
    'Kadar yang dipilih bukan untuk jenis hari itu. Ia dibenarkan, tetapi patut disengajakan.',

  // Tab kadar
  'overtime.rates.count': '{count} kadar lebih masa',
  'overtime.rates.subtitle':
    'Satu kadar per jenis hari memberi jawapan lalai. Jenis hari bukan hiasan — kadar dicari dengannya, jadi kadar tanpa jenis hari yang betul akan senyap membayar hari kelepasan pada kadar hari biasa.',
  'overtime.rates.column.code': 'Kod',
  'overtime.rates.column.name': 'Nama',
  'overtime.rates.column.dayType': 'Jenis Hari',
  'overtime.rates.column.multiplier': 'Pengganda',
  'overtime.rates.column.used': 'Digunakan',
  'overtime.rates.default': 'Lalai',
  'overtime.rates.empty': 'Tiada kadar dikonfigurasikan.',
  'overtime.rates.shortfall': '{actual}× di bawah minimum {floor}×',
  'overtime.rates.shortfallNote':
    'Kadar di bawah minimum Akta Kerja dinyatakan dan tidak dihalang. Organisasi yang benar-benar membayar kurang mesti boleh merekodkan apa yang dibayarnya — skrin yang berdiam ialah cara kekurangan itu sampai ke penyata gaji.',
  'overtime.rates.action.new': 'Tambah Kadar',
  'overtime.rates.row.edit': 'Kemas kini kadar',
  'overtime.rates.row.remove': 'Buang kadar',
  'overtime.rates.saved': 'Kadar "{code}" disimpan.',
  'overtime.rates.removed': 'Kadar "{code}" dibuang.',
  'overtime.rates.form.create': 'Tambah kadar lebih masa',
  'overtime.rates.form.edit': 'Kemas kini kadar lebih masa',
  'overtime.rates.form.code': 'Kod',
  'overtime.rates.form.name': 'Nama',
  'overtime.rates.form.description': 'Keterangan',
  'overtime.rates.form.dayType': 'Jenis hari',
  /** One option of the day-type select: the day, and the statutory floor its multiplier is held to. */
  'overtime.rates.form.dayType.option': '{dayType} (min {floor}×)',
  'overtime.rates.form.multiplier': 'Pengganda',
  'overtime.rates.form.isDefault': 'Kadar lalai untuk jenis hari ini',
  'overtime.rates.form.isDefault.hint':
    'Dipilih dahulu apabila penyemak meluluskan permohonan pada jenis hari ini. Satu sahaja per jenis hari — menandanya di sini menanggalkan tanda pada kadar yang lain.',
  'overtime.rates.form.inactiveDefault': 'Kadar tidak aktif tidak boleh menjadi kadar lalai.',
  'overtime.rates.form.floorHint': 'Minimum statutori untuk jenis hari ini ialah {floor}×.',

  // -------------------------------------------------------------------------
  // Tetapan › Peranan
  // -------------------------------------------------------------------------
  'roles.section.subtitle':
    'Setiap akaun memegang satu peranan. Peranan itulah yang menentukan apa boleh dilihat dan apa boleh diubah.',
  'roles.action.new': 'Peranan Baharu',

  'roles.search': 'Cari nama atau keterangan peranan…',
  'roles.empty': 'Tiada peranan sepadan dengan penapis ini.',
  'roles.error.load': 'Gagal memuatkan peranan',
  'roles.notice.removed': 'Peranan "{name}" dibuang.',

  'roles.column.name': 'Nama peranan',
  'roles.column.description': 'Keterangan',
  'roles.column.accounts': 'Pengguna',
  'roles.column.permissions': 'Kebenaran',

  'roles.row.view': 'Lihat matrix kebenaran',
  'roles.row.edit': 'Ubah peranan',
  'roles.row.remove': 'Buang peranan',
  'roles.row.locked': '{count} akaun masih menggunakannya',
  'roles.row.expand': 'ringkasan kebenaran',
  'roles.coverage.aria': '{granted} daripada {total} kebenaran diberikan',

  'roles.detail.systemRole': 'Peranan sistem',
  'roles.detail.updated': 'Dikemas kini',
  'roles.detail.id': 'ID peranan',
  'roles.viewOnly.heading': 'Boleh lihat tetapi tidak boleh ubah ({count})',

  'roles.remove.title': 'Buang peranan "{name}"?',
  'roles.remove.safe': 'Tiada akaun menggunakan peranan ini, jadi ia selamat dibuang.',

  // -------------------------------------------------------------------------
  // Tetapan › Peranan › Editor matrix
  // -------------------------------------------------------------------------
  'roles.editor.error.notFound': 'Peranan tidak dijumpai.',
  'roles.editor.error.load': 'Gagal memuatkan matrix',
  'roles.editor.error.save': 'Gagal menyimpan peranan',
  'roles.editor.back.aria': 'Kembali ke senarai peranan',

  'roles.editor.clearAll': 'Kosongkan Semua',
  'roles.editor.selectAll': 'Pilih Semua',

  'roles.editor.details': 'Butiran peranan',
  'roles.editor.affected': '{count} akaun terjejas',
  'roles.editor.name': 'Nama peranan *',
  'roles.editor.name.placeholder': 'cth. Kerani Wad, Penyelia HR',
  'roles.editor.name.locked':
    'Nama peranan sistem tidak boleh ditukar — proses lain merujuknya.',
  'roles.editor.description': 'Keterangan (pilihan)',
  'roles.editor.description.placeholder': 'Ringkasan pendek peranan ini',
  'roles.editor.status': 'Status',
  'roles.editor.status.warning': 'Akaun yang memegang peranan ini tidak akan boleh log masuk.',

  'roles.editor.matrix.title': 'Matrix Kebenaran',
  'roles.editor.matrix.subtitle':
    'Tanda kebenaran bagi setiap skrin. — bermaksud tindakan itu tidak berkenaan. Lajur selepas pembahagi adalah tindakan khusus skrin.',
  'roles.editor.matrix.granted': '{granted} / {total} diberikan',
  'roles.editor.matrix.caption':
    'Matrix kebenaran: satu baris setiap skrin, satu lajur setiap tindakan',
  'roles.editor.matrix.column.screen': 'Skrin',
  'roles.editor.matrix.column.others': 'Lain-lain',
  'roles.editor.matrix.column.fullRow': 'Baris penuh',

  'roles.editor.section.clear': 'Kosongkan seksyen',
  'roles.editor.section.select': 'Pilih seksyen',
  'roles.editor.screen.planned': 'Belum dibina',
  /** Ticked by action and by screen, so the checkbox has to name both. */
  'roles.editor.checkbox.aria': '{action} — {screen}',
  'roles.editor.notApplicable': 'Tidak berkenaan',
  'roles.editor.row.clear': 'Kosongkan',
  'roles.editor.row.all': 'Semua',

  'roles.editor.fullAccess':
    'Peranan ini akan mempunyai akses penuh, sama seperti Super Admin. Setiap akaun yang memegangnya boleh mengubah kehadiran dan gaji ribuan orang.',
  'roles.editor.hint':
    'Kebenaran dikuatkuasakan pada pelayan bagi setiap permintaan, bukan hanya dengan menyembunyikan menu.',

  // -------------------------------------------------------------------------
  // Tetapan › Konfigurasi Umum
  // -------------------------------------------------------------------------
  'settings.title': 'Tetapan Umum',
  'settings.subtitle':
    'Tetapan yang boleh diubah semasa sistem berjalan. Nilai yang ditetapkan semasa pemasangan dipaparkan sebagai baca-sahaja.',
  'settings.tabs.aria': 'Kumpulan tetapan',
  'settings.tab.general': 'Umum',
  'settings.translation.title': 'Alih Bahasa',
  'settings.tab.backup': 'Backup & Restore',
  'settings.tab.maintenance': 'Maintenance & Cache',

  'settings.error.load': 'Gagal memuatkan tetapan',
  'settings.notice.saved': 'Tetapan disimpan.',
  'settings.save': 'Simpan',

  'settings.general.title': 'Umum',
  'settings.general.subtitle':
    'Nama, format dan identiti visual yang muncul pada skrin, laporan dan export payroll.',

  'settings.org.group': 'Organisasi',
  'settings.org.name': 'Nama organisasi',
  'settings.org.name.hint': 'Muncul pada setiap laporan dan pada tajuk export payroll.',
  'settings.org.name.placeholder': 'Hospital Sibu',
  'settings.dedup.label': 'Tetingkap scan berulang',
  'settings.dedup.hint':
    'Scan kedua dalam tempoh ini tidak dikira dua kali. Orang kerap scan semula bila terminal berbunyi lambat.',
  'settings.dedup.unit': 'detik',

  'settings.datetime.group': 'Tarikh & Masa',
  'settings.datetime.subtitle': 'Bagaimana tarikh dan jam ditulis di seluruh aplikasi.',
  /** Live summary in the group head: the format string, then which clock. */
  'settings.datetime.summary': '{format} · {clock}',
  'settings.datetime.clock24': '24 jam',
  'settings.datetime.clock12': '12 jam',
  'settings.datetime.note':
    'Zon waktu pengiraan datang dari fail persekitaran dan dipapar di bawah. Yang di sini hanya menentukan cara nilai ditulis, bukan hari mana satu scan dikira jatuh pada.',

  'settings.dateFormat.label': 'Format tarikh',
  /** The pattern is not translated; the worked example beside it shows what it produces. */
  'settings.dateFormat.option': '{pattern} ({sample})',
  'settings.timeFormat.label': 'Format masa',
  'settings.timeFormat.hint': 'Jadual tugas biasanya ditulis dalam 24 jam, jadi itu yang lalai.',
  'settings.timeFormat.option': '{clock} ({sample})',
  'settings.timeFormat.note':
    'Berkuat kuasa serta-merta selepas disimpan. Tarikh kalendar seperti tarikh cuti tidak terjejas — ia tiada masa di dalamnya.',
  'settings.weekStart.label': 'Minggu bermula',

  'settings.branding.group': 'Logo & Favicon',
  'settings.branding.subtitle': 'Dimuat naik ke pemasangan ini, bukan dirujuk dari CDN luar.',
  'settings.branding.logo': 'Logo organisasi',
  'settings.branding.logo.hint':
    'Muncul pada skrin log masuk dan pada laporan. PNG atau JPEG, tinggi lebih kurang 64px.',
  'settings.branding.favicon': 'Favicon',
  'settings.branding.favicon.hint': 'Ikon tab penyemak imbas. PNG atau ICO, 32×32 atau 48×48.',
  'settings.branding.formats':
    'PNG, JPEG, WEBP atau ICO, sehingga {limit}. Jenis fail ditentukan daripada bait pertamanya, bukan daripada namanya. {refusal} — ia dokumen XML yang boleh membawa skrip, dan ia akan dihidangkan dari origin yang sama dengan aplikasi ini.',
  'settings.branding.formats.refusal': 'SVG tidak diterima',
  'settings.branding.offline':
    'Muat naik disimpan pada pelayan ini. Pemasangan LAN mungkin tiada akses internet, dan logo yang tidak dimuat menjadikan laporan kelihatan rosak.',

  'settings.upload.busy': 'Memuat naik',
  'settings.upload.empty': 'Belum dimuat naik',
  'settings.upload.replace': 'Ganti',
  'settings.upload.choose': 'Pilih fail',
  'settings.upload.currentAlt': '{label} semasa',
  'settings.upload.tooLarge': 'Fail {size} melebihi had {limit}.',
  'settings.upload.error': 'Muat naik gagal',

  'settings.env.group': 'Ditetapkan Semasa Pemasangan',
  'settings.env.subtitle': 'Datang dari fail persekitaran dan memerlukan restart untuk ditukar.',
  'settings.env.connectorMode': 'Mod sambungan',
  'settings.env.connectorMode.direct': 'direct (LAN)',
  'settings.env.connectorMode.agent': 'agent (cloud)',
  'settings.env.timezone': 'Zon waktu organisasi',
  'settings.env.driftWarn': 'Ambang amaran jam',
  'settings.env.syncInterval': 'Selang sync terminal',
  'settings.env.seconds': '{count}s',
  'settings.env.require2fa': '2FA admin',
  'settings.env.require2fa.on': 'diwajibkan',
  'settings.env.require2fa.off': 'tidak diwajibkan',
  'settings.env.ingestPath': 'Laluan ingest',
  'settings.env.no2fa':
    '2FA admin dimatikan. Satu akaun admin boleh mengubah rekod kehadiran ribuan orang — hidupkan {flag} sebelum sistem digunakan secara sebenar.',

  // Halaman Umum, reka bentuk Januari 2027.
  'settings.discard': 'Batal perubahan',
  'settings.state.saved': 'Semua perubahan disimpan',
  'settings.state.invalid': 'Isi tempoh scan berulang dahulu',
  'settings.state.check': 'Betulkan medan bertanda merah dahulu',
  'settings.unit.seconds': 'saat',
  'settings.state.incomplete': 'Isi semua medan bertanda *',
  'settings.datetime.example': 'Laporan akan memaparkan {sample}',
  'settings.upload.hint': 'Klik kotak untuk memilih gambar. Ia disimpan serta-merta.',
  'settings.upload.pick': 'Pilih gambar: {label}',
  'settings.upload.delete': 'Padam: {label}',
  'settings.upload.deleted': 'Dipadam',
  'settings.upload.undo': 'Kembalikan',
  'settings.upload.done': 'Disimpan',
  'settings.server.group': 'Pelayan',
  'settings.server.clock.hint': 'Jam terminal boleh tersasar sebanyak ini sebelum amaran muncul.',
  'settings.server.twoFactor.on': 'Wajib',
  'settings.server.twoFactor.off': 'Pilihan',
  'settings.brands.group': 'Jenama terminal',
  'settings.brands.hint': 'Cara setiap jenama menghantar imbasan ke pelayan ini. Terminal di lokasi yang ada connector sendiri dihantar melalui connector itu.',
  'settings.brands.name': 'Jenama',
  'settings.brands.status': 'Status',
  'settings.brands.path': 'Alamat penerima',
  'settings.brands.scans': 'Imbasan',
  'settings.brands.clock': 'Semakan jam',
  'settings.brands.supported': 'Disokong',
  'settings.brands.unsupported': 'Belum disokong',
  'settings.brands.reconciled': 'Dihantar serta-merta, disemak semula setiap {seconds} saat',
  'settings.brands.pushed': 'Dihantar oleh terminal, melapor setiap {seconds} saat',
  'settings.brands.clock.yes': 'Ada',
  'settings.brands.clock.no': 'Tidak boleh dibaca',
  'settings.brands.none': 'Tiada',

  'settings.general.hint': 'Logo dan favicon disimpan sebaik dimuat naik, bukan dengan butang ini.',

  // -------------------------------------------------------------------------
  // Tetapan › Backup & Restore
  //
  // Two of these are held by `routes/backup.ts` and arrive as keys rather than words —
  // the route builds the restore command from the live connection details, so the warning
  // beside it belongs there, but the words still have to resolve per reader.
  // -------------------------------------------------------------------------
  'backup.subtitle': 'Di mana dump disimpan, bila ia diambil, dan berapa lama ia disimpan.',
  'backup.run.action': 'Backup Sekarang',
  'backup.run.busy': 'Sedang backup…',

  'backup.error.load': 'Gagal membaca senarai backup',
  'backup.error.savePolicy': 'Gagal menyimpan jadual',
  'backup.error.run': 'Backup gagal',
  'backup.notice.removed': '{name} dibuang.',

  /**
   * Three complete sentences joined with a space, not one sentence with holes.
   *
   * The pruning clause only appears when files were actually pruned. Written as a slot in
   * a single label it would leave a stray gap on every run that pruned nothing.
   */
  'backup.run.result': '{name} ({size}) siap dalam {seconds}s.',
  'backup.run.pruned': '{count} fail lama dibuang mengikut had simpanan.',
  'backup.run.note':
    'Salin fail ini ke luar mesin ini. Backup yang duduk pada cakera yang sama tidak menolong bila cakera itu yang gagal.',

  'backup.tool.missing':
    '{tool} tidak dijumpai pada pelayan ini. Pasang MySQL client tools, atau jadualkan backup di luar aplikasi — sampai itu, tiada backup boleh diambil dari skrin ini, termasuk yang berjadual.',
  'backup.empty.warning':
    'Belum ada backup. Pangkalan data ini satu-satunya tempat sejarah kehadiran wujud, dan ia yang mengira gaji.',
  'backup.stale.warning':
    'Backup terbaharu berumur {days} hari. Kalau pangkalan data hilang hari ini, itulah jumlah kerja yang hilang bersamanya.',

  'backup.auto.group': 'Backup Automatik',
  'backup.auto.subtitle': 'Satu dump sehari, disemak setiap jam.',
  'backup.auto.summary.on': 'Setiap hari {time}',
  'backup.auto.summary.off': 'Dimatikan',
  'backup.auto.note':
    'Disemak setiap jam dan dibandingkan dengan larian terakhir, bukan pemasa ke waktu tertentu — jadi ia bertahan melalui restart pelayan. Kalau pelayan mati sepanjang jam yang dipilih, dump hari itu dilangkau, bukan dikejar.',

  'backup.schedule.label': 'Jadual',
  'backup.schedule.hint':
    'Dimatikan secara lalai. Pemasangan yang belum membuat keputusan backup tidak dipenuhi dump dengan sendiri.',
  'backup.schedule.switch': 'Ambil satu dump setiap hari',
  'backup.hour.label': 'Waktu',
  'backup.hour.hint': 'Pilih waktu tiada orang scan. Waktu tempatan pelayan.',
  'backup.hour.aria': 'Waktu backup',
  'backup.keep.label': 'Simpan berapa fail',
  'backup.keep.hint':
    'Fail paling lama dibuang selepas dump baharu berjaya, bukan sebelum — dump yang gagal tidak boleh mengurangkan bilangan salinan yang ada.',
  'backup.keep.aria': 'Bilangan fail disimpan',
  'backup.keep.unit': 'fail',
  'backup.keep.minimum': 'Minimum 2',
  'backup.policy.save': 'Simpan jadual',
  'backup.policy.saved': 'Jadual backup disimpan.',
  'backup.policy.hint':
    'Menyimpan jadual sahaja. Had simpanan yang lebih rendah membuang fail lama pada larian seterusnya, bukan sekarang.',
  'backup.run.unavailable': 'mysqldump tidak dijumpai pada pelayan ini',

  'backup.destination.group': 'Destinasi Simpanan',
  'backup.destination.summary': 'cakera setempat',
  'backup.destination.directory': 'Direktori',
  'backup.destination.fileCount': 'Jumlah fail',
  'backup.destination.spaceUsed': 'Ruang digunakan',
  'backup.destination.last': 'Backup terakhir',
  'backup.destination.never': 'Belum pernah',
  'backup.destination.warning':
    'Dump disimpan pada {sameDisk} dengan pangkalan data. Tolakan automatik ke FTP, SFTP atau storan awan belum dibina: fail ini mengandungi setiap rekod kehadiran dan setiap hash kata laluan, jadi menghantarnya ke host luar tanpa pengawasan memerlukan kredensial host itu disimpan di sini dan menambah satu lagi cara kerja pukul 2 pagi boleh gagal. Sampai itu dibina dengan betul, muat turun fail ke luar mesin ini secara berkala.',
  'backup.destination.warning.sameDisk': 'cakera yang sama',

  'backup.files.count': '{count} fail backup',
  'backup.files.subtitle':
    'Terbaharu di atas. Muat turun ke luar mesin ini — backup pada cakera yang gagal tidak menolong.',
  'backup.files.empty': 'Belum ada fail backup.',
  'backup.column.file': 'Fail',
  'backup.column.size': 'Saiz',
  'backup.row.newest': 'Terbaharu',
  'backup.row.download': 'Muat turun {name}',
  'backup.row.remove': 'Buang {name}',
  'backup.row.onlyCopy': 'Ini satu-satunya backup — jalankan yang baharu dahulu',

  'backup.restore.title': 'Restore',
  'backup.restore.subtitle': 'Tidak dijalankan dari skrin ini dengan sengaja.',
  'backup.restore.warning':
    'Restore menulis ganti data semasa. Hentikan pelayan dahulu, jika tidak scan yang masuk semasa restore akan hilang tanpa jejak.',
  'backup.restore.lead': 'Jalankan arahan ini pada pelayan selepas menghentikan aplikasi:',

  'backup.remove.title': 'Buang fail backup?',
  'backup.remove.body':
    '{name} akan dibuang dari cakera. Kalau anda belum ada salinan di luar mesin ini, ia hilang terus.',

  // -------------------------------------------------------------------------
  // Tetapan › Maintenance & Cache
  // -------------------------------------------------------------------------
  'maintenance.subtitle': 'Mod penyelenggaraan, log, cache dan keadaan sistem.',
  'maintenance.state.under': 'Dalam penyelenggaraan',
  'maintenance.state.operating': 'Beroperasi',

  'maintenance.mode.group': 'Mod Penyelenggaraan',
  'maintenance.mode.subtitle': 'Menolak skrin operator sementara kerja dijalankan.',
  'maintenance.mode.on': 'Aktif',
  'maintenance.mode.off': 'Tidak aktif',
  'maintenance.mode.ingestNote':
    'Push terminal {never} ditolak, walaupun mod ini aktif. Scan yang tidak dapat dihantar tidak dicuba semula oleh peranti — ia keluar dari log dalamannya dan hilang. Perekodan kehadiran terus berjalan sepanjang penyelenggaraan.',
  'maintenance.mode.ingestNote.never': 'tidak pernah',
  'maintenance.mode.enable': 'Hidupkan mod',
  'maintenance.mode.enable.hint':
    'Berkuat kuasa serta-merta selepas disimpan. Semakan itu sendiri di-cache 15 saat, jadi perubahan yang dibuat terus dalam pangkalan data mengambil masa itu.',
  'maintenance.mode.enable.switch': 'Tolak permintaan operator',
  'maintenance.mode.message': 'Mesej',
  'maintenance.mode.message.hint':
    'Dipaparkan kepada sesiapa yang cuba menggunakan sistem semasa mod ini aktif.',
  'maintenance.mode.message.placeholder':
    'Sistem sedang diselenggara. Perekodan kehadiran di terminal tidak terjejas.',
  'maintenance.mode.allowIps': 'Alamat dibenarkan',
  'maintenance.mode.allowIps.hint':
    'Dipisahkan dengan koma. Alamat tepat, CIDR, atau hujung bertanda bintang seperti 192.168.1.*',
  'maintenance.mode.allowIps.loopback':
    'Loopback dipadan dalam kedua-dua bentuk, jadi {ipv4} merangkumi {ipv6} juga.',
  'maintenance.mode.lockoutWarning':
    'Alamat anda sendiri mesti ada dalam senarai ini sebelum mod boleh dihidupkan — kalau tidak anda mengunci diri sendiri keluar, dan jalan balik hanya melalui pangkalan data. Pelayan menolak simpanan yang akan menyebabkannya.',

  'maintenance.log.group': 'Debug & Log',
  'maintenance.log.subtitle': 'Apa yang ditulis ke Log Aktiviti, dan berapa lama ia disimpan.',
  'maintenance.log.summary': '{level} · {days} hari',
  'maintenance.log.level': 'Aras minimum',
  'maintenance.log.level.hint':
    'Entri di bawah aras ini tidak ditulis sama sekali, jadi aras yang sunyi memang lebih murah.',
  'maintenance.log.level.aria': 'Aras log minimum',
  'maintenance.log.level.debug': 'DEBUG — semuanya',
  'maintenance.log.level.info': 'INFO — lalai',
  'maintenance.log.level.warn': 'WARN — hanya yang perlu perhatian',
  'maintenance.log.floorNote':
    'Tiada pilihan yang boleh membuang {warn} atau {error}. Itu entri yang menjawab “siapa membuang sebulan scan”, dan kawalan yang boleh melupuskannya bukan kawalan verbositi.',
  'maintenance.log.retention': 'Simpanan log aktiviti',
  'maintenance.log.retention.hint':
    'Entri lebih lama daripada ini dibuang semasa pas pembersihan harian.',
  'maintenance.log.retention.unit': 'hari',
  'maintenance.log.retention.minimum': 'Minimum 7',
  'maintenance.log.auditNote':
    '{emphasis} Dua jadual dengan sengaja: Log Aktiviti ialah ulasan berjalan yang membesar tanpa had, Log Audit ialah rekod apa yang berubah dan ia disimpan.',
  'maintenance.log.auditNote.emphasis': 'Log Audit tidak dipotong.',

  'maintenance.save': 'Simpan tetapan',
  'maintenance.save.hint':
    'Menyimpan dengan mod dihidupkan akan menolak setiap skrin operator serta-merta.',

  'maintenance.cache.title': 'Pengurusan Cache',
  'maintenance.cache.subtitle': 'Tindakan diagnostik, bukan pembaikan.',
  'maintenance.cache.leftAlone':
    'Tiga cache lain dibiarkan sengaja: kiraan had kadar API (mengosongkannya membenarkan pemanggil menetapkan semula hadnya sendiri), simpanan nonce Digest (membuka semula tingkap main-semula pada laluan ingest), dan peta kerja import pukal (import yang sedang berjalan akan hilang kedudukannya).',
  'maintenance.cache.config': 'Cache konfigurasi',
  'maintenance.cache.config.detail':
    'Konfigurasi API, dasar keselamatan, mod penyelenggaraan dan aras log. Semuanya luput sendiri dalam 1–30 saat, jadi ini hanya memendekkan tempoh itu.',
  'maintenance.cache.devices': 'Klien terminal',
  'maintenance.cache.devices.detail':
    'Memaksa setiap terminal berjabat tangan semula. Ini yang benar-benar menolong selepas terminal di-reboot atau kredensialnya ditukar.',
  'maintenance.cache.all': 'Kosongkan semua',
  'maintenance.cache.all.detail': 'Kedua-dua di atas dalam satu tindakan.',
  'maintenance.cache.action': 'Kosongkan',
  'maintenance.cache.error': 'Gagal mengosongkan cache',
  'maintenance.cache.result': 'Dikosongkan: {items}.',

  /** What `POST /api/maintenance/cache` reports it released, named by the server as keys. */
  'maintenance.cache.item.apiConfig': 'konfigurasi API',
  'maintenance.cache.item.securityPolicy': 'dasar keselamatan',
  'maintenance.cache.item.maintenanceMode': 'mod penyelenggaraan',
  'maintenance.cache.item.logLevel': 'aras log',
  'maintenance.cache.item.deviceClients': 'klien terminal',
  'maintenance.cache.note.config':
    'Cache konfigurasi luput sendiri dalam 1–30 saat, jadi ini hanya memendekkan tempoh itu.',
  'maintenance.cache.note.devices':
    'Klien terminal akan berjabat tangan semula pada permintaan seterusnya.',

  'maintenance.recompute.title': 'Kira Semula Kehadiran',
  'maintenance.recompute.subtitle': 'Membina semula rekod kehadiran daripada log scan mentah.',
  'maintenance.recompute.note':
    'Inilah sebabnya log scan disimpan tanpa boleh diubah: selepas jam terminal dibetulkan, peraturan shift berubah, atau pemetaan ID diperbetulkan, rekod boleh dijana semula tanpa data asal hilang. Menjalankannya dua kali memberi keputusan yang sama.',
  'maintenance.recompute.action': 'Kira semula',
  'maintenance.recompute.result':
    '{records} rekod dibina semula untuk {staff} staf, {exceptions} pengecualian dikemukakan.',
  'maintenance.recompute.error': 'Kira semula gagal',
  'maintenance.recompute.futureNote':
    'Tarikh masa depan diabaikan — hari yang belum berlaku tidak boleh menjadi ketidakhadiran.',

  'maintenance.retention.title': 'Simpanan Data & Pembersihan Automatik',
  'maintenance.retention.subtitle': 'Berapa lama log scan disimpan, dan bila yang lapuk dibuang.',
  'maintenance.retention.purge': 'Bersihkan sekarang',
  'maintenance.retention.purge.busy': 'Sedang membersihkan…',
  'maintenance.retention.error.load': 'Gagal membaca polisi simpanan',
  'maintenance.retention.error.purge': 'Pembersihan gagal',
  'maintenance.retention.error.trim': 'Gagal memotong log',

  'maintenance.retention.policy.group': 'Polisi Simpanan',
  'maintenance.retention.policy.summary': '{months} bulan · {schedule}',
  'maintenance.retention.policy.summary.auto': 'auto {time}',
  'maintenance.retention.policy.summary.manual': 'manual',
  'maintenance.retention.raw': 'Simpan log scan mentah',
  'maintenance.retention.raw.hint': 'Log ini adalah bukti bagi gaji yang sudah dibayar.',
  'maintenance.retention.months': 'bulan',
  'maintenance.retention.raw.floor':
    'Minimum {months} bulan — bulan yang dibuang tidak boleh dikira semula',
  'maintenance.retention.pictures.minimum': 'Minimum 1',
  'maintenance.retention.pictures': 'Kosongkan rujukan gambar selepas',
  'maintenance.retention.pictures.hint':
    'Gambar tinggal pada terminal, bukan pada pelayan ini. Terminal menulis gantinya sendiri, jadi ini hanya membuang pautan yang sudah pasti gagal.',
  'maintenance.retention.auto': 'Pembersihan automatik',
  'maintenance.retention.auto.hint':
    'Dimatikan secara lalai. Selagi ia mati, tiada apa dibuang walaupun tempoh simpanan sudah lepas.',
  'maintenance.retention.auto.switch': 'Jalankan pembersihan setiap hari',
  'maintenance.retention.hour': 'Jam ia berjalan',
  'maintenance.retention.hour.hint':
    'Pembersihan berjalan dalam batch dan berhenti selepas seminit, jadi ia tidak menahan pangkalan data — baki disambung pas berikutnya. Log aktiviti dipotong dalam pas yang sama.',
  'maintenance.retention.hour.aria': 'Jam pembersihan',
  'maintenance.retention.policy.save': 'Simpan polisi',

  'maintenance.retention.preview.group': 'Apa Yang Akan Dibuang Sekarang',
  'maintenance.retention.preview.subtitle':
    'Dikira terhadap data sebenar, sebelum apa-apa dibuang.',
  'maintenance.retention.preview.total': 'Jumlah log scan disimpan',
  'maintenance.retention.preview.oldest': 'Rekod tertua',
  'maintenance.retention.preview.cutoff': 'Tarikh potong',
  'maintenance.retention.preview.lastPurge': 'Pembersihan terakhir',
  'maintenance.retention.preview.never': 'Belum pernah',
  'maintenance.retention.due':
    '{scans} akan dibuang secara kekal, dan {pictures} rujukan gambar dikosongkan.{punches}',
  'maintenance.retention.due.scans': '{count} log scan',
  'maintenance.retention.due.punches':
    '{count} punch akan kehilangan pautan buktinya — rekod kehadiran itu sendiri kekal, tetapi bulan tersebut tidak lagi boleh dikira semula.',
  'maintenance.retention.nothingDue':
    'Tiada data melebihi tempoh simpanan. Tiada apa yang akan dibuang.',
  'maintenance.retention.auditNote':
    'Setiap pembersihan direkodkan dalam Log Aktiviti dan Log Audit dengan tarikh potong dan jumlahnya, supaya jurang dalam log scan boleh dijelaskan kemudian.',

  'maintenance.retention.trim': 'Potong log aktiviti sekarang',
  'maintenance.retention.trim.hint':
    'Menggunakan tempoh simpanan yang ditetapkan di atas. Log Audit tidak disentuh.',
  'maintenance.retention.trim.result':
    '{count} entri log aktiviti sebelum {cutoff} dibuang.',
  'maintenance.retention.trim.note':
    'Log Audit tidak disentuh — ia rekod kekal bagi apa yang berubah.',
  'maintenance.retention.purge.result':
    '{scans} log scan dibuang, {pictures} rujukan gambar dikosongkan, {links} pautan pengecualian dilepaskan dalam {seconds}s.',
  /** A whole sentence of its own, appended only when a pass ran out of time. */
  'maintenance.retention.purge.incomplete':
    'Had masa satu pas dicapai. Jalankan lagi untuk meneruskan bakinya.',

  'maintenance.retention.confirm.title': 'Buang data lapuk secara kekal?',
  'maintenance.retention.confirm.body':
    '{count} log scan sebelum {cutoff} akan dibuang. Ini tidak boleh dibatalkan dan tiada backup automatik diambil dahulu.',
  'maintenance.retention.confirm.note':
    'Jalankan backup dahulu jika anda belum pasti. Selepas ini, pertikaian gaji bagi bulan tersebut tidak lagi boleh dijawab daripada log terminal.',
  'maintenance.retention.confirm.submit': 'Ya, buang',

  'maintenance.recentLogs.title': 'Log Sistem Terkini',
  'maintenance.recentLogs.subtitle': '25 entri terakhir. Penapis penuh ada di Tetapan › Log.',
  'maintenance.recentLogs.empty': 'Tiada entri.',

  'maintenance.health.title': 'Kesihatan Sistem',
  'maintenance.health.subtitle': 'Diukur, bukan dibaca dari konfigurasi.',
  'maintenance.health.error': 'Gagal membaca kesihatan sistem',
  'maintenance.health.database': 'Pangkalan data',
  'maintenance.health.database.ok': 'Bersambung · {latency}ms',
  'maintenance.health.database.fail': 'Gagal',
  'maintenance.health.storage': 'Storan fail',
  'maintenance.health.storage.ok': 'Boleh ditulis',
  'maintenance.health.storage.fail': 'Tidak boleh ditulis',
  'maintenance.health.mode': 'Mod penyelenggaraan',
  'maintenance.health.backup': 'Backup',
  'maintenance.health.backup.value': '{count} fail · {days} hari lalu',
  'maintenance.health.backup.scheduled': 'Berjadual',
  'maintenance.health.backup.unscheduled': 'Tiada jadual',
  'maintenance.health.email': 'Emel (SMTP)',
  'maintenance.health.email.value': '{count} profil aktif',
  'maintenance.health.logs': 'Log aktiviti',
  'maintenance.health.logs.value': '{count} entri',
  'maintenance.health.logs.detail': 'Audit {audit} · simpanan {days} hari',
  'maintenance.health.memory': 'Memori',
  'maintenance.health.memory.value': '{used} / {total}',
  'maintenance.health.memory.detail': 'RSS {rss} · Node {version}',
  'maintenance.health.uptime': 'Masa hidup proses',
  'maintenance.health.orphans': 'Fail branding tidak dirujuk',
  'maintenance.health.orphans.detail': 'Tinggal dari muat naik terdahulu',

  /** Uptime, written in the largest two units that apply. */
  'maintenance.uptime.days': '{days}h {hours}j',
  'maintenance.uptime.hours': '{hours}j {minutes}m',
  'maintenance.uptime.minutes': '{minutes}m',

  // -------------------------------------------------------------------------
  // Tetapan › Pengurusan Pengguna
  //
  // These three are held by `routes/settings.ts` and returned as keys. A newly issued
  // credential is shown once, so the sentence saying so has to arrive with it.
  // -------------------------------------------------------------------------
  'users.create.needs2fa': 'Akaun admin perlu menyiapkan 2FA sebelum boleh log masuk.',
  'users.apps.secret.issued':
    'Rekod secret ini sekarang — ia disimpan sebagai hash dan tidak boleh dipaparkan lagi.',
  'users.apps.secret.rotated': 'Secret lama sudah tidak sah. Rekod yang baharu ini sekarang.',

  // -------------------------------------------------------------------------
  // Tetapan › Konfigurasi Umum › Alih Bahasa
  //
  // The screen that manages this registry is in it, like every other screen. Its own tab
  // label is `settings.translation.title`, which sits with the other tab labels.
  //
  // Group *names* — `LABEL_GROUPS` above — are deliberately not registered. They are the
  // headings of the editor that translates labels, so a translated heading would have to be
  // read from the very table being edited.
  // -------------------------------------------------------------------------
  'translation.subtitle': 'Bahasa yang antara muka boleh dipaparkan dalamnya.',
  'translation.action.add': 'Tambah Bahasa',
  'translation.empty': 'Tiada bahasa.',

  'translation.error.load': 'Gagal memuatkan senarai bahasa',
  'translation.error.status': 'Gagal menukar status',
  'translation.error.default': 'Gagal menukar bahasa lalai',

  'translation.notice.enabled': '{name} dihidupkan.',
  'translation.notice.disabled': '{name} dimatikan. Antara muka kembali ke bahasa sumber.',
  'translation.notice.default':
    '{name} kini bahasa lalai — inilah bahasa yang setiap pengguna buka.',
  'translation.notice.added': '{name} ditambah. Ia tidak aktif sampai anda menghidupkannya.',
  /** Two whole sentences: the count clause sits inside, so a slot would leave a gap. */
  'translation.notice.removed': '{name} dibuang.',
  'translation.notice.removed.withTranslations': '{name} dibuang bersama {count} terjemahan.',

  'translation.count': '{count} bahasa',
  'translation.numbers.group': 'Diagnostik',
  'translation.numbers.label': 'Tunjuk nombor label',
  'translation.numbers.hint':
    'Mencap nombor pada setiap label di seluruh antara muka, supaya satu label boleh dicari tanpa memburu skrin. Mati sendiri apabila tab pelayar ditutup.',
  'translation.numbers.state.on': 'Dipaparkan',
  'translation.numbers.state.off': 'Disembunyikan',
  'translation.numbers.legend':
    'Nombor label sedang dipaparkan di seluruh antara muka. Yang {source} ambar bermakna masih perkataan sumber, yang {translated} hijau bermakna sudah diterjemah, dan {unregistered} bermakna label itu belum didaftarkan. Mod ini mati sendiri apabila tab pelayar ditutup.',

  'translation.column.language': 'Bahasa',
  'translation.column.code': 'Kod',
  'translation.column.translated': 'Label diterjemah',
  'translation.column.default': 'Lalai',

  'translation.row.isSource': 'Bahasa sumber — perkataannya datang dari kod aplikasi',
  'translation.row.all': 'Semua ({count})',
  'translation.row.progress': '{translated} / {total}',
  'translation.row.incomplete': 'belum lengkap',
  'translation.row.default': 'Lalai',

  'translation.row.viewSource': 'Lihat label — bahasa sumber tidak boleh disunting',
  'translation.row.edit': 'Sunting terjemahan {name}',
  'translation.row.alreadyDefault': '{name} sudah menjadi bahasa lalai',
  'translation.row.needsActive':
    'Hidupkan bahasa ini dahulu — bahasa lalai adalah yang dibuka oleh setiap pengguna',
  'translation.row.makeDefault': 'Jadikan {name} bahasa lalai',
  'translation.row.sourceNameLocked': 'Nama bahasa sumber tidak boleh ditukar',
  'translation.row.rename': 'Tukar nama bahasa',
  'translation.row.sourceAlwaysActive': 'Bahasa sumber sentiasa aktif',
  'translation.row.defaultLocked': 'Ini bahasa lalai — jadikan bahasa lain lalai dahulu',
  'translation.row.disable': 'Matikan bahasa',
  'translation.row.enable': 'Hidupkan bahasa',
  'translation.row.sourceUndeletable':
    'Bahasa sumber tidak boleh dibuang — label ditulis dalam bahasa ini',
  'translation.row.remove': 'Buang {name}',

  'translation.note.fallback':
    'Terjemahan yang kosong bermakna label itu jatuh kembali ke bahasa sumber. Tiada label yang akan kosong pada skrin kerana belum diterjemah.',

  'translation.add.title': 'Tambah bahasa',
  'translation.add.description':
    'Bahasa ditambah dalam keadaan tidak aktif sampai terjemahannya siap.',
  'translation.add.submit': 'Tambah',
  'translation.add.error': 'Gagal menambah bahasa',

  'translation.field.name': 'Nama bahasa',
  'translation.field.name.hint': 'Seperti yang akan dipaparkan dalam senarai.',
  'translation.field.name.placeholder': 'English',
  'translation.field.code': 'Kod bahasa',
  'translation.field.code.hint':
    'Dua huruf, atau dua huruf dengan varian seperti zh-Hans. Ia menjadi bahagian URL, jadi ia tidak boleh ditukar selepas ini.',
  'translation.field.code.placeholder': 'en',
  'translation.field.code.short': 'Kod',
  'translation.field.code.locked': 'Tidak boleh ditukar.',

  'translation.rename.title': 'Tukar nama "{name}"',
  'translation.rename.error': 'Gagal menukar nama',

  'translation.remove.title': 'Buang bahasa "{name}"?',
  'translation.remove.withTranslations':
    '{count} terjemahan yang sudah ditulis akan dibuang bersamanya.',
  'translation.remove.empty': 'Belum ada terjemahan ditulis untuk bahasa ini.',
  'translation.remove.hint':
    'Kalau anda hanya mahu berhenti menawarkannya, matikan bahasa itu sebaliknya — terjemahannya kekal.',

  'translation.editor.error.load': 'Gagal memuatkan label',
  'translation.editor.saved': '{count} terjemahan disimpan.',
  'translation.editor.saved.cleared': '{count} terjemahan disimpan, {cleared} dikosongkan.',
  'translation.editor.subtitle': 'Perkataan Bahasa Melayu di kiri, terjemahan di kanan.',
  'translation.editor.subtitle.source':
    'Bahasa sumber. Perkataannya datang dari kod aplikasi dan tidak disunting di sini.',
  'translation.editor.progress': '{done} / {total}',
  'translation.editor.back': 'Senarai bahasa',
  'translation.editor.group': 'Label',
  'translation.editor.group.subtitle':
    'Nombor di sebelah setiap label ialah ID-nya, dan ia tidak berubah.',
  'translation.editor.hint':
    'Biarkan kosong untuk menggunakan perkataan Bahasa Melayu. Label yang belum diterjemah tidak akan kosong pada skrin.',
  'translation.editor.dirty': 'Ada perubahan belum disimpan.',
  'translation.editor.clean': 'Tiada perubahan.',
  'translation.editor.save': 'Simpan terjemahan',
  'translation.editor.row.aria': 'Terjemahan untuk {source}',

  // -------------------------------------------------------------------------
  // Tetapan › Senarai Peranti
  //
  // The four status words are `device.status.*`, up with the dashboard badges that share
  // them. Everything below is this screen's own.
  // -------------------------------------------------------------------------
  'device.title': 'Terminal',
  /*
   * The last sentence used to read that a terminal cannot be removed at all. That stopped being
   * true when the delete action arrived, and a subtitle that contradicts the control below it is
   * worse than no subtitle. It still says what an operator needs to know first: a unit that has
   * recorded anything stays on this screen for good.
   */
  'device.subtitle':
    'Semua terminal kehadiran dan connector tapak: tambah, semak keadaannya, dan betulkan apabila bermasalah.',
  'device.tabs.aria': 'Tetapan peranti',
  /*
   * Moved here from the foot of the sidebar, where they sat on every screen. The serial is still
   * worth a glance: push delivery has no retry, so a serial that stops rising while people are
   * scanning is the only visible symptom of a terminal that has gone quiet.
   */
  'device.summary.aria': 'Ringkasan sambungan terminal',
  'device.summary.mode': 'Mod sambungan: {mode}',
  'device.summary.sync.at': 'Sync terakhir {time}',
  'device.summary.sync.never': 'Belum pernah sync',
  'device.summary.serial': 'serial terbaharu #{serial}',
  'device.tab.list':
    'Terminal',
  'device.tab.connection':
    'Tetapan Push',
  'device.tab.health': 'Kesihatan & Jam',

  /**
   * Why the terminal's data should not be trusted, raised by the probe in
   * `devices/health.ts` and arriving as a key with its measurements.
   */
  'device.warning.drift':
    'Jam tersasar {seconds}s dari pelayan. Rekod yang direkod sekarang mewarisi kesilapan ini.',
  'device.warning.manualClock': 'timeMode ialah manual, jadi sasaran jam akan terus bertambah.',
  'device.warning.capacity':
    'Kapasiti hampir penuh: {enrolled}/{capacity}. Pendaftaran seterusnya berisiko gagal.',
  /**
   * A callback terminal with no serial number recorded yet.
   *
   * Its own class of fault: the record looks complete, but every TA Push request identifies
   * itself by serial and nothing else, so scans from this unit are rejected as coming from an
   * unregistered terminal.
   */
  'device.warning.noSerial':
    'Nombor siri belum direkodkan. Terminal ini mengenalkan dirinya dengan nombor siri sahaja, jadi scan daripadanya tidak dapat dipadankan ke rekod ini dan akan ditolak sehingga ia menghubungi pelayan sekali.',
  'device.warning.faceAtTerminal':
    'Firmware ini tidak menerima muat naik wajah. Wajah mesti didaftarkan di terminal itu sendiri — staf perlu berdiri di depan mesin.',

  'device.warning.remoteCheck':
    'Pengesahan jauh aktif melalui "{channel}". Setiap scan menunggu {timeout}s.',

  /**
   * Why one operation is unavailable on one unit, as the driver declares it.
   *
   * `DriverCapabilities.unavailable` held these as Malay prose written inline in the driver.
   * They are registered because they are rendered on the device editor, beside the control they
   * grey out — and a driver is constructed by a probe, a heartbeat and a list request, none of
   * which has a reader whose language could be consulted. `device.warning.*` above has always
   * been keyed; these were the exception.
   *
   * Not merged with `device.warning.faceAtTerminal`, which says the same thing about the same
   * firmware. That one is a health warning on the device list — one line in a column of faults —
   * and these two are the explanation on the control somebody is reaching for, so they name the
   * version and say where to enrol instead.
   */
  'device.capability.faceFirmwareUnknown':
    'Versi firmware belum diketahui. Muat naik wajah memerlukan V1.5 atau lebih baharu, jadi daftarkan wajah di terminal itu sendiri sehingga terminal melaporkan versinya.',
  'device.capability.faceFirmwareOld':
    'Firmware {firmware} tidak menerima muat naik wajah (perlukan V1.5 atau lebih baharu). Wajah mesti didaftarkan di terminal itu sendiri.',

  /**
   * The two writes a connector relays for but will not perform.
   *
   * Each states why queueing it would be worse than refusing it, because that is the question an
   * operator has when the control is greyed: whether to wait, or to walk to the terminal.
   *
   * There is no third key for `configureCallback`, which the connector also refuses. Its control
   * is not greyed out — the push tab replaces this server's host/port form with the connector's
   * own, which works, and `device.editor.push.agent.group.subtitle` names the connector while
   * saying there is nothing to type. A second sentence saying the same thing without the name
   * would be a label nothing renders.
   */
  'device.capability.agent.openDoor':
    'Terminal ini dicapai melalui connector tapak, jadi arahan mengambil beberapa saat untuk sampai. Pintu yang terbuka selepas lengah begitu terbuka ketika tiada siapa menjangkakannya — buka di terminal itu sendiri.',
  'device.capability.agent.setClock':
    'Connector menetapkan jam terminal sendiri daripada masa cloud yang ia terima pada setiap heartbeat. Cap masa yang dibariskan dari sini sudah lapuk ketika ia dikutip, dan menulis masa lapuk ke jam mengekalkan hanyutan yang sepatutnya dibetulkan. Tetapkan hos NTP sebaliknya.',

  'device.list.count': '{count} terminal',
  'device.list.subtitle':
    'Buka satu baris untuk butiran. “Semak sekarang” bertanya kepada setiap terminal keadaannya pada saat ini.',
  'device.list.add': 'Tambah Terminal',
  'device.list.search': 'Cari nama atau alamat terminal…',
  'device.list.empty': 'Belum ada terminal berdaftar.',
  'device.error.load': 'Gagal memuatkan terminal',
  'device.error.sync': 'Sync gagal',
  'device.error.import': 'Import gagal',

  'device.sync.done': '{name}: {stored} event baharu, {duplicates} sudah ada.',
  'device.sync.failed': '{name}: {error}',
  'device.import.done':
    '{name}: {users} pengguna dibaca, {mapped} dipadan, {review} perlu semakan di Pemetaan ID Terminal.',

  'device.column.name': 'Nama',
  'device.column.address': 'Alamat',
  'device.column.clock': 'Jam',
  /**
   * The column header for a pair of numbers that are different in kind.
   *
   * It read `Didaftar`, which made `0/3000` and `3/1500` look like one measurement of a terminal:
   * N of M slots used. Neither number is read from the unit on this tab. The numerator counts
   * rows in `device_enrolments` — people this system has on record for that terminal, whether it
   * pushed them or learned the identifier from a scan — and the denominator is
   * `Device.faceCapacity`, a model figure.
   *
   * Naming the second one `had` is what stops the slash claiming a reading. The figures stay,
   * because the pair is exactly what `assertCapacity` in `staff/sync.ts` compares to refuse the
   * next enrolment; the row's own detail grid says where each comes from.
   */
  'device.column.enrolled': 'Didaftar / had',
  'device.column.serial': 'Serial',
  'device.column.seen': 'Dilihat',

  /**
   * Who reaches this terminal, when it is not this server.
   *
   * On the row because a terminal behind a connector that has never enrolled reports exactly like
   * a broken unit — offline, nothing arriving — and its own status cannot say so: reconcile stops
   * touching the row the moment it is assigned.
   */
  'device.row.viaAgent': 'melalui {agent}',

  /**
   * On the row, because it is the whole reason such a terminal records nothing.
   *
   * The driver already reports it as a warning, but a warning count in the health tab is not where
   * somebody looks when asking why one terminal is quiet. Shown where the address would be, since
   * on this protocol the serial is the address.
   */
  'device.row.noSerial': 'Tiada nombor siri — scan ditolak',

  'device.row.unknownModel': 'model tidak diketahui',
  'device.row.neverSeen': 'belum pernah',
  'device.row.edit': 'Ubah tetapan terminal',
  'device.row.sync': 'Sync sekarang',
  'device.row.importUsers': 'Baca senarai pengguna dari terminal',
  'device.row.expand': 'butiran terminal',

  /**
   * Buang terminal, dan sebab ia hampir selalu kelabu.
   *
   * The blocked wording is on the control itself, because that is where somebody reaches for it.
   * Only the first blocker is shown, so each of these has to stand alone as a complete reason —
   * none of them is a clause assembled with another.
   *
   * A terminal that has ever recorded a scan is never deletable, and that is the intended
   * outcome. So these name what refuses it, rather than reading as a feature that is broken for
   * every row on the screen.
   *
   * Only `active` carries an instruction, because it is the only blocker with a control behind
   * it — the switch on the Sambungan tab of the device editor, which is where it says to go. The
   * rest state the fact and stop. Nothing in this application deletes a raw event, a punch or an
   * exception, and nothing clears a staff mapping either, so naming a screen to go and fix it
   * would be the broken-feature reading arriving by another route: the operator follows the
   * sentence, finds no such control, and concludes the delete is what is broken.
   */
  'device.row.remove': 'Buang terminal',
  'device.remove.blocked.rawEvents':
    'Log scan mentah terminal ini masih ada, jadi rekodnya tidak boleh dibuang. Log itu adalah bukti bagi setiap kehadiran yang dikira daripadanya, dan tiada laluan memadamnya di mana-mana dalam sistem ini.',
  'device.remove.blocked.punches':
    'Punch yang direkod oleh terminal ini masih ada, jadi rekodnya tidak boleh dibuang. Membuangnya akan meninggalkan punch itu tanpa terminal yang merekodnya.',
  'device.remove.blocked.exceptions':
    '{count} pengecualian kehadiran merujuk kepada terminal ini, termasuk sebab bertulis yang menutupnya. Rekodnya tidak boleh dibuang.',
  'device.remove.blocked.enrolments':
    '{count} staf dipetakan kepada terminal ini, dan pemetaan itu satu-satunya rekod siapa yang didaftarkan pada unit itu. Rekodnya tidak boleh dibuang selagi pemetaan itu ada.',
  'device.remove.blocked.active':
    'Nyahaktifkan terminal ini dahulu, dalam tab Sambungan editornya. Buang hanya ditawarkan selepas ia tidak lagi merekod.',

  'device.remove.title': 'Buang {name}?',
  'device.remove.description':
    'Tiada scan, punch, pengecualian atau pemetaan staf merujuk kepada terminal ini. Itu sebab ia boleh dibuang — dan sebab terminal yang pernah merekod tidak boleh.',
  'device.remove.note':
    'Yang dibuang bersamanya ialah bookkeeping terminal ini sahaja: kursor pull dan keadaan sync, arahan yang belum dikutip, snapshot connector, dan ID terminal yang belum dipetakan. Kesemuanya merujuk kepada unit yang tidak akan wujud lagi.',
  'device.remove.submit': 'Buang terminal',
  'device.removed':
    '{name} dibuang, bersama {rows} baris bookkeeping yang merujuk kepadanya.',

  'device.detail.model': 'Model',
  'device.detail.firmware': 'Firmware',
  'device.detail.serial': 'No. siri',
  'device.detail.mac': 'MAC',
  'device.detail.location': 'Lokasi',
  'device.detail.clockMode': 'Mod jam',
  'device.detail.lastSync': 'Sync terakhir',
  'device.detail.lastPush': 'Push terakhir',
  /**
   * Where the two figures in the Didaftar / had column come from, in the one place a reader opens
   * to ask about one terminal.
   *
   * In the expanded row rather than a tooltip on the cell: this is the caveat that decides whether
   * somebody reads `0/3000` as an empty terminal, and a caveat that only appears on hover is one
   * that gets changed without being read. Both numbers are substituted so the sentence is about
   * this unit and not about the feature.
   *
   * The two clauses hold to different standards, and the second one is why this wording was
   * rewritten. The count is this system's own `device_enrolments` rows on every protocol, so
   * "bukan kiraan yang dibaca dari unit" is simply true. The limit is not: `devices/health.ts`
   * writes `Device.faceCapacity` from `driver.identity.capacity()` on every successful probe, and
   * for ISAPI that is `FDRecordDataMaxNum` off the unit's own `FDLib/capabilities` — the schema
   * documents the column as read from the device. The first draft here called it a model figure
   * and said it was not reported by the terminal, which is false on Hikvision, and an operator
   * told the ceiling is ours could try to raise it and move the refusal to the terminal instead.
   *
   * A probed row and a never-probed row hold the same number, so this screen genuinely cannot say
   * which it is looking at. What it can state without guessing is the one thing true on both
   * protocols: it is the ceiling this system enforces, which is what `assertCapacity` compares.
   */
  'device.detail.enrolled': 'Didaftar / had',
  'device.detail.enrolled.source':
    '{enrolled} daripada rekod sistem ini, bukan kiraan yang dibaca dari unit. Had {capacity} ialah had yang sistem ini kuatkuasakan, dan ia yang menolak pendaftaran seterusnya apabila dicapai. Ia dibaca dari unit pada protokol yang menerbitkan hadnya dan angka model pada yang tidak — skrin ini tidak dapat membezakan yang mana.',
  'device.detail.recovered': 'Dipulihkan oleh pull',
  'device.detail.recoveredNote':
    '{count} event ditemui oleh tarikan berkala yang push tidak pernah hantar. Angka yang terus menaik bermaksud push tidak boleh diharap pada terminal ini — kehadiran masih betul, cuma lambat sampai.',
  'device.detail.drifted':
    'Jam tersasar {drift}. Setiap scan yang direkod sekarang mewarisi kesilapan ini.',

  /**
   * Adding only.
   *
   * The edit wording moved to `device.editor.*` when editing became its own page. The
   * add-and-edit pair that used to live here is gone rather than kept "just in case": an
   * unused key is a string a translator is asked to translate for a screen that no longer
   * renders it.
   */
  'device.dialog.add': 'Tambah terminal',
  'device.dialog.description': 'Terminal akan diperiksa serta-merta selepas disimpan.',
  'device.dialog.name': 'Nama',
  'device.dialog.name.placeholder': 'cth. Pintu Utama',
  'device.dialog.host': 'IP / hostname',
  /**
   * The same column, worded for a protocol the server never dials.
   *
   * Calling it "IP / hostname" beside a port and an HTTPS toggle implied the server would connect
   * to it. On a callback protocol it is a note for whoever has to find the unit later.
   */
  'device.dialog.host.lastKnown': 'Alamat terakhir diketahui',
  'device.dialog.host.lastKnown.hint':
    'Pelayan tidak pernah menghubungi terminal ini — terminal yang menghubungi pelayan. Alamat ini disimpan untuk diagnosis sahaja.',
  'device.dialog.port': 'Port',
  'device.dialog.vendor': 'Jenama',
  'device.dialog.protocol': 'Protokol',

  /**
   * Which side opens the connection, stated when a terminal is added.
   *
   * This is the sentence that decides whether a remote site needs a VPN, so it belongs on the
   * form rather than in documentation somebody reads afterwards.
   */
  'device.dialog.reach.inbound':
    'Pelayan menghubungi terminal ini. Untuk tapak jauh, pelayan mesti dapat mencapai alamatnya — biasanya melalui VPN tapak-ke-tapak.',
  'device.dialog.reach.outbound':
    'Terminal ini menghubungi pelayan, bukan sebaliknya. Tiada capaian masuk diperlukan, jadi tapak jauh tidak perlukan VPN — cuma sambungan keluar ke pelayan ini.',

  /**
   * The serial number, and on a callback protocol the terminal's only identity.
   *
   * Two hints because the field means different things per protocol: on ISAPI the probe reads it
   * from the unit, so typing it is optional; on TA Push nothing can be read and a row without one
   * rejects every scan its own terminal sends.
   */
  'device.dialog.serial': 'Nombor siri',
  'device.dialog.serial.hint.required':
    'Terminal ini mengenali dirinya kepada pelayan melalui nombor sirinya sahaja. Ambil dari label pada unit atau dari menunya sendiri — tanpa ia, setiap scan ditolak sebagai datang dari terminal tidak berdaftar.',
  'device.dialog.serial.hint.optional':
    'Pilihan. Pemeriksaan selepas simpan membacanya dari terminal dan mengisinya sendiri.',

  'device.dialog.https': 'Guna HTTPS',
  'device.dialog.username': 'Pengguna',
  'device.dialog.password': 'Kata laluan',
  'device.dialog.location': 'Lokasi',
  'device.dialog.location.none': 'Tiada',
  'device.dialog.credentialNote':
    'Kata laluan disulitkan sebelum disimpan dan tidak pernah dipulangkan semula. Terminal diperiksa serta-merta supaya kesilapan alamat atau kredensial muncul sekarang, bukan sebagai kehadiran yang hilang esok.',
  'device.dialog.probing': 'Memeriksa…',
  'device.dialog.submit.add': 'Tambah dan periksa',

  /**
   * Why the commit control is off, on the control itself.
   *
   * Shared by the add dialog and the editor's Save, because both refuse for the same reasons and
   * one of them is the same field. The rule they exist to satisfy: a tindakan yang dimatikan
   * menyatakan sebabnya dalam tooltip, bukan hidup lalu pulangkan 400.
   *
   * The serial is the one that was actually costing time. It is required on a callback protocol —
   * the server refuses the write — but the card holding it sits far enough up the editor that a
   * dead Save button read as a broken screen rather than as a missing field. Named, it reads as a
   * field to fill in.
   */
  'device.dialog.blocked.name': 'Masukkan nama terminal.',
  'device.dialog.blocked.host': 'Masukkan alamat terminal.',
  'device.dialog.blocked.serial':
    'Masukkan nombor siri. Protokol ini mengenali terminal melaluinya sahaja, jadi tanpa nombor siri setiap scan ditolak.',
  'device.dialog.blocked.password': 'Masukkan kata laluan peranti.',

  /**
   * Saved, then probed — two outcomes, each a whole sentence.
   *
   * The warning count is a clause of its own for the same reason as everywhere else: on a
   * clean probe there is nothing to put in the slot.
   */
  'device.saved.added': '{name} ditambah dan diperiksa.',
  'device.saved.added.warnings': '{name} ditambah dan diperiksa — {count} amaran.',
  'device.saved.added.unreachable': '{name} ditambah tetapi tidak dapat dihubungi: {error}',

  'device.connection.title': 'Mod sambungan',
  'device.connection.subtitle':
    'Ditetapkan semasa pemasangan. Menukarnya mengubah lokasi pangkalan data dan pelayan, bukan sekadar satu tetapan.',
  'device.connection.error.load': 'Gagal memuatkan',
  'device.connection.direct': 'Direct',
  'device.connection.direct.body':
    'Pelayan berada dalam LAN yang sama dengan terminal. Terminal push ke pelayan, dan pelayan menarik terus dari terminal.',
  'device.connection.agent': 'Agent',
  'device.connection.agent.body':
    'Pelayan di cloud. Connector on-site dail keluar ke pelayan, jadi tiada port masuk perlu dibuka pada rangkaian hospital.',

  'device.connection.fixed': 'Mod ditetapkan melalui {env} dan tidak boleh ditukar dari skrin ini.',

  /**
   * The second ingest path, for terminals that dial out.
   *
   * Separate from the Digest path above because the two fail differently: that one authenticates
   * and resolves a unit by MAC or address, this one authenticates with nothing and resolves by
   * serial number alone. Shown only once a terminal is registered on it.
   */
  'device.ingest.callback.title': 'Endpoint terminal dail-keluar',
  'device.ingest.callback.subtitle':
    'Terminal ZKTeco menghubungi pelayan dan mengenali dirinya dengan nombor siri. Tudingkan terminal ke alamat di bawah.',
  'device.ingest.callback.records': 'Rekod diterima',
  'device.ingest.callback.handshakes': 'Handshake',
  'device.ingest.callback.commands': 'Arahan dihantar',
  'device.ingest.callback.duplicates': 'Pendua ditolak',
  'device.ingest.callback.outOfRange': 'Luar julat tarikh',
  'device.ingest.callback.unregistered': 'Siri tidak dikenali',
  /** This protocol has none, and saying so is better than an empty field. */
  'device.ingest.callback.auth.none': 'Tiada — dikenali melalui nombor siri',
  'device.ingest.callback.unregistered.note':
    '{count} permintaan sampai dengan nombor siri yang tiada pada mana-mana terminal berdaftar, jadi ia ditolak. Terminal itu berfungsi dan menghubungi pelayan — rekod di sini yang tidak mempunyai nombor sirinya. Salin siri dari menu terminal dan masukkan dalam editor peranti.',
  'device.ingest.callback.missingSerial':
    'Tiada nombor siri pada: {names}. Terminal ini tidak boleh dipadankan dengan scan yang dihantarnya sendiri sampai nombor siri dimasukkan.',

  /**
   * The allowlist, which is the only gate this path has.
   *
   * TA Push carries no credential: the identity is a serial number printed on the unit. On a
   * public address that makes the endpoint forgeable by anybody who has read the sticker, and a
   * forged row is permanent — the raw log has no delete path anywhere, deliberately, because it
   * is the evidence every attendance figure is derived from.
   */
  'device.ingest.callback.allow.group': 'Alamat yang dibenarkan',
  'device.ingest.callback.allow.label': 'Alamat sumber',
  'device.ingest.callback.allow.hint':
    'Dipisahkan koma. Alamat tepat, julat CIDR, atau wildcard seperti 203.0.113.* diterima. Alamat rangkaian persendirian sentiasa dibenarkan tanpa disenaraikan.',
  'device.ingest.callback.allow.state.set': 'Disenaraikan',
  'device.ingest.callback.allow.state.empty': 'Kosong',
  'device.ingest.callback.allow.save': 'Simpan senarai',
  'device.ingest.callback.allow.actions.hint':
    'Berkuat kuasa dalam beberapa saat. Terminal dalam LAN yang sama tidak terjejas.',
  /** Stated as the consequence it is, not as a policy. */
  'device.ingest.callback.allow.empty.note':
    'Senarai kosong, jadi hanya terminal dalam rangkaian persendirian boleh memfailkan kehadiran. Terminal yang menghubungi pelayan ini melalui internet akan ditolak sampai alamat awam tapaknya disenaraikan di sini.',
  /**
   * The address to paste, because the site's public address is a fact only the server has seen.
   *
   * Without this the list could only be filled in by reading the journal on the host, which is a
   * different person from the one configuring terminals.
   */
  'device.ingest.callback.blocked.note':
    '{count} permintaan ditolak kerana alamat sumbernya awam dan tiada dalam senarai. Yang terakhir dari {address} pada {when} — kalau itu tapak anda, tambahkannya di atas.',
  'device.ingest.callback.allow.saved': 'Senarai alamat disimpan.',
  'device.ingest.callback.lastSource': 'Sumber terakhir dilihat',
  /**
   * The misconfiguration that makes the allowlist decorative.
   *
   * Behind a reverse proxy that does not forward the client address, every request arrives as
   * loopback — which reads as a private network, is therefore always allowed, and leaves this
   * endpoint open while the screen reports a list being enforced.
   */
  'device.ingest.callback.proxyBlind':
    'Permintaan tiba sebagai {address}, jadi pelayan tidak dapat melihat dari mana ia datang. Setiap permintaan terbaca sebagai rangkaian persendirian dan dibenarkan, jadi senarai alamat di bawah tidak menolak apa-apa. Reverse proxy di hadapan pelayan ini mesti menetapkan {header} sebelum senarai itu bermakna.',

  /**
   * Which terminals the counters above cover, and which are counted somewhere else.
   *
   * `iclockStats()` measures **this server's** `/iclock` listener. A terminal assigned to a
   * connector dials the connector's listener on its own LAN and its records arrive here relayed in
   * batches, so none of it passes through the counted path — the block showed four permanent zeros
   * on a site whose only dial-out terminal was behind a connector, and that reads as ZKTeco ingest
   * being broken rather than as being measured in the wrong place.
   *
   * The connector is named per terminal because one installation can hold several, and the address
   * such a terminal is configured with is that connector's LAN address — not the one shown above.
   */
  'device.ingest.callback.subtitle.viaAgent':
    'Kiraan di bawah mengukur pendengar pelayan ini sahaja. Setiap terminal dail-keluar di sini dicapai melalui connector tapak, jadi ia menghubungi connector dan bukan pelayan ini.',
  'device.ingest.callback.viaAgent.note':
    'Dicapai melalui connector: {names}. Handshake dan rekod daripadanya mendarat pada pendengar connector di LAN tapak dan dihantar semula ke pelayan ini sebagai kelompok, jadi kiraan di atas tidak mengiranya. Imbasan yang sampai ada dalam Kehadiran › Rekod Kehadiran › Log Imbasan, dan keadaan connector ada dalam tab Connector.',
  /** The second sentence, only when nothing at all points at this server's own listener. */
  'device.ingest.callback.viaAgent.only':
    'Tiada terminal menuding ke alamat di bawah, jadi kiraan di atas kekal sifar — itu bukan kerosakan. Alamat yang terminal connector gunakan ialah alamat LAN connectornya sendiri, yang dipaparkan dalam tab Connector.',

  'device.ingest.title': 'Endpoint ingest',
  'device.ingest.subtitle': 'Tempat terminal menghantar event, dan sejauh mana ia berjaya.',
  'device.ingest.pushed': 'Event via push',
  'device.ingest.pulled': 'Event via pull',
  'device.ingest.heartbeats': 'Heartbeat',
  'device.ingest.undecodable': 'Gagal dibaca',
  /**
   * What period a counter covers, because two kinds sit in one grid.
   *
   * `pushedEvents` and `pulledEvents` are `raw_events` counts — durable, and the total since the
   * database was created. The heartbeat and undecodable counters are in-memory and start at zero
   * on every restart, as does `lastContactAt`. Unlabelled, the pair read as one measurement and
   * produced a panel that contradicted itself: 1127 events via push beside "Hubungan terakhir:
   * belum pernah", after three restarts in one day. A panel that disagrees with itself teaches
   * the operator to distrust all of it.
   */
  'device.ingest.scope.allTime': 'Jumlah dalam log scan mentah',
  'device.ingest.scope.sinceRestart': 'Sejak pelayan dimulakan',
  'device.ingest.path': 'Laluan ingest',
  'device.ingest.auth': 'Kaedah auth',
  'device.ingest.lastContact': 'Hubungan terakhir',
  /** Distinguished from "belum pernah", which is only true when the log is empty too. */
  'device.ingest.lastContact.sinceRestart': 'Tiada sejak pelayan dimulakan',
  'device.ingest.rejected': 'Penolakan auth',
  'device.ingest.ignored': 'Tiada event',
  'device.ingest.ignored.note':
    '{count} penghantaran dibaca tetapi tidak mengandungi event yang boleh difailkan. Ini biasanya bermakna firmware menukar nama medan: terminal nampak berfungsi, dan tiada scan masuk.',
  'device.ingest.undecodable.note':
    '{count} penghantaran sampai tetapi tidak dapat dibaca. Terminal menghubungi kita dan kita membuang muatannya — ini lebih buruk daripada terminal yang tidak dapat dihubungi, kerana ia kelihatan seperti berfungsi.',

  'device.push.title': 'Arahkan terminal ke pelayan ini',
  'device.push.subtitle':
    'Alamat pelayan seperti yang dilihat dari terminal, bukan seperti yang dilihat dari komputer anda.',
  'device.push.host': 'IP pelayan (dilihat dari terminal)',
  'device.push.error': 'Gagal mengkonfigurasi push',
  'device.push.done':
    '{name} kini menghantar ke {target}. Tunggu ~30 detik untuk heartbeat pertama, kemudian muat semula tab ini.',

  'device.health.title': 'Kesihatan terminal',
  'device.health.subtitle':
    'Jam terminal adalah satu-satunya kerosakan yang merosakkan setiap rekod tanpa menghasilkan ralat.',
  'device.health.recheck':
    'Semak sekarang',
  'device.live.checking':
    'Sedang menyemak…',
  'device.live.title':
    'Bacaan langsung',
  'device.live.hint':
    'Tekan “Semak sekarang” di atas untuk membaca jam, amaran dan bilangan pengguna terus daripada terminal ini.',
  'device.live.reading':
    'Jam lari {drift} · mod jam {mode} · {enrolled} pengguna pada terminal',
  'device.error.unreachable':
    'Terminal tidak menjawab. Semak bekalan kuasa dan sambungan rangkaiannya.',
  'device.health.error.load': 'Gagal memeriksa terminal',
  /**
   * Shown only when something is drifting, so it always names an action.
   *
   * Why the clock matters at all is `device.health.subtitle`; this used to repeat it in a strip
   * below, with the count appended as a conditional clause — the same sentence twice, and the
   * half worth reading only sometimes present.
   */
  'device.health.drifting':
    '{count} terminal tersasar melebihi 30 detik. Terminal terus berfungsi dan scan terus masuk — cuma cap masanya salah, dan tiada apa pada terminal melaporkannya.',
  'device.health.ntp': 'Sumber NTP',
  'device.health.ntp.hint':
    'Gateway LAN lebih tahan daripada NTP awam — jam kekal tersinkron walaupun internet terputus.',
  /**
   * Which terminals one fleet-wide field cannot reach.
   *
   * `configureNtp` is an ISAPI operation. A protocol that does not declare it gets no clock button
   * on its row, so without this sentence the field appears to cover the whole table while quietly
   * excluding part of it — and a control that silently does nothing for some rows is the failure
   * this project treats as worse than no control.
   *
   * A full sentence appended to the hint rather than a slot inside it, because it is only
   * sometimes true and a slot would leave its punctuation stranded when every row is reachable.
   */
  'device.health.ntp.excluded':
    'Tidak dipakai pada {names} — protokol terminal itu tiada konfigurasi NTP, jadi barisnya tiada butang jam.',
  'device.health.empty': 'Tiada terminal untuk diperiksa.',
  'device.health.column.terminal': 'Terminal',
  /**
   * Renamed because this column is a reading and the list tab's is not.
   *
   * `/api/devices/health` fills it from `driver.identity.counts()`, wrapped in `supports()`, so it
   * is what the unit says about itself. The cell used to fall back to the list's enrolment count
   * with `??` when the reading was absent — substituting our own record for a measurement, which
   * is how a terminal that cannot count its users reported `0/3000`.
   */
  'device.health.column.capacity': 'Dibaca dari unit',
  'device.health.column.warnings': 'Amaran',
  'device.health.noWarnings': 'Tiada amaran',
  'device.health.warnings': 'Amaran: {count}',
  'device.health.row.fixClock': 'Betulkan jam melalui NTP',
  'device.health.row.disableRemote': 'Matikan pengesahan jauh',
  'device.health.row.expand': 'butiran kesihatan',
  'device.health.detail.driftTarget': 'Sasaran jam',
  'device.health.detail.unmeasured': 'Tidak diukur',
  'device.health.detail.lastSeen': 'Dilihat terakhir',

  /**
   * A clock cell the protocol has no reading for.
   *
   * `devices/health.ts` wraps `readClock` in `supports()` and returns nulls for a protocol that
   * has none — correctly, because claiming the terminal cannot read its own clock would be false.
   * This table then rendered those nulls as empty cells, which is indistinguishable from "not
   * checked yet" and from "the unit is unreachable". That is exactly the confusion
   * `DriverCapabilities` exists to remove.
   *
   * The visible token is short because the column is `w-24`; the sentences are the `title` and
   * the accessible name, and each names **which column** it answers — the same rule `BoolMark`
   * follows, because a cell reporting an absence on its own does not say what is absent.
   *
   * Only drawn where the value is missing. A dial-out terminal's drift is measured at handshake,
   * so a stored figure is a real measurement and is still shown.
   */
  'device.health.notOnProtocol': 'Tiada pada protokol',
  'device.health.clock.undeclared':
    'Sasaran jam: protokol terminal ini tiada bacaan jam atas permintaan, jadi tiada apa untuk diukur dari skrin ini.',
  'device.health.clockMode.undeclared':
    'Mod jam: protokol terminal ini tidak melaporkan cara jamnya ditetapkan.',
  'device.health.clock.undeclared.note':
    'Protokol terminal ini tiada bacaan jam atas permintaan — tiada apa untuk dihubungi, jadi sasaran jam diukur ketika terminal menghubungi pelayan dan bukan dari skrin ini. Sel kosong di sini bukan terminal yang gagal diperiksa.',

  /**
   * A user count the protocol has no endpoint for.
   *
   * The same three states as the clock cell beside it, decided the same way. `readCounts` is
   * declared by the ISAPI driver and by the connector proxy and absent from TA Push, which has no
   * call that enumerates a terminal's users — so there is nothing to read, ever, and a zero there
   * said the unit was empty. The cell used to hide that with `?? device.enrolled`, filling a
   * measurement's place with this system's own enrolment record.
   *
   * Short token with the sentence as its `title` and accessible name, because the column is narrow
   * and a cell reporting an absence alone does not say what is absent.
   */
  'device.health.counts.undeclared':
    'Dibaca dari unit: protokol terminal ini tiada endpoint yang menyenaraikan penggunanya, jadi tiada kiraan boleh dibaca daripadanya.',
  'device.health.counts.undeclared.note':
    'Protokol terminal ini tiada endpoint yang menyenaraikan penggunanya, jadi tiada apa untuk dihubungi dan tiada kiraan untuk dibaca. Angka dalam lajur Didaftar / had pada tab Senarai ialah rekod sistem ini terhadap had model, bukan bacaan dari unit — jadi sifar di situ bermakna tiada siapa diagihkan ke terminal ini, bukan terminal ini kosong.',
  /**
   * The probe read a count and no ceiling, so the cell shows one number where its neighbours show
   * two.
   *
   * `devices/health.ts` treats capacity as advisory — a firmware that hides it must not fail the
   * whole check — so a successful `counts()` and a failed `capacity()` arrive together. The cell
   * used to fill the gap from `Device.faceCapacity`, which on a row nothing has probed is the
   * schema default, in a column headed as a reading. Narrower than the numerator substitution that
   * was removed, and the same class of claim.
   *
   * The limit is still what refuses the next enrolment, so the sentence states it and says plainly
   * that it is not what this probe read.
   */
  'device.health.capacity.unread.note':
    'Unit ini menjawab kiraan penggunanya tetapi tidak hadnya, jadi hanya kiraan itu dipaparkan di sini. Had yang sistem ini kuatkuasakan ialah {capacity}, daripada rekod terminal dan bukan daripada pemeriksaan ini — ia yang menolak pendaftaran seterusnya apabila dicapai.',
  'device.health.pastRecords':
    'Membetulkan jam tidak mengubah cap masa yang sudah direkod. Rekod lampau kekal dengan kesilapannya, dan sasaran yang diukur ketika itu disimpan bersama setiap baris supaya ia masih boleh dinilai kemudian.',
  'device.health.ntp.done':
    '{name}: timeMode={mode} drift={drift}s. Terminal mungkin restart servis seketika selepas tetapan masa ditukar, jadi pemeriksaan sejurus selepas ini boleh gagal sementara.',
  'device.health.ntp.error': 'Gagal menetapkan NTP',
  'device.health.remoteOff': '{name}: pengesahan jauh dimatikan.',
  'device.health.remoteOff.queued': '{name}: dibariskan — connector akan mematikan pengesahan jauh sebentar lagi.',
  'device.health.remoteOff.error': 'Gagal mematikan',

  // -------------------------------------------------------------------------
  // Tetapan › Senarai Peranti › Editor Peranti
  //
  // The per-terminal editor at /tetapan/peranti/:id. Grouped under `device.editor.*`
  // rather than folded into `device.*` because a translator opening this works on one
  // screen with seven tabs, and mixing it with the fleet list would put two screens'
  // worth of strings in one place.
  //
  // The division that shapes the wording: the first tab saves into this database, and the
  // rest read and write the terminal itself. Those two need to read differently, or an
  // operator cannot tell which kind of change they just made.
  // -------------------------------------------------------------------------
  'device.editor.back.aria': 'Kembali ke senarai peranti',
  'device.editor.recheck': 'Periksa',
  'device.editor.notFound': 'Terminal tidak dijumpai.',
  'device.editor.error.load': 'Gagal memuatkan terminal',
  'device.editor.error.check': 'Gagal memeriksa terminal',
  'device.editor.unknownModel': 'Model belum dibaca',
  'device.editor.save': 'Simpan',
  'device.editor.enrolled': '{enrolled}/{capacity} didaftar',
  /**
   * The same heading where the enrolled count cannot be read from the unit.
   *
   * `device.editor.enrolled` above was rendered with `counts?.people ?? 0`, so a ta-push terminal
   * read "0/3000 didaftar" directly above the statement that this protocol has no endpoint which
   * enumerates its users. The zero was not a reading, and a capacity on its own is the honest
   * version of the same header.
   */
  'device.editor.capacityOnly': 'kapasiti {capacity}',
  /**
   * The Placement group's heading on the Connection tab, which is not a reading either.
   *
   * It rendered `device.editor.enrolled` over `device.enrolled` and `device.faceCapacity` — the
   * list row's enrolment-record count against the model limit — in the same words the Identity
   * tab uses for `driver.identity.counts()`. One label for two different facts, so whichever one
   * a translator had in mind, it was wrong on the other tab. Its own word here, and the same word
   * the staff form already uses for assigning somebody to a terminal.
   */
  'device.editor.assigned': '{enrolled}/{capacity} diagihkan',
  'device.editor.passwordStored': 'Kata laluan tersimpan',

  'device.editor.tabs.aria': 'Bahagian tetapan terminal',
  'device.editor.tab.connection': 'Sambungan',
  'device.editor.tab.identity': 'Identiti',
  'device.editor.tab.clock': 'Jam',
  'device.editor.tab.attendance': 'Kehadiran',
  'device.editor.tab.door': 'Pintu',
  'device.editor.tab.push': 'Push',
  'device.editor.tab.diagnostics': 'Diagnostik',

  /**
   * Shared by every live tab.
   *
   * The read time is on screen because six tabs show device state that changes without
   * this page knowing — the same reason the record tables carry a generated-at stamp.
   */
  'device.editor.live.readAt': 'Dibaca dari terminal {time}',
  /**
   * Worded differently from a live reading, because it is not one.
   *
   * For a terminal behind a connector these values came from the connector's last sweep, which may
   * be minutes old. Presenting that as `Dibaca dari terminal` would make a ten-minute-old setting
   * look current — and somebody who changes the verification mode at the keypad would find this
   * screen confidently wrong with a fresh-looking timestamp beside it. Includes the date, because
   * a connector that stopped reporting yesterday must not read as "this morning".
   */
  'device.editor.live.snapshotAt': 'Laporan connector {time}',
  'device.editor.live.reading': 'Sedang membaca…',
  'device.editor.live.reload': 'Baca semula',
  'device.editor.live.unsupported': 'Firmware terminal ini tidak melaporkan tetapan ini.',

  /**
   * One label for all four writable tabs, with the grant named as a var.
   *
   * Shared because it is the same sentence about a different action, and because a
   * disabled control without a reason teaches the operator that the screen is broken
   * rather than that they lack a grant. The action is named so whoever they ask knows
   * which box to tick — the grants are per-action, so "no permission" alone is not
   * actionable.
   */
  'device.editor.readOnly':
    'Tab ini baca-sahaja kerana peranan anda tiada kebenaran {action} pada Terminal. Mintanya di Tetapan › Pengguna › Peranan.',

  /**
   * Which tabs this terminal does not have, and that nothing is broken.
   *
   * The editor draws its tabs from the driver's own capability list, so a ZKTeco unit shows
   * three where a Hikvision unit shows seven. Said out loud because the alternative reading is
   * that the screen failed to load half of itself — and that reading is likelier for whoever
   * has seen the other terminal. One note, on the tab that is always present.
   *
   * `{tabs}` is the list of absent tab names, joined by the caller from the same label keys the
   * tab strip renders, so the sentence cannot name a tab differently from the strip.
   */
  'device.editor.scope.limited':
    'Tab {tabs} tidak dipaparkan: protokol {protocol} tiada konsep bagi tetapan itu, jadi tiada apa di sana untuk dibaca atau ditulis. Tiada apa rosak — tab kosong akan terbaca seperti terminal yang tidak menjawab.',
  /**
   * A terminal nothing in this system can drive.
   *
   * Two causes, and the note names both rather than guessing: a protocol with no driver built
   * (`dahua-cgi` is selectable in the add dialog and has none), or an ISAPI row whose stored
   * credential is missing. The record itself stays editable, which is why the Connection tab is
   * never hidden.
   */
  'device.editor.scope.none':
    'Tiada tetapan terminal boleh dibaca atau ditulis untuk protokol {protocol}: tiada pemandu dalam sistem ini memandunya, atau kredensial unit ini belum tersimpan. Rekod di bawah masih boleh disunting. Untuk terminal yang perlu diurus dari sini, tambah rekod baharu pada protokol yang disokong dan nyahaktifkan yang ini — protokol tidak boleh ditukar selepas rekod dicipta kerana kunci event padanya dinamaruangkan olehnya.',

  // Tab Sambungan
  'device.editor.connection.subtitle':
    'Disimpan dalam pangkalan data ini, bukan pada terminal. Boleh disunting walaupun unit tidak dapat dihubungi.',
  'device.editor.connection.hint':
    'Menyimpan melepaskan sambungan yang di-cache dan memeriksa terminal semula. Sejarah scan tidak disentuh — ia kekal terikat pada terminal ini.',
  'device.editor.group.address': 'Alamat',
  'device.editor.group.credentials': 'Kredensial',

  /**
   * Replaces the credentials card on a protocol that has none.
   *
   * A separate card rather than the same one greyed out: a disabled password field reads as a
   * control somebody lacks permission for, and sends them looking for the permission instead
   * of telling them the protocol has no password to store.
   */
  'device.editor.group.identification': 'Pengenalan',
  'device.editor.field.serialIdentity': 'Nombor siri',
  /** A mask, not words: the format differs per unit and this is a shape rather than a value. */
  'device.editor.field.serialIdentity.placeholder': 'cth. BRM9201860523',
  'device.editor.field.serialIdentity.hint':
    'Protokol ini tidak menggunakan nama pengguna atau kata laluan. Terminal mengenalkan dirinya dengan nombor siri pada setiap permintaan, jadi nombor inilah satu-satunya yang memadankan scan yang masuk kepada rekod ini.',
  /**
   * Corrected, and the correction matters.
   *
   * This used to say the serial is filled in when the terminal first contacts the server. It is
   * not: the ingest path looks a terminal **up** by serial and writes nothing, so a request
   * carrying an unregistered serial is refused and counted. An operator reading the old sentence
   * would wait for something that never happens.
   */
  'device.editor.field.serialIdentity.missing':
    'Tiada nombor siri, jadi setiap scan yang dihantar terminal ini ditolak sebagai datang dari terminal tidak berdaftar. Ia tidak akan terisi sendiri — ambil nombor siri dari menu terminal atau label pada unit, dan masukkannya di sini.',

  'device.editor.group.placement': 'Penempatan',

  'device.editor.field.name': 'Nama',
  'device.editor.field.name.placeholder': 'cth. Pintu Utama',
  'device.editor.field.host': 'Alamat',
  'device.editor.field.host.caption': 'IP / hostname',
  'device.editor.field.host.hint':
    'Terminal menerima kedua-duanya. Alamat ini juga menjadi sasaran notifikasi push.',
  /**
   * The same field, meaning something else.
   *
   * On a callback protocol nothing dials this address — the terminal connects outward — so it is a
   * record of where the unit was last seen rather than a target. It is also not required, and the
   * ingest path overwrites it from whatever address the terminal actually contacts from, which is
   * the only way a remote site behind NAT is ever discovered.
   */
  'device.editor.field.host.hint.callback':
    'Pelayan tidak pernah menghubungi terminal ini — terminal yang menghubungi pelayan. Alamat ini disimpan untuk diagnosis, dan dikemas kini sendiri kepada alamat yang terminal hubungi dari.',
  'device.editor.field.port': 'Port',
  'device.editor.field.tls': 'Pengangkutan',
  'device.editor.field.tls.hint':
    'Terminal dihantar dengan sijil self-signed, jadi pengesahan sijil dimatikan secara lalai dan dihidupkan per peranti.',
  /**
   * Transport on a protocol where this server configures none.
   *
   * The switches used to render live here and decided nothing: they showed HTTPS on and port 443
   * for a terminal that opens the connection itself, so the row read as `https://192.168.0.32:443`
   * on a unit nothing connects to. Replaced rather than disabled, like the credentials card — a
   * greyed switch reads as a permission somebody lacks.
   */
  'device.editor.field.tls.hint.callback':
    'Terminal yang memutuskan cara ia menghubungi pelayan ini, jadi tiada apa di sini untuk ditetapkan. Trafiknya HTTP biasa dalam LAN — letakkan terminal pada VLAN sendiri.',
  'device.editor.field.tls.callback': 'Ditetapkan pada terminal',
  'device.editor.field.https': 'Guna HTTPS',
  'device.editor.field.vendor': 'Jenama dan protokol',
  'device.editor.field.vendor.hint':
    'Tidak boleh ditukar selepas peranti dicipta. Setiap event mentah dan pemetaan ID pada rekod ini milik semantik protokol itu, jadi menukarnya akan menafsir semula sejarah dan bukan menukar sambungan. Untuk terminal jenama lain, tambah rekod baharu dan nyahaktifkan yang lama.',

  'device.editor.field.verifyTls': 'Sahkan sijil',
  'device.editor.field.username': 'Pengguna',
  'device.editor.field.password': 'Kata laluan',
  'device.editor.field.password.hint':
    'Biarkan kosong untuk kekalkan yang tersimpan. Ia disulitkan dan tidak pernah dipulangkan, jadi kosong tidak boleh bermakna "buang".',
  'device.editor.field.location': 'Lokasi',
  'device.editor.field.location.caption': 'Lokasi organisasi',
  'device.editor.field.location.none': 'Tiada',
  'device.editor.field.doorNo': 'No. pintu',
  'device.editor.field.doorNo.hint': 'Ditulis ke hak pintu setiap staf yang diagihkan ke sini.',
  'device.editor.field.active': 'Aktif',
  'device.editor.field.active.hint':
    'Terminal tidak aktif dilangkau oleh pemeriksaan berjadual dan tolakan roster. Nyahaktifkan unit yang sudah ditanggalkan — kalau tidak ia melaporkan offline selama-lamanya, dan amaran itu menjadi amaran yang orang berhenti membaca.',

  'device.editor.saved': '{name} disimpan dan diperiksa.',
  'device.editor.saved.warnings': '{name} disimpan dan diperiksa — {count} amaran.',
  'device.editor.saved.unreachable': '{name} disimpan tetapi tidak dapat dihubungi: {error}',
  'device.editor.saved.noProbe': '{name} disimpan. Tidak diperiksa kerana ia tidak aktif.',

  // Tab Identiti
  'device.editor.identity.title': 'Identiti terminal',
  'device.editor.identity.subtitle':
    'Apa yang unit ini lapor tentang dirinya, dan apa yang ia sedang pegang.',
  'device.editor.identity.group.unit': 'Unit',
  'device.editor.identity.group.credentials': 'Kredensial di terminal',
  'device.editor.identity.group.library': 'Pustaka muka',
  'device.editor.identity.model': 'Model',
  'device.editor.identity.model.caption': 'Model',
  'device.editor.identity.deviceName': 'Nama di terminal',
  'device.editor.identity.firmware': 'Firmware',
  'device.editor.identity.firmware.caption': 'Versi',
  'device.editor.identity.serial': 'Nombor siri',
  'device.editor.identity.serial.hint':
    'Dibandingkan dengan yang tersimpan pada rekod. Setiap pemetaan ID pada rekod ini milik siri yang kami lihat pertama kali.',
  'device.editor.identity.mac': 'Alamat MAC',
  'device.editor.identity.serialMismatch':
    'Alamat ini menjawab dengan siri {live}, tetapi rekod menyimpan {stored}. Unit mungkin sudah ditukar, atau dua rekod menuding ke satu terminal. Setiap pemetaan ID pada rekod ini milik siri yang tersimpan.',
  'device.editor.identity.users': 'Orang di terminal',
  'device.editor.identity.users.caption': 'Jumlah',
  'device.editor.identity.users.hint':
    'Pecahan ini menjawab siapa yang wujud pada unit tetapi tidak boleh scan.',
  'device.editor.identity.withFace': 'Ada muka',
  'device.editor.identity.withFingerprint': 'Ada cap jari',
  'device.editor.identity.withCard': 'Ada kad',
  'device.editor.identity.noCredentials':
    '{count} orang wujud pada terminal ini tanpa muka, cap jari mahupun kad. Mereka tidak boleh scan sama sekali, dan terminal tidak melaporkan ralat apabila mereka mencuba.',
  /**
   * The protocol has no endpoint that enumerates its users.
   *
   * Shown in place of the four-cell breakdown rather than printing em dashes in it. A dash reads
   * as "not measured yet"; this says there is nothing to measure, which is a different
   * instruction — nobody should wait for it or press reload.
   */
  'device.editor.identity.noCounts':
    'Protokol ini tiada endpoint yang menyenaraikan pengguna terminal, jadi pecahan kredensial tidak boleh dibaca dari unit. Kiraan di Senarai Staf datang daripada pendaftaran yang sistem ini lakukan sendiri.',
  'device.editor.identity.libraries': 'Pustaka',
  'device.editor.identity.libraries.caption': 'FDID:jenis',
  'device.editor.identity.libraries.hint':
    'Pendaftaran menulis ke pustaka blackFD. infraredFD bukan untuk pendaftaran.',
  'device.editor.identity.capacity': 'Kapasiti dilapor',
  'device.editor.identity.noLibrary':
    'Terminal tidak melaporkan sebarang pustaka muka. Pendaftaran muka tidak akan berjaya sehingga ini diselesaikan.',

  // Tab Jam
  'device.editor.clock.title': 'Jam dan zon waktu',
  'device.editor.clock.subtitle':
    'Diukur, bukan diandaikan. Jam yang salah adalah satu-satunya kerosakan yang merosakkan setiap rekod sambil unit kekal berfungsi sepenuhnya.',
  'device.editor.clock.silentNote':
    'Scan terus masuk, tiada apa yang ralat, dan cap masa cuma salah. Tiada apa dalam antara muka Hikvision melaporkannya.',
  'device.editor.clock.group.state': 'Keadaan sekarang',
  'device.editor.clock.group.ntp': 'Sumber NTP',
  'device.editor.clock.group.ntp.subtitle':
    'Menulis pelayan sahaja tidak cukup — timeMode kekal manual dan terminal terus mengabaikannya. Kedua-duanya ditulis bersama.',
  'device.editor.clock.group.manual': 'Set masa secara manual',
  'device.editor.clock.group.manual.subtitle': 'Hanya untuk tapak tanpa hos NTP yang boleh dihubungi.',
  'device.editor.clock.drift': 'Sasaran jam',
  'device.editor.clock.drift.caption': 'Sasaran',
  'device.editor.clock.drift.hint':
    'Positif bermakna terminal mendahului pelayan. Diukur pada titik tengah tetingkap permintaan supaya latensi rangkaian tidak dikira sebagai kesilapan jam.',
  'device.editor.clock.deviceTime': 'Masa terminal',
  'device.editor.clock.serverTime': 'Masa pelayan',
  'device.editor.clock.slots': 'Slot NTP terminal',
  'device.editor.clock.slots.hint':
    'Seperti yang terminal simpan sekarang. Kotak kosong di sebelah konfigurasi yang berfungsi menjemput ia ditulis ganti.',
  'device.editor.clock.slots.none': 'Terminal tidak melaporkan sebarang slot NTP.',
  'device.editor.clock.slots.placeholder':
    'Satu slot masih pada placeholder kilang 192.0.0.64. Ia tidak akan menyinkron.',
  'device.editor.clock.ntpHost': 'Hos NTP',
  'device.editor.clock.ntpHost.caption': 'IP / hostname',
  'device.editor.clock.ntpHost.hint':
    'Gateway LAN lebih tahan daripada NTP awam — jam kekal tersinkron walaupun internet terputus.',
  'device.editor.clock.ntpPort': 'Port',
  'device.editor.clock.ntpInterval': 'Selang',
  'device.editor.clock.ntpInterval.hint': 'Minit',
  'device.editor.clock.timeZone': 'Zon waktu terminal',
  'device.editor.clock.timeZone.caption': 'Notasi Hikvision',
  'device.editor.clock.timeZone.hint':
    'Notasi POSIX terbalik: CST-8:00:00 bermaksud UTC+8. Zon organisasi dipaparkan di sebelah sebagai rujukan.',
  'device.editor.clock.orgTimeZone': 'Zon organisasi',
  'device.editor.clock.apply': 'Serahkan jam kepada NTP',
  'device.editor.clock.applied':
    'timeMode={mode}, sasaran={drift}s. Terminal mungkin restart servis seketika selepas masa ditukar, jadi pemeriksaan sejurus selepas ini boleh gagal sementara.',
  'device.editor.clock.hint':
    'Membetulkan jam tidak mengubah cap masa yang sudah direkod. Rekod lampau kekal dengan kesilapannya, dan sasaran yang diukur ketika itu disimpan bersama setiap baris.',
  'device.editor.clock.manual.note':
    'Jam yang diset manual mula tersasar semula serta-merta dan tiada apa yang membetulkannya. Guna ini hanya apabila tiada hos NTP boleh dihubungi, dan kembali ke NTP sebaik ada.',
  'device.editor.clock.manual.action': 'Set ke masa pelayan',
  'device.editor.clock.manual.action.hint':
    'Menulis masa pelayan ini sekarang, dengan zon waktu di atas.',
  'device.editor.clock.manual.apply': 'Set masa sekarang',
  'device.editor.clock.manual.applied': 'Masa diset secara manual. Sasaran sekarang {drift}s.',
  'device.editor.clock.manual.queued': 'Dibariskan. Connector akan menetapkan jam kepada masa semasa apabila ia mengutip arahan ini.',

  // Tab Kehadiran
  'device.editor.attendance.title': 'Mod kehadiran',
  'device.editor.attendance.subtitle':
    'Bagaimana terminal melabel setiap scan sebagai masuk atau keluar.',
  'device.editor.attendance.group.mode': 'Mod',
  'device.editor.attendance.mode': 'Mod kehadiran',
  'device.editor.attendance.mode.hint':
    'Ini menentukan sama ada terminal menghantar attendanceStatus bersama setiap peristiwa.',
  'device.editor.attendance.mode.disable': 'Mati',
  'device.editor.attendance.mode.disable.hint':
    'Terminal tidak menghantar status. Masuk dan keluar diterbitkan daripada susunan scan oleh enjin — ini keadaan unit ujian.',
  'device.editor.attendance.mode.manual': 'Manual',
  'device.editor.attendance.mode.manual.hint': 'Orang menekan MASUK atau KELUAR pada skrin terminal.',
  'device.editor.attendance.mode.auto': 'Auto',
  'device.editor.attendance.mode.auto.hint':
    'Terminal memilih sendiri mengikut jadualnya, yang berasingan daripada jadual shift dalam sistem ini.',
  'device.editor.attendance.mode.manualAndAuto': 'Manual + Auto',
  'device.editor.attendance.mode.manualAndAuto.hint':
    'Terminal memilih, tetapi orang boleh mengatasinya.',
  'device.editor.attendance.derived': 'Dibaca, tidak ditulis',
  'device.editor.attendance.derived.hint':
    'Terminal mengurusnya sebagai bahagian definisi mod itu sendiri, dan tiada apa dalam sistem ini membacanya. Kawalan yang menulis tetapan yang tiada sesiapa baca ialah kawalan yang kelihatan berfungsi dan tidak berbuat apa-apa.',
  'device.editor.attendance.statusTime': 'Tempoh paparan status',
  'device.editor.attendance.reqStatus': 'Wajib pilih status',
  'device.editor.attendance.apply': 'Simpan ke terminal',
  'device.editor.attendance.saved': 'Mod kehadiran ditulis ke terminal.',
  'device.editor.attendance.note':
    'Menukar ini menukar cara scan dilabel mulai sekarang. Rekod lampau tidak berubah — enjin menerbitkannya semula daripada punch, jadi jalankan kira semula kalau labelnya perlu berubah juga.',
  'device.editor.attendance.hint':
    'Ditulis terus ke terminal. Satu baris audit direkodkan dengan nama anda.',

  // Tab Pintu
  'device.editor.door.title': 'Pintu dan pengesahan',
  'device.editor.door.subtitle': 'Bagaimana pintu ini memutuskan untuk terbuka.',

  'device.editor.door.group.verify': 'Mod pengesahan',
  'device.editor.door.group.verify.subtitle':
    'Senarai pilihan dibaca dari terminal, bukan dikodkan dalam sistem ini — firmware berbeza menyokong set berbeza.',
  'device.editor.door.verifyMode': 'Cara dibenarkan masuk',
  'device.editor.door.verifyMode.hint':
    'Terminal memadan secara setempat. Mod yang memerlukan dua faktor menolak scan yang hanya memberi satu.',
  'device.editor.door.verifyMode.unpublished':
    'Terminal tidak menerbitkan senarai mod yang ia terima, jadi senarai di atas adalah yang didokumenkan dan belum disahkan terhadap unit ini. Nilai yang ditolak akan gagal dengan mesej dari terminal, bukan disimpan secara senyap. Lihat tab Diagnostik untuk dokumen keupayaannya.',
  'device.editor.door.modules': 'Modul aktif',
  'device.editor.door.modules.hint':
    'Modul kredensial yang pembaca hidupkan. Dibaca sahaja — mematikan satu di sini akan menghentikan setiap orang yang hanya mendaftar dengan modul itu.',
  'device.editor.door.thresholds': 'Ambang padanan',
  'device.editor.door.thresholds.hint':
    'Ambang lebih tinggi menolak lebih banyak padanan hampir: lebih sedikit padanan palsu, lebih banyak scan yang perlu diulang.',
  'device.editor.door.faceThreshold': 'Ambang muka',
  'device.editor.door.faceThreshold.hint': '0–100',
  'device.editor.door.group.liveness': 'Pengesanan hidup',
  'device.editor.door.liveness': 'Pengesanan hidup',
  'device.editor.door.liveness.hint':
    'Menyaring gambar, video dan topeng. Tanpanya, muka yang dipadan hanyalah imej yang cukup serupa.',
  'device.editor.door.liveness.offWarning':
    'Pengesanan hidup dimatikan pada terminal ini. Gambar seseorang yang dipegang di depan pembaca boleh membuka pintu dan direkod sebagai kehadiran mereka.',
  'device.editor.door.livenessLevel': 'Aras pengesanan',
  'device.editor.door.livenessLevel.caption': 'Aras',
  'device.editor.door.livenessLevel.hint':
    'Aras lebih ketat menolak lebih banyak percubaan tetapi juga menolak lebih banyak muka tulen dalam cahaya yang lemah.',
  'device.editor.door.disabledOpenDuration': 'Tempoh lanjutan',
  'device.editor.door.disabledOpenDuration.hint': 'Saat, untuk yang perlukan lebih masa',
  'device.editor.door.alarmTimeout': 'Amaran terbuka lama',
  'device.editor.door.alarmTimeout.hint': 'Saat, 0 mematikannya',
  'device.editor.door.sensors': 'Sensor',
  'device.editor.door.sensors.hint':
    'Keadaan rehat sensor magnet dan butang keluar. Butang keluar didawai pada perkakasan, jadi ia dipaparkan sahaja.',
  'device.editor.door.exitButton': 'Butang keluar',
  'device.editor.door.onScreen': 'Ditunjuk pada skrin',
  'device.editor.door.onScreen.hint':
    'Menunjuk nama berguna semasa menyelesaikan pemetaan ID: skrin terminal menamakan orang yang ia fikir baru scan.',
  'device.editor.door.showName': 'Nama',
  'device.editor.door.showEmployeeNo': 'No. staf',
  'device.editor.door.showPicture': 'Gambar',
  'device.editor.door.masking': 'Penyamaran',
  'device.editor.door.masking.hint':
    'Dipaparkan sahaja. Mematikannya meletakkan nama penuh dan nombor staf pada skrin di koridor awam, jadi ia patut menjadi keputusan yang direkodkan dan bukan suis pada tab tetapan.',
  'device.editor.door.masking.on': 'Disamarkan',
  'device.editor.door.masking.off': 'Dipaparkan penuh',
  'device.editor.door.masking.unknown': 'Tidak dilaporkan',
  'device.editor.door.reader.unsupported':
    'Firmware ini tidak mendedahkan konfigurasi pembaca, jadi mod pengesahan mesti ditetapkan pada terminal itu sendiri.',
  /**
   * The two groups built on `AcsCfg`, where this server did not read the document.
   *
   * Different from the two above, which say the firmware has no such setting. Here the terminal
   * has it and nothing read it: a connector terminal, where this server holds no socket to the
   * unit, or an ISAPI row with no stored credential.
   *
   * It states that the switches would have read as off, because that is what they did before this
   * card was guarded — every value green and off, on a terminal whose health warning on the device
   * list could be saying remote verification is on.
   */
  'device.editor.door.acs.unread':
    'Tetapan ini tidak dibaca dari pelayan ini untuk terminal ini, jadi nilai sebenarnya tidak diketahui. Ia dipaparkan sebagai kad kosong dan bukan sebagai suis yang terbaca mati, kerana tetapan yang tidak pernah dibaca tetapi dipaparkan sebagai semasa lebih buruk daripada medan kosong. Semak pada terminal itu sendiri.',
  'device.editor.door.fingerprintLevel': 'Aras cap jari',
  /**
   * Not a 1-5 scale, and the hint says so.
   *
   * V4.38.0 accepts 3, 5, 6, 12 and 13. The control is built from the terminal's own
   * capability list, so the wording must not imply a range the numbers do not form.
   */
  'device.editor.door.fingerprintLevel.hint': 'Nilai yang terminal terima',
  'device.editor.door.unchanged': 'Kekalkan',
  'device.editor.door.group.remote': 'Pengesahan jauh',
  'device.editor.door.remote.on': 'Hidup',
  'device.editor.door.remote.off': 'Mati',
  'device.editor.door.remoteCheck': 'Perlukan kelulusan pelayan',
  'device.editor.door.remoteCheck.hint':
    'Bila hidup dengan saluran yang tidak dapat dihubungi, setiap pengesahan menunggu sepanjang timeout sebelum pintu terbuka.',
  'device.editor.door.remoteDetail': 'Butiran saluran',
  'device.editor.door.channel': 'Saluran',
  'device.editor.door.timeout': 'Timeout (saat)',
  'device.editor.door.remoteWarning':
    'Pengesahan jauh sedang hidup. Kalau salurannya tidak menjawab, timeout itu ditambah pada setiap scan — yang dirasai sebagai barisan di pintu setiap pagi.',
  'device.editor.door.group.behaviour': 'Kelakuan pintu',
  'device.editor.door.doorNo': 'Pintu {doorNo}',
  'device.editor.door.timing': 'Masa dan sensor',
  'device.editor.door.timing.hint':
    'Ditulis dengan baca-ubah-tulis: terminal mengurus ini sebagai satu objek penuh, jadi menghantar satu medan sahaja akan mengosongkan yang lain.',
  'device.editor.door.openDuration': 'Tempoh terbuka',
  'device.editor.door.openDuration.hint': 'Saat',
  'device.editor.door.magneticType': 'Sensor magnet',
  'device.editor.door.magneticType.alwaysClose': 'Biasanya tertutup',
  'device.editor.door.magneticType.alwaysOpen': 'Biasanya terbuka',
  'device.editor.door.param.unsupported':
    'Firmware ini tidak mendedahkan parameter pintu, jadi tempoh terbuka dan sensor mesti ditetapkan pada terminal itu sendiri.',
  'device.editor.door.remoteOpen': 'Buka pintu dari jauh',
  'device.editor.door.remoteOpen.hint':
    'Melepaskan kunci sekali, tanpa sesiapa memberikan kredensial. Satu baris audit direkodkan dengan nama anda.',
  'device.editor.door.open': 'Buka pintu sekarang',
  'device.editor.door.open.error': 'Gagal membuka pintu',
  'device.editor.door.opened': 'Pintu {doorNo} dibuka.',
  'device.editor.door.open.confirm.title': 'Buka pintu sekarang?',
  'device.editor.door.open.confirm.description': 'Terminal {name} akan melepaskan kuncinya.',
  'device.editor.door.open.confirm.body':
    'Ini membuka pintu fizikal tanpa sesiapa memberikan kredensial. Terminal merekod peristiwa pintu tetapi bukan siapa yang memintanya dari pelayar — baris audit sistem ini satu-satunya rekod itu.',
  'device.editor.door.group.display': 'Paparan dan bunyi',
  'device.editor.door.voicePrompt': 'Gesaan suara',
  'device.editor.door.voicePrompt.hint': 'Terminal bersuara pada setiap pengesahan.',
  'device.editor.door.apply': 'Simpan ke terminal',
  'device.editor.door.saved': '{count} tetapan ditulis ke terminal.',
  'device.editor.door.partial':
    '{applied} tetapan ditulis, tetapi sebahagian gagal: {failed}',
  'device.editor.door.hint':
    'Tiga kumpulan ditulis secara berasingan kepada tiga endpoint, jadi satu boleh berjaya sementara yang lain ditolak. Setiap perubahan direkodkan dalam log audit.',

  /**
   * Authentication modes we have words for.
   *
   * Partial on purpose. The option list comes from the terminal, so a firmware offering a
   * mode absent here still shows it using the device's own token — worse to read, but
   * truthful. Inventing wording for a mode nobody has seen would be worse.
   */
  'device.editor.verify.face': 'Muka sahaja',
  'device.editor.verify.face.hint': 'Paling laju, dan cukup untuk kebanyakan pintu dalaman.',
  'device.editor.verify.faceOrFp': 'Muka atau cap jari',
  'device.editor.verify.faceOrCard': 'Muka atau kad',
  'device.editor.verify.faceOrPw': 'Muka atau PIN',
  'device.editor.verify.faceOrFpOrCard': 'Muka, cap jari atau kad',
  'device.editor.verify.faceOrFpOrCardOrPw': 'Mana-mana satu: muka, cap jari, kad atau PIN',
  'device.editor.verify.faceOrFpOrCardOrPw.hint':
    'Paling longgar. Ini tetapan unit ujian — sesiapa yang tahu PIN boleh masuk tanpa biometrik.',
  'device.editor.verify.faceAndFp': 'Muka dan cap jari',
  'device.editor.verify.faceAndCard': 'Muka dan kad',
  'device.editor.verify.faceAndPw': 'Muka dan PIN',
  'device.editor.verify.cardAndPw': 'Kad dan PIN',
  'device.editor.verify.faceAndPw.hint':
    'Dua faktor. Menambah beberapa saat pada setiap kemasukan, jadi pertimbangkan barisan waktu pertukaran shift.',
  'device.editor.verify.card': 'Kad sahaja',
  'device.editor.verify.fp': 'Cap jari sahaja',
  'device.editor.verify.pw': 'PIN sahaja',
  'device.editor.verify.pw.hint':
    'Tiada biometrik. PIN boleh dikongsi, jadi kehadiran yang direkod hanya membuktikan nombor itu diketahui.',
  'device.editor.verify.cardOrPw': 'Kad atau PIN',

  // Tab Push
  'device.editor.push.title': 'Push dan ingest',
  'device.editor.push.subtitle':
    'Ke mana terminal menghantar peristiwa. Firmware ini ada tepat dua slot.',
  'device.editor.push.slot': 'Slot {slot}',
  'device.editor.push.set': 'Menjawab',
  'device.editor.push.empty': 'Kosong',
  'device.editor.push.empty.detail': 'Slot ini tidak dikonfigur. Di sini pelayan kedua akan duduk.',
  'device.editor.push.target': 'Sasaran',
  'device.editor.push.url': 'URL',
  'device.editor.push.format': 'Format',
  'device.editor.push.auth': 'Pengesahan',
  'device.editor.push.auth.hint':
    'Kata laluan tidak pernah dipulangkan dari terminal, jadi hanya kaedah dan nama pengguna dipaparkan.',
  'device.editor.push.auth.method': 'Kaedah',
  'device.editor.push.auth.user': 'Pengguna',
  'device.editor.push.heartbeat': 'Heartbeat',
  'device.editor.push.noAuth':
    'Slot ini menghantar tanpa pengesahan. Sesiapa yang boleh menghubungi endpoint ingest boleh menghantar punch palsu. Konfigur semula untuk membetulkannya.',
  'device.editor.push.release': 'Lepaskan slot',
  'device.editor.push.release.hint':
    'Terminal yang dipindahkan antara pelayan terus menghantar ke yang lama sehingga slotnya dilepaskan.',
  'device.editor.push.clear': 'Kosongkan slot',
  'device.editor.push.cleared': 'Slot {slot} dikosongkan.',
  'device.editor.push.group.configure': 'Konfigur slot',
  'device.editor.push.group.configure.subtitle':
    'Pengesahan sentiasa ditetapkan dari kredensial ingest pelayan — firmware lalai kepada tiada.',
  'device.editor.push.destination': 'Destinasi',
  'device.editor.push.destination.hint':
    'Alamat pelayan ini seperti yang terminal boleh menghubunginya, bukan localhost.',
  'device.editor.push.host': 'Hos',
  'device.editor.push.port': 'Port',
  'device.editor.push.slotCaption': 'Slot',
  'device.editor.push.path': 'Laluan ingest',
  'device.editor.push.path.hint': 'Mesti sepadan dengan laluan ingest pelayan ini.',
  'device.editor.push.configure': 'Tulis ke terminal',
  'device.editor.push.configured': 'Terminal kini menghantar ke {target}.',
  'device.editor.push.hint':
    'Push mempercepatkan kemasukan tetapi bukan sumber kebenaran: firmware tidak menyimpan baris gilir dan tidak mencuba semula, jadi tarikan berkala tetap berjalan sebagai jaring keselamatan.',
  /**
   * The Push tab for a terminal behind a connector.
   *
   * The connector writes the slot itself, because only it knows its own LAN address and the Digest
   * password its installer generated — and the terminal's own web page has no field for that
   * password, which is the first place somebody looks.
   */
  'device.editor.push.agent.group': 'Tuding ke connector',
  'device.editor.push.agent.group.subtitle':
    'Connector "{agent}" mengisi alamat LAN dan kata laluan Digestnya sendiri, jadi tiada apa untuk ditaip di sini. Halaman web terminal tidak memaparkan kata laluan itu langsung.',
  'device.editor.push.agent.destination.hint':
    'Seperti yang connector laporkan. Ia ditentukan semula semasa menulis, jadi alamat lama tidak tertulis kalau ia sudah berpindah.',
  'device.editor.push.agent.slot.aimed':
    'Slot {slot} sudah menuju ke connector ini, jadi kredensialnya diganti dan bukan slot kedua ditambah.',
  'device.editor.push.agent.slot.free':
    'Belum ada slot yang menuju ke connector ini, jadi slot kosong pertama dipilih.',
  'device.editor.push.agent.slot.full':
    'Kedua-dua slot sudah digunakan untuk pelayan lain. Slot yang dipilih akan ditimpa, jadi pastikan ia bukan pelayan yang masih diperlukan.',
  'device.editor.push.agent.action': 'Tulis melalui connector',
  'device.editor.push.agent.hint':
    'Dibariskan, bukan serta-merta: connector menulisnya pada tinjauan berikutnya, dan push terminal diterima sejak itu.',
  'device.editor.push.agent.queued':
    'Dibariskan untuk slot {slot}. Connector "{agent}" akan menulisnya pada tinjauan berikutnya.',

  // Tab Diagnostik
  'device.editor.diag.title': 'Diagnostik',
  'device.editor.diag.subtitle':
    'Apa yang terminal kata tentang dirinya, tanpa ditapis. Ini yang menjawab mengapa satu kawalan pada tab lain dimatikan.',
  'device.editor.diag.group.cursor': 'Kursor dan penghantaran',
  'device.editor.diag.cursor': 'Kedudukan kursor',
  'device.editor.diag.cursor.hint':
    'Berpaut pada nombor siri, bukan cap masa — siri bertahan selepas jam dibetulkan, dan membetulkan jam ini memang dijangka.',
  'device.editor.diag.lastSerial': 'Siri terakhir',
  'device.editor.diag.lastSync': 'Tarikan terakhir',
  'device.editor.diag.lastPush': 'Push terakhir',
  'device.editor.diag.recovered': 'Dipulih tarikan',
  'device.editor.diag.recoveredNote':
    'Tarikan menemui {count} peristiwa yang push tidak pernah hantar. Nombor yang meningkat bermakna notifikasi push sedang hilang — peristiwa masih sampai, cuma lewat.',
  'device.editor.diag.group.acs': 'AcsCfg penuh',
  'device.editor.diag.group.acs.subtitle':
    'Pemeriksaan kesihatan membaca objek ini dan menyimpan satu bendera daripadanya. Selebihnya dipaparkan di sini supaya perubahan firmware boleh didiagnos tanpa lawatan tapak.',
  'device.editor.diag.group.capabilities': 'Dokumen keupayaan',
  'device.editor.diag.group.capabilities.subtitle':
    'Senarai pilihan pada tab lain dibina daripada dokumen ini. Entri kosong menerangkan mengapa kawalan berkaitan dimatikan.',
  'device.editor.diag.none': 'Tidak dilaporkan.',
  'device.editor.diag.unsupported': 'Tidak disokong pada firmware ini.',
  'device.editor.diag.noCapabilities': 'Terminal tidak menjawab sebarang dokumen keupayaan.',

  /**
   * Restart.
   *
   * Last group on the last tab. The wording carries both halves of what somebody needs
   * before pressing it: the door stops working for a minute or two, and no attendance is
   * lost. Only stating the first would make it read as dangerous in a way it is not, and
   * only stating the second would hide the part that matters at shift change.
   */
  'device.editor.reboot.group': 'Restart terminal',
  'device.editor.reboot.group.subtitle':
    'Satu-satunya kawalan di skrin ini yang mengeluarkan pintu dari perkhidmatan.',
  'device.editor.reboot.disruptive': 'Mengganggu',
  'device.editor.reboot.action': 'Restart dari jauh',
  'device.editor.reboot.action.hint':
    'Guna ini selepas menukar tetapan yang terminal abaikan, atau bila unit menjawab tetapi berkelakuan pelik. Satu baris audit direkodkan dengan nama anda.',
  'device.editor.reboot': 'Restart terminal',
  'device.editor.reboot.sent':
    '{name} sedang restart. Ia tidak akan menjawab selama satu hingga dua minit — tekan Periksa selepas itu untuk mengesahkan ia kembali.',
  /**
   * The same press, on a terminal reached through a connector, where nothing has been sent yet.
   *
   * `lifecycle.reboot()` on `AgentProxyDriver` only enqueues: the connector collects the command on
   * its next poll, so the reply carries `pending: true` and the unit is still running. Reporting
   * `reboot.sent` there told an operator the door was out of service while it was still verifying
   * people — and the next thing they do is press Periksa, get an answer, and read it as the restart
   * having failed.
   *
   * A second full sentence rather than a swappable verb in the one above, for the reason
   * `device.saved.*` is four whole labels: "dibariskan" and "sedang restart" are not words that
   * exchange inside one frame in every language, and the queued case has a consequence the other
   * does not — wait, then probe.
   */
  'device.editor.reboot.queued':
    '{name} dicapai melalui connector, jadi arahan restart dibariskan dan belum dihantar. Terminal restart selepas connector mengutipnya — biasanya dalam satu minit. Tekan Periksa selepas itu untuk mengesahkan ia kembali.',
  'device.editor.reboot.error': 'Gagal menghantar arahan restart',
  'device.editor.reboot.confirm.title': 'Restart {name}?',
  'device.editor.reboot.confirm.description':
    'Terminal akan berhenti menjawab sepenuhnya sementara ia dihidupkan semula.',
  'device.editor.reboot.confirm.consequence':
    'Pintu ini tidak akan mengesahkan sesiapa selama satu hingga dua minit. Sesiapa yang berdiri di depannya dalam tempoh itu tidak boleh masuk dan scan mereka tidak akan direkod. Jangan lakukan ini pada waktu pertukaran shift.',
  'device.editor.reboot.confirm.safe':
    'Kehadiran yang sudah direkod tidak hilang. Peristiwa disimpan pada terminal terhadap nombor siri yang menaik, dan tarikan berkala mengambil semula apa-apa yang push terlepas semasa ia mati.',
  'device.editor.reboot.confirm.submit': 'Ya, restart sekarang',

  /**
   * Why a terminal behind a connector shows no live readings.
   *
   * One note, and deliberately not an error. The editor used to fire each tab's read anyway, get
   * a 409 back, and render it through `Feedback` — so a healthy site read as six red strips, one
   * per tab, all saying the same structural thing. Nothing had failed, and red on six tabs sends
   * somebody looking for a hardware fault.
   *
   * It names where the values actually are, because the operator came here to see them.
   */
  /**
   * Rewritten once the connector began reporting.
   *
   * It used to say these values could not be shown at all, which was true when nothing collected
   * them. Leaving that wording after the data arrived would have been worse than the original
   * problem: a screen full of real settings with a note above it saying they are unavailable.
   */
  'device.editor.viaAgent.read':
    'Terminal ini dilayan oleh connector "{agent}", jadi nilai di bawah datang dari sapuan terakhir connector dan bukan bacaan langsung. Cap masa di atas menyatakan bila ia diambil.',
  'device.editor.viaAgent.write':
    'Perubahan dibariskan dan bukan dipakai serta-merta — connector mengutipnya pada tinjauan berikutnya, jadi skrin berkata "dibariskan" dan bukan "siap".',
  /** Shown when the values are real but have stopped refreshing, which is its own state. */
  'device.editor.viaAgent.stale':
    'Sapuan terbaharu gagal: {reason}. Nilai di bawah ialah yang terakhir berjaya dibaca, jadi ia mungkin sudah tidak sepadan dengan terminal.',
  /*
   * `device.editor.viaAgent.disabled` was here, and is gone.
   *
   * It was the tooltip on controls this screen disabled wholesale for a connector terminal. Those
   * controls now work: reads answer from the connector's report and writes are queued. The three
   * that genuinely stay refused — setting the clock by hand, releasing the door, setting the push
   * target — carry their own reason from `DriverCapabilities.unavailable`, written per operation in
   * `agent-proxy.ts`, which is more specific than one shared sentence could be.
   *
   * Per-operation disabling of those three is not built: pressing them answers 409 with that
   * reason. Worth doing, and named here so the next person knows it is a gap rather than an
   * oversight.
   */

  /**
   * Who reaches this terminal, chosen per device.
   *
   * `CONNECTOR_MODE` looks like it answers this and does not: one installation serves a direct
   * site and several connector sites at once, so a global switch would be wrong for most of the
   * terminals it governed. It survives only as the default for newly added devices.
   */
  'device.editor.field.agent': 'Dicapai melalui',
  'device.editor.field.agent.direct': 'Pelayan ini terus (LAN)',
  'device.editor.field.agent.hint':
    'Pilih connector untuk terminal yang pelayan ini tidak boleh hubungi terus. Bacaan langsung berhenti berfungsi selepas itu — status dan jam datang dari laporan connector — dan tulisan dibariskan dan bukan serta-merta.',
  /*
   * No `device.editor.field.agent.isapiOnly` any more.
   *
   * It said a connector drives Hikvision ISAPI only, which was true until 0.3.0 and is now the
   * opposite of the point: one build answers both delivery paths, and a ZKTeco terminal behind a
   * connector is the arrangement that keeps it off the internet entirely. The control is offered
   * for every protocol, so there is nothing left for the sentence to explain.
   *
   * What replaced it is a comparison rather than a rule in the form: the connector reports which
   * protocols its build drives, and `agent.mismatch.note` names any terminal assigned to a build
   * that cannot. That stays correct for a protocol added later, which a sentence naming one vendor
   * could not.
   */

  // -------------------------------------------------------------------------
  // Tetapan › Senarai Peranti › Connector
  //
  // The machines that reach terminals this server cannot route to. A separate group from
  // `device.*` because the subject is different: one is a clock and a face library, the other is
  // a firewall rule and an installer command.
  // -------------------------------------------------------------------------
  'agent.tab': 'Connector',
  'agent.count': '{count} connector',
  'agent.subtitle':
    'Mesin di tapak yang menghubungi pelayan ini. Semuanya dimulakan oleh connector — tapak menerbitkan satu peraturan firewall keluar dan tiada satu pun masuk.',
  'agent.add': 'Tambah Connector',
  'agent.search': 'Cari nama connector…',
  'agent.empty':
    'Belum ada connector. Tambah satu untuk tapak yang pelayan ini tidak boleh hubungi terus.',
  'agent.error.load': 'Gagal memuatkan connector',
  'agent.error.create': 'Gagal mencipta connector',
  'agent.error.reissue': 'Gagal menjana token pendaftaran',

  /**
   * What a connector is, said where somebody is creating one.
   *
   * Replaces a line that said it drives Hikvision ISAPI only. That is no longer true, and the
   * sentence was also the wrong shape: it stated a rule the form was enforcing, where the real
   * arrangement is that the build reports what it drives and the screen compares. So this says what
   * a connector is for, and the comparison says when one is wrong.
   */
  'agent.note.protocols':
    'Satu connector melayan kedua-dua Hikvision ISAPI dan ZKTeco TA Push, jadi satu tapak bercampur ialah satu connector. Selepas ia mendaftar, tab ini menamakan mana-mana terminal yang ditugaskan kepada binaan yang tidak boleh memandunya.',

  'agent.column.name': 'Nama tapak',
  'agent.column.devices': 'Terminal',
  'agent.column.queued': 'Dalam giliran',
  'agent.row.backlog': '{count} scan belum sampai',
  'agent.detail.backlog': 'Scan masih di tapak',
  'agent.detail.backlog.unknown': 'Belum dilaporkan',
  'agent.detail.backlog.none': 'Tiada — semua sudah sampai',
  'agent.detail.backlog.held': '{count} scan, yang tertua {minutes} minit lalu',
  'agent.column.version': 'Binaan',
  'agent.column.address': 'Alamat LAN',
  'agent.column.seen': 'Dilihat',

  /**
   * Three states, not a boolean.
   *
   * An install nobody finished and a credential somebody withdrew need different actions from
   * whoever reads this, and neither is the same as working.
   */
  'agent.status.pending': 'BELUM DAFTAR',
  'agent.status.active': 'AKTIF',
  'agent.status.revoked': 'DIBATALKAN',
  'agent.status.silent': 'TIDAK MELAPOR',

  'agent.row.neverSeen': 'belum pernah',
  'agent.row.noAddress': 'belum dilaporkan',
  'agent.row.reissue': 'Jana token pendaftaran baharu',
  'agent.row.revoke': 'Tarik kredensial connector',
  'agent.row.revokeBlocked':
    'Tidak boleh ditarik: {count} terminal masih ditugaskan. Pindahkan ke connector lain atau ke mod LAN dahulu.',
  'agent.row.delete': 'Buang connector',
  /**
   * Two reasons, not one, because they call for different actions.
   *
   * Terminals attached means move them; still active means withdraw the credential first. A
   * single "cannot be deleted" would leave the operator guessing which of the two applies.
   */
  'agent.row.deleteBlocked.devices':
    'Tidak boleh dibuang: {count} terminal masih ditugaskan. Pindahkan ke connector lain atau ke mod LAN dahulu.',
  'agent.row.deleteBlocked.active':
    'Tarik kredensial dahulu. Connector yang masih aktif bermakna ada mesin di tapak yang sedang menghubungi pelayan ini.',

  /**
   * The distinction this screen exists to make.
   *
   * A terminal behind a connector that never enrolled is not a broken terminal, but it reports
   * exactly like one — offline, nothing arriving. Without this line somebody drives to a hospital
   * to inspect a unit that is working perfectly.
   */
  'agent.pending.note':
    'Connector yang belum mendaftar bermakna pemasang belum pernah dijalankan di tapak itu. Terminal yang ditugaskan kepadanya tidak akan melaporkan apa-apa sampai ia mendaftar — itu bukan terminal rosak.',

  'agent.dialog.new': 'Connector baharu',
  'agent.dialog.new.description':
    'Mencipta connector dan mengeluarkan token pendaftarannya. Token itu dipaparkan sekali sahaja.',
  'agent.dialog.name': 'Nama tapak',
  'agent.dialog.name.hint':
    'Tempat mesin ini dipasang — hospital, klinik, atau blok. Nama ini muncul dalam setiap baris log bagi tapak itu, jadi dua nama yang berbeza satu aksara ialah cara terminal ditugaskan ke tapak yang salah.',
  'agent.dialog.submit': 'Cipta & jana token',
  'agent.created': 'Connector "{name}" dicipta.',

  'agent.reveal.title': 'Arahan pemasangan connector',
  'agent.reveal.label': 'Jalankan ini sebagai root pada mesin di tapak',
  /**
   * Two facts in one strip, and both change what the reader does next.
   *
   * Single-use because it is pasted into a shell command, which puts it in the history of a
   * machine that may sit in a corridor; expiring because a token found there next week must
   * already be worthless.
   */
  'agent.reveal.note':
    'Ini satu-satunya kali token ini dipaparkan. Ia sekali guna dan luput dalam {minutes} minit — kalau terlepas, jana yang baharu dari senarai.',
  'agent.reveal.hint':
    'Pemasang menukar token ini dengan kredensial kerja semasa pendaftaran. Kredensial itu ditulis ke {path} pada mesin tapak dan tidak pernah dipaparkan di sini.',

  'agent.reissue.title': 'Token pendaftaran baharu',
  /**
   * Says what is *not* happening, because that is the part that would stop a site collecting.
   *
   * Reissuing does not clear the working credential, so the connector already on site keeps
   * reporting attendance for however long it takes somebody to drive there.
   */
  'agent.reissue.note':
    'Connector yang sedang berjalan di tapak itu terus melaporkan kehadiran sampai pemasangan baharu mendaftar. Tiada apa dibatalkan sekarang.',

  'agent.revoke.title': 'Tarik kredensial "{name}"?',
  'agent.revoke.description':
    'Connector itu berhenti dapat menghantar kehadiran serta-merta. Pelayan ini tidak akan menghubungi terminal di tapak itu sendiri, jadi tapak itu berhenti merekod sampai connector dipasang semula.',
  'agent.revoke.submit': 'Ya, tarik kredensial',
  'agent.revoked': 'Kredensial "{name}" ditarik.',

  'agent.delete.title': 'Buang connector "{name}"?',
  /**
   * States what is lost, and it is little — which is the useful thing to say.
   *
   * A terminal cannot be deleted because scan history references it. A connector holds no
   * history: it is transport, and once no terminal points at it the row records nothing that
   * anything else needs. Saying so stops somebody keeping dead rows out of caution.
   */
  'agent.delete.description':
    'Baris ini tidak memegang sejarah — connector ialah pengangkut, dan tiada kehadiran merujuk kepadanya. Yang hilang ialah namanya dan bila ia terakhir dilihat. Untuk memasang tapak itu semula, cipta connector baharu.',
  'agent.delete.submit': 'Ya, buang',
  'agent.deleted': 'Connector "{name}" dibuang.',

  // -------------------------------------------------------------------------
  // Butiran connector, dan kemas kini sendiri
  // -------------------------------------------------------------------------
  'agent.row.view': 'Lihat butiran connector',
  'agent.detail.title': 'Butiran connector',
  'agent.detail.subtitle':
    'Apa yang connector ini laporkan tentang dirinya, dan sama ada ia menjalankan binaan terkini.',

  /*
   * No group headings here, and two were written before being removed.
   *
   * The dialog holds eight rows. Splitting them under `Binaan` and `Kebolehcapaian` would put more
   * headings on screen than it saved anybody reading, and a heading over two rows reads as a
   * section somebody forgot to fill.
   */
  'agent.detail.reported': 'Dilaporkan oleh connector',
  'agent.detail.target': 'Pemasangan ini akan pasang',
  /**
   * Three states, and `unknown` is not a softer `outdated`.
   *
   * A connector that has never reported a version has never checked in, so offering to update it
   * would send somebody to fix the wrong thing — the installer has not run, or it cannot reach the
   * cloud at all.
   */
  'agent.build.current': 'TERKINI',
  'agent.build.outdated': 'LAPUK',
  'agent.build.unknown': 'BELUM DILAPORKAN',

  'agent.detail.lan': 'Terminal menghantar ke',
  'agent.detail.publicAddress': 'Alamat awam terakhir',
  'agent.detail.enrolled': 'Didaftar',
  'agent.detail.lastSeen': 'Dilihat',
  'agent.detail.devices': 'Terminal dilayan',
  'agent.detail.queued': 'Arahan dalam giliran',

  /**
   * What the running build says it can drive.
   *
   * Three states, and `unreported` is not a softer `none`. A connector on code before 0.3.0 sends
   * nothing, so "tiada" there would read as a site that cannot drive anything — a broken
   * installation rather than an old one, which sends somebody to the wrong repair.
   *
   * `unknown` is for a protocol this screen has no name for, which happens when the connector is
   * newer than the cloud. The code is shown rather than hidden, because it is what the devices
   * screen stores and what somebody will search for.
   */
  'agent.detail.protocols': 'Protokol dipandu',
  'agent.detail.protocols.unreported':
    'belum dilaporkan — binaan sebelum 0.3.0 tidak melaporkannya',
  'agent.detail.protocols.none': 'tiada',
  'agent.detail.protocols.unknown': '{protocol}',

  /**
   * A terminal assigned to a connector whose build has no driver for it.
   *
   * States the symptom, because the symptom is indistinguishable from hardware failure: the
   * connector leaves the terminal off its roster, so its pushes are discarded as coming from a unit
   * it does not serve, and the devices screen shows it offline. Somebody would drive to the site to
   * inspect a terminal that is working.
   */
  'agent.mismatch.note':
    '{count} terminal di tapak ini menggunakan protokol yang binaan connector itu tidak boleh pandu: {terminals}. Terminal itu tidak akan melaporkan apa-apa dan akan kelihatan offline — itu bukan terminal rosak. Kemas kini connector, atau pindahkan terminal itu.',
  'agent.detail.never': 'belum pernah',

  'agent.update.action': 'Kemas kini connector',
  /**
   * On the disabled button, so the reason is read at the moment somebody reaches for it.
   *
   * Three reasons because three things stop it, and they need different responses: nothing to do,
   * nothing installed yet, or an attempt already waiting.
   */
  'agent.update.disabled.current':
    'Sudah pada binaan {version}, iaitu yang pemasangan ini akan pasang.',
  'agent.update.disabled.unknown':
    'Connector ini belum melaporkan binaannya, jadi tiada apa untuk dibandingkan. Jalankan pemasang di tapak itu dahulu.',
  'agent.update.disabled.pending': 'Permintaan sudah menunggu untuk dikutip.',
  /**
   * What actually happens, stated because none of it is instant and the screen would otherwise look
   * broken while it works.
   */
  'agent.update.note':
    'Connector mengutip permintaan ini pada heartbeat berikutnya, membina kod baharu, kemudian keluar supaya systemd memulakannya semula. Tiada port masuk dibuka dan tiada akses root diperlukan. Kalau bina gagal, ia kekal pada kod lama dan melaporkan sebabnya di sini.',
  'agent.update.requested': 'Kemas kini diminta. Connector akan mengutipnya pada heartbeat berikutnya.',
  'agent.update.pending': 'Permintaan kemas kini menunggu sejak {time}.',
  /**
   * `{reason}` is one of the stage labels below, followed on screen by what git or npm printed. A
   * connector before 0.2.2 sent a sentence of its own instead, which is shown as written.
   */
  'agent.update.failed': 'Kemas kini terakhir gagal {time}: {reason}',
  /**
   * Where a self-update stopped, one per stage the connector reports (`AGENT_UPDATE_STAGES`).
   *
   * Each states what the site is left running, because that is the question after "did it work".
   * Every stage but `install` leaves the old code running and safe to restart. `install` does not,
   * and says so in capitals: `npm ci` deleted `node_modules` before it failed.
   */
  'agent.update.stage.preflight':
    'Servis connector tidak boleh menulis ke tempat yang kemas kini perlukan, jadi ia kekal pada kod lama. Benarkannya dalam unit systemd (ReadWritePaths dan HOME), kemudian cuba lagi.',
  'agent.update.stage.fetch': 'Kod baharu tidak dapat diambil, jadi connector kekal pada kod lama.',
  'agent.update.stage.source':
    'Kod terkini dalam repositori bukan binaan yang cloud minta, jadi tiada apa dibina. Biasanya cloud belum dikemas kini ke commit yang sama.',
  'agent.update.stage.space':
    'Ruang cakera tidak cukup untuk memasang kebergantungan, jadi connector kekal pada kod lama. Kosongkan ruang pada mesin itu, kemudian cuba lagi.',
  'agent.update.stage.install':
    'Pemasangan kebergantungan gagal. Connector masih berjalan pada kod lama tetapi TIDAK boleh dimulakan semula sampai ia dibetulkan dengan tangan.',
  'agent.update.stage.packages': 'Bina pakej gagal, jadi connector kekal pada kod lama.',
  'agent.update.stage.build': 'Bina connector gagal, jadi ia kekal pada kod lama.',
  'agent.update.stage.entry':
    'Bina selesai tetapi titik masuk connector tiada, jadi restart dibatalkan dan ia kekal pada kod lama.',
  'agent.error.update': 'Gagal meminta kemas kini',

  // -------------------------------------------------------------------------
  // Tetapan › Integrasi › Token API
  // -------------------------------------------------------------------------
  'token.rotate.title': 'Putar token "{name}"?',
  'token.rotate.body':
    'Token baharu dikeluarkan dengan skop yang sama dan dipaparkan sekali sahaja. {prefix} terus berfungsi selama {hours} jam lagi, kemudian ditolak.',
  'token.rotate.submit': 'Putar token',
  'token.revoke.title': 'Batalkan token "{name}"?',
  'token.revoke.body':
    'Setiap integrasi yang memegang {prefix} ditolak pada permintaan seterusnya. Pembatalan tidak boleh diundur — keluarkan token baharu jika integrasi itu masih diperlukan.',
  'token.revoke.submit': 'Batalkan token',
  'token.create.days': 'Sah selama (hari)',
  'token.subtitle':
    'Satu token untuk satu integrasi. Nilainya dipaparkan sekali sahaja semasa dikeluarkan.',
  'token.action.new': 'Token Baharu',
  'token.search': 'Cari nama atau prefiks…',
  'token.empty': 'Tiada token. Keluarkan satu bila ada integrasi yang perlu membaca data ini.',

  'token.error.load': 'Gagal memuatkan token',
  'token.error.create': 'Gagal mencipta token',
  'token.notice.revoked': '{prefix} dibatalkan. Permintaan seterusnya dengan token itu ditolak.',
  'token.notice.removed': '{prefix} dibuang.',

  'token.hashNote':
    'Disimpan sebagai hash SHA-256, jadi dump pangkalan data tidak menyerahkan akses API dan nilainya tidak boleh dibaca semula walaupun oleh administrator. Kalau satu token hilang, {rotate} — itu sebabnya putaran ada sebagai tindakan sendiri.',
  'token.hashNote.rotate': 'putarkannya',

  'token.column.name': 'Nama',
  'token.column.scopes': 'Skop',
  'token.column.lastUsed': 'Guna terakhir',
  'token.column.expires': 'Luput',
  'token.row.neverUsed': 'Belum digunakan',
  'token.row.noExpiry': 'Tanpa luput',
  'token.row.rotate': 'Putar token — ganti baharu, yang lama sah dalam tempoh rahmat',
  'token.row.rotate.blocked': 'Hanya token aktif boleh diputar',
  'token.row.revoke': 'Batalkan token — berkuat kuasa serta-merta',
  'token.row.revoke.done': 'Token ini sudah dibatalkan',
  'token.row.remove': 'Buang baris token',
  'token.row.remove.blocked': 'Batalkan dahulu sebelum boleh dibuang',
  'token.row.expand': 'butiran token',

  'token.detail.requests': 'Jumlah permintaan',
  'token.detail.lastIp': 'Alamat terakhir',
  'token.detail.rate': 'Kadar minit ini',
  'token.detail.rate.none': 'Tiada permintaan',
  'token.detail.rate.count': '{count} permintaan',
  'token.detail.rotatedAt': 'Diputar pada',
  'token.detail.rotatedTo': 'Diganti oleh',
  'token.detail.graceEnds': 'Tempoh rahmat tamat',
  'token.detail.revokedAt': 'Dibatalkan',
  'token.detail.scopes': 'Skop',

  'token.reveal.new': 'Token API baharu',
  'token.reveal.rotated': 'Token pengganti',
  'token.reveal.label': 'Token',
  'token.reveal.note.new':
    'Ini satu-satunya kali nilai ini dipaparkan. Tiada endpoint memulangkannya semula.',
  'token.reveal.note.rotated':
    'Token lama masih sah dalam tempoh rahmat. Kemas kini integrasi anda sebelum ia tamat.',
  'token.reveal.note.rotated.until':
    'Token lama masih sah sehingga {until}. Kemas kini integrasi anda sebelum masa itu — selepas itu ia ditolak.',
  'token.reveal.hint': 'Hantar sebagai {bearer} atau {apiKey}.',

  'token.remove.title': 'Buang token "{name}"?',
  'token.remove.body':
    'Token ini sudah dibatalkan, jadi tiada integrasi yang masih boleh menggunakannya. Membuang barisnya menghilangkan rekod apa yang dibenarkannya, sedangkan log aktiviti masih merujuk prefiks {prefix}.',

  'token.create.title': 'Token API baharu',
  'token.create.description': 'Skop hanya baca. Tiada skop tulis ditawarkan.',
  'token.create.submit': 'Keluarkan token',
  'token.create.name': 'Nama',
  'token.create.name.hint':
    'Untuk siapa token ini. Nama yang jelas adalah satu-satunya cara mengetahui apa yang rosak bila anda membatalkannya.',
  'token.create.name.placeholder': 'cth. Portal HR — bacaan kehadiran',
  'token.create.validity.hint':
    'Token tanpa luput kekal sah sampai ia dibatalkan secara manual, termasuk selepas orang yang mengeluarkannya bertukar tugas.',
  'token.create.neverExpires': 'Tanpa tarikh luput',
  'token.create.scopes.chosen': '{count} dipilih',
  'token.create.scopes.note':
    'Hanya {view} dan {export} ditawarkan. Skop tulis akan membenarkan token mengubah kehadiran tanpa seorang pun dilampirkan pada perubahan itu, dan jejak audit dibina atas sentiasa ada seorang.',
  /** The scope catalogue arrives as a screen key plus a bare action; the dash is here. */
  'token.scope.label': '{screen} — {action}',


  // -------------------------------------------------------------------------
  // Tetapan › Integrasi
  // -------------------------------------------------------------------------
  'integration.title': 'Integrasi',
  'integration.subtitle':
    'Saluran keluar untuk notifikasi dan akses luar. Kredensial disulitkan sebelum disimpan dan tidak pernah dipaparkan semula.',
  'integration.tabs.aria': 'Saluran integrasi',
  'integration.tab.email': 'Emel',
  'integration.tab.sms': 'SMS',
  'integration.tab.telegram': 'Telegram',
  'security.twoFactor.without': 'Akaun admin aktif tanpa 2FA',
  'security.range': 'Antara {min} dan {max}. Nilai asal: {value}.',
  'api.enable': 'Aktifkan API awam',
  'integration.tab.webhooks': 'Webhook',
  'integration.tab.tokens': 'Token API',
  'integration.tab.access': 'API',
  'integration.tab.security': 'Keselamatan',
  'integration.tab.holidays': 'Cuti Umum',
  'integration.notice.saved': 'Tetapan integrasi disimpan.',

  /** Stated once above the tabs: it is a property of the deployment, not of a channel. */
  'integration.lan.note':
    '{emphasis} Semua saluran di bawah memerlukan internet. Pemasangan LAN direka supaya kehadiran terus berfungsi bila talian terputus — anggap saluran ini sebagai tambahan, bukan sesuatu yang boleh diharapkan. Perekodan kehadiran sendiri tidak bergantung padanya.',
  'integration.lan.note.emphasis': 'Mod semasa: direct (LAN).',

  'integration.holiday.title': 'Cuti Umum',
  'integration.holiday.subtitle':
    'Cuti kebangsaan dan negeri yang digunakan oleh pengiraan cuti, serta tarikh khusus organisasi.',
  'integration.holiday.never': 'Belum pernah disync',
  'integration.holiday.enabled': 'Aktifkan cuti umum',
  'integration.holiday.enabled.hint':
    'Bila dimatikan, cuti umum tidak lagi dianggap hari cuti dalam pengiraan cuti. Hari rehat mingguan tetap terpakai.',
  'integration.holiday.autoSync': 'Auto-sync',
  'integration.holiday.autoSync.hint':
    'Menyegarkan senarai mengikut selang di bawah. Mematikannya membiarkan senarai sebagaimana adanya — ia tidak sama dengan mematikan cuti umum.',
  'integration.holiday.year': 'Tahun sync berjadual',
  'integration.holiday.year.hint':
    'Tahun yang auto-sync akan tarik. Butang Sync di bawah menggunakan tahun yang sedang dipapar, bukan yang ini.',
  'integration.holiday.cache': 'Segarkan setiap',
  'integration.holiday.cache.hint': 'Minit. 1440 bersamaan sehari. Sifar bermaksud setiap kali.',

  'integration.holiday.offices': 'Negeri tempat organisasi beroperasi',
  'integration.holiday.offices.count': '{count} daripada 16 dipilih',
  'integration.holiday.offices.note':
    'Tandakan setiap negeri yang organisasi ini ada pejabat. Sync menarik senarai bagi negeri-negeri ini dalam satu pusingan, dan hari yang disambut di lebih satu negeri disenaraikan sebagai kebangsaan.',
  'integration.holiday.offices.warning':
    'Hanya hari yang digazet oleh negeri yang ditanda akan ditulis. Ini penting: senarai "kebangsaan" pustaka itu termasuk Deepavali dan Hari Nuzul Al-Quran, yang Sarawak tidak gazet — menulisnya akan menjadikan dua hari bekerja setahun berhenti dikira sebagai hari bekerja dalam jadual yang dibahagi oleh payroll.',

  'integration.holiday.managed':
    'Cuti khusus organisasi — hari tutup, hari ganti — ditambah di {link}. Sync tidak sekali-kali menyentuhnya.',
  'integration.holiday.managed.link': 'Jadual › Cuti Umum',

  /*
    No year in it. The year dropdown sits immediately to the left of this button and is the year it
    syncs, so the number would be said twice — and a wrapped two-line button label reads as broken.
  */
  'integration.holiday.sync': 'Sync',
  'integration.holiday.synced': '{count} hari cuti disync untuk {year}.',
  'integration.holiday.dirty':
    'Simpan senarai negeri dahulu. Sync menyimpan cuti terhadap senarai yang disimpan, bukan tanda pada skrin.',
  'integration.holiday.error.list': 'Gagal memuatkan senarai cuti',
  'integration.holiday.error.sync': 'Sync cuti gagal',

  'integration.holiday.list.title': 'Cuti dalam {year} — {count} hari',
  'integration.holiday.list.hidden':
    '{count} lagi hari milik negeri yang tiada pejabat di sini, disembunyikan.',
  'integration.holiday.list.empty': 'Tiada cuti untuk tahun ini. Tekan Sync untuk menariknya.',
  'integration.holiday.list.year': 'Tahun dipapar',
  'integration.holiday.list.scope': 'Skop senarai',
  'integration.holiday.list.scope.offices': 'Pejabat kita',
  'integration.holiday.list.scope.all': 'Semua negeri',

  'integration.holiday.column.date': 'Tarikh',
  'integration.holiday.column.day': 'Hari',
  'integration.holiday.column.name': 'Cuti',
  'integration.holiday.column.type': 'Jenis',
  'integration.holiday.column.states': 'Negeri',
  'integration.holiday.type.national': 'Kebangsaan',
  'integration.holiday.type.state': 'Negeri',
  'integration.holiday.type.company': 'Organisasi',
  'integration.holiday.allStates': 'Semua pejabat',

  'integration.holiday.timezone': 'Zon waktu pengiraan: {timezone}',

  // -------------------------------------------------------------------------
  // Tetapan › Integrasi › API & Webhook
  // -------------------------------------------------------------------------
  'api.error.load': 'Gagal memuatkan konfigurasi API',
  'api.notice.saved.on': 'Konfigurasi disimpan. API awam kini menjawab permintaan.',
  'api.notice.saved.off':
    'Konfigurasi disimpan. API awam dimatikan — setiap endpointnya menjawab 404.',

  'api.wideOpen':
    'Gabungan ini {emphasis}: dihidupkan, tiada token diperlukan, dan tiada senarai putih IP bermakna keseluruhan direktori staf terbuka kepada apa-apa yang boleh menghubungi port ini. Hidupkan “Perlukan token”, atau hadkan kepada alamat tertentu.',
  'api.wideOpen.emphasis': 'tidak akan disimpan',

  'api.access.group': 'Akses',
  'api.access.note':
    'Bila dimatikan, setiap endpoint menjawab {code} dan bukan 403. Endpoint yang mengaku ia wujud adalah endpoint yang berbaloi dicuba lagi dengan senarai perkataan yang lebih panjang.',
  'api.requireToken': 'Perlukan token',
  'api.requireToken.hint':
    'Tanpa ini sesiapa yang boleh menghubungi port ini boleh membaca. Hanya berpatutan di belakang senarai putih IP pada VLAN terpencil.',
  'api.requireToken.switch': 'Setiap permintaan mesti membawa token',
  'api.logRequests': 'Log setiap permintaan',
  'api.logRequests.hint':
    'Penolakan sentiasa dilog walaupun ini dimatikan — tetapan ini hanya mengawal bunyi trafik yang berjaya.',
  'api.logRequests.switch': 'Rekod permintaan yang berjaya',
  'api.baseUrl': 'Alamat asas',
  'api.baseUrl.hint': 'Laluan yang pemanggil patut tuju.',

  'api.endpoints.group': 'Endpoint Tersedia',
  'api.endpoints.subtitle': 'Baca-sahaja, dan kecil dengan sengaja.',
  'api.endpoints.privacy':
    'Nombor kad pengenalan, telefon, emel dan sebab cuti tidak dihantar: itu data peribadi tanpa tujuan yang dinyatakan di sini.',
  /**
   * One endpoint's requirement is prose rather than a scope name, so the route sends this
   * key beside the literal scopes. The others are stored values an operator matches
   * character for character and are not translated.
   */
  'api.scope.anyToken': 'mana-mana token sah',

  'api.rate.group': 'Had Kadar & Penapis IP',
  'api.rate.subtitle': 'Dikira per token di mana ada token, per alamat kalau tidak.',
  'api.rate.enable': 'Hadkan kadar permintaan',
  'api.rate.perMinute': 'Permintaan per minit',
  'api.rate.perMinute.hint':
    'Satu integrasi yang bising tidak boleh menghabiskan peruntukan yang lain, sebab kiraan diikat pada token dan bukan pada alamat.',
  'api.rate.perMinute.unit': 'per minit',
  'api.whitelist': 'Senarai putih IP',
  'api.whitelist.hint':
    'Satu alamat atau CIDR per baris, IPv4 atau IPv6. Kosong bermakna tiada sekatan alamat.',
  'api.whitelist.count':
    '{count} entri. Alamat di luar senarai ini menerima 404, bukan 403 — alamat yang tidak dibenarkan tidak patut belajar endpoint itu wujud.',

  'api.cors.group': 'CORS',
  'api.cors.subtitle': 'Origin yang dibenarkan memanggil dari dalam penyemak imbas.',
  'api.cors.note':
    'CORS dikuatkuasakan oleh {browser}, bukan oleh pelayan ini. Ia menyekat halaman yang berjalan dalam penyemak imbas seseorang dan tidak melakukan apa-apa kepada pemanggil pelayan-ke-pelayan. Ini {notAccessControl} — token dan senarai putih IP di atas itulah kawalannya.',
  'api.cors.note.browser': 'penyemak imbas',
  'api.cors.note.notAccessControl': 'bukan kawalan akses',
  'api.cors.allowAll': 'Benarkan semua origin',
  'api.cors.allowAll.hint': 'Menghantar Access-Control-Allow-Origin: *',
  'api.cors.origins': 'Origin dibenarkan',
  'api.cors.origins.hint':
    'Satu per baris, skema dan host tanpa laluan. Contoh: https://portal.hospital.local',

  'api.install.mode': 'Mod sambungan',
  'api.install.mode.hint': 'Ditetapkan dalam fail persekitaran, bukan di sini.',
  'api.install.mode.lanNote':
    'Pada pemasangan LAN, API ini hanya boleh dicapai dari dalam rangkaian hospital untuk bermula dengan. Itu mengubah nilai setiap tetapan di atas, jadi ia dinyatakan dan bukan diandaikan.',


  // -------------------------------------------------------------------------
  // Pencetus notifikasi
  //
  // `server/notify/triggers.ts` holds these keys. Only events this system actually raises
  // are listed — a switch for something that never fires reads as a broken feature rather
  // than an absent one.
  //
  // `triggerLabel()` resolves the source wording for the message body a dispatch writes.
  // That goes out over SMS or Telegram, which has no reader whose language is known.
  // -------------------------------------------------------------------------
  'trigger.leave.requested': 'Permohonan cuti baharu',
  'trigger.leave.requested.detail':
    'Nama pemohon, jenis cuti, tempoh dan bilangan hari bekerja yang dicaj.',
  'trigger.leave.approved': 'Cuti diluluskan',
  'trigger.leave.approved.detail':
    'Siapa yang diluluskan, oleh siapa, dan berapa hari kalendar ditulis ke roster.',
  'trigger.leave.rejected': 'Cuti ditolak',
  'trigger.leave.rejected.detail':
    'Sebab penolakan disertakan — itu satu-satunya perkara pemohon boleh tindak.',
  'trigger.leave.cancelled': 'Cuti dibatalkan',
  'trigger.leave.cancelled.detail': 'Termasuk peringatan bahawa shift asal tidak dipulihkan.',
  'trigger.overtime.approved': 'Lebih masa diluluskan',
  'trigger.overtime.approved.detail':
    'Kadar yang dipilih dan jumlah yang perlu dibayar. Kelulusan pada aras pertengahan berkata masih menunggu, bukan diluluskan.',
  'trigger.overtime.rejected': 'Lebih masa ditolak',
  'trigger.overtime.rejected.detail': 'Sebab penolakan disertakan.',
  'trigger.claim.approved': 'Tuntutan diluluskan',
  'trigger.claim.approved.detail':
    'Jumlah yang diluluskan, yang boleh kurang daripada yang dituntut apabila had kategori dikenakan.',
  'trigger.claim.rejected': 'Tuntutan ditolak',
  'trigger.claim.rejected.detail': 'Sebab penolakan disertakan.',
  'trigger.expense.approved': 'Perbelanjaan diluluskan',
  'trigger.expense.approved.detail':
    'Termasuk nama penerima, supaya bayaran boleh disemak terhadap penyata bank.',
  'trigger.expense.rejected': 'Perbelanjaan ditolak',
  'trigger.expense.rejected.detail': 'Sebab penolakan disertakan.',
  'trigger.applicant.offered': 'Tawaran jawatan diluluskan',
  'trigger.applicant.offered.detail':
    'Dihantar kepada calon, bukan staf. Kelulusan aras pertengahan berkata masih menunggu — tawaran yang belum penuh diluluskan belum dibuat.',
  'trigger.applicant.rejected': 'Permohonan jawatan tidak berjaya',
  'trigger.applicant.rejected.detail': 'Perkataannya penting: penerima ialah orang luar.',
  'trigger.attendance.exception': 'Pengecualian kehadiran',
  'trigger.attendance.exception.detail':
    'Hari yang enjin tidak dapat selesaikan. Berisiko bising — satu terminal yang rosak boleh menjana beratus dalam sehari.',
  'trigger.device.offline': 'Terminal hilang sambungan',
  'trigger.device.offline.detail': 'Scan semasa tidak diterima sehingga sambungan kembali.',
  'trigger.device.clockDrift': 'Jam terminal tersasar',
  'trigger.device.clockDrift.detail':
    'Satu-satunya kerosakan yang merosakkan setiap rekod tanpa menghasilkan ralat di mana-mana. Patut dihidupkan.',
  'trigger.payroll.exported': 'Export payroll dijana',
  'trigger.payroll.exported.detail':
    'Siapa yang menjananya, tempoh mana, dan berapa pengecualian belum selesai.',

  'trigger.payroll.paid': 'Gaji dibayar',
  'trigger.payroll.paid.detail':
    'Satu mesej kepada setiap orang yang dibayar, dengan gaji bersih dan nombor slip. Dibangkitkan apabila tempoh ditanda dibayar, bukan apabila diluluskan — kelulusan tidak menggerakkan wang.',
  'trigger.payroll.awardDecided': 'Bonus atau komisen diputuskan',
  'trigger.payroll.awardDecided.detail':
    'Amaun, tempoh yang akan membayarnya, dan catatan keputusan.',
  'trigger.payroll.lendingApproved': 'Pinjaman atau pendahuluan diluluskan',
  'trigger.payroll.lendingApproved.detail':
    'Ansuran bulanan dan tarikh potongan pertama — potongan yang muncul tanpa amaran terbaca sebagai kesilapan.',
  'trigger.kpi.reviewAssigned': 'Penilaian ditugaskan',
  'trigger.kpi.reviewAssigned.detail':
    'Kepada penilai: siapa yang perlu dinilai, templat mana, dan tarikh jatuh tempo.',
  'trigger.kpi.finalised': 'Penilaian dimuktamadkan',
  'trigger.kpi.finalised.detail': 'Kepada orang yang dinilai: markah, gred, dan nama penilai.',
  'trigger.justification.decided': 'Justifikasi kehadiran diputuskan',
  'trigger.justification.decided.detail':
    'Kepada staf yang menghantar sebab: diluluskan, ditolak, atau dihantar semula untuk diperbaiki. Tiada notifikasi bagi penghantaran — penyelia melihat kiraan hidup pada menu, dan satu mesej per penghantaran akan sampai berpuluh serentak pada awal bulan.',
  'trigger.notWired': 'belum disambung',

  // -------------------------------------------------------------------------
  // Primitif borang saluran
  //
  // Shared by every integration tab, so they sit here rather than under whichever channel
  // happened to need them first.
  // -------------------------------------------------------------------------
  'channel.on': 'Dihidupkan',
  'channel.off': 'Dimatikan',
  'channel.toggle': 'Hidupkan saluran',
  'channel.test.never': 'Belum diuji.',
  'channel.test.ok': 'Berjaya',
  'channel.test.failed': 'Gagal',

  // -------------------------------------------------------------------------
  // Payroll & Pampasan
  //
  // Seven screens under `pay.*`, kept apart from `payroll.*` — that group is the attendance
  // export a payroll clerk consumes, this one is the module that pays people.
  // -------------------------------------------------------------------------

  /**
   * The statuses, as the vocabulary the records are written in.
   *
   * `pay.status.*` is the period's own progression; `pay.state.*` is what a payslip or an
   * award is. Kept apart because they read differently: a period is "diluluskan" as a batch,
   * a loan is "aktif" as a standing arrangement, and the same word in both places would be
   * wrong in one of them.
   */
  'pay.status.draft': 'Draf',
  'pay.status.processing': 'Diproses',
  'pay.status.approved': 'Diluluskan',
  'pay.status.paid': 'Dibayar',
  'pay.status.closed': 'Ditutup',

  'pay.state.draft': 'Draf',
  'pay.state.pending': 'Menunggu',
  'pay.state.approved': 'Diluluskan',
  'pay.state.active': 'Aktif',
  'pay.state.completed': 'Selesai',
  'pay.state.paid': 'Dibayar',
  'pay.state.cancelled': 'Dibatalkan',

  /** Kinds of award, and how money left the building. */
  'pay.bonusType.performance': 'Prestasi',
  'pay.bonusType.annual': 'Tahunan',
  'pay.bonusType.festival': 'Perayaan',
  'pay.bonusType.project': 'Projek',
  'pay.bonusType.attendance': 'Kehadiran',
  'pay.bonusType.other': 'Lain-lain',

  'pay.commissionType.sales': 'Jualan',
  'pay.commissionType.project': 'Projek',
  'pay.commissionType.referral': 'Rujukan',
  'pay.commissionType.other': 'Lain-lain',

  'pay.method.bank_transfer': 'Pindahan bank',
  'pay.method.cash': 'Tunai',
  'pay.method.cheque': 'Cek',

  /** How an allowance is worked out. Two words that change what a number means. */
  'pay.calcMode.fixed': 'Amaun tetap (RM)',
  'pay.calcMode.percentOfBasic': 'Peratus gaji asas (%)',

  // ── Refusals the engine names, resolved on screen ──
  'pay.settings.fault.percent': 'Kadar mesti antara 0 dan 100.',
  'pay.settings.fault.amount': 'Amaun mesti antara 0 dan 1,000,000.',
  'pay.settings.fault.payDay': 'Hari bayaran mesti hari dalam bulan, 1 hingga 31.',
  'pay.settings.fault.step':
    'Kadar majikan di atas ambang tidak boleh melebihi kadar di bawahnya. Langkah statutori pada ambang itu turun, bukan naik.',
  'pay.period.fault.status': 'Status tempoh tidak dikenali.',
  'pay.period.fault.transition':
    'Urutan status adalah draf → proses → lulus → bayar → tutup, tanpa jalan balik.',
  'pay.payslip.fault.gross': 'Baris pendapatan tidak berjumlah kepada gaji kasar.',
  'pay.payslip.fault.deductions': 'Baris potongan tidak berjumlah kepada jumlah potongan.',
  'pay.payslip.fault.net': 'Gaji kasar tolak potongan tidak sama dengan gaji bersih.',

  // -------------------------------------------------------------------------
  // Payroll › Tempoh Payroll
  // -------------------------------------------------------------------------
  'pay.period.title': 'Tempoh & Slip Gaji',
  'pay.period.subtitle':
    'Satu pusingan gaji, dan sejauh mana ia sudah bergerak. Jam datang daripada Export Payroll — tempoh ini tidak mengira jam sendiri, kerana dua enjin yang mengira jam yang sama menghasilkan dua jawapan yang tiada siapa rekonsil.',
  'pay.period.tab.periods': 'Tempoh',
  'pay.period.tab.payslips': 'Slip Gaji',

  'pay.period.action.add': 'Tempoh baharu',
  'pay.period.action.process': 'Proses',
  'pay.period.action.approve': 'Luluskan',
  'pay.period.action.pay': 'Tanda dibayar',
  'pay.period.action.close': 'Tutup',
  'pay.period.action.export': 'Export CSV',
  'pay.period.action.remove': 'Buang tempoh',

  'pay.period.column.code': 'Kod',
  'pay.period.column.range': 'Julat',
  'pay.period.column.payment': 'Tarikh bayar',
  'pay.period.column.staff': 'Slip',
  'pay.period.column.gross': 'Kasar (RM)',
  'pay.period.column.deductions': 'Potongan (RM)',
  'pay.period.column.net': 'Bersih (RM)',

  'pay.period.empty': 'Tiada tempoh payroll. Cipta satu untuk mula.',
  'pay.period.error.load': 'Senarai tempoh tidak dapat dimuatkan.',
  'pay.period.range': '{from} hingga {to}',
  'pay.period.filter.year': 'Semua tahun',

  'pay.period.stat.periods': 'Tempoh',
  'pay.period.stat.periods.hint': '{draft} masih draf',
  'pay.period.stat.gross': 'Kasar tahun ini',
  'pay.period.stat.gross.hint': 'jumlah semua tempoh dipaparkan',
  'pay.period.stat.net': 'Bersih tahun ini',
  'pay.period.stat.net.hint': 'selepas potongan pekerja',
  'pay.period.stat.employer': 'Kos majikan',
  'pay.period.stat.employer.hint': 'KWSP, PERKESO dan SIP bahagian majikan',

  'pay.period.note.oneWay':
    'Urutannya satu hala: draf → proses → lulus → bayar → tutup. Draf boleh diproses semula seberapa kali — itu yang membolehkan jam terminal yang dibetulkan atau pemetaan identiti yang diperbaiki masuk semula. Selepas diluluskan, angka itu ialah rekod, dan kesilapan dibetulkan sebagai pelarasan dalam tempoh berikutnya.',
  'pay.period.note.unreviewed':
    'Kadar statutori (KWSP, PERKESO, SIP) belum disahkan terhadap jadual semasa. Setiap potongan dikira daripada nilai lalai. Sahkan di Tetapan Gaji sebelum tempoh dibayar.',
  'pay.period.note.reviewLink': 'Buka Tetapan Gaji',

  'pay.period.form.title': 'Tempoh payroll baharu',
  'pay.period.form.edit': 'Sunting tempoh',
  'pay.period.form.name': 'Nama tempoh',
  'pay.period.form.name.hint': 'Apa yang orang panggil pusingan ini, cth. "Gaji Ogos 2026".',
  'pay.period.form.year': 'Tahun',
  'pay.period.form.month': 'Bulan',
  'pay.period.form.month.hint':
    'Menamakan pusingan dan menyusun senarai. Ia bukan sempadan tempoh — julat di bawah itu yang menentukan hari mana dibayar.',
  'pay.period.form.from': 'Dari tarikh',
  'pay.period.form.to': 'Hingga tarikh',
  'pay.period.form.range.hint':
    'Pusingan 26 hingga 25 adalah biasa, jadi julat ini bebas daripada bulan di atas.',
  'pay.period.form.payment': 'Tarikh bayaran',
  'pay.period.form.note': 'Nota',
  'pay.period.form.submit': 'Cipta tempoh',

  'pay.period.process.title': 'Proses tempoh {code}',
  'pay.period.process.body':
    'Ini membina semula setiap slip gaji dalam tempoh ini. Slip daripada larian sebelumnya dibuang, dan ansuran pinjaman serta pendahuluan yang dipotong oleh larian itu dipulangkan dahulu supaya ia tidak dipotong dua kali.',
  'pay.period.process.submit': 'Proses sekarang',
  'pay.period.process.done':
    '{staff} slip gaji dibina. Kasar RM{gross}, potongan RM{deductions}, bersih RM{net}.',
  'pay.period.process.reimbursed':
    'Termasuk {count} tuntutan dan perbelanjaan dibayar balik, RM{amount}, tanpa caruman.',
  'pay.reimbursement.label': 'Bayaran',
  'pay.reimbursement.waiting': 'Menunggu larian gaji',
  'pay.reimbursement.held': 'Dalam slip {no} ({period}), belum dibayar',
  'pay.reimbursement.paid': 'Dibayar dalam slip {no} ({period})',
  'pay.period.process.skipped':
    '{count} staf aktif tiada gaji asas dan dilangkau. Mereka tidak akan mendapat slip sampai gaji asas direkodkan pada rekod staf.',

  'pay.period.approve.title': 'Luluskan tempoh {code}',
  'pay.period.approve.body':
    'Setiap slip disemak supaya barisnya berjumlah kepada angka bersihnya sebelum apa-apa diluluskan. Selepas ini angka itu ialah rekod — tiada jalan balik, dan pembetulan dibuat sebagai pelarasan dalam tempoh berikutnya.',
  'pay.period.approve.submit': 'Luluskan tempoh',
  'pay.period.approve.done': '{count} slip gaji diluluskan.',

  'pay.period.pay.title': 'Tanda tempoh {code} dibayar',
  'pay.period.pay.body':
    'Rujukan di bawah ialah apa yang merekonsil pindahan pukal dengan slip yang ia liputi, jadi ia disimpan pada lajurnya sendiri dan bukan di dalam nota.',
  'pay.period.pay.method': 'Cara bayaran',
  'pay.period.pay.reference': 'Rujukan bayaran',
  'pay.period.pay.reference.placeholder': 'cth. no. batch pindahan bank',
  'pay.period.pay.submit': 'Tanda dibayar',

  'pay.period.close.title': 'Tutup tempoh {code}',
  'pay.period.close.body':
    'Tempoh yang ditutup dikunci untuk audit. Tiada tulisan diterima selepas ini — bukan pada tempoh, dan bukan pada mana-mana slip di dalamnya.',
  'pay.period.close.submit': 'Tutup tempoh',

  'pay.period.remove.title': 'Buang tempoh {code}',
  'pay.period.remove.body':
    'Hanya draf boleh dibuang, dan draf tiada slip yang berbaloi disimpan. Selebihnya adalah rekod gaji yang sudah dikira.',

  'pay.period.count': '{count} tempoh payroll',
  /** Each notice names the period, so a message read after the dialog closes says which one. */
  'pay.period.notice.saved': 'Tempoh {code} disimpan.',
  'pay.period.notice.processed': '{code}: {count} slip gaji dibina, bersih RM{net}.',
  'pay.period.notice.paid': 'Tempoh {code} ditanda dibayar.',
  'pay.period.notice.closed': 'Tempoh {code} ditutup.',
  'pay.period.notice.removed': 'Tempoh {code} dibuang.',
  'pay.period.note.processFirst': 'Proses tempoh dahulu — tiada slip gaji untuk diluluskan.',
  'pay.period.note.notDraft': 'Hanya draf boleh diproses semula atau dibuang.',

  // -------------------------------------------------------------------------
  // Payroll › Slip Gaji
  // -------------------------------------------------------------------------
  'pay.payslip.subtitle':
    'Satu baris setiap orang, untuk tempoh yang dipilih. Setiap angka disimpan sebagaimana ia dikira — kadar statutori berubah dengan pengumuman kerajaan, jadi slip yang dikira semula tahun depan tidak akan sepadan dengan yang dibayar.',
  'pay.payslip.filter.period': 'Pilih tempoh',
  'pay.payslip.filter.department': 'Semua jabatan',
  'pay.payslip.empty': 'Tiada slip gaji. Proses tempoh untuk menjananya.',
  'pay.payslip.error.load': 'Slip gaji tidak dapat dimuatkan.',
  'pay.payslip.selectPeriod': 'Pilih tempoh payroll untuk melihat slipnya.',

  'pay.payslip.column.no': 'No. Slip',
  'pay.payslip.column.staff': 'Staf',
  'pay.payslip.column.department': 'Jabatan',
  'pay.payslip.column.basic': 'Asas',
  'pay.payslip.column.allowance': 'Elaun',
  'pay.payslip.column.overtime': 'Lebih masa',
  'pay.payslip.column.gross': 'Kasar',
  'pay.payslip.column.deductions': 'Potongan',
  'pay.payslip.column.net': 'Bersih',

  'pay.payslip.action.open': 'Buka slip',
  'pay.payslip.count': '{count} slip gaji',
  'pay.payslip.search': 'Cari nama atau no. staf…',
  'pay.payslip.notice.saved': 'Slip {no} disimpan.',
  /**
   * The three employer contributions, as labels rather than literals.
   *
   * They were typed into the dialog as the Malay acronyms, so the English screen read KWSP where
   * every other English payroll screen says EPF.
   */
  'pay.payslip.detail.epfEmployer': 'KWSP',
  'pay.payslip.detail.socsoEmployer': 'PERKESO',
  'pay.payslip.detail.eisEmployer': 'SIP',
  'pay.payslip.detail.title': 'Slip {no}',
  'pay.payslip.detail.earnings': 'Pendapatan',
  'pay.payslip.detail.deductions': 'Potongan',
  'pay.payslip.detail.employer': 'Bahagian majikan',
  'pay.payslip.detail.basis.bands':
    'PERKESO, SIP dan LINDUNG dikira dari jadual caruman rasmi. KWSP mengikut peratus.',
  'pay.payslip.detail.basis.percent':
    'Caruman berkanun dikira mengikut peratus dalam tetapan gaji.',
  'pay.payslip.detail.attendance': 'Kehadiran dalam tempoh',
  'pay.payslip.detail.gross': 'Gaji kasar',
  'pay.payslip.detail.totalDeductions': 'Jumlah potongan',
  'pay.payslip.detail.net': 'Gaji bersih',
  'pay.payslip.detail.reimbursements': 'Bayaran balik tuntutan',
  'pay.payslip.list.reimbursed': 'termasuk tuntutan +{amount}',
  'pay.payslip.detail.totalReimbursements': 'Jumlah bayaran balik',
  'pay.payslip.detail.reimbursements.hint':
    'Bukan gaji: tidak dikenakan KWSP, PERKESO, SIP atau LINDUNG. Gaji bersih = kasar − potongan + bayaran balik.',
  'pay.payslip.detail.epfWages': 'Upah bercarum KWSP',
  'pay.payslip.detail.contributoryWages': 'Upah bulanan biasa',
  'pay.payslip.detail.wages.hint':
    'Lebih masa tiada dalam kedua-duanya. PERKESO dan SIP dikenakan atas upah bulanan biasa sahaja.',
  'pay.payslip.detail.scheduledDays': 'Hari dijadualkan',
  'pay.payslip.detail.presentDays': 'Hari hadir',
  'pay.payslip.detail.absentDays': 'Hari tidak hadir',
  'pay.payslip.detail.leaveDays': 'Hari bercuti',
  'pay.payslip.detail.overtimeHours': 'Jam lebih masa diluluskan',
  'pay.payslip.detail.attendance.hint':
    'Disimpan pada slip ini, bukan dibaca semula. Selepas roster berubah, slip masih boleh disemak terhadap dirinya sendiri.',
  'pay.payslip.detail.balanceFault':
    'Slip ini tidak seimbang: {reason} Proses tempoh semula sebelum meluluskan.',
  'pay.payslip.form.tax': 'PCB (RM)',
  'pay.payslip.form.tax.hint':
    'Sistem tidak mengira PCB. Ia bergantung pada pelepasan yang diisytiharkan, status perkahwinan dan tanggungan di bawah jadual LHDN — angka yang diteka memotong kurang dan pekerja yang menerima bilnya.',
  'pay.payslip.form.other': 'Potongan lain (RM)',
  'pay.payslip.form.other.hint': 'Sebarang potongan sekali sahaja yang tiada barisnya sendiri.',
  'pay.payslip.form.note': 'Nota',

  // -------------------------------------------------------------------------
  // Payroll › Elaun
  // -------------------------------------------------------------------------
  'pay.allowance.title': 'Elaun',
  'pay.allowance.subtitle':
    'Elaun tetap, dan katalog jenis yang menentukan cara setiap satu dikira. Katalog dan bukan lajur tetap: jenis elaun kelima sepatutnya satu baris, bukan satu keluaran.',
  'pay.allowance.tab.staff': 'Elaun Staf',
  'pay.allowance.tab.types': 'Jenis Elaun',

  'pay.allowance.type.count': '{count} jenis elaun',
  'pay.allowance.type.subtitle':
    'Apa yang organisasi bayar, dan sama ada ia menyumbang kepada upah bercarum KWSP. Bayaran balik perjalanan bukan upah; elaun rumah adalah.',
  'pay.allowance.type.action.add': 'Jenis baharu',
  'pay.allowance.type.column.code': 'Kod',
  'pay.allowance.type.column.name': 'Nama',
  'pay.allowance.type.column.mode': 'Cara kiraan',
  'pay.allowance.type.column.default': 'Lalai',
  'pay.allowance.type.column.epf': 'KWSP',
  'pay.allowance.type.column.used': 'Digunakan',
  'pay.allowance.type.empty': 'Tiada jenis elaun. Cipta satu sebelum menetapkan elaun staf.',
  'pay.allowance.type.error.load': 'Katalog jenis elaun tidak dapat dimuatkan.',
  'pay.allowance.type.epf.yes': 'Bercarum',
  'pay.allowance.type.epf.no': 'Dikecualikan',
  'pay.allowance.type.usage': '{count} staf',
  /**
   * Why the bin is grey, on the bin. It used to read a sentence about frozen fields and was given
   * no count, so the tooltip printed its own `{count}` placeholder.
   */
  'pay.allowance.type.row.locked': '{count} elaun staf menggunakannya — nyahaktifkan sebaliknya',
  'pay.allowance.type.row.locked.inactive':
    '{count} elaun staf menggunakannya, jadi ia kekal sebagai rekod',
  'pay.allowance.type.notice.saved': 'Jenis elaun "{code}" disimpan.',
  'pay.allowance.type.notice.removed': 'Jenis elaun "{code}" dibuang.',

  'pay.allowance.type.form.title': 'Jenis elaun baharu',
  'pay.allowance.type.form.edit': 'Sunting jenis elaun',
  'pay.allowance.type.form.code': 'Kod',
  'pay.allowance.type.form.name': 'Nama',
  'pay.allowance.type.form.description': 'Keterangan',
  'pay.allowance.type.form.mode': 'Cara kiraan',
  'pay.allowance.type.form.mode.hint':
    'Peratus dikira atas gaji asas sahaja, bukan atas elaun lain — jika tidak, susunan bacaan akan menukar amaun yang dibayar.',
  'pay.allowance.type.form.default': 'Amaun lalai',
  'pay.allowance.type.form.default.hint': 'Ditawarkan pada borang. Baris per-staf boleh berbeza.',
  'pay.allowance.type.form.epf': 'Menyumbang kepada upah KWSP',
  'pay.allowance.type.form.epf.hint':
    'Dihidupkan secara lalai, arah yang lebih berhati-hati: menyumbang kurang adalah masalah yang pekerja temui bertahun kemudian.',
  'pay.allowance.type.form.taxable': 'Tertakluk cukai',
  /** Said plainly because the mark looks like it drives a deduction, and it does not. */
  'pay.allowance.type.form.taxable.hint':
    'Direkodkan sahaja. PCB tidak dikira oleh sistem ini, jadi tanda ini tidak mengubah mana-mana potongan — potongan cukai dimasukkan pada slip gaji.',
  'pay.allowance.type.form.frozen':
    'Jenis ini sudah digunakan. Cara kiraan dan status KWSP tidak boleh diubah — ia akan menukar amaun yang sudah dibayar. Nyahaktifkan dan cipta yang baharu.',

  'pay.allowance.count': '{count} elaun staf',
  'pay.allowance.search': 'Cari nama atau no. staf…',
  'pay.allowance.notice.saved': '{type} untuk {staff} disimpan.',
  'pay.allowance.notice.removed': '{type} untuk {staff} dibuang.',
  'pay.allowance.section.subtitle':
    'Berulang secara sifatnya, jadi tiada pautan tempoh: setiap larian mengambil baris yang aktif dan yang tarikh mulanya sudah sampai.',
  'pay.allowance.action.add': 'Tetapkan elaun',
  'pay.allowance.column.staff': 'Staf',
  'pay.allowance.column.type': 'Jenis',
  'pay.allowance.column.value': 'Nilai',
  'pay.allowance.column.resolved': 'Dibayar (RM)',
  'pay.allowance.column.window': 'Berkuat kuasa',
  'pay.allowance.empty': 'Tiada elaun staf ditetapkan.',
  'pay.allowance.error.load': 'Senarai elaun tidak dapat dimuatkan.',
  'pay.allowance.window.open': 'dari {from}',
  'pay.allowance.window.closed': '{from} – {to}',
  'pay.allowance.percentOf': '{percent}% asas',

  'pay.allowance.form.title': 'Tetapkan elaun',
  'pay.allowance.form.edit': 'Sunting elaun',
  'pay.allowance.form.staff': 'Staf',
  'pay.allowance.form.type': 'Jenis elaun',
  'pay.allowance.form.value': 'Nilai',
  'pay.allowance.form.value.fixed': 'Amaun sebulan dalam RM.',
  'pay.allowance.form.value.percent': 'Peratus gaji asas. Tidak boleh melebihi 100.',
  'pay.allowance.form.from': 'Berkuat kuasa dari',
  'pay.allowance.form.from.hint':
    'Dibandingkan dengan tempoh. Elaun bertarikh kuarter depan tidak akan dibayar sebelum tarikh itu.',
  'pay.allowance.form.to': 'Berkuat kuasa hingga',
  'pay.allowance.form.to.hint': 'Biarkan kosong untuk elaun yang berterusan.',
  /** The field error on an end date, shared by every payroll form that has a range. */
  'pay.form.endBeforeStart': 'Tidak boleh sebelum tarikh mula.',
  'pay.allowance.form.value.positive': 'Mesti lebih daripada sifar.',
  'pay.allowance.form.staff.hint':
    'Taip nama atau no. staf. Elaun dibayar oleh setiap larian selagi ia aktif dan dalam tempoh berkuat kuasanya.',
  'pay.allowance.form.status.hint':
    'Tidak aktif: tidak dibayar oleh larian seterusnya, tetapi kekal sebagai rekod.',
  'pay.allowance.form.note': 'Nota',

  'pay.allowance.remove.title': 'Buang elaun',
  'pay.allowance.remove.body':
    'Ini membuang pengaturan ke hadapan sahaja. Slip gaji yang sudah membayar elaun ini kekal seperti dibayar — angkanya disimpan pada slip itu.',

  // -------------------------------------------------------------------------
  // Payroll › Bonus dan Komisen
  //
  // One set of labels for both screens would need the words to be interchangeable, and
  // "bonus" and "komisen" are not. Separate keys, same structure.
  // -------------------------------------------------------------------------
  'pay.bonus.title': 'Bonus',
  'pay.bonus.subtitle':
    'Bayaran sekali, terikat pada tempoh yang membayarnya. Bonus yang diluluskan tanpa tempoh tidak akan dibayar — larian membaca rekod mengikut tempoh.',
  'pay.bonus.action.add': 'Bonus baharu',
  'pay.bonus.action.generate': 'Jana daripada KPI',
  'pay.bonus.column.reference': 'Rujukan',
  'pay.bonus.column.staff': 'Staf',
  'pay.bonus.column.kind': 'Jenis',
  'pay.bonus.column.name': 'Keterangan',
  'pay.bonus.column.amount': 'Amaun (RM)',
  'pay.bonus.column.date': 'Tarikh',
  'pay.bonus.column.period': 'Tempoh',
  'pay.bonus.empty': 'Tiada bonus direkodkan.',
  'pay.bonus.error.load': 'Senarai bonus tidak dapat dimuatkan.',
  'pay.bonus.fromAppraisal': 'daripada penilaian',
  'pay.bonus.noPeriod': 'tiada tempoh',

  'pay.bonus.form.title': 'Bonus baharu',
  'pay.bonus.form.edit': 'Sunting bonus',
  'pay.bonus.form.staff': 'Staf',
  'pay.bonus.form.kind': 'Jenis bonus',
  'pay.bonus.form.name': 'Keterangan',
  'pay.bonus.form.amount': 'Amaun (RM)',
  'pay.bonus.form.date': 'Tarikh dianugerahkan',
  'pay.bonus.form.period': 'Tempoh payroll',
  'pay.bonus.form.period.hint':
    'Tempoh yang akan membayarnya. Boleh dibiarkan kosong sementara, tetapi kelulusan memerlukannya.',
  'pay.bonus.form.note': 'Nota',

  'pay.bonus.generate.title': 'Jana bonus daripada gred KPI',
  'pay.bonus.generate.body':
    'Setiap penilaian yang dimuktamadkan dalam tempoh KPI yang dipilih menghasilkan satu baris bonus yang masih perlu diluluskan. Gred membawa faktor, baris membawa amaun — itu bezanya antara bonus yang HR boleh tahan atau jadualkan semula dan bonus yang muncul entah dari mana pada hari gaji.',
  'pay.bonus.generate.kpiPeriod': 'Tempoh KPI',
  'pay.bonus.generate.period': 'Tempoh payroll',
  'pay.bonus.generate.submit': 'Jana bonus',
  'pay.bonus.generate.done':
    '{created} bonus dijana sebagai menunggu kelulusan. {existing} sudah ada, {noGrade} tiada faktor gred, {noSalary} tiada gaji asas.',

  'pay.commission.title': 'Komisen',
  'pay.commission.subtitle':
    'Bayaran sekali, terikat pada tempoh yang membayarnya. Berasingan daripada bonus kerana ia diberi oleh orang berbeza atas sebab berbeza, dan registri kebenaran memisahkannya.',
  'pay.commission.action.add': 'Komisen baharu',
  'pay.commission.column.reference': 'Rujukan',
  'pay.commission.column.staff': 'Staf',
  'pay.commission.column.kind': 'Jenis',
  'pay.commission.column.name': 'Keterangan',
  'pay.commission.column.amount': 'Amaun (RM)',
  'pay.commission.column.date': 'Tarikh',
  'pay.commission.column.period': 'Tempoh',
  'pay.commission.empty': 'Tiada komisen direkodkan.',
  'pay.commission.error.load': 'Senarai komisen tidak dapat dimuatkan.',

  'pay.commission.form.title': 'Komisen baharu',
  'pay.commission.form.edit': 'Sunting komisen',
  'pay.commission.form.staff': 'Staf',
  'pay.commission.form.kind': 'Jenis komisen',
  'pay.commission.form.name': 'Keterangan',
  'pay.commission.form.amount': 'Amaun (RM)',
  'pay.commission.form.date': 'Tarikh diperoleh',
  'pay.commission.form.period': 'Tempoh payroll',
  'pay.commission.form.note': 'Nota',

  /** The decision dialog, shared by both award screens: the act is identical. */
  'pay.award.approve.title': 'Luluskan {reference}',
  'pay.award.approve.body':
    'Kelulusan menjadikan ini boleh dibayar oleh tempoh yang dinamakan. Amaun tidak boleh diubah selepas ini — ia mungkin sudah berada pada slip gaji.',
  'pay.award.approve.submit': 'Luluskan',
  'pay.award.cancel.title': 'Batalkan {reference}',
  'pay.award.cancel.body':
    'Membatalkan menghalangnya daripada dibayar. Yang sudah dibayar tidak boleh dibatalkan — buat pelarasan dalam tempoh berikutnya supaya ada jejaknya.',
  'pay.award.cancel.submit': 'Batalkan',
  'pay.award.note': 'Nota keputusan',
  'pay.award.remove.title': 'Buang {reference}',
  'pay.award.remove.confirm': 'Rekod {reference} dibuang terus dan tidak boleh dikembalikan.',
  'pay.award.locked': 'Hanya rekod yang menunggu keputusan boleh disunting.',
  'pay.bonus.count': '{count} bonus',
  'pay.commission.count': '{count} komisen',
  'pay.award.search': 'Cari nama, no. staf atau keterangan…',
  'pay.award.form.staff.hint': 'Taip nama atau no. staf. Hanya staf aktif disenaraikan.',
  /**
   * "Draf", not "can still be edited": the run collects awards when it builds the payslips and does
   * not run again, so a processed period is already past what an award can reach.
   */
  'pay.award.form.noOpenPeriod':
    'Tiada tempoh payroll yang masih draf. Rekod boleh disimpan tanpa tempoh, tetapi kelulusan memerlukannya.',
  /** A pending award still naming a period that has since been processed. */
  'pay.award.form.periodLocked':
    'Tempoh {period} sudah diproses. Pilih tempoh yang masih draf, atau Tiada tempoh.',
  'pay.award.notice.saved': '"{name}" untuk {staff} disimpan.',
  'pay.award.notice.approved': '{reference} diluluskan — dibayar oleh tempoh {period}.',
  'pay.award.notice.cancelled': '{reference} dibatalkan.',
  'pay.award.notice.removed': '{reference} dibuang.',
  /** One row action per decision, the way leave and claims put approve and reject side by side. */
  'pay.award.row.approve': 'Luluskan',
  'pay.award.row.cancel': 'Batalkan',
  /** Why a control is grey, on the control. Each is the refusal the server would give. */
  'pay.award.approve.noPeriod':
    'Pilih tempoh payroll pada rekod ini dahulu — larian membaca rekod mengikut tempoh, jadi yang tiada tempoh tidak akan dibayar',
  'pay.award.approve.locked':
    'Tempoh {period} sudah diproses — pilih tempoh yang masih draf pada rekod ini dahulu',
  'pay.award.cancel.locked': 'Tempoh {period} sudah diproses — buat pelarasan dalam tempoh berikutnya',
  'pay.award.remove.locked.approved':
    'Diluluskan — batalkan dahulu; membuang barisnya menghilangkan rekod apa yang diluluskan',
  'pay.award.remove.locked.paid': 'Sudah dibayar — ia kekal sebagai rekod slip gaji',
  'pay.bonus.generate.kpiOption':
    '{code} — {name} · {finalised} dimuktamadkan, {generated} sudah berbonus',
  'pay.bonus.generate.none':
    'Tiada tempoh KPI yang ditutup. Bonus dijana daripada gred yang dimuktamadkan dalam kitaran yang sudah ditutup.',
  'pay.bonus.generate.noOpenPeriod':
    'Tiada tempoh gaji yang masih draf untuk membayarnya. Cipta satu di Proses Gaji dahulu.',

  // -------------------------------------------------------------------------
  // Payroll › Pinjaman dan Pendahuluan Gaji
  // -------------------------------------------------------------------------
  'pay.loan.title': 'Pinjaman',
  'pay.loan.subtitle':
    'Pinjaman yang dibayar balik melalui ansuran daripada gaji. Baki dipindahkan oleh larian payroll di dalam transaksi yang sama dengan slip yang memotongnya — di luar itu, baki dan slip boleh bercanggah, dan yang orang percaya ialah baki.',
  'pay.loan.action.add': 'Pinjaman baharu',
  'pay.loan.column.reference': 'Rujukan',
  'pay.loan.column.staff': 'Staf',
  'pay.loan.column.principal': 'Pokok (RM)',
  'pay.loan.column.instalment': 'Ansuran (RM)',
  'pay.loan.column.progress': 'Kemajuan',
  'pay.loan.column.balance': 'Baki (RM)',
  'pay.loan.column.startsOn': 'Mula potong',
  'pay.loan.empty': 'Tiada pinjaman direkodkan.',
  'pay.loan.error.load': 'Senarai pinjaman tidak dapat dimuatkan.',
  'pay.loan.progress': '{paid} daripada {total}',

  'pay.loan.form.title': 'Pinjaman baharu',
  'pay.loan.form.staff': 'Staf',
  'pay.loan.form.principal': 'Jumlah pinjaman (RM)',
  'pay.loan.form.instalment': 'Ansuran bulanan (RM)',
  'pay.loan.form.instalment.hint':
    'Ansuran yang dipersetujui. Ansuran terakhir mengambil baki yang tinggal, bukan angka penuh — memotong penuh atas baki RM40 akan mengutip lebih daripada yang terhutang.',
  'pay.loan.form.months': 'Bilangan ansuran',
  'pay.loan.form.issuedOn': 'Tarikh dikeluarkan',
  'pay.loan.form.startsOn': 'Potongan bermula',
  'pay.loan.form.startsOn.hint':
    'Dibandingkan dengan tempoh payroll. Pinjaman yang bermula bulan depan tidak akan dipotong dalam larian bulan ini.',
  'pay.loan.form.purpose': 'Tujuan',
  'pay.loan.form.note': 'Nota',

  'pay.advance.title': 'Pendahuluan Gaji',
  'pay.advance.subtitle':
    'Pendahuluan yang dipungut balik dalam bilangan bulan yang dipilih. Bezanya daripada pinjaman hanya di mana ansuran datang: pinjaman membawa ansuran yang dipersetujui, pendahuluan membahagi amaun dengan bulan.',
  'pay.advance.action.add': 'Pendahuluan baharu',
  'pay.advance.column.reference': 'Rujukan',
  'pay.advance.column.staff': 'Staf',
  'pay.advance.column.principal': 'Amaun (RM)',
  'pay.advance.column.instalment': 'Potongan (RM)',
  'pay.advance.column.progress': 'Kemajuan',
  'pay.advance.column.balance': 'Baki (RM)',
  'pay.advance.column.startsOn': 'Mula potong',
  'pay.advance.empty': 'Tiada pendahuluan direkodkan.',
  'pay.advance.error.load': 'Senarai pendahuluan tidak dapat dimuatkan.',
  'pay.advance.progress': '{paid} daripada {total} bulan',

  'pay.advance.form.title': 'Pendahuluan baharu',
  'pay.advance.form.staff': 'Staf',
  'pay.advance.form.principal': 'Amaun pendahuluan (RM)',
  'pay.advance.form.months': 'Bulan pembayaran balik',
  'pay.advance.form.months.hint': 'Potongan bulanan dikira daripada amaun dibahagi bulan.',
  'pay.advance.form.preview': 'Potongan bulanan: RM{amount}',
  'pay.advance.form.issuedOn': 'Tarikh diberi',
  'pay.advance.form.startsOn': 'Potongan bermula',
  'pay.advance.form.reason': 'Sebab',
  'pay.advance.form.note': 'Nota',

  /** The decision and delete dialogs, shared by loans and advances. */
  'pay.lending.approve.title': 'Luluskan {reference}',
  'pay.lending.approve.body':
    'Kelulusan menjadikannya aktif, dan larian payroll berikutnya akan mula memotong ansuran daripada gaji.',
  'pay.lending.approve.submit': 'Luluskan',
  'pay.lending.cancel.title': 'Batalkan {reference}',
  'pay.lending.cancel.body':
    'Hanya boleh dibatalkan selagi tiada ansuran dipotong. Selepas gaji dipotong, pembatalan akan meninggalkan wang yang diambil tanpa apa-apa yang merekodkan sebabnya — buat bayaran balik sebagai pelarasan.',
  'pay.lending.cancel.submit': 'Batalkan',
  'pay.lending.locked': 'Ansuran sudah dipotong daripada gaji — rekod ini tidak boleh dibuang.',
  'pay.lending.remove.title': 'Buang {reference}',
  'pay.lending.remove.confirm': 'Rekod {reference} dibuang terus dan tidak boleh dikembalikan.',
  'pay.loan.count': '{count} pinjaman',
  'pay.advance.count': '{count} pendahuluan',
  'pay.lending.search': 'Cari nama atau no. staf…',
  'pay.lending.form.staff.hint':
    'Taip nama atau no. staf. Ansuran akan dipotong daripada gaji orang ini.',
  /** The summary strip that closes the form: what leaves somebody's pay, and what it adds to. */
  'pay.lending.form.previewPending':
    'Isi amaun dan bilangan bulan untuk melihat potongan bulanan.',
  'pay.lending.form.total': 'Jumlah dipungut balik: RM{total} dalam {months} bulan',
  'pay.lending.form.startsEarly': 'Potongan tidak boleh bermula sebelum wang dikeluarkan.',
  'pay.loan.form.preview': 'Ansuran bulanan: RM{amount}',
  'pay.loan.form.shortfall':
    '{months} ansuran RM{instalment} berjumlah RM{total}, kurang daripada pokok RM{principal}. Baki tidak akan habis.',
  'pay.lending.notice.created': 'Disimpan untuk {staff}: RM{amount} sebulan, menunggu kelulusan.',
  'pay.lending.notice.approved': '{reference} diluluskan — potongan bermula {date}.',
  'pay.lending.notice.cancelled': '{reference} dibatalkan.',
  'pay.lending.notice.removed': '{reference} dibuang.',
  'pay.lending.row.approve': 'Luluskan',
  'pay.lending.row.cancel': 'Batalkan',
  'pay.lending.cancel.locked':
    '{count} ansuran sudah dipotong — buat bayaran balik sebagai pelarasan',
  'pay.lending.remove.locked.active': 'Aktif — batalkan dahulu, kemudian buang',

  // -------------------------------------------------------------------------
  // Payroll › Tetapan Payroll
  // -------------------------------------------------------------------------
  'pay.settings.title': 'Tetapan Gaji',
  'pay.settings.subtitle':
    'Kadar statutori, notifikasi dan wording emel. Kadar adalah data yang boleh disunting, bukan pemalar dalam kod: siling SIP sudah berubah dua kali melalui pengumuman kerajaan, dan kadar di dalam fail sumber bermakna satu keluaran untuk mematuhi undang-undang.',
  /**
   * The statutory tab, named separately from the screen.
   *
   * There is no approval tab here, unlike the request modules. A payroll period has no rung
   * anybody is on and no rejection, so a chain would be a screen of rungs nothing consults —
   * the reference built exactly that and had to remove the permission rows again.
   */
  'pay.settings.tab.rates': 'Kadar Statutori',

  'pay.settings.group.epf': 'KWSP',
  'pay.settings.group.socso': 'PERKESO',
  'pay.settings.group.eis': 'SIP',
  'pay.settings.group.cycle': 'Pusingan gaji',
  'pay.settings.group.review': 'Pengesahan kadar',

  'pay.settings.epfEmployeeRate': 'Kadar pekerja (%)',
  'pay.settings.epfEmployerRate': 'Kadar majikan pada atau bawah ambang (%)',
  'pay.settings.epfEmployerRateHigh': 'Kadar majikan di atas ambang (%)',
  'pay.settings.epfEmployerRateHigh.hint':
    'Langkah statutori pada ambang itu turun, bukan naik. Dimasukkan terbalik ia menyumbang lebih bagi setiap pekerja senior, setiap bulan.',
  'pay.settings.epfWageThreshold': 'Ambang upah (RM)',
  'pay.settings.epfIncludeBonus': 'Kira bonus dan komisen sebagai upah KWSP',
  'pay.settings.epfIncludeBonus.hint':
    'Ia memang upah KWSP. Togol ini ada kerana sesebuah organisasi mungkin berbeza.',
  'pay.settings.epf.note':
    'Lebih masa tiada dalam asas KWSP. Bayaran lebih masa bukan upah bercarum.',

  'pay.settings.socsoEmployeeRate': 'Kadar pekerja (%)',
  'pay.settings.socsoEmployerRate': 'Kadar majikan (%)',
  'pay.settings.socsoWageCeiling': 'Siling upah (RM)',
  'pay.settings.socsoWageCeiling.hint': '0 bermakna tiada siling.',
  'pay.settings.socsoIncludeOvertime': 'Kira bayaran lebih masa sebagai gaji PERKESO, SIP dan LINDUNG',
  'pay.settings.socsoIncludeOvertime.hint':
    'Takrif gaji dalam Akta 4 seksyen 2(24) dan Akta 800 seksyen 2 termasuk bayaran lebih masa; Soalan Lazim LINDUNG 24 Jam (S26) memakai takrif yang sama. Mati secara lalai kerana ia mengubah potongan. Hanya tempoh yang diproses selepas ini terkesan; slip yang diluluskan tidak berubah.',
  'pay.settings.eisEmployeeRate': 'Kadar pekerja (%)',
  'pay.settings.eisEmployerRate': 'Kadar majikan (%)',
  'pay.settings.eisWageCeiling': 'Siling upah (RM)',

  'pay.settings.payDay': 'Hari bayaran',
  'pay.settings.payDay.hint': 'Hari dalam bulan, ditawarkan sebagai lalai pada tempoh baharu.',

  'pay.settings.ratesReviewed': 'Kadar sudah disemak dan disahkan',
  'pay.settings.ratesReviewed.hint':
    'Tandakan hanya selepas bahagian kewangan membandingkan setiap kadar di atas dengan jadual KWSP dan PERKESO yang berkuat kuasa. Sehingga itu, setiap skrin dan setiap fail export membawa amaran.',
  'pay.settings.ratesReviewed.adminOnly':
    'Hanya pentadbir boleh menukar tanda ini.',
  'pay.settings.action.save': 'Simpan tetapan',
  'pay.settings.saved': 'Tetapan payroll disimpan.',
  'pay.settings.error.load': 'Tetapan payroll tidak dapat dimuatkan.',

  /**
   * The caveats, sent from the server as keys.
   *
   * From the server rather than written into the page so a caveat cannot be true of the
   * engine and absent from the interface. These are approximations somebody has to know
   * about before signing a period off, not footnotes.
   */
  'pay.settings.caveat.unverified':
    'Nilai lalai di sini BELUM disahkan terhadap jadual statutori semasa. Ia titik permulaan supaya skrin boleh digunakan; bahagian kewangan mesti mengesahkannya sebelum mana-mana tempoh dibayar.',
  'pay.settings.caveat.socsoBandsOff':
    'Selagi jadual caruman rasmi belum dihidupkan, PERKESO dan SIP dikira sebagai peratusan bersiling. Caruman sebenar ialah jadual 65 julat gaji dengan amaun sen tetap, jadi angka di sini boleh berbeza beberapa sen daripada penyata PERKESO. Jadual rasmi ada dalam tab Jadual caruman.',
  'pay.settings.caveat.pcb':
    'PCB tidak dikira sama sekali. Ia bergantung pada pelepasan yang diisytiharkan, status perkahwinan dan tanggungan di bawah jadual LHDN — angka yang diteka memotong kurang dan pekerja yang menerima bilnya pada taksiran. Ia dimasukkan sendiri pada setiap slip.',
  'pay.settings.caveat.lindungBands':
    'Selagi jadual caruman rasmi belum dihidupkan, LINDUNG 24 Jam dikira sebagai peratusan bersiling mengikut kadar bertarikh pada tab LINDUNG 24 Jam, atas gaji yang sama dengan PERKESO, jadi angka boleh berbeza beberapa sen daripada jadual rasmi.',
  'pay.settings.caveat.heading': 'Yang perlu diketahui sebelum menandakan ini disemak',
  'pay.settings.rates.subtitle':
    'Kadar pekerja dan majikan bagi setiap caruman, dan hari gaji dibayar. Dipakai oleh larian payroll seterusnya.',
  /** The review state on the group header — a review, so not "active". */
  'pay.settings.review.done': 'Disahkan',
  'pay.settings.review.pending': 'Belum disahkan',
  'pay.settings.save.hint':
    'Kadar baharu dipakai oleh larian seterusnya, termasuk draf yang diproses semula. Slip yang sudah diluluskan menyimpan angka yang dikira dengannya.',

  /**
   * Shared by every form on these seven screens.
   *
   * One label rather than seven: it is the same control asking the same question, and seven
   * copies would be translated seven times and could disagree on the same screen.
   */
  'pay.form.periodNone': 'Tiada tempoh',
  'pay.filter.period': 'Semua tempoh',
  'pay.filter.type': 'Semua jenis',
  'pay.action.edit': 'Sunting',
  'pay.action.remove': 'Buang',

  /**
   * LINDUNG 24 Jam, its own tab on the payroll settings screen.
   *
   * The "who" lines restate PERKESO's FAQ Ver2.3 in plain words. They are what somebody reads
   * before marking a person as opted out, so each one names the month it applies from.
   */
  'pay.lindung.tab': 'LINDUNG 24 Jam',
  'pay.bands.tab':
    'Jadual caruman',
  'pay.bands.title':
    'Jadual caruman rasmi',
  'pay.bands.subtitle':
    'PERKESO, SIP dan LINDUNG 24 Jam mengikut julat gaji, seperti jadual rasmi',
  'pay.bands.intro':
    'Jadual rasmi mencetak caruman sebagai amaun tetap bagi setiap julat gaji, bukan peratus. Semak perbandingan di bawah dahulu. Jadual hanya digunakan selepas pentadbir menanda "sudah disemak" dan menghidupkannya. Slip yang sudah diluluskan, dibayar atau ditutup tidak berubah.',
  'pay.bands.kwspMissing':
    'KWSP belum dimasukkan: fail rasmi Jadual Ketiga tidak dapat dimuat turun dari laman KWSP, jadi KWSP kekal mengikut peratus dalam tab Kadar Statutori. Fail yang diperlukan:',
  'pay.bands.error.load':
    'Gagal memuatkan jadual caruman',
  'pay.bands.group.state':
    'Status jadual',
  'pay.bands.state.on':
    'Digunakan',
  'pay.bands.state.off':
    'Tidak digunakan',
  'pay.bands.reviewed':
    'Kadar jadual sudah disemak',
  'pay.bands.reviewed.hint':
    'Tanda hanya selepas anda menyemak setiap jadual dengan dokumen rasmi dan membaca perbandingan di bawah. Tiada apa yang menandanya secara automatik. Membuang tanda ini turut mematikan jadual.',
  'pay.bands.enabled':
    'Gunakan jadual dalam larian gaji',
  'pay.bands.enabled.hint':
    'Hidup: PERKESO, SIP dan LINDUNG diambil dari jadual pada larian seterusnya. Mati: kiraan peratus seperti sekarang. Perlu tanda "sudah disemak" dahulu.',
  'pay.bands.adminOnly':
    'Hanya pentadbir boleh menanda jadual sudah disemak atau menghidupkannya.',
  'pay.bands.saved.on':
    'Jadual caruman dihidupkan. Ia digunakan pada larian gaji seterusnya.',
  'pay.bands.saved.reviewed':
    'Jadual ditanda sudah disemak. Ia belum digunakan sehingga dihidupkan.',
  'pay.bands.saved.off':
    'Jadual caruman dimatikan. Larian gaji kekal mengikut peratus.',
  'pay.bands.examples.title':
    'Contoh slip: sebelum dan selepas',
  'pay.bands.examples.subtitle':
    'Gaji pokok sahaja, warganegara bawah 60 tahun, menyertai LINDUNG. Angka yang berubah ditebalkan.',
  'pay.bands.empty':
    'Tiada jadual untuk bulan ini',
  'pay.bands.col.item':
    'Perkara',
  'pay.bands.col.before':
    'kini',
  'pay.bands.col.after':
    'jadual',
  'pay.bands.line.epfEmployee':
    'KWSP pekerja',
  'pay.bands.line.socsoEmployee':
    'PERKESO pekerja',
  'pay.bands.line.eisEmployee':
    'SIP pekerja',
  'pay.bands.line.lindungEmployee':
    'LINDUNG 24 Jam pekerja',
  'pay.bands.line.employeeTotal':
    'Jumlah potongan berkanun',
  'pay.bands.line.netPay':
    'Gaji bersih',
  'pay.bands.line.socsoEmployer':
    'PERKESO majikan',
  'pay.bands.line.eisEmployer':
    'SIP majikan',
  'pay.bands.line.employerTotal':
    'Jumlah caruman majikan',
  'pay.bands.staff.title':
    'Perbandingan setiap staf',
  'pay.bands.staff.subtitle':
    'Gaji pokok dan elaun bercaruman bagi bulan dipilih. Tiada apa disimpan.',
  'pay.bands.month':
    'Bulan',
  'pay.bands.staff.totals':
    'Beza jumlah potongan pekerja {employee}, caruman majikan {employer}. {notes} staf ada amaran kategori.',
  'pay.bands.staff.empty':
    'Tiada staf bergaji',
  'pay.bands.col.staff':
    'Staf',
  'pay.bands.col.wages':
    'Gaji bercaruman',
  'pay.bands.col.category':
    'Kategori',
  'pay.bands.col.employeeBefore':
    'Potongan kini',
  'pay.bands.col.employeeAfter':
    'Potongan jadual',
  'pay.bands.col.diff':
    'Beza pekerja',
  'pay.bands.col.employerDiff':
    'Beza majikan',
  'pay.bands.note.noDob':
    'Tarikh lahir tiada: dianggap bawah 60 tahun (Jenis Pertama, SIP dikenakan). Masukkan tarikh lahir dalam rekod staf.',
  'pay.bands.note.noCitizenship':
    'Warganegara tiada: dianggap warganegara tempatan. Masukkan warganegara dalam rekod staf.',
  'pay.bands.note.joinedAfter55':
    'Mula bekerja pada umur 55 atau lebih: kekal Jenis Pertama kerana sejarah caruman sebelum ini tidak direkodkan. Semak dengan PERKESO.',
  'pay.bands.note.joinedAfter57':
    'Mula bekerja pada umur 57 atau lebih: SIP kekal dikenakan kerana sejarah caruman sebelum ini tidak direkodkan. Semak dengan PERKESO.',
  'pay.bands.note.foreignNoEis':
    'Pekerja asing: tiada SIP (Akta 800, Jadual Pertama perenggan 10). PERKESO dikira seperti pekerja tempatan: Skim Bencana Kerja dan, sejak 1 Julai 2024, Skim Keilatan. Jika staf ini memegang kad pengenalan Malaysia di bawah perenggan 5(3)(c) Peraturan-Peraturan Pendaftaran Negara 1990, SIP masih terpakai: semak dengan PERKESO.',
  'pay.bands.note.categoryNotApplied':
    'Umur atau kewarganegaraan staf ini (60 ke atas, bawah 18, atau pekerja asing) mengubah kategori dalam jadual rasmi, tetapi jadual belum dihidupkan, jadi kiraan peratus biasa digunakan.',
  'pay.bands.note.noBandsSocso':
    'Tiada jadual PERKESO bagi bulan ini: kiraan peratus digunakan.',
  'pay.bands.note.noBandsEis':
    'Tiada jadual SIP bagi bulan ini: kiraan peratus digunakan.',
  'pay.bands.note.noBandsLindung':
    'Tiada jadual LINDUNG bagi bulan ini: kiraan peratus digunakan.',
  'pay.bands.note.unknown':
    'Amaran kategori tidak dikenali',
  'pay.bands.category.first':
    'Jenis Pertama',
  'pay.bands.category.second':
    'Jenis Kedua (60+)',
  'pay.bands.eis.yes':
    'SIP dikenakan',
  'pay.bands.eis.no':
    'Tiada SIP',
  'pay.bands.tables.title':
    'Jadual yang berkuat kuasa',
  'pay.bands.tables.subtitle':
    'Setiap baris diambil dari dokumen rasmi di bawah; klik untuk buka jadual',
  'pay.bands.missingMonth':
    'Tiada jadual bagi bulan ini untuk: {schemes}. Skim itu kekal mengikut peratus.',
  'pay.bands.table.socso.first':
    'PERKESO Jenis Pertama (Akta 4)',
  'pay.bands.table.socso.second':
    'PERKESO Jenis Kedua (Akta 4)',
  'pay.bands.table.eis.all':
    'SIP (Akta 800)',
  'pay.bands.table.lindung.all':
    'LINDUNG 24 Jam (SKBBK)',
  'pay.bands.table.meta':
    '{rows} julat · berkuat kuasa {from} hingga {to}',
  'pay.bands.table.noEnd':
    'kini',
  'pay.bands.col.band':
    'Julat gaji bulanan',
  'pay.bands.col.employer':
    'Majikan',
  'pay.bands.col.employee':
    'Pekerja',
  'pay.bands.band.upTo':
    'Hingga {to}',
  'pay.bands.band.between':
    'Lebih {from} hingga {to}',
  'pay.bands.band.above':
    'Melebihi {from}',
  'pay.lindung.title': 'LINDUNG 24 Jam',
  'pay.lindung.subtitle':
    'Caruman pekerja kepada PERKESO untuk perlindungan 24 jam, termasuk di luar waktu kerja. Kadarnya bertarikh, dan setiap tempoh gaji menggunakan kadar bulannya sendiri.',
  'pay.lindung.who.heading': 'Siapa yang dipotong',
  'pay.lindung.who.start': 'Bermula gaji Jun 2026. Tempoh gaji sebelum Jun 2026 tidak dipotong.',
  'pay.lindung.who.foreign': 'Pekerja asing: wajib, dan tidak boleh menarik diri.',
  'pay.lindung.who.local':
    'Pekerja tempatan (warganegara dan PR): menyertai secara lalai. Yang menarik diri di Portal Lindung Faedah (13 Julai hingga 31 Ogos 2026) ditanda "Menarik diri" pada rekod staf, dan tidak dipotong mulai Julai 2026.',
  'pay.lindung.who.june':
    'Caruman Jun 2026 wajib untuk semua, termasuk yang kemudian menarik diri, dan tidak boleh dituntut balik.',
  'pay.lindung.who.otherEmployer':
    'Bekerja dengan lebih daripada satu majikan: hanya satu majikan memotong. Tanda "Dipotong majikan lain" jika majikan itu bukan kita.',
  'pay.lindung.who.base':
    'Ditanggung sepenuhnya oleh pekerja; tiada syer majikan. Dikira atas gaji yang sama dengan PERKESO, tertakluk kepada siling.',
  'pay.lindung.who.source':
    'Sumber: Soalan Lazim PERKESO LINDUNG 24 Jam Ver2.3 (Jun 2026), disemak 30 Disember 2026.',
  'pay.lindung.rates.title': 'Kadar mengikut bulan',
  'pay.lindung.rates.subtitle':
    'Tempoh gaji menggunakan kadar terkini yang sudah bermula pada bulannya. Fasa 2 (1.00% mulai Jun 2028) dan fasa 3 (1.25% mulai Jun 2031) ditambah apabila tarikhnya diwartakan.',
  'pay.lindung.rates.add': 'Tambah kadar',
  'pay.lindung.rates.empty': 'Tiada kadar. Tanpa kadar, tiada potongan LINDUNG dibuat.',
  'pay.lindung.col.from': 'Mula (bulan)',
  'pay.lindung.col.rate': 'Kadar pekerja',
  'pay.lindung.col.ceiling': 'Siling gaji',
  'pay.lindung.col.note': 'Catatan',
  'pay.lindung.col.phaseEnd': 'Fasa tamat',
  'pay.lindung.staff.wages': 'Gaji PERKESO yang direkod pada slip',
  'pay.lindung.phase.soon':
    'Fasa LINDUNG semasa ({rate}%) tamat pada {endsOn}, {days} hari lagi, dan kadar fasa seterusnya belum dimasukkan. Selepas tarikh itu larian gaji terus memotong {rate}%. Masukkan kadar baharu hanya selepas PERKESO menetapkannya secara rasmi.',
  'pay.lindung.phase.ended':
    'Fasa LINDUNG {rate}% tamat pada {endsOn} ({days} hari lalu) dan tiada kadar baharu dimasukkan, jadi larian gaji masih memotong {rate}%. Semak kadar rasmi PERKESO dan masukkan kadar fasa seterusnya.',
  'pay.lindung.col.actions': 'Tindakan',
  'pay.lindung.col.period': 'Tempoh',
  'pay.lindung.col.month': 'Bulan',
  'pay.lindung.col.status': 'Status',
  'pay.lindung.col.payslips': 'Slip',
  'pay.lindung.col.shortfall': 'Anggaran kekurangan',
  'pay.lindung.affected.title': 'Tempoh terjejas',
  'pay.lindung.affected.subtitle':
    'Tempoh mulai Jun 2026 yang sudah diproses, diluluskan, dibayar atau ditutup tanpa potongan LINDUNG.',
  'pay.lindung.affected.none':
    'Tiada tempoh terjejas. Setiap tempoh mulai Jun 2026 yang sudah dikunci membawa potongan LINDUNG yang sepatutnya.',
  'pay.lindung.affected.warn':
    'Slip dalam tempoh ini tidak diubah. Semak setiap satu dan buat pelarasan dalam tempoh draf berikutnya. Anggaran menggunakan kadar dan status staf semasa.',
  'pay.lindung.form.addTitle': 'Tambah kadar LINDUNG',
  'pay.lindung.form.editTitle': 'Ubah kadar LINDUNG',
  'pay.lindung.form.description':
    'Kadar ini hanya sampai ke tempoh draf yang diproses selepas ini. Slip yang sudah diluluskan kekal seperti dahulu.',
  'pay.lindung.form.month': 'Mula berkuat kuasa',
  'pay.lindung.form.month.hint': 'Bulan caruman pertama. Tidak lebih awal daripada {month}.',
  'pay.lindung.form.rate': 'Kadar pekerja (%)',
  'pay.lindung.form.rate.hint': 'Contohnya 0.75 untuk 0.75%. Paling tinggi 10.',
  'pay.lindung.form.ceiling': 'Siling gaji (RM)',
  'pay.lindung.form.note': 'Catatan',
  'pay.lindung.form.note.hint': 'Dari mana angka ini, untuk orang yang menyemak seterusnya.',
  'pay.lindung.form.phaseEnd': 'Fasa tamat (pilihan)',
  'pay.lindung.form.phaseEnd.hint': 'Hari terakhir fasa ini jika undang-undang menyatakannya. Skrin memberi amaran kira-kira enam bulan sebelum tarikh ini.',
  'pay.lindung.remove.title': 'Buang kadar LINDUNG',
  'pay.lindung.remove.body':
    'Buang kadar {rate}% yang bermula {month}? Tempoh draf selepas ini akan menggunakan kadar sebelumnya. Slip yang sudah diluluskan tidak berubah.',
  'pay.lindung.saved': 'Kadar LINDUNG disimpan.',
  'pay.lindung.removed': 'Kadar LINDUNG dibuang.',
  'pay.lindung.error.load': 'Kadar LINDUNG tidak dapat dimuatkan.',
  'pay.lindung.fault.month': 'Bulan mesti dalam bentuk TTTT-BB.',
  'pay.lindung.fault.beforeStart': 'Kadar tidak boleh bermula sebelum Jun 2026.',
  'pay.lindung.fault.rate': 'Kadar mesti lebih daripada 0 dan tidak melebihi 10%.',
  'pay.lindung.fault.ceiling': 'Siling gaji mesti lebih daripada 0.',

  'pay.lindung.fault.phaseEnd': 'Tarikh tamat fasa tidak sah.',
  'pay.lindung.fault.phaseEndBefore': 'Tarikh tamat fasa tidak boleh sebelum bulan kadar itu bermula.',
  // -------------------------------------------------------------------------
  // AGENT 3 — Gaji berkanun: Cukai & Berkanun, Fail Bayaran, Cukai Saya
  // -------------------------------------------------------------------------
  'nav.statutory.tax': 'Cukai & Berkanun',
  'nav.statutory.files': 'Fail Bayaran',
  'perm.note.statutory.tax':
    'TP1/TP3 staf, cadangan PCB dan ringkasan saraan tahunan. Menulis PCB pada slip gaji juga memerlukan Ubah pada Tempoh & Slip Gaji.',
  'perm.note.statutory.files': 'Templat fail bank dan log fail yang telah dijana.',
  'perm.note.statutory.generate':
    'Menjana fail bank dan fail PERKESO. Ini membuka nombor akaun bank staf di dalam fail, jadi berikan kepada pegawai gaji sahaja.',
  'statutory.action.generate': 'Jana fail',
  'statutory.action.remove': 'Buang',
  'statutory.yes': 'Ya',
  'statutory.no': 'Tidak',
  'statutory.notRecorded': 'Belum direkod',

  'statutory.title': 'Cukai & Berkanun',
  'statutory.subtitle': 'TP1/TP3 staf, cadangan PCB, ringkasan saraan tahunan dan tetapan berkanun.',
  'statutory.tab.tax': 'TP1/TP3',
  'statutory.tab.pcb': 'Cadangan PCB',
  'statutory.tab.yearly': 'Ringkasan Tahunan',
  'statutory.tab.settings': 'Tetapan',

  'statutory.field.year': 'Tahun',
  'statutory.field.period': 'Tempoh gaji',
  'statutory.field.taxNo': 'No. cukai pendapatan',
  'statutory.field.marital': 'Taraf perkahwinan',
  'statutory.field.spouseWorking': 'Pasangan bekerja',
  'statutory.field.children': 'Bilangan anak',
  'statutory.field.residency': 'Taraf pemastautin',
  'statutory.field.childrenUnder18': 'Anak bawah 18 tahun',
  'statutory.field.childrenStudying': 'Anak belajar (18 tahun ke atas)',
  'statutory.field.childrenDisabled': 'Anak kurang upaya',
  'statutory.field.disabledSelf': 'Pekerja kurang upaya',
  'statutory.field.spouseDisabled': 'Pasangan kurang upaya',
  'statutory.field.prevEmployerName': 'Majikan terdahulu',
  'statutory.field.prevEmployerTaxNo': 'No. E majikan terdahulu',
  'statutory.field.prevFrom': 'Dari',
  'statutory.field.prevTo': 'Hingga',
  'statutory.field.prevGross': 'Saraan kasar terdahulu (RM)',
  'statutory.field.prevEpf': 'KWSP terdahulu (RM)',
  'statutory.field.prevPcb': 'PCB terdahulu (RM)',
  'statutory.field.prevZakat': 'Zakat terdahulu (RM)',
  'statutory.field.prevOther': 'Potongan lain terdahulu (RM)',
  'statutory.field.note': 'Catatan',
  'statutory.residency.resident': 'Pemastautin',
  'statutory.residency.nonResident': 'Bukan pemastautin',

  'statutory.tax.note':
    'Masukkan butiran daripada borang TP1 dan TP3 LHDN yang diserahkan oleh staf. Sistem tidak menyemak had pelepasan; semak dengan borang tahun berkenaan.',
  'statutory.tax.pickHint': 'Pilih staf untuk melihat TP1/TP3 bagi tahun yang dipilih.',
  'statutory.tax.staffFacts': 'Maklumat dari rekod staf',
  'statutory.tax.staffFactsHint': 'Ubah maklumat ini dalam rekod staf, bukan di sini.',
  'statutory.tax.tp3Title': 'TP3 dan maklumat cukai {year}',
  'statutory.tax.tp3Hint': 'Saraan daripada majikan terdahulu dalam tahun yang sama, serta maklumat keluarga untuk PCB.',
  'statutory.tax.save': 'Simpan TP3',
  'statutory.tax.saved': 'Maklumat TP3 disimpan.',
  'statutory.tax.fault.year': 'Tahun tidak sah.',
  'statutory.tax.fault.children': 'Bilangan anak mesti nombor bulat antara 0 dan 30.',
  'statutory.tax.fault.amount': 'Amaun mesti 0 atau lebih, dalam sen.',
  'statutory.tax.fault.prevOutsideYear': 'Tarikh mesti dalam tahun yang sama.',
  'statutory.tax.fault.prevOrder': 'Tarikh tamat tidak boleh sebelum tarikh mula.',
  'statutory.tax.fault.prevEmployer': 'Nyatakan majikan terdahulu apabila ada amaun TP3.',

  'statutory.relief.title': 'TP1: potongan dan rebat {year}',
  'statutory.relief.hint': 'Satu baris bagi setiap tuntutan dalam borang TP1, mengikut bulan ia diserahkan.',
  'statutory.relief.add': 'Tambah baris TP1',
  'statutory.relief.edit': 'Ubah baris TP1',
  'statutory.relief.empty': 'Tiada baris TP1 bagi tahun ini.',
  'statutory.relief.categoryHint': 'Tulis kategori seperti dalam borang TP1 LHDN.',
  'statutory.relief.saved': 'Baris TP1 disimpan.',
  'statutory.relief.removed': 'Baris TP1 dibuang.',
  'statutory.relief.kind.relief': 'Potongan',
  'statutory.relief.kind.rebate': 'Rebat',
  'statutory.relief.kind.zakat': 'Zakat / fitrah',
  'statutory.relief.fault.month': 'Bulan mesti antara 1 dan 12.',
  'statutory.relief.fault.kind': 'Jenis tidak sah.',
  'statutory.relief.fault.category': 'Kategori diperlukan (paling banyak 120 aksara).',
  'statutory.relief.fault.amount': 'Amaun mesti lebih daripada 0, dalam sen.',
  'statutory.column.month': 'Bulan',
  'statutory.column.kind': 'Jenis',
  'statutory.column.category': 'Kategori',
  'statutory.column.amount': 'Amaun (RM)',
  'statutory.column.staff': 'Staf',
  'statutory.column.gross': 'Kasar (RM)',
  'statutory.column.currentPcb': 'PCB pada slip',
  'statutory.column.suggestion': 'Cadangan',
  'statutory.column.payslips': 'Slip',
  'statutory.column.epf': 'KWSP',
  'statutory.column.socso': 'PERKESO/SIP',
  'statutory.column.pcb': 'PCB',

  'statutory.pcb.disclaimer':
    'Angka cadangan mengikut spesifikasi pengiraan PCB yang diterbitkan LHDN dan mesti disemak dengan kalkulator PCB LHDN sendiri. Sistem ini tidak disahkan oleh LHDN. PCB masih boleh dimasukkan sendiri pada slip gaji.',
  'statutory.pcb.off': 'Pengiraan PCB dimatikan dalam Tetapan. Masukkan PCB sendiri pada slip gaji seperti biasa.',
  'statutory.pcb.specPending':
    'Pengiraan PCB bagi tahun {year} belum tersedia: Spesifikasi Kaedah Pengiraan Berkomputer PCB LHDN belum diperoleh. Masukkan PCB sendiri pada slip gaji.',
  'statutory.pcb.locked': 'Tempoh ini sudah diluluskan, dibayar atau ditutup. Slip gajinya tidak diubah.',
  'statutory.pcb.compute': 'Kira cadangan',
  'statutory.pcb.computed': 'Cadangan PCB dikira. Semak setiap angka sebelum menerima.',
  'statutory.pcb.engine': 'Pengiraan: {title}',
  'statutory.pcb.empty': 'Tiada slip gaji dalam tempoh ini.',
  'statutory.pcb.noDeclaration': 'tiada TP1/TP3',
  'statutory.pcb.stale': 'Angka telah berubah; kira semula',
  'statutory.pcb.accept': 'Terima cadangan',
  'statutory.pcb.accepted': 'PCB ditulis pada slip gaji.',
  'statutory.pcb.override': 'Masukkan angka lain',
  'statutory.pcb.overrideHint': 'Cadangan sistem: RM {amount}. Angka yang anda masukkan akan ditulis pada slip gaji.',
  'statutory.pcb.overridden': 'Angka PCB anda ditulis pada slip gaji.',
  'statutory.pcb.fault.amount': 'Amaun mesti dalam sen.',
  'statutory.pcb.status.suggested': 'Cadangan',
  'statutory.pcb.status.accepted': 'Diterima',
  'statutory.pcb.status.overridden': 'Diganti',
  'statutory.error.pcbDisabled': 'Pengiraan PCB dimatikan dalam Tetapan. PCB masih boleh dimasukkan sendiri pada slip gaji.',
  'statutory.error.stale': 'Angka slip gaji atau TP1/TP3 telah berubah sejak cadangan dikira. Kira semula dahulu.',
  'statutory.error.locked': 'Tempoh ini sudah dikunci. Tiada apa ditulis.',
  'statutory.error.notApproved': 'Fail hanya dijana daripada tempoh yang telah diluluskan.',
  'statutory.error.employerCode': 'Kod majikan PERKESO belum ditetapkan dalam Tetapan Cukai & Berkanun.',
  'statutory.error.cancelled': 'Slip gaji ini sudah dibatalkan.',

  'statutory.yearly.notEa':
    'Bukan Borang EA rasmi. Ringkasan ini dijumlahkan daripada slip gaji yang telah dibayar dalam tahun itu, untuk disalin ke dalam Borang EA LHDN.',
  'statutory.yearly.unpaid': '{count} tempoh dalam tahun ini telah diluluskan tetapi belum dibayar, jadi belum dikira.',
  'statutory.yearly.empty': 'Tiada slip gaji dibayar dalam tahun ini.',

  'statutory.settings.readOnly': 'Hanya pemegang kebenaran Ubah pada Tetapan Gaji boleh menukar tetapan ini.',
  'statutory.settings.pcbEnabled': 'Hidupkan cadangan PCB',
  'statutory.settings.pcbEnabledHint':
    'Lalai MATI. Walaupun hidup, tiada angka ditulis pada slip gaji sehingga pegawai menerima atau menggantinya, dan tempoh yang dikunci tidak diubah.',
  'statutory.settings.employerTaxNo': 'No. majikan LHDN (No. E)',
  'statutory.settings.employerTaxNoHint': 'Dicetak pada ringkasan saraan tahunan.',
  'statutory.settings.employerEpfNo': 'No. majikan KWSP',
  'statutory.settings.perkesoEmployerCode': 'Kod majikan PERKESO',
  'statutory.settings.perkesoEmployerCodeHint': 'Hingga 12 huruf dan nombor, seperti dalam ASSIST. Diperlukan untuk fail PERKESO.',
  'statutory.settings.perkesoSsmNo': 'No. MyCoID / SSM',
  'statutory.settings.saved': 'Tetapan disimpan.',
  'statutory.settings.fault.pcbEnabled': 'Nilai tidak sah.',
  'statutory.settings.fault.employerTaxNo': 'No. E: huruf, nombor dan ruang sahaja (hingga 20).',
  'statutory.settings.fault.employerEpfNo': 'No. KWSP: huruf dan nombor sahaja (hingga 20).',
  'statutory.settings.fault.perkesoEmployerCode': 'Kod majikan PERKESO: huruf dan nombor sahaja (hingga 12).',
  'statutory.settings.fault.perkesoSsmNo': 'No. MyCoID/SSM: huruf, nombor dan sengkang sahaja (hingga 20).',
  'statutory.sources.title': 'Dokumen rasmi',
  'statutory.sources.hint': 'Format dan angka hanya diambil daripada dokumen rasmi yang telah dibaca. Yang belum diperoleh perlu dimuat turun oleh pemilik sistem.',
  'statutory.sources.obtained': 'Telah diperoleh dan digunakan',
  'statutory.sources.needed': 'Diperlukan (belum diperoleh)',

  'statutory.files.title': 'Fail Bayaran',
  'statutory.files.subtitle': 'Fail bank dan fail caruman PERKESO daripada slip gaji yang telah diluluskan.',
  'statutory.files.tab.generate': 'Jana Fail',
  'statutory.files.tab.templates': 'Templat Bank',
  'statutory.files.tab.logs': 'Log',
  'statutory.files.noGenerate': 'Anda boleh melihat skrin ini tetapi tidak boleh menjana fail.',
  'statutory.files.periodHint': 'Hanya tempoh yang telah diluluskan, dibayar atau ditutup.',
  'statutory.files.noPeriods': 'Tiada tempoh yang diluluskan',
  'statutory.files.bankTitle': 'Fail bank',
  'statutory.files.bankHint':
    'Gaji bersih setiap slip yang diluluskan, dalam susun atur templat bank. Nombor akaun dibuka hanya untuk fail ini dan setiap fail direkod dalam log.',
  'statutory.files.noTemplates': 'Belum ada templat bank aktif. Sediakan templat daripada dokumen format fail bank anda dalam tab Templat Bank.',
  'statutory.files.template': 'Templat bank',
  'statutory.files.skipMissing': 'Jana tanpa staf yang tiada nombor akaun',
  'statutory.files.skipMissingHint': 'Mereka tidak dimasukkan dan perlu dibayar dengan cara lain. Senarai mereka direkod dalam log.',
  'statutory.files.bankGenerate': 'Jana fail bank',
  'statutory.files.perkesoTitle': 'Fail caruman PERKESO (PERKESO + SIP + LINDUNG 24 Jam)',
  'statutory.files.perkesoHint':
    'Fail teks untuk ASSIST mengikut "Combine SOCSO + EIS Contribution Text File Format" v2.1 PERKESO. Angka diambil terus daripada slip gaji.',
  'statutory.files.perkesoGenerate': 'Jana fail PERKESO',
  'statutory.files.pending':
    'Fail e-Caruman KWSP, fail CP39 LHDN dan Borang EA rasmi belum dibina kerana dokumen format rasminya belum diperoleh. Lihat senarai di Cukai & Berkanun › Tetapan.',
  'statutory.files.generated': 'Fail dijana dan direkod dalam log.',

  'statutory.template.count': '{count} templat',
  'statutory.template.hint': 'Tiada format bank disediakan. Setiap templat disediakan daripada dokumen format fail bank itu sendiri.',
  'statutory.template.add': 'Templat baharu',
  'statutory.template.edit': 'Ubah templat',
  'statutory.template.empty': 'Belum ada templat.',
  'statutory.template.warning':
    'Sediakan susun atur ini tepat seperti dokumen spesifikasi fail bank anda. Semak pratonton dan uji dengan bank sebelum digunakan untuk bayaran sebenar.',
  'statutory.template.name': 'Nama templat',
  'statutory.template.bankName': 'Bank',
  'statutory.template.source': 'Dokumen sumber',
  'statutory.template.sourceHint': 'Tajuk dan versi dokumen format fail daripada bank.',
  'statutory.template.layout': 'Susun atur',
  'statutory.template.layout.delimited': 'Berpemisah',
  'statutory.template.layout.fixed': 'Lebar tetap',
  'statutory.template.delimiter': 'Pemisah',
  'statutory.template.tab': 'Tab',
  'statutory.template.quoting': 'Petikan',
  'statutory.template.quoting.none': 'Tiada',
  'statutory.template.quoting.asNeeded': 'Bila perlu',
  'statutory.template.quoting.all': 'Semua',
  'statutory.template.lineEnding': 'Hujung baris',
  'statutory.template.fileName': 'Nama fail',
  'statutory.template.header': 'Baris kepala',
  'statutory.template.columns': 'Lajur setiap rekod',
  'statutory.template.footer': 'Baris kaki',
  'statutory.template.addLine': 'Tambah baris',
  'statutory.template.removeLine': 'Buang baris',
  'statutory.template.line': 'Baris {number}',
  'statutory.template.addColumn': 'Tambah lajur',
  'statutory.template.moveUp': 'Naik',
  'statutory.template.moveDown': 'Turun',
  'statutory.template.col.source': 'Sumber',
  'statutory.template.col.value': 'Teks',
  'statutory.template.col.format': 'Format',
  'statutory.template.col.width': 'Lebar',
  'statutory.template.col.align': 'Jajaran',
  'statutory.template.col.pad': 'Isian',
  'statutory.template.col.truncate': 'Potong',
  'statutory.template.auto': 'Auto',
  'statutory.template.align.left': 'Kiri',
  'statutory.template.align.right': 'Kanan',
  'statutory.template.pad.none': 'Tiada',
  'statutory.template.pad.space': 'Ruang',
  'statutory.template.pad.zero': 'Sifar',
  'statutory.template.active': 'Aktif',
  'statutory.template.inactive': 'Tidak aktif',
  'statutory.template.preview': 'Pratonton',
  'statutory.template.saved': 'Templat disimpan.',
  'statutory.template.removed': 'Templat dibuang.',
  'statutory.template.fault.layout': 'Susun atur tidak sah.',
  'statutory.template.fault.delimiter': 'Pilih pemisah untuk susun atur berpemisah.',
  'statutory.template.fault.quoting': 'Pilihan petikan tidak sah.',
  'statutory.template.fault.lineEnding': 'Hujung baris tidak sah.',
  'statutory.template.fault.noColumns': 'Rekod memerlukan sekurang-kurangnya satu lajur.',
  'statutory.template.fault.tooManyLines': 'Paling banyak 5 baris kepala dan 5 baris kaki.',
  'statutory.template.fault.tooManyColumns': 'Paling banyak 60 lajur sebaris.',
  'statutory.template.fault.emptyLine': 'Setiap baris memerlukan sekurang-kurangnya satu lajur.',
  'statutory.template.fault.source': 'Sumber lajur tidak sah di tempat ini.',
  'statutory.template.fault.literal': 'Teks tetap mesti huruf ASCII, hingga 200 aksara.',
  'statutory.template.fault.format': 'Format tidak sesuai dengan sumber lajur.',
  'statutory.template.fault.widthRequired': 'Susun atur lebar tetap memerlukan lebar bagi setiap lajur.',
  'statutory.template.fault.width': 'Lebar mesti antara 1 dan 500.',
  'statutory.template.fault.align': 'Jajaran tidak sah.',
  'statutory.template.fault.pad': 'Isian tidak sah, atau isian tanpa lebar.',
  'statutory.template.fault.truncate': 'Nombor akaun, nombor KP, nombor pekerja dan nombor slip tidak boleh dipotong.',
  'statutory.source.literal': 'Teks tetap',
  'statutory.source.sequence': 'Nombor urutan',
  'statutory.source.staff.employeeNo': 'No. pekerja',
  'statutory.source.staff.fullName': 'Nama staf',
  'statutory.source.staff.icNo': 'No. KP',
  'statutory.source.staff.bankName': 'Nama bank staf',
  'statutory.source.staff.bankAccount': 'No. akaun bank',
  'statutory.source.payslip.payslipNo': 'No. slip gaji',
  'statutory.source.payslip.netPay': 'Gaji bersih',
  'statutory.source.period.code': 'Kod tempoh',
  'statutory.source.period.paymentDate': 'Tarikh bayaran',
  'statutory.source.summary.count': 'Bilangan rekod',
  'statutory.source.summary.total': 'Jumlah gaji bersih',
  'statutory.source.file.date': 'Tarikh fail dijana',
  'statutory.format.asIs': 'Seperti direkod',
  'statutory.format.upper': 'HURUF BESAR',
  'statutory.format.digits': 'Digit sahaja',
  'statutory.format.decimal': '1234.56',
  'statutory.format.cents': 'Sen (123456)',

  'statutory.log.empty': 'Belum ada fail dijana.',
  'statutory.log.when': 'Masa',
  'statutory.log.kind': 'Jenis',
  'statutory.log.file': 'Fail',
  'statutory.log.rows': 'Rekod',
  'statutory.log.by': 'Oleh',
  'statutory.log.kind.bank': 'Fail bank',
  'statutory.log.kind.perkeso': 'Fail PERKESO',
  'statutory.log.kind.yearly': 'Ringkasan tahunan',

  'my.statutory.link': 'Cukai saya (TP1/TP3)',
  'my.statutory.title': 'Cukai saya {year}',
  'my.statutory.subtitle': 'Maklumat TP1 dan TP3 yang direkod oleh HR.',
  'my.statutory.note': 'Untuk menukar apa-apa di sini, serahkan borang TP1 atau TP3 LHDN kepada HR.',
  'my.statutory.tp3': 'TP3: majikan terdahulu',
  'my.statutory.tp1': 'TP1: potongan dan rebat',
  'my.statutory.none': 'Tiada TP3 direkod bagi tahun ini.',
  'my.statutory.noReliefs': 'Tiada TP1 direkod bagi tahun ini.',
  // -------------------------------------------------------------------------
  // Integrasi › SMS melalui Infobip
  // -------------------------------------------------------------------------
  'sms.title': 'SMS melalui Infobip',
  'sms.error.load': 'Gagal memuatkan tetapan SMS',
  'sms.error.clear': 'Gagal membuang kunci',
  'sms.error.test': 'Gagal menjalankan ujian',
  'sms.saved': 'Tetapan SMS disimpan.',
  'sms.cleared':
    'Kunci API dibuang. Saluran dimatikan sekali — ia tidak boleh menghantar tanpa kunci.',
  'sms.test.sent': 'SMS ujian dihantar.',
  'sms.test.failed': 'Ujian gagal.',

  'sms.hint':
    'Dapatkan kunci API dari portal Infobip: Account Settings › API Keys, dengan skop {scope}. Base URL adalah unik untuk akaun anda — ia bukan {wrongHost}.',

  'sms.apiKey': 'Kunci API',
  'sms.apiKey.hint': 'Disulitkan sebelum disimpan dan tidak pernah dipulangkan ke pelayar.',
  'sms.apiKey.aria': 'Kunci API Infobip',
  'sms.apiKey.stored': 'Tersimpan — biarkan kosong untuk kekalkan',
  'sms.apiKey.clear': 'Buang kunci tersimpan',

  'sms.baseUrl': 'Base URL',
  'sms.baseUrl.hint': 'Host API Infobip yang unik untuk akaun anda.',
  'sms.senderId': 'Sender ID',
  'sms.senderId.hint':
    'Pengirim berdaftar dengan Infobip — nombor pendek atau alfanumerik. Semasa percubaan, gunakan ServiceSMS.',
  /**
   * The failure mode with no error anywhere.
   *
   * An unregistered sender is accepted by the API and then dropped by the carrier, so nothing in
   * any log says the message never arrived. Stated on the screen because there is no other way to
   * find out.
   */
  'sms.senderId.note':
    'Sender ID yang tidak berdaftar diterima oleh API dan kemudian dijatuhkan oleh pembawa — tiada ralat di mana-mana. Sahkan ia berdaftar pada akaun Infobip anda.',

  'sms.group.triggers': 'Pencetus Notifikasi',
  'sms.group.triggers.subtitle':
    'Peristiwa sistem yang menghantar SMS kepada nombor telefon staf berkenaan.',
  'sms.triggers.count': '{count} dipilih',
  'sms.disabled.hint':
    'Saluran dimatikan: tetapan disimpan tetapi tiada SMS dihantar, termasuk oleh pencetus di atas.',

  'sms.group.test': 'Hantar SMS Ujian',
  'sms.group.test.subtitle':
    'Menghantar mesej sebenar melalui Infobip. Ia dibil seperti mana-mana SMS lain.',
  'sms.test.lastResult': 'Keputusan terakhir',
  'sms.test.phone': 'Nombor telefon',
  'sms.test.phone.hint': 'Sertakan kod negara. 012… ditukar kepada 6012… secara automatik.',
  'sms.test.phone.aria': 'Nombor telefon ujian',
  'sms.test.message': 'Mesej',
  'sms.test.message.aria': 'Mesej ujian',
  'sms.test.default': 'Ini SMS ujian dari Pin TAMs, Hospital Sibu.',
  'sms.test.submit': 'Hantar ujian',
  /**
   * Segments, not characters.
   *
   * One character outside GSM 03.38 drops the limit from 160 to 70 and turns one message into
   * three. That is a tripled bill rather than an error, so it has to be visible while typing.
   */
  'sms.segments.characters': '{count}/{limit} aksara',
  'sms.segments.billed': '{count} segmen dibil',
  'sms.segments.unicode': 'mengandungi aksara bukan-GSM, jadi had turun ke 70',
  'sms.test.mustEnable':
    'Hidupkan saluran dan simpan sebelum menguji — ujian yang lulus terhadap saluran yang dimatikan mengesahkan sesuatu yang tetap tidak akan menghantar.',

  // -------------------------------------------------------------------------
  // Integrasi › Telegram
  // -------------------------------------------------------------------------
  'telegram.title': 'Notifikasi Telegram',
  'telegram.error.load': 'Gagal memuatkan tetapan Telegram',
  'telegram.error.clear': 'Gagal membuang token',
  'telegram.error.verify': 'Gagal menyahkan token',
  'telegram.error.test': 'Gagal menjalankan ujian',
  'telegram.saved.unverified':
    'Tetapan disimpan. Nama bot belum dapat dibaca — sahkan token untuk mendapatkannya.',
  'telegram.saved.withBot': 'Tetapan disimpan. Bot: @{username}',
  'telegram.cleared':
    'Token bot dibuang. Saluran dimatikan sekali — ia tidak boleh menghantar tanpa token.',
  'telegram.verify.ok': 'Token sah. Bot: {name}',
  'telegram.verify.failed': 'Token tidak dapat disahkan.',
  'telegram.test.sent': 'Mesej ujian dihantar.',
  'telegram.test.failed': 'Ujian gagal.',

  'telegram.hint':
    'Mesej {botFather} untuk mencipta bot dan mendapatkan tokennya. Tambah bot itu ke channel anda sebagai administrator, kemudian gunakan nama channel ({channelName}) atau ID numeriknya ({channelId}).',

  'telegram.botToken': 'Token bot',
  'telegram.botToken.hint':
    'Disulitkan sebelum disimpan. Sesiapa yang memilikinya boleh menghantar sebagai bot ini.',
  'telegram.botToken.stored': 'Tersimpan — biarkan kosong untuk kekalkan',
  'telegram.botToken.clear': 'Buang token tersimpan',

  'telegram.botUsername': 'Nama pengguna bot',
  'telegram.botUsername.hint': 'Dibaca dari Telegram apabila token disahkan, bukan ditaip.',
  'telegram.botUsername.none': '— belum disahkan —',

  'telegram.chatId': 'Channel ID',
  'telegram.chatId.hint':
    'Di mana mesej disiarkan. Bot mesti menjadi administrator channel itu.',
  'telegram.ownerUserId': 'ID pengguna pemilik',
  'telegram.ownerUserId.hint':
    'Pilihan. ID numerik Telegram untuk makluman terus. Bot tidak boleh memulakan perbualan sehingga orang itu menghantar /start kepadanya.',
  'telegram.ownerUsername': 'Nama pengguna pemilik',
  'telegram.ownerUsername.hint': 'Pilihan. Untuk rujukan sahaja.',

  'telegram.group.triggers': 'Pencetus Notifikasi',
  'telegram.group.triggers.subtitle':
    'Peristiwa sistem yang menyiarkan mesej ke channel Telegram.',
  'telegram.triggers.count': '{count} dipilih',
  'telegram.disabled.hint':
    'Saluran dimatikan: tetapan disimpan tetapi tiada mesej dihantar, termasuk oleh pencetus di atas.',

  'telegram.group.test': 'Uji Sambungan',
  'telegram.test.lastResult': 'Keputusan terakhir',
  'telegram.action.verify': 'Sahkan token bot',
  'telegram.action.send': 'Hantar ke channel',
  /**
   * The two buttons answer different questions.
   *
   * Saying so is what stops somebody retyping a perfectly good token because the channel post
   * failed. A token that verifies but cannot post means the bot was never made an administrator,
   * and no amount of retyping fixes that.
   */
  'telegram.test.note':
    '{verify} hanya membuktikan token itu sah — ia tidak menghantar apa-apa. {send} membuktikan bot itu benar-benar dibenarkan menyiarkan di sana. Token yang sah tetapi gagal menyiarkan bermakna bot belum dijadikan administrator channel.',
  'telegram.test.note.verify': 'Sahkan token',
  'telegram.test.note.send': 'Hantar ke channel',

  // -------------------------------------------------------------------------
  // Tetapan › Keselamatan
  // -------------------------------------------------------------------------
  'security.error.load': 'Gagal memuatkan tetapan keselamatan',
  'security.saved': 'Dasar keselamatan disimpan. Berkuat kuasa dalam beberapa saat.',

  'security.group.posture': 'Keadaan Semasa',
  'security.group.posture.subtitle':
    'Dibaca terus dari pangkalan data setiap kali skrin ini dibuka.',
  'security.posture.locked': 'Akaun dikunci sekarang',
  'security.posture.failed': 'Log masuk gagal (24 jam)',
  'security.posture.tokens': 'Token API aktif',
  'security.posture.expiring': 'Token luput dalam 14 hari',
  'security.posture.webhooks': 'Webhook sedang gagal',

  'security.group.login': 'Log Masuk & Kata Laluan',
  'security.group.login.subtitle':
    'Dibaca pada setiap percubaan log masuk dan setiap penukaran kata laluan.',

  'security.maxFailedLogins': 'Percubaan sebelum dikunci',
  'security.maxFailedLogins.hint':
    'Minimum 3. Satu percubaan akan mengunci seseorang keluar dari akaun sendiri kerana satu salah taip.',
  'security.lockoutMinutes': 'Tempoh kunci',
  'security.lockoutMinutes.hint':
    'Berapa lama akaun ditolak selepas had percubaan dicapai. Kunci luput sendiri; tiada siapa perlu membukanya.',
  'security.passwordMinLength': 'Panjang minimum kata laluan',
  'security.passwordMinLength.hint':
    'Dikuatkuasakan pada penciptaan akaun dan pada setiap penukaran kata laluan, termasuk oleh administrator.',
  'security.passwordMinLength.note':
    'Panjang minimum tidak menyemak kata laluan lama. Ia berkuat kuasa pada penukaran seterusnya — memaksa 5000 orang menukar serta-merta akan menghasilkan lima ribu kata laluan yang ditulis pada nota melekat.',

  'security.group.tokens': 'Token API',
  'security.tokenDefaultDays': 'Tempoh sah lalai',
  'security.tokenDefaultDays.hint':
    'Nilai yang dicadangkan bila token baharu dikeluarkan. Sifar bermakna tanpa luput.',
  'security.rotationGraceHours': 'Tempoh rahmat putaran',
  'security.rotationGraceHours.hint':
    'Berapa lama token lama kekal sah selepas diputar, supaya deployment boleh mengambil nilai baharu tanpa tingkap kegagalan.',
  /**
   * Why there is no rotate-on-a-timer switch.
   *
   * Rotating a static credential on a schedule breaks every integration holding it, silently, at
   * whatever hour the timer fires. The grace period exists for a rotation somebody pressed.
   */
  'security.rotation.note':
    'Tiada putaran automatik, dan itu keputusan yang disengajakan. Memutar kredensial statik pada pemasa memutuskan setiap integrasi yang memegangnya tanpa sesiapa diberitahu. Tempoh rahmat ini adalah untuk putaran yang {emphasis}, yang bermakna ada orang yang tahu ia berlaku dan boleh mengemas kini penerima.',
  'security.rotation.note.emphasis': 'seseorang tekan',

  'security.group.env': 'Ditetapkan Semasa Deploy',
  'security.env.require2fa': '2FA wajib untuk admin',
  'security.env.sessionTtl': 'Tempoh sesi',
  'security.env.sessionTtl.value': '{hours} jam',
  'security.env.connectorMode': 'Mod sambungan',
  'security.env.nodeEnv': 'Persekitaran',
  /**
   * A switch here would be a lie.
   *
   * These are read once at boot, so flipping a database row would leave the screen disagreeing
   * with the running server — worse than having no control at all.
   */
  'security.env.note':
    'Nilai ini dibaca sekali semasa pelayan dimulakan. Menjadikannya boleh disunting di sini akan menghasilkan kawalan yang senyap tidak berbuat apa-apa — skrin akan berkata satu perkara dan pelayan yang sedang berjalan akan berkata yang lain. Tukar dalam fail {envFile}, kemudian mulakan semula.',
  'security.env.no2fa':
    '{emphasis} Itu sesuai untuk pembangunan dan tidak sesuai untuk produksi: satu kata laluan yang terbocor sudah cukup untuk mendapatkan akses penuh, termasuk kuasa mengeluarkan token API. Hidupkan sebelum sistem ini digunakan sebenar.',
  'security.env.no2fa.emphasis': 'REQUIRE_ADMIN_2FA dimatikan.',
  'error.login.totpRequired': 'Kod 2FA diperlukan',
  'error.login.totpInvalid': 'Kod 2FA tidak sah',
  'error.login.totpSetupRequired': 'Akaun admin perlu menyiapkan 2FA sebelum log masuk',
  'security.group.twoFactor': 'Pengesahan Dua Faktor (2FA)',
  'security.group.twoFactor.subtitle': 'Sama ada akaun admin mesti ada 2FA untuk log masuk. Akaun staf tidak menggunakan 2FA.',
  'security.twoFactor.mode': '2FA untuk akaun admin',
  'security.twoFactor.mode.hint': 'Wajib: akaun admin tanpa 2FA tidak boleh log masuk. Pilihan: akaun tanpa 2FA log masuk dengan kata laluan sahaja; akaun yang sudah mendaftar masih diminta kod dan boleh mematikannya sendiri di Profil.',
  'security.twoFactor.mode.required': 'Wajib untuk akaun admin',
  'security.twoFactor.mode.optional': 'Pilihan',
  'security.twoFactor.source.environment': 'Belum dipilih di skrin ini, jadi mengikut fail persekitaran pelayan: {mode}.',
  'security.twoFactor.source.setting': 'Dipilih di skrin ini.',
  'security.twoFactor.warning': 'Tanpa 2FA, akaun hanya dilindungi kata laluan. Had cubaan log masuk dan kunci akaun kekal berfungsi.',
  'security.twoFactor.requiredWarning': 'Jika Wajib, akaun admin tanpa 2FA tidak akan boleh log masuk. Tiada skrin untuk mendaftar 2FA; pendaftaran dibuat oleh pentadbir sistem.',
  'security.twoFactor.saved': 'Tetapan 2FA disimpan.',
  'security.twoFactor.refuse.selfLockout': 'Akaun anda sendiri belum ada 2FA. Jika 2FA dijadikan Wajib, anda tidak boleh log masuk semula untuk mengubahnya. Minta admin yang sudah ada 2FA membuat perubahan ini.',
  'security.env.require2faDefault': 'Lalai 2FA dari fail persekitaran',
  'settings.env.twoFactorOptional': '2FA ialah pilihan: akaun admin tanpa 2FA log masuk dengan kata laluan sahaja. Tetapan ini di Tetapan › Integrasi › Keselamatan.',
  'profile.group.twoFactor': 'Pengesahan Dua Faktor (2FA)',
  'profile.twoFactor.status.on': '2FA aktif pada akaun ini: log masuk meminta kod daripada aplikasi pengesah.',
  'profile.twoFactor.status.off': 'Akaun ini tiada 2FA: log masuk hanya memerlukan kata laluan.',
  'profile.twoFactor.requiredNote': '2FA wajib untuk akaun admin, jadi ia tidak boleh dimatikan di sini.',
  'profile.twoFactor.password': 'Kata laluan semasa',
  'profile.twoFactor.disable': 'Matikan 2FA',
  'profile.twoFactor.disable.hint': 'Selepas dimatikan, log masuk hanya memerlukan kata laluan. Untuk mendaftar semula 2FA, hubungi pentadbir sistem.',
  'profile.twoFactor.disabled': '2FA dimatikan. Log masuk seterusnya hanya memerlukan kata laluan.',
  'profile.twoFactor.refuse.locked': 'Akaun ini dikunci sementara kerana terlalu banyak cubaan. Cuba lagi kemudian.',
  'profile.twoFactor.refuse.none': 'Akaun ini tiada 2FA untuk dimatikan.',
  'profile.twoFactor.refuse.required': '2FA wajib untuk akaun admin, jadi ia tidak boleh dimatikan.',
  'profile.twoFactor.refuse.password': 'Kata laluan semasa tidak betul.',
  'users.twoFactor.reset': 'Set semula 2FA',
  'users.twoFactor.reset.title': 'Set semula 2FA bagi {email}?',
  'users.twoFactor.reset.body': 'Kod daripada aplikasi pengesah lama tidak akan diterima lagi. Perubahan ini dicatat dalam log audit.',
  'users.twoFactor.reset.bodyRequired': '2FA kini Wajib: akaun ini tidak akan boleh log masuk sehingga 2FA didaftarkan semula oleh pentadbir sistem.',
  'users.twoFactor.reset.submit': 'Set semula 2FA',
  'users.twoFactor.reset.done': '2FA {email} ditetapkan semula.',
  'users.twoFactor.refuse.self': 'Anda tidak boleh menetapkan semula 2FA anda sendiri di sini. Matikannya di Profil, yang meminta kata laluan anda.',
  'users.twoFactor.refuse.none': 'Akaun ini tiada 2FA untuk ditetapkan semula.',

  'security.action.reset': 'Kembali ke nilai lalai',
  'security.unit.attempts': 'percubaan',
  'security.unit.minutes': 'minit',
  'security.unit.characters': 'aksara',
  'security.unit.hours': 'jam',
  'security.unit.days': 'hari',

  // -------------------------------------------------------------------------
  // Profil Saya
  //
  // The organising idea is two cards: what the person owns and what the organisation owns.
  // The read-only card states WHY each field is read-only, because without that it reads as
  // fields somebody forgot to make editable.
  // -------------------------------------------------------------------------
  'profile.title': 'Profil Saya',
  'profile.subtitle':
    'Butiran anda sendiri. Yang diuruskan oleh HR dipaparkan tetapi tidak boleh disunting di sini.',
  'profile.error.load': 'Gagal memuatkan profil',
  'profile.saved': 'Profil dikemas kini.',
  'profile.header.subtitle': '{employeeNo} · {roleName}',
  'profile.twoFactor.on': '2FA AKTIF',
  'profile.twoFactor.off': '2FA TIDAK AKTIF',

  'profile.group.photo': 'Foto Profil',
  'profile.photo.label': 'Gambar',
  'profile.photo.hint':
    'PNG, JPEG atau WEBP sehingga {kilobytes} KB. Jenis fail ditentukan daripada bait pertamanya, bukan namanya.',
  'profile.photo.uploading': 'Memuat naik',
  'profile.photo.alt': 'Foto profil semasa',
  'profile.photo.replace': 'Ganti gambar',
  'profile.photo.choose': 'Pilih gambar',
  'profile.photo.size': '{kilobytes} KB',
  'profile.photo.tooLarge': 'Fail {size} KB melebihi had {limit} KB.',
  'profile.photo.error.upload': 'Muat naik gagal',
  'profile.photo.error.remove': 'Gagal membuang foto',
  /**
   * Saved on selection, not on the save button.
   *
   * A file input holds a handle to something on the user's disk rather than a value in the form,
   * and carrying it through a save that might fail on another field is how a silent non-upload
   * happens. Stated under the control.
   */
  'profile.photo.savedImmediately': 'Disimpan sebaik dipilih, bukan dengan butang simpan di bawah.',

  'profile.group.basic': 'Maklumat Asas',
  'profile.group.basic.subtitle':
    'Nombor telefon dan emel di sini adalah untuk dihubungi, bukan untuk log masuk.',
  'profile.position': 'Jawatan',
  /**
   * Registered even though it is an example, because it carries prose.
   *
   * `cth.` is a Malay abbreviation and the job title after it is Malay too. The masks that stay
   * unregistered are the ones with no words in them at all — `1.0.0`, `96000`, `smtp.host.local`.
   */
  'profile.position.placeholder': 'cth. Jururawat Masyarakat U29',
  'profile.position.hint':
    'Ditaip sendiri. Tiada senarai pilihan — jawatan di sini terlalu pelbagai untuk satu senarai yang tidak akan lengkap.',
  'profile.phone': 'No. telefon',
  'profile.phone.hint': 'Untuk notifikasi SMS jika saluran itu dihidupkan.',
  'profile.contactEmail': 'Emel untuk dihubungi',
  'profile.contactEmail.hint':
    'Pilihan, dan berasingan dari emel log masuk. Menukarnya tidak menukar cara anda log masuk.',

  'profile.group.address': 'Alamat',
  'profile.group.address.subtitle': 'Semua ditaip. Tiada senarai negeri, bandar atau poskod.',
  'profile.address1': 'Alamat baris 1',
  'profile.address2': 'Alamat baris 2',
  'profile.city': 'Bandar',
  'profile.state': 'Negeri',
  'profile.postcode': 'Poskod',
  'profile.country': 'Negara',

  /*
   * Bahasa per akaun, bukan per pemasangan.
   *
   * Lalai sistem menetapkan bahasa yang setiap orang buka; ini mengatasinya untuk satu orang
   * sahaja. Disimpan pada akaun dan bukan dalam `localStorage` supaya pilihan itu mengikut
   * orang ke mana-mana peranti — seseorang yang memilih English pada komputer kaunter tidak
   * patut mendapat Melayu semula apabila membuka telefon.
   */
  'profile.group.language': 'Bahasa',
  'profile.group.language.subtitle':
    'Bahasa yang anda membaca antara muka ini. Pilihan anda sendiri, bukan tetapan organisasi.',
  'profile.language': 'Bahasa antara muka',
  'profile.language.hint':
    'Hanya bahasa yang sudah ditawarkan disenaraikan. Label yang belum diterjemah dipaparkan dalam Bahasa Melayu, jadi skrin tidak pernah kosong.',
  'profile.language.followDefault': 'Ikut lalai sistem ({name})',
  /** Bila tiada lalai boleh dibaca — pemasangan baharu, atau lalai dimatikan. */
  'profile.language.followDefault.unknown': 'Ikut lalai sistem',
  'profile.language.option.source': '{name} — bahasa asal',
  /*
   * Klausa terakhir itu sebab nota ini ada.
   *
   * Pengepala CSV dan badan emel ditulis dalam perkataan sumber kerana ia dijana tanpa
   * pembaca yang bahasanya boleh dirujuk — pemasa, cron, dan fail yang dibuka di tempat lain.
   * Tanpa dinyatakan, orang yang menukar bahasa lalu membuka export menganggap terjemahan itu
   * rosak.
   */
  'profile.language.note':
    'Hanya skrin anda sendiri berubah. Rakan sekerja terus melihat bahasa mereka, dan {emphasis} — kedua-duanya dijana tanpa pembaca yang bahasanya boleh dirujuk.',
  'profile.language.note.emphasis': 'pengepala fail export dan emel notifikasi tidak berubah',
  'profile.language.appliesOnSave': 'Berkuat kuasa selepas anda tekan simpan di bawah.',
  /*
   * Satu bahasa sahaja ditawarkan: kawalan itu tiada apa untuk dipilih.
   *
   * Dinyatakan dan bukan disembunyikan. Kotak pilihan dengan satu pilihan terbaca sebagai
   * senarai yang gagal dimuatkan, dan menyembunyikan seksyen itu terus meninggalkan orang
   * yang diberitahu bahasa boleh ditukar tanpa tempat untuk menukarnya.
   */
  'profile.language.onlyOne':
    'Hanya satu bahasa ditawarkan pada pemasangan ini, jadi tiada apa untuk dipilih. Bahasa ditambah di Tetapan › Umum › Alih Bahasa.',

  'profile.group.managed': 'Diuruskan oleh HR',
  'profile.group.managed.subtitle': 'Hubungi HR jika ada yang salah di sini.',
  'profile.group.managed.readOnly': 'baca-sahaja',
  'profile.managed.employeeNo': 'No. pekerja',
  'profile.managed.fullName': 'Nama penuh',
  'profile.managed.icNo': 'No. kad pengenalan',
  'profile.managed.department': 'Jabatan',
  'profile.managed.location': 'Lokasi',
  'profile.managed.hireDate': 'Tarikh mula kerja',
  'profile.managed.basicSalary': 'Gaji bulanan',
  'profile.managed.loginEmail': 'Emel log masuk',
  'profile.managed.roleName': 'Peranan',
  'profile.managed.lastLogin': 'Log masuk terakhir',
  /**
   * Why the two most dangerous fields are not a form.
   *
   * `employeeNo` is the join key to every terminal and every attendance row; `department` drives
   * payroll subtotals. Somebody retyping their own department would move money between cost
   * centres with nobody approving it.
   */
  'profile.managed.note':
    '{employeeNo} ialah kunci antara sistem ini dan setiap terminal, dan {department} menyuap subtotal laporan payroll. Kalau kedua-duanya boleh ditaip semula di sini, angka gaji satu jabatan boleh berubah tanpa sesiapa meluluskannya — sebab itu ia bukan borang.',
  'profile.managed.note.employeeNo': 'No. pekerja',
  'profile.managed.note.department': 'jabatan',
  'profile.managed.salaryNote':
    '{salary} ialah satu-satunya input kadar sejam lebih masa anda — gaji ÷ 26 ÷ 8, seperti s.60I Akta Kerja 1955. Menyuntingnya di sini bermakna mengharga semula tuntutan lebih masa sendiri, jadi ia dipapar dan bukan ditaip.',
  'profile.managed.salaryNote.emphasis': 'Gaji bulanan',

  'profile.group.credentials': 'Kredensial Terminal',
  'profile.group.credentials.subtitle': 'Apa yang didaftarkan pada peranti, bukan foto di atas.',
  'profile.credentials.count': '{count} didaftar',
  'profile.credentials.face': 'Muka',
  'profile.credentials.fingerprint': 'Cap jari',
  'profile.credentials.card': 'Kad',
  /**
   * The distinction that stops somebody changing their avatar believing they re-enrolled their
   * face — or an operator deleting a photo and removing a person's ability to clock in.
   */
  'profile.credentials.note':
    'Foto profil di atas {emphasis} templat muka anda. Templat itu tinggal pada terminal dan itulah yang anda scan dengannya; foto profil hanya gambar di sebelah nama pada skrin. Menukar satu tidak menukar yang lain.',
  'profile.credentials.note.emphasis': 'bukan',
  'profile.credentials.none':
    'Anda tiada kredensial pada mana-mana terminal, jadi anda tidak boleh scan sama sekali. Hubungi HR untuk pendaftaran.',

  'profile.dirty': 'Ada perubahan belum disimpan.',
  'profile.clean': 'Tiada perubahan.',
  'profile.action.save': 'Kemas kini profil',
  'profile.action.cancel': 'Batal',

  'profile.password.title': 'Tukar Kata Laluan',
  'profile.password.subtitle':
    'Ketiga-tiga medan diperlukan. Abaikan seksyen ini kalau anda tidak mahu menukarnya.',
  'profile.password.group': 'Kata Laluan',
  'profile.password.hint':
    'Minimum {count} aksara, seperti yang ditetapkan dalam dasar keselamatan sistem.',
  'profile.password.current': 'Kata laluan semasa',
  'profile.password.current.hint':
    'Diperlukan. Sesi yang terbuka pada mesin tidak berkunci tidak sepatutnya cukup untuk mengunci pemiliknya keluar.',
  'profile.password.new': 'Kata laluan baharu',
  'profile.password.confirm': 'Sahkan kata laluan baharu',
  'profile.password.tooShort': 'Sekurang-kurangnya {min} aksara ({current} sekarang)',
  'profile.password.mismatch': 'Kedua-duanya tidak sama',
  /**
   * Stated before the button, not discovered after.
   *
   * Somebody changing their password on a shared workstation should know their phone is about to
   * be signed out. This session survives on purpose: being logged out by your own successful
   * change reads as the change having failed.
   */
  'profile.password.otherSessions':
    'Menukar kata laluan mengeluarkan {emphasis} yang log masuk dengan yang lama. Sesi ini kekal — anda tidak dikeluarkan oleh tindakan anda sendiri.',
  'profile.password.otherSessions.emphasis': 'setiap peranti lain',
  'profile.password.error': 'Gagal menukar kata laluan',
  'profile.password.action': 'Tukar kata laluan',

  // -------------------------------------------------------------------------
  // Integrasi › Webhook
  // -------------------------------------------------------------------------
  'webhook.regenerate.title': 'Jana kunci baharu untuk "{name}"?',
  'webhook.regenerate.body':
    'Kunci lama berhenti sah serta-merta. Penerima menolak setiap penghantaran sehingga ia dikemas kini dengan kunci baharu, yang dipaparkan sekali sahaja.',
  'webhook.regenerate.submit': 'Jana kunci baharu',
  'webhook.subtitle':
    'Peristiwa ditolak keluar ke URL anda, ditandatangan supaya penerima boleh membuktikan ia datang dari sini.',
  'webhook.action.add': 'Webhook Baharu',
  'webhook.error.load': 'Gagal memuatkan webhook',
  'webhook.error.test': 'Gagal menjalankan ujian',
  'webhook.error.status': 'Gagal menukar status',
  'webhook.error.save': 'Gagal menyimpan webhook',
  'webhook.error.deliveries': 'Gagal memuatkan log',

  'webhook.chip.active': 'AKTIF',
  'webhook.chip.off': 'DIMATIKAN',
  'webhook.chip.broken': 'DIHENTIKAN AUTO',
  'webhook.search': 'Cari nama atau URL…',

  /**
   * The signature, explained where it is configured.
   *
   * The timestamp is inside the signed material, which is the part worth stating: a signature over
   * the body alone is still valid when replayed a month later.
   */
  'webhook.signature':
    'Setiap permintaan membawa {header} dalam bentuk {format}, iaitu HMAC-SHA256 atas {payload}. Cap masa ada di dalam bahan yang ditandatangan, jadi permintaan yang dirakam luput selepas {seconds} saat — tandatangan atas badan sahaja masih betul bila dimainkan semula sebulan kemudian. Bandingkan dalam masa tetap.',

  'webhook.empty':
    'Tiada webhook. Tambah satu bila ada sistem luar yang perlu tahu bila sesuatu berlaku di sini.',
  'webhook.column.name': 'Nama',
  'webhook.column.events': 'Peristiwa',
  'webhook.column.lastSent': 'Hantar terakhir',
  'webhook.status.autoOff': 'DIHENTIKAN AUTO',
  'webhook.status.active': 'AKTIF',
  'webhook.status.off': 'DIMATIKAN',
  'webhook.failures': '{count} kegagalan berturut-turut',
  'webhook.never': 'Belum pernah',

  'webhook.action.test': 'Hantar peristiwa ujian bertandatangan',
  'webhook.action.edit': 'Sunting webhook',
  'webhook.action.regenerate': 'Jana kunci tandatangan baharu — kunci lama terus tidak sah',
  'webhook.action.disable': 'Matikan webhook',
  'webhook.action.enable': 'Hidupkan semula webhook',
  'webhook.action.remove': 'Buang webhook',
  'webhook.expand': 'log penghantaran',

  'webhook.test.ok': '{name}: penerima menjawab HTTP {status} dalam {duration}ms.',
  'webhook.test.failed': '{name}: gagal pada cubaan {attempt} — {reason}',
  'webhook.test.unknownReason': 'sebab tidak diketahui',
  'webhook.enabled': '{name} dihidupkan. Kiraan kegagalan dikosongkan.',
  'webhook.disabled': '{name} dimatikan. Tiada peristiwa dihantar kepadanya.',
  'webhook.removed': '{name} dibuang.',

  /**
   * The retry policy, stated where somebody decides whether a failing webhook is their problem.
   *
   * A receiver answering 4xx understood the request and refused it; sending it three more times
   * only produces three more entries in their log.
   */
  'webhook.retry.note':
    'Balasan {noRetry} — penerima faham permintaan itu dan menolaknya, jadi menghantarnya tiga kali lagi hanya menghasilkan tiga lagi entri dalam log mereka. {retried} Selepas 20 kegagalan berturut-turut langganan dimatikan sendiri: gelung cuba semula tanpa henti terhadap host yang sudah seminggu hilang tidak dapat dibezakan daripada imbasan keluar, dan firewall penerima yang perasan dahulu.',
  'webhook.retry.note.noRetry': '4xx tidak diulang',
  'webhook.retry.note.retried': '5xx dan kegagalan rangkaian diulang tiga kali.',

  'webhook.secret.titleNew': 'Kunci tandatangan webhook',
  'webhook.secret.titleRegenerated': 'Kunci tandatangan baharu',
  'webhook.secret.label': 'Signing secret',
  'webhook.secret.noteNew':
    'Ini satu-satunya kali kunci ini dipaparkan. Penerima memerlukannya untuk mengesahkan tandatangan; kalau hilang, jana yang baharu.',
  'webhook.secret.noteRegenerated':
    'Kunci lama sudah tidak sah. Penerima anda akan menolak setiap penghantaran sehingga ia dikemas kini dengan nilai ini.',
  'webhook.secret.hint':
    'Simpan pada penerima anda, bukan di sini. Ia disulitkan sebelum disimpan dan tidak dipulangkan oleh mana-mana endpoint.',

  'webhook.remove.title': 'Buang webhook "{name}"?',
  'webhook.remove.body':
    'Log penghantarannya dibuang sekali. Kalau anda hanya mahu menghentikannya sementara, matikan langganan itu — log kekal dan kunci tandatangan tidak berubah.',

  'webhook.detail.subscribed': 'Dilanggan kepada',
  'webhook.detail.recent': 'Penghantaran terkini',
  'webhook.detail.loading': 'Memuatkan…',
  'webhook.detail.none': 'Belum ada penghantaran.',
  'webhook.detail.error': 'RALAT',
  'webhook.detail.attempt': 'cubaan {count}',
  'webhook.detail.duration': '{ms}ms',

  'webhook.form.titleNew': 'Webhook baharu',
  'webhook.form.titleEdit': 'Sunting "{name}"',
  'webhook.form.description':
    'URL disemak sebelum disimpan, dan disemak semula pada setiap penghantaran.',
  'webhook.form.name': 'Nama',
  'webhook.form.name.hint': 'Sistem mana yang menerima ini.',
  'webhook.form.name.aria': 'Nama webhook',
  'webhook.form.name.placeholder': 'cth. Portal HR — kemas kini cuti',
  'webhook.form.url': 'URL penerima',
  'webhook.form.url.hint':
    'https wajib untuk alamat awam. http hanya dibenarkan ke julat persendirian, di mana trafik tidak keluar dari tapak.',
  'webhook.form.active': 'Aktif',
  'webhook.form.active.hint': 'Bila dimatikan, langganan kekal tetapi tiada dihantar.',
  'webhook.form.active.switch': 'Webhook aktif',
  /**
   * Why the target is resolved through DNS rather than matched as text.
   *
   * A check over the URL string is bypassed by any name pointing at the cloud metadata endpoint,
   * which hands out instance credentials to anybody who asks, unauthenticated.
   */
  'webhook.form.ssrf':
    'Nama host diselesaikan melalui DNS sebelum diterima, bukan dipadankan sebagai teks. Semakan atas teks URL boleh dipintas oleh mana-mana nama yang menunjuk ke {address} — endpoint metadata awan yang memberikan kredensial instance kepada sesiapa yang bertanya, tanpa pengesahan.',
  'webhook.form.events': 'Peristiwa',
  'webhook.form.events.count': '{count} dipilih',
  'webhook.form.submitNew': 'Cipta webhook',

  // -------------------------------------------------------------------------
  // Integrasi › Profil Emel
  //
  // Several named senders rather than one relay: a payroll notice comes from Accounting and a
  // leave decision from HR, and one shared address means a recipient cannot tell which — and a
  // reply lands in whoever owns that mailbox.
  // -------------------------------------------------------------------------
  'emailProfile.subtitle':
    'Profil SMTP yang digunakan untuk emel sistem. Setiap notifikasi menghantar melalui profil yang sepadan dengannya — makluman HR dari HR, tiket bantuan dari Support.',
  'emailProfile.error.load': 'Gagal memuatkan profil emel',
  'emailProfile.error.save': 'Gagal menyimpan profil',
  'emailProfile.error.test': 'Gagal menjalankan ujian',
  'emailProfile.created': 'Profil "{name}" dicipta. Hantar ujian untuk mengesahkan ia berfungsi.',
  'emailProfile.saved': 'Profil "{name}" disimpan.',
  'emailProfile.removed': 'Profil "{name}" dibuang.',
  'emailProfile.test.sent': 'Emel ujian dihantar ke {recipient}.',
  'emailProfile.test.failed': 'Ujian gagal.',

  'emailProfile.select': 'Pilih profil:',
  'emailProfile.action.add.aria': 'Tambah profil emel',
  'emailProfile.none':
    'Belum ada profil emel. Tekan {newButton} untuk menambah yang pertama. Sehingga satu profil dikonfigurasikan dan diuji, tiada emel sistem yang boleh dihantar.',

  'emailProfile.group.sender': 'Profil & Pengirim',
  'emailProfile.group.sender.new': 'Profil baharu — belum disimpan.',
  /**
   * The key is what code selects a profile by, never the row id.
   *
   * Fixed once saved: renaming it would silently detach every notification that names it, and the
   * failure is mail that stops going out rather than an error anybody sees.
   */
  'emailProfile.key': 'Kunci profil',
  'emailProfile.key.hintNew':
    'Digunakan dalam kod untuk memilih profil ini. Tidak boleh diubah selepas disimpan.',
  'emailProfile.key.hint': 'Digunakan dalam kod untuk memilih profil ini. Tidak boleh diubah.',
  'emailProfile.name': 'Nama profil',
  'emailProfile.fromName': 'Nama pengirim',
  'emailProfile.fromName.hint': 'Nama yang penerima lihat.',
  'emailProfile.fromEmail': 'Emel pengirim',
  'emailProfile.replyTo': 'Reply-to',
  'emailProfile.replyTo.hint':
    'Pilihan. Ke mana balasan patut pergi jika bukan alamat pengirim.',
  'emailProfile.status': 'Status',
  'emailProfile.status.hint':
    'Profil tidak aktif dilangkau, dan apa-apa yang memerlukannya berhenti menghantar.',
  'emailProfile.status.switch': 'Profil ini aktif',

  'emailProfile.group.smtp': 'Pelayan SMTP',
  'emailProfile.provider': 'Penyedia',
  'emailProfile.provider.hint':
    'Memilih penyedia akan mengisi host, port dan penyulitan di bawah.',
  'emailProfile.host': 'Host',
  'emailProfile.port': 'Port',
  'emailProfile.port.hint': '587 untuk TLS, 465 untuk SSL, 25 untuk tiada.',
  'emailProfile.encryption': 'Penyulitan',
  /**
   * Stored explicitly rather than guessed from the port.
   *
   * Relays genuinely are configured on non-standard ports, and a guess produces a handshake error
   * nobody can read.
   */
  'emailProfile.encryption.hint':
    'Disimpan secara jelas dan bukan diteka dari port — relay memang dikonfigurasikan pada port bukan standard, dan tekaan menghasilkan ralat jabat tangan yang tiada sesiapa boleh baca.',
  'emailProfile.timeout': 'Timeout',
  'emailProfile.timeout.hint': 'Saat untuk menunggu pelayan menjawab.',
  'emailProfile.maxRetries': 'Cubaan maksimum',
  'emailProfile.maxRetries.hint':
    'Hanya kegagalan sementara diulang. Kata laluan yang ditolak akan ditolak sama pada setiap cubaan.',

  'emailProfile.group.auth': 'Pengesahan',
  'emailProfile.authenticate': 'Sahkan',
  'emailProfile.authenticate.hint':
    'Matikan untuk relay dalaman yang membenarkan berdasarkan alamat sumber.',
  'emailProfile.authenticate.switch': 'Log masuk ke pelayan SMTP',
  'emailProfile.username': 'Nama pengguna',
  'emailProfile.password': 'Kata laluan',
  'emailProfile.password.hint':
    'Disulitkan sebelum disimpan dan tidak pernah dipulangkan ke pelayar.',
  'emailProfile.password.stored': 'Tersimpan — biarkan kosong untuk kekalkan',


  'emailProfile.group.test': 'Uji Profil Ini',
  /**
   * The test sends a real message, and the reason is in the subtitle.
   *
   * Verifying credentials does not prove the relay will accept this sender address, and that is
   * what actually fails in practice.
   */
  'emailProfile.group.test.subtitle':
    'Menghantar emel sebenar. Mengesahkan kredensial sahaja tidak membuktikan relay akan menerima alamat pengirim ini — itu yang benar-benar gagal dalam praktik.',
  'emailProfile.test.lastResult': 'Keputusan terakhir',
  'emailProfile.test.recipient': 'Penerima',
  'emailProfile.test.recipient.hint': 'Biarkan kosong untuk menghantar ke {address}.',
  'emailProfile.test.recipient.aria': 'Penerima ujian',
  'emailProfile.test.submit': 'Hantar ujian',
  'emailProfile.test.inactive':
    'Profil ini tidak aktif, jadi ujian dimatikan. Hidupkan status di atas dan simpan sebelum menguji — kalau tidak ujian akan lulus terhadap sesuatu yang tetap tidak akan menghantar.',

  'emailProfile.remove.title': 'Buang profil "{name}"?',
  /** Silently, which is the part worth saying: nothing errors, mail just stops. */
  'emailProfile.remove.body':
    'Apa-apa notifikasi yang memilih {key} akan berhenti menghantar, dan ia berhenti secara senyap. Jika anda hanya mahu menghentikannya sementara, matikan statusnya sebaliknya.',
  'emailProfile.remove.submit': 'Buang profil',

  // -------------------------------------------------------------------------
  // Tetapan › Pengurusan Pengguna
  //
  // Split by what the account is FOR rather than by permission level: an administrator login and
  // a staff app login are the same table row and completely different operational concerns, and
  // mixing a dozen administrators into five thousand app logins makes neither usable.
  // -------------------------------------------------------------------------
  'users.title': 'Pengguna',
  'users.subtitle': 'Urus akaun sistem dan peranan yang diberikan kepadanya.',
  'users.tab.admin': 'Administrator',
  'users.tab.staff': 'Staf',
  'users.tab.apps': 'Apps',

  'users.error.load': 'Gagal memuatkan akaun',
  'users.error.status': 'Gagal menukar status',
  'users.error.create': 'Gagal mencipta akaun',
  'users.error.update': 'Gagal mengemas kini akaun',
  'users.error.password': 'Gagal menetapkan kata laluan',

  'users.section.admin.subtitle':
    'Log masuk panel admin. Apa yang setiap satu boleh buat datang dari peranan yang diberikan.',
  'users.section.staff.subtitle':
    'Log masuk layan-diri untuk staf. Data peribadi diuruskan di bawah Staf › Senarai Staf.',
  'users.action.newAdmin': 'Administrator Baharu',
  'users.action.newStaff': 'Akaun Staf Baharu',
  'users.search': 'Cari emel, nama staf atau no. staf…',
  'users.filter.roles': 'Semua peranan',

  'users.empty.admin': 'Tiada akaun administrator sepadan dengan penapis ini.',
  'users.empty.staff':
    'Tiada akaun staf sepadan. Cipta akaun untuk staf yang perlu menggunakan app check-in.',

  'users.column.email': 'Emel',
  'users.column.role': 'Peranan',
  'users.column.twoFactor': '2FA',
  'users.column.lastLogin': 'Log masuk terakhir',
  'users.column.staff': 'Staf',
  'users.column.device': 'Peranti',

  'users.locked': 'Dikunci',
  'users.twoFactor.on': 'Aktif',
  'users.twoFactor.off': 'Belum disiapkan',
  'users.noDepartment': 'Tiada jabatan',
  /** A badge beside the name now, not a clause appended to the department line. */
  'users.staffInactive': 'Staf tidak aktif',
  'users.device.unclaimed': 'Belum dituntut',
  'users.never': 'Belum pernah',

  'users.action.edit': 'Ubah peranan dan status',
  'users.action.reset': 'Set semula kata laluan',
  'users.action.reactivate': 'Aktifkan semula akaun',
  'users.action.suspend': 'Gantung akaun',
  'users.action.remove': 'Buang akaun',
  'users.action.suspendFirst': 'Gantung dahulu sebelum boleh dibuang',
  'users.expand': 'butiran akaun',

  'users.suspended': '{email} digantung. Sesi yang sedang berjalan telah ditamatkan.',
  'users.reactivated': '{email} diaktifkan semula.',
  'users.removed': 'Akaun {email} dibuang.',

  /**
   * Suspending confirms; reactivating does not.
   *
   * It used to fire from the row icon. Suspending ends the person's sessions on the spot — a
   * mis-click beside the reset icon logged somebody out mid-shift — while giving access back is
   * harmless to do by accident and is undone the same way.
   */
  'users.suspend.title': 'Gantung akaun {email}?',
  'users.suspend.body':
    'Sesi yang sedang berjalan ditamatkan serta-merta, dan akaun ini tidak boleh log masuk sehingga diaktifkan semula. Rekod dan jejak auditnya kekal.',
  /** The confirm button of both suspend dialogs, account and app client. */
  'users.suspend.submit': 'Gantung',

  'users.detail.staffName': 'Nama staf',
  'users.detail.employeeNo': 'No. staf',
  'users.detail.department': 'Jabatan',
  'users.detail.role': 'Peranan',
  'users.detail.created': 'Dicipta',
  'users.detail.appCheckIn': 'Check-in app',
  'users.detail.appCheckIn.allowed': 'Dibenarkan',
  'users.detail.appCheckIn.denied': 'Tidak dibenarkan',
  'users.detail.boundDevice': 'Peranti terikat',
  'users.detail.boundDevice.value': '{id} ({when})',
  'users.detail.failedLogins': 'Kegagalan log masuk',
  'users.detail.failedLogins.none': 'Tiada',
  'users.detail.failedLogins.count': '{count} percubaan gagal',
  'users.detail.lockedUntil': 'Dikunci sehingga',
  'users.detail.accountId': 'ID akaun',
  'users.detail.staffInactiveWarning':
    'Rekod staf ini sudah tidak aktif tetapi akaunnya masih boleh log masuk. Gantung akaun ini juga.',

  'users.remove.title': 'Buang akaun {email}?',
  /**
   * Two steps on purpose: suspend, then delete. The bin is greyed until the first step is done, so
   * this only ever opens for an account that is already suspended.
   */
  'users.remove.suspended':
    'Akaun ini sudah digantung, jadi ia selamat dibuang. Jejak audit kekal — nama pelaku disimpan sebagai teks pada setiap entri lampau.',

  // ── Klien App ──
  'users.apps.subtitle':
    'Satu binaan aplikasi, bukan seorang pengguna. Tokennya bertindak atas nama satu staf dan terhad pada rekod orang itu.',
  'users.apps.action.add': 'Klien App Baharu',
  'users.apps.error.load': 'Gagal memuatkan klien app',
  'users.apps.error.create': 'Gagal mencipta klien',
  'users.apps.error.update': 'Gagal mengemas kini klien',
  'users.apps.search': 'Cari nama atau client ID…',
  /** Hashed like a password, so a leak is answered by rotation rather than by reinstalling. */
  'users.apps.clientNote':
    'Aplikasi telefon log masuk dengan Client ID ini; platform dan versi minimum dikuatkuasakan, dan menggantung klien menghentikan log masuk serta segar semula token dari binaan itu. Secret tidak digunakan oleh aplikasi telefon, kerana apa-apa yang dibina ke dalam aplikasi boleh dibaca dari fail pemasangannya.',
  'users.apps.empty': 'Tiada klien app. Cipta satu bila app check-in siap dibina.',
  'users.apps.column.name': 'Nama',
  'users.apps.column.platform': 'Platform',
  'users.apps.column.minVersion': 'Versi minimum',
  'users.apps.noLimit': 'Tiada had',
  /**
   * Raising the minimum is the soft way to force an update, and it is only useful after the client
   * exists — which is when there was no control for it. The server accepted the change; the screen
   * offered it only in the create form.
   */
  'users.apps.action.edit': 'Ubah versi minimum',
  'users.apps.edit.title': 'Versi minimum: {name}',
  'users.apps.updated': '{name} dikemas kini.',
  'users.apps.action.rotate': 'Putar secret',
  'users.apps.action.reactivate': 'Aktifkan semula klien',
  'users.apps.action.suspend': 'Gantung klien',
  'users.apps.action.remove': 'Buang klien',
  'users.apps.expand': 'butiran klien',
  'users.apps.suspended': '{name} digantung. Token yang sudah dikeluarkan tidak lagi diterima.',
  'users.apps.reactivated': '{name} diaktifkan semula.',
  'users.apps.removed': '{name} dibuang.',

  /**
   * Both used to fire from the row icon. Suspending stops every phone on the build at once, and
   * rotating invalidates the secret every installed copy holds — there is no grace period, unlike
   * an API token, because the secret is baked into a build rather than held by one integration.
   */
  'users.apps.suspend.title': 'Gantung klien "{name}"?',
  'users.apps.suspend.body':
    'Token yang sudah dikeluarkan kepada app ini tidak lagi diterima, jadi setiap telefon yang menggunakannya berhenti serta-merta sehingga klien ini diaktifkan semula.',
  'users.apps.rotate.title': 'Putar secret "{name}"?',
  'users.apps.rotate.body':
    'Secret baharu dipaparkan sekali sahaja. Secret lama tidak sah sebaik ini disahkan, jadi binaan yang masih memegangnya perlu dikemas kini dengan yang baharu.',
  'users.apps.rotate.submit': 'Putar secret',
  'users.apps.detail.updated': 'Dikemas kini',
  'users.apps.detail.secret': 'Secret',
  'users.apps.detail.secret.value': 'Disimpan sebagai hash — tidak boleh dipapar',
  'users.apps.remove.title': 'Buang klien "{name}"?',
  'users.apps.remove.body':
    'Klien ini sudah digantung, jadi tiada telefon yang masih bergantung padanya. Client ID tidak boleh digunakan semula.',

  // ── Dialog ──
  'users.create.admin': 'Administrator baharu',
  'users.create.staff': 'Akaun staf baharu',
  'users.create.description': 'Pilih staf dahulu. Satu orang hanya boleh ada satu akaun.',
  /**
   * The staff form's own description, carrying the fact the tab used to state in a strip above the
   * table: where it is read is the moment somebody decides to create one.
   */
  'users.create.description.staff':
    'Pilih staf dahulu. Satu orang hanya boleh ada satu akaun, dan akaun staf bermula dalam keadaan Menunggu sehingga orang itu menuntutnya dari telefon.',
  /** The shared picker's hint. Its label and placeholder are the picker's own. */
  'users.create.searchStaff.hint':
    'Staf aktif sahaja. Yang sudah ada akaun ditanda dan tidak boleh dipilih.',
  'users.create.taken': 'Sudah ada akaun: {email}',
  'users.create.email': 'Emel log masuk',
  'users.create.role': 'Peranan',
  'users.create.role.option': '{name} ({granted}/{total})',
  'users.create.password': 'Kata laluan awal',
  /** `{count}` is the security policy's minimum, read from the server rather than written here. */
  'users.create.password.hint': 'Minimum {count} aksara.',
  'users.create.password.short': '{count} aksara lagi diperlukan',
  'users.create.allowAppCheckIn': 'Benarkan check-in melalui app',
  'users.create.allowAppCheckIn.hint':
    'Hanya berkenaan bila lokasi staf ini sudah ada koordinat dan radius geofence. Tanpa itu tiada apa yang boleh mengesahkan kedudukan.',
  'users.create.adminWarning':
    'Akaun administrator boleh mengubah rekod kehadiran ribuan orang. Berikannya hanya kepada orang yang memang perlu.',
  'users.create.submit': 'Cipta akaun',
  'users.created': 'Akaun untuk {name} dicipta.',

  'users.edit.status': 'Status',
  'users.edit.status.active': 'Aktif',
  'users.edit.status.pending': 'Menunggu',
  'users.edit.status.suspended': 'Digantung',
  'users.edit.status.warning': 'Sesi yang sedang berjalan akan ditamatkan serta-merta.',
  'users.edit.resetBinding': 'Lepaskan ikatan peranti',
  /** Two bindings for one person is a shared login, which is what the limit is for. */
  'users.edit.resetBinding.hint':
    'Perlu bila telefon ditukar atau hilang. Satu akaun hanya boleh terikat pada satu peranti — dua ikatan bagi seorang adalah tanda log masuk dikongsi.',
  'users.updated': 'Akaun {email} dikemas kini.',

  'users.reset.title': 'Set semula kata laluan',
  'users.reset.description': '{email} · {name}',
  'users.reset.password': 'Kata laluan baharu',
  'users.reset.password.hint':
    'Minimum {count} aksara. Sampaikan melalui saluran yang berbeza daripada emel akaun ini.',
  'users.reset.warning':
    'Semua sesi akaun ini akan ditamatkan dan kuncinya dibuka. Nilai kata laluan tidak pernah direkodkan dalam log audit — hanya hakikat bahawa ia ditukar.',
  'users.reset.submit': 'Set semula',
  'users.reset.done':
    'Kata laluan {email} ditetapkan semula. Semua sesinya telah ditamatkan.',

  'users.apps.create.title': 'Klien app baharu',
  'users.apps.create.name': 'Nama',
  'users.apps.create.name.placeholder': 'cth. Hospital Sibu Check-In (Android)',
  'users.apps.create.platform': 'Platform',
  'users.apps.create.minVersion': 'Versi minimum',
  'users.apps.create.minVersion.hint':
    'Binaan lebih lama daripada ini ditolak. Cara paling ringan memaksa kemas kini bila peraturan check-in berubah.',
  'users.apps.create.submit': 'Cipta',

  /** Shown in the shared credential dialog; its copy and close buttons are `dialog.*`. */
  'users.apps.secret.title': 'Secret klien app',
  'users.apps.secret.clientId': 'Client ID',
  'users.apps.secret.secret': 'Client secret',

  // ---------------------------------------------------------------------------
  // Agent 1 (p6-ot-elaun): overtime counting rules, automatic allowances, preview
  // ---------------------------------------------------------------------------
  'otAllow.tab.rules': 'Peraturan kiraan',
  'otAllow.rules.intro': 'Peraturan ini mengira semula minit lebih masa yang sudah DILULUSKAN semasa slip gaji dijana. Cara staf menuntut dan cara pelulus meluluskan tidak berubah. Semuanya MATI sehingga suis induk dihidupkan.',
  'otAllow.rules.order': 'Turutan kiraan: rehat makan malam, kemudian tolak lewat, minimum harian, pembundaran, had harian, had tempoh, dan akhir sekali harga (termasuk kadar selepas tengah malam). Semak kesannya di Tempoh Gaji › Pratonton OT & elaun sebelum memproses gaji.',
  'otAllow.master.title': 'Guna peraturan kiraan lebih masa dalam larian gaji',
  'otAllow.master.hint': 'Bila mati, slip gaji membayar amaun yang disimpan semasa kelulusan, tepat seperti sebelum ini. Slip dalam tempoh yang sudah diluluskan, dibayar atau ditutup tidak pernah berubah.',
  'otAllow.readOnly': 'Anda boleh melihat sahaja. Mengubah peraturan ini memerlukan kebenaran Konfigurasi bagi Lebih Masa.',
  'otAllow.section.round': 'Pembundaran',
  'otAllow.round.block': 'Blok (minit)',
  'otAllow.round.block.hint': '0 = tiada pembundaran. Contoh: 15 atau 30. Ke atas tidak pernah melebihi minit yang diluluskan.',
  'otAllow.round.mode': 'Arah',
  'otAllow.round.mode.down': 'Ke bawah',
  'otAllow.round.mode.nearest': 'Terdekat',
  'otAllow.round.mode.up': 'Ke atas',
  'otAllow.section.limits': 'Had minimum dan maksimum',
  'otAllow.limit.minDaily': 'Minimum sehari (minit)',
  'otAllow.limit.minDaily.hint': 'Lebih masa sehari di bawah ini dikira tiada. 0 = tiada minimum.',
  'otAllow.limit.maxDaily': 'Had sehari (minit)',
  'otAllow.limit.maxPeriod': 'Had setiap tempoh gaji (minit)',
  'otAllow.limit.max.hint': '0 = tiada had. Had 104 jam sebulan yang sedia ada tetap disemak semasa tuntutan dibuat.',
  'otAllow.section.early': 'Lebih masa awal sebelum syif',
  'otAllow.early.title': 'Kira masa masuk sebelum syif sebagai lebih masa',
  'otAllow.early.hint': 'Minit awal boleh dituntut, dan dibayar hanya melalui tuntutan yang diluluskan. Hanya masa dalam tetingkap "sebelum" blok pertama pola kerja dikesan.',
  'otAllow.early.min': 'Minimum minit awal',
  'otAllow.early.min.hint': 'Datang awal kurang daripada ini tidak dikira. 0 = sebarang minit.',
  'otAllow.section.late': 'Tolak masa lewat',
  'otAllow.late.title': 'Tolak minit lewat daripada lebih masa hari yang sama',
  'otAllow.late.hint': 'Minit lewat diambil daripada minit lebih masa yang paling awal.',
  'otAllow.section.midnight': 'Kadar selepas tengah malam',
  'otAllow.midnight.title': 'Bayar minit antara 00:00 dan 06:00 pada pengganda lain',
  'otAllow.midnight.multiplier': 'Pengganda (×)',
  'otAllow.midnight.hint': 'Digunakan hanya jika lebih tinggi daripada pengganda yang dipilih pelulus. Ia tidak pernah membayar di bawah kadar yang diluluskan, dan kadar lebih masa sedia ada tidak berubah.',
  'otAllow.section.dinner': 'Rehat makan malam',
  'otAllow.dinner.title': 'Tolak rehat apabila lebih masa meliputi tetingkap masa',
  'otAllow.dinner.from': 'Dari',
  'otAllow.dinner.to': 'Hingga',
  'otAllow.dinner.minutes': 'Minit ditolak',
  'otAllow.dinner.hint': 'Ditolak hanya apabila lebih masa meliputi keseluruhan tetingkap. Untuk "tolak 30 minit jika bekerja melepasi 19:30", tetapkan 19:00 hingga 19:30.',
  'otAllow.notice.saved': 'Peraturan lebih masa disimpan.',
  'otAllow.tab.auto': 'Elaun automatik',
  'otAllow.auto.master.title': 'Masukkan elaun automatik dalam larian gaji',
  'otAllow.auto.master.hint': 'Bila mati, tiada peraturan di bawah membayar apa-apa. Semak Tempoh Gaji › Pratonton OT & elaun sebelum menghidupkannya.',
  'otAllow.auto.on': 'HIDUP',
  'otAllow.auto.off': 'MATI',
  'otAllow.auto.turnOn': 'Hidupkan',
  'otAllow.auto.turnOff': 'Matikan',
  'otAllow.auto.note': 'Amaun dimasukkan oleh anda; sistem tidak mengandaikan sebarang kadar. Semak dengan KWSP dan PERKESO sama ada setiap elaun dikenakan caruman.',
  'otAllow.auto.rules': 'Peraturan elaun',
  'otAllow.auto.add': 'Tambah peraturan',
  'otAllow.auto.edit': 'Ubah peraturan',
  'otAllow.auto.remove': 'Buang peraturan',
  'otAllow.auto.empty': 'Tiada peraturan. Tiada elaun automatik dibayar.',
  'otAllow.column.code': 'Kod',
  'otAllow.column.name': 'Nama',
  'otAllow.column.kind': 'Jenis',
  'otAllow.column.condition': 'Syarat',
  'otAllow.column.days': 'Jenis hari',
  'otAllow.column.amount': 'Amaun',
  'otAllow.kind.shift': 'Elaun syif',
  'otAllow.kind.meal': 'Elaun makan',
  'otAllow.kind.fullAttendance': 'Kehadiran penuh',
  'otAllow.kind.shift.hint': 'Setiap hari bekerja pada syif dipilih (rekod tepat masa, lewat atau balik awal).',
  'otAllow.kind.meal.hint': 'Setiap hari lebih masa yang dikira mencapai minimum minit.',
  'otAllow.kind.fullAttendance.hint': 'Sekali setiap tempoh tanpa lewat, tidak hadir atau cuti tanpa gaji.',
  'otAllow.cond.shift': 'Syif {shift}',
  'otAllow.cond.meal': 'Lebih masa ≥ {minutes} minit',
  'otAllow.cond.fullAttendance': 'Tiada lewat, tidak hadir atau cuti tanpa gaji',
  'otAllow.unit.perDay': '{amount} sehari',
  'otAllow.unit.perPeriod': '{amount} setiap tempoh',
  'otAllow.dayType.weekday': 'Hari biasa',
  'otAllow.dayType.restDay': 'Hari rehat',
  'otAllow.dayType.holiday': 'Cuti umum',
  'otAllow.field.code': 'Kod',
  'otAllow.field.name': 'Nama pada slip gaji',
  'otAllow.field.kind': 'Jenis elaun',
  'otAllow.field.amount': 'Amaun (RM)',
  'otAllow.field.shift': 'Syif',
  'otAllow.field.minOt': 'Minimum lebih masa sehari (minit)',
  'otAllow.field.days': 'Berlaku pada',
  'otAllow.field.days.hint': 'Hari rehat ikut roster staf; cuti umum ikut kalendar cuti umum.',
  'otAllow.field.epf': 'Dikenakan KWSP, PERKESO dan SIP',
  'otAllow.field.epf.hint': 'Bila ditanda, elaun ini masuk gaji caruman seperti elaun tetap yang ditanda sama.',
  'otAllow.field.active': 'Aktif',
  'otAllow.field.note': 'Nota',
  'otAllow.shiftMissing': 'Syif tiada atau tidak aktif: tiada bayaran',
  'otAllow.usedOnPayslips': 'Dalam {count} baris slip',
  'otAllow.epf.yes': 'Caruman',
  'otAllow.epf.no': 'Tiada caruman',
  'otAllow.notice.ruleSaved': 'Peraturan elaun disimpan.',
  'otAllow.notice.switched': 'Suis elaun automatik dikemas kini.',
  'otAllow.tab.preview': 'Pratonton OT & elaun',
  'otAllow.preview.period': 'Tempoh gaji',
  'otAllow.preview.noPeriods': 'Tiada tempoh gaji lagi. Cipta tempoh di tab Tempoh Gaji.',
  'otAllow.preview.intro': 'Lebih masa diluluskan dan elaun automatik bagi setiap staf, dengan sebab bagi setiap baris, sebelum slip gaji dijana. Dikira dengan semua peraturan aktif, walaupun suis induk mati.',
  'otAllow.preview.ot.on': 'Peraturan lebih masa HIDUP: lajur "Ikut peraturan" akan masuk ke slip gaji bila tempoh ini diproses.',
  'otAllow.preview.ot.off': 'Peraturan lebih masa MATI: slip gaji membayar lajur "Diluluskan". Lajur "Ikut peraturan" ialah pratonton sahaja.',
  'otAllow.preview.allow.on': 'Elaun automatik HIDUP: elaun di bawah akan masuk ke slip gaji bila tempoh ini diproses.',
  'otAllow.preview.allow.off': 'Elaun automatik MATI: elaun di bawah ialah pratonton sahaja dan tidak dibayar.',
  'otAllow.preview.locked': 'Tempoh ini berstatus {status}. Slip gajinya tidak akan dibina semula; pratonton ini tidak mengubah apa-apa.',
  'otAllow.preview.notFinished': 'Tempoh ini belum tamat. Kehadiran, dan angka di sini, masih boleh berubah.',
  'otAllow.preview.empty': 'Tiada lebih masa diluluskan atau elaun automatik dalam tempoh ini.',
  'otAllow.preview.stat.staff': 'Staf',
  'otAllow.preview.stat.approved': 'OT diluluskan',
  'otAllow.preview.stat.counted': 'OT ikut peraturan',
  'otAllow.preview.stat.allowances': 'Elaun automatik',
  'otAllow.preview.stat.difference': 'Beza',
  'otAllow.column.staff': 'Staf',
  'otAllow.column.approved': 'Diluluskan',
  'otAllow.column.counted': 'Ikut peraturan',
  'otAllow.column.allowances': 'Elaun',
  'otAllow.column.difference': 'Beza',
  'otAllow.column.date': 'Tarikh',
  'otAllow.column.reasons': 'Sebab',
  'otAllow.preview.days': 'Lebih masa setiap hari',
  'otAllow.preview.noChange': 'Tiada perubahan',
  'otAllow.preview.allowanceLine': '{name}: {count} × {unit} = {amount}',
  'otAllow.preview.misses': 'Tidak layak',
  'otAllow.step.early': 'Termasuk {minutes} minit awal sebelum syif',
  'otAllow.step.beyondRecord': '{minutes} minit diluluskan melebihi rekod semasa, diletak selepas syif',
  'otAllow.step.noTimes': 'Tiada masa dalam rekod kehadiran: rehat dan kadar malam tidak digunakan',
  'otAllow.step.dinner': 'Rehat makan malam {from}–{to}: {minutes} minit',
  'otAllow.step.late': 'Lewat {late} minit: {minutes} minit',
  'otAllow.step.belowMinimum': 'Di bawah minimum {min} minit: {minutes} minit',
  'otAllow.step.round': 'Pembundaran blok {block} minit: {minutes} minit',
  'otAllow.step.roundUpCapped': 'Pembundaran ke atas berhenti pada {approved} minit yang diluluskan',
  'otAllow.step.dailyCap': 'Had sehari {cap} minit: {minutes} minit',
  'otAllow.step.periodCap': 'Had tempoh {cap} minit: {minutes} minit',
  'otAllow.step.midnight': '{minutes} minit selepas tengah malam pada {rate}× (diluluskan {base}×)',
  'otAllow.step.midnightNotHigher': 'Kadar malam {rate}× tidak melebihi {base}× yang diluluskan: tidak digunakan',
  'otAllow.step.rateUnknown': 'Kadar tuntutan berubah selepas kelulusan: kadar malam tidak digunakan, amaun disimpan diskala',
  'otAllow.miss.absent': '{name}: tidak hadir {count} hari',
  'otAllow.miss.late': '{name}: lewat {count} hari',
  'otAllow.miss.unpaidLeave': '{name}: cuti tanpa gaji {count} hari',
  'otAllow.miss.noWorkedDays': '{name}: tiada hari bekerja',
  // -------------------------------------------------------------------------
  // AGENT 2 — Shifts and leave: flexible hours, automatic shift detection, leave calendar,
  // colleagues away, delegate approvers, bulk staff updates.
  // -------------------------------------------------------------------------
  'nav.shiftLeave.tab.shifts': 'Pola & Syif',
  'nav.shiftLeave.tab.rules': 'Anjal & Auto-Syif',
  'nav.shiftLeave.tab.calendar': 'Kalendar',
  'nav.shiftLeave.tab.delegation': 'Pelulus Ganti',
  'nav.shiftLeave.tab.bulk': 'Kemas Kini Pukal',
  'perm.note.shiftLeave.bulk': 'Jabatan, lokasi, pola kerja dan ketua sahaja, dengan pratonton dan audit setiap staf. Menukar pola kerja juga memerlukan Jadual Bertugas: ubah. Gaji dan baki cuti tidak boleh diubah di sini.',
  'shiftLeave.common.all': 'Semua',
  'shiftLeave.common.date': 'Tarikh',
  'shiftLeave.common.staff': 'Staf',
  'shiftLeave.common.department': 'Jabatan',
  'shiftLeave.common.location': 'Lokasi',
  'shiftLeave.common.from': 'Dari',
  'shiftLeave.common.to': 'Hingga',
  'shiftLeave.common.note': 'Catatan',
  'shiftLeave.rules.title': 'Waktu Anjal & Syif Automatik',
  'shiftLeave.rules.subtitle': 'Peraturan waktu anjal bagi setiap pola, dan kumpulan staf yang syifnya dipilih ikut waktu masuk. Kedua-duanya mati sehingga dihidupkan.',
  'shiftLeave.switch.title': 'Suis',
  'shiftLeave.switch.flexi': 'Waktu kerja anjal',
  'shiftLeave.switch.flexi.hint': 'Lewat, keluar awal dan lebih masa dikira ikut peraturan anjal pola, bagi hari mulai tarikh di sebelah.',
  'shiftLeave.switch.auto': 'Pengesanan syif automatik',
  'shiftLeave.switch.auto.hint': 'Bagi ahli kumpulan dan hari tanpa jadual bertugas, syif dipilih ikut scan pertama.',
  'shiftLeave.switch.from': 'Bermula',
  'shiftLeave.switch.fromHint': 'Tidak lebih awal dari hari ini. Kosong = hari ini.',
  'shiftLeave.switch.on': 'Hidup dari {date}',
  'shiftLeave.switch.off': 'Mati',
  'shiftLeave.switch.save': 'Simpan',
  'shiftLeave.switch.saved': 'Suis disimpan.',
  'shiftLeave.flexi.title': 'Waktu anjal ikut pola',
  'shiftLeave.flexi.subtitle': 'Hanya pola satu blok yang tidak merentas tengah malam.',
  'shiftLeave.flexi.how': 'Masuk dalam tetingkap mula anjal tidak dikira lewat. Tamat jangkaan = masa masuk + minit bekerja + rehat, tetapi tidak sebelum waktu teras tamat. Lebih masa tidak bermula lebih awal daripada pola tetap. Hari dalam tempoh gaji yang diluluskan, dibayar atau ditutup, dan hari cuti separuh, kekal ikut pola tetap.',
  'shiftLeave.flexi.empty': 'Tiada pola kerja.',
  'shiftLeave.flexi.column.pattern': 'Pola',
  'shiftLeave.flexi.column.window': 'Mula anjal',
  'shiftLeave.flexi.column.core': 'Waktu teras',
  'shiftLeave.flexi.column.required': 'Minit bekerja',
  'shiftLeave.flexi.column.state': 'Keadaan',
  'shiftLeave.flexi.notEligible': 'Tidak layak (dua blok / malam)',
  'shiftLeave.flexi.none': 'Tiada peraturan',
  'shiftLeave.flexi.active': 'Aktif',
  'shiftLeave.flexi.inactive': 'Disimpan, tidak aktif',
  'shiftLeave.flexi.edit': 'Tetapkan waktu anjal',
  'shiftLeave.flexi.remove': 'Buang peraturan',
  'shiftLeave.flexi.removed': 'Peraturan waktu anjal dibuang.',
  'shiftLeave.flexi.saved': 'Peraturan waktu anjal {name} disimpan.',
  'shiftLeave.flexi.dialog.title': 'Waktu anjal: {name}',
  'shiftLeave.flexi.field.enabled': 'Gunakan peraturan ini',
  'shiftLeave.flexi.field.enabled.hint': 'Berkuat kuasa hanya bila suis waktu anjal hidup.',
  'shiftLeave.flexi.field.from': 'Mula paling awal',
  'shiftLeave.flexi.field.to': 'Mula paling lewat',
  'shiftLeave.flexi.field.coreStart': 'Waktu teras mula',
  'shiftLeave.flexi.field.coreEnd': 'Waktu teras tamat',
  'shiftLeave.flexi.field.required': 'Minit bekerja sehari',
  'shiftLeave.flexi.field.required.hint': '60 hingga 960, tidak termasuk rehat ({minutes} minit dalam pola ini).',
  'shiftLeave.flexi.try': 'Cuba',
  'shiftLeave.flexi.try.in': 'Masuk',
  'shiftLeave.flexi.try.out': 'Keluar',
  'shiftLeave.flexi.try.result': 'Lewat {late} min · keluar awal {early} min · lebih masa {ot} min · bekerja {worked} min · tamat jangkaan {end}',
  'shiftLeave.group.title': 'Kumpulan pengesanan syif',
  'shiftLeave.group.subtitle': 'Staf dalam kumpulan diberi syif yang mula paling hampir dengan scan pertama, dalam toleransi.',
  'shiftLeave.group.add': 'Kumpulan baharu',
  'shiftLeave.group.edit': 'Ubah kumpulan',
  'shiftLeave.group.remove': 'Buang kumpulan',
  'shiftLeave.group.members': 'Ahli',
  'shiftLeave.group.membersOf': 'Ahli: {name}',
  'shiftLeave.group.empty': 'Tiada kumpulan.',
  'shiftLeave.group.noShifts': 'Cipta syif dahulu di tab Pola & Syif.',
  'shiftLeave.group.column.name': 'Nama',
  'shiftLeave.group.column.shifts': 'Syif calon',
  'shiftLeave.group.column.tolerance': 'Toleransi',
  'shiftLeave.group.column.members': 'Ahli',
  'shiftLeave.group.inactive': 'Tidak aktif',
  'shiftLeave.group.field.tolerance': 'Toleransi (minit)',
  'shiftLeave.group.field.tolerance.hint': '15 hingga 240. Scan pertama lebih jauh dari ini daripada setiap syif: pola lalai staf digunakan.',
  'shiftLeave.group.field.active': 'Aktif',
  'shiftLeave.group.saved': 'Kumpulan {name} disimpan.',
  'shiftLeave.group.removed': 'Kumpulan {name} dibuang.',
  'shiftLeave.group.membersSaved': 'Ahli kumpulan {name} dikemas kini.',
  'shiftLeave.group.pick.hint': 'Staf aktif. Seorang hanya dalam satu kumpulan; memilihnya di sini memindahkannya.',
  'shiftLeave.group.pick.add': 'Tambah',
  'shiftLeave.group.pick.remove': 'Keluarkan',
  'shiftLeave.group.noMembers': 'Tiada ahli.',
  'shiftLeave.detect.title': 'Syif yang dikesan',
  'shiftLeave.detect.subtitle': 'Apa yang dipilih dan sebabnya. Pembetulan ditulis ke jadual bertugas dan diaudit.',
  'shiftLeave.detect.reason': 'Sebab',
  'shiftLeave.detect.reason.nearest': 'Paling hampir',
  'shiftLeave.detect.reason.outOfTolerance': 'Di luar toleransi',
  'shiftLeave.detect.empty': 'Tiada pengesanan dalam tempoh ini.',
  'shiftLeave.detect.firstPunch': 'Scan pertama',
  'shiftLeave.detect.shift': 'Syif',
  'shiftLeave.detect.candidates': 'Calon (beza minit)',
  'shiftLeave.detect.correct': 'Betulkan syif',
  'shiftLeave.detect.correct.hint': 'Hari ini akan diberi entri jadual bertugas dengan syif ini dan dikira semula. Hari dalam tempoh gaji terkunci tidak boleh diubah.',
  'shiftLeave.detect.corrected': 'dibetulkan oleh {by}',
  'shiftLeave.detect.corrected.notice': 'Syif dibetulkan dan hari itu dikira semula.',
  'shiftLeave.calendar.title': 'Kalendar Cuti',
  'shiftLeave.calendar.subtitle': 'Siapa bercuti setiap hari. Cuti diluluskan dari jadual bertugas; yang menunggu ditanda bergaris.',
  'shiftLeave.calendar.month': 'Bulan',
  'shiftLeave.calendar.showPending': 'Tunjuk yang menunggu',
  'shiftLeave.calendar.pending': 'Menunggu',
  'shiftLeave.calendar.leave': 'Cuti',
  'shiftLeave.calendar.empty': 'Tiada cuti dalam bulan ini.',
  'shiftLeave.calendar.perDay': 'Jumlah sehari',
  'shiftLeave.calendar.settings': 'Tetapan kalendar dan amaran',
  'shiftLeave.calendar.settings.threshold': 'Ambang amaran',
  'shiftLeave.calendar.settings.threshold.hint': 'Amaran semasa meluluskan bila rakan jabatan yang bercuti pada satu hari mencapai jumlah ini. 0 = mati.',
  'shiftLeave.calendar.settings.pending': 'Kira permohonan yang menunggu',
  'shiftLeave.calendar.settings.staff': 'Staf boleh melihat kalendar jabatan',
  'shiftLeave.calendar.settings.staff.hint': 'Di Saya › Permohonan: jabatan sendiri, cuti diluluskan, hanya “Cuti” tanpa jenis atau sebab.',
  'shiftLeave.calendar.settings.saved': 'Tetapan kalendar disimpan.',
  'shiftLeave.colleagues.title': '{count} rakan {department} bercuti pada hari ini (paling ramai {peak} sehari)',
  'shiftLeave.colleagues.warn': 'Perhatian: {count} rakan {department} bercuti pada hari ini, sehingga {peak} sehari',
  'shiftLeave.colleagues.none': 'Tiada rakan lain di {department} bercuti pada hari ini.',
  'shiftLeave.colleagues.more': 'dan {count} lagi',
  'shiftLeave.colleagues.info': 'Maklumat sahaja; keputusan tidak dihalang.',
  'shiftLeave.delegation.title': 'Pelulus Ganti',
  'shiftLeave.delegation.subtitle': 'Namakan seseorang untuk memutuskan permohonan cuti yang menunggu anda, bagi satu tempoh.',
  'shiftLeave.delegation.list': 'Delegasi',
  'shiftLeave.delegation.add': 'Namakan pelulus ganti',
  'shiftLeave.delegation.how': 'Pengganti hanya mengambil giliran anda pada aliran kelulusan cuti, dan mesti sudah boleh meluluskan cuti. Tiada siapa memutuskan permohonannya sendiri, dan seorang tidak menandatangani satu permohonan dua kali. Setiap keputusan merekod bagi pihak siapa. Tanpa aliran kelulusan, delegasi tiada kesan.',
  'shiftLeave.delegation.empty': 'Tiada delegasi.',
  'shiftLeave.delegation.column.who': 'Pelulus → pengganti',
  'shiftLeave.delegation.column.period': 'Tempoh',
  'shiftLeave.delegation.column.reason': 'Sebab',
  'shiftLeave.delegation.column.status': 'Status',
  'shiftLeave.delegation.createdBy': 'dicipta oleh {name}',
  'shiftLeave.delegation.decisions': '{count} keputusan dibuat',
  'shiftLeave.delegation.status.inForce': 'Berkuat kuasa',
  'shiftLeave.delegation.status.active': 'Akan datang',
  'shiftLeave.delegation.status.revoked': 'Dibatalkan',
  'shiftLeave.delegation.status.expired': 'Tamat',
  'shiftLeave.delegation.revoke': 'Batalkan',
  'shiftLeave.delegation.revoked': 'Delegasi dibatalkan.',
  'shiftLeave.delegation.saved': 'Pelulus ganti dinamakan.',
  'shiftLeave.delegation.field.delegator': 'Bagi pihak (kosong = diri sendiri)',
  'shiftLeave.delegation.field.delegator.hint': 'Pentadbir tetapan cuti boleh menamakan pengganti bagi pelulus lain.',
  'shiftLeave.delegation.field.delegate': 'Pengganti',
  'shiftLeave.delegation.field.delegate.hint': 'Hanya akaun aktif yang boleh meluluskan cuti.',
  'shiftLeave.bulk.title': 'Kemas Kini Pukal',
  'shiftLeave.bulk.subtitle': 'Tukar jabatan, lokasi, pola kerja atau ketua bagi ramai staf sekali gus, dengan pratonton dan pengesahan. Setiap staf diaudit.',
  'shiftLeave.bulk.step.select': '1. Pilih staf',
  'shiftLeave.bulk.step.change': '2. Apa yang diubah',
  'shiftLeave.bulk.step.preview': '3. Pratonton',
  'shiftLeave.bulk.search': 'Nama atau no. pekerja',
  'shiftLeave.bulk.find': 'Cari',
  'shiftLeave.bulk.found': '{shown} dipaparkan daripada {total}; {selected} dipilih.',
  'shiftLeave.bulk.limit': 'Paling banyak {limit} sekali; sempitkan tapisan.',
  'shiftLeave.bulk.selectAll': 'Pilih semua',
  'shiftLeave.bulk.field.pattern': 'Pola kerja',
  'shiftLeave.bulk.field.manager': 'Ketua',
  'shiftLeave.bulk.change': 'Tukar {field}',
  'shiftLeave.bulk.none': '— Tiada —',
  'shiftLeave.bulk.choose': 'Pilih…',
  'shiftLeave.bulk.patternNeedsRoster': 'Perlu kebenaran mengubah Jadual Bertugas.',
  'shiftLeave.bulk.manager.hint': 'Kosongkan untuk membuang ketua.',
  'shiftLeave.bulk.warning': 'Gaji dan baki cuti tidak boleh diubah di sini. Rekod kehadiran yang sudah dikira tidak dikira semula secara automatik selepas pola kerja ditukar.',
  'shiftLeave.bulk.preview': 'Pratonton',
  'shiftLeave.bulk.preview.summary': '{changed} staf akan berubah; {unchanged} sudah sama.',
  'shiftLeave.bulk.preview.change': 'Sebelum → selepas',
  'shiftLeave.bulk.preview.nothing': 'Tiada perubahan.',
  'shiftLeave.bulk.confirm': 'Sahkan perubahan',
  'shiftLeave.bulk.reason': 'Sebab (direkod dalam audit)',
  'shiftLeave.bulk.sure': 'Saya sudah menyemak pratonton bagi {count} staf',
  'shiftLeave.bulk.done': '{count} staf dikemas kini.',
  'my.shiftLeave.calendar.title': 'Kalendar cuti jabatan',
  'my.shiftLeave.calendar.subtitle': '{department}: cuti yang diluluskan sahaja.',
  'my.shiftLeave.calendar.empty': 'Tiada cuti diluluskan dalam bulan ini.',
  // -------------------------------------------------------------------------
  // Agent 4 (Gelombang 1): Rekod Staf — dokumen, tarikh tamat, aset syarikat, insurans,
  // sejarah jawatan dan gaji, pengumuman. Menu, nota kebenaran dan Ruang Saya juga di sini.
  // -------------------------------------------------------------------------
  'nav.staffRec': 'Rekod Staf',
  'nav.self.records': 'Rekod Saya',
  'perm.note.staffRec.documents':
    'Muat naik, lihat dan urus dokumen staf. Setiap kali dokumen dibuka atau dimuat turun, nama pembuka dan masanya direkodkan pada dokumen itu.',
  'perm.note.staffRec.records':
    'Pasport, permit kerja, tempoh percubaan, insurans dan sejarah jawatan. Lajur gaji dalam sejarah memerlukan kebenaran "Gaji Bulanan" pada Senarai Staf.',
  'perm.note.staffRec.assets': 'Daftar aset syarikat, pinjamkan kepada staf dan terima pulangan.',
  'perm.note.staffRec.announcements':
    'Tulis pengumuman, memo dan polisi, dan lihat siapa sudah dan belum membacanya. Menerbitkan kepada staf memerlukan kebenaran Terbitkan.',
  'perm.action.staffRec.publish': 'Terbitkan',
  'perm.action.staffRec.publish.note':
    'Berasingan daripada Ubah: menerbitkan meletakkan pengumuman di hadapan semua staf yang disasarkan, dan ia tidak boleh disunting selepas itu.',
  'staffRec.documents.title': 'Dokumen Staf',
  'staffRec.records.title': 'Tarikh Tamat & Rekod',
  'staffRec.assets.title': 'Aset Syarikat',
  'staffRec.announcements.title': 'Pengumuman & Memo',
  'nav.staffRec.documents': 'Dokumen',
  'staffRec.tab': 'Rekod',
  'staffRec.tab.none': 'Peranan anda tidak memberi akses kepada mana-mana bahagian rekod staf.',
  'staffRec.documents.subtitle':
    'Salinan IC, kontrak, sijil, permit dan dokumen lain bagi setiap staf. Setiap kali dokumen dibuka atau dimuat turun, ia direkodkan.',
  'staffRec.documents.count': '{count} dokumen',
  'staffRec.documents.upload': 'Muat naik dokumen',
  'staffRec.documents.empty': 'Tiada dokumen.',
  'staffRec.documents.search': 'Cari tajuk, nama atau no. staf…',
  'staffRec.documents.open': 'Buka',
  'staffRec.documents.download': 'Muat turun',
  'staffRec.documents.log': 'Log akses',
  'staffRec.documents.edit': 'Ubah dokumen',
  'staffRec.documents.remove': 'Buang dokumen',
  'staffRec.documents.removeHint': 'Fail dibuang dari pelayan. Log akses dokumen ini kekal.',
  'staffRec.documents.field.title': 'Tajuk',
  'staffRec.documents.field.category': 'Kategori',
  'staffRec.documents.field.file': 'Fail',
  'staffRec.documents.field.fileHint':
    'JPEG, PNG atau PDF, tidak melebihi {size} MB. Maklumat lokasi dan kamera dalam gambar dibuang.',
  'staffRec.documents.field.visible': 'Staf boleh lihat dalam Rekod Saya',
  'staffRec.documents.field.visibleHint':
    'Biarkan tidak bertanda untuk dokumen dalaman, contohnya laporan perubatan.',
  'staffRec.category.ic': 'Salinan IC',
  'staffRec.category.passport': 'Pasport',
  'staffRec.category.permit': 'Permit / Visa',
  'staffRec.category.contract': 'Kontrak',
  'staffRec.category.certificate': 'Sijil',
  'staffRec.category.letter': 'Surat',
  'staffRec.category.medical': 'Perubatan',
  'staffRec.category.other': 'Lain-lain',
  'staffRec.column.staff': 'Staf',
  'staffRec.column.document': 'Dokumen',
  'staffRec.column.file': 'Fail',
  'staffRec.column.shared': 'Staf boleh lihat',
  'staffRec.column.uploaded': 'Dimuat naik',
  'staffRec.shared.yes': 'Ya',
  'staffRec.shared.no': 'Tidak',
  'staffRec.field.note': 'Nota',
  'staffRec.staffHint': 'Cari nama atau no. staf.',
  'staffRec.file.choose': 'Pilih fail',
  'staffRec.file.tooLarge': 'Fail melebihi {size} MB.',
  'staffRec.notice.saved': 'Disimpan.',
  'staffRec.notice.uploaded': 'Dokumen dimuat naik.',
  'staffRec.notice.removed': 'Dibuang.',
  'staffRec.log.title': 'Log akses: {title}',
  'staffRec.log.empty': 'Belum ada akses.',
  'staffRec.log.when': 'Masa',
  'staffRec.log.who': 'Oleh',
  'staffRec.log.what': 'Tindakan',
  'staffRec.log.action.upload': 'Muat naik',
  'staffRec.log.action.update': 'Ubah',
  'staffRec.log.action.view': 'Buka',
  'staffRec.log.action.download': 'Muat turun',
  'staffRec.log.action.delete': 'Buang',
  'staffRec.log.action.selfView': 'Dibuka oleh staf sendiri',
  'my.staffRec.documents': 'Dokumen Saya',
  'my.staffRec.documents.hint': 'Dokumen yang HR kongsi dengan anda.',
  'my.staffRec.documents.empty': 'Tiada dokumen dikongsi.',
  'my.staffRec.open': 'Buka',
  'nav.staffRec.expiry': 'Tarikh Tamat',
  'staffRec.expiry.subtitle':
    'Pasport, permit kerja, visa, tempoh percubaan, insurans dan sijil staf aktif, yang paling awal dahulu. Loceng hanya menunjukkan bilangan, bukan nama.',
  'staffRec.expiry.count': '{count} rekod',
  'staffRec.expiry.empty': 'Tiada rekod bertarikh.',
  'staffRec.expiry.search': 'Cari nama atau no. staf…',
  'staffRec.expiry.kind': 'Semua jenis',
  'staffRec.expiry.column.item': 'Perkara',
  'staffRec.expiry.column.date': 'Tarikh tamat',
  'staffRec.expiry.settings': 'Tempoh peringatan',
  'staffRec.expiry.settings.hint':
    'Berapa hari sebelum tarikh tamat peringatan bermula, bagi setiap jenis (1 hingga 730 hari).',
  'staffRec.expiry.settings.certificates': 'Sijil latihan mengikut tetapan Latihan sendiri: {count} hari.',
  'staffRec.kind.passport': 'Pasport',
  'staffRec.kind.workPermit': 'Permit kerja',
  'staffRec.kind.visa': 'Visa',
  'staffRec.kind.otherPermit': 'Permit lain',
  'staffRec.kind.probation': 'Tempoh percubaan',
  'staffRec.kind.insurance': 'Insurans',
  'staffRec.kind.certificate': 'Sijil latihan',
  'staffRec.permits.title': 'Pasport, permit dan visa',
  'staffRec.permits.add': 'Tambah pasport/permit',
  'staffRec.permits.edit': 'Ubah pasport/permit',
  'staffRec.permits.remove': 'Buang pasport/permit',
  'staffRec.permits.empty': 'Tiada pasport atau permit direkodkan.',
  'staffRec.permits.column.kind': 'Jenis',
  'staffRec.permits.column.number': 'Nombor',
  'staffRec.permits.column.issued': 'Dikeluarkan',
  'staffRec.permits.issuer': 'Dikeluarkan oleh / negara',
  'staffRec.permits.document': 'Salinan dokumen',
  'staffRec.permits.reveal': 'Tunjuk nombor penuh (direkodkan)',
  'staffRec.permits.numberHint': 'Disimpan disulitkan. Senarai hanya menunjukkan empat aksara terakhir.',
  'staffRec.permits.numberKeep': 'Biarkan kosong untuk mengekalkan nombor yang disimpan.',
  'staffRec.probation.title': 'Tempoh percubaan',
  'staffRec.probation.add': 'Rekod tempoh percubaan',
  'staffRec.probation.edit': 'Ubah tempoh percubaan',
  'staffRec.probation.remove': 'Buang rekod percubaan',
  'staffRec.probation.none': 'Tiada rekod tempoh percubaan.',
  'staffRec.probation.startsOn': 'Mula',
  'staffRec.probation.endsOn': 'Tamat',
  'staffRec.probation.confirmedOn': 'Tarikh disahkan',
  'staffRec.probation.originally': 'Asal: {date}',
  'staffRec.probation.hint': 'Rekod sahaja: mengesahkan jawatan tidak mengubah gaji, cuti atau kehadiran.',
  'staffRec.probation.status.onProbation': 'Dalam percubaan',
  'staffRec.probation.status.extended': 'Dilanjutkan',
  'staffRec.probation.status.confirmed': 'Disahkan',
  'staffRec.probation.status.ended': 'Tamat (tidak disahkan)',
  'my.staffRec.expiries': 'Tarikh Tamat Saya',
  'my.staffRec.expiries.hint':
    'Pasport, permit, tempoh percubaan, insurans dan sijil anda. Hubungi HR jika ada yang perlu diperbaharui.',
  'my.staffRec.expiries.empty': 'Tiada tarikh tamat direkodkan.',
  'nav.staffRec.assets': 'Aset',
  'staffRec.assets.subtitle':
    'Komputer riba, telefon, kunci, pakaian seragam dan aset lain yang dipinjamkan kepada staf, dengan sejarah setiap pinjaman.',
  'staffRec.assets.count': '{count} aset aktif',
  'staffRec.assets.add': 'Daftar aset',
  'staffRec.assets.edit': 'Ubah aset',
  'staffRec.assets.remove': 'Buang aset',
  'staffRec.assets.empty': 'Tiada aset.',
  'staffRec.assets.search': 'Cari tag, nama, no. siri atau peminjam…',
  'staffRec.asset.tag': 'Tag aset',
  'staffRec.asset.type': 'Jenis',
  'staffRec.asset.typeHint': 'Contoh: Komputer riba, Telefon, Kunci, Pakaian seragam.',
  'staffRec.asset.name': 'Nama / model',
  'staffRec.asset.serial': 'No. siri',
  'staffRec.asset.column.asset': 'Aset',
  'staffRec.asset.column.condition': 'Keadaan',
  'staffRec.asset.column.holder': 'Dengan',
  'staffRec.asset.column.lent': 'Dipinjam',
  'staffRec.asset.column.returned': 'Dipulangkan',
  'staffRec.asset.condition.new': 'Baharu',
  'staffRec.asset.condition.good': 'Baik',
  'staffRec.asset.condition.fair': 'Sederhana',
  'staffRec.asset.condition.damaged': 'Rosak',
  'staffRec.asset.status.active': 'Aktif',
  'staffRec.asset.status.retired': 'Dilupuskan',
  'staffRec.asset.status.lost': 'Hilang',
  'staffRec.asset.view.available': 'Tersedia',
  'staffRec.asset.view.onLoan': 'Dipinjam',
  'staffRec.asset.view.overdue': 'Lewat',
  'staffRec.asset.view.leavers': 'Staf berhenti',
  'staffRec.asset.leavers.hint':
    'Aset yang masih dengan staf tidak aktif atau staf dengan senarai semak berhenti kerja yang masih terbuka.',
  'staffRec.asset.since': 'Sejak {date}',
  'staffRec.asset.due': 'Pulang {date}',
  'staffRec.asset.lend': 'Pinjamkan',
  'staffRec.asset.lendTitle': 'Pinjamkan {tag}',
  'staffRec.asset.lent': 'Aset dipinjamkan.',
  'staffRec.asset.return': 'Terima pulangan',
  'staffRec.asset.returned': 'Pulangan direkodkan.',
  'staffRec.asset.history': 'Sejarah pinjaman',
  'staffRec.asset.lentOn': 'Tarikh pinjam',
  'staffRec.asset.dueOn': 'Dijangka pulang',
  'staffRec.asset.returnedOn': 'Tarikh pulang',
  'staffRec.asset.loans.title': 'Aset dipinjam',
  'staffRec.asset.loans.empty': 'Tiada pinjaman.',
  'my.staffRec.assets': 'Aset Syarikat Saya',
  'my.staffRec.assets.hint':
    'Aset yang syarikat pinjamkan kepada anda. Pulangkan kepada HR sebelum hari terakhir bekerja.',
  'my.staffRec.assets.empty': 'Tiada aset dipinjam.',
  'my.staffRec.assets.withYou': 'Dengan anda',
  'my.staffRec.assets.returned': 'Dipulangkan {date}',
  'nav.staffRec.insurance': 'Insurans',
  'staffRec.insurance.title': 'Insurans',
  'staffRec.insurance.subtitle':
    'Polisi insurans yang melindungi staf, dengan penama atau tanggungan. Tarikh tamat polisi juga muncul dalam senarai Tarikh Tamat.',
  'staffRec.insurance.count': '{count} polisi',
  'staffRec.insurance.add': 'Tambah polisi',
  'staffRec.insurance.edit': 'Ubah polisi',
  'staffRec.insurance.remove': 'Buang polisi',
  'staffRec.insurance.empty': 'Tiada polisi insurans.',
  'staffRec.insurance.search': 'Cari penanggung insurans, no. polisi atau staf…',
  'staffRec.insurance.policy': 'Polisi',
  'staffRec.insurance.period': 'Tempoh',
  'staffRec.insurance.insurer': 'Syarikat insurans / takaful',
  'staffRec.insurance.policyNo': 'No. polisi',
  'staffRec.insurance.coverage': 'Perlindungan',
  'staffRec.insurance.endsHint': 'Kosongkan jika polisi tiada tarikh tamat.',
  'staffRec.insurance.beneficiaries': 'Penama / tanggungan',
  'staffRec.insurance.person.name': 'Nama',
  'staffRec.insurance.person.relationship': 'Hubungan',
  'staffRec.insurance.person.role': 'Peranan',
  'staffRec.insurance.person.beneficiary': 'Penama',
  'staffRec.insurance.person.dependant': 'Tanggungan',
  'staffRec.insurance.person.add': 'Tambah orang',
  'staffRec.insurance.kind.medical': 'Perubatan',
  'staffRec.insurance.kind.hospitalisation': 'Kemasukan hospital',
  'staffRec.insurance.kind.life': 'Hayat',
  'staffRec.insurance.kind.personalAccident': 'Kemalangan diri',
  'staffRec.insurance.kind.workerCompensation': 'Pampasan pekerja',
  'staffRec.insurance.kind.other': 'Lain-lain',
  'my.staffRec.insurance': 'Insurans Saya',
  'my.staffRec.insurance.hint':
    'Polisi yang syarikat rekodkan bagi anda. Hubungi HR jika penama perlu dikemas kini.',
  'my.staffRec.insurance.empty': 'Tiada polisi direkodkan.',
  'staffRec.career.title': 'Sejarah jawatan dan gaji',
  'staffRec.career.add': 'Tambah rekod',
  'staffRec.career.edit': 'Ubah rekod',
  'staffRec.career.remove': 'Buang rekod',
  'staffRec.career.empty': 'Tiada sejarah direkodkan.',
  'staffRec.career.current': 'Semasa',
  'staffRec.career.effectiveOn': 'Berkuat kuasa',
  'staffRec.career.change': 'Perubahan',
  'staffRec.career.salary': 'Gaji pokok',
  'staffRec.career.recordedBy': 'Direkod oleh',
  'staffRec.career.position': 'Jawatan',
  'staffRec.career.grade': 'Gred',
  'staffRec.career.basicSalary': 'Gaji pokok baharu (RM)',
  'staffRec.career.previousSalary': 'Gaji pokok sebelum (RM)',
  'staffRec.career.auto': 'Borang staf',
  'staffRec.career.hint':
    'Rekod sejarah sahaja. Gaji yang dibayar mengikut Gaji Bulanan dalam borang staf; rekod di sini tidak mengubah gaji atau slip gaji.',
  'staffRec.career.autoHint':
    'Rekod ini dibuat oleh borang staf. Gaji dan tarikhnya tidak boleh diubah di sini; jawatan, gred, jenis dan nota boleh ditambah.',
  'staffRec.career.kind.start': 'Mula berkhidmat',
  'staffRec.career.kind.promotion': 'Kenaikan pangkat',
  'staffRec.career.kind.increment': 'Kenaikan gaji',
  'staffRec.career.kind.transfer': 'Pertukaran',
  'staffRec.career.kind.regrade': 'Penggredan semula',
  'staffRec.career.kind.demotion': 'Turun pangkat',
  'staffRec.career.kind.correction': 'Pembetulan',
  'staffRec.career.kind.other': 'Perubahan gaji / lain-lain',
  'my.staffRec.career': 'Sejarah Jawatan dan Gaji',
  'my.staffRec.career.hint': 'Kenaikan pangkat, pertukaran dan perubahan gaji pokok anda.',
  'my.staffRec.career.empty': 'Tiada sejarah direkodkan.',
  'nav.staffRec.announcements': 'Pengumuman',
  'staffRec.ann.subtitle':
    'Pengumuman, memo dan polisi syarikat dengan pengesahan sudah dibaca. Tiada emel atau notifikasi dihantar; staf melihatnya dalam Saya.',
  'staffRec.ann.count': '{count} pengumuman',
  'staffRec.ann.add': 'Tulis pengumuman',
  'staffRec.ann.edit': 'Ubah draf',
  'staffRec.ann.remove': 'Buang draf',
  'staffRec.ann.open': 'Buka',
  'staffRec.ann.search': 'Cari tajuk',
  'staffRec.ann.empty': 'Tiada pengumuman.',
  'staffRec.ann.titleField': 'Tajuk',
  'staffRec.ann.body': 'Kandungan',
  'staffRec.ann.kind': 'Jenis',
  'staffRec.ann.kind.announcement': 'Pengumuman',
  'staffRec.ann.kind.memo': 'Memo',
  'staffRec.ann.kind.policy': 'Polisi',
  'staffRec.ann.status.draft': 'Draf',
  'staffRec.ann.status.published': 'Diterbitkan',
  'staffRec.ann.status.archived': 'Diarkibkan',
  'staffRec.ann.audience': 'Untuk',
  'staffRec.ann.audience.all': 'Semua staf',
  'staffRec.ann.audience.selected': 'Jabatan / lokasi terpilih',
  'staffRec.ann.departments': 'Jabatan',
  'staffRec.ann.locations': 'Lokasi',
  'staffRec.ann.targetsHint':
    'Staf dalam mana-mana jabatan atau lokasi yang ditanda akan melihatnya, termasuk yang masuk kemudian.',
  'staffRec.ann.requiresAck': 'Minta pengesahan "Saya sudah baca"',
  'staffRec.ann.requiresAckHint': 'Masa setiap staf menekan butang direkodkan.',
  'staffRec.ann.noAck': 'Tanpa pengesahan',
  'staffRec.ann.expiresOn': 'Papar hingga',
  'staffRec.ann.expiresHint': 'Kosongkan untuk dipapar sehingga diarkibkan.',
  'staffRec.ann.until': 'hingga {date}',
  'staffRec.ann.attachment': 'Lampiran PDF (pilihan)',
  'staffRec.ann.attachmentHint': 'PDF sahaja, sehingga {size} MB.',
  'staffRec.ann.attachmentCurrent': 'Lampiran sedia ada ({size}).',
  'staffRec.ann.attachmentRemove': 'Buang lampiran',
  'staffRec.ann.draftHint':
    'Disimpan sebagai draf. Selepas diterbitkan, pengumuman tidak boleh diubah; arkibkan dan tulis yang baharu.',
  'staffRec.ann.saveDraft': 'Simpan draf',
  'staffRec.ann.acks': 'Sudah baca',
  'staffRec.ann.notYet': 'Belum baca',
  'staffRec.ann.done': 'Sudah baca',
  'staffRec.ann.searchPeople': 'Cari staf',
  'staffRec.ann.nobody': 'Tiada staf.',
  'staffRec.ann.more': 'Menunjukkan {shown} daripada {total}.',
  'staffRec.ann.publishedBy': 'Diterbitkan oleh {name}, {when}',
  'staffRec.ann.publish': 'Terbitkan',
  'staffRec.ann.archive': 'Arkibkan',
  'staffRec.ann.publishConfirm': 'Terbitkan pengumuman?',
  'staffRec.ann.archiveConfirm': 'Arkibkan pengumuman?',
  'staffRec.ann.publishHint':
    'Ia akan kelihatan dalam Saya untuk: {audience}. Tiada emel atau notifikasi dihantar. Selepas diterbitkan ia tidak boleh diubah.',
  'staffRec.ann.archiveHint': 'Ia tidak lagi kelihatan kepada staf. Rekod siapa yang sudah baca kekal.',
  'staffRec.ann.published': 'Pengumuman diterbitkan.',
  'staffRec.ann.archived': 'Pengumuman diarkibkan.',
  'my.staffRec.announcements': 'Pengumuman',
  'my.staffRec.announcements.hint': 'Pengumuman, memo dan polisi syarikat untuk anda.',
  'my.staffRec.announcements.pending': '{count} menunggu pengesahan anda.',
  'my.staffRec.announcements.empty': 'Tiada pengumuman buat masa ini.',
  'my.staffRec.announcements.unread': 'Belum disahkan',
  'my.staffRec.announcements.ack': 'Saya sudah baca',
  'my.staffRec.announcements.acked': 'Disahkan dibaca {when}',
  'my.staffRec.announcements.all': 'Lihat semua',
  // Agent 5: API aplikasi telefon (prefix mobile.)
  // ---------------------------------------------------------------------------
  'mobile.perm.screen': 'Pengguna: Aplikasi Telefon',
  'mobile.perm.action.selfie': 'Lihat Swafoto',
  'perm.note.mobile.screen':
    'Tetapan aplikasi telefon, telefon yang diikat, penyedia push dan punch dari aplikasi. "Gantung" menamatkan token aplikasi seseorang.',
  'perm.note.mobile.selfie':
    'Membuka swafoto yang diambil semasa punch. Setiap kali dibuka direkod dalam log akses swafoto.',
  // Exception kinds raised by app punches. Keyed `exception.<kind>` like the eight before them,
  // because the Rekod Bermasalah screen looks every kind up by that pattern.
  'exception.gps_low_accuracy': 'GPS lemah atau tiada',
  'exception.geofence_unset': 'Lokasi kerja tiada koordinat',
  'exception.app_time_suspect': 'Masa punch telefon diragui',
  'exception.fake_gps': 'Disyaki GPS palsu',
  'mobile.fix.location': 'Tetapkan koordinat lokasi kerja',
  'mobile.fix.review': 'Semak punch hari itu',
  'mobile.source.app': 'Aplikasi telefon',
  // Tetapan › Pengguna › Aplikasi Telefon
  'mobile.tab': 'Aplikasi Telefon',
  'mobile.section.devices': 'Telefon Diikat',
  'mobile.section.punches': 'Punch Aplikasi',
  'mobile.section.push': 'Push',
  'mobile.error.load': 'Tidak dapat memuatkan data aplikasi telefon.',
  'mobile.error.save': 'Tidak dapat menyimpan. Cuba lagi.',
  'mobile.search': 'Cari nama atau no. pekerja',
  'mobile.settings.subtitle': 'Semua MATI sehingga dihidupkan di sini.',
  'mobile.settings.note':
    'Punch dari aplikasi hanya untuk akaun dengan "Benarkan check-in melalui app" pada tab Staf. Radius geofence ditetapkan pada setiap lokasi kerja di Staf › Jabatan.',
  'mobile.settings.enabled': 'Hidupkan aplikasi telefon',
  'mobile.settings.enabled.hint': 'Log masuk, punch dan push dari aplikasi. Bila dimatikan, token aplikasi ditolak serta-merta.',
  'mobile.settings.selfieEnabled': 'Swafoto bersama punch',
  'mobile.settings.selfieEnabled.hint': 'Pilihan setiap punch. Tiada padanan muka. Dipadam automatik selepas tempoh simpan.',
  'mobile.settings.pushEnabled': 'Notifikasi push',
  'mobile.settings.pushEnabled.hint': 'Perlu penyedia push dihidupkan juga. Kandungan hanya ayat umum.',
  'mobile.group.tokens': 'Token Log Masuk',
  'mobile.group.checks': 'Semakan Punch',
  'mobile.settings.accessTtlMinutes': 'Token akses (minit)',
  'mobile.settings.refreshTtlDays': 'Token segar semula (hari)',
  'mobile.settings.minAccuracyM': 'Had ketepatan GPS (m)',
  'mobile.settings.offlineMaxAgeHours': 'Umur punch luar talian (jam)',
  'mobile.settings.futureToleranceSeconds': 'Toleransi masa hadapan (saat)',
  'mobile.settings.clockDriftWarnSeconds': 'Amaran jam telefon (saat)',
  'mobile.settings.maxSpeedKmh': 'Kelajuan munasabah (km/j)',
  'mobile.settings.selfieRetentionDays': 'Simpan swafoto (hari)',
  'mobile.settings.range': '{min} hingga {max}',
  'mobile.settings.saved': 'Tetapan aplikasi telefon disimpan.',
  'mobile.devices.subtitle': 'Satu akaun, satu telefon.',
  'mobile.devices.note':
    'Untuk menukar telefon seseorang, guna "Lepaskan ikatan peranti" pada tab Staf. "Tamatkan token" hanya memaksa log masuk semula pada telefon yang sama.',
  'mobile.devices.empty': 'Tiada telefon diikat.',
  'mobile.devices.signedIn': 'Log masuk',
  'mobile.devices.signedOut': 'Log keluar',
  'mobile.devices.revoke': 'Tamatkan token aplikasi',
  'mobile.devices.revoke.title': 'Tamatkan token aplikasi {name}?',
  'mobile.devices.revoke.body':
    'Telefon itu perlu log masuk semula. Ikatan telefon tidak dilepaskan.',
  'mobile.devices.revoke.submit': 'Tamatkan',
  'mobile.devices.revoked': 'Token aplikasi {name} ditamatkan.',
  'mobile.column.staff': 'Staf',
  'mobile.column.phone': 'Telefon',
  'mobile.column.lastSeen': 'Terakhir dilihat',
  'mobile.column.state': 'Keadaan',
  'mobile.column.time': 'Masa punch',
  'mobile.column.distance': 'Jarak',
  'mobile.column.flags': 'Bendera',
  'mobile.column.selfie': 'Swafoto',
  'mobile.punches.subtitle': 'Setiap punch dari aplikasi, termasuk yang bertanda.',
  'mobile.punches.note': 'Punch bertanda juga muncul di Kehadiran › Rekod Bermasalah, di mana ia diselesaikan.',
  'mobile.punches.empty': 'Tiada punch dari aplikasi.',
  'mobile.punches.flagged': 'Bertanda',
  'mobile.punches.clean': 'Bersih',
  'mobile.punches.notCounted': 'Tidak dikira',
  'mobile.punches.viewSelfie': 'Lihat swafoto',
  'mobile.punches.hasSelfie': 'Ada swafoto',
  'mobile.punches.selfieDeleted': 'Swafoto dipadam',
  'mobile.selfie.title': 'Swafoto {name}',
  'mobile.selfie.note': 'Setiap pembukaan direkod.',
  'mobile.selfie.log': 'Log akses',
  'mobile.selfie.action.upload': 'Dimuat naik',
  'mobile.selfie.action.view': 'Dilihat',
  'mobile.selfie.action.purge': 'Dipadam',
  'mobile.push.note':
    'Tiada notifikasi dihantar sehingga "Notifikasi push" dihidupkan dalam Tetapan dan penyedia di bawah dihidupkan dengan kelayakannya. Kelayakan disimpan disulitkan dan tidak dipaparkan semula.',
  'mobile.push.provider.fcm': 'Firebase Cloud Messaging (Android)',
  'mobile.push.provider.apns': 'Apple Push Notification (iPhone)',
  'mobile.push.provider.hms': 'Huawei Push Kit (Huawei)',
  'mobile.push.devices': '{count} telefon berdaftar',
  'mobile.push.enable': 'Hidupkan penyedia ini',
  'mobile.push.secretSet': 'Sudah ditetapkan; biarkan kosong untuk kekal',
  'mobile.push.saved': 'Tetapan {provider} disimpan.',
  'mobile.push.field.projectId': 'Project ID',
  'mobile.push.field.clientEmail': 'Emel akaun servis',
  'mobile.push.field.privateKey': 'Kunci peribadi (PEM)',
  'mobile.push.field.teamId': 'Team ID',
  'mobile.push.field.keyId': 'Key ID',
  'mobile.push.field.bundleId': 'Bundle ID',
  'mobile.push.field.sandbox': 'Persekitaran ujian Apple (sandbox)',
  'mobile.push.field.appId': 'App ID',
  'mobile.push.field.clientSecret': 'Client secret',

  // The administrator's screens, over every tenant, and the page a new owner sets a password on.
  'admin.title': 'Administrator',
  'admin.nav': 'Menu Administrator',
  'admin.tenants': 'Tenant',
  'admin.tenants.help': 'Setiap tenant ialah organisasi berasingan dengan datanya sendiri. Satu tenant tidak pernah nampak tenant lain.',
  'admin.administrators': 'Administrator',
  'admin.administrators.help': 'Administrator menjaga semua tenant. Mereka bukan staf mana-mana tenant.',
  'admin.visits': 'Log',
  'admin.visits.help': 'Lawatan ke dalam tenant direkod di sini dan dalam log tenant itu. Tindakan ialah apa yang Administrator buat pada tenant, Administrator lain dan tetapan.',
  'admin.new': 'Tenant baharu',
  'admin.search': 'Cari nama atau emel pemilik',
  'admin.column.tenant': 'Tenant',
  'admin.column.owner': 'Pemilik',
  'admin.column.staff': 'Staf',
  'admin.column.terminals': 'Terminal',
  'admin.column.activity': 'Aktiviti terakhir',
  'admin.column.status': 'Status',
  'admin.column.actions': 'Tindakan',
  'admin.column.name': 'Nama',
  'admin.column.email': 'Emel',
  'admin.column.twoFactor': '2FA',
  'admin.column.lastLogin': 'Log masuk terakhir',
  'admin.column.administrator': 'Administrator',
  'admin.column.entered': 'Masuk',
  'admin.column.left': 'Keluar',
  'admin.column.changes': 'Perubahan',
  'admin.status.all': 'Semua',
  'admin.status.active': 'Aktif',
  'admin.status.pending': 'Menunggu',
  'admin.status.suspended': 'Digantung',
  'admin.type.company': 'Syarikat',
  'admin.type.ngo': 'NGO',
  'admin.type.ministry': 'Kementerian',
  'admin.type.agency': 'Agensi kerajaan',
  'admin.none': 'Tiada',
  'admin.never': 'Belum pernah',
  'admin.unknown': 'Tidak dapat dibaca',
  'admin.notGiven': 'Tidak diberi',
  'admin.notYet': 'Belum ada',
  'admin.inside': 'Masih di dalam',
  'admin.on': 'Hidup',
  'admin.off': 'Mati',
  'admin.empty': 'Tiada tenant yang sepadan.',
  'admin.visits.empty': 'Belum ada lawatan.',
  'admin.manage': 'Urus',
  'admin.back': 'Kembali ke senarai tenant',
  'admin.cancel': 'Batal',
  'admin.create': 'Cipta tenant',
  'admin.group.organisation': 'Organisasi',
  'admin.group.owner': 'Pemilik',
  'admin.group.owner.help': 'Akaun pertama dalam tenant ini. Pemilik mencipta pengguna, peranan dan jabatan yang lain.',
  'admin.group.data': 'Data permulaan',
  'admin.group.data.help': 'Jenis cuti dan cuti umum boleh diubah kemudian oleh tenant.',
  'admin.group.usage': 'Penggunaan',
  'admin.group.access': 'Akses',
  'admin.group.access.help': 'Apabila digantung, tiada sesiapa dalam tenant ini boleh log masuk. Datanya disimpan dan terminal terus merekod kehadiran.',
  'admin.field.name': 'Nama',
  'admin.field.type': 'Jenis',
  'admin.field.registration': 'No. pendaftaran',
  'admin.field.registration.optional': 'No. pendaftaran (pilihan)',
  'admin.field.language': 'Bahasa',
  'admin.field.created': 'Dicipta',
  'admin.field.fullName': 'Nama penuh',
  'admin.field.email': 'Emel',
  'admin.field.leaveTypes': 'Jenis cuti Malaysia',
  'admin.field.holidays': 'Cuti umum Malaysia',
  'admin.field.holidays.none': 'Tidak perlu',
  'admin.field.terminals': 'Terminal dalam talian',
  'admin.field.files': 'Fail disimpan',
  'admin.field.backup': 'Sandaran terakhir',
  'admin.error.name': 'Isi nama organisasi.',
  'admin.error.owner': 'Isi nama pemilik.',
  'admin.error.email': 'Isi emel yang sah.',
  'admin.error.load': 'Tidak dapat dimuatkan. Cuba lagi.',
  'admin.invite.again': 'Hantar jemputan semula',
  'admin.invite.sent': 'Jemputan dihantar kepada {email}.',
  'admin.invite.link': 'Emel tidak dihantar. Beri pautan ini kepada {email}. Ia sah selama 7 hari dan hanya dipapar sekali.',
  'admin.invite.copy': 'Salin pautan',
  'admin.invite.copied': 'Disalin',
  'admin.suspend': 'Gantung tenant',
  'admin.suspend.title': 'Gantung {name}?',
  'admin.restore': 'Pulihkan akses',
  'admin.managing': 'Anda sedang mengurus {name}. Lawatan ini direkod.',
  'admin.leave': 'Keluar daripada tenant',
  'invite.title': 'Tetapkan kata laluan anda',
  'invite.body': 'Akaun ini ialah akaun pertama untuk {name}.',
  'invite.email': 'Emel log masuk',
  'invite.password': 'Kata laluan baharu',
  'invite.repeat': 'Ulang kata laluan',
  'invite.short': 'Gunakan sekurang-kurangnya {count} aksara.',
  'invite.different': 'Kedua-dua kata laluan tidak sama.',
  'invite.submit': 'Simpan dan log masuk',
  'invite.invalid': 'Pautan ini tidak sah atau telah tamat. Minta Administrator menghantar yang baharu.',
  'invite.error': 'Tidak dapat disimpan. Cuba lagi.',
  'error.tenant.suspended': 'Organisasi ini digantung. Hubungi pentadbir sistem.',
  'error.tenant.email': 'Emel ini sudah digunakan.',
  'error.tenant.name': 'Nama ini sudah digunakan.',
  'error.tenant.missing': 'Tenant ini tidak dijumpai.',
  'error.tenant.ownPage': 'Halaman ini milik pengguna tenant sendiri.',
  'error.tenant.scheduled': 'Tempoh akses organisasi ini belum bermula. Hubungi pentadbir sistem.',
  'error.tenant.expired': 'Tempoh akses organisasi ini telah tamat. Hubungi pentadbir sistem.',
  'error.tenant.period': 'Tarikh tamat mesti pada atau selepas tarikh mula.',
  'error.tenant.accepted': 'Pemilik sudah menerima jemputan, jadi akaunnya diurus dalam tenant itu sendiri.',
  'error.tenant.already': 'Status tenant ini sudah berubah. Muat semula halaman.',
  'error.tenant.deleteOpen': 'Gantung tenant ini dahulu sebelum memadamnya.',
  'error.tenant.deleteOriginal': 'Organisasi asal sistem ini tidak boleh dipadam dari skrin.',
  'error.tenant.deleteNoBackup': 'Salinan terakhir tidak dapat dibuat kerana mysqldump tiada di pelayan. Tiada apa yang dipadam.',
  'error.tenant.deleteName': 'Nama yang ditaip tidak sama dengan nama tenant.',
  'error.letter.size': 'Fail mesti tidak melebihi 8 MB.',
  'error.letter.kind': 'Fail mesti PDF, JPEG atau PNG.',
  'error.letter.missing': 'Surat ini tidak dijumpai.',
  'error.admin.locked': 'Akaun dikunci sementara. Cuba lagi dalam {seconds}s.',
  'error.admin.confirm': 'Kata laluan atau kod 2FA tidak betul.',
  'error.admin.missing': 'Administrator ini tidak dijumpai.',
  'error.admin.self': 'Anda tidak boleh melakukannya pada akaun sendiri.',
  'error.admin.setup': 'Kod QR ini telah tamat. Muat semula halaman dan imbas yang baharu.',
  'error.admin.mailPassword': 'Isi kata laluan pelayan emel.',
  'error.admin.mailNone': 'Emel belum ditetapkan.',
  'admin.status.scheduled': 'Belum bermula',
  'admin.status.expired': 'Tamat tempoh',
  'admin.column.ends': 'Tamat',
  'admin.group.period': 'Tempoh akses',
  'admin.group.period.help': 'Dari awal hari pertama hingga akhir hari terakhir. Di luar tempoh ini tiada sesiapa dalam tenant boleh log masuk. Datanya disimpan dan terminal terus merekod kehadiran. Kosongkan tarikh jika tiada had.',
  'admin.field.starts': 'Tarikh mula',
  'admin.field.ends': 'Tarikh tamat',
  'admin.noLimit': 'Tiada had',
  'admin.ends.left': '{count} hari lagi',
  'admin.group.letters': 'Surat',
  'admin.group.letters.help': 'Pilihan. Contohnya surat tawaran daripada kerajaan, atau surat setuju terima. Hanya Administrator boleh membacanya. PDF, JPEG atau PNG, sehingga 8 MB.',
  'admin.letter.kind': 'Jenis surat',
  'admin.letter.offer': 'Surat tawaran',
  'admin.letter.acceptance': 'Surat setuju terima',
  'admin.letter.other': 'Lain-lain',
  'admin.letter.reference': 'No. rujukan (pilihan)',
  'admin.letter.date': 'Tarikh surat (pilihan)',
  'admin.letter.file': 'Fail',
  'admin.letter.none': 'Tiada surat.',
  'admin.letter.add': 'Tambah surat',
  'admin.letter.upload': 'Muat naik',
  'admin.letter.open': 'Buka',
  'admin.letter.remove': 'Buang',
  'admin.letter.remove.title': 'Buang surat ini?',
  'admin.letter.remove.body': 'Failnya dipadam dan tidak boleh dipulihkan.',
  'admin.letter.noFile': 'Pilih fail.',
  'admin.letter.failed': 'Tenant sudah dicipta, tetapi suratnya tidak dimuat naik: {reason}',
  'admin.edit': 'Ubah',
  'admin.save': 'Simpan',
  'admin.edit.owner.help': 'Boleh diubah sehingga pemilik menerima jemputan. Menukar emel mematikan pautan lama dan menghantar jemputan baharu.',
  'admin.delete': 'Padam tenant',
  'admin.delete.title': 'Padam {name}?',
  'admin.delete.body': 'Tenant ini hilang daripada sistem dan terminalnya berhenti merekod. Satu salinan penuh data dan failnya disimpan di pelayan. Memulihkannya hanya boleh dibuat di pelayan.',
  'admin.delete.type': 'Taip {name} untuk mengesahkan',
  'admin.proof.password': 'Kata laluan anda',
  'admin.proof.code': 'Kod 2FA anda',
  'admin.add': 'Administrator baharu',
  'admin.add.submit': 'Hantar jemputan',
  'admin.administrator.active': 'Aktif',
  'admin.administrator.invited': 'Dijemput',
  'admin.administrator.off': 'Dimatikan',
  'admin.administrator.you': 'Anda',
  'admin.administrator.again': 'Set semula akses',
  'admin.administrator.again.title': 'Set semula akses {name}?',
  'admin.administrator.again.body': 'Kata laluan dan 2FA lamanya berhenti berfungsi serta-merta, dan pautan baharu dihantar. Guna ini jika telefonnya hilang, atau untuk mengaktifkannya semula.',
  'admin.administrator.stop': 'Matikan',
  'admin.administrator.stop.title': 'Matikan {name}?',
  'admin.administrator.stop.body': 'Orang ini dilog keluar serta-merta dan tidak boleh masuk ke mana-mana tenant lagi.',
  'admin.account': 'Akaun saya',
  'admin.account.profile': 'Profil',
  'admin.account.password': 'Kata laluan',
  'admin.account.password.help': 'Semua sesi anda yang lain dilog keluar selepas kata laluan ditukar.',
  'admin.account.password.change': 'Tukar kata laluan',
  'admin.account.password.done': 'Kata laluan sudah ditukar.',
  'admin.account.twoFactor': '2FA',
  'admin.account.twoFactor.help': 'Tukar apabila anda menukar telefon. Kod daripada telefon lama berhenti berfungsi.',
  'admin.account.twoFactor.change': 'Tukar peranti 2FA',
  'admin.account.twoFactor.done': 'Peranti 2FA sudah ditukar.',
  'admin.account.saved': 'Disimpan.',
  'admin.twoFactor.scan': 'Imbas kod QR ini dengan aplikasi pengesah, seperti Google Authenticator atau Microsoft Authenticator.',
  'admin.twoFactor.qr': 'Kod QR untuk aplikasi pengesah',
  'admin.twoFactor.key': 'Atau taip kunci ini',
  'admin.twoFactor.code': 'Kod 6 digit daripada aplikasi',
  'admin.mail': 'Emel jemputan',
  'admin.mail.help': 'Pelayan emel yang menghantar jemputan kepada pemilik tenant dan Administrator baharu. Emel setiap tenant kepada stafnya ditetapkan dalam tenant itu sendiri.',
  'admin.mail.server': 'Pelayan emel',
  'admin.mail.sender': 'Penghantar',
  'admin.mail.host': 'Alamat pelayan',
  'admin.mail.port': 'Port',
  'admin.mail.encryption': 'Penyulitan',
  'admin.mail.encryption.none': 'Tiada',
  'admin.mail.username': 'Nama pengguna (pilihan)',
  'admin.mail.password': 'Kata laluan',
  'admin.mail.password.kept': 'Disimpan. Kosongkan untuk kekalkan.',
  'admin.mail.fromName': 'Nama penghantar',
  'admin.mail.fromEmail': 'Emel penghantar',
  'admin.mail.test': 'Hantar emel ujian',
  'admin.mail.test.sent': 'Emel ujian diterima oleh pelayan untuk {email}.',
  'admin.mail.test.failed': 'Pelayan emel menolak: {reason}',
  'admin.mail.remove': 'Buang tetapan',
  'admin.mail.saved': 'Tetapan emel disimpan.',
  'admin.mail.state.none': 'Belum ditetapkan. Pautan jemputan dipapar di skrin untuk anda hantar sendiri.',
  'admin.mail.state.server': 'Menggunakan tetapan dalam pelayan. Apa yang disimpan di sini akan digunakan dahulu.',
  'admin.log.visits': 'Lawatan',
  'admin.log.actions': 'Tindakan',
  'admin.log.tabs': 'Jenis log',
  'admin.column.action': 'Tindakan',
  'admin.column.subject': 'Perkara',
  'admin.column.at': 'Masa',
  'admin.actions.empty': 'Belum ada tindakan.',
  'admin.action.tenant.create': 'Cipta tenant',
  'admin.action.tenant.edit': 'Ubah tenant',
  'admin.action.tenant.invite': 'Hantar jemputan pemilik',
  'admin.action.tenant.suspend': 'Gantung tenant',
  'admin.action.tenant.restore': 'Pulihkan tenant',
  'admin.action.tenant.delete': 'Padam tenant',
  'admin.action.letter.add': 'Tambah surat',
  'admin.action.letter.remove': 'Buang surat',
  'admin.action.administrator.invite': 'Jemput Administrator',
  'admin.action.administrator.off': 'Matikan Administrator',
  'admin.action.mail.change': 'Ubah emel jemputan',
  'admin.action.account.password': 'Tukar kata laluan sendiri',
  'admin.action.account.twoFactor': 'Tukar 2FA sendiri',
  'admin.ending': 'Tempoh akses organisasi ini tamat pada {date}. Hubungi pentadbir sistem untuk menyambungnya.',
  'invite.administrator.title': 'Sediakan akaun Administrator anda',
} as const;

export type LabelKey = keyof typeof LABELS;

/** The group a key belongs to, from its first segment. */
export function labelGroup(key: string): string {
  return key.split('.')[0] ?? 'lain';
}

/** Registry entries in the shape the server stores them. */
export function labelEntries(): Array<{ key: string; groupKey: string; sourceText: string }> {
  return Object.entries(LABELS).map(([key, sourceText]) => ({
    key,
    groupKey: labelGroup(key),
    sourceText,
  }));
}
