import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {newCareer,publicCareer,applyCommand,ROLES,RULES,pendingMatches} from '../server/career.mjs';
import {MEGA_WELCOME_START_MS, WELCOME_COMPOSITION, packOffer, packOdds, drawPack} from '../server/pack-balance.mjs';
import {recruitmentPlayers} from '../server/world-market.mjs';
import {sortPackPlayers,packPlayerTile,displayPlayerName,playerMarkup,tacticsPlayerTile,playerTile} from '../src/player-design.mjs';
import {bestLineup} from '../src/squad-tools.mjs';
import {shopFreePacks} from '../src/shop-ui.mjs';
import {packRevealTiming} from '../src/league-overview.mjs';
const catalogue=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const a={id:'00000000-0000-4000-8000-000000000000',username:'louis',club:'Louis FC',abbreviation:'LFC',complete:true};
const now=MEGA_WELCOME_START_MS+1;
const migration=readFileSync(new URL('../netlify/database/migrations/20261206231500_louis_mega_welcome_reset.sql',import.meta.url),'utf8');
test('new welcome and reset grant exactly one forty-player pack',()=>{
 const s=newCareer(a,catalogue,now),v=publicCareer(s,a,catalogue,now);
 assert.equal(s.freePacks,1);assert.deepEqual(s.freePackTypes,['welcome40']);assert.equal(v.freePackStacks[0].playerCount,40);assert.equal(v.freePackStacks[0].available,true);assert.equal(v.level.level,1);assert.equal(v.inventory.length,0);
 const reset=JSON.parse(migration.match(/\$fresh\$(.*?)\$fresh\$::jsonb/s)[1]);reset.accountId=a.id;reset.createdAt=now;reset.careerResetAt=now;reset.lastSettledSlot=Math.ceil(now/RULES.slotMs)-1;reset.rewards[0].claimedAt=now;
 const expected=newCareer(a,catalogue,now);delete expected.divisionTable;expected.gold=40000;expected.careerResetAt=now;assert.deepEqual(reset,expected);
 assert.equal(pendingMatches(reset,now+999*RULES.slotMs),0);
});
test('forty distinct players are credited once, with a legal XI and no gems spent',()=>{
 const s=newCareer(a,catalogue,now);s.gold=40000;
 let seed=117;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
 const r=applyCommand(s,a,catalogue,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},now,{rng});
 assert.equal(r.players.length,40);assert.equal(new Set(r.players.map(p=>p.id)).size,40);assert.equal(s.ownedIds.length,40);assert.equal(s.gold,40000);assert.equal(s.freePacks,0);assert.equal(s.welcomePacksRemaining,0);assert(bestLineup(r.players,ROLES));
 assert.throws(()=>applyCommand(s,a,catalogue,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},now,{rng}));
 applyCommand(s,a,catalogue,{action:'set-lineup',auto:true},now);assert.equal(s.lineup.filter(Boolean).length,11);
});
test('legacy welcome grants retain their original recipe',()=>{const s=newCareer(a,catalogue,MEGA_WELCOME_START_MS-1);assert.equal(s.freePacks,10);assert(s.freePackTypes.every(k=>k==='welcome'));});
test('mega welcome appears once with the correct count and a fast accessible reveal',()=>{assert.deepEqual(shopFreePacks({rewards:[{id:'welcome',packType:'welcome40',packs:1,claimed:false}]}),[{key:'welcome40',name:'Welcome Pack',count:1,available:true,playerCount:40}]);assert(packRevealTiming(40).end>=1000);assert(packRevealTiming(40).end<=1600);assert.equal(packRevealTiming(40,true).end,0);});

