import 'package:flutter_test/flutter_test.dart';
import 'package:pintams/core/api.dart';
import 'package:pintams/core/punches.dart';
import 'package:pintams/core/today.dart';

String at(int day, int hour, [int minute = 0]) => DateTime(2027, 1, day, hour, minute).toUtc().toIso8601String();
Json punch(String time) => {'punchAt': time, 'counted': true};
Json today({Json? record, List<Json> punches = const []}) => {'record': record, 'punches': punches};
Json held(int day, int hour, String direction) => {'deviceTime': withOffset(DateTime(2027, 1, day, hour)), 'direction': direction};

/// Night of the 5th: 9 pm to 7 am on the 6th.
Json night({String? out}) => {'scheduledEnd': at(6, 7), 'checkInAt': at(5, 20, 56), 'checkOutAt': out, 'workedMinutes': 0};

void main() {
  Shift now(int hour, Json day, {Json? yesterday, List<Json> waiting = const []}) =>
      Shift.of(today: day, yesterday: yesterday, waiting: waiting, now: DateTime(2027, 1, 6, hour));

  test('a day shift: in first, then out', () {
    expect(now(7, today()).next, 'in');
    final working = now(12, today(punches: [punch(at(6, 7))]));
    expect((working.next, working.cameAt, working.leftAt), ('out', DateTime(2027, 1, 6, 7), null));
    final done = now(15, today(record: {'checkInAt': at(6, 7), 'checkOutAt': at(6, 14), 'workedMinutes': 420}));
    expect((done.next, done.leftAt, done.workedMinutes), ('out', DateTime(2027, 1, 6, 14), 420));
  });

  test('yesterday\'s day shift, left open, does not carry over', () {
    final yesterday = {'scheduledEnd': at(5, 14), 'checkInAt': at(5, 7), 'checkOutAt': null};
    expect(now(7, today(), yesterday: yesterday).next, 'in');
  });

  test('a night shift: out in the morning, in again that evening', () {
    final morning = now(7, today(), yesterday: night());
    expect((morning.next, morning.cameAt), ('out', DateTime(2027, 1, 5, 20, 56)));
    final left = now(8, today(punches: [punch(at(6, 7, 3))]), yesterday: night(out: at(6, 7, 3)));
    expect(left.leftAt, DateTime(2027, 1, 6, 7, 3));
    final evening = now(21, today(punches: [punch(at(6, 7, 3))]), yesterday: night(out: at(6, 7, 3)));
    expect((evening.next, evening.cameAt), ('in', null));
    final inside = now(22, today(punches: [punch(at(6, 7, 3)), punch(at(6, 20, 50))]), yesterday: night(out: at(6, 7, 3)));
    expect((inside.next, inside.cameAt), ('out', DateTime(2027, 1, 6, 20, 50)));
  });

  test('punches still on the phone count', () {
    final inside = now(9, today(), waiting: [held(6, 7, 'in')]);
    expect((inside.next, inside.cameAt), ('out', DateTime(2027, 1, 6, 7)));
    final gone = now(15, today(), waiting: [held(6, 7, 'in'), held(6, 14, 'out')]);
    expect(gone.leftAt, DateTime(2027, 1, 6, 14));
  });
}
