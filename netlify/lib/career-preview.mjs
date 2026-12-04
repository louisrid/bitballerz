import {getStore} from '@netlify/blobs';
import {getDatabase} from '@netlify/database';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {postgresCareerStore} from '../../server/career-store.mjs';
import {PREVIEW_SITE,isGamePreview} from './career-host.mjs';

let catalogue,store,workerStore,marked;

function loadCatalogue(){
 if(!catalogue){
  const bundled=resolve(process.cwd(),'src/vendor/match-sim/catalogue/catalogue.json.gz');
  const source=new URL('../../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url);
  catalogue=JSON.parse(gunzipSync(readFileSync(existsSync(bundled)?bundled:source)).toString('utf8'));
 }
 return catalogue;
}

function accountStore(credentials={}){
 return getStore({name:'bitballerz-preview-accounts-v1',consistency:'strong',region:'eu-central-1',...credentials});
}

export function previewCareerResources(){
 store??=postgresCareerStore(getDatabase().pool);
 return {catalogue:loadCatalogue(),store,accounts:accountStore()};
}

export function markOfflineTarget(store,context){
 if(!isGamePreview(context))return;
 marked??=store.markOfflinePreview(PREVIEW_SITE).catch(error=>{
  marked=undefined;
  console.error('Could not register the offline preview',error.name);
 });
 return marked;
}

export async function offlineWorkerResources(connectionString,token){
 if(!connectionString||!token)throw new Error('Offline worker credentials are missing.');
 workerStore??=postgresCareerStore(getDatabase({connectionString}).pool);
 if(!await workerStore.isOfflinePreview(PREVIEW_SITE))throw new Error('Offline database is not the registered preview.');
 return {catalogue:loadCatalogue(),store:workerStore,accounts:accountStore({siteID:PREVIEW_SITE,token})};
}
