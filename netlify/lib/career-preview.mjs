import {getStore} from '@netlify/blobs';
import {getDatabase} from '@netlify/database';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {postgresCareerStore} from '../../server/career-store.mjs';
import {PREVIEW_SITE,isGamePreview} from './career-host.mjs';

export const PREVIEW_ACCOUNT_STORE='bitballerz-preview-accounts-v2';
let catalogue,store,workerStore,marked;
const mirrored=new Map();

function loadCatalogue(){
 if(!catalogue){
  const bundled=resolve(process.cwd(),'src/vendor/match-sim/catalogue/catalogue.json.gz');
  const source=new URL('../../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url);
  catalogue=JSON.parse(gunzipSync(readFileSync(existsSync(bundled)?bundled:source)).toString('utf8'));
 }
 return catalogue;
}

function accountStore(credentials={}){
 return getStore({name:PREVIEW_ACCOUNT_STORE,consistency:'strong',region:'eu-central-1',...credentials});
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

/* Copy only the public club details settlement needs. Tagged with the current
   account store, so clubs from a reset store are never settled again. */
export function offlineAccountRecord(account){
 return {id:account.id,club:account.club,abbreviation:account.abbreviation??null,username:account.username??null,badge:account.badge??null};
}
export async function mirrorOfflineAccount(store,account,context){
 if(!isGamePreview(context)||!account?.id)return;
 const record=offlineAccountRecord(account),key=JSON.stringify(record);
 if(mirrored.get(record.id)===key)return;
 try{await store.mirrorOfflineAccount(PREVIEW_ACCOUNT_STORE,record);mirrored.set(record.id,key);}
 catch(error){console.error('Could not copy the club for offline settlement',error.name);}
}

/* The worker reads clubs from the shared database, never from the game
   site's account store, so it needs no account-wide credential. */
export async function offlineWorkerResources(connectionString){
 workerStore??=postgresCareerStore(getDatabase({connectionString}).pool);
 if(!await workerStore.isOfflinePreview(PREVIEW_SITE))return null;
 return {catalogue:loadCatalogue(),store:workerStore,clubs:await workerStore.offlineAccounts(PREVIEW_ACCOUNT_STORE)};
}
