import {effectiveOvr,roleAttributes} from '../src/squad-tools.mjs';
import {V10_PROMOTION_TARGETS} from './economy-balance.mjs';
import {CAREER_PROMOTION_TARGETS,RELEGATION_WINDOW,RELEGATION_MINIMUM,RELEGATION_MAX_POINTS} from './progression-balance.mjs';

// Promotion is decided on every settled match, never by a clock or lottery.
export const FIRST_SEASON_DIVISION = 3;
export const FORM_MATCHES = 20;
export const RELEGATION_MATCHES = 40;
export const RELEGATION_POINTS = 12;
export const PROMOTION_TARGETS = Object.freeze({
  3: {matches:20, points:33, quality:67},
  4: {matches:30, points:36, quality:73},
  5: {matches:40, points:39, quality:80}
});
const QUALITY_MATCHES = 5;
const RULES_VERSION = 4;
const KEY_ATTRIBUTES = {
  GK: ['saving', 'baseConfidence', 'passing'],
  DEF: ['defensive', 'positioning', 'tackling', 'interceptions', 'strength'],
  MID: ['passing', 'positioning', 'dribbling', 'attacking', 'interceptions'],
  FWD: ['finishing', 'attacking', 'speed', 'positioning', 'dribbling']
};

export function playingQuality(lineup, roles, roleGroup) {
  const total = lineup.reduce((sum, player, i) => {
    const keys = KEY_ATTRIBUTES[roleGroup(roles[i])];
    const attrs=roleAttributes(player,roles[i]);
    const skills = keys.reduce((value, key) => value + (attrs[key]??1), 0) / keys.length;
    return sum + .8 * effectiveOvr(player,roles[i]) + .2 * skills;
  }, 0);
  return Math.round(total / lineup.length * 100) / 100;
}


