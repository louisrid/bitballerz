import { MENTALITIES, TUNE } from './config.js';
import { clamp, mix } from './geometry.js';

// Fixed reference ratings keep one player's edits from changing the rest of the squad.
const attributeControls = [
  ['speed', 'Speed', 76, 'Impact on top running speed.'],
  ['attacking', 'Attacking movement', 70, 'Impact on forward runs and attacking support.'],
  ['defensive', 'Defensive awareness', 72, 'Impact on tracking, marking, pressing and blocking.'],
  ['positioning', 'Positioning', 82, 'Impact on positional accuracy, pressing and physical contests.'],
  ['passing', 'Passing', 78, 'Impact on pass selection and execution, including goalkeeper distribution.'],
  ['crossing', 'Crossing', 72, 'Impact on deliveries into the box.'],
  ['dribbling', 'Dribbling', 77, 'Impact on taking players on and protecting the ball.'],
  ['finishing', 'Finishing', 72, 'Impact on close-range shooting.'],
  ['longShots', 'Long shots', 69, 'Impact on shooting range and long-range execution.'],
  ['headers', 'Heading', 72, 'Impact on headers and aerial contests.'],
  ['strength', 'Strength', 76, 'Impact on tackling duels and aerial contests.'],
  ['tackling', 'Tackling', 72, 'Impact on clean tackle wins and avoidance of fouls.'],
  ['interceptions', 'Interceptions', 71, 'Impact on the success of eligible interception attempts.'],
  ['saving', 'Keeper saving', 88, 'Impact on saves and handling.'],
  ['baseConfidence', 'Keeper confidence', 85, 'Impact of current Confidence on shot-stopping.'],
];
const referenceRatings = Object.fromEntries(attributeControls.map(([key, , reference]) => [key, reference]));

const base = {
  ...TUNE,
  mentalities: MENTALITIES,
  core: {
    tempo: 24, tackleRate: 50, dribbleRate: 43, pressRate: 50, shotRate: 50, conversion: 50,
    clearChanceShots: 100, dribbleEffectiveness: 28, attackerTracking: 76, roleFreedom: 74,
    forwardPassing: 50, crossFieldPassing: 50, passLength: 50,
    ballSpeed: 50, passSpeed: 50, passVariance: 50, passRate: 50, passAccuracy: 50, throughBalls: 50, crossing: 50,
    runningSpeed: 50, acceleration: 50, releaseSpeed: 50, shotSpeed: 50, interceptionRate: 50, goalkeeping: 50,
    defenderSpeed: 50, midfielderSpeed: 50, attackerSpeed: 50,
    passingStyle: 'Mixed', offside: true, fouls: true, aerialDuels: true,
    defensiveLine: 50, defensiveWidth: 50, defensiveCompactness: 50, marking: 50,
    markingReach: 50, defensiveRecovery: 50, pressUrgency: 50, pressCommitment: 50,
    pressHeight: 50, pressStepUp: 50, pressSupport: 50, defenderPressing: 50,
    counterPressWindow: 50, tackleSuccess: 50, foulFrequency: 50, shotBlocking: 50,
    attributeImpact: 50, longShotFrequency: 50, longShotAccuracy: 50,
    midfieldRuns: 50, playerSpacing: 50, defenderFreedom: 50, midfielderFreedom: 50, forwardFreedom: 50,
    comeToBall: 50, freePlay: 50, sprintRate: 50,
    walkPace: 50, jogPace: 50, runPace: 50, sprintPace: 50,
    defenderDrop: 50, midfielderDrop: 50, forwardDrop: 50, possessionDropPace: 50,
    shortSupportDistance: 50, attackingWidth: 50,
    dribbleSpeed: 50, dribbleRunLength: 50, looseBallReach: 50, looseBallPace: 50,
    shortSupportPace: 50, pressCoverPlayers: 1,
    fullBackSupport: 50, centreBackStagger: 50, wingerTracking: 50, strikerTracking: 50, midfieldRoaming: 50,
    breakawayPress: 50, doublePress: 50, keeperRush: 50,
    supportPlayers: 3, lineAdvance: 50, boxRecovery: 50, movementReaction: 50,
  },
};

const number = (path, label, min, max, step, unit = '', newMatch = false) =>
  ({ path, label, min, max, step, unit, newMatch });
const range = (name, label, hint, ends) => ({ ...number('core.' + name, label, 0, 100, 1), hint, ends });
const select = (name, label, hint, options) => ({ path: 'core.' + name, label, options, hint });
const toggle = (name, label) => ({ path: 'core.' + name, label, toggle: true });
const conversionLimit = 150;

