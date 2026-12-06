import { PITCH, TUNE } from './config.js';
import { CENTRE, boundary, clamp, clipPitch, distance, inBox, keeper, mix, point, segmentContact } from './geometry.js';
import { allowedTarget, dribbleTarget, looseBallPursuit, nearestPressure } from './movement.js';
import { canReachDuring, passLaneSafetyProbability, possessionValue, targetControlProbability } from './spatial.js';
import { collectRadius, completePass, launchPass, passOptions } from './passing.js';
import { callOffside, restartAfterExit, restartAfterFoul } from './rules.js';
import { blockShot, breakawayFinish, clearChance, headerEligible, launchShot, resolveShotExit, shotOption } from './shooting.js';

export function decideAction(match, player) {
  const { core, actionWeights, possession, mentalities, shot: shotSettings } = match.settings;
  const dt = match.dt;
  const held = (match.tick - match.ball.since) * dt;
  if (match.gameplayRevision >= 4 && match.tick < (match.ball.recoveryUntil ?? 0)) return;
  const minHold = keeper(player) ? possession.keeperDelay : possession.decisionDelay;
  const direction = match.teams[player.team].direction;
  const inShootingBox = !keeper(player) && inBox(player, direction);
  const settle = Math.min(shotSettings.clearControl, minHold, inShootingBox ? TUNE.boxFinish.control : Infinity);
  if (!keeper(player) && held + 1e-8 >= settle) {
    const chance = clearChance(match, player);
    const alreadyTried = match.ball.clearChanceTried;
    match.ball.clearChanceTried = Boolean(chance);
    if (chance && !alreadyTried && (core.clearChanceShots === 100 || match.random() < core.clearChanceShots / 100)) {
      launchShot(match, player, 'foot', chance);
      return;
    }
  }
  if (held + 1e-8 < minHold) return;
  const breakaway = breakawayFinish(match, player);
  const shot = shotOption(match, player);
  if (breakaway === 'shoot' && shot) {
    launchShot(match, player);
    return;
  }
  if (match.tick < match.ball.carryUntil) return;
  const dribble = core.dribbleRate > 0 && !keeper(player) && held < possession.maxHold;
  const forward = dribble ? (dribbleTarget(match, player).x - player.x) * direction : 0;
  if (breakaway === 'carry' && forward > 0.2) {
    startCarry(match);
    return;
  }

  const passes = actionWeights.pass > 0 ? passOptions(match, player) : [];
  const options = breakaway ? passes.filter(option => (option.destination.x - match.ball.x) * direction >= 0) : passes;
  for (const option of options) option.weight *= actionWeights.pass;
  if (shot) options.push(shot);

  if (forward > 0.2) {
    const pressure = nearestPressure(match, player);
    const room = clamp(pressure / 6, 0.28, 1.52);
    const ambition = mentalities[match.teams[player.team].mentality].attack;
    const ballSkill = 0.35 + player.ability.dribbling / 100 * 1.25;
    const roleWeight = ['ST', 'RW', 'LW', 'RM', 'LM'].includes(player.role) ? 1.83 : 0.93;
    options.push({ type: 'dribble', weight: roleWeight * ambition * room * ballSkill * (0.6 + forward * 0.13) * actionWeights.dribble });
  }

  if (!options.length) {
    if (held >= possession.maxHold) {
      match.setLoose(player, player.team, point(direction * 4, (CENTRE.y - player.y) * 0.22));
    }
    return;
  }
  const option = selectAction(match, player, options);
  if (!option) {
    if (held >= possession.maxHold) match.setLoose(player, player.team, point(direction * 4, (CENTRE.y - player.y) * 0.22));
    return;
  }
  if (option.type === 'shoot') {
    launchShot(match, player);
  } else if (option.type === 'dribble') {
    startCarry(match);
  } else {
    launchPass(match, player, option);
  }
}

function startCarry(match) {
  match.ball.carryUntil = match.tick + Math.max(1, Math.round(match.settings.possession.carrySeconds / match.dt));
  match.reactAt = match.tick + 1;
}

