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
export function shirtNumberInk(paint){const rgb=hex(paint,'#ffffff').slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]>=.179?'#000000':'#ffffff';}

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
    ${shirt(kit.shirt, kit.trim)}${number === null ? '' : `<b class="kit-number">${number}</b>`}</span>`;
}

/* Row density: kit left, white name, right-aligned OVR. Rarity colours the
   OVR only; the name, kit and every other label stay white. */
export function playerMarkup(player, paint, trim, {position = true, origin = ''} = {}) {
  const role = position ? `<span class="player-position">${escapeText(primaryPosition(player))}</span>` : '';
  const source = origin ? `<small class="market-origin">${escapeText(origin)}</small>` : '';
  return `${playerKit(player, paint, trim)}<span class="player-info"><span class="player-name">${escapeText(displayPlayerName(player.name))}</span>${role}${source}</span><strong class="player-rating">${escapeText(player.ovr ?? '–')}</strong>`;
}

/* Tile density: OVR above, number centred on the kit, surname below. */
export function playerTile(player, paint, trim, role = '') {
  return `${role ? `<span class="tile-role">${escapeText(role)}</span>` : ''}<strong class="player-rating">${escapeText(player.ovr ?? '–')}</strong>${playerKit(player, paint, trim, 'tile')}<span class="player-name">${escapeText(surname(player))}</span>`;
}

const ATTRIBUTES={speed:'Pace',attacking:'Attacking',defensive:'Defending',crossing:'Crossing',passing:'Passing',longShots:'Long shots',finishing:'Finishing',headers:'Heading',strength:'Strength',interceptions:'Interceptions',tackling:'Tackling',positioning:'Positioning',dribbling:'Dribbling',saving:'Shot stopping',baseConfidence:'Keeper confidence'};

export function attributeBars(player) {
 return `<div class="attribute-list">${Object.entries(player.attributes||{}).map(([key,value])=>{
  const label=escapeText(ATTRIBUTES[key]||key);
  return `<div class="attribute"><span>${label}</span><meter min="0" max="100" value="${value}" aria-label="${label}"></meter><strong>${value}</strong></div>`;
 }).join('')}</div>`;
}

/* Tactics and pack cards share the shirt, surname, rating, position order and bold type. */
export function tacticsPlayerTile(player, paint, trim, role){
 return `${playerKit(player,paint,trim,'tile')}<strong class="player-name">${escapeText(surname(player))}</strong><strong class="player-rating">${escapeText(player.ovr??'–')}</strong><strong class="tile-role">${escapeText(role)}</strong>`;
}

/* Pack results are ordered by actual rarity, then OVR, highest first. Do not mutate the receipt. */
export function sortPackPlayers(players){
 const rank={diamond:4,super:3,legendary:3,rare:2,uncommon:1,base:0};
 const tier=p=>rank[String(p.rarity??'base').toLowerCase()]??0;
 return [...players].sort((a,b)=>tier(b)-tier(a)||b.ovr-a.ovr||String(a.id).localeCompare(String(b.id)));
}

/* Pack cards mirror the tactics order, with the complete available player name. */
export function packPlayerTile(player,paint,trim,role=primaryPosition(player)){
 const name=escapeText(displayPlayerName(player.name)),rating=escapeText(player.ovr??'–');
 return `${playerKit(player,paint,trim,'tile')}<strong class="player-name" title="${name}">${name}</strong><strong class="player-rating">${rating}</strong><strong class="tile-role">${escapeText(role)}</strong>`;
}
