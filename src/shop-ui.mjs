// Pure presentation grouping. No reward balances, claims or market offers are altered.
export function shopClaimGroups(state){
 const objectives=(state.objectives??[]).filter(o=>o.next).slice(0,3);
 const ids=new Set(objectives.map(o=>o.rewardId).filter(Boolean));
 const pending=(state.rewards??[]).filter(r=>!r.claimed);
 const activeRewards=Object.fromEntries(pending.filter(r=>ids.has(r.id)).map(r=>[r.id,r]));
 // Only the three live objective slots are claimable on this screen.
 return {objectives,activeRewards};
}
export function shopFreePacks(state){
 const stacks=state.freePackStacks??(state.freePacks>0&&state.pack?[{key:state.pack.key,name:state.pack.name,count:state.freePacks,available:state.pack.odds?.available!==false}]:[]);
 const available=stacks.filter(s=>s.count>0).map(s=>({...s}));
 const welcome=(state.rewards??[]).find(r=>r.id==='welcome'&&!r.claimed&&r.packs>0);
 if(welcome){
  const key=welcome.packType??'welcome';
  const existing=available.find(s=>s.key===key);
  if(existing)existing.count+=welcome.packs;
  else available.push({key,name:'Welcome Pack',count:welcome.packs,available:true,...(key==='welcome40'?{playerCount:40}:{})});
 }
 return available.sort((a,b)=>Number(/^welcome(?:40)?$/.test(b.key))-Number(/^welcome(?:40)?$/.test(a.key)));
}

export function shopClaimPackRows(state){
 const rows=new Map();
 for(const stack of shopFreePacks(state)){
  const label=stack.name||stack.key,previous=rows.get(label);
  if(!previous){rows.set(label,{...stack});continue;}
  const count=previous.count+stack.count;
  rows.set(label,{...(previous.available===false&&stack.available!==false?stack:previous),count});
 }
 return [...rows.values()];
}
