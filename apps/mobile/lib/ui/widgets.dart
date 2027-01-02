import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import 'theme.dart';

Future<R?> go<R>(BuildContext context, Widget page) => Navigator.of(context).push<R>(MaterialPageRoute(builder: (_) => page));

void toast(BuildContext context, String text) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text), duration: const Duration(milliseconds: 2800)));
}

Future<bool> confirm(BuildContext context, {required String title, required String body, required String yes, bool danger = true}) async {
  final answer = await showModalBottomSheet<bool>(
    context: context,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
    builder: (context) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(title, style: T.title.copyWith(fontSize: 16, color: C.ink)),
            const SizedBox(height: 6),
            Text(body, style: T.body),
            const SizedBox(height: 20),
            AppButton(yes, danger: danger, onPressed: () => Navigator.pop(context, true)),
            const SizedBox(height: 4),
            TextButton(
              style: TextButton.styleFrom(minimumSize: const Size.fromHeight(46)),
              onPressed: () => Navigator.pop(context, false),
              child: Text(tr('Kembali', 'Back'), style: T.button),
            ),
          ],
        ),
      ),
    ),
  );
  return answer ?? false;
}

// ---- Page frame

class _Rings extends CustomPainter {
  const _Rings();

  @override
  void paint(Canvas canvas, Size size) {
    final glow = Rect.fromCircle(center: const Offset(40, -10), radius: 190);
    canvas.drawCircle(
      glow.center,
      190,
      Paint()..shader = const RadialGradient(colors: [Color(0x38FFFFFF), Color(0x00FFFFFF)]).createShader(glow),
    );
    final centre = Offset(size.width - 60, size.height - 30);
    Paint ring(double opacity, double width) => Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = width
      ..color = Colors.white.withValues(alpha: opacity);
    canvas
      ..drawCircle(centre, 125, ring(.14, 1))
      ..drawCircle(centre, 140, ring(.05, 30))
      ..drawCircle(centre, 171, ring(.03, 32));
  }

  @override
  bool shouldRepaint(_Rings old) => false;
}

/// The blue ground behind a header, or a whole screen.
class HeroGround extends StatelessWidget {
  const HeroGround({super.key, this.child, this.radius = 0});
  final Widget? child;
  final double radius;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      gradient: C.hero,
      borderRadius: BorderRadius.vertical(bottom: Radius.circular(radius)),
      boxShadow: radius == 0 ? null : const [BoxShadow(color: Color(0x38082B68), offset: Offset(0, 12), blurRadius: 26)],
    ),
    child: ClipRRect(
      borderRadius: BorderRadius.vertical(bottom: Radius.circular(radius)),
      child: CustomPaint(painter: const _Rings(), child: child ?? const SizedBox.expand()),
    ),
  );
}

/// A screen with the blue header, whose first card overlaps the header's lower edge.
class HeroPage extends StatelessWidget {
  const HeroPage({
    super.key,
    required this.title,
    this.subtitle,
    this.back = true,
    this.action,
    this.top,
    this.extra,
    required this.children,
    this.bottom,
    this.onRefresh,
    this.overlap = true,
    this.underNav = false,
  });

  final String title;
  final String? subtitle;
  final bool back;
  final Widget? action;

  /// Takes the place of the title row.
  final Widget? top;

  /// Below the title, still on the blue.
  final Widget? extra;
  final List<Widget> children;

  /// Stays at the foot of the screen.
  final Widget? bottom;
  final Future<void> Function()? onRefresh;
  final bool overlap;

  /// Leaves room for the tab bar.
  final bool underNav;

