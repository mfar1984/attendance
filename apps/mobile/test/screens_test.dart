import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:pintams/core/api.dart';
import 'package:pintams/core/app.dart';
import 'package:pintams/core/i18n.dart';
import 'package:pintams/core/store.dart';
import 'package:pintams/main.dart';
import 'package:pintams/screens/attendance.dart';
import 'package:pintams/screens/gate.dart';
import 'package:pintams/screens/news.dart';
import 'package:pintams/screens/pay.dart';
import 'package:pintams/screens/profile.dart';
import 'package:pintams/screens/punch.dart';
import 'package:pintams/screens/requests.dart';
import 'package:pintams/screens/roster.dart';
import 'package:pintams/ui/theme.dart';
import 'package:pintams/ui/widgets.dart';

/// Every screen, with replies recorded from the server (names changed), on a small phone with large
/// text. Flutter reports text that does not fit as an error, and an error fails the test.
void main() {
  final replies = jsonDecode(File('test/data/replies.json').readAsStringSync()) as Json;
  Json at(String path) => replies[path] as Json;
  final asks = at('/api/saya/permohonan');
  final days = (at('/api/saya/kehadiran')['rows'] as List).cast<Json>();

  setUpAll(() async {
    final loader = FontLoader('Plus Jakarta Sans')..addFont(Future.value(ByteData.sublistView(File('assets/fonts/PlusJakartaSans.ttf').readAsBytesSync())));
    await loader.load();
  });

  Future<AppState> signedIn({bool offline = false}) async {
    final store = MemoryStore();
    await store.writeJson('tokens', {'accessToken': 'a', 'refreshToken': 'b', 'accessExpiresAt': DateTime.now().add(const Duration(hours: 1)).toIso8601String()});
    await store.writeJson('user', {'staffId': 7, 'fullName': 'Nurul Ain binti Contoh Panjang Sekali', 'employeeNo': 'C0001'});
    await store.write('lang', lang.name);
    final api = Api(
      store,
      base: 'https://ujian.example',
      client: MockClient((request) async {
        if (offline) throw http.ClientException('x');
        final body = replies[request.url.path];
        return http.Response.bytes(utf8.encode(jsonEncode(body ?? {'error': 'Tiada'})), body == null ? 404 : 200, headers: {'content-type': 'application/json'});
      }),
    );
    final app = AppState(store, api: api);
    await app.start();
    return app;
  }

  Future<void> show(WidgetTester tester, AppState app, Widget page) async {
    await tester.pumpWidget(
      AppScope(
        app: app,
        child: MaterialApp(
          theme: appTheme(),
          locale: Locale(lang.name),
          supportedLocales: const [Locale('ms'), Locale('en'), Locale('zh')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          builder: (context, child) => MediaQuery.withClampedTextScaling(maxScaleFactor: 1.4, child: child!),
          home: page,
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 50));
    await tester.pump(const Duration(milliseconds: 500));
  }

  /// Down to the end, so what is below the first screen is laid out too.
  Future<void> scroll(WidgetTester tester) async {
    final list = find.byType(Scrollable);
    if (list.evaluate().isEmpty) return;
    for (var i = 0; i < 6; i++) {
      await tester.drag(list.first, const Offset(0, -400), warnIfMissed: false);
      await tester.pump(const Duration(milliseconds: 100));
    }
    await tester.pump(const Duration(seconds: 1));
  }

  Map<String, Widget> pages() => {
    'attendance': const Attendance(),
    'day': DayPage(days.firstWhere((row) => row['status'] == 'late')),
    'roster': const Roster(),
    'requests': const Requests(),
    'leave': const LeavePage(),
    'leave form': const LeaveForm(),
    'overtime': const OvertimePage(),
    'overtime form': const OvertimeForm(),
    'claims': const ClaimsPage(),
    'claim form': const ClaimForm(),
    for (final (kind, key) in const [('leave', 'leave'), ('overtime', 'overtime'), ('claim', 'claims')]) '$kind detail': AskPage(Ask(kind, (asks[key] as List).first as Json)),
    'payslips': const Payslips(),
    'payslip': Payslip((at('/api/saya/slip-gaji')['rows'] as List).first['id'] as int),
    'announcements': const Announcements(),
    'announcement': AnnouncementPage((at('/api/saya/pengumuman')['items'] as List).first as Json),
    'inbox': const Inbox(),
    'profile': const Profile(),
    'details': const MyDetails(),
    'edit details': EditDetails(at('/api/profile')['editable'] as Json),
    'language': const LanguagePage(),
    'password': const PasswordPage(12),
    'phone': const PhonePage(),
    'waiting': const WaitingPunches(),
    'punch': const PunchPage(),
    'sign in': const SignIn(),
    'welcome': const Welcome(),
    'lock': const Lock(),
  };

  for (final language in Lang.values) {
    for (final size in const [Size(320, 568), Size(390, 844)]) {
      testWidgets('${language.name} ${size.width.toInt()}: every screen fits', (tester) async {
        tester.view
          ..physicalSize = size
          ..devicePixelRatio = 1;
        tester.platformDispatcher.textScaleFactorTestValue = size.width < 350 ? 1.4 : 1;
        addTearDown(tester.view.reset);
        addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
        lang = language;
        final app = (await tester.runAsync(signedIn))!;
        for (final MapEntry(key: name, value: page) in pages().entries) {
          await show(tester, app, page);
          expect(tester.takeException(), isNull, reason: name);
          expect(find.byType(Loading), findsNothing, reason: '$name has loaded');
          expect(find.text(tr('Cuba lagi', 'Try again')), findsNothing, reason: '$name has loaded');
          await scroll(tester);
          expect(tester.takeException(), isNull, reason: '$name, scrolled');
          await tester.pumpWidget(const SizedBox());
        }
        app.dispose();
      });
    }
  }

  testWidgets('the whole app: tabs, and every screen says so when there is no connection', (tester) async {
    lang = Lang.ms;
    tester.view
      ..physicalSize = const Size(390, 844)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final app = (await tester.runAsync(signedIn))!;
    await tester.pumpWidget(PinTams(app));
    await tester.pump(const Duration(milliseconds: 500));
    for (final tab in ['Jadual', 'Mohon', 'Profil', 'Utama']) {
      await tester.tap(find.text(tab).last);
      await tester.pump(const Duration(milliseconds: 500));
      expect(tester.takeException(), isNull, reason: tab);
    }
    expect(find.text('Nurul Ain binti Contoh Panjang Sekali'), findsWidgets);
    await tester.pumpWidget(const SizedBox());
    app.dispose();

    final off = (await tester.runAsync(() => signedIn(offline: true)))!;
    await show(tester, off, const LeavePage());
    expect(find.text('Cuba lagi'), findsOneWidget);
    expect(find.textContaining('Tiada sambungan'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    off.dispose();
  });
}
