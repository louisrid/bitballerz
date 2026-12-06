import { bestLineup, fitsRole, roleGroup, RECRUITMENT_FOCUSES } from '../src/squad-tools.mjs';
import {V10_SQUAD_RECIPES,V10_REWARD_RECIPES,V10_PREMIUM} from './economy-balance.mjs';

// Rarity thresholds below are cumulative out of 10,000: [diamond, super, rare].
// Everything else is a standard card, Base (OVR 50-69) or Uncommon (70-76),
// drawn from the pack's OVR range. All cards keep their catalogue stats.
// Prices are about two to three wins at that level, so packs stay reachable.
export const ECONOMY_V9_START_MS = Date.UTC(2026,11,6,0,0);
export const MEGA_WELCOME_START_MS = Date.UTC(2026,11,6,23,14);
export const MEGA_WELCOME_COUNT = 40;
export const PACKS = Object.freeze({
  welcome40: {name:'Welcome Pack',price:0,min:54,max:63,high:59,odds:[0,0,500],playerCount:MEGA_WELCOME_COUNT},
  welcome: { name: 'Welcome Pack', price: 0, min: 50, max: 57, high: 54, odds: [20, 120, 800] },
  recruit0: { name: 'Squad Pack', price: 300, min: 50, max: 57, high: 54, odds: [60, 400, 2600] },
  recruit1: { name: 'Squad Pack', price: 325, min: 61, max: 66, high: 64, odds: [60, 450, 2600] },
  recruit2: { name: 'Squad Pack', price: 450, min: 65, max: 70, high: 68, odds: [90, 600, 3200] },
  recruit3: { name: 'Squad Pack', price: 600, min: 68, max: 73, high: 71, rareMax: 79, odds: [140, 900, 4500] },
  recruit4: { name: 'Squad Pack', price: 700, min: 71, max: 76, high: 74, rareMax: 82, odds: [220, 1300, 6500] },
  recruit5: { name: 'Squad Pack', price: 750, min: 73, max: 76, high: 75, rareMax: 82, odds: [320, 1800, 10000] },
  standard: { name: 'Premium Pack', price: 1000, min: 50, max: 76, high: 77, odds: [600, 2600, 10000] },
  // Sold from economy revision 8. A rare or better is a real pull, not a given:
  // featured card 1% Diamond, 5% Super, 24% Rare, otherwise 68-72; the other
  // two cards are 55-72 with a 5% Rare chance each. The daily shop is the
  // targeted route; this pack is the gamble on a big card.
  premier: { name: 'Premium Pack', price: 2000, min: 55, max: 72, high: 68, odds: [100, 600, 3000], secondaryRare: 500 },
  squad: { name: 'Squad Pack', price: 650, min: 58, max: 72, high: 68, rareMax: 80, odds: [10, 120, 1800] },
  elite: { name: 'Premium Pack', price: 1750, min: 65, max: 76, high: 73, odds: [150, 900, 4200], secondaryRare: 800 },
  division0: { name: 'Reward Pack', price: 250, min: 54, max: 60, high: 58, rareMax: 77, odds: [0, 0, 100] },
  division1: { name: 'Reward Pack', price: 300, min: 60, max: 65, high: 64, rareMax: 77, odds: [0, 0, 250] },
  division2: { name: 'Reward Pack', price: 350, min: 64, max: 70, high: 68, rareMax: 78, odds: [0, 30, 600] },
  division3: { name: 'Reward Pack', price: 450, min: 67, max: 73, high: 71, rareMax: 79, odds: [0, 80, 1400] },
  division4: { name: 'Reward Pack', price: 550, min: 70, max: 76, high: 74, rareMax: 81, odds: [25, 180, 2500] },
  division5: { name: 'Reward Pack', price: 650, min: 73, max: 76, high: 75, rareMax: 82, odds: [50, 350, 4000] },
  division6: { name: 'Reward Pack', price: 800, min: 73, max: 76, high: 76, rareMax: 82, odds: [100, 600, 5500] },
  squad2: {name:'Squad Pack',...V10_SQUAD_RECIPES[0]},
  elite2: V10_PREMIUM,
  ...Object.fromEntries(V10_REWARD_RECIPES.map((recipe,i)=>['progress'+i,{name:'Reward Pack',...recipe}]))
});

