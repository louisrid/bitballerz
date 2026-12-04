import test from 'node:test';
import assert from 'node:assert/strict';
import {newDivisionTable,recordDivisionRound,divisionTableView} from '../server/division-table.mjs';
const input={key:'500000:0',division:'National League 3',startSlot:10,account:{id:'account',club:'My club'},opponents:Array.from({length:12},(_,i)=>({id:'npc'+i,name:'Rival '+i,rating:45+i}))};
test('simulated league begins level; records actual scores, balanced rival fixtures and points',()=>{
 const a=newDivisionTable(input),b=newDivisionTable(input);
 assert.equal(divisionTableView(a).rank,null);assert(a.rows.every(r=>r.played===0&&r.points===0));
 for(let i=0;i<18;i++){const round={slot:10+i,opponentId:'npc'+(i%12),score:i%3===0?[2,0]:i%3===1?[1,1]:[0,1]};assert(recordDivisionRound(a,round));assert(recordDivisionRound(b,round));assert(!recordDivisionRound(a,round));}
 assert.deepEqual(a,b);const v=divisionTableView(a);
 assert.deepEqual([v.self.played,v.self.won,v.self.drawn,v.self.lost,v.self.points],[18,6,6,6,24]);
 assert(a.rows.every(r=>r.played===18&&r.points===3*r.won+r.drawn));
 assert.equal(v.rows.reduce((n,r)=>n+r.goalDifference,0),0);assert(v.rank>=1&&v.rank<=13);
 const promoted=newDivisionTable({...input,key:'650000:0',division:'National League 2',startSlot:28,previous:v.self});
 assert(promoted.rows.every(r=>r.points===0&&r.played===0));assert.equal(divisionTableView(promoted).rank,null);assert.equal(promoted.previous.points,24);
});
