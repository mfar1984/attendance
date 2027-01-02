import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/today.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'attendance.dart';
import 'news.dart';
import 'pay.dart';
import 'punch.dart';
import 'requests.dart';

/// Today's shift in a few words: its name and hours, or that there is none.
String shiftText(Json? day) {
  if (day == null) return '';
  final blocks = (day['blocks'] as List).cast<Json>();
  switch (day['entryType']) {
    case 'rest':
      return tr('Hari rehat', 'Rest day');
    case 'leave':
      return tr('Bercuti', 'On leave');
  }
  if (blocks.isEmpty) return day['holidayName'] as String? ?? '';
  return '${clockOf(blocks.first['start'] as String)} – ${clockOf(blocks.last['end'] as String)}';
}

class Home extends StatefulWidget {
  const Home({super.key});

  @override
  State<Home> createState() => _HomeState();
}

class _HomeState extends State<Home> with Reads<Home, ({Json today, Json? yesterday, Json? shift, Json news})> {
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 5), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  @override
  Future<({Json today, Json? yesterday, Json? shift, Json news})> fetch() async {
    final [now, roster, news] = await Future.wait<Object?>([
      readToday(api),
      api.get('/api/saya/jadual', {'hingga': dayKey(DateTime.now())}).catchError((Object _) => <String, dynamic>{'rows': <dynamic>[]}),
      api.get('/api/saya/pengumuman'),
    ]);
    final rows = (roster as Json)['rows'] as List;
    final (:today, :yesterday) = now as ({Json today, Json? yesterday});
    return (today: today, yesterday: yesterday, shift: rows.isEmpty ? null : rows.first as Json, news: news as Json);
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final now = DateTime.now();
    final pending = (data?.news['pending'] as int?) ?? 0;
    final greeting = now.hour < 12
        ? tr('Selamat pagi', 'Good morning')
        : now.hour < 19
        ? tr('Selamat petang', 'Good afternoon')
        : tr('Selamat malam', 'Good evening');
    final name = app.user?['fullName'] as String? ?? '';
    return HeroPage(
      title: '',
      underNav: true,
      onRefresh: reload,
      top: Row(
        children: [
          Avatar(name, size: 44, onBlue: true),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(greeting, style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
                Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: T.title.copyWith(fontSize: 15, color: Colors.white)),
              ],
            ),
          ),
          const SizedBox(width: 10),
          RoundIcon(Icons.notifications_none_rounded, tr('Notifikasi', 'Notifications'), () => go(context, const Inbox()), badge: pending),
        ],
      ),
      children: [
        ListenableBuilder(
          listenable: app.punches,
          builder: (context, _) {
            final waiting = app.punches.waiting.length + app.punches.rejected.length;
            final card = _today(context, app, now);
            if (waiting == 0) return card;
            final strip = Panel(
              onTap: () => go(context, const WaitingPunches()),
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              child: Row(
                children: [
                  const Tile(Icons.cloud_upload_outlined, size: 38),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(tr('{n} rekod belum dihantar', '{n} records waiting to be sent', {'n': waiting}), style: T.row),
                        Text(tr('Selamat dalam telefon ini', 'Safe on this phone'), style: T.small),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right_rounded, size: 20, color: C.faint),
                ],
              ),
            );
            return Column(children: [card, const SizedBox(height: 12), strip]);
          },
        ),
        Panel(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _short(Icons.event_available_outlined, tr('Cuti', 'Leave'), const LeavePage()),
              _short(Icons.more_time_rounded, tr('OT', 'OT'), const OvertimePage()),
              _short(Icons.receipt_long_outlined, tr('Tuntutan', 'Claims'), const ClaimsPage()),
              _short(Icons.account_balance_wallet_outlined, tr('Gaji', 'Pay'), const Payslips()),
              _short(Icons.history_rounded, tr('Sejarah', 'History'), const Attendance()),
            ],
          ),
        ),
        if (data != null)
          for (final item in ((data!.news['items'] as List).cast<Json>()).take(2)) AnnouncementCard(item),
      ],
    );
  }

  Widget _short(IconData icon, String label, Widget page) => Expanded(
    child: InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => go(context, page),
      child: Column(
        children: [
          Tile(icon, size: 46),
          const SizedBox(height: 6),
          Text(label, maxLines: 1, style: T.label.copyWith(fontSize: 11.5)),
        ],
      ),
    ),
  );

  Widget _today(BuildContext context, AppState app, DateTime now) {
    final today = data?.today;
    final shift = today == null ? null : Shift.of(today: today, yesterday: data?.yesterday, waiting: app.punches.waiting, now: now);
    final goingOut = (shift?.next ?? app.punches.guess) == 'out';
    final worked = shift?.workedMinutes ?? 0;
    final reasons = ((today?['reasons'] as List?) ?? const []).cast<String>();
    final place = today?['location'] as Json?;
    return Panel(
      padding: EdgeInsets.zero,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 15, 16, 0),
            child: Row(
              children: [
                Expanded(child: Text(dateLong(now), style: T.small)),
                Text(shiftText(data?.shift), style: T.label.copyWith(color: C.ink)),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text('${now.hour}:${now.minute.toString().padLeft(2, '0')}', style: T.clock.copyWith(color: C.ink)),
          const SizedBox(height: 14),
          PunchButton(
            label: goingOut ? tr('Keluar', 'Clock out') : tr('Masuk', 'Clock in'),
            onTap: reasons.isEmpty ? () => go(context, const PunchPage()) : null,
          ),
          const SizedBox(height: 14),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 24),
            child: reasons.isNotEmpty
                ? Text(errorText(reasons.first) ?? '', textAlign: TextAlign.center, style: T.small.copyWith(color: C.red))
                : error != null && data == null
                ? Text(error!.message, textAlign: TextAlign.center, style: T.small)
                : Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.location_on_outlined, size: 15, color: C.muted),
                      const SizedBox(width: 4),
                      Flexible(child: Text(place?['name'] as String? ?? tr('Tekan untuk rekod', 'Tap to record'), style: T.small)),
                    ],
                  ),
          ),
          const SizedBox(height: 14),
          const Divider(height: 1, thickness: 1, color: C.hair),
          InkWell(
            onTap: () => go(context, const Attendance()),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 12, 10, 13),
              child: Row(
                children: [
                  _figure(clock(shift?.cameAt), tr('Masuk', 'In')),
                  _figure(clock(shift?.leftAt), tr('Keluar', 'Out')),
                  _figure(worked > 0 ? hours(worked) : '–', tr('Jam kerja', 'Hours')),
                  const Icon(Icons.chevron_right_rounded, size: 20, color: C.faint),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _figure(String value, String label) => Expanded(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(value, style: T.row.copyWith(fontSize: 15, fontWeight: FontWeight.w700)),
        Text(label, style: T.small.copyWith(fontSize: 11.5)),
      ],
    ),
  );
}

/// Initials on blue, or blue on white when it sits on the header.
class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.size = 62, this.onBlue = false});
  final String name;
  final double size;
  final bool onBlue;

  @override
  Widget build(BuildContext context) {
    final words = name.split(' ').where((word) => word.isNotEmpty && word[0].toUpperCase() != word[0].toLowerCase()).toList();
    final initials = words.take(2).map((word) => word[0].toUpperCase()).join();
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        alignment: Alignment.center,
        decoration: BoxDecoration(
          gradient: onBlue ? null : C.button,
          color: onBlue ? Colors.white : null,
          borderRadius: BorderRadius.circular(onBlue ? size / 2 : size * .32),
          boxShadow: onBlue ? null : C.buttonShadow,
          border: onBlue ? null : Border.all(color: C.tint, width: 4, strokeAlign: BorderSide.strokeAlignOutside),
        ),
        child: Text(
          initials,
          textScaler: TextScaler.noScaling,
          style: TextStyle(fontSize: size * .32, fontWeight: FontWeight.w700, color: onBlue ? C.ink : Colors.white),
        ),
      ),
    );
  }
}
