import { describe, expect, it } from 'vitest';
import { findPath, lineOfSight } from '../src/core/path';
import { Tile } from '../src/core/types';
import { addBuilding } from '../src/core/world';
import { runtime } from '../src/core/runtime';
import { testWorld } from './helpers';

const xy = (w: number, i: number): [number, number] => [i % w, Math.floor(i / w)];

describe('recherche de chemin', () => {
  it('va en ligne droite sur terrain libre (chemin lissé)', () => {
    const w = testWorld(20, 20);
    const p = findPath(w, 1, 1, { x0: 15, y0: 1, x1: 15, y1: 1 });
    expect(p.length).toBeLessThanOrEqual(2);
    expect(xy(20, p[p.length - 1]!)).toEqual([15, 1]);
  });
  it('contourne un mur', () => {
    const w = testWorld(20, 20, (set) => {
      for (let y = 0; y < 15; y++) set(10, y, Tile.Roc);
    });
    const p = findPath(w, 2, 2, { x0: 17, y0: 2, x1: 17, y1: 2 });
    expect(xy(20, p[p.length - 1]!)).toEqual([17, 2]);
    expect(p.some((i) => xy(20, i)[1] >= 15)).toBe(true);
    for (const i of p) expect(runtime(w).blocked[i]).toBe(0);
  });
  it('mène au plus près quand le but est inaccessible', () => {
    const w = testWorld(20, 20, (set) => {
      for (let y = 0; y < 20; y++) set(10, y, Tile.Eau);
    });
    const p = findPath(w, 2, 5, { x0: 15, y0: 5, x1: 15, y1: 5 });
    const [x] = xy(20, p[p.length - 1]!);
    expect(x).toBe(9);
  });
  it('s’arrête à côté d’un bâtiment visé', () => {
    const w = testWorld(20, 20);
    const b = addBuilding(w, 'caserne', 0, 10, 10);
    const p = findPath(w, 1, 1, { x0: b.tx, y0: b.ty, x1: b.tx + 2, y1: b.ty + 2 });
    const [x, y] = xy(20, p[p.length - 1]!);
    expect(runtime(w).blocked[y * 20 + x]).toBe(0);
    expect(Math.max(Math.abs(x - 11), Math.abs(y - 11))).toBeLessThanOrEqual(2);
  });
  it('ne coupe pas les coins entre deux obstacles', () => {
    const w = testWorld(6, 6, (set) => {
      set(1, 0, Tile.Roc);
      set(0, 1, Tile.Roc);
    });
    const p = findPath(w, 0, 0, { x0: 1, y0: 1, x1: 1, y1: 1 });
    expect(p.length === 0 || xy(6, p[p.length - 1]!).join() !== '1,1').toBe(true);
  });
  it('ligne de vue bloquée par une forêt', () => {
    const w = testWorld(10, 10, (set) => set(5, 5, Tile.Foret));
    expect(lineOfSight(w, 1, 5, 8, 5)).toBe(false);
    expect(lineOfSight(w, 1, 1, 8, 1)).toBe(true);
  });
});
