import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {newCareer,DIVISIONS,createFixture,publicCareer} from '../server/career.mjs';
import {applyRequestedRebalance,replacementSquad,accountGoldTarget,REBALANCE_ISSUED_MS,REBALANCE_ID} from '../server/account-rebalance.mjs';
import {DIVISION_RULES,normalGoldReserve,rebuildSquadRating} from '../server/progression-balance.mjs';
import {recruitmentPlayers} from '../server/world-market.mjs';
import {cardPosition} from '../src/squad-tools.mjs';
import {FORMATIONS} from '../src/vendor/match-sim/integration/index.mjs';
const cat=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const now=REBALANCE_ISSUED_MS,a=name=>({id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',username:name,club:name,abbreviation:'AUD',complete:true});
function make(account,d){const s=newCareer(account,cat,now-1);s.journey.stage=Math.min(3,d);s.divisionIndex=d;s.eloMilli=DIVISIONS[d].min+5000;s.active=createFixture(account,s,cat,s.active.slot);s.gold=200000;return s;}
const transaction=(allowed=true)=>{const receipts=new Map();return {receipts,receipt:async id=>receipts.get(id),authorisedRebalanceTarget:async()=>allowed,addReceipt:async(id,action,receipt)=>receipts.set(id,{action,receipt})};};
test('all seven replacement squads are legal and gold reflects division',()=>{
 for(let d=0;d<7;d++){const s=make(a('louis'),d);s.ownedIds=recruitmentPlayers(cat).slice(0,120).map(p=>p.id);
 const old=new Set([...s.ownedIds,...s.starters.map(p=>p.id)]),r=replacementSquad(s,cat,d);
 assert.equal(r.players.length,18);assert.equal(new Set(r.players.map(p=>p.id)).size,18);assert(!r.players.some(p=>old.has(p.id)));assert(Math.abs(r.ovr-rebuildSquadRating(d))<=4);
 for(let i=0;i<11;i++)assert.equal(cardPosition(r.players[i]),FORMATIONS['4-3-3'][i][0]);
 assert.equal(accountGoldTarget(d,'louis')%5000,0);assert(Math.abs(accountGoldTarget(d,'louis')-normalGoldReserve(d)*10)<=2500);
 assert(Math.abs(accountGoldTarget(d,'mxi')-normalGoldReserve(d)-500)<=250);
 }
});
test('Louis gets one replacement squad, preserves history, and retains division',async()=>{
 const account=a('louis'),s=make(account,4),old=s.starters[0],tx=transaction();s.performance.players[old.id]={appearances:10,saves:24,cleanSheets:4};s.stats.played=123;s.stats.won=60;
 s.rewards.push({id:'promotion:4',claimed:true,gold:750,packs:20});const stats=structuredClone(s.stats),elo=s.eloMilli;
 assert(await applyRequestedRebalance(s,tx,account,cat,now));assert.equal(s.gold,accountGoldTarget(4,'louis'));assert.equal(s.divisionIndex,4);assert.equal(s.eloMilli,elo);assert.deepEqual(s.stats,stats);
 const v=publicCareer(s,account,cat,now);assert.equal(v.inventory.length,18);assert(!v.inventory.some(p=>p.id===old.id));assert.equal(v.history.leaders.find(r=>r.key==='saves').player.name,old.name);
 assert(s.rewards.find(r=>r.id==='promotion:4').claimed);assert(tx.receipts.has(REBALANCE_ID));assert.equal(await applyRequestedRebalance(s,tx,account,cat,now),null);
});
test('mxi keeps his squad; ambiguous, other and new accounts cannot receive the adjustment',async()=>{
 const account=a('mxi'),s=make(account,2),lineup=[...s.lineup],starters=structuredClone(s.starters),ids=[...s.ownedIds],tx=transaction();
 assert.equal(await applyRequestedRebalance(s,transaction(false),account,cat,now),null);assert.equal(s.gold,200000);
 assert(await applyRequestedRebalance(s,tx,account,cat,now));assert.equal(s.gold,accountGoldTarget(2,'mxi'));assert.deepEqual(s.lineup,lineup);assert.deepEqual(s.starters,starters);assert.deepEqual(s.ownedIds,ids);
 assert.equal(await applyRequestedRebalance(s,tx,account,cat,now),null);
 const other=a('other');assert.equal(await applyRequestedRebalance(make(other,2),transaction(),other,cat,now),null);
 const newer=make(account,2);newer.createdAt=now+1;assert.equal(await applyRequestedRebalance(newer,transaction(),account,cat,now+1),null);
});
