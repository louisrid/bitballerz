import {getStore} from '@netlify/blobs';
import {getDatabase} from '@netlify/database';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {postgresCareerStore} from '../../server/career-store.mjs';

export const PREVIEW_HOST=/^(deploy-preview-\d+|v44-match-preview)--bitballerz\.netlify\.app$/;
let catalogue,store;

export function previewCareerResources(){
 if(!catalogue){
  const bundled=resolve(process.cwd(),'src/vendor/match-sim/catalogue/catalogue.json.gz');
  const source=new URL('../../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url);
  catalogue=JSON.parse(gunzipSync(readFileSync(existsSync(bundled)?bundled:source)).toString('utf8'));
 }
 store??=postgresCareerStore(getDatabase().pool);
 const accounts=getStore({name:'bitballerz-preview-accounts-v1',consistency:'strong',region:'eu-central-1'});
 return {catalogue,store,accounts};
}
