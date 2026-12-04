import {createScheduledMatch,SCHEDULE} from './vendor/match-sim/integration/index.mjs';
import {attachLiveLineup} from './live-lineup.mjs';
export const TACTICS_VERSION=1;
export const MATCH_TICKS=2400;
export const DEFAULT_TACTICS=Object.freeze({mode:'Balanced',press:false,manual:false});
export const TACTIC_MODES=Object.freeze(['Attacking','Balanced','Defensive']);
const failure=(status,message)=>Object.assign(new Error(message),{status});
const copy=t=>({mode:t.mode,press:t.press,manual:t.manual===true});
export function validatedTactics(value){
 if(!value||!TACTIC_MODES.includes(value.mode)||typeof value.press!=='boolean')throw failure(400,'Choose a valid team instruction.');
 return {mode:value.mode,press:value.press,manual:true};
}
export function managerRecipe(tactics){return tactics?.manual?{version:TACTICS_VERSION,initial:copy(tactics),commands:[]}:null;}
export function saveTactics(state,body,now){
 const next=validatedTactics(body),active=state.active;
 if(body.slot!==active.slot)throw failure(409,'The match has changed. Refresh and try again.');
 const elapsed=now-active.kickoffMs;
 if(elapsed>=SCHEDULE.slotMs)throw failure(409,'The match has ended. Sync first.');
 const previous=active.fixture.management;
 if(previous&&previous.version!==TACTICS_VERSION)throw Error('Unknown tactics recipe version');
 let tick=0,effectiveSlot=active.slot;
 if(elapsed<=0){active.fixture.management=managerRecipe(next);}
 else {
  tick=Math.floor(elapsed*MATCH_TICKS/SCHEDULE.slotMs)+1;
  if(tick>=MATCH_TICKS){effectiveSlot++;tick=0;}
  else {
   const recipe=previous??{version:TACTICS_VERSION,initial:copy(DEFAULT_TACTICS),commands:[]};
   const last=recipe.commands.at(-1);
   if(last&&last.tick>tick)throw failure(409,'Please sync your latest match before changing tactics.');
   if(last?.tick===tick)recipe.commands[recipe.commands.length-1]={tick,...next};
   else {if(recipe.commands.length>=32)throw failure(409,'Tactical change limit reached for this match.');recipe.commands.push({tick,...next});}
   active.fixture.management=recipe;
  }
 }
 state.tactics=next;
 return {type:'tactics',tactics:copy(next),effectiveSlot,tick};
}
export function createCareerMatch(fixture){
 const match=createScheduledMatch({...fixture,gameplayRevision:fixture.gameplayRevision??1});
 const recipe=fixture.management??(match.gameplayRevision>=2?{version:TACTICS_VERSION,initial:copy(DEFAULT_TACTICS),commands:[]}:null);
 if(!recipe)return attachLiveLineup(match,fixture);
 if(recipe.version!==TACTICS_VERSION||match.endTicks!==MATCH_TICKS)throw Error('Unsupported managed match recipe');
 const team=match.teams[0];let automatic=team.mentality,chosen=copy(recipe.initial),cursor=0;
 const commands=recipe.commands;
 function refresh(){
  if(!chosen.manual)return;
  const base=match.settings.mentalities[chosen.mode];
  // More pressure expands the distance at which a player will close down the ball.
  // The higher defensive line exposes space behind it and sacrifices forward support.
  match.settings.mentalities.ManagerHome={...base,depth:base.depth+(chosen.press?3:0),pressers:Math.min(10,base.pressers+(chosen.press?3:0)),runs:base.runs*(chosen.press?.92:1)};
 }
 Object.defineProperty(team,'mentality',{configurable:true,enumerable:true,get(){return chosen.manual?'ManagerHome':match.gameplayRevision>=2?'Balanced':automatic;},set(value){automatic=value;refresh();}});
 refresh();
 const step=match.step.bind(match);
 match.managerTactics=()=>copy(chosen);
 match.step=function(){
  if(match.finished)return;
  while(cursor<commands.length&&commands[cursor].tick<=match.tick+1){
   const command=commands[cursor++];chosen=copy(command);refresh();match.reactAt=match.tick+1;
  }
  step();
 };
 return attachLiveLineup(match,fixture);
}
