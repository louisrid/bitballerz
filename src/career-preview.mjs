import {createGemFlight,gemClaimOrigin,claimFillRatio} from './gem-effects.mjs';
import {leagueOverviewMarkup,leagueStandingsMarkup,packRevealTiming} from './league-overview.mjs?v=198';
import {shopClaimGroups,shopFreePacks,shopClaimPackRows} from './shop-ui.mjs?v=198';
import {mountFriendGames} from './friend-ui.mjs?v=198';
import {selectMatchNotice} from './match-notices.mjs?v=113';
import {availableForSlot,replaceSlot,FORMATIONS_ON_PITCH,lastResultSummary,recentForm,collectionMatches,topClubReserves} from './career-ui.mjs?v=161';
import {managerLevel,matchXp} from './manager-elo.mjs';
import {renderBadge,validBadge,PALETTES,PRESETS,careerPaint,SHAPES,SYMBOLS,PATTERNS} from './badges.mjs?v=113';
import {createCareerMatch} from './manager-tactics.mjs';
import {mountMatchFocus} from './match-focus.mjs?v=113';
let matchFocus=null;
import {FORMATIONS,createPitchPlayback,readState,Pitch,SCHEDULE} from './vendor/match-sim/integration/index.mjs';
import {bestFormation,formationScore,compareFormationScores,fitsRole,canField,effectiveOvr,lineupProfile,RECRUITMENT_FOCUSES} from './squad-tools.mjs?v=148';
import {escapeText as e, primaryPosition as playerPosition, rarityClass as colour, playerMarkup, playerKit, attributeBars, tacticsPlayerTile, sortPackPlayers, packPlayerTile, displayPlayerName, playerNameLine} from './player-design.mjs?v=198';
const $=id=>document.getElementById(id);
const appVersion=document.querySelector('meta[name="bitballerz-version"]').content;
const refreshButton=$('career-refresh');
const APPEARANCE_PAGES=new Set(['kit-creator','badge-creator']);
const resumePages=new Set(['home','squad','match','shop','rewards','account','stats','leaderboards','collection','friends-search',...APPEARANCE_PAGES]);
function releaseLabel(version){return /^\d{3}$/.test(version)?'v'+version.split('').join('.'):'v'+version;}
refreshButton.querySelector('.release-label').textContent=releaseLabel(appVersion);
let refreshRequested=false;
const number=n=>Number(n).toLocaleString('en-GB');
const compactNumber=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:1});
const homeNumber=n=>n>=1000000?compactNumber.format(n):number(n);
const levelOf=s=>s?.level?.level??managerLevel(s?.stats).level;
/* One gem treatment everywhere: the header's gem and a tabular number. */
const COIN='<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><path class="gem-face" d="M9.5 3 18 12 9.5 21 1 12Z"/><path class="gem-sparkle" d="M19.5 1 20.6 4.4 24 5.5 20.6 6.6 19.5 10 18.4 6.6 15 5.5 18.4 4.4Z"/></svg>';
const gemFlight=createGemFlight(document,$('gold-amount').closest('.currency'),$('gold-amount'),homeNumber,COIN);
const gold=(n,sign='')=>`<span class="gold-amount">${COIN}<span>${sign}${number(n)}</span><span class="visually-hidden"> gems</span></span>`;
const xpTag=n=>`<span class="elo-amount"><span>+${number(n)}</span> <small>xp</small></span>`;
let statSort='goals',statLimit=20, profilePlayer=null, profileBack='home', profileSlot=null, packFocus='auto';
let draftFormation=null, draftRevision=0;
let ownedProfile=null,savedProfile=null;
let squadSlot=9,benchQuery='',benchLimit=12,collectionFilter={query:'',role:'all',rarity:'all'},collectionLimit=30;
let boardSelection='friends', boardResult=null, boardRequest=0;
const boardCache=new Map(),profileCache=new Map();
let lineupWanted=false,squadSignature='',tagTimer=0,pointerKind='mouse';
let eventCursor=0,suppressEvents=true,goalTimer=0,lastPack=null,crestKey='',matchRecipe='',packSignature='';
const root=$('content');const notice=$('career-notice'),retry=$('retry');

const AWAY_MIN_MS=10000;
let checkedAwaySession=0,queuedAway=null,awayRetry=0;
const awayKey=id=>'bb.away.v1.'+id+(state?.careerResetAt?'.'+state.careerResetAt:'');
function awayCheckpoint(s){return {at:s.serverNow,played:s.stats.played,won:s.stats.won,drawn:s.stats.drawn,lost:s.stats.lost,goals:s.stats.goalsFor,gold:s.matchGoldEarned??0,division:s.division};}
function closeAwaySummary(){
 const dialog=$('away-summary');
 if(!dialog.open||dialog.classList.contains('closing'))return;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();return;}
 dialog.classList.add('closing');
 // The black backdrop remains until the panel has faded out.
 setTimeout(()=>{if(dialog.open)dialog.close();dialog.classList.remove('closing');},140);
}
function showAwaySummary(checkpoint,before){
 const delta=name=>Math.max(0,Number(checkpoint[name])-Number(before[name]||0));
 for(const name of ['played','won','drawn','lost','goals','gold'])$('away-'+name).textContent=number(delta(name));
 $('away-division').textContent=before.division!==checkpoint.division?checkpoint.division:'';
 const dialog=$('away-summary');
 if(!dialog.open){dialog.classList.remove('closing');dialog.showModal();}
}
function flushAwaySummary(){
 clearTimeout(awayRetry);
 if(!queuedAway||document.hidden)return;
 // Stage the settled report while the launch gate is still black, so the home screen cannot flash first.
 if(document.querySelector('dialog[open]')||state?.pendingMatches||pendingCommand||document.documentElement.dataset.launch==='error'){
  awayRetry=setTimeout(flushAwaySummary,400);return;
 }
 const {before,checkpoint}=queuedAway;queuedAway=null;
 showAwaySummary(checkpoint,before);
}
function updateAwaySummary(next){
 const visit=window.bbAwayActivity;
 if(document.hidden||!visit?.active)return;
 visit.touch();
 if(next.pendingMatches||next.awaitingXI)return;
 const checkpoint=awayCheckpoint(next),key=awayKey(next.account.id);
 if(checkedAwaySession!==visit.id){
  checkedAwaySession=visit.id;
  let before=null;try{before=JSON.parse(localStorage.getItem(key)||'null');}catch{}
  if(before&&visit.inactiveFor(before.at)>=AWAY_MIN_MS&&!$('away-summary').open){
   queuedAway={before:queuedAway?.before||before,checkpoint};
  }
 }
 if(queuedAway){queuedAway.checkpoint=checkpoint;flushAwaySummary();}
 try{localStorage.setItem(key,JSON.stringify(checkpoint));}catch{}
}
const awayDialog=$('away-summary');
$('away-continue').onclick=closeAwaySummary;
awayDialog.addEventListener('cancel',event=>{event.preventDefault();closeAwaySummary();});

let clubIdentityEpoch=0;
let state=null,match=null,recipeKey='',page='home',busy=false,frameId=0,clockAnchor=0,performanceAnchor=0,nextSync=0,lastState=null,draftLineup=null,pendingCommand=null;
const friendGames=mountFriendGames({root,getPage:()=>page,getState:()=>state,openPage:next=>changePage(next),notify:inform});
const pitch=new Pitch($('pitch'));pitch.markerSize=13;pitch.showLabels=false;
const advancePitch=createPitchPlayback();
function serverTime(){return state?clockAnchor+Math.max(0,performance.now()-performanceAnchor):Date.now()}
let noticeTimer=0,noticeHideTimer=0,noticePersistent=false;
function hideNotice(){
 clearTimeout(noticeTimer);clearTimeout(noticeHideTimer);noticePersistent=false;
 if(notice.hidden)return;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches){notice.hidden=true;notice.classList.remove('closing');return;}
 notice.classList.add('closing');
 noticeHideTimer=setTimeout(()=>{notice.hidden=true;notice.classList.remove('closing');},130);
}
function inform(text){
 if(!text){hideNotice();return;}
 clearTimeout(noticeTimer);clearTimeout(noticeHideTimer);
 noticePersistent=text.startsWith('Playing ');
 if(notice.textContent!==text)notice.textContent=text;
 notice.classList.remove('closing');notice.hidden=false;
 if(!noticePersistent)noticeTimer=setTimeout(hideNotice,1000);
}
function setError(text){$('error').textContent=text||'';$('error').hidden=!text;retry.hidden=!text;}
function pendingKey(){return `bb.career.pending.${state?.account.id||'unknown'}${state?.careerResetAt?'.'+state.careerResetAt:''}`;}
function rememberCommand(cmd){pendingCommand=cmd;try{if(state)sessionStorage.setItem(pendingKey(),JSON.stringify(cmd))}catch{}}
function clearCommand(){pendingCommand=null;try{if(state)sessionStorage.removeItem(pendingKey())}catch{}}
function restoreCommand(){if(pendingCommand||!state)return;try{const s=sessionStorage.getItem(pendingKey());if(s)pendingCommand=JSON.parse(s)}catch{}}
// Opponent names read as plain club names everywhere ("first team" and
// "reserves" are internal labels for the opposition strength).
const plainClub=name=>typeof name==='string'?name.replace(/ (first team|reserves)$/i,''):name;
function tidyNames(next){
 if(next.active?.fixture?.teams?.[1])next.active.fixture.teams[1].name=plainClub(next.active.fixture.teams[1].name);
 for(const record of next.recent||[])record.opponent=plainClub(record.opponent);
 for(const row of next.leagueTable?.rows||[])if(!row.you)row.name=plainClub(row.name);
 for(const row of Object.values(next.performance?.players||{}))for(const record of row.recent||[])record.opponent=plainClub(record.opponent);
}
function paintClub(snapshot){const paints=careerPaint(snapshot.account.badge);snapshot.active?.fixture?.teams?.forEach((team,i)=>Object.assign(team,paints[i]));}
const clubPaint=(side=0)=>state?.active?.fixture?.teams?.[side]??careerPaint(state?.account?.badge)[side];
function waitingMatch(){
 const waiting=!!state?.awaitingXI,stage=$('fixture-view');
 stage.dataset.waiting=String(waiting);
 $('match-locked').hidden=!waiting;
 $('match-stats-open').disabled=waiting;
 if(waiting){
  $('match-locked-title').textContent=state.inventory.length?'you need a starting xi!':'you need players!';
  $('match-locked-copy').textContent=state.inventory.length?'Build your team in tactics to start playing.':'Open your free packs to build your club.';
  $('match-locked-go').textContent=state.inventory.length?'build your xi':'open packs';
 }
 syncFullscreenControl();
}
function accept(next,claimOrigin=null){tidyNames(next);paintClub(next);const previous=state;
 const reset=!!previous&&next.careerResetAt!==previous.careerResetAt;
 if(reset){clearCommand();queuedCommand=null;lineupWanted=false;draftLineup=null;draftFormation=null;sheetPick=null;queuedAway=null;clearTimeout(awayRetry);checkedAwaySession=0;setError(null);}
 state=next;clockAnchor=next.serverNow;performanceAnchor=performance.now();if(!previous)restoreCommand();
 if(reset){pageScrollPositions.clear();changePage('home');document.querySelector('.phone').scrollTo(0,0);pageScrollPositions.clear();}
 renderBalances(previous,next,claimOrigin);
 if(next.receipt?.type==='pack'){lastPack=next.receipt;showPackMoment(next.receipt);}
 const key=JSON.stringify(next.active?.fixture??null);if(key!==recipeKey){recipeKey=key;clearTag();match=next.active?.fixture?createCareerMatch(next.active.fixture):null;if(match)match.uniformColours=true;if(previous?.active?.slot!==next.active?.slot||!match)lastState=null;detailSecond=-1;eventCursor=0;suppressEvents=true;clearTimeout(goalTimer);$('goal-flash').hidden=true;}
 waitingMatch();
 const ownedById=new Map(state.inventory.map(p=>[p.id,p]));$('xi-rating').textContent=state.awaitingXI?`${state.lineup.filter(Boolean).length}/11 players`:`${Math.floor(state.lineup.reduce((a,id,i)=>a+effectiveOvr(ownedById.get(id),state.roles[i]),0)/11)} ovr`;
 renderClaimButton();
 renderFriends();

 ownedProfile=bestFormation(state.inventory,FORMATIONS,state.formation);savedProfile=formationScore(state.inventory,state.roles,state.lineup);
 renderTactics();renderClub();renderLastResult();renderLeagueCard();renderLeagueOverview();renderGuide();
 if(page==='home'&&!state.awaitingXI&&next.receipt?.type!=='career-start'&&!state.journey.complete&&!guideSeen())openGuide(true);
 updateAwaySummary(next);
 const transition=state.lastDivisionChange||state.lastPromotion;
 if(transition?.to===state.division&&String(transition.id)!==state.seenDivisionChange)seenPromotion=String(transition.id);
 if(!draftLineup||draftRevision!==state.lineupRevision||next.receipt?.type==='lineup'){draftLineup=[...state.lineup];draftFormation=state.formation;draftRevision=state.lineupRevision;}
 if(state.pendingMatches)inform(`Playing ${number(state.pendingMatches)} missed matches…`);
 else if(next.receipt?.type==='career-start'){try{localStorage.setItem(guideKey(),'1');}catch{}inform('');}
 else if(next.receipt?.type==='lineup')inform('');
 else if(next.receipt?.type==='tactics')inform(page==='squad'?'':'Tactics saved');
 else if(next.receipt?.type==='pack-exchange')inform(`Pack exchanged for ${number(next.receipt.gold)} gems`);
 else if(['reward','daily-login','supply'].includes(next.receipt?.type))inform('Reward claimed');
 else if(next.receipt?.type==='match-gold')inform(`${number(next.receipt.gold)} gems claimed`);
 else if(!pendingCommand&&noticePersistent)inform('');
 nextSync=state.pendingMatches?serverTime()+500:Math.min(state.active?state.active.kickoffMs+SCHEDULE.slotMs+300:Infinity,state.shop.nextRefresh+300,serverTime()+15000);
 if(pendingCommand)setError('Tap Retry to finish your last action.');
 if(!previous&&page==='leaderboards')loadBoard(boardSelection);
 else if(page!=='home'&&!root.contains(document.activeElement))renderPage();
 if(!next.pendingMatches)window.bbLaunch?.reveal();
}
async function call(body){if(busy)return false;const identityEpoch=clubIdentityEpoch;const claimOrigin=gemClaimOrigin(document,body);busy=true;syncing=body.action==='sync';setError(null);renderTactics();renderClaimButton();if(body.action!=='sync'&&page!=='home')renderPage();const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),28000);try{
  const res=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:abort.signal,body:JSON.stringify(body)});
  const data=await res.json();if(!res.ok){if(res.status<500&&![408,429].includes(res.status)&&body.action!=='sync')clearCommand();
if(res.status===401){$('club-action').querySelector('span:not(.action-icon)').textContent='create club';showNoClub();window.bbLaunch?.reveal();}throw Object.assign(Error(data.error||'Career unavailable.'),{status:res.status});}
  // Ignore club identity data captured before an appearance or club-details save.
  if(identityEpoch!==clubIdentityEpoch&&state?.account?.id===data.account?.id)data.account={...data.account,club:state.account.club,abbreviation:state.account.abbreviation,badge:state.account.badge};
  if(body.action!=='sync')clearCommand();beginRewardTransition(body,data);accept(data,claimOrigin);return true;
 }catch(error){setError(error.status?error.message:'Connection lost. Try again.');if(document.documentElement.dataset.launch!=='ready'&&error.status!==401)window.bbLaunch?.fail(error.status?error.message:'Connection lost. Try again.');nextSync=serverTime()+(error.status===409&&!pendingCommand?1000:30000);return false;}
 finally{clearTimeout(timeout);busy=false;syncing=false;renderTactics();renderClaimButton();if(page!=='home'&&(body.action!=='sync'||!root.contains(document.activeElement)))renderPage();if(queuedCommand){const next=queuedCommand;queuedCommand=null;setTimeout(next,0);}if(lineupWanted)setTimeout(flushLineup,0);}
}
function sync(){return call({action:'sync',startWhenReady:true,...(seenPromotion?{seenPromotion}:{})})}
function command(action,payload={}){if(page==='rewards'&&rewardTransition)return;if(!state||(state.pendingMatches&&action!=='claim-supply'&&(action!=='claim-gold'||state.supply)))return;if(busy){if(syncing)queuedCommand=()=>command(action,payload);return;}if(pendingCommand){setError('Tap Retry to finish your last action.');return;}const cmd={action,commandId:crypto.randomUUID(),...payload,...(state.careerResetAt?{careerResetAt:state.careerResetAt}:{})};rememberCommand(cmd);return call(cmd);}
let seenPromotion=null;
/* ---------- first-run guidance ----------
   One next step at a time: open welcome player packs, field the best XI,
   then claim match gems. The
   step is highlighted where it happens, explained on the page it opens, and
   listed in full in the guide, which opens once per club and is always
   available from account. */
