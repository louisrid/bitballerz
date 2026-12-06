import {readActiveClubs} from '../../server/account.mjs';
import {settleOfflineCareers} from '../../server/career-settlement.mjs';
import {isGamePreview,isLiveSettlement,isPublishedWorker,offlineWorkerConfigurationIssue} from '../lib/career-host.mjs';
import {liveSettlementResources,markOfflineTarget,offlineWorkerResources,previewCareerResources} from '../lib/career-preview.mjs';

function unavailable(reason,error){
 console.error('Offline career worker unavailable:',reason,error?.name??'');
 return Response.json({error:'Offline worker unavailable.'},{status:503});
}

export default async (_request,context)=>{
 const gamePreview=isGamePreview(context);
 const worker=isPublishedWorker(context,process.env.BITBALLERZ_OFFLINE_WORKER_SITE);
 const live=isLiveSettlement(context);
 if(!gamePreview&&!worker&&!live&&context.deploy?.context!=='dev'){
  return new Response(null,{status:204});
 }
 const databaseUrl=process.env.BITBALLERZ_OFFLINE_DATABASE_URL;
 if(worker){
  const issue=offlineWorkerConfigurationIssue(databaseUrl);
  if(issue)return unavailable(issue);
 }
 let stage=worker?'worker-resources':live?'live-resources':'preview-resources';
 try{
  const resources=worker
   ?await offlineWorkerResources(databaseUrl)
   :live?await liveSettlementResources()
   :previewCareerResources();
  // No signed-in club has used the game preview yet, so there is nothing to
  // settle. That is a waiting state, not a failure.
  if(!resources){
   console.info('Offline career worker idle: waiting for the first preview club');
   return Response.json({careers:0,fixtures:0,failures:0,selected:0,idle:'waiting-for-first-preview-club'});
  }
  const {catalogue,store}=resources;
  if(gamePreview)await markOfflineTarget(store,context);
  stage='preview-account-read';
  const activeAccounts=resources.clubs??await readActiveClubs(resources.accounts);
  stage='settlement';
  const result=await settleOfflineCareers({store,catalogue,accounts:activeAccounts,accountRebalance:live});
  console.info('Offline career settlement',result);
  return Response.json(result,{status:result.failures?503:200});
 }catch(error){
  return unavailable(stage,error);
 }
};
export const config={schedule:'*/3 * * * *'};
