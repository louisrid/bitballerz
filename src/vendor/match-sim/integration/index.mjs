import { FORMATIONS, KEEPER_ATTRIBUTES, MENTALITIES, OUTFIELD_ATTRIBUTES } from '../dist/engine/config.js';
import { Match, makeSetup } from '../dist/engine/match.js';
import { BROWSER_DEFAULTS } from '../dist/engine/presets.js';
import { snapshot } from '../dist/pitch.js';
import { makeScheduledMatch, SCHEDULE, LIVE_GAMEPLAY_BALANCE } from '../dist/schedule.js';

export { Pitch, celebrationScene, celebrationSnapshot, snapshot } from '../dist/pitch.js';
export { fixtureSeed, scheduledFixture, SCHEDULE } from '../dist/schedule.js';
export { CLUBS as REFERENCE_CLUBS } from '../dist/engine/squads.js';
export { FORMATIONS, KEEPER_ATTRIBUTES, MENTALITIES, OUTFIELD_ATTRIBUTES, PITCH } from '../dist/engine/config.js';

const paintColours = [
  { colour: '#f4f5f0', ink: '#18292a', outline: '#2e423a' },
  { colour: '#c5263b', ink: '#ffffff', outline: '#ffadb8' },
];

function requiredText(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new TypeError(label + ' must be non-empty text');
  return value;
}

function rating(value, label) {
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new RangeError(label + ' must be an integer from 1 to 100');
  }
  return value;
}

function checkSeed(seed) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
    throw new RangeError('seed must be an unsigned 32-bit integer');
  }
}

function orderedClubs(teams) {
  if (teams === undefined) return undefined;
  if (!Array.isArray(teams) || teams.length !== 2) throw new TypeError('Supply two starting teams in home and away order');
  return teams.map((team, side) => {
    const path = 'teams[' + side + ']';
    const id = requiredText(team?.id, path + '.id');
    const name = requiredText(team.name, path + '.name');
    const formation = team.formation ?? '4-3-3';
    const mentality = team.mentality ?? 'Balanced';
    if (!Object.hasOwn(FORMATIONS, formation)) throw new RangeError(path + ' has an unsupported formation');
    if (!Object.hasOwn(MENTALITIES, mentality)) throw new RangeError(path + ' has an unsupported mentality');
    if (!Array.isArray(team.players) || team.players.length !== 11) throw new RangeError(path + ' needs exactly 11 starters');
    const ids = new Set();
    const players = team.players.map((entry, slot) => {
      const playerPath = path + '.players[' + slot + ']';
      const playerId = requiredText(entry?.id, playerPath + '.id');
      if (ids.has(playerId)) throw new Error('Duplicate player ID within ' + path + ': ' + playerId);
      ids.add(playerId);
      const role = FORMATIONS[formation][slot][0];
      if (entry.role !== undefined && entry.role !== role) {
        throw new RangeError(playerPath + ' must use role ' + role + ' in ' + formation);
      }
      if (entry.number !== undefined && !Number.isInteger(entry.number)) {
        throw new TypeError(playerPath + '.number must be an integer');
      }
      const attributes = slot === 0 ? KEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES;
      return {
        id: playerId,
        name: requiredText(entry.name, playerPath + '.name'),
        role,
        number: entry.number ?? slot + 1,
        ratings: attributes.map(([key]) => rating(entry.attributes?.[key], playerPath + '.attributes.' + key)),
      };
    });
    return {
      ...paintColours[side],
      ...Object.fromEntries(Object.keys(paintColours[side]).filter(key => team[key] !== undefined)
        .map(key => [key, requiredText(team[key], path + '.' + key)])),
      id, name, code: team.code === undefined ? id : requiredText(team.code, path + '.code'), formation, mentality, players,
      keeperConfidence: team.keeperConfidence === undefined ? players[0].ratings[2]
        : rating(team.keeperConfidence, path + '.keeperConfidence'),
    };
  });
}

export function createManualMatch({ teams, seed = 27, tuning = {}, commands = [], gameplayRevision = 5 } = {}) {
  checkSeed(seed);
  const setup = makeSetup(seed, { ...BROWSER_DEFAULTS, ...LIVE_GAMEPLAY_BALANCE, 'clock.halfSeconds': 120, ...tuning }, orderedClubs(teams));
  if(!Number.isInteger(gameplayRevision)||gameplayRevision<2||gameplayRevision>7)throw new RangeError('Unsupported gameplay revision');
  setup.gameplayRevision = gameplayRevision;
  return new Match(setup, commands);
}