const CORE_GROUPS = [
  { title: 'Match pace', fields: [
    range('tempo', 'Engine pace', 'Controls how quickly players, passes, shots and restarts move.'),
    range('releaseSpeed', 'Ball release speed', 'Changes how long a player holds the ball before their next action.'),

  ] },
  { title: 'Passing', fields: [
    range('ballSpeed', 'Ball speed', 'Overall travel speed for passes, shots and loose balls.'),
    range('passSpeed', 'Pass speed', 'Changes the travel speed of short passes, long balls, through balls and crosses.', ['Slower', 'Faster']),
    range('passVariance', 'Pass variance', 'At 0 every pass type uses the same launch speed. Higher values exaggerate differences and vary individual passes.', ['Even speeds', 'More variation']),
    range('passRate', 'Pass frequency', 'How often players choose a pass. Set pieces still restart play at 0.'),
    range('passAccuracy', 'Pass accuracy', 'Changes how often a pass goes towards the intended target.'),
    range('forwardPassing', 'Forward passes', 'How often players look to advance towards the opposition goal.', ['Fewer', 'More']),
    range('crossFieldPassing', 'Cross-field passes', 'How often players transfer the ball across the pitch, including switches of play.', ['Fewer', 'More']),
    range('passLength', 'Pass length', 'Choose a preference for short combinations or long deliveries.', ['Short', 'Long']),
    range('throughBalls', 'Through balls', 'How often players pass into the space ahead of a runner.'),
    range('crossing', 'Crosses into the box', 'How often wide players cross into the penalty area during play.'),
  ] },
  { title: 'Attacking', fields: [
    range('dribbleRate', 'Dribble rate', 'How often players choose to carry the ball forward.'),
    range('dribbleEffectiveness', 'Dribble effectiveness', 'Tackle resistance and the chance of getting past a defender.'),
    range('dribbleSpeed', 'Dribble speed', 'How fast an outfielder moves while carrying the ball.'),
    range('dribbleRunLength', 'Dribble run length', 'How far ahead dribblers aim with each movement decision.'),
    range('shotSpeed', 'Shot speed', 'Changes how quickly shots and headers travel.'),
    range('shotRate', 'Shot rate', 'Ordinary shot and header frequency. At 0 only penalties can be taken.'),
    range('longShotFrequency', 'Long-shot frequency', 'How often players try shots from more than about 17 metres out.'),
    range('longShotAccuracy', 'Long-shot accuracy', 'How often shots from distance hit the target.'),
    range('clearChanceShots', 'Clear chance shots', 'Chance of shooting immediately when a clear opening appears. At 100 they always take the shot.'),
    { ...range('conversion', 'Shot conversion', 'At 0 the keeper saves every unblocked on-target effort. At 100 each scores. Penalties are separate.'), max: conversionLimit },
  ] },
  { title: 'Defensive shape', fields: [
    range('defensiveLine', 'Defensive line', 'How deep both sides set up out of possession.', ['Deeper', 'Higher']),
    range('defensiveWidth', 'Defensive width', 'How wide the defensive shape spreads across the pitch.', ['Narrow', 'Wide']),
    range('defensiveCompactness', 'Vertical compactness', 'How tightly the defending lines group together along the pitch.', ['Stretched', 'Compact']),
    range('marking', 'Marking tightness', 'How tightly nearby defenders without pressing duty cover passing options.', ['Hold shape', 'Mark closely']),
    range('markingReach', 'Marking reach', 'How far from their defensive position players look for a mark.', ['Nearby only', 'Wider search']),
    range('defensiveRecovery', 'Defensive recovery speed', 'How quickly players return to their defensive shape.', ['Slower', 'Faster']),
    number('movement.goalSideCover', 'Centre-back goal-side cover', 0, 1, 0.01, '×'),
    range('attackerTracking', 'Tracking back', 'How far midfielders and attackers drop when their team loses the ball.'),
  ] },
  { title: 'Pressing and challenges', fields: [
    range('pressRate', 'Press rate', 'Controls how readily one player closes down the ball. At 0 pressing is off.'),
    number('movement.pressRadius', 'Pressing radius', 0, 95, 0.5, 'm'),
    range('pressUrgency', 'Presser speed', 'How quickly the selected presser closes down, even when their line normally moves slowly.', ['Contain', 'Sprint']),
    range('breakawayPress', 'Breakaway pressure', 'How far from goal a clear run can trigger a second presser.'),
    range('doublePress', 'Double press', 'How readily a second player joins the press after turnovers or near the touchline.'),
    range('pressHeight', 'Pressing height', 'How far up the pitch the team engages the ball carrier.'),
    range('pressStepUp', 'Back line step-up', 'How far the back four step forward together when a teammate presses.'),
    range('pressSupport', 'Press support', 'How closely nearby teammates cover passing lanes beside the presser.'),
    { ...number('core.pressCoverPlayers', 'Press cover players', 0, 2, 1), count: true,
      hint: 'How many teammates cover passing lanes while one player presses.' },
    range('defenderPressing', 'Defender pressing', 'How readily a back-four player is selected to close down the ball. At 0 they hold the line.'),
    range('pressCommitment', 'Pressing commitment', 'How long the selected defender keeps pressing before another takes over.', ['Switch sooner', 'Stay with the presser']),
    range('counterPressWindow', 'Counter-press window', 'How long the Counter-press style keeps its extra reach after losing the ball.'),
    range('tackleRate', 'Tackle rate', 'How often physical challenges are attempted.'),
    number('duel.radius', 'Tackle reach', 0, 9, 0.05, 'm'),
    range('tackleSuccess', 'Tackle success', 'How often an attempted challenge wins the ball cleanly.'),
    range('foulFrequency', 'Foul frequency', 'How often a challenge results in a foul when fouls are enabled.'),
    range('interceptionRate', 'Interceptions', 'Changes how often a player cuts out a pass within reach.'),
    number('pass.interceptionRadius', 'Interception radius', 0, 8, 0.05, 'm'),
    range('shotBlocking', 'Shot blocking', 'How likely nearby defenders are to block shots they can reach.'),
    range('goalkeeping', 'Goalkeeper effectiveness', 'Changes saving, handling and shot-stopping together.'),
    range('keeperRush', 'Keeper rushes', 'How far the keeper comes out for loose balls and passes inside their penalty area.'),
  ] },
  { title: 'Player attribute impact', fields: [
    range('attributeImpact', 'All attributes', 'How strongly differences in player ratings affect movement and execution. At 0, rating differences have no effect.', ['Even ratings', 'Bigger differences']),
  ] },
  { title: 'Player movement', fields: [
    range('midfieldRuns', 'Midfield forward runs', 'How far midfielders push forward in possession to offer a pass or join the attack.', ['Hold position', 'Join attacks']),
    range('playerSpacing', 'Player spacing', 'How much room teammates leave between their movement targets.', ['Closer', 'More space']),
    range('walkPace', 'Walk speed', 'Pace for quiet repositioning, waiting for the ball and short adjustments.'),
    range('jogPace', 'Jog speed', 'Pace for ordinary off-ball support and keeping team shape.'),
    range('runPace', 'Run speed', 'Pace for receiving, covering space and carrying the ball.'),
    range('sprintPace', 'Sprint speed', 'Top pace for short bursts when pressing, recovering or running in behind.'),
    range('runningSpeed', 'Running speed', 'Changes player speed, including runs off the ball.', ['Slower', 'Faster']),
    range('defenderSpeed', 'Defender movement speed', 'Changes the top speed of centre-backs and full-backs on both teams.', ['Slower', 'Faster']),
    range('midfielderSpeed', 'Midfielder movement speed', 'Changes the top speed of central and wide midfielders on both teams.', ['Slower', 'Faster']),
    range('attackerSpeed', 'Attacker movement speed', 'Changes the top speed of strikers and forward wingers on both teams.', ['Slower', 'Faster']),
    range('acceleration', 'Acceleration', 'Changes how quickly players gain or lose speed.'),
    range('roleFreedom', 'Positional freedom', 'How far outfield players roam from their starting positions to find space.'),
    range('defenderFreedom', 'Defender freedom', 'How freely the back four can move out of their starting lanes.'),
    range('midfielderFreedom', 'Midfielder freedom', 'How widely midfielders can move to find space and offer support.'),
    range('forwardFreedom', 'Forward freedom', 'How freely strikers and attacking wingers move across the front line.'),
    range('comeToBall', 'Come to ball', 'How closely nearby teammates show for a short pass when their side has the ball.'),
    { ...number('core.supportPlayers', 'Passing support players', 0, 4, 1), count: true, hint: 'Maximum number of teammates who move to offer separate passing angles.' },
    range('lineAdvance', 'Back line advance', 'How far the back four creep up when there is no forward threat.'),
    range('boxRecovery', 'Box recovery speed', 'How quickly defenders sprint goal-side or close down a runner near the box.'),
    range('movementReaction', 'Movement reactions', 'How quickly players refresh their movement as play changes.'),
    range('freePlay', 'Play freely', 'How readily teammates leave their usual lanes to find space in possession.'),
    range('sprintRate', 'Sprint more', 'How often outfield players sprint to reach a movement target.'),
    range('looseBallReach', 'Loose-ball chase reach', 'How far away one outfielder per team will try to recover a loose ball.'),
    range('looseBallPace', 'Chaser speed', 'How quickly the selected player runs onto a loose ball.'),
    range('fullBackSupport', 'Full-back support', 'How far the ball-side full-back pushes forward as the other offers cover.'),
    range('centreBackStagger', 'Centre-back stagger', 'How distinctly one centre-back steps up and the other holds a deeper position.'),
    range('wingerTracking', 'Winger tracking', 'How far wide players recover towards midfield and their full-back without the ball.'),
    range('strikerTracking', 'Striker tracking', 'How far the striker drops to screen central passing lanes without the ball.'),
    range('midfieldRoaming', 'Midfield roaming', 'How freely central midfielders move across channels to offer passing angles.'),
  ] },
  { title: 'In possession', fields: [
    range('defenderDrop', 'Defenders drop', 'How far defenders sit deeper as their team keeps possession.'),
    range('midfielderDrop', 'Midfielders drop', 'How far midfielders drop to help build play.'),
    range('forwardDrop', 'Forwards drop', 'How far attackers come back to link play.'),
    range('possessionDropPace', 'Drop pace', 'How quickly players move back into deeper positions in possession.'),
    range('shortSupportDistance', 'Short support distance', 'How far short passing options stand from the ball carrier.'),
    range('shortSupportPace', 'Short support speed', 'How fast the selected teammate moves to offer a short pass.'),
    range('attackingWidth', 'Attacking width', 'How widely off-ball teammates spread in possession.'),
  ] },
];

