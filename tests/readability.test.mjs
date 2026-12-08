import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {playerNameLines,playerNameRows,playerNameLine,playerMarkup,packPlayerTile} from '../src/player-design.mjs';
import {claimFillRatio} from '../src/gem-effects.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('all game screens share the approved semantic typography scale',()=>{
 const css=read('src/typography.css');
 const roles={display:30,title:28,header:23,subheader:18,body:16,subtitle:14,small:13,tiny:12,version:10};
 for(const [role,size] of Object.entries(roles))assert(css.includes('--text-'+role+': '+size+'px;'));
 assert.match(css,/text-transform:\s*lowercase/);
 for(const path of ['src/style.css','src/match-preview.css','src/career-preview.css','gallery.html']){
  const sizes=[...read(path).matchAll(/font-size:\s*([^;}]+)/g)].map(m=>m[1].trim());
  assert(sizes.length>0);
  for(const size of sizes)assert((Object.keys(roles).some(role=>size==='var(--text-'+role+')')||(path==='src/career-preview.css'&&['var(--text-kit-number)','var(--text-player-name-fit)'].includes(size))),path+': '+size);
 }
});
test('both preview pages use readable ball-carrier strips, not tiny renderer labels',()=>{
 for(const prefix of ['career','match']){
  assert(read(prefix+'-preview.html').includes('id="ball-carrier"'));
  const js=read('src/'+prefix+'-preview.mjs');assert(js.includes('pitch.showLabels=false'));assert(js.includes("displayPlayerName(carrier.name)+' ('+carrier.role+')'"));
 }
 assert(read('src/vendor/match-sim/dist/pitch.js').includes('this.showLabels = true'));
});

test('club, gallery and both preview pages share the normal sans-serif direction',()=>{
 const typography=read('src/typography.css');
 const preview=read('src/match-preview.css');
 assert(typography.includes("--face: 'Utendo';"));
 for(const css of [typography,preview]){assert(!/font-family:\s*Anton/.test(css));assert(!css.includes('Anton-Regular.woff2'));}
 assert(!read('index.html').includes('Anton-Regular.woff2'));
 assert(!read('sw.js').includes('Anton-Regular.woff2'));
 const version=read('sw.js').match(/const VERSION = '(\d+)'/)?.[1];
 assert(version);
 assert(read('index.html').includes('name="bitballerz-version" content="'+version+'"'));
 for(const path of ['index.html','gallery.html','career-preview.html','match-preview.html'])assert(read(path).includes('typography.css?v='+version));
});

test('shop does not display pack odds or advertised rarity chances',()=>{const js=read('src/career-preview.mjs');assert(!/packChance|packOddsTable|id="pack-odds"|rare or better/.test(js));});

test('pitch name tags use neutral black and white instead of team colours',()=>{
 const js=read('src/vendor/match-sim/dist/pitch.js');
 const tag=js.slice(js.indexOf('function drawPlayerTag('),js.indexOf('export class Pitch'));
 assert(tag.includes("ctx.fillStyle = '#000000'"));
 assert(tag.includes("ctx.fillStyle = '#ffffff'"));
 assert(!/tag\.(mine|colour|ink)/.test(tag));
});


test('rewards live inside shop and match gold is claimed directly on home',()=>{
 const html=read('career-preview.html'),js=read('src/career-preview.mjs');
 assert(!html.includes('data-tab="rewards"'));assert(html.includes('id="claim-gold"'));assert(html.includes('id="pending-gold"'));
 assert(!html.includes('id="promotion-splash"'));assert(!html.includes('id="reward-count"'));
 assert(js.includes('data-shop-tab="rewards"'));assert(js.includes('shopNavigation("rewards")'));
 const rewards=js.slice(js.indexOf('function renderRewards(){'),js.indexOf('function renderShop(){'));
 assert(!rewards.includes('Match earnings'));assert(!rewards.includes("command('claim-gold'"));
 assert(js.includes("command('claim-gold'"));assert(js.includes("rewards:'shop'"));
});

test('away summary is dismissible and uses settled career stats',()=>{const html=read('career-preview.html'),js=read('src/career-preview.mjs');assert(html.includes('id="away-summary"'));assert(js.includes('visit.inactiveFor(before.at)>=AWAY_MIN_MS'));assert(js.includes('next.pendingMatches'));assert(js.includes("$('away-continue').onclick=closeAwaySummary"));});

