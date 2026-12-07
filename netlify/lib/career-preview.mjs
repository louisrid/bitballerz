import {getStore} from '@netlify/blobs';
import {getDatabase} from '@netlify/database';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {attachRecruitmentCatalogue} from '../../src/vendor/match-sim/catalogue/recruitment.mjs';
import {renameCatalogue} from '../../src/vendor/match-sim/catalogue/aliases.mjs';
import {postgresCareerStore} from '../../server/career-store.mjs';
import {PREVIEW_SITE,PREVIEW_ACCOUNT_STORE,LIVE_ACCOUNT_STORE,isGamePreview} from './career-host.mjs';
export {PREVIEW_ACCOUNT_STORE,LIVE_ACCOUNT_STORE};

let catalogue,store,workerStore,marked;
const mirrored=new Map();

function loadCatalogue(){
 if(!catalogue){
  const bundled=resolve(process.cwd(),'src/vendor/match-sim/catalogue/catalogue.json.gz');
  const source=new URL('../../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url);
  catalogue=attachRecruitmentCatalogue(renameCatalogue(JSON.parse(gunzipSync(readFileSync(existsSync(bundled)?bundled:source)).toString('utf8'))));
 }
 return catalogue;
}

function accountStore(name=PREVIEW_ACCOUNT_STORE){
 return getStore({name,consistency:'strong',region:'eu-central-1'});
}

// The deploy's own database: the production branch in production, the
// branch database on a preview. The account store follows the host.
function ownStore(){return store??=postgresCareerStore(getDatabase().pool);}
export function careerResources(accountStoreName=PREVIEW_ACCOUNT_STORE){
 return {catalogue:loadCatalogue(),store:ownStore(),accounts:accountStore(accountStoreName),accountStore:accountStoreName};
}
export const previewCareerResources=()=>careerResources(PREVIEW_ACCOUNT_STORE);

// Live settlement reads clubs from the database, so it never opens the
// account store at all.
export async function liveSettlementResources(){
 const own=ownStore();
 return {catalogue:loadCatalogue(),store:own,clubs:await own.offlineAccounts(LIVE_ACCOUNT_STORE)};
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
export async function mirrorOfflineAccount(store,account,accountStoreName){
 if(!account?.id||!accountStoreName)return;
 const record=offlineAccountRecord(account),key=JSON.stringify([accountStoreName,record]);
 if(mirrored.get(record.id)===key)return;
 try{await store.mirrorOfflineAccount(accountStoreName,record);mirrored.set(record.id,key);}
 catch(error){console.error('Could not copy the club for offline settlement',error.name);}
}

/* The worker reads clubs from the shared database, never from the game
   site's account store, so it needs no account-wide credential. */
export async function offlineWorkerResources(connectionString){
 workerStore??=postgresCareerStore(getDatabase({connectionString}).pool);
 if(!await workerStore.isOfflinePreview(PREVIEW_SITE))return null;
 return {catalogue:loadCatalogue(),store:workerStore,clubs:await workerStore.offlineAccounts(PREVIEW_ACCOUNT_STORE)};
}
