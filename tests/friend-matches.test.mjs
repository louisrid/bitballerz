import test from 'node:test';
import assert from 'node:assert/strict';
import {roomPhase,acceptedFixture} from '../server/friend-matches.mjs';
import {createFriendMatch} from '../src/friend-match.mjs';
import {FORMATIONS,KEEPER_ATTRIBUTES,OUTFIELD_ATTRIBUTES,advanceScheduledPlayback,simulateToResult,readState} from '../src/vendor/match-sim/integration/index.mjs';
const team=(id,colour)=>({id,name:id,code:id.toUpperCase(),colour,formation:'4-3-3',players:FORMATIONS['4-3-3'].map(([role],i)=>({id:id+i,name:id+i,role,number:i+1,attributes:Object.fromEntries((i?OUTFIELD_ATTRIBUTES:KEEPER_ATTRIBUTES).map(([key])=>[key,70]))}))});
test('acceptance creates exactly 120 seconds of countdown and a 180-second shared match',()=>{
 const now=Date.UTC(2026,11,4,21,0);
 const r={status:'accepted',...acceptedFixture([{team:team('aaa','#ff0000'),mode:'Balanced',roster:[]},{team:team('bbb','#0000ff'),mode:'Balanced',roster:[]}],now,77)};
 assert.equal(r.kickoffAt-now,120000);assert.equal(r.endAt-r.kickoffAt,180000);
 assert.equal(roomPhase(r,now),'countdown');assert.equal(roomPhase(r,r.kickoffAt),'playing');assert.equal(roomPhase(r,r.endAt),'finished');
 r.fixture.tacticCommands[0].push({tick:150,mode:'Attacking'});
 r.fixture.tacticCommands[1].push({tick:220,mode:'Defensive'});
 const client=createFriendMatch(r.fixture);advanceScheduledPlayback(client,90000);
 assert.equal(client.teams[0].mentality,'Attacking');assert.equal(client.teams[1].mentality,'Defensive');
 advanceScheduledPlayback(client,180000);
 assert.deepEqual(readState(client).score,simulateToResult(createFriendMatch(r.fixture)).score);
});
