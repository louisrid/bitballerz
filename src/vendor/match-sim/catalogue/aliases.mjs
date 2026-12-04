// Editorial corrections to recognisable fictional names. IDs, ratings and all
// attributes remain unchanged, including already-owned catalogue cards.
const ALIASES=Object.freeze({
 'Cole Parker':'Cole Palmar',
 'William Salimah':'William Salibah',
 'Martin Østergaard':'Martin Ødegard',
 'Dominik Szobor':'Dominik Szoboszli',
 'Alexander Isaksen':'Alexander Isakson',
 'Cody Gakma':'Cody Gakpoe',
 'Gabriello':'Gabriel Magalhans',
 'Bruno Gimarais':'Bruno Guimarais'
});
export function renameCatalogue(catalogue){
 for(const club of catalogue.clubs){
  if(club.division!=='Premier League')continue;
  for(const player of club.players){if(Object.hasOwn(ALIASES,player.name))player.name=ALIASES[player.name];}
 }
 return catalogue;
}
