import {availableForSlot,replaceSlot,FORMATION_ROWS,lastResultSummary,recentForm,collectionMatches} from './career-ui.mjs';
import {renderBadge,validBadge} from './badges.mjs?v=55';
import {createCareerMatch} from './manager-tactics.mjs';
import {mountMatchFocus} from './match-focus.mjs?v=55';
let matchFocus=null;
import {createScheduledMatch,advanceScheduledPlayback,readState,Pitch,snapshot,SCHEDULE} from './vendor/match-sim/integration/index.mjs';
import {bestLineup,fitsRole,lineupProfile,RECRUITMENT_FOCUSES} from './squad-tools.mjs';
const $=id=>document.getElementById(id),e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>Number(n).toLocaleString('en-GB');const elo=n=>Number(n).toLocaleString('en-GB',{minimumFractionDigits:3,maximumFractionDigits:3});
const colour=p=>`rarity rarity-${p.rarity.toLowerCase()}`;const group=r=>['RB','CB','LB','DEF'].includes(r)?'DEF':['CM','CDM','CAM','MID'].includes(r)?'MID':['RW','ST','LW','FWD'].includes(r)?'FWD':r;
const compatible=fitsRole;const playerPosition=p=>p.primaryPosition||p.position;const roleLabel=p=>[playerPosition(p),...(p.secondaryPositions||[])].join(' / ');
let statSort='goals',statPlayer=null,cardPlayer=null,packFocus='auto';
let ownedProfile=null,savedProfile=null;
let squadSlot=9,benchQuery='',benchLimit=12,collectionFilter={query:'',role:'all',rarity:'all'},collectionLimit=30;
let eventCursor=0,suppressEvents=true,goalTimer=0,lastPack=null,crestKey='',frameColours='';
const root=$('content');const notice=$('career-notice'),retry=$('retry');
let state=null,match=null,recipeKey='',page='home',busy=false,frameId=0,clockAnchor=0,performanceAnchor=0,nextSync=0,lastState=null,lastSide=-1,characterFrames=null,receipt=null,draftLineup=null,pendingCommand=null,lastError=null;
const pitch=new Pitch($('pitch'));pitch.markerSize=13;pitch.showLabels=false;
const character=$('character'),ctx=character.getContext('2d',{willReadFrequently:true});
let originalCharacter=null;
function refreshCharacterColours(){
 if(!originalCharacter)return;
 const teams=state?.active?.fixture?.teams||[{colour:'#e62c38'},{colour:'#ffffff'}];
 const colours=teams.map(t=>/^#[0-9a-f]{6}$/i.test(t.colour)?t.colour:'#ffffff');
 const key=colours.join('/');if(key===frameColours)return;frameColours=key;
 characterFrames=colours.map(colour=>{
  const image=new ImageData(new Uint8ClampedArray(originalCharacter.data),321,500),pixels=image.data;
  const rgb=[1,3,5].map(i=>parseInt(colour.slice(i,i+2),16));
  for(let i=0;i<pixels.length;i+=4){const y=Math.floor(i/4/321)/500,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
   if(y>.38&&y<.70&&pixels[i+3]>0&&r>g*1.65&&r>b*1.28&&g<100&&r>85){
    const shade=.24+.76*r/255;for(let c=0;c<3;c++)pixels[i+c]=Math.round(rgb[c]*shade);
   }
  }return image;
 });lastSide=-1;paintCharacter(lastState?.possession?.team??lastState?.possession?.lastTeam??0);
}
function loadCharacter(){const image=new Image();image.onload=()=>{ctx.clearRect(0,0,321,500);ctx.drawImage(image,0,0,321,500);originalCharacter=ctx.getImageData(0,0,321,500);refreshCharacterColours();};image.onerror=()=>{$('asset-error').hidden=false;character.hidden=true;};image.src=new URL('../assets/images/guide.webp',import.meta.url);}
function paintCharacter(side){if(!characterFrames||lastSide===side)return;lastSide=side;ctx.putImageData(characterFrames[side===1?1:0],0,0);character.setAttribute('aria-label',`Player in ${state?.active?.fixture?.teams?.[side===1?1:0]?.name||'club'} kit`);}
function serverTime(){return state?clockAnchor+Math.max(0,performance.now()-performanceAnchor):Date.now()}
function inform(text){notice.textContent=text;notice.hidden=!text}
function setError(text){lastError=text;$('error').textContent=text||'';$('error').hidden=!text;retry.hidden=!text;}
function pendingKey(){return `bb.career.pending.${state?.account.id||'unknown'}`;}
function rememberCommand(cmd){pendingCommand=cmd;try{if(state)sessionStorage.setItem(pendingKey(),JSON.stringify(cmd))}catch{}}
function clearCommand(){pendingCommand=null;try{if(state)sessionStorage.removeItem(pendingKey())}catch{}}
function restoreCommand(){if(pendingCommand||!state)return;try{const s=sessionStorage.getItem(pendingKey());if(s)pendingCommand=JSON.parse(s)}catch{}}
function accept(next){const previous=state;state=next;clockAnchor=next.serverNow;performanceAnchor=performance.now();if(!previous)restoreCommand();
 $('elo').querySelector('strong').textContent=elo(state.elo);$('shop').querySelector('strong').textContent=number(state.gold);if(next.receipt){receipt=next.receipt;if(receipt.type==='pack')lastPack=receipt;}
 const key=JSON.stringify(next.active.fixture);if(key!==recipeKey){recipeKey=key;match=createCareerMatch(next.active.fixture);lastState=null;eventCursor=0;suppressEvents=true;clearTimeout(goalTimer);$('goal-flash').hidden=true;$('home-code').textContent=next.active.fixture.teams[0].code;$('away-code').textContent=next.active.fixture.teams[1].code;}
 const ownedById=new Map(state.inventory.map(p=>[p.id,p]));$('xi-rating').textContent=`${Math.floor(state.lineup.reduce((a,id)=>a+(ownedById.get(id)?.ovr||0),0)/11)} ovr`;
 const rewards=state.rewards?.filter(r=>!r.claimed).length||0;$('reward-count').textContent=rewards;$('reward-count').hidden=!rewards;$('pack-count').textContent=state.freePacks||0;$('pack-count').hidden=!state.freePacks;
 ownedProfile=lineupProfile(state.inventory,state.roles);savedProfile=lineupProfile(state.inventory,state.roles,state.lineup);
 renderNextAction();renderTactics();renderClub();renderLastResult();refreshCharacterColours();
 if(state.lastPromotion)showPromotion(state.lastPromotion);
 if(page==='squad'&&(!draftLineup||next.receipt?.type==='lineup'))draftLineup=[...state.lineup];
 if(state.pendingMatches)inform(`syncing ${number(state.pendingMatches)} missed matches. your saved rewards are being calculated.`);else if(next.receipt?.type==='lineup')inform('Starting XI saved.');else if(next.receipt?.type==='tactics')inform(next.receipt.effectiveSlot===state.active.slot?'Team instructions saved.':'Instructions saved for the next match.');else if(next.receipt?.type==='pack-exchange')inform(`no eligible unowned players left · ${number(next.receipt.gold)} gold credited`);else if(next.receipt?.type==='reward')inform(`reward claimed · ${next.receipt.gold?number(next.receipt.gold)+' gold · ':''}${next.receipt.packs} packs`);else if(next.receipt?.free)inform('free pack opened. choose your new players in squad.');else if(next.receipt?.spent)inform(`spent ${number(next.receipt.spent)} gold.`);else if(next.settled)inform(`${next.settled} completed ${next.settled===1?'match':'matches'} settled.`);else if(!pendingCommand)inform(!state.journey?.welcomeClaimed?'claim your 10 free welcome packs in rewards.':state.freePacks>0?'open your free packs, then select your starting xi.':!state.journey?.complete&&!state.journey?.reviewed?'improve your squad to qualify for promotion.':'');
 nextSync=state.pendingMatches?serverTime()+500:Math.min((state.active.slot+1)*SCHEDULE.slotMs+300,state.shop.nextRefresh+300,serverTime()+45000);
 if(pendingCommand){setError('A previous request is awaiting confirmation. Retry it safely.');inform('Your previous command can be retried without paying twice.');}
 if(page!=='home')renderPage();
}
async function call(body){if(busy)return false;busy=true;setError(null);renderTactics();if(page!=='home')renderPage();const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),28000);try{
  const res=await fetch('/api/career',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',cache:'no-store',signal:abort.signal,body:JSON.stringify(body)});
  const data=await res.json();if(!res.ok){if(res.status<500&&![408,429].includes(res.status)&&body.action!=='sync')clearCommand();if(res.status===401){inform('create or restore your club on this preview site first.');$('exit').textContent='create / restore club';}throw Object.assign(Error(data.error||'Career unavailable.'),{status:res.status});}
  if(body.action!=='sync')clearCommand();accept(data);return true;
 }catch(error){setError(error.message||'Connection interrupted. Retry to resume.');if(pendingCommand)inform('purchase or squad change not confirmed. retry safely using the same request.');nextSync=serverTime()+(error.status===409&&!pendingCommand?1000:30000);return false;}
 finally{clearTimeout(timeout);busy=false;renderTactics();if(page!=='home')renderPage();}
}
function sync(){return call({action:'sync'})}
function command(action,payload={}){if(busy||!state||state.pendingMatches)return;if(pendingCommand){setError('A previous request is awaiting confirmation. Retry it first.');return;}const cmd={action,commandId:crypto.randomUUID(),...payload};rememberCommand(cmd);return call(cmd);}
function showPromotion(p){const dialog=$('promotion-splash'),key=`bb.promotion.${state.account.id}`;try{if(localStorage.getItem(key)===p.id)return;}catch{}if(dialog.open)return;matchFocus?.close();const reward=state.rewards.find(r=>r.id===p.rewardId&&!r.claimed);$('promotion-league').textContent=p.to;$('promotion-bonus').textContent=reward?`${number(reward.gold)} gold + ${reward.packs} ${reward.packs===1?'pack':'packs'} ready to claim`:'your club has moved up a division';$('promotion-rewards').hidden=!reward;dialog.dataset.promotion=p.id;dialog.showModal();}
function dismissPromotion(go){const dialog=$('promotion-splash');try{localStorage.setItem(`bb.promotion.${state.account.id}`,dialog.dataset.promotion);}catch{}if(dialog.open)dialog.close();if(go)changePage('rewards');}
$('promotion-rewards').onclick=()=>dismissPromotion(true);$('promotion-close').onclick=()=>dismissPromotion(false);$('promotion-splash').addEventListener('cancel',event=>{event.preventDefault();dismissPromotion(false);});
function renderNextAction(){
 const button=$('career-next');
 const journey=state.journey;
 const promotionReward=state.rewards.find(reward=>reward.id===state.lastPromotion?.rewardId&&!reward.claimed);
 let target='league', label=state.division, detail='';
 if(!journey.welcomeClaimed){target='rewards';label='claim 10 welcome packs';detail='free starter reward';}
 else if(promotionReward){target='rewards';label='claim promotion reward';detail=state.lastPromotion.to;}
 else if(state.freePacks){target='packs';label='open free packs';detail=`${state.freePacks} left`;}
 else if((!journey.complete&&!journey.reviewed)||(journey.upper&&journey.upper.xiOvr<journey.upper.requiredOvr)){
  const required=journey.complete?journey.upper.requiredOvr:journey.requiredOvr;
  if(ownedProfile&&savedProfile&&ownedProfile.total>savedProfile.total){target='squad';label='improve your starting xi';detail=`${savedProfile.ovr} → ${ownedProfile.ovr} ovr available`;}
  else if(state.gold>=state.pack.price){target='packs';label='recruit stronger players';detail=`${journey.xiOvr} / ${required} ovr`;}
  else {target='packs';label='save gold for upgrades';detail=`${number(state.pack.price-state.gold)} gold needed`;}
 }
 else if(!journey.complete){detail=`${journey.played} / ${journey.required} qualifying matches`;}
 else if(ownedProfile&&savedProfile&&ownedProfile.total>savedProfile.total){target='squad';label='improve your starting xi';detail=`${savedProfile.ovr} → ${ownedProfile.ovr} ovr available`;}
 else if(journey.upper){detail=`road to ${journey.upper.next}`;}
 button.firstElementChild.textContent=label;
 button.lastElementChild.textContent=detail;
 button.onclick=()=>changePage(target);
 button.hidden=false;
}
function canChange(){return !!state&&!busy&&!state.pendingMatches&&!pendingCommand;}
function item(p,extra=''){return `<div class="career-item ${colour(p)}"><span class="career-player">${e(p.name)}<small>${e(roleLabel(p))} · ${e(p.rarity)}</small></span><strong class="ovr">${p.ovr}</strong>${extra}</div>`;}
function changePage(next){if(next!=='home')matchFocus?.close();const previous=page;if(page!==next)document.querySelector('.phone').scrollTop=0;page=next;$('home').hidden=next!=='home';$('detail').hidden=next==='home';if(next==='squad'&&state&&!['squad','player-card','collection'].includes(previous)){draftLineup=[...state.lineup];squadSlot=9;benchQuery='';benchLimit=12;}if(next!=='home')renderPage();}
function matchDetails(){if(!state)return '';const a=state.active.fixture.teams[0],b=state.active.fixture.teams[1],t=lastState;const [x,y]=t?.possession?.ticksByTeam||[0,0];const pct=x+y?Math.round(x/(x+y)*100):50;return `<h2>${e(a.name)} vs ${e(b.name)}</h2><div class="match-stats"><div><strong>${t?.score?.[0]??0}</strong>${e(a.name)}</div><div><strong>${t?.score?.[1]??0}</strong>${e(b.name)}</div><div><strong>${pct}%</strong>possession</div><div><strong>${100-pct}%</strong>possession</div></div><p class="dim">${e(state.active.division)} · fixed lineups · rewards settle after full time.</p>`;}
function renderPage(){if(page==='home')return;if(!state){root.innerHTML='<h2>career unavailable</h2><p class="dim">Create or restore your club on the preview site, then retry.</p><a href="./">return to club</a>';return;}
 const disabled=canChange()?'':' disabled';const owned=new Set(state.inventory.map(p=>p.id));
 if(page==='match'){root.innerHTML=matchDetails();return;}
 if(page==='player-card'){const p=state.inventory.find(x=>x.id===cardPlayer);if(!p){changePage('squad');return;}const stats=state.performance?.players?.[p.id]||{};const names={speed:'pace',attacking:'attacking',defensive:'defending',crossing:'crossing',passing:'passing',longShots:'long shots',finishing:'finishing',headers:'heading',strength:'strength',interceptions:'interceptions',tackling:'tackling',positioning:'positioning',dribbling:'dribbling',saving:'shot stopping',baseConfidence:'keeper confidence'};root.innerHTML=`<button class="back" id="card-back">back to squad</button><h2>${e(p.name)}</h2><p class="dim">${e(roleLabel(p))} · ${e(p.rarity)}</p><div class="career-item ${colour(p)}"><span>overall rating</span><strong class="ovr">${p.ovr}</strong></div><p class="dim">Eligible game roles: ${e(p.gamePositions.join(' / '))}. ${p.attributeStatus==='reference-exact'?'Original benchmark':p.attributeStatus==='reference-informed-draft'?'Reference-informed game estimates':'Provisional game estimates'}.</p><h2 class="career-heading">attributes</h2><div class="list">${Object.entries(p.attributes||{}).map(([k,v])=>`<div class="career-item"><span>${e(names[k]||k)}</span><strong>${v}</strong></div>`).join('')}</div><h2 class="career-heading">career stats</h2>${metricGrid([['appearances',stats.appearances||0],['goals',stats.goals||0],['assists',stats.assists||0],['saves',stats.saves||0]])}`;$('card-back').onclick=()=>changePage('squad');return;}
 if(page==='squad'){renderSquad(disabled);return;}
 if(page==='collection'){renderCollection();return;}
 if(page==='league'){const j=state.journey;const progress=j&&!j.complete?`<div class="journey-panel"><h2>road to ${e(j.next)}</h2><div class="journey-progress"><span style="width:${j.played/j.required*100}%"></span></div><p>${j.played}/${j.required} qualifying matches</p><p>${j.wins}/${j.requiredWins} wins · ${j.xiOvr}/${j.requiredOvr} squad ovr · ${j.signings}/${j.requiredSignings} signings</p><p>${j.reviewed?'✓ squad meets requirements':'open packs and improve your starting xi'}</p><button class="wide" data-journey-squad>select squad</button></div>`:j?.upper?`<div class="journey-panel"><h2>road to ${e(j.upper.next)}</h2><p>${elo(state.elo)} / ${number(j.upper.requiredElo)} elo</p><p>${j.upper.xiOvr} / ${j.upper.requiredOvr} starting xi ovr</p><button class="wide" data-journey-squad>select squad</button></div>`:'';root.innerHTML=`<h2>${e(state.division)}</h2><p class="dim">${elo(state.elo)} elo · seven divisions</p>${progress}<div class="section-title"><h2>Recent form</h2></div>${formMarkup()}<div class="section-title"><h2>Divisions</h2></div><div class="list">${[...state.divisions].reverse().map(d=>`<div class="career-item ${state.division===d.name?'career-current':''}"><span>${e(d.name)}</span><strong>${number(d.min)}</strong></div>`).join('')}</div><p class="dim">The first three divisions require stronger starting elevens and actual match wins. From League Two, promotion requires both earned Elo and a sufficiently strong starting XI.</p>`;root.querySelector('[data-journey-squad]')?.addEventListener('click',()=>changePage('squad'));return;}
 if(page==='elo'){root.innerHTML=`<h2>${elo(state.elo)} elo</h2><p class="dim">${e(state.division)}</p><div class="career-grid">${[['played',state.stats.played],['won',state.stats.won],['drawn',state.stats.drawn],['lost',state.stats.lost]].map(([n,v])=>`<div><strong>${number(v)}</strong>${n}</div>`).join('')}</div><h2 class="career-heading">recent matches</h2><div class="list">${state.recent.map(r=>`<div class="career-item"><span>${e(r.opponent)}<small>${r.eloAfterMilli>=r.eloBeforeMilli?'+':''}${((r.eloAfterMilli-r.eloBeforeMilli)/1000).toFixed(3)} elo · +${r.gold} gold</small></span><strong class="career-result-${r.outcome==='won'?'win':r.outcome==='lost'?'lost':'draw'}">${r.score.join(' : ')}</strong></div>`).join('')||'<p class="dim">No completed matches yet.</p>'}</div>`;return;}
 if(page==='shop'){root.innerHTML=`<h2>shop</h2><p class="dim"><span class="career-price">${number(state.gold)} gold</span> · refresh in <span id="shop-countdown">--:--</span></p><div class="list">${state.shop.players.map(p=>item(p,`<button data-buy="${e(p.id)}" class="career-action"${owned.has(p.id)||state.gold<p.price||!canChange()?' disabled':''}>${owned.has(p.id)?'owned':number(p.price)}</button>`)).join('')}</div>`;root.querySelectorAll('[data-buy]').forEach(b=>b.onclick=()=>{const p=state.shop.players.find(x=>x.id===b.dataset.buy);if(confirm(`Buy ${p.name} for ${number(p.price)} gold?`))command('buy-player',{playerId:p.id,shopSlot:state.shop.slot})});return;}
 if(page==='rewards'){renderRewards(disabled);return;}
 if(page==='stats'||page==='player-stats'){renderStats();return;}
 if(page==='packs'){const last=lastPack?.players||null;const pack=state.pack;const odds=pack.hitOdds;const upgrade=odds.base?`${pack.guaranteedBaseMin}+ ovr or a higher rarity`:`rare or better`;
 const focusLabel=RECRUITMENT_FOCUSES.find(x=>x.id===ownedProfile?.weakest)?.label||'automatic';
 const focusMarkup=pack.focusAllowed?`<div class="recruit-focus"><label for="pack-focus">recruitment focus</label><select id="pack-focus" class="select"${disabled}>${RECRUITMENT_FOCUSES.map(x=>`<option value="${x.id}"${packFocus===x.id?' selected':''}>${e(x.label)}</option>`).join('')}</select><small>weakest available xi area: ${e(focusLabel)}. prioritises eligible upgrades, not guaranteed positions. same price and rarity odds.</small></div>`:'';
 const gain=last&&lastPack.upgrade?`<div class="recruit-gain"><strong>${lastPack.upgrade.delta>0?'+'+lastPack.upgrade.delta+' ovr potential':'no xi rating increase'}</strong><small>best owned xi: ${lastPack.upgrade.before} → ${lastPack.upgrade.after} · ${lastPack.upgrade.newStarters} new cards in best xi at opening. save your lineup to use them.</small></div>`:'';
 const description=pack.key==='standard'?`Two base or rare cards (${pack.secondaryRarePct}% rare per slot), plus an upgrade card.`:`Two ${pack.baseRange.join('–')} ovr base cards and an upgrade card.`;root.innerHTML=`<h2>${e(pack.name)}</h2><p class="dim">${e(description)}</p><p class="dim">Upgrade card · ${e(upgrade)}<br>${odds.diamond}% diamond · ${odds.legendary}% legendary · ${odds.rare}% rare${odds.base?' · '+odds.base+'% base':''}. If a pool runs out, the pack can use a lower tier.</p>${focusMarkup}<div class="cards">${last?last.map(p=>`<div class="career-card ${colour(p)}"><strong>${p.ovr}</strong><small>${e(playerPosition(p))}</small><span>${e(p.name)}</span></div>`).join(''):'<div>?</div><div>?</div><div>?</div>'}</div>${gain}<button class="wide career-action" id="open-pack"${(!state.freePacks&&state.gold<state.packPrice)||!canChange()?' disabled':''}>${pack.free?'open free pack · '+state.freePacks+' left':'open · '+number(pack.price)+' gold'}</button><p class="dim">${number(state.gold)} gold · ${state.freePacks||0} free packs</p><button class="wide" id="pack-squad">select squad</button>`;if($('pack-focus'))$('pack-focus').onchange=event=>{packFocus=event.target.value;};$('open-pack').onclick=()=>{if(state.freePacks||confirm(`Open a pack for ${number(pack.price)} gold?`))command('open-pack',{packKey:pack.key,expectedPrice:pack.price,focus:pack.focusAllowed?packFocus:'auto'});};$('pack-squad').onclick=()=>changePage('squad');return;}
}
function renderRewards(disabled){const available=(state.rewards||[]).filter(r=>!r.claimed),claimed=(state.rewards||[]).filter(r=>r.claimed);const rewardRow=(r,done)=>`<div class="career-item reward-card"><div><strong>${e(r.title)}</strong><small>${r.gold?number(r.gold)+' gold · ':''}${r.packs?number(r.packs)+(r.packs===1?' pack':' packs'):''}</small></div>${done?'<small>claimed</small>':`<button class="career-action" data-claim="${e(r.id)}"${disabled}>claim</button>`}</div>`;root.innerHTML=`<h2>rewards</h2><div class="reward-balance"><strong>${state.freePacks||0}</strong><span>free packs available</span><button id="reward-packs">open packs</button></div><h2 class="career-heading">ready to claim</h2><div class="list">${available.map(r=>rewardRow(r,false)).join('')||'<p class="dim">No new rewards. Keep building your club.</p>'}</div><h2 class="career-heading">claimed</h2><div class="list">${claimed.map(r=>rewardRow(r,true)).join('')||'<p class="dim">Nothing claimed yet.</p>'}</div>`;root.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>command('claim-reward',{rewardId:b.dataset.claim}));$('reward-packs').onclick=()=>changePage('packs');}
function metricGrid(items){return `<div class="career-grid">${items.map(([n,v])=>`<div><strong>${e(v)}</strong>${e(n)}</div>`).join('')}</div>`;}
function renderStats(){const p=state.performance,stats=state.stats,players=state.inventory,byId=new Map(players.map(x=>[x.id,x]));const pct=(a,b)=>b?`${Math.round(a/b*100)}%`:'0%';const team=p?.team||{};if(page==='player-stats'){const r=p?.players[statPlayer],player=byId.get(statPlayer);if(!r||!player){changePage('stats');return;}root.innerHTML=`<button id="back-stats" class="back">back to stats</button><h2>${e(player.name)}</h2><p class="dim">${e(roleLabel(player))} · ${player.ovr} ovr · ${e(player.rarity)}</p>${metricGrid([['appearances',r.appearances],['goals',r.goals],['assists',r.assists],['goals / match',(r.goals/r.appearances).toFixed(2)],['shots',r.shots],['on target',r.onTarget],['pass accuracy',pct(r.completed,r.passes)],['passes',r.passes],['tackles',r.tackles],['interceptions',r.interceptions],['dribbles',r.dribbles],['xg',r.xg.toFixed(2)],['saves',r.saves],['clean sheets',r.cleanSheets]])}`;$('back-stats').onclick=()=>changePage('stats');return;}
 const sorts=[['goals','goals'],['assists','assists'],['appearances','appearances'],['shots','shots'],['completed','completed passes'],['tackles','tackles'],['interceptions','interceptions'],['saves','saves'],['cleanSheets','clean sheets']];const records=Object.entries(p?.players||{}).filter(([id])=>byId.has(id)).sort((a,b)=>(b[1][statSort]||0)-(a[1][statSort]||0)||b[1].appearances-a[1].appearances);root.innerHTML=`<h2>career stats</h2><p class="dim">${e(state.account.club)} · ${e(state.division)}</p>${metricGrid([['played',stats.played],['win rate',pct(stats.won,stats.played)],['wins',stats.won],['draws',stats.drawn],['losses',stats.lost],['goals scored',stats.goalsFor],['goals conceded',stats.goalsAgainst],['goal difference',stats.goalsFor-stats.goalsAgainst]])}<h2 class="career-heading">match performance</h2><p class="dim">${p?.matches||0} matches tracked in detail${p?.sincePlayed?' · earlier results are included only in career totals':''}.</p>${metricGrid([['assists',team.assists||0],['shots',team.shots||0],['pass accuracy',pct(team.completed||0,team.passes||0)],['xg',(team.xg||0).toFixed(2)],['tackles',team.tackles||0],['saves',team.saves||0]])}<h2 class="career-heading">player stats</h2><label for="stat-sort">sort by</label><select id="stat-sort" class="select">${sorts.map(([k,v])=>`<option value="${k}"${statSort===k?' selected':''}>${v}</option>`).join('')}</select><div class="list stat-list">${records.map(([id,r])=>`<button class="stat-row" data-stat-player="${e(id)}"><span class="stat-name">${e(byId.get(id).name)}<small>${e(playerPosition(byId.get(id)))}</small></span><span class="stat-value"><strong>${r.appearances}</strong><small>apps</small></span><span class="stat-value"><strong>${r.goals}</strong><small>goals</small></span><span class="stat-value"><strong>${r.assists}</strong><small>assists</small></span><span class="stat-value"><strong>${r[statSort==='goals'?'shots':statSort]||0}</strong><small>${e(statSort==='goals'?'shots':sorts.find(x=>x[0]===statSort)[1])}</small></span></button>`).join('')||'<p class="dim">Individual statistics appear after completed matches.</p>'}</div>`;$('stat-sort').onchange=event=>{statSort=event.target.value;renderStats();};root.querySelectorAll('[data-stat-player]').forEach(b=>b.onclick=()=>{statPlayer=b.dataset.statPlayer;changePage('player-stats');});}

