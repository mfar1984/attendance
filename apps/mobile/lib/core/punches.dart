import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:geolocator/geolocator.dart';

import 'api.dart';
import 'store.dart';

/// A random (version 4) UUID.
String newUuid([Random? source]) {
  final random = source ?? Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}

/// The phone's own running clock, which the person cannot set.
///
/// The server uses it to work out how long ago a queued punch was really taken. Without it the
/// server falls back to the phone's ordinary clock.
class RunningClock {
  static const _channel = MethodChannel('pintams/clock');

  static Future<({int elapsedMs, int bootCount})?> read() async {
    if (kIsWeb) return null;
    try {
      final reply = await _channel.invokeMapMethod<String, int>('read');
      final elapsed = reply?['elapsedMs'];
      final boot = reply?['bootCount'];
      return elapsed == null || boot == null ? null : (elapsedMs: elapsed, bootCount: boot);
    } catch (_) {
      return null;
    }
  }
}

/// ISO 8601 with the phone's offset, which the server requires.
String withOffset(DateTime time) {
  final offset = time.timeZoneOffset;
  final sign = offset.isNegative ? '-' : '+';
  final minutes = offset.inMinutes.abs();
  final text = time.toIso8601String().split('.').first;
  return '$text$sign${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';
}

enum PlaceProblem { off, denied, deniedForever, noFix }

class Place {
  Place({this.position, this.problem});
  final Position? position;
  final PlaceProblem? problem;
}

/// One reading, only while a punch is being made. The app never follows anybody.
Future<Place> findPlace() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return Place(problem: PlaceProblem.off);
    var allowed = await Geolocator.checkPermission();
    if (allowed == LocationPermission.denied) allowed = await Geolocator.requestPermission();
    if (allowed == LocationPermission.denied) return Place(problem: PlaceProblem.denied);
    if (allowed == LocationPermission.deniedForever) return Place(problem: PlaceProblem.deniedForever);
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 15)),
    );
    return Place(position: position);
  } catch (_) {
    return Place(problem: PlaceProblem.noFix);
  }
}

/// What became of a punch.
class PunchOutcome {
  PunchOutcome.sent(this.item, this.reply) : error = null;
  PunchOutcome.waiting(this.item, this.error) : reply = null;

  final Json item;
  final Json? reply;
  final ApiError? error;
}

/// Punches, kept on the phone until the server has them.
///
/// A punch is written down before anything is sent, so losing the signal, the battery or the app
/// at the wrong moment loses nothing. They are sent oldest first, one at a time, with the same id
/// each time, and the server answers a repeat with the first result instead of a second punch.
class PunchQueue extends ChangeNotifier {
  PunchQueue(this._api, this._store, {DateTime Function()? now, Future<({int elapsedMs, int bootCount})?> Function()? clock})
    : _now = now ?? DateTime.now,
      _clock = clock ?? RunningClock.read;

  final Api _api;
  final Store _store;
  final DateTime Function() _now;
  final Future<({int elapsedMs, int bootCount})?> Function() _clock;

  String? _owner;
  List<Json> _items = [];
  Future<void>? _sending;

  /// Why sending stopped, when it is something the person has to sort out.
  ApiError? blocked;

  /// Still to be sent, oldest first. Items the server will never take are in [rejected].
  List<Json> get waiting => _items.where((item) => item['rejected'] == null).toList();
  List<Json> get rejected => _items.where((item) => item['rejected'] != null).toList();

  String get _key => 'punches:$_owner';
  String get _lastKey => 'lastPunch:$_owner';

  Json? _last;

  /// What to offer when today could not be read from the server: out, when this phone clocked in
  /// less than sixteen hours ago.
  String get guess {
    final last = _last;
    if (last == null || last['direction'] != 'in') return 'in';
    return _now().difference(DateTime.parse(last['deviceTime'] as String)) < const Duration(hours: 16) ? 'out' : 'in';
  }

  /// Each person's punches are kept apart, so a shared phone never sends one person's as another's.
  Future<void> open(String? owner) async {
    _owner = owner;
    blocked = null;
    final saved = owner == null ? null : await _store.readJson(_key);
    _items = saved is List ? saved.cast<Json>().toList() : [];
    final last = owner == null ? null : await _store.readJson(_lastKey);
    _last = last is Json ? last : null;
    notifyListeners();
  }

  Future<void> _write() async {
    if (_owner != null) await _store.writeJson(_key, _items.isEmpty ? null : _items);
    notifyListeners();
  }

  Future<Json> add({Position? position, String? direction}) async {
    final clock = await _clock();
    final item = <String, dynamic>{
      'clientPunchId': newUuid(),
      'deviceTime': withOffset(_now()),
      if (clock != null) 'elapsedMs': clock.elapsedMs,
      if (clock != null) 'bootCount': clock.bootCount,
      'latitude': position?.latitude,
      'longitude': position?.longitude,
      if (position != null) 'accuracyM': position.accuracy,
      'isMock': position?.isMocked ?? false,
      'direction': ?direction,
    };
    _items.add(item);
    await _write();
    _last = {'deviceTime': item['deviceTime'], 'direction': direction};
    await _store.writeJson(_lastKey, _last);
    return item;
  }

  Future<PunchOutcome> punch({Position? position, String? direction}) async {
    final item = await add(position: position, direction: direction);
    final id = item['clientPunchId'] as String;
    // A run already under way may have passed this one by, so look again after it.
    while (_sending != null) {
      await _sending;
    }
    final replies = <String, Json>{};
    final failure = await flush(onSent: (sent, reply) => replies[sent] = reply);
    final reply = replies[id];
    if (reply != null) return PunchOutcome.sent(item, reply);
    final refused = _items.where((row) => row['clientPunchId'] == id && row['rejected'] != null).firstOrNull;
    return PunchOutcome.waiting(
      item,
      refused == null ? (failure ?? ApiError(0, 'offline', '')) : ApiError(400, 'validation', '${refused['rejected']}'),
    );
  }

  /// Sends what is waiting. Returns the error that stopped it, or null when everything has gone.
  Future<ApiError?> flush({void Function(String id, Json reply)? onSent}) async {
    final running = _sending;
    if (running != null) {
      await running;
      return blocked;
    }
    final done = Completer<void>();
    _sending = done.future;
    try {
      return await _flush(onSent);
    } finally {
      _sending = null;
      done.complete();
    }
  }

  Future<ApiError?> _flush(void Function(String id, Json reply)? onSent) async {
    final owner = _owner;
    for (final item in waiting) {
      if (_owner != owner) return null;
      final clock = await _clock();
      final body = {
        ...item,
        'sentAt': withOffset(_now()),
        if (clock != null && item['elapsedMs'] != null) 'sentElapsedMs': clock.elapsedMs,
        if (clock != null && item['bootCount'] != null) 'sentBootCount': clock.bootCount,
      };
      try {
        final reply = await _api.post('/api/saya/punch', body) as Json;
        if (_owner != owner) return null;
        _items.remove(item);
        blocked = null;
        await _write();
        onSent?.call(item['clientPunchId'] as String, reply);
      } on ApiError catch (error) {
        if (_owner != owner) return error;
        if (error.status == 400) {
          // It will be refused every time. Set aside and shown, never thrown away.
          item['rejected'] = error.serverMessage;
          await _write();
          continue;
        }
        blocked = error.temporary ? null : error;
        notifyListeners();
        return error;
      }
    }
    return null;
  }

  /// Takes a refused punch off the list once the person has seen it.
  Future<void> discardRejected(Json item) async {
    if (item['rejected'] == null) return;
    _items.remove(item);
    await _write();
  }
}