function guideStep(){
 if(!state)return null;
 const j=state.journey;
 if(state.awaitingXI){
  if(bestFormation(state.inventory,FORMATIONS,state.formation))return {id:'xi',page:'squad',target:'manage-action',action:'build your xi'};
  if(shopFreePacks(state).length)return {id:'packs',page:'rewards',target:'rewards',action:`open packs: ${shopFreePacks(state).reduce((n,p)=>n+p.count,0)} left`};
  return {id:'xi',page:'squad',target:'manage-action',action:'build your xi'};
 }
 if(!j.welcomeClaimed||shopFreePacks(state).some(p=>/^welcome(?:40)?$/.test(p.key))){
  const count=shopFreePacks(state).reduce((sum,p)=>sum+p.count,0);
  if(count)return {id:'packs',page:'rewards',target:'rewards',action:`open packs: ${count} left`};
 }
 if(compareFormationScores(ownedProfile,savedProfile)>0)return {id:'xi',page:'squad',target:'manage-action',action:'pick your best xi'};
 if(state.claimableGold&&j.packsOpened<1)return {id:'gold',page:'home',target:'claim-gold',action:`claim ${number(state.claimableGold)} gems`};
 return null;
}
const GUIDE_HINTS={packs:{page:'rewards',text:'open your packs'},xi:{page:'squad',text:'pick best xi'}};
function guideHint(on){return '';}
function guideHintBox(on){
 const step=guideStep(),hint=step&&GUIDE_HINTS[step.id];
 return hint&&hint.page===on?`<p class="guide-hint" role="note"><strong>next step</strong>${e(hint.text)}</p>`:'';
}
function renderGuide(){
 // In-page highlights belong to the page renderers; only clear home and the dock here.
 document.querySelectorAll('.coach').forEach(el=>{if(!root.contains(el))el.classList.remove('coach');});
 const step=guideStep();if(!step)return;
 const target=step.target==='rewards'?document.querySelector('.dock-tab[data-tab=shop]'):$(step.target);
 target?.classList.add('coach');
}
function coach(selector){const el=root.querySelector(selector);if(el)el.classList.add('coach');}
const guideKey=()=>`bb.guide.${state?.account.id||'none'}${state?.careerResetAt?'.'+state.careerResetAt:''}`;
function guideSeen(){try{return localStorage.getItem(guideKey())==='1';}catch{return false;}}
function openGuide(auto=false){
 const dialog=$('guide');
 if(!state||dialog.open)return;
 const j=state.journey;
 const better=compareFormationScores(ownedProfile,savedProfile)>0;
 const welcomeDone=j.welcomeClaimed&&!shopFreePacks(state).some(p=>/^welcome(?:40)?$/.test(p.key));
 const items=[
  {done:welcomeDone,title:'open your welcome pack',text:'shop then claim.'},
  {done:welcomeDone&&!better,title:'pick your best xi',text:'manage game then best xi.'},
  {done:state.stats.played>0,title:'let the matches play',text:'one match every 3 minutes. claim gems on home.'},
  {done:!j.promotion,title:j.promotion?`reach ${j.promotion.next}`:'reach the Premier League',text:j.promotion?'meet the league targets.':'earn league rewards.'}
 ];
 const current=items.findIndex(item=>!item.done);
 $('guide-title').textContent=auto?'welcome to bitballerz.':'how to play';
 $('guide-intro').textContent=auto?'one match every 3 minutes.':'your next step.';
 $('guide-steps').innerHTML=items.map((item,i)=>`<li class="${item.done?'is-done':i===current?'is-current':''}"><span><strong>${e(item.title)}</strong><small>${e(item.text)}</small></span></li>`).join('');
 const step=guideStep(),go=$('guide-go');
 go.textContent=step?step.action:'back to the match';
 go.onclick=()=>{dialog.close();if(step?.page)changePage(step.page);else changePage('home');};
 $('guide-close').hidden=false;$('guide-close').textContent=step?'later':'close';
 dialog.showModal();
}
function showNoClub(){
 const dialog=$('guide');if(dialog.open)return;
 $('guide-title').textContent='welcome to bitballerz.';
 $('guide-intro').textContent='create a club or log in to play.';
 $('guide-steps').innerHTML='';
 $('guide-go').textContent='create your club or log in';
 $('guide-go').onclick=()=>{location.href='./?club=1';};
 $('guide-close').hidden=true;
 dialog.showModal();
}
// A background sync does not lock the controls: a tap during one is queued.
let syncing=false,queuedCommand=null;
function canChange(){return !!state&&!(busy&&!syncing)&&!state.pendingMatches&&!pendingCommand;}
/* Shared vertical player card, with the complete name, shirt, OVR and position. */
function playerCard(player, paint=clubPaint()) {
 return `<button type="button" class="player-card-entry ${colour(player)}" data-profile="${e(player.id)}" aria-label="View ${e(displayPlayerName(player.name))}, ${e(playerPosition(player))}, ${e(player.ovr)} OVR">${packPlayerTile(player,paint.colour,paint.ink,playerPosition(player))}</button>`;
}
function item(player, action='',market=false) {
 const {colour:paint,ink}=clubPaint();
 const button=`<button type="button" class="player-entry ${colour(player)}" data-profile="${e(player.id)}" aria-label="View ${e(displayPlayerName(player.name))}">${playerMarkup(player,paint,ink)}</button>`;
 return `<div class="player-line${market?' market-player':''}">${button}${action}</div>`;
}
function findPlayer(id){
 return state.inventory.find(p=>p.id===id) ?? state.shop.players.find(p=>p.id===id)
  ?? lastPack?.players.find(p=>p.id===id) ?? state.matchPlayers?.flat().find(p=>p.id===id);
}
function openProfile(id, slot=null){
 const p=findPlayer(id);if(!p)return;
 profilePlayer=p;profileBack=page;profileSlot=slot;changePage('player-card');
}
const DOCK_TABS={home:'home',shop:'shop',packs:'shop',rewards:'shop',account:'account','kit-creator':'account','badge-creator':'account',settings:'account',stats:'account',leaderboards:'home','friends-search':'home',collection:'account','club-profile':'home','friend-match':'home'};
const pageScrollPositions=new Map();
function changePage(next){
 if(next==='league'){if(page!=='home')changePage('home');setLeagueOpen(true,false);return;}
 if(next==='tactics')next='squad';
 if(next==='match'&&state?.awaitingXI)next='squad';
 if(next==='elo')next='stats';
 if(next==='settings')next='account';
 if(next==='packs')next='rewards';
 if(next!=='home'){matchFocus?.close();tacticMenu(false);clearTag();}
 const previous=page,scroller=document.querySelector('.phone'),oldY=scroller.scrollTop;
 if(previous!==next){
  pageScrollPositions.set(previous,oldY);
  rememberShopDisclosures();if(previous==='club-profile'){clubProfileRequest++;clubProfileLoading=false;}
 }
 if(previous==='rewards'&&next!=='rewards')cancelRewardTransition();
 page=next;
 $('home').hidden=next!=='home';
 $('detail').hidden=next==='home';
 document.body.dataset.page=next;
 renderBackNavigation();
 const tab=DOCK_TABS[next]||(['squad','match'].includes(next)?'home':DOCK_TABS[previous])||document.querySelector('.dock-tab[aria-current="true"]')?.dataset.tab||'home';
 document.querySelectorAll('.dock-tab').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));
 if(state)renderGuide();
 if(next==='squad'&&state&&!['player-card','collection','squad'].includes(previous)){
  draftLineup=[...state.lineup];draftFormation=state.formation;draftRevision=state.lineupRevision;squadSlot=9;benchQuery='';benchLimit=12;
 }
 if(next==='match'&&previous!==next)matchRecipe='';
 if(next==='shop'&&previous!==next)shopSignature='';
 if(next==='rewards'&&previous!==next)rewardSignature='';
 if(next==='squad'&&previous!==next){squadSignature='';if(previous!=='player-card'){sheetPick=null;}}
 if(next==='friends-search'&&previous!==next&&state)renderFriendSearch();
 else if(next==='leaderboards'&&previous!==next&&state)loadBoard(boardSelection);
 else if(next==='account'&&previous!==next&&state)renderSettings();
 else if(APPEARANCE_PAGES.has(next)&&previous!==next&&state)renderAppearance(next);
 else if(next!=='home')renderPage();
 if(previous!==next){
  // Restore each screen's own scroll position. New screens start at the top.
  // Shorter screens clamp naturally instead of creating empty scroll space.
  const y=APPEARANCE_PAGES.has(next)||next==='squad'&&previous!=='player-card'?0:(pageScrollPositions.get(next)??0);
  scroller.scrollTop=Math.min(y,Math.max(0,scroller.scrollHeight-scroller.clientHeight));
 }

}
// Live match: the score, minute and possession tick live, and your players
// show overall rating, matches, and goals and assists (career plus this match).
function liveCounts(){
 const goals=new Map(),assists=new Map(),starting=state.active.fixture.teams[0].players||[];
 const idOf=(id,index)=>id??starting[index]?.id;
 for(const ev of match?.events||[])if(ev.kind==='goal'&&ev.team===0&&!ev.ownGoal){
  const scorer=idOf(ev.playerId,ev.player);if(scorer)goals.set(scorer,(goals.get(scorer)||0)+1);
  const helper=ev.assist==null?null:idOf(ev.assistId,ev.assist);if(helper)assists.set(helper,(assists.get(helper)||0)+1);
 }
 return {goals,assists};
}
function liveRows(){
 // A requested XI can differ from the players still on the pitch until a
 // safe substitution. Use the deterministic engine, not the queued squad.
 const active=match?.teams?.[0]?.players??[],{goals,assists}=liveCounts(),perf=state.performance?.players||{};
 const known=new Map([...(state.matchPlayers?.[0]??[]),...state.inventory].map(p=>[p.id,p]));
 return active.map((player,i)=>{
  const id=player.source.id,p={...known.get(id),id,name:player.source.name},role=player.role;
  const c=perf[id]||{},g=goals.get(id)||0,a=assists.get(id)||0;
  return {p,i,role,apps:c.appearances||0,goals:(c.goals||0)+g,assists:(c.assists||0)+a,live:g+a>0};
 });
}
function matchDetails(){
 const [home,away]=state.active.fixture.teams,t=lastState;
 const [x,y]=t?.possession?.ticksByTeam||[0,0],pct=x+y?Math.round(x/(x+y)*100):50;
 const rows=liveRows().map(r=>`<button type="button" class="live-player${r.live?' is-live':''}" data-profile="${e(r.p.id)}" data-live="${r.i}"><span class="live-role">${e(r.role)}</span><span class="live-name" title="${e(displayPlayerName(r.p.name))}" aria-label="${e(displayPlayerName(r.p.name))}">${playerNameLine(r.p.name)}</span><strong class="live-ovr">${e(r.p.ovr??"")}</strong><span data-k="apps">${r.apps}</span><span data-k="goals">${r.goals}</span><span data-k="assists">${r.assists}</span></button>`).join('');
 return `<div class="live-board"><div class="live-team">${e(home.name)}</div><div class="live-score"><strong id="live-score">${t?.score?.[0]??0} : ${t?.score?.[1]??0}</strong><span id="live-minute">${e($('minute').textContent)}</span></div><div class="live-team live-away">${e(away.name)}</div></div>
  <div class="live-poss"><small id="live-poss-home">${pct}%</small><span class="possession"><span class="possession-home" id="live-poss-bar" style="width:${pct}%"></span></span><small id="live-poss-away">${100-pct}%</small></div>
  <div class="live-table"><div class="live-player live-head"><span></span><span class="live-name">your xi</span><span>ovr</span><span>apps</span><span>g</span><span>a</span></div>${rows||'<p class="dim">lineup loading</p>'}</div>`;
}
function updateLive(){
 const t=lastState;if(!t)return;
 const [a,b]=t.possession.ticksByTeam,pct=a+b?Math.round(a/(a+b)*100):50;
 const set=(id,v)=>{const el=$(id);if(el&&el.textContent!==v)el.textContent=v;};
 set('live-score',`${t.score[0]} : ${t.score[1]}`);set('live-minute',$('minute').textContent);set('live-poss-home',pct+'%');set('live-poss-away',(100-pct)+'%');
 const bar=$('live-poss-bar');if(bar)bar.style.width=pct+'%';
 for(const r of liveRows()){
  const row=root.querySelector(`[data-live="${r.i}"]`);if(!row)continue;
  row.dataset.profile=r.p.id;row.classList.toggle('is-live',r.live);
  const nameCell=row.querySelector('.live-name'),fullName=displayPlayerName(r.p.name);
  if(nameCell&&nameCell.title!==fullName){
   nameCell.title=fullName;nameCell.setAttribute('aria-label',fullName);
   nameCell.innerHTML=playerNameLine(r.p.name);
  }
  for(const [selector,value] of [['.live-role',r.role],['.live-ovr',r.p.ovr??''],...['apps','goals','assists'].map(k=>[`[data-k="${k}"]`,r[k]])]){
   const cell=row.querySelector(selector);if(cell&&cell.textContent!==String(value))cell.textContent=value;
  }
 }
}
function renderProfile(){
 const p=findPlayer(profilePlayer.id)??profilePlayer;
 const index=state.matchPlayers?.findIndex(team=>team.some(player=>player.id===p.id));
 const kit=clubPaint(index===1?1:0);
 const stats=state.performance?.players?.[p.id]||{};
 root.innerHTML=`<section class="player-hero ${colour(p)}">${playerMarkup(p,kit.colour,kit.ink)}<span class="player-tier">${e(p.rarity)}</span></section>
  <div class="player-numbers">${[['matches',stats.appearances],['goals',stats.goals],['assists',stats.assists]].map(([label,value])=>`<div><strong>${number(value??0)}</strong><span>${label}</span></div>`).join('')}</div>
  ${profileSlot===null?'':'<button id="replace-player" class="wide career-action">swap player</button>'}`;
 if(profileSlot!==null) $('replace-player').onclick=()=>{
  sheetPick={slot:profileSlot};changePage('squad');
 };
}
function promotionCount(p){return p.requirements.filter(r=>r.value>=r.target).length;}
function promotionProgress(p){return p.requirements.reduce((sum,r)=>sum+Math.min(1,Math.max(0,r.value/r.target)),0);}
function promotionPanel(p){
 const count=promotionCount(p),total=p.requirements.length;
 return `<div class="journey-panel promotion-card"><div class="promotion-current"><small>division</small><strong>${e(state.division)}</strong></div><div class="promotion-next"><small>next</small><strong>${e(p.next)}</strong></div><p class="promotion-summary"><strong>${count} / ${total} targets met</strong> 1 reward pack</p>${p.requirements.map(r=>`<div class="promotion-target ${r.value>=r.target?'met':''}"><div><span>${e(r.label)}</span><strong>${number(r.value)} / ${number(r.target)}</strong></div><progress value="${Math.min(r.value,r.target)}" max="${r.target}" aria-label="${e(r.label)}"></progress></div>`).join('')}<p class="promotion-help">3 pts for a win, 1 pt for a draw</p></div>`;
}
function leaguePointsPanel(m){
 if(!m)return '';
 return `<section class="journey-panel league-points"><strong>${number(m.points)}</strong><small>Premier League points</small></section>`;
}
function updatePromotionStrip(next){
 const progress=$('elo-progress'),p=next.journey?.promotion;
 $('current-division').textContent=next.division;
 progress.hidden=!p;
 if(p){
  const count=promotionCount(p),total=p.requirements.length;
  const points=p.requirements.find(r=>r.key==='divisionPoints');
  progress.max=points?.target??total;progress.value=points?Math.min(points.value,points.target):promotionProgress(p);
  $('tier-next').textContent=`next: ${p.next}`;
  $('tier-count').textContent=points?`${number(points.value)}/${number(points.target)} pts`:`${count}/${total} targets met`;
  progress.setAttribute('aria-label',points?`${points.value} of ${points.target} division points; ${count} of ${total} targets met for ${p.next}`:`${count} of ${total} promotion targets met for ${p.next}`);
 }else if(next.premierMastery?.next){const m=next.premierMastery;progress.hidden=false;progress.max=m.next.target;progress.value=Math.min(m.points,m.next.target);$('tier-next').textContent='league points';$('tier-count').textContent=`${number(m.points)}/${number(m.next.target)} pts`;progress.setAttribute('aria-label','Premier League points progress');}else{$('tier-next').textContent='top tier';$('tier-count').textContent='';}
}
function renderPage(){if(page==='home')return;if(!state){root.innerHTML='<h2>no club yet</h2><p class="dim">Create your club or log in to start your career.</p><a class="club-link career-action" href="./?club=1">create your club or log in</a>';return;}
 const disabled=canChange()?'':' disabled';const owned=new Set(state.inventory.map(p=>p.id));
 if(page==='match'){
  // tick() already updates the live score and possession in place, so only
  // rebuild when the fixture itself changes. Re-rendering on every sync threw
  // away the open Lineups disclosure before its toggle event could fire.
  if(matchRecipe===recipeKey&&root.querySelector('.live-table'))return;
  matchRecipe=recipeKey;
  root.innerHTML=matchDetails();
  return;
 }
 if(page==='player-card'){renderProfile();return;}
 if(page==='squad'){if(squadSignature===squadKey()&&root.querySelector('.formation-pitch'))return;renderSquad(disabled);return;}
 if(page==='collection'){renderCollection();return;}
 if(page==='account'){if(!root.querySelector('.account-identity'))renderSettings();return;}
 if(APPEARANCE_PAGES.has(page)){if(root.querySelector('#appearance-editor')?.dataset.editor!==page)renderAppearance(page);return;}
 if(page==='friends-search'){if(!root.querySelector('#career-friend-query'))renderFriendSearch();return;}
 if(page==='leaderboards'){renderBoard();return;}
 if(page==='club-profile'){renderClubProfile();refreshClubProfile();return;}
 if(page==='friend-match'){friendGames.render();return;}

 if(page==='shop'){renderShop();return;}
 if(page==='rewards'){renderRewards();return;}
 if(page==='stats'){renderStats();return;}
}
// Store and Claim share the same reward artwork and atomic commands.
// Buying requires two taps; claiming uses the existing atomic commands.
let shopSignature='',rewardSignature='',rewardTransition=null;
const rewardTiles='.reward-tile,.store-pack,.objective-card,.market-player';
const reducedRewardMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function cancelRewardTransition(){
 const run=rewardTransition;if(!run)return;rewardTransition=null;clearTimeout(run.timer);run.animation?.cancel();
}
// Start only after the server confirms the claim. Keep the old row in place while gems travel.
function beginRewardTransition(body,next){
 if(page!=='rewards'||rewardTransition||reducedRewardMotion())return;
 const receipt=next.receipt;
 const button=body.action==='claim-reward'&&receipt?.type==='reward'&&receipt.rewardId===body.rewardId
  ?Array.from(root.querySelectorAll('#active-objectives [data-claim]')).find(b=>b.dataset.claim===body.rewardId):null;
 const tile=button?.closest(rewardTiles);if(!tile||typeof tile.animate!=='function')return;
 const key=shopTileKey(tile);
 const run={key,animation:tile.animate([{opacity:1},{opacity:1,offset:.24},{opacity:0}],{duration:950,easing:'ease-in-out',fill:'forwards'}),timer:null};
 rewardTransition=run;
 run.timer=setTimeout(()=>{
  if(rewardTransition!==run)return;
  rewardTransition=null;
  if(page!=='rewards'){run.animation.cancel();return;}
  rewardSignature='';renderRewards();
  const nextTile=Array.from(root.querySelectorAll(rewardTiles)).find(t=>shopTileKey(t)===key);
  run.animation.cancel();
  if(nextTile)nextTile.animate([{opacity:0},{opacity:1}],{duration:360,easing:'ease-out'});
 },980);
}
const shopActions='[data-claim],[data-free-pack],[data-pack],[data-buy],#refresh-store';
function syncShopControls(){
 const locked=!canChange()||Boolean(rewardTransition);
 root.querySelectorAll(shopActions).forEach(button=>{
  const disabled=locked||button.hasAttribute('data-unavailable');if(button.disabled!==disabled)button.disabled=disabled;
 });
}
function shopTileKey(tile){
 const button=tile.querySelector(shopActions);
 return tile.dataset.objectiveKey?'objective:'+tile.dataset.objectiveKey:
  button?(['claim','freePack','pack','buy'].map(key=>button.dataset[key]===undefined?'':key+':'+button.dataset[key]).find(Boolean)||button.id):'';
}
const shopMarkupKeys=new WeakMap();
function shopNodeKey(node){
 if(node.matches(rewardTiles))return 'tile:'+shopTileKey(node);
 if(node.id)return 'id:'+node.id;
 if(node.dataset.shopDisclosure)return 'disclosure:'+node.dataset.shopDisclosure;
 return node.tagName+':'+(node.getAttribute('aria-label')||node.className||'');
}
function shopTileMarkup(tile){
 const copy=tile.cloneNode(true);
 copy.querySelectorAll('button').forEach(b=>b.removeAttribute('disabled'));
 return copy.outerHTML;
}
function markShopTiles(node){
 if(node.matches?.(rewardTiles))shopMarkupKeys.set(node,shopTileMarkup(node));
 node.querySelectorAll?.(rewardTiles).forEach(tile=>shopMarkupKeys.set(tile,shopTileMarkup(tile)));
}
function reconcileShopChildren(parent,desired){
 const remaining=Array.from(parent.children);
 let cursor=parent.firstElementChild;
 for(const target of Array.from(desired.children)){
  const key=shopNodeKey(target),index=remaining.findIndex(n=>n.tagName===target.tagName&&shopNodeKey(n)===key);
  let node=index<0?null:remaining.splice(index,1)[0];
  if(!node){node=target;markShopTiles(node);}
  else if(target.matches(rewardTiles)){
   const signature=shopTileMarkup(target);
   if(shopMarkupKeys.get(node)!==signature){const old=node;node=target;markShopTiles(node);if(cursor===old)cursor=old.nextElementSibling;old.remove();}
  }else if(target.querySelector(rewardTiles)||target.id==='reward-inbox'||target.id==='shop-store'||target.id==='shop-packs'||target.matches('details,.disclosure-rows')){
   for(const attr of Array.from(node.attributes))if(attr.name!=='open'&&!target.hasAttribute(attr.name))node.removeAttribute(attr.name);
   for(const attr of Array.from(target.attributes))if(attr.name!=='open'&&node.getAttribute(attr.name)!==attr.value)node.setAttribute(attr.name,attr.value);
   reconcileShopChildren(node,target);
  }else if(node.outerHTML!==target.outerHTML&&node.id!=='store-countdown'){
   const old=node;node=target;if(cursor===old)cursor=old.nextElementSibling;old.remove();
  }
  if(node!==cursor)parent.insertBefore(node,cursor);
  cursor=node.nextElementSibling;
 }
 for(const node of remaining)node.remove();
}
function replaceShopMarkup(markup){
 const scroller=document.querySelector('.phone'),oldY=scroller.scrollTop,top=scroller.getBoundingClientRect().top;
 const tiles=rewardTiles;
 const anchors=Array.from(root.querySelectorAll(tiles)).map(tile=>({key:shopTileKey(tile),rect:tile.getBoundingClientRect()})).filter(x=>x.key&&x.rect.bottom>top&&x.rect.top<top+scroller.clientHeight);
 const focused=document.activeElement,focusedTile=focused?.closest(tiles);
 const focusKey=focusedTile&&root.contains(focusedTile)?shopTileKey(focusedTile):'';
 const template=document.createElement('template');template.innerHTML=markup;
 reconcileShopChildren(root,template.content);
 const next=Array.from(root.querySelectorAll(tiles));
 const anchor=anchors.map(a=>({a,tile:next.find(t=>shopTileKey(t)===a.key&&t.getClientRects().length)})).find(x=>x.tile);
 let y=oldY;
 if(anchor&&oldY>0)y=scroller.scrollTop+anchor.tile.getBoundingClientRect().top-anchor.a.rect.top;
 scroller.scrollTop=Math.max(0,Math.min(y,scroller.scrollHeight-scroller.clientHeight));
 if(focusKey){const button=next.find(t=>shopTileKey(t)===focusKey)?.querySelector(shopActions);if(button&&!button.disabled)button.focus({preventScroll:true});}
}

