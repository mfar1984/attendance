import { randomBytes } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import { decryptSecret, encryptSecret } from '../crypto.js';
import { db } from '../db.js';
import { loadEnv } from '../env.js';
import { HttpError } from '../http.js';
import { logger } from '../logger.js';
import { UnreadableImage, sniffComplaintFile, stripJpeg, stripPng } from '../hr/complaints.js';
import type { MobileSettings } from './settings.js';

/**
 * The optional photo taken with an app punch.
 *
 * It is a record that somebody stood in front of the phone at that moment, for a supervisor to
 * look at when a punch is queried. Nothing here compares faces: no face template, no matching, no
 * biometric of any kind is derived or stored.
 *
 * - Off unless the setting is on, and then still optional for each punch.
 * - Recognised by content (JPEG or PNG only), with every metadata block removed before it is kept:
 *   the phone's EXIF carries its own GPS position, model and serial.
 * - Kept encrypted (the same AES-256-GCM key as the other secrets) under a random name.
 * - Opened only with the "Lihat Swafoto" permission; every opening, upload and deletion is logged.
 * - Deleted automatically after the retention setting, whether or not the feature is still on.
 */

export const SELFIE_MAX_BYTES = 2 * 1024 * 1024;
const FOLDER = 'selfies';

const MIME = { jpeg: 'image/jpeg', png: 'image/png' } as const;

export function selfieDirectory(): string {
  return resolve(process.cwd(), loadEnv().STORAGE_DIR, FOLDER);
}

/** A stored name is ours only if it is exactly what `storeSelfie` makes; nothing else is opened. */
function storedPath(name: string): string | null {
  return /^[a-f0-9]{32}\.enc$/.test(name) ? resolve(selfieDirectory(), name) : null;
}

const refuse = (status: number, message: string, code: string): HttpError => new HttpError(status, message, code);

async function logAccess(entry: {
  appPunchId: number;
  staffId: number;
  accountId: number | null;
  actorLabel: string;
  action: 'upload' | 'view' | 'purge';
  ipAddress: string | null;
}): Promise<void> {
  await db().appPhotoAccessLog.create({
    data: { ...entry, actorLabel: entry.actorLabel.slice(0, 190), ipAddress: entry.ipAddress?.slice(0, 64) ?? null },
  });
}

/** Stores the selfie for one of the caller's own punches. One per punch; never replaced. */
export async function storeSelfie(input: {
  staffId: number;
  accountId: number;
  installationId: string;
  clientPunchId: string;
  bytes: Buffer;
  actorLabel: string;
  ipAddress: string | null;
  settings: MobileSettings;
  now?: Date;
}): Promise<{ uploaded: true; bytes: number }> {
  const now = input.now ?? new Date();
  if (!input.settings.selfieEnabled) {
    throw refuse(403, 'Swafoto tidak dihidupkan oleh organisasi.', 'selfie_disabled');
  }

  // Another person's clientPunchId simply does not exist for this caller.
  const row = await db().appPunch.findUnique({
    where: { staffId_clientPunchId: { staffId: input.staffId, clientPunchId: input.clientPunchId } },
    select: { id: true, installationId: true, receivedAt: true, photoName: true, photoDeletedAt: true },
  });
  if (row === null || row.installationId !== input.installationId) {
    throw refuse(404, 'Punch tidak dijumpai. Hantar punch dahulu, kemudian swafoto.', 'punch_not_found');
  }
  if (row.photoName !== null || row.photoDeletedAt !== null) {
    throw refuse(409, 'Swafoto untuk punch ini sudah diterima.', 'selfie_exists');
  }
  if (now.getTime() - row.receivedAt.getTime() > input.settings.offlineMaxAgeHours * 3_600_000) {
    throw refuse(410, 'Punch ini terlalu lama untuk menerima swafoto.', 'selfie_too_late');
  }
  if (input.bytes.length === 0) throw refuse(400, 'Tiada gambar dihantar.', 'selfie_empty');
  if (input.bytes.length > SELFIE_MAX_BYTES) {
    throw refuse(413, 'Swafoto melebihi 2 MB. Kecilkan gambar dan cuba lagi.', 'selfie_too_large');
  }

  const kind = sniffComplaintFile(input.bytes);
  if (kind !== 'jpeg' && kind !== 'png') {
    throw refuse(415, 'Swafoto mesti gambar JPEG atau PNG.', 'selfie_type');
  }
  let clean: Buffer;
  try {
    clean = kind === 'jpeg' ? stripJpeg(input.bytes) : stripPng(input.bytes);
  } catch (error) {
    if (error instanceof UnreadableImage) throw refuse(422, 'Gambar tidak dapat dibaca.', 'selfie_unreadable');
    throw error;
  }

  const name = `${randomBytes(16).toString('hex')}.enc`;
  await mkdir(selfieDirectory(), { recursive: true });
  const path = resolve(selfieDirectory(), name);
  await writeFile(path, encryptSecret(clean.toString('base64')), { encoding: 'utf8', mode: 0o600 });

  // Two uploads racing for one punch: the first to claim the row keeps its file.
  const claimed = await db().appPunch.updateMany({
    where: { id: row.id, photoName: null, photoDeletedAt: null },
    data: { photoName: name, photoMime: MIME[kind], photoBytes: clean.length, photoAt: now },
  });
  if (claimed.count === 0) {
    await unlink(path).catch(() => undefined);
    throw refuse(409, 'Swafoto untuk punch ini sudah diterima.', 'selfie_exists');
  }

  await logAccess({
    appPunchId: row.id,
    staffId: input.staffId,
    accountId: input.accountId,
    actorLabel: input.actorLabel,
    action: 'upload',
    ipAddress: input.ipAddress,
  });
  return { uploaded: true, bytes: clean.length };
}

