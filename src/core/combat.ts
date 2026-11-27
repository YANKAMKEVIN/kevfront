import { BUILDINGS } from '../data/buildings';
import { DAMAGE_MULT, UNITS } from '../data/units';
import { forUnitsNear, getEntity } from './runtime';
import { DT, type Building, type Entity, type Projectile, type Team, type Unit, type UnitType, type World } from './types';
import { center, distToEntity, towerStats, unitStats } from './world';

export function armorOf(w: World, e: Unit | Building): number {
  return e.cat === 'unit' ? unitStats(w, e).armor : BUILDINGS[e.type].armor;
}

export function computeDamage(w: World, attacker: UnitType | 'tour', attack: number, target: Unit | Building): number {
  const cls = target.cat === 'unit' ? UNITS[target.type].armorClass : 'batiment';
  const raw = attack * DAMAGE_MULT[attacker][cls] - armorOf(w, target);
  return Math.max(1, Math.round(raw));
}

const ALERT_FLAG = (team: Team): string => `alerte${team}`;

export function applyDamage(w: World, target: Unit | Building, dmg: number, from: Team): void {
  if (target.hp <= 0) return;
  target.hp -= dmg;
  target.flash = 0.18;
  const c = center(target);
  w.events.push({ t: 'hit', x: c.x, y: c.y, target: target.id, building: target.cat === 'building' });
  const key = ALERT_FLAG(target.team);
  if ((w.flags[key] ?? -999) + 200 < w.tick) {
    w.flags[key] = w.tick;
    w.events.push({ t: 'underAttack', x: c.x, y: c.y, team: target.team });
  }
  if (target.hp > 0) {
    // Riposte automatique d'une unité inactive.
    if (target.cat === 'unit' && target.order.kind === 'idle' && target.type !== 'ouvrier') {
      const att = nearestEnemy(w, c.x, c.y, target.team, UNITS[target.type].sight);
      if (att) target.order = { kind: 'attack', target: att.id };
    }
    return;
  }
  target.hp = 0;
  w.players[from].kills++;
  w.players[target.team].losses++;
  if (target.cat === 'unit') {
    w.events.push({ t: 'death', x: c.x, y: c.y, team: target.team, unitType: target.type });
  } else {
    w.events.push({ t: 'destroyed', x: c.x, y: c.y, team: target.team, buildingType: target.type, size: BUILDINGS[target.type].size });
  }
}

/** Ennemi le plus proche : unités prioritaires, puis bâtiments. */
export function nearestEnemy(w: World, x: number, y: number, team: Team, range: number): Unit | Building | null {
  let best: Unit | Building | null = null;
  let bd = Infinity;
  forUnitsNear(w, x, y, range + 0.5, (u) => {
    if (u.team === team || u.hp <= 0) return;
    // Les ouvriers passent après les combattants.
    const d = Math.hypot(u.x - x, u.y - y) + (u.type === 'ouvrier' ? 1.5 : 0);
    if (d < bd) {
      bd = d;
      best = u;
    }
  });
  if (best) return best;
  for (const b of w.buildings) {
    if (b.team === team || b.hp <= 0) continue;
    const d = distToEntity(x, y, b);
    if (d <= range && d + 3 < bd) {
      bd = d + 3;
      best = b;
    }
  }
  return best;
}

export function isHostile(e: Entity | undefined, team: Team): e is Unit | Building {
  return !!e && e.cat !== 'mine' && e.team !== team && e.hp > 0;
}

export function fireProjectile(
  w: World,
  from: { x: number; y: number },
  target: Unit | Building,
  team: Team,
  attacker: UnitType | 'tour',
  damage: number,
  kind: Projectile['kind'],
): void {
  const c = center(target);
  const dist = Math.hypot(c.x - from.x, c.y - from.y);
  w.projectiles.push({
    x: from.x, y: from.y, tx: c.x, ty: c.y, target: target.id,
    speed: kind === 'carreau' ? 9 : 12, damage, from: team, kind, attacker, t: 0, dist,
  });
  w.events.push({ t: 'shoot', x: from.x, y: from.y, team });
}

export function updateProjectiles(w: World): void {
  for (const p of w.projectiles) {
    const tgt = getEntity(w, p.target);
    if (tgt && tgt.cat !== 'mine' && tgt.hp > 0) {
      const c = center(tgt);
      p.tx = c.x;
      p.ty = c.y;
    }
    const dx = p.tx - p.x;
    const dy = p.ty - p.y;
    const d = Math.hypot(dx, dy);
    const s = p.speed * DT;
    p.t += DT;
    if (d <= s) {
      p.x = p.tx;
      p.y = p.ty;
      p.dist = -1;
      if (tgt && tgt.cat !== 'mine' && tgt.hp > 0) {
        applyDamage(w, tgt, computeDamage(w, p.attacker, p.damage, tgt), p.from);
      }
    } else {
      p.x += (dx / d) * s;
      p.y += (dy / d) * s;
    }
  }
  w.projectiles = w.projectiles.filter((p) => p.dist >= 0 && p.t < 4);
}

/** Tours et citadelles tirent automatiquement. */
export function updateTower(w: World, b: Building): void {
  const st = towerStats(w, b);
  if (!st) return;
  b.cooldown = Math.max(0, b.cooldown - DT);
  const c = center(b);
  const size = BUILDINGS[b.type].size;
  let tgt = getEntity(w, b.targetId);
  if (!isHostile(tgt, b.team) || distToEntity(c.x, c.y, tgt) > st.range + size / 2) {
    tgt = nearestEnemy(w, c.x, c.y, b.team, st.range + size / 2) ?? undefined;
    b.targetId = tgt ? tgt.id : 0;
  }
  if (!tgt || !isHostile(tgt, b.team) || b.cooldown > 0) return;
  b.cooldown = st.cooldown;
  fireProjectile(w, { x: c.x, y: c.y - size * 0.4 }, tgt, b.team, 'tour', st.damage, 'fleche');
}

/** Frappe d'une unité sur sa cible (mêlée immédiate ou projectile). */
export function strike(w: World, u: Unit, target: Unit | Building): void {
  const def = UNITS[u.type];
  const st = unitStats(w, u);
  u.cooldown = def.cooldown;
  const c = center(target);
  u.facing = Math.atan2(c.y - u.y, c.x - u.x);
  if (def.projectile) {
    fireProjectile(w, u, target, u.team, u.type, st.attack, def.projectile);
  } else {
    applyDamage(w, target, computeDamage(w, u.type, st.attack, target), u.team);
  }
}
