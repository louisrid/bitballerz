import test from 'node:test';
import assert from 'node:assert/strict';
import {FORMATIONS,KEEPER_ATTRIBUTES,OUTFIELD_ATTRIBUTES,simulateToResult,advanceToTick} from '../src/vendor/match-sim/integration/index.mjs';
import {createCareerMatch} from '../src/manager-tactics.mjs';
import {LIVE_GAMEPLAY_START_MS} from '../src/vendor/match-sim/dist/schedule.js';
const slot=LIVE_GAMEPLAY_START_MS/180000;
const side=n=>({id:'team'+n,name:'Team '+n,formation:'4-3-3',players:FORMATIONS['4-3-3'].map(([role],i)=>({id:n+':'+i,name:'Player '+n+':'+i,role,number:i+1,attributes:Object.fromEntries((role==='GK'?KEEPER_ATTRIBUTES:OUTFIELD_ATTRIBUTES).map(([k])=>[k,70]))}))});
test('live changes enter the current match, retained players keep identity, and replay credits each actual participant',()=>{
 const teams=[side(0),side(1)],initial=teams[0].players;
 const fresh={...initial[2],id:'sub',name:'Sub',attributes:{...initial[2].attributes,tackling:99}};
 const players=initial.map((p,i)=>i===2?fresh:p);
 const fixture={slot,seed:27,gameplayRevision:3,teams,lineupChanges:[{tick:400,formation:'4-3-3',players},{tick:1500,formation:'4-3-3',players:initial}]};
 const m=createCareerMatch(fixture);advanceToTick(m,399);assert.equal(m.players[2].source.id,'0:2');
 advanceToTick(m,900);assert(m.teams[0].players.some(p=>p.source.id==='sub'&&p.attrs.tackling===99));
 const result=simulateToResult(m);assert.equal(result.ticks,2400);
 assert(result.participantStats.some(p=>p.id==='sub'));assert.equal(result.participantStats.filter(p=>p.team===0).length,12);
 assert.deepEqual(result,simulateToResult(createCareerMatch(fixture)));
 for(const event of result.events.filter(e=>e.player!=null))assert(event.playerId);
});