const RULES_AND_STYLES = [
  select('passingStyle', 'Passing style', 'Changes the mix of short passes, long balls, through balls and crosses.', ['Mixed', 'Short build-up', 'Direct', 'Wide play']),
  toggle('offside', 'Offside'), toggle('fouls', 'Fouls'), toggle('aerialDuels', 'Aerial duels'),
];

function group(prefix, title, entries) {
  return { title, fields: entries.map(([key, ...values]) => number(prefix + '.' + key, ...values)) };
}

export const ADVANCED_TUNING = [
  group('clock', 'Match clock', [
    ['decision', 'Decision interval', 0.05, 12, 0.05, 's'],
    ['tick', 'Physics timestep', 0.05, 0.2, 0.05, 's', true],
    ['halfSeconds', 'Half length', 60, 7200, 60, 's', true],
  ]),
  group('movement', 'Movement and spacing', [
    ['activeRadius', 'Active zone radius', 1, 105, 0.5, 'm'],
    ['acceleration', 'Player acceleration', 0.1, 30, 0.1, 'm/s²'],
    ['keeperSpeed', 'Goalkeeper top speed', 0.2, 24, 0.1, 'm/s'],
    ['minimumSpeed', 'Outfielder speed floor', 0.2, 22, 0.1, 'm/s'],
    ['speedRange', 'Outfielder speed spread', 0, 20, 0.1, 'm/s'],
    ['shapePace', 'Formation movement pace', 0.01, 3, 0.01, '×'],
    ['spacingRadius', 'Player spacing radius', 0, 15, 0.1, 'm'],
    ['spacingPush', 'Spacing correction', 0, 4, 0.01, '×'],
    ['positioningError', 'Positioning error', 0, 24, 0.1, 'm'],
    ['shiftDepth', 'Shape shift lengthwise', 0, 2, 0.01, '×'],
    ['shiftWidth', 'Shape shift sideways', 0, 2, 0.01, '×'],
    ['openVariation', 'Off-ball movement variation', 0, 30, 0.1, 'm'],
    ['dribblePace', 'Dribbling pace', 0.01, 3, 0.01, '×'],
    ['dribbleAdvance', 'Dribble target distance', 0.1, 25, 0.1, 'm'],
    ['trackingDepth', 'Maximum tracking-back depth', 0, 70, 0.5, 'm'],
    ['roamingRadius', 'Support roaming radius', 0, 48, 0.5, 'm'],
    ['zoneLengthBonus', 'Roaming zone length bonus', 0, 60, 0.5, 'm'],
    ['zoneWidthBonus', 'Roaming zone width bonus', 0, 50, 0.5, 'm'],
    ['supportRadius', 'Support radius', 0, 80, 0.5, 'm'],
  ]),
  group('possession', 'Possession and dribbling', [
    ['decisionDelay', 'Outfield control delay', 0, 16, 0.05, 's'],
    ['keeperDelay', 'Keeper release delay', 0, 25, 0.05, 's'],
    ['carrySeconds', 'Minimum carry time', 0, 18, 0.05, 's'],
    ['maxHold', 'Maximum hold time', 0.1, 50, 0.1, 's'],
    ['assistWindow', 'Assist window', 0, 60, 0.5, 's'],
  ]),
  group('pass', 'Pass selection and range', [
    ['returnLimit', 'Consecutive return passes', 0, 2, 1],
    ['minDistance', 'Minimum pass distance', 0, 28, 0.1, 'm'],
    ['shortDistance', 'Short pass range', 1, 75, 0.5, 'm'],
    ['longDistance', 'Maximum pass range', 2, 125, 0.5, 'm'],
    ['minimumLong', 'Minimum long pass distance', 1, 90, 0.5, 'm'],
    ['throughDistance', 'Through ball range', 1, 125, 0.5, 'm'],
    ['crossStart', 'Crossing zone start', 5, 104.5, 0.5, 'm'],
    ['crossWidth', 'Crossing width from centre', 0, 34, 0.5, 'm'],
    ['runThreshold', 'Through ball run threshold', 0, 18, 0.05, 'm/s'],
    ['leadMax', 'Maximum through ball lead', 0, 10, 0.05, 's'],
    ['forwardWeight', 'Forward pass preference', 0, 0.45, 0.001],
    ['spaceWeight', 'Open receiver preference', 0, 0.7, 0.001],
    ['shortPreference', 'Short pass weight', 0, 8, 0.01],
    ['longPreference', 'Long pass weight', 0, 1.25, 0.001],
    ['longSkillPreference', 'Long pass skill weighting', 0, 0.01, 0.00001],
    ['throughPreference', 'Through ball weight', 0, 5, 0.01],
    ['obstructedThroughPreference', 'Through ball weight under pressure', 0, 5, 0.01],
    ['crossPreference', 'Cross weight', 0, 5, 0.01],
  ]),
  group('pass', 'Delivery and control', [
    ['shortSpeed', 'Short pass speed', 0.5, 75, 0.1, 'm/s'],
    ['longSpeed', 'Long pass speed', 0.5, 90, 0.1, 'm/s'],
    ['throughSpeed', 'Through ball speed', 0.5, 90, 0.1, 'm/s'],
    ['crossSpeed', 'Cross speed', 0.5, 90, 0.1, 'm/s'],
    ['technicalSpeed', 'Pass skill speed bonus', 0, 30, 0.1, 'm/s'],
    ['shortAccuracy', 'Short pass base accuracy', 0, 1, 0.01],
    ['longAccuracy', 'Long pass base accuracy', 0, 1, 0.01],
    ['throughAccuracy', 'Through ball base accuracy', 0, 1, 0.01],
    ['crossAccuracy', 'Cross base accuracy', 0, 1, 0.01],
    ['skillAccuracy', 'Pass skill effect', 0, 1, 0.01],
    ['pressureAccuracy', 'Accuracy penalty under pressure', 0, 1, 0.01],
    ['longHeight', 'Long pass height', 0, 20, 0.05, 'm'],
    ['crossHeight', 'Cross height', 0, 20, 0.05, 'm'],
    ['throwHeight', 'Throw-in height', 0, 10, 0.05, 'm'],
    ['receiveRadius', 'Intended receiver radius', 0.05, 7, 0.05, 'm'],
    ['collectRadius', 'Loose ball collection radius', 0.05, 7, 0.05, 'm'],
    ['keeperCollectRadius', 'Keeper collection radius', 0.05, 8, 0.05, 'm'],
    ['airControlHeight', 'Maximum control height', 0, 5, 0.05, 'm'],
    ['groundFriction', 'Loose ball deceleration', 0.1, 24, 0.1, 'm/s²'],
    ['looseTimeout', 'Loose ball recovery delay', 0.1, 30, 0.1, 's'],
    ['rescueDistance', 'Loose ball recovery distance', 0.5, 50, 0.5, 'm'],
    ['loosePickupDelay', 'Loose ball pickup delay', 0, 8, 0.05, 's'],
  ]),
  group('pass', 'Interceptions and aerial play', [
    ['interceptionHeight', 'Interception height limit', 0, 6, 0.05, 'm'],
    ['interceptionMin', 'Base interception chance', 0, 1, 0.005],
    ['interceptionRange', 'Interception skill effect', 0, 1, 0.01],
    ['contestRadius', 'Aerial contest radius', 0, 10, 0.05, 'm'],
    ['contestHeight', 'Aerial contest height', 0, 9, 0.05, 'm'],
    ['duelScale', 'Aerial duel randomness', 0.1, 200, 0.1],
    ['aerialProximityWeight', 'Aerial proximity weighting', 0, 80, 0.5],
    ['aerialHeader', 'Header attempt chance', 0, 1, 0.01],
  ]),
  group('duel', 'Tackles and fouls', [
    ['cooldown', 'Tackle cooldown', 0, 20, 0.1, 's'],
    ['bypassCooldown', 'Dribble bypass cooldown', 0, 20, 0.1, 's'],
    ['protectionSeconds', 'Control before tackling', 0, 10, 0.05, 's'],
    ['encounterBase', 'Base challenge chance', 0, 1, 0.01],
    ['encounterPressure', 'Defensive skill effect', 0, 1, 0.01],
    ['boxCaution', 'Challenge frequency in the box', 0, 1, 0.01, '×'],
    ['boxFoulScale', 'Box foul risk', 0, 1.2, 0.01, '×'],
    ['strengthEffect', 'Strength effect', 0, 0.025, 0.0001],
    ['positioningEffect', 'Positioning effect', 0, 0.025, 0.0001],
    ['dribblingEffect', 'Dribbling effect', 0, 0.025, 0.0001],
    ['bypassChance', 'Dribble bypass chance', 0, 1, 0.01],
    ['winMin', 'Base tackle success', 0, 1, 0.01],
    ['winRange', 'Tackle skill effect', 0, 1, 0.01],
    ['foulMax', 'Base foul chance', 0, 1, 0.01],
    ['foulRange', 'Tackle skill foul reduction', 0, 1, 0.01],
    ['looseChance', 'Loose ball chance after tackle', 0, 1, 0.01],
  ]),
  group('shot', 'Clear chances', [
    ['clearRange', 'Clear chance range', 1, 55, 0.5, 'm'],
    ['clearAngle', 'Minimum view of goal', 0.01, 3.14, 0.01, 'rad'],
    ['clearPressure', 'Space required from defenders', 0, 10, 0.05, 'm'],
    ['clearLane', 'Required shooting lane clearance', 0.05, 6, 0.05, 'm'],
    ['clearControl', 'Time to shoot after receiving', 0, 7, 0.05, 's'],
  ]),
  group('shot', 'Shooting and goalkeeping', [
    ['closeRange', 'Close-range threshold', 0.5, 60, 0.5, 'm'],
    ['baseRange', 'Base shooting range', 0.5, 80, 0.5, 'm'],
    ['extraRange', 'Long-shot skill range bonus', 0, 80, 0.5, 'm'],
    ['headerRange', 'Heading range', 0, 60, 0.5, 'm'],
    ['baseWeight', 'Base shot weight', 0, 5, 0.005],
    ['boxWeight', 'Box shot weight', 0, 6, 0.01],
    ['closeWeight', 'Close shot weight', 0, 8, 0.01],
    ['distanceWeight', 'Distance shot weight', 0, 4, 0.005],
    ['speed', 'Shot speed', 0.5, 100, 0.5, 'm/s'],
    ['penaltyQuality', 'Base penalty quality', 0, 1, 0.01],
    ['blockRadius', 'Shot blocking radius', 0, 8, 0.01, 'm'],
    ['blockDistance', 'Maximum block distance', 0, 65, 0.5, 'm'],
    ['blockBase', 'Base block chance', 0, 1, 0.01],
    ['blockSkill', 'Block skill effect', 0, 1, 0.01],
    ['confidenceEffect', 'Keeper confidence effect', 0, 1, 0.005],
    ['catchBase', 'Base catch chance', 0, 1, 0.01],
    ['catchSkill', 'Catch skill effect', 0, 1, 0.01],
    ['cornerShare', 'Parries tipped behind', 0, 1, 0.01],
    ['qualityExponent', 'Conversion quality curve', 0.05, 15, 0.05],
    ['goalSkill', 'Shot quality conversion effect', 0, 5, 0.01],
    ['savingEffect', 'Keeper saving effect', 0, 1, 0.005],
    ['conversionScale', 'Base goal conversion', 0, 4, 0.01, '×'],
    ['accuracyBase', 'Base shot accuracy', 0, 1, 0.01],
    ['accuracySkill', 'Shot quality accuracy effect', 0, 1, 0.01],
    ['skillQuality', 'Finishing skill effect', 0, 1, 0.01],
    ['distanceQuality', 'Distance quality effect', 0, 1, 0.01],
    ['angleQuality', 'Angle quality effect', 0, 1, 0.01],
    ['pressureQuality', 'Pressure quality penalty', 0, 1, 0.01],
    ['headerQualityPenalty', 'Header quality penalty', 0, 1, 0.01],
    ['typicalKeeper.saving', 'xG reference keeper saving', 1, 100, 1],
    ['typicalKeeper.confidence', 'xG reference keeper confidence', 1, 100, 1],
  ]),
  group('restart', 'Stoppages and restarts', [
    ['kickoff', 'Kick-off delay', 0, 60, 0.5, 's'],
    ['throw', 'Throw-in delay', 0, 60, 0.5, 's'],
    ['corner', 'Corner delay', 0, 60, 0.5, 's'],
    ['goalKick', 'Goal kick delay', 0, 60, 0.5, 's'],
    ['freeKick', 'Free kick delay', 0, 60, 0.5, 's'],
    ['penalty', 'Penalty delay', 0, 60, 0.5, 's'],
    ['maximumWait', 'Additional time for the taker', 0, 70, 0.5, 's'],
  ]),
  group('confidence', 'Keeper confidence after a match', [
    ['win', 'Win adjustment', -30, 30, 0.5],
    ['loss', 'Loss adjustment', -30, 30, 0.5],
    ['cleanSheet', 'Clean sheet bonus', 0, 25, 0.5],
    ['saveEffect', 'Bonus per save', 0, 12, 0.1],
    ['goalsEffect', 'Penalty per goal conceded', 0, 25, 0.1],
    ['drift', 'Recovery towards base confidence', 0, 1, 0.01],
    ['maxChange', 'Maximum change per match', 0, 35, 0.5],
  ]),
  ...Object.keys(MENTALITIES).map(mentality => group('mentalities.' + mentality, mentality + ' mentality', [
    ['depth', 'Team depth', -35, 35, 0.5, 'm'],
    ['pressers', 'Willingness to press', 0, 10, 1],
    ['runs', 'Forward run support', 0, 5, 0.01, '×'],
    ['risk', 'Passing risk', 0, 6, 0.01, '×'],
    ['attack', 'Attacking intent', 0, 6, 0.01, '×'],
  ])),
];

