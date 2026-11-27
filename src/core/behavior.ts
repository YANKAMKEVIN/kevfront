import { UNITS } from '../data/units';
import { isHostile, nearestEnemy, strike } from './combat';
import { updateBuild, updateGather, updateReturn } from './economy';
import { clearPath, ensurePath, followPath, goalForEntity, goalForPoint, stepToward } from './movement';
import { lineOfSight } from './path';
import { getEntity } from './runtime';
import { DT, type Building, type Unit, type World } from './types';
import { center, distToEntity, unitStats } from './world';

/** Met à jour une unité selon son ordre courant. */
export function updateUnit(w: World, u: Unit): void {
  u.cooldown = Math.max(0, u.cooldown - DT);
  u.flash = Math.max(0, u.flash - DT);
  const o = u.order;
  switch (o.kind) {
    case 'idle':
      return updateIdle(w, u);
    case 'hold':
      return updateHold(w, u);
    case 'move':
      return updateMove(w, u);
    case 'attack':
      return updateAttack(w, u);
    case 'gather':
      return updateGather(w, u);
    case 'return':
      return updateReturn(w, u);
    case 'build':
      return updateBuild(w, u);
  }
}

function isFighter(u: Unit): boolean {
  return u.type !== 'ouvrier';
}

function updateIdle(w: World, u: Unit): void {
  if (!isFighter(u) || (w.tick + u.id) % 5 !== 0) return;
  const e = nearestEnemy(w, u.x, u.y, u.team, UNITS[u.type].sight);
  if (e) u.order = { kind: 'attack', target: e.id, resume: { x: u.x, y: u.y } };
}

function updateHold(w: World, u: Unit): void {
  if (!isFighter(u)) return;
  const st = unitStats(w, u);
  const e = nearestEnemy(w, u.x, u.y, u.team, st.range + UNITS[u.type].radius + 0.3);
  if (e && u.cooldown <= 0 && distToEntity(u.x, u.y, e) <= st.range + UNITS[u.type].radius) strike(w, u, e);
}

function updateMove(w: World, u: Unit): void {
  if (u.order.kind !== 'move') return;
  const o = u.order;
  if (o.attackMove && isFighter(u) && (w.tick + u.id) % 4 === 0) {
    const e = nearestEnemy(w, u.x, u.y, u.team, UNITS[u.type].sight);
    if (e) {
      u.order = { kind: 'attack', target: e.id, resume: { x: o.x, y: o.y } };
      clearPath(u);
      return;
    }
  }
  const before = { x: u.x, y: u.y };
  ensurePath(w, u, goalForPoint(o.x, o.y));
  const done = followPath(w, u, { x: o.x, y: o.y });
  if (done) {
    if (Math.hypot(o.x - u.x, o.y - u.y) < 0.6 || u.path.length === 0) {
      u.order = { kind: 'idle' };
      clearPath(u);
      u.stuck = 0;
      return;
    }
    if (!stepToward(u, o.x, o.y)) return;
    u.order = { kind: 'idle' };
    clearPath(u);
    return;
  }
  trackStuck(w, u, before, () => {
    u.order = { kind: 'idle' };
    clearPath(u);
  });
}

function trackStuck(w: World, u: Unit, before: { x: number; y: number }, giveUp: () => void): void {
  const moved = Math.hypot(u.x - before.x, u.y - before.y);
  if (moved < UNITS[u.type].speed * DT * 0.25) u.stuck += DT;
  else u.stuck = Math.max(0, u.stuck - DT);
  if (u.stuck > 1.2) u.repath = 0;
  if (u.stuck > 4) {
    u.stuck = 0;
    giveUp();
  }
  void w;
}

function updateAttack(w: World, u: Unit): void {
  if (u.order.kind !== 'attack') return;
  const o = u.order;
  const tgt = getEntity(w, o.target);
  if (!isHostile(tgt, u.team)) {
    finishAttack(w, u, o.resume);
    return;
  }
  const st = unitStats(w, u);
  const def = UNITS[u.type];
  const dist = distToEntity(u.x, u.y, tgt);
  const reach = st.range + def.radius;
  if (dist <= reach) {
    clearPath(u);
    u.stuck = 0;
    if (u.cooldown <= 0) strike(w, u, tgt);
    else {
      const c = center(tgt);
      u.facing = Math.atan2(c.y - u.y, c.x - u.x);
    }
    return;
  }
  // Abandon de la poursuite si la cible s'éloigne trop d'une position tenue.
  if (o.resume && tgt.cat === 'unit' && Math.hypot(tgt.x - o.resume.x, tgt.y - o.resume.y) > def.sight * 2.2) {
    finishAttack(w, u, o.resume);
    return;
  }
  chase(w, u, tgt);
}

function chase(w: World, u: Unit, tgt: Unit | Building): void {
  const c = center(tgt);
  const before = { x: u.x, y: u.y };
  if (tgt.cat === 'unit' && Math.hypot(c.x - u.x, c.y - u.y) < 4 && lineOfSight(w, Math.floor(u.x), Math.floor(u.y), Math.floor(c.x), Math.floor(c.y))) {
    clearPath(u);
    stepToward(u, c.x, c.y);
  } else {
    const g = goalForEntity(tgt);
    if (u.path.length === 0 || u.pathIdx >= u.path.length || u.repath <= 0) ensurePath(w, u, g, true);
    followPath(w, u);
  }
  trackStuck(w, u, before, () => {
    if (u.order.kind === 'attack') finishAttack(w, u, u.order.resume);
  });
}

function finishAttack(w: World, u: Unit, resume: { x: number; y: number } | undefined): void {
  clearPath(u);
  // Cherche une autre cible proche avant de reprendre la route.
  const e = isFighter(u) ? nearestEnemy(w, u.x, u.y, u.team, UNITS[u.type].sight) : null;
  if (e) {
    u.order = resume ? { kind: 'attack', target: e.id, resume } : { kind: 'attack', target: e.id };
    return;
  }
  u.order = resume && Math.hypot(resume.x - u.x, resume.y - u.y) > 1 ? { kind: 'move', x: resume.x, y: resume.y, attackMove: true } : { kind: 'idle' };
}
