import test from 'node:test';
import assert from 'node:assert/strict';
import {premierPoints,recordPremierPoints,unlockPremierMastery,premierMasteryView} from '../server/objectives.mjs';
import {PREMIER_MASTERY} from '../server/progression-balance.mjs';
test('top-flight milestones use genuine points, persist through relegation, and issue one reward per target',()=>{
 const s={divisionIndex:6,rewards:[],divisionTable:{division:'Premier League',rows:[{points:1498}]}};
 assert.equal(premierPoints(s),1498);recordPremierPoints(s,{division:'Premier League'},[2,1]);assert.equal(premierPoints(s),1501);
 unlockPremierMastery(s,6);unlockPremierMastery(s,6);
 assert.deepEqual(s.rewards.map(r=>[r.id,r.gold,r.packs,r.packType]),[['premier:1500',750,5,'progress6']]);
 s.rewards[0].claimed=true;s.divisionIndex=5;s.divisionTable={division:'Championship',rows:[{points:9000}]};
 recordPremierPoints(s,{division:'Championship'},[2,0]);assert.equal(premierPoints(s),1501);assert.equal(premierMasteryView(s,5).next.target,4000);
 s.premierPointsTotal=15000;unlockPremierMastery(s,6);unlockPremierMastery(s,6);
 assert.equal(s.rewards.length,PREMIER_MASTERY.length);assert(s.rewards[0].claimed);assert.equal(premierMasteryView(s,6).next,null);
 assert.equal(premierMasteryView({rewards:[]},2),null);
});
