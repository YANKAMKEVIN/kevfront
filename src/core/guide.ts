import type { Mine, Unit, World } from './types';

/**
 * Premier geste guidé de la toute première mission : une main désigne un ouvrier, puis,
 * une fois l'ouvrier choisi, le gisement d'ambre le plus proche. Le guidage s'arrête pour
 * de bon dès qu'un ouvrier du joueur récolte. Module pur : il lit le monde et la sélection,
 * et écrit sa réponse dans un objet fourni (aucune allocation, il est appelé à chaque image).
 */
export type GuideKind = 'ouvrier' | 'ambre' | 'aucun';

export interface GuideStep {
  kind: GuideKind;
  /** Entité désignée (0 si aucune). */
  id: number;
  /** Position monde du point à toucher. */
  x: number;
  y: number;
}

/** Consigne affichée près de la main, au doigt et à la souris. */
export function guideText(kind: GuideKind, touch: boolean): string {
  if (kind === 'ouvrier') return touch ? 'Touchez un ouvrier' : 'Cliquez sur un ouvrier';
  if (kind === 'ambre') return touch ? 'Touchez l’ambre : il ira récolter' : 'Clic droit sur l’ambre : il ira récolter';
  return '';
}

export function emptyStep(): GuideStep {
  return { kind: 'aucun', id: 0, x: 0, y: 0 };
}

const isWorker = (u: Unit): boolean => u.team === 0 && u.type === 'ouvrier' && u.hp > 0;

/** Un ouvrier du joueur récolte déjà : le premier geste est fait. */
export function guideFinished(w: World): boolean {
  for (const u of w.units) if (isWorker(u) && (u.order.kind === 'gather' || u.order.kind === 'return')) return true;
  return false;
}

function nearestMine(w: World, x: number, y: number): Mine | null {
  let best: Mine | null = null;
  let bd = Infinity;
  for (const m of w.mines) {
    if (m.amount <= 0 || w.explored[m.ty * w.map.w + m.tx] !== 1) continue;
    const d = (m.tx + 1 - x) ** 2 + (m.ty + 1 - y) ** 2;
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** Ce que la main doit désigner, écrit dans `out` ; renvoie `out.kind`. */
export function guideStep(w: World, selected: ReadonlySet<number>, out: GuideStep): GuideKind {
  out.kind = 'aucun';
  out.id = 0;
  if (w.outcome !== 'en-cours' || guideFinished(w)) return out.kind;
  let chosen: Unit | null = null;
  let first: Unit | null = null;
  for (const u of w.units) {
    if (!isWorker(u)) continue;
    first ??= u;
    if (selected.has(u.id)) {
      chosen = u;
      break;
    }
  }
  if (chosen) {
    const m = nearestMine(w, chosen.x, chosen.y);
    if (!m) return out.kind;
    out.kind = 'ambre';
    out.id = m.id;
    out.x = m.tx + 1;
    out.y = m.ty + 1;
    return out.kind;
  }
  if (first) {
    out.kind = 'ouvrier';
    out.id = first.id;
    // Le corps de l'ouvrier est dessiné au-dessus de ses pieds (comme GameView.entityAt).
    out.x = first.x;
    out.y = first.y - 0.4;
  }
  return out.kind;
}
