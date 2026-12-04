import {availableForSlot,replaceSlot,FORMATIONS_ON_PITCH,lastResultSummary,recentForm,collectionMatches} from './career-ui.mjs';
import {managerElo} from './manager-elo.mjs';
import {renderBadge,validBadge} from './badges.mjs?v=64';
import {createCareerMatch} from './manager-tactics.mjs';
import {mountMatchFocus} from './match-focus.mjs?v=64';
let matchFocus=null;
import {FORMATIONS,advanceScheduledPlayback,readState,Pitch,snapshot,SCHEDULE} from './vendor/match-sim/integration/index.mjs';
import {bestLineup,fitsRole,lineupProfile,RECRUITMENT_FOCUSES} from './squad-tools.mjs';
import {escapeText as e, primaryPosition as playerPosition, rarityClass as colour, playerMarkup, playerTile, portrait, attributeBars} from './player-design.mjs';
const $=id=>document.getElementById(id);
const number=n=>Number(n).toLocaleString('en-GB');
const compactNumber=new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:1});
const homeNumber=n=>n>=1000000?compactNumber.format(n):number(n);
const elo=n=>number(Math.round(n));
let statSort='goals', profilePlayer=null, profileBack='home', profileSlot=null, packFocus='auto', oddsOpen=false;
let draftFormation=null, draftRevision=0;
let ownedProfile=null,savedProfile=null;
let squadSlot=9,benchQuery='',benchLimit=12,collectionFilter={query:'',role:'all',rarity:'all'},collectionLimit=30;
let boardSelection='friends', boardResult=null, boardRequest=0, tacticsBack='home';
let eventCursor=0,suppressEvents=true,goalTimer=0,lastPack=null,crestKey='',matchRecipe='',packSignature='';
const root=$('content');const notice=$('career-notice'),retry=$('retry');
let state=null,match=null,recipeKey='',page='home',busy=false,frameId=0,clockAnchor=0,performanceAnchor=0,nextSync=0,lastState=null,draftLineup=null,pendingCommand=null;
const pitch=new Pitch($('pitch'));pitch.markerSize=13;pitch.showLabels=false;
function serverTime(){return state?clockAnchor+Math.max(0,performance.now()-performanceAnchor):Date.now()}
function inform(text){notice.textContent=text;notice.hidden=!text}
function setError(text){$('error').textContent=text||'';$('error').hidden=!text;retry.hidden=!text;}
function pendingKey(){return `bb.career.pending.${state?.account.id||'unknown'}`;}
function rememberCommand(cmd){pendingCommand=cmd;try{if(state)sessionStorage.setItem(pendingKey(),JSON.stringify(cmd))}catch{}}
function clearCommand(){pendingCommand=null;try{if(state)sessionStorage.removeItem(pendingKey())}catch{}}
function restoreCommand(){if(pendingCommand||!state)return;try{const s=sessionStorage.getItem(pendingKey());if(s)pendingCommand=JSON.parse(s)}catch{}}
function accept(next){const previous=state;state=next;clockAnchor=next.serverNow;performanceAnchor=performance.now();if(!previous)restoreCommand();
 renderBalances(previous,next);
 if(next.receipt?.type==='pack')lastPack=next.receipt;
 const key=JSON.stringify(next.active.fixture);if(key!==recipeKey){recipeKey=key;match=createCareerMatch(next.active.fixture);lastState=null;eventCursor=0;suppressEvents=true;clearTimeout(goalTimer);$('goal-flash').hidden=true;}
 const ownedById=new Map(state.inventory.map(p=>[p.id,p]));$('xi-rating').textContent=`${Math.floor(state.lineup.reduce((a,id)=>a+(ownedById.get(id)?.ovr||0),0)/11)} ovr`;
 const rewards=state.rewards.filter(r=>!r.claimed).length+Number(!state.dailyLogin?.claimed)+(state.freePacks||0);
 const badge=$('reward-count');
 badge.textContent=rewards>9?'9+':String(rewards);badge.hidden=!rewards;
 badge.setAttribute('aria-label',`${rewards} to claim`);
 renderFriends();

 ownedProfile=lineupProfile(state.inventory,state.roles);savedProfile=lineupProfile(state.inventory,state.roles,state.lineup);
 renderTactics();renderClub();renderLastResult();renderLeagueCard();renderGuide();
 if(page==='home'&&!state.journey.complete&&!guideSeen())openGuide(true);
 const transition=state.lastDivisionChange||state.lastPromotion;
 if(transition?.to===state.division)showPromotion(transition);
 if(!draftLineup||draftRevision!==state.lineupRevision||next.receipt?.type==='lineup'){draftLineup=[...state.lineup];draftFormation=state.formation;draftRevision=state.lineupRevision;}
 if(state.pendingMatches)inform(`Playing ${number(state.pendingMatches)} missed matches…`);
 else if(next.receipt?.type==='lineup')inform('Lineup saved');
 else if(next.receipt?.type==='tactics')inform('Tactics saved');
 else if(next.receipt?.type==='pack-exchange')inform(`Pack exchanged for ${number(next.receipt.gold)} gold`);
 else if(['reward','daily-login'].includes(next.receipt?.type))inform('Reward claimed');
 else if(next.receipt?.type==='match-gold')inform(`${number(next.receipt.gold)} gold claimed`);
 else if(!pendingCommand)inform('');
 nextSync=state.pendingMatches?serverTime()+500:Math.min((state.active.slot+1)*SCHEDULE.slotMs+300,state.shop.nextRefresh+300,serverTime()+45000);
 if(pendingCommand)setError('Tap Retry to finish your last action.');
 if(!previous&&page==='leaderboards')loadBoard(boardSelection);
 else if(page!=='home'&&!root.contains(document.activeElement))renderPage();
}
async function call(body){if(busy)return false;busy=true;setError(null);renderTactics();renderClaimButton();if(body.action!=='sync'&&page!=='home')renderPage();const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),28000);try{
  const res=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:abort.signal,body:JSON.stringify(body)});
  const data=await res.json();if(!res.ok){if(res.status<500&&![408,429].includes(res.status)&&body.action!=='sync')clearCommand();
if(res.status===401){$('club-action').querySelector('span:not(.action-icon)').textContent='create club';showNoClub();}throw Object.assign(Error(data.error||'Career unavailable.'),{status:res.status});}
  if(body.action!=='sync')clearCommand();accept(data);return true;
 }catch(error){setError(error.status?error.message:'Connection lost. Try again.');nextSync=serverTime()+(error.status===409&&!pendingCommand?1000:30000);return false;}
 finally{clearTimeout(timeout);busy=false;renderTactics();renderClaimButton();if(page!=='home'&&(body.action!=='sync'||!root.contains(document.activeElement)))renderPage();}
}
function sync(){return call({action:'sync'})}
function command(action,payload={}){if(busy||!state||(state.pendingMatches&&action!=='claim-gold'))return;if(pendingCommand){setError('Tap Retry to finish your last action.');return;}const cmd={action,commandId:crypto.randomUUID(),...payload};rememberCommand(cmd);return call(cmd);}
function confirmPurchase(title, price, action){
 const dialog=$('career-confirm');
 if(dialog.open)return Promise.resolve(false);
 $('confirm-title').textContent=title;
 $('confirm-price').textContent=`${number(price)} gold`;
 $('confirm-action').textContent=action;
 dialog.returnValue='cancel';
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true});
  dialog.showModal();
 });
}
function showPromotion(p){const dialog=$('promotion-splash'),key=`bb.promotion.${state.account.id}`;try{if(localStorage.getItem(key)===p.id)return;}catch{}if(dialog.open)return;matchFocus?.close();const reward=state.rewards.find(r=>r.id===p.rewardId&&!r.claimed);$('promotion-heading').textContent=p.promoted===false?'relegated':'promoted!';dialog.classList.toggle('relegated',p.promoted===false);$('promotion-league').textContent=p.to;$('promotion-from').textContent=`from ${p.from}`;$('promotion-reset').textContent='new opponents · new table · 0 starting points';$('promotion-record').textContent=p.finished?`previous division: ${p.finished.won} wins · ${p.finished.drawn} draws · ${p.finished.points} pts`:'';$('promotion-bonus').textContent=reward?`${number(reward.gold)} gold + ${reward.packs} ${reward.packs===1?'pack':'packs'} ready to claim`:'';$('promotion-rewards').hidden=!reward;dialog.dataset.promotion=p.id;dialog.showModal();}
function dismissPromotion(go){const dialog=$('promotion-splash');try{localStorage.setItem(`bb.promotion.${state.account.id}`,dialog.dataset.promotion);}catch{}if(dialog.open)dialog.close();changePage(go?'rewards':'league');}
$('promotion-rewards').onclick=()=>dismissPromotion(true);$('promotion-close').onclick=()=>dismissPromotion(false);$('promotion-splash').addEventListener('cancel',event=>{event.preventDefault();dismissPromotion(false);});
/* ---------- first-run guidance ----------
   One next step at a time, worked out from the real career state: claim the
   welcome packs, open them, field the best XI, then claim match gold. The
   step is highlighted where it happens, explained on the page it opens, and
   listed in full in the guide, which opens once per club and is always
   available from account. */
