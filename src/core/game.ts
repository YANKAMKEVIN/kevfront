import { MISSIONS, SKIRMISH_MAPS, missionById, type MissionDef, type ObjectiveDef, type SideSetup } from '../data/missions';
import { aiThink, aiThinkInterval, newAi, type AiLevel, type AiState } from './ai';
import { commandMove, placementError } from './commands';
import { updateFog } from './fog';
import { generateMap, type MapSpec } from './mapgen';
import { nearestFree } from './movement';
import { step } from './sim';
import { DT, type Stock, type Team, type World } from './types';
import { addBuilding, addMine, center, createWorld, spawnUnit } from './world';

export type GameSetup =
  | { kind: 'mission'; missionId: string }
  | { kind: 'escarmouche'; mapId: string; level: AiLevel };

export interface GameState {
  setup: GameSetup;
  world: World;
  ais: AiState[];
  objectives: ObjectiveDef[];
  done: boolean[];
  waveIndex: number;
  gatheredAmbre: number;
  gatheredTotal: number;
  biome: MapSpec['biome'];
}

const SKIRMISH_SIDE: SideSetup = { stock: { ambre: 300, bois: 250 }, buildings: [{ type: 'citadelle', dx: -1, dy: -1 }], units: [{ type: 'ouvrier', n: 5 }] };

function setupSide(w: World, team: Team, side: SideSetup, base: { x: number; y: number }): void {
  for (const p of side.buildings) {
    let tx = base.x + p.dx;
    let ty = base.y + p.dy;
    if (placementError(w, team, p.type, tx, ty) === 'occupe') {
      // Décale légèrement si un gisement ou un arbre gêne.
      outer: for (let r = 1; r < 6; r++) {
        for (let oy = -r; oy <= r; oy++) {
          for (let ox = -r; ox <= r; ox++) {
            if (placementError(w, team, p.type, tx + ox, ty + oy) === null || (team === 1 && placementError(w, team, p.type, tx + ox, ty + oy) === 'inexplore')) {
              tx += ox;
              ty += oy;
              break outer;
            }
          }
        }
      }
    }
    addBuilding(w, p.type, team, tx, ty, p.built ?? 1);
  }
  let k = 0;
  for (const grp of side.units) {
    for (let i = 0; i < grp.n; i++) {
      const ang = k * 0.9;
      const r = 3 + (k % 3);
      const fx = Math.floor(base.x + Math.cos(ang) * r);
      const fy = Math.floor(base.y + 2.5 + Math.sin(ang) * r * 0.6);
      const spot = nearestFree(w, fx, fy, 8) ?? { x: fx, y: fy };
      spawnUnit(w, grp.type, team, spot.x + 0.5, spot.y + 0.5);
      k++;
    }
  }
}

function buildWorld(spec: MapSpec, scenario: string, player: SideSetup, enemy: SideSetup): World {
  const gen = generateMap(spec);
  const stocks: [Stock, Stock] = [player.stock, enemy.stock];
  const w = createWorld(gen.map, scenario, stocks);
  for (const m of gen.mines) addMine(w, m.x, m.y);
  const b0 = spec.bases[0] ?? { x: 8, y: 8 };
  const b1 = spec.bases[1] ?? { x: spec.w - 8, y: spec.h - 8 };
  // On révèle la base du joueur avant de placer ses bâtiments.
  for (let y = b0.y - 9; y <= b0.y + 9; y++) {
    for (let x = b0.x - 9; x <= b0.x + 9; x++) if (x >= 0 && y >= 0 && x < spec.w && y < spec.h) w.explored[y * spec.w + x] = 1;
  }
  setupSide(w, 0, player, b0);
  setupSide(w, 1, enemy, b1);
  updateFog(w, 0);
  return w;
}

export function newGame(setup: GameSetup, autoplay = false): GameState {
  let g: GameState;
  if (setup.kind === 'mission') {
    const m = missionById(setup.missionId) ?? (MISSIONS[0] as MissionDef);
    const w = buildWorld(m.map, m.id, m.player, m.enemy);
    const ais: AiState[] = [];
    if (m.enemy.ai) ais.push(newAi(1, m.enemy.ai.level, m.enemy.ai));
    g = { setup, world: w, ais, objectives: m.objectives, done: m.objectives.map(() => false), waveIndex: 0, gatheredAmbre: 0, gatheredTotal: 0, biome: m.map.biome };
  } else {
    const sm = SKIRMISH_MAPS.find((s) => s.id === setup.mapId) ?? SKIRMISH_MAPS[0];
    if (!sm) throw new Error('Aucune carte');
    const w = buildWorld(sm.map, 'escarmouche', SKIRMISH_SIDE, SKIRMISH_SIDE);
    g = {
      setup, world: w, ais: [newAi(1, setup.level)], objectives: [{ kind: 'detruire', label: 'Détruire tous les bâtiments ennemis' }],
      done: [false], waveIndex: 0, gatheredAmbre: 0, gatheredTotal: 0, biome: sm.map.biome,
    };
  }
  if (autoplay) setAutoplay(g, true);
  return g;
}

