import { describe, expect, it } from 'vitest';
import { elapsed, newGame, stars, updateGame } from '../src/core/game';
import { MISSIONS } from '../src/data/missions';

/** Parcours complet de la campagne par le bot, sans interface (rapide). */
describe('parcours complet de la campagne (bot)', () => {
  for (const m of MISSIONS) {
    it(`${m.id} — ${m.title} est gagnable`, () => {
      const g = newGame({ kind: 'mission', missionId: m.id }, true);
      while (g.world.outcome === 'en-cours' && elapsed(g) < 1800) updateGame(g);
      expect(g.world.outcome).toBe('victoire');
      expect(g.done.every(Boolean)).toBe(true);
      expect(stars(g)).toBeGreaterThanOrEqual(1);
    }, 60_000);
  }
});
