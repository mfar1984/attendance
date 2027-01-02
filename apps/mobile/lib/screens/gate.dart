import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'shell.dart';

/// Decides which of the four front doors a person sees.
class Gate extends StatefulWidget {
  const Gate({super.key});

  @override
  State<Gate> createState() => _GateState();
}

class _GateState extends State<Gate> {
  String _shown = '';

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final door = !app.ready
        ? 'wait'
        : app.signedIn
        ? 'home'
        : app.welcomed
        ? 'signIn'
        : 'welcome';
    if (door != _shown) {
      // Signed out while deeper in the app: come back to the front.
      if (_shown == 'home') {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) Navigator.of(context).popUntil((route) => route.isFirst);
        });
      }
      _shown = door;
    }
    return switch (door) {
      'wait' => const Scaffold(body: HeroGround(child: Center(child: Mark(size: 76)))),
      'home' => LockOver(locked: app.locked, child: Shell(key: ValueKey(app.user!['staffId']))),
      'signIn' => const SignIn(),
      _ => const Welcome(),
    };
  }
}

/// Covers the whole app, pushed screens included, until the fingerprint is given.
class LockOver extends StatefulWidget {
  const LockOver({super.key, required this.locked, required this.child});
  final bool locked;
  final Widget child;

  @override
  State<LockOver> createState() => _LockOverState();
}

class _LockOverState extends State<LockOver> {
  OverlayEntry? _cover;

  @override
  void initState() {
    super.initState();
    _sync();
  }

  @override
  void didUpdateWidget(LockOver old) {
    super.didUpdateWidget(old);
    _sync();
  }

  void _sync() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (widget.locked && _cover == null) {
        FocusManager.instance.primaryFocus?.unfocus();
        Overlay.of(context, rootOverlay: true).insert(_cover = OverlayEntry(opaque: true, builder: (_) => const Lock()));
      } else if (!widget.locked) {
        _clear();
      }
    });
  }

  void _clear() {
    _cover?.remove();
    _cover = null;
  }

  @override
  void dispose() {
    _clear();
    super.dispose();
  }

  @override
  // Nothing behind the lock is built before it has been opened the first time.
  Widget build(BuildContext context) => widget.locked && _cover == null ? const Lock() : widget.child;
}

class Mark extends StatelessWidget {
  const Mark({super.key, this.size = 56});
  final double size;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(size * .3),
      boxShadow: const [BoxShadow(color: Color(0x40082B68), offset: Offset(0, 10), blurRadius: 24)],
    ),
    child: CustomPaint(painter: const MarkPainter(Color(0xFF0C2C63))),
  );
}

/// A clock face with four pin lines: the same mark as the web system.
class MarkPainter extends CustomPainter {
  const MarkPainter(this.color);
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final unit = size.width / 48;
    final centre = size.center(Offset.zero);
    final line = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 3 * unit
      ..strokeCap = StrokeCap.round;
    canvas.drawCircle(centre, 7.5 * unit, line);
    for (final direction in const [Offset(1, 0), Offset(-1, 0), Offset(0, 1), Offset(0, -1)]) {
      canvas.drawLine(centre + direction * (7.5 * unit), centre + direction * (13 * unit), line);
    }
    final hand = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.2 * unit
      ..strokeCap = StrokeCap.round;
    canvas
      ..drawLine(centre, centre + Offset(0, -3.6 * unit), hand)
      ..drawLine(centre, centre + Offset(2.6 * unit, 1.2 * unit), hand);
  }

  @override
  bool shouldRepaint(MarkPainter old) => old.color != color;
}

