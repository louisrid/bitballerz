import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {ECONOMY_V10_START_MS,V10_MATCH_EARNINGS,V10_STORAGE,V10_PROMOTION_TARGETS,V10_SQUAD_RECIPES,V10_OBJECTIVE_LEVELS,V10_PROMOTION_GOLD} from '../server/economy-balance.mjs';
import {newCareer,createFixture,settleDue,publicCareer,applyCommand,shopFor,matchReward,matchGoldStorage,priceFor,DIVISIONS,ROLES,RULES} from '../server/career.mjs';
import {packOffer,packOdds,drawPack,rewardPackKey} from '../server/pack-balance.mjs';
import {unlockObjectives,objectivesView} from '../server/objectives.mjs';
import {seasonView,settleSeason} from '../server/seasons.mjs';
const catalogue=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const all=catalogue.clubs.flatMap(c=>c.players),account={id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',club:'Economy audit',abbreviation:'ECO',complete:true},now=ECONOMY_V10_START_MS,ms=RULES.slotMs;
const rng=seed=>n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
const make=()=>newCareer(account,catalogue,now);
const almost=(a,b)=>assert(Math.abs(a-b)<.0001,`${a} != ${b}`);
test('new fixtures pin division earnings and 20000 storage; old recipes and stored balances survive',()=>{
 assert.equal(V10_STORAGE,20000);
 const s=make(),active=s.active;assert.equal(active.economyRevision,9);assert.equal(matchGoldStorage(active),20000);
 for(let i=0;i<7;i++){
  s.journey.stage=Math.min(3,i);s.divisionIndex=i;s.eloMilli=DIVISIONS[i].min+5000;
  const fixture=createFixture(account,s,catalogue,active.slot);
  assert.deepEqual(fixture.earnings,V10_MATCH_EARNINGS[i]);
  assert.equal(matchReward([2,1],fixture),V10_MATCH_EARNINGS[i][0]+16);
  assert.equal(matchReward([1,1],fixture),V10_MATCH_EARNINGS[i][1]+8);
  assert.equal(matchReward([0,1],fixture),V10_MATCH_EARNINGS[i][2]);
  assert.equal(matchReward([9,0],fixture),V10_MATCH_EARNINGS[i][0]+32);
 }
 assert.equal(matchReward([2,1],{economyRevision:8,earnings:[80,40,20]}),104);
 assert.equal(matchGoldStorage({economyRevision:8}),1000);
 const cap=make();cap.claimableGold=V10_STORAGE-5;
 const entries=settleDue(cap,account,catalogue,(cap.active.slot+1)*ms,{simulate:()=>({score:[5,0]})});
 assert.equal(entries[0].gold,5);assert.equal(cap.claimableGold,V10_STORAGE);assert.equal(publicCareer(cap,account,catalogue,cap.active.slot*ms).goldStorage,V10_STORAGE);
 const full=make();full.claimableGold=V10_STORAGE+1000;settleDue(full,account,catalogue,(full.active.slot+1)*ms,{simulate:()=>({score:[5,0]})});assert.equal(full.claimableGold,V10_STORAGE+1000);
});
test('market retains premium cards, adds affordable players, price tiers increase and refresh is free',()=>{
 const s=make(),v=publicCareer(s,account,catalogue,now);
 assert.equal(v.shop.players.length,15);assert.equal(v.shop.manualRefresh,false);
 for(const [rarity,count] of [['Diamond',1],['Super',4],['Rare',4],['Uncommon',3],['Base',3]])assert.equal(v.shop.players.filter(p=>p.rarity===rarity).length,count);
 const ordered=['Base','Uncommon','Rare','Super','Diamond'].map(r=>all.filter(p=>p.rarity===r).map(p=>priceFor(p,true,true)));
 for(let i=1;i<ordered.length;i++)assert(Math.min(...ordered[i])>Math.max(...ordered[i-1]));
 assert.equal(Math.min(...ordered[4]),8500);
 assert.deepEqual(v.packs.map(p=>[p.key,p.price]),[['squad2',450],['elite2',1600]]);
 assert.equal(shopFor(catalogue,v.shop.nextRefresh-1,s).slot,v.shop.slot);
 assert.notEqual(shopFor(catalogue,v.shop.nextRefresh,s).slot,v.shop.slot);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'refresh-shop',shopSlot:v.shop.slot,expectedPrice:0},now),/refreshes free/);
});
test('all seven division packs and paid packs respect ranges, odds, unique ownership and exact prices',()=>{
 const random=rng(73121),owned=[];
 for(let division=0;division<7;division++){
  const reward=rewardPackKey(division,true);
  for(const key of [reward,'squad2','elite2']){
   const free=key===reward,o=packOffer({freePacks:free?1:0,freePackTypes:free?[key]:[]},division,key,!free,true,2000,true,true);
   assert.equal(o.key,key);assert(o.strictRange);
   assert.equal(o.price,free?0:key==='squad2'?V10_SQUAD_RECIPES[division].price:1600);
   almost(Object.values(o.hitOdds).reduce((a,b)=>a+b,0),100);
   const odds=packOdds(o,all,[]);
   assert(odds.available);
   for(const slot of odds.slots)almost(Object.values(slot).reduce((a,b)=>a+b,0),100);
   const n=free?20:4;
   for(let i=0;i<n;i++){
    const odds=packOdds(o,all,owned);
    const cards=drawPack({...o,focus:'auto'},all,owned,ROLES,random);
    if(!odds.available){assert.equal(cards.length,0);continue;}
    assert.equal(cards.length,3);assert.equal(new Set(cards.map(p=>p.id)).size,3);
    for(const card of cards){
     assert(!owned.some(p=>p.id===card.id));
     if(['Base','Uncommon'].includes(card.rarity))assert(card.ovr>=o.baseRange[0]&&card.ovr<=o.baseRange[1]);
     if(card.rarity==='Rare')assert(card.ovr<=o.rareMax);
    }
    owned.push(...cards);
   }
   const exhausted=all.filter(p=>['Base','Uncommon'].includes(p.rarity)&&p.ovr>=o.baseRange[0]&&p.ovr<=o.baseRange[1]);
   assert.equal(packOdds(o,all,exhausted).available,false);assert.deepEqual(drawPack(o,all,exhausted,ROLES,random),[]);
  }
 }
 assert.equal(new Set(owned.map(p=>p.id)).size,owned.length);
});
test('promotion claims preserve 20 packs, do not double-award, and objectives preserve previous claims',()=>{
 const s=make();
 for(let i=0;i<10;i++)settleDue(s,account,catalogue,(s.active.slot+1)*ms,{simulate:()=>({score:[2,1]})});
 const reward=s.rewards.find(r=>r.id==='promotion:1');
 assert.equal(reward.packs,20);assert.equal(reward.gold,V10_PROMOTION_GOLD[1]);assert.equal(reward.packType,'progress1');
 const claimAt=s.active.kickoffMs;
 const receipt=applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:reward.id},claimAt);
 assert.equal(receipt.packs,20);assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:reward.id},claimAt),/already claimed/);
 const old={id:'wins:50',title:'50 wins',gold:1000,packs:3,packType:'division1',claimed:true};s.rewards.push(old);s.stats.won=2000;s.stats.goalsFor=4000;
 unlockObjectives(s,1,true);unlockObjectives(s,1,true);
 assert.deepEqual(s.rewards.filter(r=>r.id===old.id),[old]);
 assert.equal(s.rewards.filter(r=>r.id==='wins:2000').length,1);
 assert.equal(objectivesView(s,true).find(o=>o.key==='wins').next.target,4000);
 assert.equal(s.rewards.find(r=>r.id==='wins:2000').gold,V10_OBJECTIVE_LEVELS.wins.find(x=>x[0]===2000)[1]);
});
test('promotion uses the revised quality and rolling form, not a random chance',()=>{
 for(const [tier,t] of Object.entries(V10_PROMOTION_TARGETS)){
  const i=Number(tier),s={divisionIndex:i,eloMilli:DIVISIONS[i].min,active:{economyRevision:9},season:{number:1,startSlot:1,played:t.matches-1,won:11,drawn:0,form:Array(19).fill(3),closingQuality:[t.quality-1,t.quality-1,t.quality-1,t.quality-1],lastSlot:t.matches-1}};
  const active={slot:t.matches,economyRevision:9,division:DIVISIONS[i].name,lineupStrength:{quality:t.quality-1}};
  assert.equal(seasonView(s,DIVISIONS,{quality:t.quality-1}).requiredQuality,t.quality);
  assert.equal(settleSeason(s,DIVISIONS,active,[2,0],0),null);
  for(let k=1;k<=5&&s.divisionIndex===i;k++)settleSeason(s,DIVISIONS,{...active,slot:t.matches+k,lineupStrength:{quality:t.quality}},[2,0],0);
  assert.equal(s.divisionIndex,i+1);
 }
});
