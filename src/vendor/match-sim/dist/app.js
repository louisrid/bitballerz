import { TUNE, FORMATIONS, MENTALITIES } from './engine/config.js';
import { Match, makeSetup } from './engine/match.js';
import { BROWSER_DEFAULTS } from './engine/presets.js';
import { RESTART_LABELS } from './engine/rules.js';
import {
  loadSpeedPosition, playbackMultiplier, saveSpeedPosition, SPEED_SLIDER_MAX, watchAlertSeconds,
} from './playback.js';
import { Pitch, celebrationScene, celebrationSnapshot, snapshot } from './pitch.js';
import { makeScheduledMatch, SCHEDULE, scheduledFixture, GAMEPLAY_BALANCE } from './schedule.js';
import { keepMatchTiming, normaliseTuning, sameTuningProfile } from './engine/tuning.js';
import { DEFAULT_MARKER_SIZE, loadMarkerSize, loadTuning, mountTuningPanel, saveMarkerSize, saveTuning } from './tuning-panel.js';

const byId = id => document.getElementById(id);
const seed = byId('seed');
const play = byId('play');
const instant = byId('instant');
const restart = byId('restart');
const speed = byId('speed');
const matchLength = byId('match-length');
const modeButton = byId('match-mode');
const pitch = new Pitch(byId('pitch'));
pitch.markerSize = loadMarkerSize();
const value = (id, text) => { byId(id).textContent = text; };
const goalTiming = TUNE.playback.goal;
const resetAfterGoal = goalTiming.stop + goalTiming.run + goalTiming.hold;
const goalPresentationSeconds = resetAfterGoal + goalTiming.centre;

let baseline = loadTuning();
let storageAvailable = saveTuning(baseline);
let manualMatch = new Match(makeBrowserSetup(Number(seed.value), TUNE.playback.matchMinutes.initial));
let match = manualMatch;
let scheduled = false;
let fixture = null;
let previousFixture = null;
let joining = false;
let playbackSpeed = TUNE.playback.speed.normal;
let running = false;
let simulating = false;
let previous = null;
let frameId = null;
let lastFrame = null;
let accumulated = 0;
let halfTimeHold = 0;
let lastUi = -1000;
let goalPresentation = null;
let matchAlert = null;

const tuningPanel = mountTuningPanel(byId('view-tuning'), {
  onEdit(field, requested) {
    const current = manualMatch.finished ? baseline : normaliseTuning(manualMatch.profile);
    applyEngineSettings({ ...current, [field.path]: requested }, field.label);
  },
  onDisplay(size) {
    setMarkerSize(size);
    update();
  },
  onImport({ profile, markerSize }) {
    if (markerSize !== undefined) setMarkerSize(markerSize);
    if (profile) applyEngineSettings(profile, 'Imported settings');
    else update();
  },
  onReset() {
    setMarkerSize(DEFAULT_MARKER_SIZE);
    applyEngineSettings({ ...BROWSER_DEFAULTS, ...GAMEPLAY_BALANCE }, 'Reset defaults');
  },
});

function setMarkerSize(size) {
  pitch.markerSize = size;
  saveMarkerSize(size);
  paint();
}

function applyEngineSettings(settings, label) {
  if (simulating) return;
  baseline = normaliseTuning(settings);
  const target = keepMatchTiming(baseline, manualMatch.setup.tuning);
  const queuedTuning = manualMatch.commands.slice(manualMatch.commandCursor).some(command => command.kind === 'tuning');
  if (!manualMatch.finished && (queuedTuning || !sameTuningProfile(manualMatch.profile, target))) {
    manualMatch.addCommand({ kind: 'tuning', profile: baseline, label });
  }
  storageAvailable = saveTuning(baseline);
  update();
}

function setOptions(select, items) {
  for (const [entry, label] of items) select.add(new Option(label, entry));
}
setOptions(matchLength, TUNE.playback.matchMinutes.options.map(minutes => [minutes, minutes + ' min']));
matchLength.value = TUNE.playback.matchMinutes.initial;
const formationSelectors = [byId('home-formation'), byId('away-formation')];
formationSelectors.forEach((select, team) => {
  setOptions(select, Object.keys(FORMATIONS).map(name => [name, name]));
  select.addEventListener('change', () => {
    if (scheduled || simulating || manualMatch.finished) return;
    manualMatch.addCommand({kind:'formation',team,value:select.value});
    update(); paint();
  });
});
const mentalitySelectors = [byId('home-mentality'), byId('away-mentality')];
mentalitySelectors.forEach((select, team) => {
  setOptions(select, Object.keys(MENTALITIES).map(name => [name, name]));
  select.addEventListener('change', () => {
    if (scheduled || simulating || manualMatch.finished) return;
    manualMatch.addCommand({kind:'mentality',team,value:select.value});
    update(); paint();
  });
});
speed.max = SPEED_SLIDER_MAX;
speed.value = loadSpeedPosition();

