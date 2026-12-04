export const PREVIEW_HOST=/^(deploy-preview-\d+|v44-match-preview)--bitballerz\.netlify\.app$/;
export const PREVIEW_SITE='841c5d79-ba2f-40cc-b6c7-b60bcbccea34';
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

export function offlineWorkerConfigurationIssue(databaseUrl,accountToken){
 const databaseMissing=!databaseUrl?.trim();
 const accountStoreMissing=!accountToken?.trim();
 if(databaseMissing&&accountStoreMissing)return 'missing-preview-database-and-account-store';
 if(databaseMissing)return 'missing-preview-database';
 if(accountStoreMissing)return 'missing-preview-account-store';
 return null;
}
