import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';
import { runtime } from './runtime';
import type { Team, World } from './types';
import { center } from './world';

function stampCircle(w: World, vis: Uint8Array, cx: number, cy: number, r: number): void {
  const W = w.map.w;
  const H = w.map.h;
  const r2 = r * r;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dy * dy <= r2) {
        const i = y * W + x;
        vis[i] = 1;
        w.explored[i] = 1;
      }
    }
  }
}

/** Recalcule ce que voit une équipe et marque les cases découvertes. */
export function updateFog(w: World, team: Team = 0): void {
  const vis = runtime(w).visible;
  vis.fill(0);
  for (const u of w.units) if (u.team === team) stampCircle(w, vis, u.x, u.y, UNITS[u.type].sight);
  for (const b of w.buildings) {
    if (b.team !== team) continue;
    const c = center(b);
    const def = BUILDINGS[b.type];
    stampCircle(w, vis, c.x, c.y, b.built >= 1 ? def.sight : def.size);
  }
}

export function isVisible(w: World, x: number, y: number): boolean {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h) return false;
  return runtime(w).visible[ty * w.map.w + tx] === 1;
}

export function isExplored(w: World, tx: number, ty: number): boolean {
  if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h) return false;
  return w.explored[ty * w.map.w + tx] === 1;
}

/** Révèle toute la carte (fin de partie, tests). */
export function revealAll(w: World): void {
  w.explored.fill(1);
  runtime(w).visible.fill(1);
}
