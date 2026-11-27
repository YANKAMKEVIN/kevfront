import { BUILDINGS } from '../data/buildings';
import { TECHS, UNITS } from '../data/units';
import { isHostile } from './combat';
import { clearPath, formationSlots } from './movement';
import { getEntity, isBlocked, runtime } from './runtime';
import { Tile, type BuildingType, type Order, type TechId, type Team, type Unit, type UnitType, type World } from './types';
import { addBuilding, canAfford, pay, refund, requirementMet } from './world';

export const QUEUE_MAX = 6;

function ownUnits(w: World, ids: number[], team: Team): Unit[] {
  const out: Unit[] = [];
  for (const id of ids) {
    const e = getEntity(w, id);
    if (e && e.cat === 'unit' && e.team === team && e.hp > 0) out.push(e);
  }
  return out;
}

function give(u: Unit, o: Order): void {
  u.order = o;
  clearPath(u);
  u.stuck = 0;
  u.workTimer = 0;
}

export function commandMove(w: World, team: Team, ids: number[], x: number, y: number, attackMove = false): number {
  const units = ownUnits(w, ids, team);
  const slots = formationSlots(w, x, y, units.length);
  // Les unités les plus proches prennent les places centrales.
  const sorted = [...units].sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
  sorted.forEach((u, i) => {
    const s = slots[i] ?? { x, y };
    give(u, { kind: 'move', x: s.x, y: s.y, attackMove });
  });
  return units.length;
}

export function commandAttack(w: World, team: Team, ids: number[], target: number): number {
  const t = getEntity(w, target);
  if (!isHostile(t, team)) return 0;
  const units = ownUnits(w, ids, team);
  for (const u of units) give(u, { kind: 'attack', target });
  return units.length;
}

export function commandStop(w: World, team: Team, ids: number[], hold = false): void {
  for (const u of ownUnits(w, ids, team)) give(u, hold ? { kind: 'hold' } : { kind: 'idle' });
}

export function commandGather(w: World, team: Team, ids: number[], tile: number, mineId: number): number {
  const workers = ownUnits(w, ids, team).filter((u) => u.type === 'ouvrier');
  for (const u of workers) {
    if (mineId) give(u, { kind: 'gather', res: 'ambre', mine: mineId, tile: -1 });
    else give(u, { kind: 'gather', res: 'bois', mine: 0, tile });
  }
  return workers.length;
}

export function commandBuildHelp(w: World, team: Team, ids: number[], building: number): number {
  const b = getEntity(w, building);
  if (!b || b.cat !== 'building' || b.team !== team) return 0;
  const workers = ownUnits(w, ids, team).filter((u) => u.type === 'ouvrier');
  for (const u of workers) give(u, { kind: 'build', target: building });
  return workers.length;
}

/** Commande contextuelle (clic droit / toucher) : attaque, récolte, construit ou déplace. */
export function commandSmart(w: World, team: Team, ids: number[], x: number, y: number): string {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= w.map.w || ty >= w.map.h) return 'none';
  const units = ownUnits(w, ids, team);
  if (units.length === 0) return 'none';
  const enemy = pickEnemyAt(w, team, x, y);
  if (enemy) {
    commandAttack(w, team, ids, enemy);
    return 'attack';
  }
  const occ = runtime(w).occupant[ty * w.map.w + tx] ?? 0;
  const ent = occ ? getEntity(w, occ) : undefined;
  const workers = units.filter((u) => u.type === 'ouvrier').map((u) => u.id);
  const others = units.filter((u) => u.type !== 'ouvrier').map((u) => u.id);
  let res = 'move';
  if (workers.length > 0) {
    if (ent && ent.cat === 'mine') {
      commandGather(w, team, workers, -1, ent.id);
      res = 'gather';
    } else if (w.map.tiles[ty * w.map.w + tx] === Tile.Foret) {
      commandGather(w, team, workers, ty * w.map.w + tx, 0);
      res = 'gather';
    } else if (ent && ent.cat === 'building' && ent.team === team && (ent.built < 1 || ent.hp < BUILDINGS[ent.type].hp)) {
      commandBuildHelp(w, team, workers, ent.id);
      res = 'build';
    } else if (ent && ent.cat === 'building' && ent.team === team && BUILDINGS[ent.type].dropoff) {
      for (const u of ownUnits(w, workers, team)) if (u.carry) give(u, { kind: 'return' });
      res = 'return';
    } else {
      commandMove(w, team, workers, x, y);
    }
  }
  if (others.length > 0) commandMove(w, team, others, x, y, false);
  return res;
}

