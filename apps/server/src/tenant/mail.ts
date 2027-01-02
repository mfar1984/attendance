import { createTransport } from 'nodemailer';
import { z } from 'zod';

import { encryptSecret } from '../crypto.js';
import { loadEnv } from '../env.js';
import { logger } from '../logger.js';
import { ENCRYPTION_MODES, buildTransport } from '../notify/email.js';
import { controlRows, controlRun, refusal } from './control.js';

/**
 * Mail sent by the administrators: invitations, and nothing else.
 *
 * Each tenant has mail settings of its own for what it sends to its staff. These belong to none of
 * them. What is saved on the screen comes first; without it, the server's own environment.
 */
const SETTING = 'mail';

const stored = z.object({
  host: z.string(),
  port: z.number(),
  encryption: z.enum(ENCRYPTION_MODES),
  username: z.string(),
  passwordEncrypted: z.string().nullable(),
  fromName: z.string(),
  fromEmail: z.string(),
});
type Stored = z.infer<typeof stored>;

export const mailInput = stored.omit({ passwordEncrypted: true }).extend({
  host: z.string().trim().min(1).max(190).regex(/^[A-Za-z0-9.:_-]+$/),
  port: z.number().int().min(1).max(65_535),
  username: z.string().trim().max(190),
  fromName: z.string().trim().max(120),
  fromEmail: z.email().max(190),
  /** Left out to keep the one that is stored: it is never sent to the screen. */
  password: z.string().max(300).optional(),
});

async function read(): Promise<Stored | null> {
  const [row] = await controlRows<{ value: string }>('SELECT value FROM control_settings WHERE name = ?', [SETTING]);
  return row === undefined ? null : stored.parse(JSON.parse(row.value));
}

export async function mailSettings() {
  const saved = await read();
  const { CONTROL_SMTP_URL: url, CONTROL_MAIL_FROM: from } = loadEnv();
  if (saved === null) return { source: url && from ? ('server' as const) : null, mail: null };
  const { passwordEncrypted, ...mail } = saved;
  return { source: 'screen' as const, mail: { ...mail, passwordSet: passwordEncrypted !== null } };
}

export async function saveMail(input: z.infer<typeof mailInput>): Promise<void> {
  const { password, ...mail } = input;
  const before = await read();
  /*
   * A stored password goes only to the server it was given for. Otherwise pointing the address
   * somewhere else would hand it over without anybody having typed it.
   */
  const kept = before !== null && before.host === mail.host && before.username === mail.username ? before.passwordEncrypted : null;
  const passwordEncrypted =
    mail.username === '' ? null : password !== undefined && password !== '' ? encryptSecret(password) : kept;
  if (mail.username !== '' && passwordEncrypted === null) throw refusal(400, 'error.admin.mailPassword', 'password_needed');
  await controlRun(
    'INSERT INTO control_settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
    [SETTING, JSON.stringify({ ...mail, passwordEncrypted })],
  );
}

export async function removeMail(): Promise<void> {
  await controlRun('DELETE FROM control_settings WHERE name = ?', [SETTING]);
}

export interface Message {
  to: { name: string; address: string };
  subject: string;
  text: string;
}

/** Null when there is nothing to send with. */
async function sender(): Promise<((message: Message) => Promise<unknown>) | null> {
  const saved = await read();
  if (saved !== null) {
    const transport = buildTransport({ ...saved, authenticate: saved.username !== '', timeoutSeconds: 15 });
    const from = { name: saved.fromName, address: saved.fromEmail };
    return (message) => transport.sendMail({ ...message, from });
  }
  const { CONTROL_SMTP_URL: url, CONTROL_MAIL_FROM: from } = loadEnv();
  if (!url || !from) return null;
  return (message) => createTransport(url).sendMail({ ...message, from });
}

/** Whether it went. An invitation that could not be sent is passed on by hand instead. */
export async function sendMail(message: Message): Promise<boolean> {
  try {
    const send = await sender();
    if (send === null) return false;
    await send(message);
    return true;
  } catch (error) {
    logger().error({ err: error }, 'An invitation could not be sent');
    return false;
  }
}

/** For the test on the screen: what the mail server said, or null when the message was accepted. */
export async function testMail(message: Message): Promise<string | null> {
  const send = await sender();
  if (send === null) throw refusal(409, 'error.admin.mailNone', 'mail_not_set');
  try {
    await send(message);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message.slice(0, 400) : String(error);
  }
}
