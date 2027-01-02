import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/config.dart';
import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'attendance.dart';
import 'home.dart';
import 'news.dart';
import 'pay.dart';
import 'punch.dart';
import 'requests.dart';

const _languages = {Lang.ms: 'Bahasa Melayu', Lang.en: 'English', Lang.zh: '中文'};

class Profile extends StatefulWidget {
  const Profile({super.key});

  @override
  State<Profile> createState() => _ProfileState();
}

class _ProfileState extends State<Profile> with Reads<Profile, Json> {
  @override
  Future<Json> fetch() async => await api.get('/api/profile') as Json;

  Future<void> _signOut() async {
    final app = AppScope.read(context);
    final waiting = app.punches.waiting.length;
    final sure = await confirm(
      context,
      title: tr('Log keluar?', 'Sign out?'),
      body: waiting > 0
          ? tr('{n} rekod belum dihantar. Ia kekal dalam telefon ini dan dihantar apabila anda log masuk semula.', '{n} records are not sent yet. They stay on this phone and are sent when you sign in again.', {'n': waiting})
          : tr('Anda perlu emel dan kata laluan untuk masuk semula.', 'You will need your email and password to get back in.'),
      yes: tr('Log keluar', 'Sign out'),
    );
    if (sure) await app.signOut();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final managed = data?['managed'] as Json?;
    final name = managed?['fullName'] as String? ?? app.user?['fullName'] as String? ?? '';
    final position = (data?['editable'] as Json?)?['position'] as String?;
    return HeroPage(
      title: tr('Profil', 'Profile'),
      back: false,
      underNav: true,
      onRefresh: reload,
      children: [
        Panel(
          onTap: data == null ? null : () => go(context, const MyDetails()),
          child: Row(
            children: [
              Padding(padding: const EdgeInsets.all(4), child: Avatar(name, size: 54)),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(name, style: T.section.copyWith(fontSize: 15)),
                    if (position != null && position.isNotEmpty) Text(position, style: T.small),
                    Text([managed?['employeeNo'] ?? app.user?['employeeNo'], managed?['department']].nonNulls.join(', '), style: T.small),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right_rounded, size: 20, color: C.faint),
            ],
          ),
        ),
        Section(tr('Rekod saya', 'My records'), [
          MenuRow(Icons.history_rounded, tr('Sejarah kehadiran', 'Attendance history'), tr('Masuk, keluar dan jam kerja', 'In, out and hours worked'), onTap: () => go(context, const Attendance())),
          MenuRow(Icons.event_available_outlined, tr('Cuti saya', 'My leave'), tr('Baki dan permohonan', 'Balance and applications'), onTap: () => go(context, const LeavePage())),
          MenuRow(Icons.more_time_rounded, tr('Lebih masa saya', 'My overtime'), tr('Jam dan anggaran bayaran', 'Hours and estimated pay'), onTap: () => go(context, const OvertimePage())),
          MenuRow(Icons.receipt_long_outlined, tr('Tuntutan saya', 'My claims'), tr('Resit dan bayaran balik', 'Receipts and reimbursement'), onTap: () => go(context, const ClaimsPage())),
          MenuRow(Icons.account_balance_wallet_outlined, tr('Slip gaji', 'Payslips'), tr('Gaji yang sudah dibayar', 'Salaries already paid'), onTap: () => go(context, const Payslips())),
          MenuRow(Icons.campaign_outlined, tr('Pengumuman', 'Announcements'), tr('Berita dan polisi syarikat', 'Company news and policies'), onTap: () => go(context, const Announcements())),
        ]),
        Section(tr('Tetapan', 'Settings'), [
          MenuRow(Icons.language_rounded, tr('Bahasa', 'Language'), _languages[lang]!, onTap: () => go(context, const LanguagePage())),
          MenuRow(Icons.lock_outline_rounded, tr('Tukar kata laluan', 'Change password'), tr('Kata laluan log masuk', 'Your sign-in password'), onTap: () => go(context, PasswordPage(((data?['limits'] as Json?)?['passwordMinLength'] as int?) ?? 12))),
          MenuRow(Icons.smartphone_rounded, tr('Telefon ini', 'This phone'), tr('Kunci aplikasi dan rekod belum dihantar', 'App lock and waiting records'), onTap: () => go(context, const PhonePage())),
        ]),
        AppButton(tr('Log keluar', 'Sign out'), icon: Icons.logout_rounded, quiet: true, danger: true, onPressed: _signOut),
        Center(child: Text('Pin TAMs $appVersion', style: T.small.copyWith(fontSize: 11.5))),
      ],
    );
  }
}

/// What the person may change themselves. The server takes all of them together.
const _fields = ['phone', 'contactEmail', 'position', 'addressLine1', 'addressLine2', 'postcode', 'city', 'state', 'country'];

