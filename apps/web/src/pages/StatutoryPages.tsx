import { LABELS, type LabelKey } from '@attendance/shared';
import { ArrowDown, ArrowUp, Calculator, Check, Download, FileText, Pencil, Plus, Save, Trash2, TriangleAlert, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import { PanelBody, PanelCard, PanelNote, PanelSection, PanelTabs, RecordTable, RowAction, RowActions } from '../components/RecordPanel';
import { StaffPicker } from '../components/StaffPicker';
import { Badge, Button, CheckCard, Field, SelectField, TextArea } from '../components/ui';
import { ApiError } from '../lib/api';
import { useAuth } from '../lib/auth';
import { formatterLocale } from '../lib/operations-api';
import {
  ROW_SOURCES,
  SUMMARY_SOURCES,
  formatsFor,
  statutoryApi,
  type FileLog,
  type FileTemplate,
  type PcbPeriodView,
  type PcbRow,
  type PeriodRef,
  type ReliefInput,
  type ReliefKind,
  type ReliefLine,
  type StatutorySettings,
  type StatutorySettingsView,
  type StatutoryStaff,
  type TaxDeclaration,
  type TaxYearView,
  type TemplateColumn,
  type TemplateInput,
  type YearlyView,
} from '../lib/statutory-api';
import { T, useLabels } from '../lib/translation';

/*
  Gaji berkanun (Agent 3). Two screens, each a tab of the Proses Gaji row:

    Cukai & Berkanun  /hr/payroll/berkanun  TP1/TP3, PCB suggestions, yearly summary, settings
    Fail Bayaran      /hr/payroll/fail      bank file, PERKESO file, bank templates, file log

  Nothing here changes a payslip except accepting or overriding a PCB suggestion, which the server
  allows only while PCB is switched on, only on a draft or processing period, and only for a
  person who may also edit payslips.
*/

function ringgit(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return value.toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function thisYear(): number {
  return new Date().getFullYear();
}

/** A label key whose last part comes from data: the registry decides whether it exists. */
function dynamicKey(key: string): LabelKey | null {
  return key in LABELS ? (key as LabelKey) : null;
}

/**
 * The error text for a failed request: the server's fault key translated where it sent one,
 * otherwise its sentence. Stable across renders, because loaders list it as a dependency.
 */
const CODE_KEYS: Record<string, LabelKey> = {
  pcb_disabled: 'statutory.error.pcbDisabled',
  pcb_stale: 'statutory.error.stale',
  period_locked: 'statutory.error.locked',
  period_not_approved: 'statutory.error.notApproved',
  perkeso_employer_code: 'statutory.error.employerCode',
  payslip_cancelled: 'statutory.error.cancelled',
};

function useMessage(): (cause: unknown) => string {
  const { t } = useLabels();
  return useCallback(
    (cause: unknown) => {
      if (cause instanceof ApiError && cause.code !== undefined) {
        const key = CODE_KEYS[cause.code] ?? dynamicKey(cause.code);
        if (key !== null) return t(key);
      }
      return cause instanceof Error ? cause.message : t('app.error.save');
    },
    [t],
  );
}

function PeriodStatus({ status }: { status: string }): ReactNode {
  const key = dynamicKey(`pay.status.${status}`);
  const tone = status === 'draft' || status === 'processing' ? 'warning' : status === 'approved' ? 'info' : 'success';
  return <Badge tone={tone}>{key === null ? status : <T k={key} />}</Badge>;
}

function periodLabel(period: PeriodRef): string {
  return `${period.code} · ${period.name}`;
}

function YearSelect({ value, onChange, label }: { value: number; onChange: (year: number) => void; label: ReactNode }): ReactNode {
  const years = useMemo(() => {
    const now = thisYear();
    return [now + 1, now, now - 1, now - 2, now - 3];
  }, []);
  return (
    <SelectField label={label} value={String(value)} onChange={(event) => onChange(Number(event.target.value))} wrapperClassName="w-32">
      {years.map((year) => (
        <option key={year} value={year}>
          {year}
        </option>
      ))}
    </SelectField>
  );
}

// ===========================================================================
// Cukai & Berkanun
// ===========================================================================

type TaxTab = 'tax' | 'pcb' | 'yearly' | 'settings';

export function StatutoryTaxPage(): ReactNode {
  const { t } = useLabels();
  const [tab, setTab] = useState<TaxTab>('tax');
  return (
    <PanelCard title={<T k="statutory.title" />} subtitle={<T k="statutory.subtitle" />}>
      <PanelTabs
        label={t('statutory.title')}
        active={tab}
        onChange={(id) => setTab(id as TaxTab)}
        tabs={[
          { id: 'tax', label: <T k="statutory.tab.tax" /> },
          { id: 'pcb', label: <T k="statutory.tab.pcb" /> },
          { id: 'yearly', label: <T k="statutory.tab.yearly" /> },
          { id: 'settings', label: <T k="statutory.tab.settings" /> },
        ]}
      />
      {tab === 'tax' && <TaxDeclarationsTab />}
      {tab === 'pcb' && <PcbTab />}
      {tab === 'yearly' && <YearlyTab />}
      {tab === 'settings' && <SettingsTab />}
    </PanelCard>
  );
}

// ---------------------------------------------------------------- TP1 / TP3

const EMPTY_DECLARATION: TaxDeclaration = {
  residency: null,
  disabledSelf: null,
  spouseDisabled: null,
  childrenUnder18: null,
  childrenStudying: null,
  childrenDisabled: null,
  prevEmployerName: null,
  prevEmployerTaxNo: null,
  prevFrom: null,
  prevTo: null,
  prevGross: 0,
  prevEpf: 0,
  prevPcb: 0,
  prevZakat: 0,
  prevOtherDeductions: 0,
  note: null,
};

function TaxDeclarationsTab(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [staff, setStaff] = useState<StatutoryStaff | null>(null);
  const [year, setYear] = useState(thisYear());
  const [view, setView] = useState<TaxYearView | null>(null);
  const [form, setForm] = useState<TaxDeclaration>(EMPTY_DECLARATION);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<ReliefLine | 'new' | null>(null);
  const mayEdit = can('hr.statutory', 'edit');

  const load = useCallback(async () => {
    if (staff === null) {
      setView(null);
      return;
    }
    try {
      const next = await statutoryApi.taxYear(staff.id, year);
      setView(next);
      setForm(next.declaration ?? EMPTY_DECLARATION);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [staff, year, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = <K extends keyof TaxDeclaration>(key: K, value: TaxDeclaration[K]) => setForm((current) => ({ ...current, [key]: value }));
  const count = (value: string): number | null => (value.trim() === '' ? null : Number(value));
  const money = (value: string): number => (value.trim() === '' ? 0 : Number(value));

  const save = async () => {
    if (staff === null) return;
    setBusy(true);
    setNotice(null);
    try {
      await statutoryApi.saveTaxYear(staff.id, year, form);
      setNotice(t('statutory.tax.saved'));
      await load();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const removeRelief = async (row: ReliefLine) => {
    try {
      await statutoryApi.removeRelief(row.id);
      setNotice(t('statutory.relief.removed'));
      await load();
    } catch (cause) {
      setError(message(cause));
    }
  };

  const facts = view?.staff;
  const marital = facts?.maritalStatus ? dynamicKey(`staff.marital.${facts.maritalStatus}`) : null;

  return (
    <>
      <PanelBody className="space-y-4">
        <PanelNote>
          <T k="statutory.tax.note" />
        </PanelNote>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-72 flex-1">
            <StaffPicker value={staff} onChange={setStaff} search={statutoryApi.searchStaff} hint={<T k="statutory.tax.pickHint" />} />
          </div>
          <YearSelect value={year} onChange={setYear} label={<T k="statutory.field.year" />} />
        </div>
        <Feedback error={error} notice={notice} />
      </PanelBody>

      {view !== null && facts !== undefined && (
        <>
          <PanelSection title={<T k="statutory.tax.staffFacts" />} subtitle={<T k="statutory.tax.staffFactsHint" />} />
          <PanelBody>
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-slate-500"><T k="statutory.field.taxNo" /></dt>
                <dd className="text-slate-800">{facts.taxNo ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500"><T k="statutory.field.marital" /></dt>
                <dd className="text-slate-800">{marital === null ? (facts.maritalStatus ?? '—') : <T k={marital} />}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500"><T k="statutory.field.spouseWorking" /></dt>
                <dd className="text-slate-800">{facts.spouseWorking === null ? '—' : <T k={facts.spouseWorking ? 'statutory.yes' : 'statutory.no'} />}</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500"><T k="statutory.field.children" /></dt>
                <dd className="text-slate-800">{facts.childrenCount ?? '—'}</dd>
              </div>
            </dl>
          </PanelBody>

          <PanelSection title={<T k="statutory.tax.tp3Title" vars={{ year: String(year) }} />} subtitle={<T k="statutory.tax.tp3Hint" />} />
          <PanelBody className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label={<T k="statutory.field.residency" />}
                value={form.residency ?? ''}
                disabled={!mayEdit}
                onChange={(event) => set('residency', event.target.value === '' ? null : (event.target.value as TaxDeclaration['residency']))}
              >
                <option value="">{t('statutory.notRecorded')}</option>
                <option value="resident">{t('statutory.residency.resident')}</option>
                <option value="nonResident">{t('statutory.residency.nonResident')}</option>
              </SelectField>
              <Field label={<T k="statutory.field.childrenUnder18" />} type="number" min={0} max={30} disabled={!mayEdit} value={form.childrenUnder18 ?? ''} onChange={(event) => set('childrenUnder18', count(event.target.value))} />
              <Field label={<T k="statutory.field.childrenStudying" />} type="number" min={0} max={30} disabled={!mayEdit} value={form.childrenStudying ?? ''} onChange={(event) => set('childrenStudying', count(event.target.value))} />
              <Field label={<T k="statutory.field.childrenDisabled" />} type="number" min={0} max={30} disabled={!mayEdit} value={form.childrenDisabled ?? ''} onChange={(event) => set('childrenDisabled', count(event.target.value))} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <CheckCard checked={form.disabledSelf === true} disabled={!mayEdit} onChange={(value) => set('disabledSelf', value)} title={<T k="statutory.field.disabledSelf" />} />
              <CheckCard checked={form.spouseDisabled === true} disabled={!mayEdit} onChange={(value) => set('spouseDisabled', value)} title={<T k="statutory.field.spouseDisabled" />} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label={<T k="statutory.field.prevEmployerName" />} disabled={!mayEdit} value={form.prevEmployerName ?? ''} onChange={(event) => set('prevEmployerName', event.target.value || null)} wrapperClassName="lg:col-span-2" />
              <Field label={<T k="statutory.field.prevEmployerTaxNo" />} disabled={!mayEdit} value={form.prevEmployerTaxNo ?? ''} onChange={(event) => set('prevEmployerTaxNo', event.target.value || null)} />
              <div className="grid grid-cols-2 gap-2">
                <Field label={<T k="statutory.field.prevFrom" />} type="date" disabled={!mayEdit} value={form.prevFrom ?? ''} onChange={(event) => set('prevFrom', event.target.value || null)} />
                <Field label={<T k="statutory.field.prevTo" />} type="date" disabled={!mayEdit} value={form.prevTo ?? ''} onChange={(event) => set('prevTo', event.target.value || null)} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <Field label={<T k="statutory.field.prevGross" />} type="number" min={0} step="0.01" disabled={!mayEdit} value={form.prevGross} onChange={(event) => set('prevGross', money(event.target.value))} />
              <Field label={<T k="statutory.field.prevEpf" />} type="number" min={0} step="0.01" disabled={!mayEdit} value={form.prevEpf} onChange={(event) => set('prevEpf', money(event.target.value))} />
              <Field label={<T k="statutory.field.prevPcb" />} type="number" min={0} step="0.01" disabled={!mayEdit} value={form.prevPcb} onChange={(event) => set('prevPcb', money(event.target.value))} />
              <Field label={<T k="statutory.field.prevZakat" />} type="number" min={0} step="0.01" disabled={!mayEdit} value={form.prevZakat} onChange={(event) => set('prevZakat', money(event.target.value))} />
              <Field label={<T k="statutory.field.prevOther" />} type="number" min={0} step="0.01" disabled={!mayEdit} value={form.prevOtherDeductions} onChange={(event) => set('prevOtherDeductions', money(event.target.value))} />
            </div>
            <TextArea label={<T k="statutory.field.note" />} rows={2} disabled={!mayEdit} value={form.note ?? ''} onChange={(event) => set('note', event.target.value || null)} />
            {mayEdit && (
              <div className="flex justify-end">
                <Button onClick={() => void save()} disabled={busy}>
                  <Save className="size-4" aria-hidden />
                  <T k="statutory.tax.save" />
                </Button>
              </div>
            )}
          </PanelBody>

          <PanelSection
            title={<T k="statutory.relief.title" vars={{ year: String(year) }} />}
            subtitle={<T k="statutory.relief.hint" />}
            action={
              can('hr.statutory', 'create') ? (
                <Button onClick={() => setEditing('new')}>
                  <Plus className="size-4" aria-hidden />
                  <T k="statutory.relief.add" />
                </Button>
              ) : undefined
            }
          />
          <RecordTable
            framed
            loading={false}
            rowCount={view.reliefs.length}
            empty={<T k="statutory.relief.empty" />}
            columns={[
              { header: <T k="statutory.column.month" />, width: 'w-24' },
              { header: <T k="statutory.column.kind" />, width: 'w-32' },
              { header: <T k="statutory.column.category" /> },
              { header: <T k="statutory.column.amount" />, width: 'w-32', align: 'right' },
              { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
            ]}
          >
            {view.reliefs.map((row) => (
              <tr key={row.id} className="border-b border-slate-100">
                <td className="px-5 py-2.5 tabular-nums">{String(row.month).padStart(2, '0')}/{year}</td>
                <td className="px-2 py-2.5"><T k={`statutory.relief.kind.${row.kind}`} /></td>
                <td className="px-2 py-2.5">
                  {row.category}
                  {row.note && <span className="block text-xs text-slate-500">{row.note}</span>}
                </td>
                <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.amount)}</td>
                <td className="px-2 py-2.5">
                  <RowActions>
                    {mayEdit && <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />}
                    {can('hr.statutory', 'delete') && (
                      <RowAction icon={<Trash2 className="size-3.5" aria-hidden />} label={t('statutory.action.remove')} tone="danger" onClick={() => void removeRelief(row)} />
                    )}
                  </RowActions>
                </td>
              </tr>
            ))}
          </RecordTable>
        </>
      )}

      {editing !== null && staff !== null && (
        <ReliefDialog
          relief={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            if (editing === 'new') await statutoryApi.addRelief(staff.id, year, input);
            else await statutoryApi.updateRelief(editing.id, input);
            setEditing(null);
            setNotice(t('statutory.relief.saved'));
            await load();
          }}
        />
      )}
    </>
  );
}

function ReliefDialog({
  relief,
  onClose,
  onSave,
}: {
  relief: ReliefLine | null;
  onClose: () => void;
  onSave: (input: ReliefInput) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [form, setForm] = useState<ReliefInput>(
    relief === null
      ? { month: new Date().getMonth() + 1, kind: 'relief', category: '', amount: 0, note: null }
      : { month: relief.month, kind: relief.kind, category: relief.category, amount: relief.amount, note: relief.note },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog title={<T k={relief === null ? 'statutory.relief.add' : 'statutory.relief.edit'} />} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <SelectField label={<T k="statutory.column.month" />} value={String(form.month)} onChange={(event) => setForm({ ...form, month: Number(event.target.value) })}>
            {Array.from({ length: 12 }, (_, index) => index + 1).map((month) => (
              <option key={month} value={month}>
                {String(month).padStart(2, '0')}
              </option>
            ))}
          </SelectField>
          <SelectField label={<T k="statutory.column.kind" />} value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value as ReliefKind })}>
            <option value="relief">{t('statutory.relief.kind.relief')}</option>
            <option value="rebate">{t('statutory.relief.kind.rebate')}</option>
            <option value="zakat">{t('statutory.relief.kind.zakat')}</option>
          </SelectField>
        </div>
        <Field label={<T k="statutory.column.category" />} hint={<T k="statutory.relief.categoryHint" />} maxLength={120} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
        <Field label={<T k="statutory.column.amount" />} type="number" min={0} step="0.01" value={form.amount} onChange={(event) => setForm({ ...form, amount: Number(event.target.value) })} />
        <TextArea label={<T k="statutory.field.note" />} rows={2} value={form.note ?? ''} onChange={(event) => setForm({ ...form, note: event.target.value || null })} />
        <Feedback error={error} />
      </div>
      <DialogFooter
        onClose={onClose}
        busy={busy}
        onSubmit={() => {
          setBusy(true);
          setError(null);
          onSave(form)
            .catch((cause: unknown) => setError(message(cause)))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

// ---------------------------------------------------------------- PCB

function PcbTab(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [periods, setPeriods] = useState<PeriodRef[]>([]);
  const [periodId, setPeriodId] = useState<number | null>(null);
  const [view, setView] = useState<PcbPeriodView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [overriding, setOverriding] = useState<PcbRow | null>(null);

  useEffect(() => {
    statutoryApi
      .pcbPeriods()
      .then((result) => {
        setPeriods(result.periods);
        setPeriodId((current) => current ?? result.periods[0]?.id ?? null);
      })
      .catch((cause: unknown) => setError(message(cause)));
  }, [message]);

  const load = useCallback(async () => {
    if (periodId === null) return;
    try {
      setView(await statutoryApi.pcbPeriod(periodId));
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [periodId, message]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await work();
      setNotice(done);
      setError(null);
      await load();
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  const mayDecide = can('hr.statutory', 'edit') && can('hr.payrollPeriods', 'edit');
  const usable = view !== null && view.enabled && view.writable && view.engine !== null;

  return (
    <>
      <PanelBody className="space-y-3">
        <PanelNote tone="warn" icon={<TriangleAlert className="size-4" aria-hidden />}>
          <T k="statutory.pcb.disclaimer" />
        </PanelNote>
        {view !== null && !view.enabled && (
          <PanelNote>
            <T k="statutory.pcb.off" />
          </PanelNote>
        )}
        {view !== null && view.enabled && view.engine === null && (
          <PanelNote tone="danger">
            <T k="statutory.pcb.specPending" vars={{ year: String(view.period.periodYear) }} />
          </PanelNote>
        )}
        {view !== null && !view.writable && (
          <PanelNote>
            <T k="statutory.pcb.locked" />
          </PanelNote>
        )}
        <div className="flex flex-wrap items-end gap-3">
          <SelectField
            label={<T k="statutory.field.period" />}
            value={periodId === null ? '' : String(periodId)}
            onChange={(event) => setPeriodId(Number(event.target.value))}
            wrapperClassName="min-w-72"
          >
            {periods.map((period) => (
              <option key={period.id} value={period.id}>
                {periodLabel(period)}
              </option>
            ))}
          </SelectField>
          {view !== null && <PeriodStatus status={view.period.status} />}
          {can('hr.statutory', 'edit') && (
            <Button className="ml-auto" disabled={!usable || busy} onClick={() => void act(() => statutoryApi.suggest(view!.period.id), t('statutory.pcb.computed'))}>
              <Calculator className="size-4" aria-hidden />
              <T k="statutory.pcb.compute" />
            </Button>
          )}
        </div>
        {view?.engine && (
          <p className="text-xs text-slate-500">
            <T k="statutory.pcb.engine" vars={{ title: view.engine.title }} />
          </p>
        )}
        <Feedback error={error} notice={notice} />
      </PanelBody>
      <RecordTable
        framed
        loading={periodId !== null && view === null && error === null}
        rowCount={view?.rows.length ?? 0}
        empty={<T k="statutory.pcb.empty" />}
        columns={[
          { header: <T k="statutory.column.staff" /> },
          { header: <T k="statutory.column.gross" />, width: 'w-28', align: 'right' },
          { header: <T k="statutory.column.currentPcb" />, width: 'w-28', align: 'right' },
          { header: <T k="statutory.column.suggestion" />, width: 'w-36', align: 'right' },
          { header: <T k="panel.column.status" />, width: 'w-32' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {(view?.rows ?? []).map((row) => {
          const suggestion = row.suggestion;
          return (
            <tr key={row.payslipId} className="border-b border-slate-100">
              <td className="px-5 py-2.5">
                <span className="block font-medium text-slate-800">{row.fullName}</span>
                <span className="text-xs text-slate-500">
                  {row.employeeNo} · {row.payslipNo}
                  {!row.hasDeclaration && (
                    <>
                      {' · '}
                      <T k="statutory.pcb.noDeclaration" />
                    </>
                  )}
                </span>
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.gross)}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.taxDeduction)}</td>
              <td className="px-2 py-2.5 text-right tabular-nums">{suggestion === null ? '—' : ringgit(suggestion.amount)}</td>
              <td className="px-2 py-2.5">
                {suggestion !== null && (
                  <span className="inline-flex flex-col items-start gap-0.5">
                    <Badge tone={suggestion.status === 'suggested' ? 'info' : 'success'}>
                      <T k={`statutory.pcb.status.${suggestion.status}`} />
                    </Badge>
                    {suggestion.stale && (
                      <span className="text-[11px] text-amber-700">
                        <T k="statutory.pcb.stale" />
                      </span>
                    )}
                  </span>
                )}
              </td>
              <td className="px-2 py-2.5">
                {suggestion !== null && mayDecide && usable && (
                  <RowActions>
                    <RowAction
                      icon={<Check className="size-3.5" aria-hidden />}
                      label={t('statutory.pcb.accept')}
                      tone="success"
                      disabled={busy || suggestion.stale}
                      onClick={() => void act(() => statutoryApi.accept(suggestion.id), t('statutory.pcb.accepted'))}
                    />
                    <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('statutory.pcb.override')} tone="edit" disabled={busy} onClick={() => setOverriding(row)} />
                  </RowActions>
                )}
              </td>
            </tr>
          );
        })}
      </RecordTable>
      {overriding?.suggestion && (
        <OverrideDialog
          row={overriding}
          onClose={() => setOverriding(null)}
          onSave={async (amount) => {
            await statutoryApi.override(overriding.suggestion!.id, amount);
            setOverriding(null);
            setNotice(t('statutory.pcb.overridden'));
            await load();
          }}
        />
      )}
    </>
  );
}

function OverrideDialog({ row, onClose, onSave }: { row: PcbRow; onClose: () => void; onSave: (amount: number) => Promise<void> }): ReactNode {
  const message = useMessage();
  const [amount, setAmount] = useState(String(row.suggestion?.amount ?? row.taxDeduction));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog title={<T k="statutory.pcb.override" />} description={`${row.fullName} · ${row.payslipNo}`} onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm text-slate-600">
          <T k="statutory.pcb.overrideHint" vars={{ amount: ringgit(row.suggestion?.amount ?? 0) }} />
        </p>
        <Field label={<T k="statutory.column.amount" />} type="number" min={0} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
        <Feedback error={error} />
      </div>
      <DialogFooter
        onClose={onClose}
        busy={busy}
        onSubmit={() => {
          setBusy(true);
          setError(null);
          onSave(Number(amount))
            .catch((cause: unknown) => setError(message(cause)))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

// ---------------------------------------------------------------- yearly

function YearlyTab(): ReactNode {
  const { can } = useAuth();
  const message = useMessage();
  const [year, setYear] = useState(thisYear() - 1);
  const [view, setView] = useState<YearlyView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setView(null);
    statutoryApi
      .yearly(year)
      .then((result) => {
        if (!cancelled) {
          setView(result);
          setError(null);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(message(cause));
      });
    return () => {
      cancelled = true;
    };
  }, [year, message]);

  return (
    <>
      <PanelBody className="space-y-3">
        <PanelNote tone="warn" icon={<TriangleAlert className="size-4" aria-hidden />}>
          <T k="statutory.yearly.notEa" />
        </PanelNote>
        <YearSelect value={year} onChange={setYear} label={<T k="statutory.field.year" />} />
        {view !== null && view.unpaidPeriods > 0 && (
          <PanelNote>
            <T k="statutory.yearly.unpaid" vars={{ count: String(view.unpaidPeriods) }} />
          </PanelNote>
        )}
        <Feedback error={error} />
      </PanelBody>
      <RecordTable
        framed
        loading={view === null && error === null}
        rowCount={view?.rows.length ?? 0}
        empty={<T k="statutory.yearly.empty" />}
        columns={[
          { header: <T k="statutory.column.staff" /> },
          { header: <T k="statutory.column.payslips" />, width: 'w-16', align: 'right' },
          { header: <T k="statutory.column.gross" />, width: 'w-28', align: 'right' },
          { header: <T k="statutory.column.epf" />, width: 'w-24', align: 'right' },
          { header: <T k="statutory.column.socso" />, width: 'w-28', align: 'right' },
          { header: <T k="statutory.column.pcb" />, width: 'w-24', align: 'right' },
          { header: <T k="panel.column.actions" />, width: 'w-20', align: 'right' },
        ]}
      >
        {(view?.rows ?? []).map((row) => (
          <tr key={row.id} className="border-b border-slate-100">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.fullName}</span>
              <span className="text-xs text-slate-500">
                {row.employeeNo}
                {row.taxNo ? ` · ${row.taxNo}` : ''}
              </span>
            </td>
            <td className="px-2 py-2.5 text-right tabular-nums">{row.totals.payslips}</td>
            <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.totals.gross)}</td>
            <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.totals.epfEmployee)}</td>
            <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.totals.socsoEmployee + row.totals.eisEmployee + row.totals.lindungEmployee)}</td>
            <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.totals.taxDeduction)}</td>
            <td className="px-2 py-2.5 text-right">
              {can('hr.statutory', 'export') && (
                <a
                  href={statutoryApi.yearlyPdfUrl(row.id, year)}
                  className="inline-flex items-center gap-1 rounded-md p-1.5 text-sky-600 hover:bg-sky-50"
                  aria-label="PDF"
                >
                  <Download className="size-3.5" aria-hidden />
                  <span className="text-xs">PDF</span>
                </a>
              )}
            </td>
          </tr>
        ))}
      </RecordTable>
    </>
  );
}

// ---------------------------------------------------------------- settings

function SourcesList({ view }: { view: StatutorySettingsView }): ReactNode {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div>
        <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <T k="statutory.sources.obtained" />
        </h3>
        <ul className="space-y-1.5 text-sm">
          {view.sources.obtained.map((source) => (
            <li key={source.id}>
              <a href={source.url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">
                {source.title}
              </a>
              <span className="block text-xs text-slate-500">{source.usedFor}</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase">
          <T k="statutory.sources.needed" />
        </h3>
        <ul className="space-y-1.5 text-sm">
          {view.sources.needed.map((source) => (
            <li key={source.id}>
              <span className="text-slate-800">{source.title}</span>
              <span className="block text-xs break-all text-slate-500">{source.url}</span>
              <span className="block text-xs text-slate-500">{source.usedFor}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function SettingsTab(): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [view, setView] = useState<StatutorySettingsView | null>(null);
  const [form, setForm] = useState<StatutorySettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await statutoryApi.settings();
      setView(next);
      setForm(next.settings);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [message]);

  useEffect(() => {
    void load();
  }, [load]);

  if (view === null || form === null) {
    return (
      <PanelBody>
        <Feedback error={error} />
      </PanelBody>
    );
  }
  const set = (key: keyof StatutorySettings, value: string) => setForm({ ...form, [key]: value });
  const disabled = !view.mayEdit;

  return (
    <>
      <PanelBody className="space-y-4">
        {!view.mayEdit && (
          <PanelNote>
            <T k="statutory.settings.readOnly" />
          </PanelNote>
        )}
        <CheckCard
          checked={form.pcbEnabled === '1'}
          disabled={disabled}
          onChange={(value) => set('pcbEnabled', value ? '1' : '0')}
          title={<T k="statutory.settings.pcbEnabled" />}
          hint={<T k="statutory.settings.pcbEnabledHint" />}
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={<T k="statutory.settings.employerTaxNo" />} hint={<T k="statutory.settings.employerTaxNoHint" />} disabled={disabled} value={form.employerTaxNo} onChange={(event) => set('employerTaxNo', event.target.value)} />
          <Field label={<T k="statutory.settings.employerEpfNo" />} disabled={disabled} value={form.employerEpfNo} onChange={(event) => set('employerEpfNo', event.target.value)} />
          <Field label={<T k="statutory.settings.perkesoEmployerCode" />} hint={<T k="statutory.settings.perkesoEmployerCodeHint" />} disabled={disabled} value={form.perkesoEmployerCode} onChange={(event) => set('perkesoEmployerCode', event.target.value)} />
          <Field label={<T k="statutory.settings.perkesoSsmNo" />} disabled={disabled} value={form.perkesoSsmNo} onChange={(event) => set('perkesoSsmNo', event.target.value)} />
        </div>
        <Feedback error={error} notice={notice} />
        {view.mayEdit && (
          <div className="flex justify-end">
            <Button
              disabled={busy}
              onClick={() => {
                setBusy(true);
                setNotice(null);
                statutoryApi
                  .saveSettings(form)
                  .then(async () => {
                    setNotice(t('statutory.settings.saved'));
                    await load();
                  })
                  .catch((cause: unknown) => setError(message(cause)))
                  .finally(() => setBusy(false));
              }}
            >
              <Save className="size-4" aria-hidden />
              <T k="dialog.save" />
            </Button>
          </div>
        )}
      </PanelBody>
      <PanelSection title={<T k="statutory.sources.title" />} subtitle={<T k="statutory.sources.hint" />} />
      <PanelBody>
        <SourcesList view={view} />
      </PanelBody>
    </>
  );
}

// ===========================================================================
// Fail Bayaran
// ===========================================================================

type FilesTab = 'generate' | 'templates' | 'logs';

export function StatutoryFilesPage(): ReactNode {
  const { t } = useLabels();
  const [tab, setTab] = useState<FilesTab>('generate');
  return (
    <PanelCard title={<T k="statutory.files.title" />} subtitle={<T k="statutory.files.subtitle" />}>
      <PanelTabs
        label={t('statutory.files.title')}
        active={tab}
        onChange={(id) => setTab(id as FilesTab)}
        tabs={[
          { id: 'generate', label: <T k="statutory.files.tab.generate" /> },
          { id: 'templates', label: <T k="statutory.files.tab.templates" /> },
          { id: 'logs', label: <T k="statutory.files.tab.logs" /> },
        ]}
      />
      {tab === 'generate' && <GenerateTab />}
      {tab === 'templates' && <TemplatesTab />}
      {tab === 'logs' && <LogsTab />}
    </PanelCard>
  );
}

function GenerateTab(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [periods, setPeriods] = useState<PeriodRef[]>([]);
  const [templates, setTemplates] = useState<FileTemplate[]>([]);
  const [periodId, setPeriodId] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [skipMissing, setSkipMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([statutoryApi.filePeriods(), statutoryApi.templates()])
      .then(([periodList, templateList]) => {
        setPeriods(periodList.periods);
        setPeriodId((current) => current ?? periodList.periods[0]?.id ?? null);
        const active = templateList.templates.filter((row) => row.active);
        setTemplates(active);
        setTemplateId((current) => current ?? active[0]?.id ?? null);
      })
      .catch((cause: unknown) => setError(message(cause)));
  }, [message]);

  const mayGenerate = can('hr.statutoryFiles', 'generate');
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await work();
      setNotice(t('statutory.files.generated'));
    } catch (cause) {
      setError(message(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <PanelBody className="space-y-5">
      {!mayGenerate && (
        <PanelNote>
          <T k="statutory.files.noGenerate" />
        </PanelNote>
      )}
      <SelectField
        label={<T k="statutory.field.period" />}
        hint={<T k="statutory.files.periodHint" />}
        value={periodId === null ? '' : String(periodId)}
        onChange={(event) => setPeriodId(Number(event.target.value))}
        wrapperClassName="max-w-md"
      >
        {periods.length === 0 && <option value="">{t('statutory.files.noPeriods')}</option>}
        {periods.map((period) => (
          <option key={period.id} value={period.id}>
            {periodLabel(period)}
          </option>
        ))}
      </SelectField>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-semibold text-slate-800">
          <T k="statutory.files.bankTitle" />
        </h3>
        <p className="text-xs text-slate-500">
          <T k="statutory.files.bankHint" />
        </p>
        {templates.length === 0 ? (
          <PanelNote>
            <T k="statutory.files.noTemplates" />
          </PanelNote>
        ) : (
          <SelectField
            label={<T k="statutory.files.template" />}
            value={templateId === null ? '' : String(templateId)}
            onChange={(event) => setTemplateId(Number(event.target.value))}
            wrapperClassName="max-w-md"
          >
            {templates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </SelectField>
        )}
        <CheckCard checked={skipMissing} onChange={setSkipMissing} title={<T k="statutory.files.skipMissing" />} hint={<T k="statutory.files.skipMissingHint" />} />
        <Button
          disabled={!mayGenerate || busy || periodId === null || templateId === null}
          onClick={() => void run(() => statutoryApi.bankFile(periodId!, templateId!, skipMissing))}
        >
          <Download className="size-4" aria-hidden />
          <T k="statutory.files.bankGenerate" />
        </Button>
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4">
        <h3 className="text-sm font-semibold text-slate-800">
          <T k="statutory.files.perkesoTitle" />
        </h3>
        <p className="text-xs text-slate-500">
          <T k="statutory.files.perkesoHint" />
        </p>
        <Button disabled={!mayGenerate || busy || periodId === null} onClick={() => void run(() => statutoryApi.perkesoFile(periodId!))}>
          <Download className="size-4" aria-hidden />
          <T k="statutory.files.perkesoGenerate" />
        </Button>
      </section>

      <PanelNote>
        <T k="statutory.files.pending" />
      </PanelNote>
      <Feedback error={error} notice={notice} />
    </PanelBody>
  );
}

function sourceLabel(source: string): ReactNode {
  const key = dynamicKey(`statutory.source.${source}`);
  return key === null ? source : <T k={key} />;
}

function formatLabel(format: string, t: (key: LabelKey) => string): string {
  const key = dynamicKey(`statutory.format.${format}`);
  return key === null ? format : t(key);
}

function TemplatesTab(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<FileTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<FileTemplate | 'new' | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows((await statutoryApi.templates()).templates);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PanelSection
        title={<T k="statutory.template.count" vars={{ count: String(rows.length) }} />}
        subtitle={<T k="statutory.template.hint" />}
        action={
          can('hr.statutoryFiles', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="statutory.template.add" />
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
        loading={loading}
        rowCount={rows.length}
        empty={<T k="statutory.template.empty" />}
        columns={[
          { header: <T k="statutory.template.name" /> },
          { header: <T k="statutory.template.source" /> },
          { header: <T k="statutory.template.layout" />, width: 'w-32' },
          { header: <T k="panel.column.status" />, width: 'w-24' },
          { header: <T k="panel.column.actions" />, width: 'w-24', align: 'right' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{row.name}</span>
              {row.bankName && <span className="text-xs text-slate-500">{row.bankName}</span>}
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{row.sourceDocument}</td>
            <td className="px-2 py-2.5 text-xs">
              <T k={`statutory.template.layout.${row.layout}`} />
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={row.active ? 'success' : 'neutral'}>
                <T k={row.active ? 'statutory.template.active' : 'statutory.template.inactive'} />
              </Badge>
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can('hr.statutoryFiles', 'edit') && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
                {can('hr.statutoryFiles', 'delete') && (
                  <RowAction
                    icon={<Trash2 className="size-3.5" aria-hidden />}
                    label={t('statutory.action.remove')}
                    tone="danger"
                    onClick={() => {
                      statutoryApi
                        .removeTemplate(row.id)
                        .then(async () => {
                          setNotice(t('statutory.template.removed'));
                          await load();
                        })
                        .catch((cause: unknown) => setError(message(cause)));
                    }}
                  />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <TemplateDialog
          template={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice(t('statutory.template.saved'));
            await load();
          }}
        />
      )}
    </>
  );
}

const BLANK_TEMPLATE: TemplateInput = {
  name: '',
  bankName: null,
  sourceDocument: '',
  layout: 'delimited',
  delimiter: ',',
  quoting: 'asNeeded',
  lineEnding: 'crlf',
  fileNamePattern: null,
  header: [],
  columns: [{ source: 'staff.bankAccount' }, { source: 'payslip.netPay', format: 'decimal' }, { source: 'staff.fullName' }],
  footer: [],
  active: true,
};

function TemplateDialog({ template, onClose, onSaved }: { template: FileTemplate | null; onClose: () => void; onSaved: () => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const message = useMessage();
  const [form, setForm] = useState<TemplateInput>(() => {
    if (template === null) return BLANK_TEMPLATE;
    const { id: _id, purpose: _purpose, updatedAt: _updatedAt, ...input } = template;
    return input;
  });
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fixed = form.layout === 'fixed';

  const setLines = (part: 'header' | 'footer', lines: TemplateColumn[][]) => setForm({ ...form, [part]: lines });

  return (
    <Dialog title={<T k={template === null ? 'statutory.template.add' : 'statutory.template.edit'} />} onClose={onClose} width="3xl">
      <div className="space-y-4">
        <PanelNote tone="warn" icon={<TriangleAlert className="size-4" aria-hidden />}>
          <T k="statutory.template.warning" />
        </PanelNote>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={<T k="statutory.template.name" />} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
          <Field label={<T k="statutory.template.bankName" />} maxLength={120} value={form.bankName ?? ''} onChange={(event) => setForm({ ...form, bankName: event.target.value || null })} />
          <Field
            label={<T k="statutory.template.source" />}
            hint={<T k="statutory.template.sourceHint" />}
            maxLength={255}
            value={form.sourceDocument}
            onChange={(event) => setForm({ ...form, sourceDocument: event.target.value })}
            wrapperClassName="sm:col-span-2"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-5">
          <SelectField label={<T k="statutory.template.layout" />} value={form.layout} onChange={(event) => setForm({ ...form, layout: event.target.value as TemplateInput['layout'], delimiter: event.target.value === 'fixed' ? null : (form.delimiter ?? ',') })}>
            <option value="delimited">{t('statutory.template.layout.delimited')}</option>
            <option value="fixed">{t('statutory.template.layout.fixed')}</option>
          </SelectField>
          <SelectField label={<T k="statutory.template.delimiter" />} disabled={fixed} value={form.delimiter ?? ''} onChange={(event) => setForm({ ...form, delimiter: event.target.value })}>
            <option value=",">,</option>
            <option value=";">;</option>
            <option value="|">|</option>
            <option value={'\t'}>{t('statutory.template.tab')}</option>
          </SelectField>
          <SelectField label={<T k="statutory.template.quoting" />} disabled={fixed} value={form.quoting} onChange={(event) => setForm({ ...form, quoting: event.target.value as TemplateInput['quoting'] })}>
            <option value="none">{t('statutory.template.quoting.none')}</option>
            <option value="asNeeded">{t('statutory.template.quoting.asNeeded')}</option>
            <option value="all">{t('statutory.template.quoting.all')}</option>
          </SelectField>
          <SelectField label={<T k="statutory.template.lineEnding" />} value={form.lineEnding} onChange={(event) => setForm({ ...form, lineEnding: event.target.value as TemplateInput['lineEnding'] })}>
            <option value="crlf">CRLF</option>
            <option value="lf">LF</option>
          </SelectField>
          <Field label={<T k="statutory.template.fileName" />} placeholder="bank-{period}.txt" value={form.fileNamePattern ?? ''} onChange={(event) => setForm({ ...form, fileNamePattern: event.target.value || null })} />
        </div>

        <LinesEditor title={<T k="statutory.template.header" />} lines={form.header} sources={SUMMARY_SOURCES} fixed={fixed} onChange={(lines) => setLines('header', lines)} />
        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-slate-800">
            <T k="statutory.template.columns" />
          </h4>
          <ColumnsEditor columns={form.columns} sources={ROW_SOURCES} fixed={fixed} onChange={(columns) => setForm({ ...form, columns })} />
        </div>
        <LinesEditor title={<T k="statutory.template.footer" />} lines={form.footer} sources={SUMMARY_SOURCES} fixed={fixed} onChange={(lines) => setLines('footer', lines)} />

        <CheckCard checked={form.active} onChange={(active) => setForm({ ...form, active })} title={<T k="statutory.template.active" />} />

        {preview !== null && (
          <div>
            <h4 className="mb-1 text-sm font-semibold text-slate-800">
              <T k="statutory.template.preview" />
            </h4>
            <pre className="max-h-48 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs whitespace-pre text-slate-800">
              {preview.replace(/\r\n/g, '\n').replace(/\t/g, '→')}
            </pre>
          </div>
        )}
        <Feedback error={error} />
      </div>
      <DialogFooter
        onClose={onClose}
        busy={busy}
        secondary={
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setError(null);
              statutoryApi
                .previewTemplate(form)
                .then((result) => setPreview(result.text))
                .catch((cause: unknown) => setError(message(cause)));
            }}
          >
            <FileText className="size-4" aria-hidden />
            <T k="statutory.template.preview" />
          </Button>
        }
        onSubmit={() => {
          setBusy(true);
          setError(null);
          (template === null ? statutoryApi.createTemplate(form) : statutoryApi.updateTemplate(template.id, form))
            .then(onSaved)
            .catch((cause: unknown) => setError(message(cause)))
            .finally(() => setBusy(false));
        }}
      />
    </Dialog>
  );
}

function LinesEditor({
  title,
  lines,
  sources,
  fixed,
  onChange,
}: {
  title: ReactNode;
  lines: TemplateColumn[][];
  sources: readonly string[];
  fixed: boolean;
  onChange: (lines: TemplateColumn[][]) => void;
}): ReactNode {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
        {lines.length < 5 && (
          <Button variant="ghost" onClick={() => onChange([...lines, [{ source: 'literal', value: '' }]])}>
            <Plus className="size-4" aria-hidden />
            <T k="statutory.template.addLine" />
          </Button>
        )}
      </div>
      {lines.map((columns, index) => (
        <div key={index} className="rounded-lg border border-slate-200 p-2">
          <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
            <T k="statutory.template.line" vars={{ number: String(index + 1) }} />
            <button type="button" className="text-rose-600 hover:underline" onClick={() => onChange(lines.filter((_, at) => at !== index))}>
              <T k="statutory.template.removeLine" />
            </button>
          </div>
          <ColumnsEditor columns={columns} sources={sources} fixed={fixed} onChange={(next) => onChange(lines.map((line, at) => (at === index ? next : line)))} />
        </div>
      ))}
    </div>
  );
}

function ColumnsEditor({
  columns,
  sources,
  fixed,
  onChange,
}: {
  columns: TemplateColumn[];
  sources: readonly string[];
  fixed: boolean;
  onChange: (columns: TemplateColumn[]) => void;
}): ReactNode {
  const { t } = useLabels();
  const update = (index: number, patch: Partial<TemplateColumn>) => onChange(columns.map((column, at) => (at === index ? { ...column, ...patch } : column)));
  const move = (index: number, by: number) => {
    const next = [...columns];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    onChange(next);
  };
  const input = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1 text-xs';

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[11px] text-slate-500">
            <th className="py-1 pr-1">#</th>
            <th className="py-1 pr-1"><T k="statutory.template.col.source" /></th>
            <th className="py-1 pr-1"><T k="statutory.template.col.value" /></th>
            <th className="py-1 pr-1"><T k="statutory.template.col.format" /></th>
            <th className="w-16 py-1 pr-1"><T k="statutory.template.col.width" /></th>
            <th className="py-1 pr-1"><T k="statutory.template.col.align" /></th>
            <th className="py-1 pr-1"><T k="statutory.template.col.pad" /></th>
            <th className="py-1 pr-1"><T k="statutory.template.col.truncate" /></th>
            <th className="py-1" />
          </tr>
        </thead>
        <tbody>
          {columns.map((column, index) => {
            const formats = formatsFor(column.source);
            return (
              <tr key={index} className="align-top">
                <td className="py-1 pr-1 text-slate-400 tabular-nums">{index + 1}</td>
                <td className="py-1 pr-1">
                  <select className={input} value={column.source} onChange={(event) => update(index, { source: event.target.value, format: undefined, value: event.target.value === 'literal' ? '' : undefined })}>
                    {sources.map((source) => (
                      <option key={source} value={source}>
                        {(() => {
                          const key = dynamicKey(`statutory.source.${source}`);
                          return key === null ? source : t(key);
                        })()}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-1 pr-1">
                  {column.source === 'literal' ? (
                    <input className={input} maxLength={200} value={column.value ?? ''} onChange={(event) => update(index, { value: event.target.value })} />
                  ) : (
                    <span className="text-slate-400">{sourceLabel(column.source)}</span>
                  )}
                </td>
                <td className="py-1 pr-1">
                  {column.source !== 'literal' && formats.length > 1 ? (
                    <select className={input} value={column.format ?? formats[0]} onChange={(event) => update(index, { format: event.target.value })}>
                      {formats.map((format) => (
                        <option key={format} value={format}>
                          {formatLabel(format, t)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="py-1 pr-1">
                  <input
                    className={input}
                    type="number"
                    min={1}
                    max={500}
                    required={fixed}
                    value={column.width ?? ''}
                    onChange={(event) => update(index, { width: event.target.value === '' ? null : Number(event.target.value) })}
                  />
                </td>
                <td className="py-1 pr-1">
                  <select className={input} value={column.align ?? ''} onChange={(event) => update(index, { align: event.target.value === '' ? undefined : (event.target.value as 'left' | 'right') })}>
                    <option value="">{t('statutory.template.auto')}</option>
                    <option value="left">{t('statutory.template.align.left')}</option>
                    <option value="right">{t('statutory.template.align.right')}</option>
                  </select>
                </td>
                <td className="py-1 pr-1">
                  <select className={input} value={column.pad ?? ''} onChange={(event) => update(index, { pad: event.target.value === '' ? undefined : (event.target.value as 'space' | 'zero') })}>
                    <option value="">{t(fixed ? 'statutory.template.pad.space' : 'statutory.template.pad.none')}</option>
                    <option value="space">{t('statutory.template.pad.space')}</option>
                    <option value="zero">{t('statutory.template.pad.zero')}</option>
                  </select>
                </td>
                <td className="py-1 pr-1 text-center">
                  <input type="checkbox" checked={column.truncate === true} onChange={(event) => update(index, { truncate: event.target.checked || undefined })} />
                </td>
                <td className="py-1 whitespace-nowrap">
                  <button type="button" aria-label={t('statutory.template.moveUp')} disabled={index === 0} className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30" onClick={() => move(index, -1)}>
                    <ArrowUp className="size-3.5" aria-hidden />
                  </button>
                  <button type="button" aria-label={t('statutory.template.moveDown')} disabled={index === columns.length - 1} className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30" onClick={() => move(index, 1)}>
                    <ArrowDown className="size-3.5" aria-hidden />
                  </button>
                  <button type="button" aria-label={t('statutory.action.remove')} className="p-0.5 text-rose-500 hover:text-rose-700" onClick={() => onChange(columns.filter((_, at) => at !== index))}>
                    <X className="size-3.5" aria-hidden />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {columns.length < 60 && (
        <button type="button" className="text-brand-600 mt-1 inline-flex items-center gap-1 text-xs font-medium hover:underline" onClick={() => onChange([...columns, { source: sources[1] ?? 'literal' }])}>
          <Plus className="size-3.5" aria-hidden />
          <T k="statutory.template.addColumn" />
        </button>
      )}
    </div>
  );
}

function LogsTab(): ReactNode {
  const message = useMessage();
  const [rows, setRows] = useState<FileLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    statutoryApi
      .logs()
      .then((result) => {
        setRows(result.logs);
        setError(null);
      })
      .catch((cause: unknown) => setError(message(cause)))
      .finally(() => setLoading(false));
  }, [message]);

  return (
    <>
      {error !== null && (
        <PanelBody className="pb-0">
          <Feedback error={error} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="statutory.log.empty" />}
        columns={[
          { header: <T k="statutory.log.when" />, width: 'w-40' },
          { header: <T k="statutory.log.kind" />, width: 'w-32' },
          { header: <T k="statutory.log.file" /> },
          { header: <T k="statutory.log.rows" />, width: 'w-20', align: 'right' },
          { header: <T k="statutory.column.amount" />, width: 'w-28', align: 'right' },
          { header: <T k="statutory.log.by" />, width: 'w-40' },
        ]}
      >
        {rows.map((row) => (
          <tr key={row.id} className="border-b border-slate-100">
            <td className="px-5 py-2.5 text-xs whitespace-nowrap text-slate-600">
              {new Date(row.generatedAt).toLocaleString(formatterLocale(), { dateStyle: 'medium', timeStyle: 'short' })}
            </td>
            <td className="px-2 py-2.5 text-xs">
              <T k={`statutory.log.kind.${row.kind}`} />
            </td>
            <td className="px-2 py-2.5">
              <span className="block text-slate-800">{row.fileName}</span>
              <span className="font-mono text-[11px] text-slate-400">sha256 {row.sha256.slice(0, 16)}…</span>
              {row.note && <span className="block text-xs text-amber-700">{row.note}</span>}
            </td>
            <td className="px-2 py-2.5 text-right text-xs tabular-nums">
              {row.rowCount}
              {row.skipped > 0 && <span className="block text-amber-700">−{row.skipped}</span>}
            </td>
            <td className="px-2 py-2.5 text-right tabular-nums">{ringgit(row.totalAmount)}</td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{row.generatedBy ?? '—'}</td>
          </tr>
        ))}
      </RecordTable>
    </>
  );
}
