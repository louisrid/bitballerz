import { FORMATIONS, OUTFIELD_LINES, PITCH, ROLE_AREAS, TUNE } from './config.js';
import { CENTRE, clamp, clipPitch, distance, fullBack, inBox, keeper, mix, point, segmentContact, teamPoint, winger } from './geometry.js';
import { keeperRegroupTarget, offsideLine } from './rules.js';
import { crossingPosition, timeToReach } from './spatial.js';
import { assignTeamDestinations } from './team-intelligence.js';

export function applyFormation(team, formation) {
  team.formation = formation;
  FORMATIONS[formation].forEach(([role, x, y], i) => {
    Object.assign(team.players[i], { role, anchor: point(x, y) });
  });
}

const flexibleRoles = {
  CB: 0.43, RB: 0.70, LB: 0.70,
  CDM: 0.64, CM: 0.93, CAM: 1,
  RW: 1, LW: 1, RM: 1, LM: 1, ST: 0.84,
};
const midfieldChannels = { CDM: 0.28, CM: 1, CAM: 0.82, RM: 0.68, LM: 0.68 };

function roamingFreedom(settings, role) {
  return (settings.lineFreedom[OUTFIELD_LINES[role]] ?? 0) * (flexibleRoles[role] ?? 0);
}

function trackingDepth(settings, role, danger) {
  const general = settings.trackingDepth * settings.attackerTracking * flexibleRoles[role] * (0.42 + danger * 0.63);
  if (role === 'ST') return general * 0.46 + settings.strikerTracking * danger;
  const wide = role === 'LW' || role === 'RW' || role === 'LM' || role === 'RM';
  return general + (wide ? settings.wingerTracking * (0.28 + danger * 0.72) : 0);
}

export function movementArea(match, player) {
  const team = match.teams[player.team];
  const owns = match.possession === player.team;
  const [minimum, maximum, width] = ROLE_AREAS[player.role][owns ? 'with' : 'without'];
  const { movement, mentalities } = match.settings;
  const mentality = keeper(player) ? 0 : mentalities[team.mentality].depth;
  const roam = roamingFreedom(movement, player.role);
  const line = OUTFIELD_LINES[player.role];
  const defensiveTracking = line && line !== 'defence' ? trackingDepth(movement, player.role, 1) * 0.4 : 0;
  const drop = owns ? (movement.possessionDrop[line] ?? 0) * 0.55 : defensiveTracking;
  const extraLength = roam * movement.zoneLengthBonus;
  const halfWidth = width + roam * movement.zoneWidthBonus;
  return {
    minX: clamp(minimum + mentality * 0.6 - extraLength - drop, 0.4, 103),
    maxX: clamp(maximum + mentality * 0.65 + extraLength, 1, 104.65),
    minY: clamp(player.anchor.y - halfWidth, 0.4, 67.6),
    maxY: clamp(player.anchor.y + halfWidth, 0.4, 67.6),
  };
}

export function allowedTarget(match, player, worldPoint) {
  const dir = match.teams[player.team].direction;
  const local = teamPoint(worldPoint, dir);
  const area = movementArea(match, player);
  return teamPoint(point(clamp(local.x, area.minX, area.maxX), clamp(local.y, area.minY, area.maxY)), dir);
}

export function nearestPressure(match, player) {
  let closest = Infinity;
  for (const opponent of match.teams[1 - player.team].players) {
    closest = Math.min(closest, distance(player, opponent));
  }
  return closest;
}

