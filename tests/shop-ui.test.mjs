import test from 'node:test';
import assert from 'node:assert/strict';
import {shopClaimGroups,shopFreePacks} from '../src/shop-ui.mjs';
test('claim inbox shows at most three priority rows and exactly three ongoing objectives without duplicated rewards',()=>{
 const reward=(id,claimed=false)=>({id,claimed,packs:2,gold:0});
 const objectives=['wins','goals','signings'].map(key=>({key,title:key,value:40,next:{target:40,packs:2,gold:0},rewardId:'objective:v2:'+key+':0'}));
 const rewards=[reward('welcome'),reward('promotion:1'),reward('promotion:2'),...objectives.map(o=>reward(o.rewardId)),...Array.from({length:20},(_,i)=>reward('wins:'+i)),reward('claimed',true)];
 const state={objectives,rewards,dailyLogin:{day:1,claimed:false,gold:150,packs:0}};
 const grouped=shopClaimGroups(state);
 assert.equal(grouped.ready.length,3);assert.equal(grouped.objectives.length,3);assert.equal(Object.keys(grouped.activeRewards).length,3);
 assert.equal(grouped.ready[0].reward.id,'welcome');assert.equal(grouped.ready[1].kind,'daily');
 const visible=[...grouped.ready,...grouped.more].map(r=>r.reward.id).filter(Boolean);
 assert(!visible.some(id=>objectives.some(o=>o.rewardId===id)));
 assert.equal(new Set(visible).size,visible.length);
 assert.equal(visible.length+Object.keys(grouped.activeRewards).length,rewards.filter(r=>!r.claimed).length);
 assert.equal(grouped.more.length,21);assert(!visible.includes('claimed'));
 assert.equal(state.rewards.length,rewards.length);
 const onlyLegacy=shopClaimGroups({rewards:[reward('old:1'),reward('old:2'),reward('old:3'),reward('old:4')]});
 assert.deepEqual(onlyLegacy.ready.map(r=>r.reward.id),['old:1','old:2','old:3']);
 assert.deepEqual(onlyLegacy.more.map(r=>r.reward.id),['old:4']);
 assert(!shopClaimGroups({...state,dailyLogin:{claimed:true}}).ready.some(r=>r.kind==='daily'));
});
test('all distinct earned pack stacks remain available with welcome packs prioritised',()=>{
 const stacks=[{key:'progress4',count:3},{key:'welcome',count:10},{key:'progress6',count:1},{key:'empty',count:0}];
 assert.deepEqual(shopFreePacks({freePackStacks:stacks}).map(s=>s.key),['welcome','progress4','progress6']);
 assert.equal(stacks[0].key,'progress4');
 assert.deepEqual(shopFreePacks({freePacks:0}),[]);
 assert.equal(shopFreePacks({freePacks:2,pack:{key:'progress0',name:'reward pack',odds:{available:false}}})[0].available,false);
});