export function pickEnemyAt(w: World, team: Team, x: number, y: number): number {
  let best = 0;
  let bd = 0.7;
  for (const u of w.units) {
    if (u.team === team) continue;
    const d = Math.hypot(u.x - x, u.y - y) - UNITS[u.type].radius;
    if (d < bd) {
      bd = d;
      best = u.id;
    }
  }
  if (best) return best;
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const occ = runtime(w).occupant[ty * w.map.w + tx] ?? 0;
  const e = occ ? getEntity(w, occ) : undefined;
  return e && e.cat === 'building' && e.team !== team ? e.id : 0;
}

export type PlaceError = 'hors-carte' | 'occupe' | 'inexplore' | null;

export function placementError(w: World, team: Team, type: BuildingType, tx: number, ty: number): PlaceError {
  const s = BUILDINGS[type].size;
  if (tx < 1 || ty < 1 || tx + s > w.map.w - 1 || ty + s > w.map.h - 1) return 'hors-carte';
  for (let y = ty; y < ty + s; y++) {
    for (let x = tx; x < tx + s; x++) {
      if (isBlocked(w, x, y)) return 'occupe';
      if (team === 0 && w.explored[y * w.map.w + x] !== 1) return 'inexplore';
    }
  }
  for (const u of w.units) {
    if (u.team !== team && u.x > tx - 0.2 && u.x < tx + s + 0.2 && u.y > ty - 0.2 && u.y < ty + s + 0.2) return 'occupe';
  }
  return null;
}

export type BuildError = PlaceError | 'ressources' | 'prerequis' | 'ouvrier';

/** Pose des fondations et y envoie les ouvriers donnés. */
export function commandBuild(w: World, team: Team, ids: number[], type: BuildingType, tx: number, ty: number): { error: BuildError; id: number } {
  const workers = ownUnits(w, ids, team).filter((u) => u.type === 'ouvrier');
  if (workers.length === 0) return { error: 'ouvrier', id: 0 };
  if (!requirementMet(w, team, type)) return { error: 'prerequis', id: 0 };
  const err = placementError(w, team, type, tx, ty);
  if (err) return { error: err, id: 0 };
  const def = BUILDINGS[type];
  if (!pay(w.players[team], def.cost)) return { error: 'ressources', id: 0 };
  const b = addBuilding(w, type, team, tx, ty, 0);
  for (const u of workers) give(u, { kind: 'build', target: b.id });
  return { error: null, id: b.id };
}

export type TrainError = 'ressources' | 'file' | 'impossible' | 'prerequis' | null;

export function commandTrain(w: World, team: Team, buildingId: number, type: UnitType): TrainError {
  const b = getEntity(w, buildingId);
  if (!b || b.cat !== 'building' || b.team !== team || b.built < 1) return 'impossible';
  if (!BUILDINGS[b.type].trains.includes(type)) return 'impossible';
  if (b.queue.length >= QUEUE_MAX) return 'file';
  if (!pay(w.players[team], UNITS[type].cost)) return 'ressources';
  b.queue.push({ kind: 'unit', id: type, progress: 0 });
  return null;
}

export function techAvailable(w: World, team: Team, tech: TechId): boolean {
  if (w.players[team].techs.includes(tech)) return false;
  return !w.buildings.some((b) => b.team === team && b.queue.some((q) => q.kind === 'tech' && q.id === tech));
}

export function commandResearch(w: World, team: Team, buildingId: number, tech: TechId): TrainError {
  const b = getEntity(w, buildingId);
  if (!b || b.cat !== 'building' || b.team !== team || b.built < 1) return 'impossible';
  if (!BUILDINGS[b.type].techs.includes(tech) || !techAvailable(w, team, tech)) return 'impossible';
  if (b.queue.length >= QUEUE_MAX) return 'file';
  if (!canAfford(w.players[team], TECHS[tech].cost)) return 'ressources';
  pay(w.players[team], TECHS[tech].cost);
  b.queue.push({ kind: 'tech', id: tech, progress: 0 });
  return null;
}

export function commandCancel(w: World, team: Team, buildingId: number, index: number): boolean {
  const b = getEntity(w, buildingId);
  if (!b || b.cat !== 'building' || b.team !== team) return false;
  const item = b.queue[index];
  if (!item) return false;
  b.queue.splice(index, 1);
  refund(w.players[team], item.kind === 'unit' ? UNITS[item.id as UnitType].cost : TECHS[item.id as TechId].cost);
  return true;
}

/** Annule un chantier non terminé : 75 % des ressources sont rendues. */
export function commandDemolish(w: World, team: Team, buildingId: number): boolean {
  const b = getEntity(w, buildingId);
  if (!b || b.cat !== 'building' || b.team !== team || b.built >= 1) return false;
  refund(w.players[team], BUILDINGS[b.type].cost, 0.75);
  b.hp = 0;
  return true;
}

export function commandRally(w: World, team: Team, buildingId: number, x: number, y: number): boolean {
  const b = getEntity(w, buildingId);
  if (!b || b.cat !== 'building' || b.team !== team) return false;
  b.rally = { x, y };
  return true;
}