export const ALL_SLIDER_GROUPS = [
  ...CORE_GROUPS,
  { title: 'Rules and styles', fields: RULES_AND_STYLES },
  ...ADVANCED_TUNING,
];

const allFields = new Map(ALL_SLIDER_GROUPS.flatMap(group => group.fields)
  .map(field => [field.path, field]));

const visibleGroup = (title, names) => ({
  title, fields: names.map(name => allFields.get(name.includes('.') ? name : 'core.' + name)),
});
export const SLIDER_GROUPS = [
  visibleGroup('Attacking', ['shotRate', 'longShotFrequency', 'longShotAccuracy', 'shot.clearRange', 'conversion', 'shotSpeed', 'dribbleRate', 'dribbleSpeed', 'dribbleRunLength', 'dribbleEffectiveness']),
  visibleGroup('In possession', ['defenderDrop', 'midfielderDrop', 'forwardDrop', 'possessionDropPace',
    'comeToBall', 'supportPlayers', 'shortSupportDistance', 'shortSupportPace', 'attackingWidth', 'freePlay']),
  visibleGroup('Shape and space', ['defensiveLine', 'defensiveWidth', 'defensiveCompactness', 'playerSpacing',
    'defenderFreedom', 'midfielderFreedom', 'forwardFreedom', 'fullBackSupport', 'centreBackStagger',
    'midfieldRoaming', 'midfieldRuns', 'attackerTracking', 'wingerTracking', 'strikerTracking', 'lineAdvance']),
  visibleGroup('Pressing', ['pressRate', 'pressHeight', 'movement.pressRadius', 'pressUrgency', 'pressCommitment',
    'defenderPressing', 'pressStepUp', 'pressSupport', 'pressCoverPlayers', 'doublePress', 'breakawayPress']),
  visibleGroup('Loose balls', ['looseBallReach', 'looseBallPace']),
  visibleGroup('Pace and movement', ['tempo', 'releaseSpeed', 'runningSpeed', 'defenderSpeed',
    'midfielderSpeed', 'attackerSpeed', 'sprintRate', 'acceleration', 'movementReaction', 'attributeImpact',
    'walkPace', 'jogPace', 'runPace', 'sprintPace']),
  visibleGroup('Passing', ['ballSpeed', 'passSpeed', 'passVariance', 'passRate', 'passAccuracy', 'forwardPassing',
    'crossFieldPassing', 'passLength', 'throughBalls', 'crossing']),
  visibleGroup('Defending', ['marking', 'boxRecovery', 'defensiveRecovery', 'tackleRate', 'tackleSuccess', 'duel.boxCaution',
    'interceptionRate', 'shotBlocking', 'duel.boxFoulScale']),
  visibleGroup('Goalkeepers', ['goalkeeping', 'movement.keeperSpeed', 'keeperRush']),
];

