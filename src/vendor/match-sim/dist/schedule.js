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
// Slot-gated to preserve completed fixture scores and replay history.
export const GAMEPLAY_BALANCE_START_MS = Date.UTC(2026, 11, 4, 19, 0);
export const GAMEPLAY_BALANCE = Object.freeze({
  "core.shotRate": 77,
  "core.conversion": 62,
  "core.releaseSpeed": 69,
  "core.attributeImpact": 43,
  "core.goalkeeping": 49,
  "core.longShotFrequency": 22,
  "shot.clearRange": 11,
  "core.passRate": 66,
  "core.passAccuracy": 68,
  "core.dribbleRate": 34,
  "core.dribbleEffectiveness": 53,
  "core.pressRate": 43,
  "core.pressUrgency": 57,
  "core.tackleRate": 58,
  "core.tackleSuccess": 53,
  "duel.radius": 1.9,
  "core.interceptionRate": 53,
  "pass.interceptionRadius": 1.45,
  "core.marking": 47,
  "core.markingReach": 49,
  "core.shotBlocking": 52,
  "core.defensiveCompactness": 43,
  "core.supportPlayers": 4,
  "core.comeToBall": 75,
  "core.pressCoverPlayers": 2,
  "core.defensiveRecovery": 68,
  "core.throughBalls": 58,
  "core.boxRecovery": 49
});

// Existing recipes explicitly pin their revision.
export const LIVE_GAMEPLAY_START_MS=Date.UTC(2026,11,4,21,30);
export const POSSESSION_GAMEPLAY_START_MS=Date.UTC(2026,11,6,0,18);
export const RATING_GAMEPLAY_START_MS=Date.UTC(2026,11,6,1,48);
export const TEAM_PLAY_START_MS=Date.UTC(2026,11,6,4,0);
export const RUNNING_PASS_START_MS=Date.UTC(2026,11,6,17,0);

export function gameplayRevisionAt(kickoffMs) {
  if (kickoffMs >= RUNNING_PASS_START_MS) return 7;
  if (kickoffMs >= TEAM_PLAY_START_MS) return 6;
  if (kickoffMs >= RATING_GAMEPLAY_START_MS) return 5;
  if (kickoffMs >= POSSESSION_GAMEPLAY_START_MS) return 4;
  if (kickoffMs >= LIVE_GAMEPLAY_START_MS) return 3;
  return kickoffMs >= GAMEPLAY_BALANCE_START_MS ? 2 : 1;
}
// Revision 3: ratings matter more, defenders read passes and win the ball more
// often, quick counters and cleaner finishing of easy chances. Calibrated over
// simulated career fixtures: about 2.8 goals a match within a division, about
// 18 tackles and 7 interceptions, and the stronger XI wins most cross-division
// meetings without runaway scores.
export const LIVE_GAMEPLAY_BALANCE=Object.freeze({...GAMEPLAY_BALANCE,
 'core.attributeImpact':60,'core.pressRate':46,'core.tackleRate':62,
 'core.tackleSuccess':55,'core.interceptionRate':85,'pass.interceptionRadius':2.6,
 'duel.radius':2.05,'core.shotRate':88,'core.conversion':70,'core.throughBalls':64});
export const TEAM_PLAY_BALANCE=Object.freeze({...LIVE_GAMEPLAY_BALANCE,
 'core.passRate':83,'core.passAccuracy':75,'core.forwardPassing':38,'core.passLength':20,
 'core.passSpeed':52,'core.dribbleRate':28,'core.throughBalls':50,'core.supportPlayers':4,
 'core.comeToBall':82,'core.shortSupportDistance':55,'core.attackingWidth':72,'core.midfieldRuns':78,
 'core.tackleRate':48,'core.interceptionRate':65,'pass.interceptionRadius':2.1,'duel.radius':1.85});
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

export function makeScheduledMatch(slot, { clubs, seed = fixtureSeed(slot), gameplayRevision } = {}) {
  const revised = slot * SCHEDULE.slotMs >= SCHEDULED_BALANCE_START_MS;
  const revision=gameplayRevision ?? gameplayRevisionAt(slot * SCHEDULE.slotMs);
  const profile = revised ? { ...BROWSER_DEFAULTS, ...SCHEDULED_BALANCE, ...(revision>=6?TEAM_PLAY_BALANCE:revision>=3?LIVE_GAMEPLAY_BALANCE:revision===2?GAMEPLAY_BALANCE:{}) } : BROWSER_DEFAULTS;
  const setup = makeSetup(seed, { ...profile, 'clock.halfSeconds': SCHEDULE.matchMinutes * 30 }, clubs);
  if (revision>=2) { setup.gameplayRevision = revision; setup.scheduledGameplay = true; }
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
        this.settings.actionWeights.conversion = this.baseConversion * (chase ? (this.gameplayRevision >= 2 ? 1.10 : SCHEDULED_TACTICS.chaseConversion) : 1);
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