const shopDisclosures={market:true};
const opened=key=>shopDisclosures[key]?' open':'';
function rememberShopDisclosures(){
 for(const panel of root.querySelectorAll('details[data-shop-disclosure]')){
  shopDisclosures[panel.dataset.shopDisclosure]=panel.open;
 }
}
const packArtKind=key=>/^squad2?$/.test(key)?'squad':/^(premier|elite2?|standard)$/.test(key)?'premier':/^welcome(?:40)?$/.test(key)?'welcome':'packs';
const REWARD_ART={
 supply:'<path d="M3 8h18v12H3zM3 8l3-4h12l3 4M9 8v4h6V8m-6 8h6"/>',
 daily:'<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-11 5 2 2 4-4"/>',
 promotion:'<path d="M8 4h8v6a4 4 0 0 1-8 0V4ZM8 6H4v2q0 4 4 4m8-6h4v2q0 4-4 4m-4 2v5m-4 1h8"/>',
 welcome:'<path d="M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6C8 6 6 5 6 3.5 6 1 10 2 12 6Zm0 0c4 0 6-1 6-2.5C18 1 14 2 12 6Z"/>',
 squad:'<path d="M6 3h12l1 18H5L6 3Zm4 5-3 2 2 3 1-1v5h4v-5l1 1 2-3-3-2a2 2 0 0 1-4 0Z"/>',
 premier:'<path d="M6 3h12l1 18H5L6 3Zm2 7 2 2 2-3 2 3 2-2-1 5H9l-1-5Z"/>',
 packs:'<path d="M6 3h12l1 18H5L6 3Zm3 9h6m-3-3v6"/>',
 milestone:'<path d="M6 3h12v11l-6 4-6-4V3Zm3 7 2 2 4-4m-3 10v3"/>'
};
function rewardArt(kind){
 return `<span class="reward-art" data-art="${kind}" aria-hidden="true"><svg viewBox="0 0 24 24">${REWARD_ART[kind]??REWARD_ART.milestone}</svg></span>`;
}
function twoTap(button,run){
 if(button.dataset.armed){clearTimeout(button._disarm);delete button.dataset.armed;run();return;}
 root.querySelectorAll('[data-armed]').forEach(b=>{clearTimeout(b._disarm);delete b.dataset.armed;b.innerHTML=b.dataset.label;});
 button.dataset.label=button.innerHTML;button.dataset.armed='1';button.innerHTML=button.dataset.confirm||'tap to confirm';
 button._disarm=setTimeout(()=>{if(button.isConnected&&button.dataset.armed){delete button.dataset.armed;button.innerHTML=button.dataset.label;}},4000);
}
let packTimers=[],packRevealing=false;
function cancelPackTimers(){packTimers.forEach(clearTimeout);packTimers=[];}
function packLater(fn,ms){packTimers.push(setTimeout(fn,ms));}
function finishPackReveal(skip=false){
 cancelPackTimers();packRevealing=false;
 const layer=$('pack-moment'),cards=$('pack-moment-cards');
 layer.classList.remove('pack-opening');layer.classList.toggle('pack-instant',skip);$('pack-anticipation').hidden=true;
 cards.querySelectorAll('.player-card-entry').forEach(card=>{card.classList.add('revealed');card.disabled=false;});
 $('pack-moment-kicker').textContent=`${cards.children.length} players revealed${lastPack?.gold?`, ${number(lastPack.gold)} gems for unavailable players`:''}`;
 $('pack-moment-ok').disabled=false;
 $('pack-moment-ok').textContent='continue';
 if(layer.classList.contains('pack-large'))cards.scrollTo({top:0,behavior:skip?'auto':'smooth'});
 if(layer.open)$('pack-moment-ok').focus({preventScroll:true});
}
function showPackMoment(receipt){
 cancelPackTimers();const layer=$('pack-moment'),cards=$('pack-moment-cards'),players=sortPackPlayers(receipt.players??[]);
 const timing=packRevealTiming(players.length,matchMedia('(prefers-reduced-motion: reduce)').matches);
 $('pack-moment-kicker').textContent='opening pack';
 $('pack-moment-title').textContent=receipt.packName||'pack opened';
 layer.classList.toggle('pack-large',players.length>=20);
 cards.innerHTML=players.map(p=>playerCard(p)).join('');
 cards.scrollTop=0;
 const nodes=[...cards.querySelectorAll('.player-card-entry')];
 packRevealing=timing.end>0;layer.classList.remove('pack-instant');layer.classList.toggle('pack-opening',packRevealing);$('pack-anticipation').hidden=!packRevealing;
 nodes.forEach(card=>{card.disabled=packRevealing;});
 $('pack-moment-ok').textContent='continue';
 $('pack-moment-ok').disabled=packRevealing;
 if(!layer.open)layer.showModal();layer.scrollTop=0;
 if(!packRevealing){finishPackReveal(true);return;}
 packLater(()=>{$('pack-anticipation').hidden=true;layer.classList.remove('pack-opening');$('pack-moment-kicker').textContent=`0 / ${players.length} players`;},timing.start);
 nodes.forEach((card,i)=>packLater(()=>{card.classList.add('revealed');$('pack-moment-kicker').textContent=`${i+1} / ${players.length} players`;if(players.length>=20){const bottom=card.getBoundingClientRect().bottom-cards.getBoundingClientRect().bottom;if(bottom>0)cards.scrollTop+=bottom+8;}},timing.start+i*timing.step));
 packLater(finishPackReveal,timing.end);
}
function hidePackMoment(){cancelPackTimers();packRevealing=false;$('pack-moment').close();lastPack=null;shopSignature='';rewardSignature='';if(page==='shop'||page==='rewards')renderPage();}
function updateStoreCountdown(){const node=$('store-countdown');if(!node||!state)return;const minutes=Math.max(0,Math.ceil((state.shop.nextRefresh-serverTime())/60000));const label=minutes===0?'refreshing':`${Math.floor(minutes/60)}h ${minutes%60}m`;if(node.textContent!==label)node.textContent=label;}
function rewardTile(kind,title,detail,button,extra=''){
 return `<div class="reward-tile reward-${kind}${extra?' '+extra:''}">${rewardArt(kind)}<div class="reward-copy"><strong>${e(String(title).replace(/[\u2022\u00b7]/g,' ').replace(/\s+/g,' ').trim())}</strong><small>${detail}</small></div>${button}</div>`;
}
function shopNavigation(active){return `<h2 class="page-heading">Shop</h2><nav class="shop-navigation" aria-label="Shop sections"><button type="button" data-shop-tab="shop" aria-pressed="${active==='shop'}">Store</button><button type="button" data-shop-tab="rewards" aria-pressed="${active==='rewards'}">Claim</button></nav>`;}
function rewardSummary(r){return [r.packs?`1 pack with ${number(r.playerCount??r.packs*3)} players`:'',r.gold?gold(r.gold):''].filter(Boolean).join(' ');}
function renderRewards(){
 if(rewardTransition){syncShopControls();return;}
 const ready=canChange(),off=ready?'':' disabled';
 const groups=shopClaimGroups(state),stacks=shopClaimPackRows(state);
 const key=JSON.stringify([groups,stacks,guideStep()?.id??null]);
 if(key===rewardSignature&&root.querySelector('#reward-inbox')){syncShopControls();return;}
 rewardSignature=key;
 rememberShopDisclosures();
 const labels={wins:'Wins',goals:'Goals',signings:'Signings'};
 const objectives=groups.objectives.map(o=>{
  const reward=groups.activeRewards[o.rewardId],target=o.next.target,value=Math.min(o.value,target);
  return `<article data-objective-key="${e(o.key)}" class="objective-card${reward?' objective-ready':''}"><div class="objective-copy"><strong>${e(labels[o.key]||o.title)}</strong><small>${rewardSummary(reward||o.next)}</small></div><div class="objective-meta"><strong class="objective-progress">${number(value)} / ${number(target)}</strong>${reward?`<button type="button" class="career-action reward-claim" data-claim="${e(reward.id)}"${off}>claim</button>`:''}</div><progress value="${value}" max="${target}" aria-label="${e(o.title)} progress"></progress></article>`;
 }).join('');
 const freeRow=(s,i)=>rewardTile(packArtKind(s.key),s.name,[`${number(s.playerCount??3)} players`,s.count>1?`${number(s.count)} left`:'free'].filter(Boolean).join(' '),`<button type="button" class="career-action reward-claim" ${i===0?'id="open-free-pack" ':''}data-free-pack="${e(s.key)}"${off}>claim</button>`,'free-pack');
 replaceShopMarkup(`${shopNavigation("rewards")}<div id="reward-inbox">
  ${stacks.length?`<h3 class="page-section-heading">Available packs</h3><section class="reward-section" id="claim-pack-list" aria-label="Earned player packs">${stacks.map(freeRow).join('')}</section>`:''}
  ${objectives?`<h3 class="page-section-heading">Objectives</h3><section class="reward-section" id="active-objectives">${objectives}</section>`:''}
  ${groups.otherRewards.length?`<h3 class="page-section-heading">Earned rewards</h3><section class="reward-section" id="earned-rewards">${groups.otherRewards.map(r=>rewardTile('packs',r.title,rewardSummary(r),`<button type="button" class="career-action reward-claim" data-claim="${e(r.id)}"${off}>claim</button>`)).join('')}</section>`:''}
  ${!objectives?'<p class="dim">No active quests</p>':''}
 </div>`);
 syncShopControls();
 root.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>command('claim-reward',{rewardId:b.dataset.claim,openImmediately:true}));
 root.querySelectorAll('[data-free-pack]').forEach(b=>b.onclick=()=>{if(canChange())command('open-pack',{packKey:b.dataset.freePack,expectedPrice:0,focus:'auto'});});
 if(guideStep()?.id==='packs')coach('#open-free-pack');
}
function renderShop(){
 const owned=new Set(state.inventory.map(p=>p.id)),ready=canChange(),off=ready?'':' disabled';
 const offers=[...new Map((state.packs??[]).map(p=>[p.key,p])).values()];
 const signature=JSON.stringify([state.gold,offers.map(p=>[p.key,p.price,p.odds?.available]),state.shop.slot,state.shop.refreshPrice,state.shop.players.map(p=>[p.id,p.price]),state.inventory.length]);
 if(signature===shopSignature&&root.querySelector('#shop-packs')){syncShopControls();return;}
 shopSignature=signature;
 rememberShopDisclosures();
 const packRows=offers.map(o=>`<article class="store-pack store-${e(o.key)}">${rewardArt(packArtKind(o.key))}<div class="store-pack-copy"><strong>${e(o.name)}</strong><small>${number(o.playerCount??3)} players</small></div><button class="career-action" data-pack="${e(o.key)}" data-confirm="buy ${number(o.price)}"${state.gold<o.price||o.odds?.available===false?' disabled data-unavailable':!ready?' disabled':''} aria-label="Buy ${e(o.name)} for ${number(o.price)} gems">${gold(o.price)}</button></article>`).join('');
 replaceShopMarkup(`${shopNavigation("shop")}
  <div class="store-packs" id="shop-packs">${packRows}</div>
  <details class="shop-disclosure" id="market-section" data-shop-disclosure="market"${opened('market')}><summary><strong>Market</strong><small id="store-countdown"></small></summary>
   ${state.shop.manualRefresh===false?'':`<button id="refresh-store" class="career-action" data-confirm="refresh ${number(state.shop.refreshPrice??100)}"${state.gold<(state.shop.refreshPrice??100)?' disabled data-unavailable':!ready?' disabled':''}>refresh ${gold(state.shop.refreshPrice??100)}</button>`}
   <div class="list store-players" id="shop-store">${[...state.shop.players].filter(p=>!owned.has(p.id)).sort((a,b)=>b.price-a.price||b.ovr-a.ovr||a.id.localeCompare(b.id)).slice(0,5).map(p=>item(p,`<button data-buy="${e(p.id)}" class="career-action" data-confirm="buy ${number(p.price)}"${owned.has(p.id)||state.gold<p.price?' disabled data-unavailable':!ready?' disabled':''} aria-label="Buy ${e(displayPlayerName(p.name))} for ${number(p.price)} gems">${gold(p.price)}</button>`,true)).join('')||'<p class="reward-empty">sold out</p>'}</div>
  </details>`);
 syncShopControls();updateStoreCountdown();
 if($('refresh-store'))$('refresh-store').onclick=event=>{if(canChange())twoTap(event.currentTarget,()=>command('refresh-shop',{shopSlot:state.shop.slot,expectedPrice:state.shop.refreshPrice??100}));};
 root.querySelectorAll('[data-pack]').forEach(b=>b.onclick=()=>{
  if(!canChange())return;const o=state.packs.find(x=>x.key===b.dataset.pack);if(!o)return;
  twoTap(b,()=>command('open-pack',{packKey:o.key,expectedPrice:o.price,paid:true,focus:'auto'}));
 });
 root.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{
  if(!canChange())return;const p=state.shop.players.find(x=>x.id===b.dataset.buy),shopSlot=state.shop.slot;if(!p||owned.has(p.id))return;
  twoTap(b,()=>command('buy-player',{playerId:p.id,shopSlot,expectedPrice:p.price}));
 });
}

