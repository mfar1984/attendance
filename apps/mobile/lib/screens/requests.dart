import 'dart:async';

import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/app.dart';
import '../core/i18n.dart';
import '../core/photos.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

/// One of the person's own applications, whichever kind it is.
class Ask {
  Ask(this.kind, this.row);
  final String kind;
  final Json row;

  String get status => row['status'] as String;
  DateTime get made => DateTime.parse(row['createdAt'] as String);
  DateTime get from => parseDay((row['fromDate'] ?? row['workDate'] ?? row['incurredOn']) as String);

  IconData get icon => switch (kind) {
    'leave' => Icons.event_available_outlined,
    'overtime' => Icons.more_time_rounded,
    _ => Icons.receipt_long_outlined,
  };
  String get title => switch (kind) {
    'leave' => row['typeName'] as String,
    'overtime' => row['task'] as String,
    _ => row['typeName'] as String,
  };
  String get detail => switch (kind) {
    'leave' => '${dateRange(from, parseDay(row['toDate'] as String))}, ${days(row['days'] as num)}',
    'overtime' => '${dateShort(from)}, ${tr('{t} jam', '{t} hours', {'t': hours(row['requestedMinutes'] as num)})}',
    _ => '${dateShort(from)}, ${money(row['amount'] as num)}',
  };
}

Future<List<Ask>> readAsks(Api api) async {
  final reply = await api.get('/api/saya/permohonan') as Json;
  return [
    for (final (kind, key) in const [('leave', 'leave'), ('overtime', 'overtime'), ('claim', 'claims')])
      for (final row in (reply[key] as List).cast<Json>()) Ask(kind, row),
  ]..sort((a, b) => b.made.compareTo(a.made));
}

class AskRow extends StatelessWidget {
  const AskRow(this.ask, {super.key});
  final Ask ask;

  @override
  Widget build(BuildContext context) => InkWell(
    onTap: () => go(context, AskPage(ask)),
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Row(
        children: [
          Tile(ask.icon, size: 38),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [Text(ask.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: T.row), Text(ask.detail, style: T.small)],
            ),
          ),
          const SizedBox(width: 8),
          statusTag(ask.status),
        ],
      ),
    ),
  );
}

Widget askList(List<Ask> asks) => Panel(
  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
  child: Column(
    children: [
      for (final (i, ask) in asks.indexed) ...[if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair), AskRow(ask)],
    ],
  ),
);

/// The Apply tab: every application, and a way to start each kind.
class Requests extends StatefulWidget {
  const Requests({super.key, this.tab = false});
  final bool tab;

  @override
  State<Requests> createState() => _RequestsState();
}

class _RequestsState extends State<Requests> with Reads<Requests, List<Ask>> {
  String _filter = 'all';

  @override
  Future<List<Ask>> fetch() => readAsks(api);

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Permohonan saya', 'My applications'),
    subtitle: data == null ? null : tr('{n} menunggu keputusan', '{n} waiting for a decision', {'n': data!.where((ask) => ask.status == 'pending').length}),
    back: !widget.tab,
    underNav: widget.tab,
    onRefresh: reload,
    children: [
      Panel(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 14),
        child: Row(
          children: [
            _start(context, Icons.event_available_outlined, tr('Mohon cuti', 'Apply for leave'), const LeaveForm()),
            _start(context, Icons.more_time_rounded, tr('Mohon OT', 'Apply for OT'), const OvertimeForm()),
            _start(context, Icons.receipt_long_outlined, tr('Buat tuntutan', 'Make a claim'), const ClaimForm()),
          ],
        ),
      ),
      Segments(
        [('all', tr('Semua', 'All'), null), ('leave', tr('Cuti', 'Leave'), null), ('overtime', tr('OT', 'OT'), null), ('claim', tr('Tuntutan', 'Claims'), null)],
        _filter,
        (value) => setState(() => _filter = value),
      ),
      ...view((asks) {
        final shown = asks.where((ask) => _filter == 'all' || ask.kind == _filter).toList();
        return [
          if (shown.isEmpty)
            Notice(Icons.inbox_outlined, tr('Belum ada permohonan', 'No applications yet'), tr('Pilih satu di atas untuk bermula.', 'Choose one above to start.'))
          else
            askList(shown),
        ];
      }),
    ],
  );

  Widget _start(BuildContext context, IconData icon, String label, Widget page) => Expanded(
    child: InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () => go(context, page),
      child: Column(
        children: [Tile(icon, size: 46), const SizedBox(height: 6), Text(label, textAlign: TextAlign.center, style: T.label.copyWith(fontSize: 11.5))],
      ),
    ),
  );
}

/// How one application stands, and what can still be done about it.
class AskPage extends StatefulWidget {
  const AskPage(this.ask, {super.key});
  final Ask ask;

  @override
  State<AskPage> createState() => _AskPageState();
}

class _AskPageState extends State<AskPage> with Reads<AskPage, ({Ask ask, Json? claim})>, Sends {
  @override
  Future<({Ask ask, Json? claim})> fetch() async {
    final id = widget.ask.row['id'];
    final asks = await readAsks(api);
    final fresh = asks.where((ask) => ask.kind == widget.ask.kind && ask.row['id'] == id).firstOrNull ?? widget.ask;
    return (ask: fresh, claim: fresh.kind == 'claim' ? await api.get('/api/saya/tuntutan/$id') as Json : null);
  }

