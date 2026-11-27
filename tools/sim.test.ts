import { test } from 'vitest';
import { newGame, updateGame, elapsed, type GameSetup } from '../src/core/game';
import { MISSIONS } from '../src/data/missions';

function run(setup: GameSetup, maxMin = 30) {
  const g = newGame(setup, true);
  const t0 = Date.now();
  let lastLog = 0;
  while (g.world.outcome === 'en-cours' && elapsed(g) < maxMin * 60) {
    updateGame(g);
    if (elapsed(g) - lastLog >= 60) {
      lastLog = elapsed(g);
      const w = g.world;
      const c = (t: 0 | 1) => `${w.units.filter((u) => u.team === t && u.type !== 'ouvrier').length}a ${w.units.filter((u) => u.team === t).length}u/${w.buildings.filter((b) => b.team === t).length}b a${w.players[t].stock.ambre} b${w.players[t].stock.bois}`;
      console.log(`  ${Math.round(lastLog)}s  J:${c(0)}  E:${c(1)} done=${g.done.map(Number).join('')} k${w.players[0].kills}/${w.players[1].kills} wave${g.ais.map(a=>a.wave.length).join(',')} tech${w.players[0].techs.length}/${w.players[1].techs.length}`);
    }
  }
  console.log(JSON.stringify(setup), g.world.outcome, Math.round(elapsed(g)) + 's', (Date.now() - t0) + 'ms');
  return g;
}

test('sim', () => {
  const only = process.env.ONLY;
  for (const m of MISSIONS) if (!only || only === m.id) run({ kind: 'mission', missionId: m.id });
  if (!only || only === 'esc') run({ kind: 'escarmouche', mapId: 'vallee', level: 'normal' });
}, 600_000);