const link=(label,attrs)=>`<${attrs.startsWith('href')?'a':'button type="button"'} ${attrs}>${label}<span class="ui-chevron" aria-hidden="true"></span></${attrs.startsWith('href')?'a':'button'}>`;
// Profile: your club, then the settings that matter. No menus.
function renderAccount(){renderSettings();}
async function clubApi(action,payload={}){
 const res=await fetch('/api/club',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,...payload})});
 const data=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(Error(data.error||'Try again.'),{status:res.status});return data;
}
// Account: one stable single-column club menu; appearance edits use dedicated pages.
let settingsRequest=0,settingsWrite=null;
function applySavedClub(account){
 if(!account||state?.account?.id!==account.id)return;
 clubIdentityEpoch++;
 Object.assign(state.account,{club:account.club,abbreviation:account.abbreviation,badge:account.badge});
 paintClub(state);
 if(match)match.teams.forEach((team,i)=>Object.assign(team.club,careerPaint(account.badge)[i]));
 squadSignature='';shopSignature='';rewardSignature='';
 renderClub();renderFriends();renderLeagueCard();renderLeagueOverview();
}
async function renderSettings(){
 const request=++settingsRequest,current=()=>page==='account'&&request===settingsRequest;
 let me=null,loading=true,saving=false;
 const badge=validBadge(state.account.badge)?state.account.badge:PRESETS[0];
 root.innerHTML=`<div class="account-identity"><span class="account-crest" aria-hidden="true">${renderBadge(badge,52)}</span><div><h2>${e(state.account.club)}</h2><p>${e(state.division)} / lvl. ${number(levelOf(state))}</p></div></div>
  <div class="account-links">
   <button type="button" class="club-editor-link" id="open-kit-creator"><span class="club-editor-thumb" id="club-kit-thumb">${appearanceKit(badge,'ST',9)}</span><span>kit creator</span><span class="ui-chevron" aria-hidden="true"></span></button>
   <button type="button" class="club-editor-link" id="open-badge-creator"><span class="club-editor-thumb" id="club-badge-thumb">${renderBadge(badge,38)}</span><span>badge creator</span><span class="ui-chevron" aria-hidden="true"></span></button>
   ${link('player collection','id="open-collection"')}${link('club history','id="open-player-stats"')}
  </div>
  <details class="club-disclosure account-settings"><summary>account settings</summary>
   <section class="settings-card settings-inline" data-setting="club" aria-label="Club details">
    <label for="settings-club">Club name</label>
    <input id="settings-club" class="career-input" maxlength="28" autocomplete="off" value="${e(state.account.club)}" disabled>
    <label for="settings-username">Username</label>
    <input id="settings-username" class="career-input" maxlength="16" autocomplete="username" autocapitalize="none" spellcheck="false" disabled>
    <button type="button" class="career-action wide settings-save" id="settings-save-club" disabled>save details</button>
   </section>
   <section class="settings-card settings-inline" data-setting="password" aria-label="Password">
    <label for="settings-password" id="settings-password-label">New password</label>
    <input id="settings-password" class="career-input" type="password" autocomplete="new-password" maxlength="100" placeholder="at least 6 characters" disabled>
    <button type="button" class="career-action wide settings-save" id="settings-save-password" disabled>set password</button>
   </section>
   <button type="button" class="wide settings-logout" id="settings-logout" data-confirm="tap again to log out">Log out</button>
  </details>
  <p id="settings-message" class="manage-status" role="status" aria-live="polite"></p>`;
 const say=message=>{if(current())$('settings-message').textContent=message;};
 function controls(){
  if(!current())return;
  const disabled=loading||saving||!!settingsWrite||!me;
  root.querySelectorAll('.settings-inline input,.settings-inline button').forEach(b=>b.disabled=disabled);
  $('settings-username').readOnly=!!me?.isOwner;
  $('settings-password-label').textContent=me?.hasPassword?'New password':'Password';
  $('settings-save-password').textContent=me?.hasPassword?'change password':'set password';
 }
 function syncIdentity(){
  if(!current()||!me)return;
  root.querySelector('.account-identity h2').textContent=me.club;
  root.querySelector('.account-crest').innerHTML=renderBadge(me.badge,52);
  $('club-kit-thumb').innerHTML=appearanceKit(me.badge,'ST',9);
  $('club-badge-thumb').innerHTML=renderBadge(me.badge,38);
 }
 async function save(action,payload,kind){
  if(!current()||!me||saving||settingsWrite)return;
  saving=true;controls();say('saving…');
  const pending=clubApi(action,payload);settingsWrite=pending;
  try{
   const result=await pending;
   applySavedClub(result.account);
   if(!current())return;
   me=result.account;
   if(kind==='club'){$('settings-club').value=me.club;$('settings-username').value=me.username;say('Saved.');}
   else{$('settings-password').value='';say('Password saved.');}
   syncIdentity();
  }catch(error){
   if(current())say(error.message||'Could not save. Try again.');
   // Fetch the current revision after a conflict, but retain the user's draft.
   if(error.status===409)try{const latest=(await clubApi('session')).account;if(current()&&latest){me=latest;syncIdentity();}}catch{}
  }finally{
   if(settingsWrite===pending)settingsWrite=null;
   saving=false;if(current())controls();
   if(!busy)sync();
  }
 }
 $('open-kit-creator').onclick=()=>changePage('kit-creator');
 $('open-badge-creator').onclick=()=>changePage('badge-creator');
 $('settings-save-club').onclick=()=>{
  const club=$('settings-club').value.trim().replace(/\s+/g,' '),username=$('settings-username').value.trim().replace(/^@/,'');
  if(club.length<2){say('Use a club name of 2 to 28 characters.');return;}
  if(!/^[A-Za-z0-9_]{3,16}$/.test(username)){say('Use 3 to 16 letters, numbers or underscores.');return;}
  const patch={};if(club!==me.club){patch.club=club;patch.abbreviation=abbreviation(club);}if(!me.isOwner&&username!==me.username)patch.username=username;
  if(!Object.keys(patch).length){say('Nothing to change.');return;}
  save('save',{rev:me.rev,step:4,patch},'club');
 };
 const field=$('settings-password');
 $('settings-save-password').onclick=()=>{const password=field.value;if(password.length<6){say('Choose a password of at least 6 characters.');field.focus();return;}save('set-password',{password},'password');};
 field.onkeydown=event=>{if(event.key==='Enter')$('settings-save-password').click();};
 $('open-collection').onclick=()=>changePage('collection');
 $('open-player-stats').onclick=()=>changePage('stats');
 $('settings-logout').onclick=event=>twoTap(event.currentTarget,async()=>{
  if(settingsWrite)try{await settingsWrite;}catch{}
  try{await clubApi('logout')}catch{}
  try{localStorage.setItem('bb.loggedOut','1');localStorage.removeItem('bb.complete');}catch{}
  location.href='./';
 });
 controls();
 try{
  if(settingsWrite)try{await settingsWrite;}catch{}
  const account=(await clubApi('session')).account;
  if(!current())return;
  me=account;loading=false;
  if(me){$('settings-club').value=me.club;$('settings-username').value=me.username;syncIdentity();}
  else say('Log in to edit your club.');
 }catch(error){if(current()){loading=false;say(error.message||'Could not load club. Reopen this page to retry.');}}
 controls();
}

