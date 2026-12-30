/**
 * Staff records: the rules that do not need a database.
 *
 * ## What this area never does
 *
 * Nothing here changes pay, a leave balance or an attendance record. The rank and salary history
 * is a record of what happened; writing an entry does not touch `staff.basicSalary`, a payslip or a
 * payroll period. Reminders are counts on the bell and lines in Saya; nothing is mailed, texted or
 * pushed.
 */
import { certificateState, daysUntil, type CertificateState } from '../training.js';
import { toSen } from '../money.js';

// ---------------------------------------------------------------- documents

export const DOCUMENT_CATEGORIES = ['ic', 'passport', 'permit', 'contract', 'certificate', 'letter', 'medical', 'other'] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

// ---------------------------------------------------------------- expiry dates

export const PERMIT_KINDS = ['passport', 'workPermit', 'visa', 'other'] as const;
export type PermitKind = (typeof PERMIT_KINDS)[number];

export const PROBATION_STATUSES = ['onProbation', 'extended', 'confirmed', 'ended'] as const;
export type ProbationStatus = (typeof PROBATION_STATUSES)[number];

/** Probation still running: the end date is a date somebody has to act on. */
export function probationOpen(status: string): boolean {
  return status === 'onProbation' || status === 'extended';
}

/**
 * The kinds of date a reminder can be about. Certificates keep their own setting in the training
 * module (`certificateWarnDays`) and are only read here.
 */
export const EXPIRY_KINDS = ['passport', 'workPermit', 'visa', 'otherPermit', 'probation', 'insurance'] as const;
export type ExpiryKind = (typeof EXPIRY_KINDS)[number];

/**
 * How many days before the date each reminder starts.
 *
 * Generous on purpose, because the safe failure is an early reminder: a work permit renewal or a
 * passport replacement takes weeks, and many countries refuse travel on a passport with less than
 * six months left.
 */
export const DEFAULT_WARN_DAYS: Record<ExpiryKind, number> = {
  passport: 180,
  workPermit: 90,
  visa: 90,
  otherPermit: 60,
  probation: 30,
  insurance: 30,
};

export function parseWarnDay(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 730 ? parsed : fallback;
}

export function permitExpiryKind(kind: string): ExpiryKind {
  if (kind === 'passport' || kind === 'workPermit' || kind === 'visa') return kind;
  return 'otherPermit';
}

export type ExpiryState = CertificateState;

/** `valid`, `expiring` (inside the warning window, today included), `expired` or `noExpiry`. */
export function expiryState(expiresOn: Date | null, today: Date, warnDays: number): ExpiryState {
  return certificateState(expiresOn, today, warnDays);
}

export { daysUntil };

/** One line of the combined expiry list, whatever table it came from. */
export interface ExpiryItem {
  kind: ExpiryKind | 'certificate';
  sourceId: number;
  staffId: number;
  label: string;
  expiresOn: Date | null;
  state: ExpiryState;
  daysLeft: number | null;
}

/** Soonest first; past dates before future ones; no date last. */
export function sortExpiries<T extends { expiresOn: Date | null; label: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.expiresOn === null && b.expiresOn === null) return a.label.localeCompare(b.label);
    if (a.expiresOn === null) return 1;
    if (b.expiresOn === null) return -1;
    return a.expiresOn.getTime() - b.expiresOn.getTime() || a.label.localeCompare(b.label);
  });
}

/** Why a probation change is refused, or null. */
export function probationRefusal(input: {
  startsOn: Date | null;
  endsOn: Date;
  status: ProbationStatus;
  confirmedOn: Date | null;
}): 'endBeforeStart' | 'confirmedOnRequired' | 'confirmedOnBeforeStart' | null {
  if (input.startsOn !== null && input.endsOn.getTime() < input.startsOn.getTime()) return 'endBeforeStart';
  if (input.status === 'confirmed' && input.confirmedOn === null) return 'confirmedOnRequired';
  if (input.confirmedOn !== null && input.startsOn !== null && input.confirmedOn.getTime() < input.startsOn.getTime()) {
    return 'confirmedOnBeforeStart';
  }
  return null;
}

/**
 * The end date before the first extension.
 *
 * Kept once: a second extension does not overwrite it, so the record still says what was agreed
 * when the person joined.
 */
export function originalEndDate(
  before: { endsOn: Date; originalEndsOn: Date | null } | null,
  next: { endsOn: Date; status: ProbationStatus },
): Date | null {
  if (before === null) return null;
  if (before.originalEndsOn !== null) return before.originalEndsOn;
  if (next.status === 'extended' && next.endsOn.getTime() !== before.endsOn.getTime()) return before.endsOn;
  return null;
}

// ---------------------------------------------------------------- assets

export const ASSET_CONDITIONS = ['new', 'good', 'fair', 'damaged'] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];