  String get _path => switch (widget.ask.kind) {
    'leave' => '/api/saya/cuti',
    'overtime' => '/api/saya/lebih-masa',
    _ => '/api/saya/tuntutan',
  };

  Future<void> _cancel() async {
    final sure = await confirm(
      context,
      title: tr('Batalkan permohonan ini?', 'Cancel this application?'),
      body: tr('Ia tidak akan dihantar untuk kelulusan lagi.', 'It will no longer go for approval.'),
      yes: tr('Batalkan permohonan', 'Cancel application'),
    );
    if (!sure || !mounted) return;
    await sending(() async {
      final app = AppScope.read(context);
      await app.api.post('$_path/${widget.ask.row['id']}/batal');
      if (!mounted) return;
      toast(context, tr('Permohonan dibatalkan', 'Application cancelled'));
      app.changed();
    });
  }

  Future<void> _attach(String path) async {
    final photo = await choosePhoto(context);
    if (photo == null || !mounted) return;
    await sending(() async {
      final app = AppScope.read(context);
      await sendPhoto(app.api, path, photo);
      if (!mounted) return;
      toast(context, tr('Gambar dimuat naik', 'Photo uploaded'));
      app.changed();
    });
  }

  @override
  Widget build(BuildContext context) => HeroPage(
    title: switch (widget.ask.kind) {
      'leave' => tr('Permohonan cuti', 'Leave application'),
      'overtime' => tr('Permohonan OT', 'Overtime application'),
      _ => tr('Tuntutan', 'Claim'),
    },
    subtitle: widget.ask.row['requestNo'] as String?,
    onRefresh: reload,
    bottom: data?.ask.status == 'pending' ? AppButton(tr('Batalkan permohonan', 'Cancel application'), quiet: true, danger: true, busy: busy, onPressed: _cancel) : null,
    children: view((data) {
      final ask = data.ask;
      final row = ask.row;
      final claim = data.claim;
      final note = row['decisionNote'] as String?;
      return [
        Section(ask.title, trailing: statusTag(ask.status), [
          if (ask.kind == 'leave') ...[
            Pair(tr('Tarikh', 'Date'), dateRange(ask.from, parseDay(row['toDate'] as String))),
            Pair(tr('Tempoh', 'Duration'), days(row['days'] as num)),
            if (row['halfDay'] != null) Pair(tr('Separuh hari', 'Half day'), row['halfDay'] == 'am' ? tr('Pagi', 'Morning') : tr('Petang', 'Afternoon')),
            if ((row['reason'] as String? ?? '').isNotEmpty) Pair(tr('Sebab', 'Reason'), row['reason'] as String),
          ],
          if (ask.kind == 'overtime') ...[
            Pair(tr('Tarikh', 'Date'), dateText(ask.from)),
            Pair(tr('Jam', 'Hours'), hours(row['requestedMinutes'] as num)),
            Pair(tr('Anggaran bayaran', 'Estimated pay'), money(row['amount'] as num)),
          ],
          if (ask.kind == 'claim') ...[
            Pair(tr('Tarikh', 'Date'), dateText(ask.from)),
            Pair(tr('Jumlah dituntut', 'Amount claimed'), money(row['amount'] as num)),
            if (ask.status == 'approved' || ask.status == 'paid') Pair(tr('Jumlah diluluskan', 'Amount approved'), money((row['approvedAmount'] ?? row['amount']) as num)),
            if (claim != null) Pair(tr('Keterangan', 'Description'), claim['description'] as String),
          ],
          Pair(tr('Dihantar', 'Sent'), dateText(ask.made.toLocal())),
        ]),
        if (note != null && note.isNotEmpty)
          Section(tr('Catatan keputusan', 'Decision note'), [Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(note, style: T.body))]),
        if (ask.kind == 'leave' && (row['requiresDocument'] == true || row['hasDocument'] == true))
          Panel(
            child: Column(
              children: [
                MenuRow(
                  Icons.description_outlined,
                  tr('Dokumen sokongan', 'Supporting document'),
                  row['hasDocument'] == true ? tr('Sudah dilampirkan', 'Attached') : tr('Perlu dilampirkan', 'Needs to be attached'),
                ),
                if (ask.status == 'pending') ...[
                  const SizedBox(height: 8),
                  AppButton(
                    row['hasDocument'] == true ? tr('Ganti gambar', 'Replace the photo') : tr('Ambil gambar', 'Take a photo'),
                    icon: Icons.photo_camera_outlined,
                    quiet: true,
                    busy: busy,
                    onPressed: () => _attach('/api/saya/cuti/${row['id']}/dokumen'),
                  ),
                ],
              ],
            ),
          ),
        if (claim != null && (claim['items'] as List).isNotEmpty)
          Section(tr('Butiran', 'Items'), [
            for (final item in (claim['items'] as List).cast<Json>())
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(item['description'] as String, style: T.row),
                          Text(
                            [
                              dateShort(parseDay(item['incurredOn'] as String)),
                              if (item['quantity'] != null) '${plain(item['quantity'] as num)} ${claim['unitLabel'] ?? ''}'.trim(),
                              if (item['hasReceipt'] == true) tr('ada resit', 'receipt attached') else if (claim['receiptRequired'] == true) tr('tiada resit', 'no receipt'),
                            ].join(', '),
                            style: T.small,
                          ),
                        ],
                      ),
                    ),
                    Text(money(item['amount'] as num), style: T.row),
                    if (ask.status == 'pending')
                      IconButton(
                        tooltip: tr('Lampirkan resit', 'Attach a receipt'),
                        onPressed: busy ? null : () => _attach('/api/saya/tuntutan/baris/${item['id']}/resit'),
                        icon: Icon(item['hasReceipt'] == true ? Icons.task_outlined : Icons.add_a_photo_outlined, size: 20, color: C.blue),
                      ),
                  ],
                ),
              ),
          ]),
      ];
    }),
  );
}

