import {createScheduledMatch,SCHEDULE} from './vendor/match-sim/integration/index.mjs';
import {attachLiveLineup} from './live-lineup.mjs';
export const FRIEND_MODES=['Balanced','Attacking','Defensive'];
export const FRIEND_DURATION=SCHEDULE.slotMs;
export const FRIEND_COUNTDOWN=120000;
export const FRIEND_TICKS=2400;
export function createFriendMatch(fixture){
 const match=createScheduledMatch({...fixture,gameplayRevision:fixture.gameplayRevision??3});
 const modes=[...fixture.modes],cursors=[0,0];
 const commands=fixture.tacticCommands??[[],[]];
 match.uniformColours=true;
 match.friendTactics=side=>({manual:true,mode:modes[side]});
 for(const team of match.teams)Object.defineProperty(team,'mentality',{configurable:true,enumerable:true,get:()=>modes[team.id],set:()=>{}});
 const step=match.step.bind(match);
 match.step=function(){
  if(match.finished)return;
  for(let side=0;side<2;side++)while(cursors[side]<commands[side].length&&commands[side][cursors[side]].tick<=match.tick+1){
   modes[side]=commands[side][cursors[side]++].mode;match.reactAt=match.tick+1;
  }
  step();
 };
 for(let side=0;side<2;side++)attachLiveLineup(match,{lineupChanges:fixture.sideChanges?.[side]??[]},side);
 return match;
}
