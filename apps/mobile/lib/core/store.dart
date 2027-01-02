import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Everything the app keeps on the phone, encrypted by the phone's own key store.
///
/// Tokens, the punches not yet sent, and a few choices. No attendance, pay or profile data is
/// kept: those are read from the server each time.
abstract class Store {
  Future<String?> read(String key);
  Future<void> write(String key, String? value);

  Future<Object?> readJson(String key) async {
    final text = await read(key);
    if (text == null) return null;
    try {
      return jsonDecode(text);
    } on FormatException {
      return null;
    }
  }

  Future<void> writeJson(String key, Object? value) => write(key, value == null ? null : jsonEncode(value));
}

class SecureStore extends Store {
  static const _storage = FlutterSecureStorage();

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> write(String key, String? value) =>
      value == null ? _storage.delete(key: key) : _storage.write(key: key, value: value);
}

/// For tests.
class MemoryStore extends Store {
  final Map<String, String> values = {};

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String? value) async {
    if (value == null) {
      values.remove(key);
    } else {
      values[key] = value;
    }
  }
}
