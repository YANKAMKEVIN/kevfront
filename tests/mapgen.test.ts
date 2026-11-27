import { describe, expect, it } from 'vitest';
import { connected, generateMap } from '../src/core/mapgen';
import { Tile } from '../src/core/types';
import { MISSIONS, SKIRMISH_MAPS } from '../src/data/missions';

const specs = [...MISSIONS.map((m) => ({ id: m.id, spec: m.map })), ...SKIRMISH_MAPS.map((s) => ({ id: s.id, spec: s.map }))];

describe('génération des cartes', () => {
  for (const { id, spec } of specs) {
    it(`${id} : bases et gisements reliés et dégagés`, () => {
      const g = generateMap(spec);
      expect(g.map.tiles.length).toBe(spec.w * spec.h);
      const [p0, ...rest] = spec.bases;
      expect(p0).toBeDefined();
      if (!p0) return;
      expect(connected(g.map, p0, rest)).toBe(true);
      expect(connected(g.map, p0, g.mines.map((m) => ({ x: m.x + 1, y: m.y + 1 })))).toBe(true);
      for (const b of spec.bases.slice(0, 2)) {
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) expect(g.map.tiles[(b.y + dy) * spec.w + b.x + dx]).toBe(Tile.Herbe);
      }
      for (const m of g.mines) {
        expect(m.x).toBeGreaterThan(0);
        expect(m.y).toBeGreaterThan(0);
        expect(m.x + 2).toBeLessThan(spec.w);
      }
    });
  }
  it('est déterministe', () => {
    const spec = MISSIONS[0]?.map;
    if (!spec) throw new Error();
    expect(generateMap(spec).map.tiles).toEqual(generateMap(spec).map.tiles);
  });
  it('les forêts ont du bois et le reste non', () => {
    const g = generateMap(SKIRMISH_MAPS[0]!.map);
    g.map.tiles.forEach((t, i) => expect(g.map.wood[i]! > 0).toBe(t === Tile.Foret));
    expect(g.map.tiles.some((t) => t === Tile.Foret)).toBe(true);
  });
  it('la rivière du gué crée de l’eau et des gués de sable', () => {
    const g = generateMap(SKIRMISH_MAPS[1]!.map);
    expect(g.map.tiles.filter((t) => t === Tile.Eau).length).toBeGreaterThan(50);
    expect(g.map.tiles.filter((t) => t === Tile.Sable).length).toBeGreaterThan(10);
  });
});
