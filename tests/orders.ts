import { BUILD_MENU } from '../src/data/buildings';
import { TECHS, UNIT_ORDER } from '../src/data/units';
import {
  commandAttack, commandBuild, commandCancel, commandDemolish, commandMove, commandRally, commandResearch, commandSmart, commandStop, commandTrain,
} from '../src/core/commands';
import { Rng } from '../src/core/rng';
import type { TechId, World } from '../src/core/types';

/** Un ordre du joueur, sous forme de données pour pouvoir être enregistré puis rejoué. */
export type Order =
  | { k: 'move'; ids: number[]; x: number; y: number; am: boolean }
  | { k: 'smart'; ids: number[]; x: number; y: number }
  | { k: 'attack'; ids: number[]; target: number }
  | { k: 'stop'; ids: number[]; hold: boolean }
  | { k: 'build'; ids: number[]; type: (typeof BUILD_MENU)[number]; tx: number; ty: number }
  | { k: 'train'; b: number; type: (typeof UNIT_ORDER)[number] }
  | { k: 'research'; b: number; tech: TechId }
  | { k: 'cancel'; b: number; i: number }
  | { k: 'demolish'; b: number }
  | { k: 'rally'; b: number; x: number; y: number };

export interface TimedOrder {
  tick: number;
  order: Order;
}

/** Tire un ordre plausible (parfois absurde, exprès) pour le camp 0. */
export function randomOrder(w: World, rng: Rng): Order | null {
  const mine = w.units.filter((u) => u.team === 0);
  const blds = w.buildings.filter((b) => b.team === 0);
  const pickIds = (): number[] => {
    if (mine.length === 0) return [];
    const n = rng.int(1, Math.min(8, mine.length));
    const start = rng.int(0, mine.length - 1);
    const ids: number[] = [];
    for (let i = 0; i < n; i++) ids.push((mine[(start + i) % mine.length] ?? mine[0])!.id);
    return ids;
  };
  const x = rng.next() * w.map.w;
  const y = rng.next() * w.map.h;
  const roll = rng.int(0, 99);
  if (roll < 25) return { k: 'smart', ids: pickIds(), x, y };
  if (roll < 40) return { k: 'move', ids: pickIds(), x, y, am: rng.next() < 0.5 };
  if (roll < 48) {
    const foes = w.units.filter((u) => u.team === 1);
    const t = foes.length ? rng.pick(foes).id : rng.int(1, w.nextId + 3);
    return { k: 'attack', ids: pickIds(), target: t };
  }
  if (roll < 53) return { k: 'stop', ids: pickIds(), hold: rng.next() < 0.5 };
  if (roll < 70) return { k: 'build', ids: pickIds(), type: rng.pick(BUILD_MENU), tx: rng.int(-2, w.map.w), ty: rng.int(-2, w.map.h) };
  if (blds.length === 0) return null;
  const b = rng.pick(blds).id;
  if (roll < 85) return { k: 'train', b, type: rng.pick(UNIT_ORDER) };
  if (roll < 90) return { k: 'research', b, tech: rng.pick(Object.keys(TECHS) as TechId[]) };
  if (roll < 95) return { k: 'cancel', b, i: rng.int(-1, 6) };
  if (roll < 97) return { k: 'rally', b, x, y };
  return rng.next() < 0.2 ? { k: 'demolish', b } : null;
}

export function applyOrder(w: World, o: Order): void {
  switch (o.k) {
    case 'move': commandMove(w, 0, o.ids, o.x, o.y, o.am); break;
    case 'smart': commandSmart(w, 0, o.ids, o.x, o.y); break;
    case 'attack': commandAttack(w, 0, o.ids, o.target); break;
    case 'stop': commandStop(w, 0, o.ids, o.hold); break;
    case 'build': commandBuild(w, 0, o.ids, o.type, o.tx, o.ty); break;
    case 'train': commandTrain(w, 0, o.b, o.type); break;
    case 'research': commandResearch(w, 0, o.b, o.tech); break;
    case 'cancel': commandCancel(w, 0, o.b, o.i); break;
    case 'demolish': commandDemolish(w, 0, o.b); break;
    case 'rally': commandRally(w, 0, o.b, o.x, o.y); break;
  }
}