test('improved welcome pack always contains 28 Base, ten Uncommon and two Rare unique players, no Super or Diamond',()=>{
 for(const seedValue of [1,17,73,117,623,2026]){
  const s=newCareer(a,catalogue,now);s.gold=40000;
  let seed=seedValue;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
  const r=applyCommand(s,a,catalogue,{action:'open-pack',packKey:'welcome40',expectedPrice:0,focus:'auto'},now,{rng});
  assert.equal(r.players.length,40);assert.equal(new Set(r.players.map(p=>p.id)).size,40);
  const counts=Object.fromEntries(Object.keys(WELCOME_COMPOSITION).map(t=>[t,r.players.filter(p=>p.rarity===t).length]));
  assert.deepEqual(counts,WELCOME_COMPOSITION);assert.equal(counts.Base+counts.Uncommon+counts.Rare,40);
  const ranges={Base:[54,63],Uncommon:[70,74],Rare:[77,80]};
  for(const p of r.players){const range=ranges[p.rarity];assert(range&&p.ovr>=range[0]&&p.ovr<=range[1]);}
  const starters=bestLineup(r.players,ROLES);assert(starters);assert(bestLineup(r.players.filter(p=>!starters.includes(p.id)),ROLES));
  assert(bestLineup(r.players,ROLES));assert.equal(s.gold,40000);assert.equal(s.freePacks,0);
  const sorted=sortPackPlayers(r.players);for(let i=1;i<sorted.length;i++)assert(sorted[i-1].ovr>=sorted[i].ovr);
 }
});
test('pack order is rarity first then rating, preserving the receipt',()=>{
 const input=[{id:'low',rarity:'Base',ovr:55},{id:'elite',rarity:'Super',ovr:85},{id:'best',rarity:'Diamond',ovr:90},{id:'rare2',rarity:'Rare',ovr:81},{id:'rare1',rarity:'Rare',ovr:77},{id:'base',rarity:'Base',ovr:63}];
 assert.deepEqual(sortPackPlayers(input).map(p=>p.id),['best','elite','rare2','rare1','base','low']);
 assert.equal(input[0].id,'low');
});
test('third Louis reset template is exactly the fresh upgraded career with 40000 gems',()=>{
 const sql=readFileSync(new URL('../netlify/database/migrations/20261206232500_louis_welcome_quality_reset.sql',import.meta.url),'utf8');
 const s=JSON.parse(sql.match(/\$fresh\$(.*?)\$fresh\$::jsonb/s)[1]);s.accountId=a.id;s.createdAt=now;s.careerResetAt=now;s.lastSettledSlot=Math.ceil(now/RULES.slotMs)-1;s.rewards[0].claimedAt=now;
 const expected=newCareer(a,catalogue,now);delete expected.divisionTable;expected.gold=40000;expected.careerResetAt=now;assert.deepEqual(s,expected);
 assert(sql.includes("action<>'owner-career-reset'"));assert(sql.includes('7b38b8f3-2d27-4898-8a67-f2a194ea523b'));
});

test('availability uses all three fixed pools, rejects duplicate IDs and never consumes an impossible welcome pack',()=>{
 const s=newCareer(a,catalogue,now),offer=packOffer(s,0,'welcome40'),all=recruitmentPlayers(catalogue);
 assert.equal(packOdds(offer,all,[]).available,true);
 const noRare=all.filter(p=>p.rarity!=='Rare');
 assert.equal(packOdds(offer,noRare,[]).available,false);
 assert.deepEqual(drawPack(offer,noRare,[],ROLES,()=>0),[]);
 const duplicate=Array(100).fill(all.find(p=>p.rarity==='Base'&&p.ovr>=54&&p.ovr<=63));
 assert.equal(packOdds(offer,duplicate,[]).available,false);
 const maxDraw=drawPack(offer,all,[],ROLES,n=>n-1);
 assert.equal(maxDraw.length,40);
 assert.equal(maxDraw.filter(p=>p.rarity==='Rare').length,2);
 assert.equal(maxDraw.filter(p=>['Super','Diamond'].includes(p.rarity)).length,0);
});

test('pack-specific player card markup retains rating, kit number, name and position without rarity caption',()=>{
 const html=packPlayerTile({name:'Example Long-Surname',position:'CB',ovr:78,number:4,rarity:'Rare'},'#ffffff','#000000');
 assert(html.indexOf('class="player-kit')<html.indexOf('class="player-name"'));
 assert(html.indexOf('class="player-name"')<html.indexOf('class="player-rating"'));
 assert(html.indexOf('class="player-rating"')<html.indexOf('class="tile-role"'));assert(html.includes('<strong class="tile-role">'));
 assert.match(html,/<span class="player-card-meta"><strong class="player-rating">78<\/strong><strong class="tile-role">CB<\/strong><\/span>/);assert.match(html,/>78</);assert.match(html,/aria-label="Example Long-Surname"/);assert.match(html,/>Example<\/span> /);assert.match(html,/>Long-Surname<\/span>/);assert.match(html,/>CB</);assert.match(html,/>4</);assert(!html.includes('Rare'));
 assert(packPlayerTile({name:'Unsafe <name>',position:'GK',ovr:70},'#ffffff','#000000').includes('&lt;Name&gt;'));
});
test('fourth Louis reset grants only the current one-pack welcome career and exact balance',()=>{
 const sql=readFileSync(new URL('../netlify/database/migrations/20261206233200_louis_pack_polish_reset.sql',import.meta.url),'utf8');
 const s=JSON.parse(sql.match(/\$fresh\$(.*?)\$fresh\$::jsonb/s)[1]);s.accountId=a.id;s.createdAt=now;s.careerResetAt=now;s.lastSettledSlot=Math.ceil(now/RULES.slotMs)-1;s.rewards[0].claimedAt=now;
 const expected=newCareer(a,catalogue,now);delete expected.divisionTable;expected.gold=40000;expected.careerResetAt=now;assert.deepEqual(s,expected);
 assert(sql.includes("action<>'owner-career-reset'"));assert(sql.includes('a4667153-ff82-43fa-9333-af862f8e5949'));
});

