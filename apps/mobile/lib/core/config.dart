import 'package:flutter/foundation.dart';

/// The server this build talks to. Set at build time:
/// `flutter build apk --dart-define=PINTAMS_SERVER=https://...`
const _server = String.fromEnvironment(
  'PINTAMS_SERVER',
  defaultValue: 'https://attendance.maximumbuilders.my',
);

/// Empty in a browser test build, where the page and the API share an address.
String get serverBase => kIsWeb && _server == 'same-origin' ? '' : _server;

const appVersion = '1.0.0';

bool get isIos => defaultTargetPlatform == TargetPlatform.iOS;
String get platformName => isIos ? 'ios' : 'android';

/// One build for every organisation: the person's email decides which one they belong to.
String get clientId => isIos ? 'pintams-ios' : 'pintams-android';