function makeBrowserSetup(matchSeed, minutes) {
  const setup = makeSetup(matchSeed, { ...baseline, 'clock.halfSeconds': minutes * 30 });
  setup.gameplayRevision = 2;
  return setup;
}

function syncSpeed() {
  const position = Number(speed.value);
  playbackSpeed = playbackMultiplier(position);
  const label = Number((playbackSpeed * 100).toPrecision(4)) + '%';
  value('speed-value', label);
  speed.setAttribute('aria-valuetext', label);
  speed.style.setProperty('--speed-fill', (position / SPEED_SLIDER_MAX * 100) + '%');
}

speed.addEventListener('input', () => {
  syncSpeed();
  saveSpeedPosition(Number(speed.value));
});
syncSpeed();

function clock(tick) {
  const seconds = scheduled ? tick / match.endTicks * SCHEDULE.scoreboardMinutes * 60 : tick * match.dt;
  return formatTime(Math.floor(seconds + 1e-7));
}

function formatTime(s) {
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}
const playerName = id => id == null ? '' : match.players[id].source.name;

function update() {
  const { tick, teams, finished, kickoffPause } = match;
  value('home-score', match.stats.teams[0].goals);
  value('away-score', match.stats.teams[1].goals);
  value('clock', clock(tick));
  byId('progress').max = match.endTicks;
  byId('progress').value = tick;
  const celebrating = goalPresentation && goalPresentation.elapsed < resetAfterGoal;
  const alert = simulating || finished || halfTimeHold > 0 ? '' : celebrating ? goalPresentation.label : matchAlert?.text ?? '';
  value('phase', finished ? 'Full time' : kickoffPause === 'halfTime' ? 'Half-time'
    : celebrating ? (goalPresentation.elapsed < goalTiming.stop ? 'Goal' : 'Celebration')
    : kickoffPause === 'afterGoal' || kickoffPause === 'ready' ? 'Kick-off ready' : match.period === 1 ? 'First half' : 'Second half');
  let overlay = '';
  if (joining) overlay = 'Joining live match…';
  else if (simulating) overlay = 'Simulating…';
  else if (finished) overlay = 'Full time';
  else if (kickoffPause === 'halfTime') overlay = 'Half-time';
  else if (kickoffPause === 'ready') overlay = running ? 'Setting up kick-off' : 'Kick-off ready';
  else if (!running && !match.restart) overlay = 'Paused';
  else if (match.restart) {
    const last = match.events.at(-1);
    overlay = RESTART_LABELS[match.restart.type] +
      (kickoffPause === 'afterGoal' ? ' • ' + teams[match.restart.team].club.name : last?.kind === 'offside' ? ' • Offside' : '');
  }
  byId('pitch-message').hidden = !overlay || Boolean(alert);
  value('pitch-message', overlay);
  const alertBox = byId('match-alert');
  alertBox.hidden = !alert;
  if (alertBox.textContent !== alert) alertBox.textContent = alert;

  play.classList.toggle('running', running);
  value('play-label', running ? 'Pause' : tick === 0 ? 'Play' : finished ? 'Play' : 'Resume');
  play.disabled = simulating || finished;
  instant.disabled = simulating || finished;
  restart.disabled = simulating || tick === 0;
  byId('new-match').disabled = simulating;
  seed.disabled = simulating;
  matchLength.disabled = simulating;
  formationSelectors.forEach((select, team) => { select.value = manualMatch.teams[team].formation; select.disabled = scheduled || simulating || manualMatch.finished; });
  mentalitySelectors.forEach((select, team) => { select.value = manualMatch.teams[team].mentality; select.disabled = scheduled || simulating || manualMatch.finished; });
  modeButton.disabled = simulating;
  if (scheduled) {
    value('fixture-number', fixture.number + '/' + SCHEDULE.slotsPerDay);
    value('next-kickoff', formatTime(fixture.remainingSeconds));
    value('previous-result', previousFixture.finished
      ? 'Previous match • Mersey ' + previousFixture.stats.teams[0].goals + '–' +
        previousFixture.stats.teams[1].goals + ' Madrid'
      : 'Loading previous result…');
  }
  for (const [i, team] of teams.entries()) {
    value(i === 0 ? 'home-shape' : 'away-shape', team.formation + ' • ' + team.mentality);
  }
  tuningPanel.sync(manualMatch.profile, baseline, manualMatch.finished, simulating, storageAvailable, pitch.markerSize, scheduled);
}

