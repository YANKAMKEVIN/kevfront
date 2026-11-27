import { WOOD_PER_TREE } from '../data/buildings';
import { fbm, Rng } from './rng';
import { Tile, type MapData } from './types';

export type Biome = 'printemps' | 'automne' | 'hiver';

export interface MapSpec {
  w: number;
  h: number;
  seed: number;
  biome: Biome;
  /** Centres des bases (case) : index 0 joueur, 1 adversaire. Les suivants sont des camps libres. */
  bases: Array<{ x: number; y: number }>;
  /** Gisements supplémentaires (coin haut-gauche). */
  mines: Array<{ x: number; y: number }>;
  water: number;
  rock: number;
  forest: number;
  /** Rivière verticale optionnelle (abscisse relative 0..1) avec gués. */
  river?: { x: number; fords: number[] };
}

export interface GeneratedMap {
  map: MapData;
  mines: Array<{ x: number; y: number }>;
}

/** Génère une carte jouable : bases dégagées, gisements proches et routes garanties. */
export function generateMap(spec: MapSpec): GeneratedMap {
  const { w, h, seed } = spec;
  const rng = new Rng(seed);
  const tiles = new Array<number>(w * h).fill(Tile.Herbe);
  const set = (x: number, y: number, t: number): void => {
    if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = t;
  };
  const get = (x: number, y: number): number => tiles[y * w + x] ?? Tile.Roc;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const e = fbm(seed, x / 14, y / 14, 4);
      const m = fbm(seed + 77, x / 9, y / 9, 3);
      let t: number = Tile.Herbe;
      if (e < spec.water) t = Tile.Eau;
      else if (e > 1 - spec.rock) t = Tile.Roc;
      else if (m > 1 - spec.forest) t = Tile.Foret;
      tiles[y * w + x] = t;
    }
  }
  if (spec.river) carveRiver(spec, tiles, rng);
  // Bordure de forêt et de roches pour fermer la carte joliment.
  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) if (get(x, y) === Tile.Herbe) set(x, y, rng.next() < 0.6 ? Tile.Foret : Tile.Roc);
  }
  for (let y = 0; y < h; y++) {
    for (const x of [0, w - 1]) if (get(x, y) === Tile.Herbe) set(x, y, rng.next() < 0.6 ? Tile.Foret : Tile.Roc);
  }

  const mines: Array<{ x: number; y: number }> = [];
  const cx = w / 2;
  const cy = h / 2;
  spec.bases.forEach((b, i) => {
    const r = i < 2 ? 8 : 5;
    clearDisc(tiles, w, h, b.x, b.y, r);
    // Gisements d'ambre du côté opposé au centre de la carte.
    const ang = Math.atan2(b.y - cy, b.x - cx);
    for (const off of [-0.75, 0.75]) {
      const mx = Math.max(2, Math.min(w - 4, Math.round(b.x + Math.cos(ang + off) * 5.5) - 1));
      const my = Math.max(2, Math.min(h - 4, Math.round(b.y + Math.sin(ang + off) * 5.5) - 1));
      mines.push({ x: mx, y: my });
    }
    // Bosquet garanti derrière la base.
    const fx = b.x + Math.cos(ang) * 10;
    const fy = b.y + Math.sin(ang) * 10;
    for (let y = Math.floor(fy - 4); y <= fy + 4; y++) {
      for (let x = Math.floor(fx - 4); x <= fx + 4; x++) {
        if (Math.hypot(x - fx, y - fy) < 3.6 + rng.next() * 1.2 && get(x, y) === Tile.Herbe) set(x, y, Tile.Foret);
      }
    }
  });
  for (const m of spec.mines) {
    clearDisc(tiles, w, h, m.x + 1, m.y + 1, 3);
    mines.push(m);
  }
  // Routes : relie la base du joueur à toutes les autres et à chaque gisement isolé.
  const p0 = spec.bases[0];
  if (p0) {
    for (const b of spec.bases.slice(1)) carveRoad(tiles, w, h, p0, b, rng);
    for (const m of spec.mines) carveRoad(tiles, w, h, p0, { x: m.x + 1, y: m.y + 1 }, rng);
  }
  for (let i = 1; i < spec.bases.length - 1; i++) {
    const a = spec.bases[i];
    const b = spec.bases[i + 1];
    if (a && b) carveRoad(tiles, w, h, a, b, rng);
  }
  for (const m of mines) {
    for (let y = m.y - 1; y <= m.y + 2; y++) for (let x = m.x - 1; x <= m.x + 2; x++) if (get(x, y) !== Tile.Herbe && get(x, y) !== Tile.Sable) set(x, y, Tile.Herbe);
  }
  addShores(tiles, w, h);
  const wood = tiles.map((t) => (t === Tile.Foret ? WOOD_PER_TREE : 0));
  const deco = tiles.map(() => Math.floor(rng.next() * 256));
  return { map: { w, h, tiles, wood, deco, seed }, mines };
}

