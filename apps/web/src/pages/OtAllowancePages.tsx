import type { LabelKey } from '@attendance/shared';
import {
  Calculator,
  CalendarClock,
  Info,
  Lock,
  Moon,
  Pencil,
  Plus,
  Power,
  Soup,
  Sunrise,
  Timer,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  ExpandButton,
  PanelActions,
  PanelBody,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
  SettingsGroup,
  SettingsStack,
} from '../components/RecordPanel';
import { RemoveDialog } from '../components/RemoveDialog';
import { Badge, Button, CheckCard, Field, SelectField, StatTile, TextArea } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatRinggit } from '../lib/claims-api';
import { formatDateOnly } from '../lib/operations-api';
import {
  ALLOWANCE_KINDS,
  hoursText,
  otAllowanceApi,
  ROUND_MODES,
  type AllowanceKind,
  type AllowanceRuleInput,
  type AllowanceRuleRow,
  type AllowanceRulesReply,
  type OtRuleSettings,
  type OtStep,
  type PreviewReply,
  type PreviewRow,
  type RoundMode,
} from '../lib/ot-allowance-api';
import { PERIOD_STATUS_LABELS, payrollApi, type PayrollPeriod } from '../lib/payroll-api';
import { T, useLabels } from '../lib/translation';

/*
 * Overtime counting rules, automatic allowances, and the preview of both before payroll.
 *
 * Three panels mounted as tabs on screens that already exist — overtime settings, allowances and
 * payroll periods — so there is no new sidebar entry and each panel sits behind the permission of
 * the screen it is on. Everything here is OFF until a master switch is turned on, and the preview
 * shows what would happen before anybody turns it on.
 */

const errorText = (cause: unknown, fallback: string): string =>
  cause instanceof Error && cause.message.length > 0 ? cause.message : fallback;

/** A whole number of minutes from a text box; blank is 0. */
const wholeMinutes = (value: string): number => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
};

const signed = (minutes: number): string => (minutes > 0 ? `+${String(minutes)}` : `−${String(Math.abs(minutes))}`);

// ===========================================================================
// Overtime counting rules (OvertimeSettingsPage, `hr.overtime`)
// ===========================================================================