function expectedActionValue(match, player, option, originValue) {
  const team = match.teams[player.team];
  const turnover = -0.055 - originValue * 0.22;
  if (option.type === 'shoot') {
    const xg = option.estimatedXg ?? 0.03;
    return xg + (1 - xg) * 0.025;
  }
  if (option.type === 'dribble') {
    const target = dribbleTarget(match, player);
    const defender = match.teams[1 - player.team].players
      .filter(opponent => !keeper(opponent))
      .reduce((best, opponent) => !best || distance(target, opponent) < best.gap
        ? { opponent, gap: distance(target, opponent) } : best, null);
    const contest = defender ? clamp((5.5 - defender.gap) / 5.5, 0, 1) : 0;
    const tackling = defender?.opponent.ability.tackling ?? 50;
    const takeOn = clamp(0.73 - contest * 0.38 +
      (player.ability.dribbling - tackling) * 0.002 +
      (match.settings.core.dribbleEffectiveness - 50) * 0.0015, 0.16, 0.91);
    const control = 0.035 + possessionValue(match, player.team, target) * 0.70;
    return takeOn * control + (1 - takeOn) * turnover;
  }
  const completion = option.completionProbability ?? 0.72;
  const passSettings = match.settings.pass;
  const nominalSpeed = ({ short: passSettings.shortSpeed, long: passSettings.longSpeed,
    through: passSettings.throughSpeed, cross: passSettings.crossSpeed }[option.type] ?? passSettings.shortSpeed) +
    Math.min(30, option.teammate?.ability.passing ?? 50) * 0.01 * passSettings.technicalSpeed;
  const ballArrival = distance(match.ball, option.destination) / Math.max(0.5, Math.min(31, nominalSpeed));
  const targetControl = option.teammate
    ? targetControlProbability(match, option.teammate, option.destination, ballArrival)
    : 0.5;
  const cross = option.type === 'cross';
  const peakHeight = cross ? passSettings.crossHeight : 0;
  const laneSafety = passLaneSafetyProbability(match, player, option.destination, ballArrival, peakHeight);
  const attackValue = possessionValue(match, player.team, option.destination);
  const control = 0.035 + attackValue * (cross ? 0.9 : 0.70);
  const progression = (option.destination.x - match.ball.x) * team.direction;
  const tacticalValue = progression > 3 ? Math.min(0.035, progression * 0.0007) : 0;
  const contextualCompletion = completion * targetControl * laneSafety;
  return contextualCompletion * (control + tacticalValue) + (1 - contextualCompletion) * turnover;
}

function selectAction(match, player, options) {
  const originValue = possessionValue(match, player.team, match.ball);
  const uncertainty = 0.006 + (100 - player.ability.positioning) * 0.00016;
  let best = null;
  let bestValue = -Infinity;
  for (const option of options.filter(option => option && option.type && Number.isFinite(option.weight) && option.weight > 0)) {
    const preference = Math.log1p(Math.max(0, option.weight)) * 0.032;
    const noise = (match.random() * 2 - 1) * uncertainty;
    const expected = expectedActionValue(match, player, option, originValue);
    // Reward safe, short combinations without overriding genuine shooting chances.
    let build = 0;
    if (match.gameplayRevision >= 6) {
      const localX = (match.ball.x - CENTRE.x) * match.teams[player.team].direction + CENTRE.x;
      if (option.type === 'short' && distance(match.ball, option.destination) <= 21 && (option.completionProbability ?? 0) >= .55) build = localX < 76 ? .045 : .022;
      if (option.type === 'long' && localX < 78) build = -.026;
      if (option.type === 'through' && localX < 55) build = -.012;
    }
    if (match.gameplayRevision >= 7 && option.type === 'short') {
      const direction = match.teams[player.team].direction;
      const advance = (option.destination.x - match.ball.x) * direction;
      build += clamp(advance / 16, -0.6, 1) * 0.038;
    }
    const value = (Number.isFinite(expected) ? expected : -1) + preference + noise + build;
    if (value > bestValue) {
      best = option;
      bestValue = value;
    }
  }
  return best ?? options.find(option => option?.type === 'short') ?? options.find(option => option?.type);
}