test('shared club history still shows all-time leaders on club profiles without the retired Club history page',()=>{const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');assert(!js.includes('Club history'));assert(!js.includes('function renderStats('));assert(js.includes('All-time leaders'));assert(js.includes('function clubHistoryMarkup(history,owned=false,played=0)'));assert(js.includes('clubHistoryMarkup(p.history,false,played)'));assert(!js.includes('xi top scorer'));assert(css.includes('.record-leader'));assert(css.includes('grid-template-columns:minmax(0,1fr) auto'));});

test('promotion remains visible while supply and other standalone rewards are absent from Claim',()=>{const html=read('career-preview.html'),js=read('src/career-preview.mjs');assert(html.includes('id="current-division"'));assert(js.includes('division points earned')||js.includes("r.key==='divisionPoints'"));const claim=js.slice(js.indexOf('function renderRewards(){'),js.indexOf('function renderShop(){'));assert(!claim.includes('supply-countdown'));assert(!claim.includes('claim-supply'));});

test('promotion progress strip opens the full promotion requirements',()=>{assert(read('career-preview.html').includes('class="strip-bar" data-league-open'));assert(read('src/career-preview.mjs').includes("p.requirements.find(r=>r.key==='divisionPoints')"));});

test('world market uses the same full-name player row without source club or league',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),player=read('src/player-design.mjs');
 const row=js.slice(js.indexOf('function item('),js.indexOf('function findPlayer('));
 assert(row.includes('playerMarkup(player,paint,ink)'));assert(!row.includes('sourceClub'));assert(!row.includes('sourceLeague'));
 assert(!player.includes('class="market-origin"'));assert(css.includes('.market-player'));
 assert(css.includes('grid-template-columns:minmax(0,1fr) auto'));
 assert(css.includes('#shop-store .player-entry .player-name{\n white-space:normal;overflow-wrap:anywhere;overflow:visible;text-overflow:clip;'));
});

test('league points have plain wording on home, league and rewards',()=>{const js=read('src/career-preview.mjs');assert(js.includes('Premier League points'));assert(js.includes('match gems'));assert(js.includes('claim gems on home'));});

test('home standings does not repeat the promotion strip and guide uses current requirements',()=>{const js=read('src/career-preview.mjs');const html=read('career-preview.html');assert(!html.includes('id="league-badge"'));assert(html.includes('class="section-head league-summary"'));assert(js.includes("$('league-standing').textContent"));assert(html.includes('id="league-table"'));assert(html.includes('id="league-panel"'));assert(js.includes('setLeagueOpen'));assert(!js.includes('${j.played} / ${j.required} minimum matches'));});

test('store and claim separate purchased offers from earned packs and quests',()=>{
 const js=read('src/career-preview.mjs'),html=read('career-preview.html'),css=read('src/career-preview.css');
 assert(js.includes('>Claim</button>'));assert(js.includes('id="active-objectives"'));assert(js.includes('id="market-section"'));
 assert(!js.includes('data-shop-disclosure="rewards"'));assert(!js.includes('data-shop-disclosure="packs"'));
 assert(js.includes("shopClaimGroups(state)"));assert(js.includes("shopFreePacks(state)"));
 const nav=html.slice(html.indexOf('<nav class="dock"'));
 assert(nav.indexOf('data-tab="home"')<nav.indexOf('data-tab="shop"'));assert(nav.indexOf('data-tab="shop"')<nav.indexOf('data-tab="account"'));
 assert(css.includes('background:#000'));assert(!js.includes('premium signings'));
});

test('v101 shares the thinner black theme and keeps critical mobile controls',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),html=read('career-preview.html');
 assert.match(tokens,/--canvas:\s*#000/);assert.match(tokens,/--edge-width:\s*2px/);
 assert.match(tokens,/--edge:\s*#fff/);assert.match(tokens,/--text-small:\s*13px/);
 assert(js.includes('playerMarkup(p,kit.colour,kit.ink)'));assert(!js.includes('portrait(p,kit.colour,kit.ink)'));
 assert(!js.includes('<div class="segmented manage-style"'));assert(html.includes('id="tactic-menu"'));
 assert(html.includes('id="claim-gold"'));assert(js.includes('data-shop-tab="rewards"'));
 for(const target of ['.player-hero','.league-full','.friend-lineup','.settings-card','.live-player','.objective-card','.team-sheet','.dock-pill'])assert(css.includes(target));
});

test('career navigation occupies the final visible viewport row without duplicate bottom padding',()=>{const html=read('career-preview.html'),css=read('src/career-preview.css');assert(html.includes('window.visualViewport'));assert(html.includes('--career-viewport-height'));assert(css.includes('grid-template-rows:minmax(0,1fr) auto'));assert(css.includes('grid-row:2;'));assert(css.includes('height:var(--career-viewport-height,100dvh)'));assert(css.includes('margin-bottom:var(--space-8)'));});

test('launch gate hides incomplete UI and never replays cached HTML',()=>{for(const path of ['index.html','career-preview.html','match-preview.html','gallery.html']){const html=read(path);assert(html.includes('data-launch="pending"'));assert(html.includes('window.bbLaunch'));assert(html.includes('bb-reveal'));}const sw=read('sw.js');assert(!sw.includes("cache.match('./index.html')"));assert(sw.includes("request.mode === 'navigate'"));assert(read('src/career-preview.mjs').includes('if(!next.pendingMatches)window.bbLaunch?.reveal()'));});


test('Utendo Bold remains the UI font except the thin version label',()=>{
 const css=read('src/typography.css');
 assert(css.includes("--face: 'Utendo';"));assert(css.includes("--face-display: 'Utendo';"));
 assert.equal((css.match(/@font-face\s*\{/g)||[]).length,1);
 assert.match(css,/--weight-thin:\s*700;/);assert.match(css,/--weight-heavy:\s*700;/);
 for(const path of ['src/typography.css','src/career-preview.css','src/style.css','src/match-preview.css','sw.js','src/vendor/match-sim/dist/pitch.js','src/vendor/match-sim/dist/style.css']){
  const content=read(path);assert(!/BarlowCondensed|font-family:\s*system-ui|font-family:\s*Inter|px system-ui|ui-monospace/.test(content),path);
  for(const m of content.matchAll(/font-weight:\s*(\d+)/g))assert(Number(m[1])===700||(path==='src/typography.css'&&Number(m[1])===300&&content.slice(Math.max(0,m.index-110),m.index).includes('body .release-label')),path+' '+m[1]);
 }
 for(const path of ['index.html','career-preview.html','gallery.html','match-preview.html']){
  assert(!read(path).includes('Utendo-Regular.ttf'));assert(read(path).includes('Utendo-Bold.ttf?v='+read('sw.js').match(/const VERSION = '(\d+)'/)[1]));
 }
});
test('v120 dark rounded cards, straight dividers, green gems and flat white text',()=>{
 const css=read('src/typography.css'),career=read('src/career-preview.css'),html=read('career-preview.html'),js=read('src/career-preview.mjs');
 for(const [key,value] of Object.entries({edge:'#fff','edge-strong':'#fff',hairline:'#fff',divider:'#fff','edge-width':'2px','edge-width-strong':'var(--edge-width)','radius-m':'10px','gold':'#00991b','gold-fill':'#00991b','accent':'#00b5f5'}))assert(css.includes('--'+key+': '+value+';'),key);
 assert(css.includes('--separator-width:var(--edge-width)'));
 assert.equal((html.match(/class="gem-face"/g)||[]).length,2);
 assert(js.includes('class="gem-face"'));assert(js.includes('claim gems'));assert(!html.includes('money-bag'));
 assert(career.includes('background:var(--gem-button);color:#fff'));
 const lum=hex=>hex.match(/[a-f0-9]{2}/gi).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
 assert(lum('#00991b')>lum('#008a25'),'normal green is brighter than V194');
 assert(lum('#00c52b')>lum('#00991b'),'claim fill is lighter than the normal green');
 assert(css.includes('--gem-progress-fill: #00c52b;'));
 assert(css.includes('*,*::before,*::after{text-shadow:none!important;-webkit-text-stroke:0!important;}'));
 assert(!career.includes('--gem-ink-shadow'));
 assert(career.includes('background:var(--gem-progress-fill);transform:scaleY(var(--claim-fill));'));
});

test('v120 neutral outlines use one solid divider colour',()=>{
 const tokens=read('src/typography.css');
 assert.match(tokens,/--edge:\s*#fff;/);
 assert.match(tokens,/--edge-strong:\s*#fff;/);
 assert.match(tokens,/--edge-width:\s*2px;/);
 assert.match(tokens,/--edge-width-strong:\s*var\(--edge-width\);/);
 for(const path of ['src/career-preview.css','src/style.css','src/match-preview.css','src/typography.css','src/viewport.css','gallery.html']){
  assert(!/(?:border|outline)(?:-[a-z-]+)?\s*:[^;{}]*\b(?:dashed|dotted)\b/.test(read(path)),path);
 }
});

test('v121 navigation rows share an equal 20px inset and one chevron geometry',()=>{
 const tokens=read('src/typography.css'),career=read('src/career-preview.css'),js=read('src/career-preview.mjs');
 assert(tokens.includes('--row-inset:20px'));assert(tokens.includes('--row-arrow-size:20px'));
 assert(tokens.includes("font-weight: 700 !important"));
 assert(career.includes('.career-app .settings-collapse>summary{padding-inline:0;}'));
 assert(career.includes('padding:0 var(--row-inset)'));
 assert(career.includes('mask:var(--chevron-right) center/contain no-repeat'));
 assert(js.includes('class="ui-chevron"'));assert(!js.includes('&rsaquo;'));
});

test('v122 common control rhythm and balanced icon-label groups',()=>{
 const tokens=read('src/typography.css'),career=read('src/career-preview.css'),club=read('src/style.css');
 assert(tokens.includes('--control-gap:10px;'));
 assert(tokens.includes('--edge-width: 2px;'));assert(tokens.includes('--divider: #fff;'));
 assert(career.includes('.career-app .dock-pill{\n display:flex;flex-direction:column;align-items:center;justify-content:center;'));
 assert(career.includes('.career-app .primary-actions .action{\n display:flex;flex-direction:column;align-items:center;justify-content:center;'));
 assert(club.includes('grid-template-columns:auto minmax(0,max-content)'));
});

test('v123 short fade and only one render-frame delay after font readiness',()=>{
 for(const path of ['index.html','career-preview.html','gallery.html','match-preview.html']){
  const html=read(path);assert(html.includes('bb-reveal .24s ease-out both'));assert(html.includes('bb-reveal .08s ease-out'));
  assert(!html.includes('requestAnimationFrame(()=>requestAnimationFrame'));
  assert(html.includes("document.fonts.load('700 16px Utendo')"));
 }
 assert(read('src/career-preview.mjs').includes('if(!next.pendingMatches)window.bbLaunch?.reveal()'));
});
test('v123 away summary uses a separate foreground-activity clock with a 10-second threshold',()=>{
 const html=read('career-preview.html'),js=read('src/career-preview.mjs');
 const source=html.match(/<script id="away-activity">([\s\S]*?)<\/script>/)[1];
 const key='bb.away.lastActive.v2',storage=new Map();
 let now=100000000,heartbeat;
 const create=()=>{
  const listeners={},events={},window={addEventListener:(n,fn)=>events[n]=fn};
  const document={hidden:false,addEventListener:(n,fn)=>listeners[n]=fn};
  runInNewContext(source,{window,document,Date:{now:()=>now},Number,Math,localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},setInterval:fn=>heartbeat=fn});
  return {visit:window.bbAwayActivity,document,events,listeners};
 };
 storage.set(key,String(now-20*60000));
 const a=create();assert.equal(a.visit.inactiveFor(now-30*60000),20*60000);
 assert.equal(storage.get(key),String(now)); // writes before any server sync
 now+=2000;a.events.pagehide();assert.equal(a.visit.active,false);
 now+=14*60000;const b=create();assert.equal(b.visit.inactiveFor(now-30*60000),14*60000);
 b.document.hidden=true;b.listeners.visibilitychange();
 now+=15*60000;b.document.hidden=false;b.listeners.visibilitychange();
 assert.equal(b.visit.inactiveFor(now-30*60000),15*60000);
 const id=b.visit.id;b.events.pageshow();assert.equal(b.visit.id,id);
 now+=30000;heartbeat();assert.equal(storage.get(key),String(now));
 assert(js.includes('const AWAY_MIN_MS=10000;'));
 assert(js.includes('visit.inactiveFor(before.at)>=AWAY_MIN_MS'));
 assert(js.includes('checkedAwaySession!==visit.id'));
 assert(!js.includes('checkpoint.at-before.at>=60000'));
});

test('v127 symbol-only header and filled green gem counter',()=>{
 const css=read('src/career-preview.css'),html=read('career-preview.html'),tokens=read('src/typography.css');
 assert(tokens.includes('--divider: #fff;'));
 assert(html.includes('<strong id="gold-amount">'));assert(!html.includes('class="wallet-copy"'));
 assert(css.includes('.career-app .currency-cluster .currency strong{\n color:#fff;'));
 assert(css.includes('.career-app .currency-cluster .currency[hidden]{display:none;}'));
 assert(css.includes('.career-app .currency-cluster .currency-gold{background:var(--gem-button);color:#fff;}'));assert(!html.includes('<span class="wordmark">bitballerz.</span>'));assert.equal((html.match(/class="gem-sparkle"/g)||[]).length,2);assert(read('src/career-preview.mjs').includes('class="gem-sparkle"'));
 assert(!/(?:border|outline)(?:-[a-z-]+)?\s*:[^;{}]*var\(--(?:gold(?:-[\w-]+)?|gem(?:-[\w-]+)?|reward-tone|tier-uncommon)\)/.test(css));
});

test('v125 spacing tokens and generous divider clearance',()=>{
 const tokens=read('src/typography.css'),career=read('src/career-preview.css'),club=read('src/style.css');
 assert(tokens.includes('--edge-width: 2px;'));
 assert(tokens.includes('--separator-width:var(--edge-width);'));
 assert(tokens.includes('--divider: #fff;'));
 assert(tokens.includes('--section-gap:22px;'));
 assert(tokens.includes('--divider-clearance:22px;'));
 assert(tokens.includes('--card-gap:14px;'));
 assert(career.includes('padding-block:var(--divider-clearance)'));
 assert(career.includes('.career-app .dock-inner{padding-block:var(--divider-clearance)'));
 assert(club.includes('padding-block:var(--divider-clearance)'));
});

test('v126 white section rules and borderless pitch players',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css');
 assert(tokens.includes('--section-rule:#fff;'));
 assert(tokens.includes('--divider-clearance:22px;'));
 assert(css.includes('border-block:var(--separator-width) solid var(--section-rule)'));
 assert(css.includes('border:0!important;outline:0!important;box-shadow:none!important;'));
 assert(css.includes('.career-app .formation-pitch .formation-player[aria-pressed="true"]'));
});

test('v128 shared deep green accents preserve contrast and pitch colours',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css');
 for(const key of ['gold','gold-mid','gold-deep','gold-fill'])assert(tokens.includes('--'+key+': #00991b;'));
 assert(css.includes('.career-app .currency-cluster .currency-gold #gold-amount{color:#fff;}'));
 assert(css.includes('.career-app .currency-cluster .currency-gold :is(.gem-face,.gem-sparkle){fill:#fff;}'));
 assert(css.includes('background:#10291b;'));
 for(const path of ['src/typography.css','src/career-preview.css','src/style.css','src/match-preview.css','src/career-preview.mjs'])assert(!/#(?:008530|39ff68|22c55e|88e3b3|38db70)\b/i.test(read(path)),path);
});

test('v129 solid fills have no perimeter border, structural lines use the shared token',()=>{
 const tokens=read('src/typography.css'),career=read('src/career-preview.css'),onboarding=read('src/style.css');
 assert(tokens.includes('--separator-width:var(--edge-width);'));
 assert(career.includes('.career-app .currency-cluster .currency-gold{\n border:0;box-shadow:none;'));
 assert(career.includes('.career-app .club-swatch[aria-pressed="true"]::after'));
 assert(onboarding.includes('#game :is(.primary,.play-career):not(:disabled){border:0;box-shadow:none;}'));
});

test('v130 friend cards have no dangling bottom separator and use roomier dividers',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css');
 assert(tokens.includes('--separator-width:var(--edge-width);'));
 assert(tokens.includes('--divider-clearance:22px;'));
 assert(css.includes('#friends-card #friend-rows button.friend-row:last-child{\n border-bottom:0;'));
 assert(css.includes('#friends-card #friend-rows button.friend-row + button.friend-row{\n border-top:var(--separator-width) solid var(--section-rule);'));
});

test('v131 level strip has no decorative divider or progress outline',()=>{
 const html=read('career-preview.html'),css=read('src/career-preview.css');
 assert(!html.includes('class="strip-rule"'));
 assert(!css.includes('.strip-rule'));
 assert(css.includes('grid-template-columns: auto minmax(0, 1fr) auto;'));
 assert(css.includes('#elo-progress{background:var(--inactive-track);outline:0;}'));
 assert(html.includes('aria-label="Progress to the next tier"'));
});

test('v132 mobile shell and dock share one centred width without a desktop frame',()=>{
 const viewport=read('src/viewport.css'),career=read('src/career-preview.css'),preview=read('src/match-preview.css');
 assert(viewport.includes('--phone-width: 430px;'));
 assert(viewport.includes('max-width: var(--phone-width);'));
 assert(viewport.includes('outline: none;'));
 assert(!viewport.includes('@media (min-width:'));
 assert(career.includes('grid-template-columns:minmax(0,var(--phone-width));\n justify-content:center;'));
 assert(career.includes('max-width:var(--phone-width);\n margin-inline:auto;\n padding:0 0 var(--career-bottom-inset);'));
 assert(!preview.includes('scrollbar-width:thin;'));
 assert(!career.includes('(max-height:500px) and (orientation:landscape)'));
});

test('v133 objective cards share centred geometry and visible progress tracks',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),tokens=read('src/typography.css');
 assert(js.includes('class="objective-copy"'));assert(js.includes('class="objective-meta"'));
 assert(tokens.includes('--separator-width:var(--edge-width);'));
 assert(tokens.includes('--progress-track-height:3px;'));
 assert(css.includes('padding:var(--card-pad);\n border:var(--edge-width) solid var(--divider);'));
 assert(css.includes('min-height:var(--control-standard);min-width:0;'));
 assert(css.includes('grid-column:1/-1;display:block;appearance:none;'));
 assert(css.includes('background:var(--progress-track);border-radius:999px;'));
 assert(css.includes('background:var(--gem-button);color:#fff;border:0;box-shadow:none;'));
});

