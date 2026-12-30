/**
 * Staff complaints: the rules that do not need a database.
 *
 * ## Who sees a complaint
 *
 * Only an appointed handler (`complaint_handlers`) holding the screen's `view` grant, and never one
 * who is the person complained about or the named complainant. A role permission alone shows
 * nothing, so granting the screen to an administrator does not let them read complaints.
 *
 * ## Anonymous complaints
 *
 * Nothing stored names the complainant: no staff id, no time of day (every complaint carries a date
 * only, so an anonymous one does not stand out), attachments get a random file name and a generic
 * display name, and image metadata is removed before the file is written. The complainant follows
 * up with a code that is shown once; only its SHA-256 is stored.
 *
 * What this cannot hide is said on the form itself: the words and pictures sent, the fact that a
 * signed-in session made a request at that moment, and logs kept outside this application.
 */
import { createHash, randomBytes } from 'node:crypto';

export const COMPLAINT_STATUSES = ['new', 'in_review', 'resolved', 'dismissed'] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

/** Statuses a complaint may move to from each status. Closed ones can be reopened for review. */
const NEXT: Record<ComplaintStatus, ComplaintStatus[]> = {
  new: ['in_review', 'resolved', 'dismissed'],
  in_review: ['resolved', 'dismissed'],
  resolved: ['in_review'],
  dismissed: ['in_review'],
};

export function nextStatuses(from: ComplaintStatus): ComplaintStatus[] {
  return NEXT[from];
}

export function isClosed(status: string): boolean {
  return status === 'resolved' || status === 'dismissed';
}

/**
 * Why a status change is refused, or null.
 *
 * Closing needs an outcome, because the outcome is what the complainant reads.
 */
export function statusRefusal(
  from: ComplaintStatus,
  to: ComplaintStatus,
  outcome: string | null | undefined,
): 'same' | 'notAllowed' | 'outcomeRequired' | null {
  if (from === to) return 'same';
  if (!NEXT[from].includes(to)) return 'notAllowed';
  if (isClosed(to) && (outcome ?? '').trim().length === 0) return 'outcomeRequired';
  return null;
}

/**
 * Why this account may not see a complaint, or null when it may.
 *
 * The caller has already established that the account is an appointed handler. An anonymous
 * complaint has no complainant to compare with, which is the point of it.
 */
export function handlerConflict(
  viewerStaffId: number,
  complaint: { accusedStaffId: number | null; complainantStaffId: number | null },
): 'accused' | 'complainant' | null {
  if (complaint.accusedStaffId !== null && complaint.accusedStaffId === viewerStaffId) return 'accused';
  if (complaint.complainantStaffId !== null && complaint.complainantStaffId === viewerStaffId) {
    return 'complainant';
  }
  return null;
}

export function complaintRefNo(year: number, id: number): string {
  return `ADU-${String(year)}-${String(id).padStart(4, '0')}`;
}

// ---------------------------------------------------------------- follow-up code

/** Crockford's alphabet: no I, L, O or U, so a code read aloud or copied by hand survives. */
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** Sixteen characters, 80 bits, in four groups. */
export function newFollowUpCode(): { code: string; hash: string } {
  const bytes = randomBytes(16);
  let raw = '';
  for (const byte of bytes) raw += ALPHABET[byte & 31];
  const code = raw.match(/.{4}/g)!.join('-');
  return { code, hash: hashFollowUpCode(code) };
}

/** Upper case, without separators, with the letters people confuse mapped back. */
export function normaliseFollowUpCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1')
    .replace(/O/g, '0');
}

export function plausibleFollowUpCode(input: string): boolean {
  const code = normaliseFollowUpCode(input);
  return code.length === 16 && [...code].every((char) => ALPHABET.includes(char));
}

export function hashFollowUpCode(input: string): string {
  return createHash('sha256').update(normaliseFollowUpCode(input)).digest('hex');
}

// ---------------------------------------------------------------- attachments

export const MAX_COMPLAINT_FILES = 3;
export const MAX_COMPLAINT_FILE_BYTES = 4 * 1024 * 1024;

export type ComplaintFileKind = 'jpeg' | 'png' | 'pdf';

export const COMPLAINT_FILE_TYPES: Record<ComplaintFileKind, { ext: string; mime: string }> = {
  jpeg: { ext: '.jpg', mime: 'image/jpeg' },
  png: { ext: '.png', mime: 'image/png' },
  pdf: { ext: '.pdf', mime: 'application/pdf' },
};

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Recognised by content, never by the name or type the client declared. */
export function sniffComplaintFile(bytes: Buffer): ComplaintFileKind | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString('ascii') === '%PDF-') return 'pdf';
  return null;
}

