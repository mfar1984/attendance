import 'package:material_ui/material_ui.dart';

import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'home.dart';
import 'profile.dart';
import 'punch.dart';
import 'requests.dart';
import 'roster.dart';

/// The four tabs, with the round punch button between them.
class Shell extends StatefulWidget {
  const Shell({super.key});

  @override
  State<Shell> createState() => _ShellState();
}

class _ShellState extends State<Shell> {
  int _tab = 0;
  final _opened = {0};

  void _open(int tab) => setState(() {
    _tab = tab;
    _opened.add(tab);
  });

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.viewPaddingOf(context).bottom;
    // A tab is read from the server when it is first opened, not before.
    final pages = [const Home(), const Roster(tab: true), const Requests(tab: true), const Profile()];
    return PopScope(
      canPop: _tab == 0,
      onPopInvokedWithResult: (popped, _) {
        if (!popped) _open(0);
      },
      child: Scaffold(
        body: Stack(
          children: [
            IndexedStack(index: _tab, children: [for (final (i, page) in pages.indexed) _opened.contains(i) ? page : const SizedBox.shrink()]),
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Stack(
                clipBehavior: Clip.none,
                alignment: Alignment.topCenter,
                children: [
                  Container(
                    height: 74 + bottom,
                    padding: EdgeInsets.fromLTRB(8, 9, 8, bottom),
                    decoration: const BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
                      boxShadow: [BoxShadow(color: Color(0x1F143A6B), offset: Offset(0, -6), blurRadius: 24)],
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _item(0, Icons.home_outlined, tr('Utama', 'Home')),
                        _item(1, Icons.calendar_today_outlined, tr('Jadual', 'Roster')),
                        const SizedBox(width: 80),
                        _item(2, Icons.send_outlined, tr('Mohon', 'Apply')),
                        _item(3, Icons.person_outline_rounded, tr('Profil', 'Profile')),
                      ],
                    ),
                  ),
                  Positioned(
                    top: -24,
                    child: Semantics(
                      button: true,
                      label: tr('Rekod kehadiran', 'Record attendance'),
                      excludeSemantics: true,
                      child: GestureDetector(
                        onTap: () => go(context, const PunchPage()),
                        child: Container(
                          width: 68,
                          height: 68,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: C.button,
                            border: Border.all(color: Colors.white, width: 4),
                            boxShadow: C.buttonShadow,
                          ),
                          child: const Icon(Icons.fingerprint_rounded, size: 30, color: Colors.white),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _item(int index, IconData icon, String label) {
    final active = _tab == index;
    return Expanded(
      child: Semantics(
        button: true,
        selected: active,
        label: label,
        excludeSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => _open(index),
          child: Column(
            children: [
              AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                width: 38,
                height: 32,
                decoration: BoxDecoration(
                  gradient: active ? C.button : null,
                  borderRadius: BorderRadius.circular(11),
                  boxShadow: active ? C.buttonShadow : null,
                ),
                child: Icon(icon, size: 20, color: active ? Colors.white : C.body),
              ),
              const SizedBox(height: 4),
              Text(
                label,
                maxLines: 1,
                textScaler: TextScaler.noScaling,
                style: TextStyle(fontSize: 11, fontWeight: active ? FontWeight.w700 : FontWeight.w500, color: active ? C.blue : C.body),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
