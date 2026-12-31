import { ArrowLeft, ChevronRight, Printer } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';

import { PayslipLineText } from '../../components/PayslipLineText';
import { PanelNote } from '../../components/RecordPanel';
import { Button } from '../../components/ui';
import { useDuration } from '../../lib/duration';
import { formatDateOnly } from '../../lib/operations-api';
import { selfApi, type OwnPayslip } from '../../lib/self-api';
import { T, useLabels } from '../../lib/translation';
import { EmptyRow, LoadState, SelfCard, SelfPage, ringgit, useLoad } from './shared';

/**
 * Slip Gaji Saya: the person's own payslips, once the period is paid or closed.
 *
 * A payslip still being prepared or approved is not shown: its figures can still change, and a
 * number somebody has seen is a number they will hold the office to.
 */
export function MyPayslipsPage(): ReactNode {
  const { id } = useParams();
  return id === undefined ? <PayslipList /> : <PayslipDetail id={Number(id)} />;
}

function PayslipList(): ReactNode {
  const list = useLoad(() => selfApi.payslips(), []);

  return (
    <SelfPage>
      <LoadState loading={list.loading && list.data === null} error={list.error} />
      {list.data !== null && (
        <SelfCard
          title={<T k="nav.self.payslips" />}
          subtitle={<T k="my.payslip.subtitle" />}
          action={
            <Link to="/saya/slip-gaji/cukai" className="text-sm font-medium text-brand-600 hover:underline">
              <T k="my.statutory.link" />
            </Link>
          }
        >
          <ul className="divide-y divide-slate-100">
            {list.data.rows.length === 0 && (
              <EmptyRow>
                <T k="my.payslip.none" />
              </EmptyRow>
            )}
            {list.data.rows.map((row) => (
              <li key={row.id}>
                <Link to={`/saya/slip-gaji/${String(row.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 md:px-5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-800">{row.periodName}</p>
                    <p className="text-xs text-slate-500">
                      {row.payslipNo} · <T k="my.payslip.paidOn" vars={{ date: formatDateOnly(row.paymentDate) }} />
                    </p>
                  </div>
                  <div className="hidden text-right text-xs text-slate-500 sm:block">
                    <p>
                      <T k="my.payslip.gross" />: <span className="tabular-nums">{ringgit(row.gross)}</span>
                    </p>
                    <p>
                      <T k="my.payslip.deductions" />: <span className="tabular-nums">{ringgit(row.totalDeductions)}</span>
                    </p>
                  </div>
                  <div className="w-28 text-right">
                    <p className="text-xs text-slate-500">
                      <T k="my.payslip.net" />
                    </p>
                    <p className="font-semibold text-slate-800 tabular-nums">{ringgit(row.netPay)}</p>
                  </div>
                  <ChevronRight className="size-4 text-slate-400" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </SelfCard>
      )}
    </SelfPage>
  );
}

function Line({ label, value, strong }: { label: ReactNode; value: number; strong?: boolean }): ReactNode {
  return (
    <div className={strong ? 'flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold text-slate-800' : 'flex justify-between gap-4 text-slate-700'}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{ringgit(value)}</dd>
    </div>
  );
}

function PayslipDetail({ id }: { id: number }): ReactNode {
  const { t } = useLabels();
  const { formatMinutes } = useDuration();
  const view = useLoad<OwnPayslip>(() => selfApi.payslip(id), [id]);
  const slip = view.data;

  /*
    The lines stored with the payslip are what was printed on it: each allowance and loan by name,
    in the words used at the time. A payslip from before lines were kept has only the totals, so
    those are shown instead.
  */
  const linesOf = (kind: string) => (slip?.lines ?? []).filter((line) => line.kind === kind);
  const earningLines = linesOf('earning');
  const deductionLines = linesOf('deduction');
  const reimburseLines = linesOf('reimburse');

  return (
    <SelfPage>
      <div className="flex items-center gap-3 px-1 print:hidden">
        <Link to="/saya/slip-gaji" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-800">
          <ArrowLeft className="size-4" aria-hidden />
          <T k="my.payslip.back" />
        </Link>
        {slip !== null && (
          <Button variant="ghost" className="ml-auto" onClick={() => window.print()}>
            <Printer className="size-4" aria-hidden />
            <T k="my.payslip.print" />
          </Button>
        )}
      </div>

      <LoadState loading={view.loading && slip === null} error={view.error} />

      {slip !== null && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <header className="border-b border-slate-100 px-4 py-4 md:px-6">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
              <T k="my.payslip.title" />
            </p>
            <h2 className="mt-1 text-lg font-semibold text-slate-800">{slip.period.name}</h2>
            <p className="text-sm text-slate-500">
              {slip.staff.fullName} · {slip.staff.employeeNo}
              {slip.staff.departmentName !== null && ` · ${slip.staff.departmentName}`}
            </p>
            <p className="text-xs text-slate-500">
              {slip.payslipNo} · <T k="my.payslip.paidOn" vars={{ date: formatDateOnly(slip.period.paymentDate) }} />
            </p>
          </header>

          <div className="grid gap-6 px-4 py-5 md:grid-cols-2 md:px-6">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                <T k="my.payslip.earnings" />
              </h3>
              <dl className="space-y-1.5 text-sm">
                {earningLines.length > 0 ? (
                  earningLines.map((line, index) => <Line key={`e${String(index)}`} label={<PayslipLineText label={line.label} />} value={line.amount} />)
                ) : (
                  <>
                    <Line label={<T k="my.payslip.basic" />} value={slip.earnings.basicSalary} />
                    {slip.earnings.allowanceAmount > 0 && <Line label={<T k="my.payslip.allowances" />} value={slip.earnings.allowanceAmount} />}
                    {slip.earnings.overtimeAmount > 0 && <Line label={<T k="my.payslip.overtime" />} value={slip.earnings.overtimeAmount} />}
                    {slip.earnings.bonusAmount > 0 && <Line label={<T k="my.payslip.bonus" />} value={slip.earnings.bonusAmount} />}
                    {slip.earnings.commissionAmount > 0 && <Line label={<T k="my.payslip.commission" />} value={slip.earnings.commissionAmount} />}
                  </>
                )}
                <Line label={<T k="my.payslip.gross" />} value={slip.earnings.gross} strong />
              </dl>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                <T k="my.payslip.deductions" />
              </h3>
              <dl className="space-y-1.5 text-sm">
                {deductionLines.length > 0 ? (
                  deductionLines.map((line, index) => <Line key={`d${String(index)}`} label={<PayslipLineText label={line.label} />} value={line.amount} />)
                ) : (
                  <>
                    <Line label={<T k="my.payslip.epf" />} value={slip.deductions.epfEmployee} />
                    <Line label={<T k="my.payslip.socso" />} value={slip.deductions.socsoEmployee} />
                    <Line label={<T k="my.payslip.eis" />} value={slip.deductions.eisEmployee} />
                    {slip.deductions.lindungEmployee > 0 && <Line label={<T k="my.payslip.lindung" />} value={slip.deductions.lindungEmployee} />}
                    {slip.deductions.taxDeduction > 0 && <Line label={<T k="my.payslip.tax" />} value={slip.deductions.taxDeduction} />}
                    {slip.deductions.loanDeduction > 0 && <Line label={<T k="my.payslip.loan" />} value={slip.deductions.loanDeduction} />}
                    {slip.deductions.advanceDeduction > 0 && <Line label={<T k="my.payslip.advance" />} value={slip.deductions.advanceDeduction} />}
                    {slip.deductions.unpaidLeaveDeduction > 0 && (
                      <Line
                        label={t('my.payslip.unpaidLeave', { days: String(slip.deductions.unpaidLeaveDays) })}
                        value={slip.deductions.unpaidLeaveDeduction}
                      />
                    )}
                    {slip.deductions.otherDeductions > 0 && <Line label={<T k="my.payslip.other" />} value={slip.deductions.otherDeductions} />}
                  </>
                )}
                <Line label={<T k="my.payslip.totalDeductions" />} value={slip.deductions.totalDeductions} strong />
              </dl>
            </div>
          </div>

          {slip.reimbursementAmount > 0 && (
            <div className="px-4 md:px-6">
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                <T k="my.payslip.reimbursement" />
              </h3>
              <dl className="space-y-1.5 text-sm">
                {reimburseLines.length > 0 ? (
                  reimburseLines.map((line, index) => <Line key={`r${String(index)}`} label={<PayslipLineText label={line.label} />} value={line.amount} />)
                ) : (
                  <Line label={<T k="my.payslip.reimbursement" />} value={slip.reimbursementAmount} />
                )}
              </dl>
            </div>
          )}

          <div className="bg-brand-100 mx-4 my-4 flex items-center justify-between rounded-lg px-4 py-3 md:mx-6">
            <p className="text-brand-700 text-sm font-semibold">
              <T k="my.payslip.net" />
            </p>
            <p className="text-brand-700 text-xl font-bold tabular-nums">{ringgit(slip.netPay)}</p>
          </div>

          <div className="grid gap-6 border-t border-slate-100 px-4 py-5 md:grid-cols-2 md:px-6">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                <T k="my.payslip.employer" />
              </h3>
              <dl className="space-y-1.5 text-sm">
                <Line label={<T k="my.payslip.epf" />} value={slip.employer.epfEmployer} />
                <Line label={<T k="my.payslip.socso" />} value={slip.employer.socsoEmployer} />
                <Line label={<T k="my.payslip.eis" />} value={slip.employer.eisEmployer} />
              </dl>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-800">
                <T k="my.payslip.attendance" />
              </h3>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm text-slate-700">
                <dt><T k="my.payslip.scheduled" /></dt>
                <dd className="text-right tabular-nums">{slip.attendance.scheduledDays}</dd>
                <dt><T k="my.payslip.present" /></dt>
                <dd className="text-right tabular-nums">{slip.attendance.presentDays}</dd>
                <dt><T k="my.payslip.absent" /></dt>
                <dd className="text-right tabular-nums">{slip.attendance.absentDays}</dd>
                <dt><T k="my.payslip.leave" /></dt>
                <dd className="text-right tabular-nums">{slip.attendance.leaveDays}</dd>
                <dt><T k="my.payslip.overtimeTime" /></dt>
                <dd className="text-right tabular-nums">{formatMinutes(slip.attendance.overtimeMinutes)}</dd>
              </dl>
            </div>
          </div>

          <div className="px-4 pb-5 md:px-6 print:hidden">
            <PanelNote tone="info">
              <p>
                <T k="my.payslip.question" />
              </p>
            </PanelNote>
          </div>
        </section>
      )}
    </SelfPage>
  );
}