  static const _tail = 40.0;

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewPaddingOf(context);
    final header = Stack(
      clipBehavior: Clip.none,
      children: [
        const Positioned(left: 0, right: 0, top: 0, bottom: -_tail, child: HeroGround(radius: 32)),
        Padding(
          padding: EdgeInsets.fromLTRB(20, inset.top + 14, 20, 18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              top ??
                  ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 44),
                    child: Row(
                      children: [
                        if (back) ...[
                          RoundIcon(Icons.arrow_back_rounded, tr('Kembali', 'Back'), () => Navigator.maybePop(context)),
                          const SizedBox(width: 14),
                        ],
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Semantics(header: true, child: Text(title, style: T.title.copyWith(color: Colors.white))),
                              if (subtitle != null) ...[
                                const SizedBox(height: 2),
                                Text(subtitle!, style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
                              ],
                            ],
                          ),
                        ),
                        if (action != null) ...[const SizedBox(width: 10), action!],
                      ],
                    ),
                  ),
              if (extra != null) ...[const SizedBox(height: 14), extra!],
            ],
          ),
        ),
      ],
    );

    Widget list = ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(16, overlap ? 0 : _tail + 16, 16, underNav ? 112 + inset.bottom : 24 + (bottom == null ? inset.bottom : 0)),
      children: [
        for (final (i, child) in children.indexed) ...[if (i > 0) const SizedBox(height: 12), child],
      ],
    );
    if (onRefresh != null) list = RefreshIndicator(onRefresh: onRefresh!, child: list);

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: Column(
          children: [
            header,
            Expanded(child: _TopFade(child: list)),
            if (bottom != null)
              Padding(padding: EdgeInsets.fromLTRB(16, 8, 16, 16 + inset.bottom), child: bottom),
          ],
        ),
      ),
    );
  }
}

/// Lets content fade out under the header once it has been scrolled, instead of being cut.
class _TopFade extends StatefulWidget {
  const _TopFade({required this.child});
  final Widget child;

  @override
  State<_TopFade> createState() => _TopFadeState();
}

class _TopFadeState extends State<_TopFade> {
  final _strength = ValueNotifier<double>(0);

  @override
  void dispose() {
    _strength.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => NotificationListener<ScrollUpdateNotification>(
    onNotification: (note) {
      if (note.depth == 0 && note.metrics.axis == Axis.vertical) _strength.value = (note.metrics.pixels / 20).clamp(0, 1).toDouble();
      return false;
    },
    child: ValueListenableBuilder(
      valueListenable: _strength,
      child: widget.child,
      builder: (context, strength, child) => ShaderMask(
        blendMode: BlendMode.dstIn,
        shaderCallback: (box) => LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color.fromRGBO(0, 0, 0, 1 - strength), Colors.black],
          stops: [0, box.height <= 0 ? 0 : (22 / box.height).clamp(0, 1).toDouble()],
        ).createShader(box),
        child: child,
      ),
    ),
  );
}

class RoundIcon extends StatelessWidget {
  const RoundIcon(this.icon, this.label, this.onTap, {super.key, this.badge = 0});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  final int badge;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    enabled: onTap != null,
    excludeSemantics: true,
    child: Opacity(
      opacity: onTap == null ? .35 : 1,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Material(
            color: const Color(0x29FFFFFF),
            shape: const CircleBorder(side: BorderSide(color: Color(0x57FFFFFF))),
            clipBehavior: Clip.antiAlias,
            child: InkWell(onTap: onTap, child: SizedBox.square(dimension: 44, child: Icon(icon, size: 20, color: Colors.white))),
          ),
          if (badge > 0)
            Positioned(
              right: -2,
              top: -2,
              child: Container(
                constraints: const BoxConstraints(minWidth: 19),
                height: 19,
                alignment: Alignment.center,
                padding: const EdgeInsets.symmetric(horizontal: 5),
                decoration: BoxDecoration(color: C.red, borderRadius: BorderRadius.circular(99)),
                child: Text(badge > 99 ? '99+' : '$badge', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: Colors.white, height: 1)),
              ),
            ),
        ],
      ),
    ),
  );
}

/// A white pill on the blue header.
class HeaderPill extends StatelessWidget {
  const HeaderPill(this.label, this.onTap, {super.key, this.icon});
  final String label;
  final IconData? icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    borderRadius: BorderRadius.circular(99),
    elevation: 3,
    shadowColor: const Color(0x66082B68),
    child: InkWell(
      borderRadius: BorderRadius.circular(99),
      onTap: onTap,
      child: Container(
        constraints: const BoxConstraints(minHeight: 44),
        padding: EdgeInsets.fromLTRB(icon == null ? 18 : 12, 0, 16, 0),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[Icon(icon, size: 18, color: C.blue), const SizedBox(width: 4)],
            Text(label, style: T.button.copyWith(fontSize: 13, color: C.blue)),
          ],
        ),
      ),
    ),
  );
}

// ---- Cards and rows

class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.padding = const EdgeInsets.all(16), this.onTap, this.border = C.line, this.color = Colors.white});
  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Color border;
  final Color color;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), boxShadow: C.shadow),
    child: Material(
      color: color,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20), side: BorderSide(color: border)),
      clipBehavior: Clip.antiAlias,
      child: onTap == null
          ? Padding(padding: padding, child: child)
          : InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
    ),
  );
}