function shapeTarget(match, player, active, stepWithPress, context) {
  const { core, movement: settings } = match.settings;
  const team = match.teams[player.team];
  const own = match.possession === player.team;
  const mentality = match.settings.mentalities[team.mentality];
  const ball = teamPoint(match.ball, team.direction);
  const { anchor, ability } = player;
  const ballOwner = match.players[match.ball.owner];
  const flank = anchor.y < CENTRE.y ? -1 : 1;
  const ballSide = (ball.y - CENTRE.y) * flank >= 0;
  const line = OUTFIELD_LINES[player.role];
  const roleFlex = flexibleRoles[player.role] ?? 0;
  const freedom = Math.min(own ? 3.3 : 2.6, roamingFreedom(settings, player.role) * (own ? settings.freePlay : 1));
  const shift = (ball.x - CENTRE.x) * settings.shiftDepth;
  let x = anchor.x + shift + mentality.depth;
  let y = anchor.y + (ball.y - anchor.y) * settings.shiftWidth;

  if (own) {
    x += (ability.attacking / 100) * 9 * mentality.runs - 2;
    if (active && distance(ball, anchor) < settings.supportRadius + 11) {
      if (['CDM', 'CM', 'CAM'].includes(player.role)) {
        x = x * 0.63 + (ball.x + (anchor.x > 52 ? 8 : -5)) * 0.37;
      }
    }
    if (player.role === 'ST' || player.role === 'CAM') {
      if (ball.x > 70 && Math.abs(ball.y - CENTRE.y) > 19) {
        x = Math.max(x, PITCH.length - (player.role === 'ST' ? 9 : 15));
        y = CENTRE.y + (anchor.y - CENTRE.y) * 0.55 + flank * 3;
      }
    }
    if (winger(player)) y = CENTRE.y + flank * (ball.x > 80 ? 20 : 27);
    if (line === 'defence') x += settings.defensiveLine * 0.48 * clamp((ball.x - 20) / 30, 0, 1);
    if (player.role === 'CB') x = Math.min(x, Math.max(29, ball.x - 11));
    if (freedom > 0) {
      // Where possible, offer support in the space ahead of or behind the ball rather than holding a fixed lane.
      const ahead = anchor.x > CENTRE.x;
      const supportX = ball.x + (ahead ? 12 : -9) + flank * 4;
      const supportY = mix(anchor.y, ball.y, 0.34);
      x = mix(x, supportX, (active ? 0.17 : 0.07) * freedom);
      y = mix(y, supportY, 0.18 * freedom);
    }
    const flight = match.ball.flight;
    const advance = (flight ? flight.end.x - flight.start.x : ballOwner?.vx ?? 0) * team.direction;
    const drop = settings.possessionDrop[line] * clamp(ball.x / 28, 0.35, 1);
    const dropShare = player.role === 'ST' ? 0.6 : 1;
    x -= drop * dropShare * (advance < -1 ? 1.5 : 1);
    if (settings.attackingWidth !== 1) y = mix(CENTRE.y, y, settings.attackingWidth);
    const possessionPhase = clamp(((match.tick - match.possessionChangedAt) * match.dt) /
      TUNE.intelligence.phaseBuildSeconds, 0, 1);
    // SkillCorner phases show the in-possession shape widening by about 2 m and
    // lengthening by about 5 m from phase start to end. Apply only that gradual
    // team-level drift; player-to-player movement remains role and space driven.
    x = CENTRE.x + (x - CENTRE.x) * (1 + TUNE.intelligence.possessionLengthExpand * possessionPhase);
    y = CENTRE.y + (y - CENTRE.y) * (1 + TUNE.intelligence.possessionWidthExpand * possessionPhase);
  } else {
    x -= ability.defensive * 0.058;
    if (line !== 'defence') {
      const danger = 1 - clamp(ball.x / PITCH.length, 0, 1);
      const track = settings.attackerTracking * roleFlex;
      x -= trackingDepth(settings, player.role, danger);
      y = mix(y, mix(anchor.y, ball.y, 0.52), track * (0.12 + danger * 0.20));
      if (winger(player)) y = mix(y, CENTRE.y + flank * 20, settings.wingerTracking / 68 * danger);
      if (player.role === 'ST') y = mix(y, CENTRE.y + (ball.y - CENTRE.y) * 0.30, settings.strikerTracking / 38 * danger);
    }
    if (ball.x < 31 && ['RB', 'CB', 'LB', 'CDM'].includes(player.role)) {
      x = Math.min(x, Math.max(8, ball.x * 0.65 + 3 + (100 - ability.defensive) * 0.10));
    }
    if (active && ballOwner && settings.marking > 0 && player.id !== match.pressingPlayer) {
      const assigned = context.markTargets?.get(player.id);
      if (assigned && distance(player, assigned) <= settings.markingReach) {
        const mark = teamPoint(assigned, team.direction);
        const marking = Math.min(1, ability.defensive * 0.0045 * settings.marking);
        x += (mark.x - 2 - x) * marking;
        y += (mark.y - y) * marking;
      }
    }
  }

  // Wide midfielders recover as wingbacks in three-back formations.
  if (!own && match.gameplayRevision >= 2 && team.formation.startsWith('3-') && ['RM','LM'].includes(player.role)) {
    const recovery = clamp((57 - ball.x) / 36, 0, 1);
    x = mix(x, Math.max(8, ball.x - 7), recovery * 0.85);
    y = mix(y, CENTRE.y + flank * 25, recovery * 0.65);
  }
  if (!own && player.role === 'CB' && ball.x < 40) {
    // One centre-back narrows towards the shooting lane while the other covers the inside channel.
    const danger = 1 - clamp((ball.x - 15) / 25, 0, 1);
    const central = match.gameplayRevision >= 2 && Math.abs(anchor.y - CENTRE.y) < 2;
    const cover = settings.goalSideCover * (0.57 + 0.43 * danger) * (central ? 0.55 : 1);
    const screenX = clamp(ball.x - (ballSide ? 3.7 : 6.3), 3.7, 25);
    const screenY = mix(CENTRE.y, ball.y, ballSide ? 0.67 : 0.35) + flank * (ballSide ? 0.8 : 4.8);
    x = mix(x, screenX, cover);
    y = mix(y, screenY, cover);
  }
  if (!own) {
    if (settings.defensiveCompactness !== 1) x = mix(30, x, settings.defensiveCompactness);
    y = mix(CENTRE.y, y, settings.defensiveWidth);
    const defensivePhase = clamp(((match.tick - match.possessionChangedAt) * match.dt) /
      TUNE.intelligence.phaseBuildSeconds, 0, 1);
    // The sampled out-of-possession block narrows slightly as it settles.
    y = CENTRE.y + (y - CENTRE.y) * (1 - TUNE.intelligence.defensiveWidthContract * defensivePhase);
    const lineWeight = line === 'defence' ? 1 : line === 'midfield' ? 0.42 : 0.15;
    const stepUp = settings.defensiveLine > 0 ? clamp((ball.x - 13) / 23, 0, 1) : 1;
    x += settings.defensiveLine * lineWeight * stepUp;
    if (line === 'defence' && stepWithPress > 0) {
      x += Math.min(stepWithPress, Math.max(0, ball.x - 7 - x));
    }
  }
  if (fullBack(player) && own) {
    const advance = settings.fullBackSupport * 0.84 * clamp((ball.x - 19) / 32, 0, 1);
    x += advance * (ballSide ? 1 : 0.24) * (0.64 + ability.attacking / 200) * mentality.runs;
    y = mix(y, CENTRE.y + flank * (ballSide ? 27 : 18), Math.min(0.84, advance / 27));
  }
  if (player.role === 'CB') {
    const stagger = settings.centreBackStagger * clamp(ball.x / 24, 0.25, 1);
    if (ballSide) x += own ? stagger * 0.50 : Math.min(stagger * 0.50, Math.max(0, ball.x - 4 - x));
    else x -= stagger * 0.56;
    y += flank * settings.centreBackStagger * (ballSide ? 0.19 : 0.34);
  }
  if (!own && player.role === 'CDM' && context.threat > 0) {
    const centreBackLine = team.players.filter(teammate => teammate.role === 'CB')
      .map(teammate => teamPoint(teammate.target ?? teammate, team.direction).x);
    const cbLine = centreBackLine.length
      ? centreBackLine.reduce((total, value) => total + value, 0) / centreBackLine.length
      : x;
    const screenX = clamp(mix(cbLine, ball.x, 0.35), 7, 72);
    x = mix(x, screenX, 0.78);
    y = mix(y, mix(CENTRE.y, ball.y, 0.36), 0.42);
  }
  const rotation = (midfieldChannels[player.role] ?? 0) * settings.midfieldRoaming;
  const laneShift = clamp((ball.y - CENTRE.y) / 24, -1, 1);
  y += laneShift * rotation * (own ? 1 : 0.48);
  if (own) x += rotation * (ballSide ? -0.36 : 0.40) * Math.abs(laneShift);
  if (!own && line === 'defence') {
    if (context.threat > 0) {
      x = Math.min(x, Math.max(5, context.ball.x - (player.role === 'CB' ? 5 : 3)));
      y = mix(y, mix(CENTRE.y, context.ball.y, 0.42) + flank * (player.role === 'CB' ? 5 : 14), context.threat * 0.48);
    } else {
      x += Math.min(settings.lineAdvance, Math.max(0, ball.x - 13 - x)) * clamp((ball.x - 20) / 22, 0, 1);
      x -= (fullBack(player) ? 2 : 1) * clamp((ball.x - 28) / 20, 0, 1);
    }
  }
  const plannedRun = context.attackRuns?.get(player.id);
  const priorityRun = plannedRun && (match.gameplayRevision >= 6 || player.role === 'ST' || ((context.crossing || context.counter) && winger(player)));
  if (plannedRun) {
    const weight = priorityRun ? (context.crossing ? 0.94 : 0.84)
      : player.role === 'CM' || player.role === 'CAM' ? 0.56 : 0.48;
    x = mix(x, plannedRun.x, weight);
    y = mix(y, plannedRun.y, weight);
  }
  const error = (1 - ability.positioning / 100) * settings.positioningError;
  x += Math.sin(match.tick * 0.017 + player.id * 7) * error;
  x += Math.sin(match.tick * 0.011 + player.id * 1.7) * settings.openVariation * freedom * (own ? 0.53 : 0.23);
  y += Math.cos(match.tick * 0.014 + player.id * 3) * error;
  y += Math.sin(match.tick * 0.010 + player.id * 2) * settings.openVariation *
    (own ? 0.7 : 0.32) * (1 + freedom * 0.25);
  const target = teamPoint(point(x, y), team.direction);
  const roamDistance = freedom * settings.roamingRadius * (player.role === 'CB' ? 0.45 : 1) + rotation * 0.32;
  return own && !priorityRun && roamDistance > 0 && player.role !== 'CDM' && (active || rotation > 0) && distance(ball, anchor) < 36 + rotation
    ? findSupportSpace(match, player, target, roamDistance)
    : target;
}

