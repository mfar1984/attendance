import { ExceptionKind, PunchDirection, PunchSource } from '@attendance/shared';

import { attendanceTuning } from '../attendance/tuning.js';
import { recomputeRange } from '../attendance/engine.js';
import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { HttpError } from '../http.js';
import { logger } from '../logger.js';
import { addDateOnlyDays, dateOnlyKey, zonedDateOnly } from '../time.js';
import type { MobileSettings } from './settings.js';
import { perTenant } from '../tenant/context.js';

/**
 * A punch from the phone app: when it happened, where it happened, and what about it a person
 * should look at.
 *
 * ## The server decides; the phone only reports
 *
 * Every check runs here. A doubtful punch is never refused and never silently accepted: it is stored
 * and raises an exception in Kehadiran › Rekod Bermasalah, so a supervisor decides. Refusing on
 * suspicion would leave a nurse who really is at the ward unable to record anything when the GPS is
 * poor inside the building. Only invalid requests are refused (no app token, check-in not allowed).
 *
 * ## Time
 *
 * The phone's wall clock can be changed by its owner; the time since boot cannot. The app sends
 * both at capture and at sending. The age of a punch is taken from the time since boot where the
 * phone did not restart in between, and from the difference of two wall-clock readings otherwise —
 * either way a constant offset in the phone's clock cancels out. A punch that arrives within
 * `ONLINE_WINDOW_SECONDS` of being taken is stamped with the server's own time. The phone clock's
 * offset from the server is recorded on every punch.
 */

/** Sent at once: the server's clock is used. Two minutes covers a slow network and a retry. */
export const ONLINE_WINDOW_SECONDS = 120;

/** How far either side of a punch to look for the previous or next located punch. */
export const TRAVEL_WINDOW_HOURS = 12;

/** How far back to look for coordinates repeated to the last digit on another day. */
export const REPEAT_WINDOW_DAYS = 30;

/** Payroll states after which the attendance behind a payslip must stop moving (as corrections.ts). */
const LOCKED_PAYROLL = ['approved', 'paid', 'closed'];

export type PunchFlagKind =
  | typeof ExceptionKind.outsideGeofence
  | typeof ExceptionKind.gpsLowAccuracy
  | typeof ExceptionKind.geofenceUnset
  | typeof ExceptionKind.appTimeSuspect
  | typeof ExceptionKind.fakeGps;

