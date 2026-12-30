/**
 * The rank and salary history section of a person's "Rekod" tab.
 *
 * History only: nothing typed here changes the salary on the staff record or any payslip. The
 * salary columns appear only for a role with the salary permission on the staff directory; the
 * server leaves them out of the answer otherwise.
 */
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../../components/Dialog';
import { PanelBody, PanelNote, PanelSection, RecordTable, RowAction, RowActions } from '../../components/RecordPanel';
import { RemoveDialog } from '../../components/RemoveDialog';
import { Badge, Button, Field, SelectField } from '../../components/ui';
import { useAuth } from '../../lib/auth';
import { formatDateOnly, todayIso } from '../../lib/operations-api';
import { CAREER_KINDS, careerApi, type CareerEntry, type CareerKind } from '../../lib/staff-records-api';
import { T, useLabels } from '../../lib/translation';
import { ringgit } from '../self/shared';
import { useMessage } from './shared';

export function SalaryChange({ change }: { change: { amount: number; percent: number | null } | null | undefined }): ReactNode {
  if (!change || change.amount === 0) return null;
  const up = change.amount > 0;
  return (
    <span className={up ? 'text-emerald-700' : 'text-rose-700'}>
      {up ? '+' : '−'}
      {ringgit(Math.abs(change.amount))}
      {change.percent !== null && ` (${up ? '+' : '−'}${Math.abs(change.percent).toFixed(1)}%)`}
    </span>
  );
}

