/** What the list of tenants, a new tenant and one tenant's own page share. */
import type { LabelKey } from '@attendance/shared';
import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { LETTER_KINDS, type Invitation, type LetterKind, type NewLetter, type TenantStatus } from '../lib/admin-api';
import { cn } from '../lib/cn';
import { formatDateOnly } from '../lib/operations-api';
import { T, useLabels } from '../lib/translation';
import { Field, FIELD, StateText, type SheetState } from './SettingsSheet';

/** Carried to a new tenant's page in the page's own state: the link is shown once and is nowhere else. */
export interface TenantArrival {
  invitation: Invitation;
  letterProblem: string | null;
}

/** `usual` ones stay in the filter when there are none; the others appear once there is one. */
export const STATUSES: ReadonlyArray<{
  id: TenantStatus;
  state: SheetState;
  label: LabelKey;
  usual: boolean;
}> = [
  { id: 'active', state: 'ok', label: 'admin.status.active', usual: true },
  {
    id: 'pending',
    state: 'waiting',
    label: 'admin.status.pending',
    usual: true,
  },
  {
    id: 'suspended',
    state: 'bad',
    label: 'admin.status.suspended',
    usual: true,
  },
  {
    id: 'scheduled',
    state: 'waiting',
    label: 'admin.status.scheduled',
    usual: false,
  },
  { id: 'expired', state: 'bad', label: 'admin.status.expired', usual: false },
];

export function Status({ status }: { status: TenantStatus }): ReactNode {
  const shown = STATUSES.find((each) => each.id === status) ?? STATUSES[1]!;
  return (
    <StateText state={shown.state}>
      <T k={shown.label} />
    </StateText>
  );
}

export function BackToTenants(): ReactNode {
  const { t } = useLabels();
  return (
    <Link
      to="/pusat"
      aria-label={t('admin.back')}
      title={t('admin.back')}
      className="mr-2 grid size-9 shrink-0 place-items-center rounded-[1px] border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
    >
      <ArrowLeft className="size-4" aria-hidden />
    </Link>
  );
}

// ---------------------------------------------------------------------------
// The period
// ---------------------------------------------------------------------------

/** `YYYY-MM-DD` on the clock of whoever is looking, who is filling the form in. */
export function today(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** The last day of a year that begins on `date`. */
export function yearFrom(date: string): string {
  const end = new Date(`${date}T00:00:00Z`);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  end.setUTCDate(end.getUTCDate() - 1);
  return end.toISOString().slice(0, 10);
}

export const wrongOrder = (period: { startsOn: string; endsOn: string }): boolean =>
  period.startsOn !== '' && period.endsOn !== '' && period.endsOn < period.startsOn;

const SOON_DAYS = 30;

/** The last day, and how many are left once that is not many. */
export function EndsOn({ date }: { date: string | null }): ReactNode {
  if (date === null) return <T k="admin.noLimit" />;
  const left = Math.round((Date.parse(date) - Date.parse(today())) / 86_400_000);
  return (
    <span className="tabular-nums">
      {formatDateOnly(date)}
      {left >= 0 && left <= SOON_DAYS && (
        <span className="block text-[13px] text-slate-500">
          <T k="admin.ends.left" vars={{ count: left }} />
        </span>
      )}
    </span>
  );
}

export function PeriodFields({
  startsOn,
  endsOn,
  disabled,
  problem,
  onChange,
}: {
  startsOn: string;
  endsOn: string;
  disabled: boolean;
  problem: string | undefined;
  onChange: (field: 'startsOn' | 'endsOn', value: string) => void;
}): ReactNode {
  return (
    <>
      <Field id="startsOn" label="admin.field.starts">
        <input
          id="startsOn"
          type="date"
          value={startsOn}
          disabled={disabled}
          onChange={(event) => onChange('startsOn', event.target.value)}
          className={FIELD}
        />
      </Field>
      <Field id="endsOn" label="admin.field.ends">
        <input
          id="endsOn"
          type="date"
          value={endsOn}
          min={startsOn || undefined}
          disabled={disabled}
          aria-invalid={problem !== undefined || undefined}
          aria-describedby={problem !== undefined ? 'endsOn-problem' : undefined}
          onChange={(event) => onChange('endsOn', event.target.value)}
          className={FIELD}
        />
        {problem !== undefined && (
          <p id="endsOn-problem" role="alert" className="mt-1 text-[13px] text-rose-700">
            {problem}
          </p>
        )}
      </Field>
    </>
  );
}

// ---------------------------------------------------------------------------
// Letters
// ---------------------------------------------------------------------------

export type LetterDraft = Omit<NewLetter, 'file'> & { file: File | null };
export const NO_LETTER: LetterDraft = {
  kind: 'offer',
  referenceNo: '',
  letterDate: '',
  file: null,
};

export function LetterFields({
  value,
  onChange,
  disabled,
}: {
  value: LetterDraft;
  onChange: (value: LetterDraft) => void;
  disabled: boolean;
}): ReactNode {
  const { t } = useLabels();
  return (
    <>
      <Field id="letterKind" label="admin.letter.kind">
        <select
          id="letterKind"
          value={value.kind}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, kind: event.target.value as LetterKind })}
          className={FIELD}
        >
          {Object.entries(LETTER_KINDS).map(([kind, label]) => (
            <option key={kind} value={kind}>
              {t(label)}
            </option>
          ))}
        </select>
      </Field>
      <Field id="letterReference" label="admin.letter.reference">
        <input
          id="letterReference"
          autoComplete="off"
          maxLength={120}
          value={value.referenceNo}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, referenceNo: event.target.value })}
          className={FIELD}
        />
      </Field>
      <Field id="letterDate" label="admin.letter.date">
        <input
          id="letterDate"
          type="date"
          value={value.letterDate}
          disabled={disabled}
          onChange={(event) => onChange({ ...value, letterDate: event.target.value })}
          className={FIELD}
        />
      </Field>
      <Field id="letterFile" label="admin.letter.file" span={2}>
        <input
          id="letterFile"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          disabled={disabled}
          onChange={(event) => onChange({ ...value, file: event.target.files?.[0] ?? null })}
          className={cn(
            'block w-full text-sm text-slate-700 file:mr-3 file:h-9 file:rounded-[1px] file:border file:border-solid',
            'file:border-slate-300 file:bg-white file:px-3.5 file:text-sm file:font-medium file:text-slate-700',
          )}
        />
      </Field>
    </>
  );
}
