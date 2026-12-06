import test from 'node:test';
import assert from 'node:assert/strict';
import {shopClaimGroups,shopFreePacks,shopClaimPackRows} from '../src/shop-ui.mjs';
test('claim shows only the three current live quests and ignores every standalone reward',()=>{
 const reward=(id,claimed=false)=>({id,claimed,packs:2,gold:0});
 const objectives=['wins','goals','signings'].map(key=>({key,title:key,value:40,next:{target:40,packs:2,gold:0},rewardId:'objective:v2:'+key+':0'}));
 const rewards=[reward('welcome'),reward('promotion:1'),...objectives.map(o=>reward(o.rewardId)),...Array.from({length:20},(_,i)=>reward('wins:'+i)),reward('claimed',true)];
 const state={objectives,rewards,dailyLogin:{day:1,claimed:false,gold:150,packs:0},supply:{available:true}};
 const grouped=shopClaimGroups(state);
 assert.deepEqual(Object.keys(grouped),['objectives','activeRewards','otherRewards']);
 assert.deepEqual(grouped.objectives.map(o=>o.key),['wins','goals','signings']);
 assert.deepEqual(Object.keys(grouped.activeRewards),objectives.map(o=>o.rewardId));
 assert.equal(state.rewards.length,rewards.length);assert.equal(grouped.otherRewards.length,21);
 assert.deepEqual(shopClaimGroups({rewards:[reward('old:1')]}),{objectives:[],activeRewards:{},otherRewards:[reward('old:1')]});
});
test('unclaimed welcome packs appear as player packs without altering the ledger',()=>{
 const state={freePacks:2,freePackStacks:[{key:'progress4',name:'Pack',count:2}],rewards:[{id:'welcome',packs:10,claimed:false},{id:'promotion:1',packs:5,claimed:false}]};
 assert.deepEqual(shopFreePacks(state).map(p=>[p.key,p.count]),[['welcome',10],['progress4',2]]);
 assert.equal(state.freePacks,2);assert.equal(state.rewards[0].claimed,false);
 assert.deepEqual(shopFreePacks({...state,rewards:[{id:'welcome',packs:10,claimed:true}]}).map(p=>p.key),['progress4']);
});
test('all distinct earned pack stacks remain available with welcome packs prioritised',()=>{
 const stacks=[{key:'progress4',count:3},{key:'welcome',count:10},{key:'progress6',count:1},{key:'empty',count:0}];
 assert.deepEqual(shopFreePacks({freePackStacks:stacks}).map(s=>s.key),['welcome','progress4','progress6']);
 assert.equal(stacks[0].key,'progress4');
 assert.deepEqual(shopFreePacks({freePacks:0}),[]);
 assert.equal(shopFreePacks({freePacks:2,pack:{key:'progress0',name:'reward pack',odds:{available:false}}})[0].available,false);
});

test('identically named earned packs share a quantity but keep the actual available recipe',()=>{const s={freePackStacks:[{key:'division5',name:'Championship Reward Pack',count:2,available:false},{key:'progress5',name:'Championship Reward Pack',count:3,available:true},{key:'welcome',name:'Welcome Pack',count:1}]};assert.deepEqual(shopClaimPackRows(s).map(p=>[p.key,p.count]),[['welcome',1],['division5',2],['progress5',3]]);assert.equal(s.freePackStacks[0].count,2);assert.deepEqual(shopFreePacks(s).map(p=>p.count),[1,2,3]);});
