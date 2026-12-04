import { newCareer, settleDue, applyCommand, publicCareer, pendingMatches } from './career.mjs';
import { restorePlayerHistory } from './journey.mjs';
const ACTIONS=new Set(['sync','set-lineup','buy-player','open-pack','claim-reward','set-tactics']);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Netlify-CDN-Cache-Control':'no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
export function createCareerHandler({authenticate,store,catalogue,clock=Date.now,settlementOptions,commandOptions}){
 return async(req,context={})=>{
  try{
   const url=new URL(req.url);if(req.method!=='POST')return reply({error:'Method not allowed.'},405);
   if(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Invalid request origin.'},403);
   if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
   const raw=await req.text();if(raw.length>8192)return reply({error:'Request too large.'},413);
   let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid JSON.'},400)}
   if(!body||!ACTIONS.has(body.action))return reply({error:'Unknown career action.'},400);
   if(body.action!=='sync'&&(typeof body.commandId!=='string'||!UUID.test(body.commandId)))return reply({error:'A unique command ID is required.'},400);
   const account=await authenticate(req,context);if(!account?.complete||!UUID.test(account.id)||!account.club)return reply({error:'Finish creating your club first.'},401);
   // Do not trust account IDs, balances, scores, elapsed time or player attributes supplied by clients.
   const result=await store.transact(account.id,()=>newCareer(account,catalogue,clock()),async(state,tx)=>{
    if(state.accountId!==account.id)throw Error('Career/account mismatch');
    if(state.performance&&!state.performance.historyVersion&&tx.recentPlayerFixtures){
     restorePlayerHistory(state,await tx.recentPlayerFixtures());
    }
    // Use server time after acquiring the lock. A queued command must not edit a match that has already kicked off.
    let records=[],receipt=null;
    if(body.action==='sync'){
     records=settleDue(state,account,catalogue,clock(),settlementOptions);
     for(const record of records)await tx.addFixture(record);
    }else{
     const previous=await tx.receipt(body.commandId);
     if(previous){if(previous.action!==body.action)throw Object.assign(new Error('Command ID already used.'),{status:409});receipt=previous.receipt;}
     else {
      const now=clock();
      // Rejected commands must never simulate and then roll back a costly catch-up batch.
      if(pendingMatches(state,now)>0)throw Object.assign(new Error('Wait for missed matches to finish.'),{status:409});
      receipt=applyCommand(state,account,catalogue,body,now,commandOptions);await tx.addReceipt(body.commandId,body.action,receipt);
     }
    }
    return {...publicCareer(state,account,catalogue,clock()),settled:records.length,receipt};
   });return reply(result);
  }catch(e){if(!e.status)console.error('bitballerz career:',e.name,e.message);return reply({error:e.status?e.message:'Career unavailable. Try again.'},e.status||503)}
 };
}
