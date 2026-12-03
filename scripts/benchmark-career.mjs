import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { applyCommand, createFixture, DIVISIONS, divisionFor, newCareer, pendingMatches, RULES, settleDue, simulateFixture } from '../server/career.mjs';
import { MATCHES_PER_STAGE, STAGES, UPPER_PROMOTION_OVR } from '../server/journey.mjs';
import { packOffer } from '../server/pack-balance.mjs';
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

function measureCareer(seed, mode, cap) {
  const account = accountFor(seed);
  const rng = seededRng(seed);
  const scoreRng = seededRng(seed ^ 0x15a10ab);
  const createdAt = start + (seed % 480) * slotMs + 1000;
  let now = createdAt;
  const state = newCareer(account, catalogue, now);
  const packTypes = {};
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
    for (const reward of state.rewards) {
      if (!reward.claimed) command('claim-reward', { rewardId: reward.id });
    }
    let changed = false;
    while (state.freePacks) {
      openPack();
      changed = true;
    }
    if (changed) best = updateLineup();
    const target = tier < 3 ? STAGES[tier].rating : (UPPER_PROMOTION_OVR[tier + 1] ?? 99) + (tier < 6 ? 2 : 0);
    const pack = packOffer(state, tier);
    const behind = tier < 3 && state.journey.qualified >= 10
      && state.journey.wins * MATCHES_PER_STAGE < STAGES[tier].wins * state.journey.qualified;
    if ((best.ovr < target || behind || mode === 'economy') && state.gold >= pack.price) {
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
    const rating = Math.max(-30, Math.min(25, difference));
    const division = DIVISIONS.findIndex(tier => tier.name === active.division);
    const midpoint = division < 3 ? 10 : 2;
    const chance = 1 / (1 + Math.exp(-(rating - midpoint) / 10));
    const draw = division < 3 ? .14 : .11;
    const r = scoreRng(10000) / 10000;
    const win = (1 - draw) * chance;
    return { score: r < win ? [2, 0] : r < win + draw ? [1, 1] : [0, 2] };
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
    const [record] = settleDue(state, account, catalogue, now, mode === 'real' ? {} : { simulate: estimatedResult });
    const results = byTier[DIVISIONS.findIndex(value => value.name === record.divisionBefore)];
    results.matches++;
    results.wins += Number(record.outcome === 'won');
    results.draws += Number(record.outcome === 'drawn');
    results.rating += record.recipe.lineupStrength.ovr;
    if (pendingMatches(state, now)) throw Error('Invalid benchmark clock');
    const next = DIVISIONS.indexOf(divisionFor(state.eloMilli));
    if (next > tier && !tiers.some(item => item.tier === next)) {
      tiers.push({ tier: next, matches: state.stats.played, minutes: (now - createdAt) / 60000, ovr: best.ovr, gold: state.gold });
      if (next === 3) firstLeagueTwo = tiers.at(-1);
    }
    tier = next;
    if (mode === 'real' && firstLeagueTwo) break;
    if (mode !== 'passive') manageSquad(next);
  }
  return { seed, welcomeOvr, firstLeagueTwo, tiers, byTier, finish: tier, tally: state.stats,
    gold: state.gold, inventory: state.ownedIds.length, packTypes, packSpend };
}

if (isMainThread) {
  const [mode = 'real', countArg = '32', offsetArg = '1', capArg = mode === 'economy' || mode === 'passive' ? '6720' : mode === 'untouched' ? '1' : '60'] = process.argv.slice(2);
  const [count, offset, cap] = [countArg, offsetArg, capArg].map(Number);
  if (!['real', 'untouched', 'profiles', 'economy', 'passive'].includes(mode) || ![count, offset, cap].every(Number.isSafeInteger) || count < 1 || cap < 1) {
    throw Error('Usage: node scripts/benchmark-career.mjs real|untouched|profiles|economy|passive [count] [seed offset] [fixture limit]');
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
