import {
  DriverOperation,
  declares,
  supports,
  unavailableReason,
  usesStoredCredentials,
  type DriverCapabilities,
  type LabelKey,
  type UnavailableReason,
} from '@attendance/shared';
import {
  Activity,
  ArrowLeft,
  ClipboardList,
  Clock,
  DoorOpen,
  Loader2,
  Plug,
  Power,
  Radio,
  Satellite,
  Save,
  ScanFace,
  Search,
  Settings2,
  ShieldCheck,
  Stethoscope,
  TriangleAlert,
  Unlock,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router';

import {
  ControlCell,
  ControlGrid,
  RadioControl,
  SelectControl,
  SettingRow,
  StaticControl,
  Switch,
  TextControl,
  type RadioOption,
} from '../components/ChannelForm';
import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  PanelActions,
  PanelBody,
  PanelNote,
  PanelSection,
  PanelTabs,
  SettingsGroup,
  SettingsStack,
} from '../components/RecordPanel';
import { Badge, Button } from '../components/ui';
import { AGENT_STATUS_LABELS, agentsApi, type AgentRow } from '../lib/agents-api';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  PROTOCOL_LABELS,
  VENDOR_LABELS,
  formatDateTime,
  lookupsApi,
} from '../lib/operations-api';
import { T, TEnum, useLabels } from '../lib/translation';

/**
 * Per-terminal editor.
 *
 * One page rather than a dialog, for the reason the role editor is a page: seven tabs of
 * settings need the viewport, and a dialog would hide the group whose control is being
 * changed. The device list keeps its own fleet-level tabs; this is the other axis.
 *
 * The split that shapes every tab: the first one saves to this database, and the rest
 * read and write the terminal live over ISAPI. Mixing them would give one Save button
 * where half the fields go to MySQL and half go to a door lock — and when the terminal is
 * unreachable, half the form would work and half would not, with nothing saying which.
 *
 * Terminal settings are deliberately not mirrored into the database. A cached copy is a
 * second version of the truth, and the moment somebody changes a setting at the keypad
 * the screen is confidently wrong. So an offline unit renders as unreadable rather than
 * as its last known values.
 */
export function DeviceEditorPage(): ReactNode {
  const params = useParams<{ id?: string }>();
  const { t } = useLabels();
  const deviceId = Number(params.id);

  const [tab, setTab] = useState('connection');
  const [device, setDevice] = useState<DeviceRecord | null>(null);
  const [health, setHealth] = useState<DeviceHealth | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const loadRecord = useCallback(async () => {
    try {
      const rows = await api.get<DeviceRecord[]>('/api/devices');
      const found = rows.find((row) => row.id === deviceId) ?? null;
      setDevice(found);
      setLoadError(found === null ? t('device.editor.notFound') : null);
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : t('device.editor.error.load'));
    }
  }, [deviceId, t]);

  useEffect(() => {
    void loadRecord();
  }, [loadRecord]);

  async function recheck(): Promise<void> {
    setChecking(true);
    try {
      setHealth(await api.post<DeviceHealth>(`/api/devices/${String(deviceId)}/check`));
      await loadRecord();
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : t('device.editor.error.check'));
    } finally {
      setChecking(false);
    }
  }

  if (loadError !== null && device === null) {
    return (
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <PanelBody>
          <Feedback error={loadError} />
        </PanelBody>
      </section>
    );
  }

  if (device === null) {
    return (
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex min-h-64 items-center justify-center">
          <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
        </div>
      </section>
    );
  }

  const status = health?.status ?? device.status;

  /**
   * The live tabs this terminal actually has, and nothing else.
   *
   * A tab is drawn when the protocol declares at least one of the operations it is built on.
   * `declares` rather than `supports`, so a tab whose controls exist but are unavailable on this
   * firmware still appears and carries the reason — hiding it would hide the explanation, and the
   * explanation is the actionable half.
   */
  const capabilities = device.capabilities;
  const liveTabs =
    capabilities === null
      ? []
      : LIVE_TABS.filter((entry) =>
          entry.operations.some((operation) => declares(capabilities, operation)),
        );

  /*
    Falls back to Connection when the selected tab is no longer on offer.

    Reachable: saving the Connection tab reloads the record, and assigning a connector changes
    which driver the row resolves to. Without this the panel below the strip would render nothing
    with no tab marked active.
  */
  const activeTab = liveTabs.some((entry) => entry.id === tab) ? tab : 'connection';

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <BackLink />
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-800">
              {device.name}
              <Badge tone={STATUS_TONE[status] ?? 'neutral'}>
                <TEnum k={STATUS_LABELS[status]} fallback={status} />
              </Badge>
              {!device.active && (
                <Badge tone="neutral">
                  <T k="app.status.inactive" />
                </Badge>
              )}
            </h1>
            {/*
              Model, address and serial on one line. This is the strip that answers "am I
              editing the terminal I think I am" before any control below is touched.
            */}
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {[
                device.model ?? t('device.editor.unknownModel'),
                `${device.host}:${String(device.port)}`,
                device.serialNumber === null ? null : `#${device.serialNumber}`,
              ]
                .filter((part): part is string => part !== null)
                .join(' · ')}
            </p>
          </div>
        </div>

        <Button variant="ghost" onClick={() => void recheck()} disabled={checking}>
          <Activity className={checking ? 'size-4 animate-pulse' : 'size-4'} aria-hidden />
          <T k="device.editor.recheck" />
        </Button>
      </header>

      <PanelTabs
        label={t('device.editor.tabs.aria')}
        active={activeTab}
        onChange={setTab}
        tabs={[
          /*
            Connection is never capability-gated. It is the record rather than the terminal, it is
            the only thing editable on a unit nothing can drive, and it is where the protocol that
            decided the rest of this strip is shown.
          */
          {
            id: 'connection',
            label: <T k="device.editor.tab.connection" />,
            labelText: t('device.editor.tab.connection'),
            icon: <Plug className="size-4" aria-hidden />,
          },
          ...liveTabs.map((entry) => ({
            id: entry.id,
            label: <T k={entry.labelKey} />,
            labelText: t(entry.labelKey),
            icon: entry.icon,
          })),
        ]}
      />

      {activeTab === 'connection' && (
        <ConnectionTab device={device} hiddenTabs={hiddenTabKeys(liveTabs)} onSaved={loadRecord} />
      )}
      {activeTab === 'identity' && <IdentityTab device={device} />}
      {activeTab === 'clock' && <ClockTab device={device} />}
      {activeTab === 'attendance' && <AttendanceTab device={device} />}
      {activeTab === 'door' && <DoorTab device={device} />}
      {activeTab === 'push' && <PushTab device={device} />}
      {activeTab === 'diagnostics' && <DiagnosticsTab device={device} />}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Which tabs exist, and what each one is built on
// ---------------------------------------------------------------------------

interface LiveTab {
  id: string;
  labelKey: LabelKey;
  icon: ReactNode;
  /**
   * The driver operations this tab's controls call.
   *
   * Written out per tab rather than inferred, because the mapping is a fact about this screen and
   * not about the driver contract: the Door tab holds the remote release as well as the door and
   * reader settings, and the Diagnostics tab hosts the reboot. Listing them is what lets the tab
   * be dropped whole when a protocol has none of them.
   *
   * `enrolFace`, `upsertPerson` and the rest are deliberately absent from every entry: they belong
   * to the Biometrics and Staff screens, and claiming them here would keep a tab alive for work it
   * does not do. The Identity tab still *shows* the reason `enrolFace` is unavailable, beside the
   * face count somebody reads before concluding they can add one — reading a reason is not the
   * same as offering the operation, and only the latter decides whether a tab exists.
   */
  operations: readonly DriverOperation[];
}

const LIVE_TABS: readonly LiveTab[] = [
  {
    id: 'identity',
    labelKey: 'device.editor.tab.identity',
    icon: <Search className="size-4" aria-hidden />,
    operations: [
      DriverOperation.readIdentity,
      DriverOperation.readCounts,
      DriverOperation.readCapacity,
      DriverOperation.readFaceStores,
    ],
  },
  {
    id: 'clock',
    labelKey: 'device.editor.tab.clock',
    icon: <Clock className="size-4" aria-hidden />,
    operations: [
      DriverOperation.readClock,
      DriverOperation.setClockManually,
      DriverOperation.configureNtp,
    ],
  },
  {
    id: 'attendance',
    labelKey: 'device.editor.tab.attendance',
    icon: <ClipboardList className="size-4" aria-hidden />,
    operations: [DriverOperation.readAttendanceMode, DriverOperation.writeAttendanceMode],
  },
  {
    id: 'door',
    labelKey: 'device.editor.tab.door',
    icon: <DoorOpen className="size-4" aria-hidden />,
    operations: [
      DriverOperation.readDoorSettings,
      DriverOperation.writeDoorSettings,
      DriverOperation.readReaderSettings,
      DriverOperation.writeReaderSettings,
      DriverOperation.openDoor,
    ],
  },
  {
    id: 'push',
    labelKey: 'device.editor.tab.push',
    icon: <Radio className="size-4" aria-hidden />,
    operations: [
      DriverOperation.readCallbackTargets,
      DriverOperation.configureCallback,
      DriverOperation.clearCallback,
    ],
  },
  {
    id: 'diagnostics',
    labelKey: 'device.editor.tab.diagnostics',
    icon: <Stethoscope className="size-4" aria-hidden />,
    operations: [DriverOperation.readDiagnostics, DriverOperation.reboot],
  },
];

/** The tabs this protocol does not have, for the note that says so. */
function hiddenTabKeys(shown: readonly LiveTab[]): readonly LabelKey[] {
  const visible = new Set(shown.map((entry) => entry.id));
  return LIVE_TABS.filter((entry) => !visible.has(entry.id)).map((entry) => entry.labelKey);
}

// ---------------------------------------------------------------------------
// Reading a capability at a control
// ---------------------------------------------------------------------------

/**
 * Whether this terminal can be asked to do one thing right now.
 *
 * Null capabilities mean no driver at all, which is a no for every operation — and the tabs that
 * would have offered them are not drawn, so this is the belt rather than the braces.
 *
 * Named `canDo` because every tab already destructures a `can` from `useAuth()` for the permission
 * question. Two things called `can` deciding whether one button is enabled is how a grant check
 * ends up answering a capability question, or the reverse.
 */
function canDo(device: DeviceRecord, operation: DriverOperation): boolean {
  return device.capabilities !== null && supports(device.capabilities, operation);
}

/**
 * The driver's own reason this unit cannot perform an operation, or null.
 *
 * Rendered in the `hint` of the row holding the control rather than in a tooltip, because a
 * consequence that only appears on hover is one that gets skipped — and this is the sentence that
 * decides whether somebody waits or walks to the terminal.
 */
function why(device: DeviceRecord, operation: DriverOperation): UnavailableReason | null {
  return device.capabilities === null ? null : unavailableReason(device.capabilities, operation);
}

/**
 * Whether the protocol has no concept of an operation at all.
 *
 * The third state, and the one that decides whether anything is drawn. A group whose only
 * operation is undeclared is omitted the way a tab is: there is nothing to explain, and a greyed
 * control for a concept the vendor has never heard of reads as a fault or as a missing grant.
 */
function undeclared(device: DeviceRecord, operation: DriverOperation): boolean {
  return device.capabilities === null || !declares(device.capabilities, operation);
}

/** A capability reason as a node, for a row hint that otherwise carries its usual wording. */
function Reason({ reason }: { reason: UnavailableReason }): ReactNode {
  return <T k={reason.key} vars={reason.vars} />;
}

// ---------------------------------------------------------------------------
// Live reads
// ---------------------------------------------------------------------------

/**
 * Reads a terminal endpoint, tracking when the answer was obtained.
 *
 * The timestamp is not decoration. Six of these tabs show live device state, and a page
 * left open for twenty minutes looks identical to one just loaded — the same reason the
 * record tables carry `generatedAt` in their footer.
 */
/**
 * Reads one terminal document.
 *
 * ## It is attempted for a connector terminal too, and that changed twice
 *
 * Originally it was fired blindly, refused with a 409, and the refusal rendered through
 * `Feedback` — so a working connector site showed a red error strip on six tabs, one per read, for
 * a single structural fact. It was then skipped entirely, which removed the red but left the tabs
 * empty and the operator with nothing.
 *
 * Neither was right, because neither had anywhere for the values to come from. Now the connector
 * sweeps its terminals and reports, and `AgentProxyDriver` answers from the newest report — so the
 * read succeeds and carries real data. What it cannot carry is freshness, which is why the page
 * loads snapshot timestamps separately and every tab shows when the values were taken.
 */
function useTerminalRead<T>(path: string): {
  data: T | null;
  error: string | null;
  loading: boolean;
  readAt: Date | null;
  reload: () => Promise<void>;
} {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [readAt, setReadAt] = useState<Date | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.get<T>(path));
      setReadAt(new Date());
      setError(null);
    } catch (cause) {
      // The previous answer is kept rather than blanked. It is still what the terminal
      // said, and clearing it would turn one failed poll into an empty screen.
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading, readAt, reload };
}

/**
 * When each of this terminal's settings was last read from the unit.
 *
 * Empty for a direct terminal, where every read is live and a timestamp would only invite the
 * question of which value is stale. For a connector terminal it is the thing that keeps the screen
 * honest: the values are real, and they are as old as this says.
 */
function useSnapshotAges(deviceId: number, viaAgent: boolean): Record<string, SnapshotAge> {
  const [ages, setAges] = useState<Record<string, SnapshotAge>>({});

  useEffect(() => {
    if (!viaAgent) return;
    void api
      .get<Record<string, SnapshotAge>>(`/api/devices/${String(deviceId)}/snapshots`)
      .then(setAges)
      .catch(() => undefined);
  }, [deviceId, viaAgent]);

  return ages;
}

/**
 * Why this tab is empty, and where the answer actually lives.
 *
 * One note instead of a red error strip. The distinction the screen has to carry is that nothing
 * is broken: a connector terminal is reached by commands it collects, so live reads have no
 * mechanism, and the values an operator came here for are on the device list — reported by the
 * connector on every heartbeat.
 *
 * Deliberately not `tone="danger"`. Red is for a unit at fault, and using it for a permanent
 * property of the topology teaches operators to ignore red on this screen.
 */
function ConnectorManagedNote({
  device,
  writable = false,
  age,
}: {
  device: DeviceRecord;
  /** True where the tab also offers a write, so the queueing delay is worth stating. */
  writable?: boolean;
  /** This tab's snapshot, so a failed refresh can be named beside the values it did not replace. */
  age?: SnapshotAge | undefined;
}): ReactNode {
  const stale = age?.error ?? null;

  return (
    <>
      <PanelNote tone="info" icon={<Satellite className="size-3.5" aria-hidden />}>
        <T k="device.editor.viaAgent.read" vars={{ agent: device.agent?.name ?? '' }} />
        {writable && (
          <>
            {' '}
            <T k="device.editor.viaAgent.write" />
          </>
        )}
      </PanelNote>

      {/*
        Its own strip, and amber where the first is neutral.
        Values arriving from a connector is how this screen works; values that have stopped
        arriving is a fault, and collapsing the two into one note would hide the second inside
        an explanation somebody has already learned to skip.
      */}
      {stale !== null && (
        <PanelNote
          tone="warn"
          className="mt-2"
          icon={<TriangleAlert className="size-3.5" aria-hidden />}
        >
          <T k="device.editor.viaAgent.stale" vars={{ reason: stale }} />
        </PanelNote>
      )}
    </>
  );
}

