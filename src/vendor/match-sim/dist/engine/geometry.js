import { PITCH } from './config.js';

export const CENTRE = { x: PITCH.length / 2, y: PITCH.width / 2 };
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const mix = (a, b, amount) => a + (b - a) * amount;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const point = (x, y) => ({ x, y });
export const keeper = (player) => player.role === 'GK';
export const winger = (player) => ['RW', 'LW', 'RM', 'LM'].includes(player.role);
export const fullBack = (player) => player.role === 'RB' || player.role === 'LB';
export const inPitch = ({ x, y }) => x >= 0 && x <= PITCH.length && y >= 0 && y <= PITCH.width;
export const clipPitch = (p, margin = 0.05) =>
  point(clamp(p.x, margin, PITCH.length - margin), clamp(p.y, margin, PITCH.width - margin));

export function teamPoint(p, direction) {
  return direction === 1 ? point(p.x, p.y) : point(PITCH.length - p.x, PITCH.width - p.y);
}

export function inBox(p, direction) {
  const local = teamPoint(p, direction);
  return local.x >= PITCH.length - PITCH.boxDepth && local.x <= PITCH.length &&
    Math.abs(local.y - CENTRE.y) <= PITCH.boxHalfWidth;
}

export function segmentContact(a, b, p) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared, 0, 1) : 0;
  return { t, distance: Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t) };
}

export function boundary(a, b) {
  if (inPitch(b)) return null;
  const x = clamp(b.x, 0, PITCH.length);
  const y = clamp(b.y, 0, PITCH.width);
  const tx = x === b.x ? Infinity : (x - a.x) / (b.x - a.x);
  const ty = y === b.y ? Infinity : (y - a.y) / (b.y - a.y);
  return tx <= ty
    ? { edge: 'goal', x, y: mix(a.y, b.y, tx), t: tx }
    : { edge: 'touch', x: mix(a.x, b.x, ty), y, t: ty };
}

export function makeRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), state | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function weighted(items, random) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let remaining = random() * total;
  for (const item of items) {
    remaining -= item.weight;
    if (remaining < 0) return item;
  }
  return items.at(-1);
}