// ---- Photos

Future<Uint8List?> choosePhoto(BuildContext context) async {
  final camera = await pickOne(context, tr('Lampirkan gambar', 'Attach a photo'), [
    (true, tr('Ambil gambar', 'Take a photo')),
    (false, tr('Pilih dari galeri', 'Choose from gallery')),
  ], null);
  if (camera == null) return null;
  try {
    final photo = await takePhoto(camera: camera);
    if (photo == null) return null;
    return photo;
  } on PlatformException {
    if (context.mounted) toast(context, tr('Kamera tidak dapat dibuka. Semak kebenaran aplikasi.', 'The camera could not be opened. Check the app\'s permissions.'));
    return null;
  }
}

Future<void> sendPhoto(Api api, String path, Uint8List photo) =>
    // Built again for each try: a multipart body can be read only once.
    api.send('POST', path, file: () => http.MultipartFile.fromBytes('file', photo, filename: 'gambar.jpg'));

// ---- Leave

class LeavePage extends StatefulWidget {
  const LeavePage({super.key});

  @override
  State<LeavePage> createState() => _LeavePageState();
}

class _LeavePageState extends State<LeavePage> with Reads<LeavePage, ({List<Json> balances, List<Ask> asks})> {
  int _year = DateTime.now().year;

  @override
  Future<({List<Json> balances, List<Ask> asks})> fetch() async {
    final [balance, asks] = await Future.wait<Object?>([api.get('/api/saya/cuti/baki', {'year': '$_year'}), readAsks(api)]);
    return (balances: ((balance as Json)['balances'] as List).cast<Json>(), asks: (asks as List<Ask>).where((ask) => ask.kind == 'leave').toList());
  }

  void _move(int years) {
    _year += years;
    restart();
  }

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Cuti saya', 'My leave'),
    action: HeaderPill(tr('Mohon', 'Apply'), () => go(context, const LeaveForm()), icon: Icons.add_rounded),
    onRefresh: reload,
    extra: Stepper2('$_year', () => _move(-1), _year > DateTime.now().year ? null : () => _move(1)),
    children: view((data) => [
      Section(tr('Baki cuti', 'Leave balance'), [
        for (final balance in data.balances) _balance(balance),
        if (data.balances.isEmpty) Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Text(tr('HR belum menetapkan cuti anda.', 'HR has not set up your leave yet.'), style: T.small)),
      ]),
      if (data.asks.isNotEmpty) ...[
        Padding(padding: const EdgeInsets.fromLTRB(4, 6, 4, 0), child: Text(tr('Permohonan cuti', 'Leave applications'), style: T.section)),
        askList(data.asks),
      ],
    ]),
  );

  Widget _balance(Json balance) {
    final total = balance['annualDays'] as num;
    // No yearly limit is set for this type.
    final left = balance['remaining'] as num?;
    final used = [
      tr('{n} diambil', '{n} taken', {'n': plain(balance['taken'] as num)}),
      if ((balance['pending'] as num) > 0) tr('{n} menunggu', '{n} waiting', {'n': plain(balance['pending'] as num)}),
    ].join(', ');
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 11),
      child: Column(
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [Text((balance['type'] as Json)['name'] as String, style: T.row), Text(used, style: T.small)],
                ),
              ),
              if (left == null)
                Text(tr('Tiada had', 'No limit'), style: T.small)
              else ...[
                Text(plain(left), style: T.row.copyWith(fontSize: 17, fontWeight: FontWeight.w700, color: left < 0 ? C.red : C.blue)),
                Text(tr(' / {n} hari', ' / {n} days', {'n': plain(total)}), style: T.small),
              ],
            ],
          ),
          if (left != null) ...[
            const SizedBox(height: 8),
            ClipRRect(
              borderRadius: BorderRadius.circular(99),
              child: LinearProgressIndicator(value: total <= 0 ? 0 : (left / total).clamp(0, 1).toDouble(), minHeight: 5, color: C.blue, backgroundColor: C.grey),
            ),
          ],
        ],
      ),
    );
  }
}

class LeaveForm extends StatefulWidget {
  const LeaveForm({super.key});

  @override
  State<LeaveForm> createState() => _LeaveFormState();
}

class _LeaveFormState extends State<LeaveForm> with Reads<LeaveForm, Json>, Sends {
  final _form = GlobalKey<FormState>();
  final _reason = TextEditingController();
  Json? _type;
  DateTime? _from;
  DateTime? _to;
  String? _half;
  Json? _quote;
  ApiError? _quoteError;
  int _quoteRun = 0;

