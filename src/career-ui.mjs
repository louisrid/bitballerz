import {fitsRole,canField} from './squad-tools.mjs';
import {FORMATIONS} from './vendor/match-sim/dist/engine/config.js';
function shapeRows(positions){
 const rows=[];
 const ordered=positions.map(([role,x,y],i)=>({role,x,y,i})).sort((a,b)=>b.x-a.x);
 for(const p of ordered){const row=rows.at(-1);if(row&&row[0].x-p.x<=6&&row.length<5)row.push(p);else rows.push([p]);}
 return rows.map(row=>row.sort((a,b)=>a.y-b.y).map(p=>p.i));
}
export const FORMATIONS_ON_PITCH=Object.freeze({
 ...Object.fromEntries(Object.entries(FORMATIONS).map(([name,positions])=>[name,shapeRows(positions)])),
 '4-3-3': [[10,9,8],[7,6,5],[4,3,2,1],[0]],
 '4-2-3-1': [[9],[10,7,8],[6,5],[4,3,2,1],[0]],
 '4-4-2': [[7,9],[10,6,5,8],[4,3,2,1],[0]]
});
export const FORMATION_ROWS=FORMATIONS_ON_PITCH['4-3-3'];
export function availableForSlot(players,roles,lineup,slot,query='',rarity='all'){
 const role=roles[slot],needle=query.trim().toLowerCase();
 return players.filter(p=>!lineup.includes(p.id)&&fitsRole(p,role)&&(rarity==='all'||p.rarity.toLowerCase()===rarity)&&(!needle||p.name.toLowerCase().includes(needle))).sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name));
}
export function replaceSlot(players,roles,lineup,slot,id){
 if(!Number.isInteger(slot)||slot<0||slot>=roles.length||lineup.length!==roles.length)return null;
 const player=players.find(p=>p.id===id);if(!canField(player,roles[slot])||lineup.includes(id))return null;
 const next=[...lineup];next[slot]=id;return next;
}
export function lastResultSummary(record){
 if(!record)return null;
 const outcome=record.outcome==='won'?'Win':record.outcome==='lost'?'Loss':'Draw';
 const delta=(record.eloAfterMilli-record.eloBeforeMilli)/1000;
 return {outcome,score:record.score.join(' : '),opponent:record.opponent,gold:record.gold,elo:(delta>=0?'+':'')+delta.toFixed(3)};
}
export function recentForm(records,count=5){return [...records].slice(0,count).reverse().map(r=>r.outcome==='won'?'W':r.outcome==='lost'?'L':'D');}
export function collectionMatches(players,{query='',role='all',rarity='all'}={}){
 const needle=query.trim().toLowerCase();
 return players.filter(p=>(role==='all'||fitsRole(p,role))&&(rarity==='all'||p.rarity.toLowerCase()===rarity)&&(!needle||p.name.toLowerCase().includes(needle))).sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name));
}

// Default: the top ten non-starters. When a slot is selected, show its best ten eligible reserves.
export function topClubReserves(players,lineup,role=null){return players.filter(p=>!lineup.includes(p.id)&&(!role||canField(p,role))).sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name)||String(a.id).localeCompare(String(b.id))).slice(0,10);}
