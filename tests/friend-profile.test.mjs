import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../src/career-preview.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/career-preview.css',import.meta.url),'utf8');
test('friend starting XI is visible without a disclosure and the profile scrolls',()=>{assert(js.includes('class="club-profile-xi"'));assert(!js.includes('<summary>starting xi</summary>'));assert(js.includes('lineup.map(x=>'));assert(js.includes('clubProfileSignature===markup'));assert(css.includes('[data-page="club-profile"] .phone{overflow-x:hidden;overflow-y:auto;}'));});

test('profile prominently shows played, wins, draws, losses, goal totals, win rate and recent form before the squad',()=>{for(const label of ["tile('played',number(played)","tile('wins',number(won)","tile('draws',number(drawn)","tile('losses',number(lost)","tile('win rate',rate+'%')","tile('scored',number(gf))","tile('conceded',number(ga))","tile('difference',(gf-ga>0?'+':'')+number(gf-ga))","last 5"])assert(js.includes(label),label);assert(js.indexOf('class="club-record-panel"')<js.indexOf('class="club-profile-xi"'));assert(css.includes('.club-profile-record{grid-template-columns:repeat(4,minmax(0,1fr))'));});