function findSupportSpace(match, player, target, radius) {
  // Compare nearby options with the same objective. The positional band still applies to every candidate.
  const opponents = match.teams[1 - player.team].players;
  const teammates = match.teams[player.team].players;
  let best = target;
  let bestScore = -Infinity;
  const candidates = [[0, 0], [0.36, 0.88], [0.36, -0.88], [-0.60, 0.60], [-0.60, -0.60]];
  const dir = match.teams[player.team].direction;
  for (const [depth, sideways] of candidates) {
    const spot = allowedTarget(match, player, point(target.x + depth * radius * dir, target.y + sideways * radius));
    let clearance = 7;
    for (const opponent of opponents) clearance = Math.min(clearance, distance(spot, opponent));
    let spacing = match.settings.movement.spacingRadius;
    for (const teammate of teammates) {
      if (teammate !== player) spacing = Math.min(spacing, distance(spot, teammate));
    }
    const score = clearance * 0.88 + spacing * 0.86 - distance(spot, target) * 0.23 - distance(spot, player) * 0.12;
    if (score > bestScore) {
      bestScore = score;
      best = spot;
    }
  }
  return best;
}

function shapeBounds(match, player, target, onsideLimit) {
  if (Number.isFinite(onsideLimit)) {
    const dir = match.teams[player.team].direction;
    const local = teamPoint(target, dir);
    if (local.x > onsideLimit) target = teamPoint(point(onsideLimit, local.y), dir);
  }
  return allowedTarget(match, player, target);
}

export function keeperTarget(match, player) {
  const dir = match.teams[player.team].direction;
  const ball = teamPoint(match.ball, dir);
  const incomingShot = match.ball.state === 'travelling' && match.ball.flight?.category === 'shot'
    ? match.ball.flight : null;
  if (incomingShot) {
    const start = teamPoint(incomingShot.start, dir);
    const end = teamPoint(incomingShot.end, dir);
    const goalPlane = 0.15;
    const fraction = Math.abs(end.x - start.x) < 0.01 ? 1
      : clamp((goalPlane - start.x) / (end.x - start.x), 0, 1);
    const crossingY = mix(start.y, end.y, fraction);
    // Read the shot's actual trajectory at the goal plane. The GK's acceleration
    // and top speed still determine how much of that line they can cover.
    return teamPoint(point(2.6, clamp(crossingY, CENTRE.y - PITCH.goal / 2 + 0.15,
      CENTRE.y + PITCH.goal / 2 - 0.15)), dir);
  }
  const reachable = match.ball.state === 'loose' || match.ball.flight?.category === 'pass';
  if (reachable && ball.x < match.settings.movement.keeperRushRange && inBox(match.ball, -dir)) {
    let interception = point(match.ball.x, match.ball.y);
    if (match.ball.state === 'travelling') {
      const flight = match.ball.flight;
      const horizon = 0.35;
      const progress = clamp((flight.progress ?? 0) + horizon / Math.max(0.1, flight.travelTime), 0, 1);
      interception = point(
        mix(flight.start.x, flight.end.x, progress),
        mix(flight.start.y, flight.end.y, progress),
      );
    } else if (Math.hypot(match.ball.vx ?? 0, match.ball.vy ?? 0) > 0.3) {
      interception = clipPitch(point(match.ball.x + match.ball.vx * 0.35, match.ball.y + match.ball.vy * 0.35));
    }
    if (inBox(interception, -dir)) {
      const keeperArrival = timeToReach(match, player, interception, match.settings.pass.keeperCollectRadius, 0.08);
      const attackers = match.teams[1 - player.team].players.filter(opponent => !keeper(opponent));
      const attackerArrival = attackers.reduce((best, opponent) =>
        Math.min(best, timeToReach(match, opponent, interception, match.settings.pass.collectRadius, 0.12)), Infinity);
      if (keeperArrival <= 2.4 && keeperArrival + 0.2 < attackerArrival) return interception;
    }
  }
  return teamPoint(point(
    clamp(2.8 + ball.x * 0.047, 2.8, 10),
    CENTRE.y + clamp((ball.y - CENTRE.y) * 0.24, -8, 8),
  ), dir);
}

