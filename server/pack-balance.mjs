import { bestLineup, fitsRole, roleGroup, RECRUITMENT_FOCUSES } from '../src/squad-tools.mjs';

// Rarity thresholds below are cumulative out of 10,000. All cards keep their catalogue stats.
export const PACKS = Object.freeze({
  welcome: { name: 'Welcome Pack', price: 0, min: 50, max: 57, high: 54, odds: [5, 30, 200] },
  recruit0: { name: 'National League 3 Pack', price: 900, min: 50, max: 57, high: 54, odds: [12, 110, 850] },
  recruit1: { name: 'National League 2 Pack', price: 1500, min: 61, max: 66, high: 64, odds: [20, 190, 1200] },
  recruit2: { name: 'National League 1 Pack', price: 2400, min: 65, max: 70, high: 68, odds: [35, 280, 1700] },
  recruit3: { name: 'League Two Pack', price: 2800, min: 68, max: 73, high: 71, rareMax: 79, odds: [70, 450, 2700] },
  recruit4: { name: 'League One Pack', price: 3200, min: 71, max: 76, high: 74, rareMax: 82, odds: [130, 680, 4800] },
  recruit5: { name: 'Championship Pack', price: 3500, min: 73, max: 76, high: 75, rareMax: 82, odds: [200, 1000, 10000] },
  standard: { name: 'Premier League Pack', price: 3800, min: 50, max: 76, high: 77, odds: [320, 1400, 10000] }
});

export function packKeyForStage(stage) {
  return stage >= 6 ? 'standard' : `recruit${Math.max(0, stage || 0)}`;
}

export function packOffer(state, division = state.journey?.stage) {
  const free = state.freePacks > 0;
  const current = packKeyForStage(division);
  const key = free ? state.freePackTypes?.[0] || (state.welcomePacksRemaining > 0 ? 'welcome' : current) : current;
  const safeKey = Object.hasOwn(PACKS, key) ? key : 'standard';
  const pack = PACKS[safeKey];
  const [diamond, legendary, rare] = pack.odds;
  return {
    key: safeKey, name: pack.name, free, price: free ? 0 : pack.price,
    baseRange: [pack.min, pack.max], guaranteedBaseMin: safeKey === 'standard' ? null : pack.high,
    secondaryRarePct: safeKey === 'standard' ? 15 : 0, rareMax: pack.rareMax ?? 82, focusAllowed: /^recruit[0-5]$/.test(safeKey),
    hitOdds: { diamond: diamond / 100, legendary: (legendary - diamond) / 100, rare: (rare - legendary) / 100, base: (10000 - rare) / 100 }
  };
}

const TIERS = ['base', 'rare', 'legendary', 'diamond'];
const SECONDARY_RARE = 1500;
const rarity = player => player.rarity.toLowerCase();
const lowerTiers = tier => TIERS.slice(0, TIERS.indexOf(tier) + 1).reverse();
const emptyOdds = () => Object.fromEntries(TIERS.map(tier => [tier, 0]));

export function packOdds(offer, all, owned) {
  const seen = new Set(owned.map(p => p.id));
  const standard = offer.key === 'standard';
  const counts = emptyOdds();
  for (const player of all) {
    const tier = rarity(player);
    if (!seen.has(player.id) && (standard || tier !== 'rare' || player.ovr <= offer.rareMax)) counts[tier]++;
  }
  // Recruitment guarantees two base cards and always permits a base fallback for its featured slot.
  const available = standard ? counts.base + counts.rare >= 3 : counts.base >= 3;
  const slots = Array.from({length:3}, emptyOdds), atLeastOne = emptyOdds();
  const expected = emptyOdds();
  if (!available) return { available, slots, atLeastOne, expected };

  function add(cards, probability) {
    cards.forEach((tier, i) => { slots[i][tier] += probability; expected[tier] += probability; });
    for (const tier of new Set(cards)) atLeastOne[tier] += probability;
  }

  for (const [tier, probability] of Object.entries(offer.hitOdds)) {
    if (!probability) continue;
    const featured = lowerTiers(tier).find(candidate => counts[candidate] > 0)
      ?? (standard ? 'rare' : 'base');
    if (!standard) {
      add(['base', 'base', featured], probability);
      continue;
    }
    const remaining = {...counts};
    remaining[featured]--;
    const rareChance = SECONDARY_RARE / 100;
    for (const first of ['base', 'rare']) {
      for (const second of ['base', 'rare']) {
        const pool = {...remaining};
        const secondaries = [first, second].map(target => {
          const actual = pool[target] ? target : target === 'base' ? 'rare' : 'base';
          pool[actual]--;
          return actual;
        });
        const chance = pick => pick === 'rare' ? rareChance : 100 - rareChance;
        add([...secondaries, featured], probability * chance(first) * chance(second) / 10000);
      }
    }
  }
  const tidy = odds => Object.fromEntries(Object.entries(odds).map(([tier, value]) => [tier, Number(value.toFixed(6))]));
  return { available, slots: slots.map(tidy), atLeastOne: tidy(atLeastOne), expected: tidy(expected) };
}