function renderClub(){
 if(!state)return;
 $('club-name').textContent=state.account.club;$('club-division').textContent=state.division;
 const badge=state.account.badge,key=JSON.stringify(badge);
 if(key!==crestKey){crestKey=key;$('club-crest').innerHTML=validBadge(badge)?renderBadge(badge,52):'';}
 const teams=state.active.fixture.teams;$('home-code').style.color=teams[0].colour;$('away-code').style.color=teams[1].colour;
}
function renderTactics(){
 const t=state?.tactics||{mode:'Balanced',press:false,manual:false};
 document.querySelectorAll('[data-tactic]').forEach(b=>{b.disabled=!canChange();b.setAttribute('aria-pressed',String(b.dataset.tactic===t.mode));});
 $('press-toggle').disabled=!canChange();$('press-toggle').setAttribute('aria-pressed',String(t.press));
 $('press-status').textContent=t.press?'On':'Off';
 $('tactic-saved').textContent=t.mode+(t.press?' + press':'')+(t.manual?'':' · auto');
 const help={Attacking:'More forward runs and risky passes. Leaves space behind.',Balanced:'Normal shape and passing risk.',Defensive:'Deeper shape and safer passes. Fewer attacking runs.'};
 $('tactic-help').textContent=busy?'Saving instruction…':(help[t.mode]||help.Balanced)+(t.press?' High press: close down earlier, higher line and less support on the break.':'')+' Saved for future matches when selected.';
}
function formMarkup(){
 const values=recentForm(state.recent);
 return values.length?`<div class="form-track" aria-label="Last ${values.length} results, oldest to newest">${values.map(v=>`<span class="form-${v.toLowerCase()}">${v}</span>`).join('')}</div>`:'<p class="dim">No completed matches yet.</p>';
}
function renderLastResult(){
 const r=lastResultSummary(state?.recent?.[0]);const targets=[$('last-result'),$('focus-result')];
 for(const target of targets){target.hidden=!r;if(!r)continue;
 target.innerHTML=`<span class="result-caption">Full time · ${e(r.outcome)}</span><div class="result-score"><strong>${e(r.score)}</strong><span>vs ${e(r.opponent)}</span></div><div class="result-rewards"><span>+${number(r.gold)} gold</span><span>${e(r.elo)} Elo</span></div>`;
 }
}
function flashGoal(event){
 const scorer=lastState?.players.find(p=>p.id===event.player),node=$('goal-flash');
 clearTimeout(goalTimer);node.hidden=false;node.classList.remove('goal-active','goal-against');if(event.team===1)node.classList.add('goal-against');
 $('goal-label').textContent=event.team===0?'GOAL!':'Opponent goal';
 $('goal-scorer').textContent=(event.ownGoal?'Own goal · ':'')+(scorer?.name||state.active.fixture.teams[event.team]?.name||'');
 void node.offsetWidth;node.classList.add('goal-active');goalTimer=setTimeout(()=>{node.hidden=true;node.classList.remove('goal-active')},1800);
}
function renderSquad(disabled){
 draftLineup??=[...state.lineup];
 const byId=new Map(state.inventory.map(p=>[p.id,p])),rating=Math.floor(draftLineup.reduce((sum,id)=>sum+(byId.get(id)?.ovr||0),0)/11);
 const dirty=draftLineup.some((id,i)=>id!==state.lineup[i]);
 const tile=i=>{const p=byId.get(draftLineup[i]);const name=p?.name||'Empty';const short=name.split(' ').at(-1);
 return `<button type="button" class="formation-player ${p?colour(p):''}" data-formation-slot="${i}" aria-pressed="${i===squadSlot}" aria-label="${e(state.roles[i])}, ${e(name)}, ${p?.ovr||0} OVR"><span class="formation-role">${e(state.roles[i])}</span><strong class="formation-ovr">${p?.ovr||0}</strong><span class="formation-name">${e(short)}</span></button>`;};
 const selected=byId.get(draftLineup[squadSlot]);
 root.innerHTML=`<div class="section-title"><h2>Starting XI</h2><strong>${rating} OVR</strong></div><p class="dim">${dirty?'Unsaved lineup':'Saved lineup'} · 4–3–3</p><div class="formation-pitch">${FORMATION_ROWS.map(row=>`<div class="formation-row">${row.map(tile).join('')}</div>`).join('')}</div><div class="squad-tools"><button id="auto-lineup"${disabled}>Best XI</button><button class="career-action" id="save-lineup"${disabled||!dirty?' disabled':''}>Save XI</button></div><div class="bench-heading"><h2>Replace ${e(state.roles[squadSlot])}</h2><p>${e(selected?.name||'Empty')} · ${selected?.ovr||0} OVR</p></div><input id="bench-search" class="career-input" type="search" placeholder="Search eligible players" aria-label="Search eligible players" value="${e(benchQuery)}"><div id="bench-options" class="list"></div><button class="wide" id="collection-link">Collection · ${state.inventory.length} players</button>`;
 root.querySelectorAll('[data-formation-slot]').forEach(b=>b.onclick=()=>{squadSlot=+b.dataset.formationSlot;benchQuery='';benchLimit=12;renderSquad(canChange()?'':' disabled');});
 $('auto-lineup').onclick=()=>{const xi=bestLineup(state.inventory,state.roles);if(xi){draftLineup=xi;renderSquad(canChange()?'':' disabled');}};
 $('save-lineup').onclick=()=>command('set-lineup',{lineup:[...draftLineup]});
 $('collection-link').onclick=()=>changePage('collection');
 $('bench-search').oninput=event=>{benchQuery=event.target.value;benchLimit=12;renderBench();};
 renderBench();
}
function renderBench(){
 const list=availableForSlot(state.inventory,state.roles,draftLineup,squadSlot,benchQuery);
 $('bench-options').innerHTML=list.slice(0,benchLimit).map(p=>item(p,`<button data-select-player="${e(p.id)}"${canChange()?'':' disabled'}>Select</button><button data-card="${e(p.id)}" aria-label="View ${e(p.name)}">Info</button>`)).join('')+(list.length>benchLimit?`<button id="bench-more">Show more (${list.length-benchLimit})</button>`:'')+(!list.length?'<p class="dim">No other eligible players. Open packs to recruit for this position.</p>':'');
 root.querySelectorAll('[data-select-player]').forEach(b=>b.onclick=()=>{const next=replaceSlot(state.inventory,state.roles,draftLineup,squadSlot,b.dataset.selectPlayer);if(next){draftLineup=next;renderSquad(canChange()?'':' disabled');}});
 root.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{cardPlayer=b.dataset.card;changePage('player-card');});
 if($('bench-more'))$('bench-more').onclick=()=>{benchLimit+=12;renderBench();};
}
function renderCollection(){
 root.innerHTML=`<button class="back" id="collection-back">Back to squad</button><h2>Player collection</h2><input id="collection-search" class="career-input" type="search" placeholder="Search players" aria-label="Search players" value="${e(collectionFilter.query)}"><div class="filter-row"><select class="select" id="collection-role" aria-label="Filter position">${['all',...new Set(state.roles)].map(r=>`<option value="${e(r)}"${r===collectionFilter.role?' selected':''}>${r==='all'?'All positions':e(r)}</option>`).join('')}</select><select class="select" id="collection-rarity" aria-label="Filter rarity">${['all','base','rare','legendary','diamond'].map(r=>`<option value="${r}"${r===collectionFilter.rarity?' selected':''}>${r==='all'?'All rarities':r}</option>`).join('')}</select></div><p class="dim" id="collection-count"></p><div id="collection-list" class="list"></div>`;
 $('collection-back').onclick=()=>changePage('squad');
 const filter=()=>{collectionFilter={query:$('collection-search').value,role:$('collection-role').value,rarity:$('collection-rarity').value};collectionLimit=30;updateCollection();};
 $('collection-search').oninput=filter;$('collection-role').onchange=filter;$('collection-rarity').onchange=filter;updateCollection();
}
function updateCollection(){
 const matches=collectionMatches(state.inventory,collectionFilter);
 $('collection-count').textContent=matches.length+' players';
 $('collection-list').innerHTML=matches.slice(0,collectionLimit).map(p=>item(p,`<button data-card="${e(p.id)}">View</button>`)).join('')+(matches.length>collectionLimit?`<button id="collection-more">Show more (${matches.length-collectionLimit})</button>`:'')+(!matches.length?'<p class="dim">No matching players.</p>':'');
 root.querySelectorAll('[data-card]').forEach(b=>b.onclick=()=>{cardPlayer=b.dataset.card;changePage('player-card')});
 if($('collection-more'))$('collection-more').onclick=()=>{collectionLimit+=30;updateCollection();};
}