export function handleEncounter(match, attacker) {
  const { core, duel } = match.settings;
  const dt = match.dt;
  if (match.gameplayRevision >= 6 && match.possession === attacker.team && match.tick < match.possessionProtectedUntil) return;
  if ((match.tick - match.ball.since) * dt < duel.protectionSeconds || keeper(attacker) ||
      (match.gameplayRevision >= 4 && match.tick < (match.ball.protectedUntil ?? 0))) return;
  const canTackle = core.tackleRate > 0 && duel.encounterBase + duel.encounterPressure > 0;
  const carrying = match.tick < match.ball.carryUntil;
  const approachSpeed = carrying ? Math.hypot(attacker.vx, attacker.vy) : 0;
  if (!canTackle && !carrying) return;
  for (const defender of match.teams[1 - attacker.team].players) {
    const gap = distance(attacker, defender);
    if (keeper(defender) || gap > duel.radius || match.tick < match.bypassedUntil[defender.id]) continue;
    const approach = (defender.x - attacker.x) * attacker.vx + (defender.y - attacker.y) * attacker.vy;
    if (approachSpeed >= 0.6 && approach > gap * approachSpeed * 0.45) {
      const attempted = match.ball.takeOnDefenders ??= new Set();
      if (!attempted.has(defender.id)) {
        attempted.add(defender.id);
        match.record('dribble', attacker.team, attacker.id, { against: defender.id });
      }
    }
    if (!canTackle) continue;
    const key = attacker.id * match.players.length + defender.id;
    if (match.tick < match.encounters[key]) continue;
    match.encounters[key] = match.tick + Math.round(duel.cooldown / dt);
    const direction = match.teams[attacker.team].direction;
    const insideBox = inBox(attacker, direction);
    const caution = insideBox ? duel.boxCaution : 1;
    const encounter = Math.min(1, (duel.encounterBase + defender.ability.defensive / 100 * duel.encounterPressure) * caution);
    if (match.random() >= encounter) continue;

    const tackling = defender.ability.tackling / 100;
    const contact = 1 - clamp(gap / duel.radius, 0, 1);
    const chase = (attacker.x - defender.x) * attacker.vx + (attacker.y - defender.y) * attacker.vy;
    const fromBehind = chase > gap * 1.0;
    const foulRisk = (duel.foulMax - tackling * duel.foulRange) * duel.foulFrequency *
      (fromBehind ? 1.35 : 0.7) * (insideBox ? duel.boxFoulScale : 1);
    const foul = core.fouls ? clamp(foulRisk, 0, 0.95) : 0;
    const balance = (defender.ability.strength - attacker.ability.strength) * duel.strengthEffect +
      (defender.ability.positioning - attacker.ability.positioning) * duel.positioningEffect -
      (attacker.ability.dribbling - 50) * duel.dribblingEffect;
    const tackleStrength = duel.tackleSuccess * (match.tacticalBoost?.(defender.team, 'Defensive') ?? 1);
    const win = tackleStrength === 0 ? 0
      : clamp((duel.winMin + tackling * duel.winRange + balance - duel.dribbleResistance + contact * 0.13) *
        tackleStrength, 0.018, 0.97 - foul);
    const roll = match.random();
    if (roll < foul) {
      restartAfterFoul(match, attacker, defender);
      return;
    }
    if (roll < foul + win) {
      match.record('tackle', defender.team, defender.id, { against: attacker.id });
      // Prevent the dispossessed player immediately winning the same duel back.
      if (match.gameplayRevision >= 4) {
        const retry = match.tick + Math.ceil((match.gameplayRevision >= 6 ? 10 : 6) / dt);
        match.encounters[key] = retry;
        match.encounters[defender.id * match.players.length + attacker.id] = retry;
      }
      if (match.random() < duel.looseChance * (match.gameplayRevision >= 6 ? 0 : match.gameplayRevision >= 4 ? 0.25 : 1)) {
        match.setLoose(attacker, defender.team, point((match.random() - 0.5) * 10, (match.random() - 0.5) * 10));
      } else {
        match.gain(defender);
      }
      return;
    }
    // A defender is only beaten when a carrier is actually moving past them.
    if (carrying && fromBehind && match.random() < Math.min(0.86, attacker.ability.dribbling / 100 * duel.bypassChance)) {
      match.bypassedUntil[defender.id] = match.tick + Math.round(duel.bypassCooldown / dt);
      if (match.pressingPlayer === defender.id) match.reactAt = match.tick + 1;
    }
  }
}

function handoverPass(match, flight, player) {
  if (match.settings.core.offside && flight.offside.has(player.id)) {
    callOffside(match, player, player);
    return;
  }
  if (player.team === flight.team) completePass(match, flight, player);
  match.gain(player);
}

