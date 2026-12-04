export const PREVIEW_HOST=/^(deploy-preview-\d+|v44-match-preview)--bitballerz\.netlify\.app$/;
export const PREVIEW_SITE='841c5d79-ba2f-40cc-b6c7-b60bcbccea34';
export const GAME_SITE=PREVIEW_SITE;
export const LIVE_HOST='bitballerz.netlify.app';
export const LIVE_ACCOUNT_STORE='bitballerz-accounts-v2';
export const PREVIEW_ACCOUNT_STORE='bitballerz-preview-accounts-v2';

// The account API and the career API must always agree on the store, so both
// use this. Only the live address uses live accounts; every other address of
// the game, including branch and permalink addresses, uses preview accounts.
export const accountStoreFor=host=>host===LIVE_HOST?LIVE_ACCOUNT_STORE:PREVIEW_ACCOUNT_STORE;

// Career mode answers on the live address and on game preview addresses.
export const isCareerHost=host=>host===LIVE_HOST||PREVIEW_HOST.test(host);

// The live game settles its own matches: scheduled functions run on the
// published production deploy, so production needs no separate worker.
export function isLiveSettlement(context){
 return context.site?.id===GAME_SITE&&context.deploy?.context==='production'&&context.deploy?.published===true;
}
const PREVIEW_CONTEXTS=new Set(['deploy-preview','branch-deploy']);

export function isGamePreview(context){
 return context.site?.id===PREVIEW_SITE&&PREVIEW_CONTEXTS.has(context.deploy?.context);
}

export function isOfflinePreviewBuild({SITE_ID,CONTEXT,BRANCH}){
 return SITE_ID===PREVIEW_SITE&&CONTEXT==='deploy-preview'&&BRANCH==='v44-match-preview';
}

export function isWorkerSite(siteId,workerSite){
 return !!workerSite&&workerSite!==PREVIEW_SITE&&siteId===workerSite;
}

export function isPublishedWorker(context,workerSite){
 return isWorkerSite(context.site?.id,workerSite)
  &&context.deploy?.context==='production'&&context.deploy.published===true;
}

// The worker needs only the preview database. Clubs are read from it, so no
// account-store credential is configured or accepted.
export function offlineWorkerConfigurationIssue(databaseUrl){
 return databaseUrl?.trim()?null:'missing-preview-database';
}