test('v136 preserves page scroll, slides one dock indicator and queues the away summary on return',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 assert(js.includes('pageScrollPositions.set(previous,oldY)'));
 assert(js.includes('pageScrollPositions.get(next)??0'));
 assert(!js.includes("document.querySelector('.phone').scrollTop=0"));
 assert(!js.includes('window.scrollTo(0,0)'));
 assert(js.includes('const AWAY_MIN_MS=10000;'));
 assert(js.includes('visit.inactiveFor(before.at)>=AWAY_MIN_MS'));
 assert(js.includes('showAwaySummary(checkpoint,before)'));
 assert(!js.includes('setTimeout(()=>closeAwaySummary'));
 assert(!js.includes('AWAY_PREVIEW_MS'));
 assert(css.includes('.career-app #away-summary[open]:not(.closing)'));
 assert(css.includes('.career-app #away-summary.closing{box-shadow:none;}'));
 assert(css.includes('.career-app .dock-inner::before'));
 assert(css.includes('transition:transform 280ms'));
 assert(css.includes('translateX(calc(200% + var(--dock-gap) + var(--dock-gap)))'));
});

test('v137 neutral borders and dividers use the identical white 2px design tokens',()=>{
 const tokens=read('src/typography.css'),career=read('src/career-preview.css');
 for(const name of ['edge','edge-strong','hairline','divider'])assert(tokens.includes('--'+name+': #fff;'));
 assert(tokens.includes('--section-rule:#fff;'));
 assert(tokens.includes('--separator-width:var(--edge-width)'));
 assert(tokens.includes('--inactive-track: #787878;'));
 assert(!/border(?:-left|-right|-top|-bottom)?\s*:\s*(?:1|3)px\s+solid\s+var\(--(?:edge|edge-strong|hairline|divider|section-rule)\)/.test(career));
});

test('v138 no blue or grey outline overrides and claim geometry is stable',()=>{
 const css=read('src/career-preview.css');
 for(const path of ['src/career-preview.css','src/style.css','src/match-preview.css','src/typography.css','gallery.html']){
  const s=read(path);
  assert(!/--(?:edge|edge-strong|hairline|divider)\s*:\s*#787878/.test(s),path+' grey override');
  assert(!/(?:border|outline)(?:-[a-z-]+)?\s*:[^;{}]*(?:var\(--accent(?:-[\w-]+)?\)|#00b5f5|#00c9f8|#1752b0)\b/.test(s),path+' blue border');
 }
 assert(css.includes('grid-auto-rows:90px'));
 assert(css.includes('width:100%;min-width:0;height:90px;min-height:90px;max-height:90px;'));
 assert(css.includes('#claim-gold:is(:disabled,:enabled,:hover,:active,.is-full)'));
 assert(css.includes('box-shadow:none;transform:none;animation:none;transition:none;'));
 assert(css.includes('width:96px;min-width:96px;max-width:96px;'));
 assert(css.includes('.career-app .phone{overflow-anchor:none;}'));
});

test('v139 refresh control, borderless green fills and no nested modal frames',()=>{
 const html=read('career-preview.html'),css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),tokens=read('src/typography.css');
 assert(html.includes('id="career-refresh"'));assert(html.includes('class="release-label">v'+JSON.parse(read('package.json')).version+'</span>'));assert(!html.includes('class="brand-mark"'));
 assert(css.includes('font-size:var(--text-version)'));assert(tokens.includes('font-weight:300 !important;'));
 assert(js.includes("$('career-refresh').onclick="));assert(js.includes('const safeToReload=()=>!(busy&&!syncing)&&!lineupWanted&&!queuedCommand'));
 assert(!js.includes('panel.animate([{opacity:.78}'));
 assert(css.includes('.career-app #home .primary-actions>#claim-gold:not(:disabled),'));
 assert(css.includes('border-color:transparent;box-shadow:none;'));
 assert(css.includes('.career-app #pack-moment .pack-contents{border:0;}'));
 assert(css.includes('.career-app #away-summary .away-grid>div{border:0;box-shadow:none;background:var(--stat-surface);}'));
 assert(!css.includes('border-color:#42614d'));
 assert(!js.includes("awayDialog.addEventListener('touchmove'"));
 assert(!js.includes("awayDialog.addEventListener('wheel'"));
 assert(!js.includes('awayTimer='));
 assert(js.includes("&&!awayDialog.open&&page!=='account'&&!APPEARANCE_PAGES.has(page)&&!$('pack-moment').open"));assert(js.includes('version!==appVersion&&safeAutomaticRefresh())location.replace(refreshUrl())'));
});

test('v140 keeps a modest 2px stroke, reduced rounding and no secondary bench outlines',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css');
 for(const [name,val] of [['edge-width','2px'],['edge-width-strong','var(--edge-width)'],['radius-s','8px'],['radius-m','10px'],['radius-l','12px']])assert(tokens.includes('--'+name+': '+val+';'));
 assert(!/\.formation-player\.sheet-dim\{[^}]*outline:var\(--edge-width\)/.test(css));
 assert(css.includes('.career-app .bench-strip .formation-player.sheet-dim{outline:0;box-shadow:none;}'));
 assert(css.includes('outline-offset:calc(0px - var(--edge-width))'));
});

test('v141 compact dark stat tiles and a smaller away heading',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css'),html=read('career-preview.html');
 assert(tokens.includes('--stat-surface: #1b1b1b;'));assert(tokens.includes('--edge-width: 2px;'));
 assert(css.includes('padding:32px 14px 16px;gap:16px;'));assert(css.includes('width:100%;min-width:0;min-height:76px;'));
 assert(css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
 assert(css.includes('#away-summary #away-continue:focus-visible{\n outline:0;'));
 assert(html.includes('id="away-title" tabindex="-1" autofocus'));assert(!html.includes('id="away-continue" class="career-action wide" autofocus'));
});

test('v142 top-centre notification fades quickly without moving layout or being interrupted by sync',()=>{
 const css=read('src/career-preview.css'),js=read('src/career-preview.mjs');
 const toast=css.match(/#career-notice\s*\{([^}]+)\}/)[1];
 assert(toast.includes('position:fixed'));assert(toast.includes('left:50%'));assert(toast.includes('top:calc('));
 assert(toast.includes('bottom:auto'));assert(toast.includes('border:0;outline:0'));assert(toast.includes('pointer-events:none'));
 assert(css.includes('career-notice-in 110ms'));assert(css.includes('career-notice-out 130ms'));
 assert(js.includes('noticeTimer=setTimeout(hideNotice,1000)'));assert(js.includes('else if(!pendingCommand&&noticePersistent)inform'));
});
test('v142 home row geometry is identical and away modal fades only after manual dismissal',()=>{
 const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),html=read('career-preview.html');
 assert(html.includes('id="friends-header"'));assert(html.includes('<span class="section-title">friends</span>'));
 assert(css.includes('button:is(#league-card,#friends-header)'));assert(css.includes('height:60px;min-height:60px;max-height:60px'));
 assert(css.includes('html[data-launch="ready"] .career-app #away-summary[open]{\n border:0;outline:0;box-shadow:none'));
 assert(css.includes('away-panel-in 340ms'));assert(css.includes('away-panel-out 140ms'));
 assert(js.includes("dialog.classList.add('closing')"));assert(js.includes("setTimeout(()=>{if(dialog.open)dialog.close();dialog.classList.remove('closing');},140)"));
 assert(js.includes('const AWAY_MIN_MS=10000;'));assert(!js.includes('setTimeout(()=>closeAwaySummary'));
});

test('v143 launch fades directly from black into an already settled away report',()=>{
 const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),html=read('career-preview.html');
 assert(html.includes('html[data-launch="ready"] body{animation:bb-reveal .24s ease-out both}'));
 assert(css.includes('html[data-launch="ready"] .career-app #away-summary[open] .away-panel{animation:away-panel-in 340ms ease-out both;}'));
 const flush=js.split('function flushAwaySummary(){')[1].split('function updateAwaySummary')[0];
 assert(!flush.includes("dataset.launch!=='ready'"));assert(flush.includes("dataset.launch==='error'"));
 assert(flush.includes('state?.pendingMatches||pendingCommand'));assert(js.includes('const AWAY_MIN_MS=10000;'));
 assert(css.includes('away-panel-out 140ms'));
});

