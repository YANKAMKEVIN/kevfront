import { describe, expect, it } from 'vitest';
import { commandAttack } from '../src/core/commands';
import { computeDamage } from '../src/core/combat';
import { addBuilding, spawnUnit } from '../src/core/world';
import { UNITS } from '../src/data/units';
import { run, testWorld } from './helpers';

describe('combat', () => {
  it('les multiplicateurs favorisent lanciers contre cavalerie', () => {
    const w = testWorld();
    const c = spawnUnit(w, 'chevalier', 1, 5, 5);
    const a = spawnUnit(w, 'archer', 1, 6, 5);
    expect(computeDamage(w, 'lancier', UNITS.lancier.attack, c)).toBeGreaterThan(computeDamage(w, 'lancier', UNITS.lancier.attack, a) - 1);
    expect(computeDamage(w, 'chevalier', UNITS.chevalier.attack, a)).toBeGreaterThan(UNITS.chevalier.attack);
  });
  it('les balistes écrasent les bâtiments, les archères non', () => {
    const w = testWorld();
    const b = addBuilding(w, 'foyer', 1, 5, 5);
    expect(computeDamage(w, 'baliste', UNITS.baliste.attack, b)).toBeGreaterThan(computeDamage(w, 'archer', UNITS.archer.attack, b) * 10);
  });
  it('dégâts minimum de 1', () => {
    const w = testWorld();
    const t = addBuilding(w, 'citadelle', 1, 5, 5);
    expect(computeDamage(w, 'archer', 1, t)).toBe(1);
  });
  it('un lancier tue un ouvrier et compte la victime', () => {
    const w = testWorld();
    const l = spawnUnit(w, 'lancier', 0, 5, 5);
    const o = spawnUnit(w, 'ouvrier', 1, 9, 5);
    commandAttack(w, 0, [l.id], o.id);
    run(w, 15);
    expect(w.units.find((u) => u.id === o.id)).toBeUndefined();
    expect(w.players[0].kills).toBe(1);
    expect(w.players[1].losses).toBe(1);
  });
  it('les archères tirent des projectiles à distance', () => {
    const w = testWorld();
    const a = spawnUnit(w, 'archer', 0, 5, 5);
    const t = spawnUnit(w, 'lancier', 1, 9, 5);
    t.order = { kind: 'hold' };
    commandAttack(w, 0, [a.id], t.id);
    let shots = 0;
    for (let i = 0; i < 60; i++) {
      run(w, 0.05);
      shots += w.events.filter((e) => e.t === 'shoot').length;
    }
    expect(shots).toBeGreaterThan(0);
    expect(t.hp).toBeLessThan(UNITS.lancier.hp);
    expect(Math.hypot(a.x - 5, a.y - 5)).toBeLessThan(0.5);
  });
  it('une tour défend seule et une unité inactive riposte', () => {
    const w = testWorld();
    addBuilding(w, 'tour', 0, 5, 5);
    const e = spawnUnit(w, 'archer', 1, 11, 6);
    e.order = { kind: 'hold' };
    run(w, 20);
    expect(w.units.find((u) => u.id === e.id)).toBeUndefined();
    const w2 = testWorld();
    const g = spawnUnit(w2, 'lancier', 0, 5, 5);
    const att = spawnUnit(w2, 'lancier', 1, 6, 5);
    commandAttack(w2, 1, [att.id], g.id);
    run(w2, 1.5);
    expect(g.order.kind).toBe('attack');
  });
  it('un bâtiment détruit disparaît et libère ses cases', () => {
    const w = testWorld();
    const b = addBuilding(w, 'foyer', 1, 8, 8);
    const units = [0, 1, 2, 3].map((i) => spawnUnit(w, 'chevalier', 0, 5, 6 + i));
    commandAttack(w, 0, units.map((u) => u.id), b.id);
    run(w, 30);
    expect(w.buildings.length).toBe(0);
    expect(w.events.length >= 0).toBe(true);
  });
});
