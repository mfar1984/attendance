import 'package:material_ui/material_ui.dart';

/// One blue, one red for what is serious, and greys. Nothing else.
abstract final class C {
  static const blue = Color(0xFF1559C5);
  static const ink = Color(0xFF10203F);
  static const body = Color(0xFF33445E);
  static const muted = Color(0xFF5B6B82);
  static const faint = Color(0xFF8FA3BD);
  static const line = Color(0xFFDFE8F3);
  static const hair = Color(0xFFEAF0F7);
  static const tint = Color(0xFFE3EEFE);
  static const grey = Color(0xFFEEF2F7);
  static const page = Color(0xFFEDF4FB);
  static const red = Color(0xFFBE123C);
  static const redTint = Color(0xFFFFE4E9);

  static const button = LinearGradient(
    begin: Alignment(-.8, -1),
    end: Alignment(.8, 1),
    colors: [Color(0xFF2A6FE2), Color(0xFF0D3D8F)],
  );
  static const hero = LinearGradient(
    begin: Alignment(-.7, -1),
    end: Alignment(.7, 1),
    colors: [Color(0xFF2B76EA), Color(0xFF1450B4), Color(0xFF0A3277)],
    stops: [0, .48, 1],
  );
  static const shadow = [
    BoxShadow(color: Color(0x0D143A6B), offset: Offset(0, 2), blurRadius: 5),
    BoxShadow(color: Color(0x1A143A6B), offset: Offset(0, 10), blurRadius: 24),
  ];
  static const buttonShadow = [BoxShadow(color: Color(0x470D3D8F), offset: Offset(0, 8), blurRadius: 16)];
}

/// Text styles by what they are for. Sizes live here and nowhere else.
abstract final class T {
  static const _tab = [FontFeature.tabularFigures()];
  static const title = TextStyle(fontSize: 17.5, fontWeight: FontWeight.w700, letterSpacing: -.3, height: 1.2);
  static const section = TextStyle(fontSize: 14, fontWeight: FontWeight.w700, letterSpacing: -.1, color: C.ink);
  static const row = TextStyle(fontSize: 13.5, fontWeight: FontWeight.w600, color: C.ink, height: 1.3, fontFeatures: _tab);
  static const body = TextStyle(fontSize: 13, fontWeight: FontWeight.w400, color: C.body, height: 1.5);
  static const small = TextStyle(fontSize: 12, fontWeight: FontWeight.w400, color: C.muted, height: 1.4, fontFeatures: _tab);
  static const label = TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: C.body);
  static const button = TextStyle(fontSize: 14, fontWeight: FontWeight.w600, letterSpacing: 0);
  static const figure = TextStyle(fontSize: 26, fontWeight: FontWeight.w700, letterSpacing: -.6, height: 1.15, fontFeatures: _tab);
  static const clock = TextStyle(fontSize: 34, fontWeight: FontWeight.w700, letterSpacing: -.8, height: 1.1, fontFeatures: _tab);
}

ThemeData appTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: C.blue).copyWith(
    primary: C.blue,
    onPrimary: Colors.white,
    surface: Colors.white,
    onSurface: C.ink,
    error: C.red,
  );
  OutlineInputBorder border(Color color, [double width = 1]) =>
      OutlineInputBorder(borderRadius: BorderRadius.circular(13), borderSide: BorderSide(color: color, width: width));
  return ThemeData(
    colorScheme: scheme,
    fontFamily: 'Plus Jakarta Sans',
    scaffoldBackgroundColor: C.page,
    textTheme: TextTheme(bodyMedium: T.body.copyWith(letterSpacing: 0), bodyLarge: const TextStyle(fontSize: 14, letterSpacing: 0, color: C.ink)),
    splashFactory: InkSparkle.splashFactory,
    inputDecorationTheme: InputDecorationTheme(
      isDense: true,
      filled: true,
      hoverColor: Colors.transparent,
      fillColor: Colors.white,
      hintStyle: const TextStyle(fontSize: 14, color: C.faint, fontWeight: FontWeight.w400, letterSpacing: 0),
      errorStyle: const TextStyle(fontSize: 12, letterSpacing: 0, color: C.red),
      errorMaxLines: 3,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      enabledBorder: border(const Color(0xFFCBD9EA)),
      focusedBorder: border(C.blue, 1.5),
      errorBorder: border(C.red),
      focusedErrorBorder: border(C.red, 1.5),
    ),
    datePickerTheme: DatePickerThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      headerHeadlineStyle: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, letterSpacing: -.4),
      dividerColor: C.hair,
    ),
    switchTheme: SwitchThemeData(
      trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
      trackColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? C.blue : const Color(0xFFCBD9EA)),
      thumbColor: const WidgetStatePropertyAll(Colors.white),
    ),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      // Above the tab bar and the button at the foot of a screen, so neither is covered.
      insetPadding: const EdgeInsets.fromLTRB(16, 0, 16, 104),
      backgroundColor: const Color(0xFF0C2C63),
      contentTextStyle: const TextStyle(fontFamily: 'Plus Jakarta Sans', fontSize: 13, fontWeight: FontWeight.w500, color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
  );
}
