import { makeFixture } from './vendor/match-sim/catalogue/adapter.mjs';
import { SCHEDULE, scheduledFixture } from './vendor/match-sim/integration/index.mjs';
export const PAINT = Object.freeze([{colour:'#e62c38',ink:'#ffffff',outline:'#181818'},{colour:'#ffffff',ink:'#000000',outline:'#181818'}]);
export function hash32(s) { let h=2166136261; for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0; }
export function codeFor(name){const words=name.toUpperCase().replace(/[^A-Z0-9 ]/g,'').split(/\s+/).filter(Boolean);return words.length>1?(words[0].slice(0,2)+words.at(-1)[0]).padEnd(3,'X'):(words[0]||'CLB').slice(0,3).padEnd(3,'X');}
export function makePreview(catalogue, homeId, now=Date.now()) {
 const home=catalogue.clubs.find(c=>c.id===homeId); if(!home)throw Error('Unknown club');
 const {slot}=scheduledFixture(now);
 const opponents=catalogue.clubs.filter(c=>c.division===home.division&&c.id!==homeId);
 if(!opponents.length)throw Error('No opponents');
 const away=opponents[hash32(`${homeId}:${slot}:opponent`)%opponents.length];
 const seed=hash32(`${slot}:${homeId}:${away.id}:v38`);
 const fixture=makeFixture(catalogue,homeId,away.id,slot,seed);
 fixture.teams=fixture.teams.map((t,i)=>({...t,...PAINT[i],code:codeFor(t.name)}));
 if(fixture.teams[0].code===fixture.teams[1].code)fixture.teams[1].code=fixture.teams[1].code.slice(0,2)+(fixture.teams[1].code.endsWith('A')?'B':'A');
 return {fixture,home,away,kickoffMs:slot*SCHEDULE.slotMs};
}
export function shopPreview(catalogue, now=Date.now(), rotationMs=600000,seed,excluded=new Set(),balanced=false,modern=false) {
 const slot=seed??Math.floor(now/rotationMs); const players=catalogue.recruitment??catalogue.clubs.flatMap(c=>c.players);
 const premier=new Set(catalogue.recruitment?players.filter(p=>p.sourceLeague==='Premier League').map(p=>p.id):catalogue.clubs.filter(c=>c.division==='Premier League').flatMap(c=>c.players.map(p=>p.id)));
 const sorted=(rarity,count,preferredCount)=>{
  const pool=players.filter(p=>!excluded.has(p.id)&&p.rarity.toLowerCase()===rarity).map(p=>({p,k:hash32(`${slot}:${p.id}`)})).sort((a,b)=>a.k-b.k||a.p.id.localeCompare(b.p.id)).map(x=>x.p);
  const preferred=pool.filter(p=>premier.has(p.id)).slice(0,preferredCount),chosen=new Set(preferred.map(p=>p.id));
  return [...preferred,...pool.filter(p=>!chosen.has(p.id)).slice(0,count-preferred.length)].sort((a,b)=>b.ovr-a.ovr||a.id.localeCompare(b.id));
 };
 // Nine premium cards at every rotation.
 return [...sorted('diamond',1,1),...sorted('super',4,3),...sorted('rare',4,3),...(balanced?[...sorted('uncommon',modern?3:2,0),...sorted('base',modern?3:2,0)]:[])];
}
export function divisionClubs(catalogue,division){return catalogue.clubs.filter(c=>c.division===division);}