export function validatePackSelection(offer,body){
  const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
  if((body.packKey!==undefined&&body.packKey!==offer.key)||(body.expectedPrice!==undefined&&body.expectedPrice!==offer.price)){
    fail(409,'Pack changed. Try again.');
  }
  const focus=body.focus===undefined?'auto':body.focus;
  if(!RECRUITMENT_FOCUSES.some(option=>option.id===focus))fail(400,'Invalid recruitment focus.');
  if(focus!=='auto'&&!offer.focusAllowed)fail(409,'This pack does not support positional recruitment.');
  return focus;
}

export function drawPack(offer, all, owned, roles, rng) {
  const pack = PACKS[offer.key];
  const seen = new Set(owned.map(player => player.id));
  const selected = [];
  const reserved = [];
  const standard = offer.key === 'standard';
  const eligibleSecondaries = all.filter(p => !seen.has(p.id) && (rarity(p) === 'base' || (standard && rarity(p) === 'rare')));
  if (eligibleSecondaries.length < 3) return [];
  const focus = offer.focusAllowed ? (offer.focus || 'auto') : 'auto';
  const available = tier => all.filter(player => rarity(player) === tier && !seen.has(player.id));
  const pick = pool => {
    if (!pool.length) return null;
    const player = pool[rng(pool.length)];
    if (!player) throw Error('Invalid pack random index');
    seen.add(player.id);
    selected.push(player);
    return player;
  };
  const base = (above = pack.min) => available('base').filter(player => player.ovr >= above && player.ovr <= pack.max);
  const rarePool = () => available('rare').filter(player => player.ovr <= offer.rareMax);
  const tiers = { base: () => base(pack.high), rare: rarePool, legendary: () => available('legendary'), diamond: () => available('diamond') };
  const [diamond, legendary, rare] = pack.odds;
  const roll = rng(10000);
  const hit = roll < diamond ? 'diamond' : roll < legendary ? 'legendary' : roll < rare ? 'rare' : 'base';
  // A depleted rarity falls back only to a lower tier. It cannot increase the pack's elite odds.
  const hitPool = () => {
    for (const tier of lowerTiers(hit)) {
      const pool = tiers[tier]();
      if (pool.length) return pool;
    }
    return base();
  };

  if (offer.key === 'standard') {
    const featured = pick(hitPool()) || pick(available('base')) || pick(available('rare'));
    if (!featured) return [];
    selected.pop();
    for (let i = 0; i < 2; i++) {
      const primary = rng(10000) < SECONDARY_RARE ? 'rare' : 'base';
      const other = primary === 'base' ? 'rare' : 'base';
      if (!(pick(available(primary)) || pick(available(other)))) return [];
    }
    return [...selected, featured];
  }

  const welcome = offer.key === 'welcome';
  function pickUpgrade(pool) {
    if (!pool.length) return null;
    if (welcome) return pick(pool);
    const inventory = [...owned, ...reserved, ...selected];
    const best = bestLineup(inventory, roles);
    const byId = new Map(inventory.map(player => [player.id, player]));
    const weakest = roles.map((role, i) => ({ role, ovr: byId.get(best?.[i])?.ovr ?? 0 }))
      .sort((a, b) => a.ovr - b.ovr);
    const ordered = focus === 'auto' ? weakest : [...weakest.filter(slot => roleGroup(slot.role) === focus), ...weakest.filter(slot => roleGroup(slot.role) !== focus)];
    for (const slot of ordered) {
      const upgrades = pool.filter(player => fitsRole(player, slot.role) && player.ovr > slot.ovr);
      if (upgrades.length) return pick(upgrades);
    }
    return pick(pool);
  }

  // Reserve the upgrade card first in recruitment packs so depleted pools do not
  // accidentally consume it in a secondary slot.
  if (!welcome) {
    const featured = pickUpgrade(hitPool()) || pickUpgrade(available('base'));
    if (!featured) return [];
    selected.pop();
    reserved.push(featured);
    for (let i = 0; i < 2; i++) {
      if (!pickUpgrade(base()) && !pickUpgrade(available('base'))) return [];
    }
    return [...selected, featured];
  }

  for (let i = 0; i < 2; i++) {
    const role = roles[offer.welcomeIndex * 2 + i];
    if (!role) {
      if (!pick(base()) && !pick(available('base'))) return [];
      continue;
    }
    const candidates = base().filter(player => fitsRole(player, role));
    const fallback = candidates.length ? candidates : available('base').filter(player =>
      player.ovr >= pack.min && player.ovr <= pack.max + 2 && fitsRole(player, role));
    if (!pick(fallback) && !pick(base()) && !pick(available('base'))) return [];
  }
  return (pick(hitPool()) || pick(available('base'))) ? selected : [];
}
