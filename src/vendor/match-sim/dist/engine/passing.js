import { PITCH, TUNE } from './config.js';
import { CENTRE, clamp, distance, inBox, keeper, mix, point, segmentContact, teamPoint, weighted } from './geometry.js';
import { allowedTarget, nearestPressure } from './movement.js';
import { crossingPosition, timeToReach } from './spatial.js';
import { snapshotOffside } from './rules.js';

const FORWARD_PASS_METRES = 3;
const CROSS_FIELD_METRES = 25;

function varySpeed(settings, speed) {
  if (settings.speedSpread === 1) return speed;
  const reference = settings.speedReference;
  return Math.max(reference * 0.12, reference + (speed - reference) * settings.speedSpread);
}

function returnPassCount(match, passer, teammate) {
  const pair = match.passPair;
  return pair?.from === teammate.id && pair.to === passer.id ? pair.returns : null;
}

export function passOptions(match, passer, forcedType = null, restart = null) {
  const settings = match.settings.pass;
  const team = match.teams[passer.team];
  const opponents = match.teams[1 - passer.team].players;
  const tactic = match.settings.mentalities[team.mentality];
  const origin = match.ball;
  const local = teamPoint(origin, team.direction);
  const crossable = crossingPosition(local, settings);
  const offside = snapshotOffside(match, passer, restart);
  const options = [];
  for (const teammate of team.players) {
    if (teammate === passer || offside.has(teammate.id)) continue;
    const returns = returnPassCount(match, passer, teammate);
    if (returns !== null && returns >= (match.gameplayRevision >= 4 && !restart ? Math.min(1, settings.returnLimit) : settings.returnLimit)) continue;
    const gap = distance(origin, teammate);
    if (gap < settings.minDistance || gap > settings.longDistance) continue;
    const receiver = teamPoint(teammate, team.direction);
    const advance = receiver.x - local.x;
    const receiverSkill = keeper(teammate) ? teammate.ability.passing : teammate.ability.dribbling;
    const space = opponents.reduce((nearest, player) => Math.min(nearest, distance(teammate, player)), 13);
    const obstruction = opponents.reduce((nearest, player) => {
      const contact = segmentContact(origin, teammate, player);
      return contact.t > 0.12 && contact.t < 0.94 ? Math.min(nearest, contact.distance) : nearest;
    }, 7);
    let appeal = 0.60 + space * settings.spaceWeight + receiverSkill * 0.005;
    if (advance > 0) appeal += Math.min(advance, 30) * settings.forwardWeight * tactic.attack;
    if (advance < 0) appeal *= local.x > 58 ? 0.36 : 0.61;
    if (keeper(teammate)) appeal *= local.x > 40 ? 0.06 : 0.22;
    if (returns !== null) appeal *= returns === 0 ? (match.gameplayRevision >= 6 && gap <= 19 && obstruction >= 1.5 ? 1.25 : 0.48) : 0.2;
    if (gap <= settings.shortDistance && (forcedType === null || forcedType === 'short')) {
      const lane = 0.38 + 0.62 * clamp(obstruction / 4, 0, 1);
      const vision = 0.74 + passer.ability.passing / 300;
      // Give a moving receiver a ball they can meet in stride, including when
      // their current run is across or back toward the passer.
      let destination = point(teammate.x, teammate.y);
      if (match.gameplayRevision >= 7 && !restart && !keeper(teammate)) {
        const speed = varySpeed(settings, settings.shortSpeed + passer.ability.passing / 100 * settings.technicalSpeed);
        const lead = Math.min(0.75, gap / Math.max(1, speed) * 0.72);
        destination = allowedTarget(match, teammate, point(teammate.x + teammate.vx * lead, teammate.y + teammate.vy * lead));
      }
      options.push({ type: 'short', teammate, destination, weight: appeal * lane * vision * settings.shortPreference });
    }
    if (gap >= settings.minimumLong && (forcedType === null || forcedType === 'long')) {
      const switchBonus = Math.abs(receiver.y - local.y) > 25 ? 1.21 : 1;
      options.push({ type: 'long', teammate, destination: point(teammate.x, teammate.y), weight: appeal * (settings.longPreference + passer.ability.passing * settings.longSkillPreference) * tactic.risk * switchBonus });
    }
    const runSpeed = teammate.vx * team.direction;
    if (forcedType === null && !keeper(passer) && !keeper(teammate) && runSpeed > settings.runThreshold && advance > 3 && gap <= settings.throughDistance) {
      const lead = Math.min(settings.leadMax, gap / varySpeed(settings, settings.throughSpeed));
      const destination = allowedTarget(match, teammate, point(teammate.x + teammate.vx * lead, teammate.y + teammate.vy * lead));
      if (distance(destination, teammate) > 1.25) {
        options.push({ type: 'through', teammate, destination, weight: appeal * tactic.risk * match.settings.passBias.through * (obstruction > 1.5 ? settings.throughPreference : settings.obstructedThroughPreference) });
      }
    }
    if (!keeper(teammate) && (forcedType === 'cross' || (forcedType === null && crossable && !keeper(passer)))) {
      const destination = crossDestination(match, passer, teammate, team.direction, gap, forcedType === 'cross');
      if (destination) {
        const headers = teammate.ability.headers / 100;
        // A cross from the byline can be backwards and still create a good chance.
        const crossAppeal = 0.9 + space * settings.spaceWeight + headers * 0.7;
        options.push({ type: 'cross', teammate, destination,
          weight: crossAppeal * tactic.risk * (0.55 + headers * 0.84) * settings.crossPreference *
            (forcedType === 'cross' ? 1 : match.settings.passBias.cross) });
      }
    }
  }
  const { passStyle, passBias } = match.settings;
  const available = options.filter(option => {
    const dx = (option.destination.x - origin.x) * team.direction;
    const dy = Math.abs(option.destination.y - origin.y);
    const advance = clamp((dx - FORWARD_PASS_METRES) / 12, 0, 1);
    const lateral = clamp((dy - 7) / (CROSS_FIELD_METRES - 7), 0, 1);
    let length = passBias.short;
    if (option.type === 'long') length = passBias.long;
    else if (option.type !== 'short') {
      const long = clamp((distance(origin, option.destination) - 14) / 22, 0, 1);
      length = mix(passBias.short, passBias.long, long);
    }
    option.weight *= passStyle[option.type] * passBias.forward ** advance * passBias.crossField ** lateral * length;
    option.completionProbability = passCompletionProbability(match, passer, option, restart);
    if (match.gameplayRevision >= 6 && !restart && forcedType === null) {
      const metres = distance(origin, option.destination);
      if (option.type === 'short') option.weight *= metres <= 21 ? 1.65 : 1.18;
      else if (option.type === 'long') option.weight *= local.x < 76 ? .48 : .74;
      else if (option.type === 'through' && local.x < 58) option.weight *= .72;
      if (option.type === 'short' && dx < 0 && metres <= 17) option.weight *= 1.2;
    }
    return option.weight > 0;
  });
  // Prefer a third player over immediately recycling the ball to the passer.
  // Retain a genuine safety outlet when no reasonable alternative exists.
  if (match.gameplayRevision >= 4 && match.gameplayRevision < 6 && !restart && forcedType === null) {
    const previous = match.passPair?.to === passer.id ? match.passPair.from : null;
    if (previous !== null && available.some(option => option.teammate.id !== previous &&
        option.completionProbability >= 0.50 &&
        (option.destination.x - origin.x) * team.direction >= -12)) {
      return available.filter(option => option.teammate.id !== previous ||
        (option.destination.x - origin.x) * team.direction >= 12);
    }
  }
  return available;
}

