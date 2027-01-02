import {
  ChevronDown,
  Download,
  Eye,
  KeyRound,
  Pencil,
  RefreshCw,
  ShieldOff,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import { useNavigate, useOutletContext } from 'react-router';

import type { ShellContext } from '../components/layout/AppShell';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import { InfoTip } from '../components/InfoTip';
import { KeyValue, KeyValueList, PanelNote } from '../components/RecordPanel';
import { RemoveDialog } from '../components/RemoveDialog';
import { RevealSecret } from '../components/RevealSecret';
import {
  COLUMNS,
  Dot,
  FIELD,
  Fact,
  Field as SheetField,
  IconAction,
  Outcome,
  Row,
  SaveBar,
  SheetActions,
  SheetButton,
  SheetPage,
  SheetTable,
  StateText,
  StateWord,
  Toolbar,
  type SheetProps,
  type SheetState,
} from '../components/SettingsSheet';
import { Badge, Field } from '../components/ui';
import { useAuth } from '../lib/auth';
import {
  AGENT_BUILD_LABELS,
  AGENT_CREDENTIAL_PATH,
  AGENT_STATUS_LABELS,
  agentInstallCommand,
  agentsApi,
  type AgentRow,
  type IssuedAgentToken,
} from '../lib/agents-api';
import { api } from '../lib/api';
import { settingsApi } from '../lib/settings-api';
import { cn } from '../lib/cn';
import { T, TEnum, useLabels } from '../lib/translation';
import { Spinner } from './SettingsPage';
import {
  PROTOCOL_LABELS,
  REACHABILITY_LABELS,
  VENDOR_LABELS,
  formatDateTime,
  formatTime,
  lookupsApi,
} from '../lib/operations-api';
import {
  DeviceVendor,
  DriverOperation,
  OFFERED_VENDORS,
  VENDOR_PROTOCOLS,
  declares,
  defaultProtocolFor,
  isCallbackProtocol,
  supports,
  unavailableReason,
  usesStoredCredentials,
  type DriverCapabilities,
  type LabelKey,
  type UnavailableReason,
} from '@attendance/shared';

/** What `/api/ingest/stats` reports for the callback path. See `iclockStats()` on the server. */
interface CallbackIngest {
  path: string;
  handshakes: number;
  records: number;
  duplicates: number;
  /** Requests whose serial matched no registered terminal. The one number this tab exists for. */
  unregistered: number;
  outOfRange: number;
  undecodable: number;
  commandsSent: number;
  lastContactAt: string | null;
  /** Refused because the source address is public and not on the allowlist. */
  blocked: number;
  /**
   * The last public address turned away.
   *
   * This is how the allowlist gets filled in: the site's public address is something only the
   * server can observe, and the alternative was reading the journal on the host.
   */
  lastBlockedAddress: string | null;
  lastBlockedAt: string | null;
  /**
   * What the last request appeared to come from.
   *
   * Loopback here on a public installation means the reverse proxy is not forwarding the client
   * address, so every request reads as private and the allowlist cannot refuse anything.
   */
  lastSourceAddress: string | null;
}

/** Loopback in either form, which is what a proxy that forwards nothing looks like. */
function isLoopbackAddress(address: string): boolean {
  const value = address.replace(/^::ffff:/i, '');
  return value === '127.0.0.1' || value === '::1';
}

interface DeviceRow {
  id: number;
  name: string;
  /** Manufacturer, fixed once the record exists. */
  vendor: string;
  /** Transport, also fixed. A vendor can have several and they are not interchangeable. */
  protocol: string;
  host: string;
  port: number;
  useHttps: boolean;
  verifyTls: boolean;
  /**
   * The stored password is never returned, so the edit form starts it empty.
   *
   * Null on a protocol with no stored credential — TA Push identifies a unit by its serial
   * number, so there is no username to show rather than an empty one.
   */
  username: string | null;
  doorNo: number;
  locationId: number | null;
  model: string | null;
  /**
   * The unit's own serial, and on a callback protocol its only identity.
   *
   * Null is a working record on ISAPI — the probe fills it in — and a terminal that records
   * nothing on TA Push, because incoming scans are matched against this and nothing else.
   */
  serialNumber: string | null;
  firmware: string | null;
  macAddress: string | null;
  status: string;
  /**
   * Whether this terminal is still in service.
   *
   * Declared because `status` cannot be read without it. Every writer of `status` — the health
   * probe, the reconcile pull, a connector's heartbeat — stops the moment a terminal is
   * deactivated, so the stored value freezes at that instant and goes on describing a unit
   * nobody is watching. The server has always sent this field; the type simply never named it,
   * which is why a switched-off terminal kept badging its last fault as a current one.
   */
  active: boolean;
  clockDriftS: number | null;
  clockMode: string | null;
  faceCapacity: number;
  lastSeenAt: string | null;
  lastError: string | null;
  enrolled: number;
  location: { id: number; name: string } | null;
  /** Null when this server reaches the terminal itself. */
  agentId: number | null;
  /**
   * The connector's own state, sent beside every terminal it serves.
   *
   * A terminal behind a connector that never enrolled is not a broken terminal, and its own
   * `status` cannot say so: reconcile stops touching the row once it is assigned.
   */
  agent: { id: number; name: string; status: string } | null;
  /**
   * What this exact unit's driver says it can be asked to do, or null when nothing can drive it.
   *
   * Sent with every row by `/api/devices` — `capabilitiesFor` in `devices/registry.ts` — and the
   * only thing on this screen allowed to decide whether a control or a reading applies to a
   * terminal. The field has been in the response since the device editor started rendering its
   * tabs from it; this screen simply never read it, so two fleet tabs offered one protocol's
   * controls to every protocol and rendered the resulting absences as blanks.
   *
   * Declared here rather than re-derived from `protocol`, because a second capability list in the
   * browser is one free to drift from the driver it describes. That is the same reason the
   * connector selector in `DeviceDialog` no longer has a protocol gate.
   */
  capabilities: DriverCapabilities | null;
  syncState: {
    lastSerialNo: string;
    lastSyncAt: string | null;
    lastPushAt: string | null;
    recoveredByPull: number;
  } | null;
  /**
   * Whether this record may be deleted, decided by the server.
   *
   * Sent with the list because the trash icon has to be greyed out with its reason already on it,
   * rather than enabled and then refused — and the reason is four tables the browser cannot see.
   * `blockers` is ordered: evidence first, the deactivation step last, so the tooltip names the
   * permanent reason where there is one.
   */
  removal: {
    removable: boolean;
    blockers: Array<{ key: LabelKey; vars?: Record<string, number> }>;
  };
}

/**
 * Whether the server has to reach into a terminal, or the terminal dials out.
 *
 * Derived from the protocol rather than stored, so there is one source of truth. It decides
 * whether a remote site needs a VPN: a request/response protocol needs inbound access to the
 * unit for every operation — on Hikvision, including the call that configures push in the
 * first place — while a callback protocol needs none.
 */
function reachabilityOf(protocol: string): 'inbound' | 'outbound' {
  return isCallbackProtocol(protocol) ? 'outbound' : 'inbound';
}

// ---------------------------------------------------------------------------
// Reading a capability on a fleet row
//
// The same three questions, asked the same way, as `DeviceEditorPage` asks per terminal — and
// against the same `DriverCapabilities` the same route sends. These are pass-throughs to the
// shared predicates and hold no list of their own, which is the part that must not be duplicated:
// one protocol's answers live in its driver, and both screens read them from there.
//
//   declared and supported   — draw the control, enabled.
//   declared and unavailable — draw it disabled, with the driver's reason on it. Hiding it would
//                              hide the explanation, which is the actionable half.
//   not declared             — draw nothing. There is no concept to explain, and a greyed control
//                              for an operation the vendor never had reads as a fault or as a
//                              missing grant.
// ---------------------------------------------------------------------------

/** Whether this terminal can be asked to do one thing right now. */
function canDo(device: DeviceRow, operation: DriverOperation): boolean {
  return device.capabilities !== null && supports(device.capabilities, operation);
}

/** The driver's own reason this unit cannot perform an operation it has, or null. */
function why(device: DeviceRow, operation: DriverOperation): UnavailableReason | null {
  return device.capabilities === null ? null : unavailableReason(device.capabilities, operation);
}

/** Whether the protocol has no concept of an operation at all — the state that draws nothing. */
function undeclared(device: DeviceRow, operation: DriverOperation): boolean {
  return device.capabilities === null || !declares(device.capabilities, operation);
}

interface DeviceHealth {
  deviceId: number;
  status: string;
  clockDriftSeconds: number | null;
  clockMode: string | null;
  faceCapacity: number | null;
  enrolled: number | null;
  /** A registry key and its measurements, resolved here rather than on the server. */
  warnings: Array<{ key: LabelKey; vars?: Record<string, string | number> }>;
  error?: string;
}

interface IngestStats {
  heartbeats: number;
  events: number;
  rejected: number;
  undecodable: number;
  /** Parsed, but carried no event we could file. */
  ignored: number;
  lastContactAt: string | null;
  pushedEvents: number;
  pulledEvents: number;
  ingestPath: string;
  authMethod: string;
  /** The second ingest path, for terminals that dial out. */
  callback: CallbackIngest;
}

/**
 * Registry keys, not words.
 *
 * The same four states are badged on the dashboard, so the wording is shared rather than
 * written twice — two copies would need translating twice and could disagree about what
 * "degraded" is called.
 */
const STATUS_LABELS: Record<string, LabelKey> = {
  online: 'device.status.online',
  degraded: 'device.status.degraded',
  offline: 'device.status.offline',
  unknown: 'device.status.unknown',
  /**
   * Not a reachability state, which is why it is not in `DeviceStatus`.
   *
   * A deactivated terminal has a `status` column frozen at whatever it held when somebody
   * switched it off, and nothing ever updates it again — it is off the roster, off the probe and
   * off the connector's reports. So the stored value is a fact about the past being rendered as a
   * fact about now.
   */
  inactive: 'app.status.inactive',
};

const STATUS_STATES: Record<string, SheetState> = {
  online: 'ok',
  degraded: 'attention',
  offline: 'bad',
  unknown: 'off',
  // Not a fault. Switched off is a decision somebody made, not something to chase.
  inactive: 'off',
};

/**
 * The state to show, which is not always the state stored.
 *
 * `Device.status` is only written by things that are watching the unit: the health probe, the
 * reconcile pull, and a connector's heartbeat. All three stop the moment a terminal is
 * deactivated, so the column keeps whatever it held at that instant — forever.
 *
 * Found on a live installation. A duplicate ZKTeco row was switched off, and the list went on
 * badging it `DEGRADED` with its old "no serial number" warning, counting it in the chip totals,
 * and tinting its row amber. One of two terminals needing attention was a terminal somebody had
 * already dealt with.
 *
 * Derived here rather than written to the database, because the stored value is still the right
 * record of how the unit was last seen — it is what the editor shows and what a reactivated
 * terminal starts from. Only the reading is wrong, so only the reading is corrected.
 */
function effectiveStatus(device: { status: string; active: boolean }): string {
  return device.active ? device.status : 'inactive';
}

/**
 * How terminals reach this server, when one last delivered, and the highest serial seen.
 *
 * Moved here from the foot of the sidebar, where it sat on every screen for everybody. It is a
 * diagnostic for whoever looks after terminals: push delivery has no retry, so a serial that stops
 * rising while people are still scanning is the visible symptom of a unit that answers but has
 * stopped sending. The per-terminal serial is in the list below; this is the summary across all.
 *
 * Read from the shell's dashboard load rather than fetched again, so it is the same reading the
 * alerts in the bar above the page are drawn from.
 */
function ConnectionSummary(): ReactNode {
  const { t } = useLabels();
  const { data } = useOutletContext<ShellContext>();
  if (data === null) return null;

  const serial = data.devices.reduce((highest, device) => {
    const value = Number(device.lastSerialNo);
    return Number.isFinite(value) && value > highest ? value : highest;
  }, 0);

  const lastSync = data.devices
    .map((device) => device.lastSyncAt)
    .filter((value): value is string => value !== null)
    .sort()
    .at(-1);

  const mode =
    data.connectorMode === 'direct'
      ? t('settings.env.connectorMode.direct')
      : data.connectorMode === 'agent'
        ? t('settings.env.connectorMode.agent')
        : String(data.connectorMode);

  return (
    <p
      aria-label={t('device.summary.aria')}
      className="border-t border-slate-200 px-4 py-3 text-[13px] text-slate-500 md:px-6"
    >
      {t('device.summary.mode', { mode })}
      {' · '}
      {lastSync === undefined
        ? t('device.summary.sync.never')
        : t('device.summary.sync.at', { time: formatTime(lastSync) })}
      {' · '}
      {t('device.summary.serial', { serial })}
    </p>
  );
}

/** The chips, in the order a reader scans them: working, then not, then switched off. */
const STATUS_CHIPS = ['online', 'degraded', 'offline', 'unknown', 'inactive'] as const;

export function DevicesPage(): ReactNode {
  const { t } = useLabels();
  const [tab, setTab] = useState('list');
  const [count, setCount] = useState<number | null>(null);

  const reloadCount = useCallback(() => {
    void api
      .get<DeviceRow[]>('/api/devices')
      .then((rows) => setCount(rows.length))
      .catch(() => setCount(null));
  }, []);

  useEffect(reloadCount, [reloadCount]);

  return (
    <SheetPage
      title="device.title"
      help={t('device.subtitle')}
      tabsLabel={t('device.tabs.aria')}
      active={tab}
      onTab={setTab}
      tabs={[
        { id: 'list', label: 'device.tab.list', count: count ?? undefined },
        /*
         * Connectors sit on the device screen rather than under Integrations, because whoever
         * may add a terminal is whoever may add the machine that reaches it — which is also why
         * the routes reuse `settings.devices` instead of inventing a permission no role holds.
         */
        { id: 'connector', label: 'agent.tab' },
        /* Last: it is set up once per site and rarely opened again. */
        { id: 'connection', label: 'device.tab.connection' },
      ]}
    >
      {(actions) => (
        <>
          {tab === 'list' && <ListPanel actions={actions} onChanged={reloadCount} />}
          {tab === 'connector' && <ConnectorPanel actions={actions} />}
          {tab === 'connection' && <ConnectionPanel actions={actions} />}
        </>
      )}
    </SheetPage>
  );
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

/**
 * A terminal's failure, said for the person who has to do something about it.
 *
 * The stored message is the network layer's own — `UND_ERR_CONNECT_TIMEOUT … timeout: 10000ms`
 * — which is exact and tells whoever is standing in the ward nothing. Nearly every one of them
 * means the same thing: the unit did not answer. So that is said first, in words, and the
 * original is kept underneath in small type for whoever is asked to look into it.
 *
 * Anything not recognised is shown as it is. Guessing a friendly sentence for an error this
 * does not understand would be worse than the raw text.
 */
function ProblemText({ message }: { message: string }): ReactNode {
  const unreachable =
    /TIMEOUT|ETIMEDOUT|ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ENETUNREACH|ENOTFOUND|unreachable|tidak dapat dihubungi/i.test(
      message,
    );
  if (!unreachable) return message;

  return (
    <>
      <span className="block font-medium">
        <T k="device.error.unreachable" />
      </span>
      <span className="mt-1 block font-mono text-[11px] break-all opacity-70">{message}</span>
    </>
  );
}

function ListPanel({ actions, onChanged }: SheetProps & { onChanged: () => void }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const navigate = useNavigate();
  const [rows, setRows] = useState<DeviceRow[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<DeviceRow | null>(null);

  // Each row action is its own grant on the server, so each is offered only where it would pass.
  const maySync = can('settings.devices', 'sync');
  const mayFixClock = can('settings.devices', 'clock');
  const mayEdit = can('settings.devices', 'edit');
  /*
   * Live readings, by terminal, from the last "check now".
   *
   * This used to be a tab of its own listing the same terminals a second time with different
   * columns, which meant two tables to keep in mind and no single place that said how a terminal
   * was doing. The stored figures are in the row; what the check adds is in the row's detail.
   */
  const [health, setHealth] = useState<Map<number, DeviceHealth>>(new Map());
  const [checking, setChecking] = useState(false);
  const [ntpHost, setNtpHost] = useState('192.168.1.1');
  // Reading a terminal's users feeds the ID mapping screen, and that screen owns the grant.
  const mayImport = can('staff.mapping', 'import');
  /**
   * Removing a record is `delete`, not `edit`.
   *
   * Hidden rather than greyed when the grant is absent, like the export buttons: a control that
   * answers 403 teaches the operator the screen is broken rather than that they lack the
   * permission. Nobody holds this action until it is granted, so the icon is absent everywhere
   * until somebody ticks it in the role editor.
   */
  const mayRemove = can('settings.devices', 'delete');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.get<DeviceRow[]>('/api/devices'));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Asks every terminal how it is, now. Slow when one does not answer, hence on request. */
  async function recheck(): Promise<void> {
    setChecking(true);
    setError(null);
    setNotice(null);
    try {
      const checks = await api.get<DeviceHealth[]>('/api/devices/health');
      setHealth(new Map(checks.map((check) => [check.deviceId, check])));
      await load();
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.health.error.load'));
    } finally {
      setChecking(false);
    }
  }

  async function fixClock(device: DeviceRow): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.post<{ driftSeconds: number; timeMode: string }>(
        `/api/devices/${String(device.id)}/clock/ntp`,
        { host: ntpHost.trim(), intervalMinutes: 60 },
      );
      setNotice(
        t('device.health.ntp.done', {
          name: device.name,
          mode: result.timeMode,
          drift: result.driftSeconds,
        }),
      );
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.health.ntp.error'));
    } finally {
      setBusy(false);
    }
  }

  async function disableRemoteCheck(device: DeviceRow): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.post<{ ok: boolean; pending?: boolean }>(
        `/api/devices/${String(device.id)}/remote-check/disable`,
      );
      setNotice(
        t(result.pending === true ? 'device.health.remoteOff.queued' : 'device.health.remoteOff', {
          name: device.name,
        }),
      );
      await recheck();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.health.remoteOff.error'));
    } finally {
      setBusy(false);
    }
  }

  async function syncNow(row: DeviceRow): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.post<{ stored: number; duplicates: number; error?: string }>(
        `/api/devices/${String(row.id)}/sync`,
      );
      if (result.error === undefined) {
        setNotice(
          t('device.sync.done', {
            name: row.name,
            stored: result.stored,
            duplicates: result.duplicates,
          }),
        );
      }
      await load();
      // After the reload, which clears whatever was reported before it.
      if (result.error !== undefined) {
        setError(t('device.sync.failed', { name: row.name, error: result.error }));
      }
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.error.sync'));
    } finally {
      setBusy(false);
    }
  }

  async function importUsers(row: DeviceRow): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.post<{
        deviceUsers: number;
        autoMapped: number;
        needsReview: number;
      }>(`/api/devices/${String(row.id)}/import-users`);
      setNotice(
        t('device.import.done', {
          name: row.name,
          users: result.deviceUsers,
          mapped: result.autoMapped,
          review: result.needsReview,
        }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.error.import'));
    } finally {
      setBusy(false);
    }
  }

  const needle = search.trim().toLowerCase();
  const searched = rows.filter(
    (row) =>
      needle.length === 0 ||
      row.name.toLowerCase().includes(needle) ||
      row.host.toLowerCase().includes(needle),
  );
  const filtered =
    statusFilter === undefined
      ? searched
      : searched.filter((row) => effectiveStatus(row) === statusFilter);

  // Counted over the search but not over the chip, so choosing one does not zero the others.
  const counts = Object.fromEntries(
    STATUS_CHIPS.map((status) => [
      status,
      searched.filter((row) => effectiveStatus(row) === status).length,
    ]),
  );

  return (
    <>
      <SheetActions slot={actions}>
        <SheetButton busy={checking} disabled={loading} onClick={() => void recheck()}>
          <T k={checking ? 'device.live.checking' : 'device.health.recheck'} />
        </SheetButton>
        {can('settings.devices', 'create') && (
          <SheetButton tone="primary" onClick={() => setAdding(true)}>
            <T k="device.list.add" />
          </SheetButton>
        )}
      </SheetActions>

      <Outcome error={error} notice={notice} />

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('device.list.search')}
        refreshing={loading}
        onRefresh={() => {
          void load();
          onChanged();
        }}
      >
        <div className="-ml-2.5 flex flex-wrap gap-1">
          {STATUS_CHIPS.map((status) => (
            <button
              key={status}
              type="button"
              aria-pressed={statusFilter === status}
              onClick={() => setStatusFilter(statusFilter === status ? undefined : status)}
              className={cn(
                'inline-flex h-9 items-center gap-2 rounded-[1px] px-2.5 text-[13px] whitespace-nowrap',
                statusFilter === status
                  ? 'bg-slate-200/70 font-medium text-slate-900'
                  : 'text-slate-600 hover:bg-slate-100',
              )}
            >
              <Dot state={STATUS_STATES[status] ?? 'off'} />
              <StateWord>
                <TEnum k={STATUS_LABELS[status]} fallback={status} />
              </StateWord>
              <span className="text-slate-500 tabular-nums">{counts[status] ?? 0}</span>
            </button>
          ))}
        </div>
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {filtered.length === 0 ? (
          loading ? (
            <Spinner />
          ) : (
            <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">
              <T k="device.list.empty" />
            </p>
          )
        ) : (
          <SheetTable
            columns={[
              { label: 'device.column.name' },
              { label: 'device.column.address' },
              { label: 'device.column.clock', className: 'w-20' },
              { label: 'device.column.enrolled', className: 'w-32' },
              { label: 'device.column.seen', className: 'w-44' },
              { label: 'panel.column.status', className: 'w-36' },
              { label: 'panel.column.actions', className: 'w-36 text-right' },
            ]}
          >
            {filtered.map((row) => {
              const expanded = open === row.id;
              const drift = row.clockDriftS;
              const state = effectiveStatus(row);
              /*
                The first reason removal is refused, which is both the tooltip and the disabled
                test. Reading the absence of a blocker rather than the `removable` flag beside it
                keeps one rule on this side too.
              */
              const removeBlocker = row.removal.blockers[0];
              const warnings = health.get(row.id)?.warnings ?? [];

              return (
                <Fragment key={row.id}>
                  <tr
                    className={cn(
                      'align-top',
                      /*
                        A deactivated row is dimmed: it has already been dealt with, and is only
                        still listed so it can be found and switched back on.
                      */
                      state === 'inactive' && 'opacity-60',
                    )}
                  >
                    <td className="min-w-48">
                      <span className="block text-sm font-medium">{row.name}</span>
                      {/*
                        The manufacturer sits with the model rather than in its own column. On a
                        site running two brands it is the first thing needed to read the rest of
                        the row, but it does not earn a column of its own.
                      */}
                      <span className="block text-slate-500">
                        <TEnum k={VENDOR_LABELS[row.vendor]} fallback={row.vendor} />
                        {row.model !== null && ` · ${row.model}`}
                        {row.location !== null && ` · ${row.location.name}`}
                      </span>
                    </td>
                    <td className="min-w-44">
                      <AddressCell row={row} />
                    </td>
                    <td
                      className={cn(
                        'whitespace-nowrap tabular-nums',
                        isDrifting(drift) && 'font-medium text-rose-700',
                      )}
                    >
                      {drift === null ? '—' : signed(drift)}
                    </td>
                    {/*
                      Two numbers of different kinds: people this system has on record for the unit,
                      and the ceiling it enforces. They are shown together because this pair is what
                      `assertCapacity` in `staff/sync.ts` compares to refuse the next enrolment. The
                      row's details say where each one comes from.
                    */}
                    <td className="whitespace-nowrap tabular-nums">
                      {row.enrolled} <span className="text-slate-500">/ {row.faceCapacity}</span>
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {row.lastSeenAt === null
                        ? t('device.row.neverSeen')
                        : formatDateTime(row.lastSeenAt)}
                    </td>
                    <td>
                      <StateText state={STATUS_STATES[state] ?? 'off'}>
                        <TEnum k={STATUS_LABELS[state]} fallback={state} />
                      </StateText>
                      {/* Only after a check: a count nobody has measured would be a guess. */}
                      {warnings.length > 0 && (
                        <span className="block text-rose-700">
                          <T k="device.health.warnings" vars={{ count: warnings.length }} />
                        </span>
                      )}
                    </td>
                    <td>
                      <span className="flex justify-end">
                        <IconAction
                          label={t('device.row.edit')}
                          disabled={busy}
                          // To the editor page, not a dialog: its tabs of terminal settings need the
                          // viewport. Open to a viewer too; each tab there gates its own writes.
                          onClick={() => void navigate(`/tetapan/peranti/${String(row.id)}`)}
                        >
                          <Pencil className="size-4" aria-hidden />
                        </IconAction>
                        {/* Offered only where the driver can do it. */}
                        {maySync && canDo(row, DriverOperation.pullEvents) && (
                          <IconAction
                            label={t('device.row.sync')}
                            disabled={busy}
                            onClick={() => void syncNow(row)}
                          >
                            <RefreshCw className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        {mayImport && canDo(row, DriverOperation.listPeople) && (
                          <IconAction
                            label={t('device.row.importUsers')}
                            disabled={busy}
                            onClick={() => void importUsers(row)}
                          >
                            <Download className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        {mayRemove && (
                          <IconAction
                            danger
                            label={
                              removeBlocker === undefined
                                ? t('device.row.remove')
                                : t(removeBlocker.key, removeBlocker.vars)
                            }
                            disabled={busy || removeBlocker !== undefined}
                            onClick={() => setRemoving(row)}
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </IconAction>
                        )}
                        <IconAction
                          label={t(expanded ? 'panel.expand.close' : 'panel.expand.open', {
                            label: t('device.row.expand'),
                          })}
                          expanded={expanded}
                          onClick={() => setOpen(expanded ? null : row.id)}
                        >
                          <ChevronDown
                            className={cn('size-4', expanded && 'rotate-180')}
                            aria-hidden
                          />
                        </IconAction>
                      </span>
                    </td>
                  </tr>

                  {expanded && (
                    <tr className="bg-slate-50">
                      <td colSpan={7} className="px-4!">
                        <TerminalDetails
                          row={row}
                          check={health.get(row.id)}
                          busy={busy}
                          ntpHost={ntpHost}
                          onNtpHost={setNtpHost}
                          onFixClock={mayFixClock ? () => void fixClock(row) : null}
                          onDisableRemote={mayEdit ? () => void disableRemoteCheck(row) : null}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </SheetTable>
        )}
      </div>

      <ConnectionSummary />

      {adding && (
        <DeviceDialog
          onClose={() => setAdding(false)}
          onSaved={async (message) => {
            setAdding(false);
            setNotice(message);
            await load();
            onChanged();
          }}
        />
      )}

      {/*
        The second of the two steps. The first is deactivating the terminal, in its editor — the
        action above is greyed until that has happened, so by the time this opens the decision has
        already been made once, visibly and reversibly.

        The description says what else goes, because the row is not the only thing deleted: the
        pull cursor, uncollected commands, connector snapshots and unmapped identifiers go with it.
      */}
      {removing !== null && (
        <RemoveDialog
          title={<T k="device.remove.title" vars={{ name: removing.name }} />}
          titleText={t('device.remove.title', { name: removing.name })}
          description={
            <>
              <T k="device.remove.description" /> <T k="device.remove.note" />
            </>
          }
          submitLabel={<T k="device.remove.submit" />}
          onConfirm={async () => {
            const target = removing;
            /*
              Every field of `RemovalSweep` is declared, and every one is summed.

              The two halves have to be kept in step by hand: the shape is a type argument on
              `api.delete`, so a server reply that grows a field leaves `tsc` silent and the notice
              quietly under-reporting — the same web-type-disagrees-with-server-reply class as
              `DeviceSyncOutcome.pending`. `rosterReadings` and `rosterPeople` arrived with the
              terminal roster reading and were missed here exactly that way.
            */
            const outcome = await api.delete<{
              swept: {
                syncState: number;
                commands: number;
                snapshots: number;
                unmapped: number;
                rosterReadings: number;
                rosterPeople: number;
              };
            }>(`/api/devices/${String(target.id)}`);
            const swept = outcome.swept;
            setRemoving(null);
            setError(null);
            setNotice(
              t('device.removed', {
                name: target.name,
                rows:
                  swept.syncState +
                  swept.commands +
                  swept.snapshots +
                  swept.unmapped +
                  swept.rosterReadings +
                  swept.rosterPeople,
              }),
            );
            await load();
            onChanged();
          }}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

/** Past this a scan is filed at a time somebody would dispute. */
function isDrifting(drift: number | null): drift is number {
  return drift !== null && Math.abs(drift) > 30;
}

/** The sign is part of the reading, so it travels with the number. */
function signed(seconds: number): string {
  return `${seconds > 0 ? '+' : ''}${String(seconds)}s`;
}

/**
 * How a terminal is reached, or how it is known.
 *
 * A scheme and a port only where they describe how the unit is reached. On a callback protocol
 * the terminal dials out, so its address is only where it was last seen; the serial is shown
 * beside it, because that is its identity there — and its absence is why such a terminal records
 * nothing.
 */
function AddressCell({ row }: { row: DeviceRow }): ReactNode {
  const viaAgent = row.agent;
  return (
    <>
      <span className="block whitespace-nowrap">
        {usesStoredCredentials(row.protocol)
          ? `${row.useHttps ? 'https' : 'http'}://${row.host}:${String(row.port)}`
          : row.host}
      </span>
      {!usesStoredCredentials(row.protocol) &&
        (row.serialNumber !== null ? (
          <span className="block text-slate-500">{row.serialNumber}</span>
        ) : (
          // On a deactivated terminal this would warn of a consequence that cannot happen.
          row.active && (
            <span className="block text-rose-700">
              <T k="device.row.noSerial" />
            </span>
          )
        ))}
      {/* Said so that nobody opens a firewall inwards for a terminal that never needed it. */}
      {reachabilityOf(row.protocol) === 'outbound' && (
        <span className="block text-slate-500">
          <TEnum k={REACHABILITY_LABELS[reachabilityOf(row.protocol)]} fallback={row.protocol} />
        </span>
      )}
      {/*
        Who reaches it, when it is not this server. A connector that has not enrolled is why such a
        terminal reads as offline — not anything wrong with the unit.
      */}
      {viaAgent !== null && (
        <span
          className={cn('block', viaAgent.status === 'active' ? 'text-slate-500' : 'text-rose-700')}
        >
          <T k="device.row.viaAgent" vars={{ agent: viaAgent.name }} />
          {viaAgent.status !== 'active' && (
            <>
              {' · '}
              <span className="lowercase">
                <TEnum k={AGENT_STATUS_LABELS[viaAgent.status]} fallback={viaAgent.status} />
              </span>
            </>
          )}
        </span>
      )}
    </>
  );
}

/**
 * Everything known about one terminal, what the last "check now" read from it, and the two
 * faults this screen can put right itself.
 */
function TerminalDetails({
  row,
  check,
  busy,
  ntpHost,
  onNtpHost,
  onFixClock,
  onDisableRemote,
}: {
  row: DeviceRow;
  check: DeviceHealth | undefined;
  busy: boolean;
  ntpHost: string;
  onNtpHost: (value: string) => void;
  /** Null where the account may not do it. */
  onFixClock: (() => void) | null;
  onDisableRemote: (() => void) | null;
}): ReactNode {
  const { t } = useLabels();
  const sync = row.syncState;
  const at = (value: string | null | undefined): string =>
    value === null || value === undefined ? t('device.row.neverSeen') : formatDateTime(value);
  const warnings = check?.warnings ?? [];
  const remoteCheckOn = warnings.some((warning) => warning.key === 'device.warning.remoteCheck');
  const ntpReason = why(row, DriverOperation.configureNtp);
  const fixClock = undeclared(row, DriverOperation.configureNtp) ? null : onFixClock;
  const disableRemote = remoteCheckOn ? onDisableRemote : null;

  return (
    <div className="space-y-4 py-2">
      {row.lastError !== null && (
        <div role="alert" className="border-l-2 border-rose-600 pl-2.5 text-rose-700">
          <ProblemText message={row.lastError} />
        </div>
      )}
      {isDrifting(row.clockDriftS) && (
        <p className="border-l-2 border-rose-600 pl-2.5 text-rose-700">
          <T k="device.detail.drifted" vars={{ drift: signed(row.clockDriftS) }} />
        </p>
      )}

      <div className={COLUMNS}>
        <Fact label="device.detail.model" value={row.model ?? '—'} />
        <Fact label="device.detail.serial" value={row.serialNumber ?? '—'} />
        <Fact label="device.detail.location" value={row.location?.name ?? '—'} />
        <Fact label="device.detail.firmware" value={row.firmware ?? '—'} />
        <Fact label="device.detail.mac" value={row.macAddress ?? '—'} />
        {/* The terminal's own `timeMode` value, shown as it stores it. */}
        <Fact label="device.detail.clockMode" value={row.clockMode ?? '—'} />
        <Fact label="device.detail.lastSync" value={at(sync?.lastSyncAt)} />
        <Fact label="device.detail.lastPush" value={at(sync?.lastPushAt)} />
        {/*
          A climbing recovery count is the visible symptom of push being dropped. Nothing else
          reports it: events still arrive, just late.
        */}
        <Fact
          label="device.detail.recovered"
          help={
            (sync?.recoveredByPull ?? 0) > 0
              ? t('device.detail.recoveredNote', { count: sync?.recoveredByPull ?? 0 })
              : undefined
          }
          value={String(sync?.recoveredByPull ?? 0)}
        />
        <Fact
          label="device.detail.enrolled"
          help={t('device.detail.enrolled.source', {
            enrolled: row.enrolled,
            capacity: row.faceCapacity,
          })}
          value={`${String(row.enrolled)} / ${String(row.faceCapacity)}`}
        />
        <Fact
          label="device.column.serial"
          value={sync === null ? '—' : `#${sync.lastSerialNo}`}
        />
        {/* Kept apart from the stored figures, so a live reading is never taken for a record. */}
        <Fact
          label="device.live.title"
          help={t('device.live.hint')}
          value={
            check === undefined || check.error !== undefined
              ? '—'
              : t('device.live.reading', {
                  drift:
                    check.clockDriftSeconds === null ? '—' : `${String(check.clockDriftSeconds)}s`,
                  mode: check.clockMode ?? '—',
                  enrolled: check.enrolled ?? '—',
                })
          }
        />
      </div>

      {check?.error !== undefined && check.error !== row.lastError && (
        <div role="alert" className="border-l-2 border-rose-600 pl-2.5 text-rose-700">
          <ProblemText message={check.error} />
        </div>
      )}
      {warnings.length > 0 && (
        <ul className="space-y-1 border-l-2 border-rose-600 pl-2.5 text-rose-700">
          {warnings.map((warning) => (
            <li key={warning.key}>
              <T k={warning.key} vars={warning.vars} />
            </li>
          ))}
        </ul>
      )}

      {(fixClock !== null || disableRemote !== null) && (
        <div className={cn(COLUMNS, 'items-end border-t border-slate-200 pt-4')}>
          {fixClock !== null && (
            <>
              <SheetField
                id={`ntp-${String(row.id)}`}
                label="device.health.ntp"
                {...(ntpReason === null ? {} : { help: t(ntpReason.key, ntpReason.vars) })}
              >
                <input
                  id={`ntp-${String(row.id)}`}
                  value={ntpHost}
                  onChange={(event) => onNtpHost(event.target.value)}
                  disabled={ntpReason !== null}
                  className={FIELD}
                />
              </SheetField>
              <div>
                <SheetButton
                  disabled={busy || ntpHost.trim() === '' || ntpReason !== null}
                  onClick={fixClock}
                >
                  <T k="device.health.row.fixClock" />
                </SheetButton>
              </div>
            </>
          )}
          {disableRemote !== null && (
            <div>
              <SheetButton disabled={busy} onClick={disableRemote}>
                <T k="device.health.row.disableRemote" />
              </SheetButton>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Adding a terminal only.
 *
 * Editing moved to `/tetapan/peranti/:id`, because everything worth changing about a
 * terminal after it exists lives on the unit rather than in this record, and reading it
 * takes seven tabs. Creating is different: the record has to exist before anything can be
 * read from the address, so this asks for the minimum needed to reach it and probes.
 *
 * `verifyTls`, `doorNo` and `active` are deliberately absent — the schema defaults cover
 * a new unit, and the editor exposes them properly. This dialog used to send
 * `verifyTls: false` as a literal, which meant editing a terminal turned certificate
 * verification back off for anybody who had turned it on.
 */
function DeviceDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [name, setName] = useState('');
  const [vendor, setVendor] = useState<DeviceVendor>(DeviceVendor.hikvision);
  const [protocol, setProtocol] = useState<string>(defaultProtocolFor(DeviceVendor.hikvision));
  const [host, setHost] = useState('');
  const [port, setPort] = useState('443');
  const [useHttps, setUseHttps] = useState(true);
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [locationId, setLocationId] = useState('');
  const [locations, setLocations] = useState<Array<{ id: number; name: string }>>([]);
  /** Empty means direct, matching `Device.agentId` being null — the default and the existing behaviour. */
  const [agentId, setAgentId] = useState('');
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * Whether this protocol has a credential to ask for.
   *
   * A callback protocol has none, so the fields are hidden rather than shown empty and
   * optional. An optional password box on a form that cannot use one is a box somebody fills
   * in, and then believes protects the connection.
   */
  const needsCredentials = usesStoredCredentials(protocol);

  /**
   * Why the submit is off, in words, or null when it is not.
   *
   * One value for both the guard and the tooltip, so they cannot disagree — a button disabled by
   * one condition while its tooltip names another is worse than no tooltip. Ordered the way the
   * form is read, so the first missing field named is the first one somebody meets.
   */
  const blocked =
    name.trim() === ''
      ? t('device.dialog.blocked.name')
      : host.trim() === ''
        ? t('device.dialog.blocked.host')
        : !needsCredentials && serialNumber.trim() === ''
          ? t('device.dialog.blocked.serial')
          : needsCredentials && password === ''
            ? t('device.dialog.blocked.password')
            : null;

  /*
   * No protocol gate on the connector choice, and that is a change.
   *
   * It used to be offered for ISAPI only, because that was the only protocol a connector could
   * drive. From 0.3.0 one build serves both — it answers the callback path as well, relaying work
   * for a terminal that collects its own — so the gate would now withhold the arrangement that
   * exists precisely to keep a ZKTeco unit off the internet.
   *
   * Nothing replaces it with a second list, deliberately. Which protocols a build drives is a fact
   * about the code running at that site, and a copy of it here would be a copy free to drift from
   * the connector it describes. The connector reports what it drives, and the Connector tab names
   * any terminal assigned to a build that cannot — which is also the honest answer for a protocol
   * added later.
   */

  useEffect(() => {
    void lookupsApi
      .load()
      .then((data) => setLocations(data.locations))
      .catch(() => undefined);
    void agentsApi
      .list()
      .then(setAgents)
      .catch(() => undefined);
  }, []);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const result = await api.post<{ id: number; health: DeviceHealth | null }>('/api/devices', {
        name: name.trim(),
        vendor,
        protocol,
        host: host.trim(),
        port: Number(port),
        useHttps,
        // Omitted entirely for a protocol with no credentials, so the server stores null
        // rather than an empty string that would reach the wire and fail authentication.
        ...(needsCredentials ? { username: username.trim(), password } : {}),
        // Omitted when blank, so the probe's reading wins rather than an empty string
        // overwriting what the terminal reports.
        ...(serialNumber.trim() === '' ? {} : { serialNumber: serialNumber.trim() }),
        locationId: locationId === '' ? null : Number(locationId),
        // Omitted when direct, so a new row takes the server's own default rather than being told
        // null by a form that had nothing to say about it.
        ...(agentId === '' ? {} : { agentId: Number(agentId) }),
      });

      /*
        Three whole sentences rather than one assembled from a clause. The warning count is
        only there sometimes, and "unreachable" is not the same sentence with a number
        removed.
      */
      const health = result.health;
      await onSaved(
        health === null
          ? t('device.saved.added', { name })
          : health.error !== undefined
            ? t('device.saved.added.unreachable', { name, error: health.error })
            : health.warnings.length > 0
              ? t('device.saved.added.warnings', { name, count: health.warnings.length })
              : t('device.saved.added', { name }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="device.dialog.add" />}
      titleText={t('device.dialog.add')}
      description={<T k="device.dialog.description" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        {/*
          Make and protocol are fixed afterwards: every raw event and every ID mapping on the
          record belongs to this protocol's semantics, so the editor refuses to change it later.
          Each explanation sits behind its field's "i".
        */}
        <div className="grid items-end gap-x-6 gap-y-4 pb-2 sm:grid-cols-2">
          <SheetField id="terminal-name" label="device.dialog.name">
            <input
              id="terminal-name"
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('device.dialog.name.placeholder')}
              className={FIELD}
            />
          </SheetField>
          {/* Not a `FacetSelect`: no location is a real choice here, not the absence of a filter. */}
          <SheetField id="terminal-location" label="device.dialog.location">
            <select
              id="terminal-location"
              value={locationId}
              onChange={(event) => setLocationId(event.target.value)}
              className={FIELD}
            >
              <option value="">{t('device.dialog.location.none')}</option>
              {locations.map((row) => (
                <option key={row.id} value={String(row.id)}>
                  {row.name}
                </option>
              ))}
            </select>
          </SheetField>

          <SheetField id="terminal-vendor" label="device.dialog.vendor">
            <select
              id="terminal-vendor"
              value={vendor}
              onChange={(event) => {
                const next = event.target.value as DeviceVendor;
                setVendor(next);
                // Reset rather than preserved: the previous protocol belongs to the previous
                // vendor, and the server refuses a mismatched pair.
                setProtocol(defaultProtocolFor(next));
              }}
              className={FIELD}
            >
              {/* Only makes that can be driven. One with no driver would only ever sit offline. */}
              {Object.keys(VENDOR_PROTOCOLS)
                .filter(
                  (value) => value === vendor || OFFERED_VENDORS.includes(value as DeviceVendor),
                )
                .map((value) => (
                  <option key={value} value={value}>
                    {t(VENDOR_LABELS[value] ?? 'device.vendor.hikvision')}
                  </option>
                ))}
            </select>
          </SheetField>
          {/* Which way the connection runs is the consequence of this one choice. */}
          <SheetField
            id="terminal-protocol"
            label="device.dialog.protocol"
            help={t(
              needsCredentials ? 'device.dialog.reach.inbound' : 'device.dialog.reach.outbound',
            )}
          >
            <select
              id="terminal-protocol"
              value={protocol}
              onChange={(event) => setProtocol(event.target.value)}
              disabled={VENDOR_PROTOCOLS[vendor].length < 2}
              className={FIELD}
            >
              {VENDOR_PROTOCOLS[vendor].map((value) => (
                <option key={value} value={value}>
                  {t(PROTOCOL_LABELS[value] ?? 'device.protocol.isapi')}
                </option>
              ))}
            </select>
          </SheetField>

          {/*
            Port and HTTPS are asked only where the server dials the unit. On a callback protocol
            nothing here opens a connection to the terminal, so the address is only where it was
            last known to be.
          */}
          <SheetField
            id="terminal-host"
            label={needsCredentials ? 'device.dialog.host' : 'device.dialog.host.lastKnown'}
            {...(needsCredentials ? {} : { help: t('device.dialog.host.lastKnown.hint') })}
          >
            <input
              id="terminal-host"
              value={host}
              onChange={(event) => setHost(event.target.value)}
              placeholder="192.168.1.250"
              className={FIELD}
            />
          </SheetField>
          {needsCredentials && (
            <div className="flex items-end gap-6">
              <SheetField id="terminal-port" label="device.dialog.port">
                <input
                  id="terminal-port"
                  inputMode="numeric"
                  value={port}
                  onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
                  className={cn(FIELD, 'max-w-24')}
                />
              </SheetField>
              <label className="flex h-9 items-center gap-2 text-sm whitespace-nowrap text-slate-700">
                <input
                  type="checkbox"
                  checked={useHttps}
                  onChange={(event) => {
                    setUseHttps(event.target.checked);
                    setPort(event.target.checked ? '443' : '80');
                  }}
                  className="size-4 accent-brand-700"
                />
                <T k="device.dialog.https" />
              </label>
            </div>
          )}

          {/* On a callback protocol the serial IS the identity; the probe can read it elsewhere. */}
          <SheetField
            id="terminal-serial"
            label="device.dialog.serial"
            help={t(
              needsCredentials
                ? 'device.dialog.serial.hint.optional'
                : 'device.dialog.serial.hint.required',
            )}
          >
            <input
              id="terminal-serial"
              value={serialNumber}
              onChange={(event) => setSerialNumber(event.target.value)}
              className={FIELD}
            />
          </SheetField>
          {/* Who reaches this terminal. Offered for every protocol; see the note above `submit`. */}
          <SheetField
            id="terminal-agent"
            label="device.editor.field.agent"
            help={t('device.editor.field.agent.hint')}
          >
            <select
              id="terminal-agent"
              value={agentId}
              onChange={(event) => setAgentId(event.target.value)}
              className={FIELD}
            >
              <option value="">{t('device.editor.field.agent.direct')}</option>
              {agents.map((row) => (
                <option key={row.id} value={String(row.id)}>
                  {row.status === 'active'
                    ? row.name
                    : `${row.name} — ${t(AGENT_STATUS_LABELS[row.status] ?? 'agent.status.pending')}`}
                </option>
              ))}
            </select>
          </SheetField>

          {needsCredentials && (
            <>
              <SheetField id="terminal-username" label="device.dialog.username">
                <input
                  id="terminal-username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className={FIELD}
                />
              </SheetField>
              <SheetField
                id="terminal-password"
                label="device.dialog.password"
                help={t('device.dialog.credentialNote')}
              >
                <input
                  id="terminal-password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  className={FIELD}
                />
              </SheetField>
            </>
          )}
        </div>

        {/*
          The missing serial, where the editor already says it.

          A hint under the field was not enough: it reads as advice next to an optional box, and
          the only other signal was a submit button that did nothing when pressed. Same strip and
          same wording as the editor, so the two screens agree about what is wrong.
        */}
        {!needsCredentials && serialNumber.trim() === '' && (
          <div className="pb-2">
            <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="device.editor.field.serialIdentity.missing" />
            </PanelNote>
          </div>
        )}

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          /*
            The password is only required where the protocol uses one. Keeping it in the
            condition unconditionally would leave the submit button permanently disabled on a
            callback terminal, with no field on screen explaining why.
          */
          disabled={blocked !== null}
          /*
            And the reason travels with it.

            The button was disabled with nothing to explain it, which is the trap this project's
            own rule names: a dead control teaches somebody the screen is broken rather than that
            a field is missing. `submitTitle` is the same mechanism the connector update dialog
            uses for the same reason.
          */
          {...(blocked === null ? {} : { submitTitle: blocked })}
          submitLabel={<T k={busy ? 'device.dialog.probing' : 'device.dialog.submit.add'} />}
        />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Connection mode
// ---------------------------------------------------------------------------

function ConnectionPanel({ actions }: SheetProps): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [stats, setStats] = useState<IngestStats | null>(null);
  const [host, setHost] = useState('');
  const [port, setPort] = useState('8080');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** The ingest allowlist, as stored and as being edited. */
  const [allowIps, setAllowIps] = useState('');
  const [storedAllowIps, setStoredAllowIps] = useState('');
  const [allowEditable, setAllowEditable] = useState(false);

  const load = useCallback(async () => {
    try {
      const [deviceRows, ingest, settings] = await Promise.all([
        api.get<DeviceRow[]>('/api/devices'),
        api.get<IngestStats>('/api/ingest/stats'),
        settingsApi.load(),
      ]);
      setDevices(deviceRows);
      setStats(ingest);
      const stored =
        typeof settings.values['ingest.callbackAllowIps'] === 'string'
          ? settings.values['ingest.callbackAllowIps']
          : '';
      setStoredAllowIps(stored);
      setAllowIps(stored);
      // Narrowed server-side, so a disabled field is a disabled field rather than a save
      // that fails after the fact.
      setAllowEditable(settings.editableKeys.includes('ingest.callbackAllowIps'));
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.connection.error.load'));
    }
  }, [t]);

  async function saveAllowList(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await settingsApi.save({ 'ingest.callbackAllowIps': allowIps.trim() });
      setNotice(t('device.ingest.callback.allow.saved'));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, [load]);

  async function configurePush(device: DeviceRow): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.post<{ configured: string }>(
        `/api/devices/${String(device.id)}/push`,
        {
          host: host.trim(),
          port: Number(port),
          path: '/hik/events',
          useHttps: false,
          slot: 1,
        },
      );
      setNotice(
        t('device.push.done', { name: device.name, target: result.configured }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('device.push.error'));
    } finally {
      setBusy(false);
    }
  }

  /*
    Terminals this server can point at itself, which is two conditions and not one.

    Reached directly: one behind a connector is pointed at the connector from its own editor tab —
    this server cannot open a connection to it, and a button that tries is a request that hangs
    until it times out.

    And declaring `configureCallback`: a dial-out terminal collects its own work and has no push
    target to write, so the button below would have sent it this server's `/hik/events` and failed
    at the route. The protocol already says so; nothing here needs to know which protocol it is.
  */
  const pushTargets = devices.filter(
    (device) => device.agentId === null && canDo(device, DriverOperation.configureCallback),
  );

  /** Terminals on the callback path, and those among them that can never be matched. */
  const callbackTerminals = devices.filter((device) => isCallbackProtocol(device.protocol));
  const missingSerial = callbackTerminals.filter((device) => device.serialNumber === null);

  /*
    Which of them this server's own `/iclock` listener will ever see.

    The counters below come from `iclockStats()`, which measures that listener and nothing else. A
    terminal assigned to a connector dials the connector's listener on its own LAN and its records
    arrive here relayed in batches, so none of its traffic passes through the counted path. On a
    site whose only dial-out terminal is behind a connector the block therefore showed records 0,
    handshakes 0, unknown serial 0 permanently — which reads as ZKTeco ingest being broken rather
    than as being measured in the wrong place.

    `agentId` is what decides it, not the protocol: the protocol is what picks the listener, the
    connector is what decides whose listener it is.
  */
  const callbackDirect = callbackTerminals.filter((device) => device.agentId === null);
  const callbackViaAgent = callbackTerminals.filter((device) => device.agentId !== null);

  /*
    The address as the terminal must be configured with it, not as a bare path.

    `window.location.origin` is this browser's view of the server, which for every deployment of
    this application is also the address a dialling terminal uses — it is a public hostname in the
    cloud shape and the LAN address in the standalone one. A path alone left somebody to work out
    the host, and the host is the part that gets typed wrong.
  */
  const origin = window.location.origin;

  if (stats === null) return error !== null ? <Outcome error={error} /> : <Spinner />;

  const callback = stats.callback;
  const count = (value: number): 'bad' | undefined => (value > 0 ? 'bad' : undefined);
  /* Loopback here means the proxy in front hides every caller, so the list refuses nothing. */
  const proxyBlind =
    callback.lastSourceAddress !== null && isLoopbackAddress(callback.lastSourceAddress)
      ? callback.lastSourceAddress
      : null;

  return (
    <>
      {allowEditable && callbackTerminals.length > 0 && (
        <SaveBar
          slot={actions}
          dirty={allowIps.trim() !== storedAllowIps.trim()}
          busy={busy}
          onDiscard={() => setAllowIps(storedAllowIps)}
          onSave={() => void saveAllowList()}
        />
      )}

      <Outcome error={error} notice={notice} />

      {/*
        Two kinds of counter in one grid, and each says which it is behind its "i". The event totals
        are rows in the database; the rest live in the server's memory and start again at zero on
        every restart.
      */}
      <Row
        title="device.ingest.title"
        help={t('device.ingest.subtitle')}
        refresh={{ busy, run: () => void load() }}
      >
        <div className={COLUMNS}>
          <Fact
            label="device.ingest.pushed"
            help={t('device.ingest.scope.allTime')}
            value={String(stats.pushedEvents)}
          />
          <Fact
            label="device.ingest.pulled"
            help={t('device.ingest.scope.allTime')}
            value={String(stats.pulledEvents)}
          />
          {/* "Never" is only true when the log is empty too. */}
          <Fact
            label="device.ingest.lastContact"
            value={
              stats.lastContactAt === null
                ? t(
                    stats.pushedEvents + stats.pulledEvents > 0
                      ? 'device.ingest.lastContact.sinceRestart'
                      : 'device.row.neverSeen',
                  )
                : formatDateTime(stats.lastContactAt)
            }
          />
          <Fact
            label="device.ingest.heartbeats"
            help={t('device.ingest.scope.sinceRestart')}
            value={String(stats.heartbeats)}
          />
          <Fact
            label="device.ingest.rejected"
            help={t('device.ingest.scope.sinceRestart')}
            value={String(stats.rejected)}
          />
          {/*
            Above zero, a terminal is reaching us and its payload is being discarded, which is worse
            than it being unreachable: everything looks as if it works. So the sentence is printed.
          */}
          <Fact
            label="device.ingest.undecodable"
            help={t('device.ingest.scope.sinceRestart')}
            value={String(stats.undecodable)}
            state={count(stats.undecodable)}
          />
          <Fact
            label="device.ingest.ignored"
            help={t('device.ingest.scope.sinceRestart')}
            value={String(stats.ignored)}
            state={count(stats.ignored)}
          />
          <Fact label="device.ingest.path" value={stats.ingestPath} />
          <Fact label="device.ingest.auth" value={stats.authMethod} />
        </div>
        {stats.undecodable > 0 && (
          <Outcome error={t('device.ingest.undecodable.note', { count: stats.undecodable })} flush />
        )}
        {stats.ignored > 0 && (
          <Outcome error={t('device.ingest.ignored.note', { count: stats.ignored })} flush />
        )}
      </Row>

      {/*
        The second ingest path, shown only once a terminal is registered on it. Terminals that dial
        out identify themselves by serial number and authenticate with nothing, so this path fails
        in a way the other cannot: a unit calling in with a serial nobody registered is turned away.
      */}
      {callbackTerminals.length > 0 && (
        <>
          <Row
            title="device.ingest.callback.title"
            /*
              "Point the terminal at the address below" is false when every dial-out terminal here
              is pointed at its connector instead.
            */
            help={t(
              callbackDirect.length === 0
                ? 'device.ingest.callback.subtitle.viaAgent'
                : 'device.ingest.callback.subtitle',
            )}
          >
            <div className={COLUMNS}>
              <Fact label="device.ingest.callback.records" value={String(callback.records)} />
              <Fact label="device.ingest.callback.handshakes" value={String(callback.handshakes)} />
              <Fact
                label="device.ingest.lastContact"
                value={
                  callback.lastContactAt === null
                    ? t('device.row.neverSeen')
                    : formatDateTime(callback.lastContactAt)
                }
              />
              <Fact label="device.ingest.callback.commands" value={String(callback.commandsSent)} />
              {/* Always a configuration mistake, never traffic. */}
              <Fact
                label="device.ingest.callback.unregistered"
                value={String(callback.unregistered)}
                state={count(callback.unregistered)}
              />
              <Fact label="device.ingest.undecodable" value={String(callback.undecodable)} />
              <Fact label="device.ingest.callback.duplicates" value={String(callback.duplicates)} />
              <Fact label="device.ingest.callback.outOfRange" value={String(callback.outOfRange)} />
              {/* What the server saw, which is what the allowed addresses are matched against. */}
              <Fact
                label="device.ingest.callback.lastSource"
                value={callback.lastSourceAddress ?? t('device.row.neverSeen')}
              />
              <Fact label="device.ingest.path" value={`${origin}${callback.path}`} />
              <Fact label="device.ingest.auth" value={t('device.ingest.callback.auth.none')} />
            </div>

            {callback.unregistered > 0 && (
              <Outcome
                error={t('device.ingest.callback.unregistered.note', {
                  count: callback.unregistered,
                })}
                flush
              />
            )}
            {missingSerial.length > 0 && (
              <Outcome
                error={t('device.ingest.callback.missingSerial', {
                  names: missingSerial.map((device) => device.name).join(', '),
                })}
                flush
              />
            )}
            {/*
              Printed: it decides whether the zeros above are read as a fault. Not in red, because a
              terminal reached through a connector is the arrangement working as designed.
            */}
            {callbackViaAgent.length > 0 && (
              <Outcome
                notice={[
                  t('device.ingest.callback.viaAgent.note', {
                    names: callbackViaAgent
                      .map((device) =>
                        device.agent === null ? device.name : `${device.name} (${device.agent.name})`,
                      )
                      .join(', '),
                  }),
                  callbackDirect.length === 0 ? t('device.ingest.callback.viaAgent.only') : null,
                ]
                  .filter((part): part is string => part !== null)
                  .join(' ')}
                flush
              />
            )}
          </Row>

          {/*
            The only gate this path has. TA Push carries no credential — the identity is a serial
            number printed on the unit — so on a public address anybody who has read that sticker
            could file attendance. Private sources are trusted without a list; public ones are
            refused until named here.
          */}
          <Row
            title="device.ingest.callback.allow.group"
            help={t('device.ingest.callback.allow.empty.note')}
          >
            <div className={COLUMNS}>
              <SheetField
                id="allow-sources"
                label="device.ingest.callback.allow.label"
                help={`${t('device.ingest.callback.allow.hint')} ${t('device.ingest.callback.allow.actions.hint')}`}
                span={2}
              >
                <input
                  id="allow-sources"
                  value={allowIps}
                  disabled={!allowEditable}
                  onChange={(event) => setAllowIps(event.target.value)}
                  placeholder="203.0.113.7, 203.0.113.0/24"
                  className={FIELD}
                />
              </SheetField>
            </div>
            {proxyBlind !== null && (
              <Outcome
                error={t('device.ingest.callback.proxyBlind', {
                  address: proxyBlind,
                  header: 'X-Forwarded-For',
                })}
                flush
              />
            )}
            {/* The address to paste: a site's public address is a fact only the server has seen. */}
            {callback.lastBlockedAddress !== null && (
              <Outcome
                error={t('device.ingest.callback.blocked.note', {
                  count: callback.blocked,
                  address: callback.lastBlockedAddress,
                  when:
                    callback.lastBlockedAt === null ? '' : formatDateTime(callback.lastBlockedAt),
                })}
                flush
              />
            )}
          </Row>
        </>
      )}

      {/* Writing the push target is the `sync` grant, so the section exists only for it. */}
      {can('settings.devices', 'sync') && pushTargets.length > 0 && (
        <Row title="device.push.title" help={t('device.push.subtitle')}>
          <div className={COLUMNS}>
            <SheetField id="push-host" label="device.push.host" span={2}>
              <input
                id="push-host"
                value={host}
                onChange={(event) => setHost(event.target.value)}
                placeholder="192.168.1.102"
                className={FIELD}
              />
            </SheetField>
            <SheetField id="push-port" label="device.dialog.port">
              <input
                id="push-port"
                inputMode="numeric"
                value={port}
                onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
                className={cn(FIELD, 'max-w-24')}
              />
            </SheetField>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {pushTargets.map((device) => (
              <SheetButton
                key={device.id}
                disabled={busy || host.trim() === ''}
                onClick={() => void configurePush(device)}
              >
                {device.name}
              </SheetButton>
            ))}
          </div>
        </Row>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Connector
//
// The machines that reach terminals this server cannot route to. This tab exists so an
// enrolment token is issued from a screen rather than from `create-agent.mts` on the host —
// the CLI put the one credential that matters in a shell command typed by whoever had SSH,
// which is a different set of people from whoever is allowed to add a terminal.
// ---------------------------------------------------------------------------

function ConnectorPanel({ actions }: SheetProps): ReactNode {
  const { t } = useLabels();
  const [rows, setRows] = useState<AgentRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [revealed, setRevealed] = useState<{ issued: IssuedAgentToken; reissued: boolean } | null>(
    null,
  );
  const [revoking, setRevoking] = useState<AgentRow | null>(null);
  const [removing, setRemoving] = useState<AgentRow | null>(null);
  const [viewing, setViewing] = useState<AgentRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await agentsApi.list());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('agent.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function reissue(row: AgentRow): Promise<void> {
    setError(null);
    setNotice(null);
    try {
      setRevealed({ issued: await agentsApi.reissue(row.id), reissued: true });
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('agent.error.reissue'));
    }
  }

  /*
    Both let the failure through rather than catching it. `RemoveDialog` shows a thrown error inside
    the dialog and stays open, which is where somebody is looking — a strip on the page behind it
    would be read after the dialog was already dismissed.
  */
  async function revoke(row: AgentRow): Promise<void> {
    await agentsApi.revoke(row.id);
    setRevoking(null);
    setError(null);
    setNotice(t('agent.revoked', { name: row.name }));
    await load();
  }

  async function remove(row: AgentRow): Promise<void> {
    await agentsApi.remove(row.id);
    setRemoving(null);
    setError(null);
    setNotice(t('agent.deleted', { name: row.name }));
    await load();
  }

  const needle = search.trim().toLowerCase();
  const filtered = rows.filter(
    (row) => needle.length === 0 || row.name.toLowerCase().includes(needle),
  );

  /*
   * One note, shown only when it names something to do.
   *
   * A connector in `pending` has never enrolled, which means the installer was never run at that
   * site. Terminals assigned to it report exactly like broken units — offline, nothing arriving —
   * so without this line somebody drives to a hospital to inspect a terminal that is working.
   */
  const pending = rows.filter((row) => row.status === 'pending').length;

  return (
    <>
      <SheetActions slot={actions}>
        <SheetButton tone="primary" onClick={() => setCreating(true)}>
          <T k="agent.add" />
        </SheetButton>
      </SheetActions>

      <Outcome error={error} notice={notice} />
      {pending > 0 && <Outcome notice={t('agent.pending.note')} />}

      <Toolbar
        search={search}
        onSearch={setSearch}
        placeholder={t('agent.search')}
        refreshing={loading}
        onRefresh={() => void load()}
      >
        <p className="flex items-center gap-0.5 text-[13px] text-slate-600">
          <T k="agent.count" vars={{ count: rows.length }} />
          <InfoTip label={t('agent.tab')} text={t('agent.subtitle')} />
        </p>
      </Toolbar>

      <div className="px-4 pb-4 md:px-6">
        {filtered.length === 0 ? (
          loading ? (
            <Spinner />
          ) : (
            <p className="border-t border-slate-200 py-10 text-center text-sm text-slate-500">
              <T k="agent.empty" />
            </p>
          )
        ) : (
          <SheetTable
            columns={[
              { label: 'agent.column.name' },
              { label: 'agent.column.devices', className: 'w-24' },
              { label: 'agent.column.queued', className: 'w-24' },
              { label: 'agent.column.version', className: 'w-24' },
              { label: 'agent.column.address', className: 'w-44' },
              { label: 'agent.column.seen', className: 'w-44' },
              { label: 'panel.column.status', className: 'w-32' },
              { label: 'panel.column.actions', className: 'w-36 text-right' },
            ]}
          >
            {filtered.map((row) => {
              /*
                A silent connector is not shown as active. The credential is, but the word is read
                as "this site is working". One holding a terminal its build cannot drive is marked
                too, because nothing else in the row says so; its details name the terminal.
              */
              const state: SheetState = row.silent
                ? 'bad'
                : row.status === 'active'
                  ? row.protocolMismatch.length > 0
                    ? 'attention'
                    : 'ok'
                  : row.status === 'pending'
                    ? 'attention'
                    : 'off';
              return (
                <tr key={row.id} className="align-top">
                  <td className="min-w-48">
                    <span className="block text-sm font-medium">{row.name}</span>
                    {/* What the connector's own log lines carry. */}
                    <span className="block text-slate-500">{row.agentKey}</span>
                  </td>
                  <td className="tabular-nums">{row.devices}</td>
                  {/* Beside the terminal count: terminals with a rising queue is a site collecting
                      nothing. */}
                  <td className={cn('tabular-nums', row.queued > 0 && 'font-medium text-rose-700')}>
                    {row.queued}
                  </td>
                  <td className="whitespace-nowrap">{row.version ?? '—'}</td>
                  <td className="whitespace-nowrap">
                    {row.lanHost === null
                      ? t('agent.row.noAddress')
                      : `${row.lanHost}${row.lanPort === null ? '' : `:${String(row.lanPort)}`}`}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {row.lastSeenAt === null
                      ? t('agent.row.neverSeen')
                      : formatDateTime(row.lastSeenAt)}
                    {row.backlog !== null && row.backlog.spooled > 0 && (
                      <span className="block text-rose-700">
                        <T k="agent.row.backlog" vars={{ count: row.backlog.spooled }} />
                      </span>
                    )}
                  </td>
                  <td>
                    <StateText state={state}>
                      <TEnum
                        k={AGENT_STATUS_LABELS[row.silent ? 'silent' : row.status]}
                        fallback={row.status}
                      />
                    </StateText>
                  </td>
                  <td>
                    <span className="flex justify-end">
                      <IconAction label={t('agent.row.view')} onClick={() => setViewing(row)}>
                        <Eye className="size-4" aria-hidden />
                      </IconAction>
                      <IconAction label={t('agent.row.reissue')} onClick={() => void reissue(row)}>
                        <KeyRound className="size-4" aria-hidden />
                      </IconAction>
                      {/*
                        Disabled with the reason in the tooltip rather than live and answering 409.
                        Revoking with terminals still attached leaves them pointing at a connector
                        that can no longer deliver.
                      */}
                      <IconAction
                        label={
                          row.devices > 0
                            ? t('agent.row.revokeBlocked', { count: row.devices })
                            : t('agent.row.revoke')
                        }
                        disabled={row.devices > 0 || row.status === 'revoked'}
                        onClick={() => setRevoking(row)}
                      >
                        <ShieldOff className="size-4" aria-hidden />
                      </IconAction>
                      {/*
                        Two distinct reasons because they call for different actions: terminals
                        attached means move them, still active means withdraw first.
                      */}
                      <IconAction
                        danger
                        label={
                          row.devices > 0
                            ? t('agent.row.deleteBlocked.devices', { count: row.devices })
                            : row.status === 'active'
                              ? t('agent.row.deleteBlocked.active')
                              : t('agent.row.delete')
                        }
                        disabled={row.devices > 0 || row.status === 'active'}
                        onClick={() => setRemoving(row)}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </IconAction>
                    </span>
                  </td>
                </tr>
              );
            })}
          </SheetTable>
        )}
      </div>

      {creating && (
        <CreateAgentDialog
          onClose={() => setCreating(false)}
          onCreated={(issued) => {
            setCreating(false);
            setNotice(t('agent.created', { name: issued.name }));
            setRevealed({ issued, reissued: false });
            void load();
          }}
        />
      )}

      {revealed !== null && (
        <RevealSecret
          title={t(revealed.reissued ? 'agent.reissue.title' : 'agent.reveal.title')}
          label={t('agent.reveal.label')}
          value={agentInstallCommand(revealed.issued)}
          note={t('agent.reveal.note', { minutes: revealed.issued.ttlMinutes })}
          hint={
            <>
              <T
                k="agent.reveal.hint"
                vars={{ path: <code className="text-slate-600">{AGENT_CREDENTIAL_PATH}</code> }}
              />
              {revealed.reissued && (
                <>
                  {' '}
                  <T k="agent.reissue.note" />
                </>
              )}
            </>
          }
          onClose={() => setRevealed(null)}
        />
      )}

      {/*
        Through the shared confirm, like every other destructive action. The connector's name was a
        line of body text under the description; it belongs in the title, which is where every
        other one of these names its record.
      */}
      {revoking !== null && (
        <RemoveDialog
          title={<T k="agent.revoke.title" vars={{ name: revoking.name }} />}
          titleText={t('agent.revoke.title', { name: revoking.name })}
          description={<T k="agent.revoke.description" />}
          submitLabel={<T k="agent.revoke.submit" />}
          onConfirm={() => revoke(revoking)}
          onClose={() => setRevoking(null)}
        />
      )}

      {viewing !== null && (
        <AgentDetailDialog
          row={viewing}
          onClose={() => setViewing(null)}
          onUpdated={async (message) => {
            setViewing(null);
            setNotice(message);
            await load();
          }}
        />
      )}

      {removing !== null && (
        <RemoveDialog
          title={<T k="agent.delete.title" vars={{ name: removing.name }} />}
          titleText={t('agent.delete.title', { name: removing.name })}
          description={<T k="agent.delete.description" />}
          submitLabel={<T k="agent.delete.submit" />}
          onConfirm={() => remove(removing)}
          onClose={() => setRemoving(null)}
        />
      )}
    </>
  );
}

/**
 * What one connector reports about itself, and the one action that changes it.
 *
 * A dialog rather than an expanding row, because the build comparison is the reason somebody opens
 * it and that comparison needs both numbers side by side with room for the explanation of what
 * pressing the button will do.
 */
function AgentDetailDialog({
  row,
  onClose,
  onUpdated,
}: {
  row: AgentRow;
  onClose: () => void;
  onUpdated: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pending = row.updateRequestedAt !== null;

  /*
   * Three reasons the button is off, and each names a different next step: nothing to do, nothing
   * installed yet, or an attempt already waiting. One shared "cannot update" would leave the
   * operator guessing which applies.
   */
  const blocked =
    row.buildStatus === 'current'
      ? t('agent.update.disabled.current', { version: row.targetVersion })
      : row.buildStatus === 'unknown'
        ? t('agent.update.disabled.unknown')
        : pending
          ? t('agent.update.disabled.pending')
          : null;

  async function requestUpdate(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await agentsApi.update(row.id);
      await onUpdated(t('agent.update.requested'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('agent.error.update'));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="agent.detail.title" />}
      titleText={t('agent.detail.title')}
      description={<T k="agent.detail.subtitle" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        <div>
          <p className="font-medium text-slate-800">{row.name}</p>
          <p className="text-xs text-slate-500">{row.agentKey}</p>
        </div>

        <KeyValueList>
          <KeyValue
            label={<T k="agent.detail.reported" />}
            value={row.version ?? <T k="agent.detail.never" />}
            mono
          />
          <KeyValue label={<T k="agent.detail.target" />} value={row.targetVersion} mono />
          <KeyValue
            label={<T k="panel.column.status" />}
            value={
              <Badge
                tone={
                  row.buildStatus === 'current'
                    ? 'success'
                    : row.buildStatus === 'outdated'
                      ? 'danger'
                      : 'neutral'
                }
                className="uppercase"
              >
                <TEnum k={AGENT_BUILD_LABELS[row.buildStatus]} fallback={row.buildStatus} />
              </Badge>
            }
          />
          <KeyValue
            label={<T k="agent.detail.lan" />}
            value={
              row.lanHost === null ? (
                <T k="agent.row.noAddress" />
              ) : (
                `${row.lanHost}${row.lanPort === null ? '' : `:${String(row.lanPort)}`}`
              )
            }
            mono
          />
          {/*
            What the running build says it can drive.
 
            Three states, like the build comparison above it: a list, an empty list, or no report at
            all. Null is the connector on code older than 0.3.0, which said nothing — rendering that
            as "none" would read as a broken site rather than an old one.
          */}
          <KeyValue
            label={<T k="agent.detail.protocols" />}
            value={
              row.protocols === null ? (
                <T k="agent.detail.protocols.unreported" />
              ) : row.protocols.length === 0 ? (
                <T k="agent.detail.protocols.none" />
              ) : (
                row.protocols
                  .map((protocol) =>
                    t(PROTOCOL_LABELS[protocol] ?? 'agent.detail.protocols.unknown', { protocol }),
                  )
                  .join(' · ')
              )
            }
            mono={false}
          />
          <KeyValue label={<T k="agent.detail.devices" />} value={row.devices} />
          <KeyValue label={<T k="agent.detail.queued" />} value={row.queued} />
          {/*
            Scans the site is still holding. The number that says "attendance is missing here but
            not lost", which nothing on this screen said before.
          */}
          <KeyValue
            label={<T k="agent.detail.backlog" />}
            value={
              row.backlog === null ? (
                <T k="agent.detail.backlog.unknown" />
              ) : row.backlog.spooled === 0 ? (
                <T k="agent.detail.backlog.none" />
              ) : (
                <T
                  k="agent.detail.backlog.held"
                  vars={{
                    count: row.backlog.spooled,
                    minutes: Math.ceil((row.backlog.oldestSeconds ?? 0) / 60),
                  }}
                />
              )
            }
            mono={false}
          />
          {/* When the installer actually ran, which is not the same as when the row was created. */}
          <KeyValue
            label={<T k="agent.detail.enrolled" />}
            value={
              row.enrolledAt === null ? <T k="agent.detail.never" /> : formatDateTime(row.enrolledAt)
            }
          />
          <KeyValue
            label={<T k="agent.detail.lastSeen" />}
            value={
              row.lastSeenAt === null ? <T k="agent.detail.never" /> : formatDateTime(row.lastSeenAt)
            }
          />
          <KeyValue
            label={<T k="agent.detail.publicAddress" />}
            value={row.lastAddress ?? <T k="agent.detail.never" />}
            mono
          />
        </KeyValueList>

        {/*
          Terminals this build cannot drive, named here rather than as a strip over the list.

          This is where the fix is: updating the connector is the usual answer, and the button for it
          is a few lines below. A note over the table would state the problem a long way from the one
          control that resolves it — and the list already carries one strip, for a connector that has
          never enrolled.

          The symptom is worth stating because it is indistinguishable from hardware failure: the
          connector leaves such a terminal off its roster, so it delivers nothing and shows offline.
        */}
        {row.protocolMismatch.length > 0 && (
          <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T
              k="agent.mismatch.note"
              vars={{
                count: row.protocolMismatch.length,
                terminals: row.protocolMismatch
                  .map(
                    (device) =>
                      `${device.name} (${t(
                        PROTOCOL_LABELS[device.protocol] ?? 'agent.detail.protocols.unknown',
                        { protocol: device.protocol },
                      )})`,
                  )
                  .join(', '),
              }}
            />
          </PanelNote>
        )}

        {/*
          The failure is shown above the note, because it is what the operator came back for.
          A previous attempt's reason beside a fresh button is the difference between "try again"
          and "go and look at the machine".
        */}
        {row.updateError !== null && (
          <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T
              k="agent.update.failed"
              vars={{
                time: row.updateErrorAt === null ? '' : formatDateTime(row.updateErrorAt),
                // A connector before 0.2.2 sent a sentence of its own, with no stage to translate.
                reason: row.updateErrorKey === null ? row.updateError : <T k={row.updateErrorKey} />,
              }}
            />
            {/*
              What git or npm printed, kept whole and as printed. It is the line somebody at the
              machine will search for, and a summary of it would be one more thing to translate
              back before it could be looked up.
            */}
            {row.updateErrorKey !== null && row.updateError !== '' && (
              <code className="mt-1.5 block font-mono text-[11px] break-all whitespace-pre-wrap">
                {row.updateError}
              </code>
            )}
          </PanelNote>
        )}

        {pending && row.updateError === null && (
          <PanelNote tone="info">
            <T
              k="agent.update.pending"
              vars={{ time: formatDateTime(row.updateRequestedAt ?? '') }}
            />
          </PanelNote>
        )}

        <div className="pb-2">
          <PanelNote>
            <T k="agent.update.note" />
          </PanelNote>
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void requestUpdate()}
          busy={busy}
          disabled={blocked !== null}
          submitLabel={<T k="agent.update.action" />}
          {...(blocked === null ? {} : { submitTitle: blocked })}
        />
      </div>
    </Dialog>
  );
}

/**
 * Creates a connector and hands back its enrolment token.
 *
 * Name only. A connector has no other configuration: the roster arrives from the cloud on every
 * heartbeat, and the LAN address is reported by the connector because only it knows which
 * interface it is reachable on. A form asking for either would be a second copy of the truth.
 */
function CreateAgentDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (issued: IssuedAgentToken) => void;
}): ReactNode {
  const { t } = useLabels();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      onCreated(await agentsApi.create(name.trim()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('agent.error.create'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="agent.dialog.new" />}
      titleText={t('agent.dialog.new')}
      description={<T k="agent.dialog.new.description" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        <Field
          label={<T k="agent.dialog.name" />}
          hint={<T k="agent.dialog.name.hint" />}
          value={name}
          maxLength={120}
          onChange={(event) => setName(event.target.value)}
        />

        {/*
          What a connector is, read at the moment one is being created.

          Informational rather than a warning now. It used to say a connector drives ISAPI only and
          carried an amber strip, because assigning anything else produced a site that looked
          configured and recorded nothing. One build serves both protocols from 0.3.0, and the case
          that is still wrong — a terminal on a build too old to drive it — is named against the
          connector itself, where the update button is.
        */}
        <div className="pb-2">
          <PanelNote>
            <T k="agent.note.protocols" />
          </PanelNote>
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={name.trim().length === 0}
          submitLabel={<T k="agent.dialog.submit" />}
        />
      </div>
    </Dialog>
  );
}