const APPEARANCE_FIELDS={shape:SHAPES,symbol:SYMBOLS,pattern:PATTERNS,palette:PALETTES};
const APPEARANCE_PAGE_SIZE=6;
const appearanceName=(field,index)=>{const item=APPEARANCE_FIELDS[field][index];return Array.isArray(item)?item[0]:item;};
function appearanceKit(badge,position='ST',number=9){
 const paint=careerPaint(badge)[0];
 return playerKit({position,number},paint.colour,paint.ink,'preview');
}
// Both creators edit the existing account badge schema. The palette is intentionally
// shared by the club crest and actual career kit, including the goalkeeper.
async function renderAppearance(kind){
 const request=++settingsRequest,current=()=>page===kind&&request===settingsRequest;
 const kit=kind==='kit-creator',fields=kit?['palette']:['shape','symbol','pattern','palette'];
 let field=fields[0],me=null,loading=true,saving=false;
 let draft={...(validBadge(state.account.badge)?state.account.badge:PRESETS[0])};
 let baseline={...draft};
 const optionPages=Object.fromEntries(fields.map(k=>[k,Math.floor(draft[k]/APPEARANCE_PAGE_SIZE)]));
 const dirty=()=>fields.filter(k=>draft[k]!==baseline[k]);
 root.innerHTML=`<section id="appearance-editor" data-editor="${kind}" aria-label="${kit?'Kit creator':'Badge creator'}">
  <div class="appearance-title"><h2>${kit?'kit creator':'badge creator'}</h2><button type="button" class="appearance-save" id="settings-save-appearance" disabled>save</button></div>
  <div id="appearance-preview" class="creator-preview" aria-live="polite"></div>
  <p class="creator-caption" id="appearance-caption" aria-live="polite"></p>
  <p class="creator-note">kit and badge share club colours</p>
  <p id="colour-status" class="manage-status" role="status" aria-live="polite"></p>
  <button type="button" id="appearance-retry" class="appearance-save" hidden>try again</button>
  ${kit?'':`<nav class="creator-tabs" aria-label="Badge options">${fields.map(k=>`<button type="button" data-appearance-tab="${k}" aria-pressed="${k===field}">${k==='palette'?'colour':k}</button>`).join('')}</nav>`}
  <div class="creator-choice-bar">
   <h3 class="creator-choice-heading" id="appearance-options-heading">${kit?'choose colour':'choose shape'}</h3>
   <div class="creator-pager" id="appearance-pager" aria-label="More options">
    <button type="button" id="appearance-prev" aria-label="Previous options"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
    <span id="appearance-page-count" aria-live="polite"></span>
    <button type="button" id="appearance-next" aria-label="Next options"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
   </div>
  </div>
  <div id="appearance-options" class="creator-options" role="group" aria-labelledby="appearance-options-heading"></div>
 </section>`;
 const say=message=>{if(current())$('colour-status').textContent=message;};
 function preview(){
  if(!current())return;
  $('appearance-preview').innerHTML=kit?`<div class="creator-kit-preview">${appearanceKit(draft,'ST',9)}<span>outfield</span></div><div class="creator-kit-preview">${appearanceKit(draft,'GK',1)}<span>goalkeeper</span></div>`:`<div class="creator-badge-preview">${renderBadge(draft,120)}</div>`;
  $('appearance-caption').textContent=appearanceName(field,draft[field]);
 }
 function controls(){
  if(!current())return;
  const disabled=loading||saving||!!settingsWrite||!me;
  root.querySelectorAll('[data-appearance-choice],[data-appearance-tab]').forEach(b=>b.disabled=disabled);
  const total=Math.ceil(APPEARANCE_FIELDS[field].length/APPEARANCE_PAGE_SIZE);
  $('appearance-prev').disabled=disabled||total<=1;
  $('appearance-next').disabled=disabled||total<=1;
  $('settings-save-appearance').disabled=disabled||!dirty().length;
  $('settings-save-appearance').textContent=saving?'saving…':'save';
 }
 function drawOptions(){
  if(!current())return;
  $('appearance-options-heading').textContent='choose '+(field==='palette'?'colour':field);
  root.querySelectorAll('[data-appearance-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.appearanceTab===field)));
  const items=APPEARANCE_FIELDS[field],total=Math.ceil(items.length/APPEARANCE_PAGE_SIZE);
  const optionPage=Math.min(total-1,Math.max(0,optionPages[field]??0));
  optionPages[field]=optionPage;
  $('appearance-pager').hidden=total<=1;
  $('appearance-page-count').textContent=(optionPage+1)+' / '+total;
  const first=optionPage*APPEARANCE_PAGE_SIZE;
  $('appearance-options').innerHTML=items.slice(first,first+APPEARANCE_PAGE_SIZE).map((_,offset)=>{
   const i=first+offset,variant={...draft,[field]:i},name=appearanceName(field,i);
   const art=kit?appearanceKit(variant,'ST',9):renderBadge(variant,54);
   return `<button type="button" class="creator-choice" data-appearance-choice="${i}" aria-label="${e(name)}" aria-pressed="${draft[field]===i}"><span class="creator-choice-art">${art}</span><span>${e(name)}</span></button>`;
  }).join('');
  root.querySelectorAll('[data-appearance-choice]').forEach(b=>b.onclick=()=>{
   if(loading||saving||!me||settingsWrite)return;
   const next={...draft,[field]:Number(b.dataset.appearanceChoice)};
   if(!validBadge(next))return;
   draft=next;preview();
   root.querySelectorAll('[data-appearance-choice]').forEach(choice=>choice.setAttribute('aria-pressed',String(Number(choice.dataset.appearanceChoice)===draft[field])));
   controls();say(dirty().length?'unsaved changes':'');
  });
  preview();controls();
 }
 function turnOptions(delta){
  if(loading||saving||!me||settingsWrite)return;
  const total=Math.ceil(APPEARANCE_FIELDS[field].length/APPEARANCE_PAGE_SIZE);
  optionPages[field]=(optionPages[field]+delta+total)%total;drawOptions();
 }
 $('appearance-prev').onclick=()=>turnOptions(-1);
 $('appearance-next').onclick=()=>turnOptions(1);
 root.querySelectorAll('[data-appearance-tab]').forEach(b=>b.onclick=()=>{field=b.dataset.appearanceTab;drawOptions();});
 $('settings-save-appearance').onclick=async()=>{
  if(!current()||loading||saving||!me||settingsWrite||!dirty().length)return;
  const changed=dirty(),edited={...draft};
  saving=true;controls();say('saving…');
  // Read the current revision, then apply only the fields changed on this page.
  // A concurrent badge edit must never be silently overwritten by a kit save.
  const pending=(async()=>{
   const latest=(await clubApi('session')).account;
   if(!latest||latest.id!==me.id)throw Error('Log in again to save your club.');
   const badge={...(validBadge(latest.badge)?latest.badge:PRESETS[0])};
   for(const key of changed)badge[key]=edited[key];
   return clubApi('save',{rev:latest.rev,step:4,patch:{badge}});
  })();
  settingsWrite=pending;
  try{
   const result=await pending;applySavedClub(result.account);
   if(!current())return;
   me=result.account;baseline={...me.badge};draft={...baseline};for(const key of fields)optionPages[key]=Math.floor(draft[key]/APPEARANCE_PAGE_SIZE);drawOptions();say(kit?'saved. kit and club colours updated.':'saved. badge updated.');
  }catch(error){if(current())say(error.message||'Could not save. Try again.');}
  finally{if(settingsWrite===pending)settingsWrite=null;saving=false;if(current())controls();if(!busy)sync();}
 };
 async function load(){
  loading=true;controls();$('appearance-retry').hidden=true;say('');
  try{
   if(settingsWrite)try{await settingsWrite;}catch{}
   const latest=(await clubApi('session')).account;
   if(!current())return;
   if(!latest)throw Error('Log in to edit your club.');
   me=latest;baseline={...(validBadge(me.badge)?me.badge:PRESETS[0])};draft={...baseline};
   for(const key of fields)optionPages[key]=Math.floor(draft[key]/APPEARANCE_PAGE_SIZE);
   loading=false;drawOptions();
  }catch(error){if(current()){loading=false;say(error.message||'Could not load club. Try again.');$('appearance-retry').hidden=false;controls();}}
 }
 $('appearance-retry').onclick=load;
 drawOptions();await load();
}
// Same three-letter code the club setup uses.
function abbreviation(name){const words=(name.normalize('NFKD').replace(/[^A-Za-z0-9 ]/g,'').toUpperCase().match(/[A-Z0-9]+/g)||[]);const initials=words.filter(x=>x!=='FC'&&x!=='AFC').map(w=>w[0]).join('');return (initials.length>=3?initials:words.join('').slice(0,3)).padEnd(3,'X').slice(0,3);}
function metricGrid(items){return `<div class="career-grid">${items.map(([n,v])=>`<div><strong>${e(v)}</strong>${e(n)}</div>`).join('')}</div>`;}
function clubHistoryMarkup(history,owned=false,played=0){
 const leaders=history?.leaders??[],tracked=history?.matchesTracked??0;
 const tile=r=>{
  const title=`<span class="record-label">${e(r.label)}${r.ties>1?' (joint)':''}</span><strong class="record-player" title="${e(displayPlayerName(r.player.name))}" aria-label="${e(displayPlayerName(r.player.name))}">${playerNameLine(r.player.name)}</strong><span class="record-position">${e(r.player.position)}</span>`;
  const val=`<strong class="record-value">${number(r.value)}</strong>`;
  return owned&&state.inventory.some(p=>p.id===r.player.id)?`<button type="button" class="record-leader record-${e(r.key)}" data-profile="${e(r.player.id)}">${title}${val}</button>`:`<div class="record-leader record-${e(r.key)}">${title}${val}</div>`;
 };
 return `<section class="history-records"><h3 class="page-section-heading">All-time leaders</h3><div class="record-leaders">${leaders.length?leaders.map(tile).join(''):'<p class="reward-empty">no settled player records yet</p>'}</div>${tracked<played?`<p class="history-coverage">player records from ${number(tracked)} tracked matches</p>`:''}</section>`;
}
function renderStats(){
 const p=state.performance,stats=state.stats,players=state.inventory,byId=new Map(players.map(x=>[x.id,x]));
 const pct=(a,b)=>b?`${Math.round(a/b*100)}%`:'0%';
 const sorts=[['goals','Goals'],['assists','Assists'],['appearances','Appearances'],['tackles','Tackles'],['interceptions','Interceptions'],['saves','Saves'],['cleanSheets','Clean sheets']];
 const records=Object.entries(p?.players||{}).filter(([id])=>byId.has(id)).sort((a,b)=>(b[1][statSort]||0)-(a[1][statSort]||0)||b[1].appearances-a[1].appearances);
 root.innerHTML=`<h2 class="page-heading">Club history</h2><div class="level-progress-detail"><strong>lvl. ${number(levelOf(state))}</strong><small>${number((state.level??managerLevel(stats)).progress)} / 500 xp</small><progress value="${(state.level??managerLevel(stats)).progress}" max="500" aria-label="Next level progress"></progress></div>${metricGrid([['Played',stats.played],['Win rate',pct(stats.won,stats.played)],['Wins',stats.won],['Draws',stats.drawn],['Losses',stats.lost],['Goals',stats.goalsFor],['Conceded',stats.goalsAgainst],['Goal difference',stats.goalsFor-stats.goalsAgainst]])}
  ${clubHistoryMarkup(state.history,true,stats.played)}
  <h2 class="career-heading">Player stats</h2><label for="stat-sort">Sort by</label><select id="stat-sort" class="select">${sorts.map(([k,v])=>`<option value="${k}"${statSort===k?' selected':''}>${v}</option>`).join('')}</select>
  <div class="list">${records.slice(0,statLimit).map(([id,row])=>item(byId.get(id),`<span class="stat-top"><strong>${number(row[statSort]||0)}</strong><small>${sorts.find(([key])=>key===statSort)[1]}</small></span>`)).join('')||'<p class="dim">No matches played</p>'}</div>${records.length>statLimit?`<button type="button" id="stats-more" class="career-action">Show more (${records.length-statLimit})</button>`:''}`;
 $('stat-sort').onchange=event=>{statSort=event.target.value;statLimit=20;renderStats();};
 $('stats-more')?.addEventListener('click',()=>{statLimit+=20;renderStats();});
}

function renderClaimButton(){
 const button=$('claim-gold'),tab=document.querySelector('.dock-tab[data-tab=shop]');
 const amount=state?.claimableGold??0,settling=Boolean(state?.supply&&state?.pendingMatches);
 const ready=Boolean(state&&amount&&!settling&&!(busy&&!syncing)&&!pendingCommand);
 const full=Boolean(state?.goldStorage&&amount>=state.goldStorage);
 button.disabled=!ready;button.classList.toggle('is-full',full&&ready);
 button.style.setProperty('--claim-fill',String(claimFillRatio(amount,state?.goldStorage)));
 $('pending-gold').textContent=number(amount);
 $('claim-status').textContent=settling?'settling':full?'claim gems (full)':'claim gems';
 button.setAttribute('aria-label',settling?'Match gems settling':`Claim ${number(amount)} match gems`);
 const available=!!state&&!state.pendingMatches&&(shopFreePacks(state).length>0||Object.keys(shopClaimGroups(state).activeRewards).length>0||shopClaimGroups(state).otherRewards.length>0);
 tab?.classList.toggle('reward-ready',available);
 tab?.setAttribute('aria-label',available?'Shop, rewards ready':'Shop');
}
function renderBalances(previous,next,claimOrigin){
 gemFlight.render(previous,next,claimOrigin);
 const level=levelOf(next);
 const tier=next.divisions.findIndex(d=>d.name===next.division);
 const badge=$('tier-badge');
 $('manager-level-number').textContent=number(level);
 badge.dataset.divisionTier=String(tier);
 badge.dataset.lowLevel=String(level<10);
 badge.setAttribute('aria-label',`Manager level ${level}, ${next.division}. View league details`);
 updatePromotionStrip(next);
 renderClaimButton();
}
function rankingMarkup(rows){
 return rows.map(({id,rank,club,username,badge,level=1,you,online})=>`<button type="button" data-club="${e(id)}" class="ranking-row${you?' is-you':''}">
    <strong class="ranking-place">${rank}</strong>
    <span class="ranking-crest">${crestFor(badge,22)}</span>
    <span class="ranking-name"><strong>${e(club)}</strong><small>${online===undefined||you?'':`<i class="presence-dot ${online?'online':''}"></i>`}@${e(username)}</small></span>
    <strong class="ranking-level"><small>lvl.</small> ${number(level)}</strong>
  </button>`).join('');
}
function crestFor(badge,size=17){return validBadge(badge)?renderBadge(badge,size):'';}
function renderFriends(){
 const rows=(state.friends||[]).slice(0,3);
 const card=$('friends-card'),head=document.querySelector('.section-head[data-page="leaderboards"]');
 card.hidden=!rows.length;head.hidden=false;
 $('add-friends').hidden=false;
 if(!rows.length)return;
 $('friend-rows').innerHTML=rows.map(r=>`<button type="button" data-club="${e(r.id)}" class="friend-row${r.you?' is-you':''}"><strong class="friend-rank">${r.rank}</strong><span class="friend-crest">${crestFor(r.badge)}</span><span class="friend-name">${r.you?'':`<i class="presence-dot ${r.online?'online':''}" aria-label="${r.online?'active':'offline'}"></i>`}${e(r.club)}</span><strong class="friend-elo"><small>lvl.</small> ${number(r.level??1)}</strong></button>`).join('');
 $('friend-rows').querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>openClubProfile(b.dataset.club,'home'));
}
/* Fictional division emblem. No licensed crest is copied. */
function leagueBadge(index){
 const tone=['#fff','#fff','#fff','#00b5f5','#00c9f8','#00991b','#00cef8'][Math.min(Math.max(index,0),6)];
 return `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.5 28 6.5v10c0 7-5 11.5-12 14-7-2.5-12-7-12-14v-10Z" fill="none" stroke="${tone}" stroke-width="2" stroke-linejoin="round"/><path d="M16 11.5 17.9 16h4.7l-3.8 2.8 1.4 4.5L16 20.5l-4.2 2.8 1.4-4.5L9.4 16h4.7Z" fill="${tone}"/></svg>`;
}
/* Per-career simulated standings. Actual user results come from the match ledger. */
function leagueOpponentBadge(row){
 const name=String(row.name??'').toLowerCase();
 const colours=[[/arsenal|liverpool|manchester united|nottingham forest|wrexham|sunderland/,'#c74747'],[/chelsea|everton|leicester|portsmouth|ipswich|birmingham/,'#467fce'],[/manchester city|coventry/,'#7ab6de'],[/newcastle|fulham|tottenham|preston/,'#ffffff'],[/wolves|watford|norwich/,'#c3a13d'],[/aston villa|west ham|burnley/,'#963c60'],[/plymouth|forest green/,'#4d9667']];
 const colour=colours.find(([pattern])=>pattern.test(name))?.[1]??'#ffffff';
 const hash=[...name].reduce((n,c)=>(Math.imul(n,31)+c.charCodeAt(0))>>>0,0);
 const shapes=['M12 2 21 6v7c0 5-4 8-9 10-5-2-9-5-9-10V6Z','M12 2 22 12 12 22 2 12Z','M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z'];
 return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${shapes[hash%shapes.length]}" fill="${colour}"/><path d="M8 12h8" stroke="#000" stroke-width="2"/></svg>`;
}
const standingsOptions={crest:r=>r.you?clubCrest(17):leagueOpponentBadge(r)};
function leagueTableMarkup(table){return leagueStandingsMarkup(table,standingsOptions);}
let overviewSignature='';
 function renderLeagueOverview(){
  const dialog=$('league-overview');if(!state||!dialog.open)return;
  const markup=leagueOverviewMarkup(state,standingsOptions);if(markup===overviewSignature)return;
  const body=$('league-overview-body'),top=body.scrollTop,pyramidOpen=!!body.querySelector('#league-pyramid-details')?.open;
  overviewSignature=markup;body.innerHTML=markup;
  const pyramid=body.querySelector('#league-pyramid-details');if(pyramid)pyramid.open=pyramidOpen;
  body.scrollTop=top;
 }
 function openLeagueOverview(){if(!state)return;const dialog=$('league-overview');if(!dialog.open){dialog.showModal();renderLeagueOverview();$('league-overview-body').scrollTop=0;}}
 let leagueSignature='';
