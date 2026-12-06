import { FORMATIONS, KEEPER_ATTRIBUTES, MENTALITIES, OUTFIELD_ATTRIBUTES, TUNE } from './config.js';
import { CLUBS } from './squads.js';
import { CENTRE, clamp, distance, inBox, makeRandom, point } from './geometry.js';
import { applyFormation, movePlayer, updateObjectives } from './movement.js';
import { createStatistics, addEvent, nextConfidence } from './stats.js';
import { readyRestart, scheduleRestart, setupRestart } from './rules.js';
import { launchPass, restartPass } from './passing.js';
import { advanceFlight, advanceLoose, decideAction, handleEncounter } from './play.js';
import { launchShot, shotOption } from './shooting.js';
import { effectiveAttributes, effectiveRating, engineSettings, keepMatchTiming, normaliseEngineProfile } from './tuning.js';

export const HALF_TICKS = Math.round(TUNE.clock.halfSeconds / TUNE.clock.tick);
export const END_TICKS = HALF_TICKS * 2;

export function makeSetup(seed = 27, tuning = {}, clubs = CLUBS) {
  return {
    seed, tuning,
    ...(clubs === CLUBS ? {} : { clubs }),
    teams: clubs.map(club => ({
      formation: club.formation, mentality: club.mentality ?? 'Balanced',
      confidence: club.keeperConfidence ?? club.players[0].ratings[2],
      ratings: club.players.map(player => [...player.ratings]),
    })),
  };
}

export class Match {
  constructor(setup = makeSetup(), commands = []) {
    this.setup = structuredClone(setup);
    this.gameplayRevision = setup.gameplayRevision >= 2 ? setup.gameplayRevision : 1;
    this.setup.tuning = normaliseEngineProfile(setup.tuning);
    this.profile = this.setup.tuning;
    this.settings = engineSettings(this.profile);
    if(this.gameplayRevision>=5){
      this.settings.ratingCurve=2;
      this.settings.duel.tackleSuccess*=.82;
      Object.assign(this.settings.mentalities.Defensive,{depth:-3,pressers:2,runs:.90,risk:.88,attack:.90});
      Object.assign(this.settings.mentalities.Attacking,{depth:3,pressers:3,runs:1.12,risk:1.15,attack:1.10});
    }
    this.dt = this.settings.clock.tick;
    this.halfTicks = Math.round(this.settings.clock.halfSeconds / this.dt);
    this.endTicks = this.halfTicks * 2;
    this.updateDecisionInterval();
    this.random = makeRandom(setup.seed);
    this.tick = 0;
    this.period = 1;
    this.finished = false;
    this.kickoffPause = 'ready';
    this.events = [];
    this.commands = structuredClone(commands);
    this.commandCursor = 0;
    this.reactAt = Infinity;
    this.nextActionAt = Infinity;
    this.nextChanceCheckAt = Infinity;
    this.possession = null;
    this.pressingPlayer = null;
    this.possessionChangedAt = 0;
    this.possessionProtectedUntil = 0;
    this.possessionStart = null;
    this.lastPass = null;
    this.passPair = null;
    this.restart = null;
    this.ball = { ...CENTRE, state: 'dead', height: 0 };
    this.teams = (this.setup.clubs ?? CLUBS).map((club, teamId) => {
      const options = setup.teams[teamId];
      const team = {
        id: teamId, club, direction: teamId === 0 ? 1 : -1, mentality: options.mentality,
      };
      team.players = club.players.map((source, i) => {
        const attributes = i === 0 ? KEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES;
        const player = {
          id: teamId * 11 + i, team: teamId, source, vx: 0, vy: 0, pace: 0,
          stamina: 1, sprintRemaining: 0, sprintWait: (i % 5) * 0.9,
          attrs: Object.fromEntries(attributes.map(([key], j) => [key, options.ratings[i][j]])),
        };
        player.ability = effectiveAttributes(this.settings, player.attrs);
        if (i === 0) player.currentConfidence = options.confidence;
        return player;
      });
      applyFormation(team, options.formation);
      return team;
    });
    this.players = this.teams.flatMap(team => team.players);
    this.stats = createStatistics(this.players.length);
    this.encounters = new Uint32Array(this.players.length ** 2);
    this.bypassedUntil = new Uint32Array(this.players.length);
    scheduleRestart(this, 'kickoff', 0, CENTRE, true);
    this.applyCommands();
  }

