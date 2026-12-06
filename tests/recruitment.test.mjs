import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import test from 'node:test';
import {newCareer,applyCommand,publicCareer,ROLES} from '../server/career.mjs';
import {drawPack,packOffer,PACKS,validatePackSelection} from '../server/pack-balance.mjs';
import {bestLineup,roleGroup,fitsRole,lineupProfile,packImprovement} from '../src/squad-tools.mjs';
const catalogue=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))).toString('utf8'));
const players=catalogue.clubs.flatMap(c=>c.players);
const account={id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',club:'Recruitment Test',abbreviation:'RCT'};
// Legacy recruitment offers are tested before the Premier-only shop change.
const now=Date.UTC(2026,11,4,19,0)+1000;
const rngFor=seed=>n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296);};
test('focused recruitment preserves tier, price and rarity odds',()=>{
 for(let stage=0;stage<=6;stage++){
  const offer=packOffer({freePacks:0},stage);
  assert.equal(offer.focusAllowed,stage<6);
  assert.equal(offer.price,[300,325,450,600,700,750,1000][stage]);
  assert.equal(Object.values(offer.hitOdds).reduce((a,b)=>a+b,0),100);
 }
 const s=newCareer(account,catalogue,now),offer=packOffer(s,0);
 for(let seed=1;seed<=40;seed++){
  const auto=drawPack({...offer,focus:'auto'},players,s.starters,ROLES,rngFor(seed));
  for(const focus of ['GK','DEF','MID','FWD']){
   const cards=drawPack({...offer,focus},players,s.starters,ROLES,rngFor(seed));
   assert.equal(cards.length,3);
   assert.equal(new Set(cards.map(p=>p.id)).size,3);
   assert.deepEqual(cards.map(p=>p.rarity),auto.map(p=>p.rarity));
   assert(cards.every(p=>p.rarity!=='Base'||(p.ovr>=50&&p.ovr<=57)));
  }
 }
});
test('recruitment considers the reserved featured player when filling the other slots',()=>{
 const roles=['GK','CB','CM'];
 const owned=roles.map((position,i)=>({id:'owned'+i,position,ovr:50,rarity:'Base'}));
 const pool=[{id:'keeper57',position:'GK',ovr:57,rarity:'Base'},{id:'keeper56',position:'GK',ovr:56,rarity:'Base'},{id:'def54',position:'CB',ovr:54,rarity:'Base'},{id:'mid54',position:'CM',ovr:54,rarity:'Base'}];
 const offer={...packOffer({freePacks:0},0),focus:'GK'};
 const cards=drawPack(offer,pool,owned,roles,n=>n===10000?9999:0);
 assert.equal(cards.at(-1).id,'keeper57');
 assert.equal(cards.filter(p=>p.position==='GK').length,1);
 assert.equal(packImprovement(owned,cards,roles).newStarters,3);
});
test('focus prioritises selected group before another equally eligible group',()=>{
 const roles=['GK','CB','CM','ST'];
 const owned=roles.map((position,i)=>({id:'o'+i,position,ovr:50,rarity:'Base'}));
 const pool=roles.map((position,i)=>({id:'p'+i,position,ovr:57,rarity:'Base'}));
 for(const focus of ['GK','DEF','MID','FWD']){
  const offer={...packOffer({freePacks:0},0),focus};
  const cards=drawPack(offer,pool,owned,roles,n=>n===10000?9999:0);
  assert.equal(roleGroup(cards.at(-1).position),focus);
 }
});
test('pack feedback measures best legal XI without changing the saved lineup',()=>{
 const s=newCareer(account,catalogue,now);s.gold=300;
 const lineup=[...s.lineup];
 const before=lineupProfile(s.starters,ROLES);
 const receipt=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'recruit0',expectedPrice:300,focus:'DEF'},now,{rng:rngFor(13)});
 const v=publicCareer(s,account,catalogue,now),after=lineupProfile(v.inventory,ROLES);
 assert.equal(receipt.focus,'DEF');assert.equal(receipt.upgrade.before,before.ovr);assert.equal(receipt.upgrade.after,after.ovr);
 assert(receipt.upgrade.delta>0);assert(receipt.upgrade.newStarters>0);assert.deepEqual(s.lineup,lineup);assert.equal(s.gold,0);
 assert.equal(new Set(bestLineup(v.inventory,ROLES)).size,11);
});
test('invalid focus and stale quotes cannot spend gold or free packs',()=>{
 const s=newCareer(account,catalogue,now);s.gold=6000;
 for(const body of [{focus:'invalid'},{packKey:'welcome',expectedPrice:1},{packKey:'welcome',expectedPrice:0,focus:'GK'},{packKey:'recruit0',expectedPrice:0}]){
  assert.throws(()=>applyCommand(s,account,catalogue,{action:'open-pack',...body},now),e=>[400,409].includes(e.status));
  assert.equal(s.gold,6000);assert.equal(s.ownedIds.length,0);assert.equal(s.freePacks,0);assert.equal(s.rewards.find(r=>r.id==='welcome').claimed,false);
 }
 applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},now);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'open-pack',packKey:'welcome',expectedPrice:0,focus:'GK'},now),e=>e.status===409);
 assert.equal(s.freePacks,10);assert.equal(s.ownedIds.length,0);
 assert.throws(()=>validatePackSelection(packOffer({freePacks:0},6),{focus:'DEF'}),e=>e.status===409);
});
test('all ten welcome packs retain position coverage and fixed card identities',()=>{
 const s=newCareer(account,catalogue,now);
 applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},now);
 const rng=rngFor(2177);
 for(let i=0;i<10;i++){
  const r=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'welcome',expectedPrice:0,focus:'auto'},now,{rng});
  assert.equal(r.spent,0);assert.equal(r.players.length,3);
 }
 assert.equal(s.ownedIds.length,30);assert.equal(new Set(s.ownedIds).size,30);assert.equal(s.freePacks,0);
 const v=publicCareer(s,account,catalogue,now),xi=bestLineup(v.inventory,ROLES);
 assert(xi.every(id=>s.ownedIds.includes(id)));assert(xi.every((id,i)=>fitsRole(v.inventory.find(p=>p.id===id),ROLES[i])));
});

