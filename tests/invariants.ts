import { BUILDINGS, POP_CAP } from '../src/data/buildings';
import { UNITS } from '../src/data/units';
import { hashString } from '../src/core/rng';
import type { GameState } from '../src/core/game';
import type { World } from '../src/core/types';

/**
 * Vérifie les invariants de la simulation et renvoie la liste des violations
 * (vide si tout va bien). Utilisé par les matchs IA contre IA et le fuzz d'ordres.
 */
export function invariantViolations(w: World): string[] {
  const out: string[] = [];
  const ids = new Set<number>();
  const seen = (id: number, what: string): void => {
    if (ids.has(id)) out.push(`identifiant ${id} en double (${what})`);
    ids.add(id);
    if (id >= w.nextId) out.push(`identifiant ${id} ≥ nextId ${w.nextId}`);
  };
  for (const u of w.units) {
    seen(u.id, 'unité');
    if (!Number.isFinite(u.x) || !Number.isFinite(u.y)) out.push(`unité ${u.id} : position non finie`);
    else if (u.x < 0 || u.y < 0 || u.x > w.map.w || u.y > w.map.h) out.push(`unité ${u.id} hors carte (${u.x}, ${u.y})`);
    if (!(u.hp > 0) || u.hp > UNITS[u.type].hp + 1e-9) out.push(`unité ${u.id} : PV ${u.hp} hors bornes`);
    if (u.carry && (u.carry.amount < 0 || !Number.isFinite(u.carry.amount))) out.push(`unité ${u.id} : charge invalide`);
    if (!Number.isFinite(u.cooldown)) out.push(`unité ${u.id} : recharge non finie`);
  }
  for (const b of w.buildings) {
    seen(b.id, 'bâtiment');
    const def = BUILDINGS[b.type];
    if (!(b.hp > 0) || b.hp > def.hp + 1e-9) out.push(`bâtiment ${b.id} : PV ${b.hp} hors bornes`);
    if (!(b.built >= 0 && b.built <= 1)) out.push(`bâtiment ${b.id} : avancement ${b.built}`);
    if (b.tx < 0 || b.ty < 0 || b.tx + def.size > w.map.w || b.ty + def.size > w.map.h) out.push(`bâtiment ${b.id} hors carte`);
    if (b.queue.length > 6) out.push(`bâtiment ${b.id} : file trop longue`);
  }
  for (const m of w.mines) {
    seen(m.id, 'gisement');
    if (!(m.amount >= 0)) out.push(`gisement ${m.id} : quantité ${m.amount}`);
  }
  w.players.forEach((p, t) => {
    for (const k of ['ambre', 'bois'] as const) {
      if (!Number.isFinite(p.stock[k]) || p.stock[k] < 0) out.push(`joueur ${t} : stock ${k} = ${p.stock[k]}`);
    }
    if (new Set(p.techs).size !== p.techs.length) out.push(`joueur ${t} : recherche en double`);
  });
  for (const p of w.projectiles) if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) out.push('projectile : position non finie');
  for (let i = 0; i < w.map.wood.length; i++) {
    if ((w.map.wood[i] ?? 0) < 0) {
      out.push(`bois négatif en ${i}`);
      break;
    }
  }
  if (w.explored.length !== w.map.w * w.map.h) out.push('brouillard : taille incorrecte');
  return out;
}

/** Population du camp 0 dans la limite absolue (les vagues scriptées du camp 1 l'ignorent). */
export function popWithinCap(w: World): boolean {
  let n = 0;
  for (const u of w.units) if (u.team === 0) n += UNITS[u.type].pop;
  return n <= POP_CAP;
}

/** Empreinte de tout l'état sérialisable d'une partie (hors événements éphémères). */
export function stateHash(g: GameState): number {
  return hashString(JSON.stringify({ ...g, world: { ...g.world, events: [] } }));
}
