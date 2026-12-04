import {readCareerIdentity} from '../../server/account.mjs';
import {createCareerHandler} from '../../server/career-handler.mjs';
import {PREVIEW_HOST,previewCareerResources} from '../lib/career-preview.mjs';

export default async (req,context)=>{
 if(!PREVIEW_HOST.test(new URL(req.url).hostname))return new Response('Career preview only.',{status:404});
 try{
  const {catalogue,store,accounts}=previewCareerResources();
  const authenticate=(request,_context,options)=>readCareerIdentity(accounts,request,options);
  return createCareerHandler({authenticate,catalogue,store})(req,context);
 }catch(err){
  console.error('bitballerz career configuration:',err.name,err.message);
  return Response.json({error:'Career database is not ready.'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
};
export const config={path:'/api/career',rateLimit:{action:'rate_limit',windowLimit:60,windowSize:60,aggregateBy:['ip','domain']}};
