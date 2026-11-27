import { describe, expect, it } from 'vitest';
import { isExplored, isVisible, revealAll, updateFog } from '../src/core/fog';
import { addBuilding, spawnUnit } from '../src/core/world';
import { run, testWorld } from './helpers';

describe('brouillard de guerre', () => {
  it('révèle autour des unités et garde la mémoire des cases explorées', () => {
    const w = testWorld(40, 40);
    w.explored.fill(0);
    const u = spawnUnit(w, 'ouvrier', 0, 5, 5);
    updateFog(w);
    expect(isVisible(w, 5, 5)).toBe(true);
    expect(isVisible(w, 30, 30)).toBe(false);
    u.order = { kind: 'move', x: 30, y: 5, attackMove: false };
    run(w, 14);
    updateFog(w);
    expect(isVisible(w, 5, 5)).toBe(false);
    expect(isExplored(w, 5, 5)).toBe(true);
    expect(isVisible(w, 30, 5)).toBe(true);
  });
  it('un chantier voit moins loin qu’un bâtiment fini', () => {
    const w = testWorld(40, 40);
    w.explored.fill(0);
    addBuilding(w, 'tour', 0, 10, 10, 0.2);
    updateFog(w);
    expect(isVisible(w, 17, 11)).toBe(false);
    w.buildings[0]!.built = 1;
    updateFog(w);
    expect(isVisible(w, 17, 11)).toBe(true);
  });
  it('les unités ennemies n’éclairent pas pour le joueur', () => {
    const w = testWorld(40, 40);
    w.explored.fill(0);
    spawnUnit(w, 'archer', 1, 20, 20);
    updateFog(w);
    expect(isVisible(w, 20, 20)).toBe(false);
    revealAll(w);
    expect(isVisible(w, 20, 20)).toBe(true);
    expect(isExplored(w, -1, 0)).toBe(false);
  });
});
