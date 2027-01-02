import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/i18n.dart';
import '../ui/theme.dart';
import '../ui/widgets.dart';

class Payslips extends StatefulWidget {
  const Payslips({super.key});

  @override
  State<Payslips> createState() => _PayslipsState();
}

class _PayslipsState extends State<Payslips> with Reads<Payslips, List<Json>> {
  @override
  Future<List<Json>> fetch() async => ((await api.get('/api/saya/slip-gaji') as Json)['rows'] as List).cast<Json>();

  @override
  Widget build(BuildContext context) {
    final latest = data?.firstOrNull;
    return HeroPage(
      title: tr('Slip gaji', 'Payslips'),
      onRefresh: reload,
      extra: latest == null
          ? null
          : Column(
              children: [
                Text(tr('Gaji bersih terkini', 'Latest net pay'), style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
                const SizedBox(height: 2),
                Text(money(latest['netPay'] as num), style: T.figure.copyWith(color: Colors.white)),
                const SizedBox(height: 2),
                Text(dateText(parseDay(latest['paymentDate'] as String)), style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
              ],
            ),
      children: view((rows) => [
        if (rows.isEmpty)
          Notice(Icons.account_balance_wallet_outlined, tr('Belum ada slip gaji', 'No payslips yet'), tr('Slip muncul di sini selepas gaji dibayar.', 'Payslips appear here once the salary is paid.'))
        else
          Panel(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
            child: Column(
              children: [
                for (final (i, row) in rows.indexed) ...[
                  if (i > 0) const Divider(height: 1, thickness: 1, color: C.hair),
                  MenuRow(
                    Icons.description_outlined,
                    monthYear(parseDay(row['paymentDate'] as String)),
                    row['payslipNo'] as String,
                    trailing: Text(money(row['netPay'] as num), style: T.row),
                    onTap: () => go(context, Payslip(row['id'] as int)),
                  ),
                ],
              ],
            ),
          ),
      ]),
    );
  }
}

class Payslip extends StatefulWidget {
  const Payslip(this.id, {super.key});
  final int id;

  @override
  State<Payslip> createState() => _PayslipState();
}

class _PayslipState extends State<Payslip> with Reads<Payslip, Json> {
  @override
  Future<Json> fetch() async => await api.get('/api/saya/slip-gaji/${widget.id}') as Json;

  @override
  Widget build(BuildContext context) => HeroPage(
    title: tr('Butiran gaji', 'Pay details'),
    subtitle: data?['payslipNo'] as String?,
    onRefresh: reload,
    extra: data == null
        ? null
        : Column(
            children: [
              Text(tr('Gaji bersih', 'Net pay'), style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
              const SizedBox(height: 2),
              Text(money(data!['netPay'] as num), style: T.figure.copyWith(color: Colors.white)),
              const SizedBox(height: 2),
              Text(dateText(parseDay((data!['period'] as Json)['paymentDate'] as String)), style: T.small.copyWith(color: const Color(0xFFD3E2F8))),
            ],
          ),
    children: view((slip) {
      final earned = slip['earnings'] as Json;
      final cut = slip['deductions'] as Json;
      final employer = slip['employer'] as Json;
      final work = slip['attendance'] as Json;
      List<Widget> rows(List<(String, Object?)> pairs) => [
        for (final (label, value) in pairs)
          if ((value as num) != 0) Pair(label, amount(value)),
      ];
      return [
        Section(tr('Pendapatan', 'Earnings'), [
          ...rows([
            (tr('Gaji asas', 'Basic salary'), earned['basicSalary']),
            (tr('Elaun', 'Allowance'), earned['allowanceAmount']),
            (tr('Lebih masa', 'Overtime'), earned['overtimeAmount']),
            (tr('Bonus', 'Bonus'), earned['bonusAmount']),
            (tr('Komisen', 'Commission'), earned['commissionAmount']),
          ]),
          Pair(tr('Gaji kasar', 'Gross pay'), money(earned['gross'] as num), strong: true),
        ]),
        Section(tr('Potongan', 'Deductions'), [
          ...rows([
            (tr('KWSP', 'EPF'), cut['epfEmployee']),
            (tr('PERKESO', 'SOCSO'), cut['socsoEmployee']),
            (tr('SIP', 'EIS'), cut['eisEmployee']),
            (tr('LINDUNG 24 Jam', 'LINDUNG 24 Hours'), cut['lindungEmployee']),
            (tr('Cukai (PCB)', 'Income tax (PCB)'), cut['taxDeduction']),
            (tr('Pinjaman', 'Loan'), cut['loanDeduction']),
            (tr('Pendahuluan', 'Advance'), cut['advanceDeduction']),
            (tr('Cuti tanpa gaji', 'Unpaid leave'), cut['unpaidLeaveDeduction']),
            (tr('Lain-lain', 'Others'), cut['otherDeductions']),
          ]),
          Pair(tr('Jumlah potongan', 'Total deductions'), money(cut['totalDeductions'] as num), strong: true),
        ]),
        if ((slip['reimbursementAmount'] as num) != 0)
          Section(tr('Bayaran balik', 'Reimbursement'), [Pair(tr('Tuntutan dibayar bersama gaji', 'Claims paid with the salary'), money(slip['reimbursementAmount'] as num))]),
        Section(tr('Caruman majikan', 'Employer contributions'), rows([
          (tr('KWSP', 'EPF'), employer['epfEmployer']),
          (tr('PERKESO', 'SOCSO'), employer['socsoEmployer']),
          (tr('SIP', 'EIS'), employer['eisEmployer']),
        ])),
        Section(tr('Kehadiran bulan ini', 'Attendance this month'), [
          Pair(tr('Hari bekerja', 'Days worked'), '${work['presentDays']} / ${work['scheduledDays']}'),
          if ((work['leaveDays'] as num) > 0) Pair(tr('Hari cuti', 'Leave days'), plain(work['leaveDays'] as num)),
          if ((work['absentDays'] as num) > 0) Pair(tr('Tidak hadir', 'Absent'), plain(work['absentDays'] as num), danger: true),
          if ((work['overtimeMinutes'] as num) > 0) Pair(tr('Lebih masa', 'Overtime'), hours(work['overtimeMinutes'] as num)),
        ]),
      ];
    }),
  );
}
