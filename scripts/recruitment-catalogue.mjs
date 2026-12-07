// Safe bounded output for people and coding agents. No dump mode.
import {loadRecruitmentCatalogue} from '../src/vendor/match-sim/catalogue/recruitment.mjs';
const {revision,players}=loadRecruitmentCatalogue();
const query=process.argv.slice(2).join(' ').trim().toLowerCase();
if(query){
 const matches=players.filter(p=>[p.id,p.name,p.sourceLeague,p.sourceClub,p.position].some(v=>v.toLowerCase().includes(query)));
 console.log(JSON.stringify({total:matches.length,shown:Math.min(10,matches.length),players:matches.slice(0,10).map(({id,name,ovr,position,sourceLeague,sourceClub})=>({id,name,ovr,position,sourceLeague,sourceClub}))},null,2));
}else{
 const counts=key=>Object.fromEntries([...new Set(players.map(p=>p[key]))].map(value=>[value,players.filter(p=>p[key]===value).length]));
 console.log(JSON.stringify({revision,total:players.length,leagues:counts('sourceLeague'),positions:counts('position'),rarities:counts('rarity')},null,2));
}
