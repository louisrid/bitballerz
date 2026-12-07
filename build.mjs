import {mkdir,rm,cp,readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {isOfflinePreviewBuild,isWorkerSite,PREVIEW_SITE} from './netlify/lib/career-host.mjs';
import {postgresCareerStore} from './server/career-store.mjs';
import {renameCatalogue} from './src/vendor/match-sim/catalogue/aliases.mjs';
import {attachRecruitmentCatalogue} from './src/vendor/match-sim/catalogue/recruitment.mjs';
await rm('dist',{recursive:true,force:true});await mkdir('dist');
if(isWorkerSite(process.env.SITE_ID,process.env.BITBALLERZ_OFFLINE_WORKER_SITE)){
 await writeFile('dist/robots.txt','User-agent: *\nDisallow: /\n');
 console.log('bitballerz offline worker build ready');
}else{
 for(const path of ['index.html','gallery.html','manifest.webmanifest','sw.js','src','assets','match-preview.html','career-preview.html'])await cp(path,'dist/'+path,{recursive:true});
 const catalogue='dist/src/vendor/match-sim/catalogue/catalogue.json';
 await writeFile(catalogue,JSON.stringify(attachRecruitmentCatalogue(renameCatalogue(JSON.parse(gunzipSync(await readFile(catalogue+'.gz')).toString('utf8'))))));
 await rm(catalogue+'.gz');
 console.log('bitballerz static build ready');
}

if(isOfflinePreviewBuild(process.env)){
 try{
  const {getDatabase}=await import('@netlify/database');
  const pool=getDatabase().pool;
  try{
   await postgresCareerStore(pool).markOfflinePreview(PREVIEW_SITE);
   console.log('Offline worker preview database registered');
  }finally{await pool.end();}
 }catch{
  console.warn('Offline worker preview registration deferred until the first career sync');
 }
}
