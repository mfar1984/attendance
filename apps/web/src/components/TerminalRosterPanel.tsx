import type { LabelKey } from '@attendance/shared';
import {
  ArrowLeft,
  Download,
  Eye,
  Fingerprint,
  IdCard,
  Link2,
  ScanFace,
  TriangleAlert,
  UserPlus,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import {
  terminalRosterApi,
  type RosterDevice,
  type RosterPeoplePage,
  type RosterPerson,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDateTime } from '../lib/operations-api';
import type { Lookups } from '../lib/operations-api';
import { T, TEnum, useLabels } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import {
  ChipBar,
  FilterRow,
  PanelBody,
  PanelFooter,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from './RecordPanel';
import { StaffFormDialog } from './StaffFormDialog';
import { MapDialog } from './TerminalIdDialog';
import { Badge, Button } from './ui';

/**
 * What a terminal holds in its own user list, as a dated reading.
 *
 * Two views in one panel: the terminals, and then one terminal's people. Not two routes, because
 * the second is only meaningful against a terminal chosen in the first — and the reading is already
 * fetched per device, so a route would be a second place to resolve the same id.
 *
 * ## Nothing here is staff, and the screen has to say so
 *
 * A terminal holds whoever somebody put on it: another tool, by hand at the keypad, years before
 * this system arrived. So the list says what the unit believes, not who works here. The subtitle
 * states that, the accept writes through the same `acceptMapping` the mapping screen uses, and
 * creating somebody opens the staff form with a person filling it in. No path here writes a staff
 * row unattended.
 *
 * ## A terminal that cannot be asked gets a sentence, never an empty table
 *
 * `rosterReadable` on the server decides this and answers with a label key, so the browser holds no
 * protocol switch of its own. The verdict renders in the two places somebody looks: as the label of
 * the disabled read action — the `ui-layout` rule, disabled with the reason rather than enabled and
 * then refused with a 409 — and as this table's `empty` node when such a terminal is opened. An
 * empty table reads as "nobody is in there", which is a different and wrong fact.
 *
 * ## While a read is running
 *
 * The pull is a background job, so the panel polls its own load on a timer whenever the newest
 * attempt is `pending`, and stops when it is not. Nothing streams: a read outlives any one browser
 * connection, and closing the page must not leave a reading half written.
 */

/** Maps hold `LabelKey`, never the words — a map built at import would freeze one language. */
const READING_STATUS_LABELS: Record<string, LabelKey> = {
  pending: 'terminalRoster.status.pending',
  succeeded: 'terminalRoster.status.succeeded',
  failed: 'terminalRoster.status.failed',
};

const READING_STATUS_TONES: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  pending: 'warning',
  succeeded: 'success',
  failed: 'danger',
};

/** Long enough not to hammer a hospital link, short enough that a finished read appears by itself. */
const POLL_MS = 6000;

export function TerminalRosterPanel({ lookups }: { lookups: Lookups | null }): ReactNode {
  const [opened, setOpened] = useState<RosterDevice | null>(null);

  return opened === null ? (
    <DeviceListPanel onOpen={setOpened} />
  ) : (
    <PeoplePanel device={opened} lookups={lookups} onBack={() => setOpened(null)} />
  );
}

// ---------------------------------------------------------------------------
// The terminals
// ---------------------------------------------------------------------------

function DeviceListPanel({ onOpen }: { onOpen: (device: RosterDevice) => void }): ReactNode {
  const [devices, setDevices] = useState<RosterDevice[]>([]);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pulling, setPulling] = useState<RosterDevice | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const mayPull = can('staff.mapping', 'import');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await terminalRosterApi.devices();
      setDevices(result.devices);
      setGeneratedAt(result.generatedAt);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('mapping.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  /*
   * Polled only while something is running, and torn down when it is not.
   *
   * The dependency is the boolean rather than the device list, so a reload that changes nothing
   * else does not restart the timer — and the moment the last `pending` attempt settles, the
   * interval is cleared instead of polling a quiet screen forever.
   */
  const running = devices.some((device) => device.attempt?.status === 'pending');
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  const needle = search.trim().toLowerCase();
  const filtered = devices.filter(
    (device) =>
      needle.length === 0 ||
      device.name.toLowerCase().includes(needle) ||
      device.host.toLowerCase().includes(needle) ||
      (device.location ?? '').toLowerCase().includes(needle),
  );

  return (
    <>
      <PanelSection
        title={<T k="terminalRoster.device.count" vars={{ count: devices.length }} />}
        subtitle={<T k="terminalRoster.device.subtitle" />}
      />

      <FilterRow
        search={search}
        onSearch={setSearch}
        placeholder={t('terminalRoster.device.search')}
        dirty={search.length > 0}
        onReset={() => setSearch('')}
      />

      <PanelBody className="space-y-2 pb-0">
        {(error !== null || notice !== null) && <Feedback error={error} notice={notice} />}
        {/* The one note on this view: what a reading is, and that nothing here is staff yet. */}
        <PanelNote>
          <T k="terminalRoster.subtitle" />
        </PanelNote>
      </PanelBody>

      <RecordTable
        framed
        loading={loading}
        rowCount={filtered.length}
        empty={<T k="terminalRoster.device.empty" />}
        columns={[
          { header: <T k="mapping.column.terminal" /> },
          { header: <T k="staff.column.location" />, width: 'w-40' },
          { header: <T k="terminalRoster.column.readAt" />, width: 'w-36' },
          { header: <T k="terminalRoster.column.people" />, width: 'w-28', align: 'right' },
          { header: <T k="mapping.column.unmapped" />, width: 'w-32', align: 'right' },
          { header: <T k="panel.column.status" />, width: 'w-44' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {filtered.map((device) => (
          <DeviceRow
            key={device.id}
            device={device}
            mayPull={mayPull}
            onOpen={() => onOpen(device)}
            onPull={() => setPulling(device)}
          />
        ))}
      </RecordTable>

      <PanelFooter
        shown={filtered.length}
        total={devices.length}
        page={1}
        pageSize={Math.max(1, devices.length)}
        pageSizes={[Math.max(1, devices.length)]}
        generatedAt={generatedAt}
        loading={loading}
        onPage={() => undefined}
        onPageSize={() => undefined}
        onRefresh={() => void load()}
      />

      {pulling !== null && (
        <PullDialog
          device={pulling}
          onClose={() => setPulling(null)}
          onStarted={async (message) => {
            setPulling(null);
            setNotice(message);
            setError(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function DeviceRow({
  device,
  mayPull,
  onOpen,
  onPull,
}: {
  device: RosterDevice;
  mayPull: boolean;
  onOpen: () => void;
  onPull: () => void;
}): ReactNode {
  const { t } = useLabels();

  const attempt = device.attempt;
  const reading = device.reading;
  const failed = attempt !== null && attempt.status === 'failed';
  const running = attempt !== null && attempt.status === 'pending';
  /** Null means readable — the route only sends a verdict when the list cannot be read. */
  const verdict = device.readable;

  /*
   * The read action's label is the reason it is disabled, wherever there is one.
   *
   * `RowAction.label` is the tooltip and the accessible name at once, so the sentence explaining
   * why a terminal cannot be asked arrives exactly where somebody reaches for the control. The
   * alternative — enabled, then a 409 — makes the operator discover a structural fact as a failure.
   */
  const pullLabel =
    verdict !== null
      ? t(verdict.key, verdict.vars)
      : running
        ? t('terminalRoster.status.pending')
        : t('terminalRoster.row.pull');

  return (
    <tr
      className={cn(
        'border-b border-slate-100 hover:bg-slate-50/70',
        // Tone before the status column is read: the eye finds colour first.
        failed && 'bg-rose-50/40',
        !failed && (reading?.unmatched ?? 0) > 0 && 'bg-amber-50/40',
      )}
    >
      <td className="px-5 py-2.5">
        <span className="block font-medium text-slate-800">{device.name}</span>
        <span className="block font-mono text-[11px] text-slate-500">
          {device.host}
          {device.viaConnector && (
            <>
              {' · '}
              <T k="mapping.import.viaConnector" />
            </>
          )}
        </span>
      </td>
      <td className="px-2 py-2.5 text-xs text-slate-600">{device.location ?? '—'}</td>
      {/* A timestamp, so `formatDateTime` — not a calendar field. */}
      <td className="px-2 py-2.5 text-xs whitespace-nowrap text-slate-600">
        {reading === null || reading.readAt === null ? (
          <span className="text-slate-400">
            <T k="terminalRoster.never" />
          </span>
        ) : (
          formatDateTime(reading.readAt)
        )}
      </td>
      {/*
        What the reading still holds, not what the terminal reported.

        The unmapped figure beside this one is computed from held rows, so rendering `peopleRead`
        here put two bases on one row: one accept and the two columns disagreed by one, with the
        row itself offering no way to tell which number had moved.
      */}
      <td className="px-2 py-2.5 text-right font-mono text-xs text-slate-700">
        {reading === null ? '—' : reading.held}
      </td>
      <td
        className={cn(
          'px-2 py-2.5 text-right font-mono text-xs',
          (reading?.unmatched ?? 0) > 0 ? 'font-semibold text-amber-800' : 'text-slate-700',
        )}
      >
        {reading === null ? '—' : reading.unmatched}
      </td>
      <td className="px-2 py-2.5">
        {/* Uppercased by the badge's class: a translated word cannot be upper-cased safely. */}
        {attempt === null ? (
          <Badge tone="neutral" className="uppercase">
            <T k="terminalRoster.never" />
          </Badge>
        ) : (
          <Badge tone={READING_STATUS_TONES[attempt.status] ?? 'neutral'} className="uppercase">
            <TEnum k={READING_STATUS_LABELS[attempt.status]} fallback={attempt.status} />
          </Badge>
        )}
        {/*
          The driver's own words, on the row rather than in a note above the table. A single flaky
          unit must not read as the screen being broken — and the people count beside this is still
          the previous reading, which a failed re-read deliberately leaves in place.
        */}
        {failed && attempt.error !== null && (
          <span className="mt-1 block text-[11px] text-rose-700">
            <T k="terminalRoster.failed.reason" vars={{ error: attempt.error }} />
          </span>
        )}
      </td>
      <td className="px-2 py-2.5 pr-4">
        <RowActions>
          {/* Always open-able: an unreadable terminal is where the verdict sentence is read. */}
          <RowAction
            icon={<Eye className="size-4" aria-hidden />}
            label={t('terminalRoster.row.open')}
            tone="view"
            onClick={onOpen}
          />
          {mayPull && (
            <RowAction
              icon={<Download className="size-4" aria-hidden />}
              label={pullLabel}
              tone="edit"
              disabled={verdict !== null || running}
              onClick={onPull}
            />
          )}
        </RowActions>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// One terminal's people
// ---------------------------------------------------------------------------

function PeoplePanel({
  device,
  lookups,
  onBack,
}: {
  device: RosterDevice;
  lookups: Lookups | null;
  onBack: () => void;
}): ReactNode {
  const [data, setData] = useState<RosterPeoplePage | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(30);
  const [filter, setFilter] = useState<'matched' | 'unmatched' | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<RosterPerson | null>(null);
  const [creating, setCreating] = useState<RosterPerson | null>(null);
  const { t } = useLabels();
  const { can } = useAuth();
  const mayAccept = can('staff.mapping', 'create');
  const mayCreateStaff = can('staff.directory', 'create');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(
        await terminalRosterApi.reading(device.id, {
          page,
          pageSize,
          ...(debounced.trim().length > 0 ? { q: debounced.trim() } : {}),
          ...(filter === undefined ? {} : { filter }),
        }),
      );
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('mapping.error.load'));
    } finally {
      setLoading(false);
    }
  }, [device.id, page, pageSize, debounced, filter, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const running = data?.attempt?.status === 'pending';
  useEffect(() => {
    if (running !== true) return;
    const timer = setInterval(() => void load(), POLL_MS);
    return () => clearInterval(timer);
  }, [running, load]);

  const reading = data?.reading ?? null;
  const rows = data?.rows ?? [];

  /*
   * Three different empty states, because they are three different facts.
   *
   * A terminal that cannot be asked has no list; one nothing has read yet has not been asked; one
   * that answered with nobody in it has an empty list. Only the middle one is fixed by pressing
   * read, and the first is not a fault to chase.
   */
  const empty =
    device.readable !== null ? (
      <T k={device.readable.key} vars={device.readable.vars} />
    ) : reading === null ? (
      <T k="terminalRoster.empty" />
    ) : (
      <T k="terminalRoster.people.empty" />
    );

  return (
    <>
      <PanelSection
        /*
          The heading counts the rows the reading holds, which is what everything under it counts.

          `PanelFooter.total` is the filtered count of held rows and both chips sum to the held
          total, so a heading over `peopleRead` — frozen at what the terminal said — read 201 above
          a footer reading 200 after a single accept, with nothing on the view accounting for the
          row that had gone.
        */
        title={
          reading === null ? (
            device.name
          ) : (
            <T
              k="terminalRoster.people.count"
              vars={{ count: reading.held, device: device.name }}
            />
          )
        }
        subtitle={
          reading === null ? undefined : (
            <T
              k="terminalRoster.people.subtitle"
              vars={{ when: formatDateTime(reading.readAt) }}
            />
          )
        }
        action={
          <Button variant="ghost" onClick={onBack}>
            <ArrowLeft className="size-4" aria-hidden />
            <T k="terminalRoster.back" />
          </Button>
        }
      />

      <ChipBar
        active={filter}
        onChange={(id) => {
          setFilter(id as 'matched' | 'unmatched' | undefined);
          setPage(1);
        }}
        chips={[
          {
            id: 'unmatched',
            label: <T k="terminalRoster.chip.unmatched" />,
            count: data?.counts.unmatched ?? 0,
            dot: 'bg-amber-500',
          },
          {
            id: 'matched',
            label: <T k="terminalRoster.chip.matched" />,
            count: data?.counts.matched ?? 0,
            dot: 'bg-emerald-500',
          },
        ]}
      />

      <FilterRow
        search={search}
        onSearch={setSearch}
        placeholder={t('mapping.unmapped.search')}
        dirty={search.length > 0 || filter !== undefined}
        onReset={() => {
          setSearch('');
          setFilter(undefined);
          setPage(1);
        }}
      />

      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}

      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={empty}
        columns={[
          { header: <T k="mapping.column.terminalId" />, width: 'w-32' },
          { header: <T k="mapping.column.terminalName" /> },
          { header: <T k="mapping.column.biometrics" />, width: 'w-28' },
          { header: <T k="mapping.column.matchedTo" />, width: 'w-56' },
          { header: <T k="panel.column.actions" />, width: 'w-28', align: 'right' },
        ]}
      >
        {rows.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            mayAccept={mayAccept}
            mayCreateStaff={mayCreateStaff}
            onAccept={() => setAccepting(person)}
            onCreateStaff={() => setCreating(person)}
          />
        ))}
      </RecordTable>

      <PanelFooter
        shown={rows.length}
        total={data?.total ?? 0}
        page={page}
        pageSize={pageSize}
        generatedAt={data?.generatedAt}
        loading={loading}
        onPage={setPage}
        onPageSize={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        onRefresh={() => void load()}
      />

      {accepting !== null && (
        <MapDialog
          target={{
            deviceId: device.id,
            deviceName: device.name,
            deviceEmployeeNo: accepting.deviceEmployeeNo,
            terminalName: accepting.deviceName,
            current: null,
          }}
          /*
           * Through the roster route rather than `/api/identity/map`. Same mapping, written by the
           * same `acceptMapping` on the server, and then the accepted identifier leaves the reading
           * — a row that has been decided does not belong in a list of rows still to decide.
           */
          accept={terminalRosterApi.accept}
          onClose={() => setAccepting(null)}
          onDone={async (message) => {
            setAccepting(null);
            setNotice(message);
            await load();
          }}
        />
      )}

      {creating !== null && (
        <StaffFormDialog
          staffId={null}
          lookups={lookups}
          /*
           * A starting point, not a decision. The identifier and this terminal are what the reading
           * knows; everything else is for whoever is filling the form in, and the save is the same
           * `POST /api/staff` the directory's own Add uses — which pushes the person to the ticked
           * terminals and writes the enrolment itself.
           *
           * `terminal` carries the identifier on its own, beside the staff number it also seeds.
           * The two are different values here by definition — this tab exists because a unit holds
           * numbers that are not staff numbers — so correcting `No. Staf` on that form has to leave
           * the enrolment under the number the terminal holds. Sending it only through
           * `employeeNo` made the corrected value the identifier, which enrolled a second device
           * user and left this row unmatched while the save reported success.
           */
          prefill={{
            employeeNo: creating.deviceEmployeeNo,
            ...(creating.deviceName !== null ? { fullName: creating.deviceName } : {}),
            deviceIds: [device.id],
            terminal: {
              deviceId: device.id,
              deviceEmployeeNo: creating.deviceEmployeeNo,
              deviceName: device.name,
            },
          }}
          onClose={() => setCreating(null)}
          onSaved={async (message) => {
            setCreating(null);
            setNotice(message);
            await load();
          }}
        />
      )}
    </>
  );
}

function PersonRow({
  person,
  mayAccept,
  mayCreateStaff,
  onAccept,
  onCreateStaff,
}: {
  person: RosterPerson;
  mayAccept: boolean;
  mayCreateStaff: boolean;
  onAccept: () => void;
  onCreateStaff: () => void;
}): ReactNode {
  const { t } = useLabels();
  const matched = person.matched;

  return (
    <tr
      className={cn(
        'border-b border-slate-100 hover:bg-slate-50/70',
        matched === null && 'bg-amber-50/40',
      )}
    >
      <td className="px-5 py-2.5 font-mono text-xs font-semibold text-slate-800">
        {person.deviceEmployeeNo}
      </td>
      {/* Shown as a search hint only. It is editable at the keypad and names are not unique. */}
      <td className="px-2 py-2.5 text-slate-600">
        {person.deviceName === null || person.deviceName.length === 0 ? (
          <span className="text-slate-400">
            <T k="mapping.row.noName" />
          </span>
        ) : (
          person.deviceName
        )}
      </td>
      <td className="px-2 py-2.5">
        <Credentials
          face={person.numOfFace}
          fingerprint={person.numOfFp}
          card={person.numOfCard}
        />
      </td>
      <td className="px-2 py-2.5 text-xs">
        {matched === null ? (
          <span className="text-slate-400">
            <T k="mapping.column.unmapped" />
          </span>
        ) : (
          <>
            <span className="block text-slate-700">{matched.fullName}</span>
            <span className="block font-mono text-[11px] text-slate-400">
              {matched.employeeNo}
              {!matched.confirmed && (
                <>
                  {' · '}
                  <T k="mapping.import.unconfirmed" />
                </>
              )}
            </span>
          </>
        )}
      </td>
      <td className="px-2 py-2.5 pr-4">
        <RowActions>
          {mayAccept && (
            /*
             * Disabled with the reason rather than hidden, and never enabled-then-refused: an
             * identifier that already belongs to somebody is exactly the row where accepting it
             * again for a different person would be the costly mistake.
             */
            <RowAction
              icon={<Link2 className="size-4" aria-hidden />}
              label={
                matched === null
                  ? t('terminalRoster.row.accept')
                  : t('terminalRoster.row.alreadyMapped', { name: matched.fullName })
              }
              tone="success"
              disabled={matched !== null}
              onClick={onAccept}
            />
          )}
          {mayCreateStaff && matched === null && (
            <RowAction
              icon={<UserPlus className="size-4" aria-hidden />}
              label={t('terminalRoster.row.createStaff')}
              tone="edit"
              onClick={onCreateStaff}
            />
          )}
        </RowActions>
      </td>
    </tr>
  );
}

/**
 * Which credentials the terminal holds for this identifier.
 *
 * Icons rather than three numbers, for the reason `BoolMark` exists: a column of counts is read
 * cell by cell, while a filled mark against a hollow one is found by looking. Each carries the
 * `staff.biometric.*` sentence as its accessible name, because an icon with no name announces
 * nothing — and the name says which credential is missing, not merely "no".
 */
function Credentials({
  face,
  fingerprint,
  card,
}: {
  face: number;
  fingerprint: number;
  card: number;
}): ReactNode {
  const { t } = useLabels();

  return (
    <span className="inline-flex items-center gap-1.5">
      <ScanFace
        className={cn('size-3.5', face > 0 ? 'text-emerald-600' : 'text-slate-300')}
        aria-label={t(face > 0 ? 'staff.biometric.face.present' : 'staff.biometric.face.absent')}
      />
      <Fingerprint
        className={cn('size-3.5', fingerprint > 0 ? 'text-emerald-600' : 'text-slate-300')}
        aria-label={t(
          fingerprint > 0
            ? 'staff.biometric.fingerprint.present'
            : 'staff.biometric.fingerprint.absent',
        )}
      />
      <IdCard
        className={cn('size-3.5', card > 0 ? 'text-emerald-600' : 'text-slate-300')}
        aria-label={t(card > 0 ? 'staff.biometric.card.present' : 'staff.biometric.card.absent')}
      />
    </span>
  );
}

// ---------------------------------------------------------------------------
// Starting a read
// ---------------------------------------------------------------------------

/** Reading one terminal, after saying what the read replaces and what it does not. */
function PullDialog({
  device,
  onClose,
  onStarted,
}: {
  device: RosterDevice;
  onClose: () => void;
  onStarted: (message: string) => Promise<void>;
}): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  async function submit(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await terminalRosterApi.pull(device.id);
      await onStarted(t('terminalRoster.pull.started', { device: device.name }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('terminalRoster.pull.error'));
      setBusy(false);
    }
  }

  return (
    <Dialog
      title={<T k="terminalRoster.pull.title" vars={{ device: device.name }} />}
      titleText={t('terminalRoster.pull.title', { device: device.name })}
      description={<T k="mapping.import.dialog.description" />}
      width="md"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />

        <p className="text-sm text-slate-600">
          <T k="terminalRoster.pull.note" />
        </p>

        {/* The last block before the footer, so it carries the `pb-2`. One note: what is lost. */}
        <div className="pb-2">
          <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
            <T
              k="terminalRoster.pull.supersedes"
              vars={{
                emphasis: (
                  <strong className="font-medium">
                    <T k="terminalRoster.pull.supersedes.emphasis" />
                  </strong>
                ),
              }}
            />
          </PanelNote>
        </div>

        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          submitLabel={
            <T k={busy ? 'mapping.import.dialog.pending' : 'mapping.import.dialog.submit'} />
          }
        />
      </div>
    </Dialog>
  );
}