class Section extends StatelessWidget {
  const Section(this.title, this.rows, {super.key, this.trailing});
  final String title;
  final List<Widget> rows;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.fromLTRB(16, 15, 16, 6),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(children: [Expanded(child: Text(title, style: T.section)), ?trailing]),
        const SizedBox(height: 4),
        for (final (i, row) in rows.indexed) ...[if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair), row],
      ],
    ),
  );
}

class Tile extends StatelessWidget {
  const Tile(this.icon, {super.key, this.size = 40, this.danger = false});
  final IconData icon;
  final double size;
  final bool danger;

  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(color: danger ? C.redTint : C.tint, borderRadius: BorderRadius.circular(size * .32)),
    child: Icon(icon, size: size * .48, color: danger ? C.red : C.blue),
  );
}

class MenuRow extends StatelessWidget {
  const MenuRow(this.icon, this.title, this.detail, {super.key, this.onTap, this.trailing});
  final IconData icon;
  final String title;
  final String detail;
  final VoidCallback? onTap;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => InkWell(
    onTap: onTap,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 9),
      child: Row(
        children: [
          Tile(icon, size: 38),
          const SizedBox(width: 13),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [Text(title, style: T.row), Text(detail, style: T.small)],
            ),
          ),
          ?trailing,
          if (onTap != null) const Padding(padding: EdgeInsets.only(left: 6), child: Icon(Icons.chevron_right_rounded, size: 20, color: C.faint)),
        ],
      ),
    ),
  );
}

class Pair extends StatelessWidget {
  const Pair(this.label, this.value, {super.key, this.strong = false, this.danger = false, this.tight = false});
  final String label;
  final String value;
  final bool strong;
  final bool danger;
  final bool tight;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(vertical: tight ? 4 : 10),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(flex: 5, child: Text(label, style: strong ? T.row : T.small.copyWith(fontSize: 12.5))),
        const SizedBox(width: 12),
        Expanded(
          flex: 6,
          child: Text(value, textAlign: TextAlign.right, style: T.row.copyWith(fontSize: strong ? 13.5 : 12.5, color: danger ? C.red : C.ink)),
        ),
      ],
    ),
  );
}

enum Tone { blue, grey, red }

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.tone = Tone.blue});
  final String text;
  final Tone tone;

  @override
  Widget build(BuildContext context) {
    final (back, front) = switch (tone) {
      Tone.blue => (C.tint, C.blue),
      Tone.grey => (const Color(0xFFE8EDF3), const Color(0xFF45556E)),
      Tone.red => (C.redTint, C.red),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4.5),
      decoration: BoxDecoration(color: back, borderRadius: BorderRadius.circular(99)),
      child: Text(text, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600, color: front, height: 1.25)),
    );
  }
}

/// How a request stands, the same words and colours everywhere.
Tag statusTag(String status) => switch (status) {
  'pending' => Tag(tr('Menunggu', 'Waiting'), tone: Tone.grey),
  'approved' => Tag(tr('Lulus', 'Approved')),
  'paid' => Tag(tr('Dibayar', 'Paid')),
  'rejected' => Tag(tr('Ditolak', 'Rejected'), tone: Tone.red),
  'reverted' => Tag(tr('Dipulangkan', 'Sent back'), tone: Tone.grey),
  'cancelled' => Tag(tr('Dibatalkan', 'Cancelled'), tone: Tone.grey),
  _ => Tag(status, tone: Tone.grey),
};

class DayBox extends StatelessWidget {
  const DayBox(this.date, {super.key, this.month = false});
  final DateTime date;
  final bool month;

  @override
  Widget build(BuildContext context) => Container(
    width: 46,
    padding: const EdgeInsets.symmetric(vertical: 7),
    decoration: BoxDecoration(color: C.grey, borderRadius: BorderRadius.circular(13)),
    child: Column(
      children: [
        Text('${date.day}', style: T.row.copyWith(fontSize: 15, height: 1.15, fontWeight: FontWeight.w700)),
        Text(month ? monthShort(date) : dayShort(date.weekday), style: T.small.copyWith(fontSize: 11, height: 1.2)),
      ],
    ),
  );
}

// ---- Buttons and inputs

