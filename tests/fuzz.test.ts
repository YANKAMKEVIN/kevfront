import { describe, expect, it } from 'vitest';
import { newGame, updateGame, type GameSetup } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { invariantViolations, popWithinCap } from './invariants';
import { applyOrder, randomOrder } from './orders';

/** Ordres aléatoires (souvent absurdes) : la simulation ne doit jamais casser ses invariants. */
describe('fuzz d’ordres du joueur', () => {
  const cases: Array<[GameSetup, number]> = [
    [{ kind: 'escarmouche', mapId: 'vallee', level: 'difficile' }, 11],
    [{ kind: 'escarmouche', mapId: 'col', level: 'normal' }, 22],
    [{ kind: 'mission', missionId: 'm5' }, 33],
    [{ kind: 'mission', missionId: 'm6' }, 44],
  ];
  for (const [setup, seed] of cases) {
    it(`${JSON.stringify(setup)} graine ${seed}`, () => {
      const g = newGame(setup);
      const rng = new Rng(seed);
      const problems: string[] = [];
      for (let t = 0; t < 20 * 240 && g.world.outcome === 'en-cours'; t++) {
        if (t % 3 === 0) {
          const o = randomOrder(g.world, rng);
          if (o) applyOrder(g.world, o);
        }
        updateGame(g);
        if (t % 20 === 0) {
          problems.push(...invariantViolations(g.world).map((v) => `tick ${g.world.tick} : ${v}`));
          if (!popWithinCap(g.world)) problems.push(`tick ${g.world.tick} : population au-delà du plafond`);
          if (problems.length) break;
        }
      }
      expect(problems).toEqual([]);
    });
  }
});
