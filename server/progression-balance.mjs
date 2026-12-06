// V96 integrated career rules. All current-division promotion, opponent, wallet
// and visit variables are defined together. Older fixtures and earned packs
// retain their stored recipes in economy-balance.mjs.
import {V10_PROMOTION_GOLD,V10_PROMOTION_PACKS,V10_SQUAD_RECIPES,V10_REWARD_RECIPES} from './economy-balance.mjs';
export const PROGRESSION_START_MS=1796522760000;
const row=(name,opponents,totalPoints,quality,recentWins,formPoints,minimumMatches,bank,earnings,supplyGold,index)=>Object.freeze({
 name,opponents:Object.freeze(opponents),bank,earnings:Object.freeze(earnings),supplyGold,
 promotion:totalPoints===null?null:Object.freeze({totalPoints,quality,recentWins,formPoints,minimumMatches}),
 arrivalReward:Object.freeze({gold:V10_PROMOTION_GOLD[index],packs:index===0?0:V10_PROMOTION_PACKS}),
 squadPack:V10_SQUAD_RECIPES[index],rewardPack:V10_REWARD_RECIPES[index]
});
export const DIVISION_RULES=Object.freeze([
 row('National League 3',[48,55],30,52,3,null,10,750,[40,20,10],100,0),
 row('National League 2',[58,64],120,60,3,null,10,850,[45,24,12],100,1),
 row('National League 1',[64,70],350,65,4,null,10,1000,[50,28,14],120,2),
 row('League Two',[70,77],1100,73,null,33,20,1200,[60,32,18],130,3),
 row('League One',[76,82],2500,78,null,34,30,1400,[70,40,22],150,4),
 row('Championship',[80,86],5000,83,null,36,40,1600,[85,48,28],160,5),
 row('Premier League',[86,94],null,null,null,null,null,1800,[100,60,35],180,6)
]);
const map=fn=>Object.freeze(DIVISION_RULES.map(fn));
export const DIVISION_STRENGTH=map(d=>d.opponents);
export const DIVISION_POINTS=Object.freeze(DIVISION_RULES.slice(0,-1).map(d=>d.promotion.totalPoints));
export const STARTER_QUALITY=Object.freeze(DIVISION_RULES.slice(0,3).map(d=>d.promotion.quality));
export const CAREER_PROMOTION_TARGETS=Object.freeze(Object.fromEntries([3,4,5].map(i=>{
 const p=DIVISION_RULES[i].promotion;
 return [i,Object.freeze({matches:p.minimumMatches,points:p.formPoints,quality:p.quality,totalPoints:p.totalPoints})];
})));
export const CAREER_STORAGE=map(d=>d.bank);
export const CAREER_EARNINGS=map(d=>d.earnings);
export const CAREER_GOAL_GOLD=5;
export const CAREER_GOAL_CAP=20;
export const SUPPLY_INTERVAL_MS=4*60*60*1000;
export const SUPPLY_GOLD=map(d=>d.supplyGold);
export const RELEGATION_WINDOW=60;
export const RELEGATION_MINIMUM=200;
export const RELEGATION_MAX_POINTS=35;
export function opponentTarget(division,rank,count){
 const [min,max]=DIVISION_STRENGTH[division];
 return Math.round((min+(max-min)*Math.max(0,Math.min(1,rank/Math.max(1,count-1))))*100)/100;
}
// Every club appears exactly once per cycle. Strength and schedule do not
// change with purchases, Elo, a losing streak or a desired result.
export function divisionOpponentIndex(played,count,seed,hash){
 const n=Math.max(0,Math.floor(Number(played)||0)),cycle=Math.floor(n/count);
 const order=Array.from({length:count},(_,i)=>({i,h:hash(seed+':'+cycle+':'+i)})).sort((a,b)=>a.h-b.h||a.i-b.i);
 return order[n%count].i;
}
export function upgradeOpponent(entry,target){
 const roster=new Map(entry.club.players.map(p=>[p.id,p]));
 const original=entry.club.players.filter(p=>p.squadRole==='starter');
 const average=original.reduce((n,p)=>n+p.ovr,0)/original.length;
 const boost=target-average,clamp=v=>Math.max(1,Math.min(100,Math.round(v)));
 return {...entry.team,players:entry.team.players.map(p=>{
  const card=roster.get(p.id);
  return {...p,ovr:clamp(card.ovr+boost),attributes:Object.fromEntries(Object.entries(p.attributes).map(([k,v])=>[k,clamp(v+boost)]))};
 })};
}

// Normal reserve: two full banks plus one squad-builder pack.
export const normalGoldReserve=d=>2*DIVISION_RULES[d].bank+DIVISION_RULES[d].squadPack.price;
export const rebuildSquadRating=d=>[53,61,66,72,77,81,85][d];

// Long-term endgame: genuine Premier League points, one reward per milestone.
export const PREMIER_MASTERY=Object.freeze([[1500,750,5],[4000,1500,8],[8000,2500,12],[15000,5000,15]].map(Object.freeze));