export function CareerPanel({ staffId }: { staffId: number }): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const [rows, setRows] = useState<CareerEntry[] | null>(null);
  const [current, setCurrent] = useState<{ position: string | null; grade: string | null }>({ position: null, grade: null });
  const [salary, setSalary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<CareerEntry | 'new' | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await careerApi.list(staffId);
      setRows(result.items);
      setCurrent(result.current);
      setSalary(result.salary);
      setError(null);
    } catch (cause) {
      setError(message(cause));
    }
  }, [staffId, message]);

  useEffect(() => {
    void load();
  }, [load]);

  /** An entry with a salary can only be touched by someone who may see salaries. */
  const mayTouch = (row: CareerEntry) => can('staff.records', 'edit') && (!row.hasSalary || salary);

  return (
    <>
      <PanelSection
        title={<T k="staffRec.career.title" />}
        action={
          can('staff.records', 'create') ? (
            <Button variant="ghost" onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="staffRec.career.add" />
            </Button>
          ) : undefined
        }
      />
      <PanelBody className="pb-0">
        <Feedback error={error} notice={notice} />
        {(current.position !== null || current.grade !== null) && (
          <p className="text-sm text-slate-700">
            <T k="staffRec.career.current" />: <span className="font-medium">{[current.position, current.grade].filter(Boolean).join(' · ')}</span>
          </p>
        )}
      </PanelBody>
      <RecordTable
        framed
        loading={rows === null && error === null}
        rowCount={rows?.length ?? 0}
        empty={<T k="staffRec.career.empty" />}
        columns={[
          { header: <T k="staffRec.career.effectiveOn" />, width: 'w-32' },
          { header: <T k="staffRec.career.change" /> },
          ...(salary ? [{ header: <T k="staffRec.career.salary" />, width: 'w-56' }] : []),
          { header: <T k="staffRec.career.recordedBy" />, width: 'w-44' },
          { header: <T k="panel.column.actions" />, width: 'w-20', align: 'right' as const },
        ]}
      >
        {(rows ?? []).map((row) => (
          <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70">
            <td className="px-5 py-2.5 text-xs tabular-nums text-slate-700">{formatDateOnly(row.effectiveOn)}</td>
            <td className="px-2 py-2.5">
              <span className="flex flex-wrap items-center gap-1.5 text-slate-800">
                <T k={`staffRec.career.kind.${row.kind}`} />
                {row.source === 'auto' && (
                  <Badge tone="neutral">
                    <T k="staffRec.career.auto" />
                  </Badge>
                )}
              </span>
              {(row.position || row.grade) && <span className="block text-xs text-slate-600">{[row.position, row.grade].filter(Boolean).join(' · ')}</span>}
              {row.note && <span className="block text-xs text-slate-500">{row.note}</span>}
            </td>
            {salary && (
              <td className="px-2 py-2.5 text-xs tabular-nums text-slate-700">
                {row.basicSalary != null ? ringgit(row.basicSalary) : '—'}
                {row.previousSalary != null && <span className="block text-slate-400">{ringgit(row.previousSalary)} →</span>}
                <span className="block">
                  <SalaryChange change={row.change} />
                </span>
              </td>
            )}
            <td className="px-2 py-2.5 text-xs text-slate-500">{row.createdByLabel}</td>
            <td className="px-2 py-2.5">
              <RowActions>
                {mayTouch(row) && (
                  <RowAction icon={<Pencil className="size-3.5" aria-hidden />} label={t('action.edit')} tone="edit" onClick={() => setEditing(row)} />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <CareerDialog
          staffId={staffId}
          entry={editing === 'new' ? null : editing}
          salary={salary}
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

function CareerDialog({
  staffId,
  entry,
  salary,
  onClose,
  onSaved,
}: {
  staffId: number;
  entry: CareerEntry | null;
  salary: boolean;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const message = useMessage();
  const auto = entry?.source === 'auto';
  const [effectiveOn, setEffectiveOn] = useState(entry?.effectiveOn.slice(0, 10) ?? todayIso());
  const [kind, setKind] = useState<CareerKind>(entry?.kind ?? 'promotion');
  const [position, setPosition] = useState(entry?.position ?? '');
  const [grade, setGrade] = useState(entry?.grade ?? '');
  const [basic, setBasic] = useState(entry?.basicSalary != null ? String(entry.basicSalary) : '');
  const [previous, setPrevious] = useState(entry?.previousSalary != null ? String(entry.previousSalary) : '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const title = t(entry === null ? 'staffRec.career.add' : 'staffRec.career.edit');

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const input = {
        ...(auto ? {} : { effectiveOn }),
        kind,
        position: position.trim() || null,
        grade: grade.trim() || null,
        note: note.trim() || null,
        ...(salary && !auto ? { basicSalary: basic === '' ? null : Number(basic), previousSalary: previous === '' ? null : Number(previous) } : {}),
      };
      if (entry === null) await careerApi.add(staffId, { effectiveOn, ...input });
      else await careerApi.save(entry.id, input);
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
          <T k={auto ? 'staffRec.career.autoHint' : 'staffRec.career.hint'} />
        </PanelNote>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="staffRec.career.effectiveOn" />} type="date" value={effectiveOn} disabled={auto} onChange={(event) => setEffectiveOn(event.target.value)} />
          <SelectField label={<T k="staffRec.career.change" />} value={kind} onChange={(event) => setKind(event.target.value as CareerKind)}>
            {CAREER_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(`staffRec.career.kind.${value}`)}
              </option>
            ))}
          </SelectField>
          <Field label={<T k="staffRec.career.position" />} value={position} maxLength={120} onChange={(event) => setPosition(event.target.value)} />
          <Field label={<T k="staffRec.career.grade" />} value={grade} maxLength={40} onChange={(event) => setGrade(event.target.value)} />
          {salary && (
            <>
              <Field label={<T k="staffRec.career.basicSalary" />} type="number" min={0} step="0.01" value={basic} disabled={auto} onChange={(event) => setBasic(event.target.value)} />
              <Field label={<T k="staffRec.career.previousSalary" />} type="number" min={0} step="0.01" value={previous} disabled={auto} onChange={(event) => setPrevious(event.target.value)} />
            </>
          )}
        </div>
        <Field label={<T k="staffRec.field.note" />} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        <DialogFooter
          onClose={onClose}
          onSubmit={() => void submit()}
          busy={busy}
          disabled={effectiveOn === '' || (position.trim() === '' && grade.trim() === '' && basic === '' && !auto)}
          secondary={
            entry !== null && !auto && can('staff.records', 'delete') ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                <Trash2 className="size-4" aria-hidden />
                <T k="action.delete" />
              </Button>
            ) : undefined
          }
        />
      </div>
      {removing && entry !== null && (
        <RemoveDialog
          title={<T k="staffRec.career.remove" />}
          titleText={t('staffRec.career.remove')}
          description={`${formatDateOnly(entry.effectiveOn)} · ${t(`staffRec.career.kind.${entry.kind}`)}`}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await careerApi.remove(entry.id);
            await onSaved(t('staffRec.notice.removed'));
          }}
        />
      )}
    </Dialog>
  );
}
