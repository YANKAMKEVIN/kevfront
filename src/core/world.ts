import { BUILDINGS, MINE_AMOUNT, MINE_SIZE, POP_CAP } from '../data/buildings';
import { UNITS } from '../data/units';
import { markBlockedDirty, rebuildIndex, runtime } from './runtime';
import type { Building, BuildingType, Entity, MapData, Mine, PlayerState, Stock, Team, Unit, UnitType, World } from './types';

export function newPlayer(stock: Stock): PlayerState {
  return { stock: { ...stock }, techs: [], gathered: 0, trained: 0, kills: 0, losses: 0 };
}

export function createWorld(map: MapData, scenario: string, stocks: [Stock, Stock]): World {
  const w: World = {
    version: 1,
    tick: 0,
    nextId: 1,
    rng: map.seed ^ 0x9e3779b9,
    map,
    units: [],
    buildings: [],
    mines: [],
    projectiles: [],
    players: [newPlayer(stocks[0]), newPlayer(stocks[1])],
    explored: new Array<number>(map.w * map.h).fill(0),
    scenario,
    events: [],
    flags: {},
    outcome: 'en-cours',
  };
  runtime(w);
  return w;
}

export function spawnUnit(w: World, type: UnitType, team: Team, x: number, y: number): Unit {
  const u: Unit = {
    id: w.nextId++, cat: 'unit', type, team, x, y, hp: UNITS[type].hp,
    order: { kind: 'idle' }, lastGather: null, path: [], pathIdx: 0, pathGoal: -1, repath: 0,
    cooldown: 0, workTimer: 0, carry: null, targetId: 0, facing: team === 0 ? -Math.PI / 2 : Math.PI / 2,
    anim: 0, flash: 0, stuck: 0,
  };
  w.units.push(u);
  runtime(w).index.set(u.id, u);
  return u;
}

export function addBuilding(w: World, type: BuildingType, team: Team, tx: number, ty: number, built = 1): Building {
  const def = BUILDINGS[type];
  const b: Building = {
    id: w.nextId++, cat: 'building', type, team, tx, ty,
    hp: built >= 1 ? def.hp : Math.max(1, Math.round(def.hp * 0.1)),
    built, queue: [], rally: null, cooldown: 0, targetId: 0, flash: 0,
  };
  w.buildings.push(b);
  runtime(w).index.set(b.id, b);
  markBlockedDirty(w);
  return b;
}

export function addMine(w: World, tx: number, ty: number, amount = MINE_AMOUNT): Mine {
  const m: Mine = { id: w.nextId++, cat: 'mine', tx, ty, amount };
  w.mines.push(m);
  runtime(w).index.set(m.id, m);
  markBlockedDirty(w);
  return m;
}

export function removeDead(w: World): void {
  const before = w.buildings.length + w.mines.length;
  w.units = w.units.filter((u) => u.hp > 0);
  w.buildings = w.buildings.filter((b) => b.hp > 0);
  w.mines = w.mines.filter((m) => m.amount > 0);
  if (w.buildings.length + w.mines.length !== before) markBlockedDirty(w);
  rebuildIndex(w);
}

export function entitySize(e: Entity): number {
  if (e.cat === 'unit') return 0;
  return e.cat === 'mine' ? MINE_SIZE : BUILDINGS[e.type].size;
}

export function center(e: Entity): { x: number; y: number } {
  if (e.cat === 'unit') return { x: e.x, y: e.y };
  const s = entitySize(e);
  return { x: e.tx + s / 2, y: e.ty + s / 2 };
}

export function entityRadius(e: Entity): number {
  return e.cat === 'unit' ? UNITS[e.type].radius : entitySize(e) / 2;
}

/** Distance entre un point et le bord d'une entité (0 si dedans). */
export function distToEntity(x: number, y: number, e: Entity): number {
  if (e.cat === 'unit') return Math.max(0, Math.hypot(e.x - x, e.y - y) - UNITS[e.type].radius);
  const s = entitySize(e);
  const dx = Math.max(e.tx - x, 0, x - (e.tx + s));
  const dy = Math.max(e.ty - y, 0, y - (e.ty + s));
  return Math.hypot(dx, dy);
}

export function teamOf(e: Entity): Team | -1 {
  return e.cat === 'mine' ? -1 : e.team;
}

export function popUsed(w: World, team: Team): number {
  let n = 0;
  for (const u of w.units) if (u.team === team) n += UNITS[u.type].pop;
  for (const b of w.buildings) {
    if (b.team !== team) continue;
    const head = b.queue[0];
    if (head && head.kind === 'unit' && head.progress > 0) n += UNITS[head.id as UnitType].pop;
  }
  return n;
}

export function popCap(w: World, team: Team): number {
  let n = 0;
  for (const b of w.buildings) if (b.team === team && b.built >= 1) n += BUILDINGS[b.type].pop;
  return Math.min(POP_CAP, n);
}

export function canAfford(p: PlayerState, cost: Stock): boolean {
  return p.stock.ambre >= cost.ambre && p.stock.bois >= cost.bois;
}

export function pay(p: PlayerState, cost: Stock): boolean {
  if (!canAfford(p, cost)) return false;
  p.stock.ambre -= cost.ambre;
  p.stock.bois -= cost.bois;
  return true;
}

export function refund(p: PlayerState, cost: Stock, ratio = 1): void {
  p.stock.ambre += Math.floor(cost.ambre * ratio);
  p.stock.bois += Math.floor(cost.bois * ratio);
}

export function hasBuilt(w: World, team: Team, type: BuildingType): boolean {
  return w.buildings.some((b) => b.team === team && b.type === type && b.built >= 1);
}

export function requirementMet(w: World, team: Team, type: BuildingType): boolean {
  const req = BUILDINGS[type].requires;
  return req === null || hasBuilt(w, team, req);
}

/** Statistiques effectives d'une unité en tenant compte des recherches. */
export function unitStats(w: World, u: Unit): { attack: number; armor: number; range: number } {
  const def = UNITS[u.type];
  const techs = w.players[u.team].techs;
  let attack = def.attack;
  let armor = def.armor;
  let range = def.range;
  if (techs.includes('lames') && (u.type === 'lancier' || u.type === 'chevalier')) attack += 3;
  if (techs.includes('fleches') && u.type === 'archer') {
    attack += 2;
    range += 1;
  }
  if (techs.includes('cottes')) armor += 1;
  return { attack, armor, range };
}

export function towerStats(w: World, b: Building): { damage: number; range: number; cooldown: number } | null {
  const a = BUILDINGS[b.type].attack;
  if (!a || b.built < 1) return null;
  const f = w.players[b.team].techs.includes('fleches');
  return { damage: a.damage + (f ? 2 : 0), range: a.range + (f ? 1 : 0), cooldown: a.cooldown };
}

export function random(w: World): number {
  let t = (w.rng + 0x6d2b79f5) | 0;
  w.rng = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function aliveBuildings(w: World, team: Team): Building[] {
  return w.buildings.filter((b) => b.team === team && b.hp > 0);
}
