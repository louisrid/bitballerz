import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {renameCatalogue} from '../src/vendor/match-sim/catalogue/aliases.mjs';
import {shopPreview} from '../src/preview-fixtures.mjs';
import {drawPack,packOffer} from '../server/pack-balance.mjs';
import {ROLES} from '../server/career.mjs';
const raw=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))).toString('utf8'));
const c=renameCatalogue(structuredClone(raw));
const premier=new Set(c.clubs.filter(c=>c.division==='Premier League').map(c=>c.id));
const players=c.clubs.flatMap(c=>c.players);
test('editorial name changes keep player IDs, attributes and ratings unchanged',()=>{
 const old=raw.clubs.flatMap(c=>c.players);
 assert.equal(players.length,old.length);
 assert.deepEqual(players.map(({name,...p})=>p),old.map(({name,...p})=>p));
 assert.equal(players.find(p=>p.name==='Cole Palmar')?.id,old.find(p=>p.name==='Cole Parker')?.id);
 assert.equal(players.filter((p,i)=>p.name!==old[i].name).length,8);
 assert.deepEqual(renameCatalogue(structuredClone(c)),c);
});
test('store favours Premier League, retains nine premium cards and excludes owned cards',()=>{
 const now=Date.UTC(2026,11,4,21);
 for(let i=0;i<10;i++){
  const offers=shopPreview(c,now,86400000,'test:'+i);
  assert.equal(offers.length,9);assert(offers.filter(p=>premier.has(p.clubId)).length>=7);
  assert.deepEqual(offers.map(p=>p.rarity),['Diamond','Super','Super','Super','Super','Rare','Rare','Rare','Rare']);
  const owned=new Set(offers.map(p=>p.id)),next=shopPreview(c,now,86400000,'test:'+i,owned);
  assert(next.every(p=>!owned.has(p.id)));
 }
});
test('standard packs favour Premier League without changing rarity or ownership rules',()=>{
 const offer=packOffer({freePacks:0},6,'standard',true,true);
 for(let i=0;i<30;i++){
  let seed=i+1;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
  const cards=drawPack({...offer,preferredClubIds:premier},players,[],ROLES,rng);
  assert.equal(cards.length,3);assert.equal(new Set(cards.map(p=>p.id)).size,3);
  assert(cards.filter(p=>premier.has(p.clubId)).length>=2);
 }
});
