import {readFileSync,existsSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
import {managerElo} from '../src/manager-elo.mjs';
import {restoreCareerHistory,settleOfflineCareers} from '../server/career-settlement.mjs';
import {UTC_DAY_MS} from '../server/wave-rewards.mjs';
import {restorePlayerHistory} from '../server/journey.mjs';
import {PROMOTION_TARGETS,seasonView,settleSeason} from '../server/seasons.mjs';
import {MemoryCareerStore} from './store.mjs';
import {RULES,DIVISIONS,ROLES,EMPTY_CLUB_START_MS,divisionFor,newCareer,createFixture,settleDue,pendingMatches,rewardFor,eloAfter,applyCommand,publicCareer,shopFor,priceFor,simulateFixture,validateLineup} from '../server/career.mjs';
import {createCareerHandler} from '../server/career-handler.mjs';
import {createScheduledMatch,advanceScheduledPlayback,readState} from '../src/vendor/match-sim/integration/index.mjs';
import {isGamePreview,isOfflinePreviewBuild,isPublishedWorker,offlineWorkerConfigurationIssue,PREVIEW_SITE} from '../netlify/lib/career-host.mjs';
const path=new URL('../src/vendor/match-sim/catalogue/catalogue.json',import.meta.url);
const catalogue=JSON.parse(existsSync(path)?readFileSync(path,'utf8'):gunzipSync(readFileSync(new URL(path.href+'.gz'))).toString('utf8'));
const account={id:'19f663b4-4a4f-443c-8ed7-eaa41c72b511',club:'Test Club',abbreviation:'TST',complete:true};
const other={...account,id:'e54fb156-289d-46bb-9c98-02f508cba862',club:'Another Club',abbreviation:'ANT'};
const start=Date.parse('2026-12-04T00:00:00Z'),ms=RULES.slotMs,win=()=>({score:[2,1]});
const copy=x=>structuredClone(x);const index=new Map(catalogue.clubs.flatMap(c=>c.players.map(p=>[p.id,p])));
function harness({simulate=win,settlementOptions={},commandOptions={}}={}){let now=start;const store=new MemoryCareerStore();const handler=createCareerHandler({authenticate:async req=>req.headers.get('cookie')==='test-session'?account:req.headers.get('cookie')==='test-other'?other:null,store,catalogue,clock:()=>now,settlementOptions:{simulate,...settlementOptions},commandOptions});return {store,setNow:n=>now=n,async request(body,{cookie='test-session',origin='https://preview.test',method='POST'}={}){const req=new Request('https://preview.test/api/career',{method,headers:{origin,'content-type':'application/json',cookie},...(method==='POST'?{body:JSON.stringify(body)}:{})});const res=await handler(req);return {status:res.status,data:await res.json()}}};}
test('new career starts once, with legal 18-player squad and 500 Elo',()=>{const s=newCareer(account,catalogue,start+10);assert.equal(s.gold,0);assert.equal(s.eloMilli,500000);assert.equal(s.starters.length,18);assert.equal(s.lineup.length,11);assert.equal(new Set(s.starters.map(p=>p.name)).size,18);assert.deepEqual(s.starters.slice(0,11).map(p=>p.position),ROLES);assert.equal(s.active.kickoffMs,start+ms);assert.equal(pendingMatches(s,start+ms-1),0);assert.equal(settleDue(s,account,catalogue,start+2*ms-1).length,0);assert.equal(s.stats.played,0);});
test('all seven divisions have valid V38 fixtures and legal opponents',()=>{const s=newCareer(account,catalogue,start);for(const d of DIVISIONS){s.eloMilli=d.min;assert.equal(divisionFor(s.eloMilli).name,d.name);const a=createFixture(account,s,catalogue,s.active.slot);assert.equal(a.division,d.name);assert.equal(a.fixture.teams[0].players.length,11);assert.equal(a.fixture.teams[1].players.length,11);assert.deepEqual(a,createFixture(account,s,catalogue,s.active.slot));const m=createScheduledMatch(a.fixture);assert.equal(m.players.length,22);if(d.kind==='catalogue')assert.equal(catalogue.clubs.find(c=>c.id===a.fixture.teams[1].id).division,d.name);}});
test('real V38 starter match replays exactly and pays correct reward',()=>{const s=newCareer(account,catalogue,start);const recipe=copy(s.active);const real=simulateFixture(recipe);const m=createScheduledMatch(recipe.fixture);advanceScheduledPlayback(m,ms);assert.deepEqual(readState(m).score,real.score);const ledger=settleDue(s,account,catalogue,start+ms);assert.equal(ledger.length,1);assert.deepEqual(ledger[0].score,real.score);assert.equal(s.claimableGold,rewardFor(real.score));assert.equal(s.gold,0);assert.equal(s.stats.played,1);assert.equal(settleDue(s,account,catalogue,start+ms).length,0);});
test('gold and fractional Elo outcomes; thresholds and floor',()=>{assert.deepEqual([[1,0],[0,0],[0,1]].map(rewardFor),[100,50,20]);assert.equal(eloAfter(700000,700000,[1,0]),700125);assert.equal(eloAfter(700000,700000,[0,1]),699875);assert.equal(eloAfter(700000,700000,[0,0]),700000);assert.equal(eloAfter(500000,500000,[0,1]),500000);assert.equal(divisionFor(649999).name,'National League 3');assert.equal(divisionFor(650000).name,'National League 2');});
test('catch-up keeps all 480 daily slots; no duplicate or future reward',()=>{const s=newCareer(account,catalogue,start);let count=0,earned=0;const end=start+480*ms,slots=[];while(pendingMatches(s,end)){const records=settleDue(s,account,catalogue,end,{simulate:win});assert(records.length<=RULES.batchLimit);count+=records.length;earned+=records.reduce((n,r)=>n+r.gold,0);slots.push(...records.map(r=>r.slot));}assert.equal(count,480);assert.equal(s.stats.played,480);assert.equal(s.stats.won,480);assert.equal(s.claimableGold,earned);assert(earned>=48000);assert.equal(s.gold,0);assert.equal(new Set(slots).size,480);assert.equal(slots.at(-1)-slots[0],479);assert.equal(s.active.kickoffMs,end);assert.equal(settleDue(s,account,catalogue,end,{simulate:win}).length,0);});
test('promotion and relegation follow settled fractional Elo',()=>{const s=newCareer(account,catalogue,start);s.journey.stage=3;s.eloMilli=649990;s.active=createFixture(account,s,catalogue,s.active.slot);settleDue(s,account,catalogue,start+ms,{simulate:win});assert(s.eloMilli>=650000);assert.equal(s.active.division,'National League 2');s.eloMilli=650001;s.active=createFixture(account,s,catalogue,s.active.slot);settleDue(s,account,catalogue,start+2*ms,{simulate:()=>({score:[0,1]})});assert(s.eloMilli<650000);assert.equal(s.active.division,'National League 3');});
test('shop sells nine premium players; prices server-controlled; ownership duplicate denied',()=>{const s=newCareer(account,catalogue,start);const sh=shopFor(catalogue,start);assert.deepEqual(sh.players.map(p=>p.rarity),['Diamond','Super','Super','Super','Super','Rare','Rare','Rare','Rare']);assert(sh.players.every((p,i,list)=>i===0||list[i-1].price>=p.price));assert(sh.players.at(-1).price>0&&sh.players[0].price>=12000&&sh.players[0].price<=20000);const p=sh.players[0];s.gold=p.price;assert.throws(()=>applyCommand(s,account,catalogue,{action:'buy-player',playerId:p.id,shopSlot:sh.slot-1},start));assert.equal(s.gold,p.price);const receipt=applyCommand(s,account,catalogue,{action:'buy-player',playerId:p.id,shopSlot:sh.slot,price:1},start);assert.equal(receipt.spent,p.price);assert.equal(s.gold,0);assert(s.ownedIds.includes(p.id));const after=shopFor(catalogue,start,s);assert(!after.players.some(x=>x.id===p.id));assert.equal(after.players.length,9);assert.throws(()=>applyCommand(s,account,catalogue,{action:'buy-player',playerId:p.id,shopSlot:sh.slot},start));});
test('pack odds boundaries, charge, three unique cards and duplicate protection',()=>{for(const [roll,rarity] of [[0,'Diamond'],[599,'Diamond'],[600,'Super'],[2599,'Super'],[2600,'Rare'],[9999,'Rare']]){const s=newCareer(account,catalogue,start);s.journey.stage=3;s.eloMilli=1605000;s.active=createFixture(account,s,catalogue,s.active.slot);s.gold=2000;let calls=0;const rng=max=>max===10000?((calls++%3===0)?roll:9999):0;const r=applyCommand(s,account,catalogue,{action:'open-pack'},start,{rng});assert.equal(r.spent,1000);assert.equal(s.gold,1000);assert(r.players.slice(0,2).every(p=>['Base','Uncommon'].includes(p.rarity)));assert.equal(r.players[2].rarity,rarity);const second=applyCommand(s,account,catalogue,{action:'open-pack'},start,{rng});assert.equal(new Set([...r.players,...second.players].map(p=>p.id)).size,6);assert.equal(s.gold,0);assert.throws(()=>applyCommand(s,account,catalogue,{action:'open-pack'},start,{rng}));}});
test('lineup changes cannot affect a kicked-off match, unknown/duplicate players rejected',()=>{const s=newCareer(account,catalogue,start),old=copy(s.active),keeper=s.starters[11],newXi=[...s.lineup];newXi[0]=keeper.id;const r=applyCommand(s,account,catalogue,{action:'set-lineup',lineup:newXi},start+1);assert.equal(r.effectiveSlot,s.active.slot+1);assert.deepEqual(s.active,old);assert.deepEqual(s.lineup,newXi);settleDue(s,account,catalogue,start+ms,{simulate:win});assert.equal(s.active.fixture.teams[0].players[0].id,keeper.id);assert.throws(()=>validateLineup(s,[...newXi.slice(0,10),newXi[0]],index));assert.throws(()=>validateLineup(s,['unknown',...newXi.slice(1)],index));});
test('lineup can be changed before a future kickoff',()=>{const s=newCareer(account,catalogue,start+1);const ids=[s.starters[11].id,...s.lineup.slice(1)];const r=applyCommand(s,account,catalogue,{action:'set-lineup',lineup:ids},start+1000);assert.equal(r.effectiveSlot,s.active.slot);assert.equal(s.active.fixture.teams[0].players[0].id,ids[0]);});
test('API rejects unauthenticated/cross-origin requests and ignores client balances',async()=>{const h=harness();assert.equal((await h.request({action:'sync'},{cookie:''})).status,401);assert.equal((await h.request({action:'sync'},{origin:'https://evil.test'})).status,403);assert.equal((await h.request({action:'sync'},{method:'GET'})).status,405);const r=await h.request({action:'sync',accountId:other.id,gold:1e9,elo:9000,now:start+100*ms});assert.equal(r.status,200);assert.equal(r.data.account.id,account.id);assert.equal(r.data.gold,0);assert.equal(r.data.elo,500);assert.equal(r.data.manager.points,100);assert.equal(r.data.stats.played,0);assert.equal(h.store.data.size,1);});
test('two concurrent sync calls settle a fixture exactly once, isolation between accounts',async()=>{const h=harness();await h.request({action:'sync'});h.setNow(start+ms);const [a,b]=await Promise.all([h.request({action:'sync'}),h.request({action:'sync'})]);assert.equal(a.status,200);assert.equal(b.status,200);assert.equal(a.data.claimableGold,100);assert.equal(b.data.claimableGold,100);assert.equal(a.data.settled+b.data.settled,1);assert.equal(h.store.data.get(account.id).fixtures.length,1);const z=await h.request({action:'sync'},{cookie:'test-other'});assert.equal(z.data.account.id,other.id);assert.equal(z.data.gold,0);});
test('purchase retries are idempotent and invalid purchases do not spend gold',async()=>{const h=harness({commandOptions:{rng:()=>0}});await h.request({action:'sync'});const saved=h.store.data.get(account.id);saved.state.gold=2000;saved.state.journey.stage=3;saved.state.eloMilli=1605000;saved.state.active=createFixture(account,saved.state,catalogue,saved.state.active.slot);const cmd={action:'open-pack',commandId:randomUUID()};const a=await h.request(cmd),b=await h.request(cmd);assert.equal(a.status,200);assert.equal(b.status,200);assert.deepEqual(a.data.receipt,b.data.receipt);assert.equal(a.data.gold,1000);assert.equal(b.data.gold,1000);assert.equal(b.data.inventory.length,21);assert.equal(Object.keys(h.store.data.get(account.id).receipts).length,1);const c=await h.request({action:'buy-player',commandId:randomUUID(),playerId:'bogus',shopSlot:shopFor(catalogue,start).slot});assert.equal(c.status,400);assert.equal(h.store.data.get(account.id).state.gold,1000);});
test('backlog prevents retroactive upgrades and returns remaining fixture count',async()=>{const h=harness({settlementOptions:{limit:6}});await h.request({action:'sync'});h.setNow(start+20*ms);const r=await h.request({action:'sync'});assert.equal(r.data.pendingMatches,14);const cmd={action:'set-lineup',commandId:randomUUID(),lineup:r.data.lineup};const a=await h.request(cmd);assert.equal(a.status,409);assert.equal(h.store.data.get(account.id).state.stats.played,6);for(let i=0;i<3;i++)await h.request({action:'sync'});const b=await h.request(cmd);assert.equal(b.status,200);assert.equal(b.data.stats.played,20);});

test('backlogged commands perform zero engine simulations; retry receipts remain readable',async()=>{let simulations=0;const h=harness({simulate:()=>{simulations++;return {score:[2,1]}},settlementOptions:{limit:6},commandOptions:{rng:()=>0}});await h.request({action:'sync'});h.store.data.get(account.id).state.gold=2000;{const st=h.store.data.get(account.id).state;st.journey.stage=3;st.eloMilli=1605000;st.active=createFixture(account,st,catalogue,st.active.slot);}const cmd={action:'open-pack',commandId:randomUUID()};const first=await h.request(cmd);h.setNow(start+20*ms);const again=await h.request(cmd);assert.equal(again.status,200);assert.deepEqual(again.data.receipt,first.data.receipt);assert.equal(again.data.pendingMatches,20);assert.equal(again.data.gold,1000);const rejected=await h.request({action:'open-pack',commandId:randomUUID()});assert.equal(rejected.status,409);assert.equal(simulations,0);assert.equal(h.store.data.get(account.id).state.stats.played,0);});
test('queued command uses clock after lock, cannot retroactively change kicked-off XI',async()=>{const h=harness();h.setNow(start+1);const initial=await h.request({action:'sync'});const s=h.store.data.get(account.id).state;const newXi=[s.starters[11].id,...s.lineup.slice(1)];const previous=h.store.transact.bind(h.store);h.store.transact=(id,init,op)=>previous(id,init,(state,tx)=>{h.setNow(start+ms+1);return op(state,tx)});const out=await h.request({action:'set-lineup',commandId:randomUUID(),lineup:newXi});assert.equal(out.status,200);assert.equal(out.data.receipt.effectiveSlot,initial.data.active.slot+1);assert.deepEqual(out.data.active,initial.data.active);assert.deepEqual(out.data.lineup,newXi);});
test('a slow settlement reports backlog against response clock',async()=>{let h;h=harness({simulate:()=>{h.setNow(start+2*ms);return {score:[2,1]}}});await h.request({action:'sync'});h.setNow(start+ms);const r=await h.request({action:'sync'});assert.equal(r.status,200);assert.equal(r.data.settled,1);assert.equal(r.data.pendingMatches,1);assert.equal(r.data.serverNow,start+2*ms);});

test('welcome reward is claimable once and ten free packs cover an entire upgraded XI',async()=>{const {bestLineup}=await import('../src/squad-tools.mjs');const s=newCareer(account,catalogue,start+1),now=start+1;assert.equal(s.rewards.find(r=>r.id==='welcome').packs,10);const receipt=applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},now);assert.equal(receipt.packs,10);assert.equal(s.freePacks,10);assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},now));let seed=2177;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};for(let i=0;i<10;i++){const r=applyCommand(s,account,catalogue,{action:'open-pack'},now,{rng});assert(r.free);assert.equal(r.spent,0);assert.equal(r.players.length,3);}assert.equal(s.freePacks,0);assert.equal(s.gold,0);assert.equal(s.ownedIds.length,30);assert.equal(new Set(s.ownedIds).size,30);const v=publicCareer(s,account,catalogue,now);const xi=bestLineup(v.inventory,v.roles);assert(xi.every(id=>s.ownedIds.includes(id)));applyCommand(s,account,catalogue,{action:'set-lineup',lineup:xi},now);assert(publicCareer(s,account,catalogue,now).journey.reviewed);assert(s.active.lineupStrength.ovr>=52);assert(s.active.lineupStrength.ovr<65);});
test('every starter match counts: wins are needed too, and the count resets after promotion',()=>{const s=newCareer(account,catalogue,start);let now=start+12*ms;while(pendingMatches(s,now))settleDue(s,account,catalogue,now,{simulate:()=>({score:[0,1]})});assert.equal(s.journey.stage,0);assert.equal(s.journey.qualified,s.stats.played);assert(s.stats.played>=10);assert.equal(s.journey.wins,0);const v=publicCareer(s,account,catalogue,now);assert.equal(v.journey.played,10);assert.equal(v.journey.required,10);});
test('starter divisions go up after 10 matches with enough wins; promotions award packs once',async()=>{
 const {bestLineup}=await import('../src/squad-tools.mjs');const {MATCHES_PER_STAGE}=await import('../server/journey.mjs');const s=newCareer(account,catalogue,start+1);let now=start+1,seed=2177;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
 function improve(){for(const r of s.rewards.filter(r=>!r.claimed))applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:r.id},now);while(s.freePacks)applyCommand(s,account,catalogue,{action:'open-pack'},now,{rng});let v=publicCareer(s,account,catalogue,now);let xi=bestLineup(v.inventory,v.roles);const strength=()=>Math.floor(xi.reduce((sum,id)=>sum+v.inventory.find(x=>x.id===id).ovr,0)/11);for(let i=0;i<6&&strength()<v.journey.requiredOvr&&s.gold>=v.packPrice;i++){applyCommand(s,account,catalogue,{action:'open-pack'},now,{rng});v=publicCareer(s,account,catalogue,now);xi=bestLineup(v.inventory,v.roles);}applyCommand(s,account,catalogue,{action:'set-lineup',lineup:xi},now);assert(publicCareer(s,account,catalogue,now).journey.reviewed);}
 function play(score){now=(s.active.slot+1)*ms;settleDue(s,account,catalogue,now,{simulate:()=>({score})});}
 improve();for(let i=0;i<MATCHES_PER_STAGE;i++)play([0,2]);assert.equal(s.journey.stage,0);assert.equal(s.journey.qualified,MATCHES_PER_STAGE);for(let i=0;i<3;i++)play([2,1]);assert.equal(s.journey.stage,1);assert.equal(s.journey.qualified,0);assert.equal(s.journey.wins,0);assert.equal(s.lastPromotion.to,'National League 2');assert.equal(s.stats.played,MATCHES_PER_STAGE+3);assert.equal(s.lastDivisionChange.finished.played,MATCHES_PER_STAGE+3);assert.equal(s.lastDivisionChange.finished.points,9);assert.equal(s.divisionTable.division,'National League 2');assert(s.divisionTable.rows.every(r=>r.played===0&&r.points===0));assert.equal(publicCareer(s,account,catalogue,now).leagueTable.rank,null);assert.equal(s.rewards.filter(r=>r.id==='promotion:1').length,1);
 const gold=s.gold,free=s.freePacks;applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'promotion:1'},now);assert.equal(s.gold,gold+600);assert.equal(s.freePacks,free+1);assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'promotion:1'},now));
 for(let t=1;t<=2;t++){improve();for(let i=0;i<MATCHES_PER_STAGE+2&&s.journey.stage===t;i++)play([2,1]);assert.equal(s.journey.stage,t+1);}
 assert.equal(divisionFor(s.eloMilli).name,'League Two');
});
test('performance totals use actual V38 events; appearances and player stats survive settlement',()=>{const s=newCareer(account,catalogue,start);const record=settleDue(s,account,catalogue,start+ms)[0];assert(record.performance);assert.equal(s.performance.matches,1);assert.equal(Object.keys(s.performance.players).length,11);assert.equal(Object.values(s.performance.players).reduce((n,p)=>n+p.appearances,0),11);assert.equal(s.performance.team.goals,record.score[0]);assert.equal(s.performance.team.assists,Object.values(s.performance.players).reduce((n,p)=>n+p.assists,0));});


