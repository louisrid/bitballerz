import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueOverviewData,leagueOverviewMarkup,packRevealTiming} from '../src/league-overview.mjs';
import {playerTagOpacity} from '../src/vendor/match-sim/dist/pitch.js';
const divisions=['National League 3','National League 2','National League 1','League Two','League One','Championship','Premier League'].map(name=>({name}));
const snapshot={division:'National League 2',divisions,stats:{},level:{level:8,progress:50,target:500},recent:[{outcome:'won',score:[2,1]},{outcome:'lost',score:[0,1]}],leagueTable:{rank:3,self:{points:24}},journey:{stage:1,played:8,required:10,promotion:{next:'National League 1',requirements:[{key:'divisionPoints',label:'division points earned',value:24,target:120}]}}};
test('league overview uses current division, genuine results and promotion targets',()=>{
 const data=leagueOverviewData(snapshot);assert.equal(data.current,1);assert.deepEqual(data.recent.map(r=>r.outcome),['lost','won']);assert.deepEqual(data.targets.map(r=>r.key),['divisionPoints','matches']);
 const html=leagueOverviewMarkup(snapshot);assert.equal((html.match(/class="league-pyramid-tier /g)||[]).length,7);assert.equal((html.match(/class="league-result /g)||[]).length,5);assert.match(html,/aria-current="step"><strong>national league 2/);assert.match(html,/24 \/ 120/);
 const top=leagueOverviewMarkup({...snapshot,division:'Premier League',journey:{},premierMastery:{points:1600,next:{target:4000}}});assert.match(top,/top division/);assert.match(top,/1,600 \/ 4,000/);
});
test('pack reveals scale with contents and respect reduced motion',()=>{assert(packRevealTiming(1).end>1000);assert(packRevealTiming(3).end>packRevealTiming(1).end);assert(packRevealTiming(10).end>packRevealTiming(3).end);assert.equal(packRevealTiming(10,true).end,0);assert.equal(packRevealTiming(0).end,0);});
test('player tag stays visible for 650ms then fades to zero within a second',()=>{const tag={expiresAt:1000};assert.equal(playerTagOpacity(tag,0),1);assert.equal(playerTagOpacity(tag,650),1);assert.equal(playerTagOpacity(tag,825),.5);assert.equal(playerTagOpacity(tag,1000),0);assert.equal(playerTagOpacity(tag,1100),0);assert.equal(playerTagOpacity({},1100),1);});
