/**
 * Verifies that a terminal going offline, a clock drifting and new attendance exceptions are
 * announced — once each — and that the announcement reaches a webhook with a valid signature.
 *
 * Runs against the local database with a receiver on 127.0.0.1. It creates one test terminal
 * and one test webhook and removes both, and it puts the two watch cursors back as it found
 * them. It refuses to run while an SMS or Telegram channel is switched on, because the events
 * it raises are about a terminal that does not exist and would reach real people.
 */
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';

const { db, disconnectDb } = await import('../apps/server/src/db.js');
const { encryptSecret } = await import('../apps/server/src/crypto.js');
const { verifySignature, generateWebhookSecret } = await import('../apps/server/src/api/webhooks.js');
const { settleNotifications } = await import('../apps/server/src/notify/dispatch.js');
const { announceDeviceChanges, announceNewExceptions } = await import('../apps/server/src/notify/watch.js');
const { attendanceTuning, forgetTuning } = await import('../apps/server/src/attendance/tuning.js');

let failures = 0;
function check(description: string, pass: boolean, detail = ''): void {
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}${pass || detail === '' ? '' : ` — ${detail}`}`);
  if (!pass) failures += 1;
}

const prisma = db();

const [sms, telegram] = await Promise.all([
  prisma.smsConfig.findUnique({ where: { id: 1 } }),
  prisma.telegramConfig.findUnique({ where: { id: 1 } }),
]);
if (sms?.enabled === true || telegram?.enabled === true) {
  console.error('An SMS or Telegram channel is enabled here. Not running: this test raises events.');
  await disconnectDb();
  process.exit(2);
}

interface Received {
  event: string;
  signature: string;
  body: string;
}
const received: Received[] = [];
const server = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    received.push({
      event: String(request.headers['x-kehadiran-event']),
      signature: String(request.headers['x-kehadiran-signature']),
      body: Buffer.concat(chunks).toString('utf8'),
    });
    response.writeHead(200).end('ok');
  });
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
const port = typeof address === 'object' && address !== null ? address.port : 0;

const KEYS = ['notify.deviceWatch', 'notify.exceptionCursor', 'attendance.driftWarnSeconds'];
const before = await prisma.setting.findMany({ where: { key: { in: KEYS } } });

const tag = randomBytes(3).toString('hex');
const secret = generateWebhookSecret();
const hook = await prisma.webhook.create({
  data: {
    name: `ujian-watch-${tag}`,
    url: `http://127.0.0.1:${String(port)}/hook`,
    secretEncrypted: encryptSecret(secret),
    events: ['device.offline', 'device.clockDrift', 'attendance.exception'],
  },
});
const device = await prisma.device.create({
  data: {
    name: `Ujian Watch ${tag}`,
    vendor: 'hikvision',
    protocol: 'isapi',
    host: `ujian-${tag}.invalid`,
    port: 443,
    status: 'online',
    clockDriftS: 0,
  },
});
const createdExceptionIds: number[] = [];

async function pass(): Promise<void> {
  await announceDeviceChanges();
  await announceNewExceptions();
  await settleNotifications(20_000);
}
const of = (event: string): Received[] => received.filter((entry) => entry.event === event);

try {
  console.log('First pass only records');
  await prisma.setting.deleteMany({ where: { key: { in: ['notify.deviceWatch', 'notify.exceptionCursor'] } } });
  await prisma.device.update({ where: { id: device.id }, data: { status: 'offline', lastError: 'ujian' } });
  await pass();
  check('nothing is announced on the first pass', received.length === 0, `${String(received.length)} received`);

  console.log('Terminal offline');
  await prisma.device.update({ where: { id: device.id }, data: { status: 'online' } });
  await pass();
  check('coming back online is not announced', received.length === 0);
  await prisma.device.update({ where: { id: device.id }, data: { status: 'offline' } });
  await pass();
  check('going offline is announced once', of('device.offline').length === 1);
  await pass();
  check('staying offline is not announced again', of('device.offline').length === 1);

  const first = of('device.offline')[0];
  if (first !== undefined) {
    check('the signature verifies with the subscription secret', verifySignature(secret, first.signature, first.body).ok);
    check('and fails with another secret', !verifySignature('whsec_lain', first.signature, first.body).ok);
    const payload = JSON.parse(first.body) as { data: { summary: string; devices: { name: string }[] } };
    check('the payload names the terminal', payload.data.devices.some((entry) => entry.name === device.name));
    check('and carries a summary', payload.data.summary.includes(device.name));
  }

  console.log('Clock drift, against the saved threshold');
  await prisma.setting.upsert({
    where: { key: 'attendance.driftWarnSeconds' },
    create: { key: 'attendance.driftWarnSeconds', value: 120 },
    update: { value: 120 },
  });
  forgetTuning();
  check('the saved threshold is the one in force', (await attendanceTuning()).driftWarnSeconds === 120);
  await prisma.device.update({ where: { id: device.id }, data: { clockDriftS: 90 } });
  await pass();
  check('90s is inside a 120s threshold: nothing', of('device.clockDrift').length === 0);
  await prisma.device.update({ where: { id: device.id }, data: { clockDriftS: -400 } });
  await pass();
  check('400s behind is announced once', of('device.clockDrift').length === 1);
  await pass();
  check('and not again while it stays out', of('device.clockDrift').length === 1);

  console.log('New exceptions, as one message');
  for (const kind of ['missingCheckOut', 'missingCheckOut', 'outsideRoster']) {
    const row = await prisma.attendanceException.create({
      data: { kind, deviceId: device.id, occurredAt: new Date(), detail: `ujian ${tag}` },
    });
    createdExceptionIds.push(row.id);
  }
  await pass();
  const digest = of('attendance.exception');
  check('three exceptions make one message', digest.length === 1, `${String(digest.length)} received`);
  if (digest[0] !== undefined) {
    const payload = JSON.parse(digest[0].body) as { data: { total: number; byKind: Record<string, number> } };
    check('which counts all three', payload.data.total === 3);
    check('and breaks them down by kind', payload.data.byKind.missingCheckOut === 2 && payload.data.byKind.outsideRoster === 1);
  }
  await pass();
  check('nothing new, nothing sent', of('attendance.exception').length === 1);

  const logged = await prisma.webhookDelivery.count({ where: { webhookId: hook.id, ok: true } });
  check('every delivery is in the delivery log', logged === received.length, `${String(logged)} logged, ${String(received.length)} received`);
} finally {
  await prisma.attendanceException.deleteMany({ where: { id: { in: createdExceptionIds } } });
  await prisma.webhookDelivery.deleteMany({ where: { webhookId: hook.id } });
  await prisma.webhook.delete({ where: { id: hook.id } });
  await prisma.device.delete({ where: { id: device.id } });

  // The cursors and the threshold go back exactly as they were found.
  await prisma.setting.deleteMany({ where: { key: { in: KEYS } } });
  for (const row of before) {
    await prisma.setting.create({
      data: { key: row.key, value: row.value as object, secret: row.secret, updatedBy: row.updatedBy },
    });
  }
  forgetTuning();
  server.close();
  await disconnectDb();
}

if (failures > 0) {
  console.error(`\n${String(failures)} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
