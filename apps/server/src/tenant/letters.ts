import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join, resolve } from 'node:path';

import type { FastifyReply } from 'fastify';

import { loadEnv } from '../env.js';
import {
  DOCUMENT_KINDS,
  FILE_TYPES,
  MAX_DOCUMENT_BYTES,
  RefusedFile,
  downloadName,
  prepareFile,
} from '../hr/staff-records/files.js';
import { controlRows, controlRun, refusal, type TenantRecord } from './control.js';

/**
 * Letters that go with a tenant: the offer, the letter that accepts it, and anything alike.
 *
 * All of them optional. They belong to whoever runs the installation and not to the tenant, so
 * they are outside every tenant's folder and no tenant can read them.
 */
export const LETTER_KINDS = ['offer', 'acceptance', 'other'] as const;
export type LetterKind = (typeof LETTER_KINDS)[number];

/** Beside `tenants`, never inside it. */
export const CENTRAL_FOLDER = 'central';

export const lettersPath = (tenantId: number): string =>
  resolve(process.cwd(), loadEnv().STORAGE_DIR, CENTRAL_FOLDER, 'letters', String(tenantId));

interface LetterRow {
  id: number;
  kind: LetterKind;
  reference_no: string | null;
  letter_date: string | null;
  stored_name: string;
  mime: string;
  bytes: number;
  added_by: string;
  added_at: Date;
}

export async function listLetters(tenantId: number) {
  const rows = await controlRows<LetterRow>('SELECT * FROM tenant_letters WHERE tenant_id = ? ORDER BY id', [tenantId]);
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    referenceNo: row.reference_no,
    letterDate: row.letter_date,
    mime: row.mime,
    bytes: row.bytes,
    addedBy: row.added_by,
    addedAt: row.added_at,
  }));
}

export async function addLetter(
  tenant: TenantRecord,
  input: { kind: LetterKind; referenceNo: string | null; letterDate: string | null; bytes: Buffer; addedBy: string },
): Promise<void> {
  let file: ReturnType<typeof prepareFile>;
  try {
    file = prepareFile(input.bytes, DOCUMENT_KINDS, MAX_DOCUMENT_BYTES);
  } catch (error) {
    if (!(error instanceof RefusedFile)) throw error;
    if (error.reason === 'tooLarge') throw refusal(400, 'error.letter.size', 'file_refused');
    throw refusal(400, 'error.letter.kind', 'file_refused');
  }
  const directory = lettersPath(tenant.id);
  await mkdir(directory, { recursive: true });
  const storedName = `${randomBytes(16).toString('hex')}${FILE_TYPES[file.kind].ext}`;
  await writeFile(join(directory, storedName), file.bytes);
  try {
    await controlRun(
      `INSERT INTO tenant_letters (tenant_id, kind, reference_no, letter_date, stored_name, mime, bytes, added_by, added_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenant.id, input.kind, input.referenceNo, input.letterDate, storedName, file.mime, file.bytes.length, input.addedBy, new Date()],
    );
  } catch (error) {
    await unlink(join(directory, storedName)).catch(() => undefined);
    throw error;
  }
}

async function letterOrFail(tenantId: number, id: number): Promise<LetterRow> {
  const [row] = await controlRows<LetterRow>('SELECT * FROM tenant_letters WHERE id = ? AND tenant_id = ?', [id, tenantId]);
  if (row === undefined) throw refusal(404, 'error.letter.missing', 'not_found');
  return row;
}

export async function sendLetter(reply: FastifyReply, tenant: TenantRecord, id: number): Promise<FastifyReply> {
  const row = await letterOrFail(tenant.id, id);
  return reply
    .header('content-type', row.mime)
    .header('content-disposition', `inline; filename="${downloadName(row.reference_no ?? `${tenant.slug}-${String(row.id)}`, row.mime)}"`)
    .header('cache-control', 'private, no-store')
    .header('x-content-type-options', 'nosniff')
    .send(createReadStream(join(lettersPath(tenant.id), row.stored_name)));
}

export async function removeLetter(tenant: TenantRecord, id: number): Promise<void> {
  const row = await letterOrFail(tenant.id, id);
  await controlRun('DELETE FROM tenant_letters WHERE id = ?', [id]);
  await unlink(join(lettersPath(tenant.id), row.stored_name)).catch(() => undefined);
}
