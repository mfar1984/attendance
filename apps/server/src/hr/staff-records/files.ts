/**
 * Files kept on a staff record (documents) and on an announcement (the PDF attachment).
 *
 * The same safety as complaint attachments (`hr/complaints.ts`), reused rather than copied:
 *
 *  - the kind is decided from the bytes (`sniffComplaintFile`), never from the file name or the
 *    type the browser declared;
 *  - JPEG and PNG are re-written without their metadata (camera, time, GPS) before they are stored;
 *  - the stored name is random and says nothing about the person or the original file, and the
 *    original file name is not kept at all;
 *  - the name a download carries is built from the title HR typed, reduced to plain characters, so
 *    nothing a client sent reaches a response header.
 */
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import type { FastifyReply } from 'fastify';

import { loadEnv } from '../../env.js';
import {
  COMPLAINT_FILE_TYPES,
  UnreadableImage,
  cleanComplaintFile,
  sniffComplaintFile,
  type ComplaintFileKind,
} from '../complaints.js';

export type StoredFileKind = ComplaintFileKind;
export const FILE_TYPES = COMPLAINT_FILE_TYPES;

/** A document: a scanned contract or a permit can be a long PDF. */
export const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;
/** An announcement attachment: one PDF. */
export const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

export const DOCUMENT_KINDS: StoredFileKind[] = ['jpeg', 'png', 'pdf'];
export const ATTACHMENT_KINDS: StoredFileKind[] = ['pdf'];

export type Folder = 'staff-documents' | 'announcements';

export function folderPath(folder: Folder): string {
  return resolve(process.cwd(), loadEnv().STORAGE_DIR, folder);
}

export class RefusedFile extends Error {
  constructor(readonly reason: 'empty' | 'tooLarge' | 'kind' | 'unreadable') {
    super(reason);
  }
}

/** Checks and cleans the bytes; throws `RefusedFile` with the reason. Writes nothing. */
export function prepareFile(
  bytes: Buffer,
  allowed: StoredFileKind[],
  maxBytes: number,
): { kind: StoredFileKind; bytes: Buffer; mime: string; sha256: string } {
  if (bytes.length === 0) throw new RefusedFile('empty');
  if (bytes.length > maxBytes) throw new RefusedFile('tooLarge');
  const kind = sniffComplaintFile(bytes);
  if (kind === null || !allowed.includes(kind)) throw new RefusedFile('kind');
  let cleaned: Buffer;
  try {
    cleaned = cleanComplaintFile(kind, bytes);
  } catch (error) {
    if (error instanceof UnreadableImage) throw new RefusedFile('unreadable');
    throw error;
  }
  return { kind, bytes: cleaned, mime: FILE_TYPES[kind].mime, sha256: createHash('sha256').update(cleaned).digest('hex') };
}

/** Writes the prepared bytes under a random name and returns that name. */
export async function storeFile(folder: Folder, kind: StoredFileKind, bytes: Buffer): Promise<string> {
  const directory = folderPath(folder);
  await mkdir(directory, { recursive: true });
  const storedName = `${randomBytes(16).toString('hex')}${FILE_TYPES[kind].ext}`;
  await writeFile(join(directory, storedName), bytes);
  return storedName;
}

export async function removeFile(folder: Folder, storedName: string | null): Promise<void> {
  if (storedName === null || !/^[0-9a-f]{32}\.(jpg|png|pdf)$/.test(storedName)) return;
  await unlink(join(folderPath(folder), storedName)).catch(() => undefined);
}

/**
 * A download name from a title: letters, digits, space, dot, dash and underscore only, at most
 * eighty characters, with the extension the bytes decided. Anything else becomes a dash, so a
 * quote or a line break typed into a title cannot reach the header.
 */
export function downloadName(title: string, mime: string): string {
  const ext = Object.values(FILE_TYPES).find((type) => type.mime === mime)?.ext ?? '';
  const base = title
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^A-Za-z0-9 ._-]+/g, '-')
    .replace(/\s*-[\s-]*/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/\.{2,}/g, '.')
    .replace(/^[-. ]+|[-. ]+$/g, '')
    .slice(0, 80);
  return `${base.length > 0 ? base : 'dokumen'}${ext}`;
}

export function sendStoredFile(
  reply: FastifyReply,
  folder: Folder,
  file: { storedName: string; mime: string; name: string },
  disposition: 'inline' | 'attachment',
) {
  return reply
    .header('content-type', file.mime)
    .header('content-disposition', `${disposition}; filename="${file.name}"`)
    .header('cache-control', 'private, no-store')
    .header('x-content-type-options', 'nosniff')
    .send(createReadStream(join(folderPath(folder), file.storedName)));
}

/** The sentence a refused file is answered with. */
export function refusalMessage(reason: RefusedFile['reason'], allowed: StoredFileKind[], maxBytes: number): string {
  if (reason === 'empty') return 'Fail kosong.';
  if (reason === 'tooLarge') return `Fail mesti tidak melebihi ${String(maxBytes / 1024 / 1024)} MB.`;
  if (reason === 'unreadable') return 'Gambar itu tidak dapat dibaca. Simpan semula gambar itu dan cuba lagi.';
  return allowed.length === 1 ? 'Lampiran mesti PDF.' : 'Fail mesti JPEG, PNG atau PDF.';
}

/** The multipart limit errors, as sentences. Null for anything that is not one. */
export function multipartRefusal(error: unknown, maxBytes: number): string | null {
  const code = (error as { code?: string }).code ?? '';
  if (code === 'FST_REQ_FILE_TOO_LARGE') return `Fail mesti tidak melebihi ${String(maxBytes / 1024 / 1024)} MB.`;
  if (code === 'FST_FILES_LIMIT') return 'Satu fail sahaja bagi setiap muat naik.';
  if (code === 'FST_FIELDS_LIMIT' || code === 'FST_PARTS_LIMIT') return 'Borang mengandungi terlalu banyak medan.';
  if (code.startsWith('FST_')) return 'Borang tidak dapat dibaca.';
  return null;
}
