// All-time records are based on settled career statistics, never live or
// simulated guesses. Players need not be in the current starting XI.
import {cardPosition} from '../src/squad-tools.mjs';
export const CLUB_RECORDS=Object.freeze([
 ['goals','Top scorer'],['assists','Most assists'],['cleanSheets','Most clean sheets','GK'],
 ['saves','Most saves','GK'],['tackles','Most tackles'],['interceptions','Most interceptions'],['appearances','Most appearances']
]);
export function buildClubHistory(state,players){
 const byId=new Map(players.map(p=>[p.id,p]));
 const rows=Object.entries(state.performance?.players??{}).map(([id,row])=>{
  const player=byId.get(id);
  return {id,row,name:player?.name??row.name,position:cardPosition(player)??row.position,ovr:player?.ovr??row.ovr??null};
 }).filter(p=>p.name&&p.position);
 const leaders=[];
 for(const [key,label,role] of CLUB_RECORDS){
  const eligible=rows.filter(p=>(!role||p.position===role)&&Number(p.row[key])>0).sort((a,b)=>b.row[key]-a.row[key]||((a.row.appearances??0)-(b.row.appearances??0))||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  const best=eligible[0];if(!best)continue;
  leaders.push({key,label,value:best.row[key],ties:eligible.filter(p=>p.row[key]===best.row[key]).length,player:{id:best.id,name:best.name,position:best.position,ovr:best.ovr}});
 }
 return {matchesTracked:Number(state.performance?.matches)||0,leaders};
}
