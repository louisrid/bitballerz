import { managerElo, managerLevel } from '../src/manager-elo.mjs';

export async function leaderboard(store, people, selfId, {includeUnstarted=false,limit=50,presence=false,now=Date.now()}={}){
  const saved = await store.ratings(people.map(person => person.id));
  const stats=store.levelStats?await store.levelStats(people.map(person=>person.id)):null;
  const seen=presence&&store.activity?await store.activity(people.map(person=>person.id)):null;
  const standings = people
    .filter(person => saved.has(person.id) || includeUnstarted)
    .map(person => ({...person,rating:saved.get(person.id) ?? 500000,progress:managerLevel(stats?.get(person.id))}))
    .sort((a,b) => (stats?b.progress.xp-a.progress.xp:0) || b.rating-a.rating || a.username.localeCompare(b.username,'en-GB'));
  const rows = standings.map(({id,club,username,badge,rating,progress},index) => ({
    id,rank:index+1,club,username,badge:badge??null,elo:managerElo(rating),level:progress.level,you:id===selfId,...(seen?{online:!!seen.get(id)&&now-seen.get(id)<45000}:{})
  }));
  return {rows:rows.slice(0,limit),self:rows.find(row=>row.you)??null,total:rows.length};
}