test('v144 league and friends occupy one gapless group with three evenly spaced dividers',()=>{
 const css=read('src/career-preview.css'),html=read('career-preview.html');
 const group=html.split('<div id="home-links">')[1].split('<div class="info-card" id="friends-card">')[0];
 assert(group.includes('id="league-card"'));assert(group.includes('id="friends-header"'));assert(group.includes('id="league-panel"'));
 assert(css.includes('.career-app #home>#home-links{\n display:flex;flex-direction:column;gap:0;'));
 const row=css.split('#home>#home-links>button:is(#league-card,#friends-header){')[1].split('}')[0];
 assert(row.includes('height:60px;min-height:60px;max-height:60px'));assert(row.includes('border:0;border-bottom:var(--separator-width) solid var(--section-rule)'));
 assert(!row.includes('border-top:'));assert(css.includes('#home-links>#league-panel[hidden]{display:none;}'));
});

test('v156 dark shop cards preserve stable surfaces and in-place command locking',()=>{
 const css=read('src/career-preview.css'),js=read('src/career-preview.mjs');
 assert(css.includes('background:#000;color:#fff;--ink:#fff;--muted:#fff;'));
 assert(css.includes('background:var(--gem-button);color:#fff;border:0;outline:0;box-shadow:none;'));
 assert(css.includes('height:44px;min-height:44px;max-height:44px;'));
 assert(css.includes('[data-unavailable]'));
 assert(js.includes('JSON.stringify([groups,stacks,guideStep()?.id??null])'));
 assert(js.includes("if(signature===shopSignature&&root.querySelector('#shop-packs')){syncShopControls();return;}"));
 assert(js.includes('function replaceShopMarkup(markup)'));
 assert(js.includes('button.focus({preventScroll:true})'));
 assert(js.includes('anchor.tile.getBoundingClientRect().top-anchor.a.rect.top'));
 assert(js.includes("const disabled=locked||button.hasAttribute"));
});

test('v146 confirmed reward transition and compact club roster',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 assert(js.includes('beginRewardTransition(body,data);accept(data,claimOrigin)'));
 assert(js.includes('if(rewardTransition){syncShopControls();return;}'));
 assert(js.includes('reconcileShopChildren(root,template.content)'));
 assert(!js.includes('data-shop-disclosure="rewards"'));
 assert(js.includes('aria-label="Top ten reserves"'));
 assert(js.includes('topClubReserves(state.inventory,draftLineup,pickedRole)'));
 assert(css.includes('color:#fff!important;opacity:1!important'));
 assert(css.includes('width:34px;max-width:34px;'));
});

test('claim has current quests plus earned player packs; store contains paid offers only',()=>{
 const js=read('src/career-preview.mjs');
 const claim=js.slice(js.indexOf('function renderRewards(){'),js.indexOf('function renderShop(){'));
 assert(claim.includes('id="active-objectives"'));
 assert(!/groups\.ready|groups\.more|claim-daily|claim-supply/.test(claim));assert(claim.includes('shopClaimPackRows(state)'));
 assert(js.includes('shopFreePacks(state)'));
});

test('v148 waiting screen has no simulation and a clean unmarked tactics board',()=>{
 const js=read('src/career-preview.mjs'),html=read('career-preview.html'),css=read('src/career-preview.css');
 assert(html.includes('id="match-locked"'));
 assert(js.includes('match=next.active?.fixture?createCareerMatch(next.active.fixture):null'));
 assert(!js.includes('id="start-career"'));assert(js.includes('class="formation-player player-card-entry empty-slot'));
 assert(css.includes('.formation-pitch.team-sheet::after{content:none;display:none;}'));
});

test('claim gems stays green filled with white text in every button state',()=>{const css=read('src/career-preview.css');assert(css.includes('#claim-gold:is(:disabled,:enabled,:hover,:active,.is-full){\n background:var(--gem-button);color:#fff;border:0;box-shadow:none;'));assert(css.includes('#claim-gold :is(#claim-status,#pending-gold,.action-icon){color:#fff!important;}'));assert(css.includes('#claim-gold :is(.gem-face,.gem-sparkle){fill:#fff;}'));});

test('away gem earnings use the same green fill and white text as Claim Gems',()=>{const css=read('src/career-preview.css'),html=read('career-preview.html');assert(html.includes('class="away-gold"'));assert(css.includes('.away-grid>.away-gold{background:var(--gem-button);color:#fff;border:0;box-shadow:none;}'));assert(css.includes('.away-grid>.away-gold :is(strong,span){color:#fff!important;}'));});

test('green filled gem surfaces use white ink in their normal and animated states',()=>{const css=read('src/career-preview.css');assert(css.includes('.currency-gold #gold-amount{color:#fff;}'));assert(css.includes('.gem-flight-wallet strong{font-size:var(--text-subtitle);line-height:1.2;color:#fff;'));assert(css.includes('.gem-flight-wallet :is(.gem-face,.gem-sparkle){fill:#fff;stroke:none;}'));assert(css.includes('.league-pyramid-tier.current{background:var(--gem);color:#fff;border-color:transparent;}'));assert(css.includes('.career-friend-result button:not(:disabled){background:var(--gem-button);color:#fff;border-color:transparent;box-shadow:none;}'));});