  @override
  Future<Json> fetch() async => await api.get('/api/saya/permohonan/pilihan') as Json;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _price() async {
    final run = ++_quoteRun;
    final type = _type;
    final from = _from;
    final to = _to;
    setState(() {
      _quote = null;
      _quoteError = null;
    });
    if (type == null || from == null || to == null) return;
    try {
      final quote = await api.get('/api/saya/cuti/sebut-harga', {
        'leaveTypeId': '${type['id']}',
        'from': dayKey(from),
        'to': dayKey(to),
        'halfDay': ?_half,
      });
      if (mounted && run == _quoteRun) setState(() => _quote = quote as Json);
    } on ApiError catch (error) {
      if (mounted && run == _quoteRun) setState(() => _quoteError = error);
    }
  }

  Future<void> _pick(bool start) async {
    final today = parseDay(data!['today'] as String);
    final earliest = _type?['allowBackdated'] == true ? today.subtract(const Duration(days: 90)) : today;
    final first = start ? earliest : (_from ?? earliest);
    final chosen = await pickDate(context, (start ? _from : _to) ?? first, first: first, last: DateTime(today.year + 1, 12, 31));
    if (chosen == null) return;
    if (start) {
      _from = chosen;
      if (_to == null || _to!.isBefore(chosen) || _half != null) _to = chosen;
    } else {
      _to = chosen;
      if (chosen != _from) _half = null;
    }
    unawaited(_price());
  }

  Future<void> _submit() async {
    if (_type == null || _from == null || _to == null) {
      toast(context, tr('Pilih jenis cuti dan tarikh dahulu', 'Choose the leave type and dates first'));
      return;
    }
    if (!_form.currentState!.validate()) return;
    await sending(() async {
      final app = AppScope.read(context);
      final reply = await app.api.post('/api/saya/cuti', {
        'leaveTypeId': _type!['id'],
        'fromDate': dayKey(_from!),
        'toDate': dayKey(_to!),
        'reason': _reason.text.trim(),
        'halfDay': _half,
      }) as Json;
      if (!mounted) return;
      app.changed();
      final approved = reply['status'] == 'approved';
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (context) => DonePage(
            title: approved ? tr('Cuti diluluskan', 'Leave approved') : tr('Permohonan dihantar', 'Application sent'),
            body: approved ? tr('Jenis cuti ini tidak memerlukan kelulusan.', 'This kind of leave needs no approval.') : tr('Anda akan nampak keputusannya dalam Permohonan saya.', 'You will see the decision in My applications.'),
            rows: [
              (tr('Jenis', 'Type'), _type!['name'] as String),
              (tr('Tarikh', 'Date'), dateRange(_from!, _to!)),
              if (_quote != null) (tr('Tempoh', 'Duration'), days(_quote!['days'] as num)),
            ],
            notes: [if (_type!['requiresDocument'] == true) tr('Lampirkan dokumen sokongan melalui Permohonan saya.', 'Attach the supporting document through My applications.')],
            actions: [
              AppButton(tr('Lihat cuti saya', 'View my leave'), onPressed: () => Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => const LeavePage()))),
              AppButton(tr('Kembali ke Utama', 'Back to Home'), quiet: true, onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst)),
            ],
          ),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final oneDay = _from != null && _from == _to;
    final blocked = _quote?['wouldExceed'] == true || ((_quote?['overlaps'] as List?)?.isNotEmpty ?? false) || _quoteError != null;
    return Form(
      key: _form,
      child: HeroPage(
        title: tr('Mohon cuti', 'Apply for leave'),
        bottom: data == null ? null : AppButton(tr('Hantar permohonan', 'Send application'), busy: busy, onPressed: blocked ? null : _submit),
        children: view((choices) {
          final types = (choices['leaveTypes'] as List).cast<Json>();
          return [
            Panel(
              child: Column(
                children: [
                  PickField(tr('Jenis cuti', 'Leave type'), _type?['name'] as String? ?? tr('Pilih', 'Choose'), () async {
                    final chosen = await pickOne(context, tr('Jenis cuti', 'Leave type'), [for (final type in types) (type, type['name'] as String)], _type);
                    if (chosen == null) return;
                    _type = chosen;
                    if (chosen['allowHalfDay'] != true) _half = null;
                    unawaited(_price());
                  }, icon: Icons.expand_more_rounded),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(child: PickField(tr('Dari', 'From'), _from == null ? tr('Pilih', 'Choose') : dateShort(_from!), () => _pick(true))),
                      const SizedBox(width: 12),
                      Expanded(child: PickField(tr('Hingga', 'To'), _to == null ? tr('Pilih', 'Choose') : dateShort(_to!), () => _pick(false))),
                    ],
                  ),
                  if (oneDay && _type?['allowHalfDay'] == true) ...[
                    const SizedBox(height: 14),
                    Segments<String?>(
                      [(null, tr('Sehari', 'Full day'), null), ('am', tr('Pagi', 'Morning'), null), ('pm', tr('Petang', 'Afternoon'), null)],
                      _half,
                      (value) {
                        _half = value;
                        unawaited(_price());
                      },
                    ),
                  ],
                  const SizedBox(height: 14),
                  Field(
                    tr('Sebab', 'Reason'),
                    controller: _reason,
                    lines: 3,
                    max: 500,
                    validator: (value) => value.trim().isEmpty ? tr('Tulis sebabnya', 'Write the reason') : null,
                  ),
                ],
              ),
            ),
            if (_quoteError != null) Panel(child: Text(_quoteError!.message, style: T.body.copyWith(color: C.red))),
            if (_quote != null) _quoteCard(_quote!),
            if (choices['genderMissing'] == true)
              Panel(child: Text(tr('Sesetengah jenis cuti tidak dipaparkan kerana jantina anda belum direkodkan. Hubungi HR.', 'Some leave types are not shown because your gender is not recorded. Contact HR.'), style: T.small)),
          ];
        }),
      ),
    );
  }

  Widget _quoteCard(Json quote) {
    final left = quote['remaining'] as num?;
    final skipped = (quote['restDays'] as num) + (quote['holidays'] as num);
    return Section(tr('Ringkasan', 'Summary'), [
      Pair(tr('Hari cuti', 'Leave days'), days(quote['days'] as num), strong: true),
      if (skipped > 0) Pair(tr('Rehat dan cuti umum tidak dikira', 'Rest days and holidays not counted'), days(skipped)),
      Pair(tr('Baki sekarang', 'Balance now'), left == null ? tr('Tiada had', 'No limit') : days(left)),
      if (quote['wouldExceed'] == true)
        Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(tr('Baki cuti anda tidak cukup.', 'You do not have enough leave left.'), style: T.body.copyWith(color: C.red)))
      else if ((quote['overlaps'] as List).isNotEmpty)
        Padding(padding: const EdgeInsets.symmetric(vertical: 10), child: Text(tr('Anda sudah ada cuti pada tarikh ini.', 'You already have leave on these dates.'), style: T.body.copyWith(color: C.red)))
      else if (left != null)
        Pair(tr('Baki selepas ini', 'Balance after this'), days(left - (quote['days'] as num))),
    ]);
  }
}