export function setAutoplay(g: GameState, on: boolean): void {
  g.ais = g.ais.filter((a) => a.team !== 0);
  if (on) g.ais.push(newAi(0, 'bot', { aggressive: true }));
}

export function isAutoplay(g: GameState): boolean {
  return g.ais.some((a) => a.team === 0);
}

export function mission(g: GameState): MissionDef | null {
  return g.setup.kind === 'mission' ? (missionById(g.setup.missionId) ?? null) : null;
}

export function elapsed(g: GameState): number {
  return g.world.tick * DT;
}

/** Un pas de jeu complet : simulation, IA, vagues scriptées et objectifs. */
export function updateGame(g: GameState): void {
  const w = g.world;
  if (w.outcome !== 'en-cours') return;
  step(w);
  for (const e of w.events) {
    if (e.t === 'gathered' && e.team === 0) {
      g.gatheredTotal += e.amount;
      if (e.res === 'ambre') g.gatheredAmbre += e.amount;
    }
  }
  for (const ai of g.ais) {
    const every = aiThinkInterval(ai);
    if ((w.tick + ai.team * 3) % every === 0) aiThink(w, ai);
  }
  spawnWaves(g);
  if (w.tick % 10 === 0) evaluate(g);
}

function spawnWaves(g: GameState): void {
  const m = mission(g);
  if (!m) return;
  const w = g.world;
  const secs = elapsed(g);
  while (g.waveIndex < m.waves.length && (m.waves[g.waveIndex]?.at ?? Infinity) <= secs) {
    const wave = m.waves[g.waveIndex];
    g.waveIndex++;
    if (!wave) break;
    const ids: number[] = [];
    let k = 0;
    for (const grp of wave.units) {
      for (let i = 0; i < grp.n; i++) {
        const spot = nearestFree(w, wave.from.x + (k % 3) - 1, wave.from.y + Math.floor(k / 3) % 3, 8) ?? wave.from;
        ids.push(spawnUnit(w, grp.type, 1, spot.x + 0.5, spot.y + 0.5).id);
        k++;
      }
    }
    const target = w.buildings.find((b) => b.team === 0 && b.type === 'citadelle') ?? w.buildings.find((b) => b.team === 0);
    if (target) {
      const c = center(target);
      commandMove(w, 1, ids, c.x, c.y, true);
    }
    w.events.push({ t: 'message', text: 'Une colonne du Givre approche !' });
  }
}

function checkObjective(g: GameState, o: ObjectiveDef): boolean {
  const w = g.world;
  switch (o.kind) {
    case 'detruire':
      return !w.buildings.some((b) => b.team === 1);
    case 'survivre':
      return elapsed(g) >= o.seconds;
    case 'recolter':
      return (o.res === 'ambre' ? g.gatheredAmbre : g.gatheredTotal) >= o.amount;
    case 'batir':
      return w.buildings.filter((b) => b.team === 0 && b.type === o.building && b.built >= 1).length >= o.count;
    case 'former':
      return w.units.filter((u) => u.team === 0 && u.type !== 'ouvrier').length >= o.count;
  }
}

export function evaluate(g: GameState): void {
  const w = g.world;
  g.objectives.forEach((o, i) => {
    if (!g.done[i] && checkObjective(g, o)) g.done[i] = true;
  });
  if (g.done.every(Boolean)) {
    w.outcome = 'victoire';
    return;
  }
  const mine = w.buildings.filter((b) => b.team === 0);
  const hasCitadel = mine.some((b) => b.type === 'citadelle');
  const units = w.units.filter((u) => u.team === 0);
  const survival = g.objectives.some((o) => o.kind === 'survivre');
  if ((survival && !hasCitadel) || (mine.length === 0 && units.length === 0)) {
    w.outcome = 'defaite';
  }
}

export function stars(g: GameState): number {
  if (g.world.outcome !== 'victoire') return 0;
  const m = mission(g);
  const par = m ? m.par : 1200;
  const t = elapsed(g);
  if (t <= par) return 3;
  if (t <= par * 1.6) return 2;
  return 1;
}
