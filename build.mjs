import {mkdir,rm,cp,readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
await rm('dist',{recursive:true,force:true});await mkdir('dist');
for(const path of ['index.html','gallery.html','manifest.webmanifest','sw.js','src','assets','match-preview.html','career-preview.html'])await cp(path,'dist/'+path,{recursive:true});
const catalogue='dist/src/vendor/match-sim/catalogue/catalogue.json';
await writeFile(catalogue,gunzipSync(await readFile(catalogue+'.gz')));
await rm(catalogue+'.gz');
console.log('bitballerz static build ready');
