import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceScheduledPlayback,createPitchPlayback,createScheduledMatch} from '../src/vendor/match-sim/integration/index.mjs';
import {RUNNING_PASS_START_MS,SCHEDULE} from '../src/vendor/match-sim/dist/schedule.js';
import {advanceFlight,handleEncounter} from '../src/vendor/match-sim/dist/engine/play.js';
import {launchPass,passOptions} from '../src/vendor/match-sim/dist/engine/passing.js';

const slot=RUNNING_PASS_START_MS/SCHEDULE.slotMs;

function setUp(revision){
 const match=createScheduledMatch({slot,seed:27,gameplayRevision:revision});
 for(const player of match.players)Object.assign(player,{x:90,y:58,vx:0,vy:0});
 const [passer,receiver,opponent]=[match.players[5],match.players[6],match.players[12]];
 Object.assign(passer,{x:41,y:34});
 Object.assign(receiver,{x:51,y:34,vx:3});
 Object.assign(opponent,{x:45,y:34});
 match.tick=100;
 match.settings.core.fouls=false;
 match.random=()=>0;
 match.gain(opponent);
 match.gain(passer);
 return {match,passer,receiver,opponent};
}

test('new fixtures lead a moving short-pass receiver and older recipes still aim at their feet',()=>{
 assert.equal(createScheduledMatch({slot:slot-1}).gameplayRevision,6);
 assert.equal(createScheduledMatch({slot}).gameplayRevision,7);
 for(const revision of [6,7]){
  const {match,passer,receiver}=setUp(revision);
  const option=passOptions(match,passer).find(o=>o.type==='short'&&o.teammate===receiver);
  assert(option);
  if(revision===6)assert.equal(option.destination.x,receiver.x);
  else assert(option.destination.x>receiver.x&&option.destination.x<receiver.x+3);
 }
});

test('a recovering team cannot be intercepted in flight or tackled on receipt inside the same protection window',()=>{
 for(const revision of [6,7]){
  const {match,passer,receiver,opponent}=setUp(revision);
  const expiry=match.possessionProtectedUntil;
  assert.equal(expiry,match.tick+Math.ceil(6/match.dt));
  match.tick+=Math.ceil(3/match.dt);
  launchPass(match,passer,{type:'short',destination:{x:receiver.x,y:receiver.y},teammate:receiver});
  while(match.ball.state==='travelling'&&match.tick<expiry){
   match.tick++;
   advanceFlight(match);
  }
  assert.equal(match.ball.owner,receiver.id);
  assert.equal(match.possessionProtectedUntil,expiry);
  Object.assign(opponent,{x:receiver.x,y:receiver.y});
  match.tick=expiry-1;
  handleEncounter(match,receiver);
  assert.equal(match.ball.owner,receiver.id);
  match.tick=expiry;
  match.settings.duel.looseChance=0;
  handleEncounter(match,receiver);
  assert.equal(match.ball.owner,opponent.id);
 }
});

test('pitch interpolation keeps the current tick and leaves deterministic match results intact',()=>{
 const fixture={slot,seed:791};
 const match=createScheduledMatch(fixture);
 const direct=createScheduledMatch(fixture);
 const playback=createPitchPlayback();
 const msPerTick=SCHEDULE.slotMs/match.endTicks;

 assert.equal(playback(match,0).previous,null);
 const frame=playback(match,1.5*msPerTick);
 assert.equal(match.tick,1);
 assert(frame.previous?.players.length===22);
 assert.equal(frame.alpha,.5);
 assert.equal(playback(match,12*msPerTick).previous,null);

 playback(match,SCHEDULE.slotMs);
 advanceScheduledPlayback(direct,SCHEDULE.slotMs);
 assert.equal(match.tick,direct.tick);
 assert.deepEqual(match.events,direct.events);
});
