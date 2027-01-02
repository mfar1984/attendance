import { readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { labelEntries } from '@attendance/shared';

/**
 * What a new tenant's database is built from, and the wording shown before anybody has signed in.
 *
 * `npm run build:tenant-assets` writes the first two from `schema.prisma` and the translation
 * files, as part of the production build. This file is at the same depth in `src` and in `dist`.
 */
const ASSETS = new URL('../../tenant-assets/', import.meta.url);
const MIGRATIONS = new URL('../../prisma/migrations/', import.meta.url);

async function asset(name: string): Promise<string> {
  try {
    return await readFile(new URL(name, ASSETS), 'utf8');
  } catch {
    throw new Error(`${fileURLToPath(new URL(name, ASSETS))} is missing. Run: npm run build:tenant-assets`);
  }
}

export const schemaSql = (): Promise<string> => asset('schema.sql');

/** Every migration in order. Each is safe to run again, so a tenant is brought up to date with all. */
export async function migrations(): Promise<Array<{ name: string; sql: string }>> {
  const names = (await readdir(MIGRATIONS)).filter((name) => /^\d{3}-.+\.sql$/.test(name)).sort();
  return Promise.all(names.map(async (name) => ({ name, sql: await readFile(new URL(name, MIGRATIONS), 'utf8') })));
}

let english: Promise<Record<string, string>> | null = null;

export function englishLabels(): Promise<Record<string, string>> {
  english ??= asset('labels-en.json').then(
    (text) => JSON.parse(text) as Record<string, string>,
    (error: unknown) => {
      english = null;
      throw error;
    },
  );
  return english;
}

/** What somebody with no session is shown: only these pages' words. */
const SHARED = /^(?:login|invite|offerPublic|error|admin\.twoFactor)\.|^(?:app\.|action\.|shell\.user\.signOut$)/;

/** The product's own wording, for the pages that belong to no tenant. */
export async function sharedDictionary(
  locale: string | undefined,
  everything: boolean,
): Promise<{
  locale: string;
  isSource: boolean;
  entries: Record<string, { id: number; text: string; translated: boolean }>;
}> {
  const source = locale === 'ms';
  const words = source ? {} : await englishLabels();
  return {
    locale: source ? 'ms' : 'en',
    isSource: source,
    entries: Object.fromEntries(
      labelEntries()
        .filter((label) => everything || SHARED.test(label.key))
        .map((label) => [
          label.key,
          { id: 0, text: words[label.key] ?? label.sourceText, translated: words[label.key] !== undefined },
        ]),
    ),
  };
}
