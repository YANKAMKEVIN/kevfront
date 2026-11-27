import { describe, expect, it } from 'vitest';
import { aiThink, findSpot, newAi } from '../src/core/ai';
import { elapsed, newGame, updateGame, type GameState } from '../src/core/game';
import { placementError } from '../src/core/commands';

function runUntil(g: GameState, seconds: number): void {
  while (g.world.outcome === 'en-cours' && elapsed(g) < seconds) updateGame(g);
}

describe('intelligence artificielle', () => {
  it('développe son économie et bâtit une caserne', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'normal' });
    runUntil(g, 180);
    const w = g.world;
    expect(w.units.filter((u) => u.team === 1 && u.type === 'ouvrier').length).toBeGreaterThan(8);
    expect(w.buildings.some((b) => b.team === 1 && b.type === 'caserne' && b.built >= 1)).toBe(true);
    expect(w.players[1].gathered).toBeGreaterThan(500);
  });
  it('les emplacements choisis sont valides', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'col', level: 'normal' });
    const hall = g.world.buildings.find((b) => b.team === 1 && b.type === 'citadelle');
    if (!hall) throw new Error();
    for (const t of ['foyer', 'caserne', 'tour'] as const) {
      const s = findSpot(g.world, 1, t, hall);
      expect(s).not.toBeNull();
      if (s) expect(placementError(g.world, 1, t, s.tx, s.ty)).toBeNull();
    }
  });
  it('une IA passive n’attaque jamais', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'difficile' });
    const first = g.ais[0];
    if (!first) throw new Error();
    first.aggressive = false;
    runUntil(g, 420);
    expect(first.waves).toBe(0);
  });
  it('l’IA difficile lance des vagues', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'difficile' });
    runUntil(g, 520);
    expect(g.ais[0]?.waves).toBeGreaterThan(0);
  });
  it('sans bâtiments, l’armée restante part à l’assaut', () => {
    const g = newGame({ kind: 'mission', missionId: 'm1' });
    const ai = newAi(1, 'normal');
    g.world.buildings = g.world.buildings.filter((b) => b.team !== 1);
    aiThink(g.world, ai);
    expect(g.world.units.filter((u) => u.team === 1).every((u) => u.order.kind === 'move')).toBe(true);
  });
  it('le bot bat l’IA facile en escarmouche', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'gue', level: 'facile' }, true);
    runUntil(g, 1500);
    expect(g.world.outcome).toBe('victoire');
  });
});