export function createScheduledMatch({ slot, teams, seed, gameplayRevision } = {}) {
  if (!Number.isSafeInteger(slot) || slot < 0) throw new RangeError('slot must be a non-negative integer');
  if (seed !== undefined) checkSeed(seed);
  return makeScheduledMatch(slot, { clubs: orderedClubs(teams), seed, gameplayRevision });
}

export function advanceToTick(match, tick) {
  if (!Number.isInteger(tick) || tick < match.tick) throw new RangeError('Tick must be an integer at or after the current tick');
  const stopAt = Math.min(tick, match.endTicks);
  while (!match.finished && match.tick < stopAt) match.step();
  return match;
}

export function advanceScheduledPlayback(match, elapsedMs) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new RangeError('Elapsed time must be non-negative');
  const progress = Math.min(elapsedMs / SCHEDULE.slotMs, 1);
  const tick = Math.floor(progress * match.endTicks);
  if (tick > match.tick) advanceToTick(match, tick);
  return match;
}

// The display blends two consecutive simulation ticks. Scores and the
// fixture clock still use the current tick, including after catch-up.
export function createPitchPlayback() {
  let previousMatch = null;
  let previous = null;
  return (match, elapsedMs) => {
    const preciseTick = Math.min(elapsedMs / SCHEDULE.slotMs, 1) * match.endTicks;
    const ahead = Math.floor(preciseTick) - match.tick;
    if (match !== previousMatch || ahead < 0 || ahead > 1) previous = null;
    else if (ahead === 1) previous = snapshot(match);
    previousMatch = match;
    advanceScheduledPlayback(match, elapsedMs);
    return { previous, alpha: previous && !match.finished ? preciseTick - match.tick : 1 };
  };
}

const scoreOf = match => match.stats.teams.map(team => team.goals);
const teamId = team => team.club.id ?? team.club.code;
const playerId = player => player.source.id ?? String(player.team) + ':' + String(player.id % 11);

export function readState(match, { eventCursor = 0, scoreboardMinutes } = {}) {
  if (!Number.isInteger(eventCursor) || eventCursor < 0 || eventCursor > match.events.length) {
    throw new RangeError('Invalid event cursor');
  }
  if (scoreboardMinutes !== undefined && (!Number.isFinite(scoreboardMinutes) || scoreboardMinutes <= 0)) {
    throw new RangeError('Scoreboard minutes must be positive');
  }
  const { ball, tick, dt } = match;
  const events = structuredClone(match.events.slice(eventCursor));
  return {
    seed: match.setup.seed,
    tick, endTick: match.endTicks, period: match.period, finished: match.finished,
    simulationSeconds: tick * dt,
    scoreboardSeconds: scoreboardMinutes === undefined ? tick * dt : tick / match.endTicks * scoreboardMinutes * 60,
    score: scoreOf(match),
    teams: match.teams.map(team => ({
      id: team.id, clubId: teamId(team), name: team.club.name,
      direction: team.direction, formation: team.formation, mentality: team.mentality,
    })),
    possession: {
      team: ball.state === 'dead' ? null : match.possession,
      lastTeam: match.possession,
      owner: ball.state === 'controlled' ? ball.owner : null,
      ticksByTeam: match.possessionTicks(),
    },
    ball: { x: ball.x, y: ball.y, height: ball.height, state: ball.state },
    players: match.players.map(player => ({
      id: player.id, playerId: playerId(player), team: player.team, name: player.source.name,
      role: player.role, x: player.x, y: player.y, vx: player.vx, vy: player.vy,
    })),
    restart: match.restart === null ? null : structuredClone(match.restart),
    events, nextEventCursor: match.events.length,
  };
}

export function simulateToResult(match) {
  match.run();
  const score = scoreOf(match);
  return {
    seed: match.setup.seed,
    teamIds: match.teams.map(teamId),
    score,
    winner: score[0] === score[1] ? null : score[0] > score[1] ? 0 : 1,
    ticks: match.tick,
    simulationSeconds: match.tick * match.dt,
    statistics: structuredClone(match.stats),
    ...(match.participantStatistics?{participantStats:match.participantStatistics()}:{}),
    nextKeeperConfidence: [...match.nextConfidence],
    events: structuredClone(match.events),
  };
}