// These labelled controls are the supported tuning surface. The 150+ lower-level
// constants remain internal balance data and are not accepted as user settings.
const fields = new Map(SLIDER_GROUPS.flatMap(group => group.fields)
  .map(field => [field.path, field]));

function get(root, path) {
  return path.split('.').reduce((current, key) => current[key], root);
}

export function tuningValue(profile, path) {
  return profile[path] ?? get(base, path);
}

export function snapTuningNumber(field, value) {
  const bounded = clamp(value, field.min, field.max);
  const defaultValue = get(base, field.path);
  if (bounded === field.min || bounded === field.max || bounded === defaultValue) return bounded;
  const rounded = Math.round(bounded / field.step) * field.step;
  return clamp(Number(rounded.toFixed(8)), field.min, field.max);
}

function normaliseWithSchema(profile, schema) {
  const clean = {};
  for (const [path, value] of Object.entries(profile ?? {})) {
    const field = schema.get(path);
    if (!field) continue;
    let accepted;
    if (field.options && field.options.includes(value)) accepted = value;
    if (field.toggle && typeof value === 'boolean') accepted = value;
    if (Number.isFinite(field.min) && Number.isFinite(value)) {
      accepted = snapTuningNumber(field, value);
    }
    if (accepted !== undefined && accepted !== get(base, path)) clean[path] = accepted;
  }
  return clean;
}

