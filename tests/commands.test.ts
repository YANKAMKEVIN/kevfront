import { describe, expect, it } from 'vitest';
import { commandBuild, commandCancel, commandDemolish, commandMove, commandRally, commandResearch, commandSmart, commandTrain, placementError, QUEUE_MAX } from '../src/core/commands';
import { Tile } from '../src/core/types';
import { addBuilding, addMine, spawnUnit } from '../src/core/world';
import { BUILDINGS } from '../src/data/buildings';
import { UNITS } from '../src/data/units';
import { run, testWorld } from './helpers';

describe('ordres du joueur', () => {
  it('placement : bord, occupation, zone inexplorée', () => {
    const w = testWorld();
    addBuilding(w, 'foyer', 0, 10, 10);
    expect(placementError(w, 0, 'foyer', 0, 5)).toBe('hors-carte');
    expect(placementError(w, 0, 'foyer', 11, 11)).toBe('occupe');
    expect(placementError(w, 0, 'foyer', 4, 4)).toBe(null);
    w.explored.fill(0);
    expect(placementError(w, 0, 'foyer', 4, 4)).toBe('inexplore');
    expect(placementError(w, 1, 'foyer', 4, 4)).toBe(null);
  });
  it('construire paie le coût et envoie l’ouvrier', () => {
    const w = testWorld();
    const o = spawnUnit(w, 'ouvrier', 0, 3, 3);
    const r = commandBuild(w, 0, [o.id], 'foyer', 6, 6);
    expect(r.error).toBe(null);
    expect(w.players[0].stock.bois).toBe(1000 - BUILDINGS.foyer.cost.bois);
    expect(o.order).toEqual({ kind: 'build', target: r.id });
    run(w, BUILDINGS.foyer.time + 4);
    expect(w.buildings.find((b) => b.id === r.id)?.built).toBe(1);
  });
  it('construire échoue sans ressources, sans ouvrier ou sans prérequis', () => {
    const w = testWorld();
    const o = spawnUnit(w, 'ouvrier', 0, 3, 3);
    const l = spawnUnit(w, 'lancier', 0, 4, 3);
    expect(commandBuild(w, 0, [l.id], 'foyer', 6, 6).error).toBe('ouvrier');
    expect(commandBuild(w, 0, [o.id], 'forge', 6, 6).error).toBe('prerequis');
    w.players[0].stock = { ambre: 0, bois: 0 };
    expect(commandBuild(w, 0, [o.id], 'foyer', 6, 6).error).toBe('ressources');
  });
  it('former : file limitée et remboursement à l’annulation', () => {
    const w = testWorld();
    const c = addBuilding(w, 'caserne', 0, 5, 5);
    for (let i = 0; i < QUEUE_MAX; i++) expect(commandTrain(w, 0, c.id, 'lancier')).toBe(null);
    expect(commandTrain(w, 0, c.id, 'lancier')).toBe('file');
    expect(commandTrain(w, 0, c.id, 'ouvrier')).toBe('impossible');
    const before = w.players[0].stock.ambre;
    expect(commandCancel(w, 0, c.id, 2)).toBe(true);
    expect(w.players[0].stock.ambre).toBe(before + UNITS.lancier.cost.ambre);
    expect(c.queue.length).toBe(QUEUE_MAX - 1);
  });
  it('former échoue si le bâtiment n’est pas fini ou appartient à l’ennemi', () => {
    const w = testWorld();
    const c = addBuilding(w, 'caserne', 0, 5, 5, 0.3);
    const e = addBuilding(w, 'caserne', 1, 15, 5);
    expect(commandTrain(w, 0, c.id, 'lancier')).toBe('impossible');
    expect(commandTrain(w, 0, e.id, 'lancier')).toBe('impossible');
  });
  it('recherche unique par équipe', () => {
    const w = testWorld();
    const f = addBuilding(w, 'forge', 0, 5, 5);
    expect(commandResearch(w, 0, f.id, 'lames')).toBe(null);
    expect(commandResearch(w, 0, f.id, 'lames')).toBe('impossible');
    run(w, 40);
    expect(w.players[0].techs).toContain('lames');
  });
  it('annuler un chantier rend 75 %', () => {
    const w = testWorld();
    const o = spawnUnit(w, 'ouvrier', 0, 3, 3);
    const r = commandBuild(w, 0, [o.id], 'caserne', 8, 8);
    expect(commandDemolish(w, 0, r.id)).toBe(true);
    expect(w.players[0].stock.bois).toBe(1000 - 150 + Math.floor(150 * 0.75));
  });
  it('ordre contextuel : récolte, attaque, déplacement', () => {
    const w = testWorld(32, 32, (set) => set(20, 20, Tile.Foret));
    const o = spawnUnit(w, 'ouvrier', 0, 3, 3);
    const l = spawnUnit(w, 'lancier', 0, 4, 3);
    const m = addMine(w, 10, 3);
    expect(commandSmart(w, 0, [o.id], 10.5, 3.5)).toBe('gather');
    expect(o.order).toMatchObject({ kind: 'gather', res: 'ambre', mine: m.id });
    expect(commandSmart(w, 0, [o.id], 20.5, 20.5)).toBe('gather');
    expect(o.order).toMatchObject({ kind: 'gather', res: 'bois' });
    const e = spawnUnit(w, 'archer', 1, 15, 15);
    expect(commandSmart(w, 0, [l.id], 15, 15)).toBe('attack');
    expect(l.order).toMatchObject({ kind: 'attack', target: e.id });
    expect(commandSmart(w, 0, [l.id], 25, 5)).toBe('move');
  });
  it('déplacement en formation : destinations distinctes', () => {
    const w = testWorld();
    const ids = [0, 1, 2, 3, 4].map((i) => spawnUnit(w, 'lancier', 0, 3 + i, 3).id);
    commandMove(w, 0, ids, 20, 20);
    const dests = new Set(w.units.map((u) => (u.order.kind === 'move' ? `${Math.floor(u.order.x)},${Math.floor(u.order.y)}` : '')));
    expect(dests.size).toBe(5);
    run(w, 12);
    for (const u of w.units) expect(Math.hypot(u.x - 20, u.y - 20)).toBeLessThan(3);
  });
  it('point de ralliement : les nouvelles recrues s’y rendent', () => {
    const w = testWorld();
    const c = addBuilding(w, 'caserne', 0, 5, 5);
    addBuilding(w, 'citadelle', 0, 20, 20);
    expect(commandRally(w, 0, c.id, 15, 6)).toBe(true);
    commandTrain(w, 0, c.id, 'lancier');
    run(w, UNITS.lancier.time + 8);
    const u = w.units.find((x) => x.type === 'lancier');
    expect(u && Math.hypot(u.x - 15, u.y - 6)).toBeLessThan(1.5);
  });
});
