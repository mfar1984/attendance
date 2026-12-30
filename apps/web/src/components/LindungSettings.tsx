import type { LabelKey } from '@attendance/shared';
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  Info,
  Pencil,
  Plus,
  ShieldPlus,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

import { useAuth } from '../lib/auth';
import {
  payrollApi,
  type LindungPayload,
  type LindungPhaseNotice,
  type LindungRate,
  type PeriodStatus,
} from '../lib/payroll-api';
import { T, useLabels } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import {
  PanelBody,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
} from './RecordPanel';
import { Badge, Button, Field } from './ui';

const STATUS_TONE: Record<PeriodStatus, 'warning' | 'info' | 'success' | 'neutral'> = {
  draft: 'warning',
  processing: 'warning',
  approved: 'info',
  paid: 'success',
  closed: 'neutral',
};

const ringgit = (value: number): string =>
  `RM${value.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * The warning that a LINDUNG phase is about to end, or has, with no next rate entered.
 *
 * Shown here and on the payroll periods list. It says what to do and what not to: the next
 * phase's rate is typed in from PERKESO's own announcement, never guessed ahead of it.
 */
export function LindungPhaseNote({ phase }: { phase: LindungPhaseNotice | null }): ReactNode {
  if (phase === null) return null;
  return (
    <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
      <T
        k={phase.state === 'ended' ? 'pay.lindung.phase.ended' : 'pay.lindung.phase.soon'}
        vars={{
          endsOn: phase.endsOn,
          days: Math.abs(phase.daysLeft),
          rate: phase.employeeRate.toFixed(2),
        }}
      />
    </PanelNote>
  );
}

/**
 * LINDUNG 24 Jam on the payroll settings screen: who is charged, at what rate from which month,
 * and which periods went out before this system deducted it.
 *
 * The rates are rows with a starting month, not one setting, because the Act steps the rate on
 * dates it sets and a period takes the rate of its own month. The affected list is read-only on
 * purpose: approved payslips are the record, and the correction is an adjustment in a later
 * period, made by a person from this list.
 */
export function LindungTab({ screen }: { screen: string }): ReactNode {
  const [payload, setPayload] = useState<LindungPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<LindungRate | 'new' | null>(null);
  const [removing, setRemoving] = useState<LindungRate | null>(null);
  /** Periods whose staff lines are open. */
  const [open, setOpen] = useState<Set<number>>(new Set());
  const { t } = useLabels();
  const { can } = useAuth();
  const mayEdit = can(screen, 'edit');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPayload(await payrollApi.lindung());
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('pay.lindung.error.load'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const done = async (message: LabelKey): Promise<void> => {
    setEditing(null);
    setRemoving(null);
    setNotice(t(message));
    await load();
  };

  const rates = payload?.rates ?? [];
  const affected = payload?.affected ?? [];

  return (
    <>
      <PanelSection
        icon={<ShieldPlus className="size-4" aria-hidden />}
        title={<T k="pay.lindung.title" />}
        subtitle={<T k="pay.lindung.subtitle" />}
      />

      <PanelBody className="space-y-3">
        <Feedback error={error} notice={notice} />
        <LindungPhaseNote phase={payload?.phase ?? null} />

        {/* Who is charged, in the order PERKESO states it. Read before the numbers below. */}
        <PanelNote icon={<Info className="size-3.5" aria-hidden />}>
          <span className="block font-medium">
            <T k="pay.lindung.who.heading" />
          </span>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            <li>
              <T k="pay.lindung.who.start" />
            </li>
            <li>
              <T k="pay.lindung.who.foreign" />
            </li>
            <li>
              <T k="pay.lindung.who.local" />
            </li>
            <li>
              <T k="pay.lindung.who.june" />
            </li>
            <li>
              <T k="pay.lindung.who.otherEmployer" />
            </li>
            <li>
              <T k="pay.lindung.who.base" />
            </li>
          </ul>
          <span className="mt-1 block text-slate-500">
            <T k="pay.lindung.who.source" />
          </span>
        </PanelNote>
      </PanelBody>

      <PanelSection
        title={<T k="pay.lindung.rates.title" />}
        subtitle={<T k="pay.lindung.rates.subtitle" />}
        action={
          mayEdit ? (
            <Button variant="ghost" onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="pay.lindung.rates.add" />
            </Button>
          ) : undefined
        }
      />
      <RecordTable
        framed
        loading={loading}
        rowCount={rates.length}
        empty={<T k="pay.lindung.rates.empty" />}
        columns={[
          { header: <T k="pay.lindung.col.from" />, width: 'w-40' },
          { header: <T k="pay.lindung.col.rate" />, width: 'w-32', align: 'right' },
          { header: <T k="pay.lindung.col.ceiling" />, width: 'w-36', align: 'right' },
          { header: <T k="pay.lindung.col.phaseEnd" />, width: 'w-32' },
          { header: <T k="pay.lindung.col.note" /> },
          { header: <span className="sr-only">{t('pay.lindung.col.actions')}</span>, width: 'w-24' },
        ]}
      >
        {rates.map((row) => (
          <tr key={row.id} className="border-b border-slate-100">
            <td className="px-5 py-2 font-medium tabular-nums text-slate-800">{row.effectiveFrom}</td>
            <td className="px-2 py-2 text-right tabular-nums">{`${row.employeeRate.toFixed(2)}%`}</td>
            <td className="px-2 py-2 text-right tabular-nums">{ringgit(row.wageCeiling)}</td>
            <td className="px-2 py-2 tabular-nums text-slate-700">{row.phaseEndsOn ?? '—'}</td>
            <td className="px-2 py-2 text-slate-600">{row.note ?? '—'}</td>
            <td className="px-2 py-2 pr-4">
              {mayEdit && (
                <RowActions>
                  <RowAction
                    icon={<Pencil className="size-4" aria-hidden />}
                    label={t('pay.action.edit')}
                    tone="edit"
                    onClick={() => setEditing(row)}
                  />
                  <RowAction
                    icon={<Trash2 className="size-4" aria-hidden />}
                    label={t('pay.action.remove')}
                    tone="danger"
                    disabled={rates.length <= 1}
                    onClick={() => setRemoving(row)}
                  />
                </RowActions>
              )}
            </td>
          </tr>
        ))}
      </RecordTable>

      <PanelSection
        title={<T k="pay.lindung.affected.title" />}
        subtitle={<T k="pay.lindung.affected.subtitle" />}
      />
      {!loading && affected.length === 0 ? (
        <PanelBody>
          <PanelNote tone="success" icon={<CircleCheck className="size-3.5" aria-hidden />}>
            <T k="pay.lindung.affected.none" />
          </PanelNote>
        </PanelBody>
      ) : (
        <>
          <PanelBody className="pb-0">
            <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
              <T k="pay.lindung.affected.warn" />
            </PanelNote>
          </PanelBody>
          <RecordTable
            framed
            loading={loading}
            rowCount={affected.length}
            empty={<T k="pay.lindung.affected.none" />}
            columns={[
              { header: <T k="pay.lindung.col.period" /> },
              { header: <T k="pay.lindung.col.month" />, width: 'w-28' },
              { header: <T k="pay.lindung.col.status" />, width: 'w-32' },
              { header: <T k="pay.lindung.col.payslips" />, width: 'w-24', align: 'right' },
              { header: <T k="pay.lindung.col.shortfall" />, width: 'w-44', align: 'right' },
            ]}
          >
            {affected.map((row) => (
              <Fragment key={row.id}>
              <tr className="border-b border-slate-100">
                <td className="px-5 py-2">
                  {/* Opens the names and amounts: the adjustment is decided person by person. */}
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-left"
                    aria-expanded={open.has(row.id)}
                    onClick={() =>
                      setOpen((current) => {
                        const next = new Set(current);
                        if (next.has(row.id)) next.delete(row.id);
                        else next.add(row.id);
                        return next;
                      })
                    }
                  >
                    {open.has(row.id) ? (
                      <ChevronDown className="size-4 text-slate-400" aria-hidden />
                    ) : (
                      <ChevronRight className="size-4 text-slate-400" aria-hidden />
                    )}
                    <span className="font-medium text-slate-800">{row.code}</span>
                    <span className="ml-1 text-slate-500">{row.name}</span>
                  </button>
                </td>
                <td className="px-2 py-2 tabular-nums">{row.monthKey}</td>
                <td className="px-2 py-2">
                  <Badge tone={STATUS_TONE[row.status]} className="uppercase">
                    <T k={`pay.status.${row.status}`} />
                  </Badge>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{row.payslipCount}</td>
                <td className="px-2 py-2 pr-5 text-right font-medium tabular-nums">
                  {ringgit(row.estimatedShortfall)}
                </td>
              </tr>
              {open.has(row.id) &&
                row.staff.map((person) => (
                  <tr key={`${String(row.id)}-${person.payslipNo}`} className="border-b border-slate-100 bg-slate-50/60 text-xs">
                    <td className="py-1.5 pr-2 pl-12">
                      <span className="font-medium text-slate-800">{person.fullName}</span>
                      <span className="ml-2 font-mono text-slate-400">{person.employeeNo}</span>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-slate-500" colSpan={2}>
                      {person.payslipNo}
                    </td>
                    <td className="px-2 py-1.5 text-right tabular-nums text-slate-500" title={t('pay.lindung.staff.wages')}>
                      {ringgit(person.contributoryWages)}
                    </td>
                    <td className="px-2 py-1.5 pr-5 text-right tabular-nums text-slate-800">
                      {ringgit(person.amount)}
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </RecordTable>
        </>
      )}

      {editing !== null && (
        <RateDialog
          target={editing === 'new' ? null : editing}
          startMonth={payload?.startMonth ?? '2026-06'}
          onClose={() => setEditing(null)}
          onSaved={() => void done('pay.lindung.saved')}
        />
      )}
      {removing !== null && (
        <RemoveDialog
          target={removing}
          onClose={() => setRemoving(null)}
          onRemoved={() => void done('pay.lindung.removed')}
        />
      )}
    </>
  );
}

function RateDialog({
  target,
  startMonth,
  onClose,
  onSaved,
}: {
  target: LindungRate | null;
  startMonth: string;
  onClose: () => void;
  onSaved: () => void;
}): ReactNode {
  const [month, setMonth] = useState(target?.effectiveFrom ?? '');
  const [rate, setRate] = useState(target === null ? '' : String(target.employeeRate));
  const [ceiling, setCeiling] = useState(target === null ? '6000' : String(target.wageCeiling));
  const [phaseEnd, setPhaseEnd] = useState(target?.phaseEndsOn ?? '');
  const [note, setNote] = useState(target?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();
  const titleKey: LabelKey = target === null ? 'pay.lindung.form.addTitle' : 'pay.lindung.form.editTitle';

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const input = {
      effectiveFrom: month,
      employeeRate: Number(rate),
      wageCeiling: Number(ceiling),
      phaseEndsOn: phaseEnd,
      ...(note.trim() ? { note: note.trim() } : { note: '' }),
    };
    try {
      if (target === null) await payrollApi.createLindungRate(input);
      else await payrollApi.updateLindungRate(target.id, input);
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k={titleKey} />}
      titleText={t(titleKey)}
      description={<T k="pay.lindung.form.description" />}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid items-start gap-4 sm:grid-cols-3">
          <Field
            label={<T k="pay.lindung.form.month" />}
            type="month"
            min={startMonth}
            value={month}
            autoFocus
            onChange={(event) => setMonth(event.target.value)}
            hint={<T k="pay.lindung.form.month.hint" vars={{ month: startMonth }} />}
          />
          <Field
            label={<T k="pay.lindung.form.rate" />}
            type="number"
            inputMode="decimal"
            step="0.01"
            min={0}
            max={10}
            value={rate}
            onChange={(event) => setRate(event.target.value)}
            hint={<T k="pay.lindung.form.rate.hint" />}
          />
          <Field
            label={<T k="pay.lindung.form.ceiling" />}
            type="number"
            inputMode="decimal"
            step="1"
            min={0}
            value={ceiling}
            onChange={(event) => setCeiling(event.target.value)}
          />
        </div>
        <Field
          label={<T k="pay.lindung.form.phaseEnd" />}
          type="date"
          value={phaseEnd}
          onChange={(event) => setPhaseEnd(event.target.value)}
          hint={<T k="pay.lindung.form.phaseEnd.hint" />}
        />
        <Field
          label={<T k="pay.lindung.form.note" />}
          value={note}
          maxLength={255}
          onChange={(event) => setNote(event.target.value)}
          hint={<T k="pay.lindung.form.note.hint" />}
        />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={month === '' || rate.trim() === '' || ceiling.trim() === ''}
          submitLabel={<T k="dialog.save" />}
        />
      </div>
    </Dialog>
  );
}

function RemoveDialog({
  target,
  onClose,
  onRemoved,
}: {
  target: LindungRate;
  onClose: () => void;
  onRemoved: () => void;
}): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { t } = useLabels();

  const remove = async (): Promise<void> => {
    setBusy(true);
    try {
      await payrollApi.removeLindungRate(target.id);
      onRemoved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('app.error.save'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k="pay.lindung.remove.title" />}
      titleText={t('pay.lindung.remove.title')}
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <p className="text-sm text-slate-700">
          <T
            k="pay.lindung.remove.body"
            vars={{ month: target.effectiveFrom, rate: target.employeeRate.toFixed(2) }}
          />
        </p>
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void remove()}
          busy={busy}
          submitLabel={<T k="pay.action.remove" />}
        />
      </div>
    </Dialog>
  );
}
