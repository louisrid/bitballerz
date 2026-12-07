// Server-only compact recruitment catalogue. Never inline or log all records.
import {readFileSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {referenceClubRosters} from './reference-roster.mjs';
const root=resolve(process.cwd(),'src/vendor/match-sim/catalogue/recruitment');
const read=name=>JSON.parse(readFileSync(existsSync(join(root,name))?join(root,name):new URL('./recruitment/'+name,import.meta.url),'utf8'));
const roles=new Set(['GK','RB','CB','LB','CM','CDM','CAM','RM','LM','RW','ST','LW']);
const rarity=ovr=>ovr>=88?'Diamond':ovr>=83?'Super':ovr>=77?'Rare':ovr>=70?'Uncommon':'Base';
let snapshot;
export function loadRecruitmentCatalogue(){
 if(snapshot)return snapshot;
 const manifest=read('manifest.json'),players=[],ids=new Set(),names=new Set();
 if(!Number.isInteger(manifest.count)||manifest.count<1||manifest.count>1000)throw Error('Recruitment catalogue must contain 1–1000 players');
 for(const league of manifest.leagues){
  if(!/^[a-z0-9-]+\.json$/.test(league.file))throw Error('Invalid recruitment shard');
  const rows=read(league.file);
  if(rows.length!==league.count)throw Error('Recruitment shard count mismatch');
  for(const [sourceId,name,ovr,position,sourceClub,nationality,values] of rows){
   const id='fc27:'+sourceId,normalized=name.normalize('NFKC').toLowerCase();
   const keys=position==='GK'?manifest.keepers:manifest.outfield;
   if(ids.has(id)||names.has(normalized)||!roles.has(position)||!Number.isInteger(ovr)||ovr<1||ovr>99||values.length!==keys.length||values.some(v=>!Number.isInteger(v)||v<1||v>100))throw Error('Invalid recruitment record: '+id);
   ids.add(id);names.add(normalized);
   players.push(Object.freeze({id,sourceId,name,ovr,position,primaryPosition:position,gamePositions:[position],secondaryPositions:[],number:position==='GK'?1:1+(Number(sourceId)%98),rarity:rarity(ovr),attributes:Object.freeze(Object.fromEntries(keys.map((k,i)=>[k,values[i]]))),sourceLeague:league.name,sourceCountry:league.country,sourceClub,nationality,clubId:'fc27:club:'+league.name+':'+sourceClub,attributeStatus:'fc27-reference',positionStatus:'fc27-primary',sourceSnapshot:manifest.sourceSnapshot}));
  }
 }
 if(players.length!==manifest.count||players.length>1000)throw Error('Recruitment catalogue count mismatch');
 snapshot=Object.freeze({revision:manifest.revision,players:Object.freeze(players)});
 return snapshot;
}
export function attachRecruitmentCatalogue(catalogue){
 const {revision,players}=loadRecruitmentCatalogue();
 Object.defineProperties(catalogue,{legacyClubs:{value:catalogue.clubs},recruitment:{value:players},recruitmentRevision:{value:revision}});
 catalogue.clubs=referenceClubRosters(catalogue.clubs,players);
 return catalogue;
}
