import {
  Banknote,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Clock,
  DoorOpen,
  GraduationCap,
  MessageSquareWarning,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { StatTile } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { formatDateOnly } from '../../lib/operations-api';
import { selfApi, type LeaveBalance, type OwnAppraisalRow, type OwnPayslipRow } from '../../lib/self-api';
import { T, useLabels } from '../../lib/translation';
import { AnnouncementsHomeCard } from './MyAnnouncementsPage';
import { LoadState, SelfCard, SelfPage, ringgit, useLoad } from './shared';

interface MonthSummary {
  summary: {
    scheduledDays: number;
    presentDays: number;
    lateDays: number;
    absentDays: number;
    leaveDays: number;
  } | null;
}

function monthBounds(): { from: string; to: string } {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  const from = `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-01`;
  const to = `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return { from, to };
}

/**
 * Utama on the staff menu: this month at a glance, what is waiting, the last payslip, and any
 * self-assessment the person has been asked for.
 */
export function MyHomePage(): ReactNode {
  const { session } = useAuth();
  const { t } = useLabels();
  const { from, to } = monthBounds();

  const home = useLoad(
    async () => {
      const [summary, applications, balances, payslips, appraisals] = await Promise.all([
        api.get<MonthSummary>(`/api/saya/kehadiran/ringkasan?dari=${from}&hingga=${to}`),
        selfApi.applications(),
        selfApi.leaveBalances(),
        selfApi.payslips(),
        selfApi.appraisals(),
      ]);
      const waiting =
        applications.leave.filter((row) => row.status === 'pending').length +
        applications.overtime.filter((row) => row.status === 'pending').length +
        applications.claims.filter((row) => row.status === 'pending').length +
        applications.expenses.filter((row) => row.status === 'pending').length;
      return {
        summary: summary.summary,
        waiting,
        balances: balances.balances,
        payslip: payslips.rows[0] ?? null,
        appraisals: appraisals.rows,
      };
    },
    [from, to],
  );

  const data = home.data;
  const first = session?.fullName.split(' ')[0] ?? '';

  return (
    <SelfPage>
      <div className="px-1">
        <p className="text-lg font-semibold text-slate-800">{t('my.home.greeting', { name: first })}</p>
        <p className="text-sm text-slate-500">
          <T k="my.home.subtitle" />
        </p>
      </div>

      <LoadState loading={home.loading && data === null} error={home.error} />

      {data !== null && (
        <>
          {data.appraisals.length > 0 && <AppraisalCard rows={data.appraisals} />}

          <AnnouncementsHomeCard />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label={<T k="my.home.present" />} value={String(data.summary?.presentDays ?? 0)} hint={<T k="my.home.thisMonth" />} />
            <StatTile
              label={<T k="my.home.late" />}
              value={String(data.summary?.lateDays ?? 0)}
              tone={(data.summary?.lateDays ?? 0) > 0 ? 'warning' : 'neutral'}
              hint={<T k="my.home.thisMonth" />}
            />
            <StatTile
              label={<T k="my.home.absent" />}
              value={String(data.summary?.absentDays ?? 0)}
              tone={(data.summary?.absentDays ?? 0) > 0 ? 'danger' : 'neutral'}
              hint={<T k="my.home.thisMonth" />}
            />
            <StatTile
              label={<T k="my.home.waiting" />}
              value={String(data.waiting)}
              tone={data.waiting > 0 ? 'warning' : 'neutral'}
              hint={<T k="my.home.waitingHint" />}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BalanceCard balances={data.balances} />
            <PayslipCard row={data.payslip} />
          </div>

          <nav aria-label={t('my.home.shortcuts')} className="grid gap-3 sm:grid-cols-3">
            <Shortcut to="/saya/kehadiran" icon={<Clock className="size-5" aria-hidden />} label={<T k="nav.self.attendance" />} />
            <Shortcut to="/saya/permohonan" icon={<ClipboardList className="size-5" aria-hidden />} label={<T k="my.home.apply" />} />
            <Shortcut to="/saya/slip-gaji" icon={<Banknote className="size-5" aria-hidden />} label={<T k="nav.self.payslips" />} />
            <Shortcut to="/saya/latihan" icon={<GraduationCap className="size-5" aria-hidden />} label={<T k="nav.self.training" />} />
            <Shortcut to="/saya/bilik" icon={<DoorOpen className="size-5" aria-hidden />} label={<T k="nav.self.rooms" />} />
            <Shortcut to="/saya/aduan" icon={<MessageSquareWarning className="size-5" aria-hidden />} label={<T k="nav.self.complaints" />} />
          </nav>
        </>
      )}
    </SelfPage>
  );
}

function BalanceCard({ balances }: { balances: LeaveBalance[] }): ReactNode {
  const shown = balances.filter((row) => row.annualDays > 0);
  return (
    <SelfCard
      title={<T k="my.home.balances" />}
      action={
        <Link to="/saya/permohonan" className="text-brand-600 text-sm font-medium hover:underline">
          <T k="my.home.applyLeave" />
        </Link>
      }
    >
      {shown.length === 0 ? (
        <p className="px-4 py-6 text-sm text-slate-500 md:px-5">
          <T k="my.home.noBalances" />
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {shown.map((row) => (
            <li key={row.type.id} className="flex items-center gap-3 px-4 py-2.5 text-sm md:px-5">
              <span className="min-w-0 flex-1 truncate text-slate-700">{row.type.name}</span>
              {row.genderPending ? (
                <span className="text-right text-xs font-medium text-amber-700">
                  <T k="my.leave.genderPendingShort" />
                </span>
              ) : (
                <>
                  <span className="text-xs text-slate-500 tabular-nums">
                    <T k="my.home.balanceOf" vars={{ used: String(row.taken + row.pending), total: String(row.annualDays) }} />
                  </span>
                  <span className="w-16 text-right font-semibold text-slate-800 tabular-nums">
                    {row.remaining === null ? '—' : String(row.remaining)}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </SelfCard>
  );
}

function PayslipCard({ row }: { row: OwnPayslipRow | null }): ReactNode {
  return (
    <SelfCard
      title={<T k="my.home.lastPayslip" />}
      action={
        <Link to="/saya/slip-gaji" className="text-brand-600 text-sm font-medium hover:underline">
          <T k="my.home.allPayslips" />
        </Link>
      }
    >
      {row === null ? (
        <p className="px-4 py-6 text-sm text-slate-500 md:px-5">
          <T k="my.payslip.none" />
        </p>
      ) : (
        <Link to={`/saya/slip-gaji/${String(row.id)}`} className="flex items-center gap-3 px-4 py-4 hover:bg-slate-50 md:px-5">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-slate-800">{row.periodName}</p>
            <p className="text-xs text-slate-500">
              <T k="my.payslip.paidOn" vars={{ date: formatDateOnly(row.paymentDate) }} />
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">
              <T k="my.payslip.net" />
            </p>
            <p className="text-lg font-semibold text-slate-800 tabular-nums">{ringgit(row.netPay)}</p>
          </div>
          <ChevronRight className="size-4 text-slate-400" aria-hidden />
        </Link>
      )}
    </SelfCard>
  );
}

/** Shown only when a period has asked the person to assess themselves. */
function AppraisalCard({ rows }: { rows: OwnAppraisalRow[] }): ReactNode {
  return (
    <SelfCard title={<T k="nav.self.appraisal" />} subtitle={<T k="my.appraisal.homeHint" />}>
      <ul className="divide-y divide-slate-100">
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              to={`/saya/penilaian/${String(row.id)}`}
              className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 md:px-5"
            >
              <ClipboardCheck className="text-brand-600 size-5 shrink-0" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800">{row.periodName}</p>
                <p className="text-xs text-slate-500">
                  {row.templateName} · <T k="my.appraisal.dueOn" vars={{ date: formatDateOnly(row.dueOn) }} />
                </p>
              </div>
              <span className="text-xs font-medium text-slate-600">
                <T
                  k={
                    row.selfStatus === 'submitted'
                      ? 'my.appraisal.state.submitted'
                      : row.editable
                        ? row.selfStatus === 'draft'
                          ? 'my.appraisal.state.draft'
                          : 'my.appraisal.state.todo'
                        : 'my.appraisal.state.closed'
                  }
                />
              </span>
              <ChevronRight className="size-4 text-slate-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </SelfCard>
  );
}

function Shortcut({ to, icon, label }: { to: string; icon: ReactNode; label: ReactNode }): ReactNode {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
    >
      <span className="bg-brand-100 text-brand-700 grid size-9 place-items-center rounded-lg">{icon}</span>
      <span className="flex-1">{label}</span>
      <ChevronRight className="size-4 text-slate-400" aria-hidden />
    </Link>
  );
}
