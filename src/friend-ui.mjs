import {createFriendMatch,FRIEND_MODES} from './friend-match.mjs';
import {Pitch,createPitchPlayback,readState,FORMATIONS} from './vendor/match-sim/integration/index.mjs';
import {bestFormation,bestLineup} from './squad-tools.mjs?v=103';
import {careerPaint} from './badges.mjs?v=103';
import {escapeText as e,displayPlayerName} from './player-design.mjs?v=181';
import {selectMatchNotice} from './match-notices.mjs?v=103';
const $=id=>document.getElementById(id);
const active=r=>['countdown','playing'].includes(r.phase);
const timer=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
export function mountFriendGames({root,getPage,getState,openPage,notify}){
 let rooms=[],selected=null,view=null,loading=false,mutating=false,clock=0,anchor=0,nextPoll=0,engine=null,recipe='',pitch=null,drawAt=0,autoOpened=new Set(),invitesNotified=new Set(),kickoffOpened=new Set(),edit=null,lastMarkup='',message='',requestEpoch=0,lastListPoll=0;
 const advancePitch=createPitchPlayback();
 const now=()=>clock?clock+performance.now()-anchor:Date.now();
 async function api(action,payload={}){
  const ctl=new AbortController(),timeout=setTimeout(()=>ctl.abort(),12000),begin=performance.now();
  try{
   const res=await fetch('/api/career',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...payload}),signal:ctl.signal});
   const out=await res.json();if(!res.ok)throw Error(out.error||'Try again.');
   if(out.serverNow){clock=out.serverNow;anchor=(begin+performance.now())/2;}
   return out;
  }finally{clearTimeout(timeout);}
 }
 function merge(room){rooms=[room,...rooms.filter(x=>x.id!==room.id)];}
 function notice(){
  const banner=$('friend-match-banner');
  const room=rooms.find(active)||rooms.find(r=>r.phase==='pending');
  if(!room||(getPage()==='friend-match'&&selected===room.id)){banner.hidden=true;return;}
  banner.hidden=false;
  const accepted=active(room);
  const label=accepted?(now()<room.kickoffAt?'kickoff in '+timer(room.kickoffAt-now()):'1v1 live'):room.side===1?'challenge from '+room.peer.club:'waiting for '+room.peer.club;
  if($('friend-match-banner-text').textContent!==label)$('friend-match-banner-text').textContent=label;
  banner.onclick=()=>open(room.id);
 }
 function saveView(room){
  if(!room)return;
  merge(room);
  if(selected!==room.id)return;
  view=room;message='';
  if(room.fixture){
   const key=JSON.stringify(room.fixture);
   if(recipe!==key){
    engine=createFriendMatch(room.fixture);
    const [own,opponent]=careerPaint((room.side===0?room.from:room.to).badge);
    Object.assign(engine.teams[room.side].club,own);
    Object.assign(engine.teams[1-room.side].club,opponent);
    engine.uniformColours=true;
    recipe=key;
   }
  }
  notice();
  if(getPage()==='friend-match')render();
 }
 async function open(id){
  if(selected!==id){requestEpoch++;selected=id;view=null;engine=null;recipe='';pitch=null;edit=null;lastMarkup='';message='';}
  openPage('friend-match');render();
  const epoch=requestEpoch;
  try{const out=await api('friend-match-read',{matchId:id});if(epoch===requestEpoch)saveView(out.room);}
  catch(err){if(epoch===requestEpoch){message=err.message;render();}}
  nextPoll=performance.now()+2500;
 }
 async function invite(target){
  if(mutating)return;
  mutating=true;
  try{const out=await api('friend-match-invite',{target,inviteId:crypto.randomUUID()});merge(out.room);notify('challenge sent');await open(out.room.id);}
  catch(err){notify(err.message);}
  finally{mutating=false;}
 }
 async function act(action,payload={}){
  if(mutating||!selected)return;mutating=true;message='';const id=selected;
  try{
   const out=await api(action,{matchId:id,...payload});
   if(selected===id){saveView(out.room);if(action==='friend-match-lineup')edit=null;render();}
  }catch(err){message=err.message;render();}
  finally{mutating=false;}
 }
 function lineupEditor(){
  if(!edit||!view?.roster)return '';
  const roster=view.roster,roles=FORMATIONS[edit.formation].map(r=>r[0]);
  return `<div class="friend-lineup"><h3>your xi</h3><select id="friend-formation" aria-label="formation">${Object.keys(FORMATIONS).filter(f=>bestLineup(roster,FORMATIONS[f].map(r=>r[0]))).map(f=>`<option value="${e(f)}"${f===edit.formation?' selected':''}>${e(f)}</option>`).join('')}</select><button id="friend-best-xi" class="wide">best xi</button>${roles.map((role,i)=>`<label class="friend-lineup-row"><span>${role}</span><select data-friend-slot="${i}">${roster.filter(p=>p.position===role&&(!edit.ids.includes(p.id)||edit.ids[i]===p.id)).sort((a,b)=>b.ovr-a.ovr).map(p=>`<option value="${e(p.id)}"${p.id===edit.ids[i]?' selected':''}>${e(displayPlayerName(p.name))} • ${p.ovr}</option>`).join('')}</select></label>`).join('')}<button id="friend-save-xi" class="wide career-action">save xi</button></div>`;
 }
 function render(){
  if(getPage()!=='friend-match')return;
  if(!selected){root.innerHTML='<h2>1v1</h2>'+listMarkup();bindList(root);return;}
  const r=view??rooms.find(x=>x.id===selected);
  if(!r){root.innerHTML='<h2>1v1</h2><p class="dim">'+e(message||'loading match…')+'</p>';return;}
  const fixture=view?.fixture,teams=fixture?.teams;
  if(!teams){
   root.innerHTML=`<h2>1v1 • ${e(r.peer.club)}</h2><p class="dim">${e(message||({pending:r.side===1?'match invitation':'waiting for acceptance',declined:'challenge declined',cancelled:'challenge cancelled',expired:'challenge expired'}[r.phase]||'loading match…'))}</p>${r.phase==='pending'?(r.side===1?'<div class="friend-actions"><button class="career-action" id="friend-accept">accept</button><button id="friend-decline">decline</button></div>':'<button id="friend-cancel" class="wide">cancel challenge</button>'):''}`;
   $('friend-accept')?.addEventListener('click',()=>act('friend-match-respond',{response:'accept'}));
   $('friend-decline')?.addEventListener('click',()=>act('friend-match-respond',{response:'decline'}));
   $('friend-cancel')?.addEventListener('click',()=>act('friend-match-respond',{response:'cancel'}));
   return;
  }
  const final=r.phase==='finished';
  // Do not replace the canvas or in-progress form on a periodic sync.
  const key=JSON.stringify([r.id,final,edit?.formation,edit?.ids,fixture.tacticCommands?.[r.side],message]);
  if(key===lastMarkup&&$('friend-pitch'))return;
  lastMarkup=key;
  const chosen=fixture.tacticCommands?.[r.side]?.at(-1)?.mode??fixture.modes[r.side];
  root.innerHTML=`<h2>1v1</h2><div class="friend-score"><strong>${e(teams[0].name)}</strong><b id="friend-score">${(r.score??[0,0]).join(' : ')}</b><strong>${e(teams[1].name)}</strong></div><div id="friend-match-clock" class="friend-clock"></div><canvas id="friend-pitch" aria-label="Live friendly match"></canvas><p id="friend-match-event" class="friend-event"></p>${final?'<p class="friend-final">full time • friendly</p>':`<div class="friend-actions">${FRIEND_MODES.map(mode=>`<button data-friend-mode="${mode}" aria-pressed="${mode===chosen}">${mode}</button>`).join('')}</div><button id="friend-edit-xi" class="wide">manage xi</button>${lineupEditor()}`}<p class="dim" id="friend-message">${e(message)}</p>`;
  pitch=new Pitch($('friend-pitch'));pitch.markerSize=13;pitch.showLabels=false;
  root.querySelectorAll('[data-friend-mode]').forEach(b=>b.onclick=()=>act('friend-match-tactic',{mode:b.dataset.friendMode,commandId:crypto.randomUUID()}));
  $('friend-edit-xi')?.addEventListener('click',()=>{
   if(edit)edit=null;else{const team=fixture.sideChanges?.[r.side]?.at(-1)??teams[r.side];edit={formation:team.formation,ids:team.players.map(p=>p.id)};}lastMarkup='';render();
  });
  $('friend-formation')?.addEventListener('change',ev=>{const formation=ev.target.value,ids=bestLineup(view.roster,FORMATIONS[formation].map(r=>r[0]));if(ids){edit={formation,ids};lastMarkup='';render();}});
  $('friend-best-xi')?.addEventListener('click',()=>act('friend-match-lineup',{auto:true,commandId:crypto.randomUUID()}));
  root.querySelectorAll('[data-friend-slot]').forEach(s=>s.onchange=()=>{edit.ids[Number(s.dataset.friendSlot)]=s.value;lastMarkup='';render();});
  $('friend-save-xi')?.addEventListener('click',()=>act('friend-match-lineup',{formation:edit.formation,lineup:edit.ids,commandId:crypto.randomUUID()}));
 }
 function listMarkup(peer){
  const relevant=rooms.filter(r=>!peer||r.peer.id===peer);
  if(!relevant.length)return '';
  const finished=relevant.filter(r=>r.phase==='finished'&&r.score);
  const wins=finished.filter(r=>r.score[r.side]>r.score[1-r.side]).length,draws=finished.filter(r=>r.score[0]===r.score[1]).length;
  return `<section class="friend-match-list"><h3>1v1${peer?' • recent':''}</h3>${peer&&finished.length?`<p>${wins}w • ${draws}d • ${finished.length-wins-draws}l</p>`:''}${relevant.slice(0,6).map(r=>`<button class="friend-match-link" data-friend-room="${e(r.id)}"><span>${e(r.peer.club)}</span><strong>${r.score?r.score.join(' : '):r.phase==='pending'?(r.side?'accept':'pending'):active(r)?'join match':'full time'}</strong></button>`).join('')}</section>`;
 }
 function bindList(node){node.querySelectorAll('[data-friend-room]').forEach(b=>b.onclick=()=>open(b.dataset.friendRoom));}
 async function poll(){
  if(loading||mutating||!getState()||document.hidden)return;loading=true;
  try{
   const focused=selected&&getPage()==='friend-match';
   if(!focused||!view||performance.now()-lastListPoll>=15000){
    const out=await api('friend-matches');rooms=out.rooms??[];lastListPoll=performance.now();
    if(!focused){
     const unsettled=rooms.find(r=>r.phase==='finished'&&!r.score);
     if(unsettled){try{const done=await api('friend-match-read',{matchId:unsettled.id});if(done.room)merge(done.room);}catch{}}
    }
   }else{
    const epoch=requestEpoch,id=selected;
    const out=await api('friend-match-read',{matchId:id});
    if(epoch===requestEpoch)saveView(out.room);
   }
   const live=rooms.find(active),pending=rooms.find(r=>r.phase==='pending'&&r.side===1);
   if(live&&!autoOpened.has(live.id)){autoOpened.add(live.id);notify(now()<live.kickoffAt?'1v1 accepted • kickoff in '+timer(live.kickoffAt-now()):'1v1 live');if(getPage()!=='friend-match'||selected!==live.id||!view?.fixture)await open(live.id);}
   else if(pending&&!invitesNotified.has(pending.id)){invitesNotified.add(pending.id);notify('1v1 challenge from '+pending.peer.club);}
   if(live&&now()>=live.kickoffAt&&!kickoffOpened.has(live.id)){kickoffOpened.add(live.id);notify('1v1 kickoff');if(getPage()!=='friend-match'||selected!==live.id)await open(live.id);}
   notice();
  }catch(err){if(getPage()==='friend-match'){message=err.message;if($('friend-message'))$('friend-message').textContent=message;}}
  finally{loading=false;nextPoll=performance.now()+(getPage()==='friend-match'?2500:5500);}
 }
 function frame(){
  if(!getState()||document.hidden)return;
  if(performance.now()>=nextPoll&&!loading&&!mutating)poll();
  notice();
  if(getPage()!=='friend-match'||!engine||!view?.fixture||!pitch||!$('friend-pitch'))return;
  if(performance.now()-drawAt<40)return;drawAt=performance.now();
  const remaining=view.kickoffAt-now(),elapsed=Math.max(0,now()-view.kickoffAt-1500);
  const {previous,alpha}=advancePitch(engine,elapsed);pitch.draw(engine,previous,alpha);
  const live=readState(engine,{eventCursor:engine.events.length,scoreboardMinutes:90});
  $('friend-score').textContent=(view.score??live.score).join(' : ');
  $('friend-match-clock').textContent=remaining>0?'kickoff in '+timer(remaining):view.phase==='finished'||live.finished?'full time':Math.floor(live.scoreboardSeconds/60)+"'";
  const goal=engine.events.findLast(ev=>ev.kind==='goal'&&engine.tick-ev.tick<25);
  const action=selectMatchNotice(engine.events,Math.max(0,engine.events.length-80),engine.tick);
  $('friend-match-event').textContent=remaining>0||view.phase==='finished'?'':goal?'goal • '+displayPlayerName(goal.playerName||live.players.find(p=>p.id===goal.player)?.name||''):action?.label??'';
 }
 return {frame,render,invite,open,listMarkup,bindList,poll};
}
