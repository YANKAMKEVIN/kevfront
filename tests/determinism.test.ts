import { describe, expect, it } from 'vitest';
import { newGame, updateGame, type GameSetup, type GameState } from '../src/core/game';
import { Rng } from '../src/core/rng';
import { deserialize, newProfile, serialize } from '../src/core/save';
import { stateHash } from './invariants';
import { applyOrder, randomOrder, type TimedOrder } from './orders';

/** Joue une partie en enregistrant les ordres du joueur (tirés d'une graine). */
function record(setup: GameSetup, seed: number, ticks: number): { log: TimedOrder[]; hashes: number[]; g: GameState } {
  const g = newGame(setup);
  const rng = new Rng(seed);
  const log: TimedOrder[] = [];
  const hashes: number[] = [];
  for (let t = 0; t < ticks; t++) {
    if (t % 7 === 0) {
      const o = randomOrder(g.world, rng);
      if (o) {
        log.push({ tick: g.world.tick, order: structuredClone(o) });
        applyOrder(g.world, o);
      }
    }
    updateGame(g);
    if (t % 200 === 199) hashes.push(stateHash(g));
  }
  return { log, hashes, g };
}

/** Rejoue un journal d'ordres sur une partie fraîche (ou reprise). */
function replay(g: GameState, log: TimedOrder[], until: number): number[] {
  const hashes: number[] = [];
  let i = 0;
  while (i < log.length && (log[i]?.tick ?? 0) < g.world.tick) i++;
  while (g.world.tick < until) {
    while (i < log.length && log[i]?.tick === g.world.tick) applyOrder(g.world, log[i++]!.order);
    updateGame(g);
    if (g.world.tick % 200 === 0) hashes.push(stateHash(g));
  }
  return hashes;
}

describe('déterminisme : même graine + mêmes ordres = même partie', () => {
  const setups: GameSetup[] = [
    { kind: 'escarmouche', mapId: 'vallee', level: 'normal' },
    { kind: 'mission', missionId: 'm3' },
  ];
  for (const setup of setups) {
    it(`rejouer le journal d’ordres reproduit l’état exact (${JSON.stringify(setup)})`, () => {
      const ticks = 20 * 150;
      const rec = record(setup, 1234, ticks);
      expect(rec.log.length).toBeGreaterThan(50);
      const again = replay(newGame(setup), rec.log, ticks);
      expect(again).toEqual(rec.hashes);
    });
  }

  it('un autre journal d’ordres donne une autre partie', () => {
    const setup: GameSetup = { kind: 'escarmouche', mapId: 'gue', level: 'facile' };
    const a = record(setup, 1, 20 * 60);
    const b = record(setup, 2, 20 * 60);
    expect(a.hashes.at(-1)).not.toBe(b.hashes.at(-1));
  });

  it('sauvegarder puis recharger en pleine partie ne change pas la suite', () => {
    const setup: GameSetup = { kind: 'escarmouche', mapId: 'col', level: 'difficile' };
    const ticks = 20 * 120;
    const rec = record(setup, 77, ticks);
    // On rejoue la première moitié, on sauvegarde, on recharge et on termine.
    const g = newGame(setup);
    replay(g, rec.log, ticks / 2);
    const p = newProfile();
    p.battle = g;
    const restored = deserialize(serialize(p)).data.battle;
    expect(restored).not.toBeNull();
    if (!restored) return;
    replay(restored, rec.log, ticks);
    expect(stateHash(restored)).toBe(rec.hashes.at(-1));
  });

  it('la graine du générateur de la simulation influe sur la partie', () => {
    const setup: GameSetup = { kind: 'escarmouche', mapId: 'vallee', level: 'normal' };
    const a = newGame(setup, true);
    const b = newGame(setup, true);
    b.world.rng ^= 0x5bd1e995;
    for (let i = 0; i < 20 * 240; i++) {
      updateGame(a);
      updateGame(b);
    }
    expect(stateHash(a)).not.toBe(stateHash(b));
  });
});
