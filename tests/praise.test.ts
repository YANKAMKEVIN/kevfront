import { describe, expect, it } from 'vitest';
import { newGame, type GameSetup } from '../src/core/game';
import { defeatReason, duration, LOSE_TITLE, nextReward, performanceLine, resultTitle, WIN_TITLES } from '../src/core/praise';
import { DT } from '../src/core/types';
import { MISSIONS } from '../src/data/missions';

function ended(setup: GameSetup, outcome: 'victoire' | 'defaite', seconds = 300) {
  const g = newGame(setup);
  g.world.tick = Math.round(seconds / DT);
  g.world.outcome = outcome;
  return g;
}
const mission = (id: string) => ({ kind: 'mission', missionId: id }) as const;

describe('écran de fin : titres et phrases', () => {
  it('6 à 8 titres de victoire, tous différents, et ils varient d’une partie à l’autre', () => {
    expect(WIN_TITLES.length).toBeGreaterThanOrEqual(6);
    expect(WIN_TITLES.length).toBeLessThanOrEqual(8);
    expect(new Set(WIN_TITLES).size).toBe(WIN_TITLES.length);
    const seen = new Set<string>();
    for (let s = 200; s < 260; s++) seen.add(resultTitle(ended(mission('m1'), 'victoire', s)));
    expect(seen.size).toBe(WIN_TITLES.length);
    // Une même partie garde son titre (l'écran peut se redessiner).
    const g = ended(mission('m2'), 'victoire');
    expect(resultTitle(g)).toBe(resultTitle(g));
    expect(resultTitle(ended(mission('m1'), 'defaite'))).toBe(LOSE_TITLE);
  });

  it('durées lisibles', () => {
    expect(duration(42)).toBe('42 s');
    expect(duration(245)).toBe('4 min 05 s');
    expect(duration(-3)).toBe('0 s');
  });

  it('la phrase de victoire nomme la durée, les étoiles et le bilan des combats', () => {
    const g = ended(mission('m1'), 'victoire', 300);
    expect(performanceLine(g)).toBe('Victoire en 5 min 00 s, trois étoiles.');
    g.world.players[0].kills = 12;
    g.world.players[0].losses = 1;
    g.world.tick = Math.round(700 / DT);
    expect(performanceLine(g)).toBe('Victoire en 11 min 40 s, 2 étoiles : 12 ennemis vaincus pour 1 perte.');
    g.world.players[0].losses = 0;
    expect(performanceLine(g)).toContain('pour aucune perte');
    const sk = ended({ kind: 'escarmouche', mapId: 'vallee', level: 'normal' }, 'victoire', 61);
    expect(performanceLine(sk)).toBe('Victoire en 1 min 01 s.');
  });

  it('la défaite dit pourquoi', () => {
    const siege = MISSIONS.find((m) => m.objectives.some((o) => o.kind === 'survivre'))!;
    const g = ended(mission(siege.id), 'defaite');
    g.world.buildings = g.world.buildings.filter((b) => !(b.team === 0 && b.type === 'citadelle'));
    expect(defeatReason(g)).toMatch(/citadelle est tombée/);
    const h = ended(mission('m2'), 'defaite');
    h.world.buildings = h.world.buildings.filter((b) => b.team !== 0);
    h.world.units = h.world.units.filter((u) => u.team !== 0);
    expect(performanceLine(h)).toMatch(/ni bâtiment ni soldat/);
    expect(defeatReason(ended(mission('m2'), 'defaite'))).toMatch(/brisé vos défenses/);
  });

  it('la suite : mission suivante, trois étoiles à viser, campagne achevée', () => {
    expect(nextReward(ended(mission('m1'), 'victoire', 300))).toBe(`Prochaine mission : ${MISSIONS[1]!.title}.`);
    expect(nextReward(ended(mission('m1'), 'victoire', 700))).toBe(`Prochaine mission : ${MISSIONS[1]!.title}. Pour trois étoiles : moins de 10 min 00 s.`);
    expect(nextReward(ended(mission('m6'), 'victoire', 60))).toMatch(/^Campagne achevée/);
    expect(nextReward(ended(mission('m1'), 'defaite'))).toBe(`Conseil : ${MISSIONS[0]!.hint}`);
  });

  it('escarmouche : le défi suivant monte d’un niveau', () => {
    const sk = (level: 'facile' | 'normal' | 'difficile', o: 'victoire' | 'defaite' = 'victoire') => nextReward(ended({ kind: 'escarmouche', mapId: 'col', level }, o));
    expect(sk('facile')).toBe('Prochain défi : l’adversaire normal.');
    expect(sk('normal')).toBe('Prochain défi : l’adversaire difficile.');
    expect(sk('difficile')).toMatch(/plus rude/);
    expect(sk('normal', 'defaite')).toMatch(/^Réessayez/);
  });
});