export function dribbleTarget(match, player) {
  const dir = match.teams[player.team].direction;
  const local = teamPoint(player, dir);
  const opponents = match.teams[1 - player.team].players;
  const lanes = [-6, 0, 6];
  const flank = player.anchor.y < CENTRE.y ? -1 : 1;
  const desiredY = winger(player) || fullBack(player)
    ? CENTRE.y + flank * (local.x < 84 ? 26 : 13)
    : CENTRE.y + (player.anchor.y - CENTRE.y) * 0.22;
  const stride = keeper(player) ? 3 : match.settings.movement.dribbleAdvance;
  let best = null;
  let bestValue = -Infinity;
  for (const lane of lanes) {
    const y = local.y + lane;
    const byline = PITCH.length - mix(7, 2, clamp((Math.abs(y - CENTRE.y) - 8) / 15, 0, 1));
    const x = Math.max(local.x, Math.min(byline, local.x + stride));
    const candidate = allowedTarget(match, player, teamPoint(point(x, y), dir));
    const end = teamPoint(candidate, dir);
    let clearance = 8;
    for (const opponent of opponents) clearance = Math.min(clearance, distance(candidate, opponent));
    const value = clearance * 1.25 + (end.x - local.x) * 0.9 - Math.abs(end.y - desiredY) * 0.26;
    if (value > bestValue) {
      best = candidate;
      bestValue = value;
    }
  }
  return best;
}

function choosePresser(match, team, owner, previous) {
  if (!owner || owner.team === team.id) return null;
  const { core, mentalities, movement } = match.settings;
  const willingness = mentalities[team.mentality].pressers;
  if (core.pressRate === 0 || willingness === 0) return null;

  const { ball } = match;
  const local = teamPoint(ball, team.direction);
  if (local.x > movement.pressHeight) return null;
  const afterTurnover = (match.tick - match.possessionChangedAt) * match.dt < movement.counterPressWindow;
  const reach = movement.pressRadius * (0.8 + willingness * 0.1) * (afterTurnover ? 1.12 : 1);
  const anticipation = Math.min(afterTurnover ? 0.36 : 0.26,
    match.settings.duel.radius * 0.7 / Math.max(0.1, Math.hypot(owner.vx, owner.vy)));
  const target = clipPitch(point(ball.x + owner.vx * anticipation, ball.y + owner.vy * anticipation));
  let best = null;
  let bestCost = Infinity;
  for (const player of team.players) {
    if (keeper(player) || match.tick < match.bypassedUntil[player.id]) continue;
    const defender = OUTFIELD_LINES[player.role] === 'defence';
    if (defender && core.defenderPressing === 0) continue;
    const gap = distance(player, ball);
    if (gap > reach || distance(allowedTarget(match, player, target), target) >= 3) continue;
    const cost = gap - player.ability.defensive * 0.055 - player.ability.positioning * 0.015 -
      (previous === player.id ? movement.pressCommitment : 0) - (defender ? movement.defenderPressBias : 0);
    if (cost < bestCost) {
      best = player;
      bestCost = cost;
    }
  }
  return best ? { player: best, target } : null;
}

export function assignMarkingTargets(match, team) {
  const attackers = match.teams[1 - team.id].players.filter(player => !keeper(player))
    .sort((a, b) => {
      const aThreat = teamPoint(a, team.direction).x + Math.max(0, -a.vx * team.direction) * 0.8;
      const bThreat = teamPoint(b, team.direction).x + Math.max(0, -b.vx * team.direction) * 0.8;
      return bThreat - aThreat;
    });
  const available = new Set(team.players.filter(player => !keeper(player)));
  const assignments = new Map();
  for (const attacker of attackers) {
    let choice = null;
    let bestCost = Infinity;
    const attackerLocal = teamPoint(attacker, team.direction);
    for (const defender of available) {
      const defenderLocal = teamPoint(defender, team.direction);
      const wide = winger(attacker);
      const roleFit = wide && !fullBack(defender) ? 4.5 : !wide && fullBack(defender) ? 2.2 : 0;
      const cost = distance(defender, attacker) + Math.abs(defenderLocal.y - attackerLocal.y) * (wide ? 0.045 : 0.018) + roleFit;
      if (cost < bestCost) {
        bestCost = cost;
        choice = defender;
      }
    }
    if (choice) {
      // Mark the runner's short-term path, not their position one decision ago.
      // Shape movement then keeps the defender goal-side of this projected point.
      assignments.set(choice.id, clipPitch(point(
        attacker.x + attacker.vx * 0.42,
        attacker.y + attacker.vy * 0.42,
      )));
      available.delete(choice);
    }
  }
  return assignments;
}

