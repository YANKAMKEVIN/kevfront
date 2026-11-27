import { describe, expect, it } from 'vitest';
import { addBuilding, addMine, canAfford, distToEntity, pay, popCap, popUsed, refund, requirementMet, spawnUnit, towerStats, unitStats } from '../src/core/world';
import { BUILDINGS, BUILD_MENU, POP_CAP } from '../src/data/buildings';
import { TECHS, UNITS, UNIT_ORDER } from '../src/data/units';
import { testWorld } from './helpers';

describe('monde et données', () => {
  it('population : foyers et citadelle terminés seulement', () => {
    const w = testWorld();
    addBuilding(w, 'citadelle', 0, 2, 2);
    addBuilding(w, 'foyer', 0, 8, 2);
    addBuilding(w, 'foyer', 0, 12, 2, 0);
    expect(popCap(w, 0)).toBe(18);
    spawnUnit(w, 'chevalier', 0, 5, 9);
    spawnUnit(w, 'ouvrier', 0, 6, 9);
    expect(popUsed(w, 0)).toBe(3);
  });
  it('plafond de population global', () => {
    const w = testWorld(64, 64);
    for (let i = 0; i < 20; i++) addBuilding(w, 'foyer', 0, (i % 10) * 3, Math.floor(i / 10) * 3);
    expect(popCap(w, 0)).toBe(POP_CAP);
  });
  it('paiement et remboursement', () => {
    const w = testWorld();
    const p = w.players[0];
    expect(canAfford(p, { ambre: 2000, bois: 0 })).toBe(false);
    expect(pay(p, { ambre: 2000, bois: 0 })).toBe(false);
    expect(pay(p, { ambre: 100, bois: 50 })).toBe(true);
    expect(p.stock).toEqual({ ambre: 900, bois: 950 });
    refund(p, { ambre: 100, bois: 50 }, 0.5);
    expect(p.stock).toEqual({ ambre: 950, bois: 975 });
  });
  it('distance au bord d’un bâtiment et d’un gisement', () => {
    const w = testWorld();
    const b = addBuilding(w, 'caserne', 0, 10, 10);
    expect(distToEntity(11, 11, b)).toBe(0);
    expect(distToEntity(8, 11, b)).toBeCloseTo(2);
    const m = addMine(w, 2, 2);
    expect(distToEntity(5, 3, m)).toBeCloseTo(1);
  });
  it('les recherches modifient les statistiques', () => {
    const w = testWorld();
    const l = spawnUnit(w, 'lancier', 0, 3, 3);
    const a = spawnUnit(w, 'archer', 0, 4, 3);
    const t = addBuilding(w, 'tour', 0, 10, 10);
    expect(unitStats(w, l).attack).toBe(UNITS.lancier.attack);
    w.players[0].techs.push('lames', 'cottes', 'fleches');
    expect(unitStats(w, l)).toEqual({ attack: UNITS.lancier.attack + 3, armor: UNITS.lancier.armor + 1, range: UNITS.lancier.range });
    expect(unitStats(w, a).range).toBe(UNITS.archer.range + 1);
    expect(towerStats(w, t)?.damage).toBe((BUILDINGS.tour.attack?.damage ?? 0) + 2);
  });
  it('prérequis de construction', () => {
    const w = testWorld();
    expect(requirementMet(w, 0, 'forge')).toBe(false);
    addBuilding(w, 'caserne', 0, 4, 4, 0.5);
    expect(requirementMet(w, 0, 'forge')).toBe(false);
    addBuilding(w, 'caserne', 0, 10, 4);
    expect(requirementMet(w, 0, 'forge')).toBe(true);
  });
  it('données cohérentes : raccourcis uniques, coûts positifs, prérequis existants', () => {
    const keys = BUILD_MENU.map((b) => BUILDINGS[b].hotkey);
    expect(new Set(keys).size).toBe(keys.length);
    for (const t of UNIT_ORDER) {
      expect(UNITS[t].cost.ambre + UNITS[t].cost.bois).toBeGreaterThan(0);
      expect(UNITS[t].hp).toBeGreaterThan(0);
    }
    for (const b of BUILD_MENU) {
      const req = BUILDINGS[b].requires;
      if (req) expect(BUILDINGS[req]).toBeDefined();
      for (const u of BUILDINGS[b].trains) expect(UNITS[u]).toBeDefined();
      for (const tech of BUILDINGS[b].techs) expect(TECHS[tech]).toBeDefined();
    }
  });
});