test('shared vivid green replaces the previous accent throughout first-party UI',()=>{for(const path of ['src/typography.css','src/career-preview.css','src/style.css','src/match-preview.css','src/career-preview.mjs'])assert(!/#(?:00ff45|008438)\b|rgb\(0 (?:255 69|132 56)\b/i.test(read(path)),path);});

test('compact header wallet and animated proxy use the same stable dimensions',()=>{const css=read('src/career-preview.css'),js=read('src/gem-effects.mjs');assert(css.includes('height:36px;min-height:36px;max-height:36px;flex:0 0 96px;'));assert(css.includes('padding:5px 6px;gap:5px;align-items:center;justify-content:center;'));assert(css.includes('width:17px;height:17px;flex:0 0 17px;'));assert(css.includes('width:96px;height:36px;min-height:36px;background:var(--gem-button)'));assert(js.includes('viewportWidth-wr.right'));});

test('store packs and claim objectives have black outlined cards, while player rows are borderless',()=>{const css=read('src/career-preview.css');assert(css.includes('background:#000;color:#fff;--ink:#fff;--muted:#fff;\n border:var(--edge-width) solid var(--divider);'));assert(css.includes('#shop-store .player-line{\n background:transparent;color:#fff;--ink:#fff;--muted:#fff;border:0;border-radius:0;'));assert(css.includes('#shop-store .player-entry :is(.player-name,.player-origin,.market-origin,.player-position,.tile-role,.player-rating){color:#fff;'));assert(!css.includes('background:#fff;color:#000;--ink:#000;--muted:#000;'));});

test('standalone career uses one viewport height and one safe-area reservation',()=>{const html=read('career-preview.html'),css=read('src/career-preview.css');assert(html.includes("navigator.standalone === true"));assert(html.includes('standalone && !keyboard ? Math.max(layout, visible) : visible'));assert(!css.includes('body.career-app:not(.career-keyboard-open){height:100dvh'));assert(css.includes('--dock-bottom:0px'));assert(css.includes('row-gap:0'));assert(css.includes('padding:0 0 var(--career-bottom-inset);margin-block:0'));});
test('league overview has a scrollable full standings table and an always-accessible close header',()=>{const js=read('src/league-overview.mjs'),css=read('src/career-preview.css');assert(js.includes('id="league-modal-table"'));assert(js.includes("['#','club','p','w','d','l','gd','pts']"));assert(css.includes('#league-overview #league-overview-body{display:grid;gap:16px;padding:12px;min-height:0;overflow:auto'));assert(css.includes('.league-overview-inner>header{flex:none;'));});

test('the single league badge displays actual manager level rather than division ordinal',()=>{const html=read('career-preview.html'),js=read('src/career-preview.mjs'),css=read('src/career-preview.css');assert(html.includes('id="manager-level-number"'));assert(!html.includes('id="elo"'));assert(!js.includes("$('elo')"));assert(js.includes("$('manager-level-number').textContent=number(level)"));assert(css.includes('#tier-badge[data-division-tier="6"]{background:var(--gem-button);}'));});
test('compact tactic control and symmetric bottom navigation preserve touch and centering',()=>{const css=read('src/career-preview.css');assert(css.includes('width:84px;min-width:84px;max-width:84px;height:26px;min-height:26px;'));assert(css.includes('height:58px;min-height:58px;max-height:58px'));assert(css.includes('.dock .dock-pill>svg{width:23px;height:23px;'));assert(css.includes('.dock .dock-pill>span{font-size:var(--text-tiny);'));assert(css.includes('position:relative;padding:0 0 var(--career-bottom-inset);margin:0 auto;'));});
test('V199 pack Continue is enabled from first paint and closes immediately; text underlines are removed gamewide',()=>{const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),tokens=read('src/typography.css');assert(!js.includes('skip reveal'));const show=js.slice(js.indexOf('function showPackMoment('),js.indexOf('function hidePackMoment('));assert(show.includes("ok.textContent='continue';ok.disabled=false;"));assert(show.indexOf('ok.disabled=false')<show.indexOf('layer.showModal()'));assert(!js.includes("$('pack-moment-ok').disabled=packRevealing"));assert(js.includes("$('pack-moment-ok').onclick=()=>hidePackMoment();"));assert(js.includes("$('pack-moment').addEventListener('cancel',event=>{event.preventDefault();hidePackMoment();});"));assert(js.includes('function hidePackMoment(){cancelPackTimers();packRun++;'));assert(js.includes('if(run===packRun)fn();'));assert(!show.includes('scrollTop+='));assert(!show.includes('scrollTo('));assert(!/text-decoration:\s*underline/.test(css));assert(tokens.includes('body,body *{text-decoration:none!important;}'));});
test('earned packs and welcome packs appear only on Claim with no More packs disclosure',()=>{const js=read('src/career-preview.mjs'),claim=js.slice(js.indexOf('function renderRewards(){'),js.indexOf('function renderShop(){')),store=js.slice(js.indexOf('function renderShop(){'),js.indexOf('\nconst link='));assert(claim.includes('id="claim-pack-list"'));assert(claim.includes('data-free-pack'));assert(!store.includes('data-free-pack'));assert(!store.includes('More packs'));assert(store.includes('offers.map(o=>'));assert(js.includes("id:'packs',page:'rewards'"));});

test('tactics cards use full names, rating and position in order and only ten reserves',()=>{const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),player=read('src/player-design.mjs'),ui=read('src/career-ui.mjs');const tile=player.slice(player.indexOf('export function packPlayerTile'));assert(tile.indexOf('class="player-name"')<tile.indexOf('class="player-rating"'));assert(tile.indexOf('class="player-rating"')<tile.indexOf('class="tile-role"'));assert(css.includes('background:rgb(0 0 0 / .9)!important'));assert(css.includes('font-family:var(--face)!important;font-weight:var(--weight-bold)!important;'));assert(css.includes('.bench-strip.club-roster{border:0;gap:2px;}'));assert(js.includes('aria-label="Top ten reserves"'));assert(!js.includes('data-roster-starter'));assert(ui.includes('.slice(0,10)'));});

test('navigation handlers only attach to navigation links and buttons, not the body',()=>{const js=read('src/career-preview.mjs');assert(js.includes("querySelectorAll('button[data-page],a[data-page]')"));assert(!js.includes("querySelectorAll('[data-page]').forEach(b=>b.onclick"));assert(js.includes('pageScrollPositions.get(next)??0'));});
test('tactics positions share the bold font; optional long sections remain accessible',()=>{const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),league=read('src/league-overview.mjs');assert(css.includes('font-family:var(--face)!important;font-weight:var(--weight-bold)!important'));assert(!js.includes('statLimit'));assert(league.includes('<details class="league-pyramid" id="league-pyramid-details">'));assert(!league.includes('class="league-current-name"'));assert(js.includes('pyramid.open=pyramidOpen'));});

test('manager badge has one centred number, red low levels and a matching red empty-squad panel',()=>{const html=read('career-preview.html'),js=read('src/career-preview.mjs'),css=read('src/career-preview.css');assert(html.includes('data-low-level="true"'));assert(!html.includes('<small>level</small><strong id="manager-level-number">'));assert(js.includes('badge.dataset.lowLevel=String(level<10)'));assert(css.includes('#tier-badge[data-low-level="true"]{background:#8e1624;}'));assert(css.includes('#tier-badge strong{display:block;font-size:var(--text-header);line-height:1;color:#fff;letter-spacing:0;text-align:center;margin:0;}'));assert(css.includes('gap:10px;background:#8e1624;color:#fff;text-align:center;padding:12px'));assert(css.includes('.match-locked svg{width:32px;height:32px;color:#fff;}'));});

test('home friend list has no enclosing frame and preserves separators between rows',()=>{const css=read('src/career-preview.css');assert(css.includes('#home #friends-card{background:transparent;border:0;border-radius:0;box-shadow:none;padding:0;}'));assert(css.includes('#home #friends-card #friend-rows button.friend-row{background:transparent;border-radius:0;box-shadow:none;}'));assert(css.includes('#friends-card #friend-rows button.friend-row + button.friend-row{\n border-top:var(--separator-width) solid var(--section-rule);'));});

test('black pack cards use exact rarity outlines with readable text and sorted results',()=>{const css=read('src/career-preview.css'),js=read('src/career-preview.mjs');assert(css.includes('background:#000!important;color:#fff'));assert(css.includes('border:var(--edge-width) solid var(--pack-accent)!important'));assert(!css.includes('data-pack-band'));for(const tier of ['base','uncommon','rare','super','diamond'])assert(css.includes('--pack-accent:var(--tier-'+tier+')'));assert(js.includes('players=sortPackPlayers(receipt.players??[])'));assert(!js.includes("cards.scrollTo({top:0,behavior:skip?'auto':'smooth'})"));assert(js.includes('cards.scrollTop=0;'));});

test('neon rarity palette is distinct from functional green and pack cards omit rarity captions',()=>{const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),tokens=read('src/typography.css');for(const [tier,colour] of Object.entries({uncommon:'#39ff14',rare:'#ffe600',super:'#d15cff',diamond:'#00efff'}))assert(tokens.includes('--tier-'+tier+': '+colour+';'));assert(!js.includes('class="pack-rarity"'));assert(!css.includes('.pack-rarity'));assert(css.includes('--pack-accent:var(--tier-base);'));assert(css.includes('.player-card-entry.rarity-uncommon{--pack-accent:var(--tier-uncommon);}'));});

test('pack opening has a pure black frameless surface and readable consistent player typography',()=>{const css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),html=read('career-preview.html');assert(css.includes('background:#000;border:0;border-radius:0;box-shadow:none;padding:0;'));assert(!css.includes('.pack-contents{position:relative;background:#202020'));assert(css.includes('grid-template-rows:48px minmax(42px,auto) auto auto;'));assert(css.includes('white-space:normal;overflow:visible;overflow-wrap:anywhere;text-overflow:clip;'));assert(css.includes('font-family:var(--face)!important;font-weight:var(--weight-bold)!important;'));assert(js.includes('packPlayerTile(player,paint.colour,paint.ink,playerPosition(player))'));const dots=html.slice(html.indexOf('<div id="pack-anticipation"'),html.indexOf('<div class="pack-reveal"'));assert(!html.includes('fill-rule="evenodd" d="M17 7h30l5 5v40'),'pack icon removed');assert(dots.includes('<svg class="pack-dot-pattern" viewBox="0 0 48 48" width="48" height="48" fill="currentColor" focusable="false">'));assert.equal((dots.match(/<circle /g)||[]).length,13);assert(!/<path|<rect|<polygon/.test(dots),'dots only');assert(css.includes('#pack-anticipation{display:grid;place-items:center;position:absolute;inset:0;color:#444;pointer-events:none;}'));});

test('pack cards are narrower and match the tactics order with a larger shirt and bold typography',()=>{const css=read('src/career-preview.css'),pack=css.slice(css.indexOf('/* V170: slim neon cards'));assert(pack.includes('grid-template-columns:repeat(3,minmax(0,96px))'));assert(pack.includes('grid-template-columns:repeat(3,minmax(0,82px))'));assert(pack.includes('width:48px;height:48px;'));assert(pack.includes('font-size:var(--text-display);font-weight:var(--weight-heavy);'));assert(pack.includes('font-size:var(--text-subtitle);font-weight:var(--weight-bold);'));assert(pack.includes('font-family:var(--face)!important;font-weight:var(--weight-bold)!important;'));assert(!pack.includes('font-weight:normal'));});