/**
 * Which kinds a complaint accepts.
 *
 * A PDF can carry an author, the software that made it and its own creation time in places this
 * server cannot reliably clean, so an anonymous complaint takes pictures only.
 */
export function acceptedKinds(anonymous: boolean): ComplaintFileKind[] {
  return anonymous ? ['jpeg', 'png'] : ['jpeg', 'png', 'pdf'];
}

export class UnreadableImage extends Error {}

/**
 * A JPEG without its metadata.
 *
 * Every APPn segment goes except APP14 (Adobe), which decoders need to read the colours of some
 * files: that removes EXIF (camera, time, GPS), XMP, IPTC, ICC profiles, JFIF thumbnails and
 * multi-picture data. Comments go. Anything after the end marker goes too, which is where some
 * phones append a video. A file that does not parse is refused rather than stored as it came.
 */
export function stripJpeg(input: Buffer): Buffer {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) throw new UnreadableImage('not a JPEG');
  const out: Buffer[] = [input.subarray(0, 2)];
  let i = 2;
  let ended = false;

  while (i < input.length) {
    if (input[i] !== 0xff) throw new UnreadableImage('expected a marker');
    // Fill bytes before a marker are allowed.
    while (i < input.length && input[i] === 0xff) i += 1;
    if (i >= input.length) throw new UnreadableImage('truncated marker');
    const marker = input[i]!;
    i += 1;

    if (marker === 0xd9) {
      out.push(Buffer.from([0xff, 0xd9]));
      ended = true;
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      out.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (i + 2 > input.length) throw new UnreadableImage('truncated length');
    const length = input.readUInt16BE(i);
    if (length < 2 || i + length > input.length) throw new UnreadableImage('bad segment length');
    const end = i + length;
    const isApp = marker >= 0xe0 && marker <= 0xef;
    const keep = !(isApp && marker !== 0xee) && marker !== 0xfe;
    if (keep) out.push(Buffer.concat([Buffer.from([0xff, marker]), input.subarray(i, end)]));
    i = end;

    if (marker === 0xda) {
      // Entropy-coded data: runs until a marker that is not a stuffed byte or a restart.
      const dataStart = i;
      while (i < input.length) {
        if (input[i] === 0xff && i + 1 < input.length) {
          const next = input[i + 1]!;
          if (next === 0x00 || (next >= 0xd0 && next <= 0xd7) || next === 0xff) {
            i += next === 0xff ? 1 : 2;
            continue;
          }
          break;
        }
        i += 1;
      }
      out.push(input.subarray(dataStart, i));
    }
  }

  if (!ended) throw new UnreadableImage('no end marker');
  return Buffer.concat(out);
}

/** Chunks a PNG keeps: what it takes to draw the picture, and nothing that describes it. */
const PNG_KEEP = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND', 'tRNS', 'gAMA', 'cHRM', 'sRGB', 'sBIT', 'bKGD', 'pHYs']);

/**
 * A PNG without its metadata: text chunks, EXIF, timestamps, embedded profiles and anything this
 * list does not know. Data after the end chunk goes.
 */
export function stripPng(input: Buffer): Buffer {
  if (input.length < 8 || !input.subarray(0, 8).equals(PNG_SIGNATURE)) throw new UnreadableImage('not a PNG');
  const out: Buffer[] = [PNG_SIGNATURE];
  let i = 8;
  let ended = false;
  let sawHeader = false;

  while (i + 12 <= input.length) {
    const length = input.readUInt32BE(i);
    const type = input.subarray(i + 4, i + 8).toString('latin1');
    const end = i + 12 + length;
    if (end > input.length) throw new UnreadableImage('truncated chunk');
    if (!sawHeader && type !== 'IHDR') throw new UnreadableImage('IHDR must come first');
    sawHeader = true;
    if (PNG_KEEP.has(type)) out.push(input.subarray(i, end));
    i = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }

  if (!ended) throw new UnreadableImage('no IEND');
  return Buffer.concat(out);
}

/** The bytes to store: images cleaned, PDFs (named complaints only) as they came. */
export function cleanComplaintFile(kind: ComplaintFileKind, bytes: Buffer): Buffer {
  if (kind === 'jpeg') return stripJpeg(bytes);
  if (kind === 'png') return stripPng(bytes);
  return bytes;
}

/** A random name that says nothing about the complaint, the person or the original file. */
export function storedComplaintFileName(kind: ComplaintFileKind): string {
  return `${randomBytes(16).toString('hex')}${COMPLAINT_FILE_TYPES[kind].ext}`;
}

/** The same generic name for every complaint, so it never echoes what the sender called the file. */
export function complaintFileDisplayName(index: number, kind: ComplaintFileKind): string {
  return `Lampiran ${String(index + 1)}${COMPLAINT_FILE_TYPES[kind].ext}`;
}