test('catalogue ratings, rarity boundaries, unique IDs, source flags and original slots stay consistent',()=>{const players=catalogue.clubs.flatMap(c=>c.players);assert.equal(players.length,1656);assert.equal(new Set(players.map(p=>p.id)).size,1656);assert.equal(players.filter(p=>p.attributeStatus==='reference-exact').length,11);assert.equal(players.filter(p=>p.attributeStatus==='reference-informed-draft').length,1515);for(const p of players){assert.equal(p.rarity,p.ovr>=88?'Diamond':p.ovr>=83?'Super':p.ovr>=77?'Rare':p.ovr>=70?'Uncommon':'Base');assert(p.primaryPosition);assert(Array.isArray(p.secondaryPositions));for(const a of Object.values(p.attributes))assert(Number.isInteger(a)&&a>=1&&a<=100);}});
test('beginner pack offers scale by division and reward grants retain their pack tier',async()=>{const {packOffer,PACKS}=await import('../server/pack-balance.mjs');const s=newCareer(account,catalogue,start+1);for(let stage=0;stage<=6;stage++){const p=packOffer(s,stage);assert.equal(p.price,[300,325,450,600,700,750,1000][stage]);assert.equal(p.key,stage===6?'standard':`recruit${stage}`);assert.equal(Object.values(p.hitOdds).reduce((a,b)=>a+b,0),100);}s.journey.stage=0;applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},start+1);for(let i=0;i<10;i++){const r=applyCommand(s,account,catalogue,{action:'open-pack'},start+1,{rng:n=>Math.floor(n*.5)});assert.equal(r.packType,'welcome');assert.equal(r.spent,0);assert(r.players.every(p=>p.rarity==='Base'&&p.ovr>=50&&p.ovr<=59));}assert.equal(s.freePacks,0);assert.equal(s.freePackTypes.length,0);});
test('weak XI cannot promote even after the old 480-match boundary',()=>{
 const s=newCareer(account,catalogue,start);s.journey.stage=3;s.eloMilli=1199999;
 s.active=createFixture(account,s,catalogue,s.active.slot);
 const end=start+481*ms,decisions=[];
 while(pendingMatches(s,end))for(const r of settleDue(s,account,catalogue,end,{simulate:win}))if(r.seasonDecision)decisions.push(r.seasonDecision);
 assert(s.eloMilli>1200000);assert.equal(s.active.division,'League Two');
 assert.equal(decisions.length,0);assert.equal(s.season.number,1);
 assert.equal(s.season.played,481);assert.equal(s.divisionTable.rows[0].played,481);
 assert(!s.rewards.some(r=>r.id==='promotion:4'));
 assert.deepEqual(settleDue(s,account,catalogue,end,{simulate:win}),[]);
});
test('global best XI ignores cross-group secondary positions and never duplicates a player',async()=>{const {bestLineup,fitsRole}=await import('../src/squad-tools.mjs');const p=[{id:'a',ovr:90,position:'CM',gamePositions:['CM','RB']},{id:'b',ovr:85,position:'CM'},{id:'c',ovr:60,position:'RB'}];assert.deepEqual(bestLineup(p,['CM','RB']),['a','c']);assert(!fitsRole(p[0],'RB'));assert.equal(bestLineup([p[0]],['CM','RB']),null);});

