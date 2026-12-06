// Pure presentation grouping. No reward balances, claims or market offers are altered.
export function shopClaimGroups(state){
 const objectives=(state.objectives??[]).filter(o=>o.next).slice(0,3);
 const ids=new Set(objectives.map(o=>o.rewardId).filter(Boolean));
 const pending=(state.rewards??[]).filter(r=>!r.claimed);
 const activeRewards=Object.fromEntries(pending.filter(r=>ids.has(r.id)).map(r=>[r.id,r]));
 const wrap=r=>({kind:'reward',reward:r});
 const welcome=pending.filter(r=>r.id==='welcome').map(wrap);
 const promotions=pending.filter(r=>r.id.startsWith('promotion:')).map(wrap);
 const daily=state.dailyLogin&&!state.dailyLogin.claimed?[{kind:'daily',reward:state.dailyLogin}]:[];
 const current=[...welcome,...daily,...promotions];
 const legacy=pending.filter(r=>!ids.has(r.id)&&r.id!=='welcome'&&!r.id.startsWith('promotion:')).map(wrap);
 return {objectives,activeRewards,ready:current.slice(0,3),more:[...current.slice(3),...legacy]};
}
export function shopFreePacks(state){
 const stacks=state.freePackStacks??(state.freePacks>0&&state.pack?[{key:state.pack.key,name:state.pack.name,count:state.freePacks,available:state.pack.odds?.available!==false}]:[]);
 return [...stacks].filter(s=>s.count>0).sort((a,b)=>Number(b.key==='welcome')-Number(a.key==='welcome'));
}