function clearDisc(tiles: number[], w: number, h: number, cx: number, cy: number, r: number): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
      if (Math.hypot(x - cx, y - cy) <= r) tiles[y * w + x] = Tile.Herbe;
    }
  }
}

function carveRiver(spec: MapSpec, tiles: number[], rng: Rng): void {
  const { w, h, river } = spec;
  if (!river) return;
  let x = river.x * w;
  for (let y = 0; y < h; y++) {
    x += (rng.next() - 0.5) * 1.2;
    const width = 2 + Math.round(rng.next());
    const ford = river.fords.some((f) => Math.abs(f * h - y) < 2.5);
    for (let dx = -width; dx <= width; dx++) {
      const tx = Math.round(x + dx);
      if (tx < 0 || tx >= w) continue;
      tiles[y * w + tx] = ford ? Tile.Sable : Tile.Eau;
    }
  }
}

/** Trace une route de 3 cases : l'eau et la roche deviennent gué, la forêt est dégagée. */
function carveRoad(tiles: number[], w: number, h: number, a: { x: number; y: number }, b: { x: number; y: number }, rng: Rng): void {
  let x = a.x;
  let y = a.y;
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 1.5);
  let wob = 0;
  for (let s = 0; s <= steps; s++) {
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d < 1) break;
    wob += (rng.next() - 0.5) * 0.5;
    wob = Math.max(-0.7, Math.min(0.7, wob));
    const ang = Math.atan2(dy, dx) + wob;
    x += Math.cos(ang) * 0.7;
    y += Math.sin(ang) * 0.7;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const tx = Math.round(x + ox);
        const ty = Math.round(y + oy);
        if (tx < 1 || ty < 1 || tx >= w - 1 || ty >= h - 1) continue;
        const i = ty * w + tx;
        const t = tiles[i];
        if (t === Tile.Eau || t === Tile.Roc) tiles[i] = Tile.Sable;
        else if (t === Tile.Foret) tiles[i] = Tile.Herbe;
      }
    }
  }
}

function addShores(tiles: number[], w: number, h: number): void {
  const out = [...tiles];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (tiles[y * w + x] !== Tile.Herbe) continue;
      const nearWater = tiles[y * w + x + 1] === Tile.Eau || tiles[y * w + x - 1] === Tile.Eau || tiles[(y + 1) * w + x] === Tile.Eau || tiles[(y - 1) * w + x] === Tile.Eau;
      if (nearWater) out[y * w + x] = Tile.Sable;
    }
  }
  for (let i = 0; i < tiles.length; i++) tiles[i] = out[i] as number;
}

/** Vérifie que toutes les cases cibles sont reliées par des cases franchissables (test et sûreté). */
export function connected(map: MapData, from: { x: number; y: number }, targets: Array<{ x: number; y: number }>): boolean {
  const { w, h, tiles } = map;
  const pass = (i: number): boolean => tiles[i] === Tile.Herbe || tiles[i] === Tile.Sable;
  const seen = new Uint8Array(w * h);
  const start = from.y * w + from.x;
  if (!pass(start)) return false;
  const stack = [start];
  seen[start] = 1;
  while (stack.length) {
    const c = stack.pop() as number;
    const x = c % w;
    const y = (c - x) / w;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const n = ny * w + nx;
      if (seen[n] || !pass(n)) continue;
      seen[n] = 1;
      stack.push(n);
    }
  }
  return targets.every((t) => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (seen[(t.y + dy) * w + t.x + dx]) return true;
    return false;
  });
}
