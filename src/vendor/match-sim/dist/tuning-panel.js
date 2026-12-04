import { SLIDER_GROUPS, normaliseTuning, sameTuningProfile, snapTuningNumber, tuningValue } from './engine/tuning.js';
import { mix } from './engine/geometry.js';

import { BROWSER_DEFAULTS, MATCH_DEFAULTS, SAVED_SETTINGS } from './engine/presets.js';
import { GAMEPLAY_BALANCE } from './schedule.js';

const storageKey = 'football-match-engine-tuning-v14';
const version13Defaults = {
  'core.shotRate': 33,
  'core.conversion': 50,
  'core.clearChanceShots': 60,
  'core.longShotFrequency': 43,
};
const version11Balance = {
  'core.shotRate': 14, 'core.tackleRate': 58, 'core.interceptionRate': 66, 'core.passAccuracy': 71,
  'core.throughBalls': 44, 'core.passRate': 49, 'core.shotStopping': 45, 'core.longShotFrequency': 40,
};
const previousBalance = {
  'core.shotRate': 12, 'core.passAccuracy': 69, 'core.throughBalls': 38,
  'core.shotStopping': 50, 'core.fullBackSupport': 55, 'core.attackingWidth': 50,
};

export function loadTuning() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null) return normaliseTuning(JSON.parse(saved));
    const version13 = localStorage.getItem('football-match-engine-tuning-v13');
    if (version13 !== null) {
      const profile = normaliseTuning(JSON.parse(version13));
      for (const [path, oldDefault] of Object.entries(version13Defaults)) {
        if (tuningValue(profile, path) === oldDefault) profile[path] = MATCH_DEFAULTS[path];
      }
      return normaliseTuning(profile);
    }
    const version12 = localStorage.getItem('football-match-engine-tuning-v12');
    if (version12 !== null) return normaliseTuning(JSON.parse(version12));
    for (const [version, defaults] of [[11, version11Balance], [10, { ...version11Balance, ...previousBalance }]]) {
      const previous = localStorage.getItem('football-match-engine-tuning-v' + version);
      if (previous === null) continue;
      const profile = normaliseTuning(JSON.parse(previous));
      if (sameTuningProfile(profile, normaliseTuning(SAVED_SETTINGS))) return profile;
      for (const [path, value] of Object.entries(defaults)) {
        if (tuningValue(profile, path) === value) profile[path] = MATCH_DEFAULTS[path];
      }
      return normaliseTuning(profile);
    }
    // The new preset replaces the fields it defines. Retain older edits to other controls.
    for (let version = 9; version >= 1; version--) {
      const prior = localStorage.getItem('football-match-engine-tuning-v' + version);
      if (prior !== null) return normaliseTuning({ ...JSON.parse(prior), ...MATCH_DEFAULTS });
    }
  } catch {
    // Use the starting setup if browser storage is unavailable.
  }
  return normaliseTuning({...BROWSER_DEFAULTS,...GAMEPLAY_BALANCE});
}

export function saveTuning(profile) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}

export function exportTuning(profile) {
  const visible = Object.fromEntries(SLIDER_GROUPS.flatMap(({ fields }) =>
    fields.map(({ path }) => [path, tuningValue(profile, path)])));
  return JSON.stringify({ format: storageKey, values: { ...visible, ...normaliseTuning(profile) } }, null, 2);
}