test('manual out-of-position selection is rejected',async()=>{
 const state=newCareer(account,catalogue,start+1);
 const legacy={...state.starters[12],id:'legacy',position:'CB',gamePositions:['CB'],legacyGamePositions:['DEF'],attributes:{...state.starters[12].attributes,passing:60}};
 const rosterIndex=new Map(index).set(legacy.id,legacy);
 state.ownedIds.push(legacy.id);
 const candidate=[...state.lineup];
 const leftBack=ROLES.indexOf('LB');
 candidate[leftBack]=legacy.id;
 const {fitsRole,effectiveOvr,roleAttributes}=await import('../src/squad-tools.mjs');
 assert(!fitsRole(legacy,'LB'));assert(effectiveOvr(legacy,'LB')<legacy.ovr*.5);assert(roleAttributes(legacy,'LB').passing<legacy.attributes.passing*.5);
 assert.throws(()=>validateLineup(state,candidate,rosterIndex),/owned LB/);
});

test('exhausted reward packs credit gold once, and exhausted paid packs do not charge',()=>{
 const state=newCareer(account,catalogue,start+1);
 state.gold=300;
 state.ownedIds=[...index.keys()];
 assert.throws(()=>applyCommand(state,account,catalogue,{action:'open-pack'},start+1),/No gems spent/);
 assert.equal(state.gold,300);
 applyCommand(state,account,catalogue,{action:'claim-reward',rewardId:'welcome'},start+1);
 const receipt=applyCommand(state,account,catalogue,{action:'open-pack'},start+1);
 assert.deepEqual(receipt,{type:'pack-exchange',packType:'welcome',gold:300});
 assert.equal(state.gold,600);
 assert.equal(state.freePacks,9);
 assert.equal(state.welcomePacksRemaining,9);
 assert.equal(state.ownedIds.length,1656);
});

