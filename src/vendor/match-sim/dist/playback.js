import { TUNE } from './engine/config.js';

export const SPEED_SLIDER_MAX = 1000;
export const SPEED_SLIDER_DEFAULT = TUNE.playback.speed.defaultPosition;
const speedMidpoint = SPEED_SLIDER_MAX / 2;

const speedKey = 'football-match-playback-speed-v2';

export function playbackMultiplier(position) {
  const { minimum, normal, maximum } = TUNE.playback.speed;
  if (position <= 0) return minimum;
  if (position >= SPEED_SLIDER_MAX) return maximum;
  const offset = (position - speedMidpoint) / speedMidpoint;
  return offset < 0
    ? normal * Math.pow(minimum / normal, -offset)
    : normal * Math.pow(maximum / normal, offset);
}

export function loadSpeedPosition() {
  try {
    const stored = localStorage.getItem(speedKey);
    const position = Number(stored);
    if (stored !== null && Number.isInteger(position) && position >= 0 && position <= SPEED_SLIDER_MAX) {
      return position;
    }
  } catch {
    // Playback still works if browser storage is unavailable.
  }
  return SPEED_SLIDER_DEFAULT;
}

export function saveSpeedPosition(position) {
  try {
    localStorage.setItem(speedKey, position);
  } catch {
    // The selected speed remains available for the current page session.
  }
}

export function watchAlertSeconds(kind) {
  if (kind === 'save') return 0.8;
  if (kind === 'shot') return 0.75;
  return TUNE.playback.alertSeconds;
}
