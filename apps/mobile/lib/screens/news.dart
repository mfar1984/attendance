import 'dart:async';
import 'dart:io';
import 'dart:typed_data';

import 'package:material_ui/material_ui.dart';
import 'package:open_filex/open_filex.dart';
import 'package:path_provider/path_provider.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'attendance.dart';
import 'pay.dart';
import 'requests.dart';

String _kind(String kind) => switch (kind) {
  'policy' => tr('Polisi', 'Policy'),
  _ => tr('Pengumuman', 'Announcement'),
};

class AnnouncementCard extends StatelessWidget {
  const AnnouncementCard(this.item, {super.key});
  final Json item;

  @override
  Widget build(BuildContext context) {
    final waiting = item['requiresAck'] == true && item['acknowledgedAt'] == null;
    final when = parseTime(item['publishedAt']);
    return Panel(
      onTap: () => go(context, AnnouncementPage(item)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Tag(_kind(item['kind'] as String)),
              const SizedBox(width: 8),
              if (when != null) Expanded(child: Text(dateShort(when), style: T.small)) else const Spacer(),
              if (waiting) Flexible(child: Tag(tr('Perlu dibaca', 'Please read'), tone: Tone.grey)),
            ],
          ),
          const SizedBox(height: 10),
          Text(item['title'] as String, style: T.row.copyWith(fontSize: 14)),
          const SizedBox(height: 3),
          Text((item['body'] as String).replaceAll(RegExp(r'\s+'), ' '), maxLines: 2, overflow: TextOverflow.ellipsis, style: T.small.copyWith(fontSize: 12.5)),
        ],
      ),
    );
  }
}

class Announcements extends StatefulWidget {
  const Announcements({super.key});

  @override
  State<Announcements> createState() => _AnnouncementsState();
}

class _AnnouncementsState extends State<Announcements> with Reads<Announcements, List<Json>> {
  @override
  Future<List<Json>> fetch() async => ((await api.get('/api/saya/pengumuman') as Json)['items'] as List).cast<Json>();

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Pengumuman', 'Announcements'),
    onRefresh: reload,
    children: view((items) => [
      if (items.isEmpty) Notice(Icons.campaign_outlined, tr('Tiada pengumuman', 'No announcements'), tr('Berita daripada syarikat akan muncul di sini.', 'News from your company appears here.')),
      for (final item in items) AnnouncementCard(item),
    ]),
  );
}

class AnnouncementPage extends StatefulWidget {
  const AnnouncementPage(this.item, {super.key});
  final Json item;

  @override
  State<AnnouncementPage> createState() => _AnnouncementPageState();
}

class _AnnouncementPageState extends State<AnnouncementPage> with Sends {
  late bool _read = widget.item['acknowledgedAt'] != null;
  bool _opening = false;

  Future<void> _mark() => sending(() async {
    final app = AppScope.read(context);
    await app.api.post('/api/saya/pengumuman/${widget.item['id']}/baca');
    if (!mounted) return;
    setState(() => _read = true);
    app.changed();
  });

  Future<void> _attachment() async {
    if (_opening) return;
    setState(() => _opening = true);
    try {
      final bytes = await AppScope.read(context).api.send('GET', '/api/saya/pengumuman/${widget.item['id']}/lampiran', raw: true) as Uint8List;
      // In the cache folder, which the phone clears by itself. Only PDF is accepted by the server.
      final folder = await getTemporaryDirectory();
      final file = File('${folder.path}/lampiran-${widget.item['id']}.pdf');
      await file.writeAsBytes(bytes, flush: true);
      final opened = await OpenFilex.open(file.path, type: 'application/pdf');
      if (opened.type != ResultType.done && mounted) toast(context, tr('Tiada aplikasi untuk membuka PDF', 'No app on this phone opens PDF files'));
    } on ApiError catch (error) {
      if (mounted) toast(context, error.message);
    } catch (_) {
      if (mounted) toast(context, tr('Lampiran tidak dapat dibuka', 'The attachment could not be opened'));
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.item;
    final when = parseTime(item['publishedAt']);
    final needs = item['requiresAck'] == true;
    final size = (item['attachmentBytes'] as num?) ?? 0;
    return HeroPage(
      title: _kind(item['kind'] as String),
      subtitle: when == null ? null : dateLong(when),
      bottom: needs && !_read ? AppButton(tr('Saya sudah baca', 'I have read this'), icon: Icons.check_rounded, busy: busy, onPressed: _mark) : null,
      children: [
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(item['title'] as String, style: T.title.copyWith(fontSize: 16, color: C.ink)),
              if (item['publishedByLabel'] != null) ...[const SizedBox(height: 4), Text(item['publishedByLabel'] as String, style: T.small)],
              const SizedBox(height: 14),
              SelectableText(item['body'] as String, style: T.body.copyWith(fontSize: 13.5, height: 1.6)),
            ],
          ),
        ),
        if (item['attachmentName'] != null)
          Panel(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 5),
            child: MenuRow(
              Icons.picture_as_pdf_outlined,
              item['attachmentName'] as String,
              size >= 1048576 ? '${(size / 1048576).toStringAsFixed(1)} MB' : '${(size / 1024).ceil()} KB',
              onTap: _attachment,
              trailing: _opening ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : null,
            ),
          ),
        if (needs && _read)
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.check_circle_outline_rounded, size: 17, color: C.blue),
              const SizedBox(width: 6),
              Text(tr('Anda sudah mengesahkan bacaan', 'You confirmed that you read this'), style: T.small),
            ],
          ),
      ],
    );
  }
}

