import { BUILDINGS } from '../data/buildings';
import { TECHS, UNITS } from '../data/units';
import { commandAttack, commandBuild, commandGather, commandMove, commandResearch, commandTrain, placementError, techAvailable } from './commands';
import { nearestDropoff, nearestMine, nearestTree } from './economy';
import { isBlocked } from './runtime';
import type { Building, BuildingType, Team, TechId, Unit, UnitType, World } from './types';
import { canAfford, center, popCap, popUsed, requirementMet } from './world';

export type AiLevel = 'facile' | 'normal' | 'difficile' | 'bot';

export interface AiState {
  team: Team;
  level: AiLevel;
  /** L'IA attaque-t-elle ? (désactivé pour certaines missions). */
  aggressive: boolean;
  /** L'IA construit-elle de nouveaux bâtiments ? */
  builds: boolean;
  waves: number;
  lastAttack: number;
  /** Identifiants des unités de la vague d'attaque en cours. */
  wave: number[];
  /** Seconde à partir de laquelle la première attaque est possible. */
  firstAttack: number;
}

interface LevelCfg {
  workers: number;
  wave: number;
  waveGrow: number;
  firstAttack: number;
  plan: BuildingType[];
  think: number;
  reserve: number;
}

const LEVELS: Record<AiLevel, LevelCfg> = {
  facile: { workers: 9, wave: 5, waveGrow: 1, firstAttack: 420, plan: ['caserne', 'foyer', 'foyer', 'forge'], think: 30, reserve: 0 },
  normal: { workers: 14, wave: 8, waveGrow: 2, firstAttack: 300, plan: ['caserne', 'foyer', 'comptoir', 'foyer', 'forge', 'ecurie', 'tour', 'foyer'], think: 16, reserve: 0 },
  difficile: { workers: 20, wave: 10, waveGrow: 3, firstAttack: 240, plan: ['caserne', 'foyer', 'comptoir', 'foyer', 'forge', 'ecurie', 'tour', 'atelier', 'caserne', 'foyer', 'tour'], think: 10, reserve: 0 },
  bot: { workers: 22, wave: 16, waveGrow: 2, firstAttack: 300, plan: ['caserne', 'foyer', 'comptoir', 'foyer', 'caserne', 'forge', 'ecurie', 'foyer', 'atelier', 'foyer', 'tour'], think: 8, reserve: 0 },
};

export function newAi(team: Team, level: AiLevel, opts: Partial<Pick<AiState, 'aggressive' | 'builds' | 'firstAttack'>> = {}): AiState {
  return {
    team, level, aggressive: opts.aggressive ?? true, builds: opts.builds ?? true,
    waves: 0, lastAttack: 0, wave: [], firstAttack: opts.firstAttack ?? LEVELS[level].firstAttack,
  };
}

export function aiThinkInterval(ai: AiState): number {
  return LEVELS[ai.level].think;
}

/** Une décision de l'IA (appelée périodiquement). */
export function aiThink(w: World, ai: AiState): void {
  const team = ai.team;
  const mine = w.units.filter((u) => u.team === team);
  const workers = mine.filter((u) => u.type === 'ouvrier');
  const army = mine.filter((u) => u.type !== 'ouvrier');
  const blds = w.buildings.filter((b) => b.team === team);
  if (blds.length === 0 && army.length > 0) {
    attackNearest(w, ai, army);
    return;
  }
  economy(w, ai, workers, blds);
  if (ai.builds) construction(w, ai, workers, blds);
  research(w, ai, blds);
  military(w, ai, army, blds);
}