export function OtRulesPanel(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const canEdit = can('hr.overtime', 'configure');
  const [form, setForm] = useState<OtRuleSettings | null>(null);
  // Text, so "1." can be typed on the way to "1.75".
  const [multiplierText, setMultiplierText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const show = useCallback((settings: OtRuleSettings) => {
    setForm(settings);
    setMultiplierText(settings.midnightMultiplier === null ? '' : String(settings.midnightMultiplier));
  }, []);

  const load = useCallback(async () => {
    try {
      show((await otAllowanceApi.otSettings()).settings);
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [t, show]);

  useEffect(() => {
    void load();
  }, [load]);

  const set = <K extends keyof OtRuleSettings>(key: K, value: OtRuleSettings[K]): void => {
    setForm((current) => (current === null ? current : { ...current, [key]: value }));
    setNotice(null);
  };

  const save = async (): Promise<void> => {
    if (form === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const multiplier = Number.parseFloat(multiplierText);
    try {
      show(
        (
          await otAllowanceApi.saveOtSettings({
            ...form,
            midnightMultiplier: Number.isFinite(multiplier) && multiplier > 0 ? multiplier : null,
          })
        ).settings,
      );
      setNotice(t('otAllow.notice.saved'));
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    } finally {
      setBusy(false);
    }
  };

  const minuteField = (key: 'roundBlock' | 'minDailyMinutes' | 'maxDailyMinutes' | 'maxPeriodMinutes' | 'earlyMinMinutes' | 'dinnerMinutes', label: LabelKey, hint?: LabelKey): ReactNode =>
    form === null ? null : (
      <Field
        label={<T k={label} />}
        type="number"
        min={0}
        step={1}
        inputMode="numeric"
        value={String(form[key])}
        disabled={!canEdit || busy}
        onChange={(event) => set(key, wholeMinutes(event.target.value))}
        {...(hint === undefined ? {} : { hint: <T k={hint} /> })}
      />
    );

  return (
    <>
      <PanelBody className="space-y-3 pb-0">
        <Feedback error={error} notice={notice} />
        <PanelNote tone="info" icon={<Info className="size-3.5" aria-hidden />}>
          <p>
            <T k="otAllow.rules.intro" />
          </p>
          <p className="mt-1">
            <T k="otAllow.rules.order" />
          </p>
        </PanelNote>
        {!canEdit && (
          <PanelNote tone="warn" icon={<Lock className="size-3.5" aria-hidden />}>
            <T k="otAllow.readOnly" />
          </PanelNote>
        )}
      </PanelBody>
      {form !== null && (
        <SettingsStack>
          <CheckCard
            checked={form.enabled}
            disabled={!canEdit || busy}
            onChange={(value) => set('enabled', value)}
            icon={<Power className="size-4" aria-hidden />}
            title={<T k="otAllow.master.title" />}
            hint={<T k="otAllow.master.hint" />}
          />

          <SettingsGroup title={<T k="otAllow.section.dinner" />} icon={<Soup className="size-3.5" aria-hidden />}>
            <div className="space-y-3 py-1">
              <CheckCard
                checked={form.dinnerEnabled}
                disabled={!canEdit || busy}
                onChange={(value) => set('dinnerEnabled', value)}
                title={<T k="otAllow.dinner.title" />}
                hint={<T k="otAllow.dinner.hint" />}
              />
              <div className="grid gap-3 sm:grid-cols-3">
                <Field
                  label={<T k="otAllow.dinner.from" />}
                  type="time"
                  value={form.dinnerFrom}
                  disabled={!canEdit || busy}
                  onChange={(event) => set('dinnerFrom', event.target.value)}
                />
                <Field
                  label={<T k="otAllow.dinner.to" />}
                  type="time"
                  value={form.dinnerTo}
                  disabled={!canEdit || busy}
                  onChange={(event) => set('dinnerTo', event.target.value)}
                />
                {minuteField('dinnerMinutes', 'otAllow.dinner.minutes')}
              </div>
            </div>
          </SettingsGroup>

          <SettingsGroup title={<T k="otAllow.section.late" />} icon={<Timer className="size-3.5" aria-hidden />}>
            <div className="py-1">
              <CheckCard
                checked={form.lateOffsetEnabled}
                disabled={!canEdit || busy}
                onChange={(value) => set('lateOffsetEnabled', value)}
                title={<T k="otAllow.late.title" />}
                hint={<T k="otAllow.late.hint" />}
              />
            </div>
          </SettingsGroup>

          <SettingsGroup title={<T k="otAllow.section.limits" />} icon={<CalendarClock className="size-3.5" aria-hidden />}>
            <div className="space-y-2 py-1">
              <div className="grid gap-3 sm:grid-cols-3">
                {minuteField('minDailyMinutes', 'otAllow.limit.minDaily', 'otAllow.limit.minDaily.hint')}
                {minuteField('maxDailyMinutes', 'otAllow.limit.maxDaily')}
                {minuteField('maxPeriodMinutes', 'otAllow.limit.maxPeriod')}
              </div>
              <p className="text-xs text-slate-500">
                <T k="otAllow.limit.max.hint" />
              </p>
            </div>
          </SettingsGroup>

          <SettingsGroup title={<T k="otAllow.section.round" />} icon={<Calculator className="size-3.5" aria-hidden />}>
            <div className="grid gap-3 py-1 sm:grid-cols-2">
              {minuteField('roundBlock', 'otAllow.round.block', 'otAllow.round.block.hint')}
              <SelectField
                label={<T k="otAllow.round.mode" />}
                value={form.roundMode}
                disabled={!canEdit || busy}
                onChange={(event) => set('roundMode', event.target.value as RoundMode)}
              >
                {ROUND_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {t(`otAllow.round.mode.${mode}` as LabelKey)}
                  </option>
                ))}
              </SelectField>
            </div>
          </SettingsGroup>

          <SettingsGroup title={<T k="otAllow.section.midnight" />} icon={<Moon className="size-3.5" aria-hidden />}>
            <div className="space-y-3 py-1">
              <CheckCard
                checked={form.midnightEnabled}
                disabled={!canEdit || busy}
                onChange={(value) => set('midnightEnabled', value)}
                title={<T k="otAllow.midnight.title" />}
                hint={<T k="otAllow.midnight.hint" />}
              />
              <Field
                label={<T k="otAllow.midnight.multiplier" />}
                wrapperClassName="sm:max-w-48"
                inputMode="decimal"
                value={multiplierText}
                disabled={!canEdit || busy}
                onChange={(event) => {
                  setMultiplierText(event.target.value);
                  setNotice(null);
                }}
              />
            </div>
          </SettingsGroup>

          <SettingsGroup title={<T k="otAllow.section.early" />} icon={<Sunrise className="size-3.5" aria-hidden />}>
            <div className="space-y-3 py-1">
              <CheckCard
                checked={form.earlyEnabled}
                disabled={!canEdit || busy}
                onChange={(value) => set('earlyEnabled', value)}
                title={<T k="otAllow.early.title" />}
                hint={<T k="otAllow.early.hint" />}
              />
              <div className="sm:max-w-64">
                {minuteField('earlyMinMinutes', 'otAllow.early.min', 'otAllow.early.min.hint')}
              </div>
            </div>
          </SettingsGroup>
        </SettingsStack>
      )}
      {form !== null && canEdit && (
        <PanelActions>
          <Button onClick={() => void save()} disabled={busy}>
            <T k="dialog.save" />
          </Button>
        </PanelActions>
      )}
    </>
  );
}

// ===========================================================================
// Automatic allowances (AllowancesPage, `hr.allowances`)
// ===========================================================================

const BLANK_RULE: AllowanceRuleInput = {
  code: '',
  name: '',
  kind: 'meal',
  amount: 0,
  shiftId: null,
  minOtMinutes: null,
  onWeekday: true,
  onRestDay: true,
  onHoliday: true,
  epfLiable: true,
  active: false,
  note: null,
};

export function AutoAllowancePanel(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const [data, setData] = useState<AllowanceRulesReply | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<AllowanceRuleRow | 'new' | null>(null);
  const [removing, setRemoving] = useState<AllowanceRuleRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await otAllowanceApi.rules());
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (): Promise<void> => {
    if (data === null) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await otAllowanceApi.setRulesEnabled(!data.enabled);
      setNotice(t('otAllow.notice.switched'));
      await load();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    } finally {
      setBusy(false);
    }
  };

  const condition = (rule: AllowanceRuleRow): ReactNode => {
    if (rule.kind === 'shift') {
      return (
        <span className="space-y-0.5">
          <T k="otAllow.cond.shift" vars={{ shift: rule.shift === null ? '—' : `${rule.shift.code} · ${rule.shift.name}` }} />
          {rule.shiftMissing && (
            <span className="block">
              <Badge tone="danger">
                <T k="otAllow.shiftMissing" />
              </Badge>
            </span>
          )}
        </span>
      );
    }
    if (rule.kind === 'meal') return <T k="otAllow.cond.meal" vars={{ minutes: rule.minOtMinutes ?? 0 }} />;
    return <T k="otAllow.cond.fullAttendance" />;
  };

  const dayTypes = (rule: AllowanceRuleRow): string =>
    [
      rule.onWeekday ? t('otAllow.dayType.weekday') : null,
      rule.onRestDay ? t('otAllow.dayType.restDay') : null,
      rule.onHoliday ? t('otAllow.dayType.holiday') : null,
    ]
      .filter((text) => text !== null)
      .join(', ');

  const rules = data?.rules ?? [];

  return (
    <>
      <PanelBody className="space-y-3 pb-0">
        <Feedback error={error} notice={notice} />
        {data !== null && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <Power className={data.enabled ? 'size-4 text-emerald-600' : 'size-4 text-slate-400'} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <T k="otAllow.auto.master.title" />
                <Badge tone={data.enabled ? 'success' : 'neutral'}>
                  <T k={data.enabled ? 'otAllow.auto.on' : 'otAllow.auto.off'} />
                </Badge>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                <T k="otAllow.auto.master.hint" />
              </p>
            </div>
            {can('hr.allowances', 'edit') && (
              <Button variant="ghost" onClick={() => void toggle()} disabled={busy}>
                <T k={data.enabled ? 'otAllow.auto.turnOff' : 'otAllow.auto.turnOn'} />
              </Button>
            )}
          </div>
        )}
        <PanelNote tone="info" icon={<Info className="size-3.5" aria-hidden />}>
          <T k="otAllow.auto.note" />
        </PanelNote>
      </PanelBody>

      <PanelSection
        title={<T k="otAllow.auto.rules" />}
        action={
          can('hr.allowances', 'create') ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" aria-hidden />
              <T k="otAllow.auto.add" />
            </Button>
          ) : undefined
        }
      />
      <RecordTable
        loading={loading}
        rowCount={rules.length}
        empty={<T k="otAllow.auto.empty" />}
        columns={[
          { header: <T k="otAllow.column.code" /> },
          { header: <T k="otAllow.column.name" /> },
          { header: <T k="otAllow.column.condition" /> },
          { header: <T k="otAllow.column.days" /> },
          { header: <T k="otAllow.column.amount" />, align: 'right' },
          { header: <T k="panel.column.status" /> },
          { header: <T k="panel.column.actions" />, align: 'right' },
        ]}
      >
        {rules.map((rule) => (
          <tr key={rule.id} className="border-b border-slate-100 align-top">
            <td className="px-5 py-2.5 font-mono text-xs text-slate-700">{rule.code}</td>
            <td className="px-2 py-2.5">
              <p className="font-medium text-slate-800">{rule.name}</p>
              <p className="text-xs text-slate-500">
                <T k={`otAllow.kind.${rule.kind}` as LabelKey} />
              </p>
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{condition(rule)}</td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{dayTypes(rule)}</td>
            <td className="px-2 py-2.5 text-right tabular-nums">
              <T
                k={rule.kind === 'fullAttendance' ? 'otAllow.unit.perPeriod' : 'otAllow.unit.perDay'}
                vars={{ amount: formatRinggit(rule.amount) }}
              />
              <p className="text-xs text-slate-500">
                <T k={rule.epfLiable ? 'otAllow.epf.yes' : 'otAllow.epf.no'} />
              </p>
            </td>
            <td className="px-2 py-2.5">
              <Badge tone={rule.active ? 'success' : 'neutral'}>
                <T k={rule.active ? 'app.status.active' : 'otAllow.auto.off'} />
              </Badge>
              {rule.usedOnPayslips > 0 && (
                <p className="mt-1 text-xs text-slate-500">
                  <T k="otAllow.usedOnPayslips" vars={{ count: rule.usedOnPayslips }} />
                </p>
              )}
            </td>
            <td className="px-2 py-2.5">
              <RowActions>
                {can('hr.allowances', 'edit') && (
                  <RowAction
                    icon={<Pencil className="size-4" aria-hidden />}
                    label={t('otAllow.auto.edit')}
                    tone="edit"
                    onClick={() => setEditing(rule)}
                  />
                )}
                {can('hr.allowances', 'delete') && rule.usedOnPayslips === 0 && (
                  <RowAction
                    icon={<Trash2 className="size-4" aria-hidden />}
                    label={t('otAllow.auto.remove')}
                    tone="danger"
                    onClick={() => setRemoving(rule)}
                  />
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>

      {editing !== null && data !== null && (
        <RuleDialog
          rule={editing === 'new' ? null : editing}
          shifts={data.shifts}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice(t('otAllow.notice.ruleSaved'));
            void load();
          }}
        />
      )}
      {removing !== null && (
        <RemoveDialog
          title={<T k="otAllow.auto.remove" />}
          titleText={t('otAllow.auto.remove')}
          description={`${removing.code} · ${removing.name}`}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await otAllowanceApi.removeRule(removing.id);
            setRemoving(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function RuleDialog({
  rule,
  shifts,
  onClose,
  onSaved,
}: {
  rule: AllowanceRuleRow | null;
  shifts: AllowanceRulesReply['shifts'];
  onClose: () => void;
  onSaved: () => void;
}): ReactNode {
  const { t } = useLabels();
  const [form, setForm] = useState<AllowanceRuleInput>(() =>
    rule === null
      ? BLANK_RULE
      : {
          code: rule.code,
          name: rule.name,
          kind: rule.kind,
          amount: rule.amount,
          shiftId: rule.shiftId,
          minOtMinutes: rule.minOtMinutes,
          onWeekday: rule.onWeekday,
          onRestDay: rule.onRestDay,
          onHoliday: rule.onHoliday,
          epfLiable: rule.epfLiable,
          active: rule.active,
          note: rule.note,
        },
  );
  const [amountText, setAmountText] = useState(rule === null ? '' : rule.amount.toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof AllowanceRuleInput>(key: K, value: AllowanceRuleInput[K]): void =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const amount = Number.parseFloat(amountText);
    const input: AllowanceRuleInput = {
      ...form,
      amount: Number.isFinite(amount) ? amount : 0,
      shiftId: form.kind === 'shift' ? form.shiftId : null,
      minOtMinutes: form.kind === 'meal' ? form.minOtMinutes : null,
      note: form.note === null || form.note.trim().length === 0 ? null : form.note.trim(),
    };
    try {
      if (rule === null) await otAllowanceApi.addRule(input);
      else await otAllowanceApi.saveRule(rule.id, input);
      onSaved();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k={rule === null ? 'otAllow.auto.add' : 'otAllow.auto.edit'} />}
      titleText={t(rule === null ? 'otAllow.auto.add' : 'otAllow.auto.edit')}
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={<T k="otAllow.field.code" />}
            value={form.code}
            maxLength={16}
            onChange={(event) => set('code', event.target.value.toUpperCase())}
          />
          <Field
            label={<T k="otAllow.field.name" />}
            value={form.name}
            maxLength={120}
            onChange={(event) => set('name', event.target.value)}
          />
          <SelectField
            label={<T k="otAllow.field.kind" />}
            value={form.kind}
            hint={<T k={`otAllow.kind.${form.kind}.hint` as LabelKey} />}
            onChange={(event) => set('kind', event.target.value as AllowanceKind)}
          >
            {ALLOWANCE_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`otAllow.kind.${kind}` as LabelKey)}
              </option>
            ))}
          </SelectField>
          <Field
            label={<T k="otAllow.field.amount" />}
            type="number"
            min={0}
            step={0.01}
            value={amountText}
            onChange={(event) => setAmountText(event.target.value)}
          />
          {form.kind === 'shift' && (
            <SelectField
              label={<T k="otAllow.field.shift" />}
              value={form.shiftId === null ? '' : String(form.shiftId)}
              onChange={(event) => set('shiftId', event.target.value === '' ? null : Number(event.target.value))}
            >
              <option value="">—</option>
              {shifts
                .filter((shift) => shift.active || shift.id === form.shiftId)
                .map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.code} · {shift.name}
                  </option>
                ))}
            </SelectField>
          )}
          {form.kind === 'meal' && (
            <Field
              label={<T k="otAllow.field.minOt" />}
              type="number"
              min={1}
              step={1}
              value={form.minOtMinutes === null ? '' : String(form.minOtMinutes)}
              onChange={(event) => {
                const value = wholeMinutes(event.target.value);
                set('minOtMinutes', value > 0 ? value : null);
              }}
            />
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-slate-700">
            <T k="otAllow.field.days" />
          </legend>
          <div className="grid gap-2 sm:grid-cols-3">
            <CheckCard checked={form.onWeekday} onChange={(value) => set('onWeekday', value)} title={<T k="otAllow.dayType.weekday" />} />
            <CheckCard checked={form.onRestDay} onChange={(value) => set('onRestDay', value)} title={<T k="otAllow.dayType.restDay" />} />
            <CheckCard checked={form.onHoliday} onChange={(value) => set('onHoliday', value)} title={<T k="otAllow.dayType.holiday" />} />
          </div>
          <p className="text-xs text-slate-500">
            <T k="otAllow.field.days.hint" />
          </p>
        </fieldset>

        <div className="grid gap-2 sm:grid-cols-2">
          <CheckCard
            checked={form.epfLiable}
            onChange={(value) => set('epfLiable', value)}
            title={<T k="otAllow.field.epf" />}
            hint={<T k="otAllow.field.epf.hint" />}
          />
          <CheckCard checked={form.active} onChange={(value) => set('active', value)} title={<T k="otAllow.field.active" />} />
        </div>

        <TextArea
          label={<T k="otAllow.field.note" />}
          value={form.note ?? ''}
          maxLength={500}
          rows={2}
          onChange={(event) => set('note', event.target.value)}
        />
      </div>
      <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} />
    </Dialog>
  );
}

