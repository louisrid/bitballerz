// The same canvas and match object remain active in the dashboard and focus view.
export function mountMatchFocus(onStats,doc=document){
 const $=id=>doc.getElementById(id),fixture=$('fixture-view'),dialog=$('match-focus'),mount=$('match-focus-mount'),surface=$('match-focus-surface'),label=$('match-expand-label'),native=$('match-device-fullscreen');
 const stage=$('match-stage')||fixture;const marker=doc.createComment('live match position');stage.before(marker);
 const update=()=>{native.hidden=!(doc.fullscreenEnabled&&typeof surface.requestFullscreen==='function');native.textContent=doc.fullscreenElement===surface?'Exit device full screen':'Device full screen';};
 function restore(){if(dialog.open)return;marker.after(stage);if(label)label.textContent='Tap to expand';fixture.setAttribute('aria-label','Expand live match');update();}
 function close(){if(doc.fullscreenElement===surface&&typeof doc.exitFullscreen==='function')doc.exitFullscreen().catch(()=>{});if(dialog.open)dialog.close();restore();}
 function open(){if(dialog.open)return;mount.append(stage);try{dialog.showModal();}catch(e){restore();throw e;}if(label)label.textContent='Tap to return';fixture.setAttribute('aria-label','Return to dashboard');update();}
 fixture.onclick=()=>dialog.open?close():open();
 $('match-focus-close').onclick=close;
 $('match-focus-stats').onclick=()=>{close();onStats();};
 native.onclick=async()=>{try{if(doc.fullscreenElement===surface)await doc.exitFullscreen();else await surface.requestFullscreen();}catch{}update();};
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.addEventListener('close',restore);doc.addEventListener('fullscreenchange',update);update();
 return {open,close};
}
