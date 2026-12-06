import {mountFriendGames} from './friend-ui.mjs?v=98';
import {selectMatchNotice} from './match-notices.mjs?v=98';
import {availableForSlot,replaceSlot,FORMATIONS_ON_PITCH,lastResultSummary,recentForm,collectionMatches} from './career-ui.mjs';
import {managerElo} from './manager-elo.mjs';
import {renderBadge,validBadge,PALETTES,PRESETS,careerPaint} from './badges.mjs?v=98';
import {createCareerMatch,TACTIC_MODES} from './manager-tactics.mjs';
import {mountMatchFocus} from './match-focus.mjs?v=98';
let matchFocus=null;
import {FORMATIONS,advanceScheduledPlayback,readState,Pitch,snapshot,SCHEDULE} from './vendor/match-sim/integration/index.mjs';
import {bestLineup,bestFormation,formationScore,compareFormationScores,fitsRole,canField,effectiveOvr,lineupProfile,RECRUITMENT_FOCUSES} from './squad-tools.mjs?v=98';
import {escapeText as e, primaryPosition as playerPosition, rarityClass as colour, playerMarkup, playerTile, portrait, attributeBars} from './player-design.mjs';
const $=id=>document.getElementById(id);
const number=n=>Number(n).toLocaleString('en-GB');
const compactNumber=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:1});
const homeNumber=n=>n>=1000000?compactNumber.format(n):number(n);
const elo=n=>number(Math.round(n));
/* One gold treatment everywhere: the header's coin and a tabular number. */
const COIN='<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" class="coin-face"/><path class="coin-star" d="m12 7 1.5 3.1 3.4.5-2.45 2.4.58 3.4L12 14.8 8.97 16.4l.58-3.4L7.1 10.6l3.4-.5Z"/></svg>';
const gold=(n,sign='')=>`<span class="gold-amount">${COIN}<span>${sign}${number(n)}</span><span class="visually-hidden"> gold</span></span>`;
const eloTag=n=>`<span class="elo-amount"><span>${n}</span> <small>elo</small></span>`;
let statSort='goals', profilePlayer=null, profileBack='home', profileSlot=null, packFocus='auto';
let draftFormation=null, draftRevision=0;
let ownedProfile=null,savedProfile=null;
let squadSlot=9,benchQuery='',benchLimit=12,collectionFilter={query:'',role:'all',rarity:'all'},collectionLimit=30;
let boardSelection='friends', boardResult=null, boardRequest=0;
let lineupWanted=false,squadSignature='',manageMessage='',tagTimer=0,tagHeld=false,pointerKind='mouse';
let eventCursor=0,suppressEvents=true,goalTimer=0,lastPack=null,crestKey='',matchRecipe='',packSignature='';
const root=$('content');const notice=$('career-notice'),retry=$('retry');

let awayChecked=false,awayTimer=0,awayCloseTimer=0;
const awayKey=id=>'bb.away.v1.'+id;
function awayCheckpoint(s){return {at:s.serverNow,played:s.stats.played,won:s.stats.won,drawn:s.stats.drawn,lost:s.stats.lost,goals:s.stats.goalsFor,gold:s.matchGoldEarned??0,division:s.division};}
function closeAwaySummary(immediate=false){
 const dialog=$('away-summary');clearTimeout(awayTimer);clearTimeout(awayCloseTimer);
 if(!dialog.open)return;
 if(immediate||matchMedia('(prefers-reduced-motion: reduce)').matches){dialog.close();dialog.classList.remove('closing');return;}
 dialog.classList.add('closing');awayCloseTimer=setTimeout(()=>{dialog.close();dialog.classList.remove('closing');},180);
}
function updateAwaySummary(next){
 if(document.hidden||next.pendingMatches)return;
 const checkpoint=awayCheckpoint(next),key=awayKey(next.account.id);
 if(!awayChecked){
  awayChecked=true;
  let before=null;try{before=JSON.parse(localStorage.getItem(key)||'null');}catch{}
  if(before&&checkpoint.at-before.at>=60000&&checkpoint.played>before.played&&!$('guide').open&&!pendingCommand&&!$('pack-moment').classList.contains('is-open')){
   const delta=name=>Math.max(0,Number(checkpoint[name])-Number(before[name]||0));
   for(const name of ['played','won','drawn','lost','goals','gold'])$('away-'+name).textContent=number(delta(name));
   $('away-division').textContent=before.division!==checkpoint.division?checkpoint.division:'';
   const dialog=$('away-summary');dialog.classList.remove('closing');
   if(!dialog.open){dialog.showModal();awayTimer=setTimeout(()=>closeAwaySummary(),9000);}
  }
 }
 try{localStorage.setItem(key,JSON.stringify(checkpoint));}catch{}
}
const awayDialog=$('away-summary');
awayDialog.addEventListener('click',()=>closeAwaySummary());
awayDialog.addEventListener('touchmove',()=>closeAwaySummary(),{passive:true});
awayDialog.addEventListener('wheel',()=>closeAwaySummary(),{passive:true});
awayDialog.addEventListener('cancel',event=>{event.preventDefault();closeAwaySummary();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){awayChecked=false;closeAwaySummary(true);}});

let state=null,match=null,recipeKey='',page='home',busy=false,frameId=0,clockAnchor=0,performanceAnchor=0,nextSync=0,lastState=null,draftLineup=null,pendingCommand=null;
const friendGames=mountFriendGames({root,getPage:()=>page,getState:()=>state,openPage:next=>changePage(next),notify:inform});
const pitch=new Pitch($('pitch'));pitch.markerSize=13;pitch.showLabels=false;
function serverTime(){return state?clockAnchor+Math.max(0,performance.now()-performanceAnchor):Date.now()}
let noticeTimer=0;
function inform(text){clearTimeout(noticeTimer);if(notice.textContent!==text)notice.textContent=text;notice.hidden=!text;if(text&&!text.startsWith('Playing '))noticeTimer=setTimeout(()=>{notice.hidden=true;},2800);}
function setError(text){$('error').textContent=text||'';$('error').hidden=!text;retry.hidden=!text;}
function pendingKey(){return `bb.career.pending.${state?.account.id||'unknown'}`;}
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
function paintClub(snapshot){const paints=careerPaint(snapshot.account.badge);snapshot.active.fixture.teams.forEach((team,i)=>Object.assign(team,paints[i]));}
function accept(next){tidyNames(next);paintClub(next);const previous=state;state=next;clockAnchor=next.serverNow;performanceAnchor=performance.now();if(!previous)restoreCommand();
 renderBalances(previous,next);
 if(next.receipt?.type==='pack'){lastPack=next.receipt;showPackMoment(next.receipt);}
 const key=JSON.stringify(next.active.fixture);if(key!==recipeKey){recipeKey=key;clearTag();match=createCareerMatch(next.active.fixture);match.uniformColours=true;if(previous?.active.slot!==next.active.slot)lastState=null;detailSecond=-1;eventCursor=0;suppressEvents=true;clearTimeout(goalTimer);$('goal-flash').hidden=true;}
 const ownedById=new Map(state.inventory.map(p=>[p.id,p]));$('xi-rating').textContent=`${Math.floor(state.lineup.reduce((a,id,i)=>a+effectiveOvr(ownedById.get(id),state.roles[i]),0)/11)} ovr`;
 renderClaimButton();
 renderFriends();

 ownedProfile=bestFormation(state.inventory,FORMATIONS,state.formation);savedProfile=formationScore(state.inventory,state.roles,state.lineup);
 renderTactics();renderClub();renderLastResult();renderLeagueCard();renderGuide();
 if(page==='home'&&!state.journey.complete&&!guideSeen())openGuide(true);
 updateAwaySummary(next);
 const transition=state.lastDivisionChange||state.lastPromotion;
 if(transition?.to===state.division&&String(transition.id)!==state.seenDivisionChange)seenPromotion=String(transition.id);
 if(!draftLineup||draftRevision!==state.lineupRevision||next.receipt?.type==='lineup'){draftLineup=[...state.lineup];draftFormation=state.formation;draftRevision=state.lineupRevision;}
 if(next.receipt?.type==='lineup'&&manageMessage==='optimising xi…'){const r=next.receipt;manageMessage=`best xi saved · ${r.effectiveSlot!==state.active.slot?'next match':r.tick>0?'live match':'kickoff'}`;}
 if(state.pendingMatches)inform(`Playing ${number(state.pendingMatches)} missed matches…`);
 else if(next.receipt?.type==='lineup')inform(page==='squad'?'':`lineup saved · ${state.formation}`);
 else if(next.receipt?.type==='tactics')inform(page==='squad'?'':'Tactics saved');
 else if(next.receipt?.type==='pack-exchange')inform(`Pack exchanged for ${number(next.receipt.gold)} gold`);
 else if(['reward','daily-login','supply'].includes(next.receipt?.type))inform('Reward claimed');
 else if(next.receipt?.type==='match-gold')inform(`${number(next.receipt.gold)} gold claimed`);
 else if(!pendingCommand)inform('');
 nextSync=state.pendingMatches?serverTime()+500:Math.min((state.active.slot+1)*SCHEDULE.slotMs+300,state.shop.nextRefresh+300,serverTime()+15000);
 if(pendingCommand)setError('Tap Retry to finish your last action.');
 if(!previous&&page==='leaderboards')loadBoard(boardSelection);
 else if(page!=='home'&&!root.contains(document.activeElement))renderPage();
}
async function call(body){if(busy)return false;busy=true;syncing=body.action==='sync';setError(null);renderTactics();renderClaimButton();if(body.action!=='sync'&&page!=='home')renderPage();const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),28000);try{
  const res=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:abort.signal,body:JSON.stringify(body)});
  const data=await res.json();if(!res.ok){if(res.status<500&&![408,429].includes(res.status)&&body.action!=='sync')clearCommand();
if(res.status===401){$('club-action').querySelector('span:not(.action-icon)').textContent='create club';showNoClub();}throw Object.assign(Error(data.error||'Career unavailable.'),{status:res.status});}
  if(body.action!=='sync')clearCommand();accept(data);return true;
 }catch(error){if(body.auto===true)manageMessage='could not save best xi · try again';setError(error.status?error.message:'Connection lost. Try again.');nextSync=serverTime()+(error.status===409&&!pendingCommand?1000:30000);return false;}
 finally{clearTimeout(timeout);busy=false;syncing=false;renderTactics();renderClaimButton();if(page!=='home'&&(body.action!=='sync'||!root.contains(document.activeElement)))renderPage();if(queuedCommand){const next=queuedCommand;queuedCommand=null;setTimeout(next,0);}if(lineupWanted)setTimeout(flushLineup,0);}
}
function sync(){return call({action:'sync',...(seenPromotion?{seenPromotion}:{})})}
function command(action,payload={}){if(!state||(state.pendingMatches&&action!=='claim-supply'&&(action!=='claim-gold'||state.supply)))return;if(busy){if(syncing)queuedCommand=()=>command(action,payload);return;}if(pendingCommand){setError('Tap Retry to finish your last action.');return;}const cmd={action,commandId:crypto.randomUUID(),...payload};rememberCommand(cmd);return call(cmd);}
let seenPromotion=null;
/* ---------- first-run guidance ----------
   One next step at a time, worked out from the real career state: claim the
   welcome packs, open them, field the best XI, then claim match gold. The
   step is highlighted where it happens, explained on the page it opens, and
   listed in full in the guide, which opens once per club and is always
   available from account. */