function guideStep(){
 if(!state)return null;
 const j=state.journey;
 if(!j.welcomeClaimed)return {id:'welcome',page:'rewards',target:'shop',action:'claim welcome packs'};
 if(state.freePacks)return {id:'packs',page:'packs',target:'shop',action:`open packs · ${state.freePacks} left`};
 if(ownedProfile&&savedProfile&&ownedProfile.total>savedProfile.total)return {id:'xi',page:'squad',target:'manage-action',action:'pick your best xi'};
 if(state.claimableGold)return {id:'gold',page:null,target:'claim-gold',action:`claim ${number(state.claimableGold)} gold`};
 return null;
}
const GUIDE_HINTS={
 welcome:{page:'rewards',text:'claim the welcome reward below. it gives you 10 free packs.'},
 packs:{page:'packs',text:'open each free pack. every player you get joins your squad straight away.'},
 xi:{page:'squad',text:'tap best xi to field your strongest players, then save xi. it plays from the next match.'}
};
function guideHint(on){
 const step=guideStep(),hint=step&&GUIDE_HINTS[step.id];
 return hint&&hint.page===on?`<p class="guide-hint" role="note"><strong>next step</strong>${e(hint.text)}</p>`:'';
}
function renderGuide(){
 // In-page highlights belong to the page renderers; only clear home and the dock here.
 document.querySelectorAll('.coach').forEach(el=>{if(!root.contains(el))el.classList.remove('coach');});
 const step=guideStep();if(!step)return;
 const target=step.target==='shop'?document.querySelector('.dock-tab[data-tab=shop]'):$(step.target);
 target?.classList.add('coach');
}
function coach(selector){const el=root.querySelector(selector);if(el)el.classList.add('coach');}
const guideKey=()=>`bb.guide.${state?.account.id||'none'}`;
function guideSeen(){try{return localStorage.getItem(guideKey())==='1';}catch{return false;}}
function openGuide(auto=false){
 const dialog=$('guide');
 if(!state||dialog.open||$('promotion-splash').open||$('career-confirm').open)return;
 const j=state.journey;
 const better=ownedProfile&&savedProfile&&ownedProfile.total>savedProfile.total;
 const items=[
  {done:j.welcomeClaimed,title:'claim 10 welcome packs',text:'they are free, in shop under rewards & packs.'},
  {done:j.welcomeClaimed&&!state.freePacks,title:'open your packs',text:'each pack adds three players to your squad.'},
  {done:j.welcomeClaimed&&!state.freePacks&&!better,title:'pick your best xi',text:'manage game, then best xi and save xi.'},
  {done:state.stats.played>0,title:'let the matches play',text:'a match kicks off every 3 minutes, even while you are away. claim the gold each one earns.'},
  j.complete?{done:true,title:'starter journey complete',text:'promotion now comes from elo and squad strength.'}
   :{done:false,title:`reach ${j.next}`,text:`${j.played} / ${j.required} matches · ${j.wins} / ${j.requiredWins} wins · ${j.xiOvr} / ${j.requiredOvr} ovr`}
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
 $('guide-intro').textContent='create your club and badge first. it takes about a minute, then your career starts here. already have one? you can restore it on the same screen.';
 $('guide-steps').innerHTML='';
 $('guide-go').textContent='create or restore your club';
 $('guide-go').onclick=()=>{location.href='./?club=1';};
 $('guide-close').hidden=true;
 dialog.showModal();
}
function canChange(){return !!state&&!busy&&!state.pendingMatches&&!pendingCommand;}
function playerButton(player, paint=state.active.fixture.teams[0], label='') {
 return `<button type="button" class="player-entry ${colour(player)}" data-profile="${e(player.id)}" aria-label="View ${e(player.name)}${label}">${playerMarkup(player,paint.colour,paint.ink)}</button>`;
}
function item(player, action='') {
 return `<div class="player-line">${playerButton(player)}${action}</div>`;
}
function findPlayer(id){
 return state.inventory.find(p=>p.id===id) ?? state.shop.players.find(p=>p.id===id)
  ?? lastPack?.players.find(p=>p.id===id) ?? state.matchPlayers?.flat().find(p=>p.id===id);
}
function openProfile(id, slot=null){
 const p=findPlayer(id);if(!p)return;
 profilePlayer=p;profileBack=page;profileSlot=slot;changePage('player-card');
}
const DOCK_TABS={home:'home',shop:'shop',packs:'shop',rewards:'shop',account:'account',stats:'account',leaderboards:'account',elo:'account',tactics:'account'};
function changePage(next){
 if(next!=='home')matchFocus?.close();
 const previous=page;
 if(page!==next)document.querySelector('.phone').scrollTop=0;
 if(next==='tactics'&&previous!=='tactics')tacticsBack=previous;
 page=next;
 $('home').hidden=next!=='home';
 $('tactics-page').hidden=next!=='tactics';
 $('detail').hidden=next==='home'||next==='tactics';
 document.body.dataset.page=next;
 const tab=DOCK_TABS[next]||'';
 document.querySelectorAll('.dock-tab').forEach(b=>b.setAttribute('aria-current',String(b.dataset.tab===tab)));
 if(state)renderGuide();
 if(next==='squad'&&state&&!['player-card','collection','squad'].includes(previous)){
  draftLineup=[...state.lineup];draftFormation=state.formation;draftRevision=state.lineupRevision;squadSlot=9;benchQuery='';benchLimit=12;
 }
 if(next==='match'&&previous!==next)matchRecipe='';
 if(next==='packs'&&previous!==next)packSignature='';
 if(next==='leaderboards'&&previous!==next&&state)loadBoard(boardSelection);
 else if(next!=='home')renderPage();
}
function matchDetails(){
 const [home,away]=state.active.fixture.teams,t=lastState;
 const [x,y]=t?.possession?.ticksByTeam||[0,0],pct=x+y?Math.round(x/(x+y)*100):50;
 const stats=`<h2>Match stats</h2><div class="match-stats"><div><strong>${t?.score?.[0]??0}</strong>${e(home.name)}</div><div><strong>${t?.score?.[1]??0}</strong>${e(away.name)}</div><div><strong>${pct}%</strong>Possession</div><div><strong>${100-pct}%</strong>Possession</div></div>`;
 if(!state.matchPlayers)return stats;
 return stats+`<details class="match-players"><summary>Lineups</summary>${[home,away].map((team,i)=>`<h2>${e(team.name)}</h2><div class="list">${state.matchPlayers[i].map(p=>playerButton(p,team)).join('')}</div>`).join('')}</details>`;
}
function renderProfile(){
 const p=findPlayer(profilePlayer.id)??profilePlayer;
 const index=state.matchPlayers?.findIndex(team=>team.some(player=>player.id===p.id));
 const kit=state.active.fixture.teams[index===1?1:0];
 const stats=state.performance?.players?.[p.id]||{};
 const keeper=playerPosition(p)==='GK';
 const metrics=keeper?[['Saves',stats.saves],['Clean sheets',stats.cleanSheets]]:
  [['Tackles',stats.tackles],['Interceptions',stats.interceptions],['Shots',stats.shots]];
 const history=(stats.recent||[]).map(r=>`<div class="career-item"><span>${e(r.opponent)}<small>${e(r.role)} · ${keeper?`${r.saves} saves`:`${r.goals} goals · ${r.assists} assists`}</small></span><strong>${r.score.join(' : ')}</strong></div>`).join('');
 const secondary=(p.secondaryPositions||[]).join(' · ');
 const roles=[...new Set(Object.values(FORMATIONS).flat().map(([role])=>role))].filter(role=>fitsRole(p,role)).join(' · ');
 root.innerHTML=`<section class="player-hero ${colour(p)}">${portrait(p,kit.colour,kit.ink)}<span class="player-info"><span class="player-name">${e(p.name)}</span><span class="player-position">${e(playerPosition(p))}</span></span><strong class="player-rating">${e(p.ovr??'–')}</strong><span class="player-tier">${e(p.rarity)}</span></section>
  ${profileSlot===null?'': '<button id="replace-player" class="wide career-action">Replace player</button>'}
  <div class="profile-positions"><span>Primary <strong>${e(playerPosition(p))}</strong></span>${p.nationalityCode?`<span>Nationality <strong>${e(p.nationalityCode)}</strong></span>`:''}${secondary?`<span>Secondary <strong>${e(secondary)}</strong></span>`:''}<span>Suitable roles <strong>${e(roles)}</strong></span></div>
  <h2 class="career-heading">Attributes</h2>${p.attributeStatus==='reference-exact'?'':'<p class="dim">Provisional ratings</p>'}${attributeBars(p)}
  <h2 class="career-heading">Career totals</h2>${metricGrid([['Appearances',stats.appearances],['Goals',stats.goals],['Assists',stats.assists],...metrics].map(([label,value])=>[label,number(value??0)]))}
  <h2 class="career-heading">Recent matches</h2><div class="list">${history||'<p class="dim">No recent matches</p>'}</div>`;
 if(profileSlot!==null) $('replace-player').onclick=()=>{
  squadSlot=profileSlot;benchQuery='';benchLimit=12;changePage('squad');$('bench-heading').scrollIntoView({block:'start'});
 };
}
function renderLeague(){
 const j=state.journey,s=j.season;
 let progress='';
 if(!j.complete)progress=`<div class="journey-panel"><h2>Next · ${e(j.next)}</h2><progress value="${j.played}" max="${j.required}"></progress><p>${j.played} / ${j.required} matches · ${j.wins} / ${j.requiredWins} wins</p><p>Squad ${j.xiOvr} / ${j.requiredOvr} OVR · ${j.signings} / ${j.requiredSignings} signings</p></div>`;
 if(s)progress=`<div class="journey-panel"><h2>Season ${s.number}</h2><progress value="${s.played}" max="${s.total}"></progress><p>${s.played} / ${s.total} matches · ${s.points} points</p>${s.next?`<h2>Next · ${e(s.next)}</h2><p>${s.chance===null?'Season just started':`${s.chance}% estimated promotion chance`}</p><p>Squad strength ${s.quality} / ${s.requiredQuality} minimum</p>`:''}${s.last?`<p>Last season · ${s.last.to===s.last.from?'Stayed up':e(s.last.to)}</p>`:''}</div>`;
 root.innerHTML=`<h2>${e(state.division)}</h2><p class="dim">${elo(state.manager?.points??state.elo)} Elo</p>${progress}<h2 class="career-heading">league table</h2><p class="dim">simulated division · ${state.leagueTable?.rows?.length??0} clubs</p><div class="mini-table league-full">${leagueTableMarkup(state.leagueTable)}</div><h2 class="career-heading">division form</h2><div class="form-track">${(state.leagueTable?.self?.form??[]).map(v=>`<span class="form-${v.toLowerCase()}">${v}</span>`).join('')||'<span>no matches yet</span>'}</div><h2 class="career-heading">Divisions</h2><div class="list">${[...state.divisions].reverse().map(d=>`<div class="career-item ${state.division===d.name?'career-current':''}"><span>${e(d.name)}</span></div>`).join('')}</div>`;
}
function renderPage(){if(page==='home'||page==='tactics')return;if(!state){root.innerHTML='<h2>no club yet</h2><p class="dim">Create or restore your club to start your career.</p><a class="club-link career-action" href="./?club=1">create or restore your club</a>';return;}
 const disabled=canChange()?'':' disabled';const owned=new Set(state.inventory.map(p=>p.id));
 if(page==='match'){
  // tick() already updates the live score and possession in place, so only
  // rebuild when the fixture itself changes. Re-rendering on every sync threw
  // away the open Lineups disclosure before its toggle event could fire.
  if(matchRecipe===recipeKey&&root.querySelector('.match-players'))return;
  matchRecipe=recipeKey;
  root.innerHTML=matchDetails();
  return;
 }
 if(page==='player-card'){renderProfile();return;}
 if(page==='squad'){renderSquad(disabled);return;}
 if(page==='collection'){renderCollection();return;}
 if(page==='league'){renderLeague();return;}
 if(page==='account'){renderAccount();return;}
 if(page==='leaderboards'){renderBoard();return;}
 if(page==='elo'){root.innerHTML=`<h2>${elo(state.manager?.points??state.elo)} elo</h2><p class="dim">${e(state.division)}</p><div class="career-grid">${[['played',state.stats.played],['won',state.stats.won],['drawn',state.stats.drawn],['lost',state.stats.lost]].map(([n,v])=>`<div><strong>${number(v)}</strong>${n}</div>`).join('')}</div><h2 class="career-heading">recent matches</h2><div class="list">${state.recent.map(r=>`<div class="career-item"><span>${e(r.opponent)}<small>${eloDelta(r.eloBeforeMilli,r.eloAfterMilli)} Elo · +${r.gold} gold</small></span><strong class="career-result-${r.outcome==='won'?'win':r.outcome==='lost'?'lost':'draw'}">${r.score.join(' : ')}</strong></div>`).join('')||'<p class="dim">No completed matches yet.</p>'}</div>`;return;}
 if(page==='shop'){
  root.innerHTML=`<h2>Shop</h2><p class="career-price">${number(state.gold)} gold</p><div class="account-links"><button type="button" id="shop-rewards">rewards &amp; packs<span aria-hidden="true">&rsaquo;</span></button></div><h2 class="career-heading">Daily Store</h2><div class="list">${state.shop.players.map(p=>item(p,`<button data-buy="${e(p.id)}" class="career-action"${owned.has(p.id)||state.gold<p.price||!canChange()?' disabled':''} aria-label="Buy ${e(p.name)}">${owned.has(p.id)?'Owned':number(p.price)}</button>`)).join('')}</div>`;
  $('shop-rewards').onclick=()=>changePage('rewards');
  root.querySelectorAll('[data-buy]').forEach(b=>b.onclick=async()=>{
   if(!canChange())return;
   const p=state.shop.players.find(x=>x.id===b.dataset.buy);
   const shopSlot=state.shop.slot;
   if(await confirmPurchase(p.name,p.price,'Buy player'))command('buy-player',{playerId:p.id,shopSlot,expectedPrice:p.price});
  });return;
 }
 if(page==='rewards'){renderRewards(disabled);return;}
 if(page==='stats'){renderStats();return;}
 if(page==='packs')renderPacks();
}
function renderPacks(){
 const pack=state.pack;
 // Only rebuild when something actually changed, so a periodic sync cannot
 // tear the Pack odds disclosure out of the DOM before its toggle fires.
 const signature=JSON.stringify([state.gold,state.freePacks,pack,lastPack?.players?.map(p=>p.id)??null,canChange(),packFocus]);
 if(signature===packSignature&&root.querySelector('#pack-odds'))return;
 packSignature=signature;
 const ownedOdds=pack.odds, last=lastPack?.players;
 const tiers=['base','rare','legendary','diamond'];
 const pct=value=>Number(value.toFixed(3))+'%';
 const odds=ownedOdds?.available?`<div class="pack-odds"><table><thead><tr><th>Rarity</th><th>1</th><th>2</th><th>3</th><th>Pack</th></tr></thead><tbody>${tiers.map(tier=>`<tr><th class="rarity rarity-${tier}" scope="row"><span class="player-name">${tier}</span></th>${ownedOdds.slots.map(slot=>`<td>${pct(slot[tier])}</td>`).join('')}<td>${pct(ownedOdds.atLeastOne[tier])}</td></tr>`).join('')}</tbody></table></div>`:'<p class="dim">Pool exhausted</p>';
 const focus=pack.focusAllowed?`<label for="pack-focus">Position focus</label><select id="pack-focus" class="select">${RECRUITMENT_FOCUSES.map(x=>`<option value="${x.id}"${packFocus===x.id?' selected':''}>${e(x.label)}</option>`).join('')}</select>`:'';
 const gain=lastPack?.upgrade?.delta>0?`<p class="dim">Best XI +${lastPack.upgrade.delta} OVR</p>`:'';
 root.innerHTML=`<h2>${e(pack.name)}</h2>${guideHint('packs')}<p class="career-price">${number(state.gold)} gold</p>
  ${focus}<button class="wide career-action" id="open-pack"${!canChange()||(!pack.free&&(state.gold<pack.price||ownedOdds?.available===false))?' disabled':''}>${pack.free?ownedOdds?.available===false?'Exchange free pack':`Open free pack · ${state.freePacks} left`:`Open pack · ${number(pack.price)} gold`}</button>
  <details id="pack-odds"${oddsOpen?' open':''}><summary>Pack odds</summary>${odds}</details>
  ${last?`<h2 class="career-heading">New players</h2><div class="list pack-reveal">${last.map(p=>playerButton(p)).join('')}</div>${gain}<button class="wide" id="pack-squad">Squad</button>`:''}`;
 $('pack-odds').ontoggle=event=>{if(event.target.isConnected)oddsOpen=event.target.open;};
 if($('pack-focus'))$('pack-focus').onchange=event=>{packFocus=event.target.value;};
 $('open-pack').onclick=async()=>{
  if(!canChange())return;
  const quote={packKey:pack.key,expectedPrice:pack.price,focus:pack.focusAllowed?packFocus:'auto'};
  if(pack.free||await confirmPurchase(pack.name,pack.price,'Open pack')){
   command('open-pack',quote);
  }
 };
 if($('pack-squad'))$('pack-squad').onclick=()=>changePage('squad');
 const step=guideStep()?.id;
 if(step==='packs')coach('#open-pack');
 else if(step==='xi')coach('#pack-squad');
}

function renderRewards(disabled){
 const available=state.rewards.filter(r=>!r.claimed);
 const login=state.dailyLogin;
 const rewardSummary=r=>[r.gold?`${number(r.gold)} gold`:'',r.packs?`${r.packs} ${r.packs===1?'pack':'packs'}`:''].filter(Boolean).join(' · ');
 const rows=available.map(r=>`<div class="career-item reward-card">
   <div><strong>${e(r.title)}</strong><small>${rewardSummary(r)}</small></div>
   <button class="career-action" data-claim="${e(r.id)}"${disabled}>Claim</button>
  </div>`).join('');
 const daily=login?`<div class="career-item reward-card">
   <div><strong>Daily login</strong><small>${login.claimed?'Claimed today':rewardSummary(login)}</small></div>
   <button class="career-action" id="claim-daily"${disabled||(login.claimed?' disabled':'')}>Claim</button>
  </div>`:'';
 root.innerHTML=`<h2>Rewards &amp; Packs</h2>${guideHint('rewards')}<div class="reward-balance">
    <strong>${number(state.freePacks)}</strong><span>free packs available</span><button id="reward-packs">Open packs</button>
  </div><div class="list">${daily}${rows}</div>`;
 root.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>command('claim-reward',{rewardId:b.dataset.claim}));
 if($('claim-daily'))$('claim-daily').onclick=()=>command('claim-daily',{day:login.day});
 $('reward-packs').onclick=()=>changePage('packs');
 const step=guideStep()?.id;
 if(step==='welcome')coach('[data-claim="welcome"]');
 else if(step==='packs')coach('#reward-packs');
}

