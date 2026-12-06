import {roleGroup,effectiveOvr} from '../src/squad-tools.mjs';
import {playingQuality, settleSeason, seasonView} from './seasons.mjs';
import {packKeyForStage,rewardPackKey,ECONOMY_V9_START_MS,MEGA_WELCOME_START_MS,grantRewardPacks,SINGLE_REWARD_PACK_START_MS} from './pack-balance.mjs';
import {V10_PROMOTION_GOLD,V10_PROMOTION_PACKS} from './economy-balance.mjs';
import {DIVISION_RULES,STARTER_QUALITY,DIVISION_POINTS} from './progression-balance.mjs';
// One-time starter progression, rewards and performance tracking. No engine changes.
// Starter leagues: ten matches minimum, then earn the required wins in the last ten.
export const MATCHES_PER_STAGE=10;
export const STAGES=Object.freeze([
 {rating:52,signings:3,wins:3},
 {rating:58,signings:5,wins:3},
 {rating:62,signings:7,wins:4}
]);
export function lineupStrength(state,lineup,roles=lineup.map(p=>p?.position)){
 const starterIds=new Set(state.starters.map(p=>p.id));
 return {ovr:Math.floor(lineup.reduce((n,p,i)=>n+effectiveOvr(p,roles[i]),0)/11),signings:lineup.filter(p=>p&&!starterIds.has(p.id)).length,quality:lineup.length===11&&lineup.every(Boolean)?playingQuality(lineup,roles,roleGroup):0};
}
function eligible(strength,stage){const req=STAGES[stage];return !!req&&!!strength&&strength.ovr>=req.rating&&strength.signings>=req.signings;}