function contacts(match, flight, before, after, progress, height) {
  const { core, pass } = match.settings;
  const dt = match.dt;
  const radius = Math.max(pass.contestRadius, pass.receiveRadius, pass.interceptionRadius,
    pass.collectRadius, pass.keeperCollectRadius);
  const possible = [];
  for (const player of match.players) {
    if (match.gameplayRevision >= 6 && match.tick < match.possessionProtectedUntil && player.team !== flight.team) continue;
    if (player.id === flight.actor) continue;
    const contact = segmentContact(before, after, player);
    if (contact.distance <= radius) possible.push({ player, ...contact });
  }
  possible.sort((a, b) => a.t - b.t || a.distance - b.distance || a.player.id - b.player.id);
  if (core.aerialDuels && flight.height > pass.contestHeight && progress >= 0.57 &&
    height <= pass.contestHeight && height > pass.airControlHeight) {
    const contestants = possible.filter(item => item.distance < pass.contestRadius && !keeper(item.player));
    if (contestants.length) {
      const nearest = contestants.reduce((best, item) => item.distance < best.distance ? item : best);
      const other = contestants.filter(item => item.player.team !== nearest.player.team)
        .sort((a, b) => a.distance - b.distance)[0];
      const skill = item => item.player.ability.headers * 0.68 + item.player.ability.strength * 0.32 - item.distance * pass.aerialProximityWeight;
      const win = other ? 1 / (1 + Math.exp((skill(other) - skill(nearest)) / pass.duelScale)) : 1;
      const winner = !other || match.random() < win ? nearest.player : other.player;
      const interfering = [winner, other && winner === other.player ? nearest.player : other?.player]
        .find(player => core.offside && player && flight.offside.has(player.id));
      if (interfering) {
        callOffside(match, interfering, interfering);
        return true;
      }
      match.record('aerial', winner.team, winner.id, { contested: Boolean(other), action: flight.type });
      if (winner.team === flight.team) completePass(match, flight, winner);
      if (core.shotRate > 0 && winner.team === flight.team && headerEligible(match, winner) &&
        match.random() < Math.min(0.98, pass.aerialHeader * match.settings.actionWeights.shot)) {
        // A header is a new action from the point of contact in the air.
        Object.assign(match.ball, { x: after.x, y: after.y, height });
        launchShot(match, winner, 'header');
      } else {
        const direction = match.teams[winner.team].direction;
        match.setLoose(after, winner.team, point(direction * (2 + match.random() * 5), (match.random() - 0.5) * 9));
      }
      return true;
    }
  }
  if (height > pass.airControlHeight) return false;
  for (const { player, distance: gap, t } of possible) {
    const radius = player.id === flight.receiver ? pass.receiveRadius : collectRadius(match, player, after);
    if (player.team === flight.team && gap <= radius) {
      handoverPass(match, flight, player);
      return true;
    }
    if (player.team === flight.team || height > pass.interceptionHeight || flight.checked.has(player.id)) continue;
    const interceptionRadius = keeper(player) ? collectRadius(match, player, after) : pass.interceptionRadius;
    if (gap > interceptionRadius) continue;
    const contactPoint = point(mix(before.x, after.x, t), mix(before.y, after.y, t));
    const contactTime = dt * t;
    // A defender can only cut out a pass if their current motion lets them reach
    // the ball in time. The control radius represents body reach, not teleportation.
    if (!canReachDuring(match, player, contactPoint, contactTime, interceptionRadius * 0.45, 0.10)) continue;
    flight.checked.add(player.id);
    const chance = keeper(player)
      ? (interceptionRadius > pass.collectRadius ? 0.82 : 0.12)
      : pass.interceptionMin + (player.ability.interceptions / 100) ** 1.65 * pass.interceptionRange;
    if (match.random() < Math.min(1, chance * pass.interceptionRate * (match.tacticalBoost?.(player.team, 'Defensive') ?? 1))) {
      match.record('interception', player.team, player.id);
      match.gain(player);
      return true;
    }
  }
  return false;
}

function legalIncidentalGoal(match, edge, flight, height) {
  if (edge.edge !== 'goal' || Math.abs(edge.y - CENTRE.y) >= PITCH.goal / 2 || height >= PITCH.goalHeight) return false;
  const scoring = match.teams.find(team => team.direction === (edge.x === PITCH.length ? 1 : -1)).id;
  if (flight?.restart === 'throw' || (flight?.restart && scoring !== flight.team)) {
    // The existing Laws reject the direct restart goal. Notify the viewer
    // without changing the restart, score, or random-number sequence.
    match.record('disallowedGoal', flight.team, match.ball.lastPlayer, {reason: 'directRestart'});
    return false;
  }
  const lastPlayer = match.ball.lastPlayer;
  const finisher = lastPlayer == null ? null : match.players[lastPlayer];
  match.goal(scoring, finisher?.team === scoring ? finisher.id : null, finisher?.team !== scoring);
  return true;
}

