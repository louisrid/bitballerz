import { PITCH } from './config.js';
import { CENTRE, clamp, clipPitch, distance, inBox, keeper, point, teamPoint } from './geometry.js';

export const RESTART_LABELS = {
  kickoff: 'Kick-off', throw: 'Throw-in', corner: 'Corner',
  goalKick: 'Goal kick', freeKick: 'Free kick', penalty: 'Penalty',
};

export function offsideLine(match, teamId) {
  const { direction } = match.teams[teamId];
  let deepest = -Infinity;
  let secondDeepest = -Infinity;
  for (const defender of match.teams[1 - teamId].players) {
    const x = teamPoint(defender, direction).x;
    if (x >= deepest) {
      secondDeepest = deepest;
      deepest = x;
    } else if (x > secondDeepest) {
      secondDeepest = x;
    }
  }
  return Math.max(CENTRE.x, teamPoint(match.ball, direction).x, secondDeepest);
}

export function snapshotOffside(match, passer, restart = null) {
  const flagged = new Set();
  if (!match.settings.core.offside || ['throw', 'corner', 'goalKick', 'kickoff'].includes(restart)) return flagged;
  const { direction, players } = match.teams[passer.team];
  const line = offsideLine(match, passer.team);
  for (const teammate of players) {
    if (teammate !== passer && teamPoint(teammate, direction).x > line + 0.06) flagged.add(teammate.id);
  }
  return flagged;
}

export function callOffside(match, player, origin) {
  match.record('offside', player.team, player.id);
  scheduleRestart(match, 'freeKick', 1 - player.team, clipPitch(origin, 0.5));
}

function chooseTaker(match, type, team, spot) {
  if (type === 'goalKick') return team.players[0];
  const outfield = team.players.filter(player => !keeper(player));
  if (type === 'penalty') {
    return outfield.reduce((best, player) => player.ability.finishing > best.ability.finishing ? player : best);
  }
  if (type === 'kickoff') {
    return outfield.find(player => player.role === 'ST') ?? outfield.at(-1);
  }
  return outfield.reduce((best, player) => {
    const skill = type === 'corner' ? 'crossing' : 'passing';
    const benefit = type === 'throw' ? 0 : 0.07;
    const cost = candidate => distance(candidate, spot) - candidate.ability[skill] * benefit;
    return cost(player) < cost(best) ? player : best;
  });
}

export function scheduleRestart(match, type, teamId, position, snap = false) {
  const team = match.teams[teamId];
  const taker = chooseTaker(match, type, team, position);
  if (type !== 'kickoff') match.record(type, teamId, taker.id);
  match.restart = { type, team: teamId, taker: taker.id, position, start: match.tick };
  match.setBall('dead', position, { lastTouch: null });
  match.lastPass = null;
  setupRestart(match, snap);
}

function keepDistance(target, from, radius, fallback) {
  const gap = distance(target, from);
  if (gap >= radius) return target;
  if (gap < 0.01) return point(from.x + radius * fallback, from.y);
  return point(from.x + (target.x - from.x) * radius / gap, from.y + (target.y - from.y) * radius / gap);
}

export function keeperRegroupTarget(player, distributing) {
  const { anchor, role } = player;
  if (keeper(player)) return anchor;
  // Centre-backs split for a short pass, full-backs provide width and the higher
  // lines come back towards midfield. The other team recovers its own shape.
  if (distributing && role === 'CB') {
    return point(PITCH.boxDepth + 1, anchor.y + Math.sign(anchor.y - CENTRE.y) * 4);
  }
  return point(anchor.x - (distributing && (role === 'LB' || role === 'RB') ? 3 : 9), anchor.y);
}

