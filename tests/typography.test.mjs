import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const roles={display:30,title:28,header:23,subheader:18,body:16,subtitle:14,small:13,tiny:12,version:10};
test('first-party UI uses only approved semantic text sizes',()=>{const tokens=read('src/typography.css');for(const [name,size] of Object.entries(roles))assert.match(tokens,new RegExp('--text-'+name+':\\s*'+size+'px;'));for(const file of ['src/typography.css','src/career-preview.css','src/style.css','src/match-preview.css','src/viewport.css','career-preview.html','index.html','gallery.html','match-preview.html']){const content=read(file);for(const m of content.matchAll(/font-size\s*:\s*([^;}]+)/g))assert((Object.keys(roles).some(name=>m[1].trim()==='var(--text-'+name+')')||(file==='src/career-preview.css'&&['var(--text-kit-number)','var(--text-player-name-fit)'].includes(m[1].trim()))),file+': '+m[1]);assert(!content.includes('var(--type-'),file+' uses obsolete typography token');}});
