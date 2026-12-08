import test from 'node:test';
import assert from 'node:assert/strict';
import {leagueOverviewData,leagueOverviewMarkup,leagueStandingsMarkup,packRevealTiming} from '../src/league-overview.mjs';
import {playerTagOpacity} from '../src/vendor/match-sim/dist/pitch.js';
const divisions=['National League 3','National League 2','National League 1','League Two','League One','Championship','Premier League'].map(name=>({name}));
const snapshot={division:'National League 2',divisions,stats:{},level:{level:8,progress:50,target:500},recent:[{outcome:'won',score:[2,1]},{outcome:'lost',score:[0,1]}],leagueTable:{rank:3,self:{points:24}},journey:{stage:1,played:8,required:10,promotion:{next:'National League 1',requirements:[{key:'divisionPoints',label:'division points earned',value:24,target:120}]}}};
test('league overview uses current division, genuine results and promotion targets',()=>{
 const data=leagueOverviewData(snapshot);assert.equal(data.current,1);assert.deepEqual(data.recent.map(r=>r.outcome),['lost','won']);assert.deepEqual(data.targets.map(r=>r.key),['divisionPoints','matches']);
 const html=leagueOverviewMarkup(snapshot);assert.equal((html.match(/class="league-pyramid-tier /g)||[]).length,7);assert.equal((html.match(/class="league-result /g)||[]).length,5);assert.match(html,/aria-current="step"><strong>national league 2/);assert.match(html,/24 \/ 120/);
 const top=leagueOverviewMarkup({...snapshot,division:'Premier League',journey:{},premierMastery:{points:1600,next:{target:4000}}});assert.match(top,/top division/);assert.match(top,/1,600 \/ 4,000/);
});
test('pack reveals are fast, scale with contents and respect reduced motion',()=>{for(const n of [1,2,3]){const t=packRevealTiming(n);assert(t.end>=450&&t.end<=800,n+': '+t.end);}assert(packRevealTiming(3).end>packRevealTiming(1).end);assert(packRevealTiming(10).end>packRevealTiming(3).end);assert(packRevealTiming(19).end<=1600);for(const n of [20,25,40,60,100,250]){const t=packRevealTiming(n);assert(t.end<=1600,n+': '+t.end);assert(t.step>=0&&t.start>0&&t.land>0);}assert.equal(packRevealTiming(10,true).end,0);assert.equal(packRevealTiming(0).end,0);});
test('player tag stays visible for 650ms then fades to zero within a second',()=>{const tag={expiresAt:1000};assert.equal(playerTagOpacity(tag,0),1);assert.equal(playerTagOpacity(tag,650),1);assert.equal(playerTagOpacity(tag,825),.5);assert.equal(playerTagOpacity(tag,1000),0);assert.equal(playerTagOpacity(tag,1100),0);assert.equal(playerTagOpacity({},1100),1);});

test('league standings display all actual results and goal difference without invented ranks',()=>{
 const table={rows:[{rank:1,name:'Test & Club',you:true,played:8,won:5,drawn:2,lost:1,goalsFor:14,goalsAgainst:5,points:17},{rank:null,name:'Another club',played:0,won:0,drawn:0,lost:0,goalDifference:0,points:0}]};
 const markup=leagueStandingsMarkup(table);
 assert.equal((markup.match(/role="columnheader"/g)||[]).length,8);
 assert.match(markup,/Test &amp; Club/);assert.match(markup,/class="table-row is-you"/);
 assert.match(markup,/>8<.*>5<.*>2<.*>1<.*>9<.*>17</);
 assert.match(markup,/<span role="cell"><\/span><span class="table-club" role="cell"><span>Another club/);assert(!markup.includes('–'));
 const modal=leagueOverviewMarkup({...snapshot,leagueTable:{...snapshot.leagueTable,...table}});
 assert.match(modal,/id="league-modal-table"/);assert.match(modal,/Test &amp; Club/);
});

test('league standings are displayed first and the full pyramid is available in a collapsed detail',()=>{const html=leagueOverviewMarkup(snapshot);assert(html.indexOf('id="league-modal-table"')<html.indexOf('id="league-pyramid-details"'));assert.match(html,/<details class="league-pyramid" id="league-pyramid-details">/);assert(!html.includes('class="league-current-name"'));assert(!html.includes('class="league-points-total"'));assert.match(html,/manager level 8/);});