function setLeagueOpen(open,scroll=false){
 const panel=$('league-panel');panel.hidden=!open;
 $('league-card').setAttribute('aria-expanded',String(open));

 if(open&&state)renderLeagueCard();
 if(open&&scroll)requestAnimationFrame(()=>$('league-card').scrollIntoView({block:'start',behavior:'instant'}));
}
function renderLeagueCard(){
 const table=state.leagueTable,points=number(table?.self?.points??0)+' pts';
 $('league-standing').textContent=table?.rank?`#${table.rank}, ${points}`:points;
 if($('league-panel').hidden)return;
 const j=state.journey,p=j?.promotion,s=j?.season;
 const signature=JSON.stringify([state.division,table,p,s?.relegation,state.premierMastery,state.account.badge]);
 if(signature===leagueSignature)return;leagueSignature=signature;
 $('league-division').textContent=state.division;
 $('league-form').textContent=(table?.self?.form??[]).join(' ');
 $('league-table').innerHTML=leagueTableMarkup(table);
 const progress=p?promotionPanel(p):state.premierMastery?leaguePointsPanel(state.premierMastery):'';
 const relegation=s?.relegation?`<p class="league-footnote">Relegation: ${s.relegation.maximumPoints} points or fewer in the last ${s.relegation.window??s.formMatches} after ${s.relegation.minimumMatches} division matches.</p>`:'';
 $('league-promotion').hidden=!progress&&!relegation;
 $('league-progress-detail').innerHTML=progress+relegation;
}
let friendSearchBack='home',friendQuerySeq=0,friendQueryTimer=0;
function renderFriendSearch(){
 root.innerHTML='<div class="friends-heading"><h2>friends</h2></div><input id="career-friend-query" class="career-input" type="search" placeholder="Search @username" aria-label="Search username" maxlength="17" autocomplete="off" autocapitalize="none"><div id="career-friend-results" aria-live="polite"></div><div id="career-friend-list"></div>';
 const input=$('career-friend-query');
 const search=()=>{clearTimeout(friendQueryTimer);friendQueryTimer=setTimeout(()=>searchCareerFriends(input.value.trim().replace(/^@/,'')),200);};
 input.addEventListener('input',search);
 drawCareerFriends();searchCareerFriends('');
}
function drawCareerFriends(){
 const list=$('career-friend-list');if(!list)return;
 const rows=(state?.friends??[]).filter(r=>!r.you);
 list.innerHTML=rows.length?'<h3 class="page-section-heading">Your friends</h3>'+rankingMarkup(rows):'';
 list.querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>openClubProfile(b.dataset.club,'friends-search'));
}
async function searchCareerFriends(query){
 const seq=++friendQuerySeq,results=$('career-friend-results');if(!results||page!=='friends-search')return;
 try{
  const data=await clubApi('search',{query});
  if(seq!==friendQuerySeq||page!=='friends-search'||results!==$('career-friend-results'))return;
  const players=data.players??[];
  results.innerHTML=players.length?players.map(p=>`<div class="career-friend-result"><span class="friend-crest">${crestFor(p.badge,28)}</span><span><strong>${e(p.club)}</strong><small>@${e(p.username)}</small></span><button class="career-action" data-add-id="${e(p.id)}"${p.relationship==='accepted'?' disabled':''}>${p.relationship==='accepted'?'added':'add'}</button></div>`).join(''):(query?'<p class="dim">No players found</p>':'');
  results.querySelectorAll('[data-add-id]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await clubApi('friend',{target:b.dataset.addId,op:'add'});b.textContent='added';boardCache.clear();inform('Friend added');await sync();drawCareerFriends();}catch(err){b.disabled=false;inform(err.message);}});
 }catch(err){if(seq===friendQuerySeq&&page==='friends-search')results.textContent=err.message;}
}
function renderBoard(){
 const rows=boardResult?.rows;
 const pinned=boardResult?.self&&!rows?.some(row=>row.you);
 root.innerHTML=`<div class="friends-heading"><h2>leaderboards</h2><button type="button" class="club-link" data-friend-search>+ add friend</button></div><nav class="filter-row ranking-filters" aria-label="Rankings">
   <button data-board="friends" aria-pressed="${boardSelection==='friends'}">Friends</button>
   <button data-board="overall" aria-pressed="${boardSelection==='overall'}">Overall</button>
  </nav><div class="ranking-list">${rows?.length?rankingMarkup(rows)+(pinned?rankingMarkup([boardResult.self]):''):
   `<p class="dim" role="status">${e(boardResult?.error??(rows?'No clubs yet.':'Loading rankings…'))}</p>`}</div>${boardSelection==='friends'?friendGames.listMarkup():''}`;
 friendGames.bindList(root);
 root.querySelectorAll('[data-board]').forEach(b=>b.onclick=()=>loadBoard(b.dataset.board));
 root.querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>openClubProfile(b.dataset.club,'leaderboards'));
}
async function loadBoard(board){
 const request=++boardRequest;
 boardSelection=board;boardResult=boardCache.get(board)??(board==='friends'&&state?.friends?.length?{rows:state.friends}:null);renderBoard();
 try{
  const res=await fetch('/api/career',{
   method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',
   body:JSON.stringify({action:'leaderboard',board})
  });
  if(!res.ok)throw Error('Rankings unavailable.');
  const result=await res.json();
  if(request!==boardRequest)return;
  boardResult=result;boardCache.set(board,result);
 }catch{
  if(request!==boardRequest)return;
  if(!boardResult?.rows)boardResult={error:'Rankings unavailable. Choose a board to retry.'};
 }
 if(page==='leaderboards')renderBoard();
}

let clubProfile=null,clubProfileBack='home',clubProfileRequest=0,clubProfileTarget=null,clubProfileLoading=false,clubProfileChecked=0,clubProfileSignature='';
async function openClubProfile(id,back='leaderboards'){
 clubProfileBack=back;clubProfileTarget=id;clubProfile=profileCache.get(id)??null;clubProfileSignature='';clubProfileChecked=0;clubProfileLoading=false;clubProfileRequest++;
 changePage('club-profile');await refreshClubProfile(true);
}
async function refreshClubProfile(force=false){
 if(page!=='club-profile'||!clubProfileTarget||clubProfileLoading||(!force&&Date.now()-clubProfileChecked<12000))return;
 const request=++clubProfileRequest,id=clubProfileTarget;clubProfileLoading=true;clubProfileChecked=Date.now();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:controller.signal,body:JSON.stringify({action:'club-profile',target:id})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Club unavailable.');
  if(request!==clubProfileRequest||page!=='club-profile')return;clubProfile=data;profileCache.set(id,data);
 }catch{if(request!==clubProfileRequest||page!=='club-profile')return;if(!clubProfile||clubProfile.error)clubProfile={error:'Club unavailable.'};}
 finally{clearTimeout(timeout);if(request===clubProfileRequest){clubProfileLoading=false;if(page==='club-profile')renderClubProfile();}}
}
function renderClubProfile(){
 const p=clubProfile;
 if(!p||p.error){const markup=p?.error?'<p class="dim">club unavailable</p><button id="retry-club-profile" class="wide">try again</button>':'<p class="dim">loading club…</p>';if(clubProfileSignature===markup&&root.innerHTML===markup)return;clubProfileSignature=markup;root.innerHTML=markup;$('retry-club-profile')?.addEventListener('click',()=>refreshClubProfile(true));return;}
 const a=p.account,s=p.stats??{},lineup=Array.isArray(p.lineup)?p.lineup:[];
 const actions=p.you?'':p.isFriend?`<button id="challenge-club" class="wide career-action"${p.started?'':' disabled'}>challenge 1v1</button>`:'<button id="add-club-friend" data-operation="add" class="wide career-action">+ add friend</button>';
 const played=Number(s.played)||0,won=Number(s.won)||0,drawn=Number(s.drawn)||0,lost=Number(s.lost)||0,gf=Number(s.goalsFor)||0,ga=Number(s.goalsAgainst)||0,rate=played?Math.round(100*won/played):0;
 const form=(p.recent??[]).slice(0,5),resultCode=r=>r.outcome==='won'?'w':r.outcome==='lost'?'l':r.outcome==='draw'?'d':r.score?.[0]>r.score?.[1]?'w':r.score?.[0]<r.score?.[1]?'l':'d';
 const tile=(label,value,extra='')=>`<div class="club-stat ${extra}"><strong>${e(value)}</strong><span>${label}</span></div>`;
 const markup=`<div class="club-profile-title">${crestFor(a.badge,56)}<div><h2>${e(a.club)}</h2><p>@${e(a.username)}${p.isFriend?` <i class="presence-dot ${p.online?'online':''}"></i>${p.online?'active':'offline'}`:''}</p><p>${e(p.division)}</p></div></div>
 ${p.started?`<div class="club-profile-overview">${tile('ovr',p.ovr)}${tile('level',number(p.level??managerLevel(p.stats).level))}${tile('win rate',rate+'%')}</div>
 <section class="club-record-panel"><h3>record</h3><div class="club-profile-record">${tile('played',number(played),'played')}${tile('wins',number(won),'won')}${tile('draws',number(drawn),'drawn')}${tile('losses',number(lost),'lost')}</div>
 <div class="club-record-bar" role="img" aria-label="${won} wins, ${drawn} draws, ${lost} losses"><i style="flex:${won}"></i><i style="flex:${drawn}"></i><i style="flex:${lost}"></i></div>
 <div class="club-profile-goals">${tile('scored',number(gf))}${tile('conceded',number(ga))}${tile('difference',(gf-ga>0?'+':'')+number(gf-ga))}</div>
 <div class="club-form"><strong>last 5</strong><div>${form.length?form.map(r=>`<span class="form-result ${resultCode(r)}" title="${e(r.opponent??'')} ${e(r.score?.join(' : ')??'')}">${resultCode(r)}</span>`).join(''):'<span>no matches yet</span>'}</div></div></section>`:'<p class="dim">career not started</p>'}
 ${actions}
 ${p.started&&p.history?.leaders?.length?clubHistoryMarkup(p.history,false,played):''}
 ${p.isFriend?friendGames.listMarkup(a.id):''}
 ${p.started?`<section class="club-profile-xi"><h3>starting xi <small>${lineup.length}/11</small></h3>${lineup.length?`<div class="club-profile-squad"><div class="club-profile-player club-profile-head"><span>pos</span><span>player</span><span>ovr</span><span>g</span><span>a</span></div>${lineup.map(x=>`<div class="club-profile-player"><span>${e(x.position)}</span><strong class="player-name" title="${e(displayPlayerName(x.name))}" aria-label="${e(displayPlayerName(x.name))}">${playerNameLine(x.name)}</strong><span>${e(x.ovr)}</span><span>${number(x.goals??0)}</span><span>${number(x.assists??0)}</span></div>`).join('')}</div>`:'<p class="dim">lineup unavailable</p><button id="retry-club-profile" class="wide">refresh xi</button>'}</section>` :''}`;
 if(clubProfileSignature===markup&&root.querySelector('.club-profile-title'))return;
 clubProfileSignature=markup;root.innerHTML=markup;
 $('retry-club-profile')?.addEventListener('click',()=>refreshClubProfile(true));
 friendGames.bindList(root);
 $('challenge-club')?.addEventListener('click',()=>friendGames.invite(a.id));
 $('add-club-friend')?.addEventListener('click',async ev=>{
  const button=ev.currentTarget;button.disabled=true;
  try{await clubApi('friend',{target:a.id,op:button.dataset.operation});boardCache.clear();await refreshClubProfile(true);sync();}
  catch(err){inform(err.message);button.disabled=false;}
 });
}
/* Opponent clubs have no badge of their own, so they get a neutral shield in
   their real kit colour rather than an invented crest. */
