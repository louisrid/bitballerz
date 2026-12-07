import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {attachRecruitmentCatalogue,loadRecruitmentCatalogue} from '../src/vendor/match-sim/catalogue/recruitment.mjs';
import {recruitmentPlayers,packPlayerPool,worldShopPreview,legacyRecruitmentPlayers} from '../server/world-market.mjs';
import {newCareer,applyCommand,publicCareer,shopFor,ROLES} from '../server/career.mjs';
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
test('legacy owned ID survives while old shop offers refresh to new reference pool',()=>{
 const s=newCareer(account,cat,now),legacy=legacyRecruitmentPlayers(cat)[0];
 s.ownedIds.push(legacy.id);s.worldMarket={slot:Math.floor(now/7200000),ids:[legacy.id]};
 const v=publicCareer(s,account,cat,now);assert(v.inventory.some(p=>p.id===legacy.id));assert.equal(s.worldMarket.revision,revision);
 const shop=shopFor(cat,now,s);assert.equal(shop.poolSize,1000);assert(shop.players.every(p=>p.id.startsWith('fc27:')));
});