function crossDestination(match, passer, receiver, direction, gap, setPiece) {
  const settings = match.settings.pass;
  const current = point(receiver.x, receiver.y);
  if (!setPiece && receiver.target && inBox(receiver.target, direction)) {
    const arrival = gap / varySpeed(settings, settings.crossSpeed + passer.ability.crossing / 100 * settings.technicalSpeed);
    const lead = Math.min(1, 7 / Math.max(1, distance(current, receiver.target)));
    const projected = point(mix(current.x, receiver.target.x, lead), mix(current.y, receiver.target.y, lead));
    if (inBox(projected, direction) && timeToReach(match, receiver, projected, 0.9) <= arrival + 0.25) {
      return projected;
    }
  }
  return inBox(current, direction) ? current : null;
}

export function passCompletionProbability(match, passer, option, restart = null) {
  const settings = match.settings.pass;
  const distanceMetres = distance(match.ball, option.destination);
  const execution = (option.type === 'cross' ? passer.ability.crossing : passer.ability.passing) / 100;
  const base = {
    short: settings.shortAccuracy, long: settings.longAccuracy,
    through: settings.throughAccuracy, cross: settings.crossAccuracy,
  }[option.type] ?? settings.shortAccuracy;
  const underPressure = 1 - clamp(nearestPressure(match, passer) / 5, 0, 1);
  const rangePenalty = option.type === 'short' ? distanceMetres * 0.0027 : distanceMetres * 0.0019;
  const forward = (option.destination.x - match.ball.x) * match.teams[passer.team].direction > 3;
  const boost = forward && !restart ? (match.tacticalBoost?.(passer.team, 'Attacking') ?? 1) : 1;
  return clamp((base + execution * settings.skillAccuracy - rangePenalty -
    underPressure * settings.pressureAccuracy + settings.accuracyAdjustment + (restart ? 0.1 : 0)) * boost, 0.12, 0.98);
}

