import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyNotice,selectMatchNotice} from '../src/match-notices.mjs';
const pass={tick:10,kind:'pass',team:0,player:6,target:9,action:'through',distanceMetres:30,advanceMetres:25,completionProbability:.5,forward:true};
const complete={tick:15,kind:'passComplete',team:0,player:6,receiver:9};
const shot={tick:20,kind:'shot',team:0,player:9,xg:.36,clearChance:true};
test('only difficult completed intended passes receive exceptional praise',()=>{
 assert.equal(classifyNotice([pass,complete],1).label,'insane pass');
 assert.equal(classifyNotice([{...pass,completionProbability:.8},complete],1).label,'great pass');
 assert.equal(classifyNotice([pass,{...complete,receiver:8}],1),null);
 assert.equal(classifyNotice([{...pass,restart:'kickoff'},complete],1),null);
 assert.equal(classifyNotice([pass],0),null);
});
test('shot outcomes, not player reputation, determine the notice',()=>{
 assert.equal(classifyNotice([shot,{tick:22,kind:'offTarget',team:0,player:9}],1).label,'awful miss');
 assert.equal(classifyNotice([shot,{tick:22,kind:'onTarget',team:0,player:9}],1).label,'good shot');
 assert.equal(classifyNotice([shot,{tick:22,kind:'save',team:1,player:11,shooter:9}],1).label,'great save');
 assert.equal(classifyNotice([{...shot,clearChance:false,xg:.02},{tick:22,kind:'offTarget',team:0,player:9}],1),null);
});
test('one fresh priority notice is selected, with no replay of older events',()=>{
 const events=[pass,complete,shot,{tick:22,kind:'save',team:1,player:11,shooter:9},{tick:23,kind:'tackle',team:0,player:4}];
 assert.equal(selectMatchNotice(events,1,23).label,'great save');
 assert.equal(selectMatchNotice(events,4,23).label,'tackle');
 assert.equal(selectMatchNotice(events,0,100),null);
 assert.equal(selectMatchNotice(events,events.length,23),null);
});

test('offside and rejected goals are distinct high-priority referee notices',()=>{
 const events=[{tick:10,kind:'tackle',team:0,player:4},{tick:11,kind:'offside',team:1,player:18},{tick:12,kind:'disallowedGoal',team:1,player:18,reason:'directRestart'}];
 assert.equal(classifyNotice(events,1).label,'offside');
 assert.equal(classifyNotice(events,1).tone,'flag');
 assert.equal(selectMatchNotice(events,0,12).label,'goal disallowed');
});

 test('meaningful shorter passes, ordinary shots and saves show more useful commentary',()=>{
  const short={...pass,action:'short',distanceMetres:14,advanceMetres:9,completionProbability:.85};
  assert.equal(classifyNotice([short,complete],1).label,'great pass');
  assert.equal(classifyNotice([{...short,distanceMetres:9,advanceMetres:5},complete],1).label,'good pass');
  const modest={...shot,clearChance:false,xg:.08};
  assert.equal(classifyNotice([modest,{tick:22,kind:'onTarget',team:0,player:9}],1).label,'good shot');
  assert.equal(classifyNotice([modest,{tick:22,kind:'save',team:1,player:11,shooter:9}],1).label,'good save');
 });
