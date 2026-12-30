/**
 * Room booking: the rules that do not need a database.
 *
 * A booking is one stretch of time on one local day. Two confirmed bookings of the same room may
 * touch (one ends at 10:00, the next starts at 10:00) but not overlap. The server holds a lock on
 * the room's row while it checks and writes, so two people pressing book on the same slot at the
 * same moment get one booking and one refusal (see `routes/rooms.ts`).
 */
import { addDateOnlyDays, dateOnlyFromKey, timeOnDateOnly } from '../time.js';

export const BOOKING_STATUSES = ['confirmed', 'cancelled'] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const MIN_BOOKING_MINUTES = 15;
export const MAX_BOOKING_HOURS = 12;
export const MAX_DAYS_AHEAD = 180;
/** A booking may start a few minutes in the past, for somebody booking the room they walked into. */
const GRACE_MINUTES = 10;

export const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export function overlaps(a: { startsAt: Date; endsAt: Date }, b: { startsAt: Date; endsAt: Date }): boolean {
  return a.startsAt.getTime() < b.endsAt.getTime() && b.startsAt.getTime() < a.endsAt.getTime();
}

/** The instants of a booking from a `YYYY-MM-DD` day and two `HH:mm` local times. */
export function bookingWindow(day: string, start: string, end: string, timeZone: string): { startsAt: Date; endsAt: Date } {
  const date = dateOnlyFromKey(day);
  return { startsAt: timeOnDateOnly(date, start, timeZone), endsAt: timeOnDateOnly(date, end, timeZone) };
}

export type BookingRefusal = 'badTime' | 'endBeforeStart' | 'tooShort' | 'tooLong' | 'past' | 'tooFar';

export function bookingRefusal(input: { start: string; end: string; startsAt: Date; endsAt: Date; now: Date }): BookingRefusal | null {
  if (!TIME_PATTERN.test(input.start) || !TIME_PATTERN.test(input.end)) return 'badTime';
  const minutes = (input.endsAt.getTime() - input.startsAt.getTime()) / 60_000;
  if (minutes <= 0) return 'endBeforeStart';
  if (minutes < MIN_BOOKING_MINUTES) return 'tooShort';
  if (minutes > MAX_BOOKING_HOURS * 60) return 'tooLong';
  if (input.startsAt.getTime() < input.now.getTime() - GRACE_MINUTES * 60_000) return 'past';
  if (input.startsAt.getTime() > addDateOnlyDays(input.now, MAX_DAYS_AHEAD).getTime()) return 'tooFar';
  return null;
}

export const BOOKING_REFUSAL_TEXT: Record<BookingRefusal, string> = {
  badTime: 'Masa mesti dalam bentuk JJ:MM.',
  endBeforeStart: 'Masa tamat mesti selepas masa mula.',
  tooShort: `Tempahan sekurang-kurangnya ${String(MIN_BOOKING_MINUTES)} minit.`,
  tooLong: `Satu tempahan tidak boleh melebihi ${String(MAX_BOOKING_HOURS)} jam.`,
  past: 'Masa itu sudah berlalu.',
  tooFar: `Tempahan hanya boleh dibuat sehingga ${String(MAX_DAYS_AHEAD)} hari ke hadapan.`,
};

/** Whether a booking may still be cancelled: not once it has ended. */
export function cancellable(booking: { status: string; endsAt: Date }, now: Date): boolean {
  return booking.status === 'confirmed' && booking.endsAt.getTime() > now.getTime();
}