function economy(w: World, ai: AiState, workers: Unit[], blds: Building[]): void {
  const cfg = LEVELS[ai.level];
  const team = ai.team;
  const halls = blds.filter((b) => b.type === 'citadelle' && b.built >= 1);
  if (workers.length < cfg.workers) {
    for (const h of halls) if (h.queue.length < 2) commandTrain(w, team, h.id, 'ouvrier');
  }
  const stock = w.players[team].stock;
  let a = workers.filter((u) => u.lastGather?.res === 'ambre' && u.order.kind !== 'idle').length;
  let b = workers.filter((u) => u.lastGather?.res === 'bois' && u.order.kind !== 'idle').length;
  // Le besoin se règle sur les stocks : on renforce la ressource la plus rare.
  const bias = stock.bois > stock.ambre + 300 ? 2.2 : stock.ambre > stock.bois + 300 ? 0.6 : 1.25;
  for (const u of workers) {
    if (u.order.kind !== 'idle') continue;
    const drop = nearestDropoff(w, u);
    const from = drop ? center(drop) : u;
    const wantAmbre = a <= b * bias;
    const m = nearestMine(w, from.x, from.y, 16) ?? nearestMine(w, from.x, from.y);
    const t = nearestTree(w, from.x, from.y, 14);
    if ((wantAmbre || t < 0) && m) {
      commandGather(w, team, [u.id], -1, m.id);
      a++;
    } else if (t >= 0) {
      commandGather(w, team, [u.id], t, 0);
      b++;
    }
  }
  // Rééquilibrage : un bûcheron passe à l'ambre si le bois déborde (et inversement).
  if (w.tick % 60 < LEVELS[ai.level].think) {
    const from = bias > 2 ? 'bois' : bias < 1 ? 'ambre' : null;
    const u = from && workers.find((x) => x.order.kind === 'gather' && x.order.res === from && !x.carry);
    if (u) {
      const m = nearestMine(w, u.x, u.y);
      const t = nearestTree(w, u.x, u.y, 14);
      if (from === 'bois' && m) commandGather(w, team, [u.id], -1, m.id);
      else if (from === 'ambre' && t >= 0) commandGather(w, team, [u.id], t, 0);
    }
  }
}

/** Gisement à exploiter loin de tout dépôt : justifie un comptoir avancé. */
function expansionMine(w: World, blds: Building[]): { x: number; y: number } | null {
  const drops = blds.filter((b) => BUILDINGS[b.type].dropoff);
  if (drops.length === 0) return null;
  const near = w.mines.some((m) => drops.some((d) => Math.hypot(center(d).x - center(m).x, center(d).y - center(m).y) < 9));
  if (near) return null;
  const hall = drops[0] as Building;
  const m = nearestMine(w, center(hall).x, center(hall).y);
  return m ? center(m) : null;
}

function underConstruction(blds: Building[]): Building[] {
  return blds.filter((b) => b.built < 1);
}

function construction(w: World, ai: AiState, workers: Unit[], blds: Building[]): void {
  const team = ai.team;
  const cfg = LEVELS[ai.level];
  const pending = underConstruction(blds);
  // Envoie un ouvrier sur chaque chantier abandonné.
  for (const p of pending) {
    const busy = workers.some((u) => u.order.kind === 'build' && u.order.target === p.id);
    if (!busy) {
      const builder = pickBuilder(workers, p);
      if (builder) builder.order = { kind: 'build', target: p.id };
    }
  }
  const maxPending = ai.level === 'difficile' || ai.level === 'bot' ? 2 : 1;
  if (pending.length >= maxPending || workers.length < 4) return;
  const hall = blds.find((b) => b.type === 'citadelle');
  if (!hall) return;
  let want: BuildingType | null = null;
  const used = popUsed(w, team);
  const cap = popCap(w, team);
  const housesPending = pending.some((b) => b.type === 'foyer');
  const producers = blds.filter((b) => BUILDINGS[b.type].trains.length > 0).length;
  if (cap < 120 && cap - used <= 2 + producers * 2 && !housesPending) want = 'foyer';
  const exp = !want && !pending.some((b) => b.type === 'comptoir') ? expansionMine(w, blds) : null;
  if (exp && canAfford(w.players[team], BUILDINGS.comptoir.cost)) {
    const spot = spiral(w, team, 'comptoir', Math.floor(exp.x), Math.floor(exp.y), 2, 7);
    const builder = spot && pickBuilder(workers, spot);
    if (spot && builder) {
      commandBuild(w, team, [builder.id], 'comptoir', spot.tx, spot.ty);
      return;
    }
  }
  if (!want) {
    const counts: Partial<Record<BuildingType, number>> = {};
    for (const t of cfg.plan) {
      counts[t] = (counts[t] ?? 0) + 1;
      const have = blds.filter((b) => b.type === t).length;
      if (have < (counts[t] as number)) {
        if (t === 'comptoir' && !needOutpost(w, blds)) continue;
        want = t;
        break;
      }
    }
  }
  if (!want || !requirementMet(w, team, want) || !canAfford(w.players[team], BUILDINGS[want].cost)) return;
  const spot = findSpot(w, team, want, hall);
  if (!spot) return;
  const builder = pickBuilder(workers, spot);
  if (!builder) return;
  commandBuild(w, team, [builder.id], want, spot.tx, spot.ty);
}

