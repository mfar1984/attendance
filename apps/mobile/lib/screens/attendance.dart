import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

String dayStatus(String status) => switch (status) {
  'on_time' => tr('Tepat masa', 'On time'),
  'late' => tr('Lewat', 'Late'),
  'absent' => tr('Tidak hadir', 'Absent'),
  'early_leave' => tr('Keluar awal', 'Left early'),
  'incomplete' => tr('Tidak lengkap', 'Incomplete'),
  'holiday' => tr('Cuti umum', 'Public holiday'),
  'on_leave' => tr('Bercuti', 'On leave'),
  'rest_day' => tr('Hari rehat', 'Rest day'),
  _ => status,
};

/// Only what the person has to answer for is red.
const _serious = {'late', 'absent', 'early_leave', 'incomplete'};
const _off = {'holiday', 'on_leave', 'rest_day'};

Tag dayTag(String status) => Tag(
  dayStatus(status),
  tone: _serious.contains(status) ? Tone.red : (_off.contains(status) ? Tone.grey : Tone.blue),
);

/// One month of the person's own attendance.
class Attendance extends StatefulWidget {
  const Attendance({super.key});

  @override
  State<Attendance> createState() => _AttendanceState();
}

class _AttendanceState extends State<Attendance> with Reads<Attendance, ({List<Json> rows, Json summary})> {
  late DateTime _month = DateTime(DateTime.now().year, DateTime.now().month);
  String _filter = 'all';

  bool get _current {
    final now = DateTime.now();
    return _month.year == now.year && _month.month == now.month;
  }

  @override
  Future<({List<Json> rows, Json summary})> fetch() async {
    final now = DateTime.now();
    final range = {
      'dari': dayKey(_month),
      'hingga': dayKey(_current ? DateTime(now.year, now.month, now.day) : DateTime(_month.year, _month.month + 1, 0)),
    };
    final [days, sums] = await Future.wait([
      api.get('/api/saya/kehadiran', range),
      api.get('/api/saya/kehadiran/ringkasan', range),
    ]);
    return (rows: ((days as Json)['rows'] as List).cast<Json>(), summary: (sums as Json)['summary'] as Json);
  }

  void _move(int months) {
    _month = DateTime(_month.year, _month.month + months);
    restart();
  }

  @override
  Widget build(BuildContext context) {
    final sum = data?.summary;
    String figure(String key) => sum == null ? '–' : '${sum[key]}';
    return HeroPage(
      title: tr('Sejarah kehadiran', 'Attendance history'),
      onRefresh: reload,
      extra: Column(
        children: [
          Stepper2(monthYear(_month), () => _move(-1), _current ? null : () => _move(1)),
          const SizedBox(height: 14),
          HeroFigures([
            (figure('presentDays'), tr('Hadir', 'Present')),
            (figure('lateDays'), tr('Lewat', 'Late')),
            (figure('absentDays'), tr('Tidak hadir', 'Absent')),
            (sum == null ? '–' : hours(sum['workedMinutes'] as num), tr('Jam kerja', 'Hours')),
          ]),
        ],
      ),
      children: [
        Segments(
          [('all', tr('Semua', 'All'), null), ('issue', tr('Perlu semak', 'To check'), null), ('off', tr('Rehat', 'Off'), null)],
          _filter,
          (value) => setState(() => _filter = value),
        ),
        ...view((data) {
          final rows = data.rows.where((row) {
            final status = row['status'] as String;
            return switch (_filter) {
              'issue' => _serious.contains(status),
              'off' => _off.contains(status),
              _ => true,
            };
          }).toList();
          if (rows.isEmpty) {
            return [
              Notice(
                Icons.event_note_outlined,
                tr('Tiada rekod', 'No records'),
                _filter == 'issue' ? tr('Tiada apa yang perlu dijelaskan bulan ini.', 'Nothing to explain this month.') : tr('Rekod akan muncul di sini selepas anda punch.', 'Records appear here after you clock in.'),
              ),
            ];
          }
          return [
            Panel(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              child: Column(
                children: [
                  for (final (i, row) in rows.indexed) ...[if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair), _day(context, row)],
                ],
              ),
            ),
          ];
        }),
      ],
    );
  }

  Widget _day(BuildContext context, Json row) {
    final date = parseDay(row['workDate'] as String);
    final status = row['status'] as String;
    final came = parseTime(row['checkInAt']);
    final left = parseTime(row['checkOutAt']);
    final extra = [
      if ((row['lateMinutes'] as num) > 0) tr('lewat {t}', 'late by {t}', {'t': hours(row['lateMinutes'] as num)}),
      if ((row['workedMinutes'] as num) > 0) tr('{t} jam', '{t} hours', {'t': hours(row['workedMinutes'] as num)}),
    ].join(', ');
    return InkWell(
      onTap: () => go(context, DayPage(row)),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(
          children: [
            DayBox(date),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(came == null && left == null ? (row['shiftName'] as String? ?? dayStatus(status)) : '${clock(came)} – ${clock(left)}', style: T.row),
                  if (extra.isNotEmpty) Text(extra, style: T.small),
                ],
              ),
            ),
            const SizedBox(width: 8),
            dayTag(status),
            const Icon(Icons.chevron_right_rounded, size: 20, color: C.faint),
          ],
        ),
      ),
    );
  }
}

