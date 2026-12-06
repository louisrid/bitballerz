import { OUTFIELD_LINES, PITCH, TUNE } from './config.js';
import { CENTRE, clamp, distance, inBox, keeper, mix, point, segmentContact, teamPoint } from './geometry.js';
import { nearestPressure } from './movement.js';
import { restartAfterExit, scheduleRestart, snapshotOffside } from './rules.js';
import { effectiveRating } from './tuning.js';

function context(match, player) {
  const dir = match.teams[player.team].direction;
  const location = teamPoint(match.ball, dir);
  const depth = Math.max(0.1, PITCH.length - location.x);
  const lateral = location.y - CENTRE.y;
  const range = Math.hypot(depth, lateral);
  const angle = Math.atan2(PITCH.goal * depth, depth * depth + lateral * lateral - (PITCH.goal / 2) ** 2);
  const pressure = 1 - clamp(nearestPressure(match, player) / 5.2, 0, 1);
  return { dir, range, angle, pressure };
}

export function shotOption(match, player) {
  if (keeper(player) || match.settings.core.shotRate === 0) return null;
  const settings = match.settings.shot;
  const { range, angle, pressure } = context(match, player);
  const attribute = player.ability.longShots / 100;
  const limit = settings.baseRange + attribute * settings.extraRange;
  if (range > limit || angle < 0.07) return null;
  const distanceFactor = 1 - range / limit;
  const directness = clamp(angle / 0.48, 0.18, 1);
  const close = Math.max(0, 1 - range / settings.closeRange);
  const inReach = clamp((24 - range) / 13, 0, 1);
  const urgency = OUTFIELD_LINES[player.role] === 'attack' ? 1.35 + 2.3 * inReach : 1;
  const longFrequency = mix(1, settings.longFrequency, longShotBlend(range));
  const closeBlend = clamp((26 - range) / 16, 0, 1);
  const finishing = mix(player.ability.longShots, player.ability.finishing, closeBlend) / 100;
  const estimatedQuality = clamp(finishing * settings.skillQuality + settings.distanceQuality * (1 - range / 37) +
    clamp(angle / 0.55, 0.08, 1) * settings.angleQuality - pressure * settings.pressureQuality, 0.035, 0.96);
  const longAccuracy = mix(1, settings.longAccuracy, longShotBlend(range));
  const estimatedAccuracy = clamp((settings.accuracyBase + estimatedQuality * settings.accuracySkill) * longAccuracy, 0, 1);
  const typicalSaving = effectiveRating(match.settings, 'saving', settings.typicalKeeper.saving);
  // Finishing calibration affects whether the ball goes in, not the perceived quality
  // of the chance or the player's selection between the same available actions.
  const estimatedXg = estimatedAccuracy * goalChance(match, estimatedQuality, typicalSaving,
    settings.typicalKeeper.confidence, false, false);
  const weight = (settings.baseWeight + attribute * settings.distanceWeight * distanceFactor +
    inReach * settings.boxWeight + close * settings.closeWeight) * directness *
    match.settings.mentalities[match.teams[player.team].mentality].attack * match.settings.actionWeights.shot * urgency * longFrequency;
  return weight > 0 ? {
    type: 'shoot',
    weight,
    estimatedXg,
  } : null;
}

function longShotBlend(range) {
  return clamp((range - PITCH.boxDepth) / 6, 0, 1);
}

export function breakawayFinish(match, player) {
  if (player.role !== 'ST') return null;
  const { dir, range, angle } = context(match, player);
  const tuning = TUNE.breakawayFinish;
  if (range > tuning.approachRange || angle < tuning.minAngle) return null;

  const { ball } = match;
  const goal = point(dir === 1 ? PITCH.length : 0, CENTRE.y);
  const blocked = match.teams[1 - player.team].players.some(defender => !keeper(defender) &&
    (distance(ball, defender) < tuning.immediatePressure ||
      ((defender.x - ball.x) * dir > 0 && segmentContact(ball, goal, defender).distance < tuning.defenderLane)));
  if (blocked) return null;
  return range <= tuning.shotRange ? 'shoot' : 'carry';
}

