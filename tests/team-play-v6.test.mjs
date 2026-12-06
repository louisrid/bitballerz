import test from 'node:test';
import assert from 'node:assert/strict';
import {createScheduledMatch} from '../src/vendor/match-sim/integration/index.mjs';
import {TEAM_PLAY_START_MS,SCHEDULE} from '../src/vendor/match-sim/dist/schedule.js';
import {handleEncounter} from '../src/vendor/match-sim/dist/engine/play.js';
import {passOptions} from '../src/vendor/match-sim/dist/engine/passing.js';
import {coordinatedAttackRuns} from '../src/vendor/match-sim/dist/engine/movement.js';
import {unlockObjectives,objectivesView} from '../server/objectives.mjs';
const slot=TEAM_PLAY_START_MS/SCHEDULE.slotMs;
test('team protection persists after a short pass and old fixtures stay pinned',()=>{
 const m=createScheduledMatch({slot,seed:27});
 assert.equal(m.gameplayRevision,6);
 assert.equal(createScheduledMatch({slot:slot-1}).gameplayRevision,5);
 assert.equal(createScheduledMatch({slot,gameplayRevision:5}).gameplayRevision,5);
 const [a,b,c]=[m.players[5],m.players[12],m.players[13]];
 m.tick=100;m.gain(a);m.gain(b);
 const until=m.possessionProtectedUntil;
 assert.equal(until,m.tick+Math.ceil(6/m.dt));
 m.tick+=Math.ceil(2/m.dt);m.gain(c);
 assert.equal(m.possessionProtectedUntil,until);
 Object.assign(a,{x:c.x,y:c.y});m.settings.core.fouls=false;m.random=()=>0;
 handleEncounter(m,c);assert.equal(m.ball.owner,c.id);
});
test('safe one-twos are allowed but infinite two-player loops are not',()=>{
 const m=createScheduledMatch({slot,seed:27});
 const passer=m.players[5],previous=m.players[6],third=m.players[7];
 for(const p of m.teams[0].players)Object.assign(p,{x:5,y:5,vx:0,vy:0});
 for(const p of m.teams[1].players)Object.assign(p,{x:90,y:60,vx:0,vy:0});
 Object.assign(passer,{x:40,y:34});Object.assign(previous,{x:32,y:34});Object.assign(third,{x:48,y:34});
 m.gain(passer);m.passPair={from:previous.id,to:passer.id,returns:0};
 assert(passOptions(m,passer).some(o=>o.teammate.id===previous.id&&o.type==='short'));
 m.passPair.returns=1;
 assert(!passOptions(m,passer).some(o=>o.teammate.id===previous.id));
});
test('compact objectives have three ongoing slots, pack-only rewards, and no accumulated new backlog',()=>{
 const legacy={id:'wins:50',gold:500,packs:2,claimed:false};
 const s={stats:{won:1000,goalsFor:2000},ownedIds:[],rewards:[legacy]};
 unlockObjectives(s,2,true,true);
 assert.equal(objectivesView(s,true).length,3);assert.equal(s.rewards.length,1);
 s.stats.won+=500;unlockObjectives(s,2,true,true);unlockObjectives(s,2,true,true);
 const wins=s.rewards.filter(r=>r.id.startsWith('objective:v2:wins:'));
 assert.equal(wins.length,1);assert.equal(wins[0].gold,0);assert.equal(wins[0].packs,2);
 wins[0].claimed=true;unlockObjectives(s,2,true,true);
 const next=objectivesView(s,true).find(o=>o.key==='wins');
 assert.equal(next.value,0);assert.equal(next.next.target,80);assert.equal(s.rewards[0],legacy);
});

test('attacking movement sends several teammates into separate lanes on both flanks',()=>{
 const m=createScheduledMatch({slot,seed:27});
 const team=m.teams[0],owner=team.players.find(p=>p.role==='CM')??team.players[5];
 Object.assign(owner,{x:55,y:34});m.gain(owner);
 const runs=coordinatedAttackRuns(m,team,95);
 assert(runs.size>=3&&runs.size<=5);
 const targets=[...runs.values()];
 assert(targets.some(p=>p.y<=12));assert(targets.some(p=>p.y>=56));
 assert(targets.every(p=>p.x>55&&p.x<=94));assert(!runs.has(owner.id));
});
test('revision six is deterministic and completes a full fixture',()=>{
 const a=createScheduledMatch({slot,seed:401});a.run();
 const b=createScheduledMatch({slot,seed:401});b.run();
 assert(a.finished&&b.finished);assert.deepEqual(a.stats.teams.map(t=>t.goals),b.stats.teams.map(t=>t.goals));
 assert(a.events.some(e=>e.kind==='pass'));assert(a.events.some(e=>e.kind==='fullTime'));
});