class AppButton extends StatelessWidget {
  const AppButton(this.label, {super.key, this.icon, this.onPressed, this.busy = false, this.danger = false, this.quiet = false});
  final String label;
  final IconData? icon;
  final VoidCallback? onPressed;
  final bool busy;
  final bool danger;

  /// A white button with a blue outline, for the second choice on a screen.
  final bool quiet;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !busy;
    final front = quiet ? (danger ? C.red : C.blue) : (danger ? C.red : Colors.white);
    final plain = quiet || danger;
    return Opacity(
      opacity: enabled || busy ? 1 : .5,
      child: DecoratedBox(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(14),
          gradient: plain ? null : C.button,
          color: plain ? (quiet ? Colors.white : C.redTint) : null,
          border: quiet ? Border.all(color: danger ? const Color(0xFFF0B9C4) : const Color(0xFFB7CEF0)) : null,
          boxShadow: plain || !enabled ? null : C.buttonShadow,
        ),
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: enabled ? onPressed : null,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48, minWidth: double.infinity),
              child: Center(
                heightFactor: 1,
                child: busy
                    ? SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.2, color: front))
                    : Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            if (icon != null) ...[Icon(icon, size: 18, color: front), const SizedBox(width: 8)],
                            Flexible(child: Text(label, textAlign: TextAlign.center, style: T.button.copyWith(color: front))),
                          ],
                        ),
                      ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class Field extends StatelessWidget {
  const Field(this.label, {super.key, this.controller, this.hint, this.keyboard, this.lines = 1, this.max, this.obscure = false, this.suffix, this.prefix, this.validator, this.autofill, this.action, this.onChanged, this.onSubmitted, this.formatters});
  final String label;
  final TextEditingController? controller;
  final String? hint;
  final TextInputType? keyboard;
  final int lines;
  final int? max;
  final bool obscure;
  final Widget? suffix;
  final IconData? prefix;
  final String? Function(String value)? validator;
  final Iterable<String>? autofill;
  final TextInputAction? action;
  final ValueChanged<String>? onChanged;
  final ValueChanged<String>? onSubmitted;
  final List<TextInputFormatter>? formatters;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      ExcludeSemantics(child: Text(label, style: T.label)),
      const SizedBox(height: 6),
      Semantics(
        label: label,
        child: TextFormField(
          controller: controller,
          keyboardType: keyboard,
          obscureText: obscure,
          minLines: lines,
          maxLines: obscure ? 1 : (lines == 1 ? 1 : lines + 3),
          maxLength: max,
          autofillHints: autofill,
          textInputAction: action,
          onChanged: onChanged,
          onFieldSubmitted: onSubmitted,
          inputFormatters: formatters,
          autocorrect: !obscure && keyboard != TextInputType.emailAddress,
          enableSuggestions: !obscure,
          validator: validator == null ? null : (value) => validator!(value ?? ''),
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, letterSpacing: 0, color: C.ink),
          decoration: InputDecoration(
            hintText: hint,
            counterText: '',
            suffixIcon: suffix,
            prefixIcon: prefix == null ? null : Icon(prefix, size: 19, color: C.muted),
          ),
        ),
      ),
    ],
  );
}

/// Looks like a field, opens something instead of a keyboard.
class PickField extends StatelessWidget {
  const PickField(this.label, this.value, this.onTap, {super.key, this.icon = Icons.calendar_today_rounded});
  final String label;
  final String value;
  final VoidCallback? onTap;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      ExcludeSemantics(child: Text(label, style: T.label)),
      const SizedBox(height: 6),
      Semantics(
        button: true,
        label: label,
        child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(13), side: const BorderSide(color: Color(0xFFCBD9EA))),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
            child: Row(
              children: [
                Expanded(child: Text(value, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500, letterSpacing: 0, color: C.ink))),
                Icon(icon, size: 17, color: C.muted),
              ],
            ),
          ),
        ),
        ),
      ),
    ],
  );
}

Future<DateTime?> pickDate(BuildContext context, DateTime value, {required DateTime first, required DateTime last}) => showDatePicker(
  context: context,
  initialDate: value.isBefore(first) ? first : (value.isAfter(last) ? last : value),
  firstDate: first,
  lastDate: last,
);

