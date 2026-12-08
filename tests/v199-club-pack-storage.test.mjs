import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {newCareer,createFixture,publicCareer,applyCommand,settleDue,RULES,matchGoldStorage,DIVISIONS} from '../server/career.mjs';
import {V10_STORAGE} from '../server/economy-balance.mjs';
import {PROGRESSION_START_MS,CAREER_STORAGE} from '../server/progression-balance.mjs';
import {packRevealTiming,PACK_MEGA_MAX_MS} from '../src/league-overview.mjs';
import {claimFillRatio} from '../src/gem-effects.mjs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const cat=JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz',import.meta.url))));
const account={id:'7d0c9a51-3a6b-4d4e-9f61-2b9c0e5a1f99',club:'Storage audit',abbreviation:'STA',complete:true};
// First ladder-era instant: newCareer creates a ready fixture with the current recipe.
const now=PROGRESSION_START_MS;
const make=()=>newCareer(account,cat,now);
// One settled 5-0 win: comfortably more than any single remaining gap tested below.
const settleWin=s=>settleDue(s,account,cat,(s.active.slot+1)*RULES.slotMs,{simulate:()=>({score:[5,0]})});

test('V199 match-gem storage maximum is 20000 for new fixtures in every division',()=>{
 assert.equal(V10_STORAGE,20000);
 const s=make();assert(now>=PROGRESSION_START_MS);assert.equal(s.active.goldStorage,20000);assert.equal(matchGoldStorage(s.active),20000);
 for(let i=0;i<DIVISIONS.length;i++){s.divisionIndex=i;s.journey.stage=Math.min(3,i);s.eloMilli=DIVISIONS[i].min+5000;assert.equal(matchGoldStorage(createFixture(account,s,cat,s.active.slot)),20000,DIVISIONS[i].name);}
 const view=publicCareer(make(),account,cat,now);assert.equal(view.goldStorage,20000);
});

test('V199 storage boundaries: fills to exactly 20000, never above, and full stores earn nothing',()=>{
 const below=make();below.claimableGold=19999;const [entry]=settleWin(below);assert.equal(entry.gold,1);assert.equal(below.claimableGold,20000);
 const exact=make();exact.claimableGold=20000;const [none]=settleWin(exact);assert.equal(none.gold,0);assert.equal(exact.claimableGold,20000);
 const old=make();old.claimableGold=1800;const [more]=settleWin(old);assert(more.gold>0);assert.equal(old.claimableGold,1800+more.gold,'previous per-division cap no longer blocks accumulation');
 const banked=make();banked.claimableGold=24000;settleWin(banked);assert.equal(banked.claimableGold,24000,'gems banked above the cap are never removed');
 // A fixture created before V199 keeps the store it recorded (historical recipe).
 const legacy=make();legacy.active.goldStorage=CAREER_STORAGE[0];legacy.claimableGold=CAREER_STORAGE[0];settleWin(legacy);assert.equal(legacy.claimableGold,CAREER_STORAGE[0]);
});

test('V199 public storage, visual fill denominator and full claim agree',()=>{
 const s=make();s.claimableGold=20000;
 const view=publicCareer(s,account,cat,s.active.kickoffMs);
 assert.equal(view.goldStorage,20000);assert.equal(view.claimableGold,20000);
 assert.equal(claimFillRatio(view.claimableGold,view.goldStorage),1);
 assert.equal(claimFillRatio(10000,view.goldStorage),.5);assert.equal(claimFillRatio(19999,view.goldStorage),19999/20000);assert.equal(claimFillRatio(0,view.goldStorage),0);
 const js=read('src/career-preview.mjs');
 assert(js.includes('const full=Boolean(state?.goldStorage&&amount>=state.goldStorage);'));
 assert(js.includes("button.style.setProperty('--claim-fill',String(claimFillRatio(amount,state?.goldStorage)))"));
 const gold=s.gold,revision=s.goldClaimRevision;
 const receipt=applyCommand(s,account,cat,{action:'claim-gold',expectedRevision:revision},s.active.kickoffMs);
 assert.equal(receipt.gold,20000);assert.equal(s.gold,gold+20000);assert.equal(s.claimableGold,0);assert.equal(s.goldClaimRevision,revision+1);
 assert.equal(publicCareer(s,account,cat,s.active.kickoffMs).claimableGold,0);
 assert.throws(()=>applyCommand(s,account,cat,{action:'claim-gold',expectedRevision:revision},s.active.kickoffMs),/No match earnings/);
 assert.equal(s.gold,gold+20000,'a repeated claim cannot pay twice');
 const [after]=settleWin(s);assert(after.gold>0);assert.equal(s.claimableGold,after.gold,'store refills from zero after a claim');
});

