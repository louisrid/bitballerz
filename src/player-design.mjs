export const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
export const primaryPosition = player => player.primaryPosition || player.position;
export const rarityClass = player => `rarity rarity-${player.rarity.toLowerCase()}`;
// Presentation only: retain IDs and stored names, including accents and meaningful mixed case.
// Normalise all-capitals/lowercase segments, then capitalise the start of each word.
export function displayPlayerName(value){
 return String(value??'').trim().replace(/\s+/gu,' ').replace(/[\p{L}\p{M}]+/gu,word=>{
  const rest=word===word.toUpperCase()?word.toLowerCase():word;
  return rest.replace(/^\p{L}/u,letter=>letter.toUpperCase());
 });
}
export const surname = player => displayPlayerName(player?.name).split(/\s+/u).at(-1) || '';

const hex = (colour, fallback) => /^#[0-9a-f]{6}$/i.test(colour) ? colour : fallback;
const isKeeper = player => primaryPosition(player) === 'GK';
// All shirt numbers are white; shared CSS supplies contrast.
export function shirtNumberInk(_paint){return '#ffffff';}

/* Every owned player wears the selected club kit whatever their original club.
   Goalkeepers wear a separate keeper kit built from the same club identity, so
   the two are always distinguishable without inventing a second palette. */
export function kitFor(player, paint = '#ffffff', trim = '#000000') {
  const shirtColour = hex(paint, '#ffffff'), trimColour = hex(trim, '#000000');
  return isKeeper(player)
    ? {shirt: trimColour, trim: shirtColour, keeper: true}
    : {shirt: shirtColour, trim: trimColour, keeper: false};
}

export function shirt(paint = '#ffffff', trim = '#000000') {
  return `<span class="player-shirt" style="--shirt:${hex(paint,'#ffffff')};--trim:${hex(trim,'#000000')}" aria-hidden="true"></span>`;
}

/* The one shared player representation: the club kit with the squad number
   centred on it. Used by squad, recruitment, profiles, stats and the shop. */
export function playerKit(player, paint, trim, size = '') {
  const kit = kitFor(player, paint, trim);
  const number = Number.isFinite(player?.number) ? player.number : null;
  return `<span class="player-kit${size ? ' player-kit-' + size : ''}${kit.keeper ? ' is-keeper' : ''}" style="--kit-number-ink:${shirtNumberInk(kit.shirt)}" aria-hidden="true">
    ${shirt(kit.shirt, kit.trim)}${number === null ? '' : `<b class="kit-number" style="color:#fff!important;-webkit-text-fill-color:#fff!important">${number}</b>`}</span>`;
}

/* The shared horizontal player row: kit left, full name and natural position
   in the middle, white OVR right. Used for market, collection and profiles. */
export function playerMarkup(player, paint, trim, {position = true} = {}) {
  const name = escapeText(displayPlayerName(player.name));
  const rows = playerNameLine(player.name);
  const role = position ? `<span class="player-position">${escapeText(primaryPosition(player))}</span>` : '';
  return `${playerKit(player, paint, trim)}<span class="player-info"><span class="player-name" title="${name}" aria-label="${name}">${rows}</span>${role}</span><strong class="player-rating">${escapeText(player.ovr ?? '')}</strong>`;
}

/* Legacy tile entry point delegates to the one shared vertical card. */
export function playerTile(player,paint,trim,role=primaryPosition(player)){
 return packPlayerTile(player,paint,trim,role||primaryPosition(player));
}

const ATTRIBUTES={speed:'Pace',attacking:'Attacking',defensive:'Defending',crossing:'Crossing',passing:'Passing',longShots:'Long shots',finishing:'Finishing',headers:'Heading',strength:'Strength',interceptions:'Interceptions',tackling:'Tackling',positioning:'Positioning',dribbling:'Dribbling',saving:'Shot stopping',baseConfidence:'Keeper confidence'};

export function attributeBars(player) {
 return `<div class="attribute-list">${Object.entries(player.attributes||{}).map(([key,value])=>{
  const label=escapeText(ATTRIBUTES[key]||key);
  return `<div class="attribute"><span>${label}</span><meter min="0" max="100" value="${value}" aria-label="${label}"></meter><strong>${value}</strong></div>`;
 }).join('')}</div>`;
}

/* One renderer for packs, the starting XI and reserve cards. Preserve every name component. */
export function tacticsPlayerTile(player, paint, trim, role=primaryPosition(player)){
 return packPlayerTile(player,paint,trim,role);
}

/* Pack results are ordered by actual rarity, then OVR, highest first. Do not mutate the receipt. */
export function sortPackPlayers(players){
 const rank={diamond:4,super:3,legendary:3,rare:2,uncommon:1,base:0};
 const tier=p=>rank[String(p.rarity??'base').toLowerCase()]??0;
 return [...players].sort((a,b)=>tier(b)-tier(a)||b.ovr-a.ovr||String(a.id).localeCompare(String(b.id)));
}

/* Two stable name rows. The source catalogue has a full name, not separate
   given/family-name fields; retain the entire remainder after the first word. */
export function playerNameLines(value){
 const [first='',...rest]=displayPlayerName(value).split(/\s+/u);
 return [first,rest.join(' ')];
}
let nameMeasure;
function nameLineUnits(value){
 // Conservative fallback until the preloaded Utendo font is available.
 let width=Array.from(value.normalize('NFC')).reduce((sum,c)=>sum+(/\p{M}/u.test(c)?0:/\s/u.test(c)?.4:/[ilI1.'’]/u.test(c)?.45:/[mwMW@]/u.test(c)?1.12:/\p{Lu}/u.test(c)?.94:.8),0);
 if(typeof document!=='undefined'&&document.fonts?.check('700 100px Utendo')){
  try{
   nameMeasure??=document.createElement('canvas').getContext('2d');
   if(nameMeasure){
    nameMeasure.font='700 100px Utendo';
    const m=nameMeasure.measureText(value);
    width=Math.max(m.width,(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||0))/100;
   }
  }catch{}
 }
 return Math.max(1,Math.ceil((width+.25)*100)/100);
}
/* Shared escaped name rows for every player name block, not just pack cards. */
function nameLineMarkup(line){
 return `<span class="player-name-line" style="--name-units:${nameLineUnits(line)}">${escapeText(line)}</span>`;
}
/* Wide rows and stat tables use one fitted line; compact cards use two. */
export function playerNameLine(value){
 return nameLineMarkup(displayPlayerName(value));
}
export function playerNameRows(value){
 return playerNameLines(value).map(nameLineMarkup).join(' ');
}
/* Pack cards mirror the tactics order, with the complete available player name. */
export function packPlayerTile(player,paint,trim,role=primaryPosition(player)){
 const name=escapeText(displayPlayerName(player.name)),rating=escapeText(player.ovr??'');
 const lines=playerNameRows(player.name);
 return `${playerKit(player,paint,trim,'tile')}<strong class="player-name" title="${name}" aria-label="${name}">${lines}</strong><span class="player-card-meta"><strong class="player-rating">${rating}</strong><strong class="tile-role">${escapeText(role)}</strong></span>`;
}