/// A choice from a list, as a sheet from the foot of the screen.
Future<V?> pickOne<V>(BuildContext context, String title, List<(V, String)> options, V? chosen) => showModalBottomSheet<V>(
  context: context,
  backgroundColor: Colors.white,
  isScrollControlled: true,
  shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(28))),
  builder: (context) => SafeArea(
    child: ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .7),
      child: ListView(
        shrinkWrap: true,
        padding: const EdgeInsets.fromLTRB(20, 22, 20, 12),
        children: [
          Text(title, style: T.section.copyWith(fontSize: 15)),
          const SizedBox(height: 6),
          for (final (value, label) in options)
            InkWell(
              onTap: () => Navigator.pop(context, value),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 14),
                child: Row(
                  children: [
                    Expanded(child: Text(label, style: T.row)),
                    if (value == chosen) const Icon(Icons.check_rounded, size: 20, color: C.blue),
                  ],
                ),
              ),
            ),
        ],
      ),
    ),
  ),
);

class Segments<V> extends StatelessWidget {
  const Segments(this.options, this.value, this.onChanged, {super.key});
  final List<(V, String, IconData?)> options;
  final V value;
  final ValueChanged<V> onChanged;

  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.all(4),
    child: Row(
      children: [
        for (final (key, label, icon) in options)
          Expanded(
            child: Semantics(
              button: true,
              selected: key == value,
              child: GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => onChanged(key),
                child: AnimatedContainer(
                  duration: const Duration(milliseconds: 180),
                  height: 42,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    gradient: key == value ? C.button : null,
                    borderRadius: BorderRadius.circular(15),
                  ),
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      child: Row(
                        children: [
                          if (icon != null) ...[Icon(icon, size: 16, color: key == value ? Colors.white : C.body), const SizedBox(width: 6)],
                          Text(label, style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: key == value ? Colors.white : C.body)),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    ),
  );
}

/// Previous and next month (or week) on the blue header.
class Stepper2 extends StatelessWidget {
  const Stepper2(this.label, this.onBack, this.onForward, {super.key});
  final String label;
  final VoidCallback? onBack;
  final VoidCallback? onForward;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      RoundIcon(Icons.chevron_left_rounded, tr('Sebelumnya', 'Previous'), onBack),
      Expanded(
        child: Text(label, textAlign: TextAlign.center, style: T.row.copyWith(fontSize: 14, color: Colors.white)),
      ),
      RoundIcon(Icons.chevron_right_rounded, tr('Seterusnya', 'Next'), onForward),
    ],
  );
}

/// Figures side by side on the blue header.
class HeroFigures extends StatelessWidget {
  const HeroFigures(this.figures, {super.key});
  final List<(String, String)> figures;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (final (value, label) in figures)
        Expanded(
          child: Column(
            children: [
              FittedBox(fit: BoxFit.scaleDown, child: Text(value, style: T.figure.copyWith(fontSize: 18, color: Colors.white, letterSpacing: -.3))),
              const SizedBox(height: 1),
              Text(label, textAlign: TextAlign.center, style: T.small.copyWith(fontSize: 11.5, color: const Color(0xFFD3E2F8))),
            ],
          ),
        ),
    ],
  );
}

// ---- Loading, empty and failed

class Notice extends StatelessWidget {
  const Notice(this.icon, this.title, this.body, {super.key, this.action, this.onAction});
  final IconData icon;
  final String title;
  final String body;
  final String? action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Panel(
    padding: const EdgeInsets.fromLTRB(20, 28, 20, 24),
    child: Column(
      children: [
        Tile(icon, size: 52),
        const SizedBox(height: 14),
        Text(title, textAlign: TextAlign.center, style: T.section),
        const SizedBox(height: 4),
        Text(body, textAlign: TextAlign.center, style: T.small.copyWith(fontSize: 12.5)),
        if (action != null) ...[const SizedBox(height: 18), AppButton(action!, quiet: true, onPressed: onAction)],
      ],
    ),
  );
}

class Loading extends StatelessWidget {
  const Loading({super.key});

  @override
  Widget build(BuildContext context) => const Panel(
    padding: EdgeInsets.symmetric(vertical: 44),
    child: Center(child: SizedBox.square(dimension: 26, child: CircularProgressIndicator(strokeWidth: 2.6))),
  );
}

