/**
 * Verifies when a connector may write a terminal clock and what it writes, and that a withheld
 * terminal password is put back from the one the connector already holds.
 *
 * Pure: no terminal, no cloud, no database.
 */
import type { AgentDeviceAssignment } from '../packages/shared/src/index.js';

// The connector's logger reads its configuration on first use, so these come before the imports.
process.env['CLOUD_URL'] ??= 'http://127.0.0.1:9/';
process.env['NODE_ENV'] ??= 'development';
process.env['INGEST_PASSWORD'] ??= 'ujianpass123';
process.env['LOG_LEVEL'] ??= 'fatal';

const { correctionVerdict, driftAgainstCloud, wallClockInstant } = await import('../apps/agent/src/clocks.js');
const { Roster } = await import('../apps/agent/src/roster.js');

let failures = 0;
function check(description: string, actual: unknown, expected: unknown): void {
  const pass = JSON.stringify(actual) === JSON.stringify(expected);
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!pass) {
    console.log(`         expected ${JSON.stringify(expected)}`);
    console.log(`         actual   ${JSON.stringify(actual)}`);
    failures += 1;
  }
}

const manual = { source: 'manual' as const, utcOffsetMinutes: 480, rawTimeZone: 'CST-8:00:00' };
const base = { enabled: true, trusted: true, canWrite: true, driftSeconds: 300, thresholdSeconds: 60, reading: manual };
const reason = (input: typeof base): string => {
  const verdict = correctionVerdict(input);
  return verdict.correct ? 'correct' : verdict.reason;
};

console.log('When a clock is written');
check('a hand-set clock five minutes out', reason(base), 'correct');
check('behind counts the same as ahead', reason({ ...base, driftSeconds: -300 }), 'correct');
check('inside the threshold: left alone', reason({ ...base, driftSeconds: 45 }), 'within');
check('switched off: measured only', reason({ ...base, enabled: false }), 'disabled');
check('no cloud time yet: refused', reason({ ...base, trusted: false }), 'untrusted');
check('a clock following NTP is not touched', reason({ ...base, reading: { ...manual, source: 'ntp' } }), 'notManual');
check('an unknown source is not touched', reason({ ...base, reading: { ...manual, source: 'unknown' } }), 'notManual');
check('no zone reported: refused', reason({ ...base, reading: { ...manual, rawTimeZone: null } }), 'noZone');
check('a driver that cannot write', reason({ ...base, canWrite: false }), 'unsupported');

console.log('What is measured');
const reading = { ...manual, deviceTime: new Date(), serverTime: new Date(), driftSeconds: 20 };
check('a Pi 100s fast hides 100s of terminal drift', driftAgainstCloud(reading, 100), 120);
check('a Pi 100s slow adds none of its own', driftAgainstCloud(reading, -20), 0);

console.log('What is written');
const instant = new Date('2026-12-10T04:30:00Z'); // 12:30 in UTC+8
const digits = (date: Date, processOffset: number): string =>
  new Date(date.getTime() + processOffset * 60_000).toISOString().slice(0, 19);
check('a Pi on UTC writes the terminal’s 12:30, not 04:30', digits(wallClockInstant(instant, 480, 0), 0), '2026-12-10T12:30:00');
check('a Pi already on UTC+8 writes the same', digits(wallClockInstant(instant, 480, 480), 480), '2026-12-10T12:30:00');
check('a Pi west of UTC still writes the same', digits(wallClockInstant(instant, 480, -300), -300), '2026-12-10T12:30:00');
check('a terminal on UTC+5:30', digits(wallClockInstant(instant, 330, 0), 0), '2026-12-10T10:00:00');

console.log('A withheld password');
const assignment: AgentDeviceAssignment = {
  deviceId: 7, name: 'Pintu', vendor: 'hikvision', protocol: 'isapi', host: '192.168.99.250', port: 443,
  useHttps: true, verifyTls: false, username: 'admin', password: 'rahsia-ujian', credentialMark: 'mark-a',
  serialNumber: null, firmware: null, doorNo: 1, cursor: { sequence: null, since: null },
};
const roster = new Roster();
check('nothing held, nothing claimed', roster.credentialMarks(), {});
roster.replace([assignment]);
check('a held password is claimed by its mark', roster.credentialMarks(), { '7': 'mark-a' });
const driver = roster.get(7)?.driver;

roster.replace([{ ...assignment, password: null, passwordWithheld: true }]);
check('withheld: the terminal is still served', roster.get(7) !== undefined, true);
check('with the password it already had', roster.get(7)?.assignment.password, 'rahsia-ujian');
check('and the same driver, so its lockout gate survives', roster.get(7)?.driver === driver, true);

roster.replace([{ ...assignment, password: null, passwordWithheld: true, credentialMark: 'mark-b' }]);
check('withheld under a mark not held: still served for now', roster.get(7) !== undefined, true);
check('and no longer claimed, so the next beat asks in full', roster.credentialMarks(), {});

roster.replace([{ ...assignment, password: 'baharu-ujian', credentialMark: 'mark-b' }]);
check('the new password replaces the old', roster.get(7)?.assignment.password, 'baharu-ujian');
check('and a new driver is built for it', roster.get(7)?.driver !== driver, true);
check('claimed under the new mark', roster.credentialMarks(), { '7': 'mark-b' });

const fresh = new Roster();
fresh.replace([{ ...assignment, password: null, passwordWithheld: true }]);
check('a restarted connector is never left serving a null password', fresh.get(7), undefined);

await roster.closeAll();
if (failures > 0) {
  console.error(`\n${String(failures)} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
