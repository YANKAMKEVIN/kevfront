import { describe, expect, it } from 'vitest';
import { commandGather, commandTrain } from '../src/core/commands';
import { Tile } from '../src/core/types';
import { addBuilding, addMine, spawnUnit } from '../src/core/world';
import { CARRY_MAX } from '../src/data/units';
import { run, testWorld } from './helpers';

describe('économie', () => {
  it('un ouvrier récolte l’ambre et le rapporte à la citadelle', () => {
    const w = testWorld();
    addBuilding(w, 'citadelle', 0, 4, 4);
    const m = addMine(w, 12, 5);
    const o = spawnUnit(w, 'ouvrier', 0, 8, 6);
    commandGather(w, 0, [o.id], -1, m.id);
    const before = w.players[0].stock.ambre;
    run(w, 25);
    expect(w.players[0].stock.ambre).toBeGreaterThanOrEqual(before + CARRY_MAX * 2);
    expect(m.amount).toBeLessThan(2400);
    expect(w.players[0].gathered).toBeGreaterThan(0);
  });
  it('le bois s’épuise et la forêt devient herbe', () => {
    const w = testWorld(24, 24, (set) => set(12, 6, Tile.Foret));
    w.map.wood[6 * 24 + 12] = 5;
    addBuilding(w, 'citadelle', 0, 4, 4);
    const o = spawnUnit(w, 'ouvrier', 0, 10, 6);
    commandGather(w, 0, [o.id], 6 * 24 + 12, 0);
    run(w, 12);
    expect(w.map.tiles[6 * 24 + 12]).toBe(Tile.Herbe);
    expect(w.players[0].stock.bois).toBe(1005);
  });
  it('un dépôt (comptoir) raccourcit les trajets', () => {
    const w = testWorld(40, 20);
    addBuilding(w, 'citadelle', 0, 2, 8);
    const m = addMine(w, 34, 8);
    const o = spawnUnit(w, 'ouvrier', 0, 31, 9);
    commandGather(w, 0, [o.id], -1, m.id);
    run(w, 30);
    const far = w.players[0].gathered;
    const w2 = testWorld(40, 20);
    addBuilding(w2, 'citadelle', 0, 2, 8);
    addBuilding(w2, 'comptoir', 0, 30, 8);
    const m2 = addMine(w2, 34, 8);
    const o2 = spawnUnit(w2, 'ouvrier', 0, 31, 11);
    commandGather(w2, 0, [o2.id], -1, m2.id);
    run(w2, 30);
    expect(w2.players[0].gathered).toBeGreaterThan(far * 2);
  });
  it('la production attend une place de population', () => {
    const w = testWorld();
    const h = addBuilding(w, 'citadelle', 0, 4, 4);
    for (let i = 0; i < 10; i++) spawnUnit(w, 'ouvrier', 0, 12 + (i % 5), 12 + Math.floor(i / 5));
    commandTrain(w, 0, h.id, 'ouvrier');
    run(w, 15);
    expect(w.units.length).toBe(10);
    expect(h.queue[0]?.progress).toBe(0);
    addBuilding(w, 'foyer', 0, 20, 4);
    run(w, 12);
    expect(w.units.length).toBe(11);
    expect(w.players[0].trained).toBe(1);
  });
  it('les ouvriers réparent un bâtiment endommagé', () => {
    const w = testWorld();
    const b = addBuilding(w, 'foyer', 0, 8, 8);
    b.hp = 100;
    const o = spawnUnit(w, 'ouvrier', 0, 6, 8);
    o.order = { kind: 'build', target: b.id };
    run(w, 10);
    expect(b.hp).toBeGreaterThan(100);
  });
});
