import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('preview CSS has no explicitly undersized font and uses native sans-serif',()=>{
 const css=read('src/match-preview.css')+'\n'+read('src/career-preview.css');
 const sizes=[...css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map(m=>Number(m[1]));
 assert(sizes.length>20);assert(sizes.every(n=>n>=16));
 assert(css.includes("system-ui"));assert(!css.includes("Anton-Regular.woff2"));assert(css.includes('overflow-y: auto'));assert(css.includes('min-height: 48px'));
});
test('both preview pages use readable ball-carrier strips, not tiny renderer labels',()=>{
 for(const prefix of ['career','match']){
  assert(read(prefix+'-preview.html').includes('id="ball-carrier"'));
  const js=read('src/'+prefix+'-preview.mjs');assert(js.includes('pitch.showLabels=false'));assert(js.includes("carrier.name+' · '+carrier.role"));
 }
 assert(read('src/vendor/match-sim/dist/pitch.js').includes('this.showLabels = true'));
});

test('club, gallery and both preview pages share the normal sans-serif direction',()=>{
 const typography=read('src/typography.css');
 const preview=read('src/match-preview.css');
 assert(typography.includes('system-ui'));assert(preview.includes('system-ui'));
 for(const css of [typography,preview]){assert(!/font-family:\s*Anton/.test(css));assert(!css.includes('Anton-Regular.woff2'));}
 assert(!read('index.html').includes('Anton-Regular.woff2'));
 assert(!read('sw.js').includes('Anton-Regular.woff2'));
 assert(read('index.html').includes('content="58"'));
 assert(read('sw.js').includes("const VERSION = '58'"));
 for(const path of ['index.html','gallery.html','career-preview.html','match-preview.html'])assert(read(path).includes('?v=58'));
});
