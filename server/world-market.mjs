// Historical continental cards: retained ONLY to resolve already-owned IDs and legacy test fixtures.
// Production recruitment uses the bounded reference catalogue attached by the host.
const nations=[
 ['es','Spain','La Liga','Mateo Álvaro Diego Hugo Pablo Iker Adrián Lucas Sergio Nicolás Javier Marco','Varela Soler Rivas Montiel Vidal Cano Llorente Salcedo Molina Aranda Lago Santos Mena Reyes Vega Sierra Cortés Ruiz Prieto Alba','Madrid Royals|Barcelona Azul|Sevilla Union|Valencia Coast|Bilbao Red|Vigo Atlantic|Girona City|Granada Athletic|Oviedo Blues|Elche Verde'],
 ['de','Germany','Bundesliga','Felix Jonas Leon Lukas Emil Noah Finn Julian Paul Anton Max Lennart','Keller Vogel Hahn Weber Brandt Sommer Kramer Bauer Fuchs Wolf Berger Koch Neumann Wagner Schulz Beck Roth Winter Klein Bergmann','Munich Reds|Dortmund Gold|Leipzig Union|Leverkusen Athletic|Frankfurt Eagles|Stuttgart City|Bremen Green|Mainz Red|Augsburg Union|Freiburg Forest'],
 ['it','Italy','Serie A','Lorenzo Matteo Luca Alessandro Davide Marco Nicolò Gabriele Tommaso Andrea Enzo Riccardo','Moretti Rossi Costa Marino Greco Rinaldi Ferraro Conti Gallo Romano Mancini Lombardi Bellini Barbieri Fontana Serra Ricci Fiore Caruso Bruno','Milan Rosso|Milan Nero|Turin Stripes|Rome Eagles|Naples Azure|Bergamo Athletic|Florence Viola|Bologna Red|Genoa Harbour|Parma Gold'],
 ['fr','France','Ligue 1','Louis Jules Hugo Théo Arthur Léo Mathis Gabriel Antoine Nolan Rayan Maxime','Moreau Leroux Mercier Dubois Laurent Girard Lambert Benoit Renaud Martin Petit Bernard Fontaine Faure Roux Chevalier Garnier Marchand Perrin Blanc','Paris Bleu|Marseille Coast|Lyon Athletic|Monaco Red|Lille Union|Nice Azure|Rennes Red|Lens Gold|Nantes Green|Toulouse Violet'],
 ['nl','Netherlands','Eredivisie','Daan Jesse Sem Luuk Milan Finn Bram Thijs Jasper Timo Niels Ruben','Bakker Meijer Visser Bos Vos Dekker Smit Mulder Hendriks Willems Jansen Peters Kuiper Maas Boer Jacobs Dijkstra Vink Kok Groen','Amsterdam Reds|Eindhoven Lights|Rotterdam Port|Alkmaar Union|Utrecht City|Enschede Red|Heerenveen Blue|Groningen Green|Nijmegen Athletic|Breda Gold'],
 ['pt','Portugal','Primeira Liga','João Tiago Miguel Rafael Diogo Gonçalo André Pedro Tomás Francisco Bruno Nuno','Silva Costa Pereira Santos Ferreira Oliveira Ribeiro Almeida Carvalho Lopes Gomes Martins Rocha Mendes Sousa Fernandes Nunes Correia Teixeira Moura','Lisbon Eagles|Porto Blue|Lisbon Green|Braga Union|Guimarães Athletic|Famalicão City|Rio Ave Green|Estoril Coast|Arouca Gold|Madeira Atlantic']
];
const roles=['GK','RB','CB','CB','LB','CM','CM','CAM','RW','ST','LW','GK','CB','CDM','CM','LM','RM','ST'];
const skills=['speed','attacking','defensive','crossing','passing','longShots','finishing','headers','strength','interceptions','tackling','positioning','dribbling'];
const profiles={
 RB:[10,-2,9,12,0,-10,-19,-1,2,7,9,4,2],LB:[10,-2,9,12,0,-10,-19,-1,2,7,9,4,2],
 CB:[-8,-32,13,-32,-10,-24,-32,11,13,11,12,8,-16],
 CM:[1,5,0,4,11,1,-5,-10,-2,4,2,8,8],CDM:[-1,-8,11,-6,9,-10,-15,2,8,12,10,9,1],
 CAM:[4,12,-18,5,10,9,7,-15,-5,-13,-15,8,13],
 RW:[15,11,-27,12,3,1,3,-13,-5,-17,-21,5,13],LW:[15,11,-27,12,3,1,3,-13,-5,-17,-21,5,13],
 ST:[9,3,-29,-10,-5,6,5,9,8,-23,-24,2,5],LM:[12,8,-12,10,6,0,-3,-10,-3,-8,-10,6,10],RM:[12,8,-12,10,6,0,-3,-10,-3,-8,-10,6,10]
};
const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);return (h^(h>>>16))>>>0};
const clamp=(v,min=1,max=100)=>Math.max(min,Math.min(max,Math.round(v)));
const rarity=ovr=>ovr>=88?'Diamond':ovr>=83?'Super':ovr>=77?'Rare':ovr>=70?'Uncommon':'Base';
export const EUROPEAN_PLAYERS=Object.freeze(nations.flatMap(([country,countryName,league,firstNames,lastNames,clubNames])=>{
 const first=firstNames.split(' '),last=lastNames.split(' '),used=new Set();
 return clubNames.split('|').flatMap((club,c)=>roles.map((position,i)=>{
  const clubId='eu:'+country+':'+c,id=clubId+':p'+(i+1);
  const target=[84,81,78,75,72,68,65,62,59,55][c];
  let ovr=clamp(target+(hash(id+':ovr')%13)-6-(i>=11?3:0),50,92);
  if(c===0&&[0,2,6,9].includes(i))ovr=88+(hash(id+':elite')%5);
  let name;for(let j=0;j<240;j++){const k=(hash(id+':name')+j)%240;name=first[k%12]+' '+last[Math.floor(k/12)];if(!used.has(name))break}used.add(name);
  const variation=k=>hash(id+':'+k)%9-4;
  const attributes=position==='GK'?{saving:clamp(ovr+2+variation('saving')),passing:clamp(ovr-5+variation('passing')),baseConfidence:clamp(ovr+variation('confidence'))}:Object.fromEntries(skills.map((k,j)=>[k,clamp(ovr+profiles[position][j]+variation(k))]));
  return Object.freeze({id,clubId,name,number:i+1,position,primaryPosition:position,gamePositions:[position],secondaryPositions:[],ovr,rarity:rarity(ovr),attributes:Object.freeze(attributes),nationalityCode:country.toUpperCase(),attributeStatus:'continental-provisional',positionStatus:'fictional-role',sourceLeague:league,sourceClub:club,sourceCountry:countryName,squadRole:i<11?'starter':'bench'});
 }));
}));
const cache=new WeakMap(),legacyCache=new WeakMap();
export function legacyRecruitmentPlayers(catalogue){
 let all=legacyCache.get(catalogue);
 if(!all){all=[...(catalogue.legacyClubs??catalogue.clubs).flatMap(c=>c.players.map(p=>({...p,sourceLeague:c.division,sourceClub:c.name,sourceCountry:'England'}))),...EUROPEAN_PLAYERS];legacyCache.set(catalogue,all);}
 return all;
}
export function recruitmentPlayers(catalogue){
 let data=cache.get(catalogue);
 if(!data){
  const all=catalogue.recruitment??legacyRecruitmentPlayers(catalogue),decks={};
  for(const tier of ['Diamond','Super','Rare','Uncommon','Base']){
   const groups=new Map();
   for(const p of all)if(p.rarity===tier){const group=groups.get(p.sourceLeague)||[];group.push(p);groups.set(p.sourceLeague,group);}
   const queues=[...groups].sort(([a],[b])=>hash('league:'+tier+':'+a)-hash('league:'+tier+':'+b)).map(([,ps])=>ps.sort((a,b)=>hash(tier+':'+a.id)-hash(tier+':'+b.id)||a.id.localeCompare(b.id)));
   const deck=[];let row=0;
   while(queues.some(q=>row<q.length)){for(const q of queues)if(q[row])deck.push(q[row]);row++}
   decks[tier]=deck;
  }
  data={all,decks};cache.set(catalogue,data);
 }
 return data.all;
}
export const MARKET_SLOTS=Object.freeze([['Diamond',1],['Super',1],['Rare',1],['Uncommon',1],['Base',1]].map(Object.freeze));
export function worldShopPreview(catalogue,slot,excluded=new Set()){
 recruitmentPlayers(catalogue);
 const {decks}=cache.get(catalogue),result=[];
 for(const [tier,count] of MARKET_SLOTS){
  const deck=decks[tier],n=deck.length;if(!n)continue;
  const start=((slot*count)%n+n)%n,chosen=[];
  for(let i=0;i<n&&chosen.length<count;i++){const p=deck[(start+i)%n];if(!excluded.has(p.id))chosen.push(p);}
  result.push(...chosen.sort((a,b)=>b.ovr-a.ovr||a.id.localeCompare(b.id)));
 }
 return result;
}
// Preserve legacy and specialist pack pools. New division and squad builder
// packs gain more eligible cards, without changing prices, ranges or odds.
export function packPlayerPool(catalogue,offer,world=false){
 if(catalogue.recruitment)return recruitmentPlayers(catalogue);
 return world&&(/^(progress[0-6]|squad2|welcome40)$/.test(offer.baseKey??offer.key))?recruitmentPlayers(catalogue):catalogue.clubs.flatMap(c=>c.players);
}