function kitShield(colour){
 const paint=/^#[0-9a-f]{6}$/i.test(colour)?colour:'#ffffff';
 return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 21 5.8v7.4c0 5.2-3.7 8.5-9 10.3-5.3-1.8-9-5.1-9-10.3V5.8Z" fill="${paint}" stroke="rgba(255,255,255,.3)" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
}
function clubCrest(size){
 const badge=state.account.badge;
 return validBadge(badge)?renderBadge(badge,size):kitShield(clubPaint().colour);
}
function renderClub(){
 if(!state)return;
 const teams=state.active?.fixture?.teams??[{...clubPaint(),name:state.account.club},{...clubPaint(1),name:'no opponent'}];
 $('club-sub').textContent=state.account.club;
 $('club-action').setAttribute('aria-label',`Your club, ${state.account.club}`);
 $('possession-home').style.background=teams[0].colour;
 const key=JSON.stringify([state.account.badge,teams[0].colour,teams[1].colour,teams[0].name,teams[1].name]);
 if(key!==crestKey){
  crestKey=key;
  $('club-action-crest').innerHTML=clubCrest(27);
  $('home-crest').innerHTML=clubCrest(26);
  $('away-crest').innerHTML=kitShield(teams[1].colour);
  $('home-code').textContent=teams[0].name;
  $('away-code').textContent=teams[1].name;
 }
 const mode=state.tactics?.mode||'Balanced';
 if($('tactic-pill').textContent!==mode){$('tactic-pill').textContent=mode;$('tactic-pill').setAttribute('aria-label',`Team style: ${mode}. Change`);}
}
function clearTag(){clearTimeout(tagTimer);tagTimer=0;pitch.highlight=null;}
function tagPlayer(id){
 clearTag();const player=match?.players?.[id];if(!player)return;
 pitch.highlight={id,name:displayPlayerName(player.source?.name)||player.role,compact:true,expiresAt:performance.now()+1000};
 tagTimer=setTimeout(clearTag,1000);
}
function tacticMenu(open){
 const menu=$('tactic-menu'),pill=$('tactic-pill');
 if(open===undefined)open=menu.hidden;
 menu.hidden=!open;pill.hidden=open;pill.setAttribute('aria-expanded',String(open));
 if(open)(menu.querySelector('[aria-pressed="true"]:not(:disabled)')||menu.querySelector('button:not(:disabled)'))?.focus();
}
function renderTactics(){
 const t=state?.tactics||{mode:'Balanced',press:false,manual:false};
 document.querySelectorAll('[data-tactic]').forEach(b=>{b.disabled=!canChange()||(state?.awaitingXI&&!!b.closest('#tactic-control'));b.setAttribute('aria-pressed',String(b.dataset.tactic===t.mode));});
}
// Pressing is no longer a player control: the team style is the one choice.
function chooseTactic(mode){if(canChange()&&mode!==(state.tactics?.mode||'Balanced'))command('set-tactics',{slot:state.active?.slot??null,mode,press:false});}
function formMarkup(){
 const values=recentForm(state.recent);
 return values.length?`<div class="form-track" aria-label="Last ${values.length} results, oldest to newest">${values.map(v=>`<span class="form-${v.toLowerCase()}">${v}</span>`).join('')}</div>`:'<p class="dim">No completed matches yet.</p>';
}
function lastResultMarkup(){
 const record=state?.recent?.[0],r=lastResultSummary(record);
 return r?`<div class="last-match"><span class="result-caption">Last match: ${e(r.outcome)}</span><div class="result-score"><strong>${e(r.score)}</strong><span>vs ${e(r.opponent)}</span></div><div class="result-rewards">${gold(r.gold,'+')}${xpTag(matchXp(record.outcome))}</div></div>`:'';
}
function renderLastResult(){}
let goalPriorityUntil=0,defenceFlashAt=-Infinity,defenceTimer=0,pendingActionNotice=null;
 function flushActionNotice(now){
  if(!pendingActionNotice)return;
  if(page!=='home'||pendingActionNotice.slot!==state?.active?.slot||now-pendingActionNotice.at>3000){pendingActionNotice=null;return;}
  if(now>=goalPriorityUntil&&now-defenceFlashAt>=1100){const p=pendingActionNotice;pendingActionNotice=null;flashGoal(p.event,p.quality);}
 }
function flashGoal(event,qualityNotice=null){
 const goal=event.kind==='goal',now=performance.now(),node=$('goal-flash');
 if(!goal){
  if(page!=='home')return;
   if((qualityNotice?.priority??0)<7&&(now<goalPriorityUntil||now-defenceFlashAt<1100)){
    if(!pendingActionNotice||now-pendingActionNotice.at>3000||pendingActionNotice.slot!==state?.active?.slot||(qualityNotice?.priority??0)>=(pendingActionNotice.quality?.priority??0))pendingActionNotice={event,quality:qualityNotice,at:now,slot:state?.active?.slot};
    return;
   }
   pendingActionNotice=null;
  defenceFlashAt=now;const notice=$('defence-notice'),player=lastState?.players.find(p=>p.id===event.player);
  $('defence-kind').textContent=qualityNotice?.label??event.kind;
  notice.dataset.tone=qualityNotice?.tone??'neutral';
  $('defence-name').textContent=displayPlayerName(event.playerName||player?.name||'');
  clearTimeout(defenceTimer);notice.hidden=false;defenceTimer=setTimeout(()=>notice.hidden=true,qualityNotice?.priority>=7?1900:qualityNotice?.priority>=3?1600:1250);return;
 }
 goalPriorityUntil=now+1500;$('defence-notice').hidden=true;pendingActionNotice=null;
 const scorer=lastState?.players.find(p=>p.id===event.player);
 clearTimeout(goalTimer);node.hidden=false;node.classList.remove('goal-active','goal-against','defence-event');
 if(event.team===1)node.classList.add('goal-against');
 /* Goals alone occupy the pitch overlay. */
 $('goal-label').textContent=goal?(event.team===0?'goal!':'opponent goal'):event.kind==='tackle'?'tackle':'interception';
 $('goal-scorer').textContent=(event.ownGoal?'own goal: ':'')+(displayPlayerName(event.playerName||scorer?.name)||state.active.fixture.teams[event.team]?.name||'');
 void node.offsetWidth;node.classList.add('goal-active');goalTimer=setTimeout(()=>{node.hidden=true;node.classList.remove('goal-active','defence-event')},1800);
}
function draftRoles(){return FORMATIONS[draftFormation].map(([role])=>role);}
// Manage game: one team sheet. Formation, players and team style on one page,
// and every change saves at once. Tap a player to pick them, then tap who to
// swap with: a substitute comes on, or two starters trade places. Team style
// reaches the live match straight away; lineup changes are applied at a safe
// ball-control moment in the current match.
let sheetPick=null;
const squadKey=()=>JSON.stringify([state.lineupRevision,state.formation,state.lineup,state.inventory.length,state.tactics,canChange(),pendingCommand?.action??null,lineupWanted,state.recent?.[0]?.slot??null,state.awaitingXI,state.active?.kickoffMs>serverTime(),draftFormation,draftLineup,sheetPick,benchLimit]);
function flushLineup(){
 if(!lineupWanted||!state||busy||pendingCommand||state.pendingMatches)return;
 lineupWanted=false;
 if(draftFormation===state.formation&&draftLineup.every((id,i)=>id===state.lineup[i]))return;
 command('set-lineup',{lineup:[...draftLineup],formation:draftFormation,expectedRevision:draftRevision,startWhenReady:true});
}
function changeLineup(next,formation=draftFormation){draftFormation=formation;draftLineup=next;sheetPick=null;lineupWanted=formation!==state.formation||next.some((id,i)=>id!==state.lineup[i]);renderSquad(canChange()?'':' disabled');flushLineup();}
function sheetSay(text){sheetPick=null;renderSquad(canChange()?'':' disabled');inform(text);}
function tapStarter(slot){
 const roles=draftRoles(),byId=new Map(state.inventory.map(p=>[p.id,p])),here=byId.get(draftLineup[slot]);
 if(!sheetPick){sheetPick={slot};return renderSquad(canChange()?'':' disabled');}
 if(sheetPick.slot===slot){sheetPick=null;return renderSquad(canChange()?'':' disabled');}
 if(sheetPick.bench){
  const incoming=byId.get(sheetPick.bench),next=replaceSlot(state.inventory,roles,draftLineup,slot,sheetPick.bench);
  return next?changeLineup(next):sheetSay(`${incoming.name} can't play ${roles[slot]}.`);
 }
 const other=sheetPick.slot,there=byId.get(draftLineup[other]);
 if(!here&&!there)return sheetSay('choose a player from your club');
 if(here&&!canField(here,roles[other]))return sheetSay(`${here.name} can't play ${roles[other]}.`);
 if(there&&!canField(there,roles[slot]))return sheetSay(`${there.name} can't play ${roles[slot]}.`);
 const next=[...draftLineup];[next[slot],next[other]]=[next[other],next[slot]];changeLineup(next);
}
function tapBench(id){
 const roles=draftRoles(),incoming=state.inventory.find(p=>p.id===id);
 if(sheetPick?.slot!==undefined){
  const slot=sheetPick.slot,next=replaceSlot(state.inventory,roles,draftLineup,slot,id);
  return next?changeLineup(next):sheetSay(`${incoming.name} can't play ${roles[slot]}.`);
 }
 sheetPick=sheetPick?.bench===id?null:{bench:id};renderSquad(canChange()?'':' disabled');
}
function renderSquad(disabled){
 draftLineup??=[...state.lineup];draftFormation??=state.formation;
 const roles=draftRoles(), kit=clubPaint();
 const byId=new Map(state.inventory.map(p=>[p.id,p]));
 const waiting=!!state.awaitingXI;
 if(sheetPick?.bench&&(!byId.has(sheetPick.bench)||draftLineup.includes(sheetPick.bench)))sheetPick=null;
 const picked=sheetPick?.bench?byId.get(sheetPick.bench):sheetPick?byId.get(draftLineup[sheetPick.slot]):null;
 const pickedRole=sheetPick?.slot!==undefined?roles[sheetPick.slot]:null;
 // While a player is picked, anyone who cannot make that swap is dimmed.
 const starterOpen=i=>!sheetPick||sheetPick.slot===i||(sheetPick.bench?canField(picked,roles[i]):(!byId.get(draftLineup[i])||canField(byId.get(draftLineup[i]),pickedRole))&&(!picked||canField(picked,roles[i])));
 const tile=i=>{
  const p=byId.get(draftLineup[i]),chosen=sheetPick?.slot===i;
  if(!p)return `<button type="button" class="formation-player player-card-entry empty-slot${starterOpen(i)?'':' sheet-dim'}" data-slot="${i}" aria-pressed="${chosen}" aria-label="${e(roles[i])}, empty"${disabled}><span class="empty-player-box" aria-hidden="true">+</span><strong class="player-name">empty</strong><span class="player-card-meta"><strong class="player-rating"></strong><span class="tile-role">${e(roles[i])}</span></span></button>`;
  const oop=!fitsRole(p,roles[i]),rating=effectiveOvr(p,roles[i]);
  return `<button type="button" class="formation-player player-card-entry ${colour(p)}${starterOpen(i)?'':' sheet-dim'}${oop?' out-of-position':''}" data-slot="${i}" aria-pressed="${chosen}" aria-label="${e(roles[i])}, ${e(displayPlayerName(p.name))}, ${rating} effective OVR${oop?', out of position':''}"${disabled}>${tacticsPlayerTile({...p,ovr:rating},kit.colour,kit.ink,roles[i])}</button>`;
 };
 const bench=topClubReserves(state.inventory,draftLineup,pickedRole);
 const benchTile=p=>{
  const selected=sheetPick?.bench===p.id,legal=!pickedRole||canField(p,pickedRole);
  return `<button type="button" class="formation-player bench-player club-player player-card-entry ${colour(p)}${legal?'':' sheet-dim'}" data-bench="${e(p.id)}" aria-pressed="${selected}" aria-label="Substitute ${e(displayPlayerName(p.name))}, ${e(playerPosition(p))}, ${p.ovr} OVR"${disabled}>${tacticsPlayerTile(p,kit.colour,kit.ink,playerPosition(p))}</button>`;
 };
 root.innerHTML=`<div class="formation-pitch team-sheet${waiting?' setup-pitch':''}" aria-label="Starting XI" data-formation-shape="${e(draftFormation)}" style="--formation-rows:${FORMATIONS_ON_PITCH[draftFormation].length}">${FORMATIONS_ON_PITCH[draftFormation].map(row=>`<div class="formation-row">${row.map(tile).join('')}</div>`).join('')}</div>
  <div class="manage-controls" role="group" aria-label="Squad actions">${bench.length?`<h3 class="page-section-heading club-roster-heading">Club</h3>`:''}${picked?`<button type="button" class="squad-view-player" id="sheet-view" aria-label="View selected player"${disabled}>view</button>`:''}<button type="button" class="career-action auto-xi" id="auto-lineup"${disabled||(!state.inventory.length?' disabled':'')}>best xi</button></div>
  ${bench.length?`<div class="bench-strip club-roster" aria-label="Top ten reserves">${bench.map(benchTile).join('')}</div>`:''}
  `;
 root.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{if(canChange())tapStarter(Number(b.dataset.slot));});
 root.querySelectorAll('[data-bench]').forEach(b=>b.onclick=()=>{if(canChange())tapBench(b.dataset.bench);});
 if($('sheet-view'))$('sheet-view').onclick=()=>openProfile(picked.id,sheetPick?.slot??null);
 $('auto-lineup').onclick=()=>{if(!canChange())return;lineupWanted=false;sheetPick=null;renderSquad(' disabled');command('set-lineup',{auto:true,startWhenReady:true});};
 squadSignature=squadKey();
}
function renderCollection(){
 root.innerHTML=`<h2>Players</h2><input id="collection-search" class="career-input" type="search" placeholder="Search players" aria-label="Search players" value="${e(collectionFilter.query)}"><div class="filter-row collection-filters"><select class="select" id="collection-role" aria-label="Filter position">${['all',...new Set(Object.values(FORMATIONS).flat().map(([role])=>role))].map(r=>`<option value="${e(r)}"${r===collectionFilter.role?' selected':''}>${r==='all'?'All positions':e(r)}</option>`).join('')}</select><select class="select" id="collection-rarity" aria-label="Filter rarity">${['all','diamond','super','rare','uncommon','base'].map(r=>`<option value="${r}"${r===collectionFilter.rarity?' selected':''}>${r==='all'?'All rarities':r}</option>`).join('')}</select></div><p class="dim" id="collection-count"></p><div id="collection-list" class="list"></div>`;
 const filter=()=>{collectionFilter={query:$('collection-search').value,role:$('collection-role').value,rarity:$('collection-rarity').value};collectionLimit=30;updateCollection();};
 $('collection-search').oninput=filter;$('collection-role').onchange=filter;$('collection-rarity').onchange=filter;updateCollection();
}
function updateCollection(){
 const matches=collectionMatches(state.inventory,collectionFilter);
 $('collection-count').textContent=matches.length+' players';
 $('collection-list').innerHTML=matches.slice(0,collectionLimit).map(p=>item(p)).join('')+(matches.length>collectionLimit?`<button id="collection-more">Show more (${matches.length-collectionLimit})</button>`:'')+(!matches.length?'<p class="dim">No matching players.</p>':'');
 if($('collection-more'))$('collection-more').onclick=()=>{collectionLimit+=30;updateCollection();};
}

