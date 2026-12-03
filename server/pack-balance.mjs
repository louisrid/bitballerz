import {bestLineup, fitsRole} from '../src/squad-tools.mjs';

// All cards use existing catalogue IDs and fixed ratings. Only the pool and odds change.
export const PACKS=Object.freeze({
 welcome:{name:'welcome recruitment pack',price:0,min:50,max:57,high:54,diamond:5,legendary:30,rare:200},
 recruit0:{name:'national league 3 recruitment pack',price:900,min:50,max:57,high:54,diamond:5,legendary:30,rare:200},
 recruit1:{name:'national league 2 recruitment pack',price:1500,min:61,max:66,high:64,diamond:10,legendary:60,rare:400},
 recruit2:{name:'national league 1 recruitment pack',price:2400,min:65,max:70,high:68,diamond:20,legendary:100,rare:700},
 standard:{name:'base pack',price:6000,min:50,max:76,high:77,diamond:50,legendary:800,rare:10000}
});
export function packKeyForStage(stage){return stage>=3?'standard':`recruit${Math.max(0,stage||0)}`;}
export function packOffer(state){
 const free=state.freePacks>0;
 const key=free?(state.freePackTypes?.[0]||(state.welcomePacksRemaining>0?'welcome':packKeyForStage(state.journey?.stage))):packKeyForStage(state.journey?.stage);
 const safeKey=Object.hasOwn(PACKS,key)?key:'standard';const p=PACKS[safeKey];
 return {key:safeKey,name:p.name,free,price:free?0:p.price,baseRange:[p.min,p.max],guaranteedBaseMin:safeKey==='standard'?null:p.high,
  secondaryRarePct:safeKey==='standard'?15:0,hitOdds:{diamond:p.diamond/100,legendary:(p.legendary-p.diamond)/100,rare:(p.rare-p.legendary)/100,base:(10000-p.rare)/100}};
}
const rarity=p=>p.rarity.toLowerCase();
const takeError=()=>Object.assign(Error('No eligible unowned players remain in this pack. No gold spent.'),{status:409});
export function drawPack(state,all,owned,roles,rng){
 const offer=packOffer(state),p=PACKS[offer.key],seen=new Set(owned.map(x=>x.id)),selected=[];
 const available=(tier)=>all.filter(x=>rarity(x)===tier&&!seen.has(x.id));
 const pick=(pool)=>{if(!pool.length)throw takeError();const chosen=pool[rng(pool.length)];if(!chosen)throw Error('Invalid pack random index');seen.add(chosen.id);selected.push(chosen);return chosen;};
 const basePool=(high=false)=>available('base').filter(x=>x.ovr>=(high?p.high:p.min)&&x.ovr<=p.max);
 const rolePick=(pool,role)=>{const matches=role?pool.filter(x=>fitsRole(x,role)):[];return pick(matches.length?matches:pool);};
 const roll=rng(10000),hit=roll<p.diamond?'diamond':roll<p.legendary?'legendary':roll<p.rare?'rare':'base';
 // Preserve the standard pack's existing odds and composition after the starter journey.
 if(offer.key==='standard'){
  const guaranteed=pick(available(hit));selected.pop();
  for(let i=0;i<2;i++){const tier=rng(10000)<1500?'rare':'base';const pool=available(tier);pick(pool.length?pool:available(tier==='rare'?'base':'rare'));}
  selected.push(guaranteed);return {offer,players:selected};
 }
 const welcome=offer.key==='welcome';
 const welcomeIndex=Math.max(0,10-(state.welcomePacksRemaining||0));
 // Guarantee role coverage during the ten welcome packs, even if an earlier random draw depleted a narrow pool.
 const coveredRole=i=>welcome?roles[welcomeIndex*2+i]:null;
 function weakestPick(pool){
  if(!pool.length)throw takeError();
  const inventory=[...owned,...selected];const xi=bestLineup(inventory,roles);const byId=new Map(inventory.map(x=>[x.id,x]));
  const order=roles.map((role,i)=>({role,ovr:byId.get(xi?.[i])?.ovr??0,i})).sort((a,b)=>a.ovr-b.ovr||a.i-b.i);
  for(const slot of order){const candidates=pool.filter(x=>fitsRole(x,slot.role)&&x.ovr>slot.ovr);if(candidates.length)return pick(candidates);}
  return pick(pool);
 }
 for(let i=0;i<2;i++){
  const role=coveredRole(i);let pool=basePool();
  if(role){let matches=pool.filter(x=>fitsRole(x,role));if(!matches.length)matches=available('base').filter(x=>x.ovr<=p.max+2&&fitsRole(x,role));if(!matches.length)throw takeError();pick(matches);}
  else if(welcome)pick(pool);else weakestPick(pool);
 }
 if(hit==='base'){
  const pool=basePool(true);if(welcome)pick(pool.length?pool:basePool());else weakestPick(pool.length?pool:basePool());
 }else if(welcome)pick(available(hit));else weakestPick(available(hit));
 return {offer,players:selected};
}