test('earned packs keep their tier after promotion and older standard rewards stay redeemable',()=>{
 const state=newCareer(account,catalogue,start+1);
 state.journey.stage=3;
 state.eloMilli=1401000;
 state.rewards.push({id:'promotion:4',title:'League One promotion',gold:0,packs:1,packType:'standard',claimed:false});
 applyCommand(state,account,catalogue,{action:'claim-reward',rewardId:'promotion:4'},start+1);
 assert.equal(publicCareer(state,account,catalogue,start+1).pack.key,'standard');
 applyCommand(state,account,catalogue,{action:'open-pack'},start+1,{rng:n=>n-1});
 assert.equal(publicCareer(state,account,catalogue,start+1).pack.key,'recruit5');
});

test('fielding the first signing ends assessment matchmaking at the next kickoff',()=>{
 const state=newCareer(account,catalogue,start+1);
 const assessment=state.active;
 assert(!/ (first team|reserves)$/i.test(assessment.fixture.teams[1].name));
 applyCommand(state,account,catalogue,{action:'claim-reward',rewardId:'welcome'},start+1);
 const {players}=applyCommand(state,account,catalogue,{action:'open-pack'},start+1,{rng:n=>n-1});
 assert.equal(state.active,assessment);
 const keeper=players.find(player=>player.gamePositions.includes('GK'));
 assert(keeper);
 const xi=[keeper.id,...state.lineup.slice(1)];
 applyCommand(state,account,catalogue,{action:'set-lineup',lineup:xi},start+1);
 assert(!state.active.fixture.teams[1].name.endsWith(' first team'));
 assert.equal(assessment.opponentOvr-state.active.opponentOvr,25);
});

test('live tactics are authenticated, slot-bound, persistent and deterministic',async()=>{
 const {createCareerMatch,managerRecipe}=await import('../src/manager-tactics.mjs');
 const h=harness();const initial=await h.request({action:'sync'});const slot=initial.data.active.slot;
 h.setNow(start+60000);
 const command={action:'set-tactics',commandId:randomUUID(),slot,mode:'Attacking',press:true};
 const result=await h.request(command);assert.equal(result.status,200);assert.equal(result.data.receipt.tick,801);
 assert.equal(result.data.active.fixture.management.commands[0].mode,'Attacking');
 assert.deepEqual(result.data.tactics,{mode:'Attacking',press:true,manual:true});
 const repeat=await h.request(command);assert.deepEqual(repeat.data.receipt,result.data.receipt);assert.equal(repeat.data.active.fixture.management.commands.length,1);
 const denied=await h.request({...command,commandId:randomUUID(),slot:slot-1});assert.equal(denied.status,409);
 const recipe=result.data.active;const replay=createCareerMatch(recipe.fixture);advanceScheduledPlayback(replay,ms);
 assert.deepEqual(readState(replay).score,simulateFixture(recipe).score);
 h.setNow(start+ms);const settled=await h.request({action:'sync'});assert.equal(settled.data.active.slot,slot+1);
 assert.deepEqual(settled.data.active.fixture.management,managerRecipe(result.data.tactics));
 assert.equal(settled.data.claimableGold,100);
});
test('management changes actual shape and press reach, preserving legacy fixtures',async()=>{
 const {createCareerMatch,managerRecipe}=await import('../src/manager-tactics.mjs');
 const s=newCareer(account,catalogue,start),fixture=s.active.fixture;
 const a=createCareerMatch(fixture),b=createScheduledMatch(fixture);
 advanceScheduledPlayback(a,30000);advanceScheduledPlayback(b,30000);assert.deepEqual(readState(a),readState(b));
 const make=(mode,press)=>{const m=createCareerMatch({...fixture,management:managerRecipe({mode,press,manual:true})});advanceScheduledPlayback(m,30000);return m;};
 const attack=make('Attacking',true),defend=make('Defensive',false);
 assert.notDeepEqual(readState(attack).players,readState(defend).players);
 assert.equal(attack.settings.mentalities.ManagerHome.pressers,attack.settings.mentalities.Attacking.pressers+3);
 assert.equal(attack.settings.mentalities.ManagerHome.depth,attack.settings.mentalities.Attacking.depth+3);
 advanceScheduledPlayback(attack,130000);assert.equal(attack.teams[0].mentality,'ManagerHome');
});

test('one qualifying result survives concurrent sync without repeating promotion rewards',async()=>{
 const h=harness();
 await h.request({action:'sync'});
 const saved=h.store.data.get(account.id).state;
 saved.journey.stage=3;saved.eloMilli=1199000;
 saved.starters=saved.starters.map(player=>({...player,ovr:80,attributes:Object.fromEntries(Object.keys(player.attributes).map(key=>[key,80]))}));
 saved.active=createFixture(account,saved,catalogue,saved.active.slot);
 await h.request({action:'sync'});
 const initial=h.store.data.get(account.id).state;
 h.setNow(start+19*ms);
 while((await h.request({action:'sync'})).data.pendingMatches){}
 assert.equal(h.store.data.get(account.id).state.divisionIndex,3);
 h.setNow(start+20*ms);
 const results=await Promise.all([h.request({action:'sync'}),h.request({action:'sync'})]);
 assert.equal(results.reduce((n,r)=>n+r.data.settled,0),1);
 const data=h.store.data.get(account.id);
 const decisions=data.fixtures.flatMap(r=>r.seasonDecision?[r.seasonDecision]:[]);
 assert.equal(decisions.length,1);assert.equal(decisions[0].number,1);
 assert.equal(decisions[0].points,60);assert.equal(decisions[0].to,4);
 assert.equal(data.state.rewards.filter(r=>r.id==='promotion:4').length,1);
 assert.equal(results[0].data.division,'League One');assert.equal(results[0].data.leagueTable.division,'League One');assert.equal(results[0].data.leagueTable.self.points,0);assert.equal(results[0].data.leagueTable.self.played,0);assert.equal(results[0].data.stats.played,20);
 assert.equal(results[0].data.seasonKey,undefined);
 assert.equal(results[0].data.journey.season.last.roll,undefined);
});

test('poor recent League One form relegates once and allows deterministic League Two recovery',()=>{
 const s=newCareer(account,catalogue,start);
 s.journey.stage=3;s.eloMilli=1201000;
 s.seasonKey='test-recovery';
 s.active=createFixture(account,s,catalogue,s.active.slot);
 const settleTo=(matches,simulate)=>{
  const now=start+matches*ms,decisions=[];
  while(pendingMatches(s,now))for(const record of settleDue(s,account,catalogue,now,{simulate})){
   if(record.seasonDecision)decisions.push(record.seasonDecision);
  }
  return decisions;
 };
 assert.equal(settleTo(39,()=>({score:[0,2]})).length,0);
 assert.equal(settleTo(40,()=>({score:[0,2]}))[0].to,3);
 assert.equal(s.active.division,'League Two');assert.equal(s.lastDivisionChange.promoted,false);assert(s.divisionTable.rows.every(r=>r.played===0&&r.points===0));
 s.starters=s.starters.map(player=>({...player,ovr:86,attributes:Object.fromEntries(Object.keys(player.attributes).map(key=>[key,86]))}));
 const decisions=settleTo(60,win);
 assert(decisions.some(decision=>decision.from===3&&decision.to===4));
 assert.equal(decisions.length,1);
 assert.equal(s.rewards.filter(reward=>reward.id==='promotion:4').length,1);
});