let detailSecond=-1,lastPaint=0,homeShare=-1;
// Mobile match stays embedded; desktop can still use match focus.
const mobileMatch=matchMedia('(any-pointer: coarse), (max-width: 600px)');
function syncFullscreenControl(){
 const button=$('match-fullscreen'),locked=!!state?.awaitingXI;button.hidden=mobileMatch.matches||locked;button.disabled=mobileMatch.matches||locked;
 if(mobileMatch.matches||locked)matchFocus?.close();
}
function goFullscreen(){
 if(mobileMatch.matches||state?.awaitingXI)return;
 clearTag();
 const surface=$('match-focus-surface');
 matchFocus.open();
 if(document.fullscreenEnabled&&typeof surface.requestFullscreen==='function')
  surface.requestFullscreen().then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{});
}
function paintFrame(){
 friendGames.frame();
 const now=serverTime(),paint=performance.now();if(state&&match&&(page==='home'||page==='match')&&paint-lastPaint>=33){lastPaint=paint;const elapsed=Math.min(SCHEDULE.slotMs,Math.max(0,now-state.active.kickoffMs));const {previous,alpha}=advancePitch(match,elapsed);if(page==='home')pitch.draw(match,previous,alpha);const noticeCursor=eventCursor;lastState=readState(match,{eventCursor,scoreboardMinutes:90});eventCursor=lastState.nextEventCursor;if(!suppressEvents){const goal=lastState.events.findLast(e=>e.kind==='goal'&&lastState.tick-e.tick<40);const quality=selectMatchNotice(match.events,noticeCursor,lastState.tick);if(goal)flashGoal(goal);else if(quality)flashGoal(quality.event,quality);}suppressEvents=false;$('score').textContent=lastState.score.join(' : ');const carrier=lastState.players.find(p=>p.id===lastState.possession.owner);const carrierText=carrier?displayPlayerName(carrier.name)+' ('+carrier.role+')':lastState.ball.state==='dead'?'Out of play':'Ball in play';if($('ball-carrier').textContent!==carrierText)$('ball-carrier').textContent=carrierText;const [ph,pa]=lastState.possession.ticksByTeam;const share=ph+pa?Math.round(ph/(ph+pa)*100):50;if(homeShare!==share){homeShare=share;$('possession-home').style.width=share+'%';$('possession-home-value').textContent=share+'%';$('possession-away-value').textContent=(100-share)+'%';$('possession').setAttribute('aria-label',`Possession ${share}% ${state.active.fixture.teams[0].name}, ${100-share}% ${state.active.fixture.teams[1].name}`);}const wait=state.active.kickoffMs-now;const minute=Math.min(90,Math.floor(lastState.scoreboardSeconds/60));const playing=wait<=0&&!match.finished&&!state.pendingMatches;const phase=playing?'live':match.finished?'ended':'next';if($('live-status').textContent!==phase){$('live-status').textContent=phase;$('live-flag').dataset.playing=String(playing);}$('minute').textContent=state.pendingMatches?'Catching up':wait>0?`kick-off in ${Math.ceil(wait/1000)}s`:match.finished?'Full time':`${minute}'`;if(page==='match'&&Math.floor(lastState.scoreboardSeconds)!==detailSecond){detailSecond=Math.floor(lastState.scoreboardSeconds);updateLive();}}
 flushActionNotice(paint);
  if(page==='shop')updateStoreCountdown();
 if(state&&!refreshRequested&&!busy&&!pendingCommand&&now>=nextSync)sync();
 }
function tick(){if(document.hidden){frameId=0;return;}try{paintFrame();}catch{frameId=0;setError('Match unavailable. Try again.');return;}frameId=requestAnimationFrame(tick);}
root.addEventListener('click',event=>{
 const shopTab=event.target.closest('[data-shop-tab]');if(shopTab){changePage(shopTab.dataset.shopTab);return;}
 const button=event.target.closest('[data-profile]');
 if(button)openProfile(button.dataset.profile,button.dataset.fromSlot===undefined?null:Number(button.dataset.fromSlot));
});
const BACK_TO={'kit-creator':'account','badge-creator':'account',squad:'home',collection:'account',rewards:'shop',packs:'rewards',settings:'account',stats:'account',leaderboards:'home',match:'home','friend-match':'home'};
const ROOT_PAGES=new Set(['home','shop','account']);
const BACK_LABELS={home:'home',squad:'squad',shop:'shop',rewards:'rewards',collection:'collection',account:'club','friends-search':'friends','club-profile':'club profile','player-card':'player profile',match:'match',stats:'stats',leaderboards:'leaderboards'};
function backDestination(){
 if(ROOT_PAGES.has(page))return null;
 const target=page==='friends-search'?friendSearchBack:page==='player-card'?profileBack:page==='club-profile'?clubProfileBack:BACK_TO[page]??'home';
 return target&&target!==page?target:'home';
}
function renderBackNavigation(){
 const target=backDestination(),button=$('back');
 $('back-row').hidden=button.hidden=!target;
 button.setAttribute('aria-label',target?'Back to '+(BACK_LABELS[target]??target):'Go back');
}
$('back').onclick=()=>{const target=backDestination();if(target)changePage(target);};

$('club-action').addEventListener('click',event=>{if(state){event.preventDefault();changePage('account');}});$('pack-moment-ok').onclick=()=>{if(!packRevealing)hidePackMoment();};$('pack-moment').addEventListener('click',event=>{const card=event.target.closest('[data-profile]');if(card&&!packRevealing){const id=card.dataset.profile;hidePackMoment();openProfile(id);}});$('pack-moment').addEventListener('cancel',event=>{event.preventDefault();if(!packRevealing)hidePackMoment();});window.addEventListener('focus',()=>{if(state&&!busy)sync();});matchFocus=mountMatchFocus(()=>changePage('match'),document,{landscape:true,tapToOpen:false});$('match-fullscreen').onclick=event=>{event.stopPropagation();goFullscreen();};syncFullscreenControl();mobileMatch.addEventListener('change',syncFullscreenControl);$('match-stats-open').onclick=()=>changePage('match');$('match-locked-go').onclick=()=>changePage(state?.inventory.length?'squad':shopFreePacks(state??{}).length?'rewards':'shop');
$('claim-gold').onclick=()=>{if(state)command('claim-gold',{expectedRevision:state.goldClaimRevision});};
document.addEventListener('click',event=>{if(event.target.closest('[data-friend-search]')){friendSearchBack=page;changePage('friends-search');}});
$('league-card').onclick=()=>setLeagueOpen($('league-panel').hidden);
document.querySelectorAll('[data-league-open]').forEach(b=>b.onclick=openLeagueOverview);
 $('league-overview-close').onclick=()=>$('league-overview').close();
 $('league-overview').addEventListener('click',event=>{if(event.target===$('league-overview'))$('league-overview').close();});
document.querySelectorAll('.dock-tab').forEach(b=>b.onclick=()=>changePage(b.dataset.tab));
document.querySelectorAll('button[data-page],a[data-page]').forEach(b=>b.onclick=()=>changePage(b.dataset.page));retry.onclick=async()=>{if(pendingCommand)await call(pendingCommand);else await sync();if(!frameId&&!document.hidden)tick();};document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frameId);frameId=0;if(document.hidden){window.bbLaunch?.hide();}else{lastPaint=0;sync();tick();}});document.querySelectorAll('#tactic-menu [data-tactic]').forEach(b=>b.onclick=()=>{tacticMenu(false);if(state)chooseTactic(b.dataset.tactic);});{const canvas=$('pitch');canvas.addEventListener('pointerdown',event=>{pointerKind=event.pointerType||'mouse';});canvas.addEventListener('pointermove',event=>{if(event.pointerType!=='mouse')return;const id=pitch.playerAt(event,10);canvas.style.cursor=id==null?'':'pointer';});canvas.addEventListener('pointerleave',()=>{canvas.style.cursor='';});canvas.addEventListener('click',event=>{const id=pitch.playerAt(event,pointerKind==='mouse'?10:20);if(id==null){clearTag();return;}tagPlayer(id);});}$('tactic-pill').onclick=()=>tacticMenu(true);$('tactic-menu').addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();event.preventDefault();tacticMenu(false);$('tactic-pill').focus();}});document.addEventListener('pointerdown',event=>{if(!$('tactic-menu').hidden&&!event.target.closest('#tactic-control'))tacticMenu(false);});$('guide-close').onclick=()=>$('guide').close();
$('guide').addEventListener('close',()=>{if(state)try{localStorage.setItem(guideKey(),'1');}catch{}});
// Manual refresh is a real cache-busted navigation, not a silent sync.
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const safeToReload=()=>!(busy&&!syncing)&&!lineupWanted&&!queuedCommand&&!settingsWrite;
function refreshUrl(){
 const url=new URL('./career-preview.html',location.href);
 if(resumePages.has(page)&&page!=='home')url.searchParams.set('page',page);
 url.searchParams.set('refresh',String(Date.now()));return url.href;
}
const registration='serviceWorker'in navigator?navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>null):Promise.resolve(null);
function updateWorker(){return registration.then(reg=>reg?.update()).catch(()=>{});}
updateWorker();
async function refreshCareer(){
 if(refreshRequested)return;
 refreshRequested=true;refreshButton.setAttribute('aria-busy','true');
 refreshButton.setAttribute('aria-label','Refreshing game');
 refreshButton.title='Refreshing game';
 const started=performance.now(),deadline=started+30000;
 try{
  // Preserve queued edits and never interrupt a state-changing request.
  // Read-only background sync does not block a manual refresh.
  while(!safeToReload()&&performance.now()<deadline){
   if(lineupWanted&&!busy&&!pendingCommand)flushLineup();
   await delay(100);
  }
  if(!safeToReload()){inform('Could not finish saving. Try refresh again.');return;}
  // Failed commands already have a persisted idempotency key; reload will
  // restore them and the existing retry flow, without clearing saved data.
  await Promise.all([Promise.race([updateWorker(),delay(900)]),delay(Math.max(0,450-(performance.now()-started)))]);
  if(!safeToReload()){inform('Finish saving first, then refresh.');return;}
  location.replace(refreshUrl());
  // Allow retry if a browser cancels navigation instead of leaving a stuck icon.
  await delay(2000);
 }finally{
  refreshRequested=false;refreshButton.removeAttribute('aria-busy');
  refreshButton.setAttribute('aria-label','Refresh game');refreshButton.title='Refresh game';
 }
}
$('career-refresh').onclick=refreshCareer;
let checkingVersion=false;
const safeAutomaticRefresh=()=>!refreshRequested&&safeToReload()&&!pendingCommand&&!awayDialog.open&&page!=='account'&&!APPEARANCE_PAGES.has(page)&&!$('pack-moment').open;
async function checkVersion(){
 if(checkingVersion||!safeAutomaticRefresh())return;
 checkingVersion=true;
 try{
  const r=await fetch('./career-preview.html?refresh='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(8000)});
  if(!r.ok)return;
  const version=new DOMParser().parseFromString(await r.text(),'text/html').querySelector('meta[name="bitballerz-version"]')?.content;
  if(version&&version!==appVersion&&safeAutomaticRefresh())location.replace(refreshUrl());
 }catch{}finally{checkingVersion=false;}
}
window.addEventListener('focus',checkVersion);
window.addEventListener('pageshow',event=>{if(event.persisted&&!document.hidden){sync();if(!frameId)tick();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkVersion();});
renderTactics();sync().then(()=>{const params=new URLSearchParams(location.search),target=params.get('clubProfile');if(state&&target&&/^[0-9a-f-]{36}$/i.test(target))openClubProfile(target,'home');else if(state&&resumePages.has(params.get('page')))changePage(params.get('page'));});tick();
