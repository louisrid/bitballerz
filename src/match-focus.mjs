// The same canvas and match object remain active in the dashboard and focus view.
// With {landscape:true} the full view is always laid out landscape. On a phone
// held upright (iOS cannot lock orientation) the view is turned sideways, so
// the phone is simply held landscape; if the phone is rotated, it lays out natively.
export function mountMatchFocus(onStats,doc=document,{landscape=false,tapToOpen=true}={}){
 const $=id=>doc.getElementById(id),fixture=$('fixture-view'),dialog=$('match-focus'),mount=$('match-focus-mount'),surface=$('match-focus-surface'),label=$('match-expand-label'),native=$('match-device-fullscreen');
 const stage=$('match-stage')||fixture;const marker=doc.createComment('live match position');stage.before(marker);
 const update=()=>{native.hidden=!(doc.fullscreenEnabled&&typeof surface.requestFullscreen==='function');native.textContent=doc.fullscreenElement===surface?'Exit device full screen':'Device full screen';};
 const view=doc.defaultView,coarse=view.matchMedia?.('(pointer: coarse)');
 function orient(){
  if(!landscape)return;
  // A full-screen element cannot be turned with CSS, so only rotate outside it.
  const open=dialog.open,upright=view.innerHeight>view.innerWidth,rotate=open&&upright&&!!coarse?.matches&&doc.fullscreenElement!==surface;
  dialog.classList.toggle('is-rotated',rotate);
  dialog.classList.toggle('is-landscape',open&&(rotate||!upright));
 }
 if(landscape){view.addEventListener('resize',orient);view.screen?.orientation?.addEventListener?.('change',orient);}
 function restore(){orient();if(dialog.open)return;marker.after(stage);if(label)label.textContent='Tap to expand';fixture.setAttribute('aria-label','Expand live match');update();}
 function close(){if(doc.fullscreenElement===surface&&typeof doc.exitFullscreen==='function')doc.exitFullscreen().catch(()=>{});if(dialog.open)dialog.close();restore();}
 function open(){if(dialog.open)return;mount.append(stage);try{dialog.showModal();}catch(e){restore();throw e;}orient();if(label)label.textContent='Tap to return';fixture.setAttribute('aria-label','Return to dashboard');update();}
 const toggle=()=>dialog.open?close():open();
 // Controls inside the stage (the tactic pill and its menu) handle their own taps.
 const own=event=>{const control=event.target.closest('button,a,[role="group"]');return !control||control===fixture;};
 if(tapToOpen)fixture.onclick=event=>{if(own(event))toggle();};
 if(tapToOpen&&fixture.tagName!=='BUTTON')fixture.onkeydown=event=>{if(event.target===fixture&&(event.key==='Enter'||event.key===' ')){event.preventDefault();toggle();}};
 $('match-focus-close').onclick=close;
 $('match-focus-stats').onclick=()=>{close();onStats();};
 native.onclick=async()=>{try{if(doc.fullscreenElement===surface)await doc.exitFullscreen();else{await surface.requestFullscreen();if(landscape)await view.screen?.orientation?.lock?.('landscape').catch(()=>{});}}catch{}update();orient();};
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',restore);let wasFull=false;doc.addEventListener('fullscreenchange',()=>{const full=doc.fullscreenElement===surface;if(wasFull&&!full&&!tapToOpen&&dialog.open)close();wasFull=full;update();orient();});update();
 return {open,close};
}