test('fifth Louis reset preserves the current welcome composition and forty thousand gems',()=>{
 const sql=readFileSync(new URL('../netlify/database/migrations/20261206233500_louis_slim_pack_reset.sql',import.meta.url),'utf8');
 const s=JSON.parse(sql.match(/\$fresh\$(.*?)\$fresh\$::jsonb/s)[1]);s.accountId=a.id;s.createdAt=now;s.careerResetAt=now;s.lastSettledSlot=Math.ceil(now/RULES.slotMs)-1;s.rewards[0].claimedAt=now;
 const expected=newCareer(a,catalogue,now);delete expected.divisionTable;expected.gold=40000;expected.careerResetAt=now;assert.deepEqual(s,expected);
 assert(sql.includes("action<>'owner-career-reset'"));assert(sql.includes('594c26f1-1792-4ade-9b04-6d738b6bd686'));
});

test('plain shirt backs always use white numbers for every club colour',async()=>{const {shirtNumberInk,playerKit,tacticsPlayerTile}=await import('../src/player-design.mjs');const {PALETTES}=await import('../src/badges.mjs');for(const [,home,trim] of PALETTES)for(const paint of [home,trim])assert.equal(shirtNumberInk(paint),'#ffffff');const p={name:'James',position:'CB',number:4,ovr:84};for(const fn of [packPlayerTile,tacticsPlayerTile]){const html=fn(p,'#00E4C3','#008FBE','CB');assert(html.includes('--kit-number-ink:#ffffff'));assert(html.includes('<strong class="tile-role">CB</strong>'));assert(html.indexOf('class="player-kit')<html.indexOf('class="player-name"'));assert(html.indexOf('class="player-name"')<html.indexOf('class="player-rating"'));}});

test('player display names use word capitals, preserve accents and mixed-case spellings, and retain full pack names',()=>{
 const cases=[['JAMES WARD','James Ward'],['james ward','James Ward'],['  joão   FÉLIX ','João Félix'],['Scott McTominay','Scott McTominay'],["O'NEILL","O'Neill"],['Jean-PIERRE','Jean-Pierre'],['virgil van dijk','Virgil Van Dijk'],['ÉDER','Éder']];
 for(const [input,expected] of cases)assert.equal(displayPlayerName(input),expected);
 const p={name:'JAMES WARD',position:'CB',ovr:78,number:4,rarity:'Rare'};
 for(const html of [packPlayerTile(p,'#fff','#000'),tacticsPlayerTile(p,'#fff','#000','CB')]){assert(html.includes('aria-label="James Ward"'));assert.match(html,/>James<\/span> /);assert.match(html,/>Ward<\/span>/);assert.equal((html.match(/class="player-name-line"/g)||[]).length,2);}
 const wide=playerMarkup(p,'#fff','#000');assert(wide.includes('aria-label="James Ward"'));assert.match(wide,/>James Ward<\/span>/);assert.equal((wide.match(/class="player-name-line"/g)||[]).length,1);
 assert.equal(tacticsPlayerTile(p,'#fff','#000','CB'),packPlayerTile(p,'#fff','#000','CB'));
 assert.equal(playerTile(p,'#fff','#000','CB'),packPlayerTile(p,'#fff','#000','CB'));
 assert.equal(p.name,'JAMES WARD');
});


test('sixth Louis reset is isolated, idempotent and grants the current welcome pack and 40000 gems',()=>{
 const sql=readFileSync(new URL('../netlify/database/migrations/20261206234700_louis_outline_pack_reset.sql',import.meta.url),'utf8');
 const s=JSON.parse(sql.match(/\$fresh\$(.*?)\$fresh\$::jsonb/s)[1]);s.accountId=a.id;s.createdAt=now;s.careerResetAt=now;s.lastSettledSlot=Math.ceil(now/RULES.slotMs)-1;s.rewards[0].claimedAt=now;
 const expected=newCareer(a,catalogue,now);delete expected.divisionTable;expected.gold=40000;expected.careerResetAt=now;assert.deepEqual(s,expected);
 assert(sql.includes("action<>'owner-career-reset'"));assert(sql.includes('df670463-f39d-41eb-b3d5-df9a82b5ed35'));
});
