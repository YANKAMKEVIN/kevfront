import { describe, expect, it } from 'vitest';
import { aiThink, newAi } from '../src/core/ai';
import { strongerThanEnemy } from '../src/core/aiAttack';
import { areaExplored, exploreToward } from '../src/core/aiScout';
import { updateFog } from '../src/core/fog';
import { commandGather } from '../src/core/commands';
import { step } from '../src/core/sim';
import { Tile, type Team, type World } from '../src/core/types';
import { addBuilding, addMine, center, spawnUnit } from '../src/core/world';
import { testWorld } from './helpers';

/** Une base (citadelle + foyer + ouvriers) en (4, 14) et un gisement isolé en (40, 15). */
function outpostWorld(team: Team): World {
  // Une lisière de forêt à l'ouest de la base, pour les bûcherons.
  const w = testWorld(48, 32, (set) => {
    for (let y = 8; y < 24; y++) set(1, y, Tile.Foret);
  });
  addBuilding(w, 'citadelle', team, 4, 14);
  addBuilding(w, 'foyer', team, 4, 9);
  addBuilding(w, 'foyer', team, 4, 20);
  for (let i = 0; i < 6; i++) spawnUnit(w, 'ouvrier', team, 8.5, 12.5 + i);
  addMine(w, 40, 15);
  w.players[team].stock = { ambre: 2000, bois: 2000 };
  return w;
}

/** Ne laisse découvert que les environs de la base (comme en début de partie). */
function hideFarSide(w: World): void {
  w.explored.fill(0);
  updateFog(w, 0);
}

/** Les ouvriers bûcheronnent déjà : l'IA ne les réaffecte pas (ils ne vont pas d'eux-mêmes au gisement). */
function keepWorkersBusy(w: World, team: Team): void {
  const ids = w.units.filter((u) => u.team === team && u.type === 'ouvrier').map((u) => u.id);
  ids.forEach((id, i) => commandGather(w, team, [id], (12 + i) * w.map.w + 1, 0));
}

function play(w: World, ai: ReturnType<typeof newAi>, seconds: number): void {
  for (let i = 0; i < seconds * 20; i++) {
    step(w);
    updateFog(w, 0);
    if (i % 10 === 0) aiThink(w, ai);
  }
}

function comptoirNearMine(w: World, team: Team): boolean {
  const m = w.mines[0];
  if (!m) return false;
  return w.buildings.some((b) => b.team === team && b.type === 'comptoir' && Math.hypot(center(b).x - center(m).x, center(b).y - center(m).y) < 9);
}

describe('IA : exploration avant de bâtir (camp du joueur)', () => {
  it('areaExplored : seule l’équipe 0 est soumise au brouillard', () => {
    const w = outpostWorld(0);
    hideFarSide(w);
    expect(areaExplored(w, 0, 5, 15)).toBe(true);
    expect(areaExplored(w, 0, 41, 16)).toBe(false);
    expect(areaExplored(w, 1, 41, 16)).toBe(true);
  });

  it('exploreToward préfère un soldat au repos, garde le même éclaireur et s’arrête une fois la zone découverte', () => {
    const w = outpostWorld(0);
    hideFarSide(w);
    const soldier = spawnUnit(w, 'lancier', 0, 10.5, 15.5);
    const ai = newAi(0, 'difficile');
    const mine = w.units.filter((u) => u.team === 0);
    expect(exploreToward(w, ai, mine, 41, 16)).toBe(true);
    expect(ai.scout).toBe(soldier.id);
    expect(soldier.order.kind).toBe('move');
    step(w);
    expect(exploreToward(w, ai, mine, 41, 16)).toBe(true);
    expect(ai.scout).toBe(soldier.id);
    w.explored.fill(1);
    expect(exploreToward(w, ai, mine, 41, 16)).toBe(false);
  });

  it('exploreToward prend un ouvrier libre faute de soldat, jamais un ouvrier chargé ou sur un chantier', () => {
    const w = outpostWorld(0);
    hideFarSide(w);
    const ws = w.units.filter((u) => u.team === 0);
    ws.forEach((u, i) => {
      if (i < 4) u.order = { kind: 'build', target: -1 };
      else u.carry = { res: 'ambre', amount: 5 };
    });
    const ai = newAi(0, 'difficile');
    expect(exploreToward(w, ai, ws, 41, 16)).toBe(true);
    expect(ai.scout).toBeUndefined();
    const free = spawnUnit(w, 'ouvrier', 0, 9.5, 20.5);
    expect(exploreToward(w, ai, [...ws, free], 41, 16)).toBe(true);
    expect(ai.scout).toBe(free.id);
  });

  it('l’IA du camp joueur envoie un éclaireur puis pose son comptoir près d’un gisement d’abord caché', () => {
    const w = outpostWorld(0);
    hideFarSide(w);
    keepWorkersBusy(w, 0);
    const ai = newAi(0, 'difficile', { aggressive: false });
    aiThink(w, ai);
    expect(comptoirNearMine(w, 0)).toBe(false);
    expect(ai.scout).toBeGreaterThan(0);
    play(w, ai, 90);
    expect(comptoirNearMine(w, 0)).toBe(true);
  });

  it('ne pose jamais un comptoir au pied d’une défense ennemie (avant : reposé et détruit en boucle)', () => {
    const w = outpostWorld(1);
    addBuilding(w, 'tour', 0, 38, 20);
    const ai = newAi(1, 'difficile', { aggressive: false });
    play(w, ai, 40);
    expect(comptoirNearMine(w, 1)).toBe(false);
    // La tour tombe : le gisement redevient libre et le comptoir est posé.
    w.buildings = w.buildings.filter((b) => b.team !== 0);
    play(w, ai, 60);
    expect(comptoirNearMine(w, 1)).toBe(true);
  });
});

describe('IA : rapport de force avant une vague', () => {
  it('n’attaque pas une armée égale, attaque avec 1,4 fois plus ou au-delà de 60 de population', () => {
    const w = testWorld(32, 32);
    const enemy = Array.from({ length: 10 }, (_, i) => spawnUnit(w, 'lancier', 1, 25.5, 5.5 + i));
    const home = Array.from({ length: 10 }, (_, i) => spawnUnit(w, 'lancier', 0, 5.5, 5.5 + i));
    expect(strongerThanEnemy(w, 0, home)).toBe(false);
    for (let i = 0; i < 4; i++) home.push(spawnUnit(w, 'lancier', 0, 6.5, 5.5 + i));
    expect(strongerThanEnemy(w, 0, home)).toBe(true);
    for (let i = 0; i < 100; i++) enemy.push(spawnUnit(w, 'lancier', 1, 26.5, 1.5 + (i % 30)));
    expect(strongerThanEnemy(w, 0, home)).toBe(false);
    const big = Array.from({ length: 60 }, (_, i) => spawnUnit(w, 'lancier', 0, 3.5, 1.5 + (i % 30)));
    expect(strongerThanEnemy(w, 0, big)).toBe(true);
  });
});
