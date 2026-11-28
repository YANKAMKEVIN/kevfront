import { commandAttack, commandMove } from './commands';
import type { Building, Team, Unit, World } from './types';
import { UNITS } from '../data/units';
import { center } from './world';

/** Puissance (en population) de l'armée au repos face à toute l'armée adverse. */
export function strongerThanEnemy(w: World, team: Team, home: Unit[]): boolean {
  let enemy = 0;
  for (const u of w.units) if (u.team !== team && u.type !== 'ouvrier') enemy += UNITS[u.type].pop;
  let mine = 0;
  for (const u of home) mine += UNITS[u.type].pop;
  return mine >= enemy * 1.4 || mine >= 60;
}

export function attackNearest(w: World, ai: { team: Team }, army: Unit[]): void {
  if (army.length === 0) return;
  let sx = 0;
  let sy = 0;
  for (const u of army) {
    sx += u.x;
    sy += u.y;
  }
  sx /= army.length;
  sy /= army.length;
  let target: { x: number; y: number } | null = null;
  let bd = Infinity;
  for (const b of w.buildings) {
    if (b.team === ai.team) continue;
    const c = center(b);
    const d = Math.hypot(c.x - sx, c.y - sy);
    if (d < bd) {
      bd = d;
      target = c;
    }
  }
  if (!target) {
    for (const u of w.units) {
      if (u.team === ai.team) continue;
      const d = Math.hypot(u.x - sx, u.y - sy);
      if (d < bd) {
        bd = d;
        target = { x: u.x, y: u.y };
      }
    }
  }
  if (!target) return;
  // Les traînards rejoignent le groupe avant de foncer sur la cible.
  const idle = army.filter((u) => u.order.kind === 'idle' || (u.order.kind === 'move' && u.path.length === 0));
  const far = idle.filter((u) => Math.hypot(u.x - sx, u.y - sy) > 7);
  const ready = idle.filter((u) => Math.hypot(u.x - sx, u.y - sy) <= 7);
  if (far.length) commandMove(w, ai.team, far.map((u) => u.id), sx, sy, true);
  const siege = ready.filter((u) => u.type === 'baliste');
  const others = ready.filter((u) => u.type !== 'baliste');
  if (others.length) commandMove(w, ai.team, others.map((u) => u.id), target.x, target.y, true);
  for (const s of siege) {
    let best: Building | null = null;
    let bdist = Infinity;
    for (const b of w.buildings) {
      if (b.team === ai.team) continue;
      const d = Math.hypot(center(b).x - s.x, center(b).y - s.y);
      if (d < bdist) {
        bdist = d;
        best = b;
      }
    }
    if (best) commandAttack(w, ai.team, [s.id], best.id);
    else commandMove(w, ai.team, [s.id], target.x, target.y, true);
  }
}

export function findThreat(w: World, team: Team, blds: Building[]): { x: number; y: number } | null {
  for (const u of w.units) {
    if (u.team === team) continue;
    for (const b of blds) {
      const c = center(b);
      if (Math.hypot(u.x - c.x, u.y - c.y) < 11) return { x: u.x, y: u.y };
    }
  }
  return null;
}
