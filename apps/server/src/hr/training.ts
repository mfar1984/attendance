/**
 * Training and certificates: the rules that do not need a database.
 *
 * A course may say how many months its certificate stays valid. A certificate issued from a
 * session takes its expiry from that, and the date can still be changed by hand, because a
 * certificate from an outside body states its own.
 *
 * The reminder is a count on the bell for whoever manages certificates, and a line for the
 * holder in Saya, from `warnDays` before the expiry date. Nothing is mailed.
 */
import { addDateOnlyDays, asDateOnly } from '../time.js';

export const SESSION_STATUSES = ['scheduled', 'completed', 'cancelled'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['registered', 'attended', 'absent', 'excused'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const DEFAULT_WARN_DAYS = 60;

/**
 * The last day a certificate is valid: `months` after the issue date, less one day.
 *
 * "Valid for 24 months" from 15 January 2027 ends on 14 January 2029. Where the anniversary does
 * not exist (31 January plus one month), the month's last day stands in for it, then less one.
 * The earlier reading is the safe one for a safety certificate; the date stays editable.
 */
export function certificateExpiry(issuedOn: Date, months: number | null | undefined): Date | null {
  if (months === null || months === undefined || months <= 0) return null;
  const issued = asDateOnly(issuedOn);
  const year = issued.getUTCFullYear();
  const month = issued.getUTCMonth() + months;
  const day = issued.getUTCDate();
  const targetYear = year + Math.floor(month / 12);
  const targetMonth = month % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const anniversary = new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)));
  return addDateOnlyDays(anniversary, -1);
}

export type CertificateState = 'valid' | 'expiring' | 'expired' | 'noExpiry';

export function certificateState(expiresOn: Date | null, today: Date, warnDays: number): CertificateState {
  if (expiresOn === null) return 'noExpiry';
  const expiry = asDateOnly(expiresOn).getTime();
  const now = asDateOnly(today).getTime();
  if (expiry < now) return 'expired';
  if (expiry <= addDateOnlyDays(asDateOnly(today), warnDays).getTime()) return 'expiring';
  return 'valid';
}

/** Whole days from today to the expiry date; negative once it has passed. */
export function daysUntil(expiresOn: Date, today: Date): number {
  return Math.round((asDateOnly(expiresOn).getTime() - asDateOnly(today).getTime()) / 86_400_000);
}

export function sessionDatesRefusal(startsOn: Date, endsOn: Date): 'endBeforeStart' | 'tooLong' | null {
  const start = asDateOnly(startsOn).getTime();
  const end = asDateOnly(endsOn).getTime();
  if (end < start) return 'endBeforeStart';
  if ((end - start) / 86_400_000 > 60) return 'tooLong';
  return null;
}

/**
 * Why attendance cannot be marked, or null.
 *
 * Nobody attends a cancelled session or one that has not started; "registered" can be set back
 * at any time, since that only undoes a mistake.
 */
export function attendanceRefusal(
  session: { status: string; startsOn: Date },
  to: AttendanceStatus,
  today: Date,
): 'cancelled' | 'notStarted' | null {
  if (to === 'registered') return null;
  if (session.status === 'cancelled') return 'cancelled';
  if (asDateOnly(session.startsOn).getTime() > asDateOnly(today).getTime()) return 'notStarted';
  return null;
}

/** Room left in a session, or null when it has no limit. */
export function seatsLeft(capacity: number | null, registered: number): number | null {
  return capacity === null ? null : Math.max(0, capacity - registered);
}

/**
 * Who gets a certificate when a session's certificates are issued: those marked attended who do
 * not already hold one from this session. Running it twice issues nothing the second time.
 */
export function certificateRecipients(
  attendees: Array<{ staffId: number; status: string }>,
  alreadyIssued: Iterable<number>,
): number[] {
  const issued = new Set(alreadyIssued);
  return attendees.filter((row) => row.status === 'attended' && !issued.has(row.staffId)).map((row) => row.staffId);
}

/** Attended over those who were expected (attended, absent); excused and still-registered do not count. */
export function attendanceRate(rows: Array<{ status: string }>): number | null {
  const attended = rows.filter((row) => row.status === 'attended').length;
  const expected = attended + rows.filter((row) => row.status === 'absent').length;
  return expected === 0 ? null : Math.round((attended / expected) * 1000) / 10;
}

export function parseWarnDays(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 365 ? parsed : DEFAULT_WARN_DAYS;
}
