import { randomInt } from 'node:crypto';
import { FORMATIONS, SCHEDULE, createScheduledMatch, simulateToResult } from '../src/vendor/match-sim/integration/index.mjs';
import { makeClub } from '../src/vendor/match-sim/catalogue/adapter.mjs';
import { codeFor, hash32, shopPreview, PAINT } from '../src/preview-fixtures.mjs';
import { ensureExtras, claimReward, reviewLineup, afterResult, recordPerformance, journeyView, lineupStrength } from './journey.mjs';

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
export const ROLES=FORMATIONS['4-3-3'].map(([role])=>role);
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
function catalogueIndex(catalogue){let index=catalogueIndexes.get(catalogue);if(!index){index=new Map(catalogue.clubs.flatMap(c=>c.players.map(p=>[p.id,p])));catalogueIndexes.set(catalogue,index);}return index;}
function inventory(state,index){return [...state.starters,...state.ownedIds.map(id=>index.get(id)).filter(Boolean)]}
function group(p){return ['RB','CB','LB','DEF'].includes(p)?'DEF':['CM','CDM','CAM','MID'].includes(p)?'MID':['RW','ST','LW','FWD'].includes(p)?'FWD':p}
export function compatible(player,role){return !!player&&(player.position===role||(['DEF','MID','FWD'].includes(player.position)&&group(role)===player.position))}
export function validateLineup(state,ids,index){
 if(!Array.isArray(ids)||ids.length!==11||new Set(ids).size!==11||ids.some(id=>typeof id!=='string'))throw err(400,'Select eleven distinct owned players.');
 const owned=new Map(inventory(state,index).map(p=>[p.id,p]));
 for(let i=0;i<11;i++)if(!compatible(owned.get(ids[i]),ROLES[i]))throw err(400,`Select an owned ${ROLES[i]} for slot ${i+1}.`);
 return ids.map(id=>owned.get(id));
}
function teamFromRoster(id,name,code,roster){return {id,name,code,formation:'4-3-3',mentality:'Balanced',players:ROLES.map((role,i)=>({id:roster[i].id,name:roster[i].name,number:i+1,role,attributes:{...roster[i].attributes}}))};}
function npcTeam(div,index){const key=`npc:${div.min}:${index}`,name=NPC_NAMES[index]+(div.min===650000?' reserves':div.min===800000?' first team':'');const rating=div.ovr+variant(`${key}:ovr`,-2,2);const roster=fictionalRoster(key,rating);for(const p of roster)if(['RW','LW','ST','CAM'].includes(p.position)){p.attributes.finishing=clamp(p.attributes.finishing+10);p.attributes.attacking=clamp(p.attributes.attacking+6);p.attributes.longShots=clamp(p.attributes.longShots+5);}return {team:teamFromRoster(key,name,codeFor(name),roster),rating}}
export function createFixture(account,state,catalogue,slot){
 const tier=divisionFor(state.eloMilli),index=catalogueIndex(catalogue),lineup=validateLineup(state,state.lineup,index);
 const home=teamFromRoster(`user:${account.id}`,account.club,account.abbreviation||codeFor(account.club),lineup);
 const key=`${account.id}:${slot}:career-v1`,choice=hash32(`${key}:opponent`);
 let away,awayOvr;
 if(tier.kind==='fictional'){const npc=npcTeam(tier,choice%NPC_NAMES.length);away=npc.team;awayOvr=npc.rating;}
 else {const eligible=catalogue.clubs.filter(c=>c.division===tier.name);if(!eligible.length)throw Error(`No clubs for ${tier.name}`);const club=eligible[choice%eligible.length];away=makeClub(catalogue,club.id);away.code=codeFor(away.name);awayOvr=club.targetOvr;}
 if(home.code===away.code)away.code=away.code.slice(0,2)+(away.code.endsWith('A')?'B':'A');
 const teams=[{...home,...PAINT[0]},{...away,...PAINT[1]}];
 // Opponent rating is frozen at kickoff and tied to the division, not to the user's result.
 const opponentEloMilli=tier.min+Math.max(0,Math.min(190000,60000+(awayOvr-tier.ovr)*15000));
 return {slot,journeyStage:state.journey?.stage??null,lineupStrength:lineupStrength(state,lineup),kickoffMs:slot*RULES.slotMs,fixture:{slot,seed:hash32(`${key}:${away.id}`),teams},division:tier.name,opponentEloMilli,opponentOvr:awayOvr,engineVersion:RULES.engineVersion,rulesVersion:RULES.version};
}
export function newCareer(account,catalogue,now){
 const starters=fictionalRoster(`starter:${account.id}`,15).map(p=>({...p,attributeStatus:'starter-provisional',attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,Math.max(1,Math.round(v*.25))]))})),startSlot=currentSlot(now);
 const state={version:RULES.version,accountId:account.id,createdAt:now,eloMilli:RULES.startElo,gold:RULES.startGold,starters,ownedIds:[],lineup:starters.slice(0,11).map(p=>p.id),lastSettledSlot:startSlot-1,stats:{played:0,won:0,drawn:0,lost:0,goalsFor:0,goalsAgainst:0},recent:[],active:null};
 ensureExtras(state,DIVISIONS);state.active=createFixture(account,state,catalogue,startSlot);return state;
}
export function rewardFor(score){return score[0]>score[1]?RULES.winGold:score[0]===score[1]?RULES.drawGold:RULES.lossGold}
export function eloAfter(before,opponent,score){const expected=1/(1+10**((opponent-before)/400000)),actual=score[0]>score[1]?1:score[0]===score[1]?.5:0;return Math.max(RULES.startElo,before+Math.round(RULES.eloK*(actual-expected)));}
export function simulateFixture(active){return simulateToResult(createScheduledMatch(active.fixture));}
export function pendingMatches(state,now){return Math.max(0,slotAt(now)-1-state.lastSettledSlot)}
export function settleDue(state,account,catalogue,now,{limit=RULES.batchLimit,simulate=simulateFixture,budgetMs=RULES.batchBudgetMs}={}){
 ensureExtras(state,DIVISIONS);const start=performance.now(),ledger=[];
 while(pendingMatches(state,now)>0&&ledger.length<limit&&(ledger.length===0||performance.now()-start<budgetMs)){
  const active=state.active;if(!active||active.slot!==state.lastSettledSlot+1)throw Error('Fixture ledger discontinuity');
  if(active.engineVersion!==RULES.engineVersion||active.rulesVersion!==RULES.version)throw Error('Unsupported fixture recipe version');
  if((active.slot+1)*RULES.slotMs>now)break;
  const result=simulate(active),score=result.score;
  if(!Array.isArray(score)||score.length!==2||score.some(n=>!Number.isSafeInteger(n)||n<0))throw Error('Invalid engine result');
  const eloBefore=state.eloMilli,gold=rewardFor(score),eloAfterValue=eloAfter(eloBefore,active.opponentEloMilli,score);
  const outcome=score[0]>score[1]?'won':score[0]===score[1]?'drawn':'lost';
  state.gold+=gold;state.eloMilli=eloAfterValue;state.stats.played++;state.stats[outcome]++;state.stats.goalsFor+=score[0];state.stats.goalsAgainst+=score[1];state.lastSettledSlot=active.slot;
  const performance=recordPerformance(state,active,result);afterResult(state,DIVISIONS,eloBefore,active,score);
  const record={economyVersion:2,slot:active.slot,opponent:active.fixture.teams[1].name,score:[...score],outcome,gold,eloBeforeMilli:eloBefore,eloAfterMilli:state.eloMilli,divisionBefore:active.division,divisionAfter:divisionFor(state.eloMilli).name,recipe:active,...(performance?{performance}:{})};
  ledger.push(record);const {recipe,performance:details,...summary}=record;state.recent=[summary,...state.recent].slice(0,20);
  state.active=createFixture(account,state,catalogue,active.slot+1);
 }
 return ledger;
}
export function priceFor(player){const rarity=player.rarity.toLowerCase();if(rarity==='rare')return 30000+Math.max(0,player.ovr-77)*7000;if(rarity==='legendary')return 160000+Math.max(0,player.ovr-83)*25000;if(rarity==='diamond')return 1400000+Math.max(0,player.ovr-88)*250000;throw err(400,'Not offered in the shop.');}
function playerSummary(p){return {id:p.id,name:p.name,position:p.position,ovr:p.ovr,rarity:p.rarity,attributeStatus:p.attributeStatus};}
function offerSummary(p){return {...playerSummary(p),price:priceFor(p)};}
export function shopFor(catalogue,now){return {slot:Math.floor(now/600000),nextRefresh:(Math.floor(now/600000)+1)*600000,players:shopPreview(catalogue,now).map(offerSummary)};}
function choose(pool,rng){if(!pool.length)throw err(409,'No unowned players remain in this card tier. No gold spent.');return pool[rng(pool.length)];}
export function applyCommand(state,account,catalogue,body,now,{rng=randomInt}={}){
 ensureExtras(state,DIVISIONS);if(body.action==='sync')return null;
 if(pendingMatches(state,now)>0)throw err(409,'Finish syncing missed fixtures before making changes.');
 const index=catalogueIndex(catalogue);
 if(body.action==='claim-reward')return claimReward(state,body.rewardId,now);
 if(body.action==='set-lineup'){
  validateLineup(state,body.lineup,index);state.lineup=[...body.lineup];reviewLineup(state,validateLineup(state,state.lineup,index));
  // Only a fixture whose kickoff is strictly in the future can be changed.
  if(state.active.kickoffMs>now)state.active=createFixture(account,state,catalogue,state.active.slot);
  return {type:'lineup',effectiveSlot:state.active.kickoffMs>now?state.active.slot:state.active.slot+1};
 }
 const grant=players=>{for(const p of players)state.ownedIds.push(p.id);return players.map(playerSummary)};
 if(body.action==='buy-player'){
  const shop=shopFor(catalogue,now);if(body.shopSlot!==shop.slot)throw err(409,'The shop refreshed. Check the new selection.');
  const offer=shop.players.find(p=>p.id===body.playerId);if(!offer)throw err(400,'Player is not in the current shop.');
  if(state.ownedIds.includes(offer.id))throw err(409,'You already own this player.');if(state.gold<offer.price)throw err(409,'Not enough gold.');
  state.gold-=offer.price;return {type:'purchase',spent:offer.price,players:grant([index.get(offer.id)])};
 }
 if(body.action==='open-pack'){
  const free=state.freePacks>0;if(!free&&state.gold<RULES.packPrice)throw err(409,'Not enough gold.');
  const already=new Set(state.ownedIds),all=[...index.values()],selected=[];
  const take=(rarity,role)=>{const pool=all.filter(p=>p.rarity.toLowerCase()===rarity&&!already.has(p.id));const matching=role?pool.filter(p=>compatible(p,role)):[];const p=choose(matching.length?matching:pool,rng);already.add(p.id);selected.push(p);};
  // Roll the guaranteed hit first so secondary rare slots cannot exhaust it.
  const roll=rng(10000);const hit=roll<50?'diamond':roll<800?'legendary':'rare';take(hit);
  const guaranteed=selected.pop();
  const welcome=free&&state.welcomePacksRemaining>0;const firstSlot=welcome?(10-state.welcomePacksRemaining)*2:ROLES.length;
  for(let i=0;i<2;i++){const tier=rng(10000)<1500?'rare':'base';const alternate=tier==='rare'?'base':'rare';take(all.some(p=>p.rarity.toLowerCase()===tier&&!already.has(p.id))?tier:alternate,ROLES[firstSlot+i]);}
  if(welcome)state.welcomePacksRemaining--;
  selected.push(guaranteed);
  if(free)state.freePacks--;else state.gold-=RULES.packPrice;state.packsOpened++;return {type:'pack',free,spent:free?0:RULES.packPrice,players:grant(selected)};
 }
 throw err(400,'Unknown career action.');
}
export function publicCareer(state,account,catalogue,now){
 ensureExtras(state,DIVISIONS);const index=catalogueIndex(catalogue),players=inventory(state,index).map(playerSummary),division=divisionFor(state.eloMilli);
 return {account:{id:account.id,club:account.club,abbreviation:account.abbreviation},gold:state.gold,elo:state.eloMilli/1000,eloMilli:state.eloMilli,division:division.name,divisions:DIVISIONS.map(d=>({name:d.name,min:d.min/1000})),stats:{...state.stats},lineup:[...state.lineup],roles:[...ROLES],inventory:players,recent:state.recent,active:state.active,pendingMatches:pendingMatches(state,now),shop:shopFor(catalogue,now),packPrice:RULES.packPrice,freePacks:state.freePacks,rewards:state.rewards,journey:journeyView(state,DIVISIONS,validateLineup(state,state.lineup,index)),performance:state.performance,lastPromotion:state.lastPromotion||null,serverNow:now};
}