function extraPresser(match, team, primary) {
  const { ball, settings } = match;
  const local = teamPoint(ball, team.direction);
  const movement = settings.movement;
  const range = movement.breakawayRange;
  const goal = teamPoint(point(0, CENTRE.y), team.direction);
  const breakaway = range > 0 && local.x <= range && Math.abs(local.y - CENTRE.y) <= Math.min(17, 7 + range * 0.26) &&
    !team.players.some(player => {
      if (keeper(player)) return false;
      const lane = segmentContact(ball, goal, player);
      return lane.t > 0.05 && lane.t < 0.9 && lane.distance < 2.2;
    });
  const nearTouchline = Math.min(local.y, PITCH.width - local.y) < movement.doublePressWidth;
  const turnover = (match.tick - match.possessionChangedAt) * match.dt < movement.doublePressWindow;
  const trap = movement.doublePressReach > 0 && (nearTouchline || turnover);
  if (!breakaway && !trap) return null;
  let best = null;
  let closest = breakaway ? Math.min(22, 11 + range * 0.30) : movement.doublePressReach;
  for (const player of team.players) {
    if (player === primary || keeper(player) || match.tick < match.bypassedUntil[player.id]) continue;
    if (settings.core.defenderPressing === 0 && OUTFIELD_LINES[player.role] === 'defence') continue;
    const side = Math.sign(teamPoint(player, team.direction).y - local.y) || 1;
    const approach = Math.min(1.55, settings.duel.radius * 0.85);
    const target = teamPoint(point(Math.max(0.5, local.x - approach), local.y + side * Math.min(0.65, settings.duel.radius * 0.36)), team.direction);
    const gap = distance(player, target);
    if (gap >= closest || distance(allowedTarget(match, player, target), target) > 1) continue;
    closest = gap;
    best = { player, target };
  }
  return best;
}

function supportLanes(match, team, excluded, reach, limit, defending = false, runners = null) {
  const targets = new Map();
  const settings = match.settings.movement;
  if (!excluded || reach === 0 || limit === 0) return targets;

  const ball = teamPoint(match.ball, team.direction);
  const scale = defending ? 1 : settings.shortSupportDistance;
  const lateral = Math.max(4, Math.max(7, settings.spacingRadius) * scale);
  const depth = Math.max(7, settings.spacingRadius * 0.7) * scale;
  const lanes = [];
  const offsets = defending ? [[-1, -1], [-1, 1]] : [[-0.65, -1], [-0.65, 1], [0.85, 0.65], [1.2, -0.65]];
  const safeLine = !defending && match.settings.core.offside ? offsideLine(match, team.id) - 1.5 : PITCH.length - 1;
  for (const [forward, wide] of offsets) {
    const lane = point(clamp(ball.x + forward * depth, 1, Math.max(1, safeLine)), clamp(ball.y + wide * lateral, 2, PITCH.width - 2));
    if (distance(lane, ball) < 4) continue;
    if (lanes.some(target => distance(target, teamPoint(lane, team.direction)) < 5)) continue;
    lanes.push(teamPoint(lane, team.direction));
  }
  while (targets.size < limit && lanes.length) {
    let choice = null;
    let bestCost = reach;
    for (const [index, target] of lanes.entries()) {
      const laneDistance = distance(target, match.ball);
      for (const player of team.players) {
        if (keeper(player) || player === excluded || targets.has(player.id) || runners?.has(player.id)) continue;
        const travel = distance(player, target);
        if (defending ? match.tick < match.bypassedUntil[player.id]
          : travel > 3 && distance(player, match.ball) <= laneDistance + 0.5) continue;
        const cost = travel + (defending && OUTFIELD_LINES[player.role] === 'defence' ? 3 : 0);
        if (cost < bestCost && distance(allowedTarget(match, player, target), target) < 3) {
          bestCost = cost;
          choice = { index, player, target };
        }
      }
    }
    if (!choice) break;
    targets.set(choice.player.id, choice.target);
    lanes.splice(choice.index, 1);
  }
  return targets;
}

export function looseBallPursuit(match, team) {
  const { ball, settings } = match;
  const reach = settings.movement.looseBallReach;
  const speed = Math.hypot(ball.vx, ball.vy);
  const targets = [];
  if (speed > 0.3) {
    const lead = Math.min(0.8, speed / settings.pass.groundFriction);
    const roll = lead * (1 - settings.pass.groundFriction * lead / (2 * speed));
    targets.push(clipPitch(point(ball.x + ball.vx * roll, ball.y + ball.vy * roll)));
  }
  targets.push(ball);
  for (const target of targets) {
    let best = Infinity;
    let chaser = null;
    for (const player of team.players) {
      if (keeper(player) || (settings.core.offside && ball.offside?.has(player.id))) continue;
      const distanceToTarget = distance(player, target);
      if (distanceToTarget > reach) continue;
      const allowed = allowedTarget(match, player, target);
      const miss = distance(allowed, target);
      if (miss > settings.pass.collectRadius * 0.85) continue;
      const arrival = timeToReach(match, player, allowed, settings.pass.collectRadius, 0.10);
      const cost = arrival - player.ability.defensive * 0.0015 - player.ability.positioning * 0.0006 + miss * 0.08;
      if (cost < best) {
        best = cost;
        chaser = { player, target: allowed };
      }
    }
    if (chaser) return chaser;
  }
  return null;
}