let detailSecond=-1,lastPaint=0;
function tick(){if(document.hidden){frameId=0;return;}try{
 const now=serverTime(),paint=performance.now();if(state&&match&&(page==='home'||page==='match')&&paint-lastPaint>=33){lastPaint=paint;const elapsed=Math.min(SCHEDULE.slotMs,Math.max(0,now-state.active.kickoffMs));const before=snapshot(match);advanceScheduledPlayback(match,elapsed);if(page==='home')pitch.draw(match,before,1);lastState=readState(match,{eventCursor,scoreboardMinutes:90});eventCursor=lastState.nextEventCursor;if(!suppressEvents){const goal=lastState.events.findLast(e=>e.kind==='goal'&&lastState.tick-e.tick<40);if(goal)flashGoal(goal);}suppressEvents=false;$('score').textContent=lastState.score.join(' : ');const carrier=lastState.players.find(p=>p.id===lastState.possession.owner);const carrierText=carrier?carrier.name+' · '+carrier.role:lastState.ball.state==='dead'?'ball out of play':'ball in play';if($('ball-carrier').textContent!==carrierText)$('ball-carrier').textContent=carrierText;const wait=state.active.kickoffMs-now;const minute=Math.min(90,Math.floor(lastState.scoreboardSeconds/60));$('minute').textContent=state.pendingMatches?`syncing ${state.pendingMatches}`:wait>0?`kick-off in ${Math.ceil(wait/1000)}s`:match.finished?'settling':`${minute}'`;paintCharacter(lastState.possession.team??lastState.possession.lastTeam??0);if(page==='match'&&Math.floor(lastState.scoreboardSeconds)!==detailSecond){detailSecond=Math.floor(lastState.scoreboardSeconds);renderPage();}}const countdown=$('shop-countdown');if(countdown&&state){const sec=Math.max(0,Math.ceil((state.shop.nextRefresh-now)/1000));countdown.textContent=`${Math.floor(sec/60)}:${String(sec%60).padStart(2,'0')}`;}
 if(state&&!busy&&!pendingCommand&&now>=nextSync)sync();
 }catch(error){setError(error.message);return;}frameId=requestAnimationFrame(tick);}
$('back').onclick=()=>changePage('home');matchFocus=mountMatchFocus(()=>changePage('match'));$('elo').onclick=()=>changePage('elo');$('shop').onclick=()=>changePage('shop');document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>changePage(b.dataset.page));retry.onclick=()=>{if(pendingCommand)call(pendingCommand);else sync();};document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frameId);frameId=0;if(!document.hidden){lastPaint=0;sync();tick();}});document.querySelectorAll('[data-tactic]').forEach(b=>b.onclick=()=>{if(canChange())command('set-tactics',{slot:state.active.slot,mode:b.dataset.tactic,press:state.tactics?.press||false});});$('press-toggle').onclick=()=>{if(canChange())command('set-tactics',{slot:state.active.slot,mode:state.tactics?.mode||'Balanced',press:!state.tactics?.press});};$('last-result').onclick=()=>changePage('elo');renderTactics();loadCharacter();sync();tick();
