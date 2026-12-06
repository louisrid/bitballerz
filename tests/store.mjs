import assert from 'node:assert/strict';
import {roomPhase} from '../server/friend-matches.mjs';
export class MemoryStore {
 constructor(){this.data=null;this.etag=null;this.revision=0}
 async getWithMetadata(){return this.data===null?null:{data:JSON.parse(this.data),etag:this.etag}}
 async set(key,value,opts={}){if(opts.onlyIfNew&&this.data!==null||opts.onlyIfMatch&&opts.onlyIfMatch!==this.etag)return {modified:false};this.data=value;this.etag='rev-'+(++this.revision);return {modified:true,etag:this.etag}}
}

// Test-only serialized repository mirrors the production transaction contract.
export class MemoryCareerStore{
 constructor(){this.data=new Map();this.rooms=new Map();this.chain=Promise.resolve()}
 async activity(ids){return new Map(ids.filter(id=>this.data.has(id)).map(id=>[id,this.data.get(id).state.lastSeenAt??0]));}
 async touchActivity(id,now){
  return this.serialized(()=>{const account=this.data.get(id);if(account)account.state.lastSeenAt=now;});
 }
 async friendMatches(id){
  return structuredClone([...this.rooms.values()].filter(room=>room.from.id===id||room.to.id===id)
   .sort((a,b)=>b.createdAt-a.createdAt).slice(0,40));
 }
 async readFriendMatch(id){return structuredClone(this.rooms.get(id)??null);}
 async friendPair(a,b,operation){
  return this.serialized(async()=>{
   const writes=new Map();
   const tx={
    match:async id=>structuredClone(writes.get(id)??this.rooms.get(id)??null),
    activeMatches:async now=>structuredClone([...this.rooms.values()].filter(room=>
     [a,b].some(id=>id===room.from.id||id===room.to.id)&&['pending','countdown','playing'].includes(roomPhase(room,now)))),
    career:id=>this.readCareer(id),
    save:async room=>{writes.set(room.id,structuredClone(room));}
   };
   const result=await operation(tx);
   for(const [id,room] of writes)this.rooms.set(id,room);
   return structuredClone(result);
  });
 }
 async serialized(operation){
  const previous=this.chain;let release;
  this.chain=new Promise(resolve=>{release=resolve;});await previous;
  try{return await operation();}finally{release();}
 }
 async readCareer(id){return structuredClone(this.data.get(id)?.state??null);}
 async ratings(ids){return new Map(ids.filter(id=>this.data.has(id)).map(id=>[id,this.data.get(id).state.eloMilli]));}
 async dueAccounts(cutoff,limit,accountIds){
  const eligible=new Set(accountIds);
  return [...this.data].filter(([id,value])=>eligible.has(id)&&!value.state.awaitingXI&&value.state.lastSettledSlot<cutoff).slice(0,limit).map(([id])=>id);
 }
 async transact(id,init,op){return this.serialized(async()=>{
  const value=structuredClone(this.data.get(id)||{state:init(),fixtures:[],receipts:{}});const tx={divisionFixtures:async(division,seasonStart)=>{const last=value.fixtures.filter(r=>r.divisionBefore!==r.divisionAfter).at(-1)?.slot??-1;return value.fixtures.filter(r=>r.divisionBefore===division&&r.slot>=Math.max(last+1,seasonStart??0)).map(r=>({slot:r.slot,opponent:r.opponent,opponentId:r.recipe.fixture.teams[1].id,score:r.score}));},receipt:async n=>value.receipts[n]||null,addReceipt:async(n,action,receipt)=>{assert(!value.receipts[n]);value.receipts[n]={action,receipt};},addFixture:async record=>{assert(!value.fixtures.some(x=>x.slot===record.slot));value.fixtures.push(record);}};
  const result=await op(value.state,tx);this.data.set(id,value);return structuredClone(result);
 });}
}