function needOutpost(w: World, blds: Building[]): boolean {
  const hall = blds.find((b) => b.type === 'citadelle');
  if (!hall) return false;
  const c = center(hall);
  return nearestTree(w, c.x, c.y, 7) < 0;
}

function pickBuilder(workers: Unit[], near: { tx: number; ty: number }): Unit | null {
  let best: Unit | null = null;
  let bd = Infinity;
  for (const u of workers) {
    if (u.order.kind === 'build') continue;
    const d = Math.hypot(u.x - near.tx, u.y - near.ty) + (u.carry ? 3 : 0);
    if (d < bd) {
      bd = d;
      best = u;
    }
  }
  return best;
}

/** Cherche un emplacement en spirale autour de la citadelle, en gardant des allées libres. */
export function findSpot(w: World, team: Team, type: BuildingType, hall: Building): { tx: number; ty: number } | null {
  const s = BUILDINGS[type].size;
  const c = center(hall);
  if (type === 'comptoir') {
    const t = nearestTree(w, c.x, c.y, 18);
    if (t >= 0) {
      const tx = t % w.map.w;
      const ty = Math.floor(t / w.map.w);
      const spot = spiral(w, team, type, tx, ty, s, 6);
      if (spot) return spot;
    }
  }
  return spiral(w, team, type, Math.floor(c.x), Math.floor(c.y), s, 14);
}

function spiral(w: World, team: Team, type: BuildingType, cx: number, cy: number, s: number, maxR: number): { tx: number; ty: number } | null {
  for (let r = 3; r <= maxR; r++) {
    for (let k = 0; k < 8 * r; k++) {
      const ang = (k / (8 * r)) * Math.PI * 2 + (w.tick % 7);
      const tx = Math.round(cx + Math.cos(ang) * r - s / 2);
      const ty = Math.round(cy + Math.sin(ang) * r - s / 2);
      if (placementError(w, team, type, tx, ty)) continue;
      if (!hasMargin(w, tx, ty, s)) continue;
      return { tx, ty };
    }
  }
  return null;
}

function hasMargin(w: World, tx: number, ty: number, s: number): boolean {
  for (let y = ty - 1; y <= ty + s; y++) {
    for (let x = tx - 1; x <= tx + s; x++) {
      const edge = x === tx - 1 || x === tx + s || y === ty - 1 || y === ty + s;
      if (edge && isBlocked(w, x, y)) return false;
    }
  }
  return true;
}

function research(w: World, ai: AiState, blds: Building[]): void {
  if (ai.level === 'facile') return;
  const forge = blds.find((b) => b.type === 'forge' && b.built >= 1 && b.queue.length === 0);
  if (!forge) return;
  const order: TechId[] = ['lames', 'cottes', 'fleches'];
  for (const t of order) {
    if (!techAvailable(w, ai.team, t)) continue;
    const c = TECHS[t].cost;
    const p = w.players[ai.team].stock;
    if (p.ambre >= c.ambre + 150 && p.bois >= c.bois + 100) commandResearch(w, ai.team, forge.id, t);
    return;
  }
}

const COMPOSITION: Array<[UnitType, number]> = [['lancier', 3], ['archer', 3], ['chevalier', 2], ['baliste', 1]];

