import { UNITS } from '../data/units';
import { findPath, type Goal } from './path';
import { forUnitsNear, isBlocked, runtime } from './runtime';
import { DT, type Entity, type Unit, type World } from './types';
import { entitySize } from './world';

export function goalForEntity(e: Entity): Goal {
  if (e.cat === 'unit') {
    const x = Math.floor(e.x);
    const y = Math.floor(e.y);
    return { x0: x, y0: y, x1: x, y1: y };
  }
  const s = entitySize(e);
  return { x0: e.tx, y0: e.ty, x1: e.tx + s - 1, y1: e.ty + s - 1 };
}

export function goalForPoint(x: number, y: number): Goal {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  return { x0: tx, y0: ty, x1: tx, y1: ty };
}

function goalKey(w: World, g: Goal): number {
  return (g.y0 * w.map.w + g.x0) * 7 + (g.x1 - g.x0);
}

/** Calcule un chemin si le but a changé ou si le chemin est périmé. */
export function ensurePath(w: World, u: Unit, g: Goal, force = false): void {
  const key = goalKey(w, g);
  if (!force && u.pathGoal === key && u.repath > 0) return;
  const sx = Math.floor(u.x);
  const sy = Math.floor(u.y);
  u.path = findPath(w, sx, sy, g);
  u.pathIdx = 0;
  u.pathGoal = key;
  u.repath = 3 + (u.id % 7) * 0.15;
}

export function clearPath(u: Unit): void {
  u.path = [];
  u.pathIdx = 0;
  u.pathGoal = -1;
}

/**
 * Avance le long du chemin. Renvoie vrai quand le dernier point est atteint.
 * `final` permet de viser un point précis à la fin plutôt que le centre de la case.
 */
export function followPath(w: World, u: Unit, final?: { x: number; y: number }): boolean {
  u.repath -= DT;
  const W = w.map.w;
  const speed = UNITS[u.type].speed * DT;
  let budget = speed;
  while (budget > 0 && u.pathIdx < u.path.length) {
    const p = u.path[u.pathIdx] as number;
    const last = u.pathIdx === u.path.length - 1;
    let tx = (p % W) + 0.5;
    let ty = Math.floor(p / W) + 0.5;
    if (last && final && Math.floor(final.x) === p % W && Math.floor(final.y) === Math.floor(p / W)) {
      tx = final.x;
      ty = final.y;
    }
    const dx = tx - u.x;
    const dy = ty - u.y;
    const d = Math.hypot(dx, dy);
    if (d <= budget || (!last && d < 0.35)) {
      const step = Math.min(d, budget);
      if (d > 0) {
        u.x += (dx / d) * step;
        u.y += (dy / d) * step;
        u.facing = Math.atan2(dy, dx);
      }
      budget -= step;
      u.pathIdx++;
    } else {
      u.x += (dx / d) * budget;
      u.y += (dy / d) * budget;
      u.facing = Math.atan2(dy, dx);
      budget = 0;
    }
  }
  if (budget < speed) u.anim += DT * UNITS[u.type].speed;
  return u.pathIdx >= u.path.length;
}

/** Fait un pas direct vers un point (pour les derniers centimètres). */
export function stepToward(u: Unit, x: number, y: number): boolean {
  const dx = x - u.x;
  const dy = y - u.y;
  const d = Math.hypot(dx, dy);
  const s = UNITS[u.type].speed * DT;
  if (d <= s) {
    u.x = x;
    u.y = y;
    return true;
  }
  u.x += (dx / d) * s;
  u.y += (dy / d) * s;
  u.facing = Math.atan2(dy, dx);
  u.anim += DT * UNITS[u.type].speed;
  return false;
}