export function normaliseTuning(profile = {}) {
  return normaliseWithSchema(profile, fields);
}

// Runtime scenarios can still exercise internal mechanics without exposing those
// parameters in the user-facing tuner or its import/export format.
export function normaliseEngineProfile(profile = {}) {
  return normaliseWithSchema(profile, allFields);
}

export function sameTuningProfile(first, second) {
  const keys = Object.keys(first);
  return keys.length === Object.keys(second).length && keys.every(key => first[key] === second[key]);
}

const timing = [...allFields.values()].filter(field => field.newMatch);
export function keepMatchTiming(profile, startProfile) {
  const result = { ...profile };
  for (const { path } of timing) {
    if (Object.hasOwn(startProfile, path)) result[path] = startProfile[path];
    else delete result[path];
  }
  return result;
}

const passingStyles = {
  Mixed: { short: 1, long: 1, through: 1, cross: 1 },
  'Short build-up': { short: 1.8, long: 0.38, through: 0.65, cross: 0.7 },
  Direct: { short: 0.65, long: 1.85, through: 1.55, cross: 0.85 },
  'Wide play': { short: 0.9, long: 1.2, through: 0.62, cross: 2.3 },
};

// Keep the starting balance as an explicit anchor, with usable extremes on either side.
function anchored(value, anchor, low, centre, high) {
  return value <= anchor
    ? mix(low, centre, value / anchor)
    : mix(centre, high, (value - anchor) / (100 - anchor));
}

export function effectiveRating(settings, attribute, rating) {
  const impact = settings.attributeImpact[attribute];
  if (impact === 1) return rating;
  const reference = referenceRatings[attribute];
  // Keep elite ratings distinct instead of clipping several cards to 100.
  // Revision five retains the original curve below its upper knee.
  if(settings.ratingCurve===2 && impact>1 && reference<100){
    const knee=Math.max(reference,Math.min(88,reference+(100-reference)*.7/impact));
    if(rating>knee){
      const at=reference+(knee-reference)*impact;
      return clamp(at+(100-at)*(rating-knee)/(100-knee),1,100);
    }
  }
  return clamp(reference + (rating - reference) * impact, 1, 100);
}

export function effectiveAttributes(settings, attrs) {
  return Object.fromEntries(Object.entries(attrs).map(([attribute, rating]) =>
    [attribute, effectiveRating(settings, attribute, rating)]));
}

