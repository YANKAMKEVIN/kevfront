import { BUILDINGS, MINE_SIZE } from '../data/buildings';
import { Tile, type Building, type Entity, type Mine, type Unit, type World } from './types';

/**
 * Données dérivées de l'état du monde (jamais sauvegardées) :
 * grille de collision, index des entités et grille spatiale des unités.
 */
export interface Runtime {
  blocked: Uint8Array;
  /** Propriétaire de la case : id du bâtiment/mine qui l'occupe, 0 sinon. */
  occupant: Int32Array;
  index: Map<number, Entity>;
  cellSize: number;
  cols: number;
  rows: number;
  buckets: Unit[][];
  blockedDirty: boolean;
  /** Visibilité courante du joueur (compteur par case). */
  visible: Uint8Array;
}

const cache = new WeakMap<World, Runtime>();

export function runtime(w: World): Runtime {
  let rt = cache.get(w);
  if (!rt) {
    const n = w.map.w * w.map.h;
    const cellSize = 4;
    const cols = Math.ceil(w.map.w / cellSize);
    const rows = Math.ceil(w.map.h / cellSize);
    rt = {
      blocked: new Uint8Array(n),
      occupant: new Int32Array(n),
      index: new Map(),
      cellSize,
      cols,
      rows,
      buckets: Array.from({ length: cols * rows }, () => []),
      blockedDirty: true,
      visible: new Uint8Array(n),
    };
    cache.set(w, rt);
    rebuildIndex(w);
  }
  if (rt.blockedDirty) rebuildBlocked(w, rt);
  return rt;
}

export function rebuildIndex(w: World): void {
  const rt = cache.get(w);
  if (!rt) return;
  rt.index.clear();
  for (const u of w.units) rt.index.set(u.id, u);
  for (const b of w.buildings) rt.index.set(b.id, b);
  for (const m of w.mines) rt.index.set(m.id, m);
}

export function markBlockedDirty(w: World): void {
  const rt = cache.get(w);
  if (rt) rt.blockedDirty = true;
}

export function footprint(e: Building | Mine): { tx: number; ty: number; size: number } {
  return { tx: e.tx, ty: e.ty, size: e.cat === 'mine' ? MINE_SIZE : BUILDINGS[e.type].size };
}

function rebuildBlocked(w: World, rt: Runtime): void {
  const { tiles } = w.map;
  rt.occupant.fill(0);
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    rt.blocked[i] = t === Tile.Foret || t === Tile.Eau || t === Tile.Roc ? 1 : 0;
  }
  const stamp = (e: Building | Mine): void => {
    const f = footprint(e);
    for (let y = f.ty; y < f.ty + f.size; y++) {
      for (let x = f.tx; x < f.tx + f.size; x++) {
        if (x < 0 || y < 0 || x >= w.map.w || y >= w.map.h) continue;
        const i = y * w.map.w + x;
        rt.blocked[i] = 1;
        rt.occupant[i] = e.id;
      }
    }
  };
  for (const b of w.buildings) stamp(b);
  for (const m of w.mines) stamp(m);
  rt.blockedDirty = false;
}

export function getEntity(w: World, id: number): Entity | undefined {
  return runtime(w).index.get(id);
}

export function getUnit(w: World, id: number): Unit | undefined {
  const e = getEntity(w, id);
  return e && e.cat === 'unit' ? e : undefined;
}

export function getBuilding(w: World, id: number): Building | undefined {
  const e = getEntity(w, id);
  return e && e.cat === 'building' ? e : undefined;
}

export function isBlocked(w: World, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= w.map.w || y >= w.map.h) return true;
  return runtime(w).blocked[y * w.map.w + x] === 1;
}

/** Recalcule la grille spatiale des unités (une fois par tick). */
export function rebuildBuckets(w: World): void {
  const rt = runtime(w);
  for (const b of rt.buckets) b.length = 0;
  for (const u of w.units) {
    const cx = Math.min(rt.cols - 1, Math.max(0, Math.floor(u.x / rt.cellSize)));
    const cy = Math.min(rt.rows - 1, Math.max(0, Math.floor(u.y / rt.cellSize)));
    rt.buckets[cy * rt.cols + cx]?.push(u);
  }
}

/** Parcourt les unités dans un rayon (en cases) autour d'un point. */
export function forUnitsNear(w: World, x: number, y: number, r: number, fn: (u: Unit) => void): void {
  const rt = runtime(w);
  const x0 = Math.max(0, Math.floor((x - r) / rt.cellSize));
  const x1 = Math.min(rt.cols - 1, Math.floor((x + r) / rt.cellSize));
  const y0 = Math.max(0, Math.floor((y - r) / rt.cellSize));
  const y1 = Math.min(rt.rows - 1, Math.floor((y + r) / rt.cellSize));
  const r2 = r * r;
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const bucket = rt.buckets[cy * rt.cols + cx];
      if (!bucket) continue;
      for (const u of bucket) {
        const dx = u.x - x;
        const dy = u.y - y;
        if (dx * dx + dy * dy <= r2) fn(u);
      }
    }
  }
}