/**
 * The heading every live tab opens with.
 *
 * Carries the read time and the reload control, so no tab has to decide where to put
 * them and they cannot end up in different corners on different tabs.
 */
function LiveSection({
  titleKey,
  subtitleKey,
  icon,
  readAt,
  loading,
  onReload,
  snapshotAt,
}: {
  titleKey: LabelKey;
  subtitleKey: LabelKey;
  icon: ReactNode;
  readAt: Date | null;
  loading: boolean;
  onReload: () => void;
  /**
   * When the **terminal** was read, for a unit behind a connector.
   *
   * Overrides `readAt`, which is when this browser fetched — and for a connector terminal those
   * are different by however long ago the connector last swept. Showing the fetch time would
   * present a ten-minute-old setting as current, which is the one thing worse than showing
   * nothing: somebody changes the verification mode at the keypad and this screen stays
   * confidently wrong with a fresh-looking timestamp beside it.
   */
  snapshotAt?: string | null;
}): ReactNode {
  return (
    <PanelSection
      icon={icon}
      title={<T k={titleKey} />}
      subtitle={<T k={subtitleKey} />}
      action={
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-500">
            {snapshotAt !== undefined && snapshotAt !== null ? (
              /* Named differently from a live reading, because it is not one. */
              <T
                k="device.editor.live.snapshotAt"
                vars={{ time: new Date(snapshotAt).toLocaleString('ms-MY') }}
              />
            ) : readAt === null ? (
              <T k="device.editor.live.reading" />
            ) : (
              <T
                k="device.editor.live.readAt"
                vars={{ time: readAt.toLocaleTimeString('ms-MY') }}
              />
            )}
          </span>
          <Button variant="ghost" onClick={onReload} disabled={loading}>
            <Activity className={loading ? 'size-4 animate-pulse' : 'size-4'} aria-hidden />
            <T k="device.editor.live.reload" />
          </Button>
        </div>
      }
    />
  );
}

/** Shown in place of controls the firmware does not report. */
function Unsupported({ children }: { children?: ReactNode }): ReactNode {
  return (
    <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
      {children ?? <T k="device.editor.live.unsupported" />}
    </PanelNote>
  );
}

/**
 * Says why a tab's controls are greyed out.
 *
 * On every tab that writes, not just the one. A disabled control with no explanation is
 * the same trap as a search box that filters nothing: it teaches the operator that the
 * screen is broken rather than that they lack a grant. The action is named because the
 * grant is per-action, so "ask for permission" is not actionable on its own — somebody has
 * to know which box to tick.
 */
function ReadOnlyNote({ actionKey }: { actionKey: LabelKey }): ReactNode {
  return (
    <PanelNote icon={<ShieldCheck className="size-3.5" aria-hidden />}>
      <T
        k="device.editor.readOnly"
        vars={{
          action: (
            <strong className="font-medium">
              <T k={actionKey} />
            </strong>
          ),
        }}
      />
    </PanelNote>
  );
}

// ---------------------------------------------------------------------------
// Tab 1 — Connection. The only tab that writes to this database.
// ---------------------------------------------------------------------------

function ConnectionTab({
  device,
  hiddenTabs,
  onSaved,
}: {
  device: DeviceRecord;
  /**
   * Tabs this protocol does not have, named here because this one is always present.
   *
   * The reassurance has to live somewhere: an operator who has seen the Hikvision terminal's
   * seven tabs and finds three on the ZKTeco one will read the difference as the screen having
   * failed to load. The tab strip cannot say it, so the tab that always exists does.
   */
  hiddenTabs: readonly LabelKey[];
  onSaved: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const editable = can('settings.devices', 'edit');

  const [name, setName] = useState(device.name);
  const [host, setHost] = useState(device.host);
  const [port, setPort] = useState(String(device.port));
  const [useHttps, setUseHttps] = useState(device.useHttps);
  const [verifyTls, setVerifyTls] = useState(device.verifyTls);
  /**
   * Empty string rather than null, because this is a controlled input.
   *
   * A protocol with no stored credential stores null, and the fields are hidden below rather
   * than shown empty — so this value is never read on those terminals.
   */
  const [username, setUsername] = useState(device.username ?? '');
  const [password, setPassword] = useState('');
  /**
   * The unit's serial, and on a callback protocol its only identity.
   *
   * Editable here rather than discovered, because on that protocol nothing discovers it — the
   * ingest path matches an incoming scan against this column and writes nothing back.
   */
  const [serialNumber, setSerialNumber] = useState(device.serialNumber ?? '');
  const [doorNo, setDoorNo] = useState(String(device.doorNo));
  /** Whether this protocol authenticates with a stored username and password. */
  const needsCredentials = usesStoredCredentials(device.protocol);

  /**
   * Why Save is off, in words, or null when it is not.
   *
   * One value for both the guard and the tooltip. The serial is the case that matters: it is
   * required on a callback protocol and the card that holds it is far enough up the page that a
   * dead Save button read as the screen being broken.
   */
  const blocked =
    name.trim() === ''
      ? t('device.dialog.blocked.name')
      : host.trim() === ''
        ? t('device.dialog.blocked.host')
        : !needsCredentials && serialNumber.trim() === ''
          ? t('device.dialog.blocked.serial')
          : null;
  const [active, setActive] = useState(device.active);
  const [locationId, setLocationId] = useState(
    device.locationId === null ? '' : String(device.locationId),
  );
  const [locations, setLocations] = useState<Array<{ id: number; name: string }>>([]);
  /**
   * Empty string means direct, matching `Device.agentId` being null.
   *
   * Which is the existing behaviour and the default, so the absence of a choice here has to mean
   * the same thing it means in the database rather than a third state the form invented.
   */
  const [agentId, setAgentId] = useState(device.agentId === null ? '' : String(device.agentId));
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  /*
   * Every protocol may be assigned to a connector, and that is a change from 0.2.x.
   *
   * It used to be ISAPI only, because that was all a connector could drive. One build now serves
   * both — it answers the callback path too, relaying work for a terminal that collects its own —
   * so withholding the choice would withhold the arrangement that exists to keep a ZKTeco unit off
   * the internet entirely.
   *
   * No replacement list lives here. Which protocols a build drives is a fact about the code at that
   * site, and a copy of it in the browser is a copy free to drift from the connector it describes.
   * The connector reports what it drives and the Connector tab names any terminal assigned to a
   * build that cannot — which stays correct for a protocol added later, as a hardcoded list would
   * not.
   */

  useEffect(() => {
    void lookupsApi
      .load()
      .then((data) => setLocations(data.locations))
      .catch(() => undefined);
  }, []);

  /*
   * Revoked connectors are offered too, but only when already selected.
   *
   * Hiding one that a terminal is currently assigned to would make the form silently reassign the
   * device to direct on the next save — and the cloud would start dialling a private address it
   * cannot route.
   */
  useEffect(() => {
    void agentsApi
      .list()
      .then(setAgents)
      .catch(() => undefined);
  }, []);

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await api.patch<{ id: number; health: DeviceHealth | null }>(
        `/api/devices/${String(device.id)}`,
        {
          name: name.trim(),
          host: host.trim(),
          port: Number(port),
          useHttps,
          // Sent as the current state of the control. It used to be hardcoded false here,
          // so anybody who had turned certificate verification on had it silently turned
          // back off by an unrelated edit.
          verifyTls,
          /*
            Credentials omitted entirely on a protocol that has none, so an edit cannot write
            an empty username onto a callback terminal — which the server would then refuse as
            a protocol that requires one, on a form where no such field was shown.
          */
          ...(needsCredentials
            ? {
                username: username.trim(),
                // Omitted when blank, which keeps the stored one. The password is never
                // returned, so blank cannot mean "clear it".
                ...(password === '' ? {} : { password }),
              }
            : // The serial is the identity on a callback protocol, so it is sent there and only
              // there. On ISAPI the probe owns the field and an edit must not fight it.
              { serialNumber: serialNumber.trim() }),
          doorNo: Number(doorNo),
          active,
          locationId: locationId === '' ? null : Number(locationId),
          /*
            Sent explicitly as null for direct rather than omitted, because the server treats an
            absent `agentId` as "leave it alone" — which is what makes an assignment undoable.
          */
          agentId: agentId === '' ? null : Number(agentId),
        },
      );

      await onSaved();
      setPassword('');

      /*
        Four whole messages rather than one assembled from a clause. A deactivated
        terminal is not probed at all, so there is no health to report — and "saved" with
        no warning count is a different sentence from "saved, but unreachable".
      */
      const health = result.health;
      setNotice(
        health === null
          ? t('device.editor.saved.noProbe', { name: name.trim() })
          : health.error !== undefined
            ? t('device.editor.saved.unreachable', { name: name.trim(), error: health.error })
            : health.warnings.length > 0
              ? t('device.editor.saved.warnings', {
                  name: name.trim(),
                  count: health.warnings.length,
                })
              : t('device.editor.saved', { name: name.trim() }),
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PanelSection
        icon={<Plug className="size-4" aria-hidden />}
        title={<T k="device.editor.connection.title" />}
        subtitle={<T k="device.editor.connection.subtitle" />}
      />

      <SettingsStack>
        <Feedback error={error} notice={notice} />

        {!editable && <ReadOnlyNote actionKey="action.edit" />}

        {/*
          What this protocol can be managed with, when it is not all of it.

          Two different facts, so two different tones. A protocol that simply has fewer concepts
          than Hikvision is information — neutral. A terminal nothing in this system can drive is
          a record that will never record anything, which is worth amber.
        */}
        {device.capabilities === null ? (
          <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T k="device.editor.scope.none" vars={{ protocol: device.protocol }} />
          </PanelNote>
        ) : (
          hiddenTabs.length > 0 && (
            <PanelNote tone="info" icon={<Satellite className="size-3.5" aria-hidden />}>
              <T
                k="device.editor.scope.limited"
                vars={{
                  protocol: device.protocol,
                  // Joined from the same keys the strip renders, so the sentence cannot name a
                  // tab differently from the tab.
                  tabs: hiddenTabs.map((key) => t(key)).join(', '),
                }}
              />
            </PanelNote>
          )
        )}

        <SettingsGroup
          title={<T k="device.editor.group.address" />}
          icon={<Settings2 className="size-3.5" aria-hidden />}
          action={
            <span className="font-mono text-[11px] text-slate-500">
              {useHttps ? 'https' : 'http'}://{host}:{port}
            </span>
          }
        >
          <SettingRow label={<T k="device.editor.field.name" />} required>
            <TextControl
              label={t('device.editor.field.name')}
              value={name}
              disabled={!editable}
              onChange={(event) => setName(event.target.value)}
              placeholder={t('device.editor.field.name.placeholder')}
            />
          </SettingRow>

          {/*
            Read only, because the server refuses to change either. Shown rather than omitted:
            it is what decides how every other control on this page behaves, and an operator
            reading a terminal that has no password field needs to see why.
          */}
          <SettingRow
            label={<T k="device.editor.field.vendor" />}
            hint={<T k="device.editor.field.vendor.hint" />}
          >
            <ControlGrid columns={2}>
              <ControlCell caption={<T k="device.dialog.vendor" />}>
                <StaticControl
                  value={<TEnum k={VENDOR_LABELS[device.vendor]} fallback={device.vendor} />}
                />
              </ControlCell>
              <ControlCell caption={<T k="device.dialog.protocol" />}>
                <StaticControl
                  mono
                  value={<TEnum k={PROTOCOL_LABELS[device.protocol]} fallback={device.protocol} />}
                />
              </ControlCell>
            </ControlGrid>
          </SettingRow>

          <SettingRow
            label={<T k="device.editor.field.host" />}
            /*
              The address means two different things, so it is described two different ways.
              On ISAPI it is where the server dials. On a callback protocol nothing dials it — the
              terminal connects outward — so it is a diagnostic note of where the unit was last
              seen, which is what the add dialog already says.
            */
            hint={
              <T
                k={
                  needsCredentials
                    ? 'device.editor.field.host.hint'
                    : 'device.editor.field.host.hint.callback'
                }
              />
            }
            required={needsCredentials}
          >
            <ControlGrid columns={3}>
              <ControlCell caption={<T k="device.editor.field.host.caption" />} className="sm:col-span-2">
                <TextControl
                  label={t('device.editor.field.host')}
                  value={host}
                  disabled={!editable}
                  onChange={(event) => setHost(event.target.value)}
                  placeholder="192.168.1.250"
                />
              </ControlCell>
              {/*
                Port only where something dials the port.

                A callback terminal is never connected to, so this field governed nothing — and it
                showed `443` with HTTPS on, which rendered the row as `https://192.168.0.32:443` on
                a unit that opens the connection itself. A control that reads as a live setting and
                decides nothing is worse than its absence, because somebody will change it and
                then believe the terminal is being reached that way.
              */}
              {needsCredentials && (
                <ControlCell caption={<T k="device.editor.field.port" />}>
                  <TextControl
                    label={t('device.editor.field.port')}
                    inputMode="numeric"
                    value={port}
                    disabled={!editable}
                    onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
                  />
                </ControlCell>
              )}
            </ControlGrid>
          </SettingRow>

          {/*
            Transport, for a protocol that has one to configure.

            Replaced rather than disabled on a callback terminal, for the same reason the
            credentials card is: greyed-out switches read as controls somebody lacks permission
            for, which sends them looking for the permission. What takes their place says the
            terminal decides, which is the fact.
          */}
          {needsCredentials ? (
            <SettingRow
              label={<T k="device.editor.field.tls" />}
              hint={<T k="device.editor.field.tls.hint" />}
            >
              <ControlGrid columns={2}>
                <ControlCell>
                  <Switch
                    checked={useHttps}
                    disabled={!editable}
                    onChange={(next) => {
                      setUseHttps(next);
                      setPort(next ? '443' : '80');
                    }}
                    label={t('device.editor.field.https')}
                  />
                </ControlCell>
                <ControlCell>
                  <Switch
                    checked={verifyTls}
                    disabled={!editable || !useHttps}
                    onChange={setVerifyTls}
                    label={t('device.editor.field.verifyTls')}
                  />
                </ControlCell>
              </ControlGrid>
            </SettingRow>
          ) : (
            <SettingRow
              label={<T k="device.editor.field.tls" />}
              hint={<T k="device.editor.field.tls.hint.callback" />}
            >
              <Unsupported>
                <T k="device.editor.field.tls.callback" />
              </Unsupported>
            </SettingRow>
          )}

          {/*
            Who reaches this terminal. Placed in the address card because that is the question it
            answers — not in placement, which is about where the unit hangs on a wall.

            Per device rather than per installation, which is the whole point: one cloud install
            serves a direct site and two connector sites at once, so a global switch would be
            wrong for two thirds of the terminals it governed. Fifteen units can also be split
            across two connectors without a line of code changing, which is the answer when one
            connector for a whole site is too much to lose at once.
          */}
          <SettingRow
            label={<T k="device.editor.field.agent" />}
            hint={<T k="device.editor.field.agent.hint" />}
          >
            <SelectControl
              label={t('device.editor.field.agent')}
              value={agentId}
              disabled={!editable}
              onChange={(event) => setAgentId(event.target.value)}
            >
              {/* Not a `FacetSelect`: empty is a real choice here, not the absence of a filter. */}
              <option value="">{t('device.editor.field.agent.direct')}</option>
              {agents.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.status === 'active'
                    ? row.name
                    : `${row.name} — ${t(AGENT_STATUS_LABELS[row.status] ?? 'agent.status.pending')}`}
                </option>
              ))}
            </SelectControl>
          </SettingRow>
        </SettingsGroup>

        {/*
          The credentials card exists only for a protocol that authenticates with them.

          Replaced rather than disabled on the others. A greyed-out password field reads as a
          control somebody lacks permission for, which sends them looking for the permission —
          when in fact the protocol has no password to store. The card that takes its place
          says what identifies the unit instead.
        */}
        {needsCredentials ? (
          <SettingsGroup
            title={<T k="device.editor.group.credentials" />}
            icon={<ShieldCheck className="size-3.5" aria-hidden />}
            action={
              <span className="text-[11px] font-semibold tracking-wide text-emerald-700 uppercase">
                <T k="device.editor.passwordStored" />
              </span>
            }
          >
            <SettingRow label={<T k="device.editor.field.username" />} required>
              <TextControl
                label={t('device.editor.field.username')}
                value={username}
                disabled={!editable}
                onChange={(event) => setUsername(event.target.value)}
              />
            </SettingRow>

            <SettingRow
              label={<T k="device.editor.field.password" />}
              hint={<T k="device.editor.field.password.hint" />}
            >
              <TextControl
                label={t('device.editor.field.password')}
                type="password"
                value={password}
                disabled={!editable}
                autoComplete="new-password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </SettingRow>
          </SettingsGroup>
        ) : (
          <SettingsGroup
            title={<T k="device.editor.group.identification" />}
            icon={<ShieldCheck className="size-3.5" aria-hidden />}
            action={
              <span className="font-mono text-[11px] text-slate-500">
                {device.serialNumber ?? '—'}
              </span>
            }
          >
            {/*
              Editable, which it was not.

              It was a `StaticControl` with a note saying the value would arrive on its own — so a
              terminal registered without a serial reported "scans refused" on a screen that
              offered no way to enter one. Nothing fills this in: the ingest path looks the
              terminal up by serial and writes nothing back.
            */}
            <SettingRow
              label={<T k="device.editor.field.serialIdentity" />}
              hint={<T k="device.editor.field.serialIdentity.hint" />}
              required
            >
              <TextControl
                label={t('device.editor.field.serialIdentity')}
                // An identifier with no spaces, and it gets read back character by character
                // against a label on the unit.
                className="font-mono"
                value={serialNumber}
                disabled={!editable}
                onChange={(event) => setSerialNumber(event.target.value)}
                placeholder={t('device.editor.field.serialIdentity.placeholder')}
              />
            </SettingRow>

            {serialNumber.trim() === '' && (
              <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <T k="device.editor.field.serialIdentity.missing" />
              </PanelNote>
            )}
          </SettingsGroup>
        )}

        <SettingsGroup
          title={<T k="device.editor.group.placement" />}
          icon={<DoorOpen className="size-3.5" aria-hidden />}
          action={
            <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              {/*
                `assigned`, not `enrolled`, because these are not the Identity tab's numbers.

                `device.enrolled` counts `device_enrolments` rows and `device.faceCapacity` is a
                model figure; the Identity tab's heading of the same name carries
                `driver.identity.counts()`, which is what the unit says about itself. One label
                over two different facts meant that whichever one a translator had in mind, the
                wording was wrong on the other tab.
              */}
              <T
                k="device.editor.assigned"
                vars={{ enrolled: device.enrolled, capacity: device.faceCapacity }}
              />
            </span>
          }
        >
          <SettingRow label={<T k="device.editor.field.location" />}>
            <ControlGrid columns={2}>
              <ControlCell caption={<T k="device.editor.field.location.caption" />}>
                <SelectControl
                  label={t('device.editor.field.location')}
                  value={locationId}
                  disabled={!editable}
                  onChange={(event) => setLocationId(event.target.value)}
                >
                  <option value="">{t('device.editor.field.location.none')}</option>
                  {locations.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name}
                    </option>
                  ))}
                </SelectControl>
              </ControlCell>
              <ControlCell
                caption={<T k="device.editor.field.doorNo" />}
                hint={<T k="device.editor.field.doorNo.hint" />}
              >
                <TextControl
                  label={t('device.editor.field.doorNo')}
                  inputMode="numeric"
                  value={doorNo}
                  disabled={!editable}
                  onChange={(event) => setDoorNo(event.target.value.replace(/\D/g, ''))}
                />
              </ControlCell>
            </ControlGrid>
          </SettingRow>

          <SettingRow
            label={<T k="device.editor.field.active" />}
            hint={<T k="device.editor.field.active.hint" />}
          >
            <Switch
              checked={active}
              disabled={!editable}
              onChange={setActive}
              label={t('device.editor.field.active')}
            />
          </SettingRow>
        </SettingsGroup>
      </SettingsStack>

      <PanelActions hint={<T k="device.editor.connection.hint" />}>
        <Button
          onClick={() => void submit()}
          disabled={busy || !editable || blocked !== null}
          /*
            The reason, on the control somebody reaches for.

            Correcting a wrong address on a callback terminal whose serial has never been filled in
            used to meet a Save that did nothing, with the amber strip about the serial sitting in a
            card further up the page and reading as unrelated. Naming it here is what connects the
            two.
          */
          {...(blocked === null ? {} : { title: blocked })}
        >
          <Save className="size-4" aria-hidden />
          <T k="device.editor.save" />
        </Button>
      </PanelActions>
    </>
  );
}

