export const PITCH = Object.freeze({
  length: 105, width: 68, goal: 7.32, goalHeight: 2.44,
  boxDepth: 16.5, boxHalfWidth: 20.16, spot: 11, centreCircle: 9.15,
});

export const TUNE = {
  limits: { runSpeed: 10.5, keeperSpeed: 10, ballSpeed: 60 },
  clock: { tick: 0.1, decision: 1, halfSeconds: 2700 },
  movement: {
    activeRadius: 25, acceleration: 5.5, keeperSpeed: 5.9,
    minimumSpeed: 4.2, speedRange: 4.2, shapePace: 0.73,
    spacingRadius: 3.1, spacingPush: 0.72, positioningError: 3.2,
    shiftDepth: 0.31, shiftWidth: 0.18, openVariation: 4.5,
    dribblePace: 0.67, dribbleAdvance: 6.1, supportRadius: 19, pressRadius: 22,
    trackingDepth: 33, roamingRadius: 14, zoneLengthBonus: 14, zoneWidthBonus: 17, goalSideCover: 0.84,
  },
  possession: { decisionDelay: 1.55, keeperDelay: 2.0, carrySeconds: 1.55, maxHold: 7.2, assistWindow: 12 },
  pass: {
    shortDistance: 22, longDistance: 67, returnLimit: 2, shortSpeed: 12.5, longSpeed: 18,
    throughSpeed: 16, crossSpeed: 17, technicalSpeed: 4,
    minDistance: 3.5, receiveRadius: 1.25, collectRadius: 1.05,
    keeperCollectRadius: 1.55, contestRadius: 2.55,
    contestHeight: 2.1, airControlHeight: 1.1, leadMax: 2.4,
    shortAccuracy: 0.64, longAccuracy: 0.36, throughAccuracy: 0.39,
    crossAccuracy: 0.35, skillAccuracy: 0.51, pressureAccuracy: 0.11,
    longHeight: 3.4, crossHeight: 2.65, throwHeight: 1.55,
    interceptionRadius: 1.25, interceptionHeight: 0.65, interceptionMin: 0.015, interceptionRange: 0.26,
    groundFriction: 3.6, looseTimeout: 4.7, rescueDistance: 10,
    aerialHeader: 0.15, crossPreference: 0.19, duelScale: 36.4, loosePickupDelay: 0.3,
    crossStart: 67, crossWidth: 16.5, minimumLong: 15, throughDistance: 42,
    runThreshold: 1.15, forwardWeight: 0.051, spaceWeight: 0.095,
    shortPreference: 0.72, longPreference: 0.029, longSkillPreference: 0.00039,
    throughPreference: 0.34, obstructedThroughPreference: 0.15, aerialProximityWeight: 13,
  },
  duel: {
    radius: 2.35, cooldown: 2.8, bypassCooldown: 2.1,
    encounterBase: 0.55, encounterPressure: 0.38, boxCaution: 0.15, boxFoulScale: 0.3, protectionSeconds: 0.4,
    strengthEffect: 0.0011, positioningEffect: 0.0006, dribblingEffect: 0.0019, bypassChance: 0.70,
    winMin: 0.075, winRange: 0.24, foulMax: 0.033, foulRange: 0.022, looseChance: 0.27,
  },
  breakawayFinish: { approachRange: 29, shotRange: 17, minAngle: 0.24, defenderLane: 2.6, immediatePressure: 1.65 },
  boxFinish: { control: 0.5, recheck: 0.4, range: 17, angle: 0.34, clearLane: 0.95, immediatePressure: 1.55 },
  shot: {
    closeRange: 15, baseRange: 16, extraRange: 15, headerRange: 13,
    clearRange: 12.5, clearAngle: 0.55, clearPressure: 3.2, clearLane: 1.5, clearControl: 0.45,
    baseWeight: 0.040, boxWeight: 0.18, closeWeight: 0.30, distanceWeight: 0.060,
    speed: 27, penaltyQuality: 0.78, blockRadius: 1.12, blockDistance: 10.5,
    blockBase: 0.20, blockSkill: 0.49, confidenceEffect: 0.075,
    catchBase: 0.25, catchSkill: 0.51, cornerShare: 0.32,
    qualityExponent: 3.15, goalSkill: 0.74, savingEffect: 0.245,
    conversionScale: 0.58, accuracyBase: 0.14, accuracySkill: 0.64, skillQuality: 0.41, distanceQuality: 0.41,
    angleQuality: 0.25, pressureQuality: 0.18, headerQualityPenalty: 0.09,
    typicalKeeper: { saving: 75, confidence: 75 },
  },
  restart: { kickoff: 1, throw: 1.5, corner: 2.75, goalKick: 2, freeKick: 2, penalty: 3, maximumWait: 3 },
  confidence: { win: 2, loss: -2, cleanSheet: 1, saveEffect: 0.6, goalsEffect: 1, drift: 0.13, maxChange: 4 },
  // Metres per simulated second. These are desired movement speeds, not tracking bin boundaries.
  gait: { walk: 1.75, jog: 3.75, run: 6.1, carry: 7.15, sprintMin: 7.4, sprintRange: 3.1 },
  sprint: { duration: 2.5, drain: 0.11, recovery: 0.035, tiredBonus: 0.68 },
  intelligence: {
    phaseBuildSeconds: 7.75,
    possessionWidthExpand: 0.05,
    possessionLengthExpand: 0.10,
    defensiveWidthContract: 0.024,
    transitionSeconds: 4.2,
    transitionRunBoost: 1.18,
  },
  playback: {
    // Nominal rate used by the original V2.0 watch mode: 5,400 simulated seconds in 120 seconds.
    speed: { minimum: 0.01, normal: 0.03, maximum: 1, defaultPosition: 518, simulationSecondsPerSecond: 45 },
    matchMinutes: { initial: 4, options: [2, 4, 10, 90] },
    halfTimeHold: 0.4,
    goal: { stop: 0.22, run: 0.7, hold: 0.2, centre: 0.18 },
    alertSeconds: 1.65,
  },
};

