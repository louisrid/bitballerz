import { createHmac, randomBytes } from 'node:crypto';
import {effectiveOvr,roleAttributes} from '../src/squad-tools.mjs';

export const SEASON_MATCHES = 480;
export const FIRST_SEASON_DIVISION = 3;
export const PROMOTION_BANDS = Object.freeze({
  3: [70, 73, 75, 78],
  4: [76, 79, 81, 84],
  5: [83, 85, 87, 88]
});
const CHANCES = [25, 45, 70, 90];
const PACED_PROMOTION_RULES = 2;
const HARDER_PROMOTION_RULES=3;
const HARDER_START=Date.UTC(2026,11,4,20,15)/180000;
const PROMOTION_PACING = {
  4: { startSeason: 7, fullSeason: 17, startingFactor: .03, fullFactor: .36 },
  5: { startSeason: 29, fullSeason: 57, startingFactor: .015, fullFactor: .25 }
};
const KEY_ATTRIBUTES = {
  GK: ['saving', 'baseConfidence', 'passing'],
  DEF: ['defensive', 'positioning', 'tackling', 'interceptions', 'strength'],
  MID: ['passing', 'positioning', 'dribbling', 'attacking', 'interceptions'],
  FWD: ['finishing', 'attacking', 'speed', 'positioning', 'dribbling']
};

export function playingQuality(lineup, roles, roleGroup) {
  const total = lineup.reduce((sum, player, i) => {
    const keys = KEY_ATTRIBUTES[roleGroup(roles[i])];
    const attrs=roleAttributes(player,roles[i]);
    const skills = keys.reduce((value, key) => value + (attrs[key]??1), 0) / keys.length;
    return sum + .8 * effectiveOvr(player,roles[i]) + .2 * skills;
  }, 0);
  return Math.round(total / lineup.length * 100) / 100;
}

function beginSeason(state, startSlot, number) {
  state.season = {
    number, startSlot, endSlot: startSlot + SEASON_MATCHES - 1,
    promotionRules: startSlot>=HARDER_START?HARDER_PROMOTION_RULES:PACED_PROMOTION_RULES,
    played: 0, won: 0, drawn: 0, eloDelta: 0,
    openingQuality: null, closingQuality: [], lastDecision: state.season?.lastDecision ?? null
  };
}

export function ensureSeason(state, slot, divisionFromElo) {
  if (state.journey.stage < 3 || state.season) return;
  const tier = divisionFromElo(state.eloMilli);
  if (tier < FIRST_SEASON_DIVISION) return;
  state.divisionIndex = tier;
  state.seasonKey ??= randomBytes(32).toString('hex');
  beginSeason(state, slot, 1);
}

function assessment(tier, season, quality, eloMilli, divisions) {
  const thresholds = PROMOTION_BANDS[tier];
  const pointsRate = season.played ? (3 * season.won + season.drawn) / (3 * season.played) : 0;
  const band = thresholds?.findLastIndex(minimum => quality >= minimum) ?? -1;
  const harder=season.promotionRules===HARDER_PROMOTION_RULES;
  const minimumForm=harder?({3:.50,4:.54,5:.58}[tier]??.34):.34;
  if (band < 0 || pointsRate < minimumForm) return { chance: 0, pointsRate };

  const improvement = Math.max(0, quality - (season.openingQuality ?? quality));
  const form = Math.max(-12, Math.min(10, Math.round((pointsRate - .52) * 50)));
  const relativeElo = Math.max(-6, Math.min(5, Math.round((eloMilli - divisions[tier].min - 80000) / 22000)));
  const trend = Math.max(-3, Math.min(3, Math.round(season.eloDelta / 45000)));
  const merit = Math.min(95, Math.max(10, CHANCES[band] + form + relativeElo + trend + Math.min(5, Math.floor(improvement * 2))));
  // Existing in-flight seasons finish on their original rules. The season number
  // carries forward across divisions, so relegation preserves time already played.
  const pacing = season.promotionRules >= PACED_PROMOTION_RULES ? PROMOTION_PACING[tier] : null;
  if (!pacing) return { chance: harder&&tier===3?Math.min(35,merit*.55):merit, pointsRate };
  const {startSeason, fullSeason, startingFactor, fullFactor} = pacing;
  const progress = Math.min(1, Math.max(0, (season.number - startSeason) / (fullSeason - startSeason)));
  const factor = startingFactor + progress * (fullFactor - startingFactor);
  const chance = Math.round(merit * factor * 10) / 10;
  return { chance, pointsRate };
}

export function settleSeason(state, divisions, active, score, eloDelta) {
  const season = state.season;
  if (!season || active.slot < season.startSlot) return null;

  const quality = active.lineupStrength?.quality ?? active.lineupStrength?.ovr ?? 0;
  season.openingQuality ??= quality;
  season.closingQuality.push(quality);
  if (season.closingQuality.length > 40) season.closingQuality.shift();
  season.played++;
  season.won += Number(score[0] > score[1]);
  season.drawn += Number(score[0] === score[1]);
  season.eloDelta += eloDelta;
  if (active.slot < season.endSlot) return null;

  const tier = state.divisionIndex;
  const closingQuality = Math.round(season.closingQuality.reduce((a, b) => a + b, 0) / season.closingQuality.length * 100) / 100;
  const { chance, pointsRate } = assessment(tier, season, closingQuality, state.eloMilli, divisions);
  const roll = createHmac('sha256', state.seasonKey)
    .update(`${state.accountId}:${season.number}:${season.endSlot}:${tier}`)
    .digest().readUInt32BE() / 2 ** 32;
  const relegated = tier > FIRST_SEASON_DIVISION && pointsRate < .26 && state.eloMilli < divisions[tier].min - 30000;
  const to = roll < chance / 100 ? tier + 1 : relegated ? tier - 1 : tier;
  const decision = {
    number: season.number, slot: active.slot, from: tier, to, chance, roll,
    promotionRules: season.promotionRules ?? 1,
    played: season.played, won: season.won, drawn: season.drawn, pointsRate,
    openingQuality: season.openingQuality, closingQuality, eloMilli: state.eloMilli
  };
  season.lastDecision = decision;
  state.divisionIndex = to;
  beginSeason(state, active.slot + 1, season.number + 1);
  return decision;
}

export function seasonView(state, divisions, strength) {
  if (!state.season) return null;
  const season = state.season;
  const tier = state.divisionIndex;
  const { chance } = assessment(tier, season, strength.quality, state.eloMilli, divisions);
  const last = season.lastDecision;
  return {
    number: season.number, played: season.played, total: SEASON_MATCHES,
    won: season.won, drawn: season.drawn, points: 3 * season.won + season.drawn,
    next: divisions[tier + 1]?.name ?? null, chance: season.played === 0 ? null : chance,
    quality: strength.quality, requiredQuality: PROMOTION_BANDS[tier]?.[0] ?? null,
    last: last ? { number: last.number, from: divisions[last.from].name, to: divisions[last.to].name, chance: last.chance } : null
  };
}
