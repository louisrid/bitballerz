import {fitsRole} from './squad-tools.mjs';
export const FORMATIONS_ON_PITCH=Object.freeze({
 '4-3-3': [[9],[10,8],[7,5,6],[4,3,2,1],[0]],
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
 const player=players.find(p=>p.id===id);if(!fitsRole(player,roles[slot])||lineup.includes(id))return null;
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
