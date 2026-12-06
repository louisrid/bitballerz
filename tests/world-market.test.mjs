import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {EUROPEAN_PLAYERS,recruitmentPlayers,worldShopPreview,MARKET_SLOTS,packPlayerPool} from '../server/world-market.mjs';
import {newCareer,publicCareer,applyCommand,shopFor,priceFor,SHOP_ROTATION_MS,RULES,createFixture} from '../server/career.mjs';
import {PROGRESSION_START_MS} from '../server/progression-balance.mjs';
import {packOffer,packOdds,drawPack} from '../server/pack-balance.mjs';
import {FORMATIONS,KEEPER_ATTRIBUTES,OUTFIELD_ATTRIBUTES} from '../src/vendor/match-sim/integration/index.mjs';
const cat=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const account={id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',club:'World market',abbreviation:'WRL',complete:true},all=recruitmentPlayers(cat);
test('world recruitment adds 1080 stable cards without modifying English clubs or the rating ceiling',()=>{
 assert.equal(cat.clubs.length,92);assert.equal(EUROPEAN_PLAYERS.length,1080);assert.equal(all.length,2736);
 assert.equal(new Set(all.map(p=>p.id)).size,all.length);
 assert.equal(new Set(EUROPEAN_PLAYERS.map(p=>p.sourceLeague)).size,6);
 for(const p of EUROPEAN_PLAYERS){
  assert(p.ovr>=50&&p.ovr<=92);assert.equal(p.rarity,p.ovr>=88?'Diamond':p.ovr>=83?'Super':p.ovr>=77?'Rare':p.ovr>=70?'Uncommon':'Base');
  assert.equal(p.primaryPosition,p.position);
  for(const [k] of p.position==='GK'?KEEPER_ATTRIBUTES:OUTFIELD_ATTRIBUTES)assert(Number.isInteger(p.attributes[k])&&p.attributes[k]>=1&&p.attributes[k]<=100);
 }
});
test('168 two-hour slates: all five price tiers, mixed origins, stable quotes and no adjacent repeats',()=>{
 let previous=new Set(),seen=new Set(),leagues=new Set();
 const first=Math.floor(PROGRESSION_START_MS/SHOP_ROTATION_MS);
 for(let i=0;i<168;i++){
  const slot=first+i,offers=worldShopPreview(cat,slot);
  assert.equal(offers.length,5);assert.equal(new Set(offers.map(p=>p.id)).size,5);
  for(const [tier,n] of MARKET_SLOTS)assert.equal(offers.filter(p=>p.rarity===tier).length,n);
  // Smaller slates need not include three leagues or a continental card every time.
  assert(!offers.some(p=>previous.has(p.id)));
  assert.deepEqual(offers,worldShopPreview(cat,slot));
  previous=new Set(offers.map(p=>p.id));
  for(const p of offers){seen.add(p.id);leagues.add(p.sourceLeague);}
 }
 assert(seen.size>300);assert.equal(leagues.size,10);
 const firstOffers=worldShopPreview(cat,first),owned=new Set(firstOffers.map(p=>p.id));
 const next=worldShopPreview(cat,first,owned);assert.equal(next.length,5);assert(!next.some(p=>owned.has(p.id)));
});
test('cross-league purchase is server-priced, persistent, legal in a lineup and not duplicated',()=>{
 let now=PROGRESSION_START_MS+1;
 while(!shopFor(cat,now).players.some(x=>x.sourceCountry!=='England'&&['GK','CB','CM','ST','RB','LB','LW','RW'].includes(x.position)))now+=SHOP_ROTATION_MS;
 const s=newCareer(account,cat,now),shop=shopFor(cat,now,s);
 assert.equal(shop.capacity,5);assert.equal(shop.players.length,5);assert(shop.players.every((p,i,a)=>i===0||a[i-1].price>=p.price));
 s.gold=30000;const p=shop.players.find(x=>x.sourceCountry!=='England'&&['GK','CB','CM','ST','RB','LB','LW','RW'].includes(x.position));
 assert(p);assert.equal(p.price,priceFor(p,true,true));
 const receipt=applyCommand(s,account,cat,{action:'buy-player',playerId:p.id,shopSlot:shop.slot,expectedPrice:p.price},now);
 assert.equal(s.gold,30000-p.price);assert.equal(receipt.players[0].id,p.id);assert(!shopFor(cat,now,s).players.some(x=>x.id===p.id));
 assert.deepEqual(shopFor(cat,now,s).players.map(x=>x.id),shop.players.filter(x=>x.id!==p.id).map(x=>x.id));
 assert.equal(shopFor(cat,shop.nextRefresh,s).players.length,5);
 assert.throws(()=>applyCommand(s,account,cat,{action:'buy-player',playerId:p.id,shopSlot:shop.slot,expectedPrice:p.price},now));
 applyCommand(s,account,cat,{action:'set-lineup',auto:true},now);
 const v=publicCareer(s,account,cat,now);assert(v.inventory.some(x=>x.id===p.id&&x.sourceLeague===p.sourceLeague));assert(v.lineup.includes(p.id));
 assert(createFixture(account,s,cat,s.active.slot).fixture.teams[0].players.some(x=>x.id===p.id));
});
test('expanded squad and division packs preserve ranges and unique ownership',()=>{
 const roles=FORMATIONS['4-3-3'].map(x=>x[0]),owned=[];let seed=58121;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
 let euro=0;
 for(let d=0;d<7;d++)for(const key of ['squad2','progress'+d]){
  const free=key.startsWith('progress'),offer=packOffer({freePacks:+free,freePackTypes:free?[key]:[]},d,key,!free,true,2000,true,true),pool=packPlayerPool(cat,offer,true);
  assert.equal(pool.length,2736);assert.equal(packPlayerPool(cat,offer,false).length,1656);
  for(let i=0;i<15;i++){
   assert(packOdds(offer,pool,owned).available);
   const cards=drawPack({...offer,focus:'auto'},pool,owned,roles,rng);
   assert.equal(cards.length,3);assert.equal(new Set(cards.map(x=>x.id)).size,3);
   for(const p of cards){assert(!owned.some(x=>x.id===p.id));if(['Base','Uncommon'].includes(p.rarity))assert(p.ovr>=offer.baseRange[0]&&p.ovr<=offer.baseRange[1]);if(p.rarity==='Rare')assert(p.ovr<=offer.rareMax);euro+=Number(p.id.startsWith('eu:'));}
   owned.push(...cards);
  }
 }
 assert(euro>50);
 assert.equal(packPlayerPool(cat,{key:'welcome'},true).length,1656);assert.equal(packPlayerPool(cat,{key:'elite2'},true).length,1656);
});
