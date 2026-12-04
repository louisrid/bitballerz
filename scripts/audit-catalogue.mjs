import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { createScheduledMatch, FORMATIONS, KEEPER_ATTRIBUTES, OUTFIELD_ATTRIBUTES, simulateToResult } from '../src/vendor/match-sim/integration/index.mjs';
import { makeClub } from '../src/vendor/match-sim/catalogue/adapter.mjs';
import { bestLineup } from '../src/squad-tools.mjs';
import { hash32 } from '../src/preview-fixtures.mjs';

const catalogue = JSON.parse(gunzipSync(readFileSync(new URL('../src/vendor/match-sim/catalogue/catalogue.json.gz', import.meta.url))));
const slot = Date.UTC(2026,11,5) / 180000;

function auditClub(club) {
  const base = makeClub(catalogue, club.id);
  const opposition = catalogue.clubs.filter(other => other.division === club.division && other.id !== club.id);
  const away = makeClub(catalogue, opposition[hash32(club.id) % opposition.length].id);
  const byId = new Map(club.players.map(player => [player.id, player]));
  const remaining = new Set(byId.keys());
  const totals = { played: 0, goals: 0, assists: 0, tackles: 0, saves: 0 };
  const rejected = [];
  let players = base.players;
  for (let run = 0; remaining.size; run++) {
    const fixture = { slot: slot + run, seed: hash32(`${club.id}:${run}`), teams: [{...base, players}, away] };
    const match = createScheduledMatch(fixture);
    const result = simulateToResult(match);
    for (const [i, p] of players.entries()) {
      const keys = p.role === 'GK' ? KEEPER_ATTRIBUTES : OUTFIELD_ATTRIBUTES;
      assert.deepEqual(Object.keys(p.attributes).sort(), keys.map(([key])=>key).sort(), p.id);
      assert(result.statistics.players[i]);
      for (const key of ['goals','assists','tackles','saves']) {
        const n = result.statistics.players[i][key];
        assert(Number.isFinite(n) && n >= 0, `${p.id} ${key}`);
        totals[key] += n;
      }
      remaining.delete(p.id);
    }
    totals.played++;
    if (!remaining.size) break;

    const priority = club.players.map(p => ({...p, ovr: remaining.has(p.id) ? 100 : 1}));
    for (const formation of Object.keys(FORMATIONS)) {
      const roles = FORMATIONS[formation].map(([role]) => role);
      const ids = bestLineup(priority, roles);
      if (!ids?.some(id => remaining.has(id))) continue;
      players = ids.map((id, i) => ({ ...byId.get(id), role: roles[i] }));
      base.formation = formation;
      break;
    }
    if (!players.some(p => remaining.has(p.id))) {
      rejected.push(...remaining);
      break;
    }
  }
  return { club:club.id, players:byId.size-remaining.size, rejected, ...totals };
}

if (isMainThread) {
  const everyPlayer = catalogue.clubs.flatMap(club => club.players);
  assert.equal(catalogue.clubs.length,92);
  assert.equal(everyPlayer.length,1656);
  assert.equal(new Set(everyPlayer.map(p=>p.id)).size,everyPlayer.length);
  const reports = [];
  await Promise.all(Array.from({length:4}, (_, i) => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: i });
    worker.on('message', report => reports.push(report));
    worker.once('error', reject);
    worker.once('exit', code => code ? reject(new Error(`Worker exited ${code}`)) : resolve());
  })));
  const totals = Object.fromEntries(['players','played','goals','assists','tackles','saves'].map(key=>[key,reports.reduce((a,b)=>a+b[key],0)]));
  const unassigned = reports.flatMap(r=>r.rejected);
  console.log(JSON.stringify({clubs:reports.length,...totals,unassigned},null,2));
  assert.equal(unassigned.length,0,'Every player must fit an engine position');
} else {
  for (const club of catalogue.clubs.filter((_, i) => i % 4 === workerData)) parentPort.postMessage(auditClub(club));
}
