import {careerPaint,validBadge} from '../src/badges.mjs';
import {createCareerMatch,managerRecipe,saveTactics,validatedTactics,DEFAULT_TACTICS} from '../src/manager-tactics.mjs';
import { randomInt } from 'node:crypto';
import { FORMATIONS, SCHEDULE, createScheduledMatch, simulateToResult } from '../src/vendor/match-sim/integration/index.mjs';
import { makeClub } from '../src/vendor/match-sim/catalogue/adapter.mjs';
import {remapOwnedRoster,referenceOpponentRoster} from '../src/vendor/match-sim/catalogue/reference-roster.mjs';
import { GAMEPLAY_BALANCE_START_MS, LIVE_GAMEPLAY_START_MS, gameplayRevisionAt } from '../src/vendor/match-sim/dist/schedule.js';
import {saveLiveLineup} from '../src/live-lineup.mjs';
import { codeFor, hash32, shopPreview, PAINT } from '../src/preview-fixtures.mjs';
import { drawPack, packOdds, packOffer, PACKS, PREMIER_PACK_PRICE, shopPackKeys, validatePackSelection, ECONOMY_V9_START_MS,SINGLE_REWARD_PACK_START_MS,singleRewardView } from './pack-balance.mjs';
import { fitsRole, canField, cardPosition, bestFormation, bestPartialLineup, effectiveOvr, roleAttributes, packImprovement, calibratedStrikerAttributes } from '../src/squad-tools.mjs';
import { managerProgress, managerLevel } from '../src/manager-elo.mjs';
import { claimDailyLogin, claimMatchGold, dailyLoginOffer, initialiseWaveRewards, unlockEloMilestones, UTC_DAY_MS, supplyOffer, claimSupply } from './wave-rewards.mjs';
import { ensureSeason } from './seasons.mjs';
import {unlockObjectives,objectivesView,recordPremierPoints,unlockPremierMastery,premierMasteryView,COMPACT_OBJECTIVES_START_MS} from './objectives.mjs';
import {buildClubHistory} from './club-history.mjs';
import {recruitmentPlayers,legacyRecruitmentPlayers,worldShopPreview,packPlayerPool} from './world-market.mjs';
import {PROGRESSION_START_MS,DIVISION_STRENGTH,CAREER_STORAGE,CAREER_EARNINGS,CAREER_GOAL_GOLD,CAREER_GOAL_CAP,opponentTarget,divisionOpponentIndex,upgradeOpponent} from './progression-balance.mjs';
import {ECONOMY_V10_START_MS,V10_MATCH_EARNINGS,V10_GOAL_GOLD,V10_GOAL_CAP,V10_STORAGE,V10_NPC_EASE,V10_OPPONENT_BOOST,V10_SHOP_PRICES} from './economy-balance.mjs';
import {newDivisionTable,recordDivisionRound,divisionTableView} from './division-table.mjs';
import { ensureExtras, claimReward, reviewLineup, afterResult, recordPerformance, journeyView, lineupStrength } from './journey.mjs';

