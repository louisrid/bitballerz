// Presentation only: animate a confirmed credit, never infer or change the wallet.
// A display-only fraction of the server-confirmed claimable balance and storage cap.
export function claimFillRatio(amount,capacity){
 if(!Number.isFinite(amount)||!Number.isFinite(capacity)||capacity<=0)return 0;
 return Math.max(0,Math.min(1,amount/capacity));
}
const CLAIM_TYPES=new Set(['match-gold','daily-login','supply','reward','pack-exchange']);
export function gemClaimDelta(previous,next){
 const credited=Number(next?.receipt?.gold),before=Number(previous?.gold),after=Number(next?.gold);
 return previous&&CLAIM_TYPES.has(next?.receipt?.type)&&Number.isFinite(credited)&&credited>0&&Number.isFinite(before)&&Number.isFinite(after)&&after>before?after-before:0;
}
export function gemParticleCount(amount){
 return Math.min(17,Math.max(7,Math.round(6+Math.log10(Math.max(1,amount))*3)));
}
export function gemClaimOrigin(doc,body){
 let node;
 if(body.action==='claim-gold')node=doc.getElementById('claim-gold');
 else if(body.action==='claim-supply')node=doc.getElementById('claim-supply');
 else if(body.action==='claim-daily')node=doc.getElementById('claim-daily');
 else if(body.action==='claim-reward')node=Array.from(doc.querySelectorAll('[data-claim]')).find(b=>b.dataset.claim===body.rewardId);
 else if(body.action==='open-pack'&&!body.paid)node=Array.from(doc.querySelectorAll('[data-free-pack]')).find(b=>b.dataset.freePack===body.packKey);
 if(!node)return null;
 const r=node.getBoundingClientRect();
 return r.width&&r.height?{x:r.left+r.width/2,y:r.top+r.height/2}:null;
}
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x));
const center=r=>({x:r.left+r.width/2,y:r.top+r.height/2});
export function createGemFlight(doc,wallet,numberNode,format,coin){
 const view=doc.defaultView;
 let active=null;
 function setText(value,run=active){
  numberNode.textContent=format(value);
  if(run?.proxyNumber)run.proxyNumber.textContent=format(value);
 }
 function cancel(){
  const run=active;if(!run)return;active=null;
  clearTimeout(run.fallback);clearTimeout(run.closeTimer);
  for(const animation of run.animations)animation.cancel();
  for(const particle of run.particles)particle.remove();
  run.proxy?.remove();
 }
 function pulse(run,last){
  if(run.pulse)run.pulse.cancel();
  // Brightness feedback only: never scale or translate the wallet.
  run.pulse=run.target.animate([{filter:'brightness(1)'},{filter:'brightness('+(last?1.24:1.12)+')'},{filter:'brightness(1)'}],{duration:last?260:150,easing:'ease-out'});
  run.animations.push(run.pulse);
 }
 function render(previous,next,origin){
  const after=next.gold,amount=gemClaimDelta(previous,next);
  wallet.setAttribute('aria-label',Number(after).toLocaleString('en-GB')+' gems');
  // An ordinary sync during a flight must not jump the displayed total early.
  if(active&&active.total===after&&!amount)return;
  cancel();
  if(!amount||!origin||doc.hidden||view.matchMedia('(prefers-reduced-motion: reduce)').matches||typeof wallet.animate!=='function'){
   setText(after);return;
  }
  const run={total:after,particles:[],animations:[],target:wallet,landed:0,proxy:null,proxyNumber:null};
  active=run;
  try{
   const wr=wallet.getBoundingClientRect(),phone=doc.querySelector('.phone')?.getBoundingClientRect();
   const viewportWidth=view.innerWidth,viewportHeight=view.innerHeight;
   // A reward lower down a scrolling page still gets a visible landing counter.
   if(wr.top<2||wr.bottom>viewportHeight||!wr.width||!wr.height){
    const proxy=wallet.cloneNode(true);proxy.removeAttribute('role');proxy.removeAttribute('aria-label');proxy.setAttribute('aria-hidden','true');proxy.classList.add('gem-flight-wallet');
    for(const child of proxy.querySelectorAll('[id]'))child.removeAttribute('id');
    proxy.style.top=Math.max(8,(phone?.top??0)+8)+'px';
    proxy.style.right=(wr.width?Math.max(0,viewportWidth-wr.right):Math.max(8,viewportWidth-(phone?.right??viewportWidth)+12))+'px';
    doc.body.append(proxy);run.proxy=proxy;run.proxyNumber=proxy.querySelector('strong');run.target=proxy;
   }
   setText(previous.gold,run);
   const end=center(run.target.querySelector('svg')?.getBoundingClientRect()??run.target.getBoundingClientRect());
   const start={x:clamp(origin.x,12,viewportWidth-12),y:clamp(origin.y,12,viewportHeight-12)};
   const count=gemParticleCount(amount);
   const finish=()=>{
    if(active!==run||run.done)return;run.done=true;
    clearTimeout(run.fallback);setText(after,run);pulse(run,true);
    run.closeTimer=setTimeout(()=>{if(active===run){run.proxy?.remove();active=null;}},340);
   };
   for(let i=0;i<count;i++){
    const el=doc.createElement('span');el.className='gem-flight-particle';el.setAttribute('aria-hidden','true');el.innerHTML=coin;
    const size=16+(i%5)*3;el.style.width=size+'px';el.style.height=size+'px';
    el.style.left=start.x-size/2+'px';el.style.top=start.y-size/2+'px';
    doc.body.append(el);run.particles.push(el);
    const side=i%2===0?-1:1,spread=side*(22+(i%4)*13),lift=26+(i%5)*8;
    const dx=end.x-start.x,dy=end.y-start.y;
    const bend=side*(30+(i%4)*10);
    const tx=clamp(start.x+spread,10,viewportWidth-10)-start.x;
    const keyframes=[
     {transform:'translate3d(0,0,0) scale(.35) rotate(0deg)',opacity:0,offset:0},
     {transform:'translate3d('+tx+'px,'+(-lift)+'px,0) scale(1.05) rotate('+(side*24)+'deg)',opacity:1,offset:.23},
     {transform:'translate3d('+(dx*.52+bend)+'px,'+(dy*.55-22)+'px,0) scale(.95) rotate('+(-side*14)+'deg)',opacity:1,offset:.63},
     {transform:'translate3d('+dx+'px,'+dy+'px,0) scale(.25) rotate(0deg)',opacity:0,offset:1}
    ];
    const animation=el.animate(keyframes,{duration:740+(i%4)*55,delay:i*37,easing:'cubic-bezier(.2,.62,.35,1)',fill:'both'});
    run.animations.push(animation);
    animation.finished.then(()=>{
     el.remove();if(active!==run||run.done)return;
     run.landed++;setText(previous.gold+Math.round(amount*run.landed/count),run);
     if(run.landed===1||run.landed===Math.ceil(count/2))pulse(run,false);
     if(run.landed===count)finish();
    }).catch(()=>el.remove());
   }
   run.fallback=setTimeout(finish,2000);
  }catch{
   cancel();setText(after);
  }
 }
 return {render,cancel};
}
