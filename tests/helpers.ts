import { createWorld } from '../src/core/world';
import { Tile, type MapData, type World } from '../src/core/types';
import { runtime } from '../src/core/runtime';
import { step } from '../src/core/sim';

/** Carte plate d'herbe, avec des cases personnalisables. */
export function flatMap(w = 32, h = 32, edit?: (set: (x: number, y: number, t: number) => void) => void): MapData {
  const tiles = new Array<number>(w * h).fill(Tile.Herbe);
  const set = (x: number, y: number, t: number): void => {
    tiles[y * w + x] = t;
  };
  edit?.(set);
  return { w, h, tiles, wood: tiles.map((t) => (t === Tile.Foret ? 30 : 0)), deco: tiles.map(() => 0), seed: 7 };
}

export function testWorld(w = 32, h = 32, edit?: (set: (x: number, y: number, t: number) => void) => void): World {
  const world = createWorld(flatMap(w, h, edit), 'test', [{ ambre: 1000, bois: 1000 }, { ambre: 1000, bois: 1000 }]);
  world.explored.fill(1);
  runtime(world);
  return world;
}

export function run(w: World, seconds: number): void {
  for (let i = 0; i < seconds * 20; i++) step(w);
}
