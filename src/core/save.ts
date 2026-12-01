import { BUILDINGS } from '../data/buildings';
import { MISSIONS } from '../data/missions';
import { UNITS } from '../data/units';
import type { GameState } from './game';
import { hashString } from './rng';
import type { Building, Mine, PlayerState, Unit } from './types';

/** Version courante du format de sauvegarde. */
export const SAVE_VERSION = 3;
export const SAVE_KEY = 'kevfront.save';
export const BACKUP_KEY = 'kevfront.save.bak';

export interface MissionRecord {
  completed: boolean;
  stars: number;
  bestTime: number | null;
}

export interface Settings {
  sfx: number;
  music: number;
  speed: 1 | 1.5 | 2;
  edgeScroll: boolean;
  effects: 'complets' | 'reduits';
  difficulty: 'facile' | 'normal' | 'difficile';
}

export interface Profile {
  missions: Record<string, MissionRecord>;
  settings: Settings;
  stats: { victories: number; defeats: number; kills: number; playSeconds: number; gathered: number };
  /** Partie en cours (reprise après fermeture), ou null. */
  battle: GameState | null;
  seenTutorial: boolean;
  /** Premier geste guidé fait (main fantôme de la mission 1) : elle ne revient plus. */
  guideDone: boolean;
}

export interface SaveEnvelope {
  game: 'kevfront';
  version: number;
  savedAt: string;
  checksum: number;
  data: unknown;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult =
  | { status: 'nouvelle'; data: Profile }
  | { status: 'ok'; data: Profile; migratedFrom?: number }
  | { status: 'restauree'; data: Profile; reason: string };

export function newProfile(): Profile {
  return {
    missions: {},
    settings: { sfx: 0.8, music: 0.5, speed: 1, edgeScroll: true, effects: 'complets', difficulty: 'normal' },
    stats: { victories: 0, defeats: 0, kills: 0, playSeconds: 0, gathered: 0 },
    battle: null,
    seenTutorial: false,
    guideDone: false,
  };
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

/** MIGRATIONS[n] transforme la version n en n+1. */
export const MIGRATIONS: Record<number, Migration> = {
  1: (d) => {
    // v1 → v2 : le volume unique « volume » est scindé en effets et musique, ajout des statistiques.
    const { volume, ...rest } = d as { volume?: number } & Record<string, unknown>;
    const settings = (rest.settings ?? {}) as Record<string, unknown>;
    const v = typeof volume === 'number' ? volume : 0.8;
    return { ...rest, settings: { ...settings, sfx: v, music: v * 0.6 }, stats: rest.stats ?? {} };
  },
  2: (d) => {
    // v2 → v3 : drapeau du premier geste guidé. Un joueur qui a déjà fini une partie ne revoit pas la main.
    const stats = (d.stats ?? {}) as Record<string, unknown>;
    const missions = (d.missions ?? {}) as Record<string, { completed?: unknown } | null>;
    const played = Object.values(missions).some((m) => m?.completed === true) || Number(stats.victories) > 0 || Number(stats.defeats) > 0;
    return { ...d, guideDone: played };
  },
};

export function checksumOf(data: unknown): number {
  return hashString(JSON.stringify(data));
}

export function serialize(data: Profile, now = new Date()): string {
  const env: SaveEnvelope = { game: 'kevfront', version: SAVE_VERSION, savedAt: now.toISOString(), checksum: checksumOf(data), data };
  return JSON.stringify(env);
}

const num = (v: unknown, min: number, max: number, dflt: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : dflt;
const int = (v: unknown, min: number, max: number, dflt: number): number => Math.round(num(v, min, max, dflt));

/** Vérifie la forme d'une partie sauvegardée (sinon on la jette sans casser le profil). */
export function isGameState(v: unknown): v is GameState {
  if (!v || typeof v !== 'object') return false;
  const g = v as Partial<GameState>;
  const w = g.world;
  if (!w || typeof w !== 'object' || !g.setup || !Array.isArray(g.ais) || !Array.isArray(g.objectives) || !Array.isArray(g.done)) return false;
  if (!w.map || !Array.isArray(w.map.tiles) || w.map.tiles.length !== w.map.w * w.map.h) return false;
  if (!Array.isArray(w.units) || !Array.isArray(w.buildings) || !Array.isArray(w.mines) || !Array.isArray(w.players) || w.players.length !== 2) return false;
  if (!Array.isArray(w.explored) || w.explored.length !== w.map.tiles.length) return false;
  if (typeof w.tick !== 'number' || typeof w.nextId !== 'number' || w.outcome !== 'en-cours') return false;
  if (g.setup.kind === 'mission' && !MISSIONS.some((m) => m.id === (g.setup as { missionId: string }).missionId)) return false;
  return w.units.every(validUnit) && w.buildings.every(validBuilding) && w.mines.every(validMine) && w.players.every(validPlayer);
}

const finite = (...v: unknown[]): boolean => v.every((x) => typeof x === 'number' && Number.isFinite(x));
const ORDER_KINDS = new Set(['idle', 'move', 'attack', 'gather', 'return', 'build', 'hold']);

/* Contrôle entité par entité : une partie abîmée est jetée plutôt que de planter à la reprise. */
function validUnit(v: unknown): boolean {
  const u = v as Partial<Unit> | null;
  return !!u && u.cat === 'unit' && typeof u.type === 'string' && u.type in UNITS && (u.team === 0 || u.team === 1)
    && finite(u.id, u.x, u.y, u.hp, u.cooldown) && !!u.order && ORDER_KINDS.has(u.order.kind) && Array.isArray(u.path);
}

function validBuilding(v: unknown): boolean {
  const b = v as Partial<Building> | null;
  return !!b && b.cat === 'building' && typeof b.type === 'string' && b.type in BUILDINGS && (b.team === 0 || b.team === 1)
    && finite(b.id, b.tx, b.ty, b.hp, b.built) && Array.isArray(b.queue);
}

function validMine(v: unknown): boolean {
  const m = v as Partial<Mine> | null;
  return !!m && m.cat === 'mine' && finite(m.id, m.tx, m.ty, m.amount);
}

function validPlayer(v: unknown): boolean {
  const p = v as Partial<PlayerState> | null;
  return !!p && !!p.stock && finite(p.stock.ambre, p.stock.bois) && Array.isArray(p.techs);
}

/** Reconstruit un profil sain champ par champ (valeurs invalides → défaut). */
export function sanitize(raw: unknown): Profile {
  const base = newProfile();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const missions = (r.missions ?? {}) as Record<string, Record<string, unknown>>;
  for (const m of MISSIONS) {
    const rec = missions[m.id];
    if (!rec || typeof rec !== 'object') continue;
    base.missions[m.id] = {
      completed: rec.completed === true,
      stars: int(rec.stars, 0, 3, 0),
      bestTime: typeof rec.bestTime === 'number' ? int(rec.bestTime, 1, 1e6, 0) : null,
    };
  }
  const st = (r.settings ?? {}) as Record<string, unknown>;
  base.settings = {
    sfx: num(st.sfx, 0, 1, base.settings.sfx),
    music: num(st.music, 0, 1, base.settings.music),
    speed: st.speed === 1.5 || st.speed === 2 ? st.speed : 1,
    edgeScroll: st.edgeScroll !== false,
    effects: st.effects === 'reduits' ? 'reduits' : 'complets',
    difficulty: st.difficulty === 'facile' || st.difficulty === 'difficile' ? st.difficulty : 'normal',
  };
  const stats = (r.stats ?? {}) as Record<string, unknown>;
  base.stats = {
    victories: int(stats.victories, 0, 1e6, 0),
    defeats: int(stats.defeats, 0, 1e6, 0),
    kills: int(stats.kills, 0, 1e8, 0),
    playSeconds: int(stats.playSeconds, 0, 1e9, 0),
    gathered: int(stats.gathered, 0, 1e9, 0),
  };
  base.battle = isGameState(r.battle) ? r.battle : null;
  base.seenTutorial = r.seenTutorial === true;
  base.guideDone = r.guideDone === true;
  return base;
}

/** Décode une sauvegarde ; lève une erreur si elle est corrompue. */
export function deserialize(text: string): { data: Profile; migratedFrom?: number } {
  const env = JSON.parse(text) as Partial<SaveEnvelope>;
  if (env.game !== 'kevfront') throw new Error('Pas une sauvegarde d’Assaut');
  if (typeof env.version !== 'number' || env.version < 1) throw new Error('Version invalide');
  if (env.version > SAVE_VERSION) throw new Error('Sauvegarde d’une version plus récente');
  if (env.checksum !== checksumOf(env.data)) throw new Error('Somme de contrôle invalide');
  let data = env.data as Record<string, unknown>;
  for (let v = env.version; v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (!m) throw new Error(`Migration manquante depuis la v${v}`);
    data = m(data);
  }
  const out = { data: sanitize(data) };
  return env.version < SAVE_VERSION ? { ...out, migratedFrom: env.version } : out;
}

/** Charge la sauvegarde principale, ou la copie de secours si elle est abîmée. */
export function load(store: KeyValueStore): LoadResult {
  // Un stockage qui lève (accès refusé, mode privé strict) équivaut à un stockage vide.
  const read = (k: string): string | null => {
    try {
      return store.getItem(k);
    } catch {
      return null;
    }
  };
  const main = read(SAVE_KEY);
  if (main === null) {
    const bak = read(BACKUP_KEY);
    if (bak === null) return { status: 'nouvelle', data: newProfile() };
    try {
      return { status: 'restauree', data: deserialize(bak).data, reason: 'Sauvegarde principale absente' };
    } catch {
      return { status: 'nouvelle', data: newProfile() };
    }
  }
  try {
    const r = deserialize(main);
    return r.migratedFrom !== undefined ? { status: 'ok', data: r.data, migratedFrom: r.migratedFrom } : { status: 'ok', data: r.data };
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'Erreur inconnue';
    const bak = read(BACKUP_KEY);
    if (bak !== null) {
      try {
        return { status: 'restauree', data: deserialize(bak).data, reason };
      } catch {
        /* la copie est aussi abîmée */
      }
    }
    return { status: 'restauree', data: newProfile(), reason };
  }
}

/** Écrit la sauvegarde ; l'ancienne version valide devient la copie de secours. */
export function save(store: KeyValueStore, data: Profile, now = new Date()): boolean {
  const text = serialize(data, now);
  try {
    const prev = store.getItem(SAVE_KEY);
    if (prev !== null) {
      try {
        deserialize(prev);
        store.setItem(BACKUP_KEY, prev);
      } catch {
        /* on ne sauvegarde pas une copie corrompue */
      }
    }
    store.setItem(SAVE_KEY, text);
    return true;
  } catch {
    // Quota dépassé : on retente sans la partie en cours.
    try {
      store.setItem(SAVE_KEY, serialize({ ...data, battle: null }, now));
    } catch {
      return false;
    }
    return false;
  }
}

/** Enregistre le résultat d'une mission. */
export function recordMission(p: Profile, id: string, stars: number, seconds: number): void {
  const prev = p.missions[id];
  p.missions[id] = {
    completed: true,
    stars: Math.max(prev?.stars ?? 0, stars),
    bestTime: prev?.bestTime ? Math.min(prev.bestTime, Math.round(seconds)) : Math.round(seconds),
  };
}

export function missionUnlocked(p: Profile, index: number): boolean {
  if (index === 0) return true;
  const prev = MISSIONS[index - 1];
  return !!prev && p.missions[prev.id]?.completed === true;
}
