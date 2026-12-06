import test from 'node:test';
import assert from 'node:assert/strict';
import {availableForSlot,replaceSlot,FORMATION_ROWS,lastResultSummary,recentForm,collectionMatches,topClubReserves} from '../src/career-ui.mjs';
const p=[{id:'a',name:'First Keeper',ovr:20,position:'GK',rarity:'Base'},{id:'b',name:'Second Keeper',ovr:75,position:'GK',rarity:'Base'},{id:'c',name:'Centre Back',ovr:70,position:'CB',rarity:'Rare'},{id:'d',name:'Reserve Back',ovr:66,position:'DEF',rarity:'Base'}];
test('formation covers eleven distinct slots',()=>assert.deepEqual([...FORMATION_ROWS.flat()].sort((a,b)=>a-b),Array.from({length:11},(_,i)=>i)));
test('bench selection enforces eligible unassigned players and leaves original XI unchanged',()=>{
 const xi=['a','c'],roles=['GK','CB'];
 assert.deepEqual(availableForSlot(p,roles,xi,0).map(x=>x.id),['b']);
 assert.deepEqual(availableForSlot(p,roles,xi,1).map(x=>x.id),['d']);
 assert.equal(replaceSlot(p,roles,xi,0,'c'),null);assert.equal(replaceSlot(p,roles,xi,0,'d'),null);
 assert.deepEqual(replaceSlot(p,roles,xi,0,'b'),['b','c']);assert.deepEqual(xi,['a','c']);
});
test('collection filters are role-aware, case-insensitive and sorted',()=>{
 assert.deepEqual(collectionMatches(p,{query:'keeper',role:'GK'}).map(x=>x.id),['b','a']);
 assert.deepEqual(collectionMatches(p,{rarity:'rare'}).map(x=>x.id),['c']);
 assert.deepEqual(collectionMatches(p,{role:'CB'}).map(x=>x.id),['c','d']);
});
test('settled result summary uses actual saved rewards and form order',()=>{
 assert.deepEqual(lastResultSummary({outcome:'won',score:[2,1],opponent:'Rovers',gold:100,eloBeforeMilli:1000000,eloAfterMilli:1001250}),{outcome:'Win',score:'2 : 1',opponent:'Rovers',gold:100,elo:'+1.250'});
 assert.deepEqual(recentForm([{outcome:'won'},{outcome:'drawn'},{outcome:'lost'}]),['L','D','W']);
});

test('reserves show only ten non-starters and selecting a position never hides a legal replacement',()=>{
 const keepers=[{id:'starting-gk',name:'Starting Keeper',ovr:90,position:'GK'},{id:'reserve-gk',name:'Reserve Keeper',ovr:50,position:'GK'}];
 const forwards=Array.from({length:13},(_,i)=>({id:'f'+i,name:'Forward '+i,ovr:90-i,position:'ST'}));
 const players=[...keepers,...forwards],lineup=['starting-gk','f0'];
 assert.equal(topClubReserves(players,lineup).length,10);
 assert(!topClubReserves(players,lineup).some(p=>lineup.includes(p.id)||p.id==='reserve-gk'));
 assert.deepEqual(topClubReserves(players,lineup,'GK').map(p=>p.id),['reserve-gk']);
 assert.deepEqual(topClubReserves(players,lineup,'RB'),[]);
});