export const FINAL_RULES_START_MS=Date.UTC(2026,11,4,20,15);
export const SHOP_REFRESH_PRICE=100;
export const STRIKER_CALIBRATION_START_MS=Date.UTC(2026,11,4,20,27);
export const FIXED_EARNINGS=Object.freeze([100,50,25]);
export const REDUCED_EARNINGS_START_MS=Date.UTC(2026,11,5,12,6);
export const REDUCED_EARNINGS=Object.freeze([80,40,20]);
const reducedEarnings=slot=>slot*SCHEDULE.slotMs>=REDUCED_EARNINGS_START_MS;
// Economy revision 8: matches keep running all day, so unclaimed match gold now
// fills a store that stops at MATCH_GOLD_STORAGE until it is claimed, and the
// Premier League pack on sale is the premier recipe (see pack-balance.mjs). Earlier fixtures and balances keep their rules.
export const ECONOMY_V8_START_MS=Date.UTC(2026,11,5,15,0);
export const MATCH_GOLD_STORAGE=1000;
const storedEarnings=slot=>slot*SCHEDULE.slotMs>=ECONOMY_V8_START_MS;
const finalRules=slot=>slot*SCHEDULE.slotMs>=FINAL_RULES_START_MS;
export const RULES = Object.freeze({ version:1, engineVersion:'v38', slotMs:SCHEDULE.slotMs, startElo:500000, startGold:0, eloK:250, winGold:100, drawGold:50, lossGold:20, packPrice:6000, batchLimit:24, batchBudgetMs:9000 });
export const DIVISIONS = Object.freeze([
  {name:'National League 3',min:500000,ovr:55,kind:'fictional'},
  {name:'National League 2',min:650000,ovr:58,kind:'fictional'},
  {name:'National League 1',min:800000,ovr:60,kind:'fictional'},
  {name:'League Two',min:1000000,ovr:61,kind:'catalogue'},
  {name:'League One',min:1200000,ovr:67,kind:'catalogue'},
  {name:'Championship',min:1400000,ovr:73,kind:'catalogue'},
  {name:'Premier League',min:1600000,ovr:81,kind:'catalogue'}
]);
const DEFAULT_FORMATION='4-3-3';
// Existing careers and historical fixture tests retain their original rules.
// New clubs from this release must build and explicitly start a real XI.
export const EMPTY_CLUB_START_MS=Date.UTC(2026,11,6,21,57);
export const rolesFor=formation=>FORMATIONS[formation].map(([role])=>role);
export const ROLES=rolesFor(DEFAULT_FORMATION);
const EARNINGS=[
 [100,50,20],[130,64,25],[188,90,32],
 [250,125,50],[275,138,55],[300,150,60],[325,163,65]
];
const BENCH=['GK','CB','RB','LB','CM','CAM','ST'];
const FIRST=['Aaron','Adam','Alex','Archie','Ben','Callum','Charlie','Daniel','Elliot','Ethan','Finn','George','Harry','Hugo','Isaac','Jack','Jacob','Jamie','Joe','Joel','Josh','Leo','Lewis','Liam','Luke','Max','Ollie','Oscar','Ryan','Sam','Theo','Tom'];
const LAST=['Alder','Ashworth','Bramley','Brook','Carver','Crawford','Darby','Easton','Fletcher','Ford','Gale','Hale','Hart','Hawke','Holt','Hughes','Kerr','Lane','Marlow','Mercer','Miller','Nash','Palmer','Reed','Rowan','Shaw','Slater','Stone','Turner','Vale','Ward','Wells','West','Wilder'];
const NPC_NAMES=['Ashbridge Town','Bramley Athletic','Cedarwick Rovers','Eastmere FC','Foxbridge City','Highfield County','Kingsmere United','Oakridge Albion','Redbrook Athletic','Westmoor Wanderers','Willowvale City','Stonebridge Rovers'];
const PROFILES={
 RB:[10,-2,9,12,0,-10,-19,-1,2,7,9,4,2], LB:[10,-2,9,12,0,-10,-19,-1,2,7,9,4,2],
 CB:[-8,-32,13,-32,-10,-24,-32,11,13,11,12,8,-16],
 CM:[1,5,0,4,11,1,-5,-10,-2,4,2,8,8], CDM:[-1,-8,11,-6,9,-10,-15,2,8,12,10,9,1],
 CAM:[4,12,-18,5,10,9,7,-15,-5,-13,-15,8,13],
 RW:[15,11,-27,12,3,1,3,-13,-5,-17,-21,5,13], LW:[15,11,-27,12,3,1,3,-13,-5,-17,-21,5,13],
 ST:[9,13,-29,-10,-5,6,15,9,8,-23,-24,10,5]
};
const KEYS=['speed','attacking','defensive','crossing','passing','longShots','finishing','headers','strength','interceptions','tackling','positioning','dribbling'];
const clamp=n=>Math.max(1,Math.min(100,Math.round(n)));
const err=(status,message)=>Object.assign(new Error(message),{status});
const slotAt=ms=>Math.floor(ms/RULES.slotMs);
const currentSlot=ms=>Math.ceil(ms/RULES.slotMs);
const variant=(key,min,max)=>min+hash32(key)%(max-min+1);
export function divisionFor(eloMilli){return DIVISIONS.findLast(d=>eloMilli>=d.min)||DIVISIONS[0]}
const eloDivisionIndex=elo=>DIVISIONS.indexOf(divisionFor(elo));
export const careerDivision=state=>DIVISIONS[state.divisionIndex??eloDivisionIndex(state.eloMilli)];
function prepareCareer(state,slot=state.lastSettledSlot+1){
 ensureExtras(state,DIVISIONS);
 ensureSeason(state,slot,eloDivisionIndex);
 initialiseWaveRewards(state);
 const division=DIVISIONS.indexOf(careerDivision(state));
 if(slot*SCHEDULE.slotMs>=ECONOMY_V9_START_MS)unlockObjectives(state,division,slot*SCHEDULE.slotMs>=ECONOMY_V10_START_MS,slot*SCHEDULE.slotMs>=COMPACT_OBJECTIVES_START_MS);else unlockEloMilestones(state,division);
 if(slot*SCHEDULE.slotMs>=PROGRESSION_START_MS)unlockPremierMastery(state,division);
}
export function fictionalRoster(key,ovr){
 const used=new Set();
 return [...ROLES,...BENCH].map((position,i)=>{
  const id=`${key}:p${i+1}`, rating=clamp(ovr+variant(`${id}:ovr`,-3,3)-(i>=11?1:0));
  let name;for(let j=0;j<100;j++){name=FIRST[variant(`${id}:first:${j}`,0,FIRST.length-1)]+' '+LAST[variant(`${id}:last:${j}`,0,LAST.length-1)];if(!used.has(name))break;}used.add(name);
  const attributes=position==='GK'?{saving:clamp(rating+variant(`${id}:s`,1,4)),passing:clamp(rating-5+variant(`${id}:p`,-4,4)),baseConfidence:clamp(rating)}:Object.fromEntries(KEYS.map((k,j)=>[k,clamp(rating+PROFILES[position][j]+variant(`${id}:${k}`,-3,3))]));
  return {id,name,position,ovr:rating,rarity:'Base',number:i+1,attributes,attributeStatus:'fictional-provisional'};
 });
}
const catalogueIndexes=new WeakMap();
function catalogueIndex(catalogue){let index=catalogueIndexes.get(catalogue);if(!index){index=new Map((catalogue.recruitment?[...legacyRecruitmentPlayers(catalogue),...recruitmentPlayers(catalogue)]:recruitmentPlayers(catalogue)).map(p=>[p.id,p]));catalogueIndexes.set(catalogue,index);}return index;}
function inventory(state,index){return [...state.starters,...state.ownedIds.map(id=>index.get(id)).filter(Boolean)]}
function group(p){return ['RB','CB','LB','DEF'].includes(p)?'DEF':['CM','CDM','CAM','MID'].includes(p)?'MID':['RW','ST','LW','FWD'].includes(p)?'FWD':p}
export const compatible=fitsRole;
// Repair future squad only; immutable in-flight recipes retain their kickoff XI.
export function repairLineup(state,catalogue){
 const remapped=catalogue.recruitment?remapOwnedRoster(state,catalogue.recruitment,legacyRecruitmentPlayers(catalogue)):false;
 if(state.awaitingXI)return remapped;
 const players=inventory(state,catalogueIndex(catalogue)),byId=new Map(players.map(p=>[p.id,p]));
 const formation=state.formation??DEFAULT_FORMATION,roles=FORMATIONS[formation]?.map(([role])=>role);
 if(roles&&state.lineup?.length===11&&new Set(state.lineup).size===11&&state.lineup.every((id,i)=>fitsRole(byId.get(id),roles[i])))return remapped;
 const best=bestFormation(players,FORMATIONS,formation);if(!best)throw Error('No legal XI in owned roster');
 state.formation=best.formation;state.lineup=best.lineup;state.lineupRevision=(state.lineupRevision??0)+1;return true;
}
export function validateLineup(state,ids,index,formation=state.formation??DEFAULT_FORMATION){
 const roles=rolesFor(formation);
 if(!Array.isArray(ids)||ids.length!==11||new Set(ids).size!==11||ids.some(id=>typeof id!=='string'))throw err(400,'Select 11 different players.');
 const owned=new Map(inventory(state,index).map(p=>[p.id,p]));
 for(let i=0;i<roles.length;i++){
  const player=owned.get(ids[i]);
  if(!canField(player,roles[i])){
   throw err(400,`Select an owned ${roles[i]} for slot ${i+1}.`);
  }
 }
 return ids.map(id=>owned.get(id));
}
function teamFromRoster(id,name,code,roster,formation=DEFAULT_FORMATION,calibrate=false){return {id,name,code,formation,mentality:'Balanced',players:rolesFor(formation).map((role,i)=>({id:roster[i].id,name:roster[i].name,number:i+1,role,ovr:effectiveOvr(roster[i],role),attributes:calibrate&&role==='ST'?calibratedStrikerAttributes(roster[i],roleAttributes(roster[i],role)):roleAttributes(roster[i],role)}))};}
// Frozen, server-validated squads for shared friend matches.
export function friendlySquad(saved,account,catalogue){
 const state=structuredClone(saved);
 if(state.awaitingXI)throw err(409,'Build your starting XI and start your career first.');
 repairLineup(state,catalogue);
 const formation=state.formation??DEFAULT_FORMATION;
 const roster=inventory(state,catalogueIndex(catalogue));
 const starters=validateLineup(state,state.lineup,catalogueIndex(catalogue),formation);
 const team={...teamFromRoster('user:'+account.id,account.club,account.abbreviation||codeFor(account.club),starters,formation,true),...careerPaint(account.badge)[0]};
 return {team,roster:roster.map(p=>({id:p.id,name:p.name,position:cardPosition(p),ovr:p.ovr,attributes:cardPosition(p)==='ST'?calibratedStrikerAttributes(p):{...p.attributes}})),mode:state.tactics?.manual?state.tactics.mode:'Balanced'};
}
// Fictional rosters carry stronger individual attributes than catalogue players
// of the same rating. From the revision-3 start, early divisions lose that edge
// so they are easier to win and draw, and each division up is stronger.
const NPC_EASE={500000:10,650000:8,800000:8};
function npcTeam(division, index, assessment, relaxed = false, eased = false, modern = false, ladder = false, catalogue=null) {
 const key=`npc:${division.min}:${index}`;
 const name=NPC_NAMES[index];
 // Ease regular early-division AI; retain assessment and progressively stronger opposition.
 const adjustment=relaxed&&!assessment?({500000:9,650000:6,800000:3}[division.min]??0):0;
 const rating=ladder&&!assessment?Math.round(opponentTarget(DIVISIONS.indexOf(division),index,NPC_NAMES.length)):division.ovr+variant(`${key}:ovr`,-2,2)-adjustment;
 const roster=catalogue?.recruitment?referenceOpponentRoster(catalogue.recruitment,ROLES,rating,key):fictionalRoster(key,rating);
 if(catalogue?.recruitment){
  // Retain division difficulty separately from the real reference card rating.
  for(const p of roster){const shift=rating-p.ovr;for(const skill of Object.keys(p.attributes))p.attributes[skill]=clamp(p.attributes[skill]+shift);}
  if(ladder&&!assessment)return {team:teamFromRoster(key,name,codeFor(name),roster),rating};
 }
 if(ladder&&!assessment)return {team:teamFromRoster(key,name,codeFor(name),roster),rating:Math.round(roster.slice(0,11).reduce((sum,p)=>sum+p.ovr,0)/11*100)/100};
 for(const player of roster){
  if(['RW','LW','ST','CAM'].includes(player.position)){
   player.attributes.finishing=clamp(player.attributes.finishing+(relaxed&&!assessment?2:10));
   player.attributes.attacking=clamp(player.attributes.attacking+(relaxed&&!assessment?1:6));
   player.attributes.longShots=clamp(player.attributes.longShots+(relaxed&&!assessment?0:5));
  }
  // The original squad starts in assessment fixtures against the NPC first team.
  // Starting a recruited player unlocks the regular divisional opponents.
  if(assessment)for(const skill of Object.keys(player.attributes))player.attributes[skill]=clamp(player.attributes[skill]+25);
  else if(eased)for(const skill of Object.keys(player.attributes))player.attributes[skill]=clamp(player.attributes[skill]-((modern?V10_NPC_EASE:NPC_EASE)[division.min]??0));
 }
 return {team:teamFromRoster(key,name,codeFor(name),roster),rating:rating+(assessment?25:0)};
}
const ladderCache = new WeakMap();
function opponentLadder(catalogue, tier) {
 const byTier=ladderCache.get(catalogue)??new Map();
 ladderCache.set(catalogue,byTier);
 if(!byTier.has(tier)){
  const teams=catalogue.clubs.filter(club=>club.division===tier.name).map(club=>{
   const starters=club.players.filter(player=>player.squadRole==='starter');
   const rating=starters.reduce((sum,player)=>sum+player.ovr,0)/starters.length;
   const team=makeClub(catalogue,club.id);
   return {club,team:{...team,code:codeFor(team.name)},rating};
  }).sort((a,b)=>a.rating-b.rating||a.club.id.localeCompare(b.club.id));
  if(!teams.length)throw Error(`No clubs for ${tier.name}`);
  byTier.set(tier,teams.map((entry,i)=>({...entry,rating:Math.round(entry.rating),
   elo:tier.min+Math.round(199000*i/Math.max(1,teams.length-1))})));
 }
 return byTier.get(tier);
}
function tableKey(state,tier){return tier.min+':'+(state.season?.number??0);}
function tableOpponents(catalogue,tier,slot){
 const ladder=slot*RULES.slotMs>=PROGRESSION_START_MS,division=DIVISIONS.indexOf(tier);
 if(tier.kind==='fictional')return NPC_NAMES.map((_,i)=>{const npc=npcTeam(tier,i,false,slot*RULES.slotMs>=GAMEPLAY_BALANCE_START_MS,false,false,ladder,catalogue);return {id:npc.team.id,name:npc.team.name,rating:npc.rating};});
 const entries=opponentLadder(catalogue,tier);
 return entries.map((entry,i)=>({id:entry.team.id,name:entry.team.name,rating:ladder?opponentTarget(division,i,entries.length):entry.rating}));
}
export function ensureDivisionTable(state,account,catalogue,slot=state.lastSettledSlot+1){
 const tier=careerDivision(state),key=tableKey(state,tier);
 if(state.divisionTable?.key===key){
  state.divisionTable.rows[0].name=account.club;
  if(slot*RULES.slotMs>=PROGRESSION_START_MS&&!state.divisionTable.strengthLadder){
   const ratings=new Map(tableOpponents(catalogue,tier,slot).map(o=>[o.id,o.rating]));
   for(const row of state.divisionTable.rows.slice(1))if(ratings.has(row.id))row.rating=ratings.get(row.id);
   state.divisionTable.strengthLadder=true;
  }
  return state.divisionTable;
 }
 const prior=state.divisionTable?divisionTableView(state.divisionTable):null;
 const previous=prior?{division:prior.division,...prior.self}:null;
 state.divisionTable=newDivisionTable({key,division:tier.name,startSlot:slot,account,opponents:tableOpponents(catalogue,tier,slot),previous,partial:!prior&&state.stats.played>0});
 return state.divisionTable;
}
// Backfill current-period results from the immutable ledger, never from a made-up player score.
export async function restoreDivisionTable(state,account,catalogue,tx){
 if(state.divisionTable||!account||!catalogue||!tx?.divisionFixtures)return;
 const tier=careerDivision(state),records=await tx.divisionFixtures(tier.name,state.season?.startSlot??null);
 const startSlot=records[0]?.slot??state.lastSettledSlot+1,table=ensureDivisionTable(state,account,catalogue,startSlot);
 table.partial=false;
 for(const record of records)recordDivisionRound(table,{slot:Number(record.slot),opponentId:record.opponentId,opponentName:record.opponent,score:record.score});
 const j=state.journey,self=table.rows[0];
 if(j&&j.stage<3&&tier===DIVISIONS[j.stage]&&self.played>=state.stats.played-(j.stageStart??state.stats.played)){
  j.qualified=self.played;j.wins=self.won;j.draws=self.drawn;j.everyMatch=true;
 }
}
export function createFixture(account,state,catalogue,slot){
 repairLineup(state,catalogue);
 const ladder=slot*RULES.slotMs>=PROGRESSION_START_MS;
 // Division membership becomes explicit when the first new-rules fixture is made.
 // Do not reinterpret an in-flight historical fixture or reset existing results.
 if(ladder&&state.divisionIndex==null)state.divisionIndex=state.journey.stage<3?state.journey.stage:eloDivisionIndex(state.eloMilli);
 const tier=careerDivision(state),index=catalogueIndex(catalogue),formation=state.formation??DEFAULT_FORMATION;
 const divisionIndex=DIVISIONS.indexOf(tier),modern=slot*RULES.slotMs>=ECONOMY_V10_START_MS;
 const lineup=validateLineup(state,state.lineup,index,formation),strength=lineupStrength(state,lineup,rolesFor(formation));
 const strikerCalibration=slot*RULES.slotMs>=STRIKER_CALIBRATION_START_MS;
 const gameplayRevision=gameplayRevisionAt(slot*RULES.slotMs);
 const home=teamFromRoster(`user:${account.id}`,account.club,account.abbreviation||codeFor(account.club),lineup,formation,strikerCalibration);
 const key=`${account.id}:${slot}:career-v1`,choice=hash32(`${key}:opponent`);
 let away,awayOvr,opponentEloMilli;
 const played=state.divisionTable?.key===tableKey(state,tier)?state.divisionTable.rows[0].played:(state.season?.played??state.journey?.qualified??0);
 const opponentIndex=count=>divisionOpponentIndex(played,count,`${account.id}:${tier.min}`,hash32);
 if(tier.kind==='fictional'){const assessment=gameplayRevision<7&&tier===DIVISIONS[0]&&state.journey?.stage===0&&strength.signings===0;const npc=npcTeam(tier,ladder?opponentIndex(NPC_NAMES.length):choice%NPC_NAMES.length,assessment,slot*RULES.slotMs>=GAMEPLAY_BALANCE_START_MS,slot*RULES.slotMs>=LIVE_GAMEPLAY_START_MS,modern,ladder,catalogue);away=npc.team;awayOvr=npc.rating;}
 else {
  // Clubs have stable strength-based Elo within their division. Choose one of the eight closest, not a forced result.
  const entries=opponentLadder(catalogue,tier);
  const nearby=ladder?entries:entries.slice().sort((a,b)=>Math.abs(a.elo-state.eloMilli)-Math.abs(b.elo-state.eloMilli)||a.club.id.localeCompare(b.club.id)).slice(0,8);
  const rank=ladder?opponentIndex(entries.length):choice%nearby.length,opponent=nearby[rank];
  away={...opponent.team};awayOvr=opponent.rating;opponentEloMilli=opponent.elo;
  if(ladder){
   away=upgradeOpponent(opponent,opponentTarget(divisionIndex,rank,entries.length));
   awayOvr=Math.round(away.players.reduce((n,p)=>n+p.ovr,0)/away.players.length*100)/100;
  }else if(finalRules(slot)){
   const boost=(modern?V10_OPPONENT_BOOST:[0,0,0,3,5,8,10])[divisionIndex]??0;
   away={...away,players:away.players.map(p=>({...p,attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,clamp(v+boost)]))}))};awayOvr=Math.min(100,awayOvr+boost);
  }
 }
 if(home.code===away.code)away.code=away.code.slice(0,2)+(away.code.endsWith('A')?'B':'A');
 const [paint,awayPaint]=validBadge(account.badge)?careerPaint(account.badge):PAINT;
 const teams=[{...home,...paint},{...away,...awayPaint}];
 const management=managerRecipe(state.tactics);
 // Opponent rating is frozen at kickoff and tied to the division, not to the user's result.
 opponentEloMilli??=tier.min+Math.max(0,Math.min(190000,60000+(awayOvr-tier.ovr)*15000));
 return {slot,...(ladder?{difficultyRevision:1}:{}),earnings:ladder?[...CAREER_EARNINGS[divisionIndex]]:modern?[...V10_MATCH_EARNINGS[divisionIndex]]:reducedEarnings(slot)?[...REDUCED_EARNINGS]:finalRules(slot)?[...FIXED_EARNINGS]:EARNINGS[DIVISIONS.indexOf(tier)],...(modern?{economyRevision:9,goalGold:ladder?CAREER_GOAL_GOLD:V10_GOAL_GOLD,goalGoldCap:ladder?CAREER_GOAL_CAP:V10_GOAL_CAP,goldStorage:ladder?CAREER_STORAGE[divisionIndex]:V10_STORAGE}:storedEarnings(slot)?{economyRevision:8}:reducedEarnings(slot)?{economyRevision:7}:finalRules(slot)?{economyRevision:6}:{}),eloK:tier.kind==='catalogue'?(finalRules(slot)?[0,0,0,1100,850,650,500][DIVISIONS.indexOf(tier)]:1500):RULES.eloK,journeyStage:state.journey?.stage??null,lineupStrength:strength,kickoffMs:slot*RULES.slotMs+(state.kickoffOffsetMs??0),fixture:{slot,seed:hash32(`${key}:${away.id}`),teams,...(strikerCalibration?{strikerCalibration:true}:{}),...(gameplayRevision>=2?{gameplayRevision}:{}),...(management?{management}:{})},division:tier.name,opponentEloMilli,opponentOvr:awayOvr,engineVersion:RULES.engineVersion,rulesVersion:RULES.version};
}
export function newCareer(account,catalogue,now){
 if(now>=EMPTY_CLUB_START_MS){
  const startSlot=currentSlot(now);
  const state={version:RULES.version,accountId:account.id,createdAt:now,awaitingXI:true,formation:DEFAULT_FORMATION,eloMilli:RULES.startElo,gold:RULES.startGold,starters:[],ownedIds:[],lineup:Array(11).fill(null),lastSettledSlot:startSlot-1,stats:{played:0,won:0,drawn:0,lost:0,goalsFor:0,goalsAgainst:0},recent:[],active:null};
  prepareCareer(state,startSlot);ensureDivisionTable(state,account,catalogue,startSlot);
  claimReward(state,'welcome',now,0);
  return state;
 }
 const starters=fictionalRoster(`starter:${account.id}`,15).map(p=>({...p,attributeStatus:'starter-provisional',attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,Math.max(1,Math.round(v*.25))]))})),startSlot=currentSlot(now);
 const state={version:RULES.version,accountId:account.id,createdAt:now,eloMilli:RULES.startElo,gold:RULES.startGold,starters,ownedIds:[],lineup:starters.slice(0,11).map(p=>p.id),lastSettledSlot:startSlot-1,stats:{played:0,won:0,drawn:0,lost:0,goalsFor:0,goalsAgainst:0},recent:[],active:null};
 prepareCareer(state);ensureDivisionTable(state,account,catalogue,startSlot);state.active=createFixture(account,state,catalogue,startSlot);return state;
}
export function rewardFor(score,earnings=EARNINGS[0]){return (Array.isArray(earnings)?earnings:EARNINGS[0])[score[0]>score[1]?0:score[0]===score[1]?1:2];}
export const matchGoldStorage=active=>active?.economyRevision===9?(active.goldStorage??V10_STORAGE):active?.economyRevision===8?MATCH_GOLD_STORAGE:null;
export function matchReward(score,active){if(active.economyRevision===9)return rewardFor(score,active.earnings)+Math.min(active.goalGoldCap??V10_GOAL_CAP,(active.goalGold??V10_GOAL_GOLD)*score[0]);if(active.economyRevision===7||active.economyRevision===8)return rewardFor(score,REDUCED_EARNINGS)+Math.min(48,12*score[0]);return active.economyRevision===6?FIXED_EARNINGS[score[0]>score[1]?0:score[0]===score[1]?1:2]+Math.min(60,15*score[0]):rewardFor(score,active.earnings);}
export function eloAfter(before,opponent,score,k=RULES.eloK){const expected=1/(1+10**((opponent-before)/400000)),actual=score[0]>score[1]?1:score[0]===score[1]?.5:0;return Math.max(RULES.startElo,before+Math.round(k*(actual-expected)));}
export function simulateFixture(active){return simulateToResult(createCareerMatch(active.fixture));}
export function pendingMatches(state,now){return state.awaitingXI?0:Math.max(0,slotAt(now-(state.kickoffOffsetMs??0))-1-state.lastSettledSlot)}
export function settleDue(state,account,catalogue,now,{limit=RULES.batchLimit,simulate=simulateFixture,budgetMs=RULES.batchBudgetMs}={}){
 if(state.awaitingXI)return [];
 prepareCareer(state);ensureDivisionTable(state,account,catalogue);const start=performance.now(),ledger=[];
 while(pendingMatches(state,now)>0&&ledger.length<limit&&(ledger.length===0||performance.now()-start<budgetMs)){
  const active=state.active;if(!active||active.slot!==state.lastSettledSlot+1)throw Error('Fixture ledger discontinuity');
  if(active.engineVersion!==RULES.engineVersion||active.rulesVersion!==RULES.version)throw Error('Unsupported fixture recipe version');
  if(active.kickoffMs+RULES.slotMs>now)break;
  const result=simulate(active),score=result.score;
  if(!Array.isArray(score)||score.length!==2||score.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid engine result');
  const eloBefore=state.eloMilli,earned=matchReward(score,active);let gold=earned;const eloAfterValue=eloAfter(eloBefore,active.opponentEloMilli,score,active.eloK??RULES.eloK);
  const outcome=score[0]>score[1]?'won':score[0]===score[1]?'drawn':'lost';
  const storage=matchGoldStorage(active);if(storage!==null)gold=Math.min(gold,Math.max(0,storage-state.claimableGold));
  state.claimableGold+=gold;state.matchGoldEarned+=gold;state.eloMilli=eloAfterValue;state.stats.played++;state.stats[outcome]++;state.stats.goalsFor+=score[0];state.stats.goalsAgainst+=score[1];state.lastSettledSlot=active.slot;
  if(active.difficultyRevision===1)recordPremierPoints(state,active,score);
  recordDivisionRound(state.divisionTable,{slot:active.slot,opponentId:active.fixture.teams[1].id,opponentName:active.fixture.teams[1].name,score});
  const performance=recordPerformance(state,active,result);
  const seasonDecision=afterResult(state,DIVISIONS,eloBefore,active,score);
  prepareCareer(state,active.slot+1);
  const finishedDivision=divisionTableView(state.divisionTable),nextDivision=careerDivision(state).name;
  if(nextDivision!==active.division){
   const promoted=DIVISIONS.findIndex(d=>d.name===nextDivision)>DIVISIONS.findIndex(d=>d.name===active.division);
   state.lastDivisionChange={id:active.slot+':'+nextDivision,from:active.division,to:nextDivision,promoted,finished:{played:finishedDivision.self.played,won:finishedDivision.self.won,drawn:finishedDivision.self.drawn,points:finishedDivision.self.points,rank:finishedDivision.rank},...(promoted&&state.lastPromotion?{rewardId:state.lastPromotion.rewardId,id:state.lastPromotion.id}:{})};
  }
  ensureDivisionTable(state,account,catalogue,active.slot+1);
  const record={economyVersion:active.economyRevision??5,slot:active.slot,opponent:active.fixture.teams[1].name,score:[...score],outcome,gold,eloBeforeMilli:eloBefore,eloAfterMilli:state.eloMilli,divisionBefore:active.division,divisionAfter:careerDivision(state).name,recipe:active,...(seasonDecision?{seasonDecision}:{}),...(performance?{performance}:{})};
  ledger.push(record);const {recipe,seasonDecision:decision,performance:details,...summary}=record;state.recent=[summary,...state.recent].slice(0,20);
  state.active=createFixture(account,state,catalogue,active.slot+1);
 }
 return ledger;
}
// Store prices by rarity and OVR. Every tier is reachable: a Base player costs
// about two wins in the lowest league, a first Diamond a long-term goal.
export const FIRST_DIAMOND_PRICE=12000;
export const SHOP_PRICES=Object.freeze({base:[100,10,50],uncommon:[400,50,70],rare:[1200,200,77],super:[4000,500,83],diamond:[FIRST_DIAMOND_PRICE,2000,88]});
export const BALANCED_SHOP_PRICES=Object.freeze({base:[120,10,50],uncommon:[400,75,70],rare:[1250,250,77],super:[3800,700,83],diamond:[10000,1500,88]});
export const SHOP_ROTATION_MS=2*60*60*1000;
export function priceFor(player,balanced=false,modern=false){const tier=(modern?V10_SHOP_PRICES:balanced?BALANCED_SHOP_PRICES:SHOP_PRICES)[player.rarity.toLowerCase()];if(!tier)throw err(400,'Not offered in the shop.');const [from,step,floor]=tier;return from+Math.max(0,player.ovr-floor)*step;}
function playerSummary(p){return {id:p.id,name:p.name,number:p.number,nationalityCode:p.nationalityCode,position:cardPosition(p),primaryPosition:cardPosition(p),secondaryPositions:[],gamePositions:[cardPosition(p)],positionStatus:p.positionStatus||'provisional-role',ovr:p.ovr,rarity:p.rarity,attributes:calibratedStrikerAttributes(p),attributeStatus:p.attributeStatus,...(p.sourceLeague?{sourceLeague:p.sourceLeague,sourceClub:p.sourceClub,sourceCountry:p.sourceCountry}:{})};}
function offerSummary(p,balanced=false,modern=false){return {...playerSummary(p),price:priceFor(p,balanced,modern)};}
export function shopFor(catalogue,now,state=null){
 if(now>=PROGRESSION_START_MS){
  const slot=Math.floor(now/SHOP_ROTATION_MS),owned=new Set(state?.ownedIds??[]);
  let offers;
  if(state){
   if(state.worldMarket?.slot!==slot||!Array.isArray(state.worldMarket.ids)||(catalogue.recruitmentRevision&&state.worldMarket.revision!==catalogue.recruitmentRevision))state.worldMarket={slot,ids:worldShopPreview(catalogue,slot,owned).map(p=>p.id),...(catalogue.recruitmentRevision?{revision:catalogue.recruitmentRevision}:{})};
   const index=catalogueIndex(catalogue),tiers=new Set();
   // Migrate existing 15-card slates without restocking previously purchased cards.
   state.worldMarket.ids=state.worldMarket.ids.filter(id=>{const p=index.get(id);if(!p||tiers.has(p.rarity))return false;tiers.add(p.rarity);return true;});
   offers=state.worldMarket.ids.map(id=>index.get(id)).filter(p=>p&&!owned.has(p.id));
  }else offers=worldShopPreview(catalogue,slot,owned);
  return {slot:`world:${slot}`,nextRefresh:(slot+1)*SHOP_ROTATION_MS,refreshPrice:0,manualRefresh:false,poolSize:recruitmentPlayers(catalogue).length,capacity:5,players:offers.map(p=>offerSummary(p,true,true)).sort((a,b)=>b.price-a.price||b.ovr-a.ovr||a.id.localeCompare(b.id))};
 }
 if(now>=ECONOMY_V10_START_MS){const slot=Math.floor(now/SHOP_ROTATION_MS);return {slot:`v10:${slot}`,nextRefresh:(slot+1)*SHOP_ROTATION_MS,refreshPrice:0,manualRefresh:false,players:shopPreview(catalogue,now,SHOP_ROTATION_MS,`v10:${slot}`,new Set(state?.ownedIds??[]),true,true).map(p=>offerSummary(p,true,true))};}
 if(now>=ECONOMY_V9_START_MS){const slot=Math.floor(now/SHOP_ROTATION_MS);return {slot:`v9:${slot}`,nextRefresh:(slot+1)*SHOP_ROTATION_MS,refreshPrice:0,manualRefresh:false,players:shopPreview(catalogue,now,SHOP_ROTATION_MS,`v9:${slot}`,new Set(state?.ownedIds??[]),true).map(p=>offerSummary(p,true))};}
 const day=Math.floor(now/UTC_DAY_MS),count=state?.shopRotation?.day===day?state.shopRotation.count:0;
 const slot=count?day+':'+count:day;
 return {slot,nextRefresh:(day+1)*UTC_DAY_MS,refreshPrice:SHOP_REFRESH_PRICE,players:shopPreview(catalogue,now,UTC_DAY_MS,count?day+':'+state.accountId+':'+count:undefined,new Set(state?.ownedIds??[])).map(p=>offerSummary(p))};
}
export function applyCommand(state,account,catalogue,body,now,{rng=randomInt}={}){
 prepareCareer(state);repairLineup(state,catalogue);
 if(body.action==='sync'){
  if(body.startWhenReady!==true||!state.awaitingXI||state.lineup?.filter(Boolean).length!==11)return null;
  try{validateLineup(state,state.lineup,catalogueIndex(catalogue),state.formation??DEFAULT_FORMATION);}
  catch(error){if(error.status===400)return null;throw error;}
  return applyCommand(state,account,catalogue,{action:'start-career'},now,{rng});
 }
 if(body.action==='claim-gold'){
  // Otherwise repeated claims while an old backlog is being settled turn one
  // offline bank into many banks. Wait for the authoritative ledger to catch up.
  if(now>=PROGRESSION_START_MS&&pendingMatches(state,now)>0)throw err(409,'Finish settling missed matches before collecting match gems.');
  return claimMatchGold(state,body.expectedRevision);
 }
 if(body.action==='claim-supply')return claimSupply(state,now,DIVISIONS.indexOf(careerDivision(state)),body.expectedRevision);
 if(pendingMatches(state,now)>0)throw err(409,'Wait for missed matches to finish.');
 const index=catalogueIndex(catalogue);
 const division=DIVISIONS.indexOf(careerDivision(state));
 // Claim and open in one server transaction. The original state is unchanged
 // until all grants are resolved; receipt retries are handled by career-handler.
 const claimAndOpen=claim=>{
  const draft=structuredClone(state),before=draft.freePackTypes.length;
  const claimed=claim(draft),keys=draft.freePackTypes.slice(before);
  if(!keys.length){Object.assign(state,draft);return claimed;}
  const receipts=keys.map(key=>applyCommand(draft,account,catalogue,{action:'open-pack',packKey:key,expectedPrice:0,focus:'auto'},now,{rng}));
  const players=receipts.flatMap(r=>r.players??[]);
  const exchangeGold=receipts.reduce((sum,r)=>sum+(r.gold??0),0);
  const result=players.length?{...receipts.find(r=>r.type==='pack'),type:'pack',players,packName:receipts.find(r=>r.type==='pack').packName,upgrade:packImprovement(inventory(state,index),players,rolesFor(state.formation??DEFAULT_FORMATION)),...(exchangeGold?{gold:exchangeGold}:{})}:{type:'pack-exchange',gold:exchangeGold};
  Object.assign(state,draft);
  return {...result,rewardId:claimed.rewardId,rewardGold:claimed.gold??0};
 };
 if(body.action==='claim-daily')return catalogue.recruitment?claimAndOpen(draft=>claimDailyLogin(draft,now,body.day,division)):claimDailyLogin(state,now,body.day,division);
 if(body.action==='set-tactics'){
  if(state.awaitingXI){state.tactics=validatedTactics(body);return {type:'tactics',tactics:state.tactics,effectiveSlot:null,tick:0};}
  return saveTactics(state,body,now);
 }
 if(body.action==='start-career'){
  if(!state.awaitingXI)throw err(409,'Career already started.');
  const formation=state.formation??DEFAULT_FORMATION;
  const xi=validateLineup(state,state.lineup,index,formation);
  const slot=slotAt(now);
  state.kickoffOffsetMs=now-slot*RULES.slotMs;
  state.awaitingXI=false;state.lastSettledSlot=slot-1;
  // No matches or league rounds exist before this kickoff.
  state.divisionTable=null;
  prepareCareer(state,slot);ensureDivisionTable(state,account,catalogue,slot);
  reviewLineup(state,xi,rolesFor(formation));
  state.active=createFixture(account,state,catalogue,slot);
  return {type:'career-start',effectiveSlot:slot};
 }
 if(body.action==='claim-reward')return catalogue.recruitment||body.openImmediately===true?claimAndOpen(draft=>claimReward(draft,body.rewardId,now,division)):claimReward(state,body.rewardId,now,division);
 if(body.action==='set-lineup'){
  const revision=state.lineupRevision??0;
  if(body.expectedRevision!==undefined&&body.expectedRevision!==revision)throw err(409,'Lineup changed on another device.');

  const automatic=body.auto===true;
  const best=automatic?bestFormation(inventory(state,index),FORMATIONS,state.formation):null;
  if(automatic&&!best&&!state.awaitingXI)throw err(409,'No complete natural-position XI.');
  const formation=best?.formation??body.formation??state.formation??DEFAULT_FORMATION;
  if(!Object.hasOwn(FORMATIONS,formation))throw err(400,'Choose a formation.');
  const ids=best?.lineup??(automatic&&state.awaitingXI?bestPartialLineup(inventory(state,index),rolesFor(formation)):body.lineup);
  if(state.awaitingXI){
   const roles=rolesFor(formation),owned=new Map(inventory(state,index).map(p=>[p.id,p]));
   if(!Array.isArray(ids)||ids.length!==11||ids.some((id,i)=>id!==null&&(typeof id!=='string'||!canField(owned.get(id),roles[i]))))throw err(400,'Select owned players in their natural positions.');
   const filled=ids.filter(id=>id!==null);if(new Set(filled).size!==filled.length)throw err(400,'Select different players.');
   state.formation=formation;state.lineup=[...ids];state.lineupRevision=revision+1;
   if(body.startWhenReady===true&&filled.length===11)return applyCommand(state,account,catalogue,{action:'start-career'},now,{rng});
   return {type:'lineup',effectiveSlot:null,tick:0};
  }
  const lineup=validateLineup(state,ids,index,formation);
  state.formation=formation;state.lineup=[...ids];state.lineupRevision=revision+1;reviewLineup(state,lineup,rolesFor(formation));
  if(state.active.kickoffMs>now){
   state.active=createFixture(account,state,catalogue,state.active.slot);
   return {type:'lineup',effectiveSlot:state.active.slot,tick:0};
  }
  // Auto XI is a live instruction, independent of the scheduled balance revision.
  // Preserve the current fixture, seed and elapsed history; only append a future substitution.
  if(automatic||now>=LIVE_GAMEPLAY_START_MS){
   const home=teamFromRoster('user:'+account.id,account.club,account.abbreviation||codeFor(account.club),lineup,formation,state.active.fixture.strikerCalibration===true);
   return saveLiveLineup(state,home,now);
  }
  return {type:'lineup',effectiveSlot:state.active.slot+1};
 }
 if(body.action==='refresh-shop'){
  const current=shopFor(catalogue,now,state);
  if(current.manualRefresh===false)throw err(409,'The shop refreshes free every two hours.');
  if(body.shopSlot!==current.slot)throw err(409,'Store changed.');
  if(body.expectedPrice!==SHOP_REFRESH_PRICE)throw err(409,'Store price changed.');
  if(state.gold<SHOP_REFRESH_PRICE)throw err(409,'Not enough gems.');
  const day=Math.floor(now/UTC_DAY_MS),count=state.shopRotation?.day===day?state.shopRotation.count+1:1;
  state.gold-=SHOP_REFRESH_PRICE;state.shopRotation={day,count};
  return {type:'shop-refresh',spent:SHOP_REFRESH_PRICE,slot:shopFor(catalogue,now,state).slot};
 }
 const grant=players=>{state.signingsTotal=Math.max(state.signingsTotal??0,new Set(state.ownedIds).size);for(const p of players)state.ownedIds.push(p.id);state.signingsTotal+=players.length;return players.map(p=>playerSummary(index.get(p.id)??p));};
 if(body.action==='buy-player'){
  const shop=shopFor(catalogue,now,state);if(body.shopSlot!==shop.slot)throw err(409,'The shop refreshed. Check the new selection.');
  const offer=shop.players.find(p=>p.id===body.playerId);if(!offer)throw err(400,'Player is not in the current shop.');
  if(body.expectedPrice!==undefined&&body.expectedPrice!==offer.price)throw err(409,'Shop price changed.');
  if(state.ownedIds.includes(offer.id))throw err(409,'You already own this player.');if(state.gold<offer.price)throw err(409,'Not enough gems.');
  state.gold-=offer.price;return {type:'purchase',spent:offer.price,players:grant([index.get(offer.id)])};
 }
 if(body.action==='open-pack'){
  // Welcome packs are player packs, not a separate claim card. An explicit free
  // welcome-pack open redeems the one-time grant within the same transaction.
  const redeemWelcome=['welcome','welcome40'].includes(body.packKey)&&body.paid!==true&&body.expectedPrice===0&&state.rewards.some(r=>r.id==='welcome'&&!r.claimed);
  const packState=redeemWelcome?structuredClone(state):state;
  if(redeemWelcome)claimReward(packState,'welcome',now,division);
  const offer=packOffer(packState,division,typeof body.packKey==='string'?body.packKey:null,body.paid===true,now>=FINAL_RULES_START_MS,now>=ECONOMY_V8_START_MS?PREMIER_PACK_PRICE:null,now>=ECONOMY_V9_START_MS,now>=ECONOMY_V10_START_MS);
  const focus=validatePackSelection(offer,body);
  if(state.gold<offer.price)throw err(409,'Not enough gems.');
  const owned=inventory(state,index);
  const roles=['welcome','welcome40'].includes(offer.key)?ROLES:rolesFor(state.formation??DEFAULT_FORMATION);
  const players=drawPack({...offer,focus,welcomeIndex:Math.max(0,10-packState.welcomePacksRemaining),preferredClubIds:new Set(catalogue.recruitment?recruitmentPlayers(catalogue).filter(p=>p.sourceLeague==='Premier League').map(p=>p.clubId):catalogue.clubs.filter(c=>c.division==='Premier League').map(c=>c.id))},packPlayerPool(catalogue,offer,now>=PROGRESSION_START_MS),owned,roles,rng);
  if(offer.key==='welcome40'&&players.length!==40)throw err(409,'Welcome pack needs 40 available players. No pack was consumed.');
  if(!players.length&&!offer.free)throw err(409,'This pack has too few unowned players. No gems spent.');
  if(redeemWelcome)claimReward(state,'welcome',now,division);
  let exchangeGold=0;
  if(offer.free){
   state.freePacks--;const earnedIndex=state.freePackTypes.indexOf(offer.key);state.freePackTypes.splice(Math.max(0,earnedIndex),1);
   if(['welcome','welcome40'].includes(offer.key))state.welcomePacksRemaining=Math.max(0,state.welcomePacksRemaining-1);
   const unitGold=offer.exchangeGold??(PACKS[offer.baseKey??offer.key].price||PACKS.recruit0.price);
   if(!players.length){const gold=unitGold*(offer.bundleCount??1);state.gold+=gold;return {type:'pack-exchange',packType:offer.key,gold};}
   if(offer.bundleCount&&players.length<offer.playerCount){exchangeGold=unitGold*Math.ceil((offer.playerCount-players.length)/3);state.gold+=exchangeGold;}
  }else state.gold-=offer.price;
  state.packsOpened++;
  return {type:'pack',packType:offer.key,packName:offer.name,free:offer.free,spent:offer.price,focus,...(exchangeGold?{gold:exchangeGold}:{}),upgrade:packImprovement(owned,players,rolesFor(state.formation??DEFAULT_FORMATION)),players:grant(players)};
 }
 throw err(400,'Unknown career action.');
}
export function acknowledgeDivisionChange(state,id){
 const transition=state.lastDivisionChange||state.lastPromotion;
 if(typeof id!=='string'||!transition||String(transition.id)!==id)return false;
 state.seenDivisionChange=id;return true;
}
export function publicClubProfile(saved,account,catalogue){
 const identity={id:account.id,club:account.club,username:account.username,badge:validBadge(account.badge)?account.badge:null};
 if(!saved||saved.awaitingXI)return {account:identity,started:false,level:1,elo:managerProgress(RULES.startElo).points,division:DIVISIONS[0].name,formation:null,ovr:null,stats:{},history:{matchesTracked:0,leaders:[]},recent:[],lineup:[]};
 const state=structuredClone(saved);repairLineup(state,catalogue);
 const formation=state.formation??DEFAULT_FORMATION,roles=rolesFor(formation),players=validateLineup(state,state.lineup,catalogueIndex(catalogue),formation);
 const statKeys=['played','won','drawn','lost','goalsFor','goalsAgainst'];
 const stats=Object.fromEntries(statKeys.map(key=>[key,Number(state.stats?.[key])||0]));
 return {account:identity,started:true,level:managerLevel(stats).level,elo:managerProgress(state.eloMilli).points,division:careerDivision(state).name,formation,ovr:Math.floor(players.reduce((n,p,i)=>n+effectiveOvr(p,roles[i]),0)/11),stats,history:buildClubHistory(state,inventory(state,catalogueIndex(catalogue))),recent:(state.recent??[]).slice(0,5).map(r=>({outcome:r.outcome,score:Array.isArray(r.score)?r.score.slice(0,2):null,opponent:r.opponent})),lineup:players.map((p,i)=>({id:p.id,name:p.name,position:roles[i],ovr:p.ovr,rarity:p.rarity,goals:state.performance?.players?.[p.id]?.goals??0,assists:state.performance?.players?.[p.id]?.assists??0}))};
}
export function publicCareer(state,account,catalogue,now){
 prepareCareer(state);repairLineup(state,catalogue);ensureDivisionTable(state,account,catalogue);
 const index=catalogueIndex(catalogue),players=inventory(state,index).map(playerSummary),division=careerDivision(state);
 const formation=state.formation??DEFAULT_FORMATION,roles=rolesFor(formation);
 const current=state.active?.fixture?.lineupChanges?.at(-1);
 const matchPlayers=state.active?state.active.fixture.teams.map((team,i)=>(i===0&&current?current.players:team.players).map(p=>{
  const player=index.get(p.id)??state.starters.find(starter=>starter.id===p.id);
  return {...playerSummary({...p,...player,position:player?.position??p.role,rarity:player?.rarity??'Base',attributes:p.attributes,...(i===1&&state.active.difficultyRevision===1&&Number.isFinite(p.ovr)&&!p.id.startsWith('fc27:')?{ovr:p.ovr}:{})}),attributes:{...p.attributes}};
 })):[[],[]];
 const premierOnly=now>=FINAL_RULES_START_MS,premierPrice=now>=ECONOMY_V8_START_MS?PREMIER_PACK_PRICE:null,balanced=now>=ECONOMY_V9_START_MS,modern=now>=ECONOMY_V10_START_MS;
 if(modern)unlockObjectives(state,DIVISIONS.indexOf(division),true,now>=COMPACT_OBJECTIVES_START_MS);
 const offer=packOffer(state,DIVISIONS.indexOf(division),null,false,premierOnly,premierPrice,balanced,modern);
 const pool=o=>packPlayerPool(catalogue,o,now>=PROGRESSION_START_MS);
 const availability=new Map();
 const packAvailable=o=>{
  if(!availability.has(o.key))availability.set(o.key,packOdds(o,pool(o),players).available);
  return availability.get(o.key);
 };
 const describePack=o=>({
  key:o.key,name:o.name,free:o.free,price:o.price,baseRange:o.baseRange,focusAllowed:o.focusAllowed,playerCount:o.playerCount,
  odds:{available:packAvailable(o)}
 });
 const counts=new Map();
 for(let i=0;i<state.freePacks;i++){const key=state.freePackTypes[i]??offer.key;counts.set(key,(counts.get(key)||0)+1);}
 const freePackStacks=[...counts].map(([key,count])=>{const o=key===offer.key?offer:packOffer(state,DIVISIONS.indexOf(division),key,false,premierOnly,premierPrice,balanced,modern);return {key:o.key,name:o.name,count,playerCount:o.playerCount,baseRange:o.baseRange,available:packAvailable(o)};});
 const packs=shopPackKeys(DIVISIONS.indexOf(division),premierOnly,balanced,modern)
  .map(key=>describePack(packOffer(state,DIVISIONS.indexOf(division),key,true,premierOnly,premierPrice,balanced,modern)));
 const rewardView=now>=SINGLE_REWARD_PACK_START_MS?singleRewardView:r=>r;
 const objectives=balanced?objectivesView(state,modern).map(o=>({...o,next:rewardView(o.next)})):[];
 const mastery=now>=PROGRESSION_START_MS?premierMasteryView(state,DIVISIONS.indexOf(division)):null;
 return {account:{id:account.id,club:account.club,abbreviation:account.abbreviation,badge:validBadge(account.badge)?account.badge:null},careerResetAt:state.careerResetAt??null,awaitingXI:state.awaitingXI===true,gold:state.gold,claimableGold:state.claimableGold,matchGoldEarned:state.matchGoldEarned??0,objectives,premierMastery:mastery?{...mastery,next:rewardView(mastery.next)}:null,goldStorage:matchGoldStorage(state.active),goldClaimRevision:state.goldClaimRevision,dailyLogin:dailyLoginOffer(state,now),supply:now>=PROGRESSION_START_MS?supplyOffer(state,now,DIVISIONS.indexOf(division)):null,manager:managerProgress(state.eloMilli),level:managerLevel(state.stats),elo:state.eloMilli/1000,eloMilli:state.eloMilli,division:division.name,divisions:DIVISIONS.map((d,i)=>({name:d.name,min:d.min/1000,strength:(state.awaitingXI||state.active?.difficultyRevision===1)?[...DIVISION_STRENGTH[i]]:null})),stats:{...state.stats},leagueTable:divisionTableView(state.divisionTable),lineup:[...state.lineup],lineupRevision:state.lineupRevision??0,formation,roles,inventory:players,recent:state.recent,tactics:state.tactics||DEFAULT_TACTICS,active:state.active,matchPlayers,pendingMatches:pendingMatches(state,now),shop:shopFor(catalogue,now,state),packPrice:offer.price,pack:describePack(offer),packs,freePacks:state.freePacks,freePackStacks,rewards:state.rewards.map(rewardView),journey:journeyView(state,DIVISIONS,state.awaitingXI?state.lineup.map(id=>players.find(p=>p.id===id)??null):validateLineup(state,state.lineup,index),roles),performance:state.performance,history:buildClubHistory(state,players),lastPromotion:state.lastPromotion||null,lastDivisionChange:state.lastDivisionChange||null,seenDivisionChange:state.seenDivisionChange??null,serverNow:now};
}
