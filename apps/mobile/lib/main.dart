import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import 'core/app.dart';
import 'core/i18n.dart';
import 'core/store.dart';
import 'screens/gate.dart';
import 'ui/theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  unawaited(SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]));
  final app = AppState(SecureStore());
  runApp(PinTams(app));
  unawaited(app.start());
}

class PinTams extends StatelessWidget {
  const PinTams(this.app, {super.key});
  final AppState app;

  @override
  Widget build(BuildContext context) => AppScope(
    app: app,
    child: Builder(
      builder: (context) {
        AppScope.of(context);
        return MaterialApp(
          title: 'Pin TAMs',
          debugShowCheckedModeBanner: false,
          theme: appTheme(),
          locale: Locale(lang.name),
          supportedLocales: const [Locale('ms'), Locale('en'), Locale('zh')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          // Large system text is honoured up to the size the screens still hold.
          builder: (context, child) => MediaQuery.withClampedTextScaling(maxScaleFactor: 1.4, child: child!),
          home: const Gate(),
        );
      },
    ),
  );
}
