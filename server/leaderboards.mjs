import { managerElo } from '../src/manager-elo.mjs';

export async function leaderboard(store, people, selfId, {includeUnstarted=false,limit=50}={}){
  const saved = await store.ratings(people.map(person => person.id));
  const standings = people
    .filter(person => saved.has(person.id) || includeUnstarted)
    .map(person => ({...person,rating:saved.get(person.id) ?? 500000}))
    .sort((a,b) => b.rating-a.rating || a.username.localeCompare(b.username,'en-GB'));
  const rows = standings.map(({id,club,username,badge,rating},index) => ({
    id,rank:index+1,club,username,badge:badge??null,elo:managerElo(rating),you:id===selfId
  }));
  return {rows:rows.slice(0,limit),self:rows.find(row=>row.you)??null,total:rows.length};
}
