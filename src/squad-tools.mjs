export const roleGroup=r=>['RB','CB','LB','DEF'].includes(r)?'DEF':['CM','CDM','CAM','MID'].includes(r)?'MID':['RW','ST','LW','FWD'].includes(r)?'FWD':r;
export const fitsRole=(p,r)=>p.position===r||(['DEF','MID','FWD'].includes(p.position)&&p.position===roleGroup(r));
// Maximize total OVR among legal lineups, including broad-position players and two CB slots.
export function bestLineup(players,roles){
 const lineup=Array(roles.length).fill(null);
 for(const group of new Set(roles.map(roleGroup))){
  const slots=roles.map((r,i)=>roleGroup(r)===group?i:-1).filter(i=>i>=0),count=1<<slots.length;
  let dp=Array(count).fill(null);dp[0]={score:0,ids:Array(slots.length).fill(null)};
  for(const p of players){if(roleGroup(p.position)!==group)continue;const next=dp.slice();for(let mask=0;mask<count;mask++){if(!dp[mask])continue;for(let j=0;j<slots.length;j++){if(mask&(1<<j)||!fitsRole(p,roles[slots[j]]))continue;const m=mask|(1<<j),score=dp[mask].score+p.ovr;if(next[m]?.score>=score)continue;const ids=dp[mask].ids.slice();ids[j]=p.id;next[m]={score,ids};}}dp=next;}
  const result=dp[count-1];if(!result)return null;slots.forEach((slot,j)=>lineup[slot]=result.ids[j]);
 }
 return lineup;
}