export interface PunchFlag {
  kind: PunchFlagKind;
  /** Malay, for the exception row and for the phone to show. */
  detail: string;
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres. */
export function haversineMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The speed two located punches imply, in km/h, giving the person the benefit of both fixes' error.
 *
 * Both accuracies are taken off the distance first: two fixes 300 m apart with 100 m accuracy each
 * may be 100 m apart. Under a minute apart counts as a minute, so two taps seconds apart are not
 * "infinitely fast".
 */
export function impliedSpeedKmh(distanceM: number, accuracyA: number | null, accuracyB: number | null, seconds: number): number {
  const effective = Math.max(0, distanceM - (accuracyA ?? 0) - (accuracyB ?? 0));
  if (effective === 0) return 0;
  const hours = Math.max(Math.abs(seconds), 60) / 3600;
  return effective / 1000 / hours;
}

// ---------------------------------------------------------------------------
// Time
// ---------------------------------------------------------------------------

export interface PunchClock {
  /** Server time when the request arrived. */
  receivedAt: Date;
  /** Phone wall clock when the punch was taken. */
  deviceTime: Date;
  /** Phone wall clock when this request was sent. */
  sentAt: Date;
  /** Phone time since boot at capture and at sending, in milliseconds. Optional. */
  capturedElapsedMs: number | null;
  sentElapsedMs: number | null;
  /** Phone boot counter at capture and at sending, where the platform has one. Optional. */
  capturedBootCount: number | null;
  sentBootCount: number | null;
}

export interface TimeVerdict {
  punchAt: Date;
  timeBasis: 'server' | 'monotonic' | 'device';
  ageSeconds: number;
  clockDriftS: number;
  flags: PunchFlag[];
}

const minutes = (seconds: number): string => String(Math.round(Math.abs(seconds) / 60));

export function evaluateTime(clock: PunchClock, settings: Pick<MobileSettings, 'offlineMaxAgeHours' | 'futureToleranceSeconds' | 'clockDriftWarnSeconds'>): TimeVerdict {
  const flags: PunchFlag[] = [];
  const wallAgeMs = clock.sentAt.getTime() - clock.deviceTime.getTime();

  const sameBoot =
    clock.capturedBootCount === null || clock.sentBootCount === null || clock.capturedBootCount === clock.sentBootCount;
  const monotonic =
    clock.capturedElapsedMs !== null &&
    clock.sentElapsedMs !== null &&
    clock.sentElapsedMs >= clock.capturedElapsedMs &&
    sameBoot;

  const ageMs = monotonic ? clock.sentElapsedMs! - clock.capturedElapsedMs! : wallAgeMs;
  let basis: TimeVerdict['timeBasis'] = monotonic ? 'monotonic' : 'device';
  let punchAt: Date;

  if (ageMs < -settings.futureToleranceSeconds * 1000) {
    flags.push({
      kind: ExceptionKind.appTimeSuspect,
      detail: `Masa punch ${minutes(ageMs / 1000)} minit pada masa hadapan mengikut jam telefon; masa pelayan digunakan`,
    });
    punchAt = clock.receivedAt;
    basis = 'server';
  } else if (ageMs <= ONLINE_WINDOW_SECONDS * 1000) {
    punchAt = clock.receivedAt;
    basis = 'server';
  } else {
    punchAt = new Date(clock.receivedAt.getTime() - ageMs);
  }

  if (ageMs > settings.offlineMaxAgeHours * 3_600_000) {
    flags.push({
      kind: ExceptionKind.appTimeSuspect,
      detail: `Punch luar talian tiba ${String(Math.round(ageMs / 3_600_000))} jam selepas diambil (had ${String(settings.offlineMaxAgeHours)} jam)`,
    });
  }

  // The clock was moved between taking the punch and sending it: time since boot disagrees with it.
  if (monotonic && Math.abs(wallAgeMs - ageMs) > settings.futureToleranceSeconds * 1000) {
    flags.push({
      kind: ExceptionKind.appTimeSuspect,
      detail: `Jam telefon diubah sebanyak ${minutes((wallAgeMs - ageMs) / 1000)} minit antara punch diambil dan dihantar`,
    });
  }

  const clockDriftS = Math.round((clock.sentAt.getTime() - clock.receivedAt.getTime()) / 1000);
  if (Math.abs(clockDriftS) > settings.clockDriftWarnSeconds) {
    flags.push({
      kind: ExceptionKind.appTimeSuspect,
      detail: `Jam telefon ${clockDriftS > 0 ? 'lebih' : 'kurang'} ${minutes(clockDriftS)} minit berbanding jam pelayan`,
    });
  }

  /*
   * The time came from the phone, not the server. Its wall clock and time since boot are both
   * values the phone sends, and a crafted request can make them agree, so a punch timed by the
   * phone always goes to the review queue, consistent or not (independent review F4). One time
   * flag is enough: when a more specific one was raised above, it already does this.
   */
  if (basis !== 'server' && !flags.some((flag) => flag.kind === ExceptionKind.appTimeSuspect)) {
    flags.push({
      kind: ExceptionKind.appTimeSuspect,
      detail: `Punch luar talian: masa diambil daripada telefon, ${minutes(ageMs / 1000)} minit sebelum tiba di pelayan; sila semak`,
    });
  }

  return { punchAt, timeBasis: basis, ageSeconds: Math.max(0, Math.round(ageMs / 1000)), clockDriftS, flags };
}

// ---------------------------------------------------------------------------
// Place
// ---------------------------------------------------------------------------

export interface PunchPosition {
  latitude: number | null;
  longitude: number | null;
  accuracyM: number | null;
  isMock: boolean;
}

export interface WorkPlace {
  name: string;
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
}

export interface PlaceVerdict {
  distanceM: number | null;
  flags: PunchFlag[];
}

export function evaluatePlace(
  position: PunchPosition,
  place: WorkPlace | null,
  settings: Pick<MobileSettings, 'minAccuracyM'>,
): PlaceVerdict {
  const flags: PunchFlag[] = [];
  const located = position.latitude !== null && position.longitude !== null;

  if (position.isMock) {
    flags.push({ kind: ExceptionKind.fakeGps, detail: 'Telefon melaporkan lokasi palsu (mock location)' });
  }

  if (!located) {
    flags.push({ kind: ExceptionKind.gpsLowAccuracy, detail: 'Telefon tidak menghantar koordinat GPS' });
  } else if (position.accuracyM === null) {
    flags.push({ kind: ExceptionKind.gpsLowAccuracy, detail: 'Telefon tidak menghantar ketepatan GPS' });
  } else if (position.accuracyM > settings.minAccuracyM) {
    flags.push({
      kind: ExceptionKind.gpsLowAccuracy,
      detail: `Ketepatan GPS ${String(position.accuracyM)} m, lebih buruk dari had ${String(settings.minAccuracyM)} m`,
    });
  }

  if (place === null) {
    flags.push({ kind: ExceptionKind.geofenceUnset, detail: 'Staf tiada lokasi kerja; jarak tidak dapat disemak' });
    return { distanceM: null, flags };
  }
  if (place.latitude === null || place.longitude === null) {
    flags.push({
      kind: ExceptionKind.geofenceUnset,
      detail: `Lokasi kerja "${place.name}" belum ada koordinat; jarak tidak dapat disemak`,
    });
    return { distanceM: null, flags };
  }
  if (!located) return { distanceM: null, flags };

  const distanceM = Math.round(
    haversineMeters(
      { latitude: position.latitude!, longitude: position.longitude! },
      { latitude: place.latitude, longitude: place.longitude },
    ),
  );
  if (distanceM > place.radiusM) {
    flags.push({
      kind: ExceptionKind.outsideGeofence,
      detail: `${String(distanceM)} m dari "${place.name}", di luar radius ${String(place.radiusM)} m`,
    });
  }
  return { distanceM, flags };
}

export interface LocatedPunch {
  punchAt: Date;
  latitude: number;
  longitude: number;
  accuracyM: number | null;
}

/** Impossible travel between this punch and its nearest located neighbour. Null when plausible. */
export function evaluateTravel(
  current: LocatedPunch,
  neighbour: LocatedPunch | null,
  settings: Pick<MobileSettings, 'maxSpeedKmh'>,
): PunchFlag | null {
  if (neighbour === null) return null;
  const distanceM = haversineMeters(current, neighbour);
  const seconds = (current.punchAt.getTime() - neighbour.punchAt.getTime()) / 1000;
  const speed = impliedSpeedKmh(distanceM, current.accuracyM, neighbour.accuracyM, seconds);
  if (speed <= settings.maxSpeedKmh) return null;
  return {
    kind: ExceptionKind.fakeGps,
    detail:
      `Perjalanan mustahil: ${(distanceM / 1000).toFixed(1)} km dalam ${String(Math.max(1, Math.round(Math.abs(seconds) / 60)))} minit ` +
      `(${String(Math.round(speed))} km/j, had ${String(settings.maxSpeedKmh)} km/j)`,
  };
}

// ---------------------------------------------------------------------------
// Recording
// ---------------------------------------------------------------------------

export interface PunchRequest {
  clientPunchId: string;
  clock: PunchClock;
  position: PunchPosition;
  direction: 'in' | 'out' | null;
}

export interface PunchResult {
  clientPunchId: string;
  duplicate: boolean;
  punchId: number;
  punchAt: string;
  receivedAt: string;
  timeBasis: string;
  /** False when the punch is kept but not counted: a repeat tap, or a locked payroll period. */
  counted: boolean;
  distanceM: number | null;
  radiusM: number | null;
  accuracyM: number | null;
  location: { name: string } | null;
  flagged: boolean;
  flags: string[];
  messages: string[];
  selfie: { uploaded: boolean };
}

const toNumber = (value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

/** The answer the phone got the first time, rebuilt from what was stored. */
async function storedResult(appPunchId: number): Promise<PunchResult> {
  const row = await db().appPunch.findUniqueOrThrow({
    where: { id: appPunchId },
    include: { punch: { select: { id: true, punchAt: true, distanceM: true, suppressed: true } } },
  });
  const location = row.locationId === null
    ? null
    : await db().location.findUnique({ where: { id: row.locationId }, select: { name: true } });
  const exceptions = row.flags === ''
    ? []
    : await db().attendanceException.findMany({
        where: { staffId: row.staffId, detail: { endsWith: `#${String(row.punchId)}` } },
        orderBy: { id: 'asc' },
        select: { detail: true },
      });
  const flags = row.flags === '' ? [] : row.flags.split(',');
  return {
    clientPunchId: row.clientPunchId,
    duplicate: true,
    punchId: row.punch.id,
    punchAt: row.punch.punchAt.toISOString(),
    receivedAt: row.receivedAt.toISOString(),
    timeBasis: row.timeBasis,
    counted: !row.punch.suppressed,
    distanceM: row.punch.distanceM,
    radiusM: row.radiusM,
    accuracyM: row.accuracyM,
    location,
    flagged: flags.length > 0,
    flags,
    messages: exceptions.map((exception) => stripReference(exception.detail ?? '')),
    selfie: { uploaded: row.photoName !== null || row.photoDeletedAt !== null },
  };
}

function stripReference(detail: string): string {
  return detail.replace(/ · punch aplikasi #\d+$/, '');
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

/**
 * Records one punch from the app. A resend of a `clientPunchId` already recorded for this person
 * answers with the first result and writes nothing.
 */
export async function recordAppPunch(input: {
  staffId: number;
  accountId: number;
  installationId: string;
  request: PunchRequest;
  settings: MobileSettings;
}): Promise<PunchResult> {
  const prisma = db();
  const { staffId, request, settings } = input;
  const timeZone = loadEnv().ORG_TIMEZONE;

  const existing = await prisma.appPunch.findUnique({
    where: { staffId_clientPunchId: { staffId, clientPunchId: request.clientPunchId } },
    select: { id: true },
  });
  if (existing !== null) return storedResult(existing.id);

  const time = evaluateTime(request.clock, settings);
  const staff = await prisma.staff.findUnique({
    where: { id: staffId },
    select: {
      location: { select: { id: true, name: true, latitude: true, longitude: true, geofenceRadiusM: true } },
    },
  });
  const place: WorkPlace | null =
    staff?.location === null || staff?.location === undefined
      ? null
      : {
          name: staff.location.name,
          latitude: toNumber(staff.location.latitude),
          longitude: toNumber(staff.location.longitude),
          radiusM: staff.location.geofenceRadiusM,
        };
  const placeVerdict = evaluatePlace(request.position, place, settings);
  const flags: PunchFlag[] = [...time.flags, ...placeVerdict.flags];

  if (request.position.latitude !== null && request.position.longitude !== null) {
    const current: LocatedPunch = {
      punchAt: time.punchAt,
      latitude: request.position.latitude,
      longitude: request.position.longitude,
      accuracyM: request.position.accuracyM,
    };
    const travel = evaluateTravel(current, await nearestLocatedPunch(staffId, time.punchAt), settings);
    if (travel !== null) flags.push(travel);
    const repeat = await repeatedCoordinates(staffId, current, timeZone);
    if (repeat !== null) flags.push(repeat);
  }

  const workDate = zonedDateOnly(time.punchAt, timeZone);
  const locked = await prisma.payrollPeriod.findFirst({
    where: { status: { in: LOCKED_PAYROLL }, fromDate: { lte: workDate }, toDate: { gte: workDate } },
    select: { name: true },
  });
  if (locked !== null) {
    flags.push({
      kind: ExceptionKind.appTimeSuspect,
      detail: `Tarikh punch dalam tempoh gaji "${locked.name}" yang sudah dikunci; punch disimpan tetapi tidak dikira`,
    });
  }

  // The same repeat-tap window as a terminal: the second tap is kept, marked, and not counted.
  const { dedupWindowSeconds } = await attendanceTuning();
  const recent = await prisma.punch.findFirst({
    where: {
      staffId,
      suppressed: false,
      punchAt: { gte: new Date(time.punchAt.getTime() - dedupWindowSeconds * 1000), lte: time.punchAt },
    },
    select: { id: true },
  });
  const repeatTap = recent !== null;
  const suppressed = repeatTap || locked !== null;
  const kinds = [...new Set(flags.map((flag) => flag.kind))];

  let created: { punchId: number; appPunchId: number };
  try {
    created = await prisma.$transaction(async (tx) => {
      const punch = await tx.punch.create({
        data: {
          staffId,
          punchAt: time.punchAt,
          source: PunchSource.app,
          method: 'unknown',
          direction: request.direction ?? PunchDirection.unknown,
          suppressed,
          latitude: request.position.latitude,
          longitude: request.position.longitude,
          distanceM: placeVerdict.distanceM,
        },
      });
      const appPunch = await tx.appPunch.create({
        data: {
          punchId: punch.id,
          staffId,
          accountId: input.accountId,
          clientPunchId: request.clientPunchId,
          installationId: input.installationId,
          deviceTime: request.clock.deviceTime,
          receivedAt: request.clock.receivedAt,
          timeBasis: time.timeBasis,
          ageSeconds: time.ageSeconds,
          clockDriftS: time.clockDriftS,
          accuracyM: request.position.accuracyM,
          isMock: request.position.isMock,
          locationId: staff?.location?.id ?? null,
          radiusM: staff?.location?.geofenceRadiusM ?? null,
          flags: kinds.join(',').slice(0, 255),
        },
      });
      return { punchId: punch.id, appPunchId: appPunch.id };
    });
  } catch (error) {
    // The same clientPunchId sent twice at the same moment: the other request won; answer with its row.
    if (isUniqueViolation(error)) {
      const winner = await prisma.appPunch.findUnique({
        where: { staffId_clientPunchId: { staffId, clientPunchId: request.clientPunchId } },
        select: { id: true },
      });
      if (winner !== null) return storedResult(winner.id);
    }
    throw error;
  }

  // A repeat tap is not counted, but what is doubtful about it is still raised: a second tap with a
  // mock location says as much about the phone as the first.
  for (const flag of flags) {
    await prisma.attendanceException.create({
      data: {
        kind: flag.kind,
        staffId,
        occurredAt: time.punchAt,
        workDate,
        detail: `${flag.detail} · punch aplikasi #${String(created.punchId)}`.slice(0, 500),
      },
    });
  }

  if (!suppressed) await recomputeUnlocked(staffId, workDate);

  return {
    clientPunchId: request.clientPunchId,
    duplicate: false,
    punchId: created.punchId,
    punchAt: time.punchAt.toISOString(),
    receivedAt: request.clock.receivedAt.toISOString(),
    timeBasis: time.timeBasis,
    counted: !suppressed,
    distanceM: placeVerdict.distanceM,
    radiusM: staff?.location?.geofenceRadiusM ?? null,
    accuracyM: request.position.accuracyM,
    location: staff?.location ? { name: staff.location.name } : null,
    flagged: kinds.length > 0,
    flags: kinds,
    messages: flags.map((flag) => flag.detail),
    selfie: { uploaded: false },
  };
}

/**
 * Rebuilds the punch's day and the day before (a 06:00 punch may end last night's shift), with the
 * existing engine, leaving out any day inside a locked payroll period.
 */
async function recomputeUnlocked(staffId: number, workDate: Date): Promise<void> {
  const days = [addDateOnlyDays(workDate, -1), workDate];
  for (const day of days) {
    const locked = await db().payrollPeriod.findFirst({
      where: { status: { in: LOCKED_PAYROLL }, fromDate: { lte: day }, toDate: { gte: day } },
      select: { id: true },
    });
    if (locked !== null) continue;
    try {
      await recomputeRange(day, day, [staffId]);
    } catch (error) {
      // The punch is stored; the automatic pass over new punches will rebuild the day.
      logger().error({ err: error, staffId, day: dateOnlyKey(day) }, 'Recompute after an app punch failed');
    }
  }
}

/** The closest punch in time, either side, that has a known position: its own or its terminal's. */
async function nearestLocatedPunch(staffId: number, at: Date): Promise<LocatedPunch | null> {
  const windowMs = TRAVEL_WINDOW_HOURS * 3_600_000;
  const rows = await db().punch.findMany({
    where: {
      staffId,
      punchAt: { gte: new Date(at.getTime() - windowMs), lte: new Date(at.getTime() + windowMs) },
    },
    select: {
      punchAt: true,
      latitude: true,
      longitude: true,
      appPunch: { select: { accuracyM: true } },
      device: { select: { location: { select: { latitude: true, longitude: true } } } },
    },
  });
  let best: LocatedPunch | null = null;
  for (const row of rows) {
    const latitude = toNumber(row.latitude) ?? toNumber(row.device?.location?.latitude ?? null);
    const longitude = toNumber(row.longitude) ?? toNumber(row.device?.location?.longitude ?? null);
    if (latitude === null || longitude === null) continue;
    const candidate: LocatedPunch = {
      punchAt: row.punchAt,
      latitude,
      longitude,
      // A terminal's position is its building: no fix error to allow for.
      accuracyM: row.latitude === null ? 0 : (row.appPunch?.accuracyM ?? null),
    };
    if (best === null || Math.abs(candidate.punchAt.getTime() - at.getTime()) < Math.abs(best.punchAt.getTime() - at.getTime())) {
      best = candidate;
    }
  }
  return best;
}

/** Coordinates identical to the seventh decimal on another day: a replayed or fixed position. */
async function repeatedCoordinates(staffId: number, current: LocatedPunch, timeZone: string): Promise<PunchFlag | null> {
  const latitude = current.latitude.toFixed(7);
  const longitude = current.longitude.toFixed(7);
  const today = dateOnlyKey(zonedDateOnly(current.punchAt, timeZone));
  const rows = await db().punch.findMany({
    where: {
      staffId,
      source: PunchSource.app,
      latitude,
      longitude,
      punchAt: { gte: new Date(current.punchAt.getTime() - REPEAT_WINDOW_DAYS * 86_400_000) },
    },
    select: { punchAt: true },
    orderBy: { punchAt: 'desc' },
    take: 10,
  });
  const other = rows.find((row) => dateOnlyKey(zonedDateOnly(row.punchAt, timeZone)) !== today);
  if (other === undefined) return null;
  return {
    kind: ExceptionKind.fakeGps,
    detail: `Koordinat sama tepat hingga digit terakhir dengan punch pada ${dateOnlyKey(zonedDateOnly(other.punchAt, timeZone))}`,
  };
}

// ---------------------------------------------------------------------------
// Per-account pace
// ---------------------------------------------------------------------------

/** Punches one account may send per minute. An offline queue of three days fits in one go. */
export const PUNCHES_PER_MINUTE = 30;
const paces = perTenant(() => new Map<number, { count: number; resetAt: number }>());

/** Counted after authentication, so the key is an account nobody can invent. */
export function assertPunchPace(accountId: number, now = Date.now()): void {
  const entry = paces.get(accountId);
  if (entry === undefined || entry.resetAt <= now) {
    paces.set(accountId, { count: 1, resetAt: now + 60_000 });
    return;
  }
  entry.count += 1;
  if (entry.count > PUNCHES_PER_MINUTE) {
    throw new HttpError(429, 'Terlalu banyak punch dalam seminit. Cuba lagi sebentar lagi.', 'rate_limited');
  }
}
