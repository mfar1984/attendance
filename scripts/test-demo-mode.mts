/**
 * DATA DEMO mode: the outbound guard and the database rule.
 *
 *   npx tsx scripts/test-demo-mode.mts
 *
 * What it holds:
 *
 *   - every shape `Socket#connect` accepts is read for its destination
 *   - loopback (database, browser) stays open; everything else is refused before DNS
 *   - the clients the server really uses are refused: `fetch`, nodemailer (SMTP), raw TLS
 *   - the demo runs on `attendance_demo` on this machine and nothing else
 *
 * Remote destinations are TEST-NET addresses (RFC 5737) and `.invalid` names (RFC 2606), so a
 * broken guard would reach nobody either. Opens nothing but a loopback listener of its own.
 */
import net from 'node:net';
import tls from 'node:tls';

import { createTransport } from 'nodemailer';

let failures = 0;
let passes = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) passes += 1;
  else failures += 1;
  console.log(`  ${ok ? '[ok]  ' : '[GAGAL]'} ${description}`);
  if (!ok) {
    console.log(`         dijangka: ${JSON.stringify(expected)}`);
    console.log(`         sebenar : ${JSON.stringify(actual)}`);
  }
}
function section(title: string): void {
  console.log(`\n${title}`);
}

const guard = await import('../apps/server/src/demo/guard.js');

section('Membaca destinasi sambungan');
check('objek pilihan', guard.connectTarget([{ host: 'smtp.example.invalid', port: 587 }]), {
  host: 'smtp.example.invalid',
  port: 587,
  path: false,
});
check('susunan yang sudah dinormalkan oleh net.connect', guard.connectTarget([[{ host: '192.0.2.1', port: 80 }, () => undefined]]), {
  host: '192.0.2.1',
  port: 80,
  path: false,
});
check('port dan hos', guard.connectTarget([443, '192.0.2.2']), { host: '192.0.2.2', port: 443, path: false });
check('port sebagai rentetan digit', guard.connectTarget(['8080', '192.0.2.3']), { host: '192.0.2.3', port: '8080', path: false });
check('paip bernama', guard.connectTarget(['\\\\.\\pipe\\mysql']).path, true);
check('tanpa hos ialah localhost', guard.isLoopbackHost(undefined), true);
check('127.0.0.1', guard.isLoopbackHost('127.0.0.1'), true);
check('::1', guard.isLoopbackHost('::1'), true);
check('localhost', guard.isLoopbackHost('LOCALHOST'), true);
check('alamat LAN bukan loopback', guard.isLoopbackHost('192.168.1.20'), false);
check('nama hos luar bukan loopback', guard.isLoopbackHost('api.telegram.org'), false);

section('Pangkalan data demo sahaja');
const refuses = (url: string): boolean => {
  try {
    guard.assertDemoDatabase(url);
    return false;
  } catch {
    return true;
  }
};
check('attendance_demo di mesin ini diterima', refuses('mysql://u:p@127.0.0.1:3306/attendance_demo'), false);
check('pangkalan data dev ditolak', refuses('mysql://u:p@127.0.0.1:3306/hospital'), true);
check('nama hampir sama ditolak', refuses('mysql://u:p@127.0.0.1:3306/attendance_demo2'), true);
check('attendance_demo di pelayan lain ditolak', refuses('mysql://u:p@db.example.invalid:3306/attendance_demo'), true);

section('Sekatan sebenar');
const reported: string[] = [];
guard.installOutboundGuard((message) => reported.push(message));

const server = net.createServer((socket) => socket.end('ok'));
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
const port = (server.address() as net.AddressInfo).port;
const loopback = await new Promise<string>((resolve) => {
  const socket = net.connect(port, '127.0.0.1');
  let data = '';
  socket.on('data', (chunk) => (data += chunk.toString()));
  socket.on('end', () => resolve(data));
  socket.on('error', (error) => resolve(`error ${error.message}`));
});
check('loopback masih dibuka', loopback, 'ok');
server.close();

const outcome = (promise: Promise<unknown>): Promise<string> =>
  promise.then(
    () => 'berjaya',
    (error: unknown) => {
      const text = error instanceof Error ? `${error.message} ${String((error as { cause?: unknown }).cause ?? '')}` : String(error);
      return /DATA DEMO/.test(text) ? 'disekat' : `ralat lain: ${text}`;
    },
  );

check(
  'net.connect ke alamat luar',
  await outcome(
    new Promise((resolve, reject) => {
      const socket = net.connect({ host: '192.0.2.10', port: 80 });
      socket.on('connect', resolve);
      socket.on('error', reject);
    }),
  ),
  'disekat',
);
check(
  'tls.connect (push, Telegram)',
  await outcome(
    new Promise((resolve, reject) => {
      const socket = tls.connect({ host: 'push.example.invalid', port: 443 });
      socket.on('secureConnect', resolve);
      socket.on('error', reject);
    }),
  ),
  'disekat',
);
check('fetch (SMS, webhook)', await outcome(fetch('https://hooks.example.invalid/x', { signal: AbortSignal.timeout(5000) })), 'disekat');
const transport = createTransport({ host: 'smtp.example.invalid', port: 587, connectionTimeout: 5000 });
check(
  'nodemailer (emel)',
  await outcome(transport.sendMail({ from: 'a@example.invalid', to: 'b@example.invalid', subject: 'x', text: 'x' })),
  'disekat',
);
check('setiap sekatan dilaporkan', reported.length >= 4 && reported.every((line) => line.startsWith('DATA DEMO:')), true);
check('kiraan sekatan', guard.demoRefusals() >= 4, true);

section('Hos yang dibenarkan (skrip data demo: pelayan pangkalan data sahaja)');
guard.installOutboundGuard((message) => reported.push(message), { allowHosts: ['db.example.invalid'] });
const connectTo = (host: string): Promise<string> =>
  outcome(
    new Promise((resolve, reject) => {
      const socket = net.connect({ host, port: 3306 });
      socket.setTimeout(5000, () => socket.destroy(new Error('tamat masa')));
      socket.on('connect', resolve);
      socket.on('error', reject);
    }),
  );
const allowed = await connectTo('db.example.invalid');
check('hos pangkalan data melepasi sekatan (gagal di DNS, bukan disekat)', allowed.startsWith('ralat lain'), true);
check('hos lain masih disekat', await connectTo('other.example.invalid'), 'disekat');

console.log(`\n${passes} lulus, ${failures} gagal`);
process.exit(failures === 0 ? 0 : 1);
