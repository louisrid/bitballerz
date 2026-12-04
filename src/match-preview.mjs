import {mountMatchFocus} from './match-focus.mjs?v=58';
let matchFocus=null;
import { createScheduledMatch, advanceScheduledPlayback, readState, Pitch, snapshot, SCHEDULE } from './vendor/match-sim/integration/index.mjs';
import { makePreview, divisionClubs } from './preview-fixtures.mjs';
const $=id=>document.getElementById(id);
import {escapeText as e, rarityClass, playerMarkup, attributeBars} from './player-design.mjs';
const catalogueURL=new URL('./vendor/match-sim/catalogue/catalogue.json',import.meta.url);
let catalogue,fixtureInfo,match,pitch,lastState,frameId,selectedClub,page='home',lastSide=-1,characterReady=false,initialPixels,previewClock=null,detailSecond=-1,activePlayer=null,profileBack='squad';
const ctx=$('character').getContext('2d',{willReadFrequently:true});
function loadCharacter(){const img=new Image();img.onload=()=>{ctx.clearRect(0,0,321,500);ctx.drawImage(img,0,0,321,500);initialPixels=ctx.getImageData(0,0,321,500);characterReady=true;lastSide=-1;paintCharacter(lastState?.possession?.team??lastState?.possession?.lastTeam??0);};img.onerror=()=>{$('character').hidden=true};img.src=new URL('../assets/images/guide.webp',import.meta.url);}
function paintCharacter(side){if(!characterReady||lastSide===side)return;lastSide=side;const result=new ImageData(new Uint8ClampedArray(initialPixels.data),321,500);if(side===1){const p=result.data;for(let i=0;i<p.length;i+=4){const y=Math.floor(i/4/321)/500,r=p[i],g=p[i+1],b=p[i+2];if(y>.38&&y<.70&&p[i+3]>0&&r>g*1.65&&r>b*1.28&&g<100&&r>85){const v=Math.round(255*(.22+.78*r/255));p[i]=v;p[i+1]=v;p[i+2]=v;}}}ctx.putImageData(result,0,0);$('character').setAttribute('aria-label',side===0?'Original player in red kit':'Original player in white kit');}
function reset(now){fixtureInfo=makePreview(catalogue,selectedClub,now);match=createScheduledMatch(fixtureInfo.fixture);lastState=null;detailSecond=-1;$('home-code').textContent=fixtureInfo.fixture.teams[0].code;$('away-code').textContent=fixtureInfo.fixture.teams[1].code;if(!$('match-focus').open)$('fixture-view').setAttribute('aria-label',`Expand ${fixtureInfo.home.name} against ${fixtureInfo.away.name}`);}
function update(){const now=previewClock??Date.now();if(!match||Math.floor(now/SCHEDULE.slotMs)!==fixtureInfo.fixture.slot)reset(now);const old=snapshot(match);advanceScheduledPlayback(match,Math.max(0,now-fixtureInfo.kickoffMs));pitch.draw(match,old,1);lastState=readState(match,{eventCursor:match.events.length,scoreboardMinutes:90});$('score').textContent=lastState.score.join(' : ');const carrier=lastState.players.find(p=>p.id===lastState.possession.owner);const carrierText=carrier?carrier.name+' · '+carrier.role:lastState.ball.state==='dead'?'ball out of play':'ball in play';if($('ball-carrier').textContent!==carrierText)$('ball-carrier').textContent=carrierText;const min=Math.min(90,Math.floor(lastState.scoreboardSeconds/60));$('minute').textContent=match.finished?'full time':`${min}'`;
paintCharacter(lastState.possession.team??lastState.possession.lastTeam??0);if(page==='match'){const sec=Math.floor(lastState.scoreboardSeconds);if(sec!==detailSecond){detailSecond=sec;matchDetails();}}}
function loop(){try{update()}catch(err){$('error').hidden=false;$('error').textContent=err.message;return}frameId=requestAnimationFrame(loop)}
function row(p){
 return `<button class="item player-entry ${rarityClass(p)}" data-player="${e(p.id)}" aria-label="View ${e(p.name)}">${playerMarkup(p)}</button>`;
}
function matchDetails(){const c=lastState;if(!c)return;const [a,b]=c.possession.ticksByTeam;const pct=a+b?Math.round(a/(a+b)*100):50;$('content').innerHTML=`<h2>${e(fixtureInfo.home.name)} vs ${e(fixtureInfo.away.name)}</h2><div class="match-stats"><div><strong>${c.score[0]}</strong>${e(fixtureInfo.home.name)}</div><div><strong>${c.score[1]}</strong>${e(fixtureInfo.away.name)}</div><div><strong>${pct}%</strong>possession</div><div><strong>${100-pct}%</strong>possession</div></div>`;}
function view(next){
 if(next!=='home')matchFocus?.close();
 if(page!==next)document.querySelector('.phone').scrollTop=0;
 page=next;$('home').hidden=next!=='home';$('detail').hidden=next==='home';
 if(next==='home')return;
 const club=catalogue.clubs.find(c=>c.id===selectedClub);
 if(next==='match'){matchDetails();return;}
 if(next==='squad')$('content').innerHTML=`<h2>${e(club.name)}</h2><p class="dim">${e(club.division)}</p><h2 class="career-heading">Starting XI</h2><div class="list">${club.players.filter(p=>p.squadRole==='starter').map(row).join('')}</div><h2 class="career-heading">Bench</h2><div class="list">${club.players.filter(p=>p.squadRole!=='starter').map(row).join('')}</div>`;
 if(next==='profile'){
  const p=activePlayer;
  $('content').innerHTML=`<section class="player-hero ${rarityClass(p)}">${playerMarkup(p)}<span class="player-tier">${e(p.rarity)}</span></section><div class="profile-positions"><span>Suitable roles <strong>${e(p.gamePositions.join(' · '))}</strong></span></div><h2>Attributes</h2>${attributeBars(p)}`;
 }
 if(next!=='league')return;
 $('content').innerHTML=`<h2>Choose a club</h2><select class="select" id="division-select" aria-label="Division">${[...new Set(catalogue.clubs.map(c=>c.division))].map(d=>`<option ${d===club.division?'selected':''}>${e(d)}</option>`).join('')}</select><div class="list division-list" id="club-options"></div>`;
 const select=$('division-select');
 const render=()=>{
  $('club-options').innerHTML=divisionClubs(catalogue,select.value).map(c=>`<button data-club="${e(c.id)}" class="${c.id===selectedClub?'selected':''}">${e(c.name)}<span>${c.targetOvr}</span></button>`).join('');
  $('club-options').querySelectorAll('[data-club]').forEach(b=>b.onclick=()=>{selectedClub=b.dataset.club;reset(previewClock??Date.now());view('home');});
 };
 select.onchange=render;render();
}
async function main(){const response=await fetch(catalogueURL);if(!response.ok)throw Error('Catalogue unavailable');catalogue=await response.json();selectedClub=catalogue.clubs.find(c=>c.name==='Mersey Blues')?.id??catalogue.clubs[0].id;pitch=new Pitch($('pitch'));pitch.markerSize=13;pitch.showLabels=false;loadCharacter();for(const b of document.querySelectorAll('[data-page]'))b.onclick=()=>view(b.dataset.page);$('back').onclick=()=>view(page==='profile'?profileBack:'home');
 $('content').onclick=event=>{
  const button=event.target.closest('[data-player]');
  if(!button)return;
  activePlayer=catalogue.clubs.find(c=>c.id===selectedClub).players.find(p=>p.id===button.dataset.player);
  profileBack=page;view('profile');
 };matchFocus=mountMatchFocus(()=>view('match'));loop();document.addEventListener('visibilitychange',()=>{if(!document.hidden){cancelAnimationFrame(frameId);loop()}});}
main().catch(err=>{$('error').hidden=false;$('error').textContent=err.message;});
