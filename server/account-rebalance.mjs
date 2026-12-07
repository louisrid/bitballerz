// One-time developer-authorised production account rebalance. No client action.
import {DIVISIONS,ROLES,careerDivision,applyCommand,pendingMatches,fictionalRoster} from './career.mjs';
import {DIVISION_RULES,normalGoldReserve,rebuildSquadRating} from './progression-balance.mjs';
import {recruitmentPlayers,legacyRecruitmentPlayers} from './world-market.mjs';
import {cardPosition} from '../src/squad-tools.mjs';
import {hash32} from '../src/preview-fixtures.mjs';
import {selectReference} from '../src/vendor/match-sim/catalogue/reference-roster.mjs';
export const REBALANCE_ISSUED_MS=1796525883552;
export const REBALANCE_ID='c45aaac8-5c79-4a44-8c8a-4044b7af28c2';
const bench=['GK','CB','RB','LB','CM','CAM','ST'];
const tier=n=>n>=88?'Diamond':n>=83?'Super':n>=77?'Rare':n>=70?'Uncommon':'Base';
export function rebalanceTarget(a){
 const name=String(a?.username??'').toLowerCase();
 return name==='louis'?'louis':name==='mxi'||String(a?.club??'').toLowerCase()==='mxi'?'mxi':null;
}
export function accountGoldTarget(d,target){
 const reserve=normalGoldReserve(d);
 return target==='louis'?Math.round(reserve*10/5000)*5000:Math.round((reserve+500)/500)*500;
}
export function replacementSquad(s,catalogue,d){
 const rating=rebuildSquadRating(d),all=recruitmentPlayers(catalogue),old=new Set([...s.ownedIds,...s.starters.map(p=>p.id)]);
 const players=[],starters=[],ownedIds=[],generated=fictionalRoster('rebalance:'+s.accountId+':v98',rating);
 for(const [i,role] of [...ROLES,...bench].entries()){
  const key=s.accountId+':rebalance:'+i,desired=Math.max(50,Math.min(92,rating+(hash32(key)%5)-2-(i>=11?2:0)));
  const pool=all.filter(p=>!old.has(p.id)&&cardPosition(p)===role&&Math.abs(p.ovr-desired)<=3)
   .sort((a,b)=>hash32(key+':'+a.id)-hash32(key+':'+b.id)||a.id.localeCompare(b.id));
  let p=pool[0];
  if(!p&&catalogue.recruitment)p=selectReference(all,old,{position:role,ovr:desired},{seed:key})??selectReference(all,new Set(ownedIds),{position:role,ovr:desired},{seed:key});
  if(!p&&catalogue.recruitment)throw Error('No reference replacement for '+role);
  if(p)ownedIds.push(p.id);
  else{p={...generated[i],rarity:tier(generated[i].ovr),primaryPosition:role,gamePositions:[role]};starters.push(p);}
  old.add(p.id);players.push(p);
 }
 return {players,starters,ownedIds,lineup:players.slice(0,11).map(p=>p.id),ovr:Math.round(players.slice(0,11).reduce((n,p)=>n+p.ovr,0)/11*100)/100};
}
export async function applyRequestedRebalance(s,tx,a,catalogue,now){
 const target=rebalanceTarget(a);
 if(!target||s.accountId!==a.id||!Number.isFinite(s.createdAt)||s.createdAt>REBALANCE_ISSUED_MS||s.accountRebalanceV98||pendingMatches(s,now)>0||!tx.authorisedRebalanceTarget)return null;
 if(await tx.receipt(REBALANCE_ID)||!await tx.authorisedRebalanceTarget(target))return null;
 const d=DIVISIONS.indexOf(careerDivision(s)),rules=DIVISION_RULES[d],previous={gold:s.gold,bank:s.claimableGold};
 if(!rules)throw Error('Unknown division');
 let roster=null;
 if(target==='louis'){
  previous.ownedIds=[...s.ownedIds];previous.starters=structuredClone(s.starters);previous.lineup=[...s.lineup];previous.formation=s.formation;
  const old=new Map([...legacyRecruitmentPlayers(catalogue),...recruitmentPlayers(catalogue),...s.starters].map(p=>[p.id,p]));
  for(const [id,row] of Object.entries(s.performance?.players??{})){const p=old.get(id);if(p){row.name??=p.name;row.position??=cardPosition(p);row.ovr??=p.ovr;}}
  s.signingsTotal=Math.max(s.signingsTotal??0,new Set(s.ownedIds).size);
  roster=replacementSquad(s,catalogue,d);s.starters=roster.starters;s.ownedIds=roster.ownedIds;
  applyCommand(s,a,catalogue,{action:'set-lineup',formation:'4-3-3',lineup:roster.lineup},now);
  delete s.worldMarket;
 }
 s.gold=accountGoldTarget(d,target);s.claimableGold=Math.min(s.claimableGold??0,rules.bank);s.goldClaimRevision=(s.goldClaimRevision??0)+1;
 const summary={target,division:rules.name,gold:s.gold,bank:s.claimableGold,...(roster?{players:roster.players.length,xiOvr:roster.ovr}:{}),appliedAt:now};
 s.accountRebalanceV98=summary;
 await tx.addReceipt(REBALANCE_ID,'developer-rebalance-v98',{summary,previous});
 return summary;
}