export const SINGLE_REWARD_PACK_START_MS=Date.UTC(2026,11,6,23,51);
export function grantRewardPacks(state,key,count,now){
 if(!count)return 0;
 const keys=now>=SINGLE_REWARD_PACK_START_MS&&!key.startsWith('welcome')?[count>1?`bundle:${key}:${count}`:key]:Array(count).fill(key);
 state.freePacks+=keys.length;state.freePackTypes.push(...keys);return keys.length;
}
function parseBundle(key){
 const m=/^bundle:([a-z0-9]+):([1-9]\d*)$/.exec(String(key??''));
 if(!m||!Object.hasOwn(PACKS,m[1])||m[1].startsWith('welcome'))return null;
 const count=Number(m[2]);return Number.isSafeInteger(count)&&count>1?{baseKey:m[1],bundleCount:count}:null;
}
export function singleRewardView(r){
 if(!r?.packs||r.packType==='welcome'||r.packType==='welcome40')return r;
 return {...r,packs:1,playerCount:r.packs*3};
}
export function packKeyForStage(stage) {
  return stage >= 6 ? 'standard' : `recruit${Math.max(0, stage || 0)}`;
}

// Two packs are on sale at any time: your league's pack and the Premier League
// pack. A plain open uses a free pack first; buying one is always allowed.
const tierIndex=stage=>Math.min(6,Math.max(0,Math.floor(Number(stage)||0)));
export const rewardPackKey=(stage,modern=false)=>`${modern?'progress':'division'}${tierIndex(stage)}`;
const packRecipe=(key,division)=>key==='squad2'?{...PACKS.squad2,...V10_SQUAD_RECIPES[tierIndex(division)]}:PACKS[key];
export function shopPackKeys(division,premierOnly=false,balanced=false,modern=false) {
  if(modern)return ['squad2','elite2'];
  if(balanced)return ['squad','elite'];
  if(premierOnly)return ['standard'];
  return [...new Set([packKeyForStage(division), 'standard'])];
}
// From economy revision 8 bought Premier League packs use the premier recipe; earned free packs are unchanged.
export const PREMIER_PACK_PRICE = PACKS.premier.price;
const topFlight = key => key === 'standard' || key === 'premier' || key === 'elite' || key === 'elite2';
export function packOffer(state, division = state.journey?.stage, requested = null, paid = false, premierOnly = false, premierPrice = null, balanced = false, modern = false) {
  const free = state.freePacks > 0 && !paid;
  const current = packKeyForStage(division);
  const bought = modern ? (shopPackKeys(division,false,true,true).includes(requested)?requested:'squad2') : balanced ? (shopPackKeys(division,false,true).includes(requested)?requested:'squad') : premierOnly ? (premierPrice ? 'premier' : 'standard') : !free && shopPackKeys(division).includes(requested) ? requested : current;
  const key = free ? (requested && state.freePackTypes?.includes(requested) ? requested : state.freePackTypes?.[0] || (state.welcomePacksRemaining > 0 ? 'welcome' : current)) : bought;
  const bundle=free?parseBundle(key):null;
  const safeKey = bundle||Object.hasOwn(PACKS,key)?key:'standard';
  const recipeKey=bundle?.baseKey??safeKey;
  const pack=packRecipe(recipeKey,division);
  const [diamond, superTier, rare] = pack.odds;
  return {
    key: safeKey, name: free&&!recipeKey.startsWith('welcome')?'Reward Pack':pack.name, free, price: free ? 0 : pack.price, playerCount:(pack.playerCount??3)*(bundle?.bundleCount??1), ...(bundle??{}),
    ...(pack.strictRange?{strictRange:true,division:tierIndex(division),...(pack.exchangeGold?{exchangeGold:pack.exchangeGold}:{})}:{}),
    baseRange: [pack.min, pack.max], guaranteedBaseMin: topFlight(recipeKey) ? null : pack.high,
    secondaryRarePct: topFlight(recipeKey) ? (pack.secondaryRare ?? SECONDARY_RARE) / 100 : 0, rareMax: pack.rareMax ?? 82, focusAllowed: /^(recruit[0-5]|division[0-6]|progress[0-6]|squad2?)$/.test(recipeKey),
    hitOdds: { diamond: diamond / 100, super: (superTier - diamond) / 100, rare: (rare - superTier) / 100, base: (10000 - rare) / 100 }
  };
}