test('V198 dedicated visual kit and badge creators preserve account identity and saving',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),player=read('src/player-design.mjs');
 const account=js.slice(js.indexOf('function renderSettings()'),js.indexOf('const APPEARANCE_FIELDS'));
 const editor=js.slice(js.indexOf('async function renderAppearance('),js.indexOf('// Same three-letter code'));
 assert(account.includes('id="open-kit-creator"'));assert(account.includes('id="open-badge-creator"'));
 assert(account.includes("changePage('kit-creator')"));assert(account.includes("changePage('badge-creator')"));
 assert(!account.includes('account settings'));assert(!account.includes('<details'));
 assert(!account.includes('<select'));assert(!editor.includes('<select'));
 assert(editor.includes('id="settings-save-appearance"'));assert(editor.includes('id="appearance-preview"'));
 assert(editor.includes('data-appearance-choice'));assert(editor.includes('data-appearance-tab'));
 assert(editor.includes("fields=kit?['palette']:['shape','symbol','pattern','palette']"));
 assert(editor.includes('for(const key of changed)badge[key]=edited[key]'));
 assert(editor.includes('patch:{badge}'));assert(editor.includes('applySavedClub(result.account)'));
 assert(js.includes('identityEpoch!==clubIdentityEpoch'));assert(css.includes('.player-kit .player-shirt{background:var(--shirt);background-image:none;}'));
 assert(player.includes('shirtNumberInk(kit.shirt)'));
});

test('tactics and pack player labels and shirt numbers share one bold font',()=>{const css=read('src/career-preview.css'),player=read('src/player-design.mjs');const shared=css.slice(css.indexOf('/* V172: the same bold'));assert(shared.includes('.formation-player :is(.player-name,.player-rating,.tile-role,.kit-number)'));assert(shared.includes('.player-card-entry :is(.player-name,.player-rating,.tile-role,.kit-number){font-family:var(--face)!important;font-weight:var(--weight-bold)!important;}'));assert(!css.includes('font-family:Arial,sans-serif!important;font-weight:normal!important;font-size:var(--text-tiny)'));assert(player.includes('<strong class="tile-role">'));});

test('legacy club appearance links return to the unified editor and decorative navigation icons are filled',()=>{const js=read('src/career-preview.mjs'),game=read('src/game.js'),css=read('src/career-preview.css');assert(game.includes("location.replace('./career-preview.html?page='"));assert(js.includes("'rewards','account','leaderboards'"));assert(js.includes("RETIRED_PAGES=Object.freeze({stats:'account',collection:'account',elo:'account'})"));assert(js.includes("resumePage(params.get('page'))"));assert(js.includes("page!=='account'&&!APPEARANCE_PAGES.has(page)&&!$('pack-moment').open"));assert(css.includes('.dock .dock-tab .dock-pill>svg,.career-app #manage-action .action-icon svg{fill:currentColor;stroke:none;}'));assert(css.includes('.dock .dock-tab .dock-pill{border:0;box-shadow:none;}'));});

test('player display casing is independent of UI lowercase and subtle sparkle is limited to revealed Rare and higher cards',()=>{
 const css=read('src/career-preview.css'),tokens=read('src/typography.css'),js=read('src/career-preview.mjs');
 assert(tokens.includes('.player-name,.live-name,.record-player'));
 assert(tokens.includes('text-transform:none!important;'));
 assert(js.includes('displayPlayerName(carrier.name)'));
 assert(css.includes('.player-card-entry.revealed:is(.rarity-rare,.rarity-super,.rarity-legendary,.rarity-diamond)::before'));
 assert(css.includes('animation:pack-soft-sparkle 7s ease-in-out infinite;'));
 assert(css.includes('50%{opacity:.23;}'));
 assert(css.includes('animation:none;opacity:.12;'));
 assert(css.includes('position:relative;isolation:isolate;overflow:hidden;'));
});


test('every launch error and offline fallback uses the same centred refresh icon and retry text',()=>{
 const icon='M20 10a8 8 0 1 0-2 8.2M20 4v6h-6';
 for(const p of ['index.html','career-preview.html','gallery.html','match-preview.html']){
  const html=read(p);
  assert(html.includes(icon));assert(html.includes('<span>retry</span>'));
  assert(html.includes('#launch-error button svg{width:64px;height:64px;display:block}'));
  assert(!html.includes("box.querySelector('p').textContent=message"));
  assert(html.includes("box.setAttribute('aria-label',message)"));
 }
 const sw=read('sw.js'),game=read('src/game.js'),css=read('src/style.css');
 assert(sw.includes(icon));assert(sw.includes('<span>retry</span>'));assert(!sw.includes('<p>Unable to connect.</p>'));
 assert(game.includes('class="error-retry"'));assert(game.includes(icon));assert(css.includes('.error-retry svg{display:block;width:64px;height:64px;}'));
});


test('all shirt numbers share a white proportionally sized centred treatment',()=>{const css=read('src/career-preview.css');assert(css.includes('container-type:inline-size; --text-kit-number:40cqi;'));assert(css.includes('font-size:var(--text-kit-number)'));assert(css.includes('.career-app .player-kit .kit-number{color:#fff!important;}'));assert(css.includes('top:52%; left:50%; transform:translate(-50%,-50%)'));});

test('packs, starting XI and club reserves use one full-name card layout',()=>{
 const css=read('src/career-preview.css'),last=css.slice(css.indexOf('/* V181: one full-name'));
 assert(last.includes('aspect-ratio:2/3'));
 assert(last.includes('grid-auto-rows:minmax(var(--player-tile-height),auto)'));
 assert(last.includes('width:var(--player-tile-width)!important'));
 assert(last.includes('grid-template-rows:var(--player-tile-kit)'));
 assert(last.includes('overflow:visible;text-overflow:clip;-webkit-line-clamp:unset'));
 assert(last.includes('background:#000!important;border-color:#fff!important'));
 assert(last.includes('background:#000!important;background-image:none!important'));
 assert(last.includes('grid-template-columns:repeat(3,var(--player-tile-width))'));
 assert(last.includes('.career-app #pack-moment.pack-large .pack-reveal,\n.career-app[data-page="squad"] #content .bench-strip.club-roster{'));
 assert(last.includes('--player-tile-width:min(108px,calc((100cqi - 20px) / 3))'));
 assert(last.includes('background:#fff!important;border:0!important;color:#000!important;'));
 assert(last.includes('-webkit-text-fill-color:#fff!important'));
 const js=read('src/career-preview.mjs'),squad=js.slice(js.indexOf('function renderSquad('),js.indexOf('let detailSecond=-1'));
 assert(!squad.includes('data-formation='));
 assert(!squad.includes('>${e(draftFormation)}'));
 assert(squad.includes('aria-label="Starting XI"'));
 assert.equal((squad.match(/id="auto-lineup"/g)||[]).length,1);
 assert(!squad.includes('formation-options'));
 assert(squad.includes('class="career-action auto-xi"'));
 assert(!squad.includes("const strip=$('formation')"));
 assert(squad.includes('formation-player player-card-entry'));
 assert(squad.includes('club-player player-card-entry'));
 assert(squad.includes('tacticsPlayerTile(p,kit.colour,kit.ink,playerPosition(p))'));
 assert(squad.includes("command('set-lineup',{auto:true,startWhenReady:true})"));
 assert(js.includes('openImmediately:true'));assert(!js.includes("baseRange.join("));assert(!js.includes('pack-moment-gain'));
});

test('refresh rotates, always reloads safely and restores the current squad page',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),html=read('career-preview.html');
 const version=read('sw.js').match(/const VERSION = '(\d+)'/)[1],release=JSON.parse(read('package.json')).version;
 assert.equal(release.replaceAll('.',''),version);
 assert(html.includes('class="release-label">v'+release+'</span>'));
 assert(js.includes("refreshButton.querySelector('.release-label').textContent=releaseLabel(appVersion)"));
 assert(js.includes("refreshButton.setAttribute('aria-busy','true')"));
 assert(js.includes('location.replace(refreshUrl())'));
 assert(js.includes("url.searchParams.set('page',page)"));
 assert(js.includes("url.searchParams.set('refresh',String(Date.now()))"));
 assert(js.includes("const resumePage=value=>RETIRED_PAGES[value]??(resumePages.has(value)?value:null);"));
 assert(js.includes("else if(state&&resumePage(params.get('page')))changePage(resumePage(params.get('page')));"));
 assert(js.includes('!(busy&&!syncing)'));
 assert(css.includes('animation:career-refresh-spin .65s linear infinite!important;'));
 assert(css.includes('@keyframes career-refresh-spin{to{transform:rotate(360deg)}}'));
});

test('player displays use the shared vertical card and full-name horizontal row',()=>{
 const js=read('src/career-preview.mjs'),player=read('src/player-design.mjs'),css=read('src/career-preview.css');
 assert(js.includes('playerMarkup(p,kit.colour,kit.ink)'));
 assert(player.includes('return packPlayerTile(player,paint,trim,role||primaryPosition(player));'));
 assert(player.includes('return packPlayerTile(player,paint,trim,role);'));
 assert(css.includes('.career-app .player-entry .player-info .player-name{white-space:normal;overflow-wrap:anywhere;overflow:visible;text-overflow:clip;}'));
});

test('visible UI copy has no bullet or middle-dot separators',()=>{
 for(const path of ['src/career-preview.mjs','src/friend-ui.mjs','src/game.js','src/league-overview.mjs','src/match-preview.mjs','server/objectives.mjs','career-preview.html','index.html','gallery.html','match-preview.html']){
  assert(!/[\u2022\u00b7\u25cf\u25aa]/u.test(read(path)),path);
 }
});

