/**
 * Staf › Rekod Staf › Insurans: policies covering staff, and the insurance section of a person's
 * "Rekod" tab. The end dates also appear in the expiry list.
 */
import { Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { FilterRow, PanelBody, PanelCard, PanelSection, RecordTable, RowAction, RowActions } from '../../components/RecordPanel';
import { RemoveDialog } from '../../components/RemoveDialog';
import { StaffPicker } from '../../components/StaffPicker';
import { Button, Field, SelectField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { formatDateOnly } from '../../lib/operations-api';
import {
  INSURANCE_KINDS,
  insuranceApi,
  staffRecordApi,
  type Beneficiary,
  type InsuranceKind,
  type InsuranceRow,
  type StaffRef,
} from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';
import { ExpiryBadge } from './expiry';
import { useMessage } from './shared';

export function StaffInsurancePage(): ReactNode {
  return (
    <PanelCard title={<T k="staffRec.insurance.title" />} subtitle={<T k="staffRec.insurance.subtitle" />}>
      <InsurancePanel />
    </PanelCard>
  );
}

export function beneficiaryText(rows: Beneficiary[] | null): string {
  return (rows ?? []).map((row) => (row.relationship ? `${row.name} (${row.relationship})` : row.name)).join(', ');
}

export function InsurancePanel({ staffId }: { staffId?: number }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<InsuranceRow[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<InsuranceRow | 'new' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await insuranceApi.list({ staffId, search: search.trim() || undefined })).items);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [staffId, search, message]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), search.length > 0 ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [load, search]);

  return (
    <>
      <PanelSection
        title={staffId === undefined ? <T k="staffRec.insurance.count" vars={{ count: rows.length }} /> : <T k="staffRec.insurance.title" />}
        action={
          can('staff.records', 'create') ? (
            <Button variant={staffId === undefined ? 'primary' : 'ghost'} onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="staffRec.insurance.add" />
            </Button>
          ) : undefined
        }
      />
      {staffId === undefined && (
        <FilterRow search={search} onSearch={setSearch} placeholder={t('staffRec.insurance.search')} dirty={search.length > 0} onReset={() => setSearch('')} />
      )}
      {(error !== null || notice !== null) && (
        <PanelBody className="pb-0">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="staffRec.insurance.empty" />}
        columns={[
          ...(staffId === undefined ? [{ header: <T k="staffRec.column.staff" />, width: 'w-56' }] : []),
          { header: <T k="staffRec.insurance.policy" /> },
          { header: <T k="staffRec.insurance.period" />, width: 'w-48' },
          { header: <T k="panel.column.status" />, width: 'w-36' },
          { header: <T k="panel.column.actions" />, width: 'w-20', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            {staffId === undefined && (
              <td className="px-5 py-2.5">
                <Link to={`/staf/${String(row.staffId)}`} className="block font-medium text-slate-800 hover:text-brand-600 hover:underline">
                  {row.staff?.fullName}
                </Link>
                <span className="text-xs text-slate-500">{row.staff?.employeeNo}</span>
              </td>
            )}
            <td className={staffId === undefined ? 'px-2 py-2.5' : 'px-5 py-2.5'}>
              <span className="block text-slate-800">
                {row.insurer} <span className="font-mono text-xs text-slate-500">{row.policyNo}</span>
              </span>
              <span className="text-xs text-slate-500">
                <T k={`staffRec.insurance.kind.${row.kind}`} />
                {row.coverage ? ` · ${row.coverage}` : ''}
              </span>
              {row.beneficiaries !== null && row.beneficiaries.length > 0 && (
                <span className="block text-xs text-slate-500">
                  <T k="staffRec.insurance.beneficiaries" />: {beneficiaryText(row.beneficiaries)}
                </span>
              )}
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums text-slate-600">
              {formatDateOnly(row.startsOn)} – {row.endsOn ? formatDateOnly(row.endsOn) : '∞'}
            </td>
            <td className="px-2 py-2.5">
              <ExpiryBadge state={row.state} daysLeft={row.daysLeft} />
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can('staff.records', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <InsuranceDialog
          staffId={staffId}
          policy={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async (text) => {
            setEditing(null);
            setNotice(text);
            await load();
          }}
        />
      )}
    </>
  );
}

function InsuranceDialog({
  staffId,
  policy,
  onClose,
  onSaved,
}: {
  staffId?: number;
  policy: InsuranceRow | null;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [staff, setStaff] = useState<StaffRef | null>(null);
  const [insurer, setInsurer] = useState(policy?.insurer ?? '');
  const [policyNo, setPolicyNo] = useState(policy?.policyNo ?? '');
  const [kind, setKind] = useState<InsuranceKind>(policy?.kind ?? 'medical');
  const [coverage, setCoverage] = useState(policy?.coverage ?? '');
  const [startsOn, setStartsOn] = useState(policy?.startsOn.slice(0, 10) ?? '');
  const [endsOn, setEndsOn] = useState(policy?.endsOn?.slice(0, 10) ?? '');
  const [people, setPeople] = useState<Beneficiary[]>(policy?.beneficiaries ?? []);
  const [note, setNote] = useState(policy?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const target = policy?.staffId ?? staffId ?? staff?.id ?? null;
  const title = t(policy === null ? 'staffRec.insurance.add' : 'staffRec.insurance.edit');

  const submit = async (): Promise<void> => {
    if (target === null) return;
    setBusy(true);
    setError(null);
    try {
      const input = {
        insurer: insurer.trim(),
        policyNo: policyNo.trim(),
        kind,
        coverage: coverage.trim() || null,
        startsOn,
        endsOn: endsOn || null,
        beneficiaries: people.filter((row) => row.name.trim() !== ''),
        note: note.trim() || null,
      };
      if (policy === null) await insuranceApi.add(target, input);
      else await insuranceApi.save(policy.id, input);
      await onSaved(t('staffRec.notice.saved'));
    } catch (cause) {
      setError(message(cause));
      setBusy(false);
    }
  };

  const setPerson = (index: number, change: Partial<Beneficiary>) =>
    setPeople((current) => current.map((row, i) => (i === index ? { ...row, ...change } : row)));

  return (
    <Dialog title={title} titleText={title} width="xl" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        {policy === null && staffId === undefined && (
          <StaffPicker<StaffRef> value={staff} onChange={setStaff} search={staffRecordApi.searchStaff} hint={<T k="staffRec.staffHint" />} />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="staffRec.insurance.insurer" />} value={insurer} maxLength={120} onChange={(event) => setInsurer(event.target.value)} />
          <Field label={<T k="staffRec.insurance.policyNo" />} value={policyNo} maxLength={80} onChange={(event) => setPolicyNo(event.target.value)} />
          <SelectField label={<T k="staffRec.permits.column.kind" />} value={kind} onChange={(event) => setKind(event.target.value as InsuranceKind)}>
            {INSURANCE_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.insurance.kind.${value}`)}
              </option>
            ))}
          </SelectField>
          <Field label={<T k="staffRec.insurance.coverage" />} value={coverage} maxLength={300} onChange={(event) => setCoverage(event.target.value)} />
          <Field label={<T k="staffRec.probation.startsOn" />} type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} />
          <Field label={<T k="staffRec.probation.endsOn" />} type="date" value={endsOn} hint={<T k="staffRec.insurance.endsHint" />} onChange={(event) => setEndsOn(event.target.value)} />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-slate-700">
            <T k="staffRec.insurance.beneficiaries" />
          </p>
          <div className="space-y-2">
            {people.map((row, index) => (
              <div key={index} className="flex flex-wrap items-center gap-2">
                <input
                  value={row.name}
                  maxLength={120}
                  aria-label={t('staffRec.insurance.person.name')}
                  placeholder={t('staffRec.insurance.person.name')}
                  onChange={(event) => setPerson(index, { name: event.target.value })}
                  className="min-w-44 flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <input
                  value={row.relationship ?? ''}
                  maxLength={60}
                  aria-label={t('staffRec.insurance.person.relationship')}
                  placeholder={t('staffRec.insurance.person.relationship')}
                  onChange={(event) => setPerson(index, { relationship: event.target.value || null })}
                  className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <select
                  value={row.role}
                  aria-label={t('staffRec.insurance.person.role')}
                  onChange={(event) => setPerson(index, { role: event.target.value as Beneficiary['role'] })}
                  className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                >
                  <option value="beneficiary">{t('staffRec.insurance.person.beneficiary')}</option>
                  <option value="dependant">{t('staffRec.insurance.person.dependant')}</option>
                </select>
                <button
                  type="button"
                  aria-label={t('action.delete')}
                  onClick={() => setPeople((current) => current.filter((_, i) => i !== index))}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ))}
            {people.length < 20 && (
              <Button variant="ghost" onClick={() => setPeople((current) => [...current, { name: '', relationship: null, role: 'beneficiary' }])}>
                <UserPlus className="size-4" aria-hidden />
                <T k="staffRec.insurance.person.add" />
              </Button>
            )}
          </div>
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={target === null || insurer.trim() === '' || policyNo.trim() === '' || startsOn === ''}
          secondary={
            policy !== null && can('staff.records', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && policy !== null && (
        <RemoveDialog
          title={<T k="staffRec.insurance.remove" />}
          titleText={t('staffRec.insurance.remove')}
          description={`${policy.insurer} · ${policy.policyNo}`}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await insuranceApi.remove(policy.id);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}
