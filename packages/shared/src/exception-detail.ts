/**
 * The detail line of a finding (`attendance_exceptions.detail`): written once in Malay, read back
 * in the reader's language.
 *
 * The detail is stored as Malay prose, and rows written months ago carry it too, so an English
 * screen cannot depend on a key saved beside it: on 31 Dec 2026 the Problem Records screen and the
 * dashboard card showed "Blok 1: scan masuk 06:41 tanpa scan keluar" on an English screen. Each
 * writer builds its text with `exceptionDetailText`, and `readExceptionDetail` turns any text built
 * that way, old or new, back into a label key and its values. The Malay label is the same sentence
 * with slots, so a Malay screen shows exactly what is stored.
 *
 * Text that no pattern knows (a phone-app flag, a note typed by hand) comes back null and is shown
 * as stored. The stored text itself never changes: the engine compares it to tell whether a
 * finding was already raised.
 */
import type { LabelKey } from './labels.js';

/** The Malay text each writer stores. Changing one of these changes what is stored from then on. */
export const exceptionDetailText = {
  missingCheckOut: (block: number, time: string): string =>
    `Blok ${String(block)}: scan masuk ${time} tanpa scan keluar`,
  outsideRoster: (): string => 'Scan diterima tetapi tiada shift atau pola kerja untuk hari ini',
  unrecognisedFace: (terminal: string): string => `Terminal "${terminal}" gagal mengenali muka`,
  unknownEmployee: (id: string, terminal: string, nameOnTerminal?: string | null): string =>
    `ID "${id}" pada terminal "${terminal}" belum dipetakan ke Direktori Staf` +
    (nameOnTerminal ? ` (nama di terminal: ${nameOnTerminal})` : ''),
};

export interface ExceptionDetailLabel {
  key: LabelKey;
  vars: Record<string, string>;
}

/**
 * One pattern per sentence above, in the order tried. Each Malay label must render back to the
 * sentence it reads (checked in `scripts/test-exception-detail.mts`). The longer unknown-ID form
 * comes first, so a name on the terminal is not read as part of the terminal's name.
 */
const READERS: ReadonlyArray<{ key: LabelKey; pattern: RegExp; slots: readonly string[] }> = [
  {
    key: 'exceptions.text.missingCheckOut',
    pattern: /^Blok (\d+): scan masuk (.+) tanpa scan keluar$/s,
    slots: ['block', 'time'],
  },
  {
    key: 'exceptions.text.outsideRoster',
    pattern: /^Scan diterima tetapi tiada shift atau pola kerja untuk hari ini$/,
    slots: [],
  },
  {
    key: 'exceptions.text.unrecognisedFace',
    pattern: /^Terminal "(.*)" gagal mengenali muka$/s,
    slots: ['terminal'],
  },
  {
    key: 'exceptions.text.unknownEmployeeNamed',
    pattern: /^ID "(.*)" pada terminal "(.*)" belum dipetakan ke Direktori Staf \(nama di terminal: (.*)\)$/s,
    slots: ['id', 'terminal', 'name'],
  },
  {
    key: 'exceptions.text.unknownEmployee',
    pattern: /^ID "(.*)" pada terminal "(.*)" belum dipetakan ke Direktori Staf$/s,
    slots: ['id', 'terminal'],
  },
];

/** The label for a stored detail, or null when the text was not built by `exceptionDetailText`. */
export function readExceptionDetail(detail: string): ExceptionDetailLabel | null {
  for (const reader of READERS) {
    const match = reader.pattern.exec(detail);
    if (match === null) continue;
    const vars: Record<string, string> = {};
    reader.slots.forEach((slot, index) => {
      vars[slot] = match[index + 1] ?? '';
    });
    return { key: reader.key, vars };
  }
  return null;
}