export const OUTFIELD_ATTRIBUTES = [
  ['speed', 'Speed'], ['attacking', 'Attacking'], ['defensive', 'Defensive'],
  ['crossing', 'Crossing'], ['passing', 'Passing'], ['longShots', 'Long Shots'],
  ['finishing', 'Finishing'], ['headers', 'Headers'], ['strength', 'Strength'],
  ['interceptions', 'Interceptions'], ['tackling', 'Tackling'], ['positioning', 'Positioning'],
  ['dribbling', 'Dribbling'],
];
export const KEEPER_ATTRIBUTES = [['saving', 'Saving'], ['passing', 'Passing'], ['baseConfidence', 'Base Confidence']];

export const MENTALITIES = {
  Defensive: { depth: -5, pressers: 1, runs: 0.72, risk: 0.68, attack: 0.80 },
  Balanced: { depth: 0, pressers: 2, runs: 1, risk: 1, attack: 1 },
  Attacking: { depth: 5, pressers: 3, runs: 1.22, risk: 1.32, attack: 1.22 },
};

// This order maps the original squad slots to each formation. Coordinates are team-relative metres.
export const FORMATIONS = {
  '4-3-3': [
    ['GK', 6, 34], ['RB', 27, 57], ['CB', 24, 43], ['CB', 24, 25], ['LB', 27, 11],
    ['CM', 49, 43], ['CDM', 42, 33], ['CAM', 57, 25], ['RW', 67, 57], ['ST', 73, 34], ['LW', 67, 11],
  ],
  '4-2-3-1': [
    ['GK', 6, 34], ['RB', 27, 57], ['CB', 24, 43], ['CB', 24, 25], ['LB', 27, 11],
    ['CM', 45, 43], ['CDM', 43, 25], ['CAM', 59, 34], ['RM', 64, 56], ['ST', 73, 34], ['LM', 64, 12],
  ],
  '4-4-2': [
    ['GK', 6, 34], ['RB', 27, 57], ['CB', 24, 43], ['CB', 24, 25], ['LB', 27, 11],
    ['CM', 48, 43], ['CM', 48, 25], ['ST', 70, 25], ['RM', 55, 57], ['ST', 72, 43], ['LM', 55, 11],
  ],
  "3-1-4-2": [["GK",6,34],["CB",25,51],["CB",22,34],["CB",25,17],["CDM",41,34],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["ST",73,44],["ST",73,24]],
  "3-4-1-2": [["GK",6,34],["CB",25,51],["CB",22,34],["CB",25,17],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["CAM",62,34],["ST",73,44],["ST",73,24]],
  "3-4-2-1": [["GK",6,34],["CB",25,51],["CB",22,34],["CB",25,17],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["CAM",61,47],["CAM",61,21],["ST",74,34]],
  "3-4-3": [["GK",6,34],["CB",25,51],["CB",22,34],["CB",25,17],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["RW",67,57],["ST",74,34],["LW",67,11]],
  "3-5-2": [["GK",6,34],["CB",25,51],["CB",22,34],["CB",25,17],["CDM",42,45],["CDM",42,23],["RM",53,57],["LM",53,11],["CAM",62,34],["ST",73,44],["ST",73,24]],
  "4-1-2-1-2 narrow": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",41,34],["CM",49,45],["CM",49,23],["CAM",62,34],["ST",73,44],["ST",73,24]],
  "4-1-2-1-2 wide": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",41,34],["RM",53,57],["LM",53,11],["CAM",62,34],["ST",73,44],["ST",73,24]],
  "4-1-3-2": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",41,34],["RM",53,57],["CM",53,34],["LM",53,11],["ST",73,44],["ST",73,24]],
  "4-1-4-1": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",41,34],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["ST",74,34]],
  "4-2-1-3": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",42,45],["CDM",42,23],["CAM",62,34],["RW",67,57],["ST",74,34],["LW",67,11]],
  "4-2-2-2": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",42,45],["CDM",42,23],["CAM",61,47],["CAM",61,21],["ST",73,44],["ST",73,24]],
  "4-2-3-1 narrow": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",42,45],["CDM",42,23],["CAM",61,52],["CAM",63,34],["CAM",61,16],["ST",74,34]],
  "4-2-3-1 wide": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",42,45],["CDM",42,23],["RM",53,57],["LM",53,11],["CAM",62,34],["ST",74,34]],
  "4-2-4": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CM",49,45],["CM",49,23],["RW",70,58],["ST",75,44],["ST",75,24],["LW",70,10]],
  "4-3-1-2": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CM",49,51],["CM",46,34],["CM",49,17],["CAM",62,34],["ST",73,44],["ST",73,24]],
  "4-3-2-1": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CM",49,51],["CM",46,34],["CM",49,17],["CAM",61,47],["CAM",61,21],["ST",74,34]],
  "4-3-3 flat": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CM",49,51],["CM",46,34],["CM",49,17],["RW",67,57],["ST",74,34],["LW",67,11]],
  "4-3-3 holding": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",41,34],["CM",49,45],["CM",49,23],["RW",67,57],["ST",74,34],["LW",67,11]],
  "4-3-3 defend": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",42,45],["CDM",42,23],["CM",53,34],["RW",67,57],["ST",74,34],["LW",67,11]],
  "4-3-3 attack": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CM",49,45],["CM",49,23],["CAM",62,34],["RW",67,57],["ST",74,34],["LW",67,11]],
  "4-4-1-1": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["CAM",62,34],["ST",74,34]],
  "4-4-2 holding": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["CDM",42,45],["CDM",42,23],["RM",53,57],["LM",53,11],["ST",73,44],["ST",73,24]],
  "4-5-1 flat": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["RM",51,58],["CM",49,46],["CM",49,34],["CM",49,22],["LM",51,10],["ST",74,34]],
  "4-5-1 attack": [["GK",6,34],["RB",27,57],["CB",24,43],["CB",24,25],["LB",27,11],["RM",51,58],["CM",48,34],["LM",51,10],["CAM",61,47],["CAM",61,21],["ST",74,34]],
  "5-2-1-2": [["GK",6,34],["RB",27,60],["CB",24,49],["CB",22,34],["CB",24,19],["LB",27,8],["CM",49,45],["CM",49,23],["CAM",62,34],["ST",73,44],["ST",73,24]],
  "5-2-3": [["GK",6,34],["RB",27,60],["CB",24,49],["CB",22,34],["CB",24,19],["LB",27,8],["CM",49,45],["CM",49,23],["RW",67,57],["ST",74,34],["LW",67,11]],
  "5-3-2": [["GK",6,34],["RB",27,60],["CB",24,49],["CB",22,34],["CB",24,19],["LB",27,8],["CDM",41,34],["CM",49,45],["CM",49,23],["ST",73,44],["ST",73,24]],
  "5-4-1": [["GK",6,34],["RB",27,60],["CB",24,49],["CB",22,34],["CB",24,19],["LB",27,8],["RM",53,58],["CM",49,43],["CM",49,25],["LM",53,10],["ST",74,34]],
  "5-3-2 flat": [["GK",6,34],["RB",27,60],["CB",24,49],["CB",22,34],["CB",24,19],["LB",27,8],["CM",49,51],["CM",46,34],["CM",49,17],["ST",73,44],["ST",73,24]],
};