function guideStep(){
 if(!state)return null;
 const j=state.journey;
 if(!j.welcomeClaimed)return {id:'welcome',page:'rewards',target:'rewards',action:'claim welcome packs'};
 if(state.freePacks&&j.packsOpened<10)return {id:'packs',page:'rewards',target:'rewards',action:`open packs · ${state.freePacks} left`};
 if(compareFormationScores(ownedProfile,savedProfile)>0)return {id:'xi',page:'squad',target:'manage-action',action:'pick your best xi'};
 if(state.claimableGold&&j.packsOpened<10)return {id:'gold',page:'rewards',target:'rewards',action:`claim ${number(state.claimableGold)} gold`};
 return null;
}
const GUIDE_HINTS={
 welcome:{page:'rewards',text:'claim the welcome gift below. it gives you 10 free packs.'},
 packs:{page:'rewards',text:'open each free pack. every player you get joins your squad straight away.'},
 xi:{page:'squad',text:'tap best xi to field your strongest players. changes save straight away.'}
};
function guideHint(on){return '';}
function guideHintBox(on){
 const step=guideStep(),hint=step&&GUIDE_HINTS[step.id];
 return hint&&hint.page===on?`<p class="guide-hint" role="note"><strong>next step</strong>${e(hint.text)}</p>`:'';
}
function renderGuide(){
 // In-page highlights belong to the page renderers; only clear home and the dock here.
 document.querySelectorAll('.coach').forEach(el=>{if(!root.contains(el))el.classList.remove('coach');});
 const step=guideStep();if(!step)return;
 const target=step.target==='rewards'?document.querySelector('.dock-tab[data-tab=rewards]'):$(step.target);
 target?.classList.add('coach');
}
function coach(selector){const el=root.querySelector(selector);if(el)el.classList.add('coach');}
const guideKey=()=>`bb.guide.${state?.account.id||'none'}`;
function guideSeen(){try{return localStorage.getItem(guideKey())==='1';}catch{return false;}}
function openGuide(auto=false){
 const dialog=$('guide');
 if(!state||dialog.open)return;
 const j=state.journey;
 const better=compareFormationScores(ownedProfile,savedProfile)>0;
 const items=[
  {done:j.welcomeClaimed,title:'claim 10 welcome packs',text:'they are waiting in rewards.'},
  {done:j.welcomeClaimed&&!state.freePacks,title:'open your packs',text:'each pack adds three players to your squad.'},
  {done:j.welcomeClaimed&&!state.freePacks&&!better,title:'pick your best xi',text:'manage game, then tap best xi. it saves straight away.'},
  {done:state.stats.played>0,title:'let the matches play',text:'matches continue every 3 minutes. collect match gold before your bank fills.'},
  j.complete?{done:true,title:'starter journey complete',text:'promotion now comes from recent results and squad strength.'}
   :{done:false,title:`reach ${j.next}`,text:`${j.played} / ${j.required} minimum matches · ${j.wins} / ${j.requiredWins} wins in the last 10`}
 ];
 const current=items.findIndex(item=>!item.done);
 $('guide-title').textContent=auto?'welcome to bitballerz.':'how to play';
 $('guide-intro').textContent=auto?'your club plays a real match every 3 minutes. here is how to get going.':'one step at a time. the next one is highlighted.';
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
 $('guide-intro').textContent='create your club and badge first. it takes about a minute, then your career starts here. already have one? log in on the same screen.';
 $('guide-steps').innerHTML='';
 $('guide-go').textContent='create your club or log in';
 $('guide-go').onclick=()=>{location.href='./?club=1';};
 $('guide-close').hidden=true;
 dialog.showModal();
}
// A background sync does not lock the controls: a tap during one is queued.
let syncing=false,queuedCommand=null;
function canChange(){return !!state&&!(busy&&!syncing)&&!state.pendingMatches&&!pendingCommand;}
/* Card density for narrow grids such as the pack reveal: rating on top, kit
   and number in the middle, surname underneath. The full name stays in the
   accessible label. */
