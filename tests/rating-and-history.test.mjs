import test from 'node:test';
import assert from 'node:assert/strict';
import {createScheduledMatch,simulateToResult,FORMATIONS,KEEPER_ATTRIBUTES,OUTFIELD_ATTRIBUTES} from '../src/vendor/match-sim/integration/index.mjs';
import {effectiveRating} from '../src/vendor/match-sim/dist/engine/tuning.js';
import {goalChance} from '../src/vendor/match-sim/dist/engine/shooting.js';
import {RATING_GAMEPLAY_START_MS,SCHEDULE} from '../src/vendor/match-sim/dist/schedule.js';
import {createCareerMatch} from '../src/manager-tactics.mjs';
import {buildClubHistory} from '../server/club-history.mjs';
import {recordPerformance} from '../server/journey.mjs';
const slot=RATING_GAMEPLAY_START_MS/SCHEDULE.slotMs;
const side=(n,formation='4-3-3',rating=80)=>({id:'team'+n,name:'Team '+n,formation,players:FORMATIONS[formation].map(([role],i)=>({id:n+':'+i,name:'Player '+n+':'+i,role,number:i+1,attributes:Object.fromEntries((role==='GK'?KEEPER_ATTRIBUTES:OUTFIELD_ATTRIBUTES).map(([k])=>[k,rating]))}))});
test('new gameplay revision retains old fixture recipe and avoids high-rating clipping',()=>{
 const old=createScheduledMatch({slot,gameplayRevision:4}),m=createScheduledMatch({slot,seed:42000});
 assert.equal(old.gameplayRevision,4);assert.equal(createScheduledMatch({slot:slot-1}).gameplayRevision,4);assert.equal(m.gameplayRevision,5);
 for(const key of ['finishing','defensive','tackling','saving','speed','passing','interceptions']){
  const values=[80,81,82,90,95,99,100].map(v=>effectiveRating(m.settings,key,v));
  for(let i=1;i<values.length;i++)assert(values[i]>values[i-1],key+': '+values.join(','));
 }
 assert.equal(effectiveRating(old.settings,'finishing',95),effectiveRating(old.settings,'finishing',99));
});
test('controlled shot chances reward finishing and goalkeeping without guaranteed goals',()=>{
 const m=createScheduledMatch({slot,seed:42000}),s=m.settings;
 const probability=(finishing,saving,range)=>{const fin=effectiveRating(s,'finishing',finishing)/100;
  const angle=2*Math.atan(7.32/(2*range)),factor=Math.max(.08,Math.min(1,angle/.55));
  const q=Math.max(.035,Math.min(.96,fin*s.shot.skillQuality+s.shot.distanceQuality*(1-range/37)+factor*s.shot.angleQuality));
  const clean=range<=13&&angle>=.4,long=1+(s.shot.longAccuracy-1)*Math.max(0,Math.min(1,(range-16.5)/6));
  const accuracy=Math.max(0,Math.min(clean?.97:1,(s.shot.accuracyBase+q*s.shot.accuracySkill)*long+(clean?.12+fin*.08:0)));
  return accuracy*goalChance(m,q,effectiveRating(s,'saving',saving),saving);
 };
 for(const range of [8,12,18,23]){
  const chances=[80,81,82,90,95,99].map(v=>probability(v,80,range));for(let i=1;i<chances.length;i++)assert(chances[i]>=chances[i-1],range+': '+chances.join(','));
  assert(probability(85,90,range)<=probability(85,80,range));assert(probability(85,80,range)<1);
 }
});
test('manager tactics have fixed trade-offs across seeds, no random stat buff or reroll',()=>{
 for(const seed of [42000,42319,42638]){
  for(const mode of ['Attacking','Balanced','Defensive']){
   const m=createCareerMatch({slot,seed,gameplayRevision:5,teams:[side(0),side(1)],management:{version:1,initial:{mode,press:false,manual:true},commands:[]}});
   assert.equal(m.tacticalBoost(0,'Attacking'),mode==='Balanced'?1:mode==='Attacking'?1.04:.96);
   assert.equal(m.tacticalBoost(0,'Defensive'),mode==='Balanced'?1:mode==='Defensive'?1.04:.96);
   assert.equal(m.tacticalBoost(1,'Attacking'),1);assert.equal(m.tacticalBoost(1,'Defensive'),1);
  }
 }
});
test('match events are replayable for the same seed and differ for different seeds and formations',()=>{
 const fixture={slot,seed:42000,gameplayRevision:5,teams:[side(0),side(1)]};
 const a=simulateToResult(createCareerMatch(fixture)),b=simulateToResult(createCareerMatch(fixture));
 assert.deepEqual(a,b);
 const different=simulateToResult(createCareerMatch({...fixture,seed:42319}));assert.notDeepEqual(a.events,different.events);
 const shape=simulateToResult(createCareerMatch({...fixture,teams:[side(0,'5-3-2'),side(1)]}));assert.notDeepEqual(a.events,shape.events);
 assert(a.events.some(e=>e.kind==='passComplete'));assert(a.events.some(e=>e.kind==='shot'));assert(a.events.some(e=>e.kind==='tackle'||e.kind==='interception'));
});
test('all-time club records include reserve players and keep goalkeeping records goalkeeper-only',()=>{
 const state={performance:{matches:50,players:{a:{goals:25,assists:8,appearances:40},b:{goals:50,assists:10,appearances:42},g:{cleanSheets:12,saves:60,appearances:35},d:{cleanSheets:99,tackles:120,interceptions:70,appearances:45}}}};
 const players=[{id:'a',name:'Starter',position:'ST',ovr:80},{id:'b',name:'Reserve',position:'ST',ovr:79},{id:'g',name:'Keeper',position:'GK',ovr:82},{id:'d',name:'Defender',position:'CB',ovr:82}];
 const history=buildClubHistory(state,players);
 assert.equal(history.matchesTracked,50);assert.equal(history.leaders.find(r=>r.key==='goals').player.id,'b');assert.equal(history.leaders.find(r=>r.key==='cleanSheets').player.id,'g');assert.equal(history.leaders.find(r=>r.key==='tackles').player.id,'d');assert.equal(buildClubHistory({},players).leaders.length,0);
});
test('late goalkeeper substitute does not earn a full clean sheet; tracked statistics remain genuine',()=>{
 const state={performance:{matches:0,players:{},team:{}}},active={slot,fixture:{gameplayRevision:5,teams:[side(0),side(1)]}};
 const result={score:[1,0],ticks:2400,statistics:{teams:[{goals:1},{}],players:Array.from({length:22},()=>({}))},events:[],participantStats:[{id:'keeper',team:0,role:'GK',name:'Starter keeper',ticksPlayed:2100,statistics:{saves:4}},{id:'subkeeper',team:0,role:'GK',name:'Sub keeper',ticksPlayed:300,statistics:{saves:1}}]};
 recordPerformance(state,active,result);assert.equal(state.performance.players.keeper.cleanSheets,1);assert.equal(state.performance.players.subkeeper.cleanSheets,0);assert.equal(state.performance.players.subkeeper.saves,1);
});
