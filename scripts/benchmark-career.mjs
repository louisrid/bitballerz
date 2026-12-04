import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { applyCommand, createFixture, DIVISIONS, careerDivision, newCareer, pendingMatches, RULES, settleDue, simulateFixture, shopFor, FIRST_DIAMOND_PRICE } from '../server/career.mjs';
import { MATCHES_PER_STAGE, STAGES } from '../server/journey.mjs';
import { PROMOTION_BANDS } from '../server/seasons.mjs';
import { packOffer } from '../server/pack-balance.mjs';
import { createScheduledMatch, simulateToResult } from '../src/vendor/match-sim/integration/index.mjs';
import { makeFixture } from '../src/vendor/match-sim/catalogue/adapter.mjs';
import { managerElo } from '../src/manager-elo.mjs';
import { dailyLoginOffer } from '../server/wave-rewards.mjs';
import { managerRecipe, TACTIC_MODES } from '../src/manager-tactics.mjs';
import { bestLineup, fitsRole } from '../src/squad-tools.mjs';

const cataloguePath = new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz', import.meta.url);
const catalogue = JSON.parse(gunzipSync(readFileSync(cataloguePath)));
const start = Date.UTC(2026, 11, 5);
const slotMs = RULES.slotMs;
const playerIndex = new Map(catalogue.clubs.flatMap(club => club.players.map(player => [player.id, player])));

function seededRng(seed) {
  let value = seed >>> 0;
  return maximum => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return Math.floor(value * maximum / 4294967296);
  };
}

function accountFor(seed) {
  const digest = createHash('sha256').update(`career-benchmark:${seed}`).digest('hex');
  return { id: `${digest.slice(0,8)}-${digest.slice(8,12)}-4${digest.slice(13,16)}-8${digest.slice(17,20)}-${digest.slice(20,32)}`,
    club: 'Benchmark FC', abbreviation: 'BEN' };
}

// Genuine V38 profile samples. Each upper-division row contains the lower and upper
// 60-match OVR cohorts from profiles 480 5200. Long paths sample these rates.
const upperProfiles = [
  [[.500,.133],[.567,.133]], [[.467,.167],[.667,.150]],
  [[.500,.133],[.550,.133]], [[.383,.217],[.433,.100]]
];
const upperSplit = [71,76,80,84];