class LanguagePills extends StatelessWidget {
  const LanguagePills({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(
      color: const Color(0x1FFFFFFF),
      borderRadius: BorderRadius.circular(99),
      border: Border.all(color: const Color(0x38FFFFFF)),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final (value, label, name) in const [(Lang.ms, 'BM', 'Bahasa Melayu'), (Lang.en, 'EN', 'English'), (Lang.zh, '中文', '中文')])
          Semantics(
            button: true,
            selected: lang == value,
            label: name,
            excludeSemantics: true,
            child: GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTap: () => AppScope.read(context).setLanguage(value),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                height: 36,
                constraints: const BoxConstraints(minWidth: 46),
                alignment: Alignment.center,
                decoration: BoxDecoration(color: lang == value ? Colors.white : Colors.transparent, borderRadius: BorderRadius.circular(99)),
                child: Text(
                  label,
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: lang == value ? C.ink : Colors.white),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

class Welcome extends StatelessWidget {
  const Welcome({super.key});

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: SystemUiOverlayStyle.light,
    child: Scaffold(
      body: HeroGround(
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(28, 24, 28, 28),
            child: Column(
              children: [
                const Spacer(flex: 3),
                const Mark(size: 88),
                const SizedBox(height: 26),
                const Text('Pin TAMs', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: -.5, color: Colors.white)),
                const SizedBox(height: 6),
                Text(
                  tr('Kehadiran, cuti dan gaji dalam satu aplikasi', 'Attendance, leave and payroll in one app'),
                  textAlign: TextAlign.center,
                  style: T.body.copyWith(color: const Color(0xFFD3E2F8)),
                ),
                const Spacer(flex: 4),
                const LanguagePills(),
                const SizedBox(height: 22),
                AppButton(tr('Mula', 'Get started'), quiet: true, onPressed: AppScope.read(context).finishWelcome),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class SignIn extends StatefulWidget {
  const SignIn({super.key});

  @override
  State<SignIn> createState() => _SignInState();
}

class _SignInState extends State<SignIn> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _hidden = true;
  bool _busy = false;
  String? _problem;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final reason = AppScope.read(context).endedBecause;
      if (reason != null) setState(() => _problem = reason.message);
    });
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !_form.currentState!.validate()) return;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() {
      _busy = true;
      _problem = null;
    });
    try {
      await AppScope.read(context).signIn(_email.text.trim(), _password.text);
      TextInput.finishAutofillContext();
    } on ApiError catch (error) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _problem = error.code == 'unauthorized' ? errorText('wrong_login') : error.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewPaddingOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: Stack(
          children: [
            Positioned(left: 0, right: 0, top: 0, height: inset.top + 270, child: const HeroGround()),
            SingleChildScrollView(
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: MediaQuery.sizeOf(context).height),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Padding(
                      padding: EdgeInsets.fromLTRB(24, inset.top + 20, 24, 26),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Align(alignment: Alignment.centerRight, child: LanguagePills()),
                          const SizedBox(height: 14),
                          const Mark(),
                          const SizedBox(height: 14),
                          const Text('Pin TAMs', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, letterSpacing: -.3, color: Colors.white)),
                          const SizedBox(height: 2),
                          Text(
                            tr('Kehadiran, cuti dan gaji dalam satu aplikasi', 'Attendance, leave and payroll in one app'),
                            style: T.small.copyWith(color: const Color(0xFFD3E2F8)),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: EdgeInsets.fromLTRB(24, 28, 24, inset.bottom + 24),
                      decoration: const BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
                      child: AutofillGroup(
                        child: Form(
                          key: _form,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Text(tr('Selamat kembali', 'Welcome back'), style: T.title.copyWith(color: C.ink)),
                              const SizedBox(height: 2),
                              Text(tr('Log masuk dengan akaun staf anda', 'Sign in with your staff account'), style: T.small),
                              const SizedBox(height: 22),
                              Field(
                                tr('Emel', 'Email'),
                                controller: _email,
                                keyboard: TextInputType.emailAddress,
                                prefix: Icons.mail_outline_rounded,
                                autofill: const [AutofillHints.username, AutofillHints.email],
                                action: TextInputAction.next,
                                validator: (value) => value.trim().contains('@') ? null : tr('Masukkan emel anda', 'Enter your email'),
                              ),
                              const SizedBox(height: 16),
                              Field(
                                tr('Kata laluan', 'Password'),
                                controller: _password,
                                obscure: _hidden,
                                prefix: Icons.lock_outline_rounded,
                                autofill: const [AutofillHints.password],
                                action: TextInputAction.done,
                                onSubmitted: (_) => _submit(),
                                validator: (value) => value.isEmpty ? tr('Masukkan kata laluan', 'Enter your password') : null,
                                suffix: IconButton(
                                  tooltip: _hidden ? tr('Papar kata laluan', 'Show password') : tr('Sembunyi kata laluan', 'Hide password'),
                                  onPressed: () => setState(() => _hidden = !_hidden),
                                  icon: Icon(_hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined, size: 20, color: C.muted),
                                ),
                              ),
                              if (_problem != null) ...[
                                const SizedBox(height: 16),
                                Semantics(
                                  liveRegion: true,
                                  child: Container(
                                    padding: const EdgeInsets.all(12),
                                    decoration: BoxDecoration(color: C.redTint, borderRadius: BorderRadius.circular(13)),
                                    child: Text(_problem!, style: T.small.copyWith(fontSize: 12.5, color: C.red, fontWeight: FontWeight.w500)),
                                  ),
                                ),
                              ],
                              const SizedBox(height: 22),
                              AppButton(tr('Log masuk', 'Sign in'), busy: _busy, onPressed: _submit),
                              const SizedBox(height: 6),
                              TextButton(
                                style: TextButton.styleFrom(minimumSize: const Size.fromHeight(46)),
                                onPressed: () => _forgot(context),
                                child: Text(tr('Lupa kata laluan?', 'Forgot your password?'), style: T.button.copyWith(fontSize: 13)),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _forgot(BuildContext context) => showModalBottomSheet<void>(
    context: context,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (context) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 28, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Tile(Icons.lock_reset_rounded, size: 52),
            const SizedBox(height: 14),
            Text(tr('Minta HR tetapkan semula', 'Ask HR to reset it'), style: T.section.copyWith(fontSize: 15)),
            const SizedBox(height: 4),
            Text(
              tr(
                'HR boleh memberi anda kata laluan baharu. Selepas log masuk, tukar kata laluan itu di Profil.',
                'HR can give you a new password. After signing in, change it in Profile.',
              ),
              textAlign: TextAlign.center,
              style: T.body,
            ),
            const SizedBox(height: 20),
            AppButton(tr('Faham', 'Got it'), onPressed: () => Navigator.pop(context)),
          ],
        ),
      ),
    ),
  );
}

class Lock extends StatefulWidget {
  const Lock({super.key});

  @override
  State<Lock> createState() => _LockState();
}

class _LockState extends State<Lock> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) AppScope.read(context).unlock();
    });
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Scaffold(
      body: HeroGround(
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(28, 24, 28, 24),
            child: Column(
              children: [
                const Spacer(flex: 2),
                const Mark(size: 64),
                const SizedBox(height: 20),
                Text(app.user?['fullName'] as String? ?? '', textAlign: TextAlign.center, style: T.title.copyWith(color: Colors.white)),
                const SizedBox(height: 4),
                Text(tr('Sahkan diri untuk buka aplikasi', 'Confirm it is you to open the app'), style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
                const Spacer(flex: 2),
                Semantics(
                  button: true,
                  label: tr('Buka dengan cap jari', 'Unlock with fingerprint'),
                  child: Material(
                    color: Colors.white,
                    shape: const CircleBorder(),
                    elevation: 8,
                    shadowColor: const Color(0x80082B68),
                    child: InkWell(
                      customBorder: const CircleBorder(),
                      onTap: app.unlock,
                      child: const SizedBox.square(dimension: 92, child: Icon(Icons.fingerprint_rounded, size: 48, color: C.blue)),
                    ),
                  ),
                ),
                const Spacer(flex: 3),
                TextButton(
                  style: TextButton.styleFrom(foregroundColor: Colors.white, minimumSize: const Size.fromHeight(48)),
                  onPressed: app.signOut,
                  child: Text(tr('Guna kata laluan', 'Use password'), style: T.button),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