const TIERS = ['base', 'rare', 'super', 'diamond'];
const SECONDARY_RARE = 2500;
// Pack pools: Uncommon cards are standard cards, drawn with Base by OVR range.
const rarity = player => { const tier = player.rarity.toLowerCase(); return tier === 'uncommon' ? 'base' : tier === 'legendary' ? 'super' : tier; };
const lowerTiers = tier => TIERS.slice(0, TIERS.indexOf(tier) + 1).reverse();
const emptyOdds = () => Object.fromEntries(TIERS.map(tier => [tier, 0]));
// The starter grant has a fixed 28/10/2 mix. Paid and earned packs retain their own odds.
export const WELCOME_COMPOSITION=Object.freeze({Base:28,Uncommon:10,Rare:2});
function megaWelcomePools(all,seen){
  const pools={Base:[],Uncommon:[],Rare:[]},unique=new Set(seen);
  for(const p of all){
    if(unique.has(p.id))continue;unique.add(p.id);
    const tier=String(p.rarity).toLowerCase();
    if(tier==='base'&&p.ovr>=PACKS.welcome40.min&&p.ovr<=PACKS.welcome40.max)pools.Base.push(p);
    else if(tier==='uncommon'&&p.ovr>=70&&p.ovr<=74)pools.Uncommon.push(p);
    else if(tier==='rare'&&p.ovr>=77&&p.ovr<=80)pools.Rare.push(p);
  }
  return pools;
}
const megaWelcomeAvailable=pools=>Object.entries(WELCOME_COMPOSITION).every(([tier,count])=>pools[tier].length>=count);

export function packOdds(offer, all, owned) {
  if(offer.bundleCount)return packOdds({...offer,key:offer.baseKey,bundleCount:0,playerCount:3},all,owned);
  const seen = new Set(owned.map(p => p.id));
  if(offer.key==='welcome40')return {available:megaWelcomeAvailable(megaWelcomePools(all,seen))};
  const standard = topFlight(offer.key);
  const counts = emptyOdds();
  for (const player of all) {
    const tier = rarity(player);
    if (!seen.has(player.id) && (standard || tier !== 'rare' || player.ovr <= offer.rareMax) && (!offer.strictRange || (tier==='base'?player.ovr>=offer.baseRange[0]&&player.ovr<=offer.baseRange[1]:tier!=='rare'||player.ovr<=offer.rareMax))) counts[tier]++;
  }
  // Recruitment guarantees two base cards and always permits a base fallback for its featured slot.
  const available = offer.strictRange ? counts.base>=3 : standard ? counts.base + counts.rare >= 3 : counts.base >= 3;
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

function drawMegaWelcome(all,owned,roles,rng){
  const seen=new Set(owned.map(p=>p.id)),selected=[];
  const pools=megaWelcomePools(all,seen);
  if(!megaWelcomeAvailable(pools))return [];
  const pick=pool=>{
    const available=pool.filter(p=>!seen.has(p.id));
    if(!available.length)return false;
    const p=available[rng(available.length)];if(!p)throw Error('Invalid pack random index');
    selected.push(p);seen.add(p.id);return true;
  };
  // Prioritise two valid default XIs before filling the remaining base slots.
  for(const role of [...roles,...roles])if(!pick(pools.Base.filter(p=>fitsRole(p,role)))&&!pick(pools.Base))return [];
  while(selected.length<WELCOME_COMPOSITION.Base)if(!pick(pools.Base))return [];
  // Guaranteed ten Uncommon and two Rare cards, no Super or Diamond in this free starter grant.
  for(const tier of ['Uncommon','Rare'])for(let i=0;i<WELCOME_COMPOSITION[tier];i++)if(!pick(pools[tier]))return [];
  return selected.length===MEGA_WELCOME_COUNT?selected:[];
}
export function drawPack(offer, all, owned, roles, rng) {
  if(offer.bundleCount){const selected=[],unit={...offer,key:offer.baseKey,bundleCount:0,playerCount:3};for(let i=0;i<offer.bundleCount;i++){const players=drawPack(unit,all,[...owned,...selected],roles,rng);if(players.length!==3)break;selected.push(...players);}return selected;}
  if(offer.key==='welcome40')return drawMegaWelcome(all,owned,roles,rng);
  const pack = packRecipe(offer.key,offer.division);
  const seen = new Set(owned.map(player => player.id));
  const selected = [];
  const reserved = [];
  const standard = topFlight(offer.key);
  let preferredPicks=0;
  const strict=offer.strictRange===true;
  const inRange=p=>p.ovr>=pack.min&&p.ovr<=pack.max;
  const eligibleSecondaries = all.filter(p => !seen.has(p.id) && ((rarity(p) === 'base' && (!strict||inRange(p))) || (!strict&&standard&&rarity(p) === 'rare')));
  if (eligibleSecondaries.length < 3) return [];
  const focus = offer.focusAllowed ? (offer.focus || 'auto') : 'auto';
  const available = tier => all.filter(player => rarity(player) === tier && !seen.has(player.id) && (!strict||(tier==='base'?inRange(player):tier!=='rare'||player.ovr<=offer.rareMax)));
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
    const premier = offer.key === 'premier' || offer.key === 'elite' || offer.key === 'elite2';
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