export function coordinatedAttackRuns(match, team, onsideLimit = Infinity) {
  const owner = match.players[match.ball.owner] ?? (match.gameplayRevision >= 6 && match.ball.flight?.category === 'pass' ? match.players[match.ball.flight.actor] : null);
  if (!owner || owner.team !== team.id) return new Map();
  const dir = team.direction;
  const ball = teamPoint(match.ball, dir);
  const progress = clamp((ball.x - 28) / 70, 0, 1);
  const mentality = match.settings.mentalities[team.mentality];
  const transitionAge = (match.tick - match.possessionChangedAt) * match.dt;
  const counter = match.gameplayRevision >= 2 && transitionAge <= 6 && ball.x < 68;
  const transitionBoost = counter ? 1.5 : transitionAge <= TUNE.intelligence.transitionSeconds
    ? TUNE.intelligence.transitionRunBoost : 1;
  const runFactor = clamp(match.settings.movement.midfieldRunDistance / 14 * mentality.runs * transitionBoost, 0, 2.2);
  const runDistance = Math.min(10, (2.2 + progress * 3.8) * runFactor);
  const opponents = match.teams[1 - team.id].players.filter(player => !keeper(player));
  const teammates = team.players.filter(player => !keeper(player));
  const assigned = new Map();
  const crossing = match.settings.passBias.cross > 0 && crossingPosition(ball, match.settings.pass);

  if (match.gameplayRevision >= 6 && ball.x >= 23) {
    // Keep both flanks occupied, a central threat and a staggered midfield runner.
    // Do not sacrifice centre-backs or the holding midfielder for attacking runs.
    const available = teammates.filter(p => p !== owner && p.role !== 'CB' && p.role !== 'CDM');
    const used = new Set();
    const ceiling = Math.max(1, Math.min(PITCH.length - 2, onsideLimit - 1));
    const add = (player, y, depth) => {
      if (!player || used.has(player.id) || assigned.size >= 5) return;
      used.add(player.id);
      const x = clamp(Math.max(ball.x + depth * clamp(mentality.runs, .85, 1.15), teamPoint(player, dir).x + 2), 1, ceiling);
      assigned.set(player.id, point(x, clamp(y, 3, PITCH.width - 3)));
    };
    const flank = side => available.filter(p => !used.has(p.id) && (p.anchor.y - CENTRE.y) * side > 3 && (winger(p) || (ball.x >= 28 && fullBack(p))))
      .sort((a,b) => Number(winger(b)) - Number(winger(a)) || b.ability.attacking - a.ability.attacking || a.id - b.id)[0];
    add(flank(-1), 7, counter ? 16 : 10);
    add(flank(1), PITCH.width - 7, counter ? 16 : 10);
    const forwards = available.filter(p => !used.has(p.id) && p.role === 'ST').sort((a,b) => a.anchor.y - b.anchor.y || a.id-b.id);
    forwards.forEach((p,i) => add(p, CENTRE.y + (forwards.length>1?(i===0?-7:7):0), crossing ? Math.max(3,94-ball.x) : 12));
    const mids = available.filter(p => !used.has(p.id) && ['CM','CAM'].includes(p.role)).sort((a,b) => b.ability.attacking-a.ability.attacking || a.id-b.id);
    add(mids[0], CENTRE.y + (ball.y < CENTRE.y ? 11 : -11), 6);
    return assigned;
  }

  const findRunSpot = (player, preferredY, depth, scoringRun = false) => {
    const ceiling = Number.isFinite(onsideLimit) ? onsideLimit - 1.1 : PITCH.length - 2;
    const startX = teamPoint(player, dir).x;
    const baseX = clamp(Math.max(startX + 0.6, ball.x + depth), Math.max(1, ball.x + 1), Math.min(ceiling, PITCH.length - 2));
    let best = null;
    let bestScore = -Infinity;
    for (const dx of [-1.4, 0, 1.4]) {
      for (const dy of [-5, -2.5, 0, 2.5, 5]) {
        const candidate = teamPoint(point(clamp(baseX + dx, 1, ceiling), clamp(preferredY + dy, 2, PITCH.width - 2)), dir);
        const nearestOpponent = opponents.reduce((gap, opponent) => Math.min(gap, distance(candidate, opponent)), 18);
        const nearestTeammate = teammates.reduce((gap, teammate) => teammate === player ? gap : Math.min(gap, distance(candidate, teammate)), 18);
        const local = teamPoint(candidate, dir);
        let score = (local.x - ball.x) * 0.20 + nearestOpponent * 0.60 + nearestTeammate * 0.26 -
          distance(candidate, player) * 0.10 - Math.abs(local.y - preferredY) * (scoringRun ? 0.46 : 0.13);
        if (scoringRun) {
          if (!crossing) {
            const lane = opponents.reduce((gap, opponent) => {
              const contact = segmentContact(owner, candidate, opponent);
              return contact.t > 0.1 && contact.t < 0.94 ? Math.min(gap, contact.distance) : gap;
            }, 5);
            score += lane * 0.8 - Math.max(0, distance(owner, candidate) - 26) * 0.35;
          }
          score -= Math.max(0, local.x - 100) * 0.8;
        }
        if (score > bestScore) {
          bestScore = score;
          best = teamPoint(candidate, dir);
        }
      }
    }
    return best;
  };

  // Two non-holding midfielders make staggered forward offers. The deepest midfielder
  // stays available behind the ball to protect the transition.
  const midfielders = teammates.filter(player => runFactor > 0.05 && player !== owner && OUTFIELD_LINES[player.role] === 'midfield' && player.role !== 'CDM')
    .sort((a, b) => distance(a, match.ball) - distance(b, match.ball) || b.ability.attacking - a.ability.attacking);
  const side = ball.y < CENTRE.y ? -1 : 1;
  // Keep one central midfielder behind the attack in 4-4-2. Formations with a
  // CDM already have a dedicated rest-defence player and can release both runners.
  const hasDedicatedHolder = teammates.some(player => player.role === 'CDM');
  const runnerCount = hasDedicatedHolder ? 2 : Math.min(1, midfielders.length);
  midfielders.slice(0, runnerCount).forEach((player, index) => {
    const preferredY = index === 0 ? clamp(CENTRE.y + side * 11, 12, 56) : clamp(CENTRE.y - side * 10, 12, 56);
    const depth = runDistance * (index === 0 ? 1 : 0.60);
    const spot = findRunSpot(player, preferredY, depth);
    if (spot) assigned.set(player.id, spot);
  });

  if (ball.x >= 49 || (counter && ball.x >= 25)) {
    const strikers = teammates.filter(player => player.role === 'ST' && player !== owner)
      .sort((a, b) => distance(a, owner) - distance(b, owner));
    strikers.forEach((player, index) => {
      const lane = index === 0 ? side : -side;
      const preferredY = CENTRE.y + lane * (crossing ? (index === 0 ? 3.5 : 7) : 6);
      const depth = crossing ? Math.max(1, 93 - ball.x + index * 3) : 8 + index * 3;
      const spot = findRunSpot(player, preferredY, depth, true);
      if (spot) assigned.set(player.id, spot);
    });
  }

  // Keep the near player wide and send the opposite winger towards the far post.
  if (ball.x >= 62 || (counter && ball.x >= 27)) {
    const farWinger = teammates.find(player => winger(player) && player !== owner &&
      (player.anchor.y - CENTRE.y) * side < 0);
    if (farWinger) {
      const preferredY = CENTRE.y - side * (crossing ? 7 : 18);
      const depth = crossing ? Math.max(1, 97 - ball.x) : counter ? 13 : Math.min(6, runDistance + 1);
      const spot = findRunSpot(farWinger, preferredY, depth, crossing);
      if (spot) assigned.set(farWinger.id, spot);
    }
  }
  return assigned;
}

