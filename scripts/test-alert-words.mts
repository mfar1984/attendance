/**
 * The bell's alerts in the reader's language (`apps/server/src/routes/alerts.ts`).
 *
 *   RUN_WORKERS=false node --env-file=.env node_modules/tsx/dist/cli.mjs scripts/test-alert-words.mts
 *
 * On 31 Dec 2026 the bell showed Malay on an English screen, because the words were written in the
 * route. Checked here: every alert label has English with the same slots and no Malay left in it;
 * the route, called as an account that may see everything, sends a known key and values with each
 * alert; the Malay it still sends is the label filled in, word for word what it sent before; and
 * the same values fill the English label completely. Reads only.
 */
import Fastify from 'fastify';
import { LABELS, type LabelKey } from '@attendance/shared';

import * as EN_SETS from './translations/en.js';

let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}

const english: Record<string, string> = Object.assign({}, ...Object.values(EN_SETS));
const fill = (text: string, vars: Record<string, string | number>): string =>
  text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
const slots = (text: string): string => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const MALAY_WORDS = /\b(belum|menunggu|tiada|staf|aduan|sijil|rekod|daripadanya|hampir|tamat|tempoh|sambungan|pangkalan|berumur)\b/i;

// ------------------------------------------------------------------ the labels
console.log('\nLabel loceng: Inggeris lengkap');
const keys = (Object.keys(LABELS) as LabelKey[]).filter((key) => key.startsWith('shell.alert.'));
check('39 label shell.alert.*', keys.length, 39);
check('setiap satu ada Inggeris', keys.filter((key) => !english[key]), []);
check('slot sama dalam kedua-dua bahasa', keys.filter((key) => slots(LABELS[key]) !== slots(english[key] ?? '')), []);
check('tiada perkataan Melayu dalam Inggeris', keys.filter((key) => MALAY_WORDS.test(english[key] ?? '')), []);

// ------------------------------------------------------------------ the route
console.log('\n/api/alerts sebagai akaun yang boleh melihat semua');
const { alertRoutes } = await import('../apps/server/src/routes/alerts.js');
const { fullPermissions } = await import('../apps/server/src/auth/permissions.js');
const { db, disconnectDb } = await import('../apps/server/src/db.js');
// Every account belongs to a staff record (`user_accounts.staffId` is required), so this one does too.
const someone = await db().staff.findFirst({ orderBy: { id: 'asc' }, select: { id: true } });
if (someone === null) throw new Error('Tiada staf dalam pangkalan data ini untuk ujian.');
const app = Fastify({ logger: false });
app.decorateRequest('user', undefined);
app.addHook('onRequest', async (request) => {
  (request as unknown as { user: unknown }).user = {
    accountId: 0,
    staffId: someone.id,
    employeeNo: null,
    fullName: 'Ujian Loceng',
    email: 'ujian-loceng@ujian.invalid',
    accountType: 'admin',
    roleName: 'ujian',
    roleId: 0,
    permissions: fullPermissions(),
    locale: null,
  };
});
await app.register(alertRoutes);
await app.ready();
try {
  const response = await app.inject({ method: 'GET', url: '/api/alerts' });
  check('status 200', response.statusCode, 200);
  if (response.statusCode !== 200) console.log(response.body.slice(0, 600));
  type Sent = { id: string; title: string; detail: string; titleKey: string; titleVars: Record<string, string | number>; detailKey: string; detailVars: Record<string, string | number> };
  const alerts = (response.json() as { alerts: Sent[] }).alerts;
  console.log(`  (${String(alerts.length)} amaran: ${alerts.map((alert) => alert.id).join(', ')})`);
  check('sekurang-kurangnya satu amaran untuk diuji', alerts.length > 0, true);
  for (const alert of alerts) {
    const known = alert.titleKey in LABELS && alert.detailKey in LABELS;
    check(`${alert.id}: kunci dikenali`, known, true);
    if (!known) continue;
    check(`${alert.id}: Melayu = label diisi`, [alert.title, alert.detail], [
      fill(LABELS[alert.titleKey as LabelKey], alert.titleVars),
      fill(LABELS[alert.detailKey as LabelKey], alert.detailVars),
    ]);
    const en = [fill(english[alert.titleKey] ?? '', alert.titleVars), fill(english[alert.detailKey] ?? '', alert.detailVars)];
    check(`${alert.id}: Inggeris lengkap, tiada slot kosong`, en.map((text) => text.length > 0 && !/\{\w+\}/.test(text)), [true, true]);
  }
  // Word for word what the route sent before the labels, for the alerts a database usually has.
  const before: Record<string, (alert: Sent) => string> = {
    'attendance.exceptions': (alert) => `${String(alert.titleVars['count'])} pengecualian belum selesai`,
    'staff.biometrics': (alert) => `${String(alert.titleVars['count'])} staf tanpa kredensial`,
    'leave.pending': (alert) => `${String(alert.titleVars['count'])} permohonan cuti menunggu`,
  };
  for (const alert of alerts) {
    const old = before[alert.id];
    if (old) check(`${alert.id}: tajuk Melayu sama seperti sebelum ini`, alert.title, old(alert));
  }
} finally {
  await app.close();
  await disconnectDb();
}

console.log(failures === 0 ? '\nSemua semakan lulus.' : `\n${String(failures)} semakan GAGAL.`);
process.exit(failures === 0 ? 0 : 1);
