const keys = [
  'goals', 'assists', 'shots', 'clearShots', 'onTarget', 'passes', 'completed', 'crosses', 'forwardPasses', 'crossFieldPasses', 'shortPasses', 'longPasses',
  'dribbles', 'tackles', 'interceptions', 'saves', 'corners', 'fouls', 'offsides', 'xg',
];
const blank = () => Object.fromEntries(keys.map(key => [key, 0]));

export function createStatistics(playerCount) {
  return {
    teams: [blank(), blank()],
    players: Array.from({ length: playerCount }, blank),
    liveTicks: [0, 0],
  };
}

export function addEvent(stats, event) {
  const add = (key, amount = 1, player = event.player) => {
    stats.teams[event.team][key] += amount;
    if (player != null) stats.players[player][key] += amount;
  };
  switch (event.kind) {
    case 'possessionTime': stats.liveTicks[event.team] += event.ticks; break;
    case 'pass':
      add('passes');
      if (event.action === 'cross') add('crosses');
      if (event.action === 'short') add('shortPasses');
      if (event.action === 'long') add('longPasses');
      if (event.forward) add('forwardPasses');
      if (event.crossField) add('crossFieldPasses');
      break;
    case 'passComplete': add('completed'); break;
    case 'shot':
      add('shots');
      if (event.clearChance) add('clearShots');
      add('xg', event.xg);
      break;
    case 'onTarget': add('onTarget'); break;
    case 'goal':
      add('goals');
      if (event.assist != null) add('assists', 1, event.assist);
      break;
    case 'save': add('saves'); break;
    case 'dribble': add('dribbles'); break;
    case 'tackle': add('tackles'); break;
    case 'interception': add('interceptions'); break;
    case 'foul': add('fouls'); break;
    case 'offside': add('offsides'); break;
    case 'corner': add('corners'); break;
  }
}

export function nextConfidence(match) {
  const { confidence } = match.settings;
  return match.teams.map(team => {
    const keeper = team.players[0];
    const stats = match.stats.teams[team.id];
    const conceded = match.stats.teams[1 - team.id].goals;
    const result = stats.goals > conceded ? confidence.win : stats.goals < conceded ? confidence.loss : 0;
    const performance = stats.saves * confidence.saveEffect - conceded * confidence.goalsEffect +
      (conceded === 0 ? confidence.cleanSheet : 0);
    const recovery = (keeper.attrs.baseConfidence - keeper.currentConfidence) * confidence.drift;
    const change = Math.min(confidence.maxChange, Math.max(-confidence.maxChange, result + performance + recovery));
    return Math.max(1, Math.min(100, Math.round(keeper.currentConfidence + change)));
  });
}