test('V199 pack timing: ~240ms dot pulse, normal packs at most 0.8s, mega packs at most 1.6s, reduced motion instant',()=>{
 for(const n of [1,2,3]){const t=packRevealTiming(n);assert(t.end>=450&&t.end<=800,`${n}: ${t.end}`);assert(t.start>=200&&t.start<=260);assert(t.land<=300);}
 // Never slower than the earlier 306-test V199 preview (260/340ms ordinary, 220/300ms mega).
 assert(packRevealTiming(3).end<=820);assert(packRevealTiming(40).end<=1600);
 for(const n of [20,30,40,64,100,500]){const t=packRevealTiming(n);assert(t.end<=PACK_MEGA_MAX_MS,`${n}: ${t.end}`);assert.equal(t.end,t.start+(n-1)*t.step+t.land);}
 assert.equal(PACK_MEGA_MAX_MS,1600);
 for(const n of [1,3,40])assert.deepEqual(packRevealTiming(n,true),{start:0,step:0,land:0,end:0});
 assert.equal(packRevealTiming(0).end,0);assert.equal(packRevealTiming('x').end,0);
});

test('V199 pack Continue is immediate, cancels timers, and earlier runs cannot affect later openings',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 const show=js.slice(js.indexOf('function showPackMoment('),js.indexOf('function hidePackMoment('));
 const hide=js.slice(js.indexOf('function hidePackMoment('),js.indexOf('function updateStoreCountdown('));
 assert(show.includes('const run=++packRun'));assert(show.includes('ok.disabled=false'));assert(!show.includes('ok.disabled=packRevealing'));
 assert(show.indexOf('ok.disabled=false')<show.indexOf('layer.showModal()'));
 assert(show.includes('if(run===packRun&&layer.open)finishPackReveal();'));
 assert(show.includes("card.style.setProperty('--pack-delay'"));assert(!show.includes('scrollTop+='));
 assert(hide.includes('cancelPackTimers();packRun++;'));assert(hide.includes('lastPack=null'));
 assert(!/hidePackMoment\(\)[^;]*command\(|claim/.test(hide),'closing never issues a claim');
 assert(js.includes('function packLater(fn,ms){const run=packRun;packTimers.push(setTimeout(()=>{if(run===packRun)fn();},ms));}'));
 assert(js.includes("$('pack-moment-ok').onclick=()=>hidePackMoment();"));
 assert(js.includes("const card=event.target.closest('[data-profile]');if(card&&!packRevealing)"),'cards are inspectable after reveal');
 const v199=css.slice(css.indexOf('/* V199: premium pack opening'));
 assert(v199.includes('animation:pack-card-land var(--pack-land,280ms) cubic-bezier(.2,.8,.2,1) var(--pack-delay,0ms) both;'));
 assert(v199.includes('@keyframes pack-card-land{0%{opacity:0;transform:translateY(5px);}100%{opacity:1;transform:none;}}'),'short fade and 5px travel, no bounce');
 assert(v199.includes('.career-app #pack-anticipation .pack-dot-pattern{animation:pack-dot-pulse var(--pack-start,240ms) cubic-bezier(.4,0,.2,1) both;}'));
 assert(!/scale\(1\.\d|infinite/.test(v199.slice(0,v199.indexOf('@media(prefers-reduced-motion'))),'no overshoot or looping pulse');
 assert(v199.includes('@media(prefers-reduced-motion:reduce)'));assert(!/box-shadow:(?!none)|text-shadow:(?!none)|drop-shadow|filter:\s*blur/.test(v199),'no shadows or glows');
 assert(v199.includes('.career-app #pack-moment.pack-large .player-card-entry:not(.revealed){display:grid;}'));
});

test('V199 retired collection and club-history routes return to Club',()=>{
 const js=read('src/career-preview.mjs');
 assert(js.includes("const RETIRED_PAGES=Object.freeze({stats:'account',collection:'account',elo:'account'});"));
 assert(js.includes(" if(Object.hasOwn(RETIRED_PAGES,next))next=RETIRED_PAGES[next];"));
 const resume=js.match(/const resumePages=new Set\(\[([^\]]*)\]/)[1];
 for(const retired of ['stats','collection'])assert(!resume.includes(`'${retired}'`),retired);
 for(const kept of ['home','account','kit-creator','badge-creator'])assert(js.includes(kept));
 assert(!js.includes('function renderCollection(')&&!js.includes('function renderStats('));
 assert(js.includes('clubHistoryMarkup(p.history,false,played)'),'friend club profiles keep shared history rendering');
 const resumePages=new Set(['home','squad','match','shop','rewards','account','leaderboards','friends-search','kit-creator','badge-creator']);
 const RETIRED_PAGES={stats:'account',collection:'account',elo:'account'};
 const resumePage=value=>RETIRED_PAGES[value]??(resumePages.has(value)?value:null);
 assert.equal(resumePage('stats'),'account');assert.equal(resumePage('collection'),'account');assert.equal(resumePage('badge-creator'),'badge-creator');assert.equal(resumePage('nonsense'),null);assert.equal(resumePage(null),null);
});

test('V199 white edges share one token width with a quantization-safe finer density mode',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css');
 assert.match(tokens,/--edge-width: 2px;\n  --edge-width-strong: var\(--edge-width\);/,'2px low-density fallback, strong edges match');
 assert(tokens.includes('html[data-fine-edges]{--edge-width:var(--edge-fine,2px);}'));
 assert(tokens.includes('--separator-width:var(--edge-width)'));
 assert(!/--edge-width:\s*1\.\d+px/.test(tokens),'no raw fractional native width that Chromium halves to 1px');
 for(const path of ['index.html','career-preview.html','match-preview.html','gallery.html']){
  const html=read(path),probe=html.slice(html.indexOf('<script id="edge-density">'));
  assert(html.indexOf('<script id="edge-density">')>0&&html.indexOf('<script id="edge-density">')<html.indexOf('typography.css'),path+' probes before first styled paint');
  assert(probe.includes("border-top:1.9px solid transparent")&&probe.includes('const fine=w>=1.6&&w<2;'),path);
 }
 // Selection rings use the token; keyboard focus rings keep their stronger 2px outline.
 assert.equal((css.match(/\[aria-pressed="true"\]\{\n[^}]*inset 0 0 0 var\(--edge-width-strong\) #fff/g)||[]).length,2);
 assert.equal((css.match(/:focus-visible\{\n box-shadow:inset 0 0 0 2px #fff!important;/g)||[]).length,2);
 // The decision rule: only widths drawn within 20% of 2px are used.
 const fine=w=>w>=1.6&&w<2;
 assert(!fine(1),'Chromium 1px snap stays 2px');assert(!fine(1.5),'DPR2 device-pixel 1.5px stays 2px');assert(fine(5/3),'DPR3 1.667px is used');assert(!fine(2));
});
