import { describe, expect, it } from 'vitest';
import { elapsed, evaluate, newGame, setAutoplay, isAutoplay, stars, updateGame } from '../src/core/game';
import { addBuilding, spawnUnit } from '../src/core/world';
import { MISSIONS } from '../src/data/missions';

describe('parties et objectifs', () => {
  it('chaque mission démarre avec citadelle, ouvriers et objectifs', () => {
    for (const m of MISSIONS) {
      const g = newGame({ kind: 'mission', missionId: m.id });
      const w = g.world;
      expect(w.buildings.some((b) => b.team === 0 && b.type === 'citadelle')).toBe(true);
      expect(w.units.filter((u) => u.team === 0 && u.type === 'ouvrier').length).toBeGreaterThan(0);
      expect(g.objectives.length).toBeGreaterThan(0);
      expect(g.done.every((d) => !d)).toBe(true);
      expect(w.mines.length).toBeGreaterThanOrEqual(2);
    }
  });
  it('mission inconnue : retombe sur la première', () => {
    const g = newGame({ kind: 'mission', missionId: 'zzz' });
    expect(g.world.scenario).toBe('m1');
  });
  it('objectifs de récolte, de construction et de garde', () => {
    const g = newGame({ kind: 'mission', missionId: 'm1' });
    g.gatheredTotal = 400;
    const w = g.world;
    addBuilding(w, 'caserne', 0, 20, 30);
    for (let i = 0; i < 5; i++) spawnUnit(w, 'lancier', 0, 20 + i, 38);
    evaluate(g);
    expect(g.done.slice(0, 3)).toEqual([true, true, true]);
    expect(w.outcome).toBe('en-cours');
    for (const b of w.buildings) if (b.team === 1) b.hp = 0;
    w.buildings = w.buildings.filter((b) => b.hp > 0);
    evaluate(g);
    expect(w.outcome).toBe('victoire');
    expect(stars(g)).toBe(3);
  });
  it('les objectifs accomplis restent acquis', () => {
    const g = newGame({ kind: 'mission', missionId: 'm1' });
    for (let i = 0; i < 5; i++) spawnUnit(g.world, 'archer', 0, 10 + i, 40);
    evaluate(g);
    expect(g.done[2]).toBe(true);
    g.world.units = g.world.units.filter((u) => u.type !== 'archer');
    evaluate(g);
    expect(g.done[2]).toBe(true);
  });
  it('défaite quand tout est perdu, ou citadelle tombée en survie', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'facile' });
    g.world.buildings = g.world.buildings.filter((b) => b.team !== 0);
    g.world.units = g.world.units.filter((u) => u.team !== 0);
    evaluate(g);
    expect(g.world.outcome).toBe('defaite');
    const s = newGame({ kind: 'mission', missionId: 'm3' });
    s.world.buildings = s.world.buildings.filter((b) => b.type !== 'citadelle');
    evaluate(s);
    expect(s.world.outcome).toBe('defaite');
  });
  it('les vagues de la Nuit Longue arrivent à l’heure', () => {
    const g = newGame({ kind: 'mission', missionId: 'm3' });
    const before = g.world.units.filter((u) => u.team === 1).length;
    while (elapsed(g) < 76) updateGame(g);
    expect(g.waveIndex).toBe(1);
    expect(g.world.units.filter((u) => u.team === 1).length).toBeGreaterThan(before);
  });
  it('survie : victoire après le temps imparti', () => {
    const g = newGame({ kind: 'mission', missionId: 'm3' }, true);
    while (g.world.outcome === 'en-cours' && elapsed(g) < 600) updateGame(g);
    expect(g.world.outcome).toBe('victoire');
    expect(elapsed(g)).toBeGreaterThanOrEqual(480);
  });
  it('pilote automatique activable et désactivable', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'gue', level: 'normal' });
    expect(isAutoplay(g)).toBe(false);
    setAutoplay(g, true);
    expect(isAutoplay(g)).toBe(true);
    setAutoplay(g, false);
    expect(g.ais.length).toBe(1);
  });
  it('la simulation est déterministe', () => {
    const a = newGame({ kind: 'escarmouche', mapId: 'col', level: 'difficile' }, true);
    const b = newGame({ kind: 'escarmouche', mapId: 'col', level: 'difficile' }, true);
    for (let i = 0; i < 20 * 120; i++) {
      updateGame(a);
      updateGame(b);
    }
    expect(JSON.stringify(a.world.units)).toBe(JSON.stringify(b.world.units));
    expect(a.world.players).toEqual(b.world.players);
  });
});
