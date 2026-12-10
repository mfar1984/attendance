import { DriverOperation, supports, type ClockReading } from '@attendance/terminal-drivers';

import { clockIsTrusted, cloudNow, localDriftSeconds } from './clock.js';
import { logger } from './logging.js';
import type { Roster } from './roster.js';
import type { SiteState } from './state.js';

/**
 * Measures each terminal's clock against the cloud's, and — only when switched on — corrects one
 * that is being kept by hand.
 *
 * ## Measuring
 *
 * A terminal behind a connector never had its drift measured at all. The heartbeat has always
 * carried a `clockDriftS` per terminal, and nothing ever filled it in, so every such terminal
 * reported "unknown" and the cloud's drift warning could not fire for exactly the sites nobody
 * can walk to. This fills it in.
 *
 * The figure is against the *cloud's* clock, not this machine's. A Raspberry Pi with no
 * battery-backed clock can itself be hours out, and a drift measured against that would be this
 * machine's error reported as the terminal's.
 *
 * ## Correcting
 *
 * Off unless `CLOCK_CORRECT=true`, and narrow when on:
 *
 *   - only a terminal whose clock is already in manual mode. One following NTP has a time source
 *     of its own; writing to it would switch that off, which is a configuration change nobody
 *     asked for. Its drift is reported and the NTP setting is the thing to fix.
 *   - only from the cloud's time, never this machine's. See `clock.ts`.
 *   - only into the zone the terminal already reports. The zone is not this module's to change.
 *   - at most once an hour per terminal, and read back afterwards. A write that did not bring the
 *     clock inside the threshold stops further attempts on that terminal until the connector
 *     restarts, because repeating a write that makes things worse is the one way this could do
 *     real damage: every scan after it would be filed against the wrong time.
 */

const RETRY_AFTER_MS = 60 * 60 * 1000;

export interface ClockKeeperOptions {
  correct: boolean;
  thresholdSeconds: number;
}

export interface ClockStats {
  sweeps: number;
  measured: number;
  corrected: number;
  refused: number;
}

/** A terminal's drift against the cloud: its drift against this machine, plus this machine's own. */
export function driftAgainstCloud(reading: ClockReading, machineDriftSeconds: number): number {
  return reading.driftSeconds + machineDriftSeconds;
}

/**
 * The `Date` to hand a driver so that it writes the right wall-clock time.
 *
 * The ISAPI call formats the date with this process's own zone and sends the result as the
 * terminal's local time. That is only correct when the two zones are the same — and a Pi is
 * routinely left on UTC, where it would write a time eight hours behind to a terminal in
 * Malaysia. So the instant is shifted by the difference, and the formatted digits come out as
 * the terminal's own wall clock whatever zone this machine is in.
 *
 * `processOffsetMinutes` is minutes east of UTC, the opposite sign to `getTimezoneOffset()`.
 */
export function wallClockInstant(
  instant: Date,
  terminalOffsetMinutes: number,
  processOffsetMinutes: number,
): Date {
  return new Date(instant.getTime() + (terminalOffsetMinutes - processOffsetMinutes) * 60_000);
}

export type CorrectionVerdict =
  | { correct: true }
  | { correct: false; reason: 'disabled' | 'within' | 'untrusted' | 'notManual' | 'noZone' | 'unsupported' };

/** Whether one reading calls for a write. Pure, so every refusal can be tested by name. */
export function correctionVerdict(input: {
  enabled: boolean;
  trusted: boolean;
  canWrite: boolean;
  driftSeconds: number;
  thresholdSeconds: number;
  reading: Pick<ClockReading, 'source' | 'utcOffsetMinutes' | 'rawTimeZone'>;
}): CorrectionVerdict {
  if (Math.abs(input.driftSeconds) <= input.thresholdSeconds) return { correct: false, reason: 'within' };
  if (!input.enabled) return { correct: false, reason: 'disabled' };
  if (!input.trusted) return { correct: false, reason: 'untrusted' };
  if (!input.canWrite) return { correct: false, reason: 'unsupported' };
  if (input.reading.source !== 'manual') return { correct: false, reason: 'notManual' };
  if (input.reading.utcOffsetMinutes === null || input.reading.rawTimeZone === null) {
    return { correct: false, reason: 'noZone' };
  }
  return { correct: true };
}

export class ClockKeeper {
  readonly stats: ClockStats = { sweeps: 0, measured: 0, corrected: 0, refused: 0 };

  private readonly lastAttempt = new Map<number, number>();
  private readonly givenUp = new Set<number>();

  constructor(
    private readonly roster: Roster,
    private readonly state: SiteState,
    private readonly options: ClockKeeperOptions,
  ) {}

  async runOnce(): Promise<void> {
    this.stats.sweeps += 1;

    /*
     * Nothing is measured before the cloud's clock is known. A drift against this machine alone
     * would be reported as the terminal's, and on a Pi that booted without a network that is
     * this machine's error with the terminal's name on it.
     */
    const machineDrift = localDriftSeconds();
    if (machineDrift === null) return;

    for (const entry of this.roster.all()) {
      const driver = entry.driver;
      if (driver === null || !supports(driver.capabilities, DriverOperation.readClock)) continue;

      const deviceId = entry.assignment.deviceId;

      let reading: ClockReading;
      try {
        reading = await driver.clock.read();
      } catch {
        // Unreachable is the puller's to report. An old drift is not kept as if it were current.
        this.state.noteClockDrift(deviceId, null);
        continue;
      }

      const drift = driftAgainstCloud(reading, machineDrift);
      this.state.noteClockDrift(deviceId, drift);
      this.stats.measured += 1;

      const verdict = correctionVerdict({
        enabled: this.options.correct,
        trusted: clockIsTrusted(),
        canWrite: supports(driver.capabilities, DriverOperation.setClockManually),
        driftSeconds: drift,
        thresholdSeconds: this.options.thresholdSeconds,
        reading,
      });
      if (!verdict.correct) continue;

      if (this.givenUp.has(deviceId)) continue;
      const last = this.lastAttempt.get(deviceId);
      if (last !== undefined && performance.now() - last < RETRY_AFTER_MS) continue;
      this.lastAttempt.set(deviceId, performance.now());

      const now = cloudNow();
      if (now === null || reading.utcOffsetMinutes === null || reading.rawTimeZone === null) continue;

      try {
        await driver.clock.setManually(
          wallClockInstant(now, reading.utcOffsetMinutes, -now.getTimezoneOffset()),
          reading.rawTimeZone,
        );

        const after = driftAgainstCloud(await driver.clock.read(), localDriftSeconds() ?? machineDrift);
        this.state.noteClockDrift(deviceId, after);

        if (Math.abs(after) > this.options.thresholdSeconds) {
          this.givenUp.add(deviceId);
          this.stats.refused += 1;
          logger().error(
            { deviceId, before: drift, after },
            'Terminal clock was written and is still out. Not trying again until this connector ' +
              'restarts — set it from the device editor and check its time zone.',
          );
          continue;
        }

        this.stats.corrected += 1;
        logger().info({ deviceId, before: drift, after }, 'Terminal clock corrected from the cloud time');
      } catch (error) {
        logger().warn(
          { deviceId, error: error instanceof Error ? error.message : String(error) },
          'Could not correct a terminal clock',
        );
      }
    }
  }
}
