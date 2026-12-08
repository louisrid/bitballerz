import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {newCareer,createFixture,publicCareer,applyCommand,settleDue,DIVISIONS,RULES,matchGoldStorage,matchReward} from '../server/career.mjs';
import {PROGRESSION_START_MS,DIVISION_RULES,DIVISION_STRENGTH,DIVISION_POINTS,CAREER_PROMOTION_TARGETS,CAREER_STORAGE,CAREER_EARNINGS,STARTER_QUALITY,SUPPLY_INTERVAL_MS,opponentTarget,divisionOpponentIndex} from '../server/progression-balance.mjs';
import {supplyOffer,claimSupply} from '../server/wave-rewards.mjs';
import {settleSeason,seasonView} from '../server/seasons.mjs';
import {hash32} from '../src/preview-fixtures.mjs';
import {RUNNING_PASS_START_MS} from '../src/vendor/match-sim/dist/schedule.js';
const cat=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const account={id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',club:'Ladder audit',abbreviation:'AUD',complete:true};
const now=PROGRESSION_START_MS,slot=now/RULES.slotMs;
test('fixed full division opponent cycle is independent of squad and Elo',()=>{
 for(const count of [12,20,24])for(let cycle=0;cycle<3;cycle++)assert.equal(new Set(Array.from({length:count},(_,i)=>divisionOpponentIndex(cycle*count+i,count,'audit',hash32))).size,count);
 const s=newCareer(account,cat,now);s.journey.stage=3;s.divisionIndex=6;s.eloMilli=1600000;
 const a=createFixture(account,s,cat,slot);s.eloMilli=1799000;
 const b=createFixture(account,s,cat,slot);assert.equal(a.fixture.teams[1].id,b.fixture.teams[1].id);assert.deepEqual(a.fixture.teams[1].players,b.fixture.teams[1].players);assert.equal(a.difficultyRevision,1);
 assert.equal(createFixture(account,s,cat,slot-1).difficultyRevision,undefined);
 const teams=cat.clubs.filter(c=>c.division==='Premier League'),games=[];
 s.season={number:1,played:0};
 for(let i=0;i<teams.length;i++){s.season.played=i;games.push(createFixture(account,s,cat,slot+i))}
 assert.equal(new Set(games.map(g=>g.fixture.teams[1].id)).size,teams.length);
 assert(Math.min(...games.map(g=>g.opponentOvr))>=85.5);
 assert(Math.max(...games.map(g=>g.opponentOvr))>=93.5);
 assert(games.some(g=>g.fixture.teams[1].players.some(p=>p.ovr>92)));
 for(let d=0;d<7;d++){assert.equal(opponentTarget(d,0,12),DIVISION_STRENGTH[d][0]);assert.equal(opponentTarget(d,11,12),DIVISION_STRENGTH[d][1]);}
});
test('bank and match earnings are versioned; old balances cannot be erased',()=>{
 const s=newCareer(account,cat,now);
 // V199: new fixtures in every division share the 20000 match-gem store;
 // a fixture created before V199 keeps the store recorded on it.
 assert.equal(matchGoldStorage(s.active),20000);s.active.goldStorage=CAREER_STORAGE[0];assert.equal(matchGoldStorage(s.active),CAREER_STORAGE[0]);assert.equal(matchReward([4,1],s.active),CAREER_EARNINGS[0][0]+20);
 s.claimableGold=2500;settleDue(s,account,cat,(s.active.slot+1)*RULES.slotMs,{simulate:()=>({score:[3,0]})});assert.equal(s.claimableGold,2500);
 const gold=s.gold;const receipt=applyCommand(s,account,cat,{action:'claim-gold',expectedRevision:s.goldClaimRevision},s.active.kickoffMs);assert.equal(receipt.gold,2500);assert.equal(s.gold,gold+2500);
});
test('supply drops are server-timed, cannot be double claimed, and do not stack offline',()=>{
 const s=newCareer(account,cat,now),o=supplyOffer(s,now,0),gold=s.gold;
 assert(o.available);assert.equal(claimSupply(s,now,0,o.revision).gold,100);assert.equal(s.gold,gold+100);
 assert.throws(()=>claimSupply(s,now,0,o.revision),/not ready/);
 assert.equal(supplyOffer(s,now+SUPPLY_INTERVAL_MS-1,0).available,false);
 assert.equal(supplyOffer(s,now+SUPPLY_INTERVAL_MS,0).available,true);
 assert.equal(claimSupply(s,now+3*SUPPLY_INTERVAL_MS,0,1).gold,100);assert.equal(s.gold,gold+200);
 assert.equal(supplyOffer(s,now+3*SUPPLY_INTERVAL_MS,0).available,false);
});
test('starter promotion requires earned points, recent wins and real squad quality',()=>{
 const s=newCareer(account,cat,now);
 for(let i=0;i<10;i++)settleDue(s,account,cat,(s.active.slot+1)*RULES.slotMs,{simulate:()=>({score:[3,0]})});
 assert.equal(s.journey.stage,0);
 const view=publicCareer(s,account,cat,s.active.kickoffMs);
 assert.equal(view.journey.promotion.requirements.find(r=>r.key==='divisionPoints').target,DIVISION_POINTS[0]);
 assert.equal(view.journey.promotion.requirements.find(r=>r.key==='quality').target,STARTER_QUALITY[0]);
 assert.equal(view.journey.promotion.ready,false);
});
test('upper division promotion cannot be rushed through a short winning streak',()=>{
 for(const [k,t] of Object.entries(CAREER_PROMOTION_TARGETS)){
  const i=Number(k),s={divisionIndex:i,eloMilli:DIVISIONS[i].min,active:{economyRevision:9,difficultyRevision:1},season:{number:1,startSlot:1,played:20,won:20,drawn:0,form:Array(20).fill(3),closingQuality:Array(5).fill(t.quality),lastSlot:20}};
  const active={slot:21,economyRevision:9,difficultyRevision:1,division:DIVISIONS[i].name,lineupStrength:{quality:t.quality}};
  assert.equal(settleSeason(s,DIVISIONS,active,[2,0],0),null);
  assert.equal(seasonView(s,DIVISIONS,{quality:t.quality}).promotion.requirements.find(r=>r.key==='divisionPoints').target,t.totalPoints);
  s.season.won=Math.ceil(t.totalPoints/3)-1;s.season.played=s.season.won;s.season.lastSlot=s.season.played;
  settleSeason(s,DIVISIONS,{...active,slot:s.season.lastSlot+1},[2,0],0);
  assert.equal(s.divisionIndex,i+1);
 }
});
test('all-winning minimum is over six days, before any squad gates or losses',()=>assert(DIVISION_POINTS.reduce((n,x)=>n+x,0)/3*RULES.slotMs>6*86400000));

test('all current division values derive from a single ordered rulebook',()=>{
 assert.deepEqual(DIVISION_RULES.map(d=>d.name),DIVISIONS.map(d=>d.name));
 for(let i=0;i<7;i++){const r=DIVISION_RULES[i];assert.equal(r.bank,CAREER_STORAGE[i]);assert.deepEqual(r.earnings,CAREER_EARNINGS[i]);assert.deepEqual(r.opponents,DIVISION_STRENGTH[i]);if(i<6)assert.equal(r.promotion.totalPoints,DIVISION_POINTS[i]);}
});
test('new club: welcome recruitment, legal XI, points promotion, bank and one-time claim work together',()=>{
 const s=newCareer(account,cat,now-1),at=now-1;
 assert.equal(s.divisionIndex,0);
 applyCommand(s,account,cat,{action:'claim-reward',rewardId:'welcome'},at);
 let seed=12871;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 for(let i=0;i<10;i++)applyCommand(s,account,cat,{action:'open-pack',packKey:'welcome',expectedPrice:0},at,{rng});
 applyCommand(s,account,cat,{action:'set-lineup',auto:true},at);
 assert(s.active.lineupStrength.quality>=STARTER_QUALITY[0]);
 for(let i=0;i<10;i++)settleDue(s,account,cat,(s.active.slot+1)*RULES.slotMs,{simulate:()=>({score:[2,1]})});
 assert.equal(s.journey.stage,1);assert.equal(s.divisionIndex,1);assert.equal(s.divisionTable.rows[0].points,0);
 const v=publicCareer(s,account,cat,s.active.kickoffMs);
 assert.equal(v.division,DIVISIONS[1].name);assert.equal(v.journey.promotion.requirements.find(r=>r.key==='divisionPoints').value,0);
 assert.equal(v.journey.promotion.requirements.find(r=>r.key==='divisionPoints').target,DIVISION_POINTS[1]);
 const reward=s.rewards.find(r=>r.id==='promotion:1');assert.equal(reward.packs,20);
 const claimAt=s.active.kickoffMs;
 const before=s.gold;
 applyCommand(s,account,cat,{action:'claim-reward',rewardId:reward.id},claimAt);
 assert.equal(s.gold,before+reward.gold);assert(s.freePackTypes.filter(x=>x==='progress1').length>=20);
 assert.throws(()=>applyCommand(s,account,cat,{action:'claim-reward',rewardId:reward.id},claimAt),/already claimed/);
 const pendingAt=claimAt+RULES.slotMs;
 assert.throws(()=>applyCommand(s,account,cat,{action:'claim-gold',expectedRevision:s.goldClaimRevision},pendingAt),/settling missed matches/);
 settleDue(s,account,cat,pendingAt,{simulate:()=>({score:[2,1]})});
 const bank=s.claimableGold;const cash=applyCommand(s,account,cat,{action:'claim-gold',expectedRevision:s.goldClaimRevision},pendingAt);
 assert.equal(cash.gold,bank);assert.equal(s.claimableGold,0);
 const supply=supplyOffer(s,pendingAt,1);
 assert.equal(applyCommand(s,account,cat,{action:'claim-supply',expectedRevision:supply.revision},pendingAt).gold,DIVISION_RULES[1].supplyGold);
});

test('new starter fixtures use the advertised opponent ladder and historical assessment is retained',()=>{
 const nextSlot=RUNNING_PASS_START_MS/RULES.slotMs;
 const state=newCareer(account,cat,RUNNING_PASS_START_MS);
 const legacy=createFixture(account,state,cat,nextSlot-1);
 assert(legacy.opponentOvr>DIVISION_STRENGTH[0][1]);
 assert.equal(legacy.fixture.gameplayRevision,6);
 const fixtures=Array.from({length:12},(_,i)=>{
  state.divisionTable.rows[0].played=i;
  return createFixture(account,state,cat,nextSlot+i);
 });
 assert.equal(new Set(fixtures.map(f=>f.fixture.teams[1].id)).size,12);
 for(const f of fixtures){
  assert.equal(f.fixture.gameplayRevision,7);
  assert(f.opponentOvr>=47&&f.opponentOvr<=56);
 }
});