function element(tag, className, text = '') {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

export function tuningSliderValues(field, reference = {}) {
  const start = tuningValue(reference, field.path);
  if (field.toggle) return [false, start, true];
  const centred = (index, low, middle, high) =>
    index <= 50 ? mix(low, middle, index / 50) : mix(middle, high, (index - 50) / 50);
  if (field.options) {
    const centre = field.options.indexOf(start);
    return Array.from({ length: 101 }, (_, i) => field.options[Math.round(centred(i, 0, centre, field.options.length - 1))]);
  }
  return Array.from({ length: 101 }, (_, i) =>
    i === 50 ? start : snapTuningNumber(field, centred(i, field.min, start, field.max)));
}

const compactFormat = 'football-match-controls-v1';
const markerSizeKey = 'football-match-marker-size-v1';
export const DEFAULT_MARKER_SIZE = 13;
const markerSizeField = { path: 'display.markerSize', label: 'Marker size', min: 0, max: 100, step: 1 };

export function loadMarkerSize() {
  try {
    const saved = localStorage.getItem(markerSizeKey);
    const value = Number(saved);
    if (saved !== null && Number.isInteger(value) && value >= 0 && value <= 100) return value;
  } catch {
    // Display settings are optional when browser storage is unavailable.
  }
  return DEFAULT_MARKER_SIZE;
}

export function saveMarkerSize(value) {
  try {
    localStorage.setItem(markerSizeKey, String(value));
  } catch {
    // Continue to use the selected size in this tab.
  }
}

const fieldByPath = new Map(SLIDER_GROUPS.flatMap(group => group.fields.map(field => [field.path, field])));
const defaults = normaliseTuning(BROWSER_DEFAULTS);
const controlGroups = [
  ['Player pace', [
    ['core.walkPace', 'Walk speed'],
    ['core.jogPace', 'Jog speed'],
    ['core.runPace', 'Run speed'],
    ['core.sprintPace', 'Sprint speed'],
    ['core.acceleration', 'Acceleration'],
    ['core.sprintRate', 'Sprint frequency'],
  ]],
  ['Attacking', [
    ['core.forwardPassing', 'Forward passing'],
    ['core.passLength', 'Pass length'],
    ['core.attackingWidth', 'Attacking width'],
    ['core.crossing', 'Crossing'],
    ['core.midfieldRuns', 'Midfield runs'],
    ['core.dribbleRate', 'Dribble frequency'],
    ['core.dribbleSpeed', 'Dribble speed'],
    ['core.dribbleRunLength', 'Dribble run length'],
    ['core.shotRate', 'Shooting'],
    ['core.longShotFrequency', 'Long-shot frequency'],
    ['core.conversion', 'Shot conversion'],
  ]],
  ['Ball speed and accuracy', [
    ['core.ballSpeed', 'Ball speed'],
    ['core.passSpeed', 'Pass speed'],
    ['core.shotSpeed', 'Shot speed'],
    ['core.passAccuracy', 'Pass accuracy'],
  ]],
  ['Defending', [
    ['core.pressRate', 'Pressing'],
    ['core.defensiveLine', 'Defensive line'],
    ['core.playerSpacing', 'Player spacing'],
  ]],
  ['Display', [[markerSizeField.path, markerSizeField.label]]],
];

function compactExport(profile, markerSize) {
  const values = Object.fromEntries([...fieldByPath.keys()]
    .filter(path => tuningValue(profile, path) !== tuningValue(MATCH_DEFAULTS, path))
    .map(path => [path, tuningValue(profile, path)]));
  values[markerSizeField.path] = markerSize;
  return JSON.stringify({ format: compactFormat, values }, null, 2);
}

function readSettings(text, current) {
  const input = JSON.parse(text);
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (!isRecord(input)) throw new Error('Paste a settings object.');
  const wrapped = Object.hasOwn(input, 'values');
  const values = wrapped ? input.values : input;
  if (!isRecord(values)) throw new Error('Settings must contain an object of values.');
  const compact = wrapped && input.format === compactFormat;
  const changes = {};
  let markerSize = compact ? 50 : undefined;
  for (const [path, value] of Object.entries(values)) {
    const isMarkerSize = path === markerSizeField.path;
    const field = isMarkerSize ? markerSizeField : fieldByPath.get(path);
    if (!field) throw new Error('Unknown setting: ' + path);
    if (!Number.isFinite(value) || value < field.min || value > field.max) {
      throw new Error(field.label + ' must be between ' + field.min + ' and ' + field.max + '.');
    }
    if (isMarkerSize) markerSize = Math.round(value);
    else changes[path] = value;
  }
  const hasEngineChanges = Object.keys(changes).length > 0;
  if (!compact && !hasEngineChanges && markerSize === undefined) throw new Error('Paste settings with at least one value.');
  const profile = compact || hasEngineChanges
    ? normaliseTuning({ ...(compact ? MATCH_DEFAULTS : current), ...changes })
    : null;
  return { profile, markerSize };
}

export function mountTuningPanel(root, { onEdit, onDisplay, onReset, onImport }) {
  const reset = root.querySelector('#reset-tuning');
  const copy = root.querySelector('#copy-tuning');
  const apply = root.querySelector('#apply-settings');
  const editor = root.querySelector('#settings-text');
  const feedback = root.querySelector('#settings-feedback');
  const status = root.querySelector('#tuning-status');
  const groupList = root.querySelector('#tuning-groups');
  let current = defaults;
  let currentMarkerSize = DEFAULT_MARKER_SIZE;
  let lastState = [];

  const controls = controlGroups.flatMap(([title, entries]) => {
    const section = element('section', 'tuning-group');
    section.append(element('h3', '', title));
    groupList.append(section);
    return entries.map(([path, label]) => {
      const display = path === markerSizeField.path;
      const field = display ? markerSizeField : fieldByPath.get(path);
      const row = element('div', 'tuning-rate');
      const input = element('input', '');
      Object.assign(input, { type: 'range', id: 'tune-' + path.replaceAll('.', '-'),
        min: field.min, max: field.max, step: field.step });
      const name = element('label', '', label);
      name.htmlFor = input.id;
      if (field.hint) input.title = field.hint;
      const amount = element('output', 'tuning-amount');
      amount.setAttribute('aria-hidden', 'true');
      input.addEventListener('input', () => {
        if (display) onDisplay(input.valueAsNumber);
        else onEdit(field, input.valueAsNumber);
      });
      row.append(name, amount, input);
      section.append(row);
      return { field, input, amount, display };
    });
  });

  const report = (message, error = false) => {
    feedback.textContent = message;
    feedback.classList.toggle('settings-error', error);
  };
  reset.addEventListener('click', () => {
    onReset();
    report('Defaults restored.');
  });
  copy.addEventListener('click', async () => {
    editor.value = compactExport(current, currentMarkerSize);
    apply.disabled = lastState[3];
    try {
      await navigator.clipboard.writeText(editor.value);
      report('Settings copied.');
    } catch {
      editor.focus();
      editor.select();
      report('Settings selected. Copy them from the box.');
    }
  });
  editor.addEventListener('input', () => {
    apply.disabled = lastState[3] || !editor.value.trim();
    report('');
  });
  apply.addEventListener('click', () => {
    try {
      onImport(readSettings(editor.value, current));
      report('Settings applied.');
    } catch (error) {
      report(error instanceof SyntaxError ? 'Invalid JSON. Paste the full settings text and try again.' : error.message, true);
    }
  });

  return {
    sync(active, baseline, finished, busy, storageAvailable, markerSize, scheduled = false) {
      const state = [active, baseline, finished, busy, storageAvailable, markerSize, scheduled];
      if (state.every((entry, index) => entry === lastState[index])) return;
      lastState = state;
      current = finished ? baseline : normaliseTuning(active);
      currentMarkerSize = markerSize;
      for (const { field, input, amount, display } of controls) {
        const value = display ? markerSize : tuningValue(current, field.path);
        input.value = String(value);
        amount.textContent = value + '/' + field.max;
        input.disabled = busy;
      }
      reset.disabled = busy || (markerSize === DEFAULT_MARKER_SIZE && sameTuningProfile(current, defaults) &&
        sameTuningProfile(current, baseline));
      apply.disabled = busy || !editor.value.trim();
      copy.disabled = busy;
      status.textContent = (busy ? 'Simulating' : scheduled ? 'Engine sliders apply to manual matches'
        : finished ? 'Applies to next match' : 'Applies live') +
        (storageAvailable ? ' · Saved' : '');
    },
  };
}