function playerCard(player, paint=state.active.fixture.teams[0]) {
 return `<button type="button" class="player-card-entry ${colour(player)}" data-profile="${e(player.id)}" aria-label="View ${e(player.name)}, ${e(playerPosition(player))}, ${e(player.ovr)} OVR">${playerTile(player,paint.colour,paint.ink,playerPosition(player))}</button>`;
}
function playerButton(player, paint=state.active.fixture.teams[0], label='') {
 return `<button type="button" class="player-entry ${colour(player)}" data-profile="${e(player.id)}" aria-label="View ${e(player.name)}${label}">${playerMarkup(player,paint.colour,paint.ink)}</button>`;
}
function item(player, action='',source=false) {
 const origin=source&&player.sourceLeague?`<small class="market-origin">${e(player.sourceLeague)} · ${e(player.sourceClub??'')}</small>`:'';
 return `<div class="player-line${origin?' market-player':''}">${playerButton(player)}${action}${origin}</div>`;
}
function findPlayer(id){
 return state.inventory.find(p=>p.id===id) ?? state.shop.players.find(p=>p.id===id)
  ?? lastPack?.players.find(p=>p.id===id) ?? state.matchPlayers?.flat().find(p=>p.id===id);
}
function openProfile(id, slot=null){
 const p=findPlayer(id);if(!p)return;
 profilePlayer=p;profileBack=page;profileSlot=slot;changePage('player-card');
}
const DOCK_TABS={home:'home',shop:'shop',packs:'rewards',rewards:'rewards',account:'account',settings:'account',stats:'account',leaderboards:'home','club-profile':'home','friend-match':'home'};
function changePage(next){
 if(next==='tactics')next='squad';
 if(next==='elo')next='stats';
 if(next==='settings')next='account';
 if(next==='packs')next='rewards';
 if(next!=='home'){matchFocus?.close();tacticMenu(false);clearTag();}
 const previous=page;
 if(page!==next){if(previous==='club-profile'){clubProfileRequest++;clubProfileLoading=false;}document.querySelector('.phone').scrollTop=0;window.scrollTo(0,0);if(next==='account')settingsOpen.clear();}
 page=next;
 $('home').hidden=next!=='home';
 $('detail').hidden=next==='home';
 document.body.dataset.page=next;
 const tab=DOCK_TABS[next]||'';
 document.querySelectorAll('.dock-tab').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));
 if(state)renderGuide();
 if(next==='squad'&&state&&!['player-card','collection','squad'].includes(previous)){
  draftLineup=[...state.lineup];draftFormation=state.formation;draftRevision=state.lineupRevision;squadSlot=9;benchQuery='';benchLimit=12;
 }
 if(next==='match'&&previous!==next)matchRecipe='';
 if(next==='shop'&&previous!==next)shopSignature='';
 if(next==='rewards'&&previous!==next)rewardSignature='';
 if(next==='squad'&&previous!==next){squadSignature='';if(previous!=='player-card'){manageMessage='';sheetPick=null;}}
 if(next==='leaderboards'&&previous!==next&&state)loadBoard(boardSelection);
 else if(next!=='home')renderPage();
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
 const rows=liveRows().map(r=>`<button type="button" class="live-player${r.live?' is-live':''}" data-profile="${e(r.p.id)}" data-live="${r.i}"><span class="live-role">${e(r.role)}</span><span class="live-name">${e(r.p.name)}</span><strong class="live-ovr">${e(r.p.ovr??"–")}</strong><span data-k="apps">${r.apps}</span><span data-k="goals">${r.goals}</span><span data-k="assists">${r.assists}</span></button>`).join('');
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
  for(const [selector,value] of [['.live-role',r.role],['.live-name',r.p.name],['.live-ovr',r.p.ovr??'–'],...['apps','goals','assists'].map(k=>[`[data-k="${k}"]`,r[k]])]){
   const cell=row.querySelector(selector);if(cell&&cell.textContent!==String(value))cell.textContent=value;
  }
 }
}
function renderProfile(){
 const p=findPlayer(profilePlayer.id)??profilePlayer;
 const index=state.matchPlayers?.findIndex(team=>team.some(player=>player.id===p.id));
 const kit=state.active.fixture.teams[index===1?1:0];
 const stats=state.performance?.players?.[p.id]||{};
 root.innerHTML=`<section class="player-hero ${colour(p)}">${portrait(p,kit.colour,kit.ink)}<span class="player-info"><span class="player-name">${e(p.name)}</span><span class="player-position">${e(playerPosition(p))}</span></span><strong class="player-rating">${e(p.ovr??'–')}</strong><span class="player-tier">${e(p.rarity)}</span></section>
  ${p.sourceLeague?`<p class="player-origin">${e(p.sourceLeague)} · ${e(p.sourceClub??'')}</p>`:''}
  <div class="player-numbers">${[['matches',stats.appearances],['goals',stats.goals],['assists',stats.assists]].map(([label,value])=>`<div><strong>${number(value??0)}</strong><span>${label}</span></div>`).join('')}</div>
  ${profileSlot===null?'':'<button id="replace-player" class="wide career-action">swap this player</button>'}`;
 if(profileSlot!==null) $('replace-player').onclick=()=>{
  sheetPick={slot:profileSlot};manageMessage='';changePage('squad');
 };
}
function promotionCount(p){return p.requirements.filter(r=>r.value>=r.target).length;}
function promotionProgress(p){return p.requirements.reduce((sum,r)=>sum+Math.min(1,Math.max(0,r.value/r.target)),0);}
function promotionPanel(p){
 const count=promotionCount(p),total=p.requirements.length;
 return `<div class="journey-panel promotion-card"><div class="promotion-current"><small>current division</small><strong>${e(state.division)}</strong></div><div class="promotion-next"><small>next division</small><strong>${e(p.next)}</strong></div><p class="promotion-summary"><strong>${count} / ${total} targets met</strong> · 20 player packs on first promotion</p>${p.requirements.map(r=>`<div class="promotion-target ${r.value>=r.target?'met':''}"><div><span>${e(r.label)}</span><strong>${number(r.value)} / ${number(r.target)}</strong></div><progress value="${Math.min(r.value,r.target)}" max="${r.target}" aria-label="${e(r.label)}"></progress><small>${r.value>=r.target?'complete':r.key==='quality'?'improve your starting XI':r.key==='divisionPoints'?`${number(Math.max(0,r.target-r.value))} points remaining`:r.key==='wins'||r.key==='points'?'improve recent form':'keep playing'}</small></div>`).join('')}<p class="promotion-help">Win = 3 points · draw = 1 point. Promotion is automatic when every target is met.</p></div>`;
}
function masteryPanel(m){
 if(!m)return '';
 return `<section class="journey-panel mastery-panel"><div class="mastery-heading"><small>premier league mastery</small><strong>${number(m.points)} pts</strong></div>${m.next?`<div class="promotion-target"><div><span>next milestone</span><strong>${number(m.next.target)} pts</strong></div><progress value="${Math.min(m.points,m.next.target)}" max="${m.next.target}" aria-label="Premier League mastery progress"></progress><small>${number(m.next.target-m.points)} points remaining · ${m.next.packs} packs + ${gold(m.next.gold)}</small></div>`:'<p>all mastery milestones achieved</p>'}<p class="promotion-help">Earn points in the Premier League. Milestones stay completed if you are relegated.</p></section>`;
}
function renderLeague(){
 const j=state.journey,s=j.season,p=j.promotion;
 const strength=state.divisions.find(d=>d.name===state.division)?.strength;
 const progress=p?promotionPanel(p):state.premierMastery?masteryPanel(state.premierMastery):`<div class="journey-panel"><h2>${s?'Highest division reached':'Division standings'}</h2></div>`;
 const form=s?`<p>${s.formPoints} points in ${s.formPlayed} of the last ${s.formMatches} matches</p>${s.relegation?`<p>Relegation: ${s.relegation.maximumPoints} points or fewer in the last ${s.relegation.window??s.formMatches} after ${s.relegation.minimumMatches} division matches.</p>`:''}`:'';
 root.innerHTML=`<h2>${e(state.division)}</h2><p class="dim">${strength?`opponents ${strength[0]}–${strength[1]} ovr`:eloTag(elo(state.manager?.points??state.elo))}</p>${progress}<h2 class="career-heading">league table</h2><p class="dim">${state.leagueTable?.rows?.length??0} clubs · your results decide progression</p><div class="mini-table league-full">${leagueTableMarkup(state.leagueTable)}</div><h2 class="career-heading">division form</h2>${form}<div class="form-track">${(state.leagueTable?.self?.form??[]).map(v=>`<span class="form-${v.toLowerCase()}">${v}</span>`).join('')||'<span>no matches yet</span>'}</div>`;
}
function updatePromotionStrip(next){
 const progress=$('elo-progress'),p=next.journey?.promotion;
 $('current-division').textContent=next.division;
 progress.hidden=!p;
 if(p){
  const count=promotionCount(p),total=p.requirements.length;
  const points=p.requirements.find(r=>r.key==='divisionPoints');
  progress.max=points?.target??total;progress.value=points?Math.min(points.value,points.target):promotionProgress(p);
  $('tier-next').textContent=`↑ ${p.next}`;
  $('tier-count').textContent=points?`${number(points.value)}/${number(points.target)} pts`:`${count}/${total} targets met`;
  progress.setAttribute('aria-label',points?`${points.value} of ${points.target} division points; ${count} of ${total} targets met for ${p.next}`:`${count} of ${total} promotion targets met for ${p.next}`);
 }else if(next.premierMastery?.next){const m=next.premierMastery;progress.hidden=false;progress.max=m.next.target;progress.value=Math.min(m.points,m.next.target);$('tier-next').textContent='mastery';$('tier-count').textContent=`${number(m.points)}/${number(m.next.target)} pts`;progress.setAttribute('aria-label','Premier League mastery progress');}else{$('tier-next').textContent='top tier';$('tier-count').textContent='';}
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
 if(page==='league'){renderLeague();return;}
 if(page==='account'){if(!root.querySelector('.settings-card'))renderSettings();return;}
 if(page==='leaderboards'){renderBoard();return;}
 if(page==='club-profile'){renderClubProfile();refreshClubProfile();return;}
 if(page==='friend-match'){friendGames.render();return;}

 if(page==='shop'){renderShop();return;}
 if(page==='rewards'){renderRewards();return;}
 if(page==='stats'){renderStats();return;}
}
// Store only contains purchases. Earned items live in the rewards inbox.
// Buying requires two taps; claiming uses the existing atomic commands.
let shopSignature='',rewardSignature='';
const PACK_ICON='<svg class="pack-icon" viewBox="0 0 48 48" aria-hidden="true"><rect x="13" y="6" width="24" height="34" rx="4" transform="rotate(-10 25 23)" class="pack-back"/><rect x="11" y="8" width="26" height="34" rx="4" class="pack-front"/><path d="M24 17l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.2-4.1 5.8-.8Z" class="pack-star"/></svg>';
function twoTap(button,run){
 if(button.dataset.armed){clearTimeout(button._disarm);delete button.dataset.armed;run();return;}
 root.querySelectorAll('[data-armed]').forEach(b=>{clearTimeout(b._disarm);delete b.dataset.armed;b.innerHTML=b.dataset.label;});
 button.dataset.label=button.innerHTML;button.dataset.armed='1';button.innerHTML=button.dataset.confirm||'tap to confirm';
 button._disarm=setTimeout(()=>{if(button.isConnected&&button.dataset.armed){delete button.dataset.armed;button.innerHTML=button.dataset.label;}},4000);
}
function showPackMoment(receipt){
 const layer=$('pack-moment');
 $('pack-moment-kicker').textContent=receipt.free?'free pack':'new players';
 $('pack-moment-title').textContent=receipt.packName||'pack opened';
 $('pack-moment-cards').innerHTML=(receipt.players||[]).map(p=>playerCard(p)).join('');
 const gain=receipt.upgrade?.delta>0;$('pack-moment-gain').hidden=!gain;if(gain)$('pack-moment-gain').textContent=`your best xi gets +${receipt.upgrade.delta} ovr`;
 layer.hidden=false;requestAnimationFrame(()=>layer.classList.add('is-open'));
 setTimeout(()=>$('pack-moment-ok').focus(),50);
}
function hidePackMoment(){const layer=$('pack-moment');layer.classList.remove('is-open');layer.hidden=true;lastPack=null;shopSignature='';rewardSignature='';if(page==='shop'||page==='rewards')renderPage();}
function updateStoreCountdown(){const node=$('store-countdown');if(!node||!state)return;const minutes=Math.max(0,Math.ceil((state.shop.nextRefresh-serverTime())/60000));const label=minutes===0?'refreshing market…':`free refresh in ${Math.floor(minutes/60)}h ${minutes%60}m`;if(node.textContent!==label)node.textContent=label;}
function rewardIcon(kind){
 const paths={supply:'<path d="M3 7h18v14H3zM3 7l3-4h12l3 4M9 7v5h6V7M9 16h6"/>',daily:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 2 2 5-5"/>',promotion:'<path d="M7 3h10v8a5 5 0 0 1-10 0V3ZM7 5H3v3q0 5 5 5M17 5h4v3q0 5-5 5M12 16v5M7 21h10"/>',welcome:'<path d="M4 10h16v10H4zM3 6h18v4H3zM12 6v14M12 6C8 6 6 5 6 3.5 6 1 10 2 12 6Zm0 0c4 0 6-1 6-2.5C18 1 14 2 12 6Z"/>',milestone:'<path d="m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>'};
 return kind==='gold'?COIN:kind==='packs'?PACK_ICON:`<svg viewBox="0 0 24 24" aria-hidden="true">${paths[kind]||paths.milestone}</svg>`;
}
function rewardTile(kind,title,detail,button,extra=''){
 return `<div class="reward-tile reward-${kind}${extra?' '+extra:''}"><span class="reward-art">${rewardIcon(kind)}</span><div class="reward-copy"><strong>${e(title)}</strong><small>${detail}</small></div>${button}</div>`;
}
function supplyCountdown(s){const m=Math.max(0,Math.ceil((s.nextAt-serverTime())/60000));return `next in ${Math.floor(m/60)}h ${m%60}m`;}
function updateSupplyCountdown(){const s=state?.supply,node=$('supply-countdown'),b=$('claim-supply');if(!s||!node||!b)return;const ready=s.available||serverTime()>=s.nextAt,label=ready?'ready now':supplyCountdown(s),disabled=!ready||Boolean(busy&&!syncing)||Boolean(pendingCommand);if(node.textContent!==label)node.textContent=label;if(b.disabled!==disabled)b.disabled=disabled;}
function renderRewards(){
 const ready=canChange(),off=ready?'':' disabled',login=state.dailyLogin,supply=state.supply;
 const supplyReady=!!supply&&(supply.available||serverTime()>=supply.nextAt),supplyEnabled=supplyReady&&!(busy&&!syncing)&&!pendingCommand;
 const waiting=state.rewards.filter(r=>!r.claimed),amount=state.claimableGold||0;
 const stacks=state.freePackStacks??(state.freePacks>0?[{key:state.pack.key,name:state.pack.name,count:state.freePacks,available:state.pack.odds?.available!==false}]:[]);
 const goldWaiting=Boolean(state.supply&&state.pendingMatches);
 const goldReady=!!amount&&!goldWaiting&&!(busy&&!syncing)&&!pendingCommand;
 const key=JSON.stringify([waiting,login,stacks,amount,state.goldStorage,state.goldClaimRevision,state.objectives,state.premierMastery,supply,supplyReady,supplyEnabled,ready,goldReady,goldWaiting,guideStep()?.id??null]);
 if(key===rewardSignature&&root.querySelector('#reward-inbox'))return;
 rewardSignature=key;
 const summary=r=>[r.packs?`${number(r.packs)} player ${r.packs===1?'pack':'packs'}`:'',r.gold?gold(r.gold):''].filter(Boolean).join(' · ');
 const claim=r=>rewardTile(r.id==='welcome'?'welcome':r.id.startsWith('promotion:')?'promotion':r.objective?'objective':'milestone',r.title,summary(r),`<button type="button" class="career-action reward-claim" data-claim="${e(r.id)}"${off}>claim</button>`);
 const promotions=waiting.filter(r=>r.id==='welcome'||r.id.startsWith('promotion:'));
 const milestones=waiting.filter(r=>r.id!=='welcome'&&!r.id.startsWith('promotion:'));
 const objectives=(state.objectives||[]).map(o=>o.next?`<article class="objective-card"><div><strong>${e(o.title)}</strong><small>${summary(o.next)}</small></div><strong class="objective-progress">${number(o.value)} / ${number(o.next.target)}</strong><progress value="${Math.min(o.value,o.next.target)}" max="${o.next.target}" aria-label="${e(o.title)} progress"></progress></article>`:`<article class="objective-card"><div><strong>${e(o.title)}</strong><small>all targets completed</small></div><strong class="objective-progress">done</strong></article>`).join('');
 const daily=login&&!login.claimed?summary(login):'claimed today';
 root.innerHTML=`<h2 class="page-heading">Rewards</h2><div id="reward-inbox">
  <section class="reward-section" aria-label="Daily rewards and match earnings">
   ${rewardTile('gold','Match earnings',`<strong class="reward-value" id="pending-gold">${number(amount)}</strong>${state.goldStorage?' / '+number(state.goldStorage):''} gold${goldWaiting?' · settling matches':state.goldStorage&&amount>=state.goldStorage?' · bank full':''}${state.goldStorage?`<progress class="bank-progress" value="${Math.min(amount,state.goldStorage)}" max="${state.goldStorage}" aria-label="Match gold bank"></progress>`:''}`,`<button type="button" class="career-action reward-claim" id="claim-gold"${goldReady?'':' disabled'}>claim</button>`)}
   ${supply?rewardTile('supply','Supply drop',`<span id="supply-countdown">${supplyReady?'ready now':supplyCountdown(supply)}</span> · ${gold(supply.gold)}`,`<button type="button" class="career-action reward-claim" id="claim-supply"${supplyEnabled?'':' disabled'}>claim</button>`):''}
   ${rewardTile('daily','Daily reward',daily,`<button type="button" class="career-action reward-claim" id="claim-daily"${ready&&login&&!login.claimed?'':' disabled'}>${login&&!login.claimed?'claim':'claimed'}</button>`)}
  </section>
  <h3 class="page-section-heading">Career rewards</h3><section class="reward-section">${promotions.length?promotions.map(claim).join(''):'<p class="reward-empty">no division rewards waiting</p>'}</section>
  <h3 class="page-section-heading">Player packs</h3><section class="reward-section">${stacks.length?stacks.map((s,i)=>rewardTile('packs',s.name,`<strong class="reward-value">${number(s.count)}</strong> left · 3 players each`,`<button type="button" class="career-action reward-claim" ${i===0?'id="open-free-pack" ':''}data-free-pack="${e(s.key)}"${off}>${s.available===false?'swap':'open'}</button>`,`pack-${e(s.key)}`)).join(''):'<p class="reward-empty">no unopened packs</p>'}</section>
  <h3 class="page-section-heading">Objectives</h3><section class="reward-section">${milestones.map(claim).join('')}${state.division==='Premier League'?masteryPanel(state.premierMastery):''}${objectives||'<p class="reward-empty">no objectives waiting</p>'}</section>
 </div>`;
 $('claim-gold').onclick=()=>command('claim-gold',{expectedRevision:state.goldClaimRevision});
 $('claim-daily').onclick=()=>command('claim-daily',{day:login.day});
 if($('claim-supply'))$('claim-supply').onclick=()=>command('claim-supply',{expectedRevision:state.supply.revision});
 root.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>command('claim-reward',{rewardId:b.dataset.claim}));
 root.querySelectorAll('[data-free-pack]').forEach(b=>b.onclick=()=>{if(canChange())command('open-pack',{packKey:b.dataset.freePack,expectedPrice:0,focus:'auto'});});
 const step=guideStep()?.id;
 if(step==='welcome')coach('[data-claim="welcome"]');else if(step==='packs')coach('#open-free-pack');
}
function renderShop(){
 const owned=new Set(state.inventory.map(p=>p.id)),ready=canChange();
 const signature=JSON.stringify([state.gold,state.packs?.map(p=>[p.key,p.price,p.odds?.available]),state.shop.slot,state.shop.refreshPrice,state.shop.players.map(p=>p.id),state.shop.poolSize,state.shop.capacity,state.inventory.length,ready]);
 if(signature===shopSignature&&root.querySelector('#shop-packs'))return;
 shopSignature=signature;
 const packRows=(state.packs||[]).map(o=>`<article class="store-pack store-${e(o.key)}"><div class="store-pack-art">${PACK_ICON}</div><div class="store-pack-copy"><strong>${e(o.name)}</strong><small>${['squad','squad2'].includes(o.key)?`3 players · ${o.baseRange.join('–')} standard OVR`:['elite','elite2'].includes(o.key)?'premium signings · 3 players':'3 players'}</small></div><button class="career-action" data-pack="${e(o.key)}" data-confirm="buy · ${number(o.price)}"${!ready||state.gold<o.price||o.odds?.available===false?' disabled':''} aria-label="Buy ${e(o.name)} for ${number(o.price)} gold">${gold(o.price)}</button></article>`).join('');
 root.innerHTML=`<h2 class="page-heading">Shop</h2>
  <h3 class="page-section-heading">Player packs</h3><div class="store-packs" id="shop-packs">${packRows}</div>
  <div class="store-heading"><h3 class="page-section-heading">Transfer market</h3>${state.shop.manualRefresh===false?'':`<button id="refresh-store" class="career-action" data-confirm="refresh · ${number(state.shop.refreshPrice??100)}"${!ready||state.gold<(state.shop.refreshPrice??100)?' disabled':''}>refresh ${gold(state.shop.refreshPrice??100)}</button>`}</div><div class="market-meta"><p class="dim" id="store-countdown"></p>${state.shop.poolSize?`<small>${state.shop.players.length}/${state.shop.capacity??15} available · England + Europe</small>`:''}</div>
  <div class="list store-players" id="shop-store">${[...state.shop.players].filter(p=>!owned.has(p.id)).sort((a,b)=>state.shop.manualRefresh===false?a.price-b.price:0).map(p=>item(p,`<button data-buy="${e(p.id)}" class="career-action" data-confirm="buy · ${number(p.price)}"${owned.has(p.id)||state.gold<p.price||!ready?' disabled':''} aria-label="Buy ${e(p.name)} for ${number(p.price)} gold">${gold(p.price)}</button>`,true)).join('')||'<p class="reward-empty">sold out · new players at the next free refresh</p>'}</div>`;
 updateStoreCountdown();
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

const link=(label,attrs)=>`<${attrs.startsWith('href')?'a':'button type="button"'} ${attrs}>${label}<span aria-hidden="true">&rsaquo;</span></${attrs.startsWith('href')?'a':'button'}>`;
// Profile: your club, then the settings that matter. No menus.
function renderAccount(){renderSettings();}
async function clubApi(action,payload={}){
 const res=await fetch('/api/club',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',body:JSON.stringify({action,...payload})});
 const data=await res.json().catch(()=>({}));if(!res.ok)throw Object.assign(Error(data.error||'Try again.'),{status:res.status});return data;
}
// Settings: the things that matter. Logging in, club details, log out.
let settingsAccount=null,settingsNote='';const settingsOpen=new Set();
async function renderSettings(){
 const draw=()=>{
  const me=settingsAccount,owner=me?.isOwner;
  const badge=validBadge(state.account.badge)?state.account.badge:PRESETS[0];
  root.innerHTML=`<div class="account-identity"><span class="account-crest" aria-hidden="true">${validBadge(badge)?renderBadge(badge,52):''}</span><div><h2>${e(state.account.club)}</h2><p>${e(state.division)} · ${elo(state.manager?.points??state.elo)} elo</p></div></div>
   <details class="settings-card settings-collapse" data-setting="club"${settingsOpen.has('club')?' open':''}><summary>club name & username</summary>
    <label for="settings-club">Club name</label>
    <input id="settings-club" class="career-input" maxlength="28" autocomplete="off" value="${e(me?.club||state.account.club)}">
    <label for="settings-username">Username</label>
    <input id="settings-username" class="career-input" maxlength="16" autocomplete="username" autocapitalize="none" spellcheck="false" value="${e(me?.username||'')}"${owner?' readonly':''}>
    <button type="button" class="career-action wide" id="settings-save-club"${me?'':' disabled'}>save</button>
   </details>
   <details class="settings-card settings-collapse" data-setting="password"${settingsOpen.has('password')?' open':''}><summary>password</summary>
    <label for="settings-password">${me?.hasPassword?'New password':'Password'}</label>
    <input id="settings-password" class="career-input" type="password" autocomplete="new-password" maxlength="100" placeholder="at least 6 characters">
    <button type="button" class="career-action wide" id="settings-save-password"${me?'':' disabled'}>${me?.hasPassword?'change password':'set password'}</button>
   </details>
   <p id="settings-message" class="manage-status" role="status" aria-live="polite">${e(settingsNote)}</p>
   <div class="settings-card club-colour-panel"><strong>club colour</strong><div class="club-colours" role="group" aria-label="Club colour">${PALETTES.map(([name,paint],i)=>`<button type="button" class="club-swatch" data-colour="${i}" style="--club-colour:${paint}" aria-label="${e(name)}" aria-pressed="${badge.palette===i}"${me?'':' disabled'}></button>`).join('')}</div><span id="colour-status" role="status"></span></div>
   <div class="account-links">${link('club history','id="open-player-stats"')}${link('badge and kits','href="./?club=1&amp;view=badge"')}</div>
   <button type="button" class="wide settings-logout" id="settings-logout" data-confirm="tap again to log out">Log out</button>`;
  root.querySelectorAll('[data-setting]').forEach(panel=>panel.ontoggle=()=>panel.open?settingsOpen.add(panel.dataset.setting):settingsOpen.delete(panel.dataset.setting));
  const say=text=>{settingsNote=text;$('settings-message').textContent=text;};
  root.querySelectorAll('[data-colour]').forEach(button=>button.onclick=async()=>{
   const palette=Number(button.dataset.colour);
   if(!settingsAccount||!PALETTES[palette])return;
   const buttons=[...root.querySelectorAll('[data-colour]')];buttons.forEach(b=>b.disabled=true);
   const status=$('colour-status');if(status)status.textContent='saving…';
   try{
    const nextBadge={...(validBadge(settingsAccount.badge)?settingsAccount.badge:PRESETS[0]),palette,pattern:0};
    settingsAccount=(await clubApi('save',{rev:settingsAccount.rev,step:4,patch:{badge:nextBadge}})).account;
    state.account.badge=settingsAccount.badge;paintClub(state);
    if(match)match.teams.forEach((team,i)=>Object.assign(team.club,careerPaint(settingsAccount.badge)[i]));
    renderClub();root.querySelector('.account-crest').innerHTML=renderBadge(settingsAccount.badge,52);
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.colour)===palette)));
    if(status)status.textContent='saved';
    if(!busy)sync();
   }catch(error){if(status)status.textContent=error.message||'try again';if(error.status===409)try{settingsAccount=(await clubApi('session')).account}catch{}}
   finally{buttons.forEach(b=>b.disabled=false);}
  });
  $('settings-save-club').onclick=async()=>{
   const club=$('settings-club').value.trim().replace(/\s+/g,' '),username=$('settings-username').value.trim().replace(/^@/,'');
   if(club.length<2){say('Use a club name of 2 to 28 characters.');return}
   if(!/^[A-Za-z0-9_]{3,16}$/.test(username)){say('Use 3 to 16 letters, numbers or underscores.');return}
   const patch={};if(club!==me.club){patch.club=club;patch.abbreviation=abbreviation(club);}if(!owner&&username!==me.username)patch.username=username;
   if(!Object.keys(patch).length){say('Nothing to change.');return}
   $('settings-save-club').disabled=true;
   try{settingsAccount=(await clubApi('save',{rev:me.rev,step:4,patch})).account;settingsNote='Saved.';draw();sync();}
   catch(error){settingsNote=error.message;if(error.status===409)try{settingsAccount=(await clubApi('session')).account}catch{}draw();}
  };
  const field=$('settings-password'),save=$('settings-save-password');
  save.onclick=async()=>{
   const password=field.value;if(password.length<6){say('Choose a password of at least 6 characters.');field.focus();return}
   save.disabled=true;
   try{settingsAccount=(await clubApi('set-password',{password})).account;settingsNote='Password saved. Log in anywhere with @'+settingsAccount.username+'.';draw();}
   catch(error){say(error.message);save.disabled=false}
  };
  field.onkeydown=event=>{if(event.key==='Enter')save.click()};
  $('open-player-stats').onclick=()=>changePage('stats');
  $('settings-logout').onclick=event=>twoTap(event.currentTarget,async()=>{
   try{await clubApi('logout')}catch{}
   try{localStorage.setItem('bb.loggedOut','1');localStorage.removeItem('bb.complete');}catch{}
   location.href='./';
  });
 };
 settingsNote='';draw();
 try{settingsAccount=(await clubApi('session')).account}catch{settingsAccount=null}
 if(page==='account'&&!root.contains(document.activeElement))draw();
}
// Same three-letter code the club setup uses.
function abbreviation(name){const words=(name.normalize('NFKD').replace(/[^A-Za-z0-9 ]/g,'').toUpperCase().match(/[A-Z0-9]+/g)||[]);const initials=words.filter(x=>x!=='FC'&&x!=='AFC').map(w=>w[0]).join('');return (initials.length>=3?initials:words.join('').slice(0,3)).padEnd(3,'X').slice(0,3);}
function metricGrid(items){return `<div class="career-grid">${items.map(([n,v])=>`<div><strong>${e(v)}</strong>${e(n)}</div>`).join('')}</div>`;}
function clubHistoryMarkup(history,owned=false,played=0){
 const leaders=history?.leaders??[],tracked=history?.matchesTracked??0;
 const tile=r=>{
  const title=`<span class="record-label">${e(r.label)}${r.ties>1?' · joint':''}</span><strong class="record-player">${e(r.player.name)}</strong><span class="record-position">${e(r.player.position)}</span>`;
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
 root.innerHTML=`<h2 class="page-heading">Club history</h2>${metricGrid([['Played',stats.played],['Win rate',pct(stats.won,stats.played)],['Wins',stats.won],['Draws',stats.drawn],['Losses',stats.lost],['Goals',stats.goalsFor],['Conceded',stats.goalsAgainst],['Goal difference',stats.goalsFor-stats.goalsAgainst]])}
  ${clubHistoryMarkup(state.history,true,stats.played)}
  <h2 class="career-heading">Player stats</h2><label for="stat-sort">Sort by</label><select id="stat-sort" class="select">${sorts.map(([k,v])=>`<option value="${k}"${statSort===k?' selected':''}>${v}</option>`).join('')}</select>
  <div class="list">${records.map(([id,row])=>item(byId.get(id),`<span class="stat-top"><strong>${number(row[statSort]||0)}</strong><small>${sorts.find(([key])=>key===statSort)[1]}</small></span>`)).join('')||'<p class="dim">No matches played</p>'}</div>`;
 $('stat-sort').onchange=event=>{statSort=event.target.value;renderStats();};
}

function renderClaimButton(){
 const available=!!state&&(Boolean(state.claimableGold&&(!state.supply||!state.pendingMatches))||Boolean(state.freePacks)||state.rewards.some(r=>!r.claimed)||Boolean(state.dailyLogin&&!state.dailyLogin.claimed)||Boolean(state.supply&&(state.supply.available||serverTime()>=state.supply.nextAt)));
 const shortcut=$('rewards-action'),tab=document.querySelector('.dock-tab[data-tab=rewards]');
 shortcut.classList.toggle('reward-ready',available);
 tab?.classList.toggle('reward-ready',available);
 shortcut.setAttribute('aria-label',available?'View rewards, ready to claim':'View rewards');
 tab?.setAttribute('aria-label',available?'Rewards, ready to claim':'Rewards');
 $('reward-status').textContent=available?'ready to claim':'view rewards';
}
function renderBalances(previous,next){
 const gold=$('gold-amount');
 gold.textContent=homeNumber(next.gold);
 gold.closest('.currency').setAttribute('aria-label',`${number(next.gold)} gold`);
 const points=next.manager?.points??next.elo;
 $('elo').querySelector('strong').textContent=elo(points);
 const tier=next.divisions.findIndex(d=>d.name===next.division);
 $('tier-badge').textContent=tier<0?'-':String(tier+1);
 updatePromotionStrip(next);
 renderClaimButton();
}
function eloDelta(before,after){
 const delta=managerElo(after)-managerElo(before);
 return `${delta>=0?'+':''}${number(delta)}`;
}
function rankingMarkup(rows){
 return rows.map(({id,rank,club,username,badge,elo:points,you,online})=>`<button type="button" data-club="${e(id)}" class="ranking-row${you?' is-you':''}">
    <strong class="ranking-place">${rank}</strong>
    <span class="ranking-crest">${crestFor(badge,22)}</span>
    <span class="ranking-name"><strong>${e(club)}</strong><small>${online===undefined||you?'':`<i class="presence-dot ${online?'online':''}"></i>`}@${e(username)}</small></span>
    <strong>${number(points)}</strong>
  </button>`).join('');
}
function crestFor(badge,size=17){return validBadge(badge)?renderBadge(badge,size):'';}
function renderFriends(){
 const rows=(state.friends||[]).slice(0,3);
 const card=$('friends-card'),head=document.querySelector('.section-head[data-page="leaderboards"]');
 card.hidden=!rows.length;head.hidden=false;
 $('add-friends').hidden=false;
 if(!rows.length)return;
 $('friend-rows').innerHTML=rows.map(r=>`<button type="button" data-club="${e(r.id)}" class="friend-row${r.you?' is-you':''}"><strong class="friend-rank">${r.rank}</strong><span class="friend-crest">${crestFor(r.badge)}</span><span class="friend-name">${r.you?'':`<i class="presence-dot ${r.online?'online':''}" aria-label="${r.online?'active':'offline'}"></i>`}${e(r.club)}</span><strong class="friend-elo">${number(r.elo)}</strong></button>`).join('');
 $('friend-rows').querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>openClubProfile(b.dataset.club,'home'));
}
/* Fictional division emblem. No licensed crest is copied. */
function leagueBadge(index){
 const tone=['#4a4d54','#6b7280','#9ca3af','#c8cdd2','#e5e7eb','#f5b928','#67e8f9'][Math.min(Math.max(index,0),6)];
 return `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.5 28 6.5v10c0 7-5 11.5-12 14-7-2.5-12-7-12-14v-10Z" fill="none" stroke="${tone}" stroke-width="2" stroke-linejoin="round"/><path d="M16 11.5 17.9 16h4.7l-3.8 2.8 1.4 4.5L16 20.5l-4.2 2.8 1.4-4.5L9.4 16h4.7Z" fill="${tone}"/></svg>`;
}
/* Per-career simulated standings. Actual user results come from the match ledger. */
function leagueTableMarkup(table,compact=false){
 if(!table?.rows?.length)return '<p class="dim">league table unavailable</p>';
 const self=table.rows.findIndex(r=>r.you),first=Math.max(0,Math.min(self-1,table.rows.length-3));
 const rows=compact?table.rows.slice(first,first+3):table.rows;
 const header='<span class="table-row table-head"><span>#</span><span class="table-club">club</span><span>p</span><span>w</span><span>pts</span></span>';
 return header+rows.map(r=>`<span class="table-row${r.you?' is-you':''}"><span>${r.rank??'–'}</span><span class="table-club">${r.you?`<span class="table-crest">${clubCrest(17)}</span>`:''}<span>${e(r.name)}</span></span><span>${r.played}</span><span>${r.won}</span><span>${r.points}</span></span>`).join('');
}
function renderLeagueCard(){
 const p=state.journey?.promotion,season=state.journey?.season,table=state.leagueTable;
 const index=state.divisions.findIndex(d=>d.name===state.division);
 $('league-badge').innerHTML=leagueBadge(index);
 $('league-name').textContent=state.division;
 const progress=p?.requirements.find(r=>r.key==='divisionPoints')??p?.requirements.find(r=>r.key==='points'||r.key==='wins');
 $('league-sub').textContent=p&&progress?`${number(progress.value)}/${number(progress.target)} ${progress.key==='wins'?'wins':'pts'} · ${promotionCount(p)}/${p.requirements.length} targets met`:state.premierMastery?.next?`${number(state.premierMastery.points)}/${number(state.premierMastery.next.target)} mastery pts`:season?'highest division':'division standings';
 $('league-standing').textContent=table?.rank?`#${table.rank} · ${table.self.points} pts`:'0 pts';
 $('league-table').innerHTML=leagueTableMarkup(table,true);
}
function renderBoard(){
 const rows=boardResult?.rows;
 const pinned=boardResult?.self&&!rows?.some(row=>row.you);
 root.innerHTML=`<div class="friends-heading"><h2>leaderboards</h2><a class="club-link" href="./?club=1&amp;view=friends">+ add friend</a></div><nav class="filter-row" aria-label="Rankings">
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
 boardSelection=board;boardResult=null;renderBoard();
 try{
  const res=await fetch('/api/career',{
   method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',
   body:JSON.stringify({action:'leaderboard',board})
  });
  if(!res.ok)throw Error('Rankings unavailable.');
  const result=await res.json();
  if(request!==boardRequest)return;
  boardResult=result;
 }catch{
  if(request!==boardRequest)return;
  boardResult={error:'Rankings unavailable. Choose a board to retry.'};
 }
 if(page==='leaderboards')renderBoard();
}

let clubProfile=null,clubProfileBack='home',clubProfileRequest=0,clubProfileTarget=null,clubProfileLoading=false,clubProfileChecked=0,clubProfileSignature='';
async function openClubProfile(id,back='leaderboards'){
 clubProfileBack=back;clubProfileTarget=id;clubProfile=null;clubProfileSignature='';clubProfileChecked=0;clubProfileLoading=false;clubProfileRequest++;
 changePage('club-profile');await refreshClubProfile(true);
}
async function refreshClubProfile(force=false){
 if(page!=='club-profile'||!clubProfileTarget||clubProfileLoading||(!force&&Date.now()-clubProfileChecked<12000))return;
 const request=++clubProfileRequest,id=clubProfileTarget;clubProfileLoading=true;clubProfileChecked=Date.now();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
 try{
  const response=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:controller.signal,body:JSON.stringify({action:'club-profile',target:id})});
  const data=await response.json();if(!response.ok)throw Error(data.error||'Club unavailable.');
  if(request!==clubProfileRequest||page!=='club-profile')return;clubProfile=data;
 }catch{if(request!==clubProfileRequest||page!=='club-profile')return;if(!clubProfile||clubProfile.error)clubProfile={error:'Club unavailable.'};}
 finally{clearTimeout(timeout);if(request===clubProfileRequest){clubProfileLoading=false;if(page==='club-profile')renderClubProfile();}}
}
function renderClubProfile(){
 const p=clubProfile;
 if(!p||p.error){const markup=p?.error?'<p class="dim">club unavailable</p><button id="retry-club-profile" class="wide">try again</button>':'<p class="dim">loading club…</p>';if(clubProfileSignature===markup&&root.innerHTML===markup)return;clubProfileSignature=markup;root.innerHTML=markup;$('retry-club-profile')?.addEventListener('click',()=>refreshClubProfile(true));return;}
 const a=p.account,s=p.stats??{},lineup=Array.isArray(p.lineup)?p.lineup:[];
 const actions=p.you?'':p.isFriend?`<button id="challenge-club" class="wide career-action"${p.started?'':' disabled'}>challenge 1v1</button>`:p.relationship==='pending'?(p.incoming?'<button id="add-club-friend" data-operation="accept" class="wide career-action">accept friend</button>':'<p class="dim">friend request sent</p>'):'<button id="add-club-friend" data-operation="request" class="wide career-action">+ add friend</button>';
 const played=Number(s.played)||0,won=Number(s.won)||0,drawn=Number(s.drawn)||0,lost=Number(s.lost)||0,gf=Number(s.goalsFor)||0,ga=Number(s.goalsAgainst)||0,rate=played?Math.round(100*won/played):0;
 const form=(p.recent??[]).slice(0,5),resultCode=r=>r.outcome==='won'?'w':r.outcome==='lost'?'l':r.outcome==='draw'?'d':r.score?.[0]>r.score?.[1]?'w':r.score?.[0]<r.score?.[1]?'l':'d';
 const tile=(label,value,extra='')=>`<div class="club-stat ${extra}"><strong>${e(value)}</strong><span>${label}</span></div>`;
 const markup=`<div class="club-profile-title">${crestFor(a.badge,56)}<div><h2>${e(a.club)}</h2><p>@${e(a.username)}${p.isFriend?` · <i class="presence-dot ${p.online?'online':''}"></i>${p.online?'active':'offline'}`:''}</p><p>${e(p.division)}</p></div></div>
 ${p.started?`<div class="club-profile-overview">${tile('ovr',p.ovr)}${tile('elo',number(p.elo))}${tile('win rate',rate+'%')}</div>
 <section class="club-record-panel"><h3>club record</h3><div class="club-profile-record">${tile('games played',number(played),'played')}${tile('wins',number(won),'won')}${tile('draws',number(drawn),'drawn')}${tile('losses',number(lost),'lost')}</div>
 <div class="club-record-bar" role="img" aria-label="${won} wins, ${drawn} draws, ${lost} losses"><i style="flex:${won}"></i><i style="flex:${drawn}"></i><i style="flex:${lost}"></i></div>
 <div class="club-profile-goals">${tile('goals for',number(gf))}${tile('goals against',number(ga))}${tile('goal difference',(gf-ga>0?'+':'')+number(gf-ga))}</div>
 <div class="club-form"><strong>last 5</strong><div>${form.length?form.map(r=>`<span class="form-result ${resultCode(r)}" title="${e(r.opponent??'')} ${e(r.score?.join(' : ')??'')}">${resultCode(r)}</span>`).join(''):'<span>no matches yet</span>'}</div></div></section>`:'<p class="dim">career not started</p>'}
 ${actions}
 ${p.started?clubHistoryMarkup(p.history,false,played):''}
 ${p.isFriend?friendGames.listMarkup(a.id):''}
 ${p.started?`<section class="club-profile-xi"><h3>starting xi <small>${e(p.formation)} · ${lineup.length}/11</small></h3>${lineup.length?`<div class="club-profile-squad"><div class="club-profile-player club-profile-head"><span>pos</span><span>player</span><span>ovr</span><span>g</span><span>a</span></div>${lineup.map(x=>`<div class="club-profile-player"><span>${e(x.position)}</span><strong>${e(x.name)}</strong><span>${e(x.ovr)}</span><span>${number(x.goals??0)}</span><span>${number(x.assists??0)}</span></div>`).join('')}</div>`:'<p class="dim">lineup unavailable</p><button id="retry-club-profile" class="wide">refresh xi</button>'}</section>` :''}`;
 if(clubProfileSignature===markup&&root.querySelector('.club-profile-title'))return;
 clubProfileSignature=markup;root.innerHTML=markup;
 $('retry-club-profile')?.addEventListener('click',()=>refreshClubProfile(true));
 friendGames.bindList(root);
 $('challenge-club')?.addEventListener('click',()=>friendGames.invite(a.id));
 $('add-club-friend')?.addEventListener('click',async ev=>{
  const button=ev.currentTarget;button.disabled=true;
  try{await clubApi('friend',{target:a.id,op:button.dataset.operation});await refreshClubProfile(true);}
  catch(err){inform(err.message);button.disabled=false;}
 });
}
/* Opponent clubs have no badge of their own, so they get a neutral shield in
   their real kit colour rather than an invented crest. */
function kitShield(colour){
 const paint=/^#[0-9a-f]{6}$/i.test(colour)?colour:'#8b8f96';
 return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 21 5.8v7.4c0 5.2-3.7 8.5-9 10.3-5.3-1.8-9-5.1-9-10.3V5.8Z" fill="${paint}" stroke="rgba(255,255,255,.3)" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
}
function clubCrest(size){
 const badge=state.account.badge;
 return validBadge(badge)?renderBadge(badge,size):kitShield(state.active.fixture.teams[0].colour);
}
function renderClub(){
 if(!state)return;
 const teams=state.active.fixture.teams;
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
function clearTag(){clearTimeout(tagTimer);tagTimer=0;tagHeld=false;pitch.highlight=null;}
// Hover (mouse) or tap a marker on the live pitch to see who it is.
function tagPlayer(id,hold){
 const player=match?.players?.[id],teams=state?.active?.fixture?.teams;
 clearTimeout(tagTimer);tagTimer=0;tagHeld=hold;
 if(!player||!teams){pitch.highlight=null;return;}
 pitch.highlight={id,name:(player.source?.name||player.role).toLowerCase(),team:(teams[player.team]?.name||'').toLowerCase()};
 if(hold)tagTimer=setTimeout(clearTag,4000);
}
function tacticMenu(open){
 const menu=$('tactic-menu'),pill=$('tactic-pill');
 if(open===undefined)open=menu.hidden;
 menu.hidden=!open;pill.hidden=open;pill.setAttribute('aria-expanded',String(open));
 if(open)(menu.querySelector('[aria-pressed="true"]:not(:disabled)')||menu.querySelector('button:not(:disabled)'))?.focus();
}
function renderTactics(){
 const t=state?.tactics||{mode:'Balanced',press:false,manual:false};
 document.querySelectorAll('[data-tactic]').forEach(b=>{b.disabled=!canChange();b.setAttribute('aria-pressed',String(b.dataset.tactic===t.mode));});
}
// Pressing is no longer a player control: the team style is the one choice.
function chooseTactic(mode){if(canChange()&&mode!==(state.tactics?.mode||'Balanced'))command('set-tactics',{slot:state.active.slot,mode,press:false});}
function formMarkup(){
 const values=recentForm(state.recent);
 return values.length?`<div class="form-track" aria-label="Last ${values.length} results, oldest to newest">${values.map(v=>`<span class="form-${v.toLowerCase()}">${v}</span>`).join('')}</div>`:'<p class="dim">No completed matches yet.</p>';
}
function lastResultMarkup(){
 const record=state?.recent?.[0],r=lastResultSummary(record);
 return r?`<div class="last-match"><span class="result-caption">Last match · ${e(r.outcome)}</span><div class="result-score"><strong>${e(r.score)}</strong><span>vs ${e(r.opponent)}</span></div><div class="result-rewards">${gold(r.gold,'+')}${eloTag(eloDelta(record.eloBeforeMilli,record.eloAfterMilli))}</div></div>`:'';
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
  $('defence-name').textContent=String(event.playerName||player?.name||'').trim().split(/\s+/).at(-1)||'';
  clearTimeout(defenceTimer);notice.hidden=false;defenceTimer=setTimeout(()=>notice.hidden=true,qualityNotice?.priority>=7?1900:qualityNotice?.priority>=3?1600:1250);return;
 }
 goalPriorityUntil=now+1500;$('defence-notice').hidden=true;pendingActionNotice=null;
 const scorer=lastState?.players.find(p=>p.id===event.player);
 clearTimeout(goalTimer);node.hidden=false;node.classList.remove('goal-active','goal-against','defence-event');
 if(event.team===1)node.classList.add('goal-against');
 /* Goals alone occupy the pitch overlay. */
 $('goal-label').textContent=goal?(event.team===0?'goal!':'opponent goal'):event.kind==='tackle'?'tackle':'interception';
 $('goal-scorer').textContent=(event.ownGoal?'own goal · ':'')+(event.playerName||scorer?.name||state.active.fixture.teams[event.team]?.name||'');
 void node.offsetWidth;node.classList.add('goal-active');goalTimer=setTimeout(()=>{node.hidden=true;node.classList.remove('goal-active','defence-event')},1800);
}
function draftRoles(){return FORMATIONS[draftFormation].map(([role])=>role);}
// Manage game: one team sheet. Formation, players and team style on one page,
// and every change saves at once. Tap a player to pick them, then tap who to
// swap with: a substitute comes on, or two starters trade places. Team style
// reaches the live match straight away; lineup changes are applied at a safe
// ball-control moment in the current match.
let sheetPick=null;
const squadKey=()=>JSON.stringify([state.lineupRevision,state.formation,state.lineup,state.inventory.length,state.tactics,canChange(),pendingCommand?.action??null,lineupWanted,state.recent?.[0]?.slot??null,state.active.kickoffMs>serverTime(),draftFormation,draftLineup,sheetPick,benchLimit,guideStep()?.id??null,manageMessage]);
function flushLineup(){
 if(!lineupWanted||!state||busy||pendingCommand||state.pendingMatches)return;
 lineupWanted=false;
 if(draftFormation===state.formation&&draftLineup.every((id,i)=>id===state.lineup[i]))return;
 command('set-lineup',{lineup:[...draftLineup],formation:draftFormation,expectedRevision:draftRevision});
}
function changeLineup(next,formation=draftFormation,message=''){draftFormation=formation;draftLineup=next;manageMessage=message;sheetPick=null;lineupWanted=formation!==state.formation||next.some((id,i)=>id!==state.lineup[i]);renderSquad(canChange()?'':' disabled');flushLineup();}
function sheetSay(text){manageMessage=text;sheetPick=null;renderSquad(canChange()?'':' disabled');}
function tapStarter(slot){
 const roles=draftRoles(),byId=new Map(state.inventory.map(p=>[p.id,p])),here=byId.get(draftLineup[slot]);
 if(!sheetPick){sheetPick={slot};manageMessage='';return renderSquad(canChange()?'':' disabled');}
 if(sheetPick.slot===slot){sheetPick=null;return renderSquad(canChange()?'':' disabled');}
 if(sheetPick.bench){
  const incoming=byId.get(sheetPick.bench),next=replaceSlot(state.inventory,roles,draftLineup,slot,sheetPick.bench);
  return next?changeLineup(next):sheetSay(`${incoming.name} can't play ${roles[slot]}.`);
 }
 const other=sheetPick.slot,there=byId.get(draftLineup[other]);
 if(!canField(here,roles[other]))return sheetSay(`${here.name} can't play ${roles[other]}.`);
 if(!canField(there,roles[slot]))return sheetSay(`${there.name} can't play ${roles[slot]}.`);
 const next=[...draftLineup];[next[slot],next[other]]=[next[other],next[slot]];changeLineup(next);
}
function tapBench(id){
 const roles=draftRoles(),incoming=state.inventory.find(p=>p.id===id);
 if(sheetPick?.slot!==undefined){
  const slot=sheetPick.slot,next=replaceSlot(state.inventory,roles,draftLineup,slot,id);
  return next?changeLineup(next):sheetSay(`${incoming.name} can't play ${roles[slot]}.`);
 }
 sheetPick=sheetPick?.bench===id?null:{bench:id};manageMessage='';renderSquad(canChange()?'':' disabled');
}
function renderSquad(disabled){
 draftLineup??=[...state.lineup];draftFormation??=state.formation;
 const roles=draftRoles(), kit=state.active.fixture.teams[0];
 const byId=new Map(state.inventory.map(p=>[p.id,p])),rating=Math.floor(draftLineup.reduce((sum,id,i)=>sum+effectiveOvr(byId.get(id),roles[i]),0)/11);
 const unitRatings=formationScore(state.inventory,roles,draftLineup)?.groups;
 const t=state.tactics||{mode:'Balanced'};
 const saving=lineupWanted||pendingCommand?.action==='set-lineup'||pendingCommand?.action==='set-tactics';
 const beforeKickoff=state.active.kickoffMs>serverTime();
 if(sheetPick?.bench&&(!byId.has(sheetPick.bench)||draftLineup.includes(sheetPick.bench)))sheetPick=null;
 const picked=sheetPick?.bench?byId.get(sheetPick.bench):sheetPick?byId.get(draftLineup[sheetPick.slot]):null;
 const pickedRole=sheetPick?.slot!==undefined?roles[sheetPick.slot]:null;
 // While a player is picked, anyone who cannot make that swap is dimmed.
 const starterOpen=i=>!sheetPick||sheetPick.slot===i||(sheetPick.bench?canField(picked,roles[i]):canField(byId.get(draftLineup[i]),pickedRole)&&canField(picked,roles[i]));
 const tile=i=>{
  const p=byId.get(draftLineup[i]),chosen=sheetPick?.slot===i;
  const oop=!fitsRole(p,roles[i]),rating=effectiveOvr(p,roles[i]);
  return `<button type="button" class="formation-player ${colour(p)}${starterOpen(i)?'':' sheet-dim'}${oop?' out-of-position':''}" data-slot="${i}" aria-pressed="${chosen}" aria-label="${e(roles[i])}, ${e(p.name)}, ${rating} effective OVR${oop?', out of position':''}"${disabled}>${playerTile({...p,ovr:rating},kit.colour,kit.ink,roles[i])}</button>`;
 };
 const bench=state.inventory.filter(p=>!draftLineup.includes(p.id)).sort((a,b)=>b.ovr-a.ovr||a.name.localeCompare(b.name));
 if(pickedRole)bench.sort((a,b)=>Number(fitsRole(b,pickedRole))-Number(fitsRole(a,pickedRole)));
 const benchTile=p=>`<button type="button" class="formation-player bench-player ${colour(p)}${pickedRole&&!canField(p,pickedRole)?' sheet-dim':''}" data-bench="${e(p.id)}" aria-pressed="${sheetPick?.bench===p.id}" aria-label="Substitute ${e(p.name)}, ${e(playerPosition(p))}, ${p.ovr} OVR"${disabled}>${playerTile(p,kit.colour,kit.ink,playerPosition(p))}</button>`;
 const bar=picked?`<div class="sheet-bar" id="sheet-bar"><div class="sheet-picked"><strong>${e(picked.name)}</strong><span>${e(pickedRole||playerPosition(picked))} · ${picked.ovr} ovr · ${sheetPick.bench?'tap a starter':'tap who to swap with'}</span></div><button type="button" id="sheet-view">view</button><button type="button" id="sheet-cancel">cancel</button></div>`
  :`<p class="sheet-hint" id="sheet-bar">${e(manageMessage||'tap a player, then tap who to swap with')}</p>`;
 // Keep the formation strip's scroll position while re-rendering the team sheet.
 const formationScroll=$('formation')?.scrollLeft??0;
 const legalFormations=new Set(Object.keys(FORMATIONS).filter(name=>bestLineup(state.inventory,FORMATIONS[name].map(([role])=>role))));
 root.innerHTML=`<div class="manage-top"><strong>${rating} ovr · ${e(draftFormation)}</strong><span id="manage-status" role="status">${e(saving?'saving…':'saved')}</span></div>
  <div class="manage-controls" role="group" aria-label="Formation"><div class="formation-options" id="formation" role="group" aria-label="Choose formation">${Object.keys(FORMATIONS).map(name=>`<button type="button" data-formation="${e(name)}" aria-pressed="${draftFormation===name}"${disabled||(!legalFormations.has(name)?' disabled':'')}>${e(name)}</button>`).join('')}</div><button type="button" class="career-action auto-xi" id="auto-lineup"${disabled}>auto best xi</button></div>
  ${unitRatings?`<div class="xi-unit-ratings" aria-label="Unit ratings">${[['atk','FWD'],['mid','MID'],['def','DEF'],['gk','GK']].map(([label,key])=>`<span>${label} <strong>${Math.round(unitRatings[key])}</strong></span>`).join('')}</div>`:''}
  <div class="formation-pitch team-sheet" style="--formation-rows:${FORMATIONS_ON_PITCH[draftFormation].length}">${FORMATIONS_ON_PITCH[draftFormation].map(row=>`<div class="formation-row">${row.map(tile).join('')}</div>`).join('')}</div>
  ${bar}
  <div class="bench-strip" aria-label="Substitutes">${bench.map(benchTile).join('')||'<p class="dim">open packs to add substitutes</p>'}</div>
  <div class="segmented manage-style" role="group" aria-label="Team style">${TACTIC_MODES.map(mode=>`<button type="button" data-tactic="${mode}" aria-pressed="${t.mode===mode}"${disabled}>${mode}</button>`).join('')}</div>`;
 const strip=$('formation');strip.scrollLeft=formationScroll;
 const selected=strip.querySelector('[aria-pressed="true"]');if(selected){const r=selected.getBoundingClientRect(),s=strip.getBoundingClientRect();if(r.right>s.right)strip.scrollLeft+=r.right-s.right;else if(r.left<s.left)strip.scrollLeft-=s.left-r.left;}
 root.querySelectorAll('[data-formation]').forEach(b=>b.onclick=()=>{
  const formation=b.dataset.formation;if(formation===draftFormation||!canChange())return;
  const roles=FORMATIONS[formation].map(([role])=>role);
  const xi=bestLineup(state.inventory,roles);
  if(!xi)return sheetSay('not enough eligible players');
  changeLineup(xi,formation,`formation · ${formation}`);
 });
 root.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{if(canChange())tapStarter(Number(b.dataset.slot));});
 root.querySelectorAll('[data-bench]').forEach(b=>b.onclick=()=>{if(canChange())tapBench(b.dataset.bench);});
 root.querySelectorAll('#content [data-tactic]').forEach(b=>b.onclick=()=>chooseTactic(b.dataset.tactic));
 if($('sheet-view'))$('sheet-view').onclick=()=>openProfile(picked.id,sheetPick?.slot??null);
 if($('sheet-cancel'))$('sheet-cancel').onclick=()=>{sheetPick=null;renderSquad(disabled);};
 $('auto-lineup').onclick=()=>{if(!canChange())return;lineupWanted=false;sheetPick=null;manageMessage='optimising xi…';renderSquad(' disabled');command('set-lineup',{auto:true});};
 if(guideStep()?.id==='xi')coach('#auto-lineup');
 squadSignature=squadKey();
}
function renderCollection(){
 root.innerHTML=`<button class="back" id="collection-back">Back to squad</button><h2>Player collection</h2><input id="collection-search" class="career-input" type="search" placeholder="Search players" aria-label="Search players" value="${e(collectionFilter.query)}"><div class="filter-row"><select class="select" id="collection-role" aria-label="Filter position">${['all',...new Set(Object.values(FORMATIONS).flat().map(([role])=>role))].map(r=>`<option value="${e(r)}"${r===collectionFilter.role?' selected':''}>${r==='all'?'All positions':e(r)}</option>`).join('')}</select><select class="select" id="collection-rarity" aria-label="Filter rarity">${['all','diamond','super','rare','uncommon','base'].map(r=>`<option value="${r}"${r===collectionFilter.rarity?' selected':''}>${r==='all'?'All rarities':r}</option>`).join('')}</select></div><p class="dim" id="collection-count"></p><div id="collection-list" class="list"></div>`;
 $('collection-back').onclick=()=>changePage('squad');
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
// Full screen, only from the button on the pitch. Android, iPad and desktop
// use real full screen turned landscape. iPhone Safari cannot make a page
// full screen, so the full view itself turns sideways: hold the phone landscape.
function goFullscreen(){
 clearTag();
 const surface=$('match-focus-surface');
 matchFocus.open();
 if(document.fullscreenEnabled&&typeof surface.requestFullscreen==='function')
  surface.requestFullscreen().then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{});
}
function paintFrame(){
 friendGames.frame();
 const now=serverTime(),paint=performance.now();if(state&&match&&(page==='home'||page==='match')&&paint-lastPaint>=33){lastPaint=paint;const elapsed=Math.min(SCHEDULE.slotMs,Math.max(0,now-state.active.kickoffMs));const before=snapshot(match);advanceScheduledPlayback(match,elapsed);if(page==='home')pitch.draw(match,before,1);const noticeCursor=eventCursor;lastState=readState(match,{eventCursor,scoreboardMinutes:90});eventCursor=lastState.nextEventCursor;if(!suppressEvents){const goal=lastState.events.findLast(e=>e.kind==='goal'&&lastState.tick-e.tick<40);const quality=selectMatchNotice(match.events,noticeCursor,lastState.tick);if(goal)flashGoal(goal);else if(quality)flashGoal(quality.event,quality);}suppressEvents=false;$('score').textContent=lastState.score.join(' : ');const carrier=lastState.players.find(p=>p.id===lastState.possession.owner);const carrierText=carrier?carrier.name+' · '+carrier.role:lastState.ball.state==='dead'?'Out of play':'Ball in play';if($('ball-carrier').textContent!==carrierText)$('ball-carrier').textContent=carrierText;const [ph,pa]=lastState.possession.ticksByTeam;const share=ph+pa?Math.round(ph/(ph+pa)*100):50;if(homeShare!==share){homeShare=share;$('possession-home').style.width=share+'%';$('possession-home-value').textContent=share+'%';$('possession-away-value').textContent=(100-share)+'%';$('possession').setAttribute('aria-label',`Possession ${share}% ${state.active.fixture.teams[0].name}, ${100-share}% ${state.active.fixture.teams[1].name}`);}const wait=state.active.kickoffMs-now;const minute=Math.min(90,Math.floor(lastState.scoreboardSeconds/60));$('minute').textContent=state.pendingMatches?'Catching up':wait>0?`kick-off in ${Math.ceil(wait/1000)}s`:match.finished?'Full time':`${minute}'`;if(page==='match'&&Math.floor(lastState.scoreboardSeconds)!==detailSecond){detailSecond=Math.floor(lastState.scoreboardSeconds);updateLive();}}
 flushActionNotice(paint);
  if(page==='shop')updateStoreCountdown();
  if(page==='rewards')updateSupplyCountdown();
 if(state&&!busy&&!pendingCommand&&now>=nextSync)sync();
 }