function measureCareer(seed, mode, cap) {
  if (mode === 'reference') {
    const slot=start/slotMs+seed;
    return {slot,score:simulateToResult(createScheduledMatch({slot})).score};
  }
  const account = accountFor(seed);
  const rng = seededRng(seed);
  const scoreRng = seededRng(seed ^ 0x15a10ab);
  const createdAt = start + (seed % 480) * slotMs + 1000;
  let now = createdAt;
  const state = newCareer(account, catalogue, now);
  state.seasonKey = createHash('sha256').update(`benchmark-season:${seed}`).digest('hex');
  const packTypes = {};
  const checkpoints = [];
  const seasons = [];
  let frontier = 0, firstDiamondAffordable = null;
  const tiers = [];
  let packSpend = 0;
  let best = { ids: state.lineup, ovr: state.active.lineupStrength.ovr };

  function command(action, details = {}) {
    return applyCommand(state, account, catalogue, { action, ...details }, now, { rng });
  }

  function updateLineup() {
    const collection = [...state.starters, ...state.ownedIds.map(id => playerIndex.get(id))];
    const owned = new Map(collection.map(player => [player.id, player]));
    const ids = bestLineup(collection, state.active.fixture.teams[0].players.map(player => player.role));
    const ovr = Math.floor(ids.reduce((sum, id) => sum + owned.get(id).ovr, 0) / 11);
    if (ids.some((id, slot) => id !== state.lineup[slot])) command('set-lineup', { lineup: ids });
    return { ids, ovr };
  }

  function openPack() {
    const receipt = command('open-pack');
    packTypes[receipt.packType] = (packTypes[receipt.packType] ?? 0) + 1;
    packSpend += receipt.spent ?? 0;
    return receipt;
  }

  function manageSquad(tier) {
    if(state.claimableGold)command('claim-gold',{expectedRevision:state.goldClaimRevision});
    const login=dailyLoginOffer(state,now);
    if(!login.claimed)command('claim-daily',{day:login.day});
    for (const reward of state.rewards) {
      if (!reward.claimed) command('claim-reward', { rewardId: reward.id });
    }
    let changed = false;
    while (state.freePacks) {
      openPack();
      changed = true;
    }
    if (changed) best = updateLineup();
    const target = tier < 3 ? STAGES[tier].rating : (PROMOTION_BANDS[tier]?.[2] ?? 85);
    if (mode === 'saver' && tier >= 3) return;
    if (tier >= 3 && best.ovr >= target && state.gold >= FIRST_DIAMOND_PRICE) {
      const shop = shopFor(catalogue, now);
      const diamond = shop.players[0];
      if (diamond && !state.ownedIds.includes(diamond.id)) {
        command('buy-player', { playerId: diamond.id, shopSlot: shop.slot });
        best = updateLineup();
        return;
      }
    }
    const pack = packOffer(state, tier);
    const behind = tier < 3 && state.journey.qualified >= 10
      && state.journey.wins * MATCHES_PER_STAGE < STAGES[tier].wins * state.journey.qualified;
    if ((best.ovr < target || behind || mode === 'collector') && state.gold >= pack.price) {
      try {
        openPack();
        best = updateLineup();
      } catch (error) {
        if (error.status !== 409) throw error;
      }
    }
  }

  function estimatedResult(active) {
    // Sensitivity model for economy load tests only. Live results always use V38.
    const difference = active.lineupStrength.ovr - active.opponentOvr;
    const division = DIVISIONS.findIndex(tier => tier.name === active.division);
    let draw = .14;
    let win = (1 - draw) / (1 + Math.exp(-(difference - 10) / 10));
    if (division >= 3) {
      [win, draw] = upperProfiles[division - 3][Number(active.lineupStrength.ovr >= upperSplit[division - 3])];
      // Sensitivity outside the sampled cohort. Never used for real game results.
      win = Math.max(.03, win - Math.max(0, PROMOTION_BANDS[division]?.[0] - active.lineupStrength.ovr || 0) * .025);
    } else if (division === 0 && active.lineupStrength.signings === 0) {
      win = .0075;
      draw = .03;
    }
    const r = scoreRng(10000) / 10000;
    return { score: r < win ? [2, 0] : r < win + draw ? [1, 1] : [0, 2] };
  }

  if (mode === 'tactics') {
    const club = catalogue.clubs[seed % catalogue.clubs.length];
    const candidates = catalogue.clubs.filter(c => c.division === club.division && c.id !== club.id);
    const away = candidates[rng(candidates.length)];
    const fixture = makeFixture(catalogue, club.id, away.id, state.active.slot, seed);
    const base = simulateFixture({fixture}).score;
    const scores = {};
    for (const style of TACTIC_MODES) {
      for (const press of [false,true]) {
        const management=managerRecipe({mode:style,press,manual:true});
        scores[`${style}${press?'+Press':''}`]=simulateFixture({fixture:{...fixture,management}}).score;
      }
    }
    return { seed, base, scores };
  }

  if (mode === 'profiles') {
    const tier = 3 + seed % 4;
    const rating = [[68, 73], [73, 78], [78, 82], [82, 87]][tier - 3][Math.floor(seed / 4) % 2];
    const roles = state.active.fixture.teams[0].players.map(player => player.role);
    const selected = [];
    for (const role of roles) {
      const candidates = [...playerIndex.values()].filter(player =>
        fitsRole(player, role) && !selected.includes(player.id));
      if (!candidates.length) throw Error(`No available catalogue player for ${role}`);
      const closest = Math.min(...candidates.map(player => Math.abs(player.ovr - rating)));
      const shortlist = candidates.filter(player => Math.abs(player.ovr - rating) <= Math.max(2, closest));
      const player = shortlist[rng(shortlist.length)];
      selected.push(player.id);
    }
    state.ownedIds = selected;
    state.lineup = selected;
    state.journey.stage = 3;
    state.eloMilli = DIVISIONS[tier].min + 5000 + rng(190000);
    const active = createFixture(account, state, catalogue, state.active.slot);
    return { seed, tier, home: active.lineupStrength.ovr, away: active.opponentOvr,
      elo: state.eloMilli, opponentElo: active.opponentEloMilli, score: simulateFixture(active).score };
  }

  if (mode === 'untouched') {
    const tally = [0, 0, 0];
    for (let i = 0; i < cap; i++) {
      const fixture = createFixture(account, state, catalogue, state.active.slot + i);
      const [home, away] = simulateFixture(fixture).score;
      tally[home > away ? 0 : home === away ? 1 : 2]++;
    }
    return { seed, tally };
  }

  if (mode !== 'passive') manageSquad(0);
  const welcomeOvr = best.ovr;
  let tier = 0;
  let firstLeagueTwo = null;
  const byTier = Array.from({ length: DIVISIONS.length }, () => ({ matches: 0, wins: 0, draws: 0, rating: 0 }));
  for (let i = 0; i < cap; i++) {
    now = (state.active.slot + 1) * slotMs;
    const useEngine = mode === 'real' || mode === 'real-season';
    const [record] = settleDue(state, account, catalogue, now, useEngine ? {} : { simulate: estimatedResult });
    if (record.seasonDecision) seasons.push(record.seasonDecision);
    if (state.gold + state.claimableGold >= FIRST_DIAMOND_PRICE && firstDiamondAffordable === null) firstDiamondAffordable = (now-createdAt)/3600000;
    const results = byTier[DIVISIONS.findIndex(value => value.name === record.divisionBefore)];
    results.matches++;
    results.wins += Number(record.outcome === 'won');
    results.draws += Number(record.outcome === 'drawn');
    results.rating += record.recipe.lineupStrength.ovr;
    if (pendingMatches(state, now)) throw Error('Invalid benchmark clock');
    const next = DIVISIONS.indexOf(careerDivision(state));
    if (next > frontier) {
      frontier = next;
      tiers.push({ tier: next, matches: state.stats.played, minutes: (now - createdAt) / 60000, ovr: best.ovr, gold: state.gold });
      if (next === 3) firstLeagueTwo = tiers.at(-1);
    }
    tier = next;
    if (mode === 'real' && firstLeagueTwo) break;
    const inSession = next < 3 || mode !== 'regular' || state.season?.played % 120 === 0;
    if (inSession && mode !== 'passive' && !(mode === 'offline' && next >= 3)) manageSquad(next);
    if ([480,1440,3360,6720,14400,43200].includes(i+1)) checkpoints.push({
      day: (i+1)/480, tier, frontier, gold:state.gold, inventory:state.ownedIds.length, ovr:best.ovr,
      elo:managerElo(state.eloMilli), claimableGold:state.claimableGold, packSpend, won:state.stats.won, drawn:state.stats.drawn, lost:state.stats.lost
    });
  }
  return { seed, welcomeOvr, firstLeagueTwo, tiers, byTier, finish: tier, tally: state.stats,
    gold: state.gold, inventory: state.ownedIds.length, packTypes, packSpend, firstDiamondAffordable, checkpoints, seasons };
}

