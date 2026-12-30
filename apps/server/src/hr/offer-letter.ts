/**
 * Offer letters: the rules that do not need the database.
 *
 * ## The answer link
 *
 * A candidate answers through a link carrying a random token. Only the SHA-256 of the token is
 * stored, so a copy of the database (a backup, a dump taken for support) cannot be used to answer
 * anybody's offer. The token itself exists in two places only: the message that carried it, and
 * the response that showed it once to the administrator who chose to pass it on by hand.
 *
 * The link stops working:
 *  - after one answer (the update is conditional on the letter still being `sent`);
 *  - at the end of `expiresOn`, in the organisation's time zone;
 *  - when the letter is withdrawn;
 *  - when the letter is sent again, because a new token replaces the stored hash.
 *
 * ## Wording
 *
 * A letter keeps its own copy of the template's text, so editing a template later does not change
 * a letter already written or sent. The placeholders are filled when the letter is shown, from
 * the letter's own fields; a sent letter's fields are frozen, so what the candidate reads cannot
 * move after it was sent.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { renderPdf, type PdfBlock } from './pdf.js';

export const OFFER_STATUSES = ['draft', 'sent', 'accepted', 'declined', 'withdrawn'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];

/** What a list shows: `sent` past its date reads as `expired` without the row being rewritten. */
export type OfferDisplayStatus = OfferStatus | 'expired';

/** The placeholders a template may use. Kept in one list so the editor and the check agree. */
export const OFFER_PLACEHOLDERS = [
  'candidateName',
  'position',
  'department',
  'salary',
  'startDate',
  'expiresOn',
  'letterNo',
  'letterDate',
  'organisation',
] as const;
export type OfferPlaceholder = (typeof OFFER_PLACEHOLDERS)[number];

/** A token long enough that guessing one is not a plan: 32 random bytes, URL-safe. */
export function newAnswerToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashAnswerToken(token) };
}

export function hashAnswerToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

/** A token that cannot be one of ours is refused before the database is asked. */
export function plausibleToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

/** Constant-time comparison of two hex hashes, for the one place a hash is compared in code. */
export function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

/** Compares two date-only values (UTC midnight) by calendar day. */
function dayKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** True once `today` (date-only, organisation time zone) is after the last day of the offer. */
export function offerExpired(expiresOn: Date, today: Date): boolean {
  return dayKey(today) > dayKey(expiresOn);
}

export function displayStatus(status: string, expiresOn: Date, today: Date): OfferDisplayStatus {
  if (status === 'sent' && offerExpired(expiresOn, today)) return 'expired';
  return (OFFER_STATUSES as readonly string[]).includes(status) ? (status as OfferStatus) : 'draft';
}

/** Why a link cannot be answered, or null when it can. */
export type AnswerRefusal = 'answered' | 'withdrawn' | 'expired' | 'notSent';

export function answerRefusal(status: string, expiresOn: Date, today: Date): AnswerRefusal | null {
  if (status === 'accepted' || status === 'declined') return 'answered';
  if (status === 'withdrawn') return 'withdrawn';
  if (status !== 'sent') return 'notSent';
  if (offerExpired(expiresOn, today)) return 'expired';
  return null;
}

/** Problems with the dates or the salary, or null when the letter may be saved. */
export type OfferRefusal = 'badSalary' | 'expiresBeforeToday' | 'startBeforeExpiry';

export function checkOfferTerms(input: {
  offeredSalary: number;
  startDate: Date;
  expiresOn: Date;
  today: Date;
}): OfferRefusal | null {
  if (!Number.isFinite(input.offeredSalary) || input.offeredSalary <= 0) return 'badSalary';
  if (Math.round(input.offeredSalary * 100) !== input.offeredSalary * 100) return 'badSalary';
  if (dayKey(input.expiresOn) < dayKey(input.today)) return 'expiresBeforeToday';
  // A candidate has to be able to answer before the day they are meant to start.
  if (dayKey(input.startDate) < dayKey(input.expiresOn)) return 'startBeforeExpiry';
  return null;
}

const MONTHS_MS = [
  'Januari',
  'Februari',
  'Mac',
  'April',
  'Mei',
  'Jun',
  'Julai',
  'Ogos',
  'September',
  'Oktober',
  'November',
  'Disember',
];

/** "1 Februari 2027". Letters are written in Malay; the template's own words decide the rest. */
export function letterDate(value: Date): string {
  return `${String(value.getUTCDate())} ${MONTHS_MS[value.getUTCMonth()]!} ${String(value.getUTCFullYear())}`;
}