class DayPage extends StatefulWidget {
  const DayPage(this.row, {super.key});
  final Json row;

  @override
  State<DayPage> createState() => _DayPageState();
}

class _DayPageState extends State<DayPage> with Sends {
  final _form = GlobalKey<FormState>();
  final _reason = TextEditingController();

  Json? get _given => (widget.row['justifications'] as Json?)?[widget.row['status']] as Json?;

  @override
  void initState() {
    super.initState();
    if (_given?['status'] == 'reverted') _reason.text = _given!['reason'] as String;
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    await sending(() async {
      final app = AppScope.read(context);
      await app.api.post('/api/saya/justifikasi', {
        'workDate': widget.row['workDate'],
        'statusKind': widget.row['status'],
        'reason': _reason.text.trim(),
      });
      if (!mounted) return;
      toast(context, tr('Sebab dihantar kepada penyelia', 'Reason sent to your supervisor'));
      Navigator.pop(context);
      app.changed();
    });
  }

  @override
  Widget build(BuildContext context) {
    final row = widget.row;
    final status = row['status'] as String;
    final given = _given;
    final canWrite = row['justifiable'] == true && (given == null || given['status'] == 'reverted');
    final start = parseTime(row['scheduledStart']);
    final end = parseTime(row['scheduledEnd']);
    String minutes(String key) => hours(row[key] as num);
    return HeroPage(
      title: dateLong(parseDay(row['workDate'] as String)),
      subtitle: row['shiftName'] as String?,
      bottom: canWrite ? AppButton(tr('Hantar sebab', 'Send reason'), busy: busy, onPressed: _submit) : null,
      children: [
        Section(tr('Kehadiran', 'Attendance'), trailing: dayTag(status), [
          if (start != null) Pair(tr('Jadual', 'Scheduled'), '${clock(start)} – ${clock(end)}'),
          Pair(tr('Masuk', 'In'), clock(parseTime(row['checkInAt']))),
          Pair(tr('Keluar', 'Out'), clock(parseTime(row['checkOutAt']))),
          Pair(tr('Jam kerja', 'Hours'), minutes('workedMinutes')),
          if ((row['lateMinutes'] as num) > 0) Pair(tr('Lewat', 'Late'), minutes('lateMinutes'), danger: true),
          if ((row['earlyLeaveMinutes'] as num) > 0) Pair(tr('Keluar awal', 'Left early'), minutes('earlyLeaveMinutes'), danger: true),
          if ((row['overtimeMinutes'] as num) > 0) Pair(tr('Lebih masa', 'Overtime'), minutes('overtimeMinutes')),
        ]),
        if (given != null)
          Section(tr('Sebab anda', 'Your reason'), trailing: statusTag(given['status'] as String), [
            Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(given['reason'] as String, style: T.body)),
            if (given['decisionNote'] != null) Pair(tr('Catatan penyelia', 'Supervisor\'s note'), given['decisionNote'] as String),
          ]),
        if (canWrite)
          Form(
            key: _form,
            child: Panel(
              child: Field(
                tr('Terangkan sebabnya', 'Explain the reason'),
                controller: _reason,
                lines: 4,
                max: 1000,
                hint: tr('Contoh: jalan ditutup kerana banjir', 'For example: the road was closed by a flood'),
                validator: (value) => value.trim().length < 10 ? tr('Tulis sekurang-kurangnya 10 huruf', 'Write at least 10 letters') : null,
              ),
            ),
          ),
      ],
    );
  }
}
