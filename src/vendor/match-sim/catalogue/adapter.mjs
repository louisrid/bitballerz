import { FORMATIONS, createScheduledMatch, simulateToResult } from '../integration/index.mjs';

// Pure adapter usable by the browser and Node. Pass the parsed catalogue JSON.
export function makeClub(catalogue, clubId) {
  const club = catalogue.clubs.find(c => c.id === clubId);
  if (!club) throw new Error(`Unknown club ${clubId}`);
  const lineup = club.players.filter(p => p.squadRole === 'starter');
  if (lineup.length !== 11) throw new Error(`Invalid starter count for ${clubId}`);
  const remaining = [...lineup];
  const players = FORMATIONS[club.formation].map(([role]) => {
    const index = remaining.findIndex(p => p.position === role);
    if (index < 0) throw new Error(`Missing ${role} for ${clubId}`);
    const [p] = remaining.splice(index, 1);
    return { id:p.id, name:p.name, role, number:p.number, attributes: {...p.attributes} };
  });
  return { id:club.id, name:club.name, formation:club.formation, mentality:'Balanced', players };
}
export function makeFixture(catalogue, homeId, awayId, slot, seed) {
  if (homeId === awayId) throw new Error('A fixture needs two distinct clubs');
  return { slot, seed, teams:[makeClub(catalogue,homeId),makeClub(catalogue,awayId)] };
}
export function playFixture(fixture) {
  return simulateToResult(createScheduledMatch(fixture));
}
