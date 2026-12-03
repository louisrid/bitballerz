import { Match, makeSetup } from './engine/match.js';
import { BROWSER_DEFAULTS } from './engine/presets.js';

export const SCHEDULE = Object.freeze({
  slotMs: 3 * 60 * 1000,
  slotsPerDay: 480,
  matchMinutes: 4,
  scoreboardMinutes: 90,
});

export const SCHEDULED_BALANCE = Object.freeze({
  'core.shotRate': 93,
  'core.conversion': 75,
  'core.releaseSpeed': 69,
  'core.attributeImpact': 43,
  'core.goalkeeping': 47,
  'core.longShotFrequency': 29,
  'shot.clearRange': 11,
});
export const SCHEDULED_TACTICS = Object.freeze({ chaseFrom: 0.45, protectFrom: 0.63, chaseConversion: 3.1 });
// A completed fixture should reproduce the same score after a balance update.
export const SCHEDULED_BALANCE_START_MS = Date.UTC(2026, 11, 3, 17, 21);

export function scheduledFixture(now) {
  const slot = Math.floor(now / SCHEDULE.slotMs);
  const elapsed = now - slot * SCHEDULE.slotMs;
  return {
    slot,
    number: slot % SCHEDULE.slotsPerDay + 1,
    remainingSeconds: Math.ceil((SCHEDULE.slotMs - elapsed) / 1000),
    progress: elapsed / SCHEDULE.slotMs,
  };
}

export const fixtureSeed = slot => slot >>> 0;

export function makeScheduledMatch(slot, { clubs, seed = fixtureSeed(slot) } = {}) {
  const revised = slot * SCHEDULE.slotMs >= SCHEDULED_BALANCE_START_MS;
  const profile = revised ? { ...BROWSER_DEFAULTS, ...SCHEDULED_BALANCE } : BROWSER_DEFAULTS;
  const setup = makeSetup(seed, { ...profile, 'clock.halfSeconds': SCHEDULE.matchMinutes * 30 }, clubs);
  return revised ? new ScheduledMatch(setup) : new Match(setup);
}

class ScheduledMatch extends Match {
  baseConversion = this.settings.actionWeights.conversion;
  chase = false;
  cover = 0;

  step() {
    const progress = this.tick / this.endTicks;
    if (progress >= SCHEDULED_TACTICS.chaseFrom && !this.finished) {
      const lead = Math.sign(this.stats.teams[0].goals - this.stats.teams[1].goals);
      const chase = lead === 0;
      const cover = progress >= SCHEDULED_TACTICS.protectFrom ? lead : 0;
      if (chase !== this.chase || cover !== this.cover) {
        this.settings.actionWeights.conversion = this.baseConversion * (chase ? SCHEDULED_TACTICS.chaseConversion : 1);
        for (const team of this.teams) {
          const protecting = cover === (team.id === 0 ? 1 : -1);
          team.mentality = chase ? 'Attacking' : protecting ? 'Defensive' : 'Balanced';
        }
        this.chase = chase;
        this.cover = cover;
        this.reactAt = this.tick + 1;
      }
    }
    super.step();
  }
}