function paint() {
  const alpha = running ? Math.min(1, accumulated / match.dt) : 1;
  const presentation = goalPresentation && goalPresentation.elapsed < resetAfterGoal
    ? celebrationSnapshot(goalPresentation.scene, Math.min(1, Math.max(0,
      (goalPresentation.elapsed - goalTiming.stop) / goalTiming.run)))
    : null;
  pitch.draw(match, previous, alpha, null, presentation);
}

function showMatchEvents(start) {
  for (let index = start; index < match.events.length; index++) {
    const event = match.events[index];
    if (event.kind === 'goal') {
      const label = event.ownGoal ? 'Own goal • ' + match.teams[event.team].club.name : 'Goal • ' + playerName(event.player);
      goalPresentation = { scene: celebrationScene(match, previous, event), elapsed: 0, label };
      matchAlert = null;
      previous = null;
      accumulated = 0;
      lastUi = -Infinity;
      return;
    }
    if (event.kind === 'halfTime') {
      halfTimeHold = TUNE.playback.halfTimeHold;
      matchAlert = null;
      accumulated = 0;
      lastUi = -Infinity;
      return;
    }
    const label = event.kind === 'tackle' ? 'Tackle' : event.kind === 'interception' ? 'Interception'
      : event.kind === 'shot' && (event.clearChance || event.xg >= 0.09) ? (event.clearChance ? 'Clear chance' : 'Shot')
      : event.kind === 'save' && event.outcome !== 'catch' ? 'Save'
      : '';
    if (label) {
      if (matchAlert?.shot && event.kind !== 'save') continue;
      matchAlert = {
        text: label + ' • ' + playerName(event.player),
        remaining: watchAlertSeconds(event.kind),
        shot: event.kind === 'shot',
      };
      lastUi = -Infinity;
    }
  }
}

function frame(now) {
  frameId = null;
  if (!running) return;
  const elapsed = lastFrame == null ? 0 : Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  if (scheduled) {
    advanceSchedule(elapsed);
  } else if (halfTimeHold > 0) {
    halfTimeHold = Math.max(0, halfTimeHold - elapsed);
  } else if (goalPresentation) {
    goalPresentation.elapsed += elapsed;
    if (goalPresentation.elapsed >= goalPresentationSeconds) goalPresentation = null;
  } else {
    if (matchAlert) {
      matchAlert.remaining -= elapsed;
      if (matchAlert.remaining <= 0) matchAlert = null;
    }
    accumulated += elapsed * playbackSpeed * TUNE.playback.speed.simulationSecondsPerSecond;
    const deadline = performance.now() + 10;
    let steps = 0;
    while (accumulated + 1e-9 >= match.dt && !match.finished && !goalPresentation && halfTimeHold === 0) {
      previous = snapshot(match);
      const eventIndex = match.events.length;
      match.step();
      accumulated = Math.max(0, accumulated - match.dt);
      showMatchEvents(eventIndex);
      if (++steps % 8 === 0 && performance.now() >= deadline) {
        // Let the browser paint and accept input even when the requested speed is too high for this device.
        accumulated %= match.dt;
        break;
      }
    }
  }
  if (!scheduled && match.finished) {
    stop();
  } else {
    if (now - lastUi >= 115) {
      update();
      lastUi = now;
    }
    frameId = requestAnimationFrame(frame);
  }
  paint();
}

function setFixture(next) {
  previousFixture = fixture?.slot === next.slot - 1 ? match : makeScheduledMatch(next.slot - 1);
  fixture = next;
  match = makeScheduledMatch(fixture.slot);
  resetPresentation();
  joining = fixture.progress * match.endTicks > 2 / match.dt;
}