const matchPoints=score=>score[0]>score[1]?3:score[0]===score[1]?1:0;
function beginSeason(state,startSlot,number,rules=RULES_VERSION){
  state.season={number,startSlot,promotionRules:rules,played:0,won:0,drawn:0,
    eloDelta:0,openingQuality:null,closingQuality:[],form:[],lastSlot:startSlot-1,
    lastDecision:state.season?.lastDecision??null};
}
export function ensureSeason(state,slot,divisionFromElo){
  if(state.journey.stage<3||state.season)return;
  const tier=state.divisionIndex??divisionFromElo(state.eloMilli);
  if(tier<FIRST_SEASON_DIVISION)return;
  state.divisionIndex=tier;
  beginSeason(state,slot,1);
}
// Migrate in-progress legacy saves without resetting the club, table or rewards.
// Recent scores are existing settled fixtures, not fabricated form.
function readForm(state,divisions){
  const season=state.season;
  if(Array.isArray(season.form))return season.form.slice(-FORM_MATCHES);
  const division=divisions[state.divisionIndex]?.name;
  return (state.recent??[]).filter(r=>r.divisionBefore===division&&r.slot>=season.startSlot&&Array.isArray(r.score))
    .slice(0,FORM_MATCHES).reverse().map(r=>matchPoints(r.score));
}
function readQuality(season,fallback){
  const recent=(season.closingQuality??[]).filter(Number.isFinite).slice(-QUALITY_MATCHES);
  return recent.length?Math.round(recent.reduce((a,b)=>a+b,0)/recent.length*100)/100:(fallback??0);
}
function assessment(state,divisions,fallback,targets=PROMOTION_TARGETS,ladder=false){
  const season=state.season,tier=state.divisionIndex,target=targets[tier];
  const form=readForm(state,divisions),points=form.reduce((a,b)=>a+b,0);
  const quality=readQuality(season,fallback);
  const requirements=target?[
    ...(ladder?[{key:'divisionPoints',label:'division points earned',value:3*season.won+season.drawn,target:target.totalPoints}]:[{key:'matches',label:'minimum division matches',value:Math.min(season.played,target.matches),target:target.matches}]),
    {key:'points',label:'points in last 20 matches',value:points,target:target.points},
    {key:'quality',label:'recent XI strength (last 5 matches)',value:quality,target:target.quality}
  ]:[];
  const ready=!!target&&form.length===FORM_MATCHES&&requirements.every(r=>r.value>=r.target);
  const longForm=season.relegationForm??[];
  const relegated=tier>FIRST_SEASON_DIVISION&&(ladder?season.played>=RELEGATION_MINIMUM&&longForm.length===RELEGATION_WINDOW&&longForm.reduce((a,b)=>a+b,0)<=RELEGATION_MAX_POINTS:season.played>=RELEGATION_MATCHES&&form.length===FORM_MATCHES&&points<=RELEGATION_POINTS);
  return {requirements,ready,relegated,points,quality,formPlayed:form.length};
}
export function settleSeason(state,divisions,active,score,eloDelta){
  const season=state.season,tier=state.divisionIndex;
  if(!season||active.slot<season.startSlot||active.slot<=(season.lastSlot??season.startSlot-1)
    ||(active.division&&active.division!==divisions[tier]?.name))return null;
  season.form=readForm(state,divisions);
  const ladder=active.difficultyRevision===1,modern=active.economyRevision===9,rules=ladder?6:modern?5:RULES_VERSION,targets=ladder?CAREER_PROMOTION_TARGETS:modern?V10_PROMOTION_TARGETS:PROMOTION_TARGETS;
  season.promotionRules=rules;
  delete season.endSlot;
  const quality=active.lineupStrength?.quality??active.lineupStrength?.ovr??0;
  season.openingQuality??=quality;
  season.closingQuality=[...(season.closingQuality??[]),quality].slice(-QUALITY_MATCHES);
  season.form=[...season.form,matchPoints(score)].slice(-FORM_MATCHES);
  if(ladder)season.relegationForm=[...(season.relegationForm??[]),matchPoints(score)].slice(-RELEGATION_WINDOW);
  season.lastSlot=active.slot;
  season.played++;
  season.won+=Number(score[0]>score[1]);
  season.drawn+=Number(score[0]===score[1]);
  season.eloDelta=(season.eloDelta??0)+eloDelta;
  const a=assessment(state,divisions,quality,targets,ladder);
  const to=a.ready?tier+1:a.relegated?tier-1:tier;
  if(to===tier)return null;
  const decision={number:season.number,slot:active.slot,from:tier,to,
    reason:a.ready?'promotion targets met':'relegation form',promotionRules:rules,
    played:season.played,won:season.won,drawn:season.drawn,points:a.points,
    pointsRate:a.points/(3*a.formPlayed),openingQuality:season.openingQuality,
    closingQuality:a.quality,eloMilli:state.eloMilli};
  season.lastDecision=decision;
  state.divisionIndex=to;
  beginSeason(state,active.slot+1,season.number+1,rules);
  return decision;
}
export function seasonView(state,divisions,strength){
  if(!state.season)return null;
  const season=state.season,tier=state.divisionIndex,ladder=state.active?.difficultyRevision===1||season.promotionRules===6,targets=ladder?CAREER_PROMOTION_TARGETS:state.active?.economyRevision===9||season.promotionRules===5?V10_PROMOTION_TARGETS:PROMOTION_TARGETS,target=targets[tier];
  const a=assessment(state,divisions,strength.quality,targets,ladder),last=season.lastDecision;
  const next=divisions[tier+1]?.name??null;
  return {number:season.number,played:season.played,won:season.won,drawn:season.drawn,
    points:3*season.won+season.drawn,next,quality:a.quality,requiredQuality:target?.quality??null,
    formPoints:a.points,formPlayed:a.formPlayed,formMatches:FORM_MATCHES,
    promotion:next?{next,requirements:a.requirements,ready:a.ready}:null,
    relegation:tier>FIRST_SEASON_DIVISION?(ladder?{minimumMatches:RELEGATION_MINIMUM,maximumPoints:RELEGATION_MAX_POINTS,window:RELEGATION_WINDOW}:{minimumMatches:RELEGATION_MATCHES,maximumPoints:RELEGATION_POINTS,window:FORM_MATCHES}):null,
    last:last?{number:last.number,from:divisions[last.from]?.name,to:divisions[last.to]?.name}:null};
}
