import { hash32 } from './preview-fixtures.mjs';

export const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
export const primaryPosition = player => player.primaryPosition || player.position;
export const rarityClass = player => `rarity rarity-${player.rarity.toLowerCase()}`;
export const surname = player => String(player?.name ?? '').trim().split(/\s+/).at(-1) || '';

const hex = (colour, fallback) => /^#[0-9a-f]{6}$/i.test(colour) ? colour : fallback;
const isKeeper = player => primaryPosition(player) === 'GK';

/* Every owned player wears the selected club kit whatever their original club.
   Goalkeepers wear a separate keeper kit built from the same club identity, so
   the two are always distinguishable without inventing a second palette. */
export function kitFor(player, paint = '#f0f0f0', trim = '#777777') {
  const shirtColour = hex(paint, '#f0f0f0'), trimColour = hex(trim, '#777777');
  return isKeeper(player)
    ? {shirt: trimColour, trim: shirtColour, keeper: true}
    : {shirt: shirtColour, trim: trimColour, keeper: false};
}

export function shirt(paint = '#f0f0f0', trim = '#777777') {
  return `<span class="player-shirt" style="--shirt:${hex(paint,'#f0f0f0')};--trim:${hex(trim,'#777777')}" aria-hidden="true"></span>`;
}

/* The one shared player representation: the club kit with the squad number
   centred on it. Used by squad, recruitment, profiles, stats and the shop. */
export function playerKit(player, paint, trim, size = '') {
  const kit = kitFor(player, paint, trim);
  const number = Number.isFinite(player?.number) ? player.number : null;
  return `<span class="player-kit${size ? ' player-kit-' + size : ''}${kit.keeper ? ' is-keeper' : ''}" aria-hidden="true">
    ${shirt(kit.shirt, kit.trim)}${number === null ? '' : `<b class="kit-number">${number}</b>`}</span>`;
}

/* Portrait is retained as the silhouette used on the player profile. */
export function portrait(player, paint, trim) {
  const seed = hash32(`portrait:${player.id}`);
  const width = 46 + seed % 9;
  const light = 45 + ((seed >>> 5) % 7) * 5;
  const hair = (seed >>> 11) % 5;
  const jaw = 17 + (seed >>> 17) % 12;
  const facialHair = (seed >>> 22) % 3;
  const kit = kitFor(player, paint, trim);
  return `<span class="player-avatar hair-${hair} facial-hair-${facialHair}" aria-hidden="true"
    style="--head-width:${width}%;--skin:${light}%;--jaw:${jaw}%">${shirt(kit.shirt, kit.trim)}
    <span class="avatar-neck"></span><span class="avatar-head"><i></i><b></b></span></span>`;
}

/* Row density: kit left, white name, right-aligned OVR. Rarity colours the
   OVR only; the name, kit and every other label stay white. */
export function playerMarkup(player, paint, trim, {position = true} = {}) {
  const role = position ? `<span class="player-position">${escapeText(primaryPosition(player))}</span>` : '';
  return `${playerKit(player, paint, trim)}<span class="player-info"><span class="player-name">${escapeText(player.name)}</span>${role}</span><strong class="player-rating">${escapeText(player.ovr ?? '–')}</strong>`;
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
