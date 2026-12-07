// Pure, deterministic selection from the bounded real-player catalogue.
// Source card names, primary positions, OVR and attributes are never invented.
import {cardPosition} from '../../../squad-tools.mjs';
const normal=v=>String(v??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
function distance(a,b){
 let prev=Array.from({length:b.length+1},(_,i)=>i);
 for(let i=0;i<a.length;i++){let next=[i+1];for(let j=0;j<b.length;j++)next.push(Math.min(next[j]+1,prev[j+1]+1,prev[j]+Number(a[i]!==b[j])));prev=next;}
 return prev[b.length];
}
function similar(a,b){
 a=normal(a);b=normal(b);if(!a||!b)return 0;if(a===b)return 1;
 if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>3)return 0;
 const d=distance(a,b),ratio=1-d/Math.max(a.length,b.length);
 return d<=3&&ratio>=.76?ratio:0;
}
export function selectReference(players,used,old,{league,seed='',anyRole=false}={}){
 const role=cardPosition(old),rating=Number(old?.ovr)||60;
 const available=players.filter(p=>!used.has(p.id));
 const exact=available.filter(p=>p.position===role);
 const pool=exact.length?exact:anyRole?available:[];
 if(!pool.length)return null;
 // A strong full-name match takes precedence; otherwise choose closest OVR
 // and prefer the old league/club. Hash is a stable tie-break, not a generator.
 const candidates=pool.map(p=>{
  const name=similar(old?.name,p.name);
  const sameLeague=(league??old?.sourceLeague)===p.sourceLeague;
  const sameClub=old?.sourceClub&&normal(old.sourceClub)===normal(p.sourceClub);
  const tierPenalty=(old?.rarity&&old.rarity!==p.rarity)?2:0;
  const score=(name?100+name*100:0)+(sameLeague?12:0)+(sameClub?6:0)-Math.abs(p.ovr-rating)*3-tierPenalty;
  return {p,score,tie:hash(seed+':'+p.id)};
 }).sort((a,b)=>b.score-a.score||a.tie-b.tie||a.p.id.localeCompare(b.p.id));
 return candidates[0].p;
}
export function referenceClubRosters(clubs,players){
 return clubs.map(club=>{
  const used=new Set(),starters=club.players.filter(p=>p.squadRole==='starter'),bench=club.players.filter(p=>p.squadRole!=='starter');
  const roster=[];
  for(const old of [...starters,...bench]){
   const role=old.squadRole==='starter'?old.position:cardPosition(old);
   const p=selectReference(players,used,{...old,position:role,primaryPosition:role},{league:club.division,seed:club.id+':'+old.id});
   if(!p){if(old.squadRole==='starter')throw Error('No natural-position reference for '+club.id+' '+role);continue;}
   used.add(p.id);roster.push({...p,squadRole:old.squadRole,number:p.number});
  }
  return {...club,players:roster};
 });
}
// NPC opponents may reuse reference players across clubs but never within an XI.
export function referenceOpponentRoster(players,roles,target,key){
 const used=new Set(),out=[];
 for(const [i,position] of roles.entries()){
  const p=selectReference(players,used,{position,ovr:target},{league:'League Two',seed:key+':'+i});
  if(!p)throw Error('No natural-position reference opponent: '+position);
  used.add(p.id);out.push({...p,attributes:{...p.attributes}});
 }
 return out;
}
// Replace old inventory IDs atomically. Existing reference IDs are reserved
// first; starting XI slots take priority. Never attribute historic results of
// a different player to their replacement.
export function remapOwnedRoster(state,players,legacy){
 if(!players)return false;
 const refs=new Map(players.map(p=>[p.id,p])),oldIndex=new Map(legacy.map(p=>[p.id,p]));
 for(const p of state.starters??[])oldIndex.set(p.id,p);
 const owned=[...new Set([...(state.ownedIds??[]),...(state.starters??[]).map(p=>p.id)])];
 const valid=owned.filter(id=>refs.has(id)),used=new Set(valid);
 const old=owned.filter(id=>!refs.has(id)),oldSet=new Set(old);
 if(!old.length&&!(state.starters??[]).length)return false;
 const order=[...new Set([...(state.lineup??[]).filter(id=>oldSet.has(id)),...old])];
 const mapping=new Map();
 for(const id of order){
  const former=oldIndex.get(id);
  if(!former)continue;
  const candidate=selectReference(players,used,former,{seed:String(state.accountId)+':'+id,anyRole:!(state.lineup??[]).includes(id)});
  if(!candidate)continue;
  used.add(candidate.id);mapping.set(id,candidate.id);
  const historic=state.performance?.players?.[id];
  if(historic){historic.name??=former.name;historic.position??=cardPosition(former);historic.ovr??=former.ovr;}
 }
 state.signingsTotal=Math.max(state.signingsTotal??0,new Set(state.ownedIds??[]).size);
 state.ownedIds=[...new Set([...valid,...mapping.values()])];
 state.starters=[];
 state.lineup=(state.lineup??[]).map(id=>refs.has(id)?id:mapping.get(id)??null);
 state.lineupRevision=(state.lineupRevision??0)+1;
 delete state.worldMarket;
 return true;
}
