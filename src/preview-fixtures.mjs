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
export function shopPreview(catalogue, now=Date.now(), rotationMs=600000,seed) {
 const slot=seed??Math.floor(now/rotationMs); const players=catalogue.clubs.flatMap(c=>c.players);
 const sorted=(rarity,count,min=1,max=100)=>players.filter(p=>p.rarity.toLowerCase()===rarity&&p.ovr>=min&&p.ovr<=max).map(p=>({p,k:hash32(`${slot}:${p.id}`)})).sort((a,b)=>a.k-b.k||a.p.id.localeCompare(b.p.id)).slice(0,count).map(x=>x.p).sort((a,b)=>b.ovr-a.ovr||a.id.localeCompare(b.id));
 // Every rarity is on sale: 1 Diamond, 2 Super, 2 Rare, 3 Uncommon, 3 Base.
 return [...sorted('diamond',1),...sorted('super',2),...sorted('rare',2),...sorted('uncommon',3),...sorted('base',3,60,69)];
}
export function divisionClubs(catalogue,division){return catalogue.clubs.filter(c=>c.division===division);}
