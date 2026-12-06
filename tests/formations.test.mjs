import test from 'node:test';
import assert from 'node:assert/strict';
import {FORMATIONS,createScheduledMatch,simulateToResult,SCHEDULE} from '../src/vendor/match-sim/integration/index.mjs';
import {FORMATIONS_ON_PITCH} from '../src/career-ui.mjs';
import {GAMEPLAY_BALANCE_START_MS} from '../src/vendor/match-sim/dist/schedule.js';
import {fictionalRoster} from '../server/career.mjs';
const slot=GAMEPLAY_BALANCE_START_MS/SCHEDULE.slotMs,shapes=Object.keys(FORMATIONS);
function club(shape,side){const pool=fictionalRoster('formation-test:'+side,75);return {id:'club'+side,name:'club '+side,formation:shape,players:FORMATIONS[shape].map(([role],i)=>{const template=pool.find(p=>p.position===role)||pool.find(p=>p.position===({LM:'LW',RM:'RW'}[role]));assert(template,role);return {id:'p'+i,name:role+' '+i,role,attributes:{...template.attributes}};})};}
test('all formations contain 11 distinct slots and complete a seeded scheduled match',()=>{assert(shapes.length>=30);for(let i=0;i<shapes.length;i++){const shape=shapes[i];assert.deepEqual(FORMATIONS_ON_PITCH[shape].flat().sort((a,b)=>a-b),Array.from({length:11},(_,j)=>j));const teams=[club(shape,0),club(shapes[(i+7)%shapes.length],1)];const match=createScheduledMatch({slot,seed:700+i,teams});assert.equal(match.gameplayRevision,2);const result=simulateToResult(match);assert.equal(result.ticks,2400);assert(match.finished);assert(match.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)));assert.deepEqual(result.score,simulateToResult(createScheduledMatch({slot,seed:700+i,teams})).score);}});
test('scheduled gameplay cutover keeps earlier fixtures on their original rules',()=>{assert.notEqual(createScheduledMatch({slot:slot-1}).gameplayRevision,2);assert.equal(createScheduledMatch({slot}).gameplayRevision,2);});

import {createManualMatch} from '../src/vendor/match-sim/integration/index.mjs';
import {createCareerMatch} from '../src/manager-tactics.mjs';
test('legacy revision two retains its stable seeded tactical bonus for historical replays',()=>{
 const teams=[club('4-3-3',0),club('4-3-3',1)];
 for(const seed of [1,27,88,999]){
  const m=createManualMatch({seed,teams,gameplayRevision:2});assert.equal(m.tacticalBoost(0,'Attacking'),1);assert.equal(m.tacticalBoost(0,'Defensive'),1);
  m.addCommand({kind:'mentality',team:0,value:'Attacking'});
  const a=m.tacticalBoost(0,'Attacking');assert(a>=1.08&&a<=1.17);assert.equal(m.tacticalBoost(0,'Defensive'),1);
  m.addCommand({kind:'mentality',team:0,value:'Defensive'});const d=m.tacticalBoost(0,'Defensive');assert(d>=1.08&&d<=1.17);
  m.addCommand({kind:'mentality',team:0,value:'Attacking'});assert.equal(m.tacticalBoost(0,'Attacking'),a);
  const fixture={slot,seed,teams,gameplayRevision:2,management:{version:1,initial:{mode:'Defensive',press:false,manual:true},commands:[]}};
  const career=createCareerMatch(fixture);assert.equal(career.tacticalBoost(0,'Defensive'),d);assert.equal(career.tacticalBoost(1,'Defensive'),1);
  const result=simulateToResult(career);assert.deepEqual(result.score,simulateToResult(createCareerMatch(fixture)).score);
 }
});

test('new manual matches use the same fixed tactical trade-offs as new careers',()=>{
 const teams=[club('4-3-3',0),club('4-3-3',1)];
 for(const seed of [1,27,88,999]){
  const m=createManualMatch({seed,teams});assert.equal(m.gameplayRevision,5);
  assert.equal(m.tacticalBoost(0,'Attacking'),1);
  m.addCommand({kind:'mentality',team:0,value:'Attacking'});
  assert.equal(m.tacticalBoost(0,'Attacking'),1.04);assert.equal(m.tacticalBoost(0,'Defensive'),.96);
  m.addCommand({kind:'mentality',team:0,value:'Defensive'});
  assert.equal(m.tacticalBoost(0,'Defensive'),1.04);assert.equal(m.tacticalBoost(0,'Attacking'),.96);
 }
});
