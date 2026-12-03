import {packKeyForStage} from './pack-balance.mjs';
// One-time starter progression, rewards and performance tracking. No engine changes.
export const MATCHES_PER_STAGE=15;
export const STAGES=Object.freeze([
 {rating:52,signings:3,wins:3},
 {rating:58,signings:5,wins:3},
 {rating:62,signings:7,wins:4}
]);
export function lineupStrength(state,lineup){
 const starterIds=new Set(state.starters.map(p=>p.id));
 return {ovr:Math.floor(lineup.reduce((n,p)=>n+p.ovr,0)/11),signings:lineup.filter(p=>!starterIds.has(p.id)).length};
}
function eligible(strength,stage){const req=STAGES[stage];return !!req&&!!strength&&strength.ovr>=req.rating&&strength.signings>=req.signings;}

export const UPPER_PROMOTION_OVR=Object.freeze({4:68,5:73,6:78});
const BONUS=[null,[1500,1],[3000,2],[6000,3],[10000,2],[20000,3],[50000,5]];
const WINS=[[1,250,0],[10,1000,1],[25,2000,1]];
const METRICS=['goals','assists','shots','onTarget','passes','completed','dribbles','tackles','interceptions','saves','xg'];
const failure=(status,message)=>Object.assign(new Error(message),{status});
const blankStats=()=>Object.fromEntries(METRICS.map(k=>[k,0]));
const tierIndex=(divisions,elo)=>Math.max(0,divisions.findLastIndex(d=>elo>=d.min));
function unlock(state,id,title,gold,packs,packType){
 if(!state.rewards.some(r=>r.id===id))state.rewards.push({id,title,gold,packs,packType,claimed:false});
}
export function ensureExtras(state,divisions){
 if(!state.journey)state.journey={stage:Math.min(3,tierIndex(divisions,state.eloMilli)),stageStart:state.stats.played,reviewed:false,qualified:0,wins:0};
 state.journey.qualified??=0;state.journey.wins??=0;state.rewards??=[];state.freePacks??=0;state.welcomePacksRemaining??=0;state.packsOpened??=0;
 state.performance??={matches:0,sincePlayed:state.stats.played,team:blankStats(),players:{}};
 state.freePackTypes??=[...Array(Math.min(state.freePacks,state.welcomePacksRemaining)).fill('welcome'),...Array(Math.max(0,state.freePacks-state.welcomePacksRemaining)).fill((state.journey.stage>=3?'standard':packKeyForStage(state.journey.stage)))];
 unlock(state,'welcome','welcome pack',0,10,'welcome');
}
export function claimReward(state,id,now,division){
 const reward=state.rewards.find(r=>r.id===id);
 if(!reward)throw failure(404,'Reward is not available.');
 if(reward.claimed)throw failure(409,'Reward already claimed.');
 reward.claimed=true;reward.claimedAt=now;state.gold+=reward.gold;state.freePacks+=reward.packs;const key=reward.packType||(id==='welcome'?'welcome':id.startsWith('promotion:')?packKeyForStage(Number(id.split(':')[1])):packKeyForStage(division));state.freePackTypes.push(...Array(reward.packs).fill(key));if(id==='welcome')state.welcomePacksRemaining+=10;
 return {type:'reward',rewardId:id,gold:reward.gold,packs:reward.packs};
}
export function reviewLineup(state,lineup){
 if(state.journey.stage<3&&state.rewards.some(r=>r.id==='welcome'&&r.claimed)&&state.packsOpened>0&&eligible(lineupStrength(state,lineup),state.journey.stage))state.journey.reviewed=true;
}
export function afterResult(state,divisions,eloBefore,active,score){
 const j=state.journey;const previous=tierIndex(divisions,eloBefore);
 // Results remain genuine. Only fixtures with a qualifying, frozen XI count for the starter milestones.
 if(j.stage<3){
  const req=STAGES[j.stage];
  if(active.journeyStage===j.stage&&eligible(active.lineupStrength,j.stage)&&state.rewards.some(r=>r.id==='welcome'&&r.claimed)&&state.packsOpened>0){
   j.qualified++;if(score[0]>score[1])j.wins++;
  }
  const floor=divisions[j.stage].min,ceiling=divisions[j.stage+1].min;
  state.eloMilli=Math.min(ceiling-1,Math.max(state.eloMilli,floor));
  if(j.qualified>=MATCHES_PER_STAGE&&j.wins>=req.wins)state.eloMilli=ceiling+5000;
 }
 // Above League Two, both earned Elo and the actual frozen XI must support promotion.
 if(j.stage>=3&&previous>=3&&previous<6&&state.eloMilli>=divisions[previous+1].min&&(active.lineupStrength?.ovr??0)<UPPER_PROMOTION_OVR[previous+1])state.eloMilli=divisions[previous+1].min-1;
 const current=tierIndex(divisions,state.eloMilli);
 if(current>previous){
  for(let i=previous+1;i<=current;i++){const [gold,packs]=BONUS[i];unlock(state,`promotion:${i}`,`${divisions[i].name} promotion`,gold,packs,packKeyForStage(i));}
  state.lastPromotion={id:`${active.slot}:${current}`,from:divisions[previous].name,to:divisions[current].name,rewardId:`promotion:${current}`};
 }
 if(j.stage<3&&current>j.stage){j.stage=Math.min(3,current);j.stageStart=state.stats.played;j.reviewed=false;j.qualified=0;j.wins=0;}
 for(const [count,gold,packs] of WINS)if(state.stats.won>=count)unlock(state,`wins:${count}`,count===1?'first victory':`${count} wins`,gold,packs,packKeyForStage(current));
}
export function recordPerformance(state,active,result){
 const stats=result.statistics;if(!Array.isArray(stats?.players)||stats.players.length!==22||!stats.teams?.[0])return null;
 const perf=state.performance;perf.matches++;
 const sum=(target,source)=>{for(const k of METRICS){const v=Number(source[k]);if(Number.isFinite(v)&&v>=0)target[k]=Math.round(((target[k]||0)+v)*1000)/1000;}};
 sum(perf.team,stats.teams[0]);
 const players=active.fixture.teams[0].players.map((p,i)=>{
  const source={...stats.players[i]};
  // The V38 stats recorder credits own goals to the last-touch player. Exclude them from attacking totals.
  if(Array.isArray(result.events))source.goals=result.events.filter(e=>e.kind==='goal'&&e.team===0&&e.player===i&&!e.ownGoal).length;
  const delta={...blankStats(),appearances:1,cleanSheets:i===0&&result.score[1]===0?1:0,ownGoals:Array.isArray(result.events)?result.events.filter(e=>e.kind==='goal'&&e.team===1&&e.player===i&&e.ownGoal).length:0};sum(delta,source);
  const row=perf.players[p.id]??={...blankStats(),appearances:0,cleanSheets:0,ownGoals:0};
  sum(row,delta);row.appearances++;row.cleanSheets+=delta.cleanSheets;row.ownGoals+=delta.ownGoals;
  return {id:p.id,...delta};
 });
 return {team:Object.fromEntries(METRICS.map(k=>[k,Number(stats.teams[0][k])||0])),players};
}
export function journeyView(state,divisions,lineup){
 const j=state.journey, strength=lineupStrength(state,lineup), req=STAGES[j.stage]||null;
 const tier=tierIndex(divisions,state.eloMilli);const upper=j.stage>=3&&tier>=3&&tier<6?{next:divisions[tier+1].name,requiredOvr:UPPER_PROMOTION_OVR[tier+1],requiredElo:divisions[tier+1].min/1000,xiOvr:strength.ovr}:null;
 return {upper,complete:j.stage>=3,stage:j.stage,played:Math.min(MATCHES_PER_STAGE,j.qualified),required:MATCHES_PER_STAGE,wins:j.wins,requiredWins:req?.wins??0,xiOvr:strength.ovr,requiredOvr:req?.rating??null,signings:strength.signings,requiredSignings:req?.signings??0,reviewed:eligible(strength,j.stage),next:j.stage<3?divisions[j.stage+1].name:null,welcomeClaimed:state.rewards.some(r=>r.id==='welcome'&&r.claimed),packsOpened:state.packsOpened};
}