// First-time division promotions earn twenty packs from the new division.
// Keep the original promotion gold and avoid repeat rewards after relegation.
const BONUS=[null,[600,20],[900,20],[1200,20],[4000,20],[6500,20],[9000,20]];
const LEGACY_BONUS=[null,[600,1],[900,2],[1200,3],[4000,2],[6500,3],[9000,3]];
const WINS=[[1,150,0],[10,400,1],[25,800,1]];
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
 state.performance??={matches:0,sincePlayed:state.stats.played,team:blankStats(),players:{},historyVersion:1};
 state.freePackTypes??=[...Array(Math.min(state.freePacks,state.welcomePacksRemaining)).fill('welcome'),...Array(Math.max(0,state.freePacks-state.welcomePacksRemaining)).fill((state.journey.stage>=3?'standard':packKeyForStage(state.journey.stage)))];
 const megaWelcome=state.createdAt>=MEGA_WELCOME_START_MS;
 unlock(state,'welcome','welcome pack',0,megaWelcome?1:10,megaWelcome?'welcome40':'welcome');
 // Older saves only counted matches with a qualifying XI, which looked stuck.
 // Count every match played in the current starter league instead.
 if(!state.journey.everyMatch){
  const j=state.journey,league=divisions[j.stage]?.name;
  j.qualified=Math.max(j.qualified,state.stats.played-(j.stageStart??state.stats.played));
  if(league){const here=(state.recent||[]).filter(r=>r.divisionBefore===league);j.wins=Math.max(j.wins,here.filter(r=>r.outcome==='won').length);j.draws=here.filter(r=>r.outcome==='drawn').length;}
  j.everyMatch=true;
 }
 const j=state.journey;
 if(j.stage<3){
  const league=divisions[j.stage]?.name;
  j.form??=(state.recent??[]).filter(r=>r.divisionBefore===league).slice(0,MATCHES_PER_STAGE).reverse().map(r=>r.outcome);
  j.wins=j.form.filter(r=>r==='won').length;j.draws=j.form.filter(r=>r==='drawn').length;
 }
}
export function claimReward(state,id,now,division){
 const reward=state.rewards.find(r=>r.id===id);
 if(!reward)throw failure(404,'Reward is not available.');
 if(reward.claimed)throw failure(409,'Reward already claimed.');
 reward.claimed=true;reward.claimedAt=now;state.gold+=reward.gold;const key=reward.packType||(id==='welcome'?'welcome':id.startsWith('promotion:')?packKeyForStage(Number(id.split(':')[1])):packKeyForStage(division));const packs=grantRewardPacks(state,key,reward.packs,now);if(id==='welcome')state.welcomePacksRemaining+=packs;
 return {type:'reward',rewardId:id,gold:reward.gold,packs,...(now>=SINGLE_REWARD_PACK_START_MS&&packs&&id!=='welcome'?{playerCount:reward.packs*3}:{})};
}
export function reviewLineup(state,lineup,roles){
 if(state.journey.stage<3&&state.rewards.some(r=>r.id==='welcome'&&r.claimed)&&state.packsOpened>0&&eligible(lineupStrength(state,lineup,roles),state.journey.stage))state.journey.reviewed=true;
}
export function afterResult(state,divisions,eloBefore,active,score){
 const j=state.journey;const previous=state.divisionIndex??tierIndex(divisions,eloBefore);
 // Results remain genuine. Every match in the current starter league counts.
 if(j.stage<3){
  const req=STAGES[j.stage];
  if(active.journeyStage===j.stage){j.qualified++;j.form=[...(j.form??[]),score[0]>score[1]?'won':score[0]===score[1]?'drawn':'lost'].slice(-MATCHES_PER_STAGE);j.wins=j.form.filter(r=>r==='won').length;j.draws=j.form.filter(r=>r==='drawn').length;}
  const floor=divisions[j.stage].min,ceiling=divisions[j.stage+1].min;
  state.eloMilli=Math.min(ceiling-1,Math.max(state.eloMilli,floor));
  const quality=active.lineupStrength?.quality??active.lineupStrength?.ovr??0;
  const playedHere=state.divisionTable?.division===active.division?state.divisionTable.rows[0].points:null;
  j.divisionPoints=playedHere??((j.divisionPoints??0)+(score[0]>score[1]?3:score[0]===score[1]?1:0));
  const ladder=active.difficultyRevision===1,goal=ladder?DIVISION_RULES[j.stage].promotion:null;
  if(j.qualified>=(goal?.minimumMatches??MATCHES_PER_STAGE)&&j.wins>=(goal?.recentWins??req.wins)&&(!ladder||(quality>=goal.quality&&j.divisionPoints>=goal.totalPoints))){
   if(ladder)state.divisionIndex=j.stage+1;
   state.eloMilli=ceiling+5000;
  }
 }
 const decision=settleSeason(state,divisions,active,score,state.eloMilli-eloBefore);
 const current=state.divisionIndex??tierIndex(divisions,state.eloMilli);
 if(current>previous){
  for(let i=previous+1;i<=current;i++){const revised=active.economyRevision===9,modern=active.kickoffMs>=ECONOMY_V9_START_MS;const [gold,packs]=active.difficultyRevision===1?[DIVISION_RULES[i].arrivalReward.gold,DIVISION_RULES[i].arrivalReward.packs]:revised?[V10_PROMOTION_GOLD[i],V10_PROMOTION_PACKS]:(modern?BONUS:LEGACY_BONUS)[i];unlock(state,`promotion:${i}`,`${divisions[i].name} promotion`,gold,packs,modern||revised?rewardPackKey(i,revised):packKeyForStage(i));}
  state.lastPromotion={id:`${active.slot}:${current}`,from:divisions[previous].name,to:divisions[current].name,rewardId:`promotion:${current}`};
 }
 if(j.stage<3&&current>j.stage){j.stage=Math.min(3,current);j.stageStart=state.stats.played;j.reviewed=false;j.qualified=0;j.wins=0;j.draws=0;j.form=[];j.divisionPoints=0;}
 if(active.kickoffMs<ECONOMY_V9_START_MS)for(const [count,gold,packs] of WINS)if(state.stats.won>=count)unlock(state,`wins:${count}`,count===1?'first victory':`${count} wins`,gold,packs,packKeyForStage(current));
 return decision;
}
function recentPerformance(record, player, role) {
 return {slot:record.slot,opponent:record.opponent,score:[...record.score],role,
  goals:player.goals,assists:player.assists,tackles:player.tackles,saves:player.saves};
}

export function restorePlayerHistory(state, records) {
 const performance=state.performance;
 if(!performance||performance.historyVersion)return;
 const byPlayer=new Map();
 for(const record of records){
  if(!Array.isArray(record.players)||!Array.isArray(record.score))continue;
  record.players.forEach((player,i)=>{
   const row=performance.players[player.id];
   if(!row)return;
   const games=byPlayer.get(player.id)??new Map((row.recent||[]).map(game=>[game.slot,game]));
   if(!games.has(record.slot))games.set(record.slot,recentPerformance(record,player,player.role??record.roles?.[i]));
   byPlayer.set(player.id,games);
  });
 }
 for(const [id,games] of byPlayer)performance.players[id].recent=[...games.values()].sort((a,b)=>b.slot-a.slot).slice(0,5);
 performance.historyVersion=1;
}

