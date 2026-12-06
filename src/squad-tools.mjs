export const roleGroup=r=>['RB','CB','LB','DEF'].includes(r)?'DEF':['CM','CDM','CAM','RM','LM','MID'].includes(r)?'MID':['RW','ST','LW','FWD'].includes(r)?'FWD':r;
// Exactly one canonical position per card, never an alternate role.
const exact=new Set(['GK','RB','CB','LB','CM','CDM','CAM','RM','LM','RW','ST','LW']);
const aliases={RWB:'RB',LWB:'LB',CF:'ST',DEF:'CB',MID:'CM',FWD:'ST'};
export function cardPosition(p){
 if(!p)return null;
 for(const v of [p.primaryPosition,p.position]){
  const role=String(v??'').toUpperCase();
  if(exact.has(role))return role;
  if(aliases[role])return aliases[role];
 }
 return null;
}
export const naturalPositions=p=>cardPosition(p)?[cardPosition(p)]:[];
export const fitsRole=(p,r)=>cardPosition(p)===r;
export const canField=fitsRole;
// Legacy performance calculation only; new invalid selections are prohibited.
export const effectiveOvr=(p,r)=>!p?0:fitsRole(p,r)?p.ovr:Math.max(1,Math.round(p.ovr*.43));
export function roleAttributes(p,r){
 const attributes={...p.attributes};
 if(fitsRole(p,r))return attributes;
 return Object.fromEntries(Object.entries(attributes).map(([key,value])=>[key,Math.max(1,Math.round(value*(['speed','strength'].includes(key)?.82:.40)))]));
}
// Striker OVR must be meaningful for their main job. Keep their speed,
// passing, strength, headers, long shots and dribbling individually distinct.
export function calibratedStrikerAttributes(p,attributes=p.attributes){
 const result={...attributes};
 if(cardPosition(p)!=='ST'||!Number.isFinite(p.ovr)||/^(starter|fictional)-provisional$/.test(p.attributeStatus??''))return result;
 const clamp=value=>Math.max(1,Math.min(100,Math.round(value)));
 result.finishing=clamp(p.ovr+5);
 result.attacking=clamp(p.ovr+3);
 result.positioning=clamp(p.ovr+2);
 return result;
}
export function bestPartialLineup(players,roles){
 const buckets=new Map(),seen=new Set();
 for(const p of players){const role=cardPosition(p);if(!role||!Number.isFinite(p.ovr)||seen.has(p.id))continue;seen.add(p.id);if(!buckets.has(role))buckets.set(role,[]);buckets.get(role).push(p);}
 for(const pool of buckets.values())pool.sort((a,b)=>b.ovr-a.ovr||String(a.id).localeCompare(String(b.id)));
 return roles.map(role=>buckets.get(role)?.shift()?.id??null);
}
export function bestLineup(players,roles){
 const buckets=new Map(),seen=new Set();
 for(const p of players){const role=cardPosition(p);if(!role||!Number.isFinite(p.ovr)||seen.has(p.id))continue;seen.add(p.id);if(!buckets.has(role))buckets.set(role,[]);buckets.get(role).push(p);}
 for(const pool of buckets.values())pool.sort((a,b)=>b.ovr-a.ovr||String(a.id).localeCompare(String(b.id)));
 const selected=roles.map(role=>buckets.get(role)?.shift()?.id??null);
 return selected.every(Boolean)?selected:null;
}

// Compare four equally weighted units, using exact means and legal positions.
export function formationScore(players,roles,ids){
 if(!Array.isArray(ids)||ids.length!==roles.length||new Set(ids).size!==ids.length)return null;
 const index=new Map(players.map(p=>[p.id,p])),units={GK:{sum:0,n:0},DEF:{sum:0,n:0},MID:{sum:0,n:0},FWD:{sum:0,n:0}};
 let total=0;
 for(let i=0;i<roles.length;i++){
  const p=index.get(ids[i]),unit=units[roleGroup(roles[i])];
  if(!p||!fitsRole(p,roles[i])||!Number.isFinite(p.ovr)||!unit)return null;
  total+=p.ovr;unit.sum+=p.ovr;unit.n++;
 }
 if(Object.values(units).some(u=>!u.n))return null;
 const groups=Object.fromEntries(Object.entries(units).map(([key,u])=>[key,u.sum/u.n]));
 return {score:Object.values(groups).reduce((a,b)=>a+b,0)/4,total,ovr:Math.floor(total/roles.length),groups};
}
export function compareFormationScores(a,b){
 if(!a)return b?-1:0;if(!b)return 1;
 const delta=a.score-b.score;
 return Math.abs(delta)>1e-8?delta:a.total-b.total;
}
export function bestFormation(players,formations,preferred){
 const names=Object.keys(formations).sort((a,b)=>Number(b===preferred)-Number(a===preferred));
 let best=null;
 for(const formation of names){
  const roles=formations[formation].map(([role])=>role),lineup=bestLineup(players,roles);
  if(!lineup)continue;
  const metrics=formationScore(players,roles,lineup);
  if(!metrics)continue;
  const candidate={formation,lineup,...metrics};
  if(compareFormationScores(candidate,best)>0)best=candidate;
 }
 return best;
}
export const RECRUITMENT_FOCUSES=Object.freeze([
 {id:'auto',label:'automatic'}, {id:'GK',label:'goalkeeper'}, {id:'DEF',label:'defence'},
 {id:'MID',label:'midfield'}, {id:'FWD',label:'attack'}
]);
export function lineupProfile(players,roles,ids=bestLineup(players,roles)){
 if(!ids||ids.length!==roles.length||!roles.length||new Set(ids).size!==ids.length)return null;
 const index=new Map(players.map(p=>[p.id,p])),groups=new Map();let total=0;
 for(let i=0;i<roles.length;i++){
  const p=index.get(ids[i]);if(!p||!Number.isFinite(p.ovr))return null;
  const rating=effectiveOvr(p,roles[i]);total+=rating;const group=roleGroup(roles[i]),row=groups.get(group)||{id:group,total:0,count:0};
  row.total+=rating;row.count++;groups.set(group,row);
 }
 const ratings=[...groups.values()].map(g=>({id:g.id,ovr:Math.round(g.total/g.count*10)/10})).sort((a,b)=>a.ovr-b.ovr||a.id.localeCompare(b.id));
 return {ids:[...ids],total,ovr:Math.round(total/roles.length*10)/10,groups:ratings,weakest:ratings[0]?.id||'auto'};
}
export function packImprovement(owned,drawn,roles){
 const before=lineupProfile(owned,roles),after=lineupProfile([...owned,...drawn],roles);
 if(!before||!after)return null;
 const newIds=new Set(drawn.map(p=>p.id));
 return {before:before.ovr,after:after.ovr,delta:Math.round((after.total-before.total)/roles.length*10)/10,newStarters:after.ids.filter(id=>newIds.has(id)).length};
}