/// Reads from the server for a screen, and reads again when asked or when something changed.
///
/// The last good answer stays on screen while a new one is fetched.
mixin Reads<W extends StatefulWidget, D> on State<W> {
  D? data;
  ApiError? error;
  int _run = 0;
  ValueNotifier<int>? _changes;

  Api get api => AppScope.read(context).api;

  Future<D> fetch();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Also rebuilds the screen when the language changes.
    AppScope.of(context);
    if (_changes == null) {
      _changes = AppScope.read(context).changes..addListener(reload);
      reload();
    }
  }

  @override
  void dispose() {
    _changes?.removeListener(reload);
    super.dispose();
  }

  Future<void> reload() async {
    if (!mounted || !AppScope.read(context).signedIn) return;
    final run = ++_run;
    try {
      final fresh = await fetch();
      if (mounted && run == _run) {
        setState(() {
          data = fresh;
          error = null;
        });
      }
    } on ApiError catch (failure) {
      if (mounted && run == _run) setState(() => error = failure);
    }
  }

  /// Something new to read: what is on screen no longer answers it.
  void restart() {
    setState(() {
      data = null;
      error = null;
    });
    reload();
  }

  List<Widget> view(List<Widget> Function(D data) build) {
    final ready = data;
    final failure = error;
    return [
      if (ready == null && failure == null) const Loading(),
      if (failure != null && ready != null)
        Panel(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
          child: Row(
            children: [
              const Icon(Icons.cloud_off_rounded, size: 18, color: C.muted),
              const SizedBox(width: 10),
              Expanded(child: Text(failure.message, style: T.small)),
            ],
          ),
        ),
      if (failure != null && ready == null)
        Notice(
          failure.offline ? Icons.cloud_off_rounded : Icons.error_outline_rounded,
          tr('Tidak dapat dibaca', 'Could not load'),
          failure.message,
          action: tr('Cuba lagi', 'Try again'),
          onAction: restart,
        ),
      if (ready != null) ...build(ready),
    ];
  }
}

/// Sends something, with a busy flag and the error shown to the person.
mixin Sends<W extends StatefulWidget> on State<W> {
  bool busy = false;

  Future<R?> sending<R>(Future<R> Function() work) async {
    if (busy) return null;
    FocusManager.instance.primaryFocus?.unfocus();
    setState(() => busy = true);
    try {
      return await work();
    } on ApiError catch (error) {
      if (mounted) toast(context, error.message);
      return null;
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }
}

/// What a finished action leaves on screen.
class DonePage extends StatelessWidget {
  const DonePage({super.key, required this.title, required this.body, this.rows = const [], this.notes = const [], this.actions = const []});
  final String title;
  final String body;
  final List<(String, String)> rows;
  final List<String> notes;
  final List<Widget> actions;

  @override
  Widget build(BuildContext context) {
    final inset = MediaQuery.viewPaddingOf(context);
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        body: HeroGround(
          child: LayoutBuilder(
            builder: (context, box) => SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(20, inset.top + 24, 20, inset.bottom + 20),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: box.maxHeight - inset.vertical - 44),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const SizedBox.shrink(),
                    Column(
                      children: [
                        TweenAnimationBuilder<double>(
                          tween: Tween(begin: .6, end: 1),
                          duration: const Duration(milliseconds: 420),
                          curve: Curves.easeOutBack,
                          builder: (context, scale, child) => Transform.scale(scale: scale, child: child),
                          child: Container(
                            width: 104,
                            height: 104,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              color: const Color(0x1FFFFFFF),
                              border: Border.all(color: const Color(0xFF8DB8F5), width: 4),
                            ),
                            child: const Icon(Icons.check_rounded, size: 56, color: Colors.white),
                          ),
                        ),
                        const SizedBox(height: 24),
                        Text(title, textAlign: TextAlign.center, style: T.title.copyWith(fontSize: 21, color: Colors.white)),
                        const SizedBox(height: 6),
                        Text(body, textAlign: TextAlign.center, style: T.body.copyWith(color: const Color(0xFFD3E2F8))),
                        const SizedBox(height: 28),
                      ],
                    ),
                    Panel(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          for (final (label, value) in rows) Pair(label, value, tight: true),
                          if (rows.isNotEmpty) const SizedBox(height: 12),
                          for (final note in notes)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(Icons.info_outline_rounded, size: 17, color: C.blue),
                                  const SizedBox(width: 8),
                                  Expanded(child: Text(note, style: T.small.copyWith(color: C.body))),
                                ],
                              ),
                            ),
                          for (final (i, action) in actions.indexed) ...[if (i > 0) const SizedBox(height: 10), action],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
