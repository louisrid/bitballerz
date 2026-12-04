import { hash32 } from './preview-fixtures.mjs';

export const escapeText = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
export const primaryPosition = player => player.primaryPosition || player.position;
export const rarityClass = player => `rarity rarity-${player.rarity.toLowerCase()}`;

export function shirt(paint = '#f0f0f0', trim = '#777777') {
  const hex = (colour, fallback) => /^#[0-9a-f]{6}$/i.test(colour) ? colour : fallback;
  return `<span class="player-shirt" style="--shirt:${hex(paint,'#f0f0f0')};--trim:${hex(trim,'#777777')}" aria-hidden="true"></span>`;
}

export function portrait(player, paint, trim) {
  const seed = hash32(`portrait:${player.id}`);
  const width = 46 + seed % 9;
  const light = 45 + ((seed >>> 5) % 7) * 5;
  const hair = (seed >>> 11) % 5;
  const jaw = 17 + (seed >>> 17) % 12;
  const facialHair = (seed >>> 22) % 3;
  return `<span class="player-avatar hair-${hair} facial-hair-${facialHair}" aria-hidden="true"
    style="--head-width:${width}%;--skin:${light}%;--jaw:${jaw}%">${shirt(paint,trim)}
    <span class="avatar-neck"></span><span class="avatar-head"><i></i><b></b></span></span>`;
}

export function playerMarkup(player, paint, trim) {
  return `${portrait(player,paint,trim)}<span class="player-info"><span class="player-name">${escapeText(player.name)}</span><span class="player-position">${escapeText(primaryPosition(player))}</span></span><strong class="player-rating">${escapeText(player.ovr ?? '–')}</strong>`;
}

const ATTRIBUTES={speed:'Pace',attacking:'Attacking',defensive:'Defending',crossing:'Crossing',passing:'Passing',longShots:'Long shots',finishing:'Finishing',headers:'Heading',strength:'Strength',interceptions:'Interceptions',tackling:'Tackling',positioning:'Positioning',dribbling:'Dribbling',saving:'Shot stopping',baseConfidence:'Keeper confidence'};

export function attributeBars(player) {
 return `<div class="attribute-list">${Object.entries(player.attributes||{}).map(([key,value])=>{
  const label=escapeText(ATTRIBUTES[key]||key);
  return `<div class="attribute"><span>${label}</span><meter min="0" max="100" value="${value}" aria-label="${label}"></meter><strong>${value}</strong></div>`;
 }).join('')}</div>`;
}
