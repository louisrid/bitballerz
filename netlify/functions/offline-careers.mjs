import {readActiveClubs} from '../../server/account.mjs';
import {settleOfflineCareers} from '../../server/career-settlement.mjs';
import {previewCareerResources} from '../lib/career-preview.mjs';

export default async (_request,context)=>{
 // Scheduled previews can be invoked from Netlify's functions UI.
 if(!['deploy-preview','branch-deploy','dev'].includes(context.deploy?.context)){
  return new Response(null,{status:204});
 }
 const {accounts,catalogue,store}=previewCareerResources();
 const result=await settleOfflineCareers({store,catalogue,accounts:await readActiveClubs(accounts)});
 console.info('Offline career settlement',result);
 return Response.json(result);
};
export const config={schedule:'*/3 * * * *'};
