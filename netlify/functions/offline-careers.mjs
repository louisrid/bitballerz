import {readActiveClubs} from '../../server/account.mjs';
import {settleOfflineCareers} from '../../server/career-settlement.mjs';
import {isGamePreview,isPublishedWorker,offlineWorkerConfigurationIssue} from '../lib/career-host.mjs';
import {markOfflineTarget,offlineWorkerResources,previewCareerResources} from '../lib/career-preview.mjs';

function unavailable(reason){
 console.error('Offline career worker unavailable:',reason);
 return Response.json({error:'Offline worker unavailable.'},{status:503});
}

export default async (_request,context)=>{
 const gamePreview=isGamePreview(context);
 const worker=isPublishedWorker(context,process.env.BITBALLERZ_OFFLINE_WORKER_SITE);
 if(!gamePreview&&!worker&&context.deploy?.context!=='dev'){
  return new Response(null,{status:204});
 }
 const databaseUrl=process.env.BITBALLERZ_OFFLINE_DATABASE_URL;
 const accountToken=process.env.BITBALLERZ_OFFLINE_BLOBS_TOKEN;
 if(worker){
  const issue=offlineWorkerConfigurationIssue(databaseUrl,accountToken);
  if(issue)return unavailable(issue);
 }
 let stage=worker?'worker-resources':'preview-resources';
 try{
  const resources=worker
   ?await offlineWorkerResources(databaseUrl,accountToken)
   :previewCareerResources();
  if(!resources)return unavailable('unregistered-preview-database');
  const {accounts,catalogue,store}=resources;
  if(gamePreview)await markOfflineTarget(store,context);
  stage='preview-account-read';
  const activeAccounts=await readActiveClubs(accounts);
  stage='settlement';
  const result=await settleOfflineCareers({store,catalogue,accounts:activeAccounts});
  console.info('Offline career settlement',result);
  return Response.json(result,{status:result.failures?503:200});
 }catch{
  return unavailable(stage);
 }
};
export const config={schedule:'*/3 * * * *'};
