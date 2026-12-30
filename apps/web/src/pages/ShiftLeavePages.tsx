/**
 * Shifts and leave (agent 2): flexible hours and automatic shift detection under Jadual Kerja ›
 * Syif, the leave calendar and delegate approvers under Kelulusan › Cuti, and bulk updates under
 * Staf › Senarai Staf. Every screen is a tab of an existing sidebar row.
 */
import { CalendarDays, Clock, Pencil, Plus, Power, Search, Shuffle, Trash2, TriangleAlert, Undo2, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { Dialog, DialogFooter, Feedback } from '../components/Dialog';
import {
  PanelBody,
  PanelCard,
  PanelNote,
  PanelSection,
  RecordTable,
  RowAction,
  RowActions,
  SettingsGroup,
  SettingsStack,
} from '../components/RecordPanel';
import { StaffPicker, type PickedStaff } from '../components/StaffPicker';
import { Badge, Button, CheckCard, Field, SelectField, TextArea } from '../components/ui';
import { useAuth } from '../lib/auth';
import { formatDateOnly, formatTime, lookupsApi, type Lookups } from '../lib/operations-api';
import {
  delegationApi,
  leaveCalendarApi,
  shiftDetectApi,
  shiftRulesApi,
  staffBulkApi,
  type BulkCandidate,
  type BulkChanges,
  type BulkField,
  type BulkOptions,
  type BulkPreview,
  type CalendarSettings,
  type Colleagues,
  type DelegationList,
  type DetectGroup,
  type DetectGroupInput,
  type DetectionList,
  type DetectionRow,
  type FlexiRuleInput,
  type FlexiTrial,
  type LeaveCalendar,
  type MyLeaveCalendar,
  type RulePattern,
  type RulesOverview,
  type StaffRefLite,
} from '../lib/shift-leave-api';
import { T, useLabels } from '../lib/translation';

function errorText(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}

/** `480` → `8j 0m`, for the hours a rule asks for. */
function hoursText(minutes: number): string {
  return `${String(Math.floor(minutes / 60))}j ${String(minutes % 60)}m`;
}

// ===========================================================================
// Jadual Kerja › Syif › Anjal & Auto-Syif
// ===========================================================================

export function ShiftRulesPage(): ReactNode {
  const { t } = useLabels();
  const { can } = useAuth();
  const mayRules = can('schedule.workPatterns', 'view');
  const mayEdit = can('schedule.workPatterns', 'edit');
  const mayRoster = can('schedule.roster', 'view');
  const [data, setData] = useState<RulesOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<RulePattern | null>(null);

  const load = useCallback(async () => {
    if (!mayRules) return;
    try {
      setData(await shiftRulesApi.overview());
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [mayRules, t]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PanelCard title={<T k="shiftLeave.rules.title" />} subtitle={<T k="shiftLeave.rules.subtitle" />}>
      {(error !== null || notice !== null) && (
        <PanelBody className="space-y-3">
          <Feedback error={error} notice={notice} />
        </PanelBody>
      )}
      {mayRules && data !== null && (
        <>
          <SwitchesSection
            key={JSON.stringify(data.settings)}
            data={data}
            mayEdit={mayEdit}
            onSaved={async (message) => {
              setNotice(message);
              await load();
            }}
          />
          <FlexiSection
            data={data}
            mayEdit={mayEdit}
            onEdit={setEditing}
            onChanged={async (message) => {
              setNotice(message);
              await load();
            }}
          />
          <GroupsSection
            data={data}
            mayEdit={mayEdit}
            onChanged={async (message) => {
              setNotice(message);
              await load();
            }}
          />
        </>
      )}
      {mayRoster && <DetectionsSection />}
      {editing !== null && (
        <FlexiDialog
          pattern={editing}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            setNotice(t('shiftLeave.flexi.saved', { name: editing.name }));
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function SwitchesSection({
  data,
  mayEdit,
  onSaved,
}: {
  data: RulesOverview;
  mayEdit: boolean;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [flexi, setFlexi] = useState(data.settings.flexiEnabled);
  const [flexiFrom, setFlexiFrom] = useState(data.settings.flexiFrom ?? '');
  const [auto, setAuto] = useState(data.settings.autoShiftEnabled);
  const [autoFrom, setAutoFrom] = useState(data.settings.autoShiftFrom ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const state = (on: boolean, from: string | null): ReactNode =>
    on ? (
      <Badge tone="success">
        <T k="shiftLeave.switch.on" vars={{ date: formatDateOnly(from) }} />
      </Badge>
    ) : (
      <Badge>
        <T k="shiftLeave.switch.off" />
      </Badge>
    );

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      const unchangedFlexi = flexiFrom === (data.settings.flexiFrom ?? '');
      const unchangedAuto = autoFrom === (data.settings.autoShiftFrom ?? '');
      await shiftRulesApi.saveSwitches({
        flexiEnabled: flexi,
        autoShiftEnabled: auto,
        ...(unchangedFlexi ? {} : { flexiFrom: flexiFrom === '' ? null : flexiFrom }),
        ...(unchangedAuto ? {} : { autoShiftFrom: autoFrom === '' ? null : autoFrom }),
      });
      await onSaved(t('shiftLeave.switch.saved'));
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PanelSection title={<T k="shiftLeave.switch.title" />} icon={<Power className="size-4" aria-hidden />} />
      <SettingsStack>
        <Feedback error={error} />
        <SettingsGroup title={<T k="shiftLeave.switch.flexi" />} action={state(data.settings.flexiEnabled, data.settings.flexiFrom)}>
          <div className="grid gap-3 py-1 sm:grid-cols-[1fr_12rem]">
            <CheckCard
              checked={flexi}
              disabled={!mayEdit}
              onChange={setFlexi}
              title={<T k="shiftLeave.switch.flexi" />}
              hint={<T k="shiftLeave.switch.flexi.hint" />}
            />
            <Field
              label={<T k="shiftLeave.switch.from" />}
              type="date"
              min={data.today}
              disabled={!mayEdit || !flexi}
              value={flexiFrom}
              onChange={(event) => setFlexiFrom(event.target.value)}
              hint={<T k="shiftLeave.switch.fromHint" />}
            />
          </div>
        </SettingsGroup>
        <SettingsGroup title={<T k="shiftLeave.switch.auto" />} action={state(data.settings.autoShiftEnabled, data.settings.autoShiftFrom)}>
          <div className="grid gap-3 py-1 sm:grid-cols-[1fr_12rem]">
            <CheckCard
              checked={auto}
              disabled={!mayEdit}
              onChange={setAuto}
              title={<T k="shiftLeave.switch.auto" />}
              hint={<T k="shiftLeave.switch.auto.hint" />}
            />
            <Field
              label={<T k="shiftLeave.switch.from" />}
              type="date"
              min={data.today}
              disabled={!mayEdit || !auto}
              value={autoFrom}
              onChange={(event) => setAutoFrom(event.target.value)}
              hint={<T k="shiftLeave.switch.fromHint" />}
            />
          </div>
        </SettingsGroup>
        {mayEdit && (
          <div className="flex justify-end">
            <Button onClick={() => void save()} disabled={busy}>
              <T k="shiftLeave.switch.save" />
            </Button>
          </div>
        )}
      </SettingsStack>
    </>
  );
}

function FlexiSection({
  data,
  mayEdit,
  onEdit,
  onChanged,
}: {
  data: RulesOverview;
  mayEdit: boolean;
  onEdit: (pattern: RulePattern) => void;
  onChanged: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <PanelSection
        title={<T k="shiftLeave.flexi.title" />}
        subtitle={<T k="shiftLeave.flexi.subtitle" />}
        icon={<Clock className="size-4" aria-hidden />}
      />
      <PanelBody className="space-y-2">
        <Feedback error={error} />
        <PanelNote>
          <T k="shiftLeave.flexi.how" />
        </PanelNote>
      </PanelBody>
      <RecordTable
        framed
        loading={false}
        rowCount={data.patterns.length}
        empty={<T k="shiftLeave.flexi.empty" />}
        columns={[
          { header: <T k="shiftLeave.flexi.column.pattern" /> },
          { header: <T k="shiftLeave.flexi.column.window" />, width: 'w-32' },
          { header: <T k="shiftLeave.flexi.column.core" />, width: 'w-32' },
          { header: <T k="shiftLeave.flexi.column.required" />, width: 'w-24' },
          { header: <T k="shiftLeave.flexi.column.state" />, width: 'w-40' },
          { header: '', width: 'w-20', align: 'right' },
        ]}
      >
        {data.patterns.map((pattern) => (
          <tr key={pattern.id} className="border-b border-slate-100 align-top">
            <td className="px-5 py-2.5">
              <span className="block font-medium text-slate-800">{pattern.name}</span>
              <span className="font-mono text-xs text-slate-500">
                {pattern.blocks.map((block) => `${block.startTime}–${block.endTime}`).join(', ')}
              </span>
            </td>
            <td className="px-2 py-2.5 font-mono text-xs tabular-nums">
              {pattern.rule ? `${pattern.rule.flexStartFrom}–${pattern.rule.flexStartTo}` : '—'}
            </td>
            <td className="px-2 py-2.5 font-mono text-xs tabular-nums">
              {pattern.rule ? `${pattern.rule.coreStart}–${pattern.rule.coreEnd}` : '—'}
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums">{pattern.rule ? hoursText(pattern.rule.requiredMinutes) : '—'}</td>
            <td className="px-2 py-2.5">
              {!pattern.eligible ? (
                <span className="text-xs text-slate-400">
                  <T k="shiftLeave.flexi.notEligible" />
                </span>
              ) : pattern.rule === null ? (
                <span className="text-xs text-slate-500">
                  <T k="shiftLeave.flexi.none" />
                </span>
              ) : (
                <Badge tone={pattern.rule.enabled ? 'success' : 'neutral'}>
                  <T k={pattern.rule.enabled ? 'shiftLeave.flexi.active' : 'shiftLeave.flexi.inactive'} />
                </Badge>
              )}
            </td>
            <td className="px-2 py-2.5">
              {mayEdit && pattern.eligible && (
                <RowActions>
                  <RowAction icon={<Pencil className="size-4" aria-hidden />} label={t('shiftLeave.flexi.edit')} tone="edit" onClick={() => onEdit(pattern)} />
                  {pattern.rule !== null && (
                    <RowAction
                      icon={<Trash2 className="size-4" aria-hidden />}
                      label={t('shiftLeave.flexi.remove')}
                      tone="danger"
                      onClick={() => {
                        setError(null);
                        shiftRulesApi
                          .removeRule(pattern.id)
                          .then(() => onChanged(t('shiftLeave.flexi.removed')))
                          .catch((cause: unknown) => setError(errorText(cause, t('app.error.save'))));
                      }}
                    />
                  )}
                </RowActions>
              )}
            </td>
          </tr>
        ))}
      </RecordTable>
    </>
  );
}

function FlexiDialog({
  pattern,
  onClose,
  onSaved,
}: {
  pattern: RulePattern;
  onClose: () => void;
  onSaved: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const block = pattern.blocks[0];
  const [input, setInput] = useState<FlexiRuleInput>(() =>
    pattern.rule
      ? {
          enabled: pattern.rule.enabled,
          flexStartFrom: pattern.rule.flexStartFrom,
          flexStartTo: pattern.rule.flexStartTo,
          coreStart: pattern.rule.coreStart,
          coreEnd: pattern.rule.coreEnd,
          requiredMinutes: pattern.rule.requiredMinutes,
        }
      : {
          enabled: false,
          flexStartFrom: block?.startTime ?? '08:00',
          flexStartTo: block?.startTime ?? '08:00',
          coreStart: block?.startTime ?? '08:00',
          coreEnd: block?.endTime ?? '17:00',
          requiredMinutes: 480,
        },
  );
  const [tryIn, setTryIn] = useState(block?.startTime ?? '08:00');
  const [tryOut, setTryOut] = useState(block?.endTime ?? '17:00');
  const [trial, setTrial] = useState<FlexiTrial | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<FlexiRuleInput>) => {
    setInput((current) => ({ ...current, ...patch }));
    setTrial(null);
  };

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await shiftRulesApi.saveRule(pattern.id, input);
      await onSaved();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  const tryIt = async (): Promise<void> => {
    setError(null);
    try {
      setTrial(await shiftRulesApi.tryRule(pattern.id, input, tryIn, tryOut));
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  };

  return (
    <Dialog
      title={<T k="shiftLeave.flexi.dialog.title" vars={{ name: pattern.name }} />}
      titleText={t('shiftLeave.flexi.dialog.title', { name: pattern.name })}
      width="xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <Feedback error={error} />
        <CheckCard
          checked={input.enabled}
          onChange={(enabled) => set({ enabled })}
          title={<T k="shiftLeave.flexi.field.enabled" />}
          hint={<T k="shiftLeave.flexi.field.enabled.hint" />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={<T k="shiftLeave.flexi.field.from" />} type="time" value={input.flexStartFrom} onChange={(event) => set({ flexStartFrom: event.target.value })} />
          <Field label={<T k="shiftLeave.flexi.field.to" />} type="time" value={input.flexStartTo} onChange={(event) => set({ flexStartTo: event.target.value })} />
          <Field label={<T k="shiftLeave.flexi.field.coreStart" />} type="time" value={input.coreStart} onChange={(event) => set({ coreStart: event.target.value })} />
          <Field label={<T k="shiftLeave.flexi.field.coreEnd" />} type="time" value={input.coreEnd} onChange={(event) => set({ coreEnd: event.target.value })} />
        </div>
        <Field
          label={<T k="shiftLeave.flexi.field.required" />}
          type="number"
          min={60}
          max={960}
          value={String(input.requiredMinutes)}
          onChange={(event) => set({ requiredMinutes: Number(event.target.value) })}
          hint={<T k="shiftLeave.flexi.field.required.hint" vars={{ minutes: block?.breakMinutes ?? 0 }} />}
        />
        <PanelNote>
          <T k="shiftLeave.flexi.how" />
        </PanelNote>
        <div className="rounded-lg border border-slate-200 p-3">
          <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label={<T k="shiftLeave.flexi.try.in" />} type="time" value={tryIn} onChange={(event) => setTryIn(event.target.value)} />
            <Field label={<T k="shiftLeave.flexi.try.out" />} type="time" value={tryOut} onChange={(event) => setTryOut(event.target.value)} />
            <Button variant="ghost" onClick={() => void tryIt()}>
              <T k="shiftLeave.flexi.try" />
            </Button>
          </div>
          {trial !== null && (
            <p className="mt-2 text-xs text-slate-700">
              <T
                k="shiftLeave.flexi.try.result"
                vars={{
                  late: trial.lateMinutes,
                  early: trial.earlyLeaveMinutes,
                  ot: trial.overtimeMinutes,
                  worked: trial.workedMinutes,
                  end: trial.expectedEnd ?? '—',
                }}
              />
            </p>
          )}
        </div>
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Detection groups
// ---------------------------------------------------------------------------

function GroupsSection({
  data,
  mayEdit,
  onChanged,
}: {
  data: RulesOverview;
  mayEdit: boolean;
  onChanged: (message: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [editing, setEditing] = useState<DetectGroup | 'new' | null>(null);
  const [members, setMembers] = useState<DetectGroup | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shiftCode = (id: number) => data.shifts.find((shift) => shift.id === id)?.code ?? `#${String(id)}`;

  return (
    <>
      <PanelSection
        title={<T k="shiftLeave.group.title" />}
        subtitle={<T k="shiftLeave.group.subtitle" />}
        icon={<Shuffle className="size-4" aria-hidden />}
        action={
          mayEdit ? (
            <Button onClick={() => setEditing('new')} disabled={data.shifts.length === 0}>
              <Plus className="size-4" aria-hidden />
              <T k="shiftLeave.group.add" />
            </Button>
          ) : undefined
        }
      />
      {error !== null && (
        <PanelBody>
          <Feedback error={error} />
        </PanelBody>
      )}
      <RecordTable
        framed
        loading={false}
        rowCount={data.groups.length}
        empty={<T k={data.shifts.length === 0 ? 'shiftLeave.group.noShifts' : 'shiftLeave.group.empty'} />}
        columns={[
          { header: <T k="shiftLeave.group.column.name" /> },
          { header: <T k="shiftLeave.group.column.shifts" />, width: 'w-48' },
          { header: <T k="shiftLeave.group.column.tolerance" />, width: 'w-28' },
          { header: <T k="shiftLeave.group.column.members" />, width: 'w-24' },
          { header: '', width: 'w-28', align: 'right' },
        ]}
      >
        {data.groups.map((group) => (
          <tr key={group.id} className="border-b border-slate-100">
            <td className="px-5 py-2.5">
              <span className="font-medium text-slate-800">{group.name}</span>
              {!group.active && (
                <Badge className="ml-2">
                  <T k="shiftLeave.group.inactive" />
                </Badge>
              )}
            </td>
            <td className="px-2 py-2.5 font-mono text-xs">{group.shiftIds.map(shiftCode).join(', ')}</td>
            <td className="px-2 py-2.5 text-xs tabular-nums">±{group.toleranceMinutes}m</td>
            <td className="px-2 py-2.5 text-xs tabular-nums">{group.memberCount}</td>
            <td className="px-2 py-2.5">
              <RowActions>
                <RowAction icon={<Users className="size-4" aria-hidden />} label={t('shiftLeave.group.members')} tone="view" onClick={() => setMembers(group)} />
                {mayEdit && (
                  <>
                    <RowAction icon={<Pencil className="size-4" aria-hidden />} label={t('shiftLeave.group.edit')} tone="edit" onClick={() => setEditing(group)} />
                    <RowAction
                      icon={<Trash2 className="size-4" aria-hidden />}
                      label={t('shiftLeave.group.remove')}
                      tone="danger"
                      onClick={() => {
                        setError(null);
                        shiftDetectApi
                          .removeGroup(group.id)
                          .then(() => onChanged(t('shiftLeave.group.removed', { name: group.name })))
                          .catch((cause: unknown) => setError(errorText(cause, t('app.error.save'))));
                      }}
                    />
                  </>
                )}
              </RowActions>
            </td>
          </tr>
        ))}
      </RecordTable>
      {editing !== null && (
        <GroupDialog
          group={editing === 'new' ? null : editing}
          shifts={data.shifts}
          onClose={() => setEditing(null)}
          onSaved={async (name) => {
            setEditing(null);
            await onChanged(t('shiftLeave.group.saved', { name }));
          }}
        />
      )}
      {members !== null && (
        <MembersDialog
          group={members}
          mayEdit={mayEdit}
          onClose={() => setMembers(null)}
          onChanged={() => onChanged(t('shiftLeave.group.membersSaved', { name: members.name }))}
        />
      )}
    </>
  );
}

function GroupDialog({
  group,
  shifts,
  onClose,
  onSaved,
}: {
  group: DetectGroup | null;
  shifts: RulesOverview['shifts'];
  onClose: () => void;
  onSaved: (name: string) => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [input, setInput] = useState<DetectGroupInput>(() => ({
    name: group?.name ?? '',
    toleranceMinutes: group?.toleranceMinutes ?? 90,
    active: group?.active ?? true,
    shiftIds: group?.shiftIds ?? [],
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      if (group === null) await shiftDetectApi.createGroup(input);
      else await shiftDetectApi.updateGroup(group.id, input);
      await onSaved(input.name);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  const title = group === null ? 'shiftLeave.group.add' : 'shiftLeave.group.edit';
  return (
    <Dialog title={<T k={title} />} titleText={t(title)} width="lg" onClose={onClose}>
      <div className="space-y-4">
        <Feedback error={error} />
        <Field label={<T k="shiftLeave.group.column.name" />} value={input.name} maxLength={120} onChange={(event) => setInput({ ...input, name: event.target.value })} />
        <Field
          label={<T k="shiftLeave.group.field.tolerance" />}
          type="number"
          min={15}
          max={240}
          value={String(input.toleranceMinutes)}
          onChange={(event) => setInput({ ...input, toleranceMinutes: Number(event.target.value) })}
          hint={<T k="shiftLeave.group.field.tolerance.hint" />}
        />
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-700">
            <T k="shiftLeave.group.column.shifts" />
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {shifts.map((shift) => (
              <CheckCard
                key={shift.id}
                checked={input.shiftIds.includes(shift.id)}
                disabled={!shift.active}
                onChange={(on) =>
                  setInput({ ...input, shiftIds: on ? [...input.shiftIds, shift.id] : input.shiftIds.filter((id) => id !== shift.id) })
                }
                title={`${shift.code} · ${shift.name}`}
                hint={`${shift.start ?? '—'}–${shift.end ?? '—'}`}
              />
            ))}
          </div>
        </div>
        <CheckCard checked={input.active} onChange={(active) => setInput({ ...input, active })} title={<T k="shiftLeave.group.field.active" />} />
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} />
      </div>
    </Dialog>
  );
}

function MembersDialog({
  group,
  mayEdit,
  onClose,
  onChanged,
}: {
  group: DetectGroup;
  mayEdit: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [members, setMembers] = useState<StaffRefLite[] | null>(null);
  const [picked, setPicked] = useState<PickedStaff | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setMembers((await shiftDetectApi.members(group.id)).members);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [group.id, t]);
  useEffect(() => {
    void load();
  }, [load]);

  const change = async (add: number[], remove: number[]): Promise<void> => {
    setError(null);
    try {
      await shiftDetectApi.setMembers(group.id, add, remove);
      setPicked(null);
      await load();
      await onChanged();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  };

  return (
    <Dialog
      title={<T k="shiftLeave.group.membersOf" vars={{ name: group.name }} />}
      titleText={t('shiftLeave.group.membersOf', { name: group.name })}
      width="lg"
      onClose={onClose}
    >
      <div className="space-y-3">
        <Feedback error={error} />
        {mayEdit && (
          <div className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
            <StaffPicker
              value={picked}
              onChange={setPicked}
              search={(query) => shiftDetectApi.searchStaff(query)}
              hint={<T k="shiftLeave.group.pick.hint" />}
            />
            <Button disabled={picked === null} onClick={() => picked !== null && void change([picked.id], [])}>
              <Plus className="size-4" aria-hidden />
              <T k="shiftLeave.group.pick.add" />
            </Button>
          </div>
        )}
        <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {(members ?? []).map((member) => (
            <li key={member.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">
                <span className="font-medium text-slate-800">{member.fullName}</span>
                <span className="ml-2 font-mono text-xs text-slate-500">{member.employeeNo}</span>
                {member.department !== null && <span className="ml-2 text-xs text-slate-500">{member.department.name}</span>}
              </span>
              {mayEdit && (
                <RowAction icon={<X className="size-4" aria-hidden />} label={t('shiftLeave.group.pick.remove')} tone="danger" onClick={() => void change([], [member.id])} />
              )}
            </li>
          ))}
          {members !== null && members.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-slate-500">
              <T k="shiftLeave.group.noMembers" />
            </li>
          )}
        </ul>
        <DialogFooter onClose={onClose} />
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// What detection chose
// ---------------------------------------------------------------------------

function DetectionsSection(): ReactNode {
  const { t } = useLabels();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [data, setData] = useState<DetectionList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [correcting, setCorrecting] = useState<DetectionRow | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await shiftDetectApi.detections({ from, to, reason }));
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [from, to, reason, t]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <PanelSection title={<T k="shiftLeave.detect.title" />} subtitle={<T k="shiftLeave.detect.subtitle" />} icon={<CalendarDays className="size-4" aria-hidden />} />
      <PanelBody className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label={<T k="shiftLeave.common.from" />} type="date" value={from || (data?.from ?? '')} onChange={(event) => setFrom(event.target.value)} />
          <Field label={<T k="shiftLeave.common.to" />} type="date" value={to || (data?.to ?? '')} onChange={(event) => setTo(event.target.value)} />
          <SelectField label={<T k="shiftLeave.detect.reason" />} value={reason} onChange={(event) => setReason(event.target.value)}>
            <option value="">{t('shiftLeave.common.all')}</option>
            <option value="nearest">{t('shiftLeave.detect.reason.nearest')}</option>
            <option value="outOfTolerance">{t('shiftLeave.detect.reason.outOfTolerance')}</option>
          </SelectField>
        </div>
        <Feedback error={error} notice={notice} />
      </PanelBody>
      <RecordTable
        framed
        loading={data === null}
        rowCount={data?.rows.length ?? 0}
        empty={<T k="shiftLeave.detect.empty" />}
        columns={[
          { header: <T k="shiftLeave.common.date" />, width: 'w-28' },
          { header: <T k="shiftLeave.common.staff" /> },
          { header: <T k="shiftLeave.detect.firstPunch" />, width: 'w-24' },
          { header: <T k="shiftLeave.detect.shift" />, width: 'w-44' },
          { header: <T k="shiftLeave.detect.candidates" />, width: 'w-64' },
          { header: '', width: 'w-16', align: 'right' },
        ]}
      >
        {(data?.rows ?? []).map((row) => (
          <tr key={row.id} className="border-b border-slate-100 align-top">
            <td className="px-5 py-2.5 text-xs tabular-nums">{formatDateOnly(row.workDate)}</td>
            <td className="px-2 py-2.5">
              <span className="block font-medium text-slate-800">{row.staff?.fullName ?? '—'}</span>
              <span className="font-mono text-xs text-slate-500">{row.staff?.employeeNo}</span>
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums">{formatTime(row.firstPunchAt)}</td>
            <td className="px-2 py-2.5 text-xs">
              {row.overrideShift !== null ? (
                <span title={row.overrideNote ?? ''}>
                  <Badge tone="warning">{row.overrideShift.code}</Badge>{' '}
                  <T k="shiftLeave.detect.corrected" vars={{ by: row.overriddenByLabel ?? '—' }} />
                </span>
              ) : row.shift !== null ? (
                <>
                  <Badge tone="success">{row.shift.code}</Badge>{' '}
                  <span className="tabular-nums text-slate-500">({row.diffMinutes !== null && row.diffMinutes > 0 ? '+' : ''}{row.diffMinutes}m)</span>
                </>
              ) : (
                <Badge tone="danger">
                  <T k="shiftLeave.detect.reason.outOfTolerance" />
                </Badge>
              )}
            </td>
            <td className="px-2 py-2.5 font-mono text-[11px] text-slate-500">{row.candidates}</td>
            <td className="px-2 py-2.5">
              {data?.mayCorrect === true && row.overrideShiftId === null && (
                <RowActions>
                  <RowAction icon={<Pencil className="size-4" aria-hidden />} label={t('shiftLeave.detect.correct')} tone="edit" onClick={() => setCorrecting(row)} />
                </RowActions>
              )}
            </td>
          </tr>
        ))}
      </RecordTable>
      {correcting !== null && data !== null && (
        <CorrectDialog
          row={correcting}
          shifts={data.shifts}
          onClose={() => setCorrecting(null)}
          onSaved={async () => {
            setCorrecting(null);
            setNotice(t('shiftLeave.detect.corrected.notice'));
            await load();
          }}
        />
      )}
    </>
  );
}

function CorrectDialog({
  row,
  shifts,
  onClose,
  onSaved,
}: {
  row: DetectionRow;
  shifts: DetectionList['shifts'];
  onClose: () => void;
  onSaved: () => Promise<void>;
}): ReactNode {
  const { t } = useLabels();
  const [shiftId, setShiftId] = useState(String(row.shiftId ?? shifts[0]?.id ?? ''));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await shiftDetectApi.correct(row.id, Number(shiftId), note.trim());
      await onSaved();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={<T k="shiftLeave.detect.correct" />}
      titleText={t('shiftLeave.detect.correct')}
      description={`${row.staff?.fullName ?? ''} · ${formatDateOnly(row.workDate)}`}
      onClose={onClose}
    >
      <div className="space-y-3">
        <Feedback error={error} />
        <SelectField label={<T k="shiftLeave.detect.shift" />} value={shiftId} onChange={(event) => setShiftId(event.target.value)}>
          {shifts.map((shift) => (
            <option key={shift.id} value={shift.id}>
              {shift.code} · {shift.name}
            </option>
          ))}
        </SelectField>
        <TextArea label={<T k="shiftLeave.common.note" />} value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
        <PanelNote tone="warn">
          <T k="shiftLeave.detect.correct.hint" />
        </PanelNote>
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={note.trim().length < 3} />
      </div>
    </Dialog>
  );
}

// ===========================================================================
// Kelulusan › Cuti › Kalendar
// ===========================================================================

function thisMonth(): string {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function isWeekend(day: string): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday === 0 || weekday === 6;
}

export function LeaveCalendarPage(): ReactNode {
  const { t } = useLabels();
  const [month, setMonth] = useState(thisMonth);
  const [departmentId, setDepartmentId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [pending, setPending] = useState(true);
  const [lookups, setLookups] = useState<Lookups | null>(null);
  const [data, setData] = useState<LeaveCalendar | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    lookupsApi.load().then(setLookups).catch(() => setLookups(null));
  }, []);

  const load = useCallback(async () => {
    try {
      setData(
        await leaveCalendarApi.month({
          month,
          departmentId: departmentId ? Number(departmentId) : null,
          locationId: locationId ? Number(locationId) : null,
          pending,
        }),
      );
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [month, departmentId, locationId, pending, t]);
  useEffect(() => {
    void load();
  }, [load]);

  const typeById = useMemo(() => new Map((data?.types ?? []).map((type) => [type.id, type])), [data]);
  const cell = useMemo(() => {
    const map = new Map<string, LeaveCalendar['entries'][number]>();
    for (const entry of data?.entries ?? []) map.set(`${String(entry.staffId)}|${entry.day}`, entry);
    return map;
  }, [data]);

  return (
    <PanelCard title={<T k="shiftLeave.calendar.title" />} subtitle={<T k="shiftLeave.calendar.subtitle" />}>
      <PanelBody className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label={<T k="shiftLeave.calendar.month" />} type="month" value={month} onChange={(event) => setMonth(event.target.value || thisMonth())} />
          <SelectField label={<T k="shiftLeave.common.department" />} value={departmentId} onChange={(event) => setDepartmentId(event.target.value)}>
            <option value="">{t('shiftLeave.common.all')}</option>
            {(lookups?.departments ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={<T k="shiftLeave.common.location" />} value={locationId} onChange={(event) => setLocationId(event.target.value)}>
            <option value="">{t('shiftLeave.common.all')}</option>
            {(lookups?.locations ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <div className="flex items-end">
            <CheckCard checked={pending} onChange={setPending} title={<T k="shiftLeave.calendar.showPending" />} />
          </div>
        </div>
        <Feedback error={error} notice={notice} />
        {data !== null && data.types.some((type) => data.entries.some((entry) => entry.leaveTypeId === type.id)) && (
          <div className="flex flex-wrap gap-2 text-xs">
            {data.types
              .filter((type) => data.entries.some((entry) => entry.leaveTypeId === type.id))
              .map((type) => (
                <span key={type.id} className="inline-flex items-center gap-1">
                  <span className="size-3 rounded-sm" style={{ background: type.colour ?? '#3b82f6' }} aria-hidden />
                  {type.code} · {type.name}
                </span>
              ))}
            <span className="inline-flex items-center gap-1">
              <span className="size-3 rounded-sm border border-dashed border-amber-500 bg-amber-100" aria-hidden />
              <T k="shiftLeave.calendar.pending" />
            </span>
          </div>
        )}
      </PanelBody>
      {data !== null && (
        <div className="overflow-x-auto border-t border-slate-200">
          <table className="min-w-full border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th scope="col" className="sticky left-0 z-10 min-w-48 bg-slate-50 px-3 py-2 text-left font-medium">
                  <T k="shiftLeave.common.staff" />
                </th>
                {data.days.map((day) => (
                  <th key={day} scope="col" className={`w-7 px-0.5 py-2 text-center font-medium tabular-nums ${isWeekend(day) ? 'bg-slate-100' : ''}`}>
                    {Number(day.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.staff.map((person) => (
                <tr key={person.id} className="border-t border-slate-100">
                  <th scope="row" className="sticky left-0 z-10 bg-white px-3 py-1.5 text-left font-normal">
                    <span className="block truncate font-medium text-slate-800">{person.fullName}</span>
                    <span className="text-[11px] text-slate-500">{person.department?.name ?? ''}</span>
                  </th>
                  {data.days.map((day) => {
                    const entry = cell.get(`${String(person.id)}|${day}`);
                    const type = entry?.leaveTypeId == null ? undefined : typeById.get(entry.leaveTypeId);
                    const label = entry === undefined ? '' : `${type?.code ?? t('shiftLeave.calendar.leave')}${entry.half !== null ? ` (${entry.half})` : ''}${entry.status === 'pending' ? ` · ${t('shiftLeave.calendar.pending')}` : ''}`;
                    return (
                      <td key={day} className={`h-8 px-0.5 text-center ${isWeekend(day) ? 'bg-slate-50' : ''}`} title={label}>
                        {entry !== undefined && (
                          <span
                            className={`mx-auto block h-5 rounded-sm text-[10px] leading-5 font-semibold ${entry.status === 'pending' ? 'border border-dashed border-amber-500 bg-amber-100 text-amber-800' : 'text-white'} ${entry.half !== null ? 'w-2.5' : 'w-5'}`}
                            style={entry.status === 'approved' ? { background: type?.colour ?? '#3b82f6' } : undefined}
                            aria-label={label}
                          >
                            {entry.half === null ? (type?.code.slice(0, 1) ?? 'C') : ''}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
              {data.staff.length === 0 && (
                <tr>
                  <td colSpan={data.days.length + 1} className="py-12 text-center text-sm text-slate-500">
                    <T k="shiftLeave.calendar.empty" />
                  </td>
                </tr>
              )}
            </tbody>
            {data.staff.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-medium text-slate-600">
                  <th scope="row" className="sticky left-0 bg-slate-50 px-3 py-1.5 text-left">
                    <T k="shiftLeave.calendar.perDay" />
                  </th>
                  {data.perDay.map((row) => (
                    <td key={row.day} className="px-0.5 py-1.5 text-center tabular-nums">
                      {row.approved + row.pending || ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
      {data !== null && data.mayConfigure && (
        <CalendarSettingsSection
          key={JSON.stringify(data.settings)}
          settings={data.settings}
          onSaved={async () => {
            setNotice(t('shiftLeave.calendar.settings.saved'));
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function CalendarSettingsSection({ settings, onSaved }: { settings: CalendarSettings; onSaved: () => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const [input, setInput] = useState(settings);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await leaveCalendarApi.saveSettings(input);
      await onSaved();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PanelSection title={<T k="shiftLeave.calendar.settings" />} icon={<Power className="size-4" aria-hidden />} />
      <SettingsStack>
        <Feedback error={error} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field
            label={<T k="shiftLeave.calendar.settings.threshold" />}
            type="number"
            min={0}
            max={99}
            value={String(input.clashWarnCount)}
            onChange={(event) => setInput({ ...input, clashWarnCount: Number(event.target.value) })}
            hint={<T k="shiftLeave.calendar.settings.threshold.hint" />}
          />
          <CheckCard
            checked={input.clashIncludePending}
            onChange={(clashIncludePending) => setInput({ ...input, clashIncludePending })}
            title={<T k="shiftLeave.calendar.settings.pending" />}
          />
          <CheckCard
            checked={input.staffCalendarEnabled}
            onChange={(staffCalendarEnabled) => setInput({ ...input, staffCalendarEnabled })}
            title={<T k="shiftLeave.calendar.settings.staff" />}
            hint={<T k="shiftLeave.calendar.settings.staff.hint" />}
          />
        </div>
        <div className="flex justify-end">
          <Button onClick={() => void save()} disabled={busy}>
            <T k="shiftLeave.switch.save" />
          </Button>
        </div>
      </SettingsStack>
    </>
  );
}

// ---------------------------------------------------------------------------
// Who else is away: shown in the leave decision dialog
// ---------------------------------------------------------------------------

export function LeaveColleaguesPanel({ requestId }: { requestId: number }): ReactNode {
  const [data, setData] = useState<Colleagues | null>(null);
  useEffect(() => {
    let live = true;
    leaveCalendarApi
      .colleagues(requestId)
      .then((value) => live && setData(value))
      .catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [requestId]);

  if (data === null || data.department === null) return null;
  if (data.colleagues.length === 0) {
    return (
      <PanelNote>
        <T k="shiftLeave.colleagues.none" vars={{ department: data.department }} />
      </PanelNote>
    );
  }
  return (
    <PanelNote tone={data.warn ? 'warn' : 'info'} icon={data.warn ? <TriangleAlert className="size-3.5" aria-hidden /> : <Users className="size-3.5" aria-hidden />}>
      <p className="font-medium">
        <T k={data.warn ? 'shiftLeave.colleagues.warn' : 'shiftLeave.colleagues.title'} vars={{ count: data.colleagues.length, department: data.department, peak: data.peak }} />
      </p>
      <ul className="mt-1 space-y-0.5">
        {data.colleagues.slice(0, 8).map((person) => (
          <li key={person.id}>
            {person.fullName}
            {person.types.length > 0 && <span className="text-slate-500"> · {person.types.join(', ')}</span>}
            <span className="text-slate-500"> · {person.days.map((day) => `${formatDateOnly(day.day).slice(0, 5)}${day.half !== null ? ` ${day.half}` : ''}`).join(', ')}</span>
            {person.pending && (
              <Badge tone="warning" className="ml-1">
                <T k="shiftLeave.calendar.pending" />
              </Badge>
            )}
          </li>
        ))}
      </ul>
      {data.colleagues.length > 8 && <T k="shiftLeave.colleagues.more" vars={{ count: data.colleagues.length - 8 }} />}
      <p className="mt-1 text-[11px] opacity-80">
        <T k="shiftLeave.colleagues.info" />
      </p>
    </PanelNote>
  );
}

// ---------------------------------------------------------------------------
// Saya: own department, approved leave, "Cuti" only
// ---------------------------------------------------------------------------

export function MyLeaveCalendarPanel(): ReactNode {
  const { t } = useLabels();
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<MyLeaveCalendar | null>(null);
  useEffect(() => {
    let live = true;
    leaveCalendarApi
      .mine(month)
      .then((value) => live && setData(value))
      .catch(() => live && setData(null));
    return () => {
      live = false;
    };
  }, [month]);

  if (data === null || !data.enabled) return null;
  const marked = new Set(data.entries.map((entry) => `${String(entry.staffId)}|${entry.day}`));
  const halfOf = new Map(data.entries.map((entry) => [`${String(entry.staffId)}|${entry.day}`, entry.half]));
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-end gap-3 px-4 pt-4 md:px-5">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-semibold text-slate-800">
            <T k="my.shiftLeave.calendar.title" />
          </h2>
          <p className="text-xs text-slate-500">
            <T k="my.shiftLeave.calendar.subtitle" vars={{ department: data.department ?? '—' }} />
          </p>
        </div>
        <Field label={<T k="shiftLeave.calendar.month" />} type="month" value={month} onChange={(event) => setMonth(event.target.value || thisMonth())} />
      </div>
      <div className="mt-3 overflow-x-auto border-t border-slate-200">
        <table className="min-w-full text-xs">
          <thead>
            <tr className="bg-slate-50 text-slate-500">
              <th scope="col" className="sticky left-0 min-w-40 bg-slate-50 px-3 py-2 text-left font-medium" />
              {data.days.map((day) => (
                <th key={day} scope="col" className={`w-6 py-2 text-center font-medium tabular-nums ${isWeekend(day) ? 'bg-slate-100' : ''}`}>
                  {Number(day.slice(8))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.staff.map((person) => (
              <tr key={person.id} className="border-t border-slate-100">
                <th scope="row" className="sticky left-0 truncate bg-white px-3 py-1.5 text-left font-medium text-slate-700">
                  {person.fullName}
                </th>
                {data.days.map((day) => {
                  const key = `${String(person.id)}|${day}`;
                  return (
                    <td key={day} className={`h-7 text-center ${isWeekend(day) ? 'bg-slate-50' : ''}`}>
                      {marked.has(key) && (
                        <span className="bg-brand-600 mx-auto block h-4 w-4 rounded-sm text-[9px] leading-4 font-semibold text-white" title={t('shiftLeave.calendar.leave')}>
                          {halfOf.get(key) !== null ? '½' : 'C'}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {data.staff.length === 0 && (
              <tr>
                <td colSpan={data.days.length + 1} className="py-8 text-center text-sm text-slate-500">
                  <T k="my.shiftLeave.calendar.empty" />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ===========================================================================
// Kelulusan › Cuti › Pelulus Ganti
// ===========================================================================

const STATUS_TONE = { active: 'success', revoked: 'neutral', expired: 'neutral' } as const;
const STATUS_LABEL = {
  active: 'shiftLeave.delegation.status.active',
  revoked: 'shiftLeave.delegation.status.revoked',
  expired: 'shiftLeave.delegation.status.expired',
} as const;

export function LeaveDelegationPage(): ReactNode {
  const { t } = useLabels();
  const [data, setData] = useState<DelegationList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await delegationApi.list());
      setError(null);
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  }, [t]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <PanelCard title={<T k="shiftLeave.delegation.title" />} subtitle={<T k="shiftLeave.delegation.subtitle" />}>
      <PanelSection
        title={<T k="shiftLeave.delegation.list" />}
        icon={<Users className="size-4" aria-hidden />}
        action={
          data?.mayCreate === true ? (
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-4" aria-hidden />
              <T k="shiftLeave.delegation.add" />
            </Button>
          ) : undefined
        }
      />
      <PanelBody className="space-y-2">
        <Feedback error={error} notice={notice} />
        <PanelNote>
          <T k="shiftLeave.delegation.how" />
        </PanelNote>
      </PanelBody>
      <RecordTable
        framed
        loading={data === null}
        rowCount={data?.rows.length ?? 0}
        empty={<T k="shiftLeave.delegation.empty" />}
        columns={[
          { header: <T k="shiftLeave.delegation.column.who" /> },
          { header: <T k="shiftLeave.delegation.column.period" />, width: 'w-48' },
          { header: <T k="shiftLeave.delegation.column.reason" />, width: 'w-56' },
          { header: <T k="shiftLeave.delegation.column.status" />, width: 'w-36' },
          { header: '', width: 'w-16', align: 'right' },
        ]}
      >
        {(data?.rows ?? []).map((row) => (
          <tr key={row.id} className="border-b border-slate-100 align-top">
            <td className="px-5 py-2.5">
              <span className="font-medium text-slate-800">{row.delegator.label}</span>
              <span className="mx-1.5 text-slate-400">→</span>
              <span className="font-medium text-slate-800">{row.delegate.label}</span>
              {row.createdByLabel !== null && (
                <span className="block text-xs text-slate-500">
                  <T k="shiftLeave.delegation.createdBy" vars={{ name: row.createdByLabel }} />
                </span>
              )}
            </td>
            <td className="px-2 py-2.5 text-xs tabular-nums">
              {formatDateOnly(row.fromDate)} – {formatDateOnly(row.toDate)}
            </td>
            <td className="px-2 py-2.5 text-xs text-slate-600">{row.reason}</td>
            <td className="px-2 py-2.5 text-xs">
              <Badge tone={row.inForce ? 'success' : STATUS_TONE[row.status]}>
                <T k={row.inForce ? 'shiftLeave.delegation.status.inForce' : STATUS_LABEL[row.status]} />
              </Badge>
              {row.decisions > 0 && (
                <span className="mt-0.5 block text-slate-500">
                  <T k="shiftLeave.delegation.decisions" vars={{ count: row.decisions }} />
                </span>
              )}
              {row.revokedByLabel !== null && <span className="mt-0.5 block text-slate-500">{row.revokedByLabel}</span>}
            </td>
            <td className="px-2 py-2.5">
              {row.status === 'active' && (
                <RowActions>
                  <RowAction
                    icon={<Undo2 className="size-4" aria-hidden />}
                    label={t('shiftLeave.delegation.revoke')}
                    tone="danger"
                    onClick={() => {
                      setError(null);
                      delegationApi
                        .revoke(row.id, '')
                        .then(async () => {
                          setNotice(t('shiftLeave.delegation.revoked'));
                          await load();
                        })
                        .catch((cause: unknown) => setError(errorText(cause, t('app.error.save'))));
                    }}
                  />
                </RowActions>
              )}
            </td>
          </tr>
        ))}
      </RecordTable>
      {creating && data !== null && (
        <DelegationDialog
          list={data}
          onClose={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            setNotice(t('shiftLeave.delegation.saved'));
            await load();
          }}
        />
      )}
    </PanelCard>
  );
}

function DelegationDialog({ list, onClose, onSaved }: { list: DelegationList; onClose: () => void; onSaved: () => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const [delegator, setDelegator] = useState<PickedStaff | null>(null);
  const [delegate, setDelegate] = useState<PickedStaff | null>(null);
  const [fromDate, setFromDate] = useState(list.today);
  const [toDate, setToDate] = useState(list.today);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const search = useCallback(
    async (query: string): Promise<PickedStaff[]> =>
      (await delegationApi.candidates(query)).map((row) => ({
        id: row.accountId,
        employeeNo: row.employeeNo ?? '',
        fullName: row.label,
        department: row.department === null ? null : { name: row.department },
      })),
    [],
  );

  const submit = async (): Promise<void> => {
    if (delegate === null) return;
    setBusy(true);
    setError(null);
    try {
      await delegationApi.create({
        ...(delegator !== null ? { delegatorAccountId: delegator.id } : {}),
        delegateAccountId: delegate.id,
        fromDate,
        toDate,
        reason: reason.trim(),
      });
      await onSaved();
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="shiftLeave.delegation.add" />} titleText={t('shiftLeave.delegation.add')} width="lg" onClose={onClose}>
      <div className="space-y-3">
        <Feedback error={error} />
        {list.mayManageOthers && (
          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-700">
              <T k="shiftLeave.delegation.field.delegator" />
            </p>
            <StaffPicker value={delegator} onChange={setDelegator} search={search} hint={<T k="shiftLeave.delegation.field.delegator.hint" />} />
          </div>
        )}
        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-700">
            <T k="shiftLeave.delegation.field.delegate" />
          </p>
          <StaffPicker value={delegate} onChange={setDelegate} search={search} hint={<T k="shiftLeave.delegation.field.delegate.hint" />} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={<T k="shiftLeave.common.from" />} type="date" min={list.today} value={fromDate} onChange={(event) => setFromDate(event.target.value)} />
          <Field label={<T k="shiftLeave.common.to" />} type="date" min={fromDate} value={toDate} onChange={(event) => setToDate(event.target.value)} />
        </div>
        <TextArea label={<T k="shiftLeave.delegation.column.reason" />} value={reason} maxLength={255} onChange={(event) => setReason(event.target.value)} />
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={delegate === null || reason.trim().length < 3} />
      </div>
    </Dialog>
  );
}

// ===========================================================================
// Staf › Senarai Staf › Kemas Kini Pukal
// ===========================================================================

const FIELD_LABEL: Record<BulkField, 'shiftLeave.common.department' | 'shiftLeave.common.location' | 'shiftLeave.bulk.field.pattern' | 'shiftLeave.bulk.field.manager'> = {
  departmentId: 'shiftLeave.common.department',
  locationId: 'shiftLeave.common.location',
  workPatternId: 'shiftLeave.bulk.field.pattern',
  reportsToId: 'shiftLeave.bulk.field.manager',
};

export function StaffBulkPage(): ReactNode {
  const { t } = useLabels();
  const [options, setOptions] = useState<BulkOptions | null>(null);
  const [filter, setFilter] = useState({ q: '', departmentId: '', locationId: '', workPatternId: '' });
  const [list, setList] = useState<{ total: number; limit: number; rows: BulkCandidate[] } | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [use, setUse] = useState<Record<BulkField, boolean>>({ departmentId: false, locationId: false, workPatternId: false, reportsToId: false });
  const [values, setValues] = useState<Record<BulkField, string>>({ departmentId: '', locationId: '', workPatternId: '', reportsToId: '' });
  const [manager, setManager] = useState<PickedStaff | null>(null);
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    staffBulkApi
      .options()
      .then(setOptions)
      .catch((cause: unknown) => setError(errorText(cause, t('app.error.save'))));
  }, [t]);

  const search = async (): Promise<void> => {
    setError(null);
    setPreview(null);
    try {
      const result = await staffBulkApi.candidates({
        q: filter.q,
        departmentId: filter.departmentId ? Number(filter.departmentId) : null,
        locationId: filter.locationId ? Number(filter.locationId) : null,
        workPatternId: filter.workPatternId ? Number(filter.workPatternId) : null,
      });
      setList(result);
      setSelected(new Set(result.rows.map((row) => row.id)));
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  };

  const changes = (): BulkChanges => {
    const out: BulkChanges = {};
    for (const field of ['departmentId', 'locationId', 'workPatternId'] as const) {
      if (use[field]) out[field] = values[field] === '' ? null : Number(values[field]);
    }
    if (use.reportsToId) out.reportsToId = manager?.id ?? null;
    return out;
  };

  const runPreview = async (): Promise<void> => {
    setError(null);
    setNotice(null);
    try {
      setPreview(await staffBulkApi.preview([...selected], changes()));
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
    }
  };

  const managerSearch = useCallback(
    async (query: string): Promise<PickedStaff[]> =>
      (await staffBulkApi.candidates({ q: query, departmentId: null, locationId: null, workPatternId: null })).rows.slice(0, 20),
    [],
  );

  const choice = (field: 'departmentId' | 'locationId' | 'workPatternId', rows: Array<{ id: number; name: string }>, allowNone: boolean) => (
    <SelectField
      label={<T k={FIELD_LABEL[field]} />}
      value={values[field]}
      disabled={!use[field]}
      onChange={(event) => {
        setValues({ ...values, [field]: event.target.value });
        setPreview(null);
      }}
    >
      {allowNone && <option value="">{t('shiftLeave.bulk.none')}</option>}
      {!allowNone && <option value="" disabled>{t('shiftLeave.bulk.choose')}</option>}
      {rows.map((row) => (
        <option key={row.id} value={row.id}>
          {row.name}
        </option>
      ))}
    </SelectField>
  );

  return (
    <PanelCard title={<T k="shiftLeave.bulk.title" />} subtitle={<T k="shiftLeave.bulk.subtitle" />}>
      <PanelSection title={<T k="shiftLeave.bulk.step.select" />} icon={<Search className="size-4" aria-hidden />} />
      <PanelBody className="space-y-3">
        <Feedback error={error} notice={notice} />
        <div className="grid items-end gap-3 sm:grid-cols-5">
          <Field label={<T k="shiftLeave.bulk.search" />} value={filter.q} onChange={(event) => setFilter({ ...filter, q: event.target.value })} />
          <SelectField label={<T k="shiftLeave.common.department" />} value={filter.departmentId} onChange={(event) => setFilter({ ...filter, departmentId: event.target.value })}>
            <option value="">{t('shiftLeave.common.all')}</option>
            {(options?.departments ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={<T k="shiftLeave.common.location" />} value={filter.locationId} onChange={(event) => setFilter({ ...filter, locationId: event.target.value })}>
            <option value="">{t('shiftLeave.common.all')}</option>
            {(options?.locations ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={<T k="shiftLeave.bulk.field.pattern" />} value={filter.workPatternId} onChange={(event) => setFilter({ ...filter, workPatternId: event.target.value })}>
            <option value="">{t('shiftLeave.common.all')}</option>
            {(options?.workPatterns ?? []).map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </SelectField>
          <Button variant="ghost" onClick={() => void search()}>
            <Search className="size-4" aria-hidden />
            <T k="shiftLeave.bulk.find" />
          </Button>
        </div>
        {list !== null && (
          <p className="text-xs text-slate-500">
            <T k="shiftLeave.bulk.found" vars={{ shown: list.rows.length, total: list.total, selected: selected.size }} />
            {list.total > list.limit && (
              <>
                {' '}
                <T k="shiftLeave.bulk.limit" vars={{ limit: list.limit }} />
              </>
            )}
          </p>
        )}
      </PanelBody>
      {list !== null && (
        <div className="max-h-80 overflow-y-auto border-t border-slate-200">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-[11px] tracking-wide text-slate-500 uppercase">
              <tr>
                <th scope="col" className="w-10 px-5 py-2">
                  <input
                    type="checkbox"
                    aria-label={t('shiftLeave.bulk.selectAll')}
                    checked={selected.size === list.rows.length && list.rows.length > 0}
                    onChange={(event) => {
                      setSelected(event.target.checked ? new Set(list.rows.map((row) => row.id)) : new Set());
                      setPreview(null);
                    }}
                  />
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  <T k="shiftLeave.common.staff" />
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  <T k="shiftLeave.common.department" />
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  <T k="shiftLeave.common.location" />
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  <T k="shiftLeave.bulk.field.pattern" />
                </th>
                <th scope="col" className="px-2 py-2 font-medium">
                  <T k="shiftLeave.bulk.field.manager" />
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="px-5 py-1.5">
                    <input
                      type="checkbox"
                      aria-label={row.fullName}
                      checked={selected.has(row.id)}
                      onChange={(event) => {
                        const next = new Set(selected);
                        if (event.target.checked) next.add(row.id);
                        else next.delete(row.id);
                        setSelected(next);
                        setPreview(null);
                      }}
                    />
                  </td>
                  <td className="px-2 py-1.5">
                    <span className="font-medium text-slate-800">{row.fullName}</span>
                    <span className="ml-2 font-mono text-xs text-slate-500">{row.employeeNo}</span>
                  </td>
                  <td className="px-2 py-1.5 text-xs">{row.department?.name ?? '—'}</td>
                  <td className="px-2 py-1.5 text-xs">{row.location?.name ?? '—'}</td>
                  <td className="px-2 py-1.5 text-xs">{row.workPattern?.name ?? '—'}</td>
                  <td className="px-2 py-1.5 text-xs">{row.reportsTo?.fullName ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {options?.mayEdit === true && (
        <>
          <PanelSection title={<T k="shiftLeave.bulk.step.change" />} icon={<Pencil className="size-4" aria-hidden />} />
          <SettingsStack>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['departmentId', 'locationId', 'workPatternId', 'reportsToId'] as const).map((field) => (
                <div key={field} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                  <CheckCard
                    checked={use[field]}
                    disabled={field === 'workPatternId' && !options.mayChangePattern}
                    onChange={(on) => {
                      setUse({ ...use, [field]: on });
                      setPreview(null);
                    }}
                    title={<T k="shiftLeave.bulk.change" vars={{ field: t(FIELD_LABEL[field]) }} />}
                    hint={field === 'workPatternId' && !options.mayChangePattern ? <T k="shiftLeave.bulk.patternNeedsRoster" /> : undefined}
                  />
                  {field === 'departmentId' && choice('departmentId', options.departments, true)}
                  {field === 'locationId' && choice('locationId', options.locations, true)}
                  {field === 'workPatternId' && choice('workPatternId', options.workPatterns, false)}
                  {field === 'reportsToId' && use.reportsToId && (
                    <StaffPicker
                      value={manager}
                      onChange={(value) => {
                        setManager(value);
                        setPreview(null);
                      }}
                      search={managerSearch}
                      hint={<T k="shiftLeave.bulk.manager.hint" />}
                    />
                  )}
                </div>
              ))}
            </div>
            <PanelNote tone="warn">
              <T k="shiftLeave.bulk.warning" />
            </PanelNote>
            <div className="flex justify-end">
              <Button
                variant="ghost"
                disabled={selected.size === 0 || !Object.values(use).some(Boolean)}
                onClick={() => void runPreview()}
              >
                <T k="shiftLeave.bulk.preview" />
              </Button>
            </div>
          </SettingsStack>
        </>
      )}

      {preview !== null && (
        <>
          <PanelSection
            title={<T k="shiftLeave.bulk.step.preview" />}
            subtitle={<T k="shiftLeave.bulk.preview.summary" vars={{ changed: preview.rows.length, unchanged: preview.unchanged }} />}
            action={
              <Button disabled={preview.rows.length === 0 || preview.refusals.length > 0} onClick={() => setConfirming(true)}>
                <T k="shiftLeave.bulk.confirm" />
              </Button>
            }
          />
          {preview.refusals.length > 0 && (
            <PanelBody>
              <PanelNote tone="danger">
                <ul className="list-disc pl-4">
                  {preview.refusals.map((row, index) => (
                    <li key={index}>{row.message}</li>
                  ))}
                </ul>
              </PanelNote>
            </PanelBody>
          )}
          <RecordTable
            framed
            loading={false}
            rowCount={preview.rows.length}
            empty={<T k="shiftLeave.bulk.preview.nothing" />}
            columns={[{ header: <T k="shiftLeave.common.staff" /> }, { header: <T k="shiftLeave.bulk.preview.change" /> }]}
          >
            {preview.rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-100 align-top">
                <td className="px-5 py-2">
                  <span className="font-medium text-slate-800">{row.fullName}</span>
                  <span className="ml-2 font-mono text-xs text-slate-500">{row.employeeNo}</span>
                </td>
                <td className="px-2 py-2 text-xs">
                  {row.changed.map((field) => (
                    <span key={field} className="block">
                      <span className="text-slate-500">{t(FIELD_LABEL[field])}:</span> {row.beforeNames[field] ?? '—'} → <strong>{row.afterNames[field] ?? '—'}</strong>
                    </span>
                  ))}
                </td>
              </tr>
            ))}
          </RecordTable>
        </>
      )}

      {confirming && preview !== null && (
        <BulkConfirmDialog
          count={preview.rows.length}
          onClose={() => setConfirming(false)}
          onConfirm={async (reason) => {
            const result = await staffBulkApi.apply([...selected], changes(), preview.hash, reason);
            setConfirming(false);
            setPreview(null);
            setNotice(t('shiftLeave.bulk.done', { count: result.updated }));
            await search();
          }}
        />
      )}
    </PanelCard>
  );
}

function BulkConfirmDialog({ count, onClose, onConfirm }: { count: number; onClose: () => void; onConfirm: (reason: string) => Promise<void> }): ReactNode {
  const { t } = useLabels();
  const [reason, setReason] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
    } catch (cause) {
      setError(errorText(cause, t('app.error.save')));
      setBusy(false);
    }
  };

  return (
    <Dialog title={<T k="shiftLeave.bulk.confirm" />} titleText={t('shiftLeave.bulk.confirm')} onClose={onClose}>
      <div className="space-y-3">
        <Feedback error={error} />
        <TextArea label={<T k="shiftLeave.bulk.reason" />} value={reason} maxLength={255} onChange={(event) => setReason(event.target.value)} />
        <CheckCard checked={sure} onChange={setSure} title={<T k="shiftLeave.bulk.sure" vars={{ count }} />} />
        <DialogFooter onClose={onClose} onSubmit={() => void submit()} busy={busy} disabled={!sure || reason.trim().length < 3} />
      </div>
    </Dialog>
  );
}