// ---- Overtime

class OvertimePage extends StatefulWidget {
  const OvertimePage({super.key});

  @override
  State<OvertimePage> createState() => _OvertimePageState();
}

class _OvertimePageState extends State<OvertimePage> with Reads<OvertimePage, List<Ask>> {
  DateTime _month = DateTime(DateTime.now().year, DateTime.now().month);

  @override
  Future<List<Ask>> fetch() async => (await readAsks(api)).where((ask) => ask.kind == 'overtime').toList();

  void _move(int months) => setState(() => _month = DateTime(_month.year, _month.month + months));

  @override
  Widget build(BuildContext context) {
    final now = DateTime.now();
    final shown = data?.where((ask) => ask.from.year == _month.year && ask.from.month == _month.month).toList();
    final approved = shown?.where((ask) => ask.status == 'approved' || ask.status == 'paid').toList();
    final minutes = approved?.fold<num>(0, (sum, ask) => sum + (ask.row['requestedMinutes'] as num));
    final pay = approved?.fold<num>(0, (sum, ask) => sum + (ask.row['amount'] as num));
    return HeroPage(
      title: tr('Lebih masa saya', 'My overtime'),
      action: HeaderPill(tr('Mohon', 'Apply'), () => go(context, const OvertimeForm()), icon: Icons.add_rounded),
      onRefresh: reload,
      extra: Column(
        children: [
          Stepper2(monthYear(_month), () => _move(-1), _month.isBefore(DateTime(now.year, now.month)) ? () => _move(1) : null),
          const SizedBox(height: 14),
          HeroFigures([
            (minutes == null ? '–' : hours(minutes), tr('Jam diluluskan', 'Approved hours')),
            (pay == null ? '–' : money(pay), tr('Anggaran bayaran', 'Estimated pay')),
            (shown == null ? '–' : '${shown.where((ask) => ask.status == 'pending').length}', tr('Menunggu', 'Waiting')),
          ]),
        ],
      ),
      children: view((_) => [
        if (shown!.isEmpty)
          Notice(Icons.more_time_rounded, tr('Tiada OT bulan ini', 'No overtime this month'), tr('OT yang anda mohon akan muncul di sini.', 'Overtime you apply for appears here.'))
        else
          askList(shown),
      ]),
    );
  }
}

class OvertimeForm extends StatefulWidget {
  const OvertimeForm({super.key});

  @override
  State<OvertimeForm> createState() => _OvertimeFormState();
}

/// A day on which the clock recorded overtime that has not been applied for.
typedef _OverDay = ({DateTime date, int minutes});

class _OvertimeFormState extends State<OvertimeForm> with Reads<OvertimeForm, ({Json choices, List<_OverDay> days, Json? quote})>, Sends {
  final _form = GlobalKey<FormState>();
  final _task = TextEditingController();
  final _reason = TextEditingController();
  _OverDay? _day;
  int _minutes = 0;

