import { describe, expect, it } from 'vitest';
import { elapsed, newGame, updateGame } from '../src/core/game';
import { hashString } from '../src/core/rng';
import { BACKUP_KEY, checksumOf, deserialize, isGameState, load, missionUnlocked, newProfile, recordMission, SAVE_KEY, SAVE_VERSION, sanitize, save, serialize, type KeyValueStore } from '../src/core/save';

function memStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

describe('sauvegarde versionnée', () => {
  it('aller-retour sans perte', () => {
    const p = newProfile();
    recordMission(p, 'm1', 2, 400);
    p.settings.music = 0.2;
    const back = deserialize(serialize(p)).data;
    expect(back).toEqual(p);
  });
  it('profil vide au premier lancement', () => {
    expect(load(memStore()).status).toBe('nouvelle');
  });
  it('somme de contrôle invalide → copie de secours restaurée', () => {
    const s = memStore();
    const p = newProfile();
    recordMission(p, 'm1', 3, 300);
    save(s, p);
    recordMission(p, 'm2', 1, 900);
    save(s, p);
    const env = JSON.parse(s.map.get(SAVE_KEY) ?? '{}');
    env.data.missions.m2.stars = 3;
    s.setItem(SAVE_KEY, JSON.stringify(env));
    const r = load(s);
    expect(r.status).toBe('restauree');
    expect(r.data.missions.m1?.stars).toBe(3);
    expect(r.data.missions.m2).toBeUndefined();
  });
  it('JSON illisible sans secours → nouveau profil signalé', () => {
    const s = memStore();
    s.setItem(SAVE_KEY, '{oups');
    const r = load(s);
    expect(r.status).toBe('restauree');
    expect(r.data).toEqual(newProfile());
  });
  it('la copie de secours seule suffit', () => {
    const s = memStore();
    const p = newProfile();
    p.stats.victories = 4;
    s.setItem(BACKUP_KEY, serialize(p));
    expect(load(s)).toMatchObject({ status: 'restauree', data: { stats: { victories: 4 } } });
  });
  it('migration v1 → v2 du volume unique', () => {
    const v1 = { missions: { m1: { completed: true, stars: 2, bestTime: 500 } }, volume: 0.5, settings: { speed: 2 } };
    const env = { game: 'kevfront', version: 1, savedAt: '', checksum: checksumOf(v1), data: v1 };
    const r = deserialize(JSON.stringify(env));
    expect(r.migratedFrom).toBe(1);
    expect(r.data.settings.sfx).toBe(0.5);
    expect(r.data.settings.music).toBeCloseTo(0.3);
    expect(r.data.settings.speed).toBe(2);
    expect(r.data.missions.m1?.stars).toBe(2);
    expect(SAVE_VERSION).toBe(3);
  });
  it('migration v2 → v3 : la main du premier geste ne revient pas chez un joueur qui a déjà joué', () => {
    const wrap = (data: Record<string, unknown>) => JSON.stringify({ game: 'kevfront', version: 2, savedAt: '', checksum: checksumOf(data), data });
    const nouveau = deserialize(wrap({ missions: {}, stats: { victories: 0, defeats: 0 }, seenTutorial: true }));
    expect(nouveau.migratedFrom).toBe(2);
    expect(nouveau.data.guideDone).toBe(false);
    expect(deserialize(wrap({ missions: { m1: { completed: true, stars: 1, bestTime: 900 } } })).data.guideDone).toBe(true);
    expect(deserialize(wrap({ missions: {}, stats: { defeats: 2 } })).data.guideDone).toBe(true);
    expect(deserialize(wrap({ stats: { victories: 1 } })).data.guideDone).toBe(true);
    expect(deserialize(wrap({})).data.guideDone).toBe(false);
  });
  it('le drapeau du premier geste survit à un aller-retour et vaut faux par défaut', () => {
    const p = newProfile();
    expect(p.guideDone).toBe(false);
    p.guideDone = true;
    expect(deserialize(serialize(p)).data.guideDone).toBe(true);
    expect(sanitize({ guideDone: 'oui' }).guideDone).toBe(false);
  });
  it('refuse une version future ou un autre jeu', () => {
    const p = newProfile();
    const fut = { game: 'kevfront', version: 99, savedAt: '', checksum: checksumOf(p), data: p };
    expect(() => deserialize(JSON.stringify(fut))).toThrow();
    expect(() => deserialize(JSON.stringify({ ...fut, game: 'autre', version: 2 }))).toThrow();
  });
  it('assainit les valeurs aberrantes', () => {
    const p = sanitize({ missions: { m1: { completed: true, stars: 9 }, inconnue: { completed: true } }, settings: { sfx: 7, speed: 5, effects: 'x' }, stats: { kills: -4 } });
    expect(p.missions.m1?.stars).toBe(3);
    expect(p.missions).not.toHaveProperty('inconnue');
    expect(p.settings.sfx).toBe(1);
    expect(p.settings.speed).toBe(1);
    expect(p.settings.effects).toBe('complets');
    expect(p.stats.kills).toBe(0);
    expect(sanitize(null)).toEqual(newProfile());
  });
  it('une partie sauvegardée reprend à l’identique (déterminisme)', () => {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'normal' }, true);
    for (let i = 0; i < 20 * 90; i++) updateGame(g);
    const p = newProfile();
    p.battle = g;
    const restored = deserialize(serialize(p)).data.battle;
    expect(restored).not.toBeNull();
    if (!restored) return;
    for (let i = 0; i < 20 * 60; i++) {
      updateGame(g);
      updateGame(restored);
    }
    expect(elapsed(restored)).toBe(elapsed(g));
    expect(hashString(JSON.stringify(restored.world.units))).toBe(hashString(JSON.stringify(g.world.units)));
  });
  it('une partie corrompue est ignorée sans perdre le profil', () => {
    const g = newGame({ kind: 'mission', missionId: 'm2' });
    expect(isGameState(g)).toBe(true);
    const bad = { ...g, world: { ...g.world, explored: [1, 2] } };
    const p = sanitize({ battle: bad, stats: { victories: 3 } });
    expect(p.battle).toBeNull();
    expect(p.stats.victories).toBe(3);
  });
  it('une partie aux entités abîmées est jetée (pas de plantage à la reprise)', () => {
    const fresh = () => structuredClone(newGame({ kind: 'escarmouche', mapId: 'gue', level: 'normal' }));
    const cases: Array<(g: ReturnType<typeof fresh>) => void> = [
      (g) => { (g.world.units[0] as { x: unknown }).x = null; },
      (g) => { (g.world.units[0] as { type: string }).type = 'dragon'; },
      (g) => { (g.world.units[0] as { order: unknown }).order = { kind: 'voler' }; },
      (g) => { (g.world.buildings[0] as { queue: unknown }).queue = 'x'; },
      (g) => { (g.world.buildings[0] as { hp: unknown }).hp = 'beaucoup'; },
      (g) => { (g.world.mines[0] as { amount: unknown }).amount = undefined; },
      (g) => { (g.world.players[1].stock as { ambre: unknown }).ambre = null; },
      (g) => { (g.world.units as unknown[]).push(null); },
    ];
    for (const corrupt of cases) {
      const g = fresh();
      expect(isGameState(g)).toBe(true);
      corrupt(g);
      expect(isGameState(g)).toBe(false);
      expect(sanitize({ battle: g, stats: { victories: 2 } })).toMatchObject({ battle: null, stats: { victories: 2 } });
    }
  });
  it('localStorage indisponible ou qui lève : le jeu continue', () => {
    const broken: KeyValueStore = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
      removeItem: () => { throw new Error('SecurityError'); },
    };
    expect(save(broken, newProfile())).toBe(false);
    expect(load(broken)).toEqual({ status: 'nouvelle', data: newProfile() });
  });
  it('quota dépassé : on sauvegarde sans la partie en cours', () => {
    const s = memStore();
    let calls = 0;
    const tight: KeyValueStore = { ...s, setItem: (k, v) => { calls++; if (v.length > 5000) throw new Error('quota'); s.setItem(k, v); } };
    const p = newProfile();
    p.battle = newGame({ kind: 'mission', missionId: 'm1' });
    expect(save(tight, p)).toBe(false);
    expect(calls).toBeGreaterThan(0);
    expect(load(s).data.battle).toBeNull();
  });
  it('progression : déblocage séquentiel et meilleur temps', () => {
    const p = newProfile();
    expect(missionUnlocked(p, 0)).toBe(true);
    expect(missionUnlocked(p, 1)).toBe(false);
    recordMission(p, 'm1', 1, 800);
    recordMission(p, 'm1', 3, 500);
    recordMission(p, 'm1', 2, 650);
    expect(p.missions.m1).toEqual({ completed: true, stars: 3, bestTime: 500 });
    expect(missionUnlocked(p, 1)).toBe(true);
  });
});
