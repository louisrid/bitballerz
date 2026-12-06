import {rewardPackKey} from './pack-balance.mjs';
import {V10_OBJECTIVE_LEVELS} from './economy-balance.mjs';
import {PREMIER_MASTERY} from './progression-balance.mjs';
export const OBJECTIVE_TRACKS=Object.freeze([
 {key:'wins',title:'Win matches',metric:s=>s.stats.won,levels:[[10,500,2],[50,1000,3],[150,2000,5],[500,4000,8]]},
 {key:'goals',title:'Score goals',metric:s=>s.stats.goalsFor,levels:[[25,300,1],[100,750,2],[300,1500,3],[1000,3000,5]]},
 {key:'signings',title:'Sign players',metric:s=>Math.max(s.signingsTotal??0,new Set(s.ownedIds??[]).size),levels:[[20,250,1],[50,500,2],[100,1000,3],[200,2000,4]]}
]);
const label=(key,target)=>key==='wins'?`${target} wins`:key==='goals'?`${target} goals`:`${target} signings`;
const rewardId=(key,target)=>key==='wins'?`wins:${target}`:`objective:${key}:${target}`;
const tracks=modern=>modern?OBJECTIVE_TRACKS.map(track=>({...track,levels:V10_OBJECTIVE_LEVELS[track.key]})):OBJECTIVE_TRACKS;
export const COMPACT_OBJECTIVES_START_MS=Date.UTC(2026,11,6,4,0);
const objectiveStep={wins:40,goals:100,signings:30};
const metricValue=(track,state)=>Math.max(0,Number(track.metric(state))||0);
function newSlot(track,state,round){
 return {round,base:metricValue(track,state),target:objectiveStep[track.key]*Math.min(4,round+1),packs:round<2?2:3};
}
const slotId=(track,slot)=>`objective:v2:${track.key}:${slot.round}`;
function unlockCompact(state,division){
 state.objectiveSlots??=Object.fromEntries(OBJECTIVE_TRACKS.map(track=>[track.key,newSlot(track,state,0)]));
 for(const track of OBJECTIVE_TRACKS){
  let slot=state.objectiveSlots[track.key];
  const existing=state.rewards.find(r=>r.id===slotId(track,slot));
  if(existing?.claimed)slot=state.objectiveSlots[track.key]=newSlot(track,state,slot.round+1);
  if(!state.rewards.some(r=>r.id===slotId(track,slot))&&metricValue(track,state)-slot.base>=slot.target){
   state.rewards.push({id:slotId(track,slot),title:label(track.key,slot.target),gold:0,packs:slot.packs,packType:rewardPackKey(division,true),claimed:false,objective:track.key});
  }
 }
}
export function unlockObjectives(state,division,modern=false,compact=false){
 if(compact||state.objectiveSlots){unlockCompact(state,division);return;}
 for(const track of tracks(modern)){
  const value=Number(track.metric(state))||0;
  for(const [target,gold,packs] of track.levels){
   if(value<target)break;
   const id=rewardId(track.key,target);
   if(state.rewards.some(r=>r.id===id))continue;
   state.rewards.push({id,title:label(track.key,target),gold,packs,packType:rewardPackKey(division,modern),claimed:false,objective:track.key});
  }
 }
}
export function objectivesView(state,modern=false){
 if(state.objectiveSlots)return OBJECTIVE_TRACKS.map(track=>{
  const slot=state.objectiveSlots[track.key],reward=state.rewards.find(r=>r.id===slotId(track,slot)&&!r.claimed);
  return {key:track.key,title:track.title,value:Math.min(slot.target,Math.max(0,metricValue(track,state)-slot.base)),next:{target:slot.target,gold:0,packs:slot.packs},rewardId:reward?.id??null};
 });
 return tracks(modern).map(track=>{
  const value=Number(track.metric(state))||0;
  const next=track.levels.find(([target])=>value<target&&!state.rewards?.some(r=>r.id===rewardId(track.key,target)));
  return {key:track.key,title:track.title,value,next:next?{target:next[0],gold:next[1],packs:next[2]}:null};
 });
}

// Carry genuine Premier League points across subsequent top-flight visits.
// Seed existing saves from their current table/season, not invented results.
export function premierPoints(state){
 const table=state.divisionTable;
 const current=table?.division==='Premier League'?(Number(table.rows?.[0]?.points)||0):state.divisionIndex===6&&state.season?3*(Number(state.season.won)||0)+(Number(state.season.drawn)||0):0;
 return Math.max(0,Number(state.premierPointsTotal??current)||0);
}
export function recordPremierPoints(state,active,score){
 if(active.division!=='Premier League')return;
 state.premierPointsTotal=premierPoints(state)+(score[0]>score[1]?3:score[0]===score[1]?1:0);
}
export function unlockPremierMastery(state,division){
 if(division!==6&&state.premierPointsTotal===undefined)return;
 const points=premierPoints(state);
 for(const [target,gold,packs] of PREMIER_MASTERY){
  if(points<target)break;
  const id='premier:'+target;
  if(!state.rewards.some(r=>r.id===id))state.rewards.push({id,title:'Premier League · '+target.toLocaleString('en-GB')+' points',gold,packs,packType:'progress6',claimed:false,objective:'premier'});
 }
}
export function premierMasteryView(state,division){
 if(division!==6&&state.premierPointsTotal===undefined)return null;
 const points=premierPoints(state),next=PREMIER_MASTERY.find(([target])=>points<target);
 return {points,next:next?{target:next[0],gold:next[1],packs:next[2]}:null,completed:PREMIER_MASTERY.filter(([target])=>points>=target).length,total:PREMIER_MASTERY.length};
}
