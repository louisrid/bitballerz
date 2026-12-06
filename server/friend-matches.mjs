import {randomUUID,randomBytes} from 'node:crypto';
import {friendlySquad} from './career.mjs';
import {bestFormation} from '../src/squad-tools.mjs';
import {createFriendMatch,FRIEND_MODES,FRIEND_DURATION,FRIEND_COUNTDOWN,FRIEND_TICKS} from '../src/friend-match.mjs';
import {simulateToResult,FORMATIONS} from '../src/vendor/match-sim/integration/index.mjs';
import {RATING_GAMEPLAY_START_MS,TEAM_PLAY_START_MS} from '../src/vendor/match-sim/dist/schedule.js';
export const FRIEND_ACTIONS=['friend-matches','friend-match-invite','friend-match-respond','friend-match-read','friend-match-tactic','friend-match-lineup'];
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function roomPhase(room,now){
 if(room.status==='pending')return now>=room.expiresAt?'expired':'pending';
 if(room.status==='accepted')return now<room.kickoffAt?'countdown':now<room.endAt?'playing':'finished';
 return room.status;
}
const publicIdentity=p=>({id:p.id,club:p.club,username:p.username,badge:p.badge});
function summary(room,id,now){
 const side=room.from.id===id?0:1;
 return {id:room.id,phase:roomPhase(room,now),from:room.from,to:room.to,side,peer:side?room.from:room.to,kickoffAt:room.kickoffAt??null,endAt:room.endAt??null,expiresAt:room.expiresAt,score:room.result?.score??null};
}
function detail(room,id,now){
 const view=summary(room,id,now);
 if(room.fixture){view.fixture=room.fixture;view.roster=room.rosters[view.side];}
 return view;
}
async function finalize(tx,room,now){
 if(roomPhase(room,now)==='finished'&&!room.result){
  const result=simulateToResult(createFriendMatch(room.fixture));
  room.result={score:result.score};await tx.save(room);
 }
 return room;
}
export function acceptedFixture(squads,now,seed){
 const kickoffAt=now+FRIEND_COUNTDOWN,endAt=kickoffAt+FRIEND_DURATION;
 const teams=squads.map(s=>s.team);
 // Fixed shared view: use a contrasting away kit if club colours collide.
 if(teams[0].colour===teams[1].colour)teams[1]={...teams[1],colour:'#ffffff',ink:'#20252B'};
 if(teams[0].code===teams[1].code)teams[1]={...teams[1],code:teams[1].code.slice(0,2)+(teams[1].code.endsWith('A')?'B':'A')};
 return {kickoffAt,endAt,fixture:{slot:Math.floor(kickoffAt/FRIEND_DURATION),gameplayRevision:kickoffAt>=TEAM_PLAY_START_MS?6:kickoffAt>=RATING_GAMEPLAY_START_MS?5:4,seed,teams,modes:squads.map(s=>s.mode),tacticCommands:[[],[]],sideChanges:[[],[]]},rosters:squads.map(s=>s.roster)};
}
export async function handleFriendMatch({store,identity,account,catalogue,body,clock}){
 if(!store.friendPair||!store.friendMatches)fail(503,'Friend matches unavailable.');
 const id=account.id,peers=new Map((identity.friends??[]).filter(p=>p.id!==id).map(p=>[p.id,p]));
 if(store.touchActivity)await store.touchActivity(id,clock());
 if(body.action==='friend-matches'){
  const now=clock(),rooms=await store.friendMatches(id);
  return {serverNow:now,rooms:rooms.filter(r=>peers.has(r.from.id===id?r.to.id:r.from.id)&&!['expired','cancelled','declined'].includes(roomPhase(r,now))).map(r=>summary(r,id,now))};
 }
 if(body.action==='friend-match-invite'){
  const peer=peers.get(body.target);if(!peer)fail(403,'Add this player as a friend first.');
  if(!uuid.test(body.inviteId??''))fail(400,'Invalid invitation.');
  return store.friendPair(id,peer.id,async tx=>{
   const now=clock(),prior=await tx.match(body.inviteId);
   if(prior){if(prior.from.id!==id||prior.to.id!==peer.id)fail(409,'Invitation already used.');return {serverNow:now,room:detail(prior,id,now)};}
   if((await tx.activeMatches(now)).length)fail(409,'A challenge is already pending or playing.');
   if(!await tx.career(id)||!await tx.career(peer.id))fail(409,'Both clubs must start their career first.');
   const room={id:body.inviteId,from:publicIdentity(account),to:publicIdentity(peer),status:'pending',createdAt:now,expiresAt:now+600000};
   await tx.save(room);return {serverNow:now,room:detail(room,id,now)};
  });
 }
 if(!uuid.test(body.matchId??''))fail(400,'Invalid match.');
 const initial=await store.readFriendMatch(body.matchId);
 if(!initial||![initial.from.id,initial.to.id].includes(id))fail(404,'Match not found.');
 const peerId=initial.from.id===id?initial.to.id:initial.from.id;
 if(!peers.has(peerId))fail(403,'This friend is no longer available.');
 // Reads are cheap except the one authoritative full-time settlement.
 if(body.action==='friend-match-read'&&(roomPhase(initial,clock())!=='finished'||initial.result))return {serverNow:clock(),room:detail(initial,id,clock())};
 return store.friendPair(id,peerId,async tx=>{
  const room=await tx.match(body.matchId);if(!room)fail(404,'Match not found.');
  const now=clock(),phase=roomPhase(room,now),side=room.from.id===id?0:1;
  if(body.action==='friend-match-respond'){
   if(body.response==='accept'&&side===1&&room.status==='accepted')return {serverNow:now,room:detail(room,id,now)};
   if(phase!=='pending')fail(409,'Invitation has ended.');
   if(body.response==='accept'){
    if(side!==1)fail(403,'Only the invited friend can accept.');
    const a=await tx.career(room.from.id),b=await tx.career(room.to.id);
    if(!a||!b)fail(409,'Both clubs must start their career first.');
    const squads=[friendlySquad(a,room.from,catalogue),friendlySquad(b,room.to,catalogue)];
    Object.assign(room,acceptedFixture(squads,now,randomBytes(4).readUInt32BE()),{status:'accepted'});
   }else if(body.response==='decline'&&side===1)room.status='declined';
   else if(body.response==='cancel'&&side===0)room.status='cancelled';
   else fail(403,'Invalid invitation response.');
   await tx.save(room);
  }else if(body.action==='friend-match-read')await finalize(tx,room,now);
  else{
   if(!['playing','countdown'].includes(phase))fail(409,'Match is not active.');
   if(!uuid.test(body.commandId??''))fail(400,'Invalid command.');
   const tick=Math.max(1,Math.floor((now+7000-room.kickoffAt)*FRIEND_TICKS/FRIEND_DURATION)+1);
   if(tick>=FRIEND_TICKS)fail(409,'Match is ending.');
   const commands=room.fixture[body.action==='friend-match-tactic'?'tacticCommands':'sideChanges'][side];
   if(!commands.some(c=>c.id===body.commandId)){
    if(commands.length>=60)fail(429,'Match instruction limit reached.');
    if(body.action==='friend-match-tactic'){
     if(!FRIEND_MODES.includes(body.mode))fail(400,'Invalid tactic.');
     commands.push({id:body.commandId,tick,mode:body.mode});
    }else{
     const current=room.fixture.sideChanges?.[side]?.at(-1)??room.fixture.teams[side];
     const best=body.auto===true?bestFormation(room.rosters[side],FORMATIONS,current.formation):null;
     if(body.auto===true&&!best)fail(409,'No complete natural-position XI.');
     const formation=best?.formation??body.formation,ids=best?.lineup??body.lineup;
     const roles=FORMATIONS[formation]?.map(r=>r[0]);
     if(!roles||!Array.isArray(ids)||ids.length!==11||new Set(ids).size!==11)fail(400,'Choose a valid XI.');
     const index=new Map(room.rosters[side].map(p=>[p.id,p]));
     const players=ids.map((pid,i)=>{const p=index.get(pid);if(!p||p.position!==roles[i])fail(400,'Players must be in their own positions.');return {id:p.id,name:p.name,number:i+1,role:p.position,ovr:p.ovr,attributes:p.attributes};});
     commands.push({id:body.commandId,tick,formation,players});
    }
    commands.sort((a,b)=>a.tick-b.tick);await tx.save(room);
   }
  }
  return {serverNow:now,room:detail(room,id,now)};
 });
}
