import { bestLineup, fitsRole, roleGroup, RECRUITMENT_FOCUSES } from '../src/squad-tools.mjs';

// Rarity thresholds below are cumulative out of 10,000. All cards keep their catalogue stats.
export const PACKS = Object.freeze({
  welcome: { name: 'welcome recruitment pack', price: 0, min: 50, max: 57, high: 54, odds: [5, 30, 200] },
  recruit0: { name: 'national league 3 recruitment pack', price: 900, min: 50, max: 57, high: 54, odds: [5, 30, 200] },
  recruit1: { name: 'national league 2 recruitment pack', price: 1500, min: 61, max: 66, high: 64, odds: [10, 60, 400] },
  recruit2: { name: 'national league 1 recruitment pack', price: 2400, min: 65, max: 70, high: 68, odds: [20, 100, 700] },
  recruit3: { name: 'league two recruitment pack', price: 3600, min: 68, max: 73, high: 71, rareMax: 79, odds: [25, 135, 1800] },
  recruit4: { name: 'league one recruitment pack', price: 5200, min: 71, max: 76, high: 74, rareMax: 81, odds: [35, 235, 4000] },
  recruit5: { name: 'championship recruitment pack', price: 7500, min: 73, max: 76, high: 75, rareMax: 82, odds: [45, 545, 10000] },
  standard: { name: 'base pack', price: 6000, min: 50, max: 76, high: 77, odds: [50, 800, 10000] }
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

const rarity = player => player.rarity.toLowerCase();

export function validatePackSelection(offer,body){
  const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
  if((body.packKey!==undefined&&body.packKey!==offer.key)||(body.expectedPrice!==undefined&&body.expectedPrice!==offer.price)){
    fail(409,'Pack offer changed on another device. Refresh and confirm the current offer.');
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
  const tierOrder = Object.keys(tiers);
  const hitPool = () => {
    for (const tier of tierOrder.slice(0, tierOrder.indexOf(hit) + 1).reverse()) {
      const pool = tiers[tier]();
      if (pool.length) return pool;
    }
    return base();
  };

  if (offer.key === 'standard') {
    const featured = pick(hitPool()) || pick(available('base'));
    if (!featured) return [];
    selected.pop();
    for (let i = 0; i < 2; i++) {
      const primary = rng(10000) < 1500 ? 'rare' : 'base';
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
    const featured = pickUpgrade(hitPool());
    if (!featured) return [];
    selected.pop();
    reserved.push(featured);
    for (let i = 0; i < 2; i++) {
      if (!pickUpgrade(base()) && !pickUpgrade(available('base').filter(player => player.ovr <= pack.max))) return [];
    }
    return [...selected, featured];
  }

  for (let i = 0; i < 2; i++) {
    const role = roles[offer.welcomeIndex * 2 + i];
    if (!role) {
      if (!pick(base())) return [];
      continue;
    }
    const candidates = base().filter(player => fitsRole(player, role));
    const fallback = candidates.length ? candidates : available('base').filter(player =>
      player.ovr >= pack.min && player.ovr <= pack.max + 2 && fitsRole(player, role));
    if (!pick(fallback) && !pick(base())) return [];
  }
  return pick(hitPool()) ? selected : [];
}