if (isMainThread) {
  const [mode = 'real', countArg = '32', offsetArg = '1', capArg = ['economy','passive','offline','saver','collector','regular'].includes(mode) ? '14400' : mode === 'untouched' ? '1' : mode === 'real-season' ? '570' : '60'] = process.argv.slice(2);
  const [count, offset, cap] = [countArg, offsetArg, capArg].map(Number);
  if (!['real', 'real-season', 'untouched', 'profiles', 'tactics', 'reference', 'economy', 'passive', 'offline', 'saver', 'collector', 'regular'].includes(mode) || ![count, offset, cap].every(Number.isSafeInteger) || count < 1 || cap < 1) {
    throw Error('Usage: node scripts/benchmark-career.mjs real|real-season|untouched|profiles|tactics|reference|economy|passive|offline|saver|collector|regular [count] [seed offset] [fixture limit]');
  }
  const concurrency = Math.min(availableParallelism(), count, Number(process.env.BITBALLERZ_WORKERS || 9));
  const results = [];
  await Promise.all(Array.from({ length: concurrency }, (_, index) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { mode, count, offset, cap, concurrency, index } });
    worker.on('message', result => { results.push(result); console.log(JSON.stringify(result)); });
    worker.once('error', reject);
    worker.once('exit', code => code ? reject(Error(`Benchmark worker exited ${code}`)) : resolve());
  })));
  console.error(`Finished ${results.length} ${mode} paths.`);
} else {
  const { mode, count, offset, cap, concurrency, index } = workerData;
  for (let i = index; i < count; i += concurrency) parentPort.postMessage(measureCareer(offset + i, mode, cap));
}
