import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {attachRecruitmentCatalogue,loadRecruitmentCatalogue} from '../src/vendor/match-sim/catalogue/recruitment.mjs';
import {recruitmentPlayers,packPlayerPool,worldShopPreview,legacyRecruitmentPlayers} from '../server/world-market.mjs';
import {newCareer,applyCommand,publicCareer,shopFor,ROLES,createFixture,fictionalRoster,repairLineup,DIVISIONS,RULES,pendingMatches,settleDue} from '../server/career.mjs';
import {bestLineup} from '../src/squad-tools.mjs';
const cat=attachRecruitmentCatalogue(JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url)))));
const {players,revision}=loadRecruitmentCatalogue();
const account={id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',club:'Reference test',abbreviation:'REF',complete:true};
const now=Date.UTC(2026,11,7,0,20);
test('bounded active reference catalogue and every new pack and market use the same IDs',()=>{
 assert.equal(players.length,1000);assert.equal(new Set(players.map(p=>p.id)).size,1000);assert.equal(new Set(players.map(p=>p.sourceLeague)).size,10);
 assert.equal(recruitmentPlayers(cat),players);
 for(const key of ['welcome40','welcome','standard','elite2','progress0','squad2'])for(const world of [true,false])assert.equal(packPlayerPool(cat,{key},world),players);
 assert.equal(worldShopPreview(cat,100).length,5);assert(worldShopPreview(cat,100).every(p=>p.id.startsWith('fc27:')));
});
test('new welcome pack produces 40 unique real-reference cards and two legal XIs',()=>{
 const s=newCareer(account,cat,now);
 let seed=13;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 const receipt=applyCommand(s,account,cat,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},now,{rng});
 assert.equal(receipt.players.length,40);assert.equal(new Set(receipt.players.map(p=>p.id)).size,40);
 assert(receipt.players.every(p=>p.id.startsWith('fc27:')));const xi=bestLineup(receipt.players,ROLES);assert(xi);assert(bestLineup(receipt.players.filter(p=>!xi.includes(p.id)),ROLES));
});
test('legacy owned ID is replaced by a natural-position reference and old shop refreshes',()=>{
 const s=newCareer(account,cat,now),legacy=legacyRecruitmentPlayers(cat)[0];
 s.ownedIds.push(legacy.id);s.worldMarket={slot:Math.floor(now/7200000),ids:[legacy.id]};
 const v=publicCareer(s,account,cat,now);assert.equal(v.inventory.length,1);assert(v.inventory[0].id.startsWith('fc27:'));assert.equal(v.inventory[0].position,legacy.primaryPosition??legacy.position);assert.equal(s.worldMarket.revision,revision);
 const shop=shopFor(cat,now,s);assert.equal(shop.poolSize,1000);assert(shop.players.every(p=>p.id.startsWith('fc27:')));
});

test('old generated starters are replaced with real cards in the same natural roles without resetting career',()=>{
 const s=newCareer(account,cat,now);const old=fictionalRoster('old-generated',61);
 s.starters=old;s.lineup=old.slice(0,11).map(p=>p.id);s.awaitingXI=false;
 s.gold=12345;s.stats.played=23;
 repairLineup(s,cat);
 const byId=new Map(players.map(p=>[p.id,p]));
 assert.equal(s.ownedIds.length,18);assert.equal(s.starters.length,0);assert.equal(new Set(s.ownedIds).size,18);
 assert(s.lineup.every((id,i)=>byId.get(id)?.position===ROLES[i]));
 assert.equal(s.gold,12345);assert.equal(s.stats.played,23);
 const oldIds=[...s.ownedIds];repairLineup(s,cat);assert.deepEqual(s.ownedIds,oldIds);
});
test('all 92 club templates and every career division use only reference-player identities and natural positions',()=>{
 const ids=new Set(players.map(p=>p.id)),byId=new Map(players.map(p=>[p.id,p]));
 assert.equal(cat.clubs.length,92);
 for(const club of cat.clubs){
  assert.equal(club.players.filter(p=>p.squadRole==='starter').length,11);
  assert.equal(new Set(club.players.map(p=>p.id)).size,club.players.length);
  for(const p of club.players){assert(ids.has(p.id));assert.equal(p.position,byId.get(p.id).position);}
 }
 const s=newCareer(account,cat,now);const old=fictionalRoster('old-generated',61);s.starters=old;s.lineup=old.slice(0,11).map(p=>p.id);s.awaitingXI=false;repairLineup(s,cat);
 for(let i=0;i<DIVISIONS.length;i++){
  s.divisionIndex=i;
  const active=createFixture(account,s,cat,Math.ceil(now/180000));
  for(const team of active.fixture.teams){assert.equal(new Set(team.players.map(p=>p.id)).size,11);for(const p of team.players){assert(ids.has(p.id));assert.equal(p.role,byId.get(p.id).position);}}
 }
});

test('a complete best XI starts the new career without another button, partial XI does not',()=>{
 const s=newCareer(account,cat,now);
 const partial=applyCommand(s,account,cat,{action:'set-lineup',auto:true,startWhenReady:true},now);
 assert.equal(partial.type,'lineup');assert.equal(s.awaitingXI,true);assert.equal(s.active,null);
 let seed=13;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 applyCommand(s,account,cat,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},now,{rng});
 const started=applyCommand(s,account,cat,{action:'set-lineup',auto:true,startWhenReady:true},now);
 assert.equal(started.type,'career-start');assert.equal(s.awaitingXI,false);assert(s.active);assert.equal(s.lineup.filter(Boolean).length,11);assert.equal(s.stats.played,0);
 assert.equal(applyCommand(s,account,cat,{action:'sync',startWhenReady:true},now),null);
});
test('a previously saved complete XI starts on next opted-in sync',()=>{
 const s=newCareer(account,cat,now);let seed=13;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 applyCommand(s,account,cat,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},now,{rng});
 applyCommand(s,account,cat,{action:'set-lineup',auto:true},now);assert.equal(s.awaitingXI,true);
 assert.equal(applyCommand(s,account,cat,{action:'sync',startWhenReady:true},now).type,'career-start');
 assert.equal(s.awaitingXI,false);assert(s.active);
});

test('first kickoff is immediate off the global boundary and subsequent matches last three minutes',()=>{
 const start=now+45000,s=newCareer(account,cat,start);
 let seed=13;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 applyCommand(s,account,cat,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},start,{rng});
 applyCommand(s,account,cat,{action:'set-lineup',auto:true,startWhenReady:true},start);
 assert.equal(s.active.kickoffMs,start);assert.equal(pendingMatches(s,start),0);
 assert.equal(pendingMatches(s,start+RULES.slotMs-1),0);
 assert.equal(settleDue(s,account,cat,start+RULES.slotMs-1).length,0);
 assert.equal(pendingMatches(s,start+RULES.slotMs),1);
 const records=settleDue(s,account,cat,start+RULES.slotMs);
 assert.equal(records.length,1);assert.equal(s.active.kickoffMs,start+RULES.slotMs);
 assert.equal(pendingMatches(s,start+2*RULES.slotMs-1),0);
 assert.equal(pendingMatches(s,start+2*RULES.slotMs),1);
});