export function advanceFlight(match) {
  const { ball, dt } = match;
  const flight = ball.flight;
  const before = point(ball.x, ball.y);
  const progress = Math.min(1, flight.progress += dt / Math.max(0.1, flight.travelTime));
  const after = point(mix(flight.start.x, flight.end.x, progress), mix(flight.start.y, flight.end.y, progress));
  const edge = boundary(before, after);
  const stop = edge ?? after;
  const rawHeight = flight.type === 'header'
    ? 1.55 - progress * 0.72 + Math.sin(progress * Math.PI) * 0.35
    : Math.sin(progress * Math.PI) * flight.height;
  const height = edge ? mix(ball.height, rawHeight, edge.t) : rawHeight;
  if (flight.category === 'shot') {
    if (blockShot(match, flight, player => segmentContact(before, stop, player), height)) return;
  } else if (contacts(match, flight, before, stop, progress, height)) {
    return;
  }

  if (edge) {
    if (flight.category === 'shot') resolveShotExit(match, flight, edge, height);
    else if (!legalIncidentalGoal(match, edge, flight, height)) restartAfterExit(match, edge, flight.team);
    return;
  }
  Object.assign(ball, after, { height });
  if (progress >= 1) {
    if (flight.category === 'shot') match.record('offTarget', flight.team, flight.actor);
    const length = Math.max(0.1, distance(flight.start, flight.end));
    const speed = flight.height > 0 ? 4.6 : 7.5;
    match.setLoose(after, flight.team, point(
      (flight.end.x - flight.start.x) / length * speed,
      (flight.end.y - flight.start.y) / length * speed,
    ), { lastPlayer: flight.actor, offside: flight.offside, origin: flight.start, restart: flight.restart });
  }
}

export function advanceLoose(match) {
  const { ball, dt } = match;
  const { core, pass } = match.settings;
  const before = point(ball.x, ball.y);
  const after = point(ball.x + ball.vx * dt, ball.y + ball.vy * dt);
  const edge = boundary(before, after);
  const stop = edge ?? after;
  if ((match.tick - ball.since) * dt >= pass.loosePickupDelay || edge) {
    let closest = null;
    for (const player of match.players) {
      if (match.gameplayRevision >= 6 && match.tick < match.possessionProtectedUntil && player.team !== match.possession) continue;
      const gap = segmentContact(before, stop, player).distance;
      if (gap <= collectRadius(match, player, stop) && (!closest || gap < closest.gap)) closest = { player, gap };
    }
    if (closest) {
      if (core.offside && ball.offside?.has(closest.player.id)) callOffside(match, closest.player, closest.player);
      else match.gain(closest.player);
      return;
    }
  }
  if (edge) {
    if (!legalIncidentalGoal(match, edge, ball.restart ? { restart: ball.restart, team: ball.lastTouch } : null, 0)) {
      restartAfterExit(match, edge, ball.lastTouch);
    }
    return;
  }
  const speed = Math.hypot(ball.vx, ball.vy);
  const decay = Math.max(0, 1 - pass.groundFriction * dt / Math.max(0.01, speed));
  Object.assign(ball, after, { vx: ball.vx * decay, vy: ball.vy * decay });

  if (speed < 0.3 && (match.tick - ball.since) * dt >= pass.looseTimeout) {
    if (match.teams.some(team => looseBallPursuit(match, team))) return;
    let rescue = null;
    for (const player of match.players) {
      const reachable = allowedTarget(match, player, ball);
      const miss = distance(ball, reachable);
      const travel = distance(player, reachable);
      const cost = miss * 4 + travel;
      if (!rescue || cost < rescue.cost) rescue = { player, reachable, cost, miss };
    }
    const target = clipPitch(rescue.miss > pass.collectRadius ? rescue.reachable : rescue.player);
    const gap = distance(target, ball);
    if (gap < 0.001) return;
    const rollSpeed = Math.sqrt(2 * pass.groundFriction * Math.min(pass.rescueDistance, gap));
    ball.vx = (target.x - ball.x) / gap * rollSpeed;
    ball.vy = (target.y - ball.y) / gap * rollSpeed;
  }
}
