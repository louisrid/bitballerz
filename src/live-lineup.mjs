import {FORMATIONS,KEEPER_ATTRIBUTES,OUTFIELD_ATTRIBUTES} from './vendor/match-sim/dist/engine/config.js';
import {effectiveAttributes} from './vendor/match-sim/dist/engine/tuning.js';
import {createStatistics,addEvent} from './vendor/match-sim/dist/engine/stats.js';
import {setupRestart} from './vendor/match-sim/dist/engine/rules.js';
const TICKS=2400,SLOT_MS=180000;
export function saveLiveLineup(state,home,now){
 const active=state.active,elapsed=now-active.kickoffMs;
 const tick=Math.max(1,Math.floor(elapsed*TICKS/SLOT_MS)+1);
 if(tick>=TICKS)return {type:'lineup',effectiveSlot:active.slot+1,tick:0};
 const changes=active.fixture.lineupChanges??=[];
 const command={tick,formation:home.formation,players:structuredClone(home.players)};
 if(changes.at(-1)?.tick===tick)changes[changes.length-1]=command;
 else changes.push(command);
 return {type:'lineup',effectiveSlot:active.slot,tick};
}
const playerKey=(side,id)=>side+':'+id;
export function attachLiveLineup(match,fixture,side=0){
 const commands=fixture.lineupChanges??[];
 if(!commands.length)return match;
 const participants=new Map(),rested=new Map();
 function remember(player){
  const key=playerKey(player.team,player.source.id);
  if(!participants.has(key))participants.set(key,{id:player.source.id,team:player.team,role:player.role,name:player.source.name,ticksPlayed:0,enteredAt:match.tick});
  else {const row=participants.get(key);row.role=player.role;if(row.enteredAt===null)row.enteredAt=match.tick;}
 }
 for(const p of match.players)remember(p);
 function leave(player){const row=participants.get(playerKey(player.team,player.source.id));if(row&&row.enteredAt!==null){row.ticksPlayed+=match.tick-row.enteredAt;row.enteredAt=null;}}
 const record=match.record.bind(match);
 match.record=function(kind,team=null,player=null,details={}){
  const p=player===null?null:match.players[player],a=details.assist==null?null:match.players[details.assist];
  record(kind,team,player,{...details,...(p?{playerId:p.source.id,playerSide:p.team,playerName:p.source.name}:{}),
   ...(a?{assistId:match.lastPass?.fromPlayerId??a.source.id,assistSide:a.team}:{})});
 };
 match.participantStatistics=()=>{
  const rows=[...participants.values()],indices=new Map(rows.map((r,i)=>[playerKey(r.team,r.id),i]));
  const stats=createStatistics(rows.length);
  for(const event of match.events){
   const p=event.playerId===undefined?null:indices.get(playerKey(event.playerSide,event.playerId))??null;
   const a=event.assistId===undefined?null:indices.get(playerKey(event.assistSide,event.assistId))??null;
   addEvent(stats,{...event,player:p,assist:a});
  }
  return rows.map((r,i)=>{
   const {name,ticksPlayed,enteredAt,...identity}=r;
   return {...identity,...(match.gameplayRevision>=5?{name,ticksPlayed:ticksPlayed+(enteredAt===null?0:match.tick-enteredAt)}:{}),statistics:stats.players[i]};
  });
 };
 function safe(command){
  if(match.ball.state==='dead')return true;
  if(match.ball.state!=='controlled')return false;
  const owner=match.players[match.ball.owner];
  return !owner||owner.team!==side||command.players.some(p=>p.id===owner.source.id);
 }
 function apply(command){
  const team=match.teams[side],desired=new Map(command.players.map((p,i)=>[p.id,{p,i}]));
  const unused=command.players.filter(p=>!team.players.some(current=>current.source.id===p.id));
  if(match.lastPass?.from!=null){
   const prior=match.players[match.lastPass.from];
   if(prior?.team===side&&!desired.has(prior.source.id))match.lastPass.fromPlayerId??=prior.source.id;
  }
  if(match.lastPass?.to!=null){
   const receiver=match.players[match.lastPass.to];
   if(receiver?.team===side&&!desired.has(receiver.source.id))match.lastPass=null;
  }
  team.formation=command.formation;
  for(const player of team.players){
   let entry=desired.get(player.source.id);
   if(!entry){
    leave(player);
    rested.set(player.source.id,{stamina:player.stamina,sprintWait:player.sprintWait,currentConfidence:player.currentConfidence});
    const index=unused.findIndex(p=>(p.role==='GK')===(player.id===side*11));
    if(index<0)throw Error('Invalid live lineup');
    const incoming=unused.splice(index,1)[0];entry=desired.get(incoming.id);
    const old=rested.get(incoming.id);
    Object.assign(player,{vx:0,vy:0,pace:0,sprintRemaining:0,sprintWait:old?.sprintWait??0,stamina:old?.stamina??1});
    match.bypassedUntil[player.id]=0;
    for(let i=0;i<22;i++){match.encounters[i*22+player.id]=0;match.encounters[player.id*22+i]=0;}
    if(player.id===side*11)player.currentConfidence=old?.currentConfidence??incoming.attributes.baseConfidence;
   }
   const {p,i}=entry,[role,x,y]=FORMATIONS[command.formation][i],keys=role==='GK'?KEEPER_ATTRIBUTES:OUTFIELD_ATTRIBUTES;
   player.source={id:p.id,name:p.name,number:p.number,role,ratings:keys.map(([k])=>p.attributes[k])};
   player.role=role;player.anchor={x,y};
   player.attrs={...p.attributes};player.ability=effectiveAttributes(match.settings,player.attrs);
   remember(player);
  }
  if(match.ball.state==='dead'&&match.restart)setupRestart(match,false);
  else match.reactAt=match.tick+1;
  match.record('lineup',side,null,{formation:command.formation});
 }
 let cursor=0,pending=null;
 const step=match.step.bind(match);
 match.step=function(){
  if(match.finished)return;
  while(cursor<commands.length&&commands[cursor].tick<=match.tick+1)pending=commands[cursor++];
  if(pending&&safe(pending)&&match.tick+1<match.endTicks){apply(pending);pending=null;}
  step();
 };
 return match;
}