function tick(){if(document.hidden){frameId=0;return;}try{paintFrame();}catch{frameId=0;setError('Match unavailable. Try again.');return;}frameId=requestAnimationFrame(tick);}
root.addEventListener('click',event=>{
 const button=event.target.closest('[data-profile]');
 if(button)openProfile(button.dataset.profile,button.dataset.fromSlot===undefined?null:Number(button.dataset.fromSlot));
});
const BACK_TO={'player-card':null,collection:'squad',rewards:'home',packs:'rewards',settings:'account',stats:'account',leaderboards:'home',match:'home'};
$('back').onclick=()=>changePage(page==='player-card'?profileBack:page==='club-profile'?clubProfileBack:BACK_TO[page]??'home');

$('club-action').addEventListener('click',event=>{if(state){event.preventDefault();changePage('account');}});$('pack-moment-ok').onclick=hidePackMoment;$('pack-moment').addEventListener('click',event=>{const card=event.target.closest('[data-profile]');if(card){const id=card.dataset.profile;hidePackMoment();openProfile(id);}});$('pack-moment').addEventListener('keydown',event=>{if(event.key==='Escape')hidePackMoment();});window.addEventListener('focus',()=>{if(state&&!busy)sync();});matchFocus=mountMatchFocus(()=>changePage('match'),document,{landscape:true,tapToOpen:false});$('match-fullscreen').onclick=event=>{event.stopPropagation();goFullscreen();};$('match-stats-open').onclick=()=>changePage('match');$('elo').onclick=()=>changePage('stats');
document.querySelectorAll('.dock-tab').forEach(b=>b.onclick=()=>changePage(b.dataset.tab));
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>changePage(b.dataset.page));retry.onclick=async()=>{if(pendingCommand)await call(pendingCommand);else await sync();if(!frameId&&!document.hidden)tick();};document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frameId);frameId=0;if(!document.hidden){lastPaint=0;sync();tick();}});document.querySelectorAll('#tactic-menu [data-tactic]').forEach(b=>b.onclick=()=>{tacticMenu(false);if(state)chooseTactic(b.dataset.tactic);});{const canvas=$('pitch');canvas.addEventListener('pointerdown',event=>{pointerKind=event.pointerType||'mouse';});canvas.addEventListener('pointermove',event=>{if(event.pointerType!=='mouse')return;const id=pitch.playerAt(event,10);canvas.style.cursor=id==null?'':'pointer';if(id!=null){if(pitch.highlight?.id!==id)tagPlayer(id,false);}else if(!tagHeld)pitch.highlight=null;});canvas.addEventListener('pointerleave',()=>{canvas.style.cursor='';if(!tagHeld)pitch.highlight=null;});canvas.addEventListener('click',event=>{const id=pitch.playerAt(event,pointerKind==='mouse'?10:20);if(id==null){clearTag();return;}tagPlayer(id,true);});}$('tactic-pill').onclick=()=>tacticMenu(true);$('tactic-menu').addEventListener('keydown',event=>{if(event.key==='Escape'){event.stopPropagation();event.preventDefault();tacticMenu(false);$('tactic-pill').focus();}});document.addEventListener('pointerdown',event=>{if(!$('tactic-menu').hidden&&!event.target.closest('#tactic-control'))tacticMenu(false);});$('guide-close').onclick=()=>$('guide').close();
$('guide').addEventListener('close',()=>{if(state)try{localStorage.setItem(guideKey(),'1');}catch{}});
// Check for new deployments on resume, without interrupting saved commands.
let checkingVersion=false;
async function checkVersion(){
 if(checkingVersion||busy||pendingCommand||lineupWanted)return;
 checkingVersion=true;
 try{
  const r=await fetch('./career-preview.html?refresh='+Date.now(),{cache:'no-store'});
  if(!r.ok)return;
  const version=new DOMParser().parseFromString(await r.text(),'text/html').querySelector('meta[name="bitballerz-version"]')?.content;
  if(version&&version!==document.querySelector('meta[name="bitballerz-version"]')?.content&&!busy&&!pendingCommand&&!lineupWanted)location.replace('./career-preview.html?refresh='+Date.now());
 }catch{}finally{checkingVersion=false;}
}
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>reg.update()).catch(()=>{});
window.addEventListener('focus',checkVersion);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkVersion();});
renderTactics();sync().then(()=>{const target=new URLSearchParams(location.search).get('clubProfile');if(state&&target&&/^[0-9a-f-]{36}$/i.test(target))openClubProfile(target,'home');});tick();
