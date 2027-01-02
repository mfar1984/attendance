import { isSelfServiceOnly } from '@attendance/shared';
import { Fingerprint, IdCard, Loader2, ScanFace } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useOutletContext } from 'react-router';

import type { ShellContext } from '../components/layout/AppShell';
import {
  PanelBody,
  PanelCard,
  PanelNote,
  PanelSection,
  RecordTable,
} from '../components/RecordPanel';
import { ExceptionDetail } from '../components/ExceptionDetail';
import { SetupChecklist } from '../components/SetupChecklist';
import { StatTile } from '../components/ui';
import type { DashboardDevice, DashboardException, DashboardScan } from '../lib/api';
import { useAuth } from '../lib/auth';
import { OwnSectionTabs } from '../components/layout/SectionTabs';
import { StateText, StateWord, type SheetState } from '../components/SettingsSheet';
import { cn } from '../lib/cn';
import { EXCEPTION_LABELS, formatterLocale } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';

const METHOD_ICONS: Record<string, typeof ScanFace> = {
  face: ScanFace,
  fingerprint: Fingerprint,
  card: IdCard,
};

export function DashboardPage(): ReactNode {
  const { data, loading, error } = useOutletContext<ShellContext>();
  const { session } = useAuth();
  const { t } = useLabels();
  const number = new Intl.NumberFormat('ms-MY');

  if (loading && !data) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <Loader2 className="size-5 animate-spin text-slate-500" aria-label={t('app.loading')} />
      </div>
    );
  }

  if (!data && session !== null && isSelfServiceOnly(session.permissions)) {
    return (
      <PanelCard title={<T k="nav.dashboard" />}>
        <PanelBody>
          <PanelNote tone="info">
            <T k="dashboard.noAccess" />
          </PanelNote>
        </PanelBody>
      </PanelCard>
    );
  }

  if (!data) {
    return (
      <PanelCard title={<T k="nav.dashboard" />}>
        <PanelBody>
          <PanelNote tone="danger">{error ?? <T k="dashboard.empty" />}</PanelNote>
        </PanelBody>
      </PanelCard>
    );
  }

  const { today, recentScans, exceptions, devices } = data;

  return (
    <div className="space-y-5">
      <OwnSectionTabs />
      <h1 className="mb-3 flex min-h-10 items-center text-xl font-semibold text-slate-800">
        <T k="nav.dashboard" />
      </h1>
      {data.setup !== undefined && <SetupChecklist steps={data.setup} />}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <StatTile
          label={<T k="dashboard.stat.present" />}
          value={number.format(today.present)}
          hint={
            <T
              k="dashboard.stat.present.hint"
              vars={{ total: number.format(today.staffTotal) }}
            />
          }
          tone="success"
        />
        <StatTile
          label={<T k="dashboard.stat.late" />}
          value={number.format(today.late)}
          tone="warning"
        />
        <StatTile
          label={<T k="dashboard.stat.absent" />}
          value={number.format(today.absent)}
          tone={today.absent > 0 ? 'danger' : 'neutral'}
        />
        <StatTile
          label={<T k="dashboard.stat.onLeave" />}
          value={number.format(today.onLeave)}
        />
        {/*
          Surfaced on the dashboard rather than hidden behind a filter. A staff member can
          exist on a terminal with no face, fingerprint or card, in which case they cannot
          clock in at all — and nothing errors.
        */}
        <StatTile
          label={<T k="dashboard.stat.noBiometrics" />}
          value={number.format(today.missingBiometrics)}
          hint={<T k="dashboard.stat.noBiometrics.hint" />}
          tone={today.missingBiometrics > 0 ? 'warning' : 'neutral'}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3 [&>*]:mt-0 [&>*]:min-w-0">
        <div className="xl:col-span-2">
          <PanelCard title={<T k="dashboard.scans.title" />}>
            <PanelSection
              title={
                recentScans.length === 0 ? (
                  <T k="dashboard.scans.none" />
                ) : (
                  <T k="dashboard.scans.count" vars={{ count: recentScans.length }} />
                )
              }
              subtitle={<T k="dashboard.scans.subtitle" />}
              action={
                <Link
                  to="/kehadiran/monitor"
                  className="inline-flex items-center gap-1.5 rounded-[1px] border border-slate-300 h-9 px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <T k="dashboard.scans.monitor" />
                </Link>
              }
            />

            <RecordTable
              loading={false}
              rowCount={recentScans.length}
              empty={<T k="dashboard.scans.empty" />}
              columns={[
                { header: <T k="dashboard.scans.column.time" />, width: 'w-24' },
                { header: <T k="dashboard.scans.column.staff" /> },
                { header: <T k="dashboard.scans.column.terminal" />, width: 'w-36' },
                { header: <T k="dashboard.scans.column.status" />, width: 'w-40' },
              ]}
            >
              {recentScans.map((scan) => (
                <ScanRow key={scan.id} scan={scan} />
              ))}
            </RecordTable>
          </PanelCard>
        </div>

        <PanelCard title={<T k="dashboard.exceptions.title" />}>
          <PanelSection
            title={
              exceptions.length === 0 ? (
                <T k="dashboard.exceptions.none" />
              ) : (
                // The whole queue, not the length of the list below, which is capped. Capped, it
                // said "10 need review" beside a menu badge that said 12.
                <T
                  k="dashboard.exceptions.count"
                  vars={{ count: data.exceptionsOpen ?? exceptions.length }}
                />
              )
            }
            action={
              <Link
                to="/kehadiran/pengecualian"
                className="inline-flex items-center rounded-[1px] border border-slate-300 h-9 px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <T k="dashboard.exceptions.open" />
              </Link>
            }
          />

          {exceptions.length === 0 ? (
            <PanelBody>
              <PanelNote tone="success">
                <T k="dashboard.exceptions.clear" />
              </PanelNote>
            </PanelBody>
          ) : (
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {exceptions.map((exception) => (
                <ExceptionRow key={exception.id} exception={exception} />
              ))}
            </ul>
          )}
        </PanelCard>
      </div>

      <PanelCard title={<T k="dashboard.devices.title" />}>
        <PanelSection
          title={<T k="dashboard.devices.count" vars={{ count: devices.length }} />}
          subtitle={<T k="dashboard.devices.subtitle" />}
          action={
            <Link
              to="/tetapan/peranti"
              className="inline-flex items-center gap-1.5 rounded-[1px] border border-slate-300 h-9 px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <T k="dashboard.devices.manage" />
            </Link>
          }
        />

        <RecordTable
          loading={false}
          rowCount={devices.length}
          empty={<T k="dashboard.devices.empty" />}
          columns={[
            { header: <T k="dashboard.devices.column.name" /> },
            { header: <T k="dashboard.devices.column.host" />, width: 'w-44' },
            { header: <T k="dashboard.devices.column.status" />, width: 'w-32' },
            { header: <T k="dashboard.devices.column.capacity" />, width: 'w-44' },
            { header: <T k="dashboard.devices.column.clock" />, width: 'w-32' },
            { header: <T k="dashboard.devices.column.serial" />, width: 'w-28' },
          ]}
        >
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} threshold={data.driftThresholdSeconds} />
          ))}
        </RecordTable>
      </PanelCard>
    </div>
  );
}

