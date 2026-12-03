import {getStore} from '@netlify/blobs';
import {getDatabase} from '@netlify/database';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {createHandler} from '../../server/account.mjs';
import {createCareerHandler} from '../../server/career-handler.mjs';
import {postgresCareerStore} from '../../server/career-store.mjs';
let catalogue,db;
export default async (req,context)=>{
 const host=new URL(req.url).hostname;
 // Preview-only; the existing production account and balance records cannot be touched.
 if(!/^(deploy-preview-\d+|v44-match-preview)--bitballerz\.netlify\.app$/.test(host))return new Response('Career preview only.',{status:404});
 try{
  if(!catalogue){const bundled=resolve(process.cwd(),'src/vendor/match-sim/catalogue/catalogue.json.gz');const source=new URL('../../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url);catalogue=JSON.parse(gunzipSync(readFileSync(existsSync(bundled)?bundled:source)).toString('utf8'));}
  db??=getDatabase();
  const authenticate=async(original,ctx)=>{
   const accountStore=getStore({name:'bitballerz-preview-accounts-v1',consistency:'strong',region:'eu-central-1'});
   const check=new Request(new URL('/api/club',original.url),{method:'POST',headers:{'Content-Type':'application/json','Origin':new URL(original.url).origin,'Cookie':original.headers.get('cookie')||''},body:'{"action":"session"}'});
   const response=await createHandler({store:accountStore})(check,ctx);if(!response.ok)return null;return (await response.json()).account;
  };
  return createCareerHandler({authenticate,catalogue,store:postgresCareerStore(db.pool)})(req,context);
 }catch(err){console.error('bitballerz career configuration:',err.name,err.message);return Response.json({error:'Career database is not ready.'},{status:503,headers:{'Cache-Control':'no-store'}})}
};
export const config={path:'/api/career',rateLimit:{action:'rate_limit',windowLimit:60,windowSize:60,aggregateBy:['ip','domain']}};