test('promotion requires every target, with no random roll or season deadline',()=>{
 for(const tier of [3,4,5]){
  const target=PROMOTION_TARGETS[tier];
  function scenario({played=target.matches-1,quality=target.quality,points=target.points,legacy=false}={}){
   const priorPoints=points-3, wins=Math.floor(priorPoints/3),draws=priorPoints%3;
   const form=[...Array(wins).fill(3),...Array(draws).fill(1)];
   while(form.length<19)form.push(0);
   const season={number:7,startSlot:1,played,won:Math.floor(played/2),drawn:0,eloDelta:0,openingQuality:quality,closingQuality:Array(4).fill(quality),...(legacy?{endSlot:480,promotionRules:2}:{form})};
   const state={accountId:account.id,divisionIndex:tier,season,eloMilli:DIVISIONS[tier].min,
    recent:legacy?form.map((p,i)=>({slot:i+1,divisionBefore:DIVISIONS[tier].name,score:p===3?[2,0]:p===1?[0,0]:[0,2]})).reverse():[]};
   const a={slot:played+1,lineupStrength:{quality},division:DIVISIONS[tier].name};
   const decision=settleSeason(state,DIVISIONS,a,[2,0],0);
   return {state,decision};
  }
  assert.equal(scenario({played:target.matches-2}).decision,null);
  assert.equal(scenario({quality:target.quality-1}).decision,null);
  assert.equal(scenario({points:target.points-1}).decision,null);
  const exact=scenario();
  assert.equal(exact.decision.to,tier+1);assert.equal(exact.decision.points,target.points);
  assert.equal(exact.state.season.played,0);assert.deepEqual(exact.state.season.form,[]);
  assert.equal(exact.state.season.number,8);
  const old=scenario({legacy:true,played:target.matches+10});
  assert.equal(old.decision.to,tier+1);assert.equal(old.decision.roll,undefined);
  const held=scenario({quality:target.quality-1,played:500});
  assert.equal(held.state.season.number,7);assert.equal(held.state.season.played,501);
  assert.equal(seasonView(held.state,DIVISIONS,{quality:target.quality-1}).promotion.ready,false);
 }
});

test('starter form is rolling: old wins cannot trigger promotion after a long losing run',()=>{
 const s=newCareer(account,catalogue,start);
 const play=score=>settleDue(s,account,catalogue,(s.active.slot+1)*ms,{simulate:()=>({score})});
 play([2,0]);play([2,0]);for(let i=0;i<10;i++)play([0,2]);
 assert.equal(s.journey.stage,0);assert.equal(s.journey.wins,0);
 play([2,0]);play([2,0]);play([2,0]);
 assert.equal(s.journey.stage,1);assert.equal(s.journey.wins,0);
});

test('a second device cannot overwrite a newer saved formation with a stale revision',()=>{
 const s=newCareer(account,catalogue,start+1);
 const ids=[s.starters[11].id,...s.lineup.slice(1)];
 applyCommand(s,account,catalogue,{action:'set-lineup',lineup:ids,expectedRevision:0},start+1);
 assert.equal(publicCareer(s,account,catalogue,start+1).lineupRevision,1);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'set-lineup',lineup:s.starters.slice(0,11).map(p=>p.id),expectedRevision:0},start+1),/another device/);
 assert.deepEqual(s.lineup,ids);
});


test('saved player histories backfill from settled fixtures without changing career totals',()=>{
 const slots=ROLES.map((role,i)=>({id:`p${i}`,role}));
 const game=(slot,goals)=>({slot,opponent:'Away Club',score:[goals,0],roles:ROLES,
  players:slots.map(p=>({id:p.id,goals,assists:0,tackles:1,saves:0}))});
 const state={performance:{players:{p0:{appearances:26,goals:77}}}};
 const matches=Array.from({length:7},(_,i)=>game(i,i));
 restorePlayerHistory(state,[matches[6],...matches]);
 assert.deepEqual(state.performance.players.p0.recent.map(r=>r.slot),[6,5,4,3,2]);
 assert(state.performance.players.p0.recent.every(r=>r.role==='GK'));
 assert.equal(state.performance.players.p0.appearances,26);
 assert.equal(state.performance.players.p0.goals,77);
 assert.equal(state.performance.historyVersion,1);
});

test('wave 2 claims match gold once across concurrent devices and command retries',async()=>{
 const h=harness();
 await h.request({action:'sync'});
 h.store.data.get(account.id).state.gold=1200;
 h.setNow(start+2*ms);
 const before=await h.request({action:'sync'});
 assert.equal(before.data.gold,1200);
 assert.equal(before.data.claimableGold,200);
 const claim={action:'claim-gold',commandId:randomUUID(),expectedRevision:before.data.goldClaimRevision};
 const [a,b]=await Promise.all([h.request(claim),h.request({...claim,commandId:randomUUID()})]);
 assert.deepEqual([a.status,b.status],[200,409]);
 assert.equal(a.data.gold,1400);assert.equal(a.data.claimableGold,0);
 const retry=await h.request(claim);
 assert.deepEqual(retry.data.receipt,a.data.receipt);
 assert.equal(retry.data.gold,1400);
 h.setNow(start+3*ms);
 assert.equal((await h.request({action:'sync'})).data.claimableGold,100);
 assert.equal((await h.request({...claim,commandId:randomUUID()})).status,409);
});

test('daily rewards use UTC days and every seventh claim grants a pack exactly once',()=>{
 const s=newCareer(account,catalogue,start);
 for(let i=0;i<7;i++){
  const now=start+i*UTC_DAY_MS;
  s.lastSettledSlot=Math.floor(now/ms)-1;
  const day=publicCareer(s,account,catalogue,now).dailyLogin;
  assert.equal(day.claimed,false);
  const body={action:'claim-daily',day:day.day};
  const receipt=applyCommand(s,account,catalogue,body,now);
  assert.equal(publicCareer(s,account,catalogue,now).dailyLogin.claimed,true);
  assert.equal(receipt.packs,i===6?1:0);
  assert.throws(()=>applyCommand(s,account,catalogue,body,now),/already claimed/);
 }
 assert.equal(s.freePacks,1);assert.equal(s.gold,900);
});

test('Elo display migration preserves raw rating, membership, old gold and milestone claims',async()=>{
 const s=newCareer(account,catalogue,start);
 s.journey.stage=3;s.divisionIndex=3;s.eloMilli=1177000;s.gold=4321;
 delete s.peakEloMilli;
 await restoreCareerHistory(s,{historicPeak:async()=>1210000});
 const view=publicCareer(s,account,catalogue,start);
 assert.equal(view.division,'League Two');assert.equal(view.eloMilli,1177000);assert.equal(view.gold,4321);
 assert.deepEqual([500000,1000000,1200000,1400000,1600000,2100000].map(managerElo),[100,500,900,2000,3500,5689]);
 assert.equal(view.manager.next.points,900);
 const reward=applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'elo:900'},start);
 assert.equal(reward.packs,1);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'elo:900'},start),/already claimed/);
 assert.equal(s.divisionIndex,3);
});

test('Daily Store keeps one slate until UTC midnight and rejects old quotes',()=>{
 const state=newCareer(account,catalogue,start);state.gold=200000;
 const old=shopFor(catalogue,start);
 assert.deepEqual(shopFor(catalogue,start+UTC_DAY_MS-1),old);
 const now=start+UTC_DAY_MS;state.lastSettledSlot=Math.floor(now/ms)-1;
 assert.equal(old.nextRefresh,now);
 assert.notDeepEqual(shopFor(catalogue,now).players,old.players);
 assert.throws(()=>applyCommand(state,account,catalogue,{action:'buy-player',shopSlot:old.slot,playerId:old.players[0].id},now),/refreshed/);
 assert.equal(state.gold,200000);
});