String _fieldLabel(String key) => switch (key) {
  'phone' => tr('Telefon', 'Phone'),
  'contactEmail' => tr('Emel untuk dihubungi', 'Contact email'),
  'position' => tr('Jawatan', 'Position'),
  'addressLine1' => tr('Alamat', 'Address'),
  'addressLine2' => tr('Alamat baris 2', 'Address line 2'),
  'postcode' => tr('Poskod', 'Postcode'),
  'city' => tr('Bandar', 'City'),
  'state' => tr('Negeri', 'State'),
  _ => tr('Negara', 'Country'),
};

class MyDetails extends StatefulWidget {
  const MyDetails({super.key});

  @override
  State<MyDetails> createState() => _MyDetailsState();
}

class _MyDetailsState extends State<MyDetails> with Reads<MyDetails, Json> {
  @override
  Future<Json> fetch() async => await api.get('/api/profile') as Json;

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Maklumat saya', 'My details'),
    action: data == null ? null : HeaderPill(tr('Ubah', 'Edit'), () => go(context, EditDetails(data!['editable'] as Json))),
    onRefresh: reload,
    children: view((profile) {
      final own = profile['editable'] as Json;
      final managed = profile['managed'] as Json;
      final hired = managed['hireDate'] as String?;
      String text(Object? value) => value == null || '$value'.isEmpty ? '–' : '$value';
      final address = [
        own['addressLine1'],
        own['addressLine2'],
        [own['postcode'], own['city']].nonNulls.where((part) => '$part'.isNotEmpty).join(' '),
        own['state'],
      ].nonNulls.where((part) => '$part'.isNotEmpty).join(', ');
      return [
        Section(tr('Hubungi', 'Contact'), [
          Pair(tr('Telefon', 'Phone'), text(own['phone'])),
          Pair(tr('Emel', 'Email'), text(own['contactEmail'])),
          Pair(tr('Alamat', 'Address'), text(address)),
        ]),
        Section(tr('Pekerjaan', 'Employment'), [
          Pair(tr('Nombor pekerja', 'Employee number'), text(managed['employeeNo'])),
          Pair(tr('Jawatan', 'Position'), text(own['position'])),
          Pair(tr('Jabatan', 'Department'), text(managed['department'])),
          Pair(tr('Lokasi', 'Location'), text(managed['location'])),
          Pair(tr('Mula bekerja', 'Started'), hired == null ? '–' : dateText(parseDay(hired))),
        ]),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Text(tr('Nama, jabatan dan tarikh mula diurus oleh HR.', 'Your name, department and start date are managed by HR.'), style: T.small),
        ),
      ];
    }),
  );
}

class EditDetails extends StatefulWidget {
  const EditDetails(this.own, {super.key});
  final Json own;

  @override
  State<EditDetails> createState() => _EditDetailsState();
}

class _EditDetailsState extends State<EditDetails> with Sends {
  final _form = GlobalKey<FormState>();
  late final _inputs = {for (final key in _fields) key: TextEditingController(text: widget.own[key] as String? ?? '')};

  @override
  void dispose() {
    for (final input in _inputs.values) {
      input.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    await sending(() async {
      final app = AppScope.read(context);
      await app.api.put('/api/profile', {for (final MapEntry(:key, :value) in _inputs.entries) key: value.text.trim()});
      if (!mounted) return;
      toast(context, tr('Maklumat disimpan', 'Details saved'));
      Navigator.pop(context);
      app.changed();
    });
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: HeroPage(
      title: tr('Ubah maklumat', 'Edit details'),
      bottom: AppButton(tr('Simpan', 'Save'), busy: busy, onPressed: _save),
      children: [
        Panel(
          child: Column(
            children: [
              for (final (i, key) in _fields.indexed) ...[
                if (i > 0) const SizedBox(height: 14),
                Field(
                  _fieldLabel(key),
                  controller: _inputs[key],
                  max: 120,
                  keyboard: switch (key) {
                    'phone' => TextInputType.phone,
                    'contactEmail' => TextInputType.emailAddress,
                    'postcode' => TextInputType.number,
                    _ => null,
                  },
                  validator: key == 'contactEmail' ? (value) => value.trim().isEmpty || value.contains('@') ? null : tr('Emel ini tidak lengkap', 'This email is not complete') : null,
                ),
              ],
            ],
          ),
        ),
      ],
    ),
  );
}

class LanguagePage extends StatefulWidget {
  const LanguagePage({super.key});

  @override
  State<LanguagePage> createState() => _LanguagePageState();
}

class _LanguagePageState extends State<LanguagePage> with Sends {
  Lang _chosen = lang;

