import { commandMove } from './commands';
import { isExplored } from './fog';
import type { Team, Unit, World } from './types';

/**
 * Éclaireur de l'IA. Seul le camp du joueur (équipe 0) doit avoir exploré une
 * case pour y bâtir : une IA qui joue ce camp (pilote automatique, matchs IA
 * contre IA) doit donc envoyer quelqu'un découvrir un emplacement avant de
 * pouvoir y poser un comptoir.
 */
export interface ScoutState {
  team: Team;
  /** Identifiant de l'unité partie en reconnaissance (0 : aucune). */
  scout?: number;
}

/** Vrai si toutes les cases d'un carré de côté `s` autour de (x, y) sont découvertes. */
export function areaExplored(w: World, team: Team, x: number, y: number, s = 2): boolean {
  if (team !== 0) return true;
  const x0 = Math.floor(x - s / 2);
  const y0 = Math.floor(y - s / 2);
  for (let ty = y0; ty < y0 + s; ty++) for (let tx = x0; tx < x0 + s; tx++) if (!isExplored(w, tx, ty)) return false;
  return true;
}

/**
 * Envoie un éclaireur vers (x, y) si la zone n'est pas découverte. Renvoie vrai
 * tant que la zone reste à découvrir (l'appelant attend alors pour bâtir).
 */
export function exploreToward(w: World, ai: ScoutState, units: Unit[], x: number, y: number): boolean {
  if (areaExplored(w, ai.team, x, y)) return false;
  const current = ai.scout ? units.find((u) => u.id === ai.scout) : undefined;
  if (current && current.order.kind === 'move' && current.path.length > 0) return true;
  const scout = pickScout(units, x, y);
  if (!scout) return true;
  commandMove(w, ai.team, [scout.id], x, y, false);
  ai.scout = scout.id;
  return true;
}

/** Une unité militaire au repos de préférence, sinon un ouvrier libre (pas chargé, pas sur un chantier). */
function pickScout(units: Unit[], x: number, y: number): Unit | null {
  let best: Unit | null = null;
  let bd = Infinity;
  for (const u of units) {
    const soldier = u.type !== 'ouvrier';
    if (soldier ? u.order.kind !== 'idle' : u.order.kind === 'build' || u.carry) continue;
    const d = Math.hypot(u.x - x, u.y - y) + (soldier ? 0 : 1000);
    if (d < bd) {
      bd = d;
      best = u;
    }
  }
  return best;
}
