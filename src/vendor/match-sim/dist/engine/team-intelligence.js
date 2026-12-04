import { OUTFIELD_LINES, PITCH } from './config.js';
import { CENTRE, clamp, distance, keeper, point, teamPoint } from './geometry.js';
import { possessionValue, timeToReach } from './spatial.js';

const ROLE_PROFILE = {
  CB: { forward: 0.35, lateral: 0.65, anchor: 0.20, run: 0.15 },
  LB: { forward: 0.78, lateral: 1.0, anchor: 0.08, run: 0.58 },
  RB: { forward: 0.78, lateral: 1.0, anchor: 0.08, run: 0.58 },
  CDM: { forward: 0.44, lateral: 0.65, anchor: 0.17, run: 0.28 },
  CM: { forward: 0.82, lateral: 0.85, anchor: 0.06, run: 0.72 },
  CAM: { forward: 0.96, lateral: 0.82, anchor: 0.02, run: 0.86 },
  LM: { forward: 0.78, lateral: 1.0, anchor: 0.06, run: 0.70 },
  RM: { forward: 0.78, lateral: 1.0, anchor: 0.06, run: 0.70 },
  LW: { forward: 0.92, lateral: 1.0, anchor: 0.02, run: 0.90 },
  RW: { forward: 0.92, lateral: 1.0, anchor: 0.02, run: 0.90 },
  ST: { forward: 1.0, lateral: 0.58, anchor: 0.03, run: 1.0 },
};

function candidateOffsets(role, direction) {
  const profile = ROLE_PROFILE[role] ?? ROLE_PROFILE.CM;
  const pairs = [[0, 0], [-4, 0], [4, 0], [0, -5], [0, 5], [-4, -5], [4, 5]]
    .map(([dx, dy]) => [dx * profile.forward * direction, dy * profile.lateral]);
  if (['ST', 'LW', 'RW', 'LM', 'RM', 'CAM'].includes(role)) {
    pairs.push([7 * profile.forward * direction, 0], [7 * profile.forward * direction, -5 * profile.lateral],
      [7 * profile.forward * direction, 5 * profile.lateral]);
  }
  return pairs;
}

