export const roleGroup=r=>['RB','CB','LB','DEF'].includes(r)?'DEF':['CM','CDM','CAM','MID'].includes(r)?'MID':['RW','ST','LW','FWD'].includes(r)?'FWD':r;
export const fitsRole=(p,r)=>!!p&&(p.gamePositions?.length?p.gamePositions:[p.position]).some(pos=>pos===r||(['DEF','MID','FWD'].includes(pos)&&pos===roleGroup(r)));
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
