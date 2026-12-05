import { bestLineup, fitsRole, roleGroup, RECRUITMENT_FOCUSES } from '../src/squad-tools.mjs';

// Rarity thresholds below are cumulative out of 10,000: [diamond, super, rare].
// Everything else is a standard card, Base (OVR 50-69) or Uncommon (70-76),
// drawn from the pack's OVR range. All cards keep their catalogue stats.
// Prices are about two to three wins at that level, so packs stay reachable.
export const PACKS = Object.freeze({
  welcome: { name: 'Welcome Pack', price: 0, min: 50, max: 57, high: 54, odds: [20, 120, 800] },
  recruit0: { name: 'National League 3 Pack', price: 300, min: 50, max: 57, high: 54, odds: [60, 400, 2600] },
  recruit1: { name: 'National League 2 Pack', price: 325, min: 61, max: 66, high: 64, odds: [60, 450, 2600] },
  recruit2: { name: 'National League 1 Pack', price: 450, min: 65, max: 70, high: 68, odds: [90, 600, 3200] },
  recruit3: { name: 'League Two Pack', price: 600, min: 68, max: 73, high: 71, rareMax: 79, odds: [140, 900, 4500] },
  recruit4: { name: 'League One Pack', price: 700, min: 71, max: 76, high: 74, rareMax: 82, odds: [220, 1300, 6500] },
  recruit5: { name: 'Championship Pack', price: 750, min: 73, max: 76, high: 75, rareMax: 82, odds: [320, 1800, 10000] },
  standard: { name: 'Premier League Pack', price: 1000, min: 50, max: 76, high: 77, odds: [600, 2600, 10000] },
  // Sold from economy revision 8. A rare or better is a real pull, not a given:
  // featured card 1% Diamond, 5% Super, 24% Rare, otherwise 68-72; the other
  // two cards are 55-72 with a 5% Rare chance each. The daily shop is the
  // targeted route; this pack is the gamble on a big card.
  premier: { name: 'Premier League Pack', price: 2000, min: 55, max: 72, high: 68, odds: [100, 600, 3000], secondaryRare: 500 }
});

export function packKeyForStage(stage) {
  return stage >= 6 ? 'standard' : `recruit${Math.max(0, stage || 0)}`;
}

// Two packs are on sale at any time: your league's pack and the Premier League
// pack. A plain open uses a free pack first; buying one is always allowed.
export function shopPackKeys(division,premierOnly=false) {
  if(premierOnly)return ['standard'];
  return [...new Set([packKeyForStage(division), 'standard'])];
}
// From economy revision 8 bought Premier League packs use the premier recipe; earned free packs are unchanged.
export const PREMIER_PACK_PRICE = PACKS.premier.price;
const topFlight = key => key === 'standard' || key === 'premier';
export function packOffer(state, division = state.journey?.stage, requested = null, paid = false, premierOnly = false, premierPrice = null) {
  const free = state.freePacks > 0 && !paid;
  const current = packKeyForStage(division);
  const bought = premierOnly ? (premierPrice ? 'premier' : 'standard') : !free && shopPackKeys(division).includes(requested) ? requested : current;
  const key = free ? state.freePackTypes?.[0] || (state.welcomePacksRemaining > 0 ? 'welcome' : current) : bought;
  const safeKey = Object.hasOwn(PACKS, key) ? key : 'standard';
  const pack = PACKS[safeKey];
  const [diamond, superTier, rare] = pack.odds;
  return {
    key: safeKey, name: pack.name, free, price: free ? 0 : pack.price,
    baseRange: [pack.min, pack.max], guaranteedBaseMin: topFlight(safeKey) ? null : pack.high,
    secondaryRarePct: topFlight(safeKey) ? (pack.secondaryRare ?? SECONDARY_RARE) / 100 : 0, rareMax: pack.rareMax ?? 82, focusAllowed: /^recruit[0-5]$/.test(safeKey),
    hitOdds: { diamond: diamond / 100, super: (superTier - diamond) / 100, rare: (rare - superTier) / 100, base: (10000 - rare) / 100 }
  };
}

const TIERS = ['base', 'rare', 'super', 'diamond'];
const SECONDARY_RARE = 2500;
// Pack pools: Uncommon cards are standard cards, drawn with Base by OVR range.
const rarity = player => { const tier = player.rarity.toLowerCase(); return tier === 'uncommon' ? 'base' : tier === 'legendary' ? 'super' : tier; };
const lowerTiers = tier => TIERS.slice(0, TIERS.indexOf(tier) + 1).reverse();
const emptyOdds = () => Object.fromEntries(TIERS.map(tier => [tier, 0]));

export function packOdds(offer, all, owned) {
  const seen = new Set(owned.map(p => p.id));
  const standard = topFlight(offer.key);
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
    const rareChance = offer.secondaryRarePct ?? SECONDARY_RARE / 100;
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
  const standard = topFlight(offer.key);
  let preferredPicks=0;
  const eligibleSecondaries = all.filter(p => !seen.has(p.id) && (rarity(p) === 'base' || (standard && rarity(p) === 'rare')));
  if (eligibleSecondaries.length < 3) return [];
  const focus = offer.focusAllowed ? (offer.focus || 'auto') : 'auto';
  const available = tier => all.filter(player => rarity(player) === tier && !seen.has(player.id));
  const pick = pool => {
    if (!pool.length) return null;
    // Prefer Premier League cards for the featured card and first secondary.
    // Rarity is still selected by the original odds; exhausted pools fall back.
    const preferred=standard&&preferredPicks<2&&offer.preferredClubIds?pool.filter(p=>offer.preferredClubIds.has(p.clubId)):[];
    const selection=preferred.length?preferred:pool;
    const player = selection[rng(selection.length)];
    preferredPicks++;
    if (!player) throw Error('Invalid pack random index');
    seen.add(player.id);
    selected.push(player);
    return player;
  };
  const base = (above = pack.min) => available('base').filter(player => player.ovr >= above && player.ovr <= pack.max);
  const rarePool = () => available('rare').filter(player => player.ovr <= offer.rareMax);
  const tiers = { base: () => base(pack.high), rare: rarePool, super: () => available('super'), diamond: () => available('diamond') };
  const [diamond, superTier, rare] = pack.odds;
  const roll = rng(10000);
  const hit = roll < diamond ? 'diamond' : roll < superTier ? 'super' : roll < rare ? 'rare' : 'base';
  // A depleted rarity falls back only to a lower tier. It cannot increase the pack's elite odds.
  const hitPool = () => {
    for (const tier of lowerTiers(hit)) {
      const pool = tiers[tier]();
      if (pool.length) return pool;
    }
    return base();
  };

  if (standard) {
    const featured = pick(hitPool()) || pick(available('base')) || pick(available('rare'));
    if (!featured) return [];
    selected.pop();
    const premier = offer.key === 'premier';
    const secondary = tier => tier === 'base' && premier ? base(pack.min) : available(tier);
    for (let i = 0; i < 2; i++) {
      const primary = rng(10000) < (pack.secondaryRare ?? SECONDARY_RARE) ? 'rare' : 'base';
      const other = primary === 'base' ? 'rare' : 'base';
      if (!(pick(secondary(primary)) || pick(secondary(other)) || pick(available('base')))) return [];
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
    if (!pick(fallback) && !pick(available('base').filter(player=>fitsRole(player,role))) && !pick(base()) && !pick(available('base'))) return [];
  }
  return (pick(hitPool()) || pick(available('base'))) ? selected : [];
}
