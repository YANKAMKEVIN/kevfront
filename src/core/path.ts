import { runtime } from './runtime';
import type { World } from './types';

/** Zone d'arrivée : rectangle de cases (inclusif). */
export interface Goal {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const MAX_EXPANSIONS = 9000;

let gScore = new Float32Array(0);
let parent = new Int32Array(0);
let stamp = new Uint32Array(0);
let closed = new Uint32Array(0);
let generation = 1;

/** Tas binaire minimal sur des indices de cases. */
class Heap {
  items: number[] = [];
  prio: number[] = [];
  push(i: number, p: number): void {
    const a = this.items;
    const pr = this.prio;
    a.push(i);
    pr.push(p);
    let k = a.length - 1;
    while (k > 0) {
      const par = (k - 1) >> 1;
      if ((pr[par] as number) <= p) break;
      a[k] = a[par] as number;
      pr[k] = pr[par] as number;
      k = par;
    }
    a[k] = i;
    pr[k] = p;
  }
  pop(): number {
    const a = this.items;
    const pr = this.prio;
    const top = a[0] as number;
    const li = a.pop() as number;
    const lp = pr.pop() as number;
    if (a.length > 0) {
      let k = 0;
      const n = a.length;
      for (;;) {
        let c = 2 * k + 1;
        if (c >= n) break;
        if (c + 1 < n && (pr[c + 1] as number) < (pr[c] as number)) c++;
        if ((pr[c] as number) >= lp) break;
        a[k] = a[c] as number;
        pr[k] = pr[c] as number;
        k = c;
      }
      a[k] = li;
      pr[k] = lp;
    }
    return top;
  }
  get size(): number {
    return this.items.length;
  }
}

function ensure(n: number): void {
  if (gScore.length >= n) return;
  gScore = new Float32Array(n);
  parent = new Int32Array(n);
  stamp = new Uint32Array(n);
  closed = new Uint32Array(n);
}

function rectDist(x: number, y: number, g: Goal): number {
  const dx = x < g.x0 ? g.x0 - x : x > g.x1 ? x - g.x1 : 0;
  const dy = y < g.y0 ? g.y0 - y : y > g.y1 ? y - g.y1 : 0;
  return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
}

const DIRS: Array<[number, number, number]> = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
];

/**
 * A* 8 directions sans couper les coins. Renvoie la liste des cases à suivre
 * (sans la case de départ). Si le but est inaccessible, mène au plus près.
 */
export function findPath(w: World, sx: number, sy: number, goal: Goal): number[] {
  const { w: W, h: H } = w.map;
  const blocked = runtime(w).blocked;
  ensure(W * H);
  generation++;
  if (generation > 0xfffffff0) {
    stamp.fill(0);
    closed.fill(0);
    generation = 1;
  }
  const gen = generation;
  const start = sy * W + sx;
  const heap = new Heap();
  gScore[start] = 0;
  parent[start] = -1;
  stamp[start] = gen;
  heap.push(start, rectDist(sx, sy, goal));
  let best = start;
  let bestH = rectDist(sx, sy, goal);
  let expansions = 0;
  let found = -1;
  while (heap.size > 0 && expansions < MAX_EXPANSIONS) {
    const cur = heap.pop();
    if (closed[cur] === gen) continue;
    closed[cur] = gen;
    expansions++;
    const cx = cur % W;
    const cy = (cur - cx) / W;
    const hcur = rectDist(cx, cy, goal);
    if (hcur === 0) {
      found = cur;
      break;
    }
    if (hcur < bestH) {
      bestH = hcur;
      best = cur;
    }
    const gc = gScore[cur] as number;
    for (const [dx, dy, cost] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const ni = ny * W + nx;
      const inGoal = nx >= goal.x0 && nx <= goal.x1 && ny >= goal.y0 && ny <= goal.y1;
      if (blocked[ni] && !inGoal) continue;
      if (blocked[ni] && inGoal) {
        // Une case de but bloquée (bâtiment, mine) : on s'arrête à côté.
        if (hcur <= 1.5) {
          found = cur;
          break;
        }
        continue;
      }
      if (dx !== 0 && dy !== 0 && (blocked[cy * W + nx] || blocked[ny * W + cx])) continue;
      const ng = gc + cost;
      if (stamp[ni] === gen && ng >= (gScore[ni] as number)) continue;
      stamp[ni] = gen;
      gScore[ni] = ng;
      parent[ni] = cur;
      heap.push(ni, ng + rectDist(nx, ny, goal) * 1.001);
    }
    if (found >= 0) break;
  }
  const end = found >= 0 ? found : best;
  const out: number[] = [];
  let c = end;
  while (c !== start && c >= 0) {
    out.push(c);
    c = parent[c] as number;
  }
  out.reverse();
  return smooth(w, sx, sy, out);
}

/** Vrai si le segment entre deux centres de cases ne traverse aucune case bloquée. */
export function lineOfSight(w: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const W = w.map.w;
  const blocked = runtime(w).blocked;
  const steps = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 3);
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const fx = x0 + (x1 - x0) * t + 0.5;
    const fy = y0 + (y1 - y0) * t + 0.5;
    // On teste un petit voisinage pour garder une marge autour des obstacles.
    for (const [ox, oy] of [[0, 0], [0.3, 0.3], [-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3]] as const) {
      const tx = Math.floor(fx + ox);
      const ty = Math.floor(fy + oy);
      if (blocked[ty * W + tx]) return false;
    }
  }
  return true;
}

/** Simplifie un chemin en supprimant les cases visibles en ligne droite. */
export function smooth(w: World, sx: number, sy: number, path: number[]): number[] {
  if (path.length <= 2) return path;
  const W = w.map.w;
  const out: number[] = [];
  let ax = sx;
  let ay = sy;
  let i = 0;
  while (i < path.length) {
    let j = Math.min(path.length - 1, i + 24);
    for (; j > i; j--) {
      const p = path[j] as number;
      if (lineOfSight(w, ax, ay, p % W, Math.floor(p / W))) break;
    }
    const p = path[j] as number;
    out.push(p);
    ax = p % W;
    ay = Math.floor(p / W);
    i = j + 1;
  }
  return out;
}
