import { updateUnit } from './behavior';
import { updateProjectiles, updateTower } from './combat';
import { updateProduction } from './economy';
import { updateFog } from './fog';
import { separate } from './movement';
import { rebuildBuckets, runtime } from './runtime';
import { DT, type World } from './types';
import { removeDead } from './world';

/** Avance la simulation d'un pas fixe (1/20 s). Déterministe. */
export function step(w: World): void {
  w.events = [];
  w.tick++;
  runtime(w);
  rebuildBuckets(w);
  for (const u of w.units) if (u.hp > 0) updateUnit(w, u);
  rebuildBuckets(w);
  separate(w);
  for (const b of w.buildings) {
    if (b.hp <= 0) continue;
    b.flash = Math.max(0, b.flash - DT);
    updateProduction(w, b);
    updateTower(w, b);
  }
  updateProjectiles(w);
  removeDead(w);
  if (w.tick % 4 === 0 || w.tick === 1) updateFog(w, 0);
}

export function seconds(w: World): number {
  return w.tick * DT;
}
