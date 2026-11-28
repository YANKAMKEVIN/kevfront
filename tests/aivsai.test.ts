import { describe, expect, it } from 'vitest';
import { newAi, type AiLevel } from '../src/core/ai';
import { elapsed, newGame, updateGame, type GameState } from '../src/core/game';
import { invariantViolations } from './invariants';

/** Match complet IA contre IA, sans interface : il doit se terminer, proprement. */
function match(mapId: string, blue: AiLevel, red: AiLevel, maxSeconds: number): { g: GameState; violations: string[] } {
  const g = newGame({ kind: 'escarmouche', mapId, level: red });
  g.ais.push(newAi(0, blue));
  const violations: string[] = [];
  while (g.world.outcome === 'en-cours' && elapsed(g) < maxSeconds) {
    updateGame(g);
    if (g.world.tick % 20 === 0 && violations.length === 0) {
      for (const v of invariantViolations(g.world)) violations.push(`${Math.round(elapsed(g))} s : ${v}`);
    }
  }
  return { g, violations };
}

describe('matchs IA contre IA complets (headless)', () => {
  for (const mapId of ['vallee', 'gue', 'col']) {
    it(`${mapId} : le bot bat l’IA difficile, sans état incohérent`, () => {
      const { g, violations } = match(mapId, 'bot', 'difficile', 1500);
      expect(violations).toEqual([]);
      expect(g.world.outcome).toBe('victoire');
      expect(g.world.buildings.some((b) => b.team === 1)).toBe(false);
      expect(g.world.players[0].kills).toBeGreaterThan(10);
      expect(g.world.players[1].kills).toBeGreaterThan(0);
    });
  }

  // Avant : l'IA difficile lançait sa vague contre une défense égale et perdait
  // contre l'IA normale, de quelque côté qu'elle joue.
  for (const mapId of ['vallee', 'gue', 'col']) {
    it(`${mapId} : l’IA difficile côté joueur bat l’IA normale`, () => {
      const { g, violations } = match(mapId, 'difficile', 'normal', 1500);
      expect(violations).toEqual([]);
      expect(g.world.outcome).toBe('victoire');
    });
    it(`${mapId} : l’IA difficile côté ennemi bat l’IA normale`, () => {
      const { g, violations } = match(mapId, 'normal', 'difficile', 1500);
      expect(violations).toEqual([]);
      expect(g.world.outcome).toBe('defaite');
    });
  }

  it('l’IA normale bat l’IA facile', () => {
    const { g, violations } = match('gue', 'normal', 'facile', 1500);
    expect(violations).toEqual([]);
    expect(g.world.outcome).toBe('victoire');
  });

  it('un camp qui ne fait rien finit par perdre (défaite détectée)', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'difficile' });
    while (g.world.outcome === 'en-cours' && elapsed(g) < 1800) updateGame(g);
    expect(g.world.outcome).toBe('defaite');
    expect(g.world.buildings.some((b) => b.team === 0)).toBe(false);
  });
});