// ---------------------------------------------------------------------------
// Tab 2 — Identity. Read only.
// ---------------------------------------------------------------------------

function IdentityTab({ device }: { device: DeviceRecord }): ReactNode {
  /** A connector collects commands and does not serve reads, so none is attempted. */
  const viaAgent = device.agentId !== null;
  /** Empty for a direct terminal, where every read is live and there is no 'as of' to show. */
  const ages = useSnapshotAges(device.id, viaAgent);

  const { data, error, loading, readAt, reload } = useTerminalRead<TerminalIdentity>(
    `/api/devices/${String(device.id)}/terminal/identity`,
  );

  /**
   * A serial that disagrees with the stored one means this address is answering for a
   * different box than the one holding these enrolments — a swapped unit, or two records
   * pointing at one terminal. Worth stating loudly: every mapping on the record belongs
   * to the serial we first saw.
   */
  const swapped =
    data !== null &&
    data.record.serialNumber !== null &&
    data.info.serialNumber !== data.record.serialNumber;

  /** Null where the protocol cannot be asked who is on the unit. */
  const counts = data?.counts ?? null;
  /** True where the protocol has no such endpoint, as against not having answered yet. */
  const countsUnreadable = undeclared(device, DriverOperation.readCounts);
  /** This firmware cannot be sent a face, which is read here beside the face count. */
  const faceReason = why(device, DriverOperation.enrolFace);

  /**
   * People on the unit but nothing to scan with.
   *
   * Uses `?? 0`, so a protocol that reports a total without breaking it down by credential reads
   * as zero-of-each and therefore flags. That is the safer direction: the note asks somebody to
   * check, and a missed warning here means people who cannot clock in.
   *
   * Requires `counts` to exist at all. A protocol with no user-list endpoint used to make the
   * whole read fail; now it answers null, and null must not be read as four zeroes — that would
   * accuse every ZKTeco terminal of holding people who cannot scan.
   */
  const noCredentials =
    counts !== null &&
    (counts.withFace ?? 0) === 0 &&
    (counts.withFingerprint ?? 0) === 0 &&
    (counts.withCard ?? 0) === 0 &&
    counts.people > 0;

  return (
    <>
      <LiveSection
        icon={<Search className="size-4" aria-hidden />}
        titleKey="device.editor.identity.title"
        subtitleKey="device.editor.identity.subtitle"
        readAt={readAt}
        loading={loading}
        onReload={() => void reload()}
        snapshotAt={ages['identity']?.readAt ?? null}
      />

      <SettingsStack>
        <Feedback error={error} />

        {viaAgent && <ConnectorManagedNote device={device} age={ages['identity']} />}

        {swapped && (
          <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T
              k="device.editor.identity.serialMismatch"
              vars={{
                live: data.info.serialNumber,
                stored: data.record.serialNumber ?? '',
              }}
            />
          </PanelNote>
        )}

        <SettingsGroup
          title={<T k="device.editor.identity.group.unit" />}
          icon={<Settings2 className="size-3.5" aria-hidden />}
          action={
            <span className="font-mono text-[11px] text-slate-500">
              {data?.info.firmware ?? '—'}
            </span>
          }
        >
          <SettingRow label={<T k="device.editor.identity.model" />}>
            <ControlGrid columns={2}>
              <ControlCell caption={<T k="device.editor.identity.model.caption" />}>
                <StaticControl value={data?.info.model ?? '—'} mono />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.identity.deviceName" />}>
                <StaticControl value={data?.info.name ?? '—'} />
              </ControlCell>
            </ControlGrid>
          </SettingRow>

          <SettingRow label={<T k="device.editor.identity.firmware" />}>
            <ControlGrid columns={2}>
              <ControlCell caption={<T k="device.editor.identity.firmware.caption" />}>
                <StaticControl value={data?.info.firmware ?? '—'} mono />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.identity.mac" />}>
                {/*
                  The firmware release date used to sit here. It was a Hikvision-only field, so
                  the cell would be empty on every other vendor — and the MAC address is both
                  reported by all of them and the more useful thing to see next to a serial
                  number when identifying which box is at an address.
                */}
                <StaticControl value={data?.info.macAddress ?? '—'} mono />
              </ControlCell>
            </ControlGrid>
          </SettingRow>

          <SettingRow
            label={<T k="device.editor.identity.serial" />}
            hint={<T k="device.editor.identity.serial.hint" />}
          >
            <ControlGrid columns={2}>
              <ControlCell caption={<T k="device.editor.identity.serial.live" />}>
                <StaticControl
                  value={data?.info.serialNumber ?? '—'}
                  mono
                  tone={swapped ? 'danger' : 'neutral'}
                />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.identity.mac" />}>
                <StaticControl value={data?.info.macAddress ?? '—'} mono />
              </ControlCell>
            </ControlGrid>
          </SettingRow>
        </SettingsGroup>

        <SettingsGroup
          title={<T k="device.editor.identity.group.credentials" />}
          icon={<ShieldCheck className="size-3.5" aria-hidden />}
          action={
            <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              {/*
                Capacity alone where the enrolled count cannot be read.

                `counts?.people ?? 0` put "0/3000 didaftar" directly above the statement that this
                protocol has no endpoint which enumerates its users — a number nobody read,
                asserted in the one place somebody checks before concluding the unit is empty.
              */}
              {countsUnreadable ? (
                <T
                  k="device.editor.capacityOnly"
                  vars={{ capacity: data?.capacity?.faces ?? device.faceCapacity }}
                />
              ) : (
                <T
                  k="device.editor.enrolled"
                  vars={{
                    enrolled: counts?.people ?? 0,
                    capacity: data?.capacity?.faces ?? device.faceCapacity,
                  }}
                />
              )}
            </span>
          }
        >
          {/*
            The breakdown, or the statement that there is none.

            Four em dashes would read as "not measured yet" and invite a reload that can never
            produce a number — this protocol has no endpoint that enumerates its users at all.
          */}
          {countsUnreadable ? (
            <Unsupported>
              <T k="device.editor.identity.noCounts" />
            </Unsupported>
          ) : (
            <SettingRow
              label={<T k="device.editor.identity.users" />}
              hint={<T k="device.editor.identity.users.hint" />}
            >
              <ControlGrid columns={4}>
                <ControlCell caption={<T k="device.editor.identity.users.caption" />}>
                  <StaticControl value={String(counts?.people ?? '—')} mono />
                </ControlCell>
                {/*
                  An em dash where a protocol reports a total but does not break it down by
                  credential, which is a different statement from zero. Printing 0 would assert
                  that nobody on the unit has a face enrolled.
                */}
                <ControlCell caption={<T k="device.editor.identity.withFace" />}>
                  <StaticControl value={String(counts?.withFace ?? '—')} mono />
                </ControlCell>
                <ControlCell caption={<T k="device.editor.identity.withFingerprint" />}>
                  <StaticControl value={String(counts?.withFingerprint ?? '—')} mono />
                </ControlCell>
                <ControlCell caption={<T k="device.editor.identity.withCard" />}>
                  <StaticControl value={String(counts?.withCard ?? '—')} mono />
                </ControlCell>
              </ControlGrid>
            </SettingRow>
          )}

          {noCredentials && (
            <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="device.editor.identity.noCredentials" vars={{ count: counts?.people ?? 0 }} />
            </PanelNote>
          )}

          {/*
            Read here because this is where somebody looks at face counts and concludes they can
            add one. The driver declares the operation and this unit cannot perform it, so the
            reason belongs beside the figure rather than only on the Biometrics screen, where it
            arrives after the attempt has already failed.
          */}
          {faceReason !== null && (
            <PanelNote tone="warn" icon={<ScanFace className="size-3.5" aria-hidden />}>
              <Reason reason={faceReason} />
            </PanelNote>
          )}
        </SettingsGroup>

        {/*
          Omitted where the protocol cannot be asked about face libraries at all.

          The note inside says enrolment will fail until the libraries are sorted out, which is
          true of a Hikvision unit reporting none and false of a protocol that has one implicit
          store and no endpoint that lists it — on TA Push it would send somebody looking for a
          fault that does not exist. The reported capacity is still on this tab, in the credentials
          group's own heading.
        */}
        {!undeclared(device, DriverOperation.readFaceStores) && (
          <SettingsGroup
            title={<T k="device.editor.identity.group.library" />}
            icon={<Search className="size-3.5" aria-hidden />}
          >
            {data !== null && data.libraries.length === 0 ? (
              <Unsupported>
                <T k="device.editor.identity.noLibrary" />
              </Unsupported>
            ) : (
              <SettingRow
                label={<T k="device.editor.identity.libraries" />}
                hint={<T k="device.editor.identity.libraries.hint" />}
              >
                <ControlGrid columns={2}>
                  <ControlCell caption={<T k="device.editor.identity.libraries.caption" />}>
                    <StaticControl
                      value={
                        data === null
                          ? '—'
                          : data.libraries
                              .map((library) =>
                                library.name === null ? library.id : `${library.id}:${library.name}`,
                              )
                              .join(', ')
                      }
                      mono
                    />
                  </ControlCell>
                  <ControlCell caption={<T k="device.editor.identity.capacity" />}>
                    <StaticControl value={String(data?.capacity?.faces ?? '—')} mono />
                  </ControlCell>
                </ControlGrid>
              </SettingRow>
            )}
          </SettingsGroup>
        )}
      </SettingsStack>
    </>
  );
}

