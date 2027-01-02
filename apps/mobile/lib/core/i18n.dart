import 'zh.dart';

enum Lang { ms, en, zh }

Lang lang = Lang.ms;

void setLanguageCode(String? code) {
  lang = Lang.values.where((value) => value.name == code).firstOrNull ?? lang;
}

/// One sentence in the person's language.
///
/// Malay and English stand side by side where they are used. Chinese is looked up by the English
/// in `zh.dart`, and a test fails when one is missing. `{name}` is replaced from [args].
String tr(String ms, String en, [Map<String, Object?> args = const {}]) {
  var text = switch (lang) {
    Lang.ms => ms,
    Lang.en => en,
    Lang.zh => zhText[en] ?? en,
  };
  args.forEach((key, value) => text = text.replaceAll('{$key}', '$value'));
  return text;
}

/// The server's stable codes, in the person's language. Null: show the server's own sentence.
String? errorText(String code) => switch (code) {
  'offline' => tr('Tiada sambungan. Semak internet dan cuba lagi.', 'No connection. Check your internet and try again.'),
  'unknown' => tr('Ada masalah di pelayan. Cuba sebentar lagi.', 'Something went wrong on the server. Try again shortly.'),
  'maintenance' => tr('Sistem sedang diselenggara. Cuba sebentar lagi.', 'The system is under maintenance. Try again shortly.'),
  'rate_limited' => tr('Terlalu banyak percubaan. Tunggu sebentar.', 'Too many attempts. Wait a moment.'),
  'wrong_login' => tr('Emel atau kata laluan tidak betul.', 'Wrong email or password.'),
  'unauthorized' || 'refresh_invalid' || 'refresh_reused' => tr('Sila log masuk semula.', 'Please sign in again.'),
  'password_changed' => tr('Kata laluan telah ditukar. Log masuk semula.', 'The password was changed. Sign in again.'),
  'device_reset' => tr('Ikatan telefon ini telah dilepaskan. Log masuk semula.', 'This phone was released by HR. Sign in again.'),
  'device_mismatch' => tr(
    'Akaun ini diikat pada telefon lain. Minta HR lepaskan telefon lama.',
    'This account is linked to another phone. Ask HR to release the old one.',
  ),
  'mobile_disabled' => tr('Syarikat anda belum menghidupkan aplikasi telefon.', 'Your company has not turned on the phone app.'),
  'client_inactive' => tr('Aplikasi ini telah digantung oleh pentadbir.', 'This app has been suspended by the administrator.'),
  'account_suspended' || 'account_inactive' || 'role_inactive' => tr('Akaun anda tidak aktif. Hubungi HR.', 'Your account is not active. Contact HR.'),
  'account_pending' => tr('Akaun belum diaktifkan. Semak emel jemputan.', 'The account is not activated yet. Check your invitation email.'),
  'account_locked' => tr('Akaun dikunci sementara. Cuba sebentar lagi.', 'The account is locked for a while. Try again later.'),
  'admin_not_allowed' => tr('Akaun pentadbir menggunakan sistem web, bukan aplikasi ini.', 'Administrator accounts use the web system, not this app.'),
  'app_outdated' => tr('Versi aplikasi ini sudah lama. Sila kemas kini.', 'This version of the app is too old. Please update it.'),
  'checkin_not_allowed' => tr('Akaun anda belum dibenarkan punch dari telefon. Hubungi HR.', 'Your account may not clock in from a phone yet. Contact HR.'),
  _ => null,
};

// ---- Dates, times and amounts

const _monthsMs = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const _monthsEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const _shortMs = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
const _daysMs = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu', 'Ahad'];
const _daysEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _daysZh = ['星期一', '星期二', '星期三', '星期四', '星期五', '星期六', '星期日'];
const _dayMs = ['Isn', 'Sel', 'Rab', 'Kha', 'Jum', 'Sab', 'Ahd'];
const _dayZh = ['一', '二', '三', '四', '五', '六', '日'];

String dayName(DateTime d) => switch (lang) {
  Lang.ms => _daysMs[d.weekday - 1],
  Lang.en => _daysEn[d.weekday - 1],
  Lang.zh => _daysZh[d.weekday - 1],
};

/// Monday first.
String dayShort(int weekday) => switch (lang) {
  Lang.ms => _dayMs[weekday - 1],
  Lang.en => _daysEn[weekday - 1].substring(0, 3),
  Lang.zh => _dayZh[weekday - 1],
};

String monthYear(DateTime d) => switch (lang) {
  Lang.ms => '${_monthsMs[d.month - 1]} ${d.year}',
  Lang.en => '${_monthsEn[d.month - 1]} ${d.year}',
  Lang.zh => '${d.year}年${d.month}月',
};

String monthShort(DateTime d) => switch (lang) {
  Lang.ms => _shortMs[d.month - 1],
  Lang.en => _monthsEn[d.month - 1].substring(0, 3),
  Lang.zh => '${d.month}月',
};

String dateText(DateTime d) => switch (lang) {
  Lang.ms => '${d.day} ${_monthsMs[d.month - 1]} ${d.year}',
  Lang.en => '${d.day} ${_monthsEn[d.month - 1]} ${d.year}',
  Lang.zh => '${d.year}年${d.month}月${d.day}日',
};

String dateShort(DateTime d) => lang == Lang.zh ? '${d.month}月${d.day}日' : '${d.day} ${monthShort(d)}';

String dateLong(DateTime d) => lang == Lang.zh ? '${dateText(d)} ${dayName(d)}' : '${dayName(d)}, ${dateText(d)}';

String dateRange(DateTime a, DateTime b) {
  if (a == b) return dateShort(a);
  if (a.month == b.month && a.year == b.year && lang != Lang.zh) return '${a.day} – ${dateShort(b)}';
  return '${dateShort(a)} – ${dateShort(b)}';
}

/// `2027-01-05` as a calendar date. Never converted between time zones.
DateTime parseDay(String key) => DateTime.parse('${key.substring(0, 10)}T00:00:00');

String dayKey(DateTime d) => '${d.year}-${_two(d.month)}-${_two(d.day)}';

/// An instant from the server, on this phone's clock.
DateTime? parseTime(Object? value) => value is String ? DateTime.parse(value).toLocal() : null;

String _two(int n) => n.toString().padLeft(2, '0');

String clock(DateTime? t) => t == null ? '–' : '${t.hour}:${_two(t.minute)}';

/// `07:00` from the roster, without the leading zero.
String clockOf(String hhmm) => hhmm.startsWith('0') ? hhmm.substring(1) : hhmm;

/// 496 minutes is `8:16`.
String hours(num minutes) => '${minutes ~/ 60}:${_two((minutes % 60).round())}';

String amount(num value) {
  final fixed = value.abs().toStringAsFixed(2);
  final dot = fixed.length - 3;
  final grouped = fixed.substring(0, dot).replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]},');
  return '${value < 0 ? '-' : ''}$grouped${fixed.substring(dot)}';
}

String money(num value) => 'RM ${amount(value)}';

/// 2 is `2`, 0.5 is `0.5`.
String plain(num value) => value == value.roundToDouble() ? value.toInt().toString() : value.toString();

String days(num value) => value > 1 ? tr('{n} hari', '{n} days', {'n': plain(value)}) : tr('{n} hari', '{n} day', {'n': plain(value)});