export const OUTFIELD_LINES = {
  RB: 'defence', CB: 'defence', LB: 'defence',
  CDM: 'midfield', CM: 'midfield', CAM: 'midfield', RM: 'midfield', LM: 'midfield',
  RW: 'attack', LW: 'attack', ST: 'attack',
};

// For each role: longitudinal floor/ceiling and lateral range from its anchor.
export const ROLE_AREAS = {
  GK: { with: [1, 15, 15], without: [1, 16, 15] },
  RB: { with: [7, 99, 24], without: [3, 70, 24] },
  LB: { with: [7, 99, 24], without: [3, 70, 24] },
  CB: { with: [5, 74, 25], without: [3, 66, 25] },
  CDM: { with: [14, 89, 27], without: [7, 77, 28] },
  CM: { with: [13, 98, 27], without: [8, 80, 28] },
  CAM: { with: [23, 103, 29], without: [17, 91, 29] },
  RW: { with: [24, 104, 30], without: [18, 93, 29] },
  LW: { with: [24, 104, 30], without: [18, 93, 29] },
  RM: { with: [19, 104, 30], without: [12, 90, 30] },
  LM: { with: [19, 104, 30], without: [12, 90, 30] },
  ST: { with: [29, 104, 25], without: [23, 96, 25] },
};