function military(w: World, ai: AiState, army: Unit[], blds: Building[]): void {
  const team = ai.team;
  const cfg = LEVELS[ai.level];
  const counts: Partial<Record<UnitType, number>> = {};
  for (const u of army) counts[u.type] = (counts[u.type] ?? 0) + 1;
  for (const b of blds) {
    if (b.built < 1 || b.queue.length >= 2) continue;
    const options: UnitType[] = BUILDINGS[b.type].trains.filter((t) => t !== 'ouvrier');
    if (options.length === 0) continue;
    // Choisit l'unité la plus en retard sur la composition voulue.
    let pick: UnitType | null = null;
    let worst = Infinity;
    for (const [t, weight] of COMPOSITION) {
      if (!options.includes(t)) continue;
      const ratio = (counts[t] ?? 0) / weight;
      if (ratio < worst) {
        worst = ratio;
        pick = t;
      }
    }
    if (pick && canAfford(w.players[team], UNITS[pick].cost)) {
      commandTrain(w, team, b.id, pick);
      counts[pick] = (counts[pick] ?? 0) + 1;
    }
  }
  const inWave = new Set(ai.wave);
  const home = army.filter((u) => !inWave.has(u.id));
  const threat = findThreat(w, team, blds);
  if (threat) {
    const defenders = home.filter((u) => u.order.kind === 'idle' || u.order.kind === 'move');
    if (defenders.length) commandMove(w, team, defenders.map((u) => u.id), threat.x, threat.y, true);
  } else if (blds[0]) {
    // Les nouvelles recrues se rassemblent devant la citadelle.
    const hall = blds.find((b) => b.type === 'citadelle') ?? blds[0];
    const c = center(hall);
    const enemy = w.buildings.find((b) => b.team !== team);
    const ang = enemy ? Math.atan2(center(enemy).y - c.y, center(enemy).x - c.x) : 0;
    const rx = c.x + Math.cos(ang) * 5;
    const ry = c.y + Math.sin(ang) * 5;
    const loose = home.filter((u) => u.order.kind === 'idle' && Math.hypot(u.x - rx, u.y - ry) > 4);
    if (loose.length) commandMove(w, team, loose.map((u) => u.id), rx, ry, true);
  }
  if (!ai.aggressive) return;
  const secs = w.tick / 20;
  const need = cfg.wave + ai.waves * cfg.waveGrow;
  ai.wave = ai.wave.filter((id) => army.some((u) => u.id === id));
  // Le bot évalue le rapport de force avant de lancer une vague.
  const enemyArmy = ai.level === 'bot' ? w.units.filter((u) => u.team !== team && u.type !== 'ouvrier').reduce((n, u) => n + UNITS[u.type].pop, 0) : 0;
  const homePower = home.reduce((n, u) => n + UNITS[u.type].pop, 0);
  const strongEnough = ai.level !== 'bot' || homePower >= enemyArmy * 1.4 || homePower >= 60;
  if (ai.wave.length === 0 && secs >= ai.firstAttack && home.length >= need && !threat && strongEnough) {
    ai.wave = home.map((u) => u.id);
    ai.waves++;
    ai.lastAttack = w.tick;
  }
  if (ai.wave.length > 0) {
    const wave = army.filter((u) => ai.wave.includes(u.id));
    // Une vague décimée rentre se refaire une santé.
    if (wave.length < Math.max(2, need * 0.25) && blds[0]) {
      const c = center(blds[0]);
      commandMove(w, team, ai.wave, c.x, c.y, false);
      ai.wave = [];
      return;
    }
    attackNearest(w, ai, wave);
  }
}

function attackNearest(w: World, ai: AiState, army: Unit[]): void {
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

function findThreat(w: World, team: Team, blds: Building[]): { x: number; y: number } | null {
  for (const u of w.units) {
    if (u.team === team) continue;
    for (const b of blds) {
      const c = center(b);
      if (Math.hypot(u.x - c.x, u.y - c.y) < 11) return { x: u.x, y: u.y };
    }
  }
  return null;
}