test('scheduled worker and normal sync settle the same genuine offline fixture exactly once',async()=>{
 const h=harness({simulate:simulateFixture});
 await h.request({action:'sync'});
 const active=copy(h.store.data.get(account.id).state.active);
 h.setNow(start+ms);
 const clock=()=>start+ms;
 await Promise.all([
  settleOfflineCareers({store:h.store,accounts:new Map([[account.id,account]]),catalogue,clock}),
  h.request({action:'sync'})
 ]);
 const saved=h.store.data.get(account.id);
 assert.equal(saved.fixtures.length,1);
 assert.equal(saved.state.stats.played,1);
 assert.deepEqual(saved.fixtures[0].score,simulateFixture(active).score);
 assert.equal(saved.state.claimableGold,saved.fixtures[0].gold);
});

test('offline deployment accepts only the original preview or a distinct published worker',()=>{
 const workerSite='66d49b35-dd05-47e4-8730-edf30ba43779';
 const deploy=(id,context,published=true)=>({site:{id},deploy:{context,published}});
 assert(isGamePreview(deploy(PREVIEW_SITE,'deploy-preview',false)));
 assert(!isGamePreview(deploy(workerSite,'deploy-preview',false)));
 assert(!isGamePreview(deploy(PREVIEW_SITE,'production')));
 assert(!isPublishedWorker(deploy(PREVIEW_SITE,'production'),PREVIEW_SITE));
 assert(!isPublishedWorker(deploy(workerSite,'production',false),workerSite));
 assert(!isPublishedWorker(deploy(workerSite,'deploy-preview'),workerSite));
 assert(isPublishedWorker(deploy(workerSite,'production'),workerSite));
});

test('offline worker reports which configuration is missing without exposing any supplied value',()=>{
 assert.equal(offlineWorkerConfigurationIssue(undefined),'missing-preview-database');
 assert.equal(offlineWorkerConfigurationIssue(' '),'missing-preview-database');
 assert.equal(offlineWorkerConfigurationIssue('database-url'),null);
 assert.equal(offlineWorkerConfigurationIssue('database-url',undefined),null,'no account-store token is required');
});

test('automatic preview database registration only runs on the game preview build',()=>{
 const preview={SITE_ID:PREVIEW_SITE,CONTEXT:'deploy-preview',BRANCH:'v44-match-preview'};
 assert(isOfflinePreviewBuild(preview));
 assert(!isOfflinePreviewBuild({...preview,CONTEXT:'production'}));
 assert(!isOfflinePreviewBuild({...preview,CONTEXT:'branch-deploy'}));
 assert(!isOfflinePreviewBuild({...preview,BRANCH:'other-preview'}));
 assert(!isOfflinePreviewBuild({...preview,SITE_ID:'worker-site'}));
});

test('two independent clubs settle offline and reconnect to their own fixtures and gold',async()=>{
 const h=harness({simulate:simulateFixture});
 await h.request({action:'sync'});
 h.setNow(start+ms+1);
 await h.request({action:'sync'},{cookie:'test-other'});
 const tokenA='test-session',tokenB='test-other';
 const accounts=new Map([[account.id,account],[other.id,other]]);
 const dueAt=start+3*ms;
 const options={store:h.store,accounts,catalogue,clock:()=>dueAt};
 const result=await settleOfflineCareers(options);
 assert.deepEqual(result,{careers:2,fixtures:4,failures:0,selected:2});
 assert.equal((await settleOfflineCareers(options)).fixtures,0);

 h.setNow(dueAt);
 for(const [club,cookie,count] of [[account,tokenA,3],[other,tokenB,1]]){
  const saved=h.store.data.get(club.id);
  assert.equal(saved.fixtures.length,count);
  assert(saved.fixtures.every(match=>match.recipe.fixture.teams[0].name===club.club));
  const balance=saved.fixtures.reduce((gold,match)=>gold+match.gold,0);
  const {data}=await h.request({action:'sync'},{cookie});
  assert.equal(data.settled,0);
  assert.equal(data.account.id,club.id);
  assert.equal(data.stats.played,count);
  assert.equal(data.claimableGold,balance);
 }
});

test('all 480 scheduled slots settle with no browser or orphaned-account starvation',async()=>{
 const store=new MemoryCareerStore();
 const initial=newCareer(account,catalogue,start);
 await store.transact(other.id,()=>newCareer(other,catalogue,start-60*ms),()=>{});
 await store.transact(account.id,()=>initial,()=>{});
 const accounts=new Map([[account.id,account]]);
 for(let slot=1;slot<=480;slot++){
  const result=await settleOfflineCareers({store,accounts,catalogue,clock:()=>start+slot*ms,accountLimit:1,simulate:win});
  assert.equal(result.fixtures,1);
  assert.equal(result.failures,0);
 }
 const saved=store.data.get(account.id);
 assert.deepEqual(saved.fixtures.map(f=>f.slot),Array.from({length:480},(_,index)=>initial.active.slot+index));
 assert.equal(saved.state.claimableGold,saved.fixtures.reduce((n,f)=>n+(f.gold??f.record?.gold??0),0)||saved.state.claimableGold);
 assert(saved.state.claimableGold>=48000);
 assert.equal(store.data.get(other.id).fixtures.length,0);
 const retry=await settleOfflineCareers({store,accounts,catalogue,clock:()=>start+480*ms,simulate:win});
 assert.equal(retry.fixtures,0);
});

test('old career standings restore from immutable current-division ledger without changing lifetime totals',async()=>{
 const h=harness();await h.request({action:'sync'});h.setNow(start+4*ms);
 const a=await h.request({action:'sync'});assert.equal(a.data.leagueTable.self.played,4);
 const saved=h.store.data.get(account.id),expected=copy(saved.state.divisionTable);delete saved.state.divisionTable;
 const b=await h.request({action:'sync'});assert.deepEqual(h.store.data.get(account.id).state.divisionTable,expected);assert.equal(b.data.leagueTable.self.points,12);assert.equal(b.data.stats.played,4);
});

test('paid shop refresh costs 100, stays until midnight and rejects stale quotes',()=>{
 const s=newCareer(account,catalogue,start);s.gold=200;
 const before=shopFor(catalogue,start,s);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'refresh-shop',shopSlot:before.slot,expectedPrice:1},start),/price/i);
 const first=applyCommand(s,account,catalogue,{action:'refresh-shop',shopSlot:before.slot,expectedPrice:100},start);
 const after=shopFor(catalogue,start,s);
 assert.equal(s.gold,100);assert.equal(first.slot,after.slot);assert.notDeepEqual(after.players,before.players);
 assert.deepEqual(after,shopFor(catalogue,start+1000,s));
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'refresh-shop',shopSlot:before.slot,expectedPrice:100},start),/changed/i);
 assert.equal(s.gold,100);assert.equal(shopFor(catalogue,start+UTC_DAY_MS,s).slot,before.slot+1);
});
test('fixed future match economy keeps old recipes and caps goal rewards',async()=>{
 const {matchReward}=await import('../server/career.mjs');
 assert.equal(matchReward([3,1],{economyRevision:6}),145);
 assert.equal(matchReward([2,2],{economyRevision:6}),80);
 assert.equal(matchReward([2,3],{economyRevision:6}),55);
 assert.equal(matchReward([0,1],{economyRevision:6}),25);
 assert.equal(matchReward([9,0],{economyRevision:6}),160);
 assert.equal(matchReward([9,0],{earnings:[325,163,65]}),325);
});

