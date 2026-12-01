import { MISSIONS } from '../data/missions';
import { elapsed, mission, stars, type GameState } from './game';
import { hashString } from './rng';

/**
 * Textes de fin de bataille : un titre de victoire qui change d'une partie à l'autre, une
 * phrase qui nomme la performance, la raison d'une défaite et ce qui attend le joueur.
 */
export const WIN_TITLES = [
  'Victoire !',
  'Triomphe !',
  'Le Givre recule !',
  'Bravo, capitaine !',
  'Gloire à l’Ambre !',
  'Le front tient !',
  'Victoire éclatante !',
  'La vallée est à vous !',
] as const;
export const LOSE_TITLE = 'Défaite…';

/** Durée lisible : « 4 min 05 s », « 42 s ». */
export function duration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min ${String(s % 60).padStart(2, '0')} s` : `${s} s`;
}

const pl = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

function missionIndex(g: GameState): number {
  const m = mission(g);
  return m ? MISSIONS.indexOf(m) : -1;
}

/** Titre de l'écran de fin : il varie avec la partie (durée, mission), toujours le même pour une même partie. */
export function resultTitle(g: GameState): string {
  if (g.world.outcome !== 'victoire') return LOSE_TITLE;
  const k = hashString(`${g.world.tick}:${missionIndex(g)}:${g.world.players[0].kills}`);
  return WIN_TITLES[Math.abs(k) % WIN_TITLES.length] as string;
}

/** Pourquoi la bataille est perdue, en une phrase. */
export function defeatReason(g: GameState): string {
  const w = g.world;
  const mine = w.buildings.filter((b) => b.team === 0);
  if (!mine.some((b) => b.type === 'citadelle') && g.objectives.some((o) => o.kind === 'survivre')) {
    return 'Votre citadelle est tombée : il fallait la tenir jusqu’à l’aube.';
  }
  if (mine.length === 0 && !w.units.some((u) => u.team === 0)) return 'Il ne vous reste ni bâtiment ni soldat : le Givre a tout emporté.';
  return 'Le Givre a brisé vos défenses avant que vos objectifs soient remplis.';
}

/** La phrase qui nomme ce que le joueur a fait (victoire) ou ce qui a manqué (défaite). */
export function performanceLine(g: GameState): string {
  if (g.world.outcome !== 'victoire') return defeatReason(g);
  const p = g.world.players[0];
  const st = stars(g);
  const head = `Victoire en ${duration(elapsed(g))}`;
  const fight = p.kills > 0 ? ` : ${pl(p.kills, 'ennemi vaincu', 'ennemis vaincus')} pour ${p.losses === 0 ? 'aucune perte' : pl(p.losses, 'perte', 'pertes')}` : '';
  const grade = g.setup.kind === 'mission' ? (st === 3 ? ', trois étoiles' : `, ${pl(st, 'étoile', 'étoiles')}`) : '';
  return `${head}${grade}${fight}.`;
}

const NEXT_LEVEL: Partial<Record<string, string>> = { facile: 'normal', normal: 'difficile' };

/** Ce qui attend le joueur : affiché en dernier sur l'écran de fin. */
export function nextReward(g: GameState): string {
  const win = g.world.outcome === 'victoire';
  if (g.setup.kind === 'escarmouche') {
    if (!win) return 'Réessayez : le Givre garde la même carte et le même niveau.';
    const up = NEXT_LEVEL[g.setup.level];
    return up ? `Prochain défi : l’adversaire ${up}.` : 'Vous avez battu l’adversaire le plus rude. Tentez une autre carte.';
  }
  const m = mission(g);
  if (!win) return m ? `Conseil : ${m.hint}` : 'Réessayez avec une autre approche.';
  const idx = missionIndex(g);
  const next = MISSIONS[idx + 1];
  const st = stars(g);
  const three = st < 3 && m ? ` Pour trois étoiles : moins de ${duration(m.par)}.` : '';
  if (next) return `Prochaine mission : ${next.title}.${three}`;
  return `Campagne achevée : les Marches d’Ambre sont libres.${three}`;
}
