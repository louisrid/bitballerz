import {mkdir,rm,cp} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist');
for(const path of ['index.html','gallery.html','manifest.webmanifest','sw.js','src','assets'])await cp(path,'dist/'+path,{recursive:true});
console.log('BitBallerz static build ready');
