import { BUILDINGS } from '../data/buildings';
import { CARRY_MAX, GATHER_TIME, TECHS, UNITS } from '../data/units';
import { clearPath, ensurePath, followPath, goalForEntity, nearestFree, stepToward } from './movement';
import { getEntity, isBlocked, markBlockedDirty } from './runtime';
import { DT, Tile, type Building, type Mine, type ResourceKind, type TechId, type Unit, type UnitType, type World } from './types';
import { center, distToEntity, popCap, popUsed, spawnUnit } from './world';

const REACH = 0.8;

/** Approche du bord d'un rectangle de cases quand le chemin est terminé mais la cible pas encore à portée. */
function approachRect(u: Unit, x0: number, y0: number, size: number): void {
  const px = Math.max(x0, Math.min(x0 + size, u.x));
  const py = Math.max(y0, Math.min(y0 + size, u.y));
  stepToward(u, px, py);
}

export function nearestDropoff(w: World, u: Unit): Building | null {
  let best: Building | null = null;
  let bd = Infinity;
  for (const b of w.buildings) {
    if (b.team !== u.team || b.built < 1 || !BUILDINGS[b.type].dropoff) continue;
    const d = distToEntity(u.x, u.y, b);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

export function nearestMine(w: World, x: number, y: number, maxDist = Infinity): Mine | null {
  let best: Mine | null = null;
  let bd = maxDist;
  for (const m of w.mines) {
    if (m.amount <= 0) continue;
    const d = distToEntity(x, y, m);
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}

/** Case de forêt exploitable la plus proche (bordée par une case libre). */
export function nearestTree(w: World, x: number, y: number, maxR = 10): number {
  const W = w.map.w;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let best = -1;
  let bd = Infinity;
  for (let ty = cy - maxR; ty <= cy + maxR; ty++) {
    for (let tx = cx - maxR; tx <= cx + maxR; tx++) {
      if (tx < 0 || ty < 0 || tx >= W || ty >= w.map.h) continue;
      const i = ty * W + tx;
      if (w.map.tiles[i] !== Tile.Foret) continue;
      if (isBlocked(w, tx + 1, ty) && isBlocked(w, tx - 1, ty) && isBlocked(w, tx, ty + 1) && isBlocked(w, tx, ty - 1)) continue;
      const d = (tx + 0.5 - x) ** 2 + (ty + 0.5 - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
  }
  return best;
}

function treeDist(w: World, u: Unit, tile: number): number {
  const tx = tile % w.map.w;
  const ty = Math.floor(tile / w.map.w);
  const dx = Math.max(tx - u.x, 0, u.x - (tx + 1));
  const dy = Math.max(ty - u.y, 0, u.y - (ty + 1));
  return Math.hypot(dx, dy);
}

/** Plus rien à récolter : on dépose ce qu'on porte puis on s'arrête. */
function stopGathering(u: Unit): void {
  u.lastGather = null;
  if (u.carry && u.carry.amount > 0) goReturn(u);
  else u.order = { kind: 'idle' };
}

function goReturn(u: Unit): void {
  u.order = { kind: 'return' };
  clearPath(u);
}

export function updateGather(w: World, u: Unit): void {
  if (u.order.kind !== 'gather') return;
  const o = u.order;
  u.lastGather = { res: o.res, mine: o.mine, tile: o.tile };
  if (u.carry && (u.carry.amount >= CARRY_MAX || (u.carry.res !== o.res && u.carry.amount > 0))) {
    goReturn(u);
    return;
  }
  if (o.res === 'ambre') {
    let m = getEntity(w, o.mine);
    if (!m || m.cat !== 'mine' || m.amount <= 0) {
      const alt = nearestMine(w, u.x, u.y, 14);
      if (!alt) {
        stopGathering(u);
        return;
      }
      o.mine = alt.id;
      m = alt;
      clearPath(u);
    }
    if (distToEntity(u.x, u.y, m) > REACH) {
      ensurePath(w, u, goalForEntity(m));
      if (followPath(w, u)) approachRect(u, m.tx, m.ty, 2);
      return;
    }
    harvest(w, u, 'ambre', () => {
      (m as Mine).amount--;
      return (m as Mine).amount >= 0;
    });
    const c = center(m);
    u.facing = Math.atan2(c.y - u.y, c.x - u.x);
    return;
  }
  // Bois
  if (w.map.tiles[o.tile] !== Tile.Foret) {
    const t = nearestTree(w, u.x, u.y);
    if (t < 0) {
      stopGathering(u);
      return;
    }
    o.tile = t;
    clearPath(u);
  }
  const W = w.map.w;
  if (treeDist(w, u, o.tile) > REACH) {
    const tx = o.tile % W;
    const ty = Math.floor(o.tile / W);
    ensurePath(w, u, { x0: tx, y0: ty, x1: tx, y1: ty });
    if (followPath(w, u)) {
      approachRect(u, tx, ty, 1);
      u.stuck += DT;
      if (u.stuck > 2) {
        // Arbre inaccessible : on en cherche un autre.
        u.stuck = 0;
        const alt = nearestTree(w, u.x, u.y, 6);
        if (alt >= 0 && alt !== o.tile) o.tile = alt;
        u.repath = 0;
      }
    }
    return;
  }
  u.stuck = 0;
  u.facing = Math.atan2(Math.floor(o.tile / W) + 0.5 - u.y, (o.tile % W) + 0.5 - u.x);
  harvest(w, u, 'bois', () => {
    const left = (w.map.wood[o.tile] ?? 0) - 1;
    w.map.wood[o.tile] = left;
    if (left <= 0) {
      w.map.tiles[o.tile] = Tile.Herbe;
      markBlockedDirty(w);
      w.events.push({ t: 'terrain', tile: o.tile });
    }
    return true;
  });
}

function harvest(w: World, u: Unit, res: ResourceKind, take: () => boolean): void {
  u.workTimer += DT;
  u.anim += DT * 2;
  if (u.workTimer < GATHER_TIME[res]) return;
  u.workTimer -= GATHER_TIME[res];
  if (!take()) return;
  if (!u.carry || u.carry.res !== res) u.carry = { res, amount: 0 };
  u.carry.amount++;
  if (u.carry.amount >= CARRY_MAX) goReturn(u);
}

export function updateReturn(w: World, u: Unit): void {
  if (!u.carry || u.carry.amount <= 0) {
    resumeGather(u);
    return;
  }
  const d = nearestDropoff(w, u);
  if (!d) {
    u.order = { kind: 'idle' };
    return;
  }
  if (distToEntity(u.x, u.y, d) > REACH) {
    ensurePath(w, u, goalForEntity(d));
    if (followPath(w, u)) approachRect(u, d.tx, d.ty, BUILDINGS[d.type].size);
    return;
  }
  const p = w.players[u.team];
  p.stock[u.carry.res] += u.carry.amount;
  p.gathered += u.carry.amount;
  w.events.push({ t: 'gathered', x: u.x, y: u.y, res: u.carry.res, amount: u.carry.amount, team: u.team });
  u.carry = null;
  resumeGather(u);
}

function resumeGather(u: Unit): void {
  clearPath(u);
  u.order = u.lastGather ? { kind: 'gather', ...u.lastGather } : { kind: 'idle' };
}

export function updateBuild(w: World, u: Unit): void {
  if (u.order.kind !== 'build') return;
  const b = getEntity(w, u.order.target);
  if (!b || b.cat !== 'building' || b.team !== u.team || b.hp <= 0) {
    u.order = { kind: 'idle' };
    return;
  }
  const def = BUILDINGS[b.type];
  if (b.built >= 1 && b.hp >= def.hp) {
    u.order = { kind: 'idle' };
    return;
  }
  if (distToEntity(u.x, u.y, b) > REACH) {
    ensurePath(w, u, goalForEntity(b));
    if (followPath(w, u)) approachRect(u, b.tx, b.ty, def.size);
    return;
  }
  const c = center(b);
  u.facing = Math.atan2(c.y - u.y, c.x - u.x);
  u.anim += DT * 2;
  if (b.built < 1) {
    const delta = DT / def.time;
    b.built = Math.min(1, b.built + delta);
    b.hp = Math.min(def.hp, b.hp + def.hp * 0.9 * delta);
    if (b.built >= 1) {
      b.built = 1;
      w.events.push({ t: 'built', x: c.x, y: c.y, team: b.team, buildingType: b.type });
      u.order = { kind: 'idle' };
    }
  } else {
    // Réparation : gratuite mais lente.
    b.hp = Math.min(def.hp, b.hp + (def.hp / def.time) * 0.5 * DT);
  }
}

/** Fait avancer la file de production d'un bâtiment. */
export function updateProduction(w: World, b: Building): void {
  if (b.built < 1) return;
  const head = b.queue[0];
  if (!head) return;
  if (head.kind === 'unit') {
    const type = head.id as UnitType;
    const def = UNITS[type];
    if (head.progress === 0 && popUsed(w, b.team) + def.pop > popCap(w, b.team)) return;
    head.progress = Math.min(1, head.progress + DT / def.time);
    if (head.progress >= 1) {
      b.queue.shift();
      spawnFrom(w, b, type);
    }
  } else {
    const tech = head.id as TechId;
    head.progress = Math.min(1, head.progress + DT / TECHS[tech].time);
    if (head.progress >= 1) {
      b.queue.shift();
      if (!w.players[b.team].techs.includes(tech)) w.players[b.team].techs.push(tech);
      w.events.push({ t: 'tech', team: b.team, tech });
    }
  }
}

function spawnFrom(w: World, b: Building, type: UnitType): void {
  const size = BUILDINGS[b.type].size;
  const c = center(b);
  const toward = b.rally ?? { x: c.x, y: b.ty + size + 1 };
  const ang = Math.atan2(toward.y - c.y, toward.x - c.x);
  const ex = Math.floor(c.x + Math.cos(ang) * (size / 2 + 0.7));
  const ey = Math.floor(c.y + Math.sin(ang) * (size / 2 + 0.7));
  const spot = nearestFree(w, ex, ey, 8) ?? { x: ex, y: ey };
  const u = spawnUnit(w, type, b.team, spot.x + 0.5, spot.y + 0.5);
  w.players[b.team].trained++;
  w.events.push({ t: 'trained', x: u.x, y: u.y, team: b.team, unitType: type });
  if (b.rally) {
    const target = rallyTarget(w, b.rally.x, b.rally.y);
    if (type === 'ouvrier' && target) u.order = target;
    else u.order = { kind: 'move', x: b.rally.x, y: b.rally.y, attackMove: type !== 'ouvrier' };
  }
}

function rallyTarget(w: World, x: number, y: number): Unit['order'] | null {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  const i = ty * w.map.w + tx;
  if (w.map.tiles[i] === Tile.Foret) return { kind: 'gather', res: 'bois', mine: 0, tile: i };
  const m = w.mines.find((mm) => tx >= mm.tx && tx < mm.tx + 2 && ty >= mm.ty && ty < mm.ty + 2);
  return m ? { kind: 'gather', res: 'ambre', mine: m.id, tile: -1 } : null;
}
