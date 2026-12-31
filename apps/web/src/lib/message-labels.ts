import { LABELS, type LabelKey } from '@attendance/shared';

/**
 * The reader's wording for a message the server sent as a label key.
 *
 * The server writes its refusals in the source language, so a reader on the English screen got
 * "Peranan anda tiada kebenaran …". A refusal now also carries `messageKey` and `messageParams`,
 * and this turns them into the reader's words. It lives outside React because `api.ts` builds
 * the error before any component sees it; the translation provider hands it the dictionary
 * whenever that changes. Until then (or for a key this build does not know) the registry's
 * source wording is used, which is what the server sent anyway.
 */
let entries: Readonly<Record<string, { text: string }>> = {};

export function setMessageEntries(next: Readonly<Record<string, { text: string }>>): void {
  entries = next;
}

const isLabelKey = (key: string): key is LabelKey => Object.prototype.hasOwnProperty.call(LABELS, key);

/** One label in the reader's language, or null when the key is not a label. */
export function labelText(key: string): string | null {
  if (!isLabelKey(key)) return null;
  return entries[key]?.text ?? LABELS[key];
}

/**
 * The whole message. A slot whose value is itself a label key (a screen's or an action's name)
 * is translated too; any other value is used as it is. Null when the key is unknown, so the
 * caller keeps the server's own text.
 */
export function messageFromKey(key: string, params?: Record<string, unknown>): string | null {
  const text = labelText(key);
  if (text === null) return null;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params?.[name];
    if (typeof value !== 'string') return whole;
    return labelText(value) ?? value;
  });
}
