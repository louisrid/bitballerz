import test from 'node:test';
import assert from 'node:assert/strict';
import {gemClaimDelta,gemParticleCount,gemClaimOrigin,createGemFlight} from '../src/gem-effects.mjs';
test('only confirmed positive gem claims animate',()=>{
 for(const type of ['match-gold','daily-login','supply','reward','pack-exchange'])assert.equal(gemClaimDelta({gold:100},{gold:125,receipt:{type,gold:25}}),25);
 assert.equal(gemClaimDelta({gold:100},{gold:125}),0);
 assert.equal(gemClaimDelta({gold:125},{gold:125,receipt:{type:'reward',gold:25}}),0);
 assert.equal(gemClaimDelta({gold:100},{gold:125,receipt:{type:'reward',gold:0}}),0);
 assert.equal(gemClaimDelta({gold:100},{gold:125,receipt:{type:'purchase',gold:25}}),0);
 assert.equal(gemClaimDelta(null,{gold:125,receipt:{type:'reward',gold:25}}),0);
 assert.equal(gemClaimDelta({gold:125},{gold:100,receipt:{type:'reward',gold:25}}),0);
});
test('larger rewards produce more gems, with a bounded count',()=>{
 assert(gemParticleCount(1)<gemParticleCount(1000));assert.equal(gemParticleCount(1000000),17);assert.equal(gemParticleCount(0),7);
});
const rect={left:10,top:20,width:100,height:40};
test('claim origin is captured from the specific reward button',()=>{
 const b={dataset:{claim:'wins:1',freePack:'welcome'},getBoundingClientRect:()=>rect};
 const doc={getElementById:id=>id==='claim-gold'?b:null,querySelectorAll:()=>[b]};
 assert.deepEqual(gemClaimOrigin(doc,{action:'claim-gold'}),{x:60,y:40});
 assert.deepEqual(gemClaimOrigin(doc,{action:'claim-reward',rewardId:'wins:1'}),{x:60,y:40});
 assert.deepEqual(gemClaimOrigin(doc,{action:'open-pack',packKey:'welcome'}),{x:60,y:40});
 assert.equal(gemClaimOrigin(doc,{action:'open-pack',paid:true,packKey:'welcome'}),null);
 assert.equal(gemClaimOrigin(doc,{action:'sync'}),null);
});
test('reduced motion and ordinary sync update immediately without particles',()=>{
 const num={textContent:''},wallet={setAttribute(){},animate(){throw Error('unexpected animation')}};
 const doc={defaultView:{matchMedia:()=>({matches:true})},hidden:false};
 const effect=createGemFlight(doc,wallet,num,String,'');
 effect.render({gold:100},{gold:200,receipt:{type:'match-gold',gold:100}},{x:50,y:60});assert.equal(num.textContent,'200');
 effect.render({gold:200},{gold:300},null);assert.equal(num.textContent,'300');
});
test('balance counts up on gem arrivals; sync preserves animation',async()=>{
 const particles=[],finishers=[],walletFrames=[],num={textContent:''};
 const wallet={setAttribute(){},getBoundingClientRect:()=>({...rect,bottom:60}),querySelector:()=>null,animate:frames=>{walletFrames.push(...frames);return {cancel(){}}}};
 const doc={hidden:false,defaultView:{innerWidth:390,innerHeight:844,matchMedia:()=>({matches:false})},querySelector:()=>null,
 body:{append(el){particles.push(el)}},createElement:()=>({style:{},setAttribute(){},remove(){this.removed=true},animate(){
  let resolve;const finished=new Promise(r=>resolve=r);finishers.push(resolve);return {finished,cancel(){}};
 }})};
 const effect=createGemFlight(doc,wallet,num,String,'');
 const before={gold:100},after={gold:200,receipt:{type:'match-gold',gold:100}};
 effect.render(before,after,{x:150,y:400});assert.equal(num.textContent,'100');assert.equal(particles.length,gemParticleCount(100));
 effect.render(after,{gold:200},null);assert.equal(num.textContent,'100');
 finishers[0]();await Promise.resolve();assert(Number(num.textContent)>100&&Number(num.textContent)<200);
 finishers.slice(1).forEach(fn=>fn());await Promise.resolve();assert.equal(num.textContent,'200');
 assert(particles.every(el=>el.removed));assert(walletFrames.length>0);assert(walletFrames.every(frame=>!('transform' in frame)&&'filter' in frame));effect.cancel();
});