class _Event {
  _Event(this.id, this.icon, this.title, this.detail, this.when, this.open, {this.danger = false});
  final String id;
  final IconData icon;
  final String title;
  final String detail;
  final DateTime when;
  final Widget open;
  final bool danger;
}

/// What happened lately: decisions, news and pay.
///
/// Built from what the server already tells the person. The phone keeps only the time it was last
/// opened, to mark what is new since.
class Inbox extends StatefulWidget {
  const Inbox({super.key});

  @override
  State<Inbox> createState() => _InboxState();
}

class _InboxState extends State<Inbox> with Reads<Inbox, ({List<_Event> events, DateTime? seen})> {
  DateTime? _seen;
  bool _seenRead = false;

  @override
  Future<({List<_Event> events, DateTime? seen})> fetch() async {
    final app = AppScope.read(context);
    final key = 'inboxSeen:${app.user?['staffId']}';
    final replies = await Future.wait<Object?>([
      readAsks(api),
      api.get('/api/saya/justifikasi'),
      api.get('/api/saya/pengumuman'),
      api.get('/api/saya/slip-gaji'),
    ]);
    final asks = replies[0] as List<Ask>;
    final reasons = ((replies[1] as Json)['rows'] as List).cast<Json>();
    final news = ((replies[2] as Json)['items'] as List).cast<Json>();
    final slips = ((replies[3] as Json)['rows'] as List).cast<Json>();
    const decided = {'approved', 'rejected', 'reverted', 'paid'};
    final events = [
      for (final ask in asks)
        if (decided.contains(ask.status)) _Event('${ask.kind}${ask.row['id']}', ask.icon, _decision(ask.status), '${ask.title}, ${ask.detail}', ask.made.toLocal(), AskPage(ask), danger: ask.status == 'rejected'),
      for (final row in reasons)
        if (decided.contains(row['status']) && row['decidedAt'] != null)
          _Event('sebab${row['id']}', Icons.edit_note_rounded, _decision(row['status'] as String), tr('Sebab kehadiran {d}', 'Attendance reason for {d}', {'d': dateShort(parseDay(row['workDate'] as String))}), parseTime(row['decidedAt'])!, const Attendance(), danger: row['status'] == 'rejected'),
      for (final item in news)
        if (item['publishedAt'] != null) _Event('berita${item['id']}', Icons.campaign_outlined, item['title'] as String, _kind(item['kind'] as String), parseTime(item['publishedAt'])!, AnnouncementPage(item)),
      for (final slip in slips.take(6)) _Event('slip${slip['id']}', Icons.account_balance_wallet_outlined, tr('Slip gaji sudah ada', 'Your payslip is ready'), monthYear(parseDay(slip['paymentDate'] as String)), parseDay(slip['paymentDate'] as String), Payslip(slip['id'] as int)),
    ]..sort((a, b) => b.when.compareTo(a.when));
    if (!_seenRead) {
      _seen = DateTime.tryParse(await app.store.read(key) ?? '');
      _seenRead = true;
      unawaited(app.store.write(key, DateTime.now().toIso8601String()));
    }
    return (events: events.take(40).toList(), seen: _seen);
  }

  String _decision(String status) => switch (status) {
    'approved' => tr('Diluluskan', 'Approved'),
    'rejected' => tr('Ditolak', 'Rejected'),
    'paid' => tr('Dibayar', 'Paid'),
    _ => tr('Dipulangkan untuk dibaiki', 'Sent back to be corrected'),
  };

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Notifikasi', 'Notifications'),
    onRefresh: reload,
    children: view((data) => [
      if (data.events.isEmpty)
        Notice(Icons.notifications_none_rounded, tr('Tiada notifikasi', 'No notifications'), tr('Keputusan permohonan dan berita akan muncul di sini.', 'Decisions and news appear here.'))
      else
        Panel(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
          child: Column(
            children: [
              for (final (i, event) in data.events.indexed) ...[
                if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair),
                InkWell(
                  onTap: () => go(context, event.open),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 11),
                    child: Row(
                      children: [
                        Tile(event.icon, size: 38, danger: event.danger),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [Text(event.title, style: T.row), Text(event.detail, maxLines: 2, overflow: TextOverflow.ellipsis, style: T.small)],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Text(dateShort(event.when), style: T.small.copyWith(fontSize: 11.5)),
                        if (data.seen == null || event.when.isAfter(data.seen!)) ...[
                          const SizedBox(width: 7),
                          Semantics(label: tr('Baharu', 'New'), child: const CircleAvatar(radius: 4, backgroundColor: C.blue)),
                        ],
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
    ]),
  );
}
