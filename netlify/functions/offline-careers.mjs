import {readActiveClubs} from '../../server/account.mjs';
import {settleOfflineCareers} from '../../server/career-settlement.mjs';
import {isGamePreview,isPublishedWorker} from '../lib/career-host.mjs';
import {markOfflineTarget,offlineWorkerResources,previewCareerResources} from '../lib/career-preview.mjs';

export default async (_request,context)=>{
 const gamePreview=isGamePreview(context);
 const worker=isPublishedWorker(context,process.env.BITBALLERZ_OFFLINE_WORKER_SITE);
 if(!gamePreview&&!worker&&context.deploy?.context!=='dev'){
  return new Response(null,{status:204});
 }
 try{
  const {accounts,catalogue,store}=worker
   ?await offlineWorkerResources(process.env.BITBALLERZ_OFFLINE_DATABASE_URL,process.env.BITBALLERZ_OFFLINE_BLOBS_TOKEN)
   :previewCareerResources();
  if(gamePreview)await markOfflineTarget(store,context);
  const result=await settleOfflineCareers({store,catalogue,accounts:await readActiveClubs(accounts)});
  console.info('Offline career settlement',result);
  return Response.json(result);
 }catch(error){
  console.error('Offline career worker unavailable',error.name);
  return Response.json({error:'Offline worker unavailable.'},{status:503});
 }
};
export const config={schedule:'*/3 * * * *'};
