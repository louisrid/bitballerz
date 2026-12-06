// Presentation only: rate actual completed actions, never change the simulation.
// Look backwards only within the current ball flight's plausible duration.
function previousAction(events,index,kind,team,player){
 const tick=events[index].tick;
 for(let i=index-1;i>=0&&tick-events[i].tick<=120;i--){
  const event=events[i];
  if(event.kind===kind&&event.team===team&&event.player===player)return event;
 }
 return null;
}
export function classifyNotice(events,index){
 const event=events[index];if(!event)return null;
 const notice=(label,priority,tone='neutral')=>({event,label,priority,tone});
 if(event.kind==='disallowedGoal')return notice('goal disallowed',8,'negative');
 if(event.kind==='offside')return notice('offside',7,'flag');
 if(event.kind==='tackle'||event.kind==='interception')return notice(event.kind,1);
 if(event.kind==='passComplete'){
  const pass=previousAction(events,index,'pass',event.team,event.player);
  if(!pass||pass.restart||pass.target!==event.receiver)return null;
  const metres=pass.distanceMetres??0,advance=pass.advanceMetres??0,probability=pass.completionProbability??1;
  if((pass.action==='through'||pass.action==='long')&&advance>=18&&metres>=25&&probability<=.65)return notice('insane pass',4,'positive');
  if((pass.action==='through'&&advance>=7)||(advance>=8&&metres>=12)||(pass.crossField&&metres>=24)||(pass.action==='cross'&&metres>=14)||(advance>=4&&metres>=12&&probability<=.68))return notice('great pass',2,'positive');
  if(advance>=5&&metres>=8)return notice('good pass',1,'positive');
  return null;
 }
 if(event.kind==='offTarget'||event.kind==='onTarget'){
  const shot=previousAction(events,index,'shot',event.team,event.player);
  if(!shot)return null;
  if(event.kind==='offTarget'&&(shot.clearChance||shot.action==='penalty'||shot.xg>=.30))return notice('awful miss',5,'negative');
  if(event.kind==='onTarget')return shot.clearChance||shot.xg>=.07?notice('good shot',2,'positive'):notice('shot on target',1);
  return null;
 }
 if(event.kind==='save'){
  const shot=previousAction(events,index,'shot',1-event.team,event.shooter);
  if(!shot)return null;
  if(shot.clearChance||shot.action==='penalty'||shot.xg>=.20)return notice('great save',5,'positive');
  return shot.xg>=.06?notice('good save',3,'positive'):notice('save',1);
 }
 return null;
}
export function selectMatchNotice(events,start,tick){
 let best=null;
 for(let i=Math.max(0,start);i<events.length;i++){
  if(tick-events[i].tick>25)continue;
  const candidate=classifyNotice(events,i);
  if(candidate&&(!best||candidate.priority>=best.priority))best=candidate;
 }
 return best;
}