export function updateObjectives(match) {
  const { ball } = match;
  const { core, movement: settings } = match.settings;
  const owner = match.players[ball.owner];
  if (owner && keeper(owner) && inBox(owner, -match.teams[owner.team].direction)) {
    match.pressingPlayer = null;
    for (const team of match.teams) {
      for (const player of team.players) {
        player.target = keeper(player) ? keeperTarget(match, player)
          : teamPoint(keeperRegroupTarget(player, team.id === owner.team), team.direction);
        player.pace = keeper(player) ? 0.55 : 1;
        player.speedFloor = 0;
        const gap = distance(player, player.target);
        player.movementIntent = keeper(player) || gap < 3 ? 'walk' : gap > 10 ? 'run' : 'jog';
      }
    }
    return;
  }
  const press = owner ? choosePresser(match, match.teams[1 - owner.team], owner, match.pressingPlayer) : null;
  const extraPress = press ? extraPresser(match, match.teams[press.player.team], press.player) : null;
  match.pressingPlayer = press?.player.id ?? null;
  for (const team of match.teams) {
    const owns = match.possession === team.id;
    const localBall = teamPoint(ball, team.direction);
    const velocity = ball.flight ? (ball.flight.end.x - ball.x) / Math.max(0.35, ball.flight.travelTime)
      : owner?.vx ?? ball.vx ?? 0;
    const towardsGoal = velocity * team.direction < -0.55;
    const threat = owns ? 0 : Math.max(
      clamp((27 - localBall.x) / 11, 0, 1),
      towardsGoal ? clamp((47 - localBall.x) / 24, 0, 1) : 0,
    );
    const onsideLimit = core.offside && owns ? offsideLine(match, team.id) - 1.5 : Infinity;
    const attackRuns = owns ? coordinatedAttackRuns(match, team, onsideLimit) : new Map();
    const markTargets = owns ? null : assignMarkingTargets(match, team);
    const crossing = owns && match.settings.passBias.cross > 0 && crossingPosition(localBall, match.settings.pass);
    const counter = owns && match.gameplayRevision >= 2 && (match.tick - match.possessionChangedAt) * match.dt <= 6 && localBall.x < 68;
    const context = { ball: localBall, threat, attackRuns, markTargets, crossing, counter };
    const presser = press?.player.team === team.id ? press.player : null;
    const pressSupport = settings.pressSupport;
    const coverReach = pressSupport > 0 ? Math.min(26, 10 + settings.pressRadius * 0.45) : 0;
    const supportingCarrier = owner?.team === team.id && settings.comeToBall > 0;
    const support = supportingCarrier ? settings.comeToBall : pressSupport;
    const lanes = supportingCarrier
      ? supportLanes(match, team, owner, 15 + settings.supportRadius * support, settings.supportPlayers, false, match.gameplayRevision >= 6 ? attackRuns : null)
      : supportLanes(match, team, extraPress?.player.team === team.id ? null : presser, coverReach, settings.pressCoverPlayers, true);
    const pressDepth = teamPoint(ball, team.direction).x;
    const step = settings.pressStepUp;
    const stepWithPress = presser ? step * clamp((pressDepth - 24) / 24, 0, 1) : 0;
    const nearby = team.players.filter(player => !keeper(player) && distance(player, ball) <= settings.activeRadius);
    const chaser = ball.state === 'loose' ? looseBallPursuit(match, team) : null;
    const pass = ball.state === 'travelling' ? ball.flight : null;
    const holdingShape = [];
    for (const player of team.players) {
      let target;
      let pace = settings.shapePace;
      let speedFloor = 0;
      let intent = 'jog';
      if (player === owner) {
        target = core.dribbleRate > 0 || keeper(player) ? dribbleTarget(match, player) : point(player.x, player.y);
        const carrying = match.tick < ball.carryUntil;
        pace = keeper(player) ? 0.38 : settings.dribblePace * (carrying ? 1 : 0.42);
        intent = carrying && !keeper(player) ? 'carry' : 'walk';
      } else if (keeper(player)) {
        target = keeperTarget(match, player);
        pace = 0.9;
        const ownShot = pass?.category === 'shot' && pass.team !== team.id;
        const claiming = (ball.state === 'loose' || pass?.category === 'pass') && inBox(ball, -team.direction) &&
          distance(target, ball) <= 4.5;
        intent = ownShot || claiming ? 'run' : localBall.x < 23 ? 'jog' : 'walk';
      } else if (pass?.receiver === player.id) {
        target = pass.intended;
        pace = 1;
        intent = pass.type === 'through' || pass.type === 'cross' ? 'sprint' : 'run';
      } else if (player === press?.player || player === extraPress?.player) {
        const primary = player === press.player;
        target = primary ? press.target : extraPress.target;
        pace = settings.pressPace;
        if (!primary) pace *= 0.86;
        speedFloor = settings.pressSpeedFloor;
        intent = primary || threat > 0.65 ? 'sprint' : 'run';
      } else if (player === chaser?.player) {
        target = chaser.target;
        pace = settings.looseBallPace;
        speedFloor = settings.chaseSpeedFloor;
        intent = 'sprint';
      } else {
        target = shapeTarget(match, player, nearby.includes(player), stepWithPress, context);
        const supportTarget = lanes.get(player.id);
        const priorityRun = attackRuns.has(player.id) && (match.gameplayRevision >= 6 || player.role === 'ST' || ((crossing || counter) && winger(player)));
        if (supportTarget && !priorityRun) {
          const start = supportingCarrier && distance(target, ball) > distance(player, ball) ? player : target;
          target = point(mix(start.x, supportTarget.x, support), mix(start.y, supportTarget.y, support));
        }
        target = shapeBounds(match, player, target, onsideLimit);
        holdingShape.push(player);
        if (!owns) pace *= settings.defensiveRecovery;
      }
      if (threat > 0 && OUTFIELD_LINES[player.role] === 'defence' &&
          (player === press?.player || player === extraPress?.player || (target.x - player.x) * team.direction < -2)) {
        pace *= 1 + settings.boxRecovery * threat * 0.62;
        speedFloor = Math.max(speedFloor, settings.boxRecovery * threat * 0.6);
      }
      player.target = allowedTarget(match, player, target);
      player.pace = pace;
      player.speedFloor = speedFloor;
      player.movementIntent = intent;
    }
    const fixed = team.players.filter(player => !holdingShape.includes(player));
    assignTeamDestinations(match, team, holdingShape, fixed, onsideLimit,
      (player, target, limit) => shapeBounds(match, player, target, limit));
    for (const player of holdingShape) {
      if (owns && settings.possessionDrop[OUTFIELD_LINES[player.role]] > 0 &&
          (player.target.x - player.x) * team.direction < -2) {
        player.pace *= settings.possessionDropPace;
      }
      const line = OUTFIELD_LINES[player.role];
      const gap = distance(player, player.target);
      const advances = (player.target.x - player.x) * team.direction;
      const runner = attackRuns.has(player.id);
      const priorityRun = runner && (match.gameplayRevision >= 6 || player.role === 'ST' || ((crossing || counter) && winger(player)));
      if (priorityRun) player.pace = Math.max(player.pace, crossing ? 1.06 : 0.92);
      else if (supportingCarrier && lanes.has(player.id)) player.pace *= settings.shortSupportPace;

      if (!owns && (line === 'defence' || player.role === 'CDM') &&
          threat > 0.25 && advances < -3 && gap > 5) {
        player.movementIntent = threat >= 0.55 ? 'sprint' : 'run';
      } else if (owns && advances > 4 && (runner || (fullBack(player) && localBall.x > 54 &&
          (player.anchor.y - CENTRE.y) * (localBall.y - CENTRE.y) > 0))) {
        player.movementIntent = priorityRun || (fullBack(player) && gap > 12) ? 'sprint' : 'run';
      } else {
        player.movementIntent = gap < 3.5 || (!nearby.includes(player) && gap < 10) ? 'walk' : 'jog';
      }
    }
  }
}