export const ASSET_STATUSES = ['active', 'retired', 'lost'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

/** Why an asset cannot be lent, or null. */
export function lendRefusal(input: {
  assetStatus: string;
  openLoan: boolean;
  staffActive: boolean;
  lentOn: Date;
  dueOn: Date | null;
  today: Date;
}): 'notActive' | 'onLoan' | 'staffInactive' | 'dueBeforeLent' | 'future' | null {
  if (input.assetStatus !== 'active') return 'notActive';
  if (input.openLoan) return 'onLoan';
  if (!input.staffActive) return 'staffInactive';
  if (input.lentOn.getTime() > input.today.getTime()) return 'future';
  if (input.dueOn !== null && input.dueOn.getTime() < input.lentOn.getTime()) return 'dueBeforeLent';
  return null;
}

/** Why a return cannot be recorded, or null. */
export function returnRefusal(input: { returnedOn: Date; lentOn: Date; today: Date }): 'beforeLent' | 'future' | null {
  if (input.returnedOn.getTime() < input.lentOn.getTime()) return 'beforeLent';
  if (input.returnedOn.getTime() > input.today.getTime()) return 'future';
  return null;
}

/** A loan past its due date and not yet back. */
export function loanOverdue(loan: { dueOn: Date | null; returnedOn: Date | null }, today: Date): boolean {
  return loan.returnedOn === null && loan.dueOn !== null && loan.dueOn.getTime() < today.getTime();
}

// ---------------------------------------------------------------- insurance

export const INSURANCE_KINDS = ['medical', 'hospitalisation', 'life', 'personalAccident', 'workerCompensation', 'other'] as const;
export type InsuranceKind = (typeof INSURANCE_KINDS)[number];

export const BENEFICIARY_ROLES = ['beneficiary', 'dependant'] as const;

export interface Beneficiary {
  name: string;
  relationship: string | null;
  role: (typeof BENEFICIARY_ROLES)[number];
}

/** What is stored: names trimmed, blanks dropped, at most twenty. */
export function cleanBeneficiaries(input: Beneficiary[] | null | undefined): Beneficiary[] {
  return (input ?? [])
    .map((row) => ({ name: row.name.trim(), relationship: row.relationship?.trim() || null, role: row.role }))
    .filter((row) => row.name.length > 0)
    .slice(0, 20);
}

// ---------------------------------------------------------------- rank and salary history

export const CAREER_KINDS = ['start', 'promotion', 'increment', 'transfer', 'regrade', 'demotion', 'correction', 'other'] as const;
export type CareerKind = (typeof CAREER_KINDS)[number];

/**
 * The change from the previous salary, in ringgit and as a percentage to one decimal.
 *
 * Worked in sen so the difference is exact; the percentage is rounded half up. Null where either
 * side is missing or the previous salary is zero.
 */
export function salaryChange(
  previous: number | null,
  next: number | null,
): { amount: number; percent: number | null } | null {
  if (previous === null || next === null) return null;
  const before = Math.round(toSen(previous) * 100);
  const after = Math.round(toSen(next) * 100);
  const amount = (after - before) / 100;
  const percent = before === 0 ? null : Math.round(((after - before) * 1000) / before) / 10;
  return { amount, percent };
}

/**
 * The entry the staff form writes when it changes the basic salary, or null when nothing moved.
 *
 * Only a real change writes one. A save that leaves the figure as it was, or clears it, writes
 * nothing: clearing a wage is not a salary event anybody would look for in a history.
 */
export function autoSalaryEntry(before: number | null, after: number | null): { kind: CareerKind; basicSalary: number; previousSalary: number | null } | null {
  if (after === null) return null;
  if (before !== null && toSen(before) === toSen(after)) return null;
  return {
    kind: before === null ? 'start' : after > before ? 'increment' : 'other',
    basicSalary: toSen(after),
    previousSalary: before === null ? null : toSen(before),
  };
}

/**
 * The position and grade in force on a date: the latest entry on or before it that names one.
 * Position and grade are read separately, because an increment names neither.
 */
export function currentRank(
  entries: Array<{ effectiveOn: Date; position: string | null; grade: string | null; id: number }>,
  on: Date,
): { position: string | null; grade: string | null } {
  const sorted = entries
    .filter((entry) => entry.effectiveOn.getTime() <= on.getTime())
    .sort((a, b) => b.effectiveOn.getTime() - a.effectiveOn.getTime() || b.id - a.id);
  return {
    position: sorted.find((entry) => entry.position !== null)?.position ?? null,
    grade: sorted.find((entry) => entry.grade !== null)?.grade ?? null,
  };
}

// ---------------------------------------------------------------- announcements

export const ANNOUNCEMENT_KINDS = ['announcement', 'memo', 'policy'] as const;
export type AnnouncementKind = (typeof ANNOUNCEMENT_KINDS)[number];

export const ANNOUNCEMENT_STATUSES = ['draft', 'published', 'archived'] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

/**
 * Whether one person is in an announcement's audience.
 *
 * `all` is everybody active. `selected` is anybody whose department or location is one of the
 * targets; a selected announcement with no targets reaches nobody, which publishing refuses.
 */
export function inAudience(
  announcement: { audience: string; targets: Array<{ departmentId: number | null; locationId: number | null }> },
  staff: { departmentId: number | null; locationId: number | null },
): boolean {
  if (announcement.audience === 'all') return true;
  return announcement.targets.some(
    (target) =>
      (target.departmentId !== null && target.departmentId === staff.departmentId) ||
      (target.locationId !== null && target.locationId === staff.locationId),
  );
}

/** Shown in Saya: published, and not past the date it stops being shown. */
export function announcementLive(announcement: { status: string; expiresOn: Date | null }, today: Date): boolean {
  if (announcement.status !== 'published') return false;
  return announcement.expiresOn === null || announcement.expiresOn.getTime() >= today.getTime();
}

/** Why publishing is refused, or null. */
export function publishRefusal(announcement: {
  status: string;
  audience: string;
  targets: unknown[];
  expiresOn: Date | null;
  today: Date;
}): 'notDraft' | 'noTargets' | 'expired' | null {
  if (announcement.status !== 'draft') return 'notDraft';
  if (announcement.audience !== 'all' && announcement.targets.length === 0) return 'noTargets';
  if (announcement.expiresOn !== null && announcement.expiresOn.getTime() < announcement.today.getTime()) return 'expired';
  return null;
}

/** Acknowledged over the audience, as a percentage to one decimal; null for nobody. */
export function ackRate(acknowledged: number, audience: number): number | null {
  if (audience === 0) return null;
  return Math.round((acknowledged * 1000) / audience) / 10;
}