function candidatesFor(match, player, base, direction, onsideLimit, legalise) {
  const local = teamPoint(base, direction);
  const profile = ROLE_PROFILE[player.role] ?? ROLE_PROFILE.CM;
  const result = [];
  const seen = new Set();
  for (const [dx, dy] of candidateOffsets(player.role, direction)) {
    const x = clamp(local.x + dx, 0.5, PITCH.length - 0.5);
    const y = clamp(local.y + dy, 0.5, PITCH.width - 0.5);
    let spot = teamPoint(point(x, y), direction);
    spot = legalise(player, spot, onsideLimit);
    const key = `${spot.x.toFixed(1)}:${spot.y.toFixed(1)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ spot, profile });
  }
  return result;
}

function roleLaneValue(player, spot, direction, possession) {
  const profile = ROLE_PROFILE[player.role] ?? ROLE_PROFILE.CM;
  const pos = teamPoint(spot, direction);
  const anchor = teamPoint(player.anchor, direction);
  const width = Math.abs(pos.y - CENTRE.y);
  let lane = 0;
  if (player.role === 'CB') lane = -Math.abs(pos.y - anchor.y) * 0.09 - Math.abs(pos.x - anchor.x) * 0.04;
  else if (player.role === 'CDM') {
    lane = -Math.abs(pos.y - CENTRE.y) * 0.018 - Math.max(0, pos.x - anchor.x - 12) * 0.08;
    if (!possession) lane -= Math.max(0, anchor.x - pos.x - 18) * 0.05;
  }
  else if (['LB', 'RB', 'LM', 'RM', 'LW', 'RW'].includes(player.role)) {
    const side = Math.sign(anchor.y - CENTRE.y) || 1;
    lane = (pos.y - CENTRE.y) * side * 0.055 - Math.max(0, 20 - width) * 0.045;
  } else if (player.role === 'ST') lane = -Math.abs(pos.y - CENTRE.y) * 0.035;
  return lane + profile.anchor * -distance(spot, player.anchor) * 0.20 + (possession ? profile.run * (pos.x - anchor.x) * 0.025 : 0);
}

function baseCandidateScore(match, player, spot, base, opponents, direction, owns) {
  const profile = ROLE_PROFILE[player.role] ?? ROLE_PROFILE.CM;
  const movement = match.settings.movement;
  const baseDistance = distance(spot, base);
  let score = -baseDistance * (0.105 + profile.anchor * 0.27);
  score += roleLaneValue(player, spot, direction, owns);

  let nearestArrival = 8;
  for (const opponent of opponents) {
    const arrival = timeToReach(match, opponent, spot, 1.0, 0.18);
    nearestArrival = Math.min(nearestArrival, arrival);
  }
  // Attackers favour reachable pockets. Defenders value staying within recovery distance of danger.
  score += owns ? clamp(nearestArrival, 0, 4) * 0.48 : -Math.max(0, nearestArrival - 5) * 0.08;

  if (owns) {
    const carrier = match.players[match.ball.owner];
    if (carrier && carrier.team === player.team && carrier.id !== player.id) {
      const carrierGap = distance(spot, carrier);
      score += clamp(1 - Math.abs(carrierGap - movement.supportRadius * 0.72) / 18, -0.7, 0.8) * 0.9;
      const here = possessionValue(match, player.team, spot);
      const origin = possessionValue(match, player.team, base);
      score += clamp((here - origin) * 18, -0.55, 0.75);
    }
  } else {
    const threat = match.teams[1 - player.team].players
      .filter(attacker => !keeper(attacker))
      .reduce((best, attacker) => Math.max(best, (PITCH.length - teamPoint(attacker, direction).x) / PITCH.length /
        (1 + distance(spot, attacker) * 0.025)), 0);
    score += threat * 0.04;
  }

  if (player.intendedTarget && player.intentPossession === match.possession && distance(player.intendedTarget, spot) < 5.5) {
    score += (1 - distance(player.intendedTarget, spot) / 5.5) * 0.8;
  }
  return score;
}

function spacingScore(player, spot, assigned, clearance) {
  let minimum = 18;
  let crowding = 0;
  for (const teammate of assigned) {
    if (teammate.id === player.id || keeper(teammate)) continue;
    const gap = distance(spot, teammate.target);
    minimum = Math.min(minimum, gap);
    if (gap < clearance) crowding += (clearance - gap) ** 2;
  }
  return Math.min(minimum, 11) * 0.22 - crowding * 0.62;
}

function passingAngleScore(player, spot, assigned, carrier, ball) {
  if (!carrier || player.id === carrier.id || player.team !== carrier.team) return 0;
  const dx = spot.x - ball.x;
  const dy = spot.y - ball.y;
  const candidateLength = Math.hypot(dx, dy);
  if (candidateLength < 5 || candidateLength > 42) return 0;
  let mostSimilar = -1;
  for (const teammate of assigned) {
    if (teammate.id === player.id || keeper(teammate) || teammate.id === ball.owner) continue;
    const tx = teammate.target.x - ball.x;
    const ty = teammate.target.y - ball.y;
    const teammateLength = Math.hypot(tx, ty);
    if (teammateLength < 5 || teammateLength > 42) continue;
    mostSimilar = Math.max(mostSimilar, (dx * tx + dy * ty) / (candidateLength * teammateLength));
  }
  // Keep nearby outlets at distinct angles so the holder has a forward, lateral
  // and reset option instead of several teammates forming one passing queue.
  return mostSimilar < 0.42 ? 0.24 : -Math.max(0, mostSimilar - 0.64) * 0.82;
}

/**
 * Assign complementary, legal movement destinations to the team's shape players.
 * Fixed jobs (carrier, receiver, presser, goalkeeper, loose-ball chaser) are passed
 * in `fixedPlayers` and reserve their destinations before flexible players are scored.
 */
export function assignTeamDestinations(match, team, flexiblePlayers, fixedPlayers, onsideLimit, legalise) {
  if (!flexiblePlayers.length) return;
  const owns = match.possession === team.id;
  const direction = team.direction;
  const opponents = match.teams[1 - team.id].players.filter(player => !keeper(player));
  const assigned = [...fixedPlayers];
  const clearance = clamp(match.settings.movement.spacingRadius * 0.55, 2.6, 6.25);
  const entries = flexiblePlayers.map(player => {
    const base = point(player.target.x, player.target.y);
    const localOpponents = [...opponents].sort((a, b) => distance(a, base) - distance(b, base)).slice(0, 5);
    const options = candidatesFor(match, player, base, direction, onsideLimit, legalise).map(option => ({
      ...option,
      value: baseCandidateScore(match, player, option.spot, base, localOpponents, direction, owns),
    }));
    const rank = { CB: 9, CDM: 8, ST: 7, LW: 6, RW: 6, LM: 6, RM: 6, LB: 5, RB: 5, CM: 4, CAM: 4 }[player.role] ?? 3;
    return { player, options, rank };
  }).sort((a, b) => b.rank - a.rank || a.player.id - b.player.id);

  // One greedy pass is bounded to a small candidate set. It preserves shape and
  // job priority while giving each selected location to only one teammate.
  for (const { player, options } of entries) {
    let chosen = null;
    for (const option of options) {
      const value = option.value + spacingScore(player, option.spot, assigned, clearance) +
        (owns ? passingAngleScore(player, option.spot, assigned, match.players[match.ball.owner], match.ball) : 0);
      if (!chosen || value > chosen.value) chosen = { ...option, value };
    }
    if (!chosen) continue;
    player.target = chosen.spot;
    player.intendedTarget = point(player.target.x, player.target.y);
    player.intentPossession = match.possession;
    assigned.push(player);
  }
}
