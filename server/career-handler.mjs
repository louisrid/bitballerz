import { newCareer, applyCommand, publicCareer, pendingMatches, acknowledgeDivisionChange, publicClubProfile } from './career.mjs';
import { restoreCareerHistory, settleCareer } from './career-settlement.mjs';
import { leaderboard } from './leaderboards.mjs';
import { FRIEND_ACTIONS, handleFriendMatch } from './friend-matches.mjs';
import {applyRequestedRebalance} from './account-rebalance.mjs';
const ACTIONS=new Set(['sync','set-lineup','start-career','buy-player','open-pack','claim-reward','set-tactics','claim-gold','claim-daily','claim-supply','refresh-shop','leaderboard','club-profile','ack-promotion',...FRIEND_ACTIONS]);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store, max-age=0','Netlify-CDN-Cache-Control':'no-store','Vary':'Cookie','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
export function createCareerHandler({authenticate,store,catalogue,clock=Date.now,settlementOptions,commandOptions,accountRebalance=false}){
 return async(req,context={})=>{
  try{
   const url=new URL(req.url);if(req.method!=='POST')return reply({error:'Method not allowed.'},405);
   if(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site')return reply({error:'Invalid request origin.'},403);
   if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'JSON required.'},415);
   const raw=await req.text();if(raw.length>8192)return reply({error:'Request too large.'},413);
   let body;try{body=JSON.parse(raw)}catch{return reply({error:'Invalid JSON.'},400)}
   if(!body||!ACTIONS.has(body.action))return reply({error:'Unknown career action.'},400);
   if(!['sync','leaderboard','club-profile','ack-promotion',...FRIEND_ACTIONS].includes(body.action)&&(typeof body.commandId!=='string'||!UUID.test(body.commandId)))return reply({error:'A unique command ID is required.'},400);
   const identity=await authenticate(req,context,{includeDirectory:['leaderboard','club-profile'].includes(body.action)});
   const account=identity?.account??identity;
   if(!account?.complete||!UUID.test(account.id)||!account.club)return reply({error:'Finish creating your club first.'},401);
   if(FRIEND_ACTIONS.includes(body.action))return reply(await handleFriendMatch({store,identity,account,catalogue,body,clock}));
   if(body.action==='club-profile'){
    const peer=(identity.directory??identity.friends??[account]).find(person=>person.id===body.target);
    if(!peer||!UUID.test(peer.id))return reply({error:'Club not found.'},404);
    if(!store.readCareer)return reply({error:'Club details unavailable.'},503);
    const saved=await store.readCareer(peer.id);
    const profile=publicClubProfile(saved,peer,catalogue);
    const isFriend=peer.id!==account.id&&Boolean(identity.friends?.some(person=>person.id===peer.id));
    let seen=0;if(isFriend&&store.activity){try{seen=(await store.activity([peer.id])).get(peer.id)||0;}catch{console.warn('bitballerz friend presence unavailable');}}
    return reply({...profile,isFriend,you:peer.id===account.id,relationship:isFriend?'accepted':peer.relationship??'none',incoming:peer.incoming===true,online:isFriend&&!!seen&&clock()-seen<45000});
   }
   if(body.action==='leaderboard'){
    if(!store.ratings)return reply({error:'Leaderboards unavailable.'},503);
    const friends=body.board!=='overall';
    const people=(friends?identity.friends:identity.directory)??[];
    return reply(await leaderboard(store,people,account.id,{includeUnstarted:friends,presence:friends,now:clock()}));
   }
   // Do not trust account IDs, balances, scores, elapsed time or player attributes supplied by clients.
   let adjustment=null;
   const result=await store.transact(account.id,()=>newCareer(account,catalogue,clock()),async(state,tx)=>{
    if(state.accountId!==account.id)throw Error('Career/account mismatch');
    // Old queued writes from before an owner reset must never spend or mutate the new career.
    if(state.careerResetAt&&body.action!=='sync'&&body.action!=='ack-promotion'&&body.careerResetAt!==state.careerResetAt)
     throw Object.assign(new Error('Career reset. Refresh to continue.'),{status:409});
    if(body.action==='ack-promotion')return {acknowledged:acknowledgeDivisionChange(state,body.promotionId)};
    if(body.action==='sync')state.lastSeenAt=clock();
    if(body.action==='sync'&&typeof body.seenPromotion==='string')acknowledgeDivisionChange(state,body.seenPromotion);
    await restoreCareerHistory(state,tx,account,catalogue);
    // Use server time after acquiring the lock. A queued command must not edit a match that has already kicked off.
    let settled=0,receipt=null;
    if(body.action==='sync'){
     settled=await settleCareer(state,tx,account,catalogue,clock(),settlementOptions);
     if(accountRebalance)adjustment=await applyRequestedRebalance(state,tx,account,catalogue,clock());
     if(state.awaitingXI&&body.startWhenReady===true)receipt=applyCommand(state,account,catalogue,body,clock(),commandOptions);
    }else{
     const previous=await tx.receipt(body.commandId);
     if(previous){if(previous.action!==body.action)throw Object.assign(new Error('Command ID already used.'),{status:409});receipt=previous.receipt;}
     else {
      const now=clock();
      // Rejected commands must never simulate and then roll back a costly catch-up batch.
      if(!['claim-gold','claim-supply'].includes(body.action)&&pendingMatches(state,now)>0)throw Object.assign(new Error('Wait for missed matches to finish.'),{status:409});
      receipt=applyCommand(state,account,catalogue,body,now,commandOptions);await tx.addReceipt(body.commandId,body.action,receipt);
     }
    }
    return {...publicCareer(state,account,catalogue,clock()),settled,receipt};
   });
   if(adjustment)console.info('bitballerz account rebalance committed',JSON.stringify(adjustment));
   if(body.action==='ack-promotion')return reply(result);
   if(store.ratings && identity.friends){
    try{result.friends=(await leaderboard(store,identity.friends,account.id,{includeUnstarted:true,limit:3,presence:true,now:clock()})).rows;}
    catch(error){console.error('bitballerz rankings:',error.name);result.friends=null;}
   }
   return reply(result);
  }catch(e){if(!e.status)console.error('bitballerz career:',e.name,e.message);return reply({error:e.status?e.message:'Career unavailable. Try again.'},e.status||503)}
 };
}