export function setupRestart(match, snap = false) {
  const { type, team, taker, position } = match.restart;
  for (const side of match.teams) {
    const dir = side.direction;
    const spot = teamPoint(position, dir);
    const support = side.players.find(p => ['CM', 'CAM'].includes(p.role));
    const attackers = side.players.filter(p => ['ST', 'CAM', 'LW', 'RW', 'LM', 'RM', 'CM'].includes(p.role) && p.id !== taker);
    const defenders = side.players.filter(p => !keeper(p) && p.id !== taker);
    for (const player of side.players) {
      const { anchor } = player;
      const own = side.id === team;
      let target = point(anchor.x, anchor.y);
      if (type === 'kickoff') {
        target = point(Math.min(anchor.x, CENTRE.x - 2.5), anchor.y);
        if (!own) {
          // Make room behind a central striker waiting at the centre circle.
          if (player.role !== 'ST' && Math.abs(target.y - CENTRE.y) < 5) {
            target.x = Math.min(target.x, CENTRE.x - PITCH.centreCircle - 5);
          }
          target = keepDistance(target, CENTRE, PITCH.centreCircle + 0.25, -1);
        }
        if (own && player === support) target = point(CENTRE.x - 8, CENTRE.y + 5);
      } else if (type === 'goalKick') {
        target = keeperRegroupTarget(player, own);
      } else if (type === 'penalty') {
        if (keeper(player) && !own) {
          target = point(0.05, CENTRE.y);
        } else if (!keeper(player)) {
          target = point(own ? 80 + (player.id % 2) * 2 : 24 + (player.id % 2) * 2, 9 + (player.id % 8) * 7);
        }
      } else if (type === 'corner' || (type === 'freeKick' && (own ? spot.x > 74 : spot.x < 31))) {
        if (own && attackers.includes(player)) {
          const slot = attackers.indexOf(player);
          target = point(90 + (slot % 3) * 3.7, 25 + slot * 3.4);
        } else if (!own && keeper(player)) {
          target = point(2, CENTRE.y);
        } else if (!own && !keeper(player)) {
          const slot = defenders.indexOf(player);
          target = point(6 + (slot % 4) * 3.8, 22 + slot * 2.6);
        }
      } else if (!keeper(player)) {
        target = point(clamp(anchor.x + (spot.x - CENTRE.x) * 0.36, 6, 100),
          anchor.y + (spot.y - anchor.y) * 0.28);
        if (own && player === support) target = point(spot.x - 6, spot.y * 0.76 + CENTRE.y * 0.24);
      }
      if (!own && !keeper(player) && !['kickoff', 'goalKick', 'penalty'].includes(type)) {
        const radius = type === 'throw' ? 2.25 : 9.25;
        target = keepDistance(target, spot, radius, -1);
      }
      player.target = player.id === taker ? position : clipPitch(teamPoint(target, dir));
      player.pace = 1;
      player.speedFloor = 0;
      if (snap) Object.assign(player, player.target, { vx: 0, vy: 0 });
    }
  }
}

export function readyRestart(match) {
  const restart = match.restart;
  const elapsed = (match.tick - restart.start) * match.dt;
  const timing = match.settings.restart;
  const delay = timing[restart.type];
  if (elapsed < delay) return false;
  const taker = match.players[restart.taker];
  const readyTaker = distance(taker, restart.position) < 0.65;
  const opponents = match.teams[1 - restart.team];
  const needsSpace = restart.type === 'corner' || restart.type === 'freeKick' || restart.type === 'throw';
  const clearance = restart.type === 'throw' ? 2 : 9;
  const inTheWay = player => !keeper(player) && (restart.type === 'goalKick'
    ? inBox(player, opponents.direction) : needsSpace && distance(player, restart.position) < clearance);
  if (elapsed >= delay + timing.maximumWait) {
    // Finish essential positioning when a quick restart reaches its time limit.
    if (!readyTaker) Object.assign(taker, restart.position, { vx: 0, vy: 0 });
    for (const player of opponents.players) {
      if (inTheWay(player) && restart.type === 'goalKick') {
        const local = teamPoint(player, opponents.direction);
        Object.assign(player, teamPoint(point(PITCH.length - PITCH.boxDepth - 0.5, local.y), opponents.direction),
          { vx: 0, vy: 0 });
      } else if (inTheWay(player) || (restart.type === 'penalty' && keeper(player))) {
        Object.assign(player, player.target, { vx: 0, vy: 0 });
      }
    }
    return true;
  }
  if (!readyTaker || opponents.players.some(inTheWay)) return false;
  if (restart.type === 'throw' || restart.type === 'kickoff') return true;
  if (restart.type === 'penalty' && distance(opponents.players[0], opponents.players[0].target) > 0.65) return false;

  const radius = restart.type === 'corner' || restart.type === 'penalty' ? 26 : 17;
  const nearby = match.players.filter(player => player !== taker && distance(player.target, restart.position) < radius);
  const settled = nearby.filter(player => distance(player, player.target) < 4).length;
  const regrouped = settled >= Math.ceil(nearby.length * 0.66);
  return regrouped || elapsed >= delay + timing.maximumWait * 0.45;
}

export function restartAfterExit(match, edge, lastTouch) {
  if (edge.edge === 'touch') {
    scheduleRestart(match, 'throw', 1 - lastTouch, point(clamp(edge.x, 0.2, PITCH.length - 0.2), edge.y));
    return;
  }
  const attacker = match.teams.find(team => team.direction === (edge.x === PITCH.length ? 1 : -1)).id;
  if (lastTouch === attacker) {
    const dir = match.teams[1 - attacker].direction;
    const y = edge.y > CENTRE.y ? CENTRE.y + 6 : CENTRE.y - 6;
    scheduleRestart(match, 'goalKick', 1 - attacker, point(dir === 1 ? 5.5 : PITCH.length - 5.5, y));
  } else {
    scheduleRestart(match, 'corner', attacker, point(edge.x === 0 ? 0.35 : PITCH.length - 0.35, edge.y < CENTRE.y ? 0.35 : PITCH.width - 0.35));
  }
}

export function restartAfterFoul(match, attacker, defender) {
  match.record('foul', defender.team, defender.id, { victim: attacker.id });
  const dir = match.teams[attacker.team].direction;
  if (inBox(attacker, dir)) {
    scheduleRestart(match, 'penalty', attacker.team, teamPoint(point(PITCH.length - PITCH.spot, CENTRE.y), dir));
  } else {
    scheduleRestart(match, 'freeKick', attacker.team, clipPitch(attacker, 0.55));
  }
}
