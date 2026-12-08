import {managerLevel} from './manager-elo.mjs';
import {escapeText as e} from './player-design.mjs';
const n=value=>Number(value).toLocaleString('en-GB',{maximumFractionDigits:2});
const labels={divisionPoints:'division points',wins:'wins in last 10',points:'points in last 20',matches:'division matches',formMatches:'recent matches'};
export function leagueOverviewData(s){
 const divisions=s.divisions??[],current=divisions.findIndex(d=>d.name===s.division),j=s.journey??{},p=j.promotion;
 const targets=(p?.requirements??[]).map(r=>({...r}));
 if(p&&j.stage<3&&j.required>0&&!targets.some(r=>r.key==='matches'))targets.push({key:'matches',label:'division matches',value:j.played??0,target:j.required});
 if(p&&j.stage>=3&&j.season?.formMatches>0&&j.season.formPlayed<j.season.formMatches)targets.push({key:'formMatches',label:'recent matches',value:j.season.formPlayed??0,target:j.season.formMatches});
 return {divisions,current,targets,recent:(s.recent??[]).slice(0,5).reverse(),level:s.level??managerLevel(s.stats),promotion:p,mastery:s.premierMastery,rank:s.leagueTable?.rank,points:s.leagueTable?.self?.points??0};
}
// Same standings data and markup in the home dropdown and full league dialog.
export function leagueStandingsMarkup(table,{crest=()=>''}={}){
 if(!table?.rows?.length)return '<p class="dim">league table unavailable</p>';
 const headers=['#','club','p','w','d','l','gd','pts'];
 const head='<span class="table-row table-head" role="row">'+headers.map((v,i)=>'<span role="columnheader"'+(i===1?' class="table-club"':'')+'>'+v+'</span>').join('')+'</span>';
 const cell=v=>'<span role="cell">'+e(String(v??''))+'</span>';
 return head+table.rows.map(r=>{
  const badge=crest(r),gd=r.goalDifference??((r.goalsFor??0)-(r.goalsAgainst??0));
  return '<span class="table-row'+(r.you?' is-you':'')+'" role="row"'+(r.you?' aria-label="Your club"':'')+'>'+cell(r.rank)+'<span class="table-club" role="cell">'+(badge?'<span class="table-crest">'+badge+'</span>':'')+'<span>'+e(r.name)+'</span></span>'+[r.played,r.won,r.drawn,r.lost,gd,r.points].map(cell).join('')+'</span>';
 }).join('');
}
export function leagueOverviewMarkup(s,options={}){
 const d=leagueOverviewData(s),{current,divisions,level,promotion,mastery}=d;
 const form=[...Array(5-d.recent.length).fill(null),...d.recent].map(r=>{
  if(!r)return '<span class="league-result empty" aria-label="No match"><strong></strong></span>';
  const code=({won:'w',drawn:'d',draw:'d',lost:'l'})[r.outcome]??(r.score?.[0]>r.score?.[1]?'w':r.score?.[0]<r.score?.[1]?'l':'d'),score=Array.isArray(r.score)?r.score.join(' : '):'',label=code==='w'?'win':code==='l'?'loss':'draw';
  return '<span class="league-result '+code+'" aria-label="'+e(label+' '+score+(r.opponent?' vs '+r.opponent:''))+'"><strong>'+code.toUpperCase()+'</strong><small>'+e(score)+'</small></span>';
 }).join('');
 const rows=divisions.map((v,i)=>({v,i})).reverse().map(({v,i},idx)=>{
  const cls=i===current?'current':current>=0&&i<current?'lower':current>=0&&i===current+1?'next':'locked',label=i===current?'you are here':cls==='next'?'next':'';
  return '<li class="league-pyramid-tier '+cls+'" style="--tier-width:'+(88+12*idx/Math.max(1,divisions.length-1))+'%"'+(i===current?' aria-current="step"':'')+'><strong>'+e(v.name.toLowerCase())+'</strong>'+(label?'<small>'+label+'</small>':'')+'</li>';
 }).join('');
 const target=r=>{const value=Number(r.value),max=Number(r.target);if(!Number.isFinite(value)||!Number.isFinite(max)||max<=0)return '';const label=labels[r.key]??r.label,met=value>=max;return '<div class="league-target'+(met?' met':'')+'"><span>'+e(label)+'</span><strong>'+n(value)+' / '+n(max)+(met?' ✓':'')+'</strong><progress value="'+Math.min(max,Math.max(0,value))+'" max="'+max+'" aria-label="'+e(label)+'"></progress></div>';};
 let progress='';
 if(promotion)progress='<h3>next: '+e(promotion.next.toLowerCase())+'</h3>'+d.targets.map(target).join('');
 else if(current===divisions.length-1&&current>=0)progress='<h3>top division</h3><p>highest league reached</p>'+(mastery?'<div class="league-target"><span>league points</span><strong>'+n(mastery.points)+'</strong></div>'+(mastery.next?target({label:'next points milestone',value:mastery.points,target:mastery.next.target}):'<p>all milestones complete</p>'):'');
 const standings='<section class="league-standings"><div class="league-standings-heading"><strong>'+e(s.division.toLowerCase())+'</strong><small>'+(d.rank?'#'+n(d.rank)+', ':'')+n(d.points)+' pts</small></div><div id="league-modal-table" class="mini-table league-full" role="table" aria-label="Division standings">'+leagueStandingsMarkup(s.leagueTable,options)+'</div></section>';
 return standings+'<section class="league-recent"><h3>last 5 results</h3><div class="league-results" aria-label="Oldest to newest">'+form+'</div></section><div class="league-overview-grid"><section class="league-overview-details"><h3>manager level '+n(level.level)+'</h3>'+target({label:'level xp',value:level.progress,target:level.target})+(progress?'<section class="league-targets">'+progress+'</section>':'')+'</section><details class="league-pyramid" id="league-pyramid-details"><summary>league pyramid</summary><ol>'+rows+'</ol></details></div>';
}
// V199: one restrained ~240ms dot pulse, then a short 5px fade-in stagger.
// Normal 1-3 card packs finish in 0.52-0.74s; mega packs (20+) always within 1.6s.
export const PACK_MEGA_MAX_MS=1600;
export function packRevealTiming(count,reduced=false){
 const size=Number.isFinite(Number(count))?Math.max(0,Math.floor(Number(count))):0;
 if(reduced||!size)return {start:0,step:0,land:0,end:0};
 const mega=size>=20,start=mega?220:240,land=280;
 const step=size<2?0:mega?Math.min(40,Math.floor((PACK_MEGA_MAX_MS-start-land)/(size-1))):Math.min(110,Math.floor(600/(size-1)));
 return {start,step,land,end:start+(size-1)*step+land};
}
