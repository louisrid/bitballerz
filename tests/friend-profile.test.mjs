import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../src/career-preview.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/career-preview.css',import.meta.url),'utf8');
test('friend starting XI is visible without a disclosure and the profile scrolls',()=>{assert(js.includes('class="club-profile-xi"'));assert(!js.includes('<summary>starting xi</summary>'));assert(js.includes('lineup.map(x=>'));assert(js.includes('clubProfileSignature===markup'));assert(css.includes('[data-page="club-profile"] .phone{overflow-x:hidden;overflow-y:auto;}'));});