/** Écarte les unités qui se chevauchent et les sort des cases bloquées. */
export function separate(w: World): void {
  const rt = runtime(w);
  for (const u of w.units) {
    const ru = UNITS[u.type].radius;
    let px = 0;
    let py = 0;
    forUnitsNear(w, u.x, u.y, 1, (o) => {
      if (o === u) return;
      const ro = UNITS[o.type].radius;
      const dx = u.x - o.x;
      const dy = u.y - o.y;
      const d2 = dx * dx + dy * dy;
      const min = (ru + ro) * 0.9;
      if (d2 >= min * min) return;
      const d = Math.sqrt(d2) || 0.01;
      const push = (min - d) * 0.5;
      // Les unités au travail (récolte, construction) sont moins bousculées.
      const busy = u.order.kind === 'gather' || u.order.kind === 'build' || u.order.kind === 'hold';
      const k = busy ? 0.25 : 1;
      const ang = d2 === 0 ? (u.id % 8) * 0.785 : 0;
      px += (d2 === 0 ? Math.cos(ang) : dx / d) * push * k;
      py += (d2 === 0 ? Math.sin(ang) : dy / d) * push * k;
    });
    const lim = 0.08;
    u.x += Math.max(-lim, Math.min(lim, px));
    u.y += Math.max(-lim, Math.min(lim, py));
    resolveStatic(w, u, rt.blocked);
  }
}

function resolveStatic(w: World, u: Unit, blocked: Uint8Array): void {
  const W = w.map.w;
  const H = w.map.h;
  u.x = Math.max(0.3, Math.min(W - 0.3, u.x));
  u.y = Math.max(0.3, Math.min(H - 0.3, u.y));
  const tx = Math.floor(u.x);
  const ty = Math.floor(u.y);
  if (!blocked[ty * W + tx]) {
    // Repousse du bord des cases bloquées voisines.
    const r = UNITS[u.type].radius * 0.8;
    const fx = u.x - tx;
    const fy = u.y - ty;
    if (fx < r && isBlocked(w, tx - 1, ty)) u.x = tx + r;
    if (fx > 1 - r && isBlocked(w, tx + 1, ty)) u.x = tx + 1 - r;
    if (fy < r && isBlocked(w, tx, ty - 1)) u.y = ty + r;
    if (fy > 1 - r && isBlocked(w, tx, ty + 1)) u.y = ty + 1 - r;
    return;
  }
  const free = nearestFree(w, tx, ty, 6);
  if (free) {
    u.x = free.x + 0.5;
    u.y = free.y + 0.5;
  }
}

/** Case libre la plus proche (recherche en anneaux). */
export function nearestFree(w: World, tx: number, ty: number, maxR: number): { x: number; y: number } | null {
  if (!isBlocked(w, tx, ty)) return { x: tx, y: ty };
  for (let r = 1; r <= maxR; r++) {
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    for (let y = ty - r; y <= ty + r; y++) {
      for (let x = tx - r; x <= tx + r; x++) {
        if (Math.max(Math.abs(x - tx), Math.abs(y - ty)) !== r) continue;
        if (isBlocked(w, x, y)) continue;
        const d = (x - tx) ** 2 + (y - ty) ** 2;
        if (d < bd) {
          bd = d;
          best = { x, y };
        }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Répartit des destinations autour d'un point pour un groupe d'unités. */
export function formationSlots(w: World, x: number, y: number, n: number): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const used = new Set<number>();
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  for (let r = 0; out.length < n && r < 12; r++) {
    for (let yy = cy - r; yy <= cy + r && out.length < n; yy++) {
      for (let xx = cx - r; xx <= cx + r && out.length < n; xx++) {
        if (Math.max(Math.abs(xx - cx), Math.abs(yy - cy)) !== r) continue;
        if (isBlocked(w, xx, yy)) continue;
        const k = yy * w.map.w + xx;
        if (used.has(k)) continue;
        used.add(k);
        out.push(r === 0 ? { x, y } : { x: xx + 0.5, y: yy + 0.5 });
      }
    }
  }
  while (out.length < n) out.push({ x, y });
  return out;
}