/** The picture, for somebody holding the permission. Every call is logged before the bytes go out. */
export async function openSelfie(input: {
  appPunchId: number;
  accountId: number;
  actorLabel: string;
  ipAddress: string | null;
}): Promise<{ mime: string; bytes: Buffer }> {
  const row = await db().appPunch.findUnique({
    where: { id: input.appPunchId },
    select: { id: true, staffId: true, photoName: true, photoMime: true },
  });
  const path = row?.photoName == null ? null : storedPath(row.photoName);
  if (row === null || path === null) throw refuse(404, 'Swafoto tiada atau sudah dipadam.', 'not_found');

  let bytes: Buffer;
  try {
    bytes = Buffer.from(decryptSecret(await readFile(path, 'utf8')), 'base64');
  } catch (error) {
    logger().error({ err: error, appPunchId: row.id }, 'Selfie file could not be read');
    throw refuse(404, 'Swafoto tiada atau sudah dipadam.', 'not_found');
  }

  await logAccess({
    appPunchId: row.id,
    staffId: row.staffId,
    accountId: input.accountId,
    actorLabel: input.actorLabel,
    action: 'view',
    ipAddress: input.ipAddress,
  });
  return { mime: row.photoMime ?? 'application/octet-stream', bytes };
}

/**
 * Deletes every selfie older than the retention setting: the file, then the name on the row.
 *
 * Runs whether or not selfies are still switched on, so switching the feature off never leaves
 * photos behind. A file already gone counts as deleted.
 */
export async function purgeExpiredSelfies(retentionDays: number, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - retentionDays * 86_400_000);
  const rows = await db().appPunch.findMany({
    where: { photoName: { not: null }, photoAt: { lt: cutoff } },
    select: { id: true, staffId: true, photoName: true },
    take: 5_000,
  });

  let purged = 0;
  for (const row of rows) {
    const path = row.photoName === null ? null : storedPath(row.photoName);
    if (path !== null) await unlink(path).catch(() => undefined);
    const cleared = await db().appPunch.updateMany({
      where: { id: row.id, photoName: row.photoName },
      data: { photoName: null, photoDeletedAt: now },
    });
    if (cleared.count === 0) continue;
    purged += 1;
    await logAccess({
      appPunchId: row.id,
      staffId: row.staffId,
      accountId: null,
      actorLabel: `Sistem (simpan ${String(retentionDays)} hari)`,
      action: 'purge',
      ipAddress: null,
    });
  }
  if (purged > 0) logger().info({ purged, retentionDays }, 'Expired app selfies deleted');
  return purged;
}

/** For the retention worker and cron: reads the setting itself, never throws. */
export async function purgeExpiredSelfiesFromSettings(): Promise<void> {
  try {
    const { mobileSettings } = await import('./settings.js');
    const settings = await mobileSettings();
    await purgeExpiredSelfies(settings.selfieRetentionDays);
  } catch (error) {
    logger().error({ err: error }, 'App selfie purge failed');
  }
}