function renderAccount(){
 const badge=state.account.badge;
 root.innerHTML=`<div class="account-identity"><span class="account-crest" aria-hidden="true">${validBadge(badge)?renderBadge(badge,52):''}</span><div><h2>${e(state.account.club)}</h2><p>${e(state.division)} · ${elo(state.manager?.points??state.elo)} elo</p></div></div>
  <div class="account-links">
   <button type="button" id="open-guide" class="career-action">how to play<span aria-hidden="true">&rsaquo;</span></button>
   <a href="./?club=1">club profile and badge<span aria-hidden="true">&rsaquo;</span></a>
   <a href="./?club=1&amp;view=friends">friends<span aria-hidden="true">&rsaquo;</span></a>
   <button type="button" data-page="leaderboards">rankings<span aria-hidden="true">&rsaquo;</span></button>
   <button type="button" data-page="stats">club and player stats<span aria-hidden="true">&rsaquo;</span></button>
   <button type="button" data-page="elo">match history<span aria-hidden="true">&rsaquo;</span></button>
   <button type="button" data-page="tactics">tactics<span aria-hidden="true">&rsaquo;</span></button>
   <a href="./match-preview.html">exhibition preview<span aria-hidden="true">&rsaquo;</span></a>
  </div>`;
 root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>changePage(b.dataset.page));
 $('open-guide').onclick=()=>openGuide(false);
}
function metricGrid(items){return `<div class="career-grid">${items.map(([n,v])=>`<div><strong>${e(v)}</strong>${e(n)}</div>`).join('')}</div>`;}
function renderStats(){
 const p=state.performance,stats=state.stats,players=state.inventory,byId=new Map(players.map(x=>[x.id,x]));
 const pct=(a,b)=>b?`${Math.round(a/b*100)}%`:'0%';
 const sorts=[['goals','Goals'],['assists','Assists'],['appearances','Appearances'],['tackles','Tackles'],['interceptions','Interceptions'],['saves','Saves'],['cleanSheets','Clean sheets']];
 const records=Object.entries(p?.players||{}).filter(([id])=>byId.has(id)).sort((a,b)=>(b[1][statSort]||0)-(a[1][statSort]||0)||b[1].appearances-a[1].appearances);
 root.innerHTML=`<h2>Club stats</h2>${metricGrid([['Played',stats.played],['Win rate',pct(stats.won,stats.played)],['Wins',stats.won],['Draws',stats.drawn],['Losses',stats.lost],['Goals',stats.goalsFor],['Conceded',stats.goalsAgainst],['Goal difference',stats.goalsFor-stats.goalsAgainst]])}
  <h2 class="career-heading">Player stats</h2><label for="stat-sort">Sort by</label><select id="stat-sort" class="select">${sorts.map(([k,v])=>`<option value="${k}"${statSort===k?' selected':''}>${v}</option>`).join('')}</select>
  <div class="list">${records.map(([id,row])=>item(byId.get(id),`<span class="stat-top"><strong>${number(row[statSort]||0)}</strong><small>${sorts.find(([key])=>key===statSort)[1]}</small></span>`)).join('')||'<p class="dim">No matches played</p>'}</div>`;
 $('stat-sort').onchange=event=>{statSort=event.target.value;renderStats();};
}