test('reduced future match earnings are 20 percent lower and preserve earlier fixtures and balances',async()=>{
 const {matchReward,REDUCED_EARNINGS_START_MS}=await import('../server/career.mjs');
 const before=REDUCED_EARNINGS_START_MS-ms;
 const s=newCareer(account,catalogue,before);
 s.gold=1500;s.claimableGold=350;
 assert.equal(s.active.economyRevision,6);
 const old=copy(s.active);
 const next=createFixture(account,s,catalogue,s.active.slot+1);
 assert.equal(next.economyRevision,7);
 assert.deepEqual(next.earnings,[80,40,20]);
 for(const score of [[1,0],[3,1],[0,0],[2,2],[2,3],[0,1],[9,0]]){
  assert.equal(matchReward(score,next),matchReward(score,old)*0.8);
 }
 const records=settleDue(s,account,catalogue,REDUCED_EARNINGS_START_MS+ms,{simulate:win});
 assert.deepEqual(records.map(r=>r.economyVersion),[6,7]);
 assert.deepEqual(records.map(r=>r.gold),[130,104]);
 assert.equal(s.gold,1500);
 assert.equal(s.claimableGold,584);
});

test('new rules sell only the Premier League pack; earned free packs retain their type',async()=>{const {FINAL_RULES_START_MS}=await import('../server/career.mjs');const now=FINAL_RULES_START_MS+1,s=newCareer(account,catalogue,now);s.gold=2000;assert.deepEqual(publicCareer(s,account,catalogue,now).packs.map(p=>p.key),['standard']);assert.throws(()=>applyCommand(s,account,catalogue,{action:'open-pack',packKey:'recruit0',expectedPrice:300,paid:true},now),/Pack changed/);assert.equal(s.gold,2000);s.freePacks=1;s.freePackTypes=['recruit0'];assert.equal(publicCareer(s,account,catalogue,now).pack.key,'recruit0');const paid=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'standard',expectedPrice:1000,paid:true},now,{rng:n=>0});assert.equal(paid.spent,1000);assert.equal(s.freePacks,1);assert.equal(s.gold,1000);});

test('division notification acknowledgement only applies to the latest real change',async()=>{
 const {acknowledgeDivisionChange}=await import('../server/career.mjs');
 const s={lastDivisionChange:{id:'1:League Two',to:'League Two'}};
 assert.equal(acknowledgeDivisionChange(s,'old'),false);
 assert.equal(acknowledgeDivisionChange(s,'1:League Two'),true);
 assert.equal(s.seenDivisionChange,'1:League Two');
 s.lastDivisionChange={id:'2:League One',to:'League One'};
 assert.equal(acknowledgeDivisionChange(s,'1:League Two'),false);
 assert.equal(acknowledgeDivisionChange(s,'2:League One'),true);
});
test('public club details exclude private account and economy state',async()=>{
 const {publicClubProfile}=await import('../server/career.mjs');
 const s=newCareer(account,catalogue,start);
 s.stats={played:20,won:12,drawn:3,lost:5,goalsFor:36,goalsAgainst:22};s.recent=[{outcome:'won',score:[3,1],opponent:'test opponent',gold:999}];
 const profile=publicClubProfile(s,{...account,username:'test',passwordHash:'private'},catalogue);
 assert.deepEqual(profile.stats,s.stats);assert.deepEqual(profile.recent,[{outcome:'won',score:[3,1],opponent:'test opponent'}]);
 assert.equal(profile.lineup.length,11);assert.equal(profile.account.club,account.club);
 assert.deepEqual(profile.lineup.map(p=>p.id),s.lineup);assert.deepEqual(profile.lineup.map(p=>p.position),ROLES);
 assert.equal(profile.lineup[0].position,'GK');assert.equal(profile.account.passwordHash,undefined);
 assert.equal(profile.gold,undefined);assert.equal(profile.inventory,undefined);
 assert.equal(publicClubProfile(null,account,catalogue).started,false);
});

test('server automatic XI selects from actual owned players and persists the best legal formation',async()=>{
 const {bestFormation,formationScore}=await import('../src/squad-tools.mjs');
 const {FORMATIONS}=await import('../src/vendor/match-sim/integration/index.mjs');
 const s=newCareer(account,catalogue,start+1);
 const upgrades=catalogue.clubs.flatMap(c=>c.players).filter(p=>p.ovr>=80);
 s.ownedIds=upgrades.map(p=>p.id);
 const roster=[...s.starters,...upgrades],best=bestFormation(roster,FORMATIONS,s.formation);
 const oldRevision=s.lineupRevision??0;
 const receipt=applyCommand(s,account,catalogue,{action:'set-lineup',auto:true,lineup:['unowned']},start+1);
 assert.equal(receipt.type,'lineup');assert.equal(s.formation,best.formation);assert.deepEqual(s.lineup,best.lineup);
 assert.equal(s.lineupRevision,oldRevision+1);
 assert.equal(formationScore(roster,FORMATIONS[s.formation].map(p=>p[0]),s.lineup).score,best.score);
});

test('auto best XI enters the active match before the balance activation, without changing elapsed play',async()=>{
 const {LIVE_GAMEPLAY_START_MS}=await import('../src/vendor/match-sim/dist/schedule.js');
 const {createCareerMatch}=await import('../src/manager-tactics.mjs');
 const {advanceToTick,simulateToResult}=await import('../src/vendor/match-sim/integration/index.mjs');
 const kickoff=LIVE_GAMEPLAY_START_MS-10*ms;
 const s=newCareer(account,catalogue,kickoff);
 const winger=catalogue.clubs.flatMap(c=>c.players).find(p=>p.position==='LW'&&p.ovr>=83);
 assert(winger);
 s.ownedIds.push(winger.id);
 const original=structuredClone(s.active.fixture),now=kickoff+60000;
 const receipt=applyCommand(s,account,catalogue,{action:'set-lineup',auto:true},now);
 assert.equal(receipt.type,'lineup');
 assert.equal(receipt.effectiveSlot,s.active.slot);
 assert(receipt.tick>0&&receipt.tick<2400);
 assert(s.lineup.includes(winger.id));
 assert.deepEqual(s.active.fixture.teams,original.teams);
 assert.equal(s.active.fixture.seed,original.seed);
 const before=createCareerMatch(original),after=createCareerMatch(s.active.fixture);
 advanceToTick(before,receipt.tick-1);advanceToTick(after,receipt.tick-1);
 const a=readState(after),b=readState(before);
 for(const key of ['tick','score','teams','possession','players','ball'])assert.deepEqual(a[key],b[key]);
 advanceToTick(after,1800);
 assert(after.teams[0].players.some(p=>p.source.id===winger.id));
 assert(after.events.some(e=>e.kind==='lineup'));
 const result=simulateToResult(after);
 assert.deepEqual(result,simulateFixture(s.active));
});

test('economy revision 8 stores at most 1,000 unclaimed match gold and sells the premier pack',async()=>{
 const {ECONOMY_V8_START_MS,MATCH_GOLD_STORAGE,matchReward}=await import('../server/career.mjs');
 const {PREMIER_PACK_PRICE,packOffer}=await import('../server/pack-balance.mjs');
 const before=ECONOMY_V8_START_MS-ms;
 const s=newCareer(account,catalogue,before);
 assert.notEqual(s.active.economyRevision,8);
 const next=createFixture(account,s,catalogue,s.active.slot+1);
 assert.equal(next.economyRevision,8);
 assert.equal(matchReward([2,1],next),matchReward([2,1],{...next,economyRevision:7}));
 const later=newCareer(account,catalogue,ECONOMY_V8_START_MS+ms);
 later.claimableGold=MATCH_GOLD_STORAGE-30;
 const records=settleDue(later,account,catalogue,ECONOMY_V8_START_MS+40*ms,{simulate:win});
 assert(records.length>3);
 assert.equal(later.claimableGold,MATCH_GOLD_STORAGE);
 assert.equal(records.reduce((n,r)=>n+r.gold,0),30);
 const view=publicCareer(later,account,catalogue,ECONOMY_V8_START_MS+40*ms);
 assert.equal(view.goldStorage,MATCH_GOLD_STORAGE);
 assert.deepEqual(view.packs.map(p=>[p.key,p.price]),[['premier',PREMIER_PACK_PRICE]]);
 // Earned free Premier League packs keep the original recipe.
 later.freePacks=1;later.freePackTypes=['standard'];
 assert.equal(packOffer(later,6,null,false,true,PREMIER_PACK_PRICE).key,'standard');
 // A bigger stored balance from before the limit is never taken away.
 const old=newCareer(account,catalogue,ECONOMY_V8_START_MS+ms);old.claimableGold=5000;
 settleDue(old,account,catalogue,ECONOMY_V8_START_MS+10*ms,{simulate:win});
 assert.equal(old.claimableGold,5000);
});