test('vertical cards share a dark rating and position panel with larger white numbers',()=>{
 const css=read('src/career-preview.css'),js=read('src/player-design.mjs'),squad=read('src/career-preview.mjs');
 const tile=js.slice(js.indexOf('export function packPlayerTile'));
 assert(tile.includes('<span class="player-card-meta"><strong class="player-rating">'));
 assert(tile.includes('<strong class="tile-role">${escapeText(role)}</strong></span>'));
 assert(squad.includes('<span class="player-card-meta"><strong class="player-rating"></strong>'));
 assert(css.includes('grid-template-rows:var(--player-tile-kit) minmax(min-content,1fr) auto;'));
 const panel=css.slice(css.indexOf('/* V186: shared'));
 assert(panel.includes('gap:0;background:#171717!important'));
 assert(panel.includes('font-size:var(--text-header);line-height:1;'));
 assert(panel.includes('--text-kit-number:46cqi;'));
 assert(panel.includes('color:#fff!important'));
});

test('V187 compact squad contains no secondary controls or instruction strip',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),html=read('career-preview.html');
 const squad=js.slice(js.indexOf('function renderSquad('),js.indexOf('let detailSecond=-1'));
 for(const unwanted of ['manage-top','manage-status','xi-unit-ratings','manage-style','sheet-bar','sheet-hint','start-career','get-players','setup-actions','open player packs','data-tactic','best xi saved','formation-options'])assert(!squad.includes(unwanted),unwanted);
 assert(squad.includes('class="career-action auto-xi"'));assert(squad.includes('aria-label="Starting XI"'));assert(squad.includes('aria-label="Top ten reserves"'));
 assert(html.includes('id="tactic-menu"'));assert(js.includes("document.querySelectorAll('#tactic-menu [data-tactic]')"));
 const layout=css.slice(css.indexOf('/* V187:'));
 assert(layout.includes('border:0!important;box-shadow:none!important'));
 assert(layout.includes('--player-tile-width:min(72px'));
 assert(layout.includes('--squad-card-height:clamp(76px,calc((var(--career-viewport-height,100dvh) - 200px)'));
 assert(layout.includes('min-height:var(--squad-card-height);height:auto;aspect-ratio:auto;'));
 assert(js.includes("next==='squad'&&previous!=='player-card'?0:"));
 assert(js.includes('startWhenReady:true'));assert(!js.includes('best xi saved'));
 assert(read('server/career-handler.mjs').includes('state.awaitingXI&&body.startWhenReady===true'));
});

test('V188 back navigation is icon only and has a dedicated bottom row',()=>{
 const html=read('career-preview.html'),js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),viewport=read('src/viewport.css');
 const detail=html.slice(html.indexOf('<section id="detail"'),html.indexOf('</section>',html.indexOf('<section id="detail"')));
 assert(!detail.includes('id="back"'));
 const row=html.slice(html.indexOf('id="back-row"'),html.indexOf('class="dock-inner"'));
 assert(row.includes('id="back" class="nav-back"'));assert(row.includes('<svg'));assert(!/>\s*back\s*</i.test(row));
 assert.equal((html.match(/id="back"/g)||[]).length,1);
 assert(js.includes("const ROOT_PAGES=new Set(['home','shop','account'])"));
 assert(js.includes("$('back-row').hidden=button.hidden=!target"));
 assert(js.includes("page==='player-card'?profileBack"));
 assert(!css.includes('.back{position:absolute;top:0;right:0'));
 assert(css.includes('.career-app .dock>#back-row'));
 assert(viewport.includes('width:72px;min-width:72px'));assert(viewport.includes('height:50px;min-height:50px'));
 assert(read('index.html').includes('id="game-back-row"'));assert(!read('src/game.js').includes("header.innerHTML=ib('arrow-left','Back'"));
 assert(!read('src/game.js').includes("primary('backhome'"));
 for(const path of ['career-preview.html','match-preview.html'])assert(read(path).includes('id="focus-back-row"'));
 assert(read('match-preview.html').includes('id="preview-back-row"'));
 assert(read('gallery.html').includes('gallery-back-row'));
});

test('V193 right-aligned white back and no top league divider',()=>{
 const v=read('src/viewport.css'),c=read('src/career-preview.css');
 assert(v.includes('align-items:center;justify-content:flex-end;'));assert(v.includes('background:#fff!important;color:#000!important;border:1px solid #fff!important'));
 assert(c.includes('.career-app #home>#home-links,.career-app #home>#home-links>#league-card{border-top:0!important'));
});

test('V189 retry spins and retries with fresh network navigation',()=>{
 for(const p of ['index.html','career-preview.html','match-preview.html','gallery.html']){const html=read(p);assert(html.includes('animation:retry-spin .65s linear infinite'));assert(html.includes("b.setAttribute('aria-busy','true')"));assert(html.includes('setTimeout(()=>location.replace(url.href),450)'));}
 assert(read('src/style.css').includes('.error-retry[aria-busy="true"] svg'));assert(read('src/game.js').includes('const minimum=new Promise(resolve=>setTimeout(resolve,450))'));assert(read('sw.js').includes('animation:retry-spin .65s linear infinite'));
});


test('V190 blue active dock slides behind transparent tabs and retains reduced-motion support',()=>{
 const css=read('src/career-preview.css');
 assert(!css.includes('.dock-tab[aria-current="true"] .dock-pill{background:#202020;}'));
 const indicator=css.slice(css.indexOf('.career-app .dock-inner::before{'),css.indexOf('.career-app .dock-inner:has('));
 assert(indicator.includes('background:#00c9f8;border:0;'));
 assert(indicator.includes('pointer-events:none;z-index:0'));
 assert(indicator.includes('transition:transform 280ms'));
 assert(css.includes('.dock-tab{position:relative;z-index:1;background:transparent;}'));
 assert(css.includes('.dock-tab[aria-current="true"] .dock-pill :is(svg,span){color:#000;}'));
 assert(css.includes('.dock-tab[aria-current="false"] .dock-pill :is(svg,span){color:#fff;}'));
 assert(css.includes('@media(prefers-reduced-motion:reduce){.career-app .dock-inner::before{transition:none;}}'));
});

test('V191 Best XI is a compact white right-side action after the lineup and before the reserves',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 const squad=js.slice(js.indexOf('function renderSquad('),js.indexOf('let detailSecond=-1'));
 assert(squad.indexOf('aria-label="Starting XI"')<squad.indexOf('id="auto-lineup"'));
 assert(squad.indexOf('id="auto-lineup"')<squad.indexOf('aria-label="Top ten reserves"'));
 assert(css.includes('display:flex;justify-content:flex-end;align-items:center;width:100%;gap:8px;'));
 assert(css.includes('flex:0 0 auto;width:auto;min-width:84px;min-height:44px;'));
 assert(css.includes('background:#fff!important;border:0!important;color:#000!important;'));
 assert(squad.includes("command('set-lineup',{auto:true,startWhenReady:true})"));
});
test('V191 vertical player names have two equal rows, preserve all name components and escape markup',()=>{
 assert.deepEqual(playerNameLines('virgil van dijk'),['Virgil','Van Dijk']);
 assert.deepEqual(playerNameLines('Trent Alexander-Arnold'),['Trent','Alexander-Arnold']);
 assert.deepEqual(playerNameLines('Pelé'),['Pelé','']);
 const tile=packPlayerTile({name:'A & B',ovr:82,position:'CB',number:5},'#ffffff','#000000');
 assert.equal((tile.match(/class="player-name-line"/g)||[]).length,2);
 assert(tile.includes('title="A &amp; B" aria-label="A &amp; B"'));
 assert(tile.includes('&amp; B</span>'));
 const css=read('src/career-preview.css');
 assert(css.includes('grid-template-rows:repeat(2,calc(var(--text-tiny) * 1.08))'));
 assert(css.includes('min(var(--text-tiny),calc(100cqi / var(--name-units,1)))'));
 assert(css.includes('white-space:nowrap;overflow-wrap:normal;word-break:normal;'));
});

test('V194 shared fitted names use one row for wide layouts and two for compact cards',()=>{
 const player={name:'Trent Alexander-Arnold',ovr:84,position:'RB',number:66};
 const card=packPlayerTile(player),wide=playerMarkup(player);
 assert(card.includes(playerNameRows(player.name)));assert(wide.includes(playerNameLine(player.name)));
 assert.equal((card.match(/class="player-name-line"/g)||[]).length,2);
 assert.equal((wide.match(/class="player-name-line"/g)||[]).length,1);
 for(const markup of [card,wide])assert(markup.includes('aria-label="Trent Alexander-Arnold"'));
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css'),preview=read('src/match-preview.mjs');
 for(const use of ['playerNameLine(r.p.name)','playerNameLine(r.player.name)','playerNameLine(x.name)'])assert(js.includes(use),use);
 assert(js.includes('nameCell.innerHTML=playerNameLine(r.p.name)'));
 assert(!js.includes("['.live-name',displayPlayerName(r.p.name)]"));
 assert(preview.includes('playerMarkup(p)'));
 assert(css.includes('.live-player:not(.live-head) .live-name,.record-player,.club-profile-player:not(.club-profile-head) .player-name'));
 assert(css.includes('.career-app :is(.player-name,.live-name,.record-player)>.player-name-line{'));
});

