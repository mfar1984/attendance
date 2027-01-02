import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:local_auth/local_auth.dart';

import 'api.dart';
import 'i18n.dart';
import 'punches.dart';
import 'store.dart';

/// Who is signed in, what they chose, and what is waiting to be sent.
class AppState extends ChangeNotifier with WidgetsBindingObserver {
  AppState(this.store, {Api? api, LocalAuthentication? auth}) : api = api ?? Api(store), _auth = auth ?? LocalAuthentication() {
    punches = PunchQueue(this.api, store);
    this.api.onSignedOut = _ended;
  }

  final Store store;
  final Api api;
  final LocalAuthentication _auth;
  late final PunchQueue punches;

  /// Away from the app for longer than this, and it asks for the fingerprint again.
  static const lockAfter = Duration(minutes: 5);

  bool ready = false;
  bool welcomed = false;
  bool locked = false;
  bool biometric = false;
  Json? user;

  /// Goes up whenever something was sent or changed, so open screens read again.
  final ValueNotifier<int> changes = ValueNotifier(0);

  /// Why the person was signed out, shown once on the sign-in page.
  ApiError? endedBecause;

  DateTime? _leftAt;
  Timer? _retry;
  int _failures = 0;

  bool get signedIn => api.signedIn && user != null;
  String get firstName => (user?['fullName'] as String? ?? '').split(' ').first;

  Future<void> start() async {
    WidgetsBinding.instance.addObserver(this);
    setLanguageCode(await store.read('lang'));
    welcomed = await store.read('welcomed') == '1';
    biometric = await store.read('biometric') == '1';
    final saved = await store.readJson('user');
    await api.load();
    if (saved is Json && api.signedIn) {
      user = saved;
      locked = biometric;
      await punches.open('${saved['staffId']}');
    }
    ready = true;
    notifyListeners();
    unawaited(sendWaiting());
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _retry?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      _leftAt = DateTime.now();
      _retry?.cancel();
    } else if (state == AppLifecycleState.resumed) {
      final left = _leftAt;
      _leftAt = null;
      if (left != null && signedIn) {
        if (biometric && DateTime.now().difference(left) > lockAfter) {
          locked = true;
          notifyListeners();
        }
        changes.value++;
      }
      _failures = 0;
      unawaited(sendWaiting());
    }
  }

  Future<String> installationId() async {
    final saved = await store.read('installationId');
    if (saved != null) return saved;
    final made = newUuid();
    await store.write('installationId', made);
    return made;
  }

  Future<void> signIn(String email, String password) async {
    final signed = await api.signIn(email: email, password: password, installationId: await installationId());
    await store.writeJson('user', signed);
    user = signed;
    endedBecause = null;
    locked = false;
    await punches.open('${signed['staffId']}');
    notifyListeners();
    unawaited(sendWaiting());
  }

  Future<void> signOut() async {
    await api.signOut();
    await _forget();
  }

  /// Signs out this phone only after the server has already ended its tokens.
  void _ended(ApiError reason) {
    endedBecause = reason;
    unawaited(_forget());
  }

  Future<void> _forget() async {
    _retry?.cancel();
    user = null;
    locked = false;
    await store.write('user', null);
    // The punches stay stored under their owner and are sent when that person signs in again.
    await punches.open(null);
    notifyListeners();
  }

  void finishWelcome() {
    welcomed = true;
    unawaited(store.write('welcomed', '1'));
    notifyListeners();
  }

  Future<void> setLanguage(Lang value) async {
    lang = value;
    await store.write('lang', value.name);
    notifyListeners();
  }

  // ---- Fingerprint

  Future<bool> canUseBiometric() async {
    try {
      return await _auth.isDeviceSupported();
    } catch (_) {
      return false;
    }
  }

  Future<bool> _confirm() async {
    try {
      return await _auth.authenticate(localizedReason: tr('Sahkan diri untuk buka aplikasi', 'Confirm it is you to open the app'));
    } catch (_) {
      return false;
    }
  }

  Future<bool> setBiometric(bool on) async {
    if (on && !await _confirm()) return false;
    biometric = on;
    await store.write('biometric', on ? '1' : null);
    notifyListeners();
    return true;
  }

  Future<bool> unlock() async {
    if (!await _confirm()) return false;
    locked = false;
    notifyListeners();
    return true;
  }

  // ---- Sending

  /// Sends waiting punches, and keeps trying at growing intervals while the app is open.
  Future<ApiError?> sendWaiting() async {
    _retry?.cancel();
    if (!signedIn || punches.waiting.isEmpty) return null;
    final before = punches.waiting.length;
    final error = await punches.flush();
    if (punches.waiting.length != before) changed();
    if (error != null && error.temporary) {
      _failures++;
      final seconds = math.max(error.retryAfter ?? 0, math.min(600, 15 * math.pow(2, math.min(_failures, 6)).toInt()));
      _retry = Timer(Duration(seconds: seconds), sendWaiting);
    } else {
      _failures = 0;
    }
    return error;
  }

  void changed() => changes.value++;
}

/// The app state, for every screen below it.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState app, required super.child}) : super(notifier: app);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