function sprintEffort(player, dt, gap, sprint) {
  const { duration, drain, recovery, tiredBonus } = TUNE.sprint;
  player.sprintWait = Math.max(0, player.sprintWait - dt);
  if (!sprint || gap < 3 || player.pace < 0.65) {
    player.sprintRemaining = 0;
  } else if (gap >= Math.max(6, sprint.minDistance * 0.55) && player.sprintWait <= 1e-8) {
    player.sprintRemaining = duration;
    player.sprintWait = duration + sprint.restSeconds * (0.9 + (player.id % 5) * 0.05);
  }
  if (player.sprintRemaining > 1e-8) {
    player.sprintRemaining = Math.max(0, player.sprintRemaining - dt);
    player.stamina = Math.max(0, player.stamina - dt * drain);
    return mix(tiredBonus, 1, player.stamina);
  }
  player.stamina = Math.min(1, player.stamina + dt * recovery);
  return 0;
}

export function movePlayer(player, dt, settings, live = true) {
  const target = player.target;
  const gap = distance(player, target);
  const acceleration = settings.acceleration;
  const speed = keeper(player) ? settings.keeperSpeed
    : (settings.minimumSpeed + settings.speedRange * (player.ability.speed - 1) / 99) *
      Math.max(settings.lineSpeed[OUTFIELD_LINES[player.role]], player.speedFloor ?? 0);
  const intent = live ? (player.movementIntent ?? 'jog') : (gap > 9 ? 'jog' : 'walk');
  const sprint = intent === 'sprint' && !keeper(player);
  const effort = keeper(player) ? 0 : sprintEffort(player, dt, gap, sprint ? settings.sprint : null);
  const gait = TUNE.gait;
  const jogOrWalk = intent === 'walk' || intent === 'jog';
  const motion = sprint ? 'run' : intent;
  const rate = settings.gaitScale[motion === 'carry' ? 'run' : motion];
  const steadyPace = Math.min(speed * player.pace, gait[motion]) * rate;
  const capacity = (gait.sprintMin + gait.sprintRange * (player.ability.speed ?? 50) / 100) * settings.gaitScale.sprint;
  const cappedPace = effort > 0 ? mix(steadyPace, Math.max(steadyPace, capacity), effort) : steadyPace;
  const limit = keeper(player) ? TUNE.limits.keeperSpeed : TUNE.limits.runSpeed;
  const desired = jogOrWalk && gap < 0.25 ? 0
    : Math.min(cappedPace, limit, Math.sqrt(2 * acceleration * gap));
  const vx = gap > 0.002 ? (target.x - player.x) / gap * desired : 0;
  const vy = gap > 0.002 ? (target.y - player.y) / gap * desired : 0;
  const changeX = vx - player.vx;
  const changeY = vy - player.vy;
  const change = Math.hypot(changeX, changeY);
  const step = change ? Math.min(1, acceleration * dt / change) : 1;
  player.vx += changeX * step;
  player.vy += changeY * step;
  const x = player.x + player.vx * dt;
  const y = player.y + player.vy * dt;
  // Braking near the target keeps inertia from carrying players out of the pitch.
  player.x = clamp(x, 0, PITCH.length);
  player.y = clamp(y, 0, PITCH.width);
  if (player.x !== x) player.vx = 0;
  if (player.y !== y) player.vy = 0;
}