function applyTempo(settings) {
  const { clock, core, duel, movement, pass, possession, restart, shot } = settings;
  const scale = (low, normal, high) => anchored(core.tempo, base.core.tempo, low, normal, high);
  const cadence = scale(0.11, 0.6984, 12);
  const ballSpeed = anchored(core.ballSpeed, 50, 0.25, 1, 3);
  const delivery = ballSpeed * scale(0.10, 0.6984, 5.7) * anchored(core.passSpeed, 50, 0.1, 1, 3.5);
  const running = scale(0.16, 1, 2.6) * anchored(core.runningSpeed, 50, 0.20, 1, 2.15);
  const looseSpeed = ballSpeed * scale(0.14, 1, 3.7);

  clock.decision /= cadence;
  const release = cadence * anchored(core.releaseSpeed, 50, 0.18, 1, 4.5);
  possession.decisionDelay /= release;
  possession.keeperDelay /= release;
  possession.carrySeconds /= release;
  possession.maxHold = Math.max(possession.maxHold / release, possession.decisionDelay, possession.keeperDelay);

  for (const key of ['shortSpeed', 'longSpeed', 'throughSpeed', 'crossSpeed', 'technicalSpeed']) {
    pass[key] *= delivery;
  }
  movement.minimumSpeed *= running;
  movement.speedRange *= running;
  movement.keeperSpeed *= running;
  movement.lineSpeed = {
    defence: anchored(core.defenderSpeed, 50, 0.14, 1, 2.8),
    midfield: anchored(core.midfielderSpeed, 50, 0.14, 1, 2.8),
    attack: anchored(core.attackerSpeed, 50, 0.14, 1, 2.8),
  };
  movement.acceleration *= scale(0.22, 1, 4.5) * anchored(core.acceleration, 50, 0.12, 1, 4);

  const reaction = scale(0.20, 1, 5.8);
  duel.protectionSeconds /= reaction;
  shot.clearControl /= reaction;
  pass.delivery = delivery / 0.6984;
  shot.delivery = ballSpeed * scale(0.16, 1, 3.8) * anchored(core.shotSpeed, 50, 0.12, 1, 3.2);
  pass.looseSpeed = looseSpeed;
  pass.groundFriction *= looseSpeed ** 2;
  pass.looseTimeout /= reaction;
  pass.loosePickupDelay /= reaction;

  const restartPace = scale(0.18, 1, 5.5);
  for (const key of Object.keys(restart)) restart[key] /= restartPace;
}