  /// The server pays only what the clock recorded, so only days with something recorded are offered.
  @override
  Future<({Json choices, List<_OverDay> days, Json? quote})> fetch() async {
    final now = DateTime.now();
    final replies = await Future.wait<Object?>([
      api.get('/api/saya/permohonan/pilihan'),
      api.get('/api/saya/kehadiran', {'dari': dayKey(DateTime(now.year, now.month, now.day - 60)), 'hingga': dayKey(now)}),
      readAsks(api),
    ]);
    final taken = {
      for (final ask in replies[2] as List<Ask>)
        if (ask.kind == 'overtime' && (ask.status == 'pending' || ask.status == 'approved' || ask.status == 'paid')) dayKey(ask.from),
    };
    final found = [
      for (final row in ((replies[1] as Json)['rows'] as List).cast<Json>())
        if ((row['overtimeMinutes'] as num) >= 15 && !taken.contains(row['workDate'])) (date: parseDay(row['workDate'] as String), minutes: (row['overtimeMinutes'] as num).toInt()),
    ];
    if (_day == null && found.isNotEmpty) {
      _day = found.first;
      _minutes = found.first.minutes;
    }
    final day = _day;
    return (
      choices: replies[0] as Json,
      days: found,
      quote: day == null ? null : await api.get('/api/saya/lebih-masa/sebut-harga', {'workDate': dayKey(day.date)}) as Json,
    );
  }

  @override
  void dispose() {
    _task.dispose();
    _reason.dispose();
    super.dispose();
  }

  /// To the next quarter hour, never above what was recorded.
  void _step(int way) => setState(() {
    final quarter = way < 0 ? (_minutes - 1) ~/ 15 * 15 : (_minutes ~/ 15 + 1) * 15;
    _minutes = quarter.clamp(15, _day!.minutes);
  });

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    await sending(() async {
      final app = AppScope.read(context);
      await app.api.post('/api/saya/lebih-masa', {
        'workDate': dayKey(_day!.date),
        'requestedMinutes': _minutes,
        'task': _task.text.trim(),
        'reason': _reason.text.trim(),
      });
      if (!mounted) return;
      app.changed();
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (context) => DonePage(
            title: tr('Permohonan dihantar', 'Application sent'),
            body: tr('Anda akan nampak keputusannya dalam Permohonan saya.', 'You will see the decision in My applications.'),
            rows: [(tr('Tarikh', 'Date'), dateText(_day!.date)), (tr('Jam', 'Hours'), hours(_minutes))],
            actions: [
              AppButton(tr('Lihat lebih masa saya', 'View my overtime'), onPressed: () => Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => const OvertimePage()))),
              AppButton(tr('Kembali ke Utama', 'Back to Home'), quiet: true, onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst)),
            ],
          ),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final canAsk = (data?.choices['overtime'] as Json?)?['hasSalary'] == true;
    final ready = canAsk && data?.quote != null;
    return Form(
      key: _form,
      child: HeroPage(
        title: tr('Mohon lebih masa', 'Apply for overtime'),
        bottom: ready ? AppButton(tr('Hantar permohonan', 'Send application'), busy: busy, onPressed: _submit) : null,
        children: view((data) {
          if (!canAsk) {
            return [Notice(Icons.info_outline_rounded, tr('Belum boleh memohon', 'Not available yet'), tr('HR belum merekodkan gaji asas anda, jadi OT tidak dapat dikira.', 'HR has not recorded your basic salary, so overtime cannot be worked out.'))];
          }
          final quote = data.quote;
          final day = _day;
          if (quote == null || day == null) {
            return [Notice(Icons.more_time_rounded, tr('Tiada OT untuk dimohon', 'No overtime to apply for'), tr('Jam lebih masa diambil daripada rekod masuk dan keluar anda.', 'Overtime hours come from your clock-in and clock-out records.'))];
          }
          final rate = (quote['hourlyRate'] as num?) ?? 0;
          final times = (quote['multiplier'] as num?) ?? 1;
          return [
            Panel(
              child: Column(
                children: [
                  PickField(tr('Tarikh kerja', 'Work date'), dateLong(day.date), () async {
                    final chosen = await pickOne(context, tr('Hari yang ada lebih masa', 'Days with overtime'), [
                      for (final day in data.days) (day, '${dateLong(day.date)}, ${tr('{t} jam', '{t} hours', {'t': hours(day.minutes)})}'),
                    ], day);
                    if (chosen == null) return;
                    _day = chosen;
                    _minutes = chosen.minutes;
                    await reload();
                  }, icon: Icons.expand_more_rounded),
                  const SizedBox(height: 18),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      _round(Icons.remove_rounded, tr('Kurangkan', 'Less'), _minutes > 15 ? () => _step(-1) : null),
                      SizedBox(
                        width: 130,
                        child: Column(
                          children: [Text(hours(_minutes), style: T.clock.copyWith(fontSize: 30, color: C.ink)), Text(tr('jam', 'hours'), style: T.small)],
                        ),
                      ),
                      _round(Icons.add_rounded, tr('Tambah', 'More'), _minutes < day.minutes ? () => _step(1) : null),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Text(tr('Rekod kehadiran menunjukkan {t} jam lebih masa.', 'Your attendance shows {t} hours of overtime.', {'t': hours(day.minutes)}), textAlign: TextAlign.center, style: T.small),
                ],
              ),
            ),
            Panel(
              child: Column(
                children: [
                  Field(tr('Kerja yang dibuat', 'Work done'), controller: _task, max: 190, validator: (value) => value.trim().isEmpty ? tr('Tulis kerja yang dibuat', 'Write what you worked on') : null),
                  const SizedBox(height: 14),
                  Field(tr('Sebab perlu lebih masa', 'Why overtime was needed'), controller: _reason, lines: 3, max: 500, validator: (value) => value.trim().isEmpty ? tr('Tulis sebabnya', 'Write the reason') : null),
                ],
              ),
            ),
            Section(tr('Anggaran', 'Estimate'), [
              Pair(tr('Kadar sejam', 'Hourly rate'), '${money(rate)} × ${plain(times)}'),
              Pair(tr('Anggaran bayaran', 'Estimated pay'), money(rate * times * _minutes / 60), strong: true),
            ]),
          ];
        }),
      ),
    );
  }

  Widget _round(IconData icon, String label, VoidCallback? onTap) => Semantics(
    button: true,
    label: label,
    excludeSemantics: true,
    child: Material(
      color: C.tint,
      shape: const CircleBorder(),
      clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: onTap, child: SizedBox.square(dimension: 46, child: Icon(icon, size: 22, color: onTap == null ? C.faint : C.blue))),
    ),
  );
}