export function clearChance(match, player) {
  const { shot, core } = match.settings;
  if (keeper(player) || core.clearChanceShots === 0 || core.shotRate === 0) return null;
  const dir = match.teams[player.team].direction;
  const goal = point(dir === 1 ? PITCH.length : 0, CENTRE.y);
  const range = distance(match.ball, goal);
  const forward = OUTFIELD_LINES[player.role] === 'attack';
  const earlyRange = Math.min(TUNE.boxFinish.range, shot.clearRange + 10);
  const quickFinish = forward && inBox(match.ball, dir) && range <= earlyRange;
  if (!quickFinish && range > shot.clearRange + (forward ? 4.5 : 0)) return null;

  const { angle } = context(match, player);
  if (angle < (quickFinish ? TUNE.boxFinish.angle : shot.clearAngle * (forward ? 0.8 : 1))) return null;
  const defenders = match.teams[1 - player.team].players.filter(defender => !keeper(defender));
  const immediatePressure = quickFinish ? Math.min(shot.clearPressure, TUNE.boxFinish.immediatePressure) : shot.clearPressure;
  if (defenders.some(defender => distance(defender, match.ball) < immediatePressure)) return null;

  const aimOffset = PITCH.goal * 0.32;
  let opening = null;
  let widest = quickFinish ? Math.min(shot.clearLane, TUNE.boxFinish.clearLane) : shot.clearLane;
  for (const targetY of [goal.y, goal.y - aimOffset, goal.y + aimOffset]) {
    const target = point(goal.x, targetY);
    const lane = defenders.reduce((clearance, defender) =>
      Math.min(clearance, segmentContact(match.ball, target, defender).distance), Infinity);
    if (lane >= widest) {
      widest = lane;
      opening = targetY;
    }
  }
  return opening == null ? null : { aimY: opening };
}

export function headerEligible(match, player) {
  const { range, angle } = context(match, player);
  return range <= match.settings.shot.headerRange && angle > 0.17;
}

export function goalChance(match, quality, savingRating, confidence, penalty = false, applyConversion = true) {
  const settings = match.settings.shot;
  const saving = (savingRating / 100) * settings.keeperStrength;
  const effectiveConfidence = effectiveRating(match.settings, 'baseConfidence', confidence);
  const keeperLift = (effectiveConfidence - 50) / 50 * settings.confidenceEffect;
  if (penalty) {
    const baseChance = clamp(0.31 + quality * 0.70 - saving * 0.20 - keeperLift, 0.30, 0.90);
    return applyConversion ? clamp(baseChance * match.settings.actionWeights.conversion, 0, 0.98) : baseChance;
  }
  const chance = 0.04 + quality ** settings.qualityExponent * settings.goalSkill - saving * settings.savingEffect - keeperLift;
  if (settings.conversionScale === 0) return 0;
  const raw = chance * settings.conversionScale;
  // A soft floor and smooth saturation preserve keeper/finisher differences
  // on poor and excellent chances. Old fixtures retain their original math.
  const rawChance = match.gameplayRevision>=5 ? clamp(.01+.5*(raw+Math.sqrt(raw*raw+.0004)),.01,.78) : clamp(raw,0.025,0.78);
  if (!applyConversion) return rawChance;
  const control = match.settings.actionWeights.conversion;
  const goal = match.gameplayRevision>=5 ? settings.conversionCap * -Math.expm1(-rawChance*control*1.5/settings.conversionCap) : Math.min(settings.conversionCap,rawChance*control);
  const stopping = settings.stoppingAdjustment;
  if (stopping === 0 || goal === 0 || goal === 1) return goal;
  return stopping < 0 ? mix(goal, settings.conversionCap, -stopping) : goal * (1 - stopping);
}

export function launchShot(match, player, kind = 'foot', chance = null) {
  const settings = match.settings.shot;
  const { dir, range, angle, pressure } = context(match, player);
  const start = point(match.ball.x, match.ball.y);
  const penalty = kind === 'penalty';
  const header = kind === 'header';
  const closeBlend = clamp((26 - range) / 16, 0, 1);
  const ability = header ? player.ability.headers / 100
    : mix(player.ability.longShots, player.ability.finishing, closeBlend) / 100;
  const angleFactor = clamp(angle / 0.55, 0.08, 1);
  const quality = penalty ? clamp(settings.penaltyQuality + (ability - 0.75) * 0.52, 0.4, 0.94)
    : clamp(ability * settings.skillQuality + settings.distanceQuality * (1 - range / 37) +
      angleFactor * settings.angleQuality - pressure * settings.pressureQuality - (header ? settings.headerQualityPenalty : 0), 0.035, 0.96);
  const longAccuracy = mix(1, settings.longAccuracy, longShotBlend(range));
  // Reward open close-range chances, not speculative shots.
  const cleanFinish = match.gameplayRevision >= 2 && !penalty && !header && (chance !== null || (range <= 13 && angle >= 0.40 && pressure < 0.35));
  const accuracy = penalty ? clamp(0.66 + ability * 0.32, 0.65, 0.985)
    : clamp((settings.accuracyBase + quality * settings.accuracySkill) * longAccuracy + (cleanFinish ? 0.12 + ability * 0.08 : 0), 0, cleanFinish ? 0.97 : 1);
  const onFrame = match.random() < accuracy;
  const spread = match.random() - 0.5;
  const centre = chance ? chance.aimY + spread * 0.85 : CENTRE.y + spread * (PITCH.goal - 0.35);
  const side = match.random() < 0.5 ? -1 : 1;
  const goalY = onFrame ? centre : CENTRE.y + side * (PITCH.goal / 2 + 0.45 + match.random() * 9);
  const goalX = dir === 1 ? PITCH.length : 0;
  const end = point(goalX + dir * 0.25, goalY);
  // xG uses the estimated unblocked path and an average keeper, independently of the actual outcome.
  const typicalSaving = effectiveRating(match.settings, 'saving', settings.typicalKeeper.saving);
  const xg = accuracy * goalChance(match, quality, typicalSaving, settings.typicalKeeper.confidence, penalty, false) *
    (penalty ? 1 : 0.96 - pressure * 0.16);
  match.record('shot', player.team, player.id, { action: kind, xg, x: start.x, y: start.y, clearChance: chance !== null });
  const speed = Math.max(0.25, settings.speed + ability * 3 - (header ? 8 : 0)) * settings.delivery;
  match.launch({
    speed, category: 'shot', type: kind, start, end, height: header ? 1.55 : 1.1 + range * 0.013,
    travelTime: distance(start, end) / Math.min(TUNE.limits.ballSpeed, speed),
    actor: player.id, team: player.team, quality, checked: new Set(),
    offside: penalty ? new Set() : snapshotOffside(match, player),
  });
}

