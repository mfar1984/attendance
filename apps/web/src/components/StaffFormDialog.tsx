import {
  CITIZENSHIP_VALUES,
  DEVICE_LIMITS,
  LINDUNG_STATUS_VALUES,
  MARITAL_STATUS_VALUES,
  bankAccountSchema,
  dateOfBirthFromMyKad,
  type CitizenshipValue,
  type LabelKey,
  type LindungStatusValue,
  type MaritalStatusValue,
} from '@attendance/shared';
import {
  CircleAlert,
  CircleCheck,
  Clock,
  Loader2,
  ScanFace,
  TriangleAlert,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { z } from 'zod';

import {
  staffApi,
  type DeviceIdentityOutcome,
  type DeviceSyncOutcome,
  type StaffDetail,
  type StaffFormValues,
} from '../lib/api';
import { useAuth } from '../lib/auth';
import { cn } from '../lib/cn';
import { formatDateOnly, type Lookups } from '../lib/operations-api';
import { T, useLabels, type LabelVars } from '../lib/translation';
import { Dialog, DialogFooter, Feedback } from './Dialog';
import { PanelNote } from './RecordPanel';
import { reportRemoval } from './StaffDeactivateDialog';
import { StaffPicker, type PickedStaff } from './StaffPicker';
import { Badge, CheckCard, Field, SelectField } from './ui';

/**
 * Validation mirrors the server's schema.
 *
 * The limits are the terminal's, imported rather than retyped: accepting a longer
 * `employeeNo` here would push the failure all the way to enrolment, after the
 * record already exists.
 */
function buildSchema(t: (key: LabelKey, vars?: LabelVars) => string) {
  return z.object({
    employeeNo: z
      .string()
      .trim()
      .min(1, t('staffForm.error.employeeNo.required'))
      .max(
        DEVICE_LIMITS.employeeNoMaxLength,
        t('staffForm.error.maxChars', { max: DEVICE_LIMITS.employeeNoMaxLength }),
      )
      .regex(/^[A-Za-z0-9._-]+$/, t('staffForm.error.employeeNo.charset')),
    fullName: z
      .string()
      .trim()
      .min(1, t('staffForm.error.fullName.required'))
      .max(
        DEVICE_LIMITS.nameMaxLength,
        t('staffForm.error.maxChars', { max: DEVICE_LIMITS.nameMaxLength }),
      ),
    icNo: z.string().trim().max(20).optional(),
    /*
     * Empty is a real answer here, not a missing one: most of this directory was imported from
     * the terminals, which carry no such field. It is sent as `null` to clear rather than being
     * omitted, so somebody who recorded it in error can take it back out.
     *
     * It matters because `LeaveType.eligibility` restricts maternity leave to women and
     * paternity leave to men, and an application from somebody with no value here is refused.
     */
    gender: z.union([z.null(), z.enum(['male', 'female'])]).optional(),
    phone: z.string().trim().max(20).optional(),
    email: z.union([z.literal(''), z.email(t('staffForm.error.email'))]).optional(),
    /*
     * Held as text in the form and validated here, so a typo shows against the field
     * rather than coming back as a 400 on save. Empty means "no wage recorded", which is
     * a legitimate state — most of this directory was imported from terminals that carry
     * no wage at all.
     */
    basicSalary: z
      .union([
        z.literal(''),
        z.coerce
          .number()
          .positive(t('staffForm.error.basicSalary'))
          .max(1_000_000, t('staffForm.error.basicSalary')),
      ])
      .optional(),
    doorPin: z
      .union([
        z.literal(''),
        z
          .string()
          .regex(/^\d+$/, t('staffForm.error.pin.digits'))
          .min(
            DEVICE_LIMITS.passwordLength.min,
            t('staffForm.error.pin.min', { min: DEVICE_LIMITS.passwordLength.min }),
          )
          .max(
            DEVICE_LIMITS.passwordLength.max,
            t('staffForm.error.pin.max', { max: DEVICE_LIMITS.passwordLength.max }),
          ),
      ])
      .optional(),
  });
}

type FieldErrors = Partial<
  Record<keyof z.infer<ReturnType<typeof buildSchema>>, string>
>;

/**
 * The household PCB reads, the statutory numbers and the bank account, as the boxes hold them.
 *
 * Strings while editing, `''` for "not recorded". All of it is under the `salary` grant, so it is
 * kept apart from `values` and sent only when that grant is held, as the wage is.
 */
interface PayrollText {
  maritalStatus: MaritalStatusValue | '';
  spouseWorking: '' | 'yes' | 'no';
  childrenCount: string;
  epfNo: string;
  socsoNo: string;
  taxNo: string;
  bankName: string;
  /** A new number only. The stored one is never loaded into the form, masked or otherwise. */
  bankAccount: string;
}

const EMPTY_PAYROLL: PayrollText = {
  maritalStatus: '',
  spouseWorking: '',
  childrenCount: '',
  epfNo: '',
  socsoNo: '',
  taxNo: '',
  bankName: '',
  bankAccount: '',
};

type PayrollErrors = Partial<
  Record<'childrenCount' | 'epfNo' | 'socsoNo' | 'taxNo' | 'bankAccount' | 'lindungStatus', string>
>;

/** The checks the server makes on the same fields, so a typo is caught beside its box. */
function checkPayrollText(
  payroll: PayrollText,
  citizenship: CitizenshipValue | '',
  lindungStatus: LindungStatusValue,
  t: (key: LabelKey, vars?: LabelVars) => string,
): PayrollErrors {
  const errors: PayrollErrors = {};
  const children = payroll.childrenCount.trim();
  if (children !== '' && (!/^\d{1,2}$/.test(children) || Number(children) > 30)) {
    errors.childrenCount = t('staffForm.error.childrenCount');
  }
  for (const key of ['epfNo', 'socsoNo', 'taxNo'] as const) {
    const value = payroll[key].trim();
    if (value !== '' && !/^[A-Za-z0-9 -]{1,20}$/.test(value)) {
      errors[key] = t('staffForm.error.statutoryNo');
    }
  }
  if (payroll.bankAccount.trim() !== '' && !bankAccountSchema.safeParse(payroll.bankAccount).success) {
    errors.bankAccount = t('staffForm.error.bankAccount');
  }
  // Refused by the server too: LINDUNG 24 Jam has no opt-out for a foreign worker.
  if (citizenship === 'foreign' && lindungStatus === 'optedOut') {
    errors.lindungStatus = t('staffForm.error.lindungForeign');
  }
  return errors;
}

/** Blank is "not recorded", sent as `null` because the box loaded with the stored value. */
function blankToNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** Today as `YYYY-MM-DD` in the browser's own calendar, for the date of birth's upper bound. */
function todayKey(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function StaffFormDialog({
  staffId,
  lookups,
  reactivate = false,
  prefill,
  onClose,
  onSaved,
}: {
  /** Null creates a new record. */
  staffId: number | null;
  lookups: Lookups | null;
  /**
   * Opened from the directory's reactivate action: the record loads with "active" already ticked,
   * so the one thing that action is for is not left for somebody to find in the form.
   */
  reactivate?: boolean;
  /**
   * What a new record starts with, for a caller that already knows some of it.
   *
   * The terminal reading is the case: a row there is an identifier a unit holds, so the form opens
   * with that identifier as the staff number and that terminal already ticked. It is a starting
   * point and not a decision — the save is the same `POST /api/staff` with somebody filling the
   * rest of the form in, which is why nothing writes a staff row from a reading unattended.
   *
   * Applied only in the initial state and only when `staffId === null`. A record being edited takes
   * its values from the server, and letting a prefill reach that path would overwrite a real row
   * with a terminal's idea of it.
   *
   * `terminal` is the identifier as the unit holds it, and it is **not** the same field as
   * `employeeNo` above even though it starts as its value. The staff number is editable here, and
   * correcting it is the expected move on this path — a terminal adopted from another tool knows
   * people by numbers that are not staff numbers, which is the entire reason that screen exists.
   * So the identifier is sent separately and the enrolment is written under it, rather than
   * following whatever ends up in the field.
   */
  prefill?: {
    employeeNo?: string;
    fullName?: string;
    deviceIds?: number[];
    terminal?: { deviceId: number; deviceEmployeeNo: string; deviceName: string };
  };
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}): ReactNode {
  const editing = staffId !== null;
  /**
   * The identifier the terminal holds, where this form was opened from a reading.
   *
   * Never in `values`: it is not a field anybody edits, and holding it there would invite it to
   * follow the staff number. Dropped for an edit, where the enrolment that already exists is what
   * decides the identifier.
   */
  const terminal = editing ? undefined : prefill?.terminal;

  const [loading, setLoading] = useState(editing);
  const [values, setValues] = useState<StaffFormValues>({
    employeeNo: editing ? '' : (prefill?.employeeNo ?? ''),
    fullName: editing ? '' : (prefill?.fullName ?? ''),
    active: true,
    deviceIds: editing ? [] : (prefill?.deviceIds ?? []),
  });
  // What the record was when it loaded, so the form can say what unticking "active" will do.
  const [wasActive, setWasActive] = useState(true);
  /**
   * The manager, apart from `values` because the picker holds a person rather than an id. Sent only
   * once touched, so saving an unrelated field never re-runs the loop check on an old line.
   */
  const [reportsTo, setReportsTo] = useState<PickedStaff | null>(null);
  const [reportsToTouched, setReportsToTouched] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sync, setSync] = useState<DeviceSyncOutcome[] | null>(null);
  /**
   * Text rather than a number, so a half-typed value is not coerced mid-keystroke.
   *
   * Separate from `values` because `StaffFormValues` is the request payload and the wage
   * goes over the wire as a number or null.
   */
  const [salaryText, setSalaryText] = useState('');
  /**
   * LINDUNG 24 Jam standing, beside the wage and under the same grant.
   *
   * Kept out of `values` for the reason the wage is: it is only sent when the grant is held.
   */
  const [lindungStatus, setLindungStatus] = useState<LindungStatusValue>('participating');
  const [lindungFrom, setLindungFrom] = useState('');
  /**
   * Personal details under plain `edit`. `''` is "not recorded" and is sent as `null`: each box
   * loaded with the stored value, so an emptied one is somebody clearing it.
   *
   * The date of birth is never filled in for anybody. The MyKad date is offered beside the box and
   * only becomes the record when somebody accepts it and saves.
   */
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [citizenship, setCitizenship] = useState<CitizenshipValue | ''>('');
  const [payroll, setPayroll] = useState<PayrollText>(EMPTY_PAYROLL);
  const [payrollErrors, setPayrollErrors] = useState<PayrollErrors>({});
  /** The stored account, masked, so the box can say what leaving it blank keeps. */
  const [bankMasked, setBankMasked] = useState<string | null>(null);
  const [clearBank, setClearBank] = useState(false);
  const { t } = useLabels();
  const { can } = useAuth();
  // Gates the field entirely. The server does not return the wage without this grant, so
  // there would be nothing to show, and a disabled box invites a question with no answer.
  const maySetSalary = can('staff.directory', 'salary');

  useEffect(() => {
    if (staffId === null) return;
    let cancelled = false;

    void (async () => {
      try {
        const detail: StaffDetail = await staffApi.get(staffId);
        if (cancelled) return;
        setWasActive(detail.active);
        setValues({
          employeeNo: detail.employeeNo,
          fullName: detail.fullName,
          ...(detail.icNo !== null ? { icNo: detail.icNo } : {}),
          ...(detail.gender !== null ? { gender: detail.gender } : {}),
          ...(detail.phone !== null ? { phone: detail.phone } : {}),
          ...(detail.email !== null ? { email: detail.email } : {}),
          active: reactivate ? true : detail.active,
          ...(detail.departmentId !== null ? { departmentId: detail.departmentId } : {}),
          ...(detail.locationId !== null ? { locationId: detail.locationId } : {}),
          ...(detail.notes !== null ? { notes: detail.notes } : {}),
          deviceIds: detail.enrolments.map((row) => row.deviceId),
        });
        setReportsTo(detail.reportsTo ? { ...detail.reportsTo, department: null } : null);
        setSalaryText(
          detail.basicSalary === null || detail.basicSalary === undefined
            ? ''
            : String(detail.basicSalary),
        );
        setLindungStatus(detail.lindungStatus ?? 'participating');
        setLindungFrom(detail.lindungStatusFrom ? detail.lindungStatusFrom.slice(0, 10) : '');
        setDateOfBirth(detail.dateOfBirth ? detail.dateOfBirth.slice(0, 10) : '');
        setCitizenship(detail.citizenship ?? '');
        setPayroll({
          maritalStatus: detail.maritalStatus ?? '',
          spouseWorking:
            detail.spouseWorking === true ? 'yes' : detail.spouseWorking === false ? 'no' : '',
          childrenCount:
            detail.childrenCount === null || detail.childrenCount === undefined
              ? ''
              : String(detail.childrenCount),
          epfNo: detail.epfNo ?? '',
          socsoNo: detail.socsoNo ?? '',
          taxNo: detail.taxNo ?? '',
          bankName: detail.bankName ?? '',
          bankAccount: '',
        });
        setBankMasked(detail.bankAccountMasked ?? null);
      } catch (cause) {
        if (!cancelled) {
          setFormError(cause instanceof Error ? cause.message : t('staffForm.error.load'));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [staffId, reactivate, t]);

  function set<K extends keyof StaffFormValues>(key: K, value: StaffFormValues[K]): void {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function setPay<K extends keyof PayrollText>(key: K, value: PayrollText[K]): void {
    setPayroll((current) => ({ ...current, [key]: value }));
  }

  function toggleDevice(deviceId: number): void {
    setValues((current) => ({
      ...current,
      deviceIds: current.deviceIds.includes(deviceId)
        ? current.deviceIds.filter((id) => id !== deviceId)
        : [...current.deviceIds, deviceId],
    }));
  }

  async function submit(): Promise<void> {
    setFormError(null);
    setSync(null);

    const extra = maySetSalary ? checkPayrollText(payroll, citizenship, lindungStatus, t) : {};
    setPayrollErrors(extra);
    const parsed = buildSchema(t).safeParse({ ...values, basicSalary: salaryText.trim() });
    if (!parsed.success) {
      const fields = z.flattenError(parsed.error).fieldErrors as Record<string, string[]>;
      setErrors({
        basicSalary: fields['basicSalary']?.[0],
        employeeNo: fields['employeeNo']?.[0],
        fullName: fields['fullName']?.[0],
        icNo: fields['icNo']?.[0],
        phone: fields['phone']?.[0],
        email: fields['email']?.[0],
        doorPin: fields['doorPin']?.[0],
      });
      return;
    }

    setErrors({});
    if (Object.keys(extra).length > 0) return;
    setBusy(true);

    // Empty optional strings are dropped rather than sent, so a blank field means
    // "not provided" instead of overwriting a stored value with an empty string.
    const payload: StaffFormValues = {
      employeeNo: values.employeeNo.trim(),
      fullName: values.fullName.trim(),
      active: values.active,
      deviceIds: values.deviceIds,
      ...(values.icNo?.trim() ? { icNo: values.icNo.trim() } : {}),
      /*
       * `null` rather than dropped when blank, unlike the fields around it.
       *
       * Those are free text where an empty box and an untouched box are the same intent. This is a
       * three-way control whose first option is "not recorded", so choosing it has to be able to
       * clear a value that is already there — dropping the key would make the option unselectable
       * once anything else had been saved.
       */
      gender: values.gender ?? null,
      ...(values.phone?.trim() ? { phone: values.phone.trim() } : {}),
      ...(values.email?.trim() ? { email: values.email.trim() } : {}),
      ...(values.doorPin?.trim() ? { doorPin: values.doorPin.trim() } : {}),
      ...(values.departmentId !== undefined ? { departmentId: values.departmentId } : {}),
      ...(values.locationId !== undefined ? { locationId: values.locationId } : {}),
      ...(reportsToTouched ? { reportsToId: reportsTo?.id ?? null } : {}),
      ...(values.notes?.trim() ? { notes: values.notes.trim() } : {}),
      dateOfBirth: dateOfBirth === '' ? null : dateOfBirth,
      citizenship: citizenship === '' ? null : citizenship,
      /*
       * Only sent when the grant is held, because the server answers 403 to the key
       * itself. Blank sends `null` on purpose: the field loaded with the stored value, so
       * an empty box is somebody clearing it rather than somebody leaving it untouched.
       */
      ...(maySetSalary
        ? {
            basicSalary: salaryText.trim() === '' ? null : Number(salaryText.trim()),
            lindungStatus,
            // A participating person has no date to keep: the default needs no start.
            lindungStatusFrom:
              lindungStatus === 'participating' || lindungFrom === '' ? null : lindungFrom,
            maritalStatus: payroll.maritalStatus === '' ? null : payroll.maritalStatus,
            // Only asked while married; anything else has no spouse to record.
            spouseWorking:
              payroll.maritalStatus !== 'married' || payroll.spouseWorking === ''
                ? null
                : payroll.spouseWorking === 'yes',
            childrenCount:
              payroll.childrenCount.trim() === '' ? null : Number(payroll.childrenCount.trim()),
            epfNo: blankToNull(payroll.epfNo),
            socsoNo: blankToNull(payroll.socsoNo),
            taxNo: blankToNull(payroll.taxNo),
            bankName: blankToNull(payroll.bankName),
            /*
             * A new number replaces the stored one; a blank box keeps it, because the stored
             * number is never loaded into the form. Clearing is its own button for that reason.
             */
            ...(payroll.bankAccount.trim() !== ''
              ? { bankAccount: payroll.bankAccount.trim() }
              : clearBank
                ? { bankAccount: null }
                : {}),
          }
        : {}),
      /*
       * Sent only while that terminal is still ticked.
       *
       * Unticking it means this person is not being enrolled there, and the route refuses an
       * identifier for a terminal nothing will push to rather than dropping it quietly.
       */
      ...(terminal !== undefined && values.deviceIds.includes(terminal.deviceId)
        ? {
            deviceIdentifiers: [
              { deviceId: terminal.deviceId, deviceEmployeeNo: terminal.deviceEmployeeNo },
            ],
          }
        : {}),
    };

    try {
      if (editing) {
        const result = await staffApi.update(staffId, payload);
        // Switched off here: the server took the person off every terminal, as deactivating does.
        if (wasActive && !payload.active) {
          await onSaved(reportRemoval(t, payload.fullName, result.removal));
          return;
        }
        if (await reportSync(result.sync)) return;
      } else {
        const result = await staffApi.create(payload);
        if (await reportSync(result.sync, result.identities)) return;
      }
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : t('staffForm.error.save'));
    }
    setBusy(false);

    /** True once the dialog has handed off; false while a terminal failure keeps it open. */
    async function reportSync(
      outcomes: DeviceSyncOutcome[],
      identities: DeviceIdentityOutcome[] = [],
    ): Promise<boolean> {
      setSync(outcomes);
      // Kept open on partial success. The record exists but the person cannot use those doors
      // yet, and closing the dialog would hide that.
      if (outcomes.some((row) => !row.ok)) return false;

      /*
        Queued writes do not keep the dialog open, and that is deliberate.

        Nothing failed: the record exists and the command is durably recorded, so on a site whose
        terminals all dial out this is the normal path rather than an exception. Holding the dialog
        there would leave the directory behind it without the row that was just created, which
        reads as the save having failed — one misleading presentation traded for another.

        So the hand-off message carries it instead, as its own sentence naming the terminals that
        have not confirmed. The per-row badge below says the same thing wherever the block is
        still on screen.
      */
      const waiting = outcomes.filter((row) => row.pending === true);
      const confirmed = outcomes.length - waiting.length;
      /*
        Scans that identifier already made, now this person's.

        Claiming a terminal's identifier recovers the scans it made before anybody knew whose it
        was — the same effect the mapping screen's accept has, so it is reported in the same
        sentence. A recompute is what makes those punches count, which is why the label says so.
      */
      const backfilled = identities.reduce((total, row) => total + row.backfilled, 0);

      const lines = [
        confirmed > 0
          ? t('staffForm.saved.enrolled', { name: payload.fullName, count: confirmed })
          : t('staffForm.saved', { name: payload.fullName }),
        ...(waiting.length > 0
          ? [
              t('staffForm.saved.pending', {
                count: waiting.length,
                devices: waiting.map((row) => row.deviceName).join(', '),
              }),
            ]
          : []),
        ...(backfilled > 0 ? [t('mapping.confirmed.backfilled', { count: backfilled })] : []),
      ];

      await onSaved(lines.join(' '));
      return true;
    }
  }

  const titleKey: LabelKey = reactivate
    ? 'staffForm.title.reactivate'
    : editing
      ? 'staffForm.title.edit'
      : 'staffForm.title.create';
  const devices = lookups?.devices ?? [];

  return (
    // Uses the shared modal shell rather than its own. A second hand-rolled shell is
    // how the centring and the rule under the title drifted apart from every other
    // dialog in the first place.
    <Dialog
      title={<T k={titleKey} />}
      titleText={t(titleKey)}
      description={<T k="staffForm.description" />}
      width="2xl"
      onClose={onClose}
    >
      {loading ? (
        <div className="flex min-h-48 items-center justify-center">
          <Loader2 className="size-5 animate-spin text-slate-400" aria-label={t('app.loading')} />
        </div>
      ) : (
        <div className="space-y-4">
          <Feedback error={formError} />

          {/* Identity first: the number the terminals know the person by, then the name. */}
          <div className="grid items-start gap-4 sm:grid-cols-[16rem_1fr]">
            <Field
              label={<T k="staffForm.employeeNo" />}
              value={values.employeeNo}
              onChange={(event) => set('employeeNo', event.target.value)}
              error={errors.employeeNo}
              disabled={editing}
              autoFocus={!editing}
              hint={
                editing ? (
                  <T k="staffForm.employeeNo.locked" />
                ) : terminal !== undefined ? (
                  /*
                    What the save will do with this field, where the two numbers can differ.

                    Opened from a reading, the field starts as the terminal's identifier and the
                    expected move is to replace it with the real staff number. The enrolment is
                    written under the terminal's number either way, so the hint states that rather
                    than asking anybody to leave the field alone.
                  */
                  <T
                    k="staffForm.employeeNo.fromTerminal"
                    vars={{ id: terminal.deviceEmployeeNo, device: terminal.deviceName }}
                  />
                ) : (
                  <T
                    k="staffForm.employeeNo.hint"
                    vars={{ max: DEVICE_LIMITS.employeeNoMaxLength }}
                  />
                )
              }
            />
            <Field
              label={<T k="staffForm.fullName" />}
              value={values.fullName}
              onChange={(event) => set('fullName', event.target.value)}
              error={errors.fullName}
            />
          </div>

          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label={<T k="staffForm.icNo" />}
              value={values.icNo ?? ''}
              onChange={(event) => set('icNo', event.target.value)}
              error={errors.icNo}
            />
            {/*
              Not derived from the NRIC. The last digit does encode sex, but reading it would make
              a leave refusal depend on a number somebody typed, with no way to correct it where
              the digit is wrong or the person holds a passport instead.
            */}
            <SelectField
              label={<T k="staffForm.gender" />}
              value={values.gender ?? ''}
              onChange={(event) => {
                const next = event.target.value;
                set('gender', next === 'male' || next === 'female' ? next : null);
              }}
              hint={<T k="staffForm.gender.hint" />}
            >
              <option value="">{t('staffForm.gender.unset')}</option>
              <option value="male">{t('staffForm.gender.male')}</option>
              <option value="female">{t('staffForm.gender.female')}</option>
            </SelectField>
            <Field
              label={<T k="staffForm.phone" />}
              value={values.phone ?? ''}
              onChange={(event) => set('phone', event.target.value)}
              error={errors.phone}
            />
            <Field
              label={<T k="staffForm.email" />}
              type="email"
              value={values.email ?? ''}
              onChange={(event) => set('email', event.target.value)}
              error={errors.email}
            />
          </div>

          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DateOfBirthField
              value={dateOfBirth}
              icNo={values.icNo}
              onChange={setDateOfBirth}
            />
            <SelectField
              label={<T k="staffForm.citizenship" />}
              value={citizenship}
              onChange={(event) => setCitizenship(event.target.value as CitizenshipValue | '')}
              hint={<T k="staffForm.citizenship.hint" />}
            >
              <option value="">{t('staffForm.notRecorded')}</option>
              {CITIZENSHIP_VALUES.map((value) => (
                <option key={value} value={value}>
                  {t(`staff.citizenship.${value}`)}
                </option>
              ))}
            </SelectField>
          </div>

          <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* "None" is a real answer for both, so it is written out rather than left to a facet. */}
            <SelectField
              label={<T k="staffForm.department" />}
              value={values.departmentId === undefined ? '' : String(values.departmentId)}
              onChange={(event) =>
                set('departmentId', event.target.value ? Number(event.target.value) : undefined)
              }
            >
              <option value="">{t('staffForm.none')}</option>
              {(lookups?.departments ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SelectField>
            <SelectField
              label={<T k="staffForm.location" />}
              value={values.locationId === undefined ? '' : String(values.locationId)}
              onChange={(event) =>
                set('locationId', event.target.value ? Number(event.target.value) : undefined)
              }
            >
              <option value="">{t('staffForm.none')}</option>
              {(lookups?.locations ?? []).map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SelectField>
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-4">
              <span className="block text-sm font-medium text-slate-700">
                <T k="staffForm.reportsTo" />
              </span>
              <StaffPicker
                value={reportsTo}
                onChange={(picked) => {
                  setReportsTo(picked);
                  setReportsToTouched(true);
                }}
                search={async (query) =>
                  (await staffApi.list({ page: 1, pageSize: 20, search: query || undefined, active: true })).rows
                }
                hint={<T k="staffForm.reportsTo.hint" />}
                unavailable={(candidate) => (staffId !== null && candidate.id === staffId ? '—' : undefined)}
              />
            </div>
            <Field
              label={<T k="staffForm.doorPin" />}
              inputMode="numeric"
              value={values.doorPin ?? ''}
              onChange={(event) => set('doorPin', event.target.value.replace(/\D/g, ''))}
              error={errors.doorPin}
              hint={
                // Worth stating plainly: the terminal returns this in cleartext
                // from its own search endpoint, so it must never match a password
                // used anywhere else.
                <T
                  k="staffForm.doorPin.hint"
                  vars={{
                    min: DEVICE_LIMITS.passwordLength.min,
                    max: DEVICE_LIMITS.passwordLength.max,
                  }}
                />
              }
            />
            {maySetSalary && (
              <Field
                label={<T k="staffForm.basicSalary" />}
                type="number"
                inputMode="decimal"
                step="0.01"
                min={0}
                value={salaryText}
                onChange={(event) => setSalaryText(event.target.value)}
                error={errors.basicSalary}
                hint={<T k="staffForm.basicSalary.hint" />}
              />
            )}
          </div>

          {maySetSalary && (
            <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <SelectField
                label={<T k="staffForm.lindungStatus" />}
                value={lindungStatus}
                onChange={(event) => setLindungStatus(event.target.value as LindungStatusValue)}
                hint={
                  payrollErrors.lindungStatus ? (
                    <span className="text-red-600">{payrollErrors.lindungStatus}</span>
                  ) : citizenship === 'foreign' ? (
                    <T k="staffForm.lindungStatus.hint.foreign" />
                  ) : (
                    <T k={`staffForm.lindungStatus.hint.${lindungStatus}`} />
                  )
                }
              >
                {LINDUNG_STATUS_VALUES.map((value) => (
                  <option key={value} value={value}>
                    {t(`staff.lindung.${value}`)}
                  </option>
                ))}
              </SelectField>
              {lindungStatus !== 'participating' && (
                <Field
                  label={<T k="staffForm.lindungStatusFrom" />}
                  type="date"
                  value={lindungFrom}
                  onChange={(event) => setLindungFrom(event.target.value)}
                  hint={<T k={`staffForm.lindungStatusFrom.hint.${lindungStatus}`} />}
                />
              )}
            </div>
          )}

          {/*
            The household PCB reads, the statutory numbers and the bank, under the wage's grant.
            Without it the server sends none of this, so the section is not drawn at all.
          */}
          {maySetSalary && (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium text-slate-700">
                  <T k="staffForm.payroll" />
                </p>
                <p className="text-xs text-slate-500">
                  <T k="staffForm.payroll.hint" />
                </p>
              </div>
              <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <SelectField
                  label={<T k="staffForm.maritalStatus" />}
                  value={payroll.maritalStatus}
                  onChange={(event) =>
                    setPay('maritalStatus', event.target.value as MaritalStatusValue | '')
                  }
                >
                  <option value="">{t('staffForm.notRecorded')}</option>
                  {MARITAL_STATUS_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {t(`staff.marital.${value}`)}
                    </option>
                  ))}
                </SelectField>
                {payroll.maritalStatus === 'married' && (
                  <SelectField
                    label={<T k="staffForm.spouseWorking" />}
                    value={payroll.spouseWorking}
                    onChange={(event) =>
                      setPay('spouseWorking', event.target.value as PayrollText['spouseWorking'])
                    }
                  >
                    <option value="">{t('staffForm.notRecorded')}</option>
                    <option value="yes">{t('staffForm.yes')}</option>
                    <option value="no">{t('staffForm.no')}</option>
                  </SelectField>
                )}
                <Field
                  label={<T k="staffForm.childrenCount" />}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={30}
                  step={1}
                  value={payroll.childrenCount}
                  onChange={(event) => setPay('childrenCount', event.target.value)}
                  error={payrollErrors.childrenCount}
                />
              </div>
              <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field
                  label={<T k="staffForm.epfNo" />}
                  value={payroll.epfNo}
                  onChange={(event) => setPay('epfNo', event.target.value)}
                  error={payrollErrors.epfNo}
                  maxLength={20}
                />
                <Field
                  label={<T k="staffForm.socsoNo" />}
                  value={payroll.socsoNo}
                  onChange={(event) => setPay('socsoNo', event.target.value)}
                  error={payrollErrors.socsoNo}
                  hint={<T k="staffForm.socsoNo.hint" />}
                  maxLength={20}
                />
                <Field
                  label={<T k="staffForm.taxNo" />}
                  value={payroll.taxNo}
                  onChange={(event) => setPay('taxNo', event.target.value)}
                  error={payrollErrors.taxNo}
                  hint={<T k="staffForm.taxNo.hint" />}
                  maxLength={20}
                />
              </div>
              <div className="grid items-start gap-4 sm:grid-cols-2">
                <Field
                  label={<T k="staffForm.bankName" />}
                  value={payroll.bankName}
                  onChange={(event) => setPay('bankName', event.target.value)}
                  maxLength={80}
                />
                <Field
                  label={<T k="staffForm.bankAccount" />}
                  inputMode="numeric"
                  autoComplete="off"
                  value={payroll.bankAccount}
                  placeholder={bankMasked !== null && !clearBank ? bankMasked : ''}
                  onChange={(event) => {
                    setPay('bankAccount', event.target.value);
                    if (event.target.value.trim() !== '') setClearBank(false);
                  }}
                  error={payrollErrors.bankAccount}
                  hint={
                    bankMasked === null ? (
                      <T k="staffForm.bankAccount.hint" />
                    ) : clearBank ? (
                      <>
                        <T k="staffForm.bankAccount.willClear" />{' '}
                        <button
                          type="button"
                          className="font-medium text-sky-700 hover:underline"
                          onClick={() => setClearBank(false)}
                        >
                          <T k="staffForm.bankAccount.keep" />
                        </button>
                      </>
                    ) : (
                      <>
                        <T k="staffForm.bankAccount.stored" vars={{ masked: bankMasked }} />{' '}
                        <button
                          type="button"
                          className="font-medium text-red-700 hover:underline"
                          onClick={() => {
                            setClearBank(true);
                            setPay('bankAccount', '');
                          }}
                        >
                          <T k="staffForm.bankAccount.clear" />
                        </button>
                      </>
                    )
                  }
                />
              </div>
            </div>
          )}

          {/* The terminals this person is written to, one box each. */}
          <div className="space-y-2">
            <div>
              <p className="text-sm font-medium text-slate-700">
                <T k="staffForm.devices" />
              </p>
              <p className="text-xs text-slate-500">
                <T k={values.active ? 'staffForm.devices.hint' : 'staffForm.devices.inactive'} />
              </p>
            </div>
            {devices.length === 0 ? (
              <p className="text-xs text-slate-500">
                <T k="staffForm.devices.none" />
              </p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {devices.map((device) => (
                  <CheckCard
                    key={device.id}
                    checked={values.active && values.deviceIds.includes(device.id)}
                    disabled={!values.active}
                    onChange={() => toggleDevice(device.id)}
                    icon={<ScanFace className="size-4" aria-hidden />}
                    title={device.name}
                  />
                ))}
              </div>
            )}
          </div>

          <div className={cn('space-y-4', (sync === null || sync.length === 0) && 'pb-2')}>
            <CheckCard
              checked={values.active}
              onChange={(checked) => set('active', checked)}
              icon={<UserCheck className="size-4" aria-hidden />}
              title={<T k="staffForm.active" />}
              hint={
                <T
                  k={
                    editing && wasActive && !values.active
                      ? 'staffForm.active.removing'
                      : 'staffForm.active.hint'
                  }
                />
              }
            />

            {editing && wasActive && !values.active && (
              <PanelNote tone="warn" icon={<TriangleAlert className="size-3.5" aria-hidden />}>
                <T
                  k="staff.deactivate.note"
                  vars={{
                    emphasis: (
                      <strong>
                        <T k="staff.deactivate.kept" />
                      </strong>
                    ),
                  }}
                />
              </PanelNote>
            )}
          </div>

          {/*
            Per-terminal results. Shown because a staff record can be saved
            while one door remains unreachable, and that person simply cannot
            get in there until it is retried. The last block when present, so it carries the `pb-2`.
          */}
          {sync !== null && sync.length > 0 && (
            <div className="pb-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="mb-2 text-xs font-medium text-slate-700">
                  <T k="staffForm.sync.heading" />
                </p>
                {/*
                  Three states, not two.

                  `row.ok` alone badged a queued write `berjaya` — the command is recorded here and
                  the terminal has not collected it, so the person cannot scan at that door yet.
                  Amber rather than emerald, and the strip below says what will change it.
                */}
                <ul className="space-y-1.5">
                  {sync.map((row) => (
                    <li key={row.deviceId} className="flex items-start gap-2 text-xs">
                      {!row.ok ? (
                        <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-rose-500" aria-hidden />
                      ) : row.pending === true ? (
                        <Clock className="mt-0.5 size-3.5 shrink-0 text-amber-600" aria-hidden />
                      ) : (
                        <CircleCheck
                          className="mt-0.5 size-3.5 shrink-0 text-emerald-600"
                          aria-hidden
                        />
                      )}
                      <span className="min-w-0">
                        <span className="font-medium text-slate-700">{row.deviceName}</span>{' '}
                        {!row.ok ? (
                          <span className="ml-1.5 text-rose-700">{row.error}</span>
                        ) : row.pending === true ? (
                          <Badge tone="warning" className="uppercase">
                            <T k="app.status.pendingTerminal" />
                          </Badge>
                        ) : (
                          <Badge tone="success" className="uppercase">
                            <T k="staffForm.sync.ok" />
                          </Badge>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>

                {sync.some((row) => row.ok && row.pending === true) && (
                  <PanelNote
                    tone="warn"
                    className="mt-2"
                    icon={<Clock className="size-3.5" aria-hidden />}
                  >
                    <T k="staffForm.sync.pending.note" />
                  </PanelNote>
                )}
              </div>
            </div>
          )}

          <DialogFooter
            onClose={onClose}
            onSubmit={() => void submit()}
            busy={busy}
            disabled={loading}
            // Reads "Tutup" once a terminal has failed: the record was saved, so
            // there is nothing left to cancel.
            closeLabel={
              <T k={sync?.some((row) => !row.ok) === true ? 'dialog.close' : 'dialog.cancel'} />
            }
            submitLabel={
              <T
                k={
                  reactivate
                    ? 'staffForm.submit.reactivate'
                    : editing
                      ? 'dialog.save'
                      : 'staffForm.submit.create'
                }
              />
            }
          />
        </div>
      )}
    </Dialog>
  );
}

/**
 * The date of birth, with the MyKad date offered beside it.
 *
 * Offered, never filled in. The century is a guess (`dateOfBirthFromMyKad`), and the statutory age
 * rules move on this date, so the record is what a person accepted and saved.
 */
function DateOfBirthField({
  value,
  icNo,
  onChange,
}: {
  value: string;
  icNo: string | undefined;
  onChange: (value: string) => void;
}): ReactNode {
  const today = todayKey();
  const suggested = dateOfBirthFromMyKad(icNo, today);
  return (
    <Field
      label={<T k="staffForm.dateOfBirth" />}
      type="date"
      max={today}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      hint={
        suggested !== null && suggested !== value ? (
          <>
            <T k="staffForm.dateOfBirth.suggest" vars={{ date: formatDateOnly(suggested) }} />{' '}
            <button
              type="button"
              className="font-medium text-sky-700 hover:underline"
              onClick={() => onChange(suggested)}
            >
              <T k="staffForm.dateOfBirth.use" />
            </button>
          </>
        ) : (
          <T k="staffForm.dateOfBirth.hint" />
        )
      }
    />
  );
}
