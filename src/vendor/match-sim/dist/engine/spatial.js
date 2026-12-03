import { OUTFIELD_LINES, PITCH, TUNE } from './config.js';
import { clamp, distance, keeper, segmentContact, teamPoint } from './geometry.js';

// Lightweight inertial arrival estimate. It intentionally estimates one player's
// ability to reach one point, rather than building a costly full-pitch surface.
export function timeToReach(match, player, target, controlRadius = 0, reactionSeconds = 0.12) {
  const movement = match.settings.movement;
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const rawDistance = Math.hypot(dx, dy);
  const distanceToControl = Math.max(0, rawDistance - Math.max(0, controlRadius));
  if (distanceToControl <= 0.08) return 0;

  const legalSpeed = keeper(player) ? TUNE.limits.keeperSpeed : TUNE.limits.runSpeed;
  const topSpeed = Math.min(legalSpeed, keeper(player) ? movement.keeperSpeed :
    (movement.minimumSpeed + movement.speedRange * (player.ability.speed - 1) / 99) *
    Math.max(movement.lineSpeed[OUTFIELDER_LINE(player)], player.speedFloor ?? 0));
  const acceleration = Math.max(0.1, movement.acceleration);
  const ux = dx / rawDistance;
  const uy = dy / rawDistance;
  const velocityToward = clamp(player.vx * ux + player.vy * uy, -topSpeed * 0.6, topSpeed * 0.8);
  const facing = Math.hypot(player.vx, player.vy) > 0.3
    ? clamp((player.vx * ux + player.vy * uy) / Math.hypot(player.vx, player.vy), -1, 1)
    : 1;
  const turnDelay = (1 - facing) * 0.13;
  const reaction = reactionSeconds + turnDelay;
  const duringReaction = Math.max(0, velocityToward) * reaction;
  const remaining = Math.max(0, distanceToControl - duringReaction);
  const initial = Math.max(0, velocityToward);
  const timeToTop = Math.max(0, (topSpeed - initial) / acceleration);
  const acceleratedDistance = initial * timeToTop + 0.5 * acceleration * timeToTop ** 2;
  const travel = remaining <= acceleratedDistance
    ? (-initial + Math.sqrt(initial ** 2 + 2 * acceleration * remaining)) / acceleration
    : timeToTop + (remaining - acceleratedDistance) / Math.max(0.1, topSpeed);
  return reaction + travel;
}

function OUTFIELDER_LINE(player) {
  return OUTFIELD_LINES[player.role] ?? 'midfield';
}

export function canReachDuring(match, player, target, availableSeconds, controlRadius = 0, reactionSeconds = 0.12) {
  return timeToReach(match, player, target, controlRadius, reactionSeconds) <= availableSeconds + 1e-6;
}

// A compact xT-style possession value. It rewards useful forward territory,
// proximity to goal and central access while keeping the output on a 0–0.5 scale.
export function possessionValue(match, teamId, spot) {
  const local = teamPoint(spot, match.teams[teamId].direction);
  const progress = clamp((local.x - 28) / 77, 0, 1);
  const centrality = 1 - clamp(Math.abs(local.y - 34) / 34, 0, 1);
  const centralAccess = 0.12 + 0.34 * centrality;
  return 0.015 + progress ** 2 * centralAccess;
}

export function crossingPosition(localBall, pass) {
  return localBall.x >= pass.crossStart && Math.abs(localBall.y - PITCH.width / 2) >= pass.crossWidth;
}

// Fast, two-team target control estimate adapted from the time-to-intercept and
// logistic arrival probability used in Laurie Shaw's Metrica pitch-control model.
// This is a decision feature, not a full pitch-control surface integration.
export function targetControlProbability(match, receiver, target, ballArrivalSeconds) {
  const attackTeam = receiver.team;
  const keeperSigma = 0.45;
  const slope = Math.PI / Math.sqrt(3) / keeperSigma;
  const arrivalChance = player => {
    const reach = timeToReach(match, player, target, player.id === receiver.id ? 1.1 : 0.5, 0.12);
    const z = clamp((ballArrivalSeconds + 0.25 - reach) * slope, -16, 16);
    return 1 / (1 + Math.exp(-z));
  };
  const own = arrivalChance(receiver);
  const defender = match.teams[1 - attackTeam].players
    .filter(player => !keeper(player))
    .reduce((best, player) => {
      const chance = arrivalChance(player);
      return chance > best ? chance : best;
    }, 0);
  // Share-of-control estimate avoids spending integration time on a full grid.
  return clamp(0.5 + (own - defender) * 0.44, 0.22, 0.94);
}

// Samples a pass corridor against opponent arrival times. This is a compact
// interception-risk estimate inspired by Soccer-JS pass-safety checks; unlike
// a static line-distance test it accounts for the ball's time to each point.
export function passLaneSafetyProbability(match, passer, target, ballArrivalSeconds, peakHeight = 0) {
  const origin = match.ball;
  const opponents = match.teams[1 - passer.team].players.filter(player => !keeper(player))
    .map(player => ({ player, corridor: segmentContact(origin, target, player) }))
    .filter(({ corridor }) => corridor.t > 0.08 && corridor.t < 0.92 && corridor.distance < 13)
    .sort((a, b) => a.corridor.distance - b.corridor.distance)
    .slice(0, 4).map(entry => entry.player);
  if (!opponents.length) return 1;
  const slope = Math.PI / Math.sqrt(3) / 0.55;
  let survival = 1;
  for (const fraction of [0.25, 0.5, 0.75]) {
    // A defender on the ground can cut out a pass only while it is low enough.
    // The receiver and defenders still contest the landing point separately.
    if (Math.sin(fraction * Math.PI) * peakHeight > match.settings.pass.interceptionHeight) continue;
    const sample = {
      x: match.ball.x + (target.x - match.ball.x) * fraction,
      y: match.ball.y + (target.y - match.ball.y) * fraction,
    };
    const arrival = ballArrivalSeconds * fraction;
    let greatestChance = 0;
    for (const opponent of opponents) {
      const reach = timeToReach(match, opponent, sample, 0.95, 0.16);
      const z = clamp((arrival + 0.12 - reach) * slope, -16, 16);
      greatestChance = Math.max(greatestChance, 1 / (1 + Math.exp(-z)));
    }
    // Adjacent samples describe one continuous interception opportunity, so
    // each contributes a bounded hazard rather than an independent full roll.
    survival *= 1 - greatestChance * 0.22;
  }
  return clamp(survival, 0.42, 0.99);
}
