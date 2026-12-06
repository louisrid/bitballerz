// V96 career progression: fixed opponents, earned points, bank limits and
// claimable supply drops. No clock-gated promotion, no rating rubber band.
export const PROGRESSION_START_MS=1796522760000;
export const DIVISION_STRENGTH=Object.freeze([[48,55],[58,64],[64,70],[70,77],[76,82],[80,86],[86,94]].map(Object.freeze));
export const DIVISION_POINTS=Object.freeze([30,120,350,1100,2500,5000]);
export const STARTER_QUALITY=Object.freeze([52,60,65]);
export const CAREER_PROMOTION_TARGETS=Object.freeze({
 3:Object.freeze({matches:20,points:33,quality:73,totalPoints:DIVISION_POINTS[3]}),
 4:Object.freeze({matches:30,points:34,quality:78,totalPoints:DIVISION_POINTS[4]}),
 5:Object.freeze({matches:40,points:36,quality:83,totalPoints:DIVISION_POINTS[5]})
});
export const CAREER_STORAGE=Object.freeze([750,850,1000,1200,1400,1600,1800]);
export const CAREER_EARNINGS=Object.freeze([[40,20,10],[45,24,12],[50,28,14],[60,32,18],[70,40,22],[85,48,28],[100,60,35]].map(Object.freeze));
export const CAREER_GOAL_GOLD=5;
export const CAREER_GOAL_CAP=20;
export const SUPPLY_INTERVAL_MS=4*60*60*1000;
export const SUPPLY_GOLD=Object.freeze([100,100,120,130,150,160,180]);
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