export function restartPass(match, taker, type) {
  const settings = match.settings.pass;
  let options;
  if (type === 'corner') options = passOptions(match, taker, 'cross', type);
  if (type === 'kickoff' || type === 'throw') options = passOptions(match, taker, 'short', type);
  if (!options?.length) options = passOptions(match, taker, null, type).filter(option => ['short', 'long'].includes(option.type));
  if (type === 'throw') {
    options = options.filter(option => distance(match.ball, option.destination) < 34)
      .map(option => ({ ...option, type: 'short' }));
  }
  if (type === 'kickoff') {
    const dir = match.teams[taker.team].direction;
    options = options.filter(option => teamPoint(option.destination, dir).x < CENTRE.x + 1);
  }
  if (options.length) return weighted(options, match.random);
  const offside = snapshotOffside(match, taker, type);
  const teammates = match.teams[taker.team].players.filter(player => player !== taker);
  const eligible = teammates.filter(player => !offside.has(player.id));
  const teammate = (eligible.length ? eligible : teammates)
    .reduce((closest, p) => !closest || distance(p, match.ball) < distance(closest, match.ball) ? p : closest, null);
  const gap = distance(teammate, match.ball);
  const fraction = type === 'throw' ? Math.min(1, 23 / Math.max(1, gap)) : 1;
  return {
    type: gap > settings.shortDistance && type !== 'throw' ? 'long' : 'short',
    teammate,
    destination: point(match.ball.x + (teammate.x - match.ball.x) * fraction, match.ball.y + (teammate.y - match.ball.y) * fraction),
  };
}

export function launchPass(match, passer, option, restart = null) {
  const settings = match.settings.pass;
  const start = point(match.ball.x, match.ball.y);
  const { type, destination, teammate } = option;
  const returns = returnPassCount(match, passer, teammate);
  match.passPair = { from: passer.id, to: teammate.id, returns: returns === null ? 0 : returns + 1 };
  const distanceMetres = distance(start, destination);
  const execution = (type === 'cross' ? passer.ability.crossing : passer.ability.passing) / 100;
  const speeds = { short: settings.shortSpeed, long: settings.longSpeed, through: settings.throughSpeed, cross: settings.crossSpeed };
  const accuracy = passCompletionProbability(match, passer, option, restart);
  const accurate = match.random() < accuracy;
  const angle = match.random() * Math.PI * 2;
  let offset = accurate ? match.random() * 0.34
    : 1.6 + (1 - execution) * 3.3 + match.random() * (distanceMetres * 0.13 + 1.1);
  if (restart === 'kickoff') offset = Math.min(offset, 0.5);
  const end = point(destination.x + Math.cos(angle) * offset, destination.y + Math.sin(angle) * offset);
  const height = restart === 'throw' ? settings.throwHeight
    : type === 'long' ? settings.longHeight + distanceMetres * 0.021
    : type === 'cross' ? settings.crossHeight + distanceMetres * 0.012 : 0;
  const nominalSpeed = speeds[type] + execution * settings.technicalSpeed + Math.min(distanceMetres, 45) * 0.05 * settings.delivery;
  let speed = varySpeed(settings, nominalSpeed);
  if (settings.speedJitter > 0) speed *= 1 + (match.random() * 2 - 1) * settings.speedJitter;
  const flight = {
    category: 'pass', type, start, end, height, speed, travelTime: distance(start, end) / Math.min(TUNE.limits.ballSpeed, speed),
    actor: passer.id, team: passer.team, receiver: teammate.id, intended: destination,
    offside: snapshotOffside(match, passer, restart), checked: new Set(), restart,
  };
  match.record('pass', passer.team, passer.id, {
    action: type, target: teammate.id, restart,
    distanceMetres, advanceMetres: (destination.x - start.x) * match.teams[passer.team].direction,
    completionProbability: accuracy,
    forward: (destination.x - start.x) * match.teams[passer.team].direction > FORWARD_PASS_METRES,
    crossField: Math.abs(destination.y - start.y) >= CROSS_FIELD_METRES,
  });
  match.launch(flight);
  return flight;
}

export function collectRadius(match, player, p) {
  const settings = match.settings.pass;
  if (!keeper(player)) return settings.collectRadius;
  const dir = match.teams[player.team].direction;
  return inBox(p, -dir) ? settings.keeperCollectRadius : settings.collectRadius;
}

export function completePass(match, flight, player) {
  match.record('passComplete', flight.team, flight.actor, { receiver: player.id, action: flight.type });
  match.lastPass = { team: player.team, from: flight.actor, to: player.id, tick: match.tick };
}
