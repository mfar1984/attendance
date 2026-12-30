import { createReadStream } from 'node:fs';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import type { FastifyReply, FastifyRequest } from 'fastify';

import { db } from '../../db.js';
import { loadEnv } from '../../env.js';
import { conflict, notFound, unauthorized } from '../../http.js';
import { recordActivity } from '../../logging/activity.js';

/**
 * Receipts and supporting documents, shared by the back office and a person's own applications.
 *
 * Moved out of `routes/hr-receipts.ts` so the two callers accept the same files, refuse the same
 * changes after a decision and name the stored file the same way. A self-service caller passes its
 * own staff id as the scope: a file on somebody else's request then answers "not found", whether
 * the request is to upload, read or remove it.
 */

/**
 * Recognised by content, never by the name or the declared type the client sent.
 *
 * PDF is accepted here and not for avatars, because a receipt routinely arrives as one — a scanner
 * or a bank statement produces PDF, and refusing it would push people into photographing a screen.
 * SVG is refused: it is an XML document that can carry script, served from this origin.
 */
const SIGNATURES: Array<{ ext: string; mime: string; test: (head: Buffer) => boolean }> = [
  {
    ext: '.png',
    mime: 'image/png',
    test: (head) =>
      head.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
  {
    ext: '.jpg',
    mime: 'image/jpeg',
    test: (head) => head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff,
  },
  {
    ext: '.webp',
    mime: 'image/webp',
    test: (head) =>
      head.subarray(0, 4).toString('ascii') === 'RIFF' &&
      head.subarray(8, 12).toString('ascii') === 'WEBP',
  },
  {
    ext: '.pdf',
    mime: 'application/pdf',
    test: (head) => head.subarray(0, 5).toString('ascii') === '%PDF-',
  },
];

export const MAX_ATTACHMENT_BYTES = 4 * 1024 * 1024;

export type AttachmentKind = 'claimReceipt' | 'expenseReceipt' | 'leaveDocument';

export interface AttachmentScope {
  /** Set by a self-service caller: only this person's requests are visible. */
  staffId?: number;
}

interface Target {
  ownerStaffId: number;
  status: string;
  path: string | null;
  /** How the activity log names the request. */
  label: string;
  /** The stored file's name, before the timestamp and extension. */
  filePrefix: string;
}

interface KindRules {
  folder: 'receipts' | 'leave';
  missing: string;
  noFile: string;
  /** The noun in "Receipt cannot be changed after the decision". */
  noun: 'Resit' | 'Dokumen';
  subject: 'Tuntutan' | 'Permohonan';
  activity: { uploaded: string; removed: string };
  load: (id: number) => Promise<Target | null>;
  setPath: (id: number, path: string | null) => Promise<void>;
}

const RULES: Record<AttachmentKind, KindRules> = {
  /*
   * Attached to a line, not to the claim: each cost carries its own paper, and the decide endpoint
   * refuses a claim with any line still missing what its category demands.
   */
  claimReceipt: {
    folder: 'receipts',
    missing: 'Baris tuntutan tidak dijumpai',
    noFile: 'Tiada resit dilampirkan',
    noun: 'Resit',
    subject: 'Tuntutan',
    activity: { uploaded: 'claim.receipt.uploaded', removed: 'claim.receipt.removed' },
    load: async (id) => {
      const row = await db().claimItem.findUnique({
        where: { id },
        include: { claim: { select: { id: true, requestNo: true, status: true, staffId: true } } },
      });
      if (!row) return null;
      return {
        ownerStaffId: row.claim.staffId,
        status: row.claim.status,
        path: row.receiptPath,
        label: `${row.claim.requestNo} baris #${String(id)}`,
        filePrefix: `claim-${String(row.claimRequestId)}-${String(id)}`,
      };
    },
    setPath: async (id, path) => {
      await db().claimItem.update({ where: { id }, data: { receiptPath: path } });
    },
  },
  /*
   * An expense has no rated category to derive an amount from, so the receipt is the entire basis
   * of the figure. There is no such thing as an expense that does not need one.
   */
  expenseReceipt: {
    folder: 'receipts',
    missing: 'Permohonan perbelanjaan tidak dijumpai',
    noFile: 'Tiada resit dilampirkan',
    noun: 'Resit',
    subject: 'Permohonan',
    activity: { uploaded: 'expense.receipt.uploaded', removed: 'expense.receipt.removed' },
    load: async (id) => {
      const row = await db().expenseRequest.findUnique({ where: { id } });
      if (!row) return null;
      return {
        ownerStaffId: row.staffId,
        status: row.status,
        path: row.receiptPath,
        label: row.requestNo,
        filePrefix: `expense-${String(id)}`,
      };
    },
    setPath: async (id, path) => {
      await db().expenseRequest.update({ where: { id }, data: { receiptPath: path } });
    },
  },
  /*
   * Checked on approval rather than on filing: somebody files sick leave the morning they see the
   * doctor, and the certificate arrives later that day.
   */
  leaveDocument: {
    folder: 'leave',
    missing: 'Permohonan cuti tidak dijumpai',
    noFile: 'Tiada dokumen dilampirkan',
    noun: 'Dokumen',
    subject: 'Permohonan',
    activity: { uploaded: 'leave.document.uploaded', removed: 'leave.document.removed' },
    load: async (id) => {
      const row = await db().leaveRequest.findUnique({ where: { id } });
      if (!row) return null;
      return {
        ownerStaffId: row.staffId,
        status: row.status,
        path: row.documentPath,
        label: `Cuti #${String(id)}`,
        filePrefix: `leave-${String(id)}`,
      };
    },
    setPath: async (id, path) => {
      await db().leaveRequest.update({ where: { id }, data: { documentPath: path } });
    },
  },
};

function directoryFor(rules: KindRules): string {
  return resolve(process.cwd(), loadEnv().STORAGE_DIR, rules.folder);
}

/** The request, or "not found" when it does not exist or is outside the scope. */
async function targetFor(rules: KindRules, id: number, scope: AttachmentScope): Promise<Target> {
  const target = await rules.load(id);
  if (!target) throw notFound(rules.missing);
  if (scope.staffId !== undefined && target.ownerStaffId !== scope.staffId) {
    throw notFound(rules.missing);
  }
  return target;
}

/**
 * Stores one file against a request that is still pending.
 *
 * Refused once decided: the file is the evidence the decision was made against, and replacing it
 * afterwards would leave an approved figure justified by a document nobody who approved it saw.
 */
export async function uploadAttachment(
  request: FastifyRequest,
  kind: AttachmentKind,
  id: number,
  scope: AttachmentScope = {},
): Promise<{ ok: true; contentType: string }> {
  if (!request.user) throw unauthorized();
  const rules = RULES[kind];
  const target = await targetFor(rules, id, scope);
  if (target.status !== 'pending') {
    throw conflict(
      `${rules.subject} ini sudah ${target.status}. ${rules.noun} tidak boleh ditukar selepas keputusan.`,
    );
  }

  const part = await request.file({ limits: { fileSize: MAX_ATTACHMENT_BYTES, files: 1 } });
  if (!part) throw conflict('Tiada fail dihantar.');

  const bytes = await part.toBuffer().catch(() => null);
  if (bytes === null || bytes.length > MAX_ATTACHMENT_BYTES) {
    throw conflict(`Fail melebihi ${String(MAX_ATTACHMENT_BYTES / 1024 / 1024)} MB.`);
  }
  if (bytes.length === 0) throw conflict('Fail kosong.');

  const match = SIGNATURES.find((entry) => entry.test(bytes));
  if (!match) {
    throw conflict(
      'Fail itu bukan PDF, PNG, JPEG atau WEBP. SVG tidak diterima — ia dokumen XML yang ' +
        'boleh membawa skrip, dan ia akan dihidangkan dari origin yang sama dengan ' +
        'aplikasi ini.',
    );
  }

  const directory = directoryFor(rules);
  await mkdir(directory, { recursive: true });

  const name = `${target.filePrefix}-${String(Date.now())}${match.ext}`;
  await writeFile(join(directory, name), bytes);
  await rules.setPath(id, name);

  // Removed only after the row points elsewhere, so a failed write never leaves the request
  // naming a file that is already gone.
  if (target.path !== null && target.path !== name) {
    await unlink(join(directory, target.path)).catch(() => undefined);
  }

  await recordActivity({
    request,
    action: rules.activity.uploaded,
    category: 'schedule',
    detail: `${target.label}: ${match.mime}, ${String(Math.round(bytes.length / 1024))} KB`,
  });

  return { ok: true, contentType: match.mime };
}

/**
 * Serves the file inline, privately and with `nosniff`, under a name the server chose.
 *
 * A receipt is a financial document naming a payee and an amount; a shared cache must not hold it.
 */
export async function serveAttachment(
  reply: FastifyReply,
  kind: AttachmentKind,
  id: number,
  scope: AttachmentScope = {},
): Promise<FastifyReply> {
  const rules = RULES[kind];
  const target = await targetFor(rules, id, scope);
  if (target.path === null) throw notFound(rules.noFile);
  const stored = target.path;

  const mime =
    SIGNATURES.find((entry) => stored.endsWith(entry.ext))?.mime ?? 'application/octet-stream';

  return reply
    .header('content-type', mime)
    .header('cache-control', 'private, max-age=0, must-revalidate')
    .header('x-content-type-options', 'nosniff')
    .send(createReadStream(join(directoryFor(rules), stored)));
}

/** Takes the file off a request that is still pending. */
export async function removeAttachment(
  request: FastifyRequest,
  kind: AttachmentKind,
  id: number,
  scope: AttachmentScope = {},
): Promise<{ ok: true }> {
  if (!request.user) throw unauthorized();
  const rules = RULES[kind];
  const target = await targetFor(rules, id, scope);
  if (target.status !== 'pending') {
    throw conflict(`${rules.subject} ini sudah ${target.status}. ${rules.noun} tidak boleh dibuang.`);
  }
  if (target.path === null) throw notFound(rules.noFile);

  await rules.setPath(id, null);
  await unlink(join(directoryFor(rules), target.path)).catch(() => undefined);

  await recordActivity({
    request,
    action: rules.activity.removed,
    category: 'schedule',
    level: 'warn',
    detail: target.label,
  });

  return { ok: true };
}
