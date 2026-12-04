// Each career owns a simulated league. The player's results are always the actual
// match-engine results. Rival-only fixtures use a cheap seeded rating-based model.
// This table is separate from the account-wide Elo, wallet and performance ledger.
const hash32=value=>{let h=2166136261;for(const c of String(value)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
const fresh=({id,name,rating,you=false})=>({id,name,rating,you,played:0,won:0,drawn:0,lost:0,goalsFor:0,goalsAgainst:0,points:0,form:[]});
export function newDivisionTable({key,division,startSlot,account,opponents,previous=null,partial=false}){
 return {version:1,key,division,startSlot,lastSlot:startSlot-1,rounds:0,byeId:null,partial,
  rows:[fresh({id:'user:'+account.id,name:account.club,rating:0,you:true}),...opponents.map(fresh)],previous};
}
function record(row,gf,ga){
 row.played++;row.goalsFor+=gf;row.goalsAgainst+=ga;
 const result=gf>ga?'W':gf===ga?'D':'L';
 if(result==='W'){row.won++;row.points+=3;}else if(result==='D'){row.drawn++;row.points++;}else row.lost++;
 row.form=[...row.form,result].slice(-5);
}
function random(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s+.5)/4294967296;};}
function goals(mean,rng){const limit=Math.exp(-mean);let n=0,p=1;do{p*=rng();n++;}while(p>limit&&n<7);return n-1;}
function rivalGame(a,b,seed){
 const rng=random(hash32(seed+':'+a.id+':'+b.id));
 const edge=Math.max(-.65,Math.min(.65,(a.rating-b.rating)*.035));
 const x=goals(1.25+edge,rng),y=goals(1.25-edge,rng);
 record(a,x,y);record(b,y,x);
}
export function recordDivisionRound(table,{slot,opponentId,opponentName,score}){
 if(slot<=table.lastSlot)return false;
 const you=table.rows[0],rivals=table.rows.slice(1);
 const opponent=rivals.find(r=>r.id===opponentId)||rivals.find(r=>r.name===opponentName);
 if(!opponent)throw Error('Division opponent missing from table: '+opponentId);
 record(you,score[0],score[1]);record(opponent,score[1],score[0]);
 const seed=table.key+':'+you.id+':'+slot;
 const others=rivals.filter(r=>r!==opponent).sort((a,b)=>hash32(seed+':'+a.id)-hash32(seed+':'+b.id)||a.id.localeCompare(b.id));
 // Odd-sized leagues have one bye. Pair the two bye teams on alternate
 // rounds so everyone has played the same number of matches every two rounds.
 let bye=null;
 if(others.length%2){
  const index=others.findIndex(r=>r.id!==table.byeId);
  bye=others.splice(index<0?0:index,1)[0];
 }
 for(let i=0;i<others.length;i+=2)rivalGame(others[i],others[i+1],seed);
 if(bye){
  const prior=rivals.find(r=>r.id===table.byeId);
  if(prior&&prior!==bye){rivalGame(prior,bye,seed+':catchup');table.byeId=null;}
  else table.byeId=bye.id;
 }
 table.rounds++;table.lastSlot=slot;return true;
}
export function divisionTableView(table){
 const rows=table.rows.map(({rating,...row})=>({...row,goalDifference:row.goalsFor-row.goalsAgainst}));
 rows.sort((a,b)=>b.points-a.points||b.goalDifference-a.goalDifference||b.goalsFor-a.goalsFor||a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
 const ranked=rows.map((r,i)=>({...r,rank:table.rounds?i+1:null}));
 return {division:table.division,period:table.key,startSlot:table.startSlot,rounds:table.rounds,partial:table.partial,rank:ranked.find(r=>r.you)?.rank??null,rows:ranked,self:ranked.find(r=>r.you),previous:table.previous};
}