// ---- Claims

class ClaimsPage extends StatefulWidget {
  const ClaimsPage({super.key});

  @override
  State<ClaimsPage> createState() => _ClaimsPageState();
}

class _ClaimsPageState extends State<ClaimsPage> with Reads<ClaimsPage, List<Ask>> {
  @override
  Future<List<Ask>> fetch() async => (await readAsks(api)).where((ask) => ask.kind == 'claim').toList();

  @override
  Widget build(BuildContext context) {
    num? total(Set<String> status) => data?.where((ask) => status.contains(ask.status)).fold<num>(0, (sum, ask) => sum + ((ask.status == 'pending' ? ask.row['amount'] : ask.row['approvedAmount'] ?? ask.row['amount']) as num));
    String figure(num? value) => value == null ? '–' : money(value);
    return HeroPage(
      title: tr('Tuntutan saya', 'My claims'),
      action: HeaderPill(tr('Tuntut', 'Claim'), () => go(context, const ClaimForm()), icon: Icons.add_rounded),
      onRefresh: reload,
      extra: HeroFigures([(figure(total({'pending'})), tr('Menunggu', 'Waiting')), (figure(total({'approved', 'paid'})), tr('Diluluskan', 'Approved'))]),
      children: view((asks) => [
        if (asks.isEmpty)
          Notice(Icons.receipt_long_outlined, tr('Belum ada tuntutan', 'No claims yet'), tr('Ambil gambar resit dan hantar dari sini.', 'Take a photo of the receipt and send it from here.'))
        else
          askList(asks),
      ]),
    );
  }
}

class _Line {
  final what = TextEditingController();
  final value = TextEditingController();
  Uint8List? receipt;

  num? get number {
    final parsed = num.tryParse(value.text.replaceAll(',', ''));
    return parsed == null || parsed <= 0 ? null : parsed;
  }

  void dispose() {
    what.dispose();
    value.dispose();
  }
}

class ClaimForm extends StatefulWidget {
  const ClaimForm({super.key});

  @override
  State<ClaimForm> createState() => _ClaimFormState();
}

class _ClaimFormState extends State<ClaimForm> with Reads<ClaimForm, Json>, Sends {
  final _form = GlobalKey<FormState>();
  final _about = TextEditingController();
  final _lines = [_Line()];
  DateTime _date = DateTime(DateTime.now().year, DateTime.now().month, DateTime.now().day);
  Json? _type;

  @override
  Future<Json> fetch() async => await api.get('/api/saya/permohonan/pilihan') as Json;

  @override
  void dispose() {
    _about.dispose();
    for (final line in _lines) {
      line.dispose();
    }
    super.dispose();
  }

  num? get _rate => _type?['ratePerUnit'] as num?;
  num get _total => _lines.fold(0, (sum, line) => sum + (line.number ?? 0) * (_rate ?? 1));