export function blockShot(match, flight, contact, height) {
  const settings = match.settings.shot;
  if (flight.type === 'penalty' || height > 1.75 || settings.blockFrequency === 0) return false;
  const candidates = match.teams[1 - flight.team].players;
  for (const defender of candidates) {
    if (keeper(defender) || flight.checked.has(defender.id) ||
      distance(flight.start, defender) > settings.blockDistance || contact(defender).distance > settings.blockRadius) continue;
    flight.checked.add(defender.id);
    const chance = (settings.blockBase + defender.ability.defensive / 100 * settings.blockSkill) * settings.blockFrequency;
    if (match.random() >= chance) continue;
    match.record('blocked', flight.team, flight.actor, { defender: defender.id });
    match.setLoose(point(defender.x, defender.y), defender.team,
      point((match.random() - 0.5) * 12, (match.random() - 0.5) * 14), { lastPlayer: defender.id, offside: flight.offside });
    return true;
  }
  return false;
}

export function resolveShotExit(match, flight, edge, height) {
  const settings = match.settings.shot;
  if (edge.edge !== 'goal' || Math.abs(edge.y - CENTRE.y) >= PITCH.goal / 2 || height >= PITCH.goalHeight) {
    match.record('offTarget', flight.team, flight.actor);
    restartAfterExit(match, edge, flight.team);
    return;
  }
  const defending = match.teams[1 - flight.team];
  const player = defending.players[0];
  const goalPoint = point(edge.x, edge.y);
  const keeperGap = distance(player, goalPoint);
  const diveReach = 1.4 + player.ability.saving / 100 * 1.4;
  const keeperCoverage = clamp(1 - Math.max(0, keeperGap - diveReach) / 5.5, 0.08, 1);
  match.record('onTarget', flight.team, flight.actor, {
    keeperGap: Number(keeperGap.toFixed(2)), keeperCoverage: Number(keeperCoverage.toFixed(2)),
  });
  const baseChance = goalChance(match, flight.quality, player.ability.saving, player.currentConfidence, flight.type === 'penalty');
  // Badly placed keepers cannot use their nominal save rating to cover the whole goal.
  const positionPenalty = flight.type === 'penalty' ? 0.02 : 0.03;
  const attack = flight.type === 'penalty' ? 1 : (match.tacticalBoost?.(flight.team, 'Attacking') ?? 1);
  const defence = flight.type === 'penalty' ? 1 : (match.tacticalBoost?.(defending.id, 'Defensive') ?? 1);
  const positionedChance = clamp((baseChance + (1 - keeperCoverage) * positionPenalty) * attack * (2 - defence), 0.025, 0.98);
  if (match.random() < positionedChance) {
    match.goal(flight.team, flight.actor);
    return;
  }

  const catchChance = clamp(settings.catchBase + player.ability.saving / 100 * settings.catchSkill + settings.catchAdjustment, 0, 1);
  const roll = match.random();
  const outcome = roll < catchChance ? 'catch' : roll < catchChance + (1 - catchChance) * settings.cornerShare ? 'corner' : 'parry';
  match.record('save', defending.id, player.id, { outcome, shooter: flight.actor });
  if (outcome === 'catch') {
    match.gain(player);
  } else if (outcome === 'corner') {
    scheduleRestart(match, 'corner', flight.team, point(edge.x === 0 ? 0.35 : PITCH.length - 0.35, edge.y < CENTRE.y ? 0.35 : PITCH.width - 0.35));
  } else {
    const rebound = point(edge.x === 0 ? 2.2 : PITCH.length - 2.2, edge.y);
    match.setLoose(rebound, defending.id, point(defending.direction * (6 + match.random() * 9), (match.random() - 0.5) * 13),
      { lastPlayer: player.id, offside: flight.offside });
  }
}
