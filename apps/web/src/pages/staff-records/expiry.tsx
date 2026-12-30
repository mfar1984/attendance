/**
 * Staf › Rekod Staf › Tarikh Tamat: every dated record of active staff in one list, soonest first,
 * and the passport/permit and probation sections of a person's "Rekod" tab.
 *
 * Certificates are listed only for a role that may see them on the training screen; the server
 * decides that, not this page.
 */
import { Eye, KeyRound, Pencil, Plus, Settings, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { ChipBar, FacetSelect, FilterRow, PanelBody, PanelCard, PanelNote, PanelSection, RecordTable, RowAction, RowActions } from '../../components/RecordPanel';
import { RemoveDialog } from '../../components/RemoveDialog';
import { Badge, Button, Field, SelectField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { formatDateOnly } from '../../lib/operations-api';
import {
  EXPIRY_KINDS,
  PERMIT_KINDS,
  PROBATION_STATUSES,
  documentApi,
  expiryApi,
  type ExpiryRow,
  type ExpiryRowKind,
  type ExpiryState,
  type PermitInput,
  type PermitKind,
  type PermitRow,
  type Probation,
  type ProbationStatus,
  type StaffDocumentRow,
  type WarnDays,
} from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';
import { CertificateStateBadge } from '../TrainingPages';
import { useMessage } from './shared';

const KIND_LABEL = {
  passport: 'staffRec.kind.passport',
  workPermit: 'staffRec.kind.workPermit',
  visa: 'staffRec.kind.visa',
  otherPermit: 'staffRec.kind.otherPermit',
  probation: 'staffRec.kind.probation',
  insurance: 'staffRec.kind.insurance',
  certificate: 'staffRec.kind.certificate',
} as const satisfies Record<ExpiryRowKind, string>;

const PERMIT_LABEL = {
  passport: 'staffRec.kind.passport',
  workPermit: 'staffRec.kind.workPermit',
  visa: 'staffRec.kind.visa',
  other: 'staffRec.kind.otherPermit',
} as const satisfies Record<PermitKind, string>;

export function ExpiryBadge({ state, daysLeft }: { state: ExpiryState; daysLeft: number | null }): ReactNode {
  return <CertificateStateBadge state={state} daysLeft={daysLeft} />;
}

export function ExpiryKindLabel({ kind }: { kind: ExpiryRowKind }): ReactNode {
  return <T k={KIND_LABEL[kind]} />;
}

// ===========================================================================
// The combined list
// ===========================================================================

export function StaffExpiryPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const location = useLocation();
  const [state, setState] = useState<'expired' | 'expiring' | 'valid' | undefined>(() => {
    const wanted = new URLSearchParams(location.search).get('keadaan');
    return wanted === 'expired' || wanted === 'expiring' || wanted === 'valid' ? wanted : undefined;
  });
  const [kind, setKind] = useState<ExpiryRowKind | ''>('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<ExpiryRow[]>([]);
  const [counts, setCounts] = useState({ expired: 0, expiring: 0, valid: 0 });
  const [kinds, setKinds] = useState<Partial<Record<ExpiryRowKind, number>>>({});
  const [certificates, setCertificates] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await expiryApi.list({ state: state ?? 'all', kind: kind === '' ? undefined : kind });
      setRows(result.items);
      setCounts(result.counts);
      setKinds(result.kinds);
      setCertificates(result.certificates);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [state, kind, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (needle === '') return rows;
    return rows.filter((row) => row.staff.fullName.toLowerCase().includes(needle) || row.staff.employeeNo.toLowerCase().includes(needle));
  }, [rows, search]);

  const kindOptions: ExpiryRowKind[] = certificates ? [...EXPIRY_KINDS, 'certificate'] : [...EXPIRY_KINDS];

  return (
    <PanelCard title={<T k="staffRec.records.title" />} subtitle={<T k="staffRec.expiry.subtitle" />}>
      <PanelSection
        title={<T k="staffRec.expiry.count" vars={{ count: shown.length }} />}
        action={
          can('staff.records', 'edit') ? (
            <Button variant="ghost" onClick={() => setSettings(true)}>
              <Settings className="size-4" aria-hidden />
              <T k="staffRec.expiry.settings" />
            </Button>
          ) : undefined
        }
      />
      <ChipBar
        chips={[
          { id: 'expired', label: <T k="training.state.expired" />, count: counts.expired, dot: 'bg-rose-500' },
          { id: 'expiring', label: <T k="training.state.expiring" />, count: counts.expiring, dot: 'bg-amber-500' },
          { id: 'valid', label: <T k="training.state.valid" />, count: counts.valid, dot: 'bg-emerald-500' },
        ]}
        active={state}
        onChange={(id) => setState(id as 'expired' | 'expiring' | 'valid' | undefined)}
      />
      <FilterRow
        search={search}
        onSearch={setSearch}
        placeholder={t('staffRec.expiry.search')}
        dirty={search.length > 0 || kind !== '' || state !== undefined}
        onReset={() => {
          setSearch('');
          setKind('');
          setState(undefined);
        }}
      >
        <FacetSelect
          label={t('staffRec.expiry.kind')}
          value={kind}
          onChange={(value) => setKind(value as ExpiryRowKind | '')}
          options={kindOptions.map((value) => ({
            value,
            label: `${t(KIND_LABEL[value])}${kinds[value] ? ` (${String(kinds[value])})` : ''}`,
          }))}
        />
      </FilterRow>
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={loading}
        rowCount={shown.length}
        empty={<T k="staffRec.expiry.empty" />}
        columns={[
          { header: <T k="staffRec.column.staff" />, width: 'w-64' },
          { header: <T k="staffRec.expiry.column.item" /> },
          { header: <T k="staffRec.expiry.column.date" />, width: 'w-32' },
          { header: <T k="panel.column.status" />, width: 'w-36' },
        ]}
      >
        {shown.map((row) => (
          <tr key={`${row.kind}-${String(row.sourceId)}`} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5">
              <Link to={`/staf/${String(row.staffId)}`} className="block font-medium text-slate-800 hover:text-brand-600 hover:underline">
                {row.staff.fullName}
              </Link>
              <span className="text-xs text-slate-500">
                {row.staff.employeeNo}
                {row.staff.department ? ` · ${row.staff.department.name}` : ''}
              </span>
            </td>
            <td className="px-2 py-2.5">
              <span className="block text-slate-800">
                <ExpiryKindLabel kind={row.kind} />
              </span>
              {row.kind === 'probation' ? (
                <span className="text-xs text-slate-500">
                  <T k={`staffRec.probation.status.${row.label as ProbationStatus}`} />
                </span>
              ) : (
                row.label !== '' && <span className="text-xs text-slate-500">{row.label}</span>
              )}
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums text-slate-700">{formatDateOnly(row.expiresOn)}</td>
            <td className="px-2 py-2.5">
              <ExpiryBadge state={row.state} daysLeft={row.daysLeft} />
            </td>
          </tr>
        ))}
      </RecordTable>
      {settings && (
        <WarnDaysDialog
          onClose={() => setSettings(false)}
          onSaved={async () => {
            setSettings(false);
            setNotice(t('staffRec.notice.saved'));
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function WarnDaysDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [days, setDays] = useState<Record<string, string> | null>(null);
  const [certificateDays, setCertificateDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    expiryApi
      .settings()
      .then((result) => {
        setDays(Object.fromEntries(Object.entries(result.warnDays).map(([key, value]) => [key, String(value)])));
        setCertificateDays(result.certificateWarnDays);
      })
      .catch((cause: unknown) => setError(message(cause)));
  }, [message]);

  const submit = async (): Promise<void> => {
    if (days === null) return;
    setBusy(true);
    setError(null);
    try {
      await expiryApi.saveSettings(Object.fromEntries(EXPIRY_KINDS.map((kind) => [kind, Number(days[kind])])) as WarnDays);
      await onSaved();
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="staffRec.expiry.settings" />} titleText={t('staffRec.expiry.settings')} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <p className="text-sm text-slate-600">
          <T k="staffRec.expiry.settings.hint" />
        </p>
        {days !== null && (
          <div className="grid gap-4 sm:grid-cols-2">
            {EXPIRY_KINDS.map((kind) => (
              <Field
                key={kind}
                label={<T k={KIND_LABEL[kind]} />}
                type="number"
                min={1}
                max={730}
                value={days[kind] ?? ''}
                onChange={(event) => setDays({ ...days, [kind]: event.target.value })}
              />
            ))}
          </div>
        )}
        {certificateDays !== null && (
          <PanelNote tone="info">
            <T k="staffRec.expiry.settings.certificates" vars={{ count: certificateDays }} />
          </PanelNote>
        )}
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={days === null || EXPIRY_KINDS.some((kind) => !(Number(days[kind]) >= 1 && Number(days[kind]) <= 730))}
        />
      </div>
    </Dialog>
  );
}

// ===========================================================================
// One person: passports, permits, visas
// ===========================================================================

export function PermitsPanel({ staffId }: { staffId: number }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<PermitRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<PermitRow | 'new' | null>(null);
  const [revealed, setRevealed] = useState<Record<number, string | null>>({});

  const load = useCallback(async () => {
    try {
      setRows((await expiryApi.permits(staffId)).items);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [staffId, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const reveal = async (row: PermitRow): Promise<void> => {
    try {
      const result = await expiryApi.permitNumber(row.id);
      setRevealed((current) => ({ ...current, [row.id]: result.number }));
    } catch (cause) {
      setError(message(cause));
    }
  };

  return (
    <>
      <PanelSection
        title={<T k="staffRec.permits.title" />}
        action={
          can('staff.records', 'create') ? (
            <Button variant="ghost" onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="staffRec.permits.add" />
            </Button>
          ) : undefined
        }
      />
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={rows === null && error === null}
        rowCount={rows?.length ?? 0}
        empty={<T k="staffRec.permits.empty" />}
        columns={[
          { header: <T k="staffRec.permits.column.kind" />, width: 'w-40' },
          { header: <T k="staffRec.permits.column.number" /> },
          { header: <T k="staffRec.permits.column.issued" />, width: 'w-32' },
          { header: <T k="staffRec.expiry.column.date" />, width: 'w-32' },
          { header: <T k="panel.column.status" />, width: 'w-36' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {(rows ?? []).map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5 text-slate-800">
              <T k={PERMIT_LABEL[row.kind]} />
              {row.issuer && <span className="block text-xs text-slate-500">{row.issuer}</span>}
            </td>
            <td className="px-2 py-2.5 font-mono text-xs text-slate-700">
              {row.id in revealed ? (revealed[row.id] ?? '—') : (row.numberMasked ?? '—')}
              {row.document && <span className="block font-sans text-slate-500">{row.document.title}</span>}
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums text-slate-600">{formatDateOnly(row.issuedOn)}</td>
            <td className="px-2 py-2.5 text-xs tabular-nums text-slate-700">{formatDateOnly(row.expiresOn)}</td>
            <td className="px-2 py-2.5">
              <ExpiryBadge state={row.state} daysLeft={row.daysLeft} />
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {row.numberMasked !== null && !(row.id in revealed) && (
                  <RowAction icon={<KeyRound className="size-3.5" aria-hidden />} label={t('staffRec.permits.reveal')} tone="view" onClick={() => void reveal(row)} />
                )}
                {can('staff.records', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <PermitDialog
          staffId={staffId}
          permit={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (text) => {
            setEditing(null);
            setNotice(text);
            setRevealed({});
            await load();
          }}
        />
      )}
    </>
  );
}

function PermitDialog({
  staffId,
  permit,
  onClose,
  onSaved,
}: {
  staffId: number;
  permit: PermitRow | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [kind, setKind] = useState<PermitKind>(permit?.kind ?? 'passport');
  const [number, setNumber] = useState('');
  const [issuer, setIssuer] = useState(permit?.issuer ?? '');
  const [issuedOn, setIssuedOn] = useState(permit?.issuedOn?.slice(0, 10) ?? '');
  const [expiresOn, setExpiresOn] = useState(permit?.expiresOn?.slice(0, 10) ?? '');
  const [documentId, setDocumentId] = useState(permit?.documentId ? String(permit.documentId) : '');
  const [note, setNote] = useState(permit?.note ?? '');
  const [documents, setDocuments] = useState<StaffDocumentRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const mayReadDocuments = can('staff.documents', 'view');
  useEffect(() => {
    if (!mayReadDocuments) return;
    documentApi
      .list({ staffId })
      .then((result) => setDocuments(result.items))
      .catch(() => setDocuments([]));
  }, [staffId, mayReadDocuments]);

  const title = t(permit === null ? 'staffRec.permits.add' : 'staffRec.permits.edit');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input: PermitInput = {
        kind,
        issuer: issuer.trim() || null,
        issuedOn: issuedOn || null,
        expiresOn: expiresOn || null,
        documentId: documentId === '' ? null : Number(documentId),
        note: note.trim() || null,
      };
      // A blank number on an edit keeps the stored one; only a typed one replaces it.
      if (permit === null || number.trim() !== '') input.number = number.trim() || null;
      if (permit === null) await expiryApi.addPermit(staffId, input);
      else await expiryApi.savePermit(permit.id, input);
      await onSaved(t('staffRec.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label={<T k="staffRec.permits.column.kind" />} value={kind} onChange={(event) => setKind(event.target.value as PermitKind)}>
            {PERMIT_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(PERMIT_LABEL[value])}
              </option>
            ))}
          </SelectField>
          <Field
            label={<T k="staffRec.permits.column.number" />}
            value={number}
            maxLength={60}
            autoComplete="off"
            placeholder={permit?.numberMasked ?? ''}
            hint={permit !== null ? <T k="staffRec.permits.numberKeep" /> : <T k="staffRec.permits.numberHint" />}
            onChange={(event) => setNumber(event.target.value)}
          />
          <Field label={<T k="staffRec.permits.issuer" />} value={issuer} maxLength={120} onChange={(event) => setIssuer(event.target.value)} />
          {documents.length > 0 && (
            <SelectField label={<T k="staffRec.permits.document" />} value={documentId} onChange={(event) => setDocumentId(event.target.value)}>
              <option value="">—</option>
              {documents.map((document) => (
                <option key={document.id} value={document.id}>
                  {document.title}
                </option>
              ))}
            </SelectField>
          )}
          <Field label={<T k="staffRec.permits.column.issued" />} type="date" value={issuedOn} onChange={(event) => setIssuedOn(event.target.value)} />
          <Field label={<T k="staffRec.expiry.column.date" />} type="date" value={expiresOn} onChange={(event) => setExpiresOn(event.target.value)} />
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          secondary={
            permit !== null && can('staff.records', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && permit !== null && (
        <RemoveDialog
          title={<T k="staffRec.permits.remove" />}
          titleText={t('staffRec.permits.remove')}
          description={`${t(PERMIT_LABEL[permit.kind])} · ${formatDateOnly(permit.expiresOn)}`}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await expiryApi.removePermit(permit.id);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

// ===========================================================================
// One person: probation
// ===========================================================================

export function ProbationPanel({ staffId }: { staffId: number }): ReactNode {
  const { can } = useAuth();
  const message = useMessage();
  const [probation, setProbation] = useState<Probation | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      setProbation((await expiryApi.probation(staffId)).probation);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [staffId, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const mayWrite = probation === null ? can('staff.records', 'create') : can('staff.records', 'edit');

  return (
    <>
      <PanelSection
        title={<T k="staffRec.probation.title" />}
        action={
          mayWrite && probation !== undefined ? (
            <Button variant="ghost" onClick={() => setEditing(true)}>
              {probation === null ? <Plus className="size-4" aria-hidden /> : <Pencil className="size-4" aria-hidden />}
              <T k={probation === null ? 'staffRec.probation.add' : 'staffRec.probation.edit'} />
            </Button>
          ) : undefined
        }
      />
      <PanelBody>
        <Feedback error={error} notice={notice} />
        {probation === null && (
          <p className="text-sm text-slate-500">
            <T k="staffRec.probation.none" />
          </p>
        )}
        {probation && (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500">
                <T k="panel.column.status" />
              </dt>
              <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                <Badge tone={probation.status === 'confirmed' ? 'success' : probation.status === 'ended' ? 'neutral' : 'info'}>
                  <T k={`staffRec.probation.status.${probation.status}`} />
                </Badge>
                {probation.state !== 'noExpiry' && probation.state !== 'valid' && <ExpiryBadge state={probation.state} daysLeft={probation.daysLeft} />}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">
                <T k="staffRec.probation.startsOn" />
              </dt>
              <dd className="mt-0.5 tabular-nums text-slate-800">{formatDateOnly(probation.startsOn)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">
                <T k="staffRec.probation.endsOn" />
              </dt>
              <dd className="mt-0.5 tabular-nums text-slate-800">
                {formatDateOnly(probation.endsOn)}
                {probation.originalEndsOn && (
                  <span className="block text-xs text-slate-500">
                    <T k="staffRec.probation.originally" vars={{ date: formatDateOnly(probation.originalEndsOn) }} />
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">
                <T k="staffRec.probation.confirmedOn" />
              </dt>
              <dd className="mt-0.5 tabular-nums text-slate-800">{formatDateOnly(probation.confirmedOn)}</dd>
            </div>
            {probation.note && <div className="text-xs text-slate-600 sm:col-span-4">{probation.note}</div>}
          </dl>
        )}
      </PanelBody>
      {editing && probation !== undefined && (
        <ProbationDialog
          staffId={staffId}
          probation={probation}
          onClose={() => setEditing(false)}
          onSaved={async (text) => {
            setEditing(false);
            setNotice(text);
            await load();
          }}
        />
      )}
    </>
  );
}

function ProbationDialog({
  staffId,
  probation,
  onClose,
  onSaved,
}: {
  staffId: number;
  probation: Probation | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [startsOn, setStartsOn] = useState(probation?.startsOn?.slice(0, 10) ?? '');
  const [endsOn, setEndsOn] = useState(probation?.endsOn.slice(0, 10) ?? '');
  const [status, setStatus] = useState<ProbationStatus>(probation?.status ?? 'onProbation');
  const [confirmedOn, setConfirmedOn] = useState(probation?.confirmedOn?.slice(0, 10) ?? '');
  const [note, setNote] = useState(probation?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const title = t(probation === null ? 'staffRec.probation.add' : 'staffRec.probation.edit');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await expiryApi.saveProbation(staffId, {
        startsOn: startsOn || null,
        endsOn,
        status,
        confirmedOn: status === 'confirmed' ? confirmedOn || null : null,
        note: note.trim() || null,
      });
      await onSaved(t('staffRec.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  return (
    <Dialog title={title} titleText={title} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <PanelNote tone="info">
          <T k="staffRec.probation.hint" />
        </PanelNote>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="staffRec.probation.startsOn" />} type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
          <Field label={<T k="staffRec.probation.endsOn" />} type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} />
          <SelectField label={<T k="panel.column.status" />} value={status} onChange={(event) => setStatus(event.target.value as ProbationStatus)}>
            {PROBATION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.probation.status.${value}`)}
              </option>
            ))}
          </SelectField>
          {status === 'confirmed' && (
            <Field label={<T k="staffRec.probation.confirmedOn" />} type="date" value={confirmedOn} onChange={(event) => setConfirmedOn(event.target.value)} />
          )}
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={endsOn === '' || (status === 'confirmed' && confirmedOn === '')}
          secondary={
            probation !== null && can('staff.records', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && (
        <RemoveDialog
          title={<T k="staffRec.probation.remove" />}
          titleText={t('staffRec.probation.remove')}
          description={formatDateOnly(probation?.endsOn ?? null)}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await expiryApi.removeProbation(staffId);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}

/** The dated items of one person, for the "Rekod" tab summary. */
export function PersonExpiryList({ staffId }: { staffId: number }): ReactNode {
  const message = useMessage();
  const [rows, setRows] = useState<ExpiryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    expiryApi
      .list({ staffId, state: 'due' })
      .then((result) => setRows(result.items))
      .catch((cause: unknown) => setError(message(cause)));
  }, [staffId, message]);
  if (error !== null) return <Feedback error={error} />;
  if (rows === null || rows.length === 0) return null;
  return (
    <PanelBody className="pb-0">
      <PanelNote tone="warn" icon={<Eye className="size-3.5" aria-hidden />}>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {rows.map((row) => (
            <span key={`${row.kind}-${String(row.sourceId)}`} className="inline-flex items-center gap-1.5">
              <ExpiryKindLabel kind={row.kind} />: {formatDateOnly(row.expiresOn)}
              <ExpiryBadge state={row.state} daysLeft={row.daysLeft} />
            </span>
          ))}
        </span>
      </PanelNote>
    </PanelBody>
  );
}
