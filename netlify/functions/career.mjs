import {readCareerIdentity} from '../../server/account.mjs';
import {createCareerHandler} from '../../server/career-handler.mjs';
import {accountStoreFor,isCareerHost,LIVE_HOST} from '../lib/career-host.mjs';
import {careerResources,markOfflineTarget,mirrorOfflineAccount} from '../lib/career-preview.mjs';

export default async (req,context)=>{
 const host=new URL(req.url).hostname;
 if(!isCareerHost(host))return new Response('Career is not available on this address.',{status:404});
 try{
  const {catalogue,store,accounts,accountStore}=careerResources(accountStoreFor(host));
  const authenticate=async(request,context,options)=>{
   const identity=await readCareerIdentity(accounts,request,options);
   if(identity){
    await markOfflineTarget(store,context);
    await mirrorOfflineAccount(store,identity.account??identity,accountStore);
   }
   return identity;
  };
  return createCareerHandler({authenticate,catalogue,store,accountRebalance:host===LIVE_HOST})(req,context);
 }catch(err){
  console.error('bitballerz career configuration:',err.name,err.message);
  return Response.json({error:'Career database is not ready.'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
};
export const config={path:'/api/career',rateLimit:{action:'rate_limit',windowLimit:60,windowSize:60,aggregateBy:['ip','domain']}};
