import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';
import 'home.dart';

/// The person's own shifts, one month at a time, as a calendar or a list.
class Roster extends StatefulWidget {
  const Roster({super.key, this.tab = false});
  final bool tab;

  @override
  State<Roster> createState() => _RosterState();
}

class _RosterState extends State<Roster> with Reads<Roster, List<Json>> {
  DateTime _month = DateTime(DateTime.now().year, DateTime.now().month);
  String _look = 'grid';
  String _chosen = dayKey(DateTime.now());

  @override
  Future<List<Json>> fetch() async {
    final reply = await api.get('/api/saya/jadual', {
      'dari': dayKey(_month),
      'hingga': dayKey(DateTime(_month.year, _month.month + 1, 0)),
    });
    return ((reply as Json)['rows'] as List).cast<Json>();
  }

  void _move(int months) {
    _month = DateTime(_month.year, _month.month + months);
    final now = DateTime.now();
    _chosen = dayKey(_month.year == now.year && _month.month == now.month ? now : _month);
    restart();
  }

  String _name(Json day) => switch (day['entryType']) {
    'work' => (day['shift'] as Json?)?['name'] as String? ?? day['patternName'] as String? ?? tr('Kerja', 'Work'),
    'rest' => tr('Hari rehat', 'Rest day'),
    'leave' => tr('Bercuti', 'On leave'),
    _ => day['holidayName'] as String? ?? tr('Tiada jadual', 'Not scheduled'),
  };

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Jadual saya', 'My roster'),
    back: !widget.tab,
    underNav: widget.tab,
    onRefresh: reload,
    extra: Stepper2(monthYear(_month), () => _move(-1), () => _move(1)),
    children: [
      Segments(
        [('grid', tr('Kalendar', 'Calendar'), Icons.grid_view_rounded), ('list', tr('Senarai', 'List'), Icons.view_list_rounded)],
        _look,
        (value) => setState(() => _look = value),
      ),
      ...view((rows) => _look == 'grid' ? _grid(rows) : [_list(rows)]),
    ],
  );

  List<Widget> _grid(List<Json> rows) {
    final chosen = rows.where((row) => row['workDate'] == _chosen).firstOrNull ?? rows.first;
    final cells = <Json?>[...List.filled(_month.weekday - 1, null), ...rows];
    while (cells.length % 7 != 0) {
      cells.add(null);
    }
    return [
      Panel(
        padding: const EdgeInsets.fromLTRB(8, 14, 8, 10),
        child: Column(
          children: [
            Row(
              children: [
                for (var day = 1; day <= 7; day++)
                  Expanded(child: Text(dayShort(day), textAlign: TextAlign.center, maxLines: 1, style: T.small.copyWith(fontSize: 11, fontWeight: FontWeight.w600))),
              ],
            ),
            const SizedBox(height: 6),
            for (var week = 0; week < cells.length; week += 7) Row(children: [for (final day in cells.skip(week).take(7)) Expanded(child: day == null ? const SizedBox.shrink() : _cell(day))]),
          ],
        ),
      ),
      Panel(child: _row(chosen, boxed: true)),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 4),
        child: Wrap(
          spacing: 16,
          runSpacing: 6,
          children: [_key(C.tint, tr('Kerja', 'Work')), _key(C.grey, tr('Rehat', 'Off')), _key(C.redTint, tr('Cuti umum', 'Public holiday'))],
        ),
      ),
    ];
  }

  Widget _key(Color color, String label) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      Container(width: 12, height: 12, decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(4), border: Border.all(color: C.line))),
      const SizedBox(width: 6),
      Text(label, style: T.small.copyWith(fontSize: 11.5)),
    ],
  );

  Widget _cell(Json day) {
    final key = day['workDate'] as String;
    final chosen = key == _chosen;
    final work = day['entryType'] == 'work';
    final today = key == dayKey(DateTime.now());
    final front = chosen ? Colors.white : (day['holidayName'] != null ? C.red : (work ? C.blue : C.muted));
    return Semantics(
      button: true,
      selected: chosen,
      label: '${dateShort(parseDay(key))}, ${_name(day)}',
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => setState(() => _chosen = key),
        child: Container(
          height: 50,
          margin: const EdgeInsets.all(2),
          decoration: BoxDecoration(
            gradient: chosen ? C.button : null,
            color: chosen ? null : (day['holidayName'] != null ? C.redTint : (work ? C.tint : C.grey)),
            borderRadius: BorderRadius.circular(12),
            border: today && !chosen ? Border.all(color: C.blue, width: 1.5) : null,
          ),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text('${parseDay(key).day}', textScaler: TextScaler.noScaling, style: TextStyle(fontSize: 13, height: 1.2, fontWeight: FontWeight.w600, color: front)),
              Text(
                work ? ((day['shift'] as Json?)?['code'] as String? ?? '') : (day['entryType'] == 'leave' ? tr('Cuti', 'Leave') : ''),
                textScaler: TextScaler.noScaling,
                maxLines: 1,
                overflow: TextOverflow.clip,
                style: TextStyle(fontSize: 10, height: 1.2, fontWeight: FontWeight.w500, color: front),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _list(List<Json> rows) {
    final now = DateTime.now();
    final thisMonth = _month.year == now.year && _month.month == now.month;
    final shown = thisMonth ? rows.where((row) => (row['workDate'] as String).compareTo(dayKey(now)) >= 0).toList() : rows;
    return Panel(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
      child: Column(
        children: [
          for (final (i, day) in shown.indexed) ...[
            if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair),
            Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: _row(day)),
          ],
        ],
      ),
    );
  }

  Widget _row(Json day, {bool boxed = false}) {
    final date = parseDay(day['workDate'] as String);
    final work = day['entryType'] == 'work';
    final blocks = (day['blocks'] as List).cast<Json>();
    final rest = blocks.fold<num>(0, (sum, block) => sum + (block['breakMinutes'] as num));
    final detail = [
      if (boxed) dateLong(date),
      if (day['holidayName'] != null && day['entryType'] != 'none') day['holidayName'] as String,
      if (blocks.any((block) => block['endsNextDay'] == true)) tr('tamat hari berikutnya', 'ends the next day'),
      if (rest > 0) tr('rehat {n} minit', '{n}-minute break', {'n': rest}),
    ].join(', ');
    return Row(
      children: [
        DayBox(date),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [Text(_name(day), style: T.row), if (detail.isNotEmpty) Text(detail, style: T.small)],
          ),
        ),
        if (work) ...[const SizedBox(width: 8), Text(shiftText(day), style: T.row.copyWith(fontSize: 12.5, color: C.blue))],
      ],
    );
  }
}
