import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import 'config.dart';
import 'i18n.dart';
import 'store.dart';

typedef Json = Map<String, dynamic>;

/// A refusal from the server, or no answer at all (`status` 0).
class ApiError implements Exception {
  ApiError(this.status, this.code, this.serverMessage, {this.retryAfter});

  final int status;
  final String code;
  final String serverMessage;
  final int? retryAfter;

  bool get offline => status == 0;

  /// Worth trying again later with the same request.
  bool get temporary => status == 0 || status >= 500 || status == 429;

  /// The person's language where the app knows the code, otherwise the server's own sentence.
  String get message => errorText(code) ?? (serverMessage.isEmpty ? errorText('unknown')! : serverMessage);

  @override
  String toString() => 'ApiError($status, $code)';
}

class Tokens {
  Tokens(this.access, this.accessExpiresAt, this.refresh);

  factory Tokens.from(Json json) => Tokens(
    json['accessToken'] as String,
    DateTime.parse(json['accessExpiresAt'] as String),
    json['refreshToken'] as String,
  );

  final String access;
  final DateTime accessExpiresAt;
  final String refresh;

  Json toJson() => {
    'accessToken': access,
    'accessExpiresAt': accessExpiresAt.toIso8601String(),
    'refreshToken': refresh,
  };
}

/// The one way out to the server.
///
/// Every request goes through [send]: it adds the token, renews it once when it has run out, and
/// turns every failure into an [ApiError].
class Api {
  Api(this.store, {http.Client? client, String? base}) : _client = client ?? http.Client(), _base = base ?? serverBase;

  static const _tokensKey = 'tokens';
  static const _timeout = Duration(seconds: 25);

  final Store store;
  final http.Client _client;
  final String _base;

  /// Called when the server has ended this phone's sign-in.
  void Function(ApiError reason)? onSignedOut;

  Tokens? _tokens;
  Future<void>? _refreshing;

  bool get signedIn => _tokens != null;

  Future<void> load() async {
    final saved = await store.readJson(_tokensKey);
    if (saved is Json) {
      try {
        _tokens = Tokens.from(saved);
      } catch (_) {
        await store.write(_tokensKey, null);
      }
    }
  }

  Future<void> _save(Tokens? tokens) async {
    // Stored before it is used: a refresh token is good for one use, so losing the new pair
    // would mean signing in again.
    await store.writeJson(_tokensKey, tokens?.toJson());
    _tokens = tokens;
  }

  Future<dynamic> get(String path, [Map<String, String>? query]) => send('GET', path, query: query);
  Future<dynamic> post(String path, [Object? body]) => send('POST', path, body: body ?? const {});
  Future<dynamic> put(String path, Object body) => send('PUT', path, body: body);

  Future<Json> signIn({required String email, required String password, required String installationId}) async {
    final reply =
        await _once('POST', '/api/app/token', body: {
              'clientId': clientId,
              'email': email,
              'password': password,
              'installationId': installationId,
              'deviceName': isIos ? 'iPhone' : 'Android',
              'platform': platformName,
              'appVersion': appVersion,
            })
            as Json;
    await _save(Tokens.from(reply));
    return reply['user'] as Json;
  }

  Future<void> signOut() async {
    final tokens = _tokens;
    await _save(null);
    if (tokens == null) return;
    try {
      await _once('POST', '/api/app/logout', body: {'refreshToken': tokens.refresh});
    } on ApiError {
      // Signed out on this phone either way; the server ends the tokens by itself when they expire.
    }
  }

  Future<dynamic> send(
    String method,
    String path, {
    Map<String, String>? query,
    Object? body,
    Uint8List? bytes,
    String? contentType,
    http.MultipartFile Function()? file,
    bool raw = false,
  }) async {
    final tokens = _tokens;
    if (tokens == null) throw ApiError(401, 'unauthorized', '');
    if (tokens.accessExpiresAt.difference(DateTime.now()) < const Duration(minutes: 1)) await _refresh(tokens);
    final used = _tokens;
    Future<dynamic> go() => _once(
      method,
      path,
      query: query,
      body: body,
      bytes: bytes,
      contentType: contentType,
      file: file,
      raw: raw,
      token: _tokens?.access,
    );
    try {
      return await go();
    } on ApiError catch (error) {
      if (error.status != 401 || used == null) rethrow;
      await _refresh(used);
      return go();
    }
  }

  /// One refresh at a time. Everybody else who finds the token spent waits for the same one.
  Future<void> _refresh(Tokens spent) {
    final running = _refreshing;
    if (running != null) return running;
    if (!identical(_tokens, spent) && _tokens != null) return Future.value();
    return _refreshing = _doRefresh(spent).whenComplete(() => _refreshing = null);
  }

  Future<void> _doRefresh(Tokens spent) async {
    try {
      final reply = await _once(
        'POST',
        '/api/app/token/refresh',
        body: {'refreshToken': spent.refresh, 'appVersion': appVersion},
      );
      await _save(Tokens.from(reply as Json));
    } on ApiError catch (error) {
      const ended = {'account_suspended', 'account_inactive', 'role_inactive', 'admin_not_allowed'};
      if (error.status == 401 || ended.contains(error.code)) {
        await _save(null);
        onSignedOut?.call(error);
      }
      rethrow;
    }
  }

  Future<dynamic> _once(
    String method,
    String path, {
    Map<String, String>? query,
    Object? body,
    Uint8List? bytes,
    String? contentType,
    http.MultipartFile Function()? file,
    bool raw = false,
    String? token,
  }) async {
    var uri = Uri.parse('$_base$path');
    if (_base.isEmpty) uri = Uri.base.resolveUri(uri);
    if (query != null && query.isNotEmpty) uri = uri.replace(queryParameters: query);

    final http.BaseRequest request;
    if (file != null) {
      request = http.MultipartRequest(method, uri)..files.add(file());
    } else {
      final plain = http.Request(method, uri);
      if (bytes != null) {
        plain.headers['content-type'] = contentType!;
        plain.bodyBytes = bytes;
      } else if (body != null) {
        plain.headers['content-type'] = 'application/json';
        plain.body = jsonEncode(body);
      }
      request = plain;
    }
    request.headers['accept'] = raw ? '*/*' : 'application/json';
    if (token != null) request.headers['authorization'] = 'Bearer $token';

    final http.Response response;
    try {
      response = await http.Response.fromStream(await _client.send(request).timeout(_timeout)).timeout(_timeout);
    } catch (_) {
      throw ApiError(0, 'offline', '');
    }

    if (response.statusCode >= 200 && response.statusCode < 300) {
      if (raw) return response.bodyBytes;
      try {
        return jsonDecode(utf8.decode(response.bodyBytes));
      } on FormatException {
        // A Wi-Fi sign-in page answering in the server's place.
        throw ApiError(0, 'offline', '');
      }
    }
    Json error = const {};
    try {
      final decoded = jsonDecode(utf8.decode(response.bodyBytes));
      if (decoded is Json) error = decoded;
    } on FormatException {
      // No JSON: the proxy in front of the server answered.
    }
    throw ApiError(
      response.statusCode,
      error['code']?.toString() ?? (response.statusCode == 429 ? 'rate_limited' : ''),
      error['error']?.toString() ?? '',
      retryAfter: int.tryParse(response.headers['retry-after'] ?? ''),
    );
  }
}