test('daily visits stack without crediting unvisited days and cannot be claimed twice',()=>{
 const s=newCareer(account,catalogue,start);
 for(const offset of [0,1,3,4,5,8,9]){
  const now=start+offset*UTC_DAY_MS;
  s.lastSettledSlot=Math.floor(now/ms)-1;
  publicCareer(s,account,catalogue,now);publicCareer(s,account,catalogue,now);
 }
 const now=start+9*UTC_DAY_MS,offer=publicCareer(s,account,catalogue,now).dailyLogin;
 assert.equal(offer.gold,900);assert.equal(offer.packs,1);
 const body={action:'claim-daily',day:offer.day};
 assert.equal(applyCommand(s,account,catalogue,body,now).packs,1);
 assert.equal(s.gold,900);assert.equal(s.freePacks,1);
 assert.throws(()=>applyCommand(s,account,catalogue,body,now),/already claimed/);
});
test('earned pack stacks keep their exact types and can be opened independently',()=>{
 const s=newCareer(account,catalogue,start+1);
 s.freePacks=3;s.freePackTypes=['welcome','recruit1','welcome'];s.welcomePacksRemaining=2;
 const view=publicCareer(s,account,catalogue,start+1);
 assert.deepEqual(view.freePackStacks.map(x=>[x.key,x.count]),[['welcome',2],['recruit1',1]]);
 const receipt=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'recruit1',expectedPrice:0},start+1,{rng:n=>Math.floor(n*.5)});
 assert.equal(receipt.packType,'recruit1');assert.deepEqual(s.freePackTypes,['welcome','welcome']);assert.equal(s.freePacks,2);
 assert.equal(s.welcomePacksRemaining,2);
});


test('modern economy has affordable cards, free two-hour rotations and distinct paid packs',async()=>{
 const {ECONOMY_V9_START_MS,PACKS,packOffer}=await import('../server/pack-balance.mjs');
 const {SHOP_ROTATION_MS}=await import('../server/career.mjs');
 const {ECONOMY_V10_START_MS}=await import('../server/economy-balance.mjs');
 const now=ECONOMY_V9_START_MS,s=newCareer(account,catalogue,now);
 const view=publicCareer(s,account,catalogue,now);
 assert.deepEqual(view.packs.map(p=>[p.key,p.price]),[['squad',650],['elite',1750]]);
 assert.equal(view.shop.players.length,13);assert.equal(view.shop.manualRefresh,false);
 assert.deepEqual(view.shop.players.map(p=>p.rarity),['Diamond','Super','Super','Super','Super','Rare','Rare','Rare','Rare','Uncommon','Uncommon','Base','Base']);
 assert(view.shop.players.filter(p=>p.rarity==='Base').every(p=>p.price<400));
 assert.deepEqual(shopFor(catalogue,Math.min(now+SHOP_ROTATION_MS,ECONOMY_V10_START_MS)-1,s),view.shop);
 assert.notEqual(shopFor(catalogue,now+SHOP_ROTATION_MS,s).slot,view.shop.slot);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'refresh-shop',shopSlot:view.shop.slot,expectedPrice:0},now),/refreshes free/);
 s.gold=1750;const receipt=applyCommand(s,account,catalogue,{action:'open-pack',packKey:'elite',expectedPrice:1750,paid:true},now,{rng:n=>Math.floor(n*.5)});
 assert.equal(receipt.spent,1750);assert.equal(receipt.players.length,3);assert.equal(s.gold,0);
 assert(PACKS.squad.odds[0]<PACKS.elite.odds[0]);
 assert.equal(packOffer({freePacks:1,freePackTypes:['division1']},1,'division1',false,true,1750,true).key,'division1');
});
test('modern promotion earns twenty tiered packs once and objective claims stack',async()=>{
 const {ECONOMY_V9_START_MS}=await import('../server/pack-balance.mjs');
 const now=ECONOMY_V9_START_MS,s=newCareer(account,catalogue,now);
 for(let i=0;i<10;i++)settleDue(s,account,catalogue,(s.active.slot+1)*ms,{simulate:win});
 const reward=s.rewards.find(r=>r.id==='promotion:1');
 assert.equal(reward.packs,20);assert.equal(reward.packType,'division1');
 const claimAt=s.active.slot*ms;
 assert.equal(applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:reward.id},claimAt).packs,20);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:reward.id},claimAt),/already claimed/);
 s.stats.won=51;s.stats.goalsFor=101;const v=publicCareer(s,account,catalogue,claimAt);
 assert(v.rewards.some(r=>r.id==='wins:10'&&!r.claimed));assert(v.rewards.some(r=>r.id==='wins:50'&&!r.claimed));assert(v.rewards.some(r=>r.id==='objective:goals:100'&&!r.claimed));
 assert.equal(v.objectives.find(o=>o.key==='wins').next.target,150);
 const objective=applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'wins:50'},claimAt);
 assert.equal(objective.packs,3);assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'wins:50'},claimAt),/already claimed/);
 assert.equal(publicCareer(s,account,catalogue,claimAt).matchGoldEarned,s.claimableGold);
});

test('opening the first free welcome pack directly redeems the starter grant exactly once',()=>{
 const s=newCareer(account,catalogue,start+1),now=start+1;
 const open={action:'open-pack',packKey:'welcome',expectedPrice:0,focus:'auto'};
 const first=applyCommand(s,account,catalogue,open,now,{rng:n=>Math.floor(n*.5)});
 assert.equal(first.packType,'welcome');assert.equal(first.spent,0);assert.equal(s.freePacks,9);
 assert.equal(s.rewards.find(r=>r.id==='welcome').claimed,true);
 const second=applyCommand(s,account,catalogue,open,now,{rng:n=>Math.floor(n*.5)});
 assert.equal(second.packType,'welcome');assert.equal(s.freePacks,8);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'claim-reward',rewardId:'welcome'},now));
});

test('empty clubs do not simulate or accrue match debt before starting a legal XI',()=>{
 const now=EMPTY_CLUB_START_MS+1,s=newCareer(account,catalogue,now);
 assert.equal(s.awaitingXI,true);assert.equal(s.active,null);assert.equal(s.starters.length,0);assert.equal(s.lineup.filter(Boolean).length,0);assert.equal(s.freePacks,10);
 const later=now+480*ms;
 assert.equal(pendingMatches(s,later),0);
 assert.deepEqual(settleDue(s,account,catalogue,later,{simulate:()=>{throw Error('must not simulate');}}),[]);
 const initial=publicCareer(s,account,catalogue,later);
 assert.equal(initial.inventory.length,0);assert.equal(initial.awaitingXI,true);assert.equal(initial.active,null);assert.equal(initial.objectives.length,3);assert.equal(initial.stats.played,0);
 assert.throws(()=>applyCommand(s,account,catalogue,{action:'start-career'},later),/Select 11 different players/);
 applyCommand(s,account,catalogue,{action:'set-tactics',mode:'Attacking',press:false},later);
 assert.equal(s.tactics.mode,'Attacking');
 applyCommand(s,account,catalogue,{action:'set-lineup',formation:'4-4-2',lineup:Array(11).fill(null)},later);
 assert.equal(s.formation,'4-4-2');
 let seed=2177;const rng=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n)};
 for(let i=0;i<10;i++)applyCommand(s,account,catalogue,{action:'open-pack',packKey:'welcome',expectedPrice:0,focus:'auto'},later,{rng});
 applyCommand(s,account,catalogue,{action:'set-lineup',auto:true},later);
 assert.equal(s.lineup.filter(Boolean).length,11);
 assert.equal(s.active,null);assert.equal(s.stats.played,0);
 const receipt=applyCommand(s,account,catalogue,{action:'start-career'},later);
 assert.equal(receipt.type,'career-start');assert.equal(s.awaitingXI,false);
 assert.equal(s.lastSettledSlot,s.active.slot-1);
 assert.equal(pendingMatches(s,later),0);assert.equal(s.claimableGold,0);assert(s.active.kickoffMs>=later);
 assert.equal(settleDue(s,account,catalogue,s.active.kickoffMs+ms,{simulate:win}).length,1);
});