  Future<void> _submit() async {
    if (_type == null) {
      toast(context, tr('Pilih jenis tuntutan dahulu', 'Choose the claim type first'));
      return;
    }
    if (!_form.currentState!.validate()) return;
    await sending(() async {
      final app = AppScope.read(context);
      final made = await app.api.post('/api/saya/tuntutan', {
        'claimTypeId': _type!['id'],
        'incurredOn': dayKey(_date),
        'description': _about.text.trim(),
        'items': [
          for (final line in _lines)
            {'incurredOn': dayKey(_date), 'description': line.what.text.trim(), _rate == null ? 'amount' : 'quantity': line.number},
        ],
      }) as Json;
      // The claim is in. A receipt that fails to upload can be added again from the claim itself.
      var missed = 0;
      if (_lines.any((line) => line.receipt != null)) {
        try {
          final claim = await app.api.get('/api/saya/tuntutan/${made['id']}') as Json;
          for (final (i, item) in (claim['items'] as List).cast<Json>().indexed) {
            final photo = _lines[i].receipt;
            if (photo == null) continue;
            try {
              await sendPhoto(app.api, '/api/saya/tuntutan/baris/${item['id']}/resit', photo);
            } on ApiError {
              missed++;
            }
          }
        } on ApiError {
          missed = _lines.where((line) => line.receipt != null).length;
        }
      }
      if (!mounted) return;
      app.changed();
      final lacking = _type!['requiresReceipt'] == true && _lines.any((line) => line.receipt == null);
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(
          builder: (context) => DonePage(
            title: tr('Tuntutan dihantar', 'Claim sent'),
            body: tr('Anda akan nampak keputusannya dalam Permohonan saya.', 'You will see the decision in My applications.'),
            rows: [
              (tr('Nombor', 'Number'), '${made['requestNo']}'),
              (tr('Jenis', 'Type'), _type!['name'] as String),
              (tr('Jumlah', 'Total'), money(made['amount'] as num)),
            ],
            notes: [
              if (missed > 0) tr('{n} resit gagal dimuat naik. Lampirkan semula dalam tuntutan ini.', '{n} receipts failed to upload. Attach them again in this claim.', {'n': missed}),
              if (lacking) tr('Tuntutan ini memerlukan resit. Lampirkan sebelum ia disemak.', 'This claim needs a receipt. Attach it before it is reviewed.'),
            ],
            actions: [
              AppButton(tr('Lihat tuntutan saya', 'View my claims'), onPressed: () => Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => const ClaimsPage()))),
              AppButton(tr('Kembali ke Utama', 'Back to Home'), quiet: true, onPressed: () => Navigator.of(context).popUntil((route) => route.isFirst)),
            ],
          ),
        ),
      );
    });
  }

  @override
  Widget build(BuildContext context) => Form(
    key: _form,
    child: HeroPage(
      title: tr('Buat tuntutan', 'Make a claim'),
      extra: Column(
        children: [Text(tr('Jumlah', 'Total'), style: T.small.copyWith(color: const Color(0xFFD3E2F8))), Text(money(_total), style: T.figure.copyWith(color: Colors.white))],
      ),
      bottom: data == null ? null : AppButton(tr('Hantar tuntutan', 'Send claim'), busy: busy, onPressed: _submit),
      children: view((choices) => [
        Panel(
          child: Column(
            children: [
              PickField(tr('Jenis tuntutan', 'Claim type'), _type?['name'] as String? ?? tr('Pilih', 'Choose'), () async {
                final types = (choices['claimTypes'] as List).cast<Json>();
                final chosen = await pickOne(context, tr('Jenis tuntutan', 'Claim type'), [for (final type in types) (type, type['name'] as String)], _type);
                if (chosen != null) setState(() => _type = chosen);
              }, icon: Icons.expand_more_rounded),
              const SizedBox(height: 14),
              PickField(tr('Tarikh', 'Date'), dateText(_date), () async {
                final today = parseDay(choices['today'] as String);
                final chosen = await pickDate(context, _date, first: today.subtract(const Duration(days: 365)), last: today);
                if (chosen != null) setState(() => _date = chosen);
              }),
              const SizedBox(height: 14),
              Field(tr('Tujuan', 'Purpose'), controller: _about, max: 500, validator: (value) => value.trim().isEmpty ? tr('Tulis tujuannya', 'Write the purpose') : null),
            ],
          ),
        ),
        for (final (i, line) in _lines.indexed) _lineCard(i, line),
        if (_lines.length < 50) AppButton(tr('Tambah butiran', 'Add another item'), icon: Icons.add_rounded, quiet: true, onPressed: () => setState(() => _lines.add(_Line()))),
      ]),
    ),
  );

  Widget _lineCard(int i, _Line line) => Panel(
    key: ObjectKey(line),
    child: Column(
      children: [
        Row(
          children: [
            Expanded(child: Text(tr('Butiran {n}', 'Item {n}', {'n': i + 1}), style: T.section)),
            if (_lines.length > 1)
              IconButton(
                tooltip: tr('Buang', 'Remove'),
                onPressed: () {
                  setState(() => _lines.remove(line));
                  // After the field has left the screen.
                  WidgetsBinding.instance.addPostFrameCallback((_) => line.dispose());
                },
                icon: const Icon(Icons.close_rounded, size: 20, color: C.muted),
              ),
          ],
        ),
        const SizedBox(height: 10),
        Field(tr('Perkara', 'Item'), controller: line.what, max: 255, validator: (value) => value.trim().isEmpty ? tr('Tulis perkaranya', 'Write what it was for') : null),
        const SizedBox(height: 14),
        Field(
          _rate == null ? tr('Jumlah (RM)', 'Amount (RM)') : '${_type!['unitLabel'] ?? tr('Kuantiti', 'Quantity')} (${money(_rate!)})',
          controller: line.value,
          keyboard: const TextInputType.numberWithOptions(decimal: true),
          formatters: [FilteringTextInputFormatter.allow(RegExp(r'[0-9.]'))],
          onChanged: (_) => setState(() {}),
          validator: (_) => line.number == null ? tr('Masukkan nombor lebih daripada sifar', 'Enter a number above zero') : null,
        ),
        const SizedBox(height: 14),
        if (line.receipt == null)
          AppButton(tr('Lampirkan resit', 'Attach a receipt'), icon: Icons.photo_camera_outlined, quiet: true, onPressed: () async {
            final photo = await choosePhoto(context);
            if (photo != null && mounted) setState(() => line.receipt = photo);
          })
        else
          Row(
            children: [
              ClipRRect(borderRadius: BorderRadius.circular(10), child: Image.memory(line.receipt!, width: 52, height: 52, fit: BoxFit.cover)),
              const SizedBox(width: 12),
              Expanded(child: Text(tr('Resit dilampirkan', 'Receipt attached'), style: T.row)),
              TextButton(onPressed: () => setState(() => line.receipt = null), child: Text(tr('Buang', 'Remove'), style: T.button.copyWith(fontSize: 12.5))),
            ],
          ),
      ],
    ),
  );
}
