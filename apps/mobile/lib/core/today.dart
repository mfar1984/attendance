import 'api.dart';
import 'i18n.dart';

/// Where the person stands in the shift they are on now.
///
/// A night shift starts on one date and ends on the next, so at seven in the morning "today" holds
/// nothing yet while the person is about to clock out of yesterday's shift.
class Shift {
  Shift({required this.next, this.cameAt, this.leftAt, this.workedMinutes = 0});

  /// `in` or `out`: what the button offers first. The person can choose the other.
  final String next;
  final DateTime? cameAt;
  final DateTime? leftAt;
  final num workedMinutes;

  /// How long after the end of a night shift the clock-out is still taken to belong to it.
  static const _after = Duration(hours: 4);

  factory Shift.of({required Json today, Json? yesterday, List<Json> waiting = const [], required DateTime now}) {
    final record = today['record'] as Json?;
    final end = parseTime(yesterday?['scheduledEnd']);
    final midnight = DateTime(now.year, now.month, now.day);
    final night = end != null && end.isAfter(midnight) && yesterday?['checkInAt'] != null ? end.add(_after) : null;

    final held = [for (final row in waiting) (DateTime.parse(row['deviceTime'] as String).toLocal(), row['direction'])];
    final heldIn = held.where((row) => row.$2 != 'out').map((row) => row.$1).lastOrNull;
    final heldOut = held.where((row) => row.$2 == 'out').map((row) => row.$1).lastOrNull;

    if (night != null && now.isBefore(night) && record?['checkInAt'] == null) {
      return Shift(
        next: 'out',
        cameAt: parseTime(yesterday!['checkInAt']),
        leftAt: heldOut ?? parseTime(yesterday['checkOutAt']),
        workedMinutes: (yesterday['workedMinutes'] as num?) ?? 0,
      );
    }
    final own = [
      for (final row in (today['punches'] as List).cast<Json>())
        if (row['counted'] == true) parseTime(row['punchAt'])!,
    ].where((time) => night == null || time.isAfter(night)).toList();
    final came = parseTime(record?['checkInAt']) ?? own.firstOrNull ?? heldIn;
    return Shift(
      next: came == null ? 'in' : 'out',
      cameAt: came,
      leftAt: heldOut != null && came != null && heldOut.isAfter(came) ? heldOut : parseTime(record?['checkOutAt']) ?? (own.length > 1 ? own.last : null),
      workedMinutes: (record?['workedMinutes'] as num?) ?? 0,
    );
  }
}

/// Today as the server has it, with yesterday's row for somebody on a night shift.
Future<({Json today, Json? yesterday})> readToday(Api api) async {
  final now = DateTime.now();
  final before = dayKey(DateTime(now.year, now.month, now.day - 1));
  final [today, rows] = await Future.wait([
    api.get('/api/saya/punch/hari-ini'),
    api.get('/api/saya/kehadiran', {'dari': before, 'hingga': before}),
  ]);
  return (today: today as Json, yesterday: ((rows as Json)['rows'] as List).cast<Json>().firstOrNull);
}
