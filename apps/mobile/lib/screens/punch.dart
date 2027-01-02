import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/photos.dart';
import '../core/punches.dart';
import '../core/today.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'attendance.dart';
import 'requests.dart';

class PunchButton extends StatelessWidget {
  const PunchButton({super.key, required this.label, this.onTap, this.busy = false, this.size = 128});
  final String label;
  final VoidCallback? onTap;
  final bool busy;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    enabled: onTap != null,
    label: label,
    excludeSemantics: true,
    child: Opacity(
      opacity: onTap == null && !busy ? .45 : 1,
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: const BoxDecoration(shape: BoxShape.circle, color: C.tint),
        child: DecoratedBox(
          decoration: const BoxDecoration(shape: BoxShape.circle, gradient: C.button, boxShadow: C.buttonShadow),
          child: Material(
            type: MaterialType.transparency,
            child: InkWell(
              customBorder: const CircleBorder(),
              onTap: onTap,
              child: SizedBox.square(
                dimension: size,
                child: busy
                    ? const Padding(
                        padding: EdgeInsets.all(44),
                        child: CircularProgressIndicator(color: Colors.white, strokeWidth: 3),
                      )
                    : Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Icon(Icons.fingerprint_rounded, size: 42, color: Colors.white),
                          const SizedBox(height: 6),
                          Text(label, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: Colors.white)),
                        ],
                      ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

/// What the server noticed about a punch, in the person's language.
String flagText(String flag) => switch (flag) {
  'outside_geofence' => tr('Anda di luar kawasan kerja. Penyelia akan menyemak rekod ini.', 'You were outside the work area. Your supervisor will review this record.'),
  'gps_low_accuracy' => tr('Lokasi kurang tepat. Penyelia akan menyemak rekod ini.', 'The location was not accurate. Your supervisor will review this record.'),
  'geofence_unset' => tr('Lokasi kerja anda belum ditetapkan oleh HR.', 'HR has not set your work location yet.'),
  'app_time_suspect' => tr('Masa diambil daripada telefon. Penyelia akan menyemak rekod ini.', 'The time came from the phone. Your supervisor will review this record.'),
  'fake_gps' => tr('Lokasi kelihatan tidak benar. Penyelia akan menyemak rekod ini.', 'The location looks wrong. Your supervisor will review this record.'),
  _ => tr('Penyelia akan menyemak rekod ini.', 'Your supervisor will review this record.'),
};

class PunchPage extends StatefulWidget {
  const PunchPage({super.key});

  @override
  State<PunchPage> createState() => _PunchPageState();
}

class _PunchPageState extends State<PunchPage> with Reads<PunchPage, ({Json today, Json? yesterday})> {
  Place? _place;
  bool _finding = true;
  bool _busy = false;
  String? _direction;

  @override
  Future<({Json today, Json? yesterday})> fetch() => readToday(api);

  @override
  void initState() {
    super.initState();
    _find();
  }

  Future<void> _find() async {
    setState(() => _finding = true);
    final found = await findPlace();
    if (!mounted) return;
    setState(() {
      _place = found;
      _finding = false;
    });
  }

  /// A hint for the person. The server measures it again and decides.
  double? get _distance {
    final position = _place?.position;
    final site = data?.today['location'] as Json?;
    final latitude = site?['latitude'] as num?;
    final longitude = site?['longitude'] as num?;
    if (position == null || latitude == null || longitude == null) return null;
    return Geolocator.distanceBetween(position.latitude, position.longitude, latitude.toDouble(), longitude.toDouble());
  }

  String get _next {
    final chosen = _direction;
    if (chosen != null) return chosen;
    final punches = AppScope.read(context).punches;
    final read = data;
    if (read == null) return punches.guess;
    return Shift.of(
      today: read.today,
      yesterday: read.yesterday,
      waiting: punches.waiting,
      now: DateTime.now(),
    ).next;
  }

  Future<void> _punch() async {
    if (_busy) return;
    setState(() => _busy = true);
    final app = AppScope.read(context);
    final direction = _next;
    final outcome = await app.punches.punch(position: _place?.position, direction: direction);
    HapticFeedback.mediumImpact();
    if (!mounted) return;
    app.changed();
    if (outcome.reply == null) app.sendWaiting();
    Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => PunchDone(outcome, direction)));
  }

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewPaddingOf(context);
    final site = data?.today['location'] as Json?;
    final reasons = ((data?.today['reasons'] as List?) ?? const []).cast<String>();
    final distance = _distance;
    final radius = (site?['radiusM'] as num?)?.toDouble() ?? 200;
    final accuracy = _place?.position?.accuracy;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Colors.white,
        body: Column(
          children: [
            Expanded(
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  const Positioned.fill(bottom: -30, child: HeroGround()),
                  Positioned.fill(
                    top: inset.top + 56,
                    child: CustomPaint(painter: RadarPainter(_bearing(site), distance, radius, searching: _finding)),
                  ),
                  // Drawn over the circle's centre, which the painter puts ten points above the middle.
                  Positioned.fill(
                    top: inset.top + 36,
                    child: const Center(child: Icon(Icons.apartment_rounded, size: 17, color: C.blue)),
                  ),
                  Padding(
                    padding: EdgeInsets.fromLTRB(20, inset.top + 14, 20, 0),
                    child: Row(
                      children: [
                        RoundIcon(Icons.arrow_back_rounded, tr('Kembali', 'Back'), () => Navigator.pop(context)),
                        const Spacer(),
                        if (accuracy != null)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99)),
                            child: Text(tr('GPS tepat {n} m', 'GPS accurate to {n} m', {'n': accuracy.round()}), style: T.label.copyWith(color: C.blue)),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Container(
              width: double.infinity,
              padding: EdgeInsets.fromLTRB(20, 24, 20, inset.bottom + 20),
              decoration: const BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
              child: Column(
                children: [
                  Semantics(liveRegion: true, child: Text(_headline(distance, radius), textAlign: TextAlign.center, style: T.title.copyWith(fontSize: 16, color: C.ink))),
                  const SizedBox(height: 4),
                  Text(_detail(site, distance, radius), textAlign: TextAlign.center, style: T.small),
                  const SizedBox(height: 16),
                  if (reasons.isEmpty) ...[
                    Segments(
                      [('in', tr('Masuk', 'Clock in'), Icons.login_rounded), ('out', tr('Keluar', 'Clock out'), Icons.logout_rounded)],
                      _next,
                      (value) => setState(() => _direction = value),
                    ),
                    const SizedBox(height: 18),
                    PunchButton(
                      label: _next == 'in' ? tr('Masuk', 'Clock in') : tr('Keluar', 'Clock out'),
                      busy: _busy,
                      onTap: _finding || _busy ? null : _punch,
                    ),
                    const SizedBox(height: 10),
                    SizedBox(
                      height: 46,
                      child: _finding
                          ? null
                          : TextButton.icon(
                              onPressed: _busy
                                  ? null
                                  : _place?.problem == PlaceProblem.deniedForever
                                  ? Geolocator.openAppSettings
                                  : _place?.problem == PlaceProblem.off
                                  ? Geolocator.openLocationSettings
                                  : _find,
                              icon: const Icon(Icons.my_location_rounded, size: 16),
                              label: Text(
                                _place?.problem == PlaceProblem.deniedForever || _place?.problem == PlaceProblem.off
                                    ? tr('Buka tetapan telefon', 'Open phone settings')
                                    : tr('Cari lokasi semula', 'Find my location again'),
                                style: T.button.copyWith(fontSize: 12.5),
                              ),
                            ),
                    ),
                  ] else
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 24),
                      child: Text(errorText(reasons.first) ?? '', textAlign: TextAlign.center, style: T.body.copyWith(color: C.red)),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  double? _bearing(Json? site) {
    final position = _place?.position;
    final latitude = site?['latitude'] as num?;
    final longitude = site?['longitude'] as num?;
    if (position == null || latitude == null || longitude == null) return null;
    return Geolocator.bearingBetween(latitude.toDouble(), longitude.toDouble(), position.latitude, position.longitude);
  }

  String _headline(double? distance, double radius) {
    if (_finding) return tr('Mencari lokasi anda', 'Finding your location');
    if (_place?.problem != null) return tr('Lokasi tidak dapat dibaca', 'Your location could not be read');
    if (distance == null) return tr('Sedia untuk rekod', 'Ready to record');
    return distance <= radius ? tr('Dalam kawasan kerja', 'Inside the work area') : tr('Luar kawasan kerja', 'Outside the work area');
  }

  String _detail(Json? site, double? distance, double radius) {
    if (_finding) return tr('Dibaca sekali sahaja, semasa merekod', 'Read once only, while recording');
    switch (_place?.problem) {
      case PlaceProblem.off:
        return tr('Lokasi telefon dimatikan. Rekod tetap boleh dihantar untuk disemak.', 'Location is off on this phone. You can still record, and it will be reviewed.');
      case PlaceProblem.denied || PlaceProblem.deniedForever:
        return tr('Aplikasi belum dibenarkan membaca lokasi. Rekod tetap boleh dihantar untuk disemak.', 'The app may not read your location. You can still record, and it will be reviewed.');
      case PlaceProblem.noFix:
        return tr('Isyarat GPS lemah. Rekod tetap boleh dihantar untuk disemak.', 'The GPS signal is weak. You can still record, and it will be reviewed.');
      case null:
        break;
    }
    if (distance == null) return site?['name'] as String? ?? '';
    final far = distance < 1000 ? '${distance.round()} m' : '${(distance / 1000).toStringAsFixed(1)} km';
    return tr('{far} dari {place}', '{far} from {place}', {'far': far, 'place': site!['name']});
  }
}

/// The work area as a circle, and where the phone is against it. Not a map: nothing about the
/// person's place is sent to a map company.
class RadarPainter extends CustomPainter {
  RadarPainter(this.bearing, this.distance, this.radius, {required this.searching});
  final double? bearing;
  final double? distance;
  final double radius;
  final bool searching;

  @override
  void paint(Canvas canvas, Size size) {
    final centre = Offset(size.width / 2, size.height / 2 - 10);
    final reach = math.min(size.width / 2 - 34, size.height / 2 - 34);
    if (reach < 40) return;
    // The circle is the allowed radius; further away, it shrinks so the phone still fits.
    final far = distance ?? 0;
    final scale = far <= radius * 1.35 ? reach * .72 / radius : reach / far;
    final area = math.max(radius * scale, 18.0);
    Paint fill(int color) => Paint()..color = Color(color);
    Paint stroke(int color, double width) => Paint()
      ..color = Color(color)
      ..style = PaintingStyle.stroke
      ..strokeWidth = width;
    canvas
      ..drawCircle(centre, area, fill(0x2EFFFFFF))
      ..drawCircle(centre, area, stroke(0xCCFFFFFF, 1.6))
      ..drawCircle(centre, area * .62, stroke(0x40FFFFFF, 1))
      ..drawCircle(centre, 15, fill(0xFFFFFFFF));
    if (bearing == null || distance == null || searching) return;
    final angle = (bearing! - 90) * math.pi / 180;
    final away = math.max(far * scale, 26.0);
    final phone = centre + Offset(math.cos(angle), math.sin(angle)) * away;
    canvas
      ..drawLine(centre + Offset(math.cos(angle), math.sin(angle)) * 15, phone, stroke(0x99FFFFFF, 1.6))
      ..drawCircle(phone, 17, fill(0x40FFFFFF))
      ..drawCircle(phone, 9, fill(0xFFFFFFFF))
      ..drawCircle(phone, 6, Paint()..color = far <= radius ? C.blue : C.red);
  }

  @override
  bool shouldRepaint(RadarPainter old) =>
      old.bearing != bearing || old.distance != distance || old.radius != radius || old.searching != searching;
}

class PunchDone extends StatefulWidget {
  const PunchDone(this.outcome, this.direction, {super.key});
  final PunchOutcome outcome;
  final String direction;

  @override
  State<PunchDone> createState() => _PunchDoneState();
}

class _PunchDoneState extends State<PunchDone> with Sends {
  bool _pictured = false;

  Future<void> _selfie() => sending(() async {
    final photo = await takePhoto(front: true, longest: 640);
    if (photo == null || !mounted) return;
    await AppScope.read(context).api.send(
      'POST',
      '/api/saya/punch/${widget.outcome.item['clientPunchId']}/foto',
      bytes: photo,
      contentType: 'image/jpeg',
    );
    if (!mounted) return;
    setState(() => _pictured = true);
    toast(context, tr('Gambar disimpan', 'Photo saved'));
  });

  @override
  Widget build(BuildContext context) {
    final app = AppScope.read(context);
    final reply = widget.outcome.reply;
    final goingIn = widget.direction == 'in';
    final home = AppButton(tr('Kembali ke Utama', 'Back to Home'), onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst));
    if (reply == null) {
      final error = widget.outcome.error!;
      return DonePage(
        title: tr('Disimpan dalam telefon', 'Saved on this phone'),
        body: error.temporary
            ? tr('Akan dihantar sendiri apabila talian kembali.', 'It will be sent by itself when you are back online.')
            : error.message,
        rows: [
          (tr('Masa', 'Time'), clock(DateTime.parse(widget.outcome.item['deviceTime'] as String).toLocal())),
          (tr('Jenis', 'Type'), goingIn ? tr('Masuk', 'Clock in') : tr('Keluar', 'Clock out')),
        ],
        actions: [home, AppButton(tr('Lihat yang belum dihantar', 'See what is waiting'), quiet: true, onPressed: () => go(context, const WaitingPunches()))],
      );
    }
    final flags = (reply['flags'] as List).cast<String>();
    final place = (reply['location'] as Json?)?['name'] as String?;
    final selfie = (reply['selfie'] as Json?)?['enabled'] == true;
    return DonePage(
      title: goingIn ? tr('Masuk direkod', 'Clocked in') : tr('Keluar direkod', 'Clocked out'),
      body: goingIn
          ? tr('Semoga hari anda baik, {name}.', 'Have a good day, {name}.', {'name': app.firstName})
          : tr('Selamat pulang, {name}.', 'Safe trip home, {name}.', {'name': app.firstName}),
      rows: [
        (tr('Masa', 'Time'), clock(parseTime(reply['punchAt']))),
        if (place != null) (tr('Lokasi', 'Location'), place),
        if (reply['distanceM'] != null) (tr('Jarak', 'Distance'), '${reply['distanceM']} m'),
      ],
      notes: [
        if (reply['counted'] == false) tr('Rekod ini tidak dikira kerana terlalu dekat dengan rekod sebelumnya.', 'This one does not count: it came too soon after the last record.'),
        for (final flag in flags) flagText(flag),
      ],
      actions: [
        home,
        if (selfie && !_pictured) AppButton(tr('Tambah swafoto', 'Add a selfie'), icon: Icons.photo_camera_outlined, quiet: true, busy: busy, onPressed: _selfie),
        if (goingIn)
          AppButton(tr('Lihat sejarah', 'View history'), quiet: true, onPressed: () => go(context, const Attendance()))
        else
          AppButton(tr('Mohon lebih masa', 'Apply for overtime'), quiet: true, onPressed: () => go(context, const OvertimePage())),
      ],
    );
  }
}

/// Punches the server does not have yet.
class WaitingPunches extends StatefulWidget {
  const WaitingPunches({super.key});

  @override
  State<WaitingPunches> createState() => _WaitingPunchesState();
}

class _WaitingPunchesState extends State<WaitingPunches> {
  bool _busy = false;

  Future<void> _send() async {
    setState(() => _busy = true);
    final error = await AppScope.read(context).sendWaiting();
    if (!mounted) return;
    setState(() => _busy = false);
    toast(context, error == null ? tr('Semua sudah dihantar', 'Everything is sent') : error.message);
  }

  @override
  Widget build(BuildContext context) {
    final punches = AppScope.read(context).punches;
    return ListenableBuilder(
      listenable: punches,
      builder: (context, _) {
        final waiting = punches.waiting;
        final rejected = punches.rejected;
        return HeroPage(
          title: tr('Belum dihantar', 'Waiting to send'),
          subtitle: tr('Rekod selamat dalam telefon ini', 'Records are safe on this phone'),
          bottom: waiting.isEmpty ? null : AppButton(tr('Cuba hantar sekarang', 'Try sending now'), icon: Icons.cloud_upload_outlined, busy: _busy, onPressed: _send),
          children: [
            if (waiting.isEmpty && rejected.isEmpty)
              Notice(Icons.cloud_done_outlined, tr('Semua sudah dihantar', 'Everything is sent'), tr('Tiada rekod yang tertinggal.', 'Nothing is left behind.')),
            if (punches.blocked != null) Panel(child: Text(punches.blocked!.message, style: T.body.copyWith(color: C.red))),
            for (final item in waiting) _card(item, Tag(tr('Menunggu', 'Waiting'), tone: Tone.grey)),
            for (final item in rejected)
              Panel(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _row(item, Tag(tr('Ditolak', 'Rejected'), tone: Tone.red)),
                    const SizedBox(height: 10),
                    Text('${item['rejected']}', style: T.small),
                    const SizedBox(height: 12),
                    AppButton(tr('Buang daripada senarai', 'Remove from the list'), quiet: true, danger: true, onPressed: () => punches.discardRejected(item)),
                  ],
                ),
              ),
          ],
        );
      },
    );
  }

  Widget _card(Json item, Widget tag) => Panel(padding: const EdgeInsets.all(14), child: _row(item, tag));

  Widget _row(Json item, Widget tag) {
    final time = DateTime.parse(item['deviceTime'] as String).toLocal();
    return Row(
      children: [
        const Tile(Icons.fingerprint_rounded),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(clock(time), style: T.row),
              Text('${item['direction'] == 'out' ? tr('Keluar', 'Clock out') : tr('Masuk', 'Clock in')}, ${dateShort(time)}', style: T.small),
            ],
          ),
        ),
        tag,
      ],
    );
  }
}

