import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('all game screens share the approved semantic typography scale',()=>{
 const css=read('src/typography.css');
 const roles={display:32,title:30,header:24,subheader:20,body:16,subtitle:14,small:13,tiny:12};
 for(const [role,size] of Object.entries(roles))assert(css.includes('--text-'+role+': '+size+'px;'));
 assert.match(css,/text-transform:\s*lowercase/);
 for(const path of ['src/style.css','src/match-preview.css','src/career-preview.css','gallery.html']){
  const sizes=[...read(path).matchAll(/font-size:\s*([^;}]+)/g)].map(m=>m[1].trim());
  assert(sizes.length>0);
  for(const size of sizes)assert(Object.keys(roles).some(role=>size==='var(--text-'+role+')'),path+': '+size);
 }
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
 assert(typography.includes('system-ui'));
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

test('away summary is dismissible and uses settled career stats',()=>{const html=read('career-preview.html'),js=read('src/career-preview.mjs');assert(html.includes('id="away-summary"'));assert(js.includes('checkpoint.played>before.played'));assert(js.includes('next.pendingMatches'));assert(js.includes("awayDialog.addEventListener('touchmove'"));});

test('club history shows all-time leaders with responsive records rather than XI-only top scorer',()=>{const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');assert(js.includes('Club history'));assert(js.includes('All-time leaders'));assert(js.includes('clubHistoryMarkup(state.history,true,stats.played)'));assert(!js.includes('xi top scorer'));assert(css.includes('.record-leader'));assert(css.includes('grid-template-columns:minmax(0,1fr) auto'));assert(css.includes('[data-page="stats"] .phone { overflow-x:hidden; overflow-y:auto; }'));});

test('promotion and supply are visible without exposing pack odds or reward counts',()=>{const html=read('career-preview.html'),js=read('src/career-preview.mjs');assert(html.includes('id="current-division"'));assert(js.includes('division points earned')||js.includes("r.key==='divisionPoints'"));assert(js.includes("'Supply'"));assert(js.includes('supply-countdown'));});

test('promotion progress strip opens the full promotion requirements',()=>{assert(read('career-preview.html').includes('class="strip-bar" data-league-open'));assert(read('src/career-preview.mjs').includes("p.requirements.find(r=>r.key==='divisionPoints')"));});

test('world market labels source leagues and uses compact responsive rows',()=>{const js=read('src/career-preview.mjs'),css=read('src/career-preview.css');assert(read('src/player-design.mjs').includes('market-origin'));assert(js.includes('player-origin'));assert(css.includes('.market-player'));assert(css.includes('grid-template-columns:minmax(0,1fr) auto'));});

test('league points have plain wording on home, league and rewards',()=>{const js=read('src/career-preview.mjs');assert(js.includes('Premier League points'));assert(js.includes('match gold'));assert(js.includes('claim gold on home'));});

test('home standings does not repeat the promotion strip and guide uses current requirements',()=>{const js=read('src/career-preview.mjs');const html=read('career-preview.html');assert(!html.includes('id="league-badge"'));assert(html.includes('class="section-head league-summary"'));assert(js.includes("$('league-standing').textContent"));assert(html.includes('id="league-table"'));assert(html.includes('id="league-panel"'));assert(js.includes('setLeagueOpen'));assert(!js.includes('${j.played} / ${j.required} minimum matches'));});

test('store and claim use concise labels, preserve all offers behind disclosures, and keep a single objective section',()=>{
 const js=read('src/career-preview.mjs'),html=read('career-preview.html'),css=read('src/career-preview.css');
 assert(js.includes('>Claim</button>'));assert(js.includes('id="active-objectives"'));assert(js.includes('id="market-section"'));
 assert(js.includes('data-shop-disclosure="rewards"'));assert(js.includes('data-shop-disclosure="packs"'));
 assert(js.includes("shopClaimGroups(state)"));assert(js.includes("shopFreePacks(state)"));
 const nav=html.slice(html.indexOf('<nav class="dock"'));
 assert(nav.indexOf('data-tab="home"')<nav.indexOf('data-tab="shop"'));assert(nav.indexOf('data-tab="shop"')<nav.indexOf('data-tab="account"'));
 assert(css.includes('background:#000'));assert(!js.includes('premium signings'));
});

test('v101 shares the thinner black theme and keeps critical mobile controls',()=>{
 const tokens=read('src/typography.css'),css=read('src/career-preview.css'),js=read('src/career-preview.mjs'),html=read('career-preview.html');
 assert.match(tokens,/--canvas:\s*#000/);assert.match(tokens,/--edge-width:\s*0\.5px/);
 assert.match(tokens,/--edge:\s*#303030/);assert.match(tokens,/--text-small:\s*13px/);
 assert(js.includes('playerKit(p,kit.colour,kit.ink)'));assert(!js.includes('portrait(p,kit.colour,kit.ink)'));
 assert(js.indexOf('<div class="segmented manage-style"')<js.indexOf('<div class="formation-pitch team-sheet"'));
 assert(html.includes('id="claim-gold"'));assert(js.includes('data-shop-tab="rewards"'));
 for(const target of ['.player-hero','.league-full','.friend-lineup','.settings-card','.live-player','.objective-card','.team-sheet','.dock-pill'])assert(css.includes(target));
});

test('career navigation occupies the final visible viewport row without duplicate bottom padding',()=>{const html=read('career-preview.html'),css=read('src/career-preview.css');assert(html.includes('window.visualViewport'));assert(html.includes('--career-viewport-height'));assert(css.includes('grid-template-rows:minmax(0,1fr) auto'));assert(css.includes('grid-row:2;'));assert(css.includes('height:var(--career-viewport-height,100dvh)'));assert(css.includes('margin-bottom:var(--space-8)'));});

test('launch gate hides incomplete UI and never replays cached HTML',()=>{for(const path of ['index.html','career-preview.html','match-preview.html','gallery.html']){const html=read(path);assert(html.includes('data-launch="pending"'));assert(html.includes('window.bbLaunch'));assert(html.includes('bb-reveal'));}const sw=read('sw.js');assert(!sw.includes("cache.match('./index.html')"));assert(sw.includes("request.mode === 'navigate'"));assert(read('src/career-preview.mjs').includes('if(!next.pendingMatches)window.bbLaunch?.reveal()'));});

test('electric blue and neon gold retain readable action labels and semantic sizing',()=>{
 const css=read('src/typography.css');
 const luminance=hex=>{const rgb=hex.match(/[a-f0-9]{2}/gi).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];};
 const token=name=>css.match(new RegExp('--'+name+':\\s*(#[0-9a-f]{6});','i'))[1];
 assert((luminance(token('accent-button'))+.05)/.05>=4.5);
 assert((luminance(token('accent-button-hover'))+.05)/.05>=4.5);
 assert((luminance(token('gold'))+.05)/.05>=4.5);
 assert((luminance(token('accent'))+.05)/.05>=4.5);
 for(const path of ['src/typography.css','src/style.css','src/career-preview.css'])assert(!/#(?:fb0095|ff4fb8|c400b4|80004d|45002a|e94c9d|ff83c2)\b/i.test(read(path)),path);
 assert(read('src/career-preview.css').includes('--career-bottom-inset:env(safe-area-inset-bottom,0px)'));
 assert(read('src/game.js').includes('if(!launchRedirecting)window.bbLaunch?.reveal()'));
});

test('v118 uses monochrome neutrals and dark hairlines, distinct text weights and bright brand colours',()=>{const css=read('src/typography.css'),career=read('src/career-preview.css'),club=read('src/style.css');for(const key of ['surface','canvas'])assert.match(css,new RegExp('--'+key+':\\s*#000;'));for(const key of ['muted','tier-base'])assert.match(css,new RegExp('--'+key+':\\s*#fff;'));for(const [key,value] of Object.entries({edge:'#303030','edge-strong':'#5a5a5a',hairline:'#242424',divider:'#242424'}))assert.match(css,new RegExp('--'+key+':\\s*'+value+';'));assert.match(css,/--weight-thin:\s*400;/);assert.match(css,/--weight-bold:\s*800;/);assert.match(css,/--weight-heavy:\s*900;/);assert.match(css,/--accent:\s*#00c8ff;/);assert.match(css,/--gold:\s*#fff000;/);assert(career.includes('background:var(--gold);border-color:var(--gold);color:#000;'));assert(club.includes('background:var(--accent-button);border-color:var(--accent-button);color:#000;'));});

test('condensed black display face and subtle outlined squad controls',()=>{const tokens=read('src/typography.css'),career=read('src/career-preview.css'),club=read('src/style.css');assert.match(tokens,/@font-face\s*\{/);assert(tokens.includes('BarlowCondensed-Black.ttf?v=118'));assert(tokens.includes('--face-display:'));assert(tokens.includes('font-weight: 900;'));for(const page of ['index.html','career-preview.html','gallery.html','match-preview.html'])assert(read(page).includes('BarlowCondensed-Black.ttf?v=118'));assert(career.includes('.career-app #manage-action,.career-app .primary-actions .action:not(.claim){background:#000;border:var(--edge-width-strong) solid var(--edge-strong);color:#fff;'));assert(career.includes('font-family:var(--face-display)'));assert(club.includes('font-family:var(--face-display)'));assert(read('sw.js').includes('assets/fonts/BarlowCondensed-Black.ttf'));assert(read('assets/fonts/OFL.txt').includes('SIL OPEN FONT LICENSE'));});

test('v118 uses dark hairline separators and a shared dollar money bag',()=>{const tokens=read('src/typography.css'),career=read('src/career-preview.css'),html=read('career-preview.html'),js=read('src/career-preview.mjs');assert.match(tokens,/--edge-width:\s*0\.5px;/);assert.match(tokens,/--edge-width-strong:\s*0\.75px;/);assert.match(tokens,/--hairline:\s*#242424;/);assert.match(tokens,/--gold:\s*#fff000;/);assert.equal((html.match(/money-bag-shape/g)||[]).length,2);assert(js.includes('money-bag-dollar'));assert(career.includes('.money-bag-dollar'));assert(!html.includes('class="coin-star"'));});