function renderClaimButton(){
 const amount=state?.claimableGold??0;
 $('pending-gold').textContent=homeNumber(amount);
 $('claim-gold').setAttribute('aria-label',`Claim ${number(amount)} match gold`);
 $('claim-gold').disabled=busy||!amount||Boolean(pendingCommand);
}
function renderBalances(previous,next){
 const gold=$('gold-amount');
 gold.textContent=homeNumber(next.gold);
 gold.closest('.currency').setAttribute('aria-label',`${number(next.gold)} gold`);
 const points=next.manager?.points??next.elo;
 $('elo').querySelector('strong').textContent=elo(points);
 const tier=next.divisions.findIndex(d=>d.name===next.division);
 $('tier-badge').textContent=tier<0?'-':String(tier+1);
 const progress=$('elo-progress'),target=next.manager?.next,journey=next.journey;
 progress.hidden=!target&&journey?.complete!==false;
 // During the starter journey promotion is by matches and wins, so the strip
 // follows the same real target as the league card and the guide.
 if(journey&&!journey.complete){
  progress.max=Math.max(1,journey.required);
  progress.value=Math.min(journey.played,progress.max);
  $('tier-next').textContent=`next · ${journey.next}`;
  $('tier-count').textContent=`${journey.played} / ${journey.required}`;
  progress.setAttribute('aria-label',`${journey.played} of ${journey.required} qualifying matches for ${journey.next}`);
 }else if(target){
  progress.max=Math.max(1,target.points-target.from);
  progress.value=Math.max(0,Math.min(progress.max,points-target.from));
  $('tier-next').textContent=`next · ${target.name}`;
  $('tier-count').textContent=`${elo(points)} / ${elo(target.points)}`;
  progress.setAttribute('aria-label',`${elo(points)} of ${elo(target.points)} Elo for ${target.name}`);
 }else{$('tier-next').textContent='top tier';$('tier-count').textContent='';}
 renderClaimButton();
 if(next.receipt?.type!=='match-gold'||previous?.goldClaimRevision===next.goldClaimRevision
   ||matchMedia('(prefers-reduced-motion: reduce)').matches||page!=='home')return;
 const from=$('pending-gold').getBoundingClientRect(),to=gold.getBoundingClientRect();
 const marker=document.createElement('span');
 marker.className='gold-transfer';marker.textContent=`+${number(next.receipt.gold)}`;
 marker.style.left=`${from.left}px`;marker.style.top=`${from.top}px`;
 marker.setAttribute('aria-hidden','true');document.body.append(marker);
 const motion=marker.animate([
  {transform:'translate(0,0)',opacity:1},
  {transform:`translate(${to.left-from.left}px,${to.top-from.top}px) scale(.72)`,opacity:0}
 ],{duration:470,easing:'ease-out'});
 motion.finished.then(()=>gold.animate([{opacity:.55},{opacity:1}],{duration:220}),()=>{}).finally(()=>marker.remove());
}
function eloDelta(before,after){
 const delta=managerElo(after)-managerElo(before);
 return `${delta>=0?'+':''}${number(delta)}`;
}
function rankingMarkup(rows){
 return rows.map(({rank,club,username,badge,elo:points,you})=>`<div class="ranking-row${you?' is-you':''}">
    <strong class="ranking-place">${rank}</strong>
    <span class="ranking-crest">${crestFor(badge,22)}</span>
    <span class="ranking-name"><strong>${e(club)}</strong><small>@${e(username)}</small></span>
    <strong>${number(points)}</strong>
  </div>`).join('');
}
function crestFor(badge,size=17){return validBadge(badge)?renderBadge(badge,size):'';}
function renderFriends(){
 const rows=(state.friends||[]).slice(0,3);
 const card=$('friends-card'),head=document.querySelector('.section-head[data-page="leaderboards"]');
 card.hidden=head.hidden=!rows.length;
 $('add-friends').hidden=Boolean(rows.length);
 if(!rows.length)return;
 $('friend-rows').innerHTML=rows.map(r=>`<span class="friend-row${r.you?' is-you':''}"><strong class="friend-rank">${r.rank}</strong><span class="friend-crest">${crestFor(r.badge)}</span><span class="friend-name">${e(r.club)}</span><strong class="friend-elo">${number(r.elo)}</strong></span>`).join('');
}
/* Fictional division emblem. No licensed crest is copied. */
function leagueBadge(index){
 const tone=['#4a4d54','#6b7280','#9ca3af','#c8cdd2','#e5e7eb','#f5b928','#67e8f9'][Math.min(Math.max(index,0),6)];
 return `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2.5 28 6.5v10c0 7-5 11.5-12 14-7-2.5-12-7-12-14v-10Z" fill="none" stroke="${tone}" stroke-width="2" stroke-linejoin="round"/><path d="M16 11.5 17.9 16h4.7l-3.8 2.8 1.4 4.5L16 20.5l-4.2 2.8 1.4-4.5L9.4 16h4.7Z" fill="${tone}"/></svg>`;
}
/* Per-career simulated standings. Career totals remain in account stats. */
function leagueTableMarkup(table,compact=false){
 if(!table?.rows?.length)return '<p class="dim">league table unavailable</p>';
 const self=table.rows.findIndex(r=>r.you),first=Math.max(0,Math.min(self-1,table.rows.length-3));
 const rows=compact?table.rows.slice(first,first+3):table.rows;
 const header='<span class="table-row table-head"><span>#</span><span class="table-club">club</span><span>p</span><span>w</span><span>pts</span></span>';
 return header+rows.map(r=>`<span class="table-row${r.you?' is-you':''}"><span>${r.rank??'–'}</span><span class="table-club">${r.you?`<span class="table-crest">${clubCrest(17)}</span>`:''}<span>${e(r.name)}</span></span><span>${r.played}</span><span>${r.won}</span><span>${r.points}</span></span>`).join('');
}
function renderLeagueCard(){
 const j=state.journey,season=j?.season,table=state.leagueTable;
 const index=state.divisions.findIndex(d=>d.name===state.division);
 $('league-badge').innerHTML=leagueBadge(index);
 $('league-name').textContent=state.division;
 $('league-sub').textContent=season?`season ${season.number} · ${season.played} / ${season.total} matches`:j&&!j.complete?`${j.played} / ${j.required} matches · ${j.wins} / ${j.requiredWins} wins`:'division standings';
 $('league-standing').textContent=table?.rank?`#${table.rank} · ${table.self.points} pts`:'0 pts';
 $('league-table').innerHTML=leagueTableMarkup(table,true);
}
function renderBoard(){
 const rows=boardResult?.rows;
 const pinned=boardResult?.self&&!rows?.some(row=>row.you);
 root.innerHTML=`<h2>Leaderboards</h2><nav class="filter-row" aria-label="Rankings">
   <button data-board="friends" aria-pressed="${boardSelection==='friends'}">Friends</button>
   <button data-board="overall" aria-pressed="${boardSelection==='overall'}">Overall</button>
  </nav><div class="ranking-list">${rows?.length?rankingMarkup(rows)+(pinned?rankingMarkup([boardResult.self]):''):
   `<p class="dim" role="status">${e(boardResult?.error??(rows?'No clubs yet.':'Loading rankings…'))}</p>`}</div>`;
 root.querySelectorAll('[data-board]').forEach(b=>b.onclick=()=>loadBoard(b.dataset.board));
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
 const key=JSON.stringify([state.account.badge,teams[0].colour,teams[1].colour,teams[0].name,teams[1].name]);
 if(key!==crestKey){
  crestKey=key;
  $('club-action-crest').innerHTML=clubCrest(27);
  $('home-crest').innerHTML=clubCrest(26);
  $('away-crest').innerHTML=kitShield(teams[1].colour);
  $('home-code').textContent=teams[0].name;
  $('away-code').textContent=teams[1].name;
 }
 $('tactic-pill').textContent=state.tactics?.mode||'Balanced';
}
function renderTactics(){
 const t=state?.tactics||{mode:'Balanced',press:false,manual:false};
 document.querySelectorAll('[data-tactic]').forEach(b=>{b.disabled=!canChange();b.setAttribute('aria-pressed',String(b.dataset.tactic===t.mode));});
 $('press-toggle').disabled=!canChange();$('press-toggle').setAttribute('aria-pressed',String(t.press));
 $('press-status').textContent=t.press?'On':'Off';
 $('tactic-saved').textContent=t.manual?'':'Auto';
 $('tactic-help').textContent=pendingCommand?.action==='set-tactics'?'Saving…':t.mode==='Attacking'?'+8–17% attack':t.mode==='Defensive'?'+8–17% defence':'Normal play';
 $('tactic-help').hidden=false;
}
function formMarkup(){
 const values=recentForm(state.recent);
 return values.length?`<div class="form-track" aria-label="Last ${values.length} results, oldest to newest">${values.map(v=>`<span class="form-${v.toLowerCase()}">${v}</span>`).join('')}</div>`:'<p class="dim">No completed matches yet.</p>';
}
function renderLastResult(){
 const record=state?.recent?.[0],r=lastResultSummary(record);
 const focusResult=$('focus-result');
 focusResult.hidden=!r;
 if(!r)return;
 focusResult.innerHTML=`<span class="result-caption">Full time · ${e(r.outcome)}</span><div class="result-score"><strong>${e(r.score)}</strong><span>vs ${e(r.opponent)}</span></div><div class="result-rewards"><span>+${number(r.gold)} gold</span><span>${eloDelta(record.eloBeforeMilli,record.eloAfterMilli)} Elo</span></div>`;
}
function flashGoal(event){
 const scorer=lastState?.players.find(p=>p.id===event.player),node=$('goal-flash');
 clearTimeout(goalTimer);node.hidden=false;node.classList.remove('goal-active','goal-against');if(event.team===1)node.classList.add('goal-against');
 $('goal-label').textContent=event.team===0?'GOAL!':'Opponent goal';
 $('goal-scorer').textContent=(event.ownGoal?'Own goal · ':'')+(scorer?.name||state.active.fixture.teams[event.team]?.name||'');
 void node.offsetWidth;node.classList.add('goal-active');goalTimer=setTimeout(()=>{node.hidden=true;node.classList.remove('goal-active')},1800);
}
function draftRoles(){return FORMATIONS[draftFormation].map(([role])=>role);}
function renderSquad(disabled){
 draftLineup??=[...state.lineup];draftFormation??=state.formation;
 const roles=draftRoles(), kit=state.active.fixture.teams[0];
 const byId=new Map(state.inventory.map(p=>[p.id,p])),rating=Math.floor(draftLineup.reduce((sum,id)=>sum+(byId.get(id)?.ovr||0),0)/11);
 const dirty=draftFormation!==state.formation||draftLineup.some((id,i)=>id!==state.lineup[i]);
 const tile=i=>{
  const p=byId.get(draftLineup[i]);
  return `<button type="button" class="formation-player ${colour(p)}" data-from-slot="${i}" data-profile="${e(p.id)}" aria-label="${e(roles[i])}, ${e(p.name)}, ${p.ovr} OVR">${playerTile(p,kit.colour,kit.ink,roles[i])}</button>`;
 };
 const selected=byId.get(draftLineup[squadSlot]);
 root.innerHTML=`${guideHint('squad')}<div class="section-title"><h2>Starting XI</h2><strong>${rating} OVR</strong></div>
  <div class="filter-row"><select id="formation" class="select" aria-label="Formation"${disabled}>${Object.keys(FORMATIONS).map(name=>`<option${draftFormation===name?' selected':''}>${name}</option>`).join('')}</select><button id="collection-link">Collection</button><button id="open-tactics">Tactics</button></div>
  <div class="formation-pitch">${FORMATIONS_ON_PITCH[draftFormation].map(row=>`<div class="formation-row">${row.map(tile).join('')}</div>`).join('')}</div>
  <div class="squad-tools"><button id="auto-lineup"${disabled}>Best XI</button><button class="career-action" id="save-lineup"${disabled||!dirty?' disabled':''}>Save XI</button></div>
  <div class="bench-heading" id="bench-heading"><h2>Bench</h2><label for="bench-slot">Replace ${e(selected?.name)}</label><select id="bench-slot" class="select">${roles.map((role,i)=>`<option value="${i}"${squadSlot===i?' selected':''}>${e(role)} · ${e(byId.get(draftLineup[i]).name)}</option>`).join('')}</select></div>
  <input id="bench-search" class="career-input" type="search" placeholder="Search replacements" aria-label="Search replacements" value="${e(benchQuery)}"><div id="bench-options" class="list"></div>`;
 $('formation').onchange=event=>{
  const formation=event.target.value;
  const xi=bestLineup(state.inventory,FORMATIONS[formation].map(([role])=>role));
  if(!xi){event.target.value=draftFormation;inform('Recruit more players for this formation.');return;}
  draftFormation=formation;draftLineup=xi;inform('');renderSquad(disabled);
 };
 $('bench-slot').onchange=event=>{squadSlot=Number(event.target.value);benchQuery='';benchLimit=12;renderSquad(disabled);};
 $('auto-lineup').onclick=()=>{const xi=bestLineup(state.inventory,roles);if(xi){draftLineup=xi;renderSquad(disabled);}};
 $('save-lineup').onclick=()=>command('set-lineup',{lineup:[...draftLineup],formation:draftFormation,expectedRevision:draftRevision});
 $('collection-link').onclick=()=>changePage('collection');
 $('open-tactics').onclick=()=>changePage('tactics');
 $('bench-search').oninput=event=>{benchQuery=event.target.value;benchLimit=12;renderBench();};
 if(guideStep()?.id==='xi')coach(dirty?'#save-lineup':'#auto-lineup');
 renderBench();
}
function renderBench(){
 const roles=draftRoles(),list=availableForSlot(state.inventory,roles,draftLineup,squadSlot,benchQuery);
 $('bench-options').innerHTML=list.slice(0,benchLimit).map(p=>item(p,`<button data-select-player="${e(p.id)}"${canChange()?'':' disabled'}>Select</button>`)).join('')
  +(list.length>benchLimit?'<button id="bench-more">Show more</button>':'')+(!list.length?'<p class="dim">No available players for this position</p>':'');
 root.querySelectorAll('[data-select-player]').forEach(b=>b.onclick=()=>{
  const next=replaceSlot(state.inventory,roles,draftLineup,squadSlot,b.dataset.selectPlayer);
  if(next){draftLineup=next;renderSquad(canChange()?'':' disabled');}
 });
 if($('bench-more'))$('bench-more').onclick=()=>{benchLimit+=12;renderBench();};
}
function renderCollection(){
 root.innerHTML=`<button class="back" id="collection-back">Back to squad</button><h2>Player collection</h2><input id="collection-search" class="career-input" type="search" placeholder="Search players" aria-label="Search players" value="${e(collectionFilter.query)}"><div class="filter-row"><select class="select" id="collection-role" aria-label="Filter position">${['all',...new Set(Object.values(FORMATIONS).flat().map(([role])=>role))].map(r=>`<option value="${e(r)}"${r===collectionFilter.role?' selected':''}>${r==='all'?'All positions':e(r)}</option>`).join('')}</select><select class="select" id="collection-rarity" aria-label="Filter rarity">${['all','base','rare','legendary','diamond'].map(r=>`<option value="${r}"${r===collectionFilter.rarity?' selected':''}>${r==='all'?'All rarities':r}</option>`).join('')}</select></div><p class="dim" id="collection-count"></p><div id="collection-list" class="list"></div>`;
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
function tick(){if(document.hidden){frameId=0;return;}try{
 const now=serverTime(),paint=performance.now();if(state&&match&&(page==='home'||page==='match')&&paint-lastPaint>=33){lastPaint=paint;const elapsed=Math.min(SCHEDULE.slotMs,Math.max(0,now-state.active.kickoffMs));const before=snapshot(match);advanceScheduledPlayback(match,elapsed);if(page==='home')pitch.draw(match,before,1);lastState=readState(match,{eventCursor,scoreboardMinutes:90});eventCursor=lastState.nextEventCursor;if(!suppressEvents){const goal=lastState.events.findLast(e=>e.kind==='goal'&&lastState.tick-e.tick<40);if(goal)flashGoal(goal);}suppressEvents=false;$('score').textContent=lastState.score.join(' : ');const carrier=lastState.players.find(p=>p.id===lastState.possession.owner);const carrierText=carrier?carrier.name+' · '+carrier.role:lastState.ball.state==='dead'?'Out of play':'Ball in play';if($('ball-carrier').textContent!==carrierText)$('ball-carrier').textContent=carrierText;const [ph,pa]=lastState.possession.ticksByTeam;const share=ph+pa?Math.round(ph/(ph+pa)*100):50;if(homeShare!==share){homeShare=share;$('possession-home').style.width=share+'%';$('possession-home-value').textContent=share+'%';$('possession-away-value').textContent=(100-share)+'%';$('possession').setAttribute('aria-label',`Possession ${share}% ${state.active.fixture.teams[0].name}, ${100-share}% ${state.active.fixture.teams[1].name}`);}const wait=state.active.kickoffMs-now;const minute=Math.min(90,Math.floor(lastState.scoreboardSeconds/60));$('minute').textContent=state.pendingMatches?'Catching up':wait>0?`kick-off in ${Math.ceil(wait/1000)}s`:match.finished?'Full time':`${minute}'`;if(page==='match'&&Math.floor(lastState.scoreboardSeconds)!==detailSecond){detailSecond=Math.floor(lastState.scoreboardSeconds);const stats=root.querySelector('.match-stats');if(stats){const [a,b]=lastState.possession.ticksByTeam,pct=a+b?Math.round(a/(a+b)*100):50;[...lastState.score,pct+'%',100-pct+'%'].forEach((value,i)=>{stats.children[i].firstElementChild.textContent=value;});}}}
 if(state&&!busy&&!pendingCommand&&!$('career-confirm').open&&now>=nextSync)sync();
 }catch{frameId=0;setError('Match unavailable. Try again.');return;}frameId=requestAnimationFrame(tick);}
root.addEventListener('click',event=>{
 const button=event.target.closest('[data-profile]');
 if(button)openProfile(button.dataset.profile,button.dataset.fromSlot===undefined?null:Number(button.dataset.fromSlot));
});
$('claim-gold').onclick=()=>command('claim-gold',{expectedRevision:state.goldClaimRevision});
const BACK_TO={'player-card':null,collection:'squad',rewards:'shop',packs:'shop',stats:'account',leaderboards:'account',elo:'account',match:'home'};
$('back').onclick=()=>changePage(page==='player-card'?profileBack:BACK_TO[page]??'home');
$('tactics-back').onclick=()=>changePage(tacticsBack==='tactics'?'home':tacticsBack);
matchFocus=mountMatchFocus(()=>changePage('match'));$('elo').onclick=()=>changePage('elo');
document.querySelectorAll('.dock-tab').forEach(b=>b.onclick=()=>changePage(b.dataset.tab));
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>changePage(b.dataset.page));retry.onclick=async()=>{if(pendingCommand)await call(pendingCommand);else await sync();if(!frameId&&!document.hidden)tick();};document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frameId);frameId=0;if(!document.hidden){lastPaint=0;sync();tick();}});document.querySelectorAll('[data-tactic]').forEach(b=>b.onclick=()=>{if(canChange())command('set-tactics',{slot:state.active.slot,mode:b.dataset.tactic,press:state.tactics?.press||false});});$('press-toggle').onclick=()=>{if(canChange())command('set-tactics',{slot:state.active.slot,mode:state.tactics?.mode||'Balanced',press:!state.tactics?.press});};$('guide-close').onclick=()=>$('guide').close();
$('guide').addEventListener('close',()=>{if(state)try{localStorage.setItem(guideKey(),'1');}catch{}});
renderTactics();sync();tick();
