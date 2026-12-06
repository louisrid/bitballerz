import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {newCareer,publicCareer,RULES,pendingMatches} from '../server/career.mjs';
import {createCareerHandler} from '../server/career-handler.mjs';
import {MemoryCareerStore} from './store.mjs';
import {randomUUID} from 'node:crypto';
const migration=readFileSync(new URL('../netlify/database/migrations/20261206231000_louis_career_reset.sql',import.meta.url),'utf8');
const catalogue=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const a={id:'00000000-0000-4000-8000-000000000000',username:'louis',club:'Louis FC',abbreviation:'LFC',complete:true};
const now=Date.parse('2026-12-06T23:10:00Z');
const restoredTemplate=()=>{
 const s=JSON.parse(migration.match(/\$fresh\$(.*?)\$fresh\$::jsonb/s)[1]);
 s.accountId=a.id;s.createdAt=now;s.careerResetAt=now;s.lastSettledSlot=Math.floor(now/RULES.slotMs)-1;s.rewards[0].claimedAt=now;
 return s;
};
test('one-time reset state exactly matches a fresh empty career plus 40000 gems',()=>{
 const expected=newCareer(a,catalogue,now);delete expected.divisionTable;expected.gold=40000;expected.careerResetAt=now;
 const s=restoredTemplate();assert.deepEqual(s,expected);
 const v=publicCareer(s,a,catalogue,now);assert.equal(v.gold,40000);assert.equal(v.freePacks,10);assert.equal(v.awaitingXI,true);assert.equal(v.active,null);assert.equal(v.inventory.length,0);assert.equal(v.level.level,1);assert.equal(v.stats.played,0);assert.equal(v.division,'National League 3');assert.equal(v.objectives.length,3);assert.equal(pendingMatches(s,now+10*RULES.slotMs),0);
});
test('stale commands from before the reset cannot spend the new balance',async()=>{
 const store=new MemoryCareerStore();store.data.set(a.id,{state:restoredTemplate(),fixtures:[],receipts:{}});
 const handler=createCareerHandler({authenticate:async()=>a,store,catalogue,clock:()=>now,commandOptions:{rng:()=>0}});
 const call=async(body)=>{const r=await handler(new Request('https://preview.test/api/career',{method:'POST',headers:{origin:'https://preview.test','content-type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,data:await r.json()};};
 const initial=await call({action:'sync'});assert.equal(initial.status,200);assert.equal(initial.data.careerResetAt,now);
 const stale=await call({action:'open-pack',commandId:randomUUID(),packKey:'welcome',expectedPrice:0,focus:'auto'});assert.equal(stale.status,409);
 assert.equal(store.data.get(a.id).state.gold,40000);assert.equal(store.data.get(a.id).state.freePacks,10);
 const valid=await call({action:'open-pack',commandId:randomUUID(),careerResetAt:now,packKey:'welcome',expectedPrice:0,focus:'auto'});assert.equal(valid.status,200);assert.equal(valid.data.freePacks,9);assert.equal(valid.data.gold,40000);
});