test('V193 claim gems fills upward according to confirmed storage and respects reduced motion',()=>{
 assert.equal(claimFillRatio(0,1000),0);assert.equal(claimFillRatio(250,1000),.25);
 assert.equal(claimFillRatio(1000,1000),1);assert.equal(claimFillRatio(1200,1000),1);
 assert.equal(claimFillRatio(-1,1000),0);assert.equal(claimFillRatio(50,null),0);
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 assert(js.includes("button.style.setProperty('--claim-fill',String(claimFillRatio(amount,state?.goldStorage)))"));
 assert(css.includes('transform:scaleY(var(--claim-fill));transform-origin:bottom center;'));
 assert(css.includes('transition:transform 1100ms'));
 assert(css.includes('prefers-reduced-motion:reduce){.career-app #home .primary-actions>#claim-gold::before{transition:none;}'));
});
test('V199 club menu has only the two visual creator links and keeps white outlines',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 const account=js.slice(js.indexOf('function renderSettings()'),js.indexOf('const APPEARANCE_FIELDS'));
 for(const id of ['open-kit-creator','open-badge-creator'])assert(account.includes(id),id);
 for(const id of ['settings-save-club','settings-save-password','settings-logout','open-collection','open-player-stats','player collection','club history','account settings'])assert(!account.includes(id),id);
 assert.equal((account.match(/class="club-editor-link"/g)||[]).length,2);assert.equal((account.match(/<button/g)||[]).length,2);
 for(const id of ['open-collection','open-player-stats','settings-logout','collection-search','stat-sort'])assert(!js.includes(id),id);
 for(const route of ["collection:'account',rewards","stats:'account',leaderboards","stats:'stats'","collection:'collection'"])assert(!js.includes(route),route);
 const layout=css.slice(css.indexOf('/* V194: one black'),css.indexOf('/* V194: shop names'));
 assert(layout.includes('grid-template-columns:minmax(0,1fr)'));assert(layout.includes('background:#000;color:#fff'));
 assert(layout.includes('border:var(--edge-width) solid #fff'));assert(!/#(?:171717|242424)/.test(layout));
 const save=js.slice(js.indexOf('function applySavedClub('),js.indexOf('function renderSettings()'));
 assert(save.includes('paintClub(state)'));assert(save.includes('Object.assign(team.club,careerPaint(account.badge)[i])'));
 assert(save.includes("squadSignature='';shopSignature='';rewardSignature=''"));assert(save.includes('renderClub()'));
 assert(js.includes("const BACK_TO={'kit-creator':'account','badge-creator':'account'"));
 assert(js.includes("'kit-creator':'account','badge-creator':'account',settings:'account'"));
 assert(js.includes('...APPEARANCE_PAGES'));assert(js.includes('&&!settingsWrite;'));
 assert(css.includes('grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;'));
 assert(css.includes('.creator-choice[aria-pressed="true"]{border-color:var(--accent-light);background:#000;color:#fff;box-shadow:none;}'));
});

test('V194 market names are one fitted white line with position below and no dimming',()=>{
 const p={name:'Trent Alexander-Arnold',position:'RB',ovr:84,number:66};
 const market=playerMarkup(p,'#ffffff','#000000');
 assert.equal((market.match(/class="player-name-line"/g)||[]).length,1);
 assert(market.includes('>Trent Alexander-Arnold</span>'));
 assert(market.indexOf('class="player-name"')<market.indexOf('class="player-position"'));
 assert(market.includes('class="player-position">RB</span>'));
 assert.equal((packPlayerTile(p).match(/class="player-name-line"/g)||[]).length,2);
 const css=read('src/career-preview.css'),shop=css.slice(css.indexOf('/* V194: shop names'));
 assert(shop.includes('grid-template-rows:auto auto'));
 assert(shop.includes('grid-template-rows:auto;'));
 assert(shop.includes('min(var(--text-subtitle),calc(100cqi / var(--name-units,1)))'));
 assert(shop.includes('color:#fff!important;-webkit-text-fill-color:#fff!important;opacity:1!important;'));
 assert(shop.includes('filter:none!important;mix-blend-mode:normal;text-shadow:none!important;'));
 assert(read('src/career-preview.mjs').includes('playerMarkup(player,paint,ink)'));
});

test('V194 horizontal player rows and profiles share white fitted names and positions',()=>{
 const p={name:'João Félix',position:'CF',ovr:80};
 const markup=playerMarkup(p);
 assert(markup.includes('>João Félix</span>'));assert(markup.includes('class="player-position">CF</span>'));
 assert.equal((markup.match(/class="player-name-line"/g)||[]).length,1);
 const css=read('src/career-preview.css'),layout=css.slice(css.indexOf('/* V194: a consistent, fitted single name line'),css.indexOf('/* V193: real stored match-gem progress'));
 assert(layout.includes('grid-template-rows:auto;'));assert(layout.includes('grid-template-rows:auto auto;'));
 assert(layout.includes('.player-info :is(.player-name,.player-name-line,.player-position)'));
 assert(layout.includes('color:#fff!important;-webkit-text-fill-color:#fff!important;opacity:1!important;'));
});

test('V195 shared vivid green and lighter claim fill use the palette tokens without changing movement',()=>{
 const css=read('src/career-preview.css'),tokens=read('src/typography.css');
 assert(tokens.includes('--gold-fill: #00991b;'));
 assert(tokens.includes('--gem-progress-fill: #00c52b;'));
 assert(css.includes('background:var(--gem-progress-fill);transform:scaleY(var(--claim-fill));transform-origin:bottom center;'));
 assert(css.includes('transition:transform 1100ms'));
 assert(!css.includes('--gem-ink-shadow'));
 for(const p of ['src/typography.css','src/career-preview.css','src/style.css','src/match-preview.css','src/career-preview.mjs'])assert(!/#008a25\b|#00bb25\b/i.test(read(p)),p);
});

test('V196 text and generated labels have no shadows or outlines, and gems have no dark edge',()=>{
 const tokens=read('src/typography.css'),career=read('src/career-preview.css');
 assert(tokens.includes('*,*::before,*::after{text-shadow:none!important;-webkit-text-stroke:0!important;}'));
 for(const path of ['src/typography.css','src/career-preview.css','src/style.css','src/match-preview.css','src/viewport.css','index.html','career-preview.html','gallery.html','match-preview.html']){
  const source=read(path);
  for(const m of source.matchAll(/text-shadow\s*:\s*([^;}]+)/g))assert.match(m[1].trim(),/^none(?:\s*!important)?$/,path);
  for(const m of source.matchAll(/(?:-webkit-)?text-stroke\s*:\s*([^;}]+)/g))assert.match(m[1].trim(),/^0(?:px)?(?:\s*!important)?$/,path);
 }
 assert(!/--gem-ink-(?:edge|shadow)/.test(tokens+career));
 assert(career.includes('#claim-gold .action-icon svg{filter:none;}'));
 assert(career.includes('background:var(--gem-progress-fill);transform:scaleY(var(--claim-fill))'));
 assert(tokens.includes('--edge-width: 2px;'));
});

test('V197 kit artwork stays flat and club navigation has consistent chevrons',()=>{
 const css=read('src/career-preview.css');
 assert(css.includes('.career-app :is(.player-kit,.player-shirt,.kit-number){filter:none!important;text-shadow:none!important;-webkit-text-stroke:0!important;}'));
 assert(!css.includes('.account-links .ui-chevron{display:none;}'));
 assert(css.includes('.account-links .ui-chevron{display:block;visibility:visible;opacity:1;filter:none;box-shadow:none;}'));
 assert(css.includes('.player-card-entry[aria-pressed="true"]{\n box-shadow:inset 0 0 0 var(--edge-width-strong) #fff!important;outline:0;'));
 assert(css.includes('background:#00c9f8;border:0;'));
});

test('V198 visual galleries have six spacious choices per page and keep selected options visible on reopen',()=>{
 const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');
 assert(js.includes('const APPEARANCE_PAGE_SIZE=6;'));
 assert(js.includes('items.slice(first,first+APPEARANCE_PAGE_SIZE)'));
 assert(js.includes('optionPages[field]=(optionPages[field]+delta+total)%total'));
 assert(js.includes('for(const key of fields)optionPages[key]=Math.floor(draft[key]/APPEARANCE_PAGE_SIZE)'));
 for(const id of ['appearance-prev','appearance-next','appearance-page-count'])assert(js.includes('id="'+id+'"'));
 assert(css.includes('min-width:44px;min-height:44px;'));
 assert(css.includes('min-height:96px;'));
 assert(css.includes('.account-settings>summary{min-height:58px;}'));
 for(const path of ['index.html','career-preview.html','match-preview.html','gallery.html']){
  const html=read(path);assert(html.includes('bb-reveal .24s ease-out both'));assert(html.includes("document.fonts.load('700 16px Utendo')"));
  assert(html.includes('prefers-reduced-motion:reduce'));
 }
});


test('signup and shared UI icons use a single flat glyph, no dark outlines',()=>{
 const files=["arrow-left","arrow-right","check","close","dice","menu","refresh","search","settings","users","chevron-left","chevron-right"];
 for(const name of files){const svg=read('assets/ui/'+name+'-icon.svg');assert.equal((svg.match(/\bstroke="/g)||[]).length,1,name);assert(!svg.includes('stroke-width="5.6"'),name);assert(!svg.includes('stroke="#fff"'),name);}
 const signup=read('src/game.js'),style=read('src/style.css'),badge=read('src/badges.mjs'),career=read('src/career-preview.css');
 assert(!signup.includes('stroke="#000"'));assert(!badge.includes('paint-order="stroke fill"'));assert(!badge.includes('stroke="#111820"'));assert(!badge.includes('stroke-width="4.2"'));
 assert(style.includes('#game :is(.icon-btn,.home-tile,.menu-pop button,.badge-category) img{filter:invert(1);}'));assert(style.includes('#game .primary:disabled img{filter:invert(1);}'));assert(style.includes('#game .badge-category{background:#000;border:var(--edge-width) solid var(--divider);}'));
 assert(!style.includes('outline: 1px solid #000'));assert(!career.includes('background:#00991b;color:#fff;border:1px solid #000'));assert(!career.includes('background: #00991b; border: 2px solid #000'));
});