export function recordPerformance(state,active,result){
 const stats=result.statistics;if(!Array.isArray(stats?.players)||stats.players.length!==22||!stats.teams?.[0])return null;
 const perf=state.performance;perf.matches++;
 const sum=(target,source)=>{for(const k of METRICS){const v=Number(source[k]);if(Number.isFinite(v)&&v>=0)target[k]=Math.round(((target[k]||0)+v)*1000)/1000;}};
 sum(perf.team,stats.teams[0]);
 const live=Array.isArray(result.participantStats);
 const participants=live?result.participantStats.filter(p=>p.team===0):active.fixture.teams[0].players;
 const players=participants.map((p,i)=>{
  const source={...(live?p.statistics:stats.players[i])};
  const ownEvent=e=>live?e.playerId===p.id&&e.playerSide===0:e.player===i;
  if(Array.isArray(result.events))source.goals=result.events.filter(e=>e.kind==='goal'&&e.team===0&&ownEvent(e)&&!e.ownGoal).length;
  // A late substitute cannot claim a full clean sheet. Preserve old results.
  const keeperMinutes=p.ticksPlayed===undefined||p.ticksPlayed>=Math.ceil((result.ticks??2400)*2/3);
  const delta={...blankStats(),appearances:1,cleanSheets:p.role==='GK'&&result.score[1]===0&&keeperMinutes?1:0,ownGoals:Array.isArray(result.events)?result.events.filter(e=>e.kind==='goal'&&e.team===1&&ownEvent(e)&&e.ownGoal).length:0};sum(delta,source);
  const row=perf.players[p.id]??={...blankStats(),appearances:0,cleanSheets:0,ownGoals:0};
  sum(row,delta);row.appearances=(row.appearances??0)+1;row.cleanSheets=(row.cleanSheets??0)+delta.cleanSheets;row.ownGoals=(row.ownGoals??0)+delta.ownGoals;
  if(active.fixture.gameplayRevision>=5){row.name=p.name??row.name;row.position=p.role??row.position;}
  row.recent=[recentPerformance({
    slot:active.slot,opponent:active.fixture.teams[1].name,score:result.score
  },delta,p.role),...(row.recent||[])].slice(0,5);
  return {id:p.id,...(live?{role:p.role}:{}),...delta};
 });
 return {team:Object.fromEntries(METRICS.map(k=>[k,Number(stats.teams[0][k])||0])),players};
}
export function journeyView(state,divisions,lineup,roles){
 const j=state.journey, strength=lineupStrength(state,lineup,roles), req=STAGES[j.stage]||null;
 const season=seasonView(state,divisions,strength);
 const upper=season?.next?{next:season.next,requiredOvr:season.requiredQuality,xiOvr:strength.ovr}:null;
 const next=j.stage<3?divisions[j.stage+1].name:null;
 const ladder=state.active?.difficultyRevision===1;
 const earned=state.divisionTable?.division===divisions[j.stage]?.name?state.divisionTable.rows[0].points:j.divisionPoints??0;
 const requirements=req?[...(ladder?[{key:'divisionPoints',label:'division points earned',value:earned,target:DIVISION_POINTS[j.stage]},{key:'quality',label:'starting XI strength',value:strength.quality,target:STARTER_QUALITY[j.stage]}]:[{key:'matches',label:'minimum division matches',value:Math.min(j.qualified,MATCHES_PER_STAGE),target:MATCHES_PER_STAGE}]),{key:'wins',label:'wins in last 10 matches',value:j.wins,target:ladder?DIVISION_RULES[j.stage].promotion.recentWins:req.wins}]:[];
 const promotion=req?{next,requirements,ready:requirements.every(r=>r.value>=r.target)}:season?.promotion??null;
 return {upper,season,promotion,complete:j.stage>=3,stage:j.stage,played:Math.min(MATCHES_PER_STAGE,j.qualified),required:MATCHES_PER_STAGE,wins:j.wins,draws:j.draws||0,requiredWins:req?.wins??0,xiOvr:strength.ovr,requiredOvr:req?.rating??null,signings:strength.signings,requiredSignings:req?.signings??0,reviewed:eligible(strength,j.stage),next:j.stage<3?divisions[j.stage+1].name:null,welcomeClaimed:state.rewards.some(r=>r.id==='welcome'&&r.claimed),packsOpened:state.packsOpened};
}
