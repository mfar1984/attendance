import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:pintams/core/i18n.dart';
import 'package:pintams/core/zh.dart';

void main() {
  final source = Directory('lib').listSync(recursive: true).whereType<File>().where((file) => file.path.endsWith('.dart')).map((file) => file.readAsStringSync()).join('\n');
  const quoted = r"'((?:[^'\\]|\\.)*)'";
  final pairs = RegExp('\\btr\\(\\s*$quoted,\\s*$quoted').allMatches(source).map((m) => (m[1]!.replaceAll(r"\'", "'"), m[2]!.replaceAll(r"\'", "'"))).toSet();

  test('every sentence is written as two plain texts', () {
    final calls = RegExp(r'\btr\(').allMatches(source).length;
    final plain = RegExp('\\btr\\(\\s*$quoted,\\s*$quoted').allMatches(source).length;
    // The one extra is the definition of `tr` itself.
    expect(calls - plain, 1);
    expect(pairs.length, greaterThan(300));
  });

  test('every sentence has Chinese, and none is left over', () {
    final english = {for (final (_, en) in pairs) en};
    expect(english.difference(zhText.keys.toSet()), isEmpty);
    expect(zhText.keys.toSet().difference(english), isEmpty);
  });

  test('the same blanks in all three languages', () {
    Set<String> blanks(String text) => RegExp(r'\{\w+\}').allMatches(text).map((m) => m[0]!).toSet();
    for (final (ms, en) in pairs) {
      expect(blanks(ms), blanks(en), reason: en);
      expect(blanks(zhText[en]!), blanks(en), reason: en);
    }
  });

  test('dates, hours and money', () {
    final day = DateTime(2027, 1, 5);
    lang = Lang.ms;
    expect(dateLong(day), 'Selasa, 5 Januari 2027');
    expect(days(0.5), '0.5 hari');
    lang = Lang.en;
    expect(dateRange(day, DateTime(2027, 1, 9)), '5 – 9 Jan');
    expect(dateRange(DateTime(2027, 1, 30), DateTime(2027, 2, 2)), '30 Jan – 2 Feb');
    expect(days(1), '1 day');
    expect(days(12), '12 days');
    lang = Lang.zh;
    expect(dateLong(day), '2027年1月5日 星期二');
    lang = Lang.ms;
    expect(hours(496), '8:16');
    expect(hours(5), '0:05');
    expect(money(1234567.5), 'RM 1,234,567.50');
    expect(money(-25), 'RM -25.00');
    expect(money(999.999), 'RM 1,000.00');
    expect(plain(0.5), '0.5');
    expect(plain(12), '12');
  });
}