test('effective slot and pack odds match reserved rarity and depleted fallback',async()=>{
 const {packOdds}=await import('../server/pack-balance.mjs');
 const players=catalogue.clubs.flatMap(club=>club.players);
 const offer=packOffer({freePacks:0},6);
 const full=packOdds(offer,players,[]);
 assert.deepEqual(full.slots[0],{base:75,rare:25,super:0,diamond:0});
 assert.deepEqual(full.slots[2],{base:0,rare:74,super:20,diamond:6});
 assert.equal(full.atLeastOne.rare,85.375);
 const noElite=packOdds(offer,players,players.filter(p=>['Diamond','Super'].includes(p.rarity)));
 assert.equal(noElite.atLeastOne.rare,100);
 assert.equal(noElite.atLeastOne.diamond,0);
 const tiny=players.filter(p=>['Base','Uncommon'].includes(p.rarity)).slice(0,3);
 const truncated=packOdds(offer,tiny,[]);
 assert.deepEqual(truncated.slots.map(o=>o.base),[100,100,100]);
 assert.equal(packOdds(offer,tiny,tiny.slice(0,1)).available,false);
});

test('two packs are on sale and buying one never spends a free pack',()=>{
 const s=newCareer(account,catalogue,now);s.gold=2000;applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},now);s.freePacks=1;s.freePackTypes=['welcome'];s.welcomePacksRemaining=1;
 const v=publicCareer(s,account,catalogue,now);
 assert.deepEqual(v.packs.map(p=>p.key),['recruit0','standard']);
 assert.deepEqual(v.packs.map(p=>p.price),[300,1000]);
 assert(v.packs.every(p=>!p.free&&p.odds.available));
 for(const offer of [...v.packs,v.pack]){
  assert.deepEqual(Object.keys(offer.odds),['available']);
  assert(!Object.hasOwn(offer,'hitOdds'));
  assert(!Object.hasOwn(offer,'secondaryRarePct'));
 }
 assert.equal(v.pack.free,true);
 const r=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'standard',expectedPrice:1000,paid:true},now,{rng:rngFor(5)});
 assert.equal(r.spent,1000);assert.equal(r.players.length,3);assert.equal(s.gold,1000);assert.equal(s.freePacks,1);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'open-pack',packKey:'recruit3',expectedPrice:600,paid:true},now),/Pack changed/);
 const free=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'welcome',expectedPrice:0},now,{rng:rngFor(6)});
 assert.equal(free.free,true);assert.equal(s.freePacks,0);assert.equal(s.gold,1000);
});