const DEVICE_STATE: Record<string, SheetState> = {
  online: 'ok',
  degraded: 'attention',
  offline: 'bad',
};

function ScanRow({ scan }: { scan: DashboardScan }): ReactNode {
  const Icon = METHOD_ICONS[scan.method] ?? ScanFace;

  return (
    <tr className={cn('border-b border-slate-100', scan.suppressed && 'bg-slate-50/60')}>
      <td className="px-5 py-2 font-mono text-xs tabular-nums text-slate-600">
        {formatTime(scan.time)}
      </td>
      <td className="px-2 py-2">
        <span className="flex items-center gap-1.5">
          <Icon className="size-3.5 shrink-0 text-slate-500" aria-hidden />
          <span className="min-w-0">
            <span className="block truncate text-slate-800">{scan.name}</span>
            <span className="block font-mono text-[13px] text-slate-500">{scan.employeeNo}</span>
          </span>
        </span>
      </td>
      <td className="px-2 py-2 text-xs text-slate-600">{scan.device ?? '—'}</td>
      <td className="px-2 py-2">
        {/*
          Suppressed scans are shown, not hidden. The terminal emits several scans for
          one person seconds apart; the engine keeps one and flags the rest. Hiding them
          would make this view disagree with the raw device log.
        */}
        {scan.suppressed ? (
          <StateWord><T k="scan.suppressed" /></StateWord>
        ) : scan.direction === 'in' ? (
          <StateWord><T k="scan.in" /></StateWord>
        ) : scan.direction === 'out' ? (
          <StateWord><T k="scan.out" /></StateWord>
        ) : (
          <StateWord><T k="scan.undecided" /></StateWord>
        )}
      </td>
    </tr>
  );
}

function ExceptionRow({ exception }: { exception: DashboardException }): ReactNode {
  const key = EXCEPTION_LABELS[exception.kind];
  const who = exception.name ?? exception.employeeNo;

  return (
    <li className="px-4 py-2.5 md:px-6">
      <div className="min-w-0">
        {/* Falls back to the raw enum value: an unmapped kind should still be readable
            rather than rendering as blank. */}
        <p className="text-sm font-medium text-slate-700">
          {key === undefined ? exception.kind : <T k={key} />}
        </p>
        <p className="truncate text-xs text-slate-500">
          {who !== null && who.length > 0 ? `${who} · ` : ''}
          {formatDateTime(exception.occurredAt)}
        </p>
        {exception.detail !== null && (
          <p className="truncate text-xs text-slate-500">
            <ExceptionDetail detail={exception.detail} />
          </p>
        )}
      </div>
    </li>
  );
}