function advanceSchedule(elapsed) {
  const next = scheduledFixture(Date.now());
  if (next.slot !== fixture.slot) setFixture(next);
  else fixture = next;
  const target = fixture.progress * match.endTicks;
  const catchingUp = target - match.tick > 2 / match.dt;
  if (catchingUp) {
    previous = null;
    goalPresentation = null;
    matchAlert = null;
    halfTimeHold = 0;
  } else {
    halfTimeHold = Math.max(0, halfTimeHold - elapsed);
    if (goalPresentation) {
      goalPresentation.elapsed += elapsed;
      if (goalPresentation.elapsed >= goalPresentationSeconds) goalPresentation = null;
    }
    if (matchAlert) {
      matchAlert.remaining -= elapsed;
      if (matchAlert.remaining <= 0) matchAlert = null;
    }
  }

  const deadline = performance.now() + 7;
  while (match.tick < Math.floor(target) && !match.finished && performance.now() < deadline) {
    if (!catchingUp) previous = snapshot(match);
    const eventIndex = match.events.length;
    match.step();
    if (!catchingUp && !goalPresentation && halfTimeHold === 0) showMatchEvents(eventIndex);
  }
  joining = target - match.tick > 2 / match.dt;
  accumulated = Math.max(0, target - match.tick) * match.dt;

  // A returning viewer can recover the previous result from the same fixture seed.
  const resultDeadline = performance.now() + 4;
  while (!previousFixture.finished && performance.now() < resultDeadline) previousFixture.step();
}

function stop() {
  running = false;
  if (frameId != null) cancelAnimationFrame(frameId);
  frameId = null;
  lastFrame = null;
  accumulated = 0;
  if (match.finished) {
    const scores = match.teams.map(({ id, club }) => club.name + ' ' + match.stats.teams[id].goals);
    value('announcement', 'Full time. ' + scores.join(', ') + '.');
  }
  update();
  paint();
}

play.addEventListener('click', () => {
  if (running) {
    stop();
  } else if (!match.finished && !simulating) {
    running = true;
    previous = snapshot(match);
    update();
    frameId = requestAnimationFrame(frame);
  }
});

instant.addEventListener('click', () => {
  if (simulating || match.finished) return;
  goalPresentation = null;
  matchAlert = null;
  halfTimeHold = 0;
  stop();
  simulating = true;
  update();
  function chunk() {
    const until = performance.now() + 14;
    do {
      for (let i = 0; i < 160 && !match.finished; i++) match.step();
    } while (!match.finished && performance.now() < until);
    if (match.finished) {
      simulating = false;
      previous = null;
      stop();
    } else {
      requestAnimationFrame(chunk);
    }
  }
  requestAnimationFrame(chunk);
});

function resetPresentation() {
  previous = null;
  goalPresentation = null;
  matchAlert = null;
  halfTimeHold = 0;
  lastUi = -1000;
  accumulated = 0;
}

function replaceMatch(next) {
  stop();
  match = manualMatch = next;
  resetPresentation();
  update();
  paint();
}

restart.addEventListener('click', () => {
  seed.value = match.setup.seed;
  matchLength.value = match.endTicks * match.dt / 60;
  replaceMatch(new Match(match.setup, match.commands));
});

byId('seed-form').addEventListener('submit', event => {
  event.preventDefault();
  if (simulating || !seed.checkValidity()) return;
  const enteredSeed = Number(seed.value);
  const nextSeed = match.finished && enteredSeed === match.setup.seed ? (enteredSeed + 1) >>> 0 : enteredSeed;
  seed.value = nextSeed;
  const setup = makeBrowserSetup(nextSeed, Number(matchLength.value));
  for (const [index, team] of match.teams.entries()) {
    const target = setup.teams[index];
    target.formation = team.formation;
    target.mentality = team.mentality;
    target.confidence = match.finished ? match.nextConfidence[index] : team.players[0].currentConfidence;
    target.ratings = team.players.map(player => Object.values(player.attrs));
  }
  replaceMatch(new Match(setup));
});

function setMatchMode(followSchedule) {
  if (simulating) return;
  stop();
  scheduled = followSchedule;
  fixture = null;
  previousFixture = null;
  joining = false;
  if (scheduled) {
    setFixture(scheduledFixture(Date.now()));
    running = true;
    frameId = requestAnimationFrame(frame);
  } else {
    match = manualMatch;
    resetPresentation();
  }
  byId('seed-form').hidden = scheduled;
  byId('manual-speed').hidden = scheduled;
  byId('manual-transport').hidden = scheduled;
  byId('schedule-bar').hidden = !scheduled;
  byId('scheduled-transport').hidden = !scheduled;
  value('match-mode', scheduled ? 'Manual match' : 'Live schedule');
  update();
  paint();
}

modeButton.addEventListener('click', () => setMatchMode(!scheduled));
new ResizeObserver(paint).observe(pitch.canvas);
setMatchMode(true);
