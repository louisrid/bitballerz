import { getStore } from '@netlify/blobs';
import { createHandler } from '../../server/account.mjs';
import { isWorkerSite } from '../lib/career-host.mjs';
export default async (req,context) => {
  if(isWorkerSite(context?.site?.id,process.env.BITBALLERZ_OFFLINE_WORKER_SITE))return new Response(null,{status:404});
  const host = new URL(req.url).hostname;
  // Isolate test/preview deployments from the live player's account store.
  const live = host === 'bitballerz.netlify.app';
  return createHandler({
    store:getStore({name:live?'bitballerz-accounts-v2':'bitballerz-preview-accounts-v2',consistency:'strong',region:'eu-central-1'}),
    ownerClaimHash:live?(process.env.BB_OWNER_CLAIM_HASH||''):'',
    rateSecret:process.env.BB_RATE_SECRET||''
  })(req,context);
};
export const config={path:'/api/club',rateLimit:{action:'rate_limit',windowLimit:100,windowSize:60,aggregateBy:['ip','domain']}};