function DeviceRow({
  device,
  threshold,
}: {
  device: DashboardDevice;
  threshold: number;
}): ReactNode {
  const drift = device.clockDriftSeconds;
  const drifting = drift !== null && Math.abs(drift) > threshold;

  return (
    <tr className={"border-b border-slate-100"}>
      <td className="px-5 py-2.5">
        <span className="block font-medium text-slate-800">{device.name}</span>
        <span className="block text-[13px] text-slate-500">{device.model ?? '—'}</span>
      </td>
      <td className="px-2 py-2.5 font-mono text-xs text-slate-600">{device.host}</td>
      <td className="px-2 py-2.5">
        <StateText state={DEVICE_STATE[device.status] ?? 'off'}>
          {device.status === 'online' ? (
            <T k="device.status.online" />
          ) : device.status === 'degraded' ? (
            <T k="device.status.degraded" />
          ) : device.status === 'offline' ? (
            <T k="device.status.offline" />
          ) : (
            <T k="device.status.unknown" />
          )}
        </StateText>
      </td>
      <td className="px-2 py-2.5">
        <CapacityBar enrolled={device.enrolled} capacity={device.capacity} />
      </td>
      <td className="px-2 py-2.5">
        {drifting ? (
          <span className="text-[13px] font-medium text-rose-700">
            {formatDrift(drift)}
          </span>
        ) : drift === null ? (
          <span className="text-xs text-slate-500">—</span>
        ) : (
          <span className="text-xs text-slate-500">
            <T
              k={
                device.clockMode === 'manual'
                  ? 'dashboard.devices.clock.exactManual'
                  : 'dashboard.devices.clock.exact'
              }
            />
          </span>
        )}
      </td>
      <td className="px-2 py-2.5 font-mono text-xs tabular-nums text-slate-600">
        #{device.lastSerialNo}
      </td>
    </tr>
  );
}

/**
 * How close a terminal is to the enrolment limit, drawn rather than only counted.
 *
 * ## What the two numbers are, and what they are not
 *
 * Neither is read from the terminal. `enrolled` is `_count.enrolments` — rows in
 * `device_enrolments`, people this system has on record for that unit — and `capacity` is
 * `Device.faceCapacity`, a model figure: the ZKTeco driver answers `readCapacity` from its
 * datasheet constant, and a Hikvision row nothing has probed still holds the schema default.
 *
 * So this is not a fill level, and it used to say it was: the column read "Kapasiti" and the bar's
 * accessible name read "{percent}% penuh". A terminal that cannot count its own users rendered
 * `0/3000` with an empty green bar, which reads as a unit with 3000 free slots when the truth is
 * that nobody has been assigned to it and nothing here can ask the unit anything.
 *
 * The pair is still worth drawing, because it is exactly what `assertCapacity` in `staff/sync.ts`
 * compares to refuse the next enrolment — and a refused enrolment is otherwise discovered by
 * somebody standing at a terminal. So the bar stays and is named as the limit it measures against.
 */
function CapacityBar({ enrolled, capacity }: { enrolled: number; capacity: number }): ReactNode {
  const { t } = useLabels();
  const safeCapacity = capacity > 0 ? capacity : 1;
  const ratio = enrolled / safeCapacity;
  const percent = Math.min(100, Math.round(ratio * 100));
  const tone = ratio >= 0.95 ? 'bg-rose-500' : ratio >= 0.8 ? 'bg-rose-400' : 'bg-slate-500';

  return (
    <div className="flex items-center gap-2">
      <div
        className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200"
        role="img"
        // Both figures and what the percentage is of: the bar is an image, so this sentence is
        // all a screen reader gets, and "% full" was the one claim nothing here measured.
        aria-label={t('dashboard.devices.capacity.aria', { enrolled, capacity, percent })}
      >
        <div className={cn('h-full', tone)} style={{ width: `${String(percent)}%` }} />
      </div>
      <span className="font-mono text-xs tabular-nums text-slate-600">
        {enrolled}
        <span className="text-slate-500">/{capacity}</span>
      </span>
    </div>
  );
}

function formatTime(iso: string): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '—';
  return when.toLocaleTimeString(formatterLocale(), { hour12: false });
}

function formatDateTime(iso: string): string {
  const when = new Date(iso);
  if (Number.isNaN(when.getTime())) return '—';
  return when.toLocaleString(formatterLocale(), {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatDrift(seconds: number): string {
  const absolute = Math.abs(seconds);
  const minutes = Math.floor(absolute / 60);
  const remainder = absolute % 60;
  const magnitude = minutes > 0 ? `${String(minutes)}m ${String(remainder)}s` : `${String(remainder)}s`;
  return `${seconds > 0 ? '+' : '-'}${magnitude}`;
}