  // Stable per seed, side and instruction: changing tactics cannot reroll the boost.
  // The random stream for actual gameplay is never consumed by tactical selection.
  tacticalBoost(teamId, mode) {
    if (this.gameplayRevision < 2 || !['Attacking','Defensive'].includes(mode)) return 1;
    const team = this.teams[teamId];
    const chosen = this.friendTactics?.(teamId) ?? (team.mentality === 'ManagerHome' ? this.managerTactics?.() : null);
    const active = chosen?.manual ? chosen.mode : this.setup.scheduledGameplay ? 'Balanced' : team.mentality;
    // New fixtures use a small fixed trade-off, never a seed-specific bonus.
    if (this.gameplayRevision>=5) return active==='Balanced'?1:active===mode?1.04:0.96;
    if (active !== mode) return 1;
    let h = (this.setup.seed ^ Math.imul(teamId + 1, 0x9e3779b9) ^ (mode === 'Attacking' ? 0xa341316c : 0xc8013ea4)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h = (h ^ (h >>> 16)) >>> 0;
    return 1.08 + (h % 901) / 10000;
  }

  record(kind, team = null, player = null, details = {}) {
    const event = { tick: this.tick, kind, team, player, ...details };
    this.events.push(event);
    addEvent(this.stats, event);
  }

  closePossessionSegment() {
    if (this.possessionStart != null) {
      const ticks = this.tick - this.possessionStart;
      if (ticks > 0) this.record('possessionTime', this.possession, null, { ticks });
      this.possessionStart = null;
    }
  }

  trackPossession(team) {
    if (this.possession !== team || this.possessionStart == null) {
      this.closePossessionSegment();
      if (this.possession !== team) {
        if (this.gameplayRevision >= 6 && this.possession != null && this.ball.state !== 'dead') {
          this.possessionProtectedUntil = this.tick + Math.ceil(5 / this.dt);
        }
        this.possessionChangedAt = this.tick;
      }
      this.possession = team;
      this.possessionStart = this.tick;
    }
  }

  possessionTicks() {
    return this.stats.liveTicks.map((ticks, team) =>
      ticks + (team === this.possession && this.possessionStart != null ? this.tick - this.possessionStart : 0));
  }

  setBall(state, position, details = {}) {
    const changedOwner = this.ball.owner !== details.owner;
    this.ball = { state, x: position.x, y: position.y, height: 0, since: this.tick, ...details };
    if (state === 'dead') {
      this.closePossessionSegment();
      this.possessionProtectedUntil = 0;
      this.passPair = null;
    }
    if (changedOwner || state !== 'controlled') this.pressingPlayer = null;
    if (changedOwner || state === 'loose' || state === 'travelling') this.reactAt = this.tick + 1;
  }

  launch(flight) {
    if (flight.category === 'shot') {
      this.passPair = null;
      this.possessionProtectedUntil = 0;
    }
    flight.progress = 0;
    this.trackPossession(flight.team);
    this.setBall('travelling', flight.start, {
      flight, lastTouch: flight.team, lastPlayer: flight.actor,
      height: flight.type === 'header' ? 1.55 : 0,
    });
  }

  setLoose(position, lastTouch, velocity, details = {}) {
    if (lastTouch !== this.possession) {
      this.lastPass = null;
      this.passPair = null;
    }
    const pace = this.settings.pass.looseSpeed;
    this.setBall('loose', position, {
      lastTouch, lastPlayer: null, vx: velocity.x * pace, vy: velocity.y * pace, ...details,
    });
  }

  gain(player) {
    // A genuine turnover gives the winner a brief chance to shield and move.
    const recovered = this.gameplayRevision >= 4 && this.possession != null &&
      this.possession !== player.team && this.ball.state !== 'dead';
    if (this.possession !== player.team || (player.id !== this.passPair?.from && player.id !== this.passPair?.to)) {
      this.passPair = null;
    }
    if (this.possession !== player.team || this.lastPass?.to !== player.id) this.lastPass = null;
    this.trackPossession(player.team);
    const recoveryUntil = recovered ? this.tick + Math.ceil((this.gameplayRevision >= 6 ? 1.2 : 1.8) / this.dt) : 0;
    const protectedUntil = recovered ? this.tick + Math.ceil((this.gameplayRevision >= 6 ? 5 : 2.2) / this.dt) : 0;
    this.setBall('controlled', player, { owner: player.id, lastTouch: player.team, lastPlayer: player.id,
      carryUntil: recovered && player.role !== 'GK' ? recoveryUntil : 0,
      ...(recovered ? { recoveryUntil, protectedUntil } : {}) });
    this.scheduleAction(player);
  }

  scheduleAction(player) {
    const { keeperDelay, decisionDelay } = this.settings.possession;
    const delay = player.role === 'GK' ? keeperDelay : decisionDelay;
    this.nextActionAt = Math.max(this.tick + 1, this.ball.since + Math.ceil(delay / this.dt));
    this.nextChanceCheckAt = player.role === 'GK' || this.settings.core.clearChanceShots === 0 ? Infinity
      : Math.max(this.tick + 1, this.ball.since + Math.ceil(Math.min(delay, this.settings.shot.clearControl,
        TUNE.boxFinish.control) / this.dt));
  }

  updateDecisionInterval() {
    this.decisionTicks = Math.max(1, Math.round(this.settings.clock.decision / this.dt));
  }

  applyTuning(profile) {
    const previous = this.settings;
    this.profile = keepMatchTiming(normaliseEngineProfile(profile), this.setup.tuning);
    this.settings = engineSettings(this.profile);
    if(this.gameplayRevision>=5){
      this.settings.ratingCurve=2;
      this.settings.duel.tackleSuccess*=.82;
      Object.assign(this.settings.mentalities.Defensive,{depth:-3,pressers:2,runs:.90,risk:.88,attack:.90});
      Object.assign(this.settings.mentalities.Attacking,{depth:3,pressers:3,runs:1.12,risk:1.15,attack:1.10});
    }
    for (const player of this.players) {
      player.ability = effectiveAttributes(this.settings, player.attrs);
    }
    this.updateDecisionInterval();
    if (this.ball.state === 'travelling') {
      const { flight } = this.ball;
      const group = flight.category === 'shot' ? 'shot' : 'pass';
      if (flight.speed != null) {
        flight.speed *= this.settings[group].delivery / previous[group].delivery;
        flight.travelTime = distance(flight.start, flight.end) / Math.min(TUNE.limits.ballSpeed, flight.speed);
      }
    } else if (this.ball.state === 'loose') {
      const ratio = this.settings.pass.looseSpeed / previous.pass.looseSpeed;
      this.ball.vx *= ratio;
      this.ball.vy *= ratio;
    }
    const owner = this.players[this.ball.owner];
    if (owner) {
      if (this.settings.core.clearChanceShots !== previous.core.clearChanceShots) this.ball.clearChanceTried = false;
      this.scheduleAction(owner);
    }
    if (this.ball.state !== 'dead') this.reactAt = this.tick + 1;
  }

  goal(team, player, ownGoal = false) {
    const last = this.lastPass;
    const valid = !ownGoal && last?.team === team && last.to === player && last.from !== player &&
      (this.tick - last.tick) * this.dt <= this.settings.possession.assistWindow;
    this.record('goal', team, player, { ownGoal, assist: valid ? last.from : null });
    this.kickoffPause = 'afterGoal';
    scheduleRestart(this, 'kickoff', 1 - team, CENTRE, true);
  }

  addCommand(command) {
    if (this.finished) return;
    // A new decision while replaying branches at the current match tick.
    this.commands.splice(this.commandCursor);
    this.commands.push({ ...command, tick: this.tick });
    this.applyCommands();
  }

  applyCommands() {
    while (this.commandCursor < this.commands.length && this.commands[this.commandCursor].tick === this.tick) {
      const command = this.commands[this.commandCursor++];
      const { team, kind, value } = command;
      if (kind === 'tuning') {
        this.applyTuning(command.profile);
        this.record('command', null, null, { action: kind, label: command.label });
        continue;
      }
      if (kind === 'formation' && Object.hasOwn(FORMATIONS, value)) applyFormation(this.teams[team], value);
      if (kind === 'mentality' && Object.hasOwn(MENTALITIES, value)) this.teams[team].mentality = value;
      if (kind === 'attribute') {
        const player = this.players[command.player];
        if (player && Object.hasOwn(player.attrs, command.attribute) && Number.isFinite(value)) {
          const rating = Math.round(clamp(value, 1, 100));
          if (command.attribute === 'baseConfidence' && this.tick === 0) player.currentConfidence = rating;
          player.attrs[command.attribute] = rating;
          player.ability[command.attribute] = effectiveRating(this.settings, command.attribute, rating);
        }
      }
      if (this.ball.state === 'dead' && this.restart) setupRestart(this, this.kickoffPause !== null);
      else this.reactAt = this.tick + 1;
      this.record('command', team, command.player, { action: kind, value });
    }
  }

  takeRestart() {
    const restart = this.restart;
    const player = this.players[restart.taker];
    this.restart = null;
    this.kickoffPause = null;
    this.trackPossession(restart.team);
    if (restart.type === 'kickoff') this.record('kickoff', player.team, player.id);
    const option = restart.type === 'freeKick' ? shotOption(this, player) : null;
    if (restart.type === 'penalty') launchShot(this, player, 'penalty');
    else if (option && this.random() < Math.min(0.58, option.weight * 0.085)) launchShot(this, player, 'freeKick');
    else launchPass(this, player, restartPass(this, player, restart.type), restart.type);
  }

  step() {
    if (this.finished) return;
    this.tick += 1;
    if (this.tick >= this.endTicks) {
      this.setBall('dead', this.ball);
      this.record('fullTime');
      this.finished = true;
      this.nextConfidence = nextConfidence(this);
      return;
    }
    if (this.tick === this.halfTicks) {
      this.record('halfTime');
      this.period = 2;
      this.kickoffPause = 'halfTime';
      for (const team of this.teams) team.direction *= -1;
      scheduleRestart(this, 'kickoff', 1, CENTRE, true);
    }

    if (this.ball.state === 'dead') {
      for (const player of this.players) movePlayer(player, this.dt, this.settings.movement, false);
      if (readyRestart(this)) this.takeRestart();
      this.applyCommands();
      return;
    }

    const decision = this.tick % this.decisionTicks === 0;
    const movementInterval = Math.max(1, Math.round(this.settings.movement.reactionInterval / this.dt));
    if (decision || this.tick % movementInterval === 0 || this.tick === this.reactAt ||
        (this.ball.state === 'controlled' && this.ball.carryUntil === this.tick)) {
      this.reactAt = Infinity;
      updateObjectives(this);
    }
    for (const player of this.players) movePlayer(player, this.dt, this.settings.movement);

    if (this.ball.state === 'controlled') {
      const owner = this.players[this.ball.owner];
      Object.assign(this.ball, point(owner.x, owner.y));
      handleEncounter(this, owner);
      const chanceCheck = this.tick === this.nextChanceCheckAt;
      if (chanceCheck) {
        const inShootingBox = inBox(owner, this.teams[owner.team].direction);
        const interval = Math.max(1, Math.ceil(TUNE.boxFinish.recheck / this.dt));
        const firstOrdinaryCheck = this.ball.since + Math.ceil(this.settings.shot.clearControl / this.dt);
        this.nextChanceCheckAt = inShootingBox ? this.tick + interval
          : firstOrdinaryCheck > this.tick ? firstOrdinaryCheck : Infinity;
      }
      const boxCheck = owner.role !== 'GK' && this.settings.core.clearChanceShots > 0 &&
        this.nextChanceCheckAt === Infinity && inBox(owner, this.teams[owner.team].direction);
      if (boxCheck) this.nextChanceCheckAt = this.tick + Math.max(1, Math.ceil(TUNE.boxFinish.recheck / this.dt));
      const actionDue = decision || this.tick === this.nextActionAt || chanceCheck || boxCheck;
      if (this.ball.owner === owner.id && actionDue) decideAction(this, owner);
    } else if (this.ball.state === 'travelling') {
      advanceFlight(this);
    } else {
      advanceLoose(this);
    }
    this.applyCommands();
  }

  run() {
    while (!this.finished) this.step();
    return this;
  }
}