// ---------------------------------------------------------------------------
// Tab 3 — Clock
// ---------------------------------------------------------------------------

function ClockTab({ device }: { device: DeviceRecord }): ReactNode {
  /** A connector collects commands and does not serve reads, so none is attempted. */
  const viaAgent = device.agentId !== null;
  /** Empty for a direct terminal, where every read is live and there is no 'as of' to show. */
  const ages = useSnapshotAges(device.id, viaAgent);

  const { t } = useLabels();
  const { can } = useAuth();
  const permitted = can('settings.devices', 'clock');
  const allowed = permitted;

  /** Either write may be absent or refused independently, so each is asked about separately. */
  const ntpUndeclared = undeclared(device, DriverOperation.configureNtp);
  const ntpReason = why(device, DriverOperation.configureNtp);
  const manualUndeclared = undeclared(device, DriverOperation.setClockManually);
  const manualReason = why(device, DriverOperation.setClockManually);

  const { data, error, loading, readAt, reload } = useTerminalRead<TerminalClock>(
    `/api/devices/${String(device.id)}/terminal/clock`,
  );

  const [ntpHost, setNtpHost] = useState('');
  const [ntpPort, setNtpPort] = useState('123');
  const [interval, setInterval] = useState('60');
  const [timeZone, setTimeZone] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);

  /**
   * Prefilled from what the terminal already holds.
   *
   * The old screen offered an empty box, so an operator could not tell whether NTP was
   * already pointed somewhere sensible or still at the factory placeholder — and an empty
   * box beside a working configuration invites overwriting it.
   */
  useEffect(() => {
    if (data === null) return;
    const slot = data.servers[0];
    if (slot !== undefined) {
      setNtpHost(slot.ipAddress ?? slot.hostName ?? '');
      setNtpPort(String(slot.portNo));
      setInterval(String(slot.synchronizeInterval));
    }
    // `?? ''` because a protocol that reports no zone leaves this null, and the field is a
    // controlled input that cannot hold one.
    setTimeZone((current) => (current === '' ? (data.timeZone ?? '') : current));
  }, [data]);

  const factoryPlaceholder = data?.servers.some((slot) => slot.ipAddress === '192.0.0.64') === true;
  const drifting = data !== null && Math.abs(data.driftSeconds) > 30;

  async function applyNtp(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      const result = await api.post<{ driftSeconds: number; timeMode: string }>(
        `/api/devices/${String(device.id)}/clock/ntp`,
        {
          host: ntpHost.trim(),
          timeZone: timeZone.trim(),
          intervalMinutes: Number(interval),
        },
      );
      setNotice(
        t('device.editor.clock.applied', {
          mode: result.timeMode,
          drift: result.driftSeconds,
        }),
      );
      await reload();
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  async function applyManual(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      const result = await api.post<{
        driftSeconds: number | null;
        timeMode: string;
        pending?: boolean;
      }>(`/api/devices/${String(device.id)}/terminal/clock/manual`, { timeZone: timeZone.trim() });
      // Queued for a connector: nothing is written yet, so there is no resulting drift to quote.
      setNotice(
        result.pending === true || result.driftSeconds === null
          ? t('device.editor.clock.manual.queued')
          : t('device.editor.clock.manual.applied', { drift: result.driftSeconds }),
      );
      await reload();
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <LiveSection
        icon={<Clock className="size-4" aria-hidden />}
        titleKey="device.editor.clock.title"
        subtitleKey="device.editor.clock.subtitle"
        readAt={readAt}
        loading={loading}
        onReload={() => void reload()}
        snapshotAt={ages['clock']?.readAt ?? null}
      />

      <SettingsStack>
        <Feedback error={error ?? writeError} notice={notice} />

        {viaAgent && <ConnectorManagedNote device={device} writable age={ages['clock']} />}

        {!permitted && <ReadOnlyNote actionKey="perm.action.clock" />}

        <PanelNote
          tone={drifting ? 'warn' : 'info'}
          icon={<Clock className="size-3.5" aria-hidden />}
        >
          <T k="device.editor.clock.silentNote" />
        </PanelNote>

        <SettingsGroup
          title={<T k="device.editor.clock.group.state" />}
          icon={<Clock className="size-3.5" aria-hidden />}
          action={
            <span
              className={
                data?.manualClock === true
                  ? 'text-[11px] font-semibold tracking-wide text-amber-700 uppercase'
                  : 'text-[11px] font-semibold tracking-wide text-emerald-700 uppercase'
              }
            >
              {data?.timeMode ?? '—'}
            </span>
          }
        >
          <SettingRow
            label={<T k="device.editor.clock.drift" />}
            hint={<T k="device.editor.clock.drift.hint" />}
          >
            <ControlGrid columns={3}>
              <ControlCell caption={<T k="device.editor.clock.drift.caption" />}>
                <StaticControl
                  mono
                  tone={drifting ? 'warn' : 'success'}
                  value={
                    data === null
                      ? '—'
                      : `${data.driftSeconds > 0 ? '+' : ''}${String(data.driftSeconds)}s`
                  }
                />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.clock.deviceTime" />}>
                <StaticControl
                  mono
                  value={data === null ? '—' : formatDateTime(data.deviceTime)}
                />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.clock.serverTime" />}>
                <StaticControl
                  mono
                  value={data === null ? '—' : formatDateTime(data.serverTime)}
                />
              </ControlCell>
            </ControlGrid>
          </SettingRow>

          <SettingRow
            label={<T k="device.editor.clock.slots" />}
            hint={<T k="device.editor.clock.slots.hint" />}
          >
            {data !== null && data.servers.length === 0 ? (
              <StaticControl value={t('device.editor.clock.slots.none')} />
            ) : (
              <div className="space-y-2">
                {(data?.servers ?? []).map((slot) => (
                  <StaticControl
                    key={slot.id}
                    mono
                    tone={slot.ipAddress === '192.0.0.64' ? 'warn' : 'neutral'}
                    value={`#${slot.id} · ${slot.ipAddress ?? slot.hostName ?? '—'}:${String(
                      slot.portNo,
                    )} · ${String(slot.synchronizeInterval)} min`}
                  />
                ))}
              </div>
            )}
            {factoryPlaceholder && (
              <p className="mt-1.5 text-xs text-amber-800">
                <T k="device.editor.clock.slots.placeholder" />
              </p>
            )}
          </SettingRow>
        </SettingsGroup>

        {/*
          Omitted where the protocol has no NTP configuration at all, drawn with the driver's
          reason where it has one this unit will not perform.
        */}
        {!ntpUndeclared && (
          <SettingsGroup
            title={<T k="device.editor.clock.group.ntp" />}
            icon={<Radio className="size-3.5" aria-hidden />}
            subtitle={<T k="device.editor.clock.group.ntp.subtitle" />}
          >
            {ntpReason !== null && (
              <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <Reason reason={ntpReason} />
              </PanelNote>
            )}

            <SettingRow
              label={<T k="device.editor.clock.ntpHost" />}
              hint={<T k="device.editor.clock.ntpHost.hint" />}
              required
            >
              <ControlGrid columns={3}>
                <ControlCell caption={<T k="device.editor.clock.ntpHost.caption" />}>
                  <TextControl
                    label={t('device.editor.clock.ntpHost')}
                    value={ntpHost}
                    disabled={!allowed}
                    onChange={(event) => setNtpHost(event.target.value)}
                    placeholder="192.168.1.1"
                  />
                </ControlCell>
                <ControlCell caption={<T k="device.editor.clock.ntpPort" />}>
                  <TextControl
                    label={t('device.editor.clock.ntpPort')}
                    inputMode="numeric"
                    value={ntpPort}
                    disabled={!allowed}
                    onChange={(event) => setNtpPort(event.target.value.replace(/\D/g, ''))}
                  />
                </ControlCell>
                <ControlCell
                  caption={<T k="device.editor.clock.ntpInterval" />}
                  hint={<T k="device.editor.clock.ntpInterval.hint" />}
                >
                  <TextControl
                    label={t('device.editor.clock.ntpInterval')}
                    inputMode="numeric"
                    value={interval}
                    disabled={!allowed}
                    onChange={(event) => setInterval(event.target.value.replace(/\D/g, ''))}
                  />
                </ControlCell>
              </ControlGrid>
            </SettingRow>

            <SettingRow
              label={<T k="device.editor.clock.timeZone" />}
              hint={<T k="device.editor.clock.timeZone.hint" />}
              required
            >
              <ControlGrid columns={2}>
                <ControlCell caption={<T k="device.editor.clock.timeZone.caption" />}>
                  <TextControl
                    label={t('device.editor.clock.timeZone')}
                    value={timeZone}
                    disabled={!allowed}
                    onChange={(event) => setTimeZone(event.target.value)}
                    placeholder="CST-8:00:00"
                  />
                </ControlCell>
                <ControlCell caption={<T k="device.editor.clock.orgTimeZone" />}>
                  <StaticControl value={data?.orgTimeZone ?? '—'} mono />
                </ControlCell>
              </ControlGrid>
            </SettingRow>
          </SettingsGroup>
        )}

        {/*
          Setting the clock by hand, where that is a thing this terminal can be asked.

          Omitted where the protocol has no such write; drawn disabled, with the driver's reason in
          the row's own hint, where it has one it will not perform — which is the connector case,
          and the reason there is that a queued timestamp is stale when it lands.
        */}
        {!manualUndeclared && (
          <SettingsGroup
            title={<T k="device.editor.clock.group.manual" />}
            icon={<TriangleAlert className="size-3.5" aria-hidden />}
            subtitle={<T k="device.editor.clock.group.manual.subtitle" />}
          >
            <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="device.editor.clock.manual.note" />
            </PanelNote>
            <SettingRow
              label={<T k="device.editor.clock.manual.action" />}
              hint={
                manualReason === null ? (
                  <T k="device.editor.clock.manual.action.hint" />
                ) : (
                  <Reason reason={manualReason} />
                )
              }
            >
              <Button
                variant="ghost"
                onClick={() => void applyManual()}
                disabled={
                  busy ||
                  !allowed ||
                  !canDo(device, DriverOperation.setClockManually) ||
                  timeZone.trim() === ''
                }
              >
                <Clock className="size-4" aria-hidden />
                <T k="device.editor.clock.manual.apply" />
              </Button>
            </SettingRow>
          </SettingsGroup>
        )}
      </SettingsStack>

      {/*
        The save strip goes with the NTP group it commits. A protocol with no NTP write has no use
        for it, and a Save button that is the only thing left on a tab is a button that refuses.
      */}
      {!ntpUndeclared && (
        <PanelActions hint={<T k="device.editor.clock.hint" />}>
          <Button
            onClick={() => void applyNtp()}
            disabled={
              busy ||
              !allowed ||
              !canDo(device, DriverOperation.configureNtp) ||
              ntpHost.trim() === '' ||
              timeZone.trim() === ''
            }
          >
            <Save className="size-4" aria-hidden />
            <T k="device.editor.clock.apply" />
          </Button>
        </PanelActions>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Tab 4 — Attendance mode
// ---------------------------------------------------------------------------

function AttendanceTab({ device }: { device: DeviceRecord }): ReactNode {
  /** A connector collects commands and does not serve reads, so none is attempted. */
  const viaAgent = device.agentId !== null;
  /** Empty for a direct terminal, where every read is live and there is no 'as of' to show. */
  const ages = useSnapshotAges(device.id, viaAgent);

  const { t } = useLabels();
  const { can } = useAuth();
  const permitted = can('settings.devices', 'terminal');
  const allowed = permitted;

  /** The driver's reason the mode cannot be written on this unit, where it has one. */
  const modeReason = why(device, DriverOperation.writeAttendanceMode);

  const { data, error, loading, readAt, reload } = useTerminalRead<AttendanceModeState>(
    `/api/devices/${String(device.id)}/terminal/attendance`,
  );

  const [mode, setMode] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);

  useEffect(() => {
    if (data !== null) setMode(data.mode);
  }, [data]);

  const options: RadioOption[] = useMemo(
    () => [
      {
        value: 'disable',
        label: <T k="device.editor.attendance.mode.disable" />,
        hint: <T k="device.editor.attendance.mode.disable.hint" />,
      },
      {
        value: 'manual',
        label: <T k="device.editor.attendance.mode.manual" />,
        hint: <T k="device.editor.attendance.mode.manual.hint" />,
      },
      {
        value: 'auto',
        label: <T k="device.editor.attendance.mode.auto" />,
        hint: <T k="device.editor.attendance.mode.auto.hint" />,
      },
      {
        value: 'manualAndAuto',
        label: <T k="device.editor.attendance.mode.manualAndAuto" />,
        hint: <T k="device.editor.attendance.mode.manualAndAuto.hint" />,
      },
    ],
    [],
  );

  async function submit(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      await api.put(`/api/devices/${String(device.id)}/terminal/attendance`, { mode });
      setNotice(t('device.editor.attendance.saved'));
      await reload();
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <LiveSection
        icon={<ClipboardList className="size-4" aria-hidden />}
        titleKey="device.editor.attendance.title"
        subtitleKey="device.editor.attendance.subtitle"
        readAt={readAt}
        loading={loading}
        onReload={() => void reload()}
        snapshotAt={ages['attendance']?.readAt ?? null}
      />

      <SettingsStack>
        <Feedback error={error ?? writeError} notice={notice} />

        {viaAgent && <ConnectorManagedNote device={device} writable age={ages['attendance']} />}

        {!permitted && <ReadOnlyNote actionKey="perm.action.terminalConfig" />}

        <SettingsGroup
          title={<T k="device.editor.attendance.group.mode" />}
          icon={<ClipboardList className="size-3.5" aria-hidden />}
          action={
            <span className="font-mono text-[11px] tracking-wide text-slate-500 uppercase">
              {data?.mode ?? '—'}
            </span>
          }
        >
          <SettingRow
            label={<T k="device.editor.attendance.mode" />}
            hint={<T k="device.editor.attendance.mode.hint" />}
          >
            <RadioControl
              name="attendance-mode"
              label={t('device.editor.attendance.mode')}
              value={mode}
              /* Locked where the mode cannot be written: a radio that moves and never commits
                 reads as a save that failed silently. */
              disabled={!allowed || loading || !canDo(device, DriverOperation.writeAttendanceMode)}
              onChange={setMode}
              options={options}
            />
          </SettingRow>

          {/*
            Read and shown, never written. The firmware treats these as part of the mode's
            own definition and nothing in this application consumes them — a control that
            writes a setting nothing reads is a control that appears to work and does
            nothing, which is worse than no control.
          */}
          <SettingRow
            label={<T k="device.editor.attendance.derived" />}
            hint={<T k="device.editor.attendance.derived.hint" />}
          >
            <ControlGrid columns={2}>
              <ControlCell caption={<T k="device.editor.attendance.statusTime" />}>
                <StaticControl
                  mono
                  value={data === null ? '—' : `${String(data.attendanceStatusTime)}s`}
                />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.attendance.reqStatus" />}>
                <StaticControl
                  value={
                    data === null ? (
                      '—'
                    ) : (
                      <T k={data.reqAttendanceStatus ? 'app.status.active' : 'app.status.inactive'} />
                    )
                  }
                />
              </ControlCell>
            </ControlGrid>
          </SettingRow>
        </SettingsGroup>

        <PanelNote icon={<TriangleAlert className="size-3.5" aria-hidden />}>
          <T k="device.editor.attendance.note" />
        </PanelNote>
      </SettingsStack>

      {/* Omitted where the protocol cannot be told how to label a scan — the radios above are
          then a read of what the unit chose, which is still worth showing. */}
      {!undeclared(device, DriverOperation.writeAttendanceMode) && (
        <PanelActions
          hint={
            modeReason === null ? (
              <T k="device.editor.attendance.hint" />
            ) : (
              <Reason reason={modeReason} />
            )
          }
        >
          <Button
            onClick={() => void submit()}
            disabled={
              busy ||
              !allowed ||
              !canDo(device, DriverOperation.writeAttendanceMode) ||
              mode === '' ||
              mode === data?.mode
            }
          >
            <Save className="size-4" aria-hidden />
            <T k="device.editor.attendance.apply" />
          </Button>
        </PanelActions>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Tab 5 — Door and authentication
// ---------------------------------------------------------------------------

function DoorTab({ device }: { device: DeviceRecord }): ReactNode {
  /** A connector collects commands and does not serve reads, so none is attempted. */
  const viaAgent = device.agentId !== null;
  /** Empty for a direct terminal, where every read is live and there is no 'as of' to show. */
  const ages = useSnapshotAges(device.id, viaAgent);

  const { t } = useLabels();
  const { can } = useAuth();
  const permitted = can('settings.devices', 'terminal');
  const allowed = permitted;

  /**
   * Whether anything on this tab commits, and why the release is off where it is.
   *
   * Two writes behind one Save — the door parameters and the reader — so the strip stays as long
   * as either is available. The remote release is its own operation and its own row.
   */
  const writable =
    canDo(device, DriverOperation.writeDoorSettings) ||
    canDo(device, DriverOperation.writeReaderSettings);
  const openReason = why(device, DriverOperation.openDoor);

  const { data, error, loading, readAt, reload } = useTerminalRead<TerminalDoor>(
    `/api/devices/${String(device.id)}/terminal/door`,
  );

  const [verifyMode, setVerifyMode] = useState('');
  const [fingerprintLevel, setFingerprintLevel] = useState('');
  const [faceThreshold, setFaceThreshold] = useState('');
  const [liveness, setLiveness] = useState(false);
  const [livenessLevel, setLivenessLevel] = useState('');
  const [remoteCheck, setRemoteCheck] = useState(false);
  const [openDuration, setOpenDuration] = useState('');
  const [disabledOpenDuration, setDisabledOpenDuration] = useState('');
  const [alarmTimeout, setAlarmTimeout] = useState('');
  const [magneticType, setMagneticType] = useState('');
  const [showPicture, setShowPicture] = useState(false);
  const [showEmployeeNo, setShowEmployeeNo] = useState(false);
  const [showName, setShowName] = useState(false);
  const [voicePrompt, setVoicePrompt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (data === null) return;
    const reader = data.reader;
    const door = data.door;

    setVerifyMode(reader?.verifyMode ?? '');
    setFingerprintLevel(numberToField(reader?.fingerprintLevel));
    setFaceThreshold(numberToField(reader?.faceThreshold));
    setLiveness(reader?.livenessEnabled === true);
    setLivenessLevel(reader?.livenessLevel ?? '');

    setOpenDuration(numberToField(door?.openSeconds));
    setDisabledOpenDuration(numberToField(door?.extendedOpenSeconds));
    setAlarmTimeout(numberToField(door?.heldOpenAlarmSeconds));
    setMagneticType(door?.sensorRestState ?? '');

    // Null on any protocol without an `AcsCfg` document, in which case the whole card is
    // omitted below and these states are never read.
    setRemoteCheck(data.acs?.remoteCheckDoorEnabled === true);
    setShowPicture(data.acs?.showPicture === true);
    setShowEmployeeNo(data.acs?.showEmployeeNo === true);
    setShowName(data.acs?.showName === true);
    setVoicePrompt(data.acs?.voicePrompt === true);
  }, [data]);

  /**
   * Authentication modes.
   *
   * The terminal holds a value for `defaultVerifyMode` but its capability document does
   * not enumerate the accepted set — confirmed by probing V4.38.0. So the list is the
   * documented one, marked on screen as unverified, plus whatever the unit currently
   * holds so the present setting is always selectable. A firmware that does publish an
   * option list overrides all of it, which is why the device's answer is checked first.
   */
  const verifyOptions: RadioOption[] = useMemo(() => {
    // Keyed by the firmware's own field name, because the option lists come straight from its
    // capability document and are not renamed by the driver.
    const published = data?.options['defaultVerifyMode'] ?? [];
    const current = data?.reader?.verifyMode;
    const values =
      published.length > 0
        ? published
        : [...DOCUMENTED_VERIFY_MODES, ...(current !== undefined && current !== null && !DOCUMENTED_VERIFY_MODES.includes(current) ? [current] : [])];

    return values.map((value) => ({
      value,
      // Registry wording when we have words for the mode, and the firmware's own token
      // otherwise. An unrecognised mode stays selectable: hiding it would be this screen
      // deciding the terminal is wrong about what it supports.
      label: <TEnum k={VERIFY_MODE_LABELS[value]} fallback={value} />,
      ...(VERIFY_MODE_HINTS[value] === undefined
        ? {}
        : { hint: <T k={VERIFY_MODE_HINTS[value]} /> }),
    }));
  }, [data?.options, data?.reader?.verifyMode]);

  /** Not a 1-5 scale. V4.38.0 accepts 3, 5, 6, 12 and 13, and says so in its capabilities. */
  const fingerprintLevels = data?.options['fingerPrintCheckLevel'] ?? OBSERVED_FINGERPRINT_LEVELS;
  const livenessLevels = data?.options['liveDetLevelSet'] ?? OBSERVED_LIVENESS_LEVELS;
  const verifyModePublished = (data?.options['defaultVerifyMode'] ?? []).length > 0;

  async function submit(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      const result = await api.put<{ applied: string[]; failures: DoorFailure[] }>(
        `/api/devices/${String(device.id)}/terminal/door`,
        {
          /**
           * Omitted entirely when the protocol has no `AcsCfg` document.
           *
           * Sending an empty object would make the server attempt a Hikvision-only write
           * against a unit that has never heard of it, and report a failure for a group the
           * screen never showed.
           *
           * Within it, only the fields this firmware actually reported: a switch bound to an
           * absent field writes a name the device accepts and ignores.
           */
          ...(data?.acs == null
            ? {}
            : {
                acs: {
                  remoteCheckDoorEnabled: remoteCheck,
                  ...(data.acs.showPicture === null ? {} : { showPicture }),
                  ...(data.acs.showEmployeeNo === null ? {} : { showEmployeeNo }),
                  ...(data.acs.showName === null ? {} : { showName }),
                  ...(data.acs.voicePrompt === null ? {} : { voicePrompt }),
                },
              }),
          ...(data?.door == null
            ? {}
            : {
                door: {
                  ...(openDuration === '' ? {} : { openDuration: Number(openDuration) }),
                  ...(disabledOpenDuration === ''
                    ? {}
                    : { disabledOpenDuration: Number(disabledOpenDuration) }),
                  ...(alarmTimeout === ''
                    ? {}
                    : { magneticAlarmTimeout: Number(alarmTimeout) }),
                  ...(magneticType === '' ? {} : { magneticType }),
                },
              }),
          ...(data?.reader == null
            ? {}
            : {
                reader: {
                  ...(verifyMode === '' ? {} : { defaultVerifyMode: verifyMode }),
                  ...(fingerprintLevel === ''
                    ? {}
                    : { fingerprintLevel: Number(fingerprintLevel) }),
                  ...(faceThreshold === ''
                    ? {}
                    : { faceMatchThresholdN: Number(faceThreshold) }),
                  ...(data.reader.livenessEnabled === null
                    ? {}
                    : { livingBodyDetect: liveness }),
                  ...(livenessLevel === '' ? {} : { liveDetLevel: livenessLevel }),
                },
              }),
        },
      );

      /*
        Three endpoints, so three possible outcomes rather than one. The reader accepting
        a change while the door refuses one is a real result, and reporting it as a plain
        success would leave somebody believing a setting took that did not.
      */
      if (result.failures.length > 0) {
        setWriteError(
          t('device.editor.door.partial', {
            applied: result.applied.length,
            failed: result.failures.map((row) => `${row.group}: ${row.error}`).join('; '),
          }),
        );
      } else {
        setNotice(t('device.editor.door.saved', { count: result.applied.length }));
      }
      await reload();
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  async function openDoor(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      await api.post(`/api/devices/${String(device.id)}/terminal/door/open`);
      setNotice(t('device.editor.door.opened', { doorNo: device.doorNo }));
      setConfirmOpen(false);
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('device.editor.door.open.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <LiveSection
        icon={<DoorOpen className="size-4" aria-hidden />}
        titleKey="device.editor.door.title"
        subtitleKey="device.editor.door.subtitle"
        readAt={readAt}
        loading={loading}
        onReload={() => void reload()}
        snapshotAt={ages['door']?.readAt ?? null}
      />

      <SettingsStack>
        <Feedback error={error ?? writeError} notice={notice} />

        {viaAgent && <ConnectorManagedNote device={device} writable age={ages['door']} />}

        {!permitted && <ReadOnlyNote actionKey="perm.action.terminalConfig" />}

        <SettingsGroup
          title={<T k="device.editor.door.group.verify" />}
          icon={<ShieldCheck className="size-3.5" aria-hidden />}
          subtitle={<T k="device.editor.door.group.verify.subtitle" />}
          action={
            <span className="font-mono text-[11px] text-slate-500">
              {data?.reader?.verifyMode ?? '—'}
            </span>
          }
        >
          {data !== null && data.reader === null ? (
            <Unsupported>
              <T k="device.editor.door.reader.unsupported" />
            </Unsupported>
          ) : (
            <>
              <SettingRow
                label={<T k="device.editor.door.verifyMode" />}
                hint={<T k="device.editor.door.verifyMode.hint" />}
              >
                <RadioControl
                  name="verify-mode"
                  label={t('device.editor.door.verifyMode')}
                  value={verifyMode}
                  disabled={!allowed}
                  onChange={setVerifyMode}
                  options={verifyOptions}
                />
                {!verifyModePublished && (
                  <p className="mt-1.5 text-xs text-amber-800">
                    <T k="device.editor.door.verifyMode.unpublished" />
                  </p>
                )}
              </SettingRow>

              <SettingRow
                label={<T k="device.editor.door.modules" />}
                hint={<T k="device.editor.door.modules.hint" />}
              >
                <StaticControl
                  mono
                  value={
                    data === null || data.reader === null || data.reader.functions.length === 0
                      ? '—'
                      : data.reader.functions.join(' + ')
                  }
                />
              </SettingRow>

              <SettingRow
                label={<T k="device.editor.door.thresholds" />}
                hint={<T k="device.editor.door.thresholds.hint" />}
              >
                <ControlGrid columns={2}>
                  <ControlCell
                    caption={<T k="device.editor.door.faceThreshold" />}
                    hint={<T k="device.editor.door.faceThreshold.hint" />}
                  >
                    <TextControl
                      label={t('device.editor.door.faceThreshold')}
                      inputMode="numeric"
                      value={faceThreshold}
                      disabled={!allowed}
                      onChange={(event) => setFaceThreshold(event.target.value.replace(/\D/g, ''))}
                    />
                  </ControlCell>
                  <ControlCell
                    caption={<T k="device.editor.door.fingerprintLevel" />}
                    hint={<T k="device.editor.door.fingerprintLevel.hint" />}
                  >
                    <SelectControl
                      label={t('device.editor.door.fingerprintLevel')}
                      value={fingerprintLevel}
                      disabled={!allowed}
                      onChange={(event) => setFingerprintLevel(event.target.value)}
                    >
                      <option value="">{t('device.editor.door.unchanged')}</option>
                      {fingerprintLevels.map((level) => (
                        <option key={level} value={level}>
                          {level}
                        </option>
                      ))}
                    </SelectControl>
                  </ControlCell>
                </ControlGrid>
              </SettingRow>
            </>
          )}
        </SettingsGroup>

        {/*
          Anti-spoofing, its own group rather than a row among the thresholds.
          The probe found it switched off on the test unit, which means a photograph is
          not being screened out — that is a security state, not a tuning knob.
        */}
        {data?.reader != null && (
          <SettingsGroup
            title={<T k="device.editor.door.group.liveness" />}
            icon={<ScanFace className="size-3.5" aria-hidden />}
            action={
              <span
                className={
                  liveness
                    ? 'text-[11px] font-semibold tracking-wide text-emerald-700 uppercase'
                    : 'text-[11px] font-semibold tracking-wide text-rose-700 uppercase'
                }
              >
                <T k={liveness ? 'app.status.active' : 'app.status.inactive'} />
              </span>
            }
          >
            {!liveness && (
              <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <T k="device.editor.door.liveness.offWarning" />
              </PanelNote>
            )}

            <SettingRow
              label={<T k="device.editor.door.liveness" />}
              hint={<T k="device.editor.door.liveness.hint" />}
            >
              <Switch
                checked={liveness}
                disabled={!allowed || data.reader.livenessEnabled === null}
                onChange={setLiveness}
                label={t('device.editor.door.liveness')}
              />
            </SettingRow>

            <SettingRow
              label={<T k="device.editor.door.livenessLevel" />}
              hint={<T k="device.editor.door.livenessLevel.hint" />}
            >
              <ControlGrid columns={2}>
                <ControlCell caption={<T k="device.editor.door.livenessLevel.caption" />}>
                  <SelectControl
                    label={t('device.editor.door.livenessLevel')}
                    value={livenessLevel}
                    disabled={!allowed || !liveness}
                    onChange={(event) => setLivenessLevel(event.target.value)}
                  >
                    <option value="">{t('device.editor.door.unchanged')}</option>
                    {livenessLevels.map((level) => (
                      <option key={level} value={level}>
                        {level}
                      </option>
                    ))}
                  </SelectControl>
                </ControlCell>
              </ControlGrid>
            </SettingRow>
          </SettingsGroup>
        )}

        {/*
          Both of the groups below are built on `AcsCfg`, and both are guarded on it being null —
          the way the reader and door groups guard on theirs.

          `acs` null means this server did not read the document: a connector terminal, where it
          holds no socket to the unit, or an ISAPI row with no stored credential. Rendered
          unguarded, these switches reported every value as off, in green, without anything having
          been read — while the health probe could be raising `device.warning.remoteCheck` on the
          same terminal saying remote verification is on. `submit()` also omits `acs` entirely when
          it is null, so the switches wrote nothing and said nothing. An invented setting presented
          as current is worse than an empty card.
        */}
        <SettingsGroup
          title={<T k="device.editor.door.group.remote" />}
          icon={<Radio className="size-3.5" aria-hidden />}
          action={
            data !== null && data.acs === null ? (
              <span className="font-mono text-[11px] text-slate-500">—</span>
            ) : (
              <span
                className={
                  remoteCheck
                    ? 'text-[11px] font-semibold tracking-wide text-amber-700 uppercase'
                    : 'text-[11px] font-semibold tracking-wide text-emerald-700 uppercase'
                }
              >
                <T
                  k={remoteCheck ? 'device.editor.door.remote.on' : 'device.editor.door.remote.off'}
                />
              </span>
            )
          }
        >
          {data !== null && data.acs === null ? (
            <Unsupported>
              <T k="device.editor.door.acs.unread" />
            </Unsupported>
          ) : (
            <>
              <SettingRow
                label={<T k="device.editor.door.remoteCheck" />}
                hint={<T k="device.editor.door.remoteCheck.hint" />}
              >
                <Switch
                  checked={remoteCheck}
                  disabled={!allowed}
                  onChange={setRemoteCheck}
                  label={t('device.editor.door.remoteCheck')}
                />
              </SettingRow>

              <SettingRow label={<T k="device.editor.door.remoteDetail" />}>
                <ControlGrid columns={2}>
                  <ControlCell caption={<T k="device.editor.door.channel" />}>
                    <StaticControl value={String(data?.acs?.checkChannelType ?? '—')} mono />
                  </ControlCell>
                  <ControlCell caption={<T k="device.editor.door.timeout" />}>
                    <StaticControl value={String(data?.acs?.remoteCheckTimeout ?? '—')} mono />
                  </ControlCell>
                </ControlGrid>
              </SettingRow>

              {remoteCheck && (
                <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                  <T k="device.editor.door.remoteWarning" />
                </PanelNote>
              )}
            </>
          )}
        </SettingsGroup>

        <SettingsGroup
          title={<T k="device.editor.door.group.behaviour" />}
          icon={<DoorOpen className="size-3.5" aria-hidden />}
          action={
            <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              <T k="device.editor.door.doorNo" vars={{ doorNo: data?.doorNo ?? device.doorNo }} />
            </span>
          }
        >
          {data !== null && data.door === null ? (
            <Unsupported>
              <T k="device.editor.door.param.unsupported" />
            </Unsupported>
          ) : (
            <>
              <SettingRow
                label={<T k="device.editor.door.timing" />}
                hint={<T k="device.editor.door.timing.hint" />}
              >
                <ControlGrid columns={3}>
                  <ControlCell
                    caption={<T k="device.editor.door.openDuration" />}
                    hint={<T k="device.editor.door.openDuration.hint" />}
                  >
                    <TextControl
                      label={t('device.editor.door.openDuration')}
                      inputMode="numeric"
                      value={openDuration}
                      disabled={!allowed}
                      onChange={(event) => setOpenDuration(event.target.value.replace(/\D/g, ''))}
                    />
                  </ControlCell>
                  <ControlCell
                    caption={<T k="device.editor.door.disabledOpenDuration" />}
                    hint={<T k="device.editor.door.disabledOpenDuration.hint" />}
                  >
                    <TextControl
                      label={t('device.editor.door.disabledOpenDuration')}
                      inputMode="numeric"
                      value={disabledOpenDuration}
                      disabled={!allowed}
                      onChange={(event) =>
                        setDisabledOpenDuration(event.target.value.replace(/\D/g, ''))
                      }
                    />
                  </ControlCell>
                  <ControlCell
                    caption={<T k="device.editor.door.alarmTimeout" />}
                    hint={<T k="device.editor.door.alarmTimeout.hint" />}
                  >
                    <TextControl
                      label={t('device.editor.door.alarmTimeout')}
                      inputMode="numeric"
                      value={alarmTimeout}
                      disabled={!allowed}
                      onChange={(event) => setAlarmTimeout(event.target.value.replace(/\D/g, ''))}
                    />
                  </ControlCell>
                </ControlGrid>
              </SettingRow>

              <SettingRow
                label={<T k="device.editor.door.sensors" />}
                hint={<T k="device.editor.door.sensors.hint" />}
              >
                <ControlGrid columns={2}>
                  <ControlCell caption={<T k="device.editor.door.magneticType" />}>
                    <SelectControl
                      label={t('device.editor.door.magneticType')}
                      value={magneticType}
                      disabled={!allowed}
                      onChange={(event) => setMagneticType(event.target.value)}
                    >
                      <option value="">{t('device.editor.door.unchanged')}</option>
                      <option value="alwaysClose">
                        {t('device.editor.door.magneticType.alwaysClose')}
                      </option>
                      <option value="alwaysOpen">
                        {t('device.editor.door.magneticType.alwaysOpen')}
                      </option>
                    </SelectControl>
                  </ControlCell>
                  {/*
                    Read only. The exit button's resting state is wired in hardware, and a
                    control that changed it without the wiring changing would leave the
                    door reporting the opposite of what it is doing.
                  */}
                  <ControlCell caption={<T k="device.editor.door.exitButton" />}>
                    <StaticControl mono value={data?.door?.exitButtonRestState ?? '—'} />
                  </ControlCell>
                </ControlGrid>
              </SettingRow>
            </>
          )}

          {/*
            Releasing the lock, where that is a thing this terminal can be asked.

            Omitted on a protocol that has no such command; drawn disabled with the driver's reason
            where it has one it refuses — a connector would deliver it seconds later, to a door
            nobody is standing at any more.
          */}
          {!undeclared(device, DriverOperation.openDoor) && (
            <SettingRow
              label={<T k="device.editor.door.remoteOpen" />}
              hint={
                openReason === null ? (
                  <T k="device.editor.door.remoteOpen.hint" />
                ) : (
                  <Reason reason={openReason} />
                )
              }
            >
              <Button
                variant="ghost"
                onClick={() => setConfirmOpen(true)}
                disabled={busy || !allowed || !canDo(device, DriverOperation.openDoor)}
                className="border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                <Unlock className="size-4" aria-hidden />
                <T k="device.editor.door.open" />
              </Button>
            </SettingRow>
          )}
        </SettingsGroup>

        <SettingsGroup
          title={<T k="device.editor.door.group.display" />}
          icon={<Settings2 className="size-3.5" aria-hidden />}
        >
          {data !== null && data.acs === null ? (
            <Unsupported>
              <T k="device.editor.door.acs.unread" />
            </Unsupported>
          ) : (
            <>
              <SettingRow
                label={<T k="device.editor.door.onScreen" />}
                hint={<T k="device.editor.door.onScreen.hint" />}
              >
                <ControlGrid columns={3}>
                  <ControlCell caption={<T k="device.editor.door.showName" />}>
                    <Switch
                      checked={showName}
                      disabled={!allowed || data?.acs?.showName === null}
                      onChange={setShowName}
                      label={t('device.editor.door.showName')}
                      showLabel={false}
                    />
                  </ControlCell>
                  <ControlCell caption={<T k="device.editor.door.showEmployeeNo" />}>
                    <Switch
                      checked={showEmployeeNo}
                      disabled={!allowed || data?.acs?.showEmployeeNo === null}
                      onChange={setShowEmployeeNo}
                      label={t('device.editor.door.showEmployeeNo')}
                      showLabel={false}
                    />
                  </ControlCell>
                  <ControlCell caption={<T k="device.editor.door.showPicture" />}>
                    <Switch
                      checked={showPicture}
                      disabled={!allowed || data?.acs?.showPicture === null}
                      onChange={setShowPicture}
                      label={t('device.editor.door.showPicture')}
                      showLabel={false}
                    />
                  </ControlCell>
                </ControlGrid>
              </SettingRow>

              {/*
                Masking, read only. Both were on for the test unit. Turning them off puts
                names and staff numbers on a screen in a public corridor, so it belongs behind
                a decision somebody records rather than a switch on a settings tab.
              */}
              <SettingRow
                label={<T k="device.editor.door.masking" />}
                hint={<T k="device.editor.door.masking.hint" />}
              >
                <ControlGrid columns={2}>
                  <ControlCell caption={<T k="device.editor.door.showName" />}>
                    <StaticControl
                      value={<T k={maskLabel(data?.acs?.desensitiseName)} />}
                      tone={data?.acs?.desensitiseName === false ? 'warn' : 'neutral'}
                    />
                  </ControlCell>
                  <ControlCell caption={<T k="device.editor.door.showEmployeeNo" />}>
                    <StaticControl
                      value={<T k={maskLabel(data?.acs?.desensitiseEmployeeNo)} />}
                      tone={data?.acs?.desensitiseEmployeeNo === false ? 'warn' : 'neutral'}
                    />
                  </ControlCell>
                </ControlGrid>
              </SettingRow>

              <SettingRow
                label={<T k="device.editor.door.voicePrompt" />}
                hint={<T k="device.editor.door.voicePrompt.hint" />}
              >
                <Switch
                  checked={voicePrompt}
                  disabled={!allowed || data?.acs?.voicePrompt === null}
                  onChange={setVoicePrompt}
                  label={t('device.editor.door.voicePrompt')}
                />
              </SettingRow>
            </>
          )}
        </SettingsGroup>
      </SettingsStack>

      {/* Omitted where neither the door nor the reader can be written — the tab is then a read of
          how this unit decides to open, which is still worth having. */}
      {writable && (
        <PanelActions hint={<T k="device.editor.door.hint" />}>
          <Button onClick={() => void submit()} disabled={busy || !allowed || loading}>
            <Save className="size-4" aria-hidden />
            <T k="device.editor.door.apply" />
          </Button>
        </PanelActions>
      )}

      {confirmOpen && (
        <Dialog
          title={<T k="device.editor.door.open.confirm.title" />}
          titleText={t('device.editor.door.open.confirm.title')}
          description={
            <T k="device.editor.door.open.confirm.description" vars={{ name: device.name }} />
          }
          onClose={() => setConfirmOpen(false)}
        >
          <div className="space-y-4">
            <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="device.editor.door.open.confirm.body" />
            </PanelNote>
            <DialogFooter
              onClose={() => setConfirmOpen(false)}
              onSubmit={() => void openDoor()}
              busy={busy}
              submitLabel={<T k="device.editor.door.open" />}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Tab 6 — Push slots
// ---------------------------------------------------------------------------

/** Why the connector form chose the slot it did, so the operator can see what will be replaced. */
const SLOT_PLAN_HINTS: Record<'aimed' | 'free' | 'full', LabelKey> = {
  aimed: 'device.editor.push.agent.slot.aimed',
  free: 'device.editor.push.agent.slot.free',
  full: 'device.editor.push.agent.slot.full',
};

function PushTab({ device }: { device: DeviceRecord }): ReactNode {
  /** A connector collects commands and does not serve reads, so none is attempted. */
  const viaAgent = device.agentId !== null;
  /** Empty for a direct terminal, where every read is live and there is no 'as of' to show. */
  const ages = useSnapshotAges(device.id, viaAgent);

  const { t } = useLabels();
  const { can } = useAuth();
  const permitted = can('settings.devices', 'sync');
  const allowed = permitted;

  /**
   * Setting a target and releasing one are separate operations here, and that is not pedantry.
   *
   * A connector refuses the first and carries the second: the address is its own LAN address,
   * which it knows and this server does not, while clearing a slot needs only the slot number.
   *
   * `configureReason` is null for every driver today — the connector does not declare the
   * operation at all, because the form below is replaced rather than greyed, and the group that
   * replaces it says whose address goes in. Read anyway, so a future protocol that *has* a
   * callback target and refuses to set it renders that refusal on the strip instead of a button
   * that answers 409.
   */
  const configureReason = why(device, DriverOperation.configureCallback);
  const clearReason = why(device, DriverOperation.clearCallback);

  const { data, error, loading, readAt, reload } = useTerminalRead<PushHost[]>(
    `/api/devices/${String(device.id)}/push`,
  );

  const [host, setHost] = useState('');
  const [port, setPort] = useState('8080');
  const [path, setPath] = useState('/hik/events');
  const [slot, setSlot] = useState('1');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);

  async function configure(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      const result = await api.post<{ ok: boolean; configured: string }>(
        `/api/devices/${String(device.id)}/push`,
        {
          host: host.trim(),
          port: Number(port),
          path: path.trim(),
          useHttps: false,
          slot: Number(slot),
        },
      );
      setNotice(t('device.editor.push.configured', { target: result.configured }));
      await reload();
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  async function clear(which: number): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      await api.delete(`/api/devices/${String(device.id)}/push/${String(which)}`);
      setNotice(t('device.editor.push.cleared', { slot: which }));
      await reload();
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.remove'));
    } finally {
      setBusy(false);
    }
  }

  /*
   * Pointing a connector terminal at its own connector.
   *
   * The form a direct terminal gets cannot do it: it writes this server's address and ingest
   * credentials, which the connector's listener refuses, and for a connector terminal the write is
   * refused outright. The terminal's own web page cannot do it either — its HTTP Listening section
   * has an address, a path and a port, and no credentials at all. So this asks the connector, which
   * fills in its own LAN address and the Digest password its installer generated. The route existed
   * with no button, and the first site found out by its connector refusing two pushes a second.
   *
   * The slot defaults to the one already aimed at the connector, so the wrong credentials are
   * replaced rather than a second slot added beside them; otherwise the first free one.
   */
  const connectorHost = device.agent?.lanHost ?? null;
  const connectorTarget =
    connectorHost === null
      ? null
      : `${connectorHost}${device.agent?.lanPort == null ? '' : `:${String(device.agent.lanPort)}`}/hik/events`;

  const slotPlan = useMemo((): { slot: string; reason: 'aimed' | 'free' | 'full' } => {
    const used = (data ?? []).filter((row) => row.url !== '');
    const aimed =
      connectorHost === null
        ? undefined
        : used.find(
            (row) => row.url.includes(`//${connectorHost}:`) || row.url.includes(`//${connectorHost}/`),
          );
    if (aimed !== undefined) return { slot: String(aimed.slot), reason: 'aimed' };
    const free = [1, 2].find((id) => !used.some((row) => row.slot === id));
    return free === undefined ? { slot: '1', reason: 'full' } : { slot: String(free), reason: 'free' };
  }, [data, connectorHost]);

  const [agentSlot, setAgentSlot] = useState<string | null>(null);
  const chosenSlot = agentSlot ?? slotPlan.slot;

  async function pointAtConnector(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      const result = await api.post<{ queued: boolean; slot: number }>(
        `/api/devices/${String(device.id)}/push/via-agent`,
        { slot: Number(chosenSlot) },
      );
      setNotice(
        t('device.editor.push.agent.queued', { slot: result.slot, agent: device.agent?.name ?? '' }),
      );
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('app.error.save'));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Both slots, always drawn.
   *
   * The firmware has exactly two, and an unconfigured one is information: it is where a
   * second server would go. Drawing only the populated ones would make the ceiling
   * invisible, which is how somebody discovers it by having a configuration silently
   * refused.
   */
  const slots = [1, 2].map((id) => {
    const match = data?.find((row) => row.slot === id) ?? null;
    // A slot the terminal reports with no address is free, not broken. The driver collapses a
    // zero address to an empty string precisely so this check is one comparison.
    return { id, host: match !== null && match.url !== '' ? match : null };
  });

  return (
    <>
      <LiveSection
        icon={<Radio className="size-4" aria-hidden />}
        titleKey="device.editor.push.title"
        subtitleKey="device.editor.push.subtitle"
        readAt={readAt}
        loading={loading}
        onReload={() => void reload()}
        snapshotAt={ages['push']?.readAt ?? null}
      />

      <SettingsStack>
        <Feedback error={error ?? writeError} notice={notice} />

        {viaAgent && <ConnectorManagedNote device={device} writable age={ages['push']} />}

        {!permitted && <ReadOnlyNote actionKey="perm.action.sync.push" />}

        {slots.map((entry) => (
          <SettingsGroup
            key={entry.id}
            title={<T k="device.editor.push.slot" vars={{ slot: entry.id }} />}
            icon={<Radio className="size-3.5" aria-hidden />}
            action={
              <span
                className={
                  entry.host === null
                    ? 'text-[11px] font-semibold tracking-wide text-slate-400 uppercase'
                    : 'text-[11px] font-semibold tracking-wide text-emerald-700 uppercase'
                }
              >
                <T k={entry.host === null ? 'device.editor.push.empty' : 'device.editor.push.set'} />
              </span>
            }
          >
            {entry.host === null ? (
              <SettingRow label={<T k="device.editor.push.target" />}>
                <StaticControl value={t('device.editor.push.empty.detail')} />
              </SettingRow>
            ) : (
              <>
                <SettingRow label={<T k="device.editor.push.target" />}>
                  <ControlGrid columns={2}>
                    <ControlCell caption={<T k="device.editor.push.url" />}>
                      <StaticControl mono value={entry.host.url} />
                    </ControlCell>
                    <ControlCell caption={<T k="device.editor.push.format" />}>
                      <StaticControl mono value={entry.host.format ?? '—'} />
                    </ControlCell>
                  </ControlGrid>
                </SettingRow>

                <SettingRow
                  label={<T k="device.editor.push.auth" />}
                  hint={<T k="device.editor.push.auth.hint" />}
                >
                  <ControlGrid columns={3}>
                    <ControlCell caption={<T k="device.editor.push.auth.method" />}>
                      <StaticControl
                        mono
                        tone={entry.host.authMethod === 'none' ? 'danger' : 'success'}
                        value={entry.host.authMethod}
                      />
                    </ControlCell>
                    <ControlCell caption={<T k="device.editor.push.auth.user" />}>
                      <StaticControl mono value={entry.host.authUser ?? '—'} />
                    </ControlCell>
                    <ControlCell caption={<T k="device.editor.push.heartbeat" />}>
                      <StaticControl
                        mono
                        value={
                          entry.host.heartbeatSeconds === null
                            ? '—'
                            : `${String(entry.host.heartbeatSeconds)}s`
                        }
                      />
                    </ControlCell>
                  </ControlGrid>
                </SettingRow>

                {entry.host.authMethod === 'none' && (
                  <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                    <T k="device.editor.push.noAuth" />
                  </PanelNote>
                )}

                {/* Releasing a slot needs only the slot number, which is why a connector carries
                    it while it refuses to set one. Omitted on a protocol that has neither. */}
                {!undeclared(device, DriverOperation.clearCallback) && (
                  <SettingRow
                    label={<T k="device.editor.push.release" />}
                    hint={
                      clearReason === null ? (
                        <T k="device.editor.push.release.hint" />
                      ) : (
                        <Reason reason={clearReason} />
                      )
                    }
                  >
                    <Button
                      variant="ghost"
                      onClick={() => void clear(entry.id)}
                      disabled={busy || !allowed || !canDo(device, DriverOperation.clearCallback)}
                    >
                      <T k="device.editor.push.clear" />
                    </Button>
                  </SettingRow>
                )}
              </>
            )}
          </SettingsGroup>
        ))}

        {/*
          A connector terminal gets the connector's form instead of this server's. The direct form
          is refused for it, and a form that always fails is worse than none: it teaches the
          operator that pushing is broken rather than that it is set somewhere else.
        */}
        {viaAgent ? (
          <SettingsGroup
            title={<T k="device.editor.push.agent.group" />}
            icon={<Satellite className="size-3.5" aria-hidden />}
            subtitle={
              <T k="device.editor.push.agent.group.subtitle" vars={{ agent: device.agent?.name ?? '' }} />
            }
          >
            <SettingRow
              label={<T k="device.editor.push.destination" />}
              hint={<T k="device.editor.push.agent.destination.hint" />}
            >
              <StaticControl mono value={connectorTarget ?? t('agent.row.noAddress')} />
            </SettingRow>

            <SettingRow
              label={<T k="device.editor.push.slotCaption" />}
              hint={<T k={SLOT_PLAN_HINTS[slotPlan.reason]} vars={{ slot: slotPlan.slot }} />}
            >
              <SelectControl
                label={t('device.editor.push.slotCaption')}
                value={chosenSlot}
                disabled={!allowed}
                onChange={(event) => setAgentSlot(event.target.value)}
              >
                <option value="1">1</option>
                <option value="2">2</option>
              </SelectControl>
            </SettingRow>
          </SettingsGroup>
        ) : (
          <SettingsGroup
            title={<T k="device.editor.push.group.configure" />}
            icon={<Settings2 className="size-3.5" aria-hidden />}
            subtitle={<T k="device.editor.push.group.configure.subtitle" />}
          >
            <SettingRow
              label={<T k="device.editor.push.destination" />}
              hint={<T k="device.editor.push.destination.hint" />}
              required
            >
              <ControlGrid columns={3}>
                <ControlCell caption={<T k="device.editor.push.host" />}>
                  <TextControl
                    label={t('device.editor.push.host')}
                    value={host}
                    disabled={!allowed}
                    onChange={(event) => setHost(event.target.value)}
                    placeholder="192.168.1.100"
                  />
                </ControlCell>
                <ControlCell caption={<T k="device.editor.push.port" />}>
                  <TextControl
                    label={t('device.editor.push.port')}
                    inputMode="numeric"
                    value={port}
                    disabled={!allowed}
                    onChange={(event) => setPort(event.target.value.replace(/\D/g, ''))}
                  />
                </ControlCell>
                <ControlCell caption={<T k="device.editor.push.slotCaption" />}>
                  <SelectControl
                    label={t('device.editor.push.slotCaption')}
                    value={slot}
                    disabled={!allowed}
                    onChange={(event) => setSlot(event.target.value)}
                  >
                    <option value="1">1</option>
                    <option value="2">2</option>
                  </SelectControl>
                </ControlCell>
              </ControlGrid>
            </SettingRow>

            <SettingRow
              label={<T k="device.editor.push.path" />}
              hint={<T k="device.editor.push.path.hint" />}
            >
              <TextControl
                label={t('device.editor.push.path')}
                value={path}
                disabled={!allowed}
                onChange={(event) => setPath(event.target.value)}
              />
            </SettingRow>
          </SettingsGroup>
        )}
      </SettingsStack>

      {viaAgent ? (
        <PanelActions hint={<T k="device.editor.push.agent.hint" />}>
          <Button onClick={() => void pointAtConnector()} disabled={busy || !allowed}>
            <Satellite className="size-4" aria-hidden />
            <T k="device.editor.push.agent.action" />
          </Button>
        </PanelActions>
      ) : (
        <PanelActions
          hint={
            configureReason === null ? (
              <T k="device.editor.push.hint" />
            ) : (
              <Reason reason={configureReason} />
            )
          }
        >
          <Button
            onClick={() => void configure()}
            disabled={
              busy ||
              !allowed ||
              !canDo(device, DriverOperation.configureCallback) ||
              host.trim() === '' ||
              path.trim() === ''
            }
          >
            <Save className="size-4" aria-hidden />
            <T k="device.editor.push.configure" />
          </Button>
        </PanelActions>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Tab 7 — Diagnostics
// ---------------------------------------------------------------------------

function DiagnosticsTab({ device }: { device: DeviceRecord }): ReactNode {
  /** A connector collects commands and does not serve reads, so none is attempted. */
  const viaAgent = device.agentId !== null;
  /** Empty for a direct terminal, where every read is live and there is no 'as of' to show. */
  const ages = useSnapshotAges(device.id, viaAgent);

  const { t } = useLabels();
  const { can } = useAuth();
  const permitted = can('settings.devices', 'terminal');
  // Reboot is the one terminal write a connector does carry, so this tab keeps its control.
  const allowed = permitted;
  /** Null for both drivers today; read so a future one can refuse it with its own words. */
  const rebootReason = why(device, DriverOperation.reboot);
  const { data, error, loading, readAt, reload } = useTerminalRead<TerminalDiagnostics>(
    `/api/devices/${String(device.id)}/terminal/diagnostics`,
  );

  const [confirmReboot, setConfirmReboot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);

  async function reboot(): Promise<void> {
    setBusy(true);
    setWriteError(null);
    setNotice(null);
    try {
      const result = await api.post<{
        ok: boolean;
        connectionDropped: boolean;
        pending: boolean;
      }>(`/api/devices/${String(device.id)}/terminal/reboot`);
      /*
        `connectionDropped` is still not reported, and for the original reason: whether the socket
        dropped is an implementation detail of how the firmware answers a reboot, and surfacing it
        would read as a partial failure.

        `pending` is a different fact and was never covered by that argument. A terminal behind a
        connector only gets the command enqueued, so the unit is still running — saying it is
        restarting is the screen asserting something that has not happened.
      */
      setNotice(
        t(result.pending ? 'device.editor.reboot.queued' : 'device.editor.reboot.sent', {
          name: device.name,
        }),
      );
      setConfirmReboot(false);
    } catch (cause) {
      setWriteError(cause instanceof Error ? cause.message : t('device.editor.reboot.error'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <LiveSection
        icon={<Stethoscope className="size-4" aria-hidden />}
        titleKey="device.editor.diag.title"
        subtitleKey="device.editor.diag.subtitle"
        readAt={readAt}
        loading={loading}
        onReload={() => void reload()}
        snapshotAt={ages['diagnostics']?.readAt ?? null}
      />

      <SettingsStack>
        <Feedback error={error ?? writeError} notice={notice} />

        {viaAgent && <ConnectorManagedNote device={device} age={ages['diagnostics']} />}

        <SettingsGroup
          title={<T k="device.editor.diag.group.cursor" />}
          icon={<Activity className="size-3.5" aria-hidden />}
          action={
            <span className="font-mono text-[11px] text-slate-500">
              {/*
                A bare em dash, not `#—`. A protocol with no pull has no cursor at all, and a
                hash in front of nothing reads as a number that failed to load.
              */}
              {data?.cursor.lastSerialNo == null ? '—' : `#${data.cursor.lastSerialNo}`}
            </span>
          }
        >
          <SettingRow
            label={<T k="device.editor.diag.cursor" />}
            hint={<T k="device.editor.diag.cursor.hint" />}
          >
            <ControlGrid columns={4}>
              <ControlCell caption={<T k="device.editor.diag.lastSerial" />}>
                <StaticControl mono value={data?.cursor.lastSerialNo ?? '—'} />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.diag.lastSync" />}>
                <StaticControl
                  mono
                  value={
                    data?.cursor.lastSyncAt == null ? '—' : formatDateTime(data.cursor.lastSyncAt)
                  }
                />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.diag.lastPush" />}>
                <StaticControl
                  mono
                  value={
                    data?.cursor.lastPushAt == null ? '—' : formatDateTime(data.cursor.lastPushAt)
                  }
                />
              </ControlCell>
              <ControlCell caption={<T k="device.editor.diag.recovered" />}>
                <StaticControl
                  mono
                  tone={(data?.cursor.recoveredByPull ?? 0) > 0 ? 'warn' : 'neutral'}
                  value={String(data?.cursor.recoveredByPull ?? 0)}
                />
              </ControlCell>
            </ControlGrid>
          </SettingRow>

          {(data?.cursor.recoveredByPull ?? 0) > 0 && (
            <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T
                k="device.editor.diag.recoveredNote"
                vars={{ count: data?.cursor.recoveredByPull ?? 0 }}
              />
            </PanelNote>
          )}

          {data?.lastError != null && (
            <PanelNote tone="danger" className="mt-2">
              {data.lastError}
            </PanelNote>
          )}
        </SettingsGroup>

        {/*
          The whole AcsCfg object. The health check reads this and keeps one flag out of
          it, so every other field the firmware reports has been invisible — which is the
          state that makes a firmware change impossible to diagnose without a site visit.
        */}
        <SettingsGroup
          title={<T k="device.editor.diag.group.acs" />}
          icon={<Settings2 className="size-3.5" aria-hidden />}
          subtitle={<T k="device.editor.diag.group.acs.subtitle" />}
        >
          <RawDocument value={data?.acsConfig ?? null} emptyLabel={t('device.editor.diag.none')} />
        </SettingsGroup>

        <SettingsGroup
          title={<T k="device.editor.diag.group.capabilities" />}
          icon={<ClipboardList className="size-3.5" aria-hidden />}
          subtitle={<T k="device.editor.diag.group.capabilities.subtitle" />}
        >
          {Object.entries(data?.capabilities ?? {}).map(([name, document]) => (
            <SettingRow key={name} label={<span className="font-mono text-xs">{name}</span>}>
              <RawDocument
                value={document}
                emptyLabel={t('device.editor.diag.unsupported')}
              />
            </SettingRow>
          ))}
          {/* `?? {}` for the same reason as the read two lines above: most drivers report no
              capability documents at all, so the key is absent rather than empty. */}
          {data !== null && Object.keys(data.capabilities ?? {}).length === 0 && (
            <Unsupported>
              <T k="device.editor.diag.noCapabilities" />
            </Unsupported>
          )}
        </SettingsGroup>

        {/*
          Last group on the last tab, on purpose. This is the only control in the editor
          that takes the door out of service, so it sits where somebody arrives after
          reading everything else rather than beside a field they came to change.
        */}
        {/* Omitted on a protocol with no restart command. Both drivers have one — a connector
            queues it, a callback terminal collects it — so this is the guard, not the case. */}
        {!undeclared(device, DriverOperation.reboot) && (
          <SettingsGroup
            title={<T k="device.editor.reboot.group" />}
            icon={<Power className="size-3.5" aria-hidden />}
            subtitle={<T k="device.editor.reboot.group.subtitle" />}
            className="border-rose-200"
            action={
              <span className="text-[11px] font-semibold tracking-wide text-rose-700 uppercase">
                <T k="device.editor.reboot.disruptive" />
              </span>
            }
          >
            {!permitted && <ReadOnlyNote actionKey="perm.action.terminalConfig" />}

            <SettingRow
              label={<T k="device.editor.reboot.action" />}
              hint={
                rebootReason === null ? (
                  <T k="device.editor.reboot.action.hint" />
                ) : (
                  <Reason reason={rebootReason} />
                )
              }
            >
              <Button
                variant="ghost"
                onClick={() => setConfirmReboot(true)}
                disabled={busy || !allowed || !canDo(device, DriverOperation.reboot)}
                className="border-rose-300 text-rose-700 hover:bg-rose-50"
              >
                <Power className="size-4" aria-hidden />
                <T k="device.editor.reboot" />
              </Button>
            </SettingRow>
          </SettingsGroup>
        )}
      </SettingsStack>

      {confirmReboot && (
        <Dialog
          title={<T k="device.editor.reboot.confirm.title" vars={{ name: device.name }} />}
          titleText={t('device.editor.reboot.confirm.title', { name: device.name })}
          description={<T k="device.editor.reboot.confirm.description" />}
          onClose={() => setConfirmReboot(false)}
        >
          <div className="space-y-4">
            <PanelNote tone="danger" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="device.editor.reboot.confirm.consequence" />
            </PanelNote>

            {/*
              The reassuring half, stated as plainly as the warning. The question somebody
              actually has before pressing this is whether attendance is lost, and the
              answer is no — so it belongs here rather than in a comment nobody reads.
            */}
            <PanelNote tone="info">
              <T k="device.editor.reboot.confirm.safe" />
            </PanelNote>

            <DialogFooter
              onClose={() => setConfirmReboot(false)}
              onSubmit={() => void reboot()}
              busy={busy}
              submitLabel={<T k="device.editor.reboot.confirm.submit" />}
            />
          </div>
        </Dialog>
      )}
    </>
  );
}

/**
 * A device document, pretty-printed.
 *
 * Scrollable rather than truncated: the point of showing it is that somebody can read the
 * field a control is missing, and an elided document cannot answer that.
 */
function RawDocument({
  value,
  emptyLabel,
}: {
  value: unknown;
  emptyLabel: string;
}): ReactNode {
  if (value === null || value === undefined) {
    return <StaticControl value={emptyLabel} />;
  }
  return (
    <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

function BackLink(): ReactNode {
  const navigate = useNavigate();
  const { t } = useLabels();
  return (
    <button
      type="button"
      onClick={() => void navigate('/tetapan/peranti')}
      aria-label={t('device.editor.back.aria')}
      className="mt-0.5 rounded-lg border border-slate-300 p-1.5 text-slate-600 hover:bg-slate-50"
    >
      <ArrowLeft className="size-4" aria-hidden />
    </button>
  );
}

/**
 * Registry keys, not words. The same four states are badged on the dashboard and the
 * device list, so the wording is shared rather than written a third time.
 */
const STATUS_LABELS: Record<string, LabelKey> = {
  online: 'device.status.online',
  degraded: 'device.status.degraded',
  offline: 'device.status.offline',
  unknown: 'device.status.unknown',
};

const STATUS_TONE: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  online: 'success',
  degraded: 'warning',
  offline: 'danger',
  unknown: 'neutral',
};

/**
 * The authentication modes offered when the firmware publishes no list.
 *
 * Probing V4.38.0 showed `defaultVerifyMode` holds a value but its capability document
 * carries no `opt` attribute for it, so there is nothing to enumerate from. This is the
 * documented set, narrowed to the credentials this terminal family actually has. It is
 * marked as unverified on screen, and a value the unit refuses fails loudly rather than
 * appearing to save — which is the honest way to offer a list that might be wrong.
 */
const DOCUMENTED_VERIFY_MODES = [
  'face',
  'fp',
  'card',
  'pw',
  'faceOrFp',
  'faceOrCard',
  'faceOrPw',
  'cardOrPw',
  'faceOrFpOrCard',
  'faceOrFpOrCardOrPw',
  'faceAndFp',
  'faceAndCard',
  'faceAndPw',
  'cardAndPw',
];

/** Fallbacks used only until the capability read lands, taken from the probed unit. */
const OBSERVED_FINGERPRINT_LEVELS = ['3', '5', '6', '12', '13'];
const OBSERVED_LIVENESS_LEVELS = ['general', 'enhancive', 'professional'];

/**
 * Wording for the authentication modes we have words for.
 *
 * Partial on purpose. A mode absent from this map still renders, using the device's own
 * token — worse to read but truthful. Hiding it would be this screen overriding the
 * hardware about what it supports.
 */
const VERIFY_MODE_LABELS: Record<string, LabelKey | undefined> = {
  face: 'device.editor.verify.face',
  fp: 'device.editor.verify.fp',
  card: 'device.editor.verify.card',
  pw: 'device.editor.verify.pw',
  faceOrFp: 'device.editor.verify.faceOrFp',
  faceOrCard: 'device.editor.verify.faceOrCard',
  faceOrPw: 'device.editor.verify.faceOrPw',
  cardOrPw: 'device.editor.verify.cardOrPw',
  faceOrFpOrCard: 'device.editor.verify.faceOrFpOrCard',
  faceOrFpOrCardOrPw: 'device.editor.verify.faceOrFpOrCardOrPw',
  faceAndFp: 'device.editor.verify.faceAndFp',
  faceAndCard: 'device.editor.verify.faceAndCard',
  faceAndPw: 'device.editor.verify.faceAndPw',
  cardAndPw: 'device.editor.verify.cardAndPw',
};

const VERIFY_MODE_HINTS: Record<string, LabelKey | undefined> = {
  face: 'device.editor.verify.face.hint',
  faceAndPw: 'device.editor.verify.faceAndPw.hint',
  pw: 'device.editor.verify.pw.hint',
  faceOrFpOrCardOrPw: 'device.editor.verify.faceOrFpOrCardOrPw.hint',
};

/** Empty string for an unreported number, so the control shows blank rather than 0. */
function numberToField(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** Masking is read-only, so it renders as three states rather than a switch. */
function maskLabel(value: unknown): LabelKey {
  if (value === true) return 'device.editor.door.masking.on';
  if (value === false) return 'device.editor.door.masking.off';
  return 'device.editor.door.masking.unknown';
}

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

interface DeviceRecord {
  id: number;
  name: string;
  /**
   * Manufacturer and transport, both fixed once the record exists.
   *
   * The server refuses to change either: every raw event and every ID mapping on this row was
   * produced under one protocol's semantics, and `eventKey` is namespaced by it. Repointing
   * the field would reinterpret history rather than change a connection.
   */
  vendor: string;
  protocol: string;
  host: string;
  port: number;
  useHttps: boolean;
  verifyTls: boolean;
  /** Null on a protocol with no stored credential. */
  username: string | null;
  doorNo: number;
  locationId: number | null;
  model: string | null;
  serialNumber: string | null;
  firmware: string | null;
  status: string;
  faceCapacity: number;
  active: boolean;
  enrolled: number;
  /**
   * Which on-site connector reaches this terminal. Null means this server reaches it itself.
   *
   * Carried at the record level rather than read per tab, and that matters here: on a connector
   * terminal the live reads are refused, so a tab that learned this from its own read would learn
   * it from the failure — and render six red error strips to say one structural fact.
   */
  agentId: number | null;
  agent: {
    id: number;
    name: string;
    status: string;
    lastSeenAt: string | null;
    lanHost: string | null;
    lanPort: number | null;
  } | null;
  /**
   * What this unit's driver says it can be asked to do. Null when nothing here can drive it.
   *
   * Derived per device on the server, from the driver this row resolves to — not per protocol,
   * because `ZktecoTaPushDriver` decides face upload from `device.firmware`, so two ZKTeco units
   * on one site legitimately answer differently.
   *
   * This is the whole input to which tabs exist. The alternative — a `protocol === 'ta-push'`
   * switch here — is a second capability list in the layer furthest from the drivers, free to
   * drift from the one it describes. The connector selector's protocol gate was removed for
   * exactly that reason, and this screen already had a dead copy of the capability *shape*
   * sitting unread at the bottom of the file while all seven tabs rendered regardless.
   */
  capabilities: DriverCapabilities | null;
}

interface DeviceHealth {
  deviceId: number;
  status: string;
  warnings: Array<{ key: LabelKey; vars?: Record<string, string | number> }>;
  error?: string;
}

/**
 * How old one tab's values are, and whether the newest refresh of them failed.
 *
 * Both, not one. A terminal that answered an hour ago and refuses now has to show the settings and
 * the fact they have stopped refreshing — dropping either turns a diagnosable state into a mystery.
 */
interface SnapshotAge {
  readAt: string | null;
  error: string | null;
  errorAt: string | null;
}

interface TerminalIdentity {
  /**
   * Vendor-neutral names, mirroring `TerminalIdentity` on the server.
   *
   * Every field nullable because a protocol may not report it. These were Hikvision's own
   * spellings — `deviceName`, `firmwareVersion`, `bindFaceUserNumber`, `FDID` — and a screen
   * bound to those is a screen that shows blanks for every other vendor.
   */
  info: {
    name: string | null;
    model: string | null;
    serialNumber: string | null;
    macAddress: string | null;
    firmware: string | null;
  };
  /**
   * Null where the protocol has no endpoint that enumerates its users.
   *
   * Not zeroes. TA Push cannot be asked who is on the unit, and four zeroes would assert that
   * nobody on it has a face enrolled — which is what the "people who cannot scan" warning below
   * reads to decide whether to fire.
   */
  counts: {
    people: number;
    withFace: number | null;
    withFingerprint: number | null;
    withCard: number | null;
  } | null;
  libraries: Array<{ id: string; name: string | null }>;
  capacity: { people: number | null; faces: number | null; fingerprints: number | null } | null;
  record: { serialNumber: string | null; faceCapacity: number; doorNo: number };
}

interface TerminalClock {
  driftSeconds: number;
  deviceTime: string;
  serverTime: string;
  manualClock: boolean;
  /** `ntp`, `manual` or `unknown` — normalised by the driver, not the firmware's spelling. */
  timeMode: string;
  /** The terminal's own zone string, which on Hikvision inverts the sign. */
  timeZone: string | null;
  /** Minutes east of UTC, parsed by the driver so no caller has to know the inversion. */
  utcOffsetMinutes: number | null;
  servers: Array<{
    id: string;
    ipAddress?: string;
    hostName?: string;
    portNo: number;
    synchronizeInterval: number;
  }>;
  orgTimeZone: string;
}

interface AttendanceModeState {
  mode: string;
  attendanceStatusTime: number;
  reqAttendanceStatus: boolean;
}

interface DoorFailure {
  group: string;
  error: string;
}

interface TerminalDoor {
  /**
   * Hikvision `AcsCfg`, and null on any other protocol.
   *
   * Null means the whole card is omitted rather than rendered with switches that read as off.
   * These fields belong to one vendor — remote verification, and which of a person's details
   * show on screen during a scan — so there is nothing for another driver to report here.
   *
   * `unknown` on each field rather than `boolean | null` because the terminal answers them as
   * real booleans over JSON but the set varies by firmware, and null means "this unit does not
   * have it" — which the controls check before offering a switch.
   */
  acs: {
    remoteCheckDoorEnabled: unknown;
    checkChannelType: unknown;
    remoteCheckTimeout: unknown;
    showPicture: unknown;
    showEmployeeNo: unknown;
    showName: unknown;
    desensitiseEmployeeNo: unknown;
    desensitiseName: unknown;
    voicePrompt: unknown;
  } | null;
  door: {
    doorNo: number;
    name: string | null;
    openSeconds: number | null;
    extendedOpenSeconds: number | null;
    heldOpenAlarmSeconds: number | null;
    sensorRestState: string | null;
    exitButtonRestState: string | null;
    heldOpenAlarmEnabled: boolean | null;
  } | null;
  reader: {
    readerNo: number;
    enabled: boolean | null;
    verifyMode: string | null;
    functions: string[];
    faceThreshold: number | null;
    livenessEnabled: boolean | null;
    livenessLevel: string | null;
    fingerprintLevel: number | null;
  } | null;
  /** Option lists the terminal published, keyed by its own field name. */
  options: Record<string, string[]>;
  doorNo: number;
  /*
    No `capabilities` here, and that is deliberate.

    This response used to carry a copy. Nothing read it — the tabs rendered unconditionally — and
    a second copy on the wire is a second thing a future reader could choose, with nothing saying
    which wins. The capability list arrives once, on the device record, because the tab strip
    needs it before any tab has read anything.
  */
}

/**
 * Where a terminal is currently pointed, as the driver reports it.
 *
 * Credentials are dropped inside the driver, so there is no field here that could carry one.
 */
interface PushHost {
  slot: number;
  /** The complete address, assembled by the driver. Empty when the slot is free. */
  url: string;
  authMethod: string;
  authUser: string | null;
  format: string | null;
  heartbeatSeconds: number | null;
}

interface TerminalDiagnostics {
  acsConfig?: Record<string, unknown> | null;
  /**
   * The unit's **own** capability documents, keyed by ISAPI path, as the driver read them.
   *
   * Not the driver's `DriverCapabilities`. This was typed as that and the route sent that, under
   * the same key, spread over the documents — so the group that exists to explain a missing
   * control rendered `operations` and `writeModel` instead of the option lists the door tab is
   * built from.
   *
   * Optional, because only one driver reports any: the route spreads whatever `diagnostics()`
   * returned, and the ZKTeco and connector drivers return other keys entirely. Declaring it
   * required made `tsc` certify a field that is absent at runtime, and the one unguarded read of
   * it threw `Object.keys(undefined)` during render — which, with no error boundary in this app,
   * unmounted the root and blanked the editor on every ta-push and connector terminal.
   */
  capabilities?: Record<string, unknown>;
  protocol: string;
  cursor: {
    /** Null on a protocol with no pull, which is different from a cursor still at zero. */
    lastSerialNo: string | null;
    lastSyncAt: string | null;
    lastPushAt: string | null;
    recoveredByPull: number | null;
  };
  lastError: string | null;
  lastErrorAt: string | null;
}
