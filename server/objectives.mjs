import {rewardPackKey} from './pack-balance.mjs';
import {V10_OBJECTIVE_LEVELS} from './economy-balance.mjs';
export const OBJECTIVE_TRACKS=Object.freeze([
 {key:'wins',title:'Win matches',metric:s=>s.stats.won,levels:[[10,500,2],[50,1000,3],[150,2000,5],[500,4000,8]]},
 {key:'goals',title:'Score goals',metric:s=>s.stats.goalsFor,levels:[[25,300,1],[100,750,2],[300,1500,3],[1000,3000,5]]},
 {key:'signings',title:'Sign players',metric:s=>Math.max(s.signingsTotal??0,new Set(s.ownedIds??[]).size),levels:[[20,250,1],[50,500,2],[100,1000,3],[200,2000,4]]}
]);
const label=(key,target)=>key==='wins'?`${target} wins`:key==='goals'?`${target} goals`:`${target} signings`;
const rewardId=(key,target)=>key==='wins'?`wins:${target}`:`objective:${key}:${target}`;
const tracks=modern=>modern?OBJECTIVE_TRACKS.map(track=>({...track,levels:V10_OBJECTIVE_LEVELS[track.key]})):OBJECTIVE_TRACKS;
export function unlockObjectives(state,division,modern=false){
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
 return tracks(modern).map(track=>{
  const value=Number(track.metric(state))||0;
  const next=track.levels.find(([target])=>value<target&&!state.rewards?.some(r=>r.id===rewardId(track.key,target)));
  return {key:track.key,title:track.title,value,next:next?{target:next[0],gold:next[1],packs:next[2]}:null};
 });
}