/** "RM 3,500.00", computed in sen so no float rounding reaches the letter. */
export function ringgit(amount: number): string {
  const sen = Math.round(amount * 100);
  const whole = Math.trunc(sen / 100);
  const cents = String(Math.abs(sen % 100)).padStart(2, '0');
  return `RM ${whole.toLocaleString('en-US')}.${cents}`;
}

export interface OfferLetterFields {
  letterNo: string;
  candidateName: string;
  position: string;
  department: string | null;
  offeredSalary: number;
  startDate: Date;
  expiresOn: Date;
  /** The date printed on the letter: when it was sent, or today for a draft. */
  issuedOn: Date;
  organisation: string;
}

export function offerVars(fields: OfferLetterFields): Record<OfferPlaceholder, string> {
  return {
    candidateName: fields.candidateName,
    position: fields.position,
    department: fields.department ?? '-',
    salary: ringgit(fields.offeredSalary),
    startDate: letterDate(fields.startDate),
    expiresOn: letterDate(fields.expiresOn),
    letterNo: fields.letterNo,
    letterDate: letterDate(fields.issuedOn),
    organisation: fields.organisation || '-',
  };
}

const PLACEHOLDER = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** Fills `{{name}}`. An unknown name prints a dash, never the template syntax. */
export function fillOffer(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER, (_match, name: string) => vars[name] ?? '-');
}

/** Placeholders a template uses that no letter can fill, so the editor can refuse them. */
export function unknownOfferPlaceholders(text: string): string[] {
  const allowed = new Set<string>(OFFER_PLACEHOLDERS);
  const found = new Set<string>();
  for (const match of text.matchAll(PLACEHOLDER)) {
    const name = match[1]!;
    if (!allowed.has(name)) found.add(name);
  }
  return [...found];
}

/** The letter as a PDF: heading block, the filled body, and the answer the candidate gave. */
export function offerPdf(input: {
  fields: OfferLetterFields;
  subject: string;
  body: string;
  answer?: { accepted: boolean; on: Date; note: string | null } | null;
}): Buffer {
  const vars = offerVars(input.fields);
  const blocks: PdfBlock[] = [
    { text: input.fields.organisation || ' ', size: 15, bold: true },
    { text: `No. Rujukan: ${input.fields.letterNo}`, size: 9, gap: 6 },
    { text: `Tarikh: ${vars.letterDate}`, size: 9 },
    { text: input.fields.candidateName, gap: 18, bold: true },
    { text: fillOffer(input.subject, vars).toUpperCase(), gap: 14, bold: true },
  ];
  for (const paragraph of fillOffer(input.body, vars).split(/\n{2,}/)) {
    blocks.push({ text: paragraph.trim(), gap: 9 });
  }
  if (input.answer) {
    const verdict = input.answer.accepted ? 'DITERIMA' : 'DITOLAK';
    blocks.push({
      text: `Jawapan calon: ${verdict} pada ${letterDate(input.answer.on)}`,
      gap: 22,
      bold: true,
    });
    if (input.answer.note) blocks.push({ text: `Catatan calon: ${input.answer.note}`, size: 10 });
  }
  return renderPdf(blocks, {
    title: `${input.fields.letterNo} ${input.fields.candidateName}`,
    footer: `${input.fields.letterNo} · ${input.fields.organisation}`,
  });
}

/** The template a fresh installation offers until HR writes its own. */
export const DEFAULT_OFFER_TEMPLATE = {
  name: 'Surat tawaran standard',
  subject: 'Tawaran jawatan {{position}}',
  body: [
    'Tuan/Puan {{candidateName}},',
    '',
    'Sukacita dimaklumkan bahawa {{organisation}} menawarkan jawatan {{position}} di {{department}} kepada tuan/puan.',
    '',
    'Gaji pokok yang ditawarkan ialah {{salary}} sebulan. Tarikh mula bertugas ialah {{startDate}}.',
    '',
    'Sila nyatakan jawapan tuan/puan melalui pautan yang disertakan sebelum atau pada {{expiresOn}}. Tawaran ini terbatal dengan sendirinya selepas tarikh tersebut.',
    '',
    'Sekian, terima kasih.',
    '',
    'Bahagian Sumber Manusia',
    '{{organisation}}',
  ].join('\n'),
};

/** "ST-202612-001". The sequence restarts each month, like the other request numbers. */
export function offerLetterNo(yearMonth: string, highest: number): string {
  return `ST-${yearMonth}-${String(Math.max(highest, 0) + 1).padStart(3, '0')}`;
}

export function offerSequence(letterNo: string): number {
  const match = /^ST-\d{6}-(\d+)$/.exec(letterNo);
  return match?.[1] ? Number(match[1]) : 0;
}
