/**
 * Verifies which days a batch of new punches causes to be rebuilt.
 *
 * Pure, so it runs without a database. The rule is the part worth pinning: a range that is a
 * day short leaves a night shift without its check-out, and nothing reports that as an error.
 */
import { rangesToRecompute } from '../apps/server/src/attendance/auto.js';
import { dateOnlyKey } from '../apps/server/src/time.js';

let failures = 0;

function check(description: string, actual: unknown, expected: unknown): void {
  const pass = String(actual) === String(expected);
  console.log(`  ${pass ? '[ok]  ' : '[FAIL]'} ${description}`);
  if (!pass) {
    console.log(`         expected ${String(expected)}`);
    console.log(`         actual   ${String(actual)}`);
    failures += 1;
  }
}

const KL = 'Asia/Kuala_Lumpur';

function span(runs: Array<{ from: Date; to: Date }> | undefined): string {
  if (!runs) return 'none';
  return runs.map((run) => `${dateOnlyKey(run.from)}..${dateOnlyKey(run.to)}`).join(' ');
}

console.log('Days rebuilt for new punches');

// 08:00 in Kuala Lumpur on 10 December is 00:00 UTC the same day.
const morning = rangesToRecompute([{ staffId: 1, punchAt: new Date('2026-12-10T00:00:00Z') }], KL);
check('a scan rebuilds its own day and the day before', span(morning.get(1)), '2026-12-09..2026-12-10');

// 06:30 local on the 10th is 22:30 UTC on the 9th: the local date decides, not the UTC one.
const dawn = rangesToRecompute([{ staffId: 1, punchAt: new Date('2026-12-09T22:30:00Z') }], KL);
check('the work date is the local date, not the UTC date', span(dawn.get(1)), '2026-12-09..2026-12-10');

const several = rangesToRecompute(
  [
    { staffId: 1, punchAt: new Date('2026-12-10T00:00:00Z') },
    { staffId: 1, punchAt: new Date('2026-12-03T09:00:00Z') },
    { staffId: 2, punchAt: new Date('2026-12-08T01:00:00Z') },
    { staffId: 1, punchAt: new Date('2026-12-10T09:00:00Z') },
  ],
  KL,
);
check(
  'days apart stay apart, and two scans on one day are one run',
  span(several.get(1)),
  '2026-12-02..2026-12-03 2026-12-09..2026-12-10',
);
check('each person keeps their own days', span(several.get(2)), '2026-12-07..2026-12-08');
check('one entry per person', several.size, 2);

const adjacent = rangesToRecompute(
  [
    { staffId: 1, punchAt: new Date('2026-12-08T01:00:00Z') },
    { staffId: 1, punchAt: new Date('2026-12-09T01:00:00Z') },
    { staffId: 1, punchAt: new Date('2026-12-10T01:00:00Z') },
  ],
  KL,
);
check('consecutive days merge into one run', span(adjacent.get(1)), '2026-12-07..2026-12-10');

// A terminal with a wrong clock. The five years in between must not be rebuilt as absences.
const wrongClock = rangesToRecompute(
  [
    { staffId: 1, punchAt: new Date('2021-08-28T23:38:06Z') },
    { staffId: 1, punchAt: new Date('2026-08-30T15:07:11Z') },
  ],
  KL,
);
check(
  'a scan stamped years ago does not widen the range to today',
  span(wrongClock.get(1)),
  '2021-08-28..2021-08-29 2026-08-29..2026-08-30',
);

check('no punches, nothing to rebuild', rangesToRecompute([], KL).size, 0);

if (failures > 0) {
  console.error(`\n${String(failures)} check(s) failed`);
  process.exit(1);
}
console.log('\nAll checks passed');
