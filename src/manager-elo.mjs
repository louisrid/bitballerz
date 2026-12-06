const START = {rating:500000,points:100};
export const ELO_MILESTONES = [
  {rating:1000000,points:500,name:'League Two',gold:350,packs:0},
  {rating:1200000,points:900,name:'League One',gold:500,packs:1},
  {rating:1400000,points:2000,name:'Championship',gold:750,packs:1},
  {rating:1600000,points:3500,name:'Premier League',gold:1000,packs:1},
  {rating:2100000,points:5689,name:'God Tier',gold:1600,packs:1}
];
const SCALE = [START,...ELO_MILESTONES];

// The Elo used by matchmaking and immutable fixture records stays on its original scale.
export function managerElo(rating) {
  if (rating <= START.rating) return START.points;
  const index = SCALE.findIndex(milestone => rating < milestone.rating);
  const right = SCALE[index < 0 ? SCALE.length - 1 : index];
  const left = SCALE[index < 0 ? SCALE.length - 2 : index - 1];
  return Math.floor(left.points + (rating - left.rating) * (right.points - left.points) / (right.rating - left.rating));
}

export function managerProgress(rating) {
  const points = managerElo(rating);
  const index = SCALE.findIndex(milestone => milestone.rating > rating);
  if (index < 0) return {points,next:null};
  const from = SCALE[index - 1] ?? START;
  const next = SCALE[index];
  return {points,next:{name:next.name,points:next.points,from:from.points}};
}

// Lifetime manager XP: results never subtract XP. Historical matches count automatically.
export const LEVEL_XP=500;
export function matchXp(outcome){return outcome==='won'?100:outcome==='drawn'||outcome==='draw'?50:outcome==='lost'?25:0;}
export function managerLevel(stats={}){
 const count=k=>Math.max(0,Math.floor(Number(stats?.[k])||0));
 const xp=count('won')*100+count('drawn')*50+count('lost')*25;
 return {level:1+Math.floor(xp/LEVEL_XP),xp,progress:xp%LEVEL_XP,target:LEVEL_XP};
}