  Future<void> _save() => sending(() async {
    final app = AppScope.read(context);
    await app.setLanguage(_chosen);
    if (!mounted) return;
    toast(context, tr('Bahasa disimpan', 'Language saved'));
    Navigator.pop(context);
    app.changed();
    if (_chosen == Lang.zh) return;
    // The same choice for the web system and for emails. It has no Chinese, so that stays on the phone.
    try {
      final own = (await app.api.get('/api/profile') as Json)['editable'] as Json;
      await app.api.put('/api/profile', {for (final key in _fields) key: own[key] ?? '', 'locale': _chosen.name});
    } on ApiError {
      // The phone has it. The web system keeps its own.
    }
  });

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Bahasa', 'Language'),
    bottom: AppButton(tr('Simpan', 'Save'), busy: busy, onPressed: _save),
    children: [
      Panel(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
        child: Column(
          children: [
            for (final (i, MapEntry(:key, :value)) in _languages.entries.indexed) ...[
              if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair),
              Semantics(
                button: true,
                selected: _chosen == key,
                child: InkWell(
                  onTap: () => setState(() => _chosen = key),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 15),
                    child: Row(
                      children: [
                        Expanded(child: Text(value, style: T.row.copyWith(fontSize: 14))),
                        Icon(_chosen == key ? Icons.radio_button_checked_rounded : Icons.radio_button_off_rounded, size: 21, color: _chosen == key ? C.blue : C.faint),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    ],
  );
}

class PasswordPage extends StatefulWidget {
  const PasswordPage(this.minLength, {super.key});
  final int minLength;

  @override
  State<PasswordPage> createState() => _PasswordPageState();
}

class _PasswordPageState extends State<PasswordPage> with Sends {
  final _form = GlobalKey<FormState>();
  final _old = TextEditingController();
  final _new = TextEditingController();
  final _again = TextEditingController();

  @override
  void dispose() {
    _old.dispose();
    _new.dispose();
    _again.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    await sending(() async {
      final app = AppScope.read(context);
      await app.api.post('/api/profile/password', {'currentPassword': _old.text, 'newPassword': _new.text});
      if (!mounted) return;
      // The server has ended every sign-in on this account, this one included.
      toast(context, tr('Kata laluan ditukar. Log masuk dengan yang baharu.', 'Password changed. Sign in with the new one.'));
      await app.signOut();
    });
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: HeroPage(
      title: tr('Tukar kata laluan', 'Change password'),
      bottom: AppButton(tr('Tukar kata laluan', 'Change password'), busy: busy, onPressed: _save),
      children: [
        Panel(
          child: Column(
            children: [
              Field(tr('Kata laluan sekarang', 'Current password'), controller: _old, obscure: true, autofill: const [AutofillHints.password], validator: (value) => value.isEmpty ? tr('Masukkan kata laluan', 'Enter your password') : null),
              const SizedBox(height: 14),
              Field(
                tr('Kata laluan baharu', 'New password'),
                controller: _new,
                obscure: true,
                autofill: const [AutofillHints.newPassword],
                validator: (value) => value.length < widget.minLength ? tr('Sekurang-kurangnya {n} aksara', 'At least {n} characters', {'n': widget.minLength}) : null,
              ),
              const SizedBox(height: 14),
              Field(tr('Ulang kata laluan baharu', 'Repeat the new password'), controller: _again, obscure: true, validator: (value) => value != _new.text ? tr('Kedua-duanya tidak sama', 'The two do not match') : null),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 4),
          child: Text(tr('Selepas ditukar, anda perlu log masuk semula.', 'After changing it, you will need to sign in again.'), style: T.small),
        ),
      ],
    ),
  );
}

class PhonePage extends StatefulWidget {
  const PhonePage({super.key});

  @override
  State<PhonePage> createState() => _PhonePageState();
}

class _PhonePageState extends State<PhonePage> {
  bool? _supported;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final can = await AppScope.read(context).canUseBiometric();
      if (mounted) setState(() => _supported = can);
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return HeroPage(
      title: tr('Telefon ini', 'This phone'),
      children: [
        Section(tr('Keselamatan', 'Security'), [
          MenuRow(
            Icons.fingerprint_rounded,
            tr('Kunci dengan cap jari', 'Lock with fingerprint'),
            _supported == false ? tr('Hidupkan kunci skrin telefon dahulu', 'Turn on the phone\'s screen lock first') : tr('Diminta selepas 5 minit ditinggalkan', 'Asked for after 5 minutes away'),
            trailing: Switch(value: app.biometric, onChanged: _supported == true ? app.setBiometric : null),
          ),
        ]),
        ListenableBuilder(
          listenable: app.punches,
          builder: (context, _) => Section(tr('Rekod kehadiran', 'Attendance records'), [
            MenuRow(
              Icons.cloud_upload_outlined,
              tr('Belum dihantar', 'Waiting to send'),
              app.punches.waiting.isEmpty ? tr('Semua sudah dihantar', 'Everything is sent') : tr('{n} rekod', '{n} records', {'n': app.punches.waiting.length}),
              onTap: () => go(context, const WaitingPunches()),
            ),
          ]),
        ),
        Section(tr('Aplikasi', 'App'), [
          Pair(tr('Versi', 'Version'), appVersion),
          Pair(tr('Lokasi', 'Location'), tr('Dibaca semasa merekod sahaja', 'Read only while recording')),
        ]),
      ],
    );
  }
}
