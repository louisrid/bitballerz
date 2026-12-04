export const roleGroup=r=>['RB','CB','LB','DEF'].includes(r)?'DEF':['CM','CDM','CAM','RM','LM','MID'].includes(r)?'MID':['RW','ST','LW','FWD'].includes(r)?'FWD':r;
const adjacent = {RM:'RW',LM:'LW',RW:'RM',LW:'LM'};
export const fitsRole=(p,r)=>!!p&&(p.gamePositions?.length?p.gamePositions:[p.position]).some(pos=>(pos===r||adjacent[pos]===r)||(['DEF','MID','FWD'].includes(pos)&&pos===roleGroup(r)));
// Rectangular Hungarian assignment. Globally maximize OVR while assigning each owned
// player once, even when their documented alternate roles cross positional groups.
export function bestLineup(players,roles){
 const n=roles.length,m=players.length;if(m<n)return null;
 const u=new Float64Array(n+1),v=new Float64Array(m+1),p=new Int32Array(m+1),way=new Int32Array(m+1);
 const legal=roles.map(r=>players.map(x=>fitsRole(x,r)));
 const cost=(i,j)=>legal[i-1][j-1]?100-players[j-1].ovr:1000000;
 for(let i=1;i<=n;i++){
  p[0]=i;let j0=0;const minv=new Float64Array(m+1).fill(Infinity),used=new Uint8Array(m+1);
  do{used[j0]=1;const i0=p[j0];let delta=Infinity,j1=0;for(let j=1;j<=m;j++){if(used[j])continue;const cur=cost(i0,j)-u[i0]-v[j];if(cur<minv[j]){minv[j]=cur;way[j]=j0;}if(minv[j]<delta){delta=minv[j];j1=j;}}
   for(let j=0;j<=m;j++){if(used[j]){u[p[j]]+=delta;v[j]-=delta;}else minv[j]-=delta;}j0=j1;
  }while(p[j0]!==0);
  do{const j1=way[j0];p[j0]=p[j1];j0=j1;}while(j0!==0);
 }
 const result=Array(n).fill(null);for(let j=1;j<=m;j++)if(p[j]){if(!legal[p[j]-1][j-1])return null;result[p[j]-1]=players[j-1].id;}
 return result.every(Boolean)?result:null;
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
  total+=p.ovr;const group=roleGroup(roles[i]),row=groups.get(group)||{id:group,total:0,count:0};
  row.total+=p.ovr;row.count++;groups.set(group,row);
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
