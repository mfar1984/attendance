import { randomBytes } from 'node:crypto';

import { hashPassword } from '../auth/service.js';
import { db } from '../db.js';

/**
 * The published Pin TAMs app: one build for every organisation.
 *
 * A build made for one organisation carries a client id from that organisation's own list. The
 * published app cannot, because it does not know whose phone it is on until somebody signs in. It
 * carries one of these instead, and each organisation gets its own row the first time one of its
 * people signs in, so an administrator can still suspend it or raise its minimum version on the
 * App clients tab without affecting anybody else's.
 *
 * A client id is public in either case: it is compiled into an installation file. It opens
 * nothing by itself, and the phone app stays off until the organisation turns it on.
 */
export const STORE_APPS = {
  'pintams-android': { name: 'Pin TAMs (Android)', platform: 'android' },
  'pintams-ios': { name: 'Pin TAMs (iPhone)', platform: 'ios' },
} as const;

export function isStoreApp(clientId: string): clientId is keyof typeof STORE_APPS {
  return Object.hasOwn(STORE_APPS, clientId);
}

/** Adds this organisation's row for the published app, once. An existing row is never changed. */
export async function ensureStoreApp(clientId: string): Promise<void> {
  if (!isStoreApp(clientId)) return;
  const prisma = db();
  if ((await prisma.appClient.findUnique({ where: { clientId }, select: { id: true } })) !== null) return;
  await prisma.appClient.createMany({
    // The column is required; nobody is ever shown this secret and the app does not use one.
    data: [{ clientId, ...STORE_APPS[clientId], secretHash: await hashPassword(randomBytes(24).toString('base64url')) }],
    skipDuplicates: true,
  });
}