// ===========================================================================
// Preview before payroll (PayrollPeriodsPage, `hr.payrollPeriods`)
// ===========================================================================

export function OtAllowancePreviewPanel(): ReactNode {
  const { t } = useLabels();
  const [periods, setPeriods] = useState<PayrollPeriod[] | null>(null);
  const [periodId, setPeriodId] = useState<number | null>(null);
  const [data, setData] = useState<PreviewReply | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const loadPeriods = useCallback(async () => {
    try {
      const page = await payrollApi.periods();
      setPeriods(page.rows);
      // The newest draft first: that is the one about to be processed.
      const first = page.rows.find((row) => row.status === 'draft') ?? page.rows[0];
      setPeriodId((current) => current ?? first?.id ?? null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [t]);

  const loadPreview = useCallback(
    async (id: number) => {
      setLoading(true);
      try {
        setData(await otAllowanceApi.preview(id));
        setError(null);
      } catch (cause) {
        setData(null);
        setError(errorText(cause, t('app.error.save')));
      } finally {
        setLoading(false);
      }
    },
    [t],
  );

  useEffect(() => {
    void loadPeriods();
  }, [loadPeriods]);

  useEffect(() => {
    if (periodId !== null) void loadPreview(periodId);
  }, [periodId, loadPreview]);

  const stepText = useCallback(
    (step: OtStep): string => {
      const vars: Record<string, string | number> = { ...(step.vars ?? {}), minutes: signed(step.minutes) };
      if (step.code === 'early' || step.code === 'beyondRecord' || step.code === 'noTimes' || step.code === 'midnight' || step.code === 'midnightNotHigher' || step.code === 'rateUnknown') {
        vars.minutes = String(Math.abs(step.minutes));
      }
      return t(`otAllow.step.${step.code}` as LabelKey, vars);
    },
    [t],
  );

  const rows = data?.rows ?? [];

  return (
    <>
      <PanelBody className="space-y-3">
        <Feedback error={error} />
        {periods !== null && periods.length === 0 ? (
          <PanelNote tone="info" icon={<Info className="size-3.5" aria-hidden />}>
            <T k="otAllow.preview.noPeriods" />
          </PanelNote>
        ) : (
          <SelectField
            label={<T k="otAllow.preview.period" />}
            wrapperClassName="sm:max-w-md"
            value={periodId === null ? '' : String(periodId)}
            onChange={(event) => {
              setOpen(null);
              setPeriodId(Number(event.target.value));
            }}
          >
            {(periods ?? []).map((period) => (
              <option key={period.id} value={period.id}>
                {period.code} · {period.name} ({t(PERIOD_STATUS_LABELS[period.status])})
              </option>
            ))}
          </SelectField>
        )}
        <PanelNote tone="info" icon={<Info className="size-3.5" aria-hidden />}>
          <T k="otAllow.preview.intro" />
        </PanelNote>
        {data !== null && (
          <>
            <PanelNote tone={data.applied.overtime ? 'success' : 'info'}>
              <T k={data.applied.overtime ? 'otAllow.preview.ot.on' : 'otAllow.preview.ot.off'} />
            </PanelNote>
            <PanelNote tone={data.applied.allowances ? 'success' : 'info'}>
              <T k={data.applied.allowances ? 'otAllow.preview.allow.on' : 'otAllow.preview.allow.off'} />
            </PanelNote>
            {!data.period.rebuildable && (
              <PanelNote tone="warn" icon={<Lock className="size-3.5" aria-hidden />}>
                <T
                  k="otAllow.preview.locked"
                  vars={{
                    status: t(PERIOD_STATUS_LABELS[data.period.status as keyof typeof PERIOD_STATUS_LABELS] ?? 'pay.status.draft'),
                  }}
                />
              </PanelNote>
            )}
            {data.notFinished && (
              <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <T k="otAllow.preview.notFinished" />
              </PanelNote>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <StatTile label={<T k="otAllow.preview.stat.staff" />} value={String(data.totals.staffCount)} />
              <StatTile label={<T k="otAllow.preview.stat.approved" />} value={formatRinggit(data.totals.approvedAmount)} />
              <StatTile label={<T k="otAllow.preview.stat.counted" />} value={formatRinggit(data.totals.overtimeAmount)} />
              <StatTile label={<T k="otAllow.preview.stat.allowances" />} value={formatRinggit(data.totals.allowanceAmount)} />
              <StatTile
                label={<T k="otAllow.preview.stat.difference" />}
                value={formatRinggit(data.totals.difference)}
                tone={data.totals.difference < 0 ? 'warning' : 'neutral'}
              />
            </div>
          </>
        )}
      </PanelBody>

      <RecordTable
        framed
        loading={loading}
        rowCount={rows.length}
        empty={<T k="otAllow.preview.empty" />}
        columns={[
          { header: <T k="otAllow.column.staff" /> },
          { header: <T k="otAllow.column.approved" />, align: 'right' },
          { header: <T k="otAllow.column.counted" />, align: 'right' },
          { header: <T k="otAllow.column.allowances" />, align: 'right' },
          { header: <T k="otAllow.column.difference" />, align: 'right' },
          { header: '', width: 'w-10' },
        ]}
      >
        {rows.map((row) => (
          <Fragment key={row.staffId}>
            <tr className="border-b border-slate-100 align-top">
              <td className="px-5 py-2.5">
                <p className="font-medium text-slate-800">{row.fullName}</p>
                <p className="text-xs text-slate-500">
                  {row.employeeNo}
                  {row.departmentName !== null && ` · ${row.departmentName}`}
                </p>
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">
                {formatRinggit(row.overtime.approvedAmount)}
                <p className="text-xs text-slate-500">{hoursText(row.overtime.approvedMinutes)}</p>
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">
                {formatRinggit(row.overtime.amount)}
                <p className="text-xs text-slate-500">{hoursText(row.overtime.countedMinutes)}</p>
              </td>
              <td className="px-2 py-2.5 text-right tabular-nums">{formatRinggit(row.allowanceAmount)}</td>
              <td
                className={
                  row.difference < 0
                    ? 'px-2 py-2.5 text-right text-amber-700 tabular-nums'
                    : 'px-2 py-2.5 text-right tabular-nums'
                }
              >
                {formatRinggit(row.difference)}
              </td>
              <td className="px-2 py-2.5 text-right">
                <ExpandButton
                  expanded={open === row.staffId}
                  onClick={() => setOpen((current) => (current === row.staffId ? null : row.staffId))}
                  label={row.fullName}
                />
              </td>
            </tr>
            {open === row.staffId && (
              <tr className="border-b border-slate-100 bg-slate-50/60">
                <td colSpan={6} className="px-5 py-3">
                  <PreviewDetail row={row} stepText={stepText} />
                </td>
              </tr>
            )}
          </Fragment>
        ))}
      </RecordTable>
    </>
  );
}

function PreviewDetail({ row, stepText }: { row: PreviewRow; stepText: (step: OtStep) => string }): ReactNode {
  const { t } = useLabels();

  return (
    <div className="space-y-3 text-sm">
      {row.overtime.days.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-slate-600 uppercase">
            <T k="otAllow.preview.days" />
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-[11px] tracking-wide text-slate-500 uppercase">
                  <th className="px-3 py-1.5 font-medium">
                    <T k="otAllow.column.date" />
                  </th>
                  <th className="px-2 py-1.5 text-right font-medium">
                    <T k="otAllow.column.approved" />
                  </th>
                  <th className="px-2 py-1.5 text-right font-medium">
                    <T k="otAllow.column.counted" />
                  </th>
                  <th className="px-2 py-1.5 font-medium">
                    <T k="otAllow.column.reasons" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {row.overtime.days.map((day) => (
                  <tr key={day.workDate} className="border-b border-slate-100 align-top last:border-0">
                    <td className="px-3 py-1.5 whitespace-nowrap">{formatDateOnly(day.workDate)}</td>
                    <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                      {hoursText(day.approvedMinutes)} · {formatRinggit(day.approvedAmount)}
                    </td>
                    <td className="px-2 py-1.5 text-right whitespace-nowrap tabular-nums">
                      {hoursText(day.countedMinutes)} · {formatRinggit(day.amount)}
                    </td>
                    <td className="px-2 py-1.5 text-slate-600">
                      {day.steps.length === 0 ? (
                        <span className="text-slate-400">
                          <T k="otAllow.preview.noChange" />
                        </span>
                      ) : (
                        <ul className="space-y-0.5">
                          {day.steps.map((step, index) => (
                            <li key={index}>{stepText(step)}</li>
                          ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {row.allowances.length > 0 && (
        <ul className="space-y-0.5">
          {row.allowances.map((line) => (
            <li key={line.ruleId} className="text-slate-700">
              {t('otAllow.preview.allowanceLine', {
                name: line.name,
                count: line.count,
                unit: formatRinggit(line.unitAmount),
                amount: formatRinggit(line.amount),
              })}
              {line.dates.length > 0 && line.kind !== 'fullAttendance' && (
                <span className="ml-1 text-xs text-slate-500">
                  ({line.dates.map((date) => formatDateOnly(date).slice(0, 5)).join(', ')})
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {row.misses.length > 0 && (
        <div>
          <p className="text-xs font-semibold tracking-wide text-slate-600 uppercase">
            <T k="otAllow.preview.misses" />
          </p>
          <ul className="space-y-0.5 text-xs text-slate-600">
            {row.misses.map((miss) => (
              <li key={miss.ruleId}>{t(`otAllow.miss.${miss.reason}` as LabelKey, { name: miss.name, count: miss.count })}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