export function engineSettings(profile) {
  const settings = structuredClone(base);
  for (const [path, value] of Object.entries(profile)) {
    const dot = path.lastIndexOf('.');
    get(settings, path.slice(0, dot))[path.slice(dot + 1)] = value;
  }
  applyTempo(settings);
  const { core, duel, movement, pass, shot } = settings;
  const playerImpact = anchored(core.attributeImpact, 50, 0, 1, 2.5);
  settings.attributeImpact = Object.fromEntries(attributeControls.map(([key]) => [key, playerImpact]));
  const dribbling = core.dribbleEffectiveness;
  movement.dribblePace *= anchored(core.dribbleSpeed, 50, 0.20, 0.868, 2.8);
  movement.dribbleAdvance *= anchored(core.dribbleRunLength, 50, 0.28, 1, 2.7);
  duel.bypassChance *= anchored(dribbling, base.core.dribbleEffectiveness, 0, 0.52, 1.95);
  duel.bypassCooldown *= anchored(dribbling, base.core.dribbleEffectiveness, 0.07, 0.65, 1.55);
  duel.dribbleResistance = anchored(dribbling, base.core.dribbleEffectiveness, -0.24, -0.044, 0.14);

  const challenge = anchored(core.tackleRate, base.core.tackleRate, 0, 1, 4.2);
  duel.encounterBase *= challenge;
  duel.encounterPressure *= challenge;
  duel.cooldown *= anchored(core.tackleRate, base.core.tackleRate, 3, 1, 0.14);
  duel.tackleSuccess = anchored(core.tackleRate, base.core.tackleRate, 0, 1, 4.5) *
    anchored(core.tackleSuccess, 50, 0, 1, 8);
  duel.foulFrequency = anchored(core.foulFrequency, 50, 0, 1, 6);

  pass.speedReference = (pass.shortSpeed + pass.longSpeed + pass.throughSpeed + pass.crossSpeed) / 4 +
    pass.technicalSpeed * 0.75 + 28 * 0.05 * pass.delivery;
  pass.speedSpread = anchored(core.passVariance, 50, 0, 1, 2.8);
  pass.speedJitter = Math.max(0, (core.passVariance - 50) / 50) * 0.32;
  pass.accuracyAdjustment = anchored(core.passAccuracy, 50, -0.82, 0, 0.48);
  pass.interceptionRate = anchored(core.interceptionRate, 50, 0, 1, 7);
  shot.keeperStrength = anchored(core.goalkeeping, 50, 0, 1, 2.3);
  shot.catchAdjustment = anchored(core.goalkeeping, 50, -0.76, 0, 0.82);
  shot.blockFrequency = anchored(core.shotBlocking, 50, 0, 1, 5);
  shot.longFrequency = anchored(core.longShotFrequency, 50, 0.02, 1, 3.8);
  shot.longAccuracy = anchored(core.longShotAccuracy, 50, 0.1, 1, 1.65);
  shot.stoppingAdjustment = anchored(core.goalkeeping, 50, -0.90, 0, 0.94);
  const extraConversion = Math.max(0, core.conversion - 100) / (conversionLimit - 100);
  shot.conversionCap = mix(0.985, 1, extraConversion);
  settings.actionWeights = {
    pass: anchored(core.passRate, 50, 0, 1, 10),
    dribble: anchored(core.dribbleRate, base.core.dribbleRate, 0, 0.86, 30),
    shot: anchored(core.shotRate, base.core.shotRate, 0, 1, 25),
    conversion: anchored(Math.min(core.conversion, 100), base.core.conversion, 0, 1, 24) +
      mix(0, 16, extraConversion),
  };
  movement.pressRadius *= anchored(core.pressRate, base.core.pressRate, 0, 1, 4.5);
  movement.pressPace = anchored(core.pressUrgency, 50, 0.30, 1.1, 1.92);
  movement.pressSpeedFloor = anchored(core.pressUrgency, 50, 0, 0.43, 0.80);
  movement.breakawayRange = anchored(core.breakawayPress, 50, 0, 22, 34);
  movement.doublePressReach = anchored(core.doublePress, 50, 0, 12, 23);
  movement.doublePressWindow = anchored(core.doublePress, 50, 0, 3.5, 9);
  movement.doublePressWidth = anchored(core.doublePress, 50, 0, 12, 28);
  movement.keeperRushRange = anchored(core.keeperRush, 50, 0, 13, 16.5);
  movement.pressCommitment = anchored(core.pressCommitment, 50, 0, 2.3, 16);
  movement.pressHeight = anchored(core.pressHeight, 50, 32, 85, 105);
  movement.pressStepUp = anchored(core.pressStepUp, 50, 0, 5, 17);
  movement.pressSupport = anchored(core.pressSupport, 50, 0, 0.34, 0.92);
  movement.pressCoverPlayers = core.pressCoverPlayers;
  movement.defenderPressBias = anchored(core.defenderPressing, 50, -12, 0, 16);
  movement.counterPressWindow = anchored(core.counterPressWindow, 50, 0, 5, 20);
  movement.defensiveLine = anchored(core.defensiveLine, 50, -16, 0, 16);
  movement.defensiveWidth = anchored(core.defensiveWidth, 50, 0.35, 1, 1.45);
  movement.defensiveCompactness = anchored(core.defensiveCompactness, 50, 1.35, 1, 0.42);
  movement.marking = anchored(core.marking, 50, 0, 1, 2.8);
  movement.markingReach = anchored(core.markingReach, 50, 0, 13, 38);
  movement.defensiveRecovery = anchored(core.defensiveRecovery, 50, 0.18, 1, 2.65);
  movement.midfieldRunDistance = anchored(core.midfieldRuns, 50, 0, 14, 28);
  movement.fullBackSupport = anchored(core.fullBackSupport, 50, 0, 29, 47);
  movement.lineAdvance = anchored(core.lineAdvance, 50, 0, 7, 18);
  movement.boxRecovery = anchored(core.boxRecovery, 50, 0, 0.72, 1.4);
  movement.reactionInterval = anchored(core.movementReaction, 50, 2.8, 0.46, 0.13);
  movement.supportPlayers = core.supportPlayers;
  movement.centreBackStagger = anchored(core.centreBackStagger, 50, 0, 8, 20);
  movement.wingerTracking = anchored(core.wingerTracking, 50, 0, 15, 34);
  movement.strikerTracking = anchored(core.strikerTracking, 50, 0, 4, 19);
  movement.midfieldRoaming = anchored(core.midfieldRoaming, 50, 0, 9, 21);
  movement.comeToBall = anchored(core.comeToBall, 50, 0, 0.42, 0.92);
  movement.freePlay = anchored(core.freePlay, 50, 0, 1, 1.85);
  movement.possessionDrop = {
    defence: anchored(core.defenderDrop, 50, 0, 2.5, 19),
    midfield: anchored(core.midfielderDrop, 50, 0, 3.5, 25),
    attack: anchored(core.forwardDrop, 50, 0, 4.5, 32),
  };
  movement.possessionDropPace = anchored(core.possessionDropPace, 50, 0.45, 1, 2.05);
  movement.shortSupportDistance = anchored(core.shortSupportDistance, 50, 0.5, 1, 1.75);
  movement.shortSupportPace = anchored(core.shortSupportPace, 50, 0.4, 1, 2.4);
  movement.looseBallReach = anchored(core.looseBallReach, 50, 6, 22, 38);
  movement.looseBallPace = anchored(core.looseBallPace, 50, 0.48, 1.38, 2.4);
  movement.chaseSpeedFloor = anchored(core.looseBallPace, 50, 0, 0.48, 0.86);
  movement.attackingWidth = anchored(core.attackingWidth, 50, 0.44, 1, 1.48);
  movement.gaitScale = {
    walk: anchored(core.walkPace, 50, 0.25, 1, 1.85),
    jog: anchored(core.jogPace, 50, 0.25, 1, 1.85),
    run: anchored(core.runPace, 50, 0.25, 1, 1.7),
    sprint: anchored(core.sprintPace, 50, 0.25, 1, 1.65),
  };
  movement.sprint = core.sprintRate === 0 ? null : {
    minDistance: anchored(core.sprintRate, 50, 30, 15, 6),
    restSeconds: anchored(core.sprintRate, 50, 35, 16, 3.6),
  };
  movement.spacingRadius *= anchored(core.playerSpacing, 50, 0.28, 1, 2.15);
  const savedFreedom = anchored(core.roleFreedom, base.core.roleFreedom, 0, 0.74, 2.85);
  movement.lineFreedom = {
    defence: anchored(core.defenderFreedom, 50, 0, savedFreedom * 1.32, 4.4),
    midfield: anchored(core.midfielderFreedom, 50, 0, savedFreedom * 1.18, 4.4),
    attack: anchored(core.forwardFreedom, 50, 0, savedFreedom * 1.24, 4.4),
  };
  movement.attackerTracking = anchored(core.attackerTracking, base.core.attackerTracking, 0, 0.76, 2.35);
  settings.passStyle = passingStyles[core.passingStyle];
  settings.passBias = {
    forward: anchored(core.forwardPassing, 50, 0.035, 1, 18),
    crossField: anchored(core.crossFieldPassing, 50, 0.035, 1, 22),
    short: anchored(core.passLength, 50, 7, 1, 0.045),
    long: anchored(core.passLength, 50, 0.025, 1, 20),
    through: anchored(core.throughBalls, 50, 0, 1, 18),
    cross: anchored(core.crossing, 50, 0, 1, 18),
  };
  return settings;
}
