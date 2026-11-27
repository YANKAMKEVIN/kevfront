import type { AiLevel } from '../core/ai';
import type { MapSpec } from '../core/mapgen';
import type { BuildingType, ResourceKind, Stock, UnitType } from '../core/types';

export type ObjectiveDef =
  | { kind: 'detruire'; label: string }
  | { kind: 'survivre'; seconds: number; label: string }
  | { kind: 'recolter'; res: ResourceKind | 'tout'; amount: number; label: string }
  | { kind: 'batir'; building: BuildingType; count: number; label: string }
  | { kind: 'former'; count: number; label: string };

export interface Placement {
  type: BuildingType;
  /** Décalage du coin haut-gauche par rapport au centre de la base. */
  dx: number;
  dy: number;
  built?: number;
}

export interface SideSetup {
  stock: Stock;
  buildings: Placement[];
  units: Array<{ type: UnitType; n: number }>;
}

export interface Wave {
  at: number;
  units: Array<{ type: UnitType; n: number }>;
  /** Point d'apparition (case). */
  from: { x: number; y: number };
}

export interface MissionDef {
  id: string;
  title: string;
  subtitle: string;
  briefing: string[];
  hint: string;
  map: MapSpec;
  player: SideSetup;
  enemy: SideSetup & { ai: { level: AiLevel; aggressive: boolean; builds: boolean; firstAttack?: number } | null };
  objectives: ObjectiveDef[];
  waves: Wave[];
  /** Temps de référence (s) pour les étoiles. */
  par: number;
  victory: string;
}

const STD_BASE: Placement[] = [{ type: 'citadelle', dx: -1, dy: -1 }];
const START_UNITS: Array<{ type: UnitType; n: number }> = [{ type: 'ouvrier', n: 4 }];

export const MISSIONS: MissionDef[] = [
  {
    id: 'm1', title: 'Le Premier Foyer', subtitle: 'Prologue — Les Marches d’Ambre',
    briefing: [
      'Capitaine Isaure, la Ligue de l’Ambre vous confie la vallée de Sourcelune. Le froid du Givre descend chaque hiver un peu plus bas.',
      'Rallumez une cité digne de ce nom : récoltez l’ambre et le bois, bâtissez une caserne et levez une garde.',
      'Des pillards du Givre rôdent au nord-est. Une fois prêts, chassez-les de la vallée.',
    ],
    hint: 'Sélectionnez des ouvriers puis touchez un gisement d’ambre ou une forêt pour récolter.',
    map: { w: 56, h: 56, seed: 1101, biome: 'printemps', bases: [{ x: 14, y: 42 }, { x: 44, y: 12 }], mines: [], water: 0.28, rock: 0.12, forest: 0.4 },
    player: { stock: { ambre: 200, bois: 150 }, buildings: STD_BASE, units: [{ type: 'ouvrier', n: 5 }] },
    enemy: {
      stock: { ambre: 0, bois: 0 },
      buildings: [{ type: 'foyer', dx: -1, dy: -1 }, { type: 'foyer', dx: 2, dy: 1 }],
      units: [{ type: 'lancier', n: 3 }, { type: 'archer', n: 2 }],
      ai: null,
    },
    objectives: [
      { kind: 'recolter', res: 'tout', amount: 400, label: 'Récolter 400 ressources' },
      { kind: 'batir', building: 'caserne', count: 1, label: 'Bâtir une caserne' },
      { kind: 'former', count: 5, label: 'Lever une garde de 5 soldats' },
      { kind: 'detruire', label: 'Chasser le camp des pillards' },
    ],
    waves: [], par: 600,
    victory: 'La vallée respire. Les premiers foyers fument sur Sourcelune.',
  },
  {
    id: 'm2', title: 'Les Vergers Gelés', subtitle: 'Chapitre I',
    briefing: [
      'Au-delà des collines, un avant-poste du Givre étouffe les vergers sous la glace.',
      'Son chef est prudent mais il bâtit. Frappez avant qu’il ne devienne une forteresse.',
    ],
    hint: 'Les archères brillent derrière une ligne de lanciers.',
    map: { w: 60, h: 60, seed: 2207, biome: 'printemps', bases: [{ x: 12, y: 46 }, { x: 47, y: 14 }], mines: [{ x: 28, y: 28 }], water: 0.25, rock: 0.14, forest: 0.42 },
    player: { stock: { ambre: 250, bois: 200 }, buildings: STD_BASE, units: [...START_UNITS, { type: 'lancier', n: 2 }] },
    enemy: { stock: { ambre: 200, bois: 200 }, buildings: [...STD_BASE, { type: 'foyer', dx: 3, dy: -1 }], units: [{ type: 'ouvrier', n: 4 }, { type: 'lancier', n: 2 }], ai: { level: 'facile', aggressive: true, builds: true } },
    objectives: [{ kind: 'detruire', label: 'Détruire l’avant-poste du Givre' }],
    waves: [], par: 900,
    victory: 'Les vergers dégèlent. Les paysans reviennent cueillir les pommes d’ambre.',
  },
  {
    id: 'm3', title: 'La Nuit Longue', subtitle: 'Chapitre II',
    briefing: [
      'Le Givre a juré de reprendre Sourcelune avant l’aube. Ses colonnes descendent de trois côtés.',
      'Tenez la citadelle huit minutes : des renforts de la Ligue arrivent au lever du jour.',
    ],
    hint: 'Les tours de guet et une garde postée près de la citadelle font la différence.',
    map: { w: 56, h: 56, seed: 3313, biome: 'automne', bases: [{ x: 28, y: 30 }, { x: 28, y: 4 }], mines: [], water: 0.22, rock: 0.16, forest: 0.45 },
    player: { stock: { ambre: 400, bois: 400 }, buildings: [...STD_BASE, { type: 'caserne', dx: 3, dy: -4 }, { type: 'foyer', dx: -5, dy: 2 }], units: [{ type: 'ouvrier', n: 6 }, { type: 'lancier', n: 3 }, { type: 'archer', n: 2 }] },
    enemy: { stock: { ambre: 0, bois: 0 }, buildings: [], units: [], ai: null },
    objectives: [{ kind: 'survivre', seconds: 480, label: 'Tenir jusqu’à l’aube (8 min)' }],
    waves: [
      { at: 75, units: [{ type: 'lancier', n: 4 }], from: { x: 28, y: 3 } },
      { at: 150, units: [{ type: 'lancier', n: 3 }, { type: 'archer', n: 3 }], from: { x: 3, y: 28 } },
      { at: 225, units: [{ type: 'lancier', n: 4 }, { type: 'archer', n: 3 }], from: { x: 52, y: 28 } },
      { at: 300, units: [{ type: 'chevalier', n: 3 }, { type: 'archer', n: 4 }], from: { x: 28, y: 3 } },
      { at: 370, units: [{ type: 'lancier', n: 5 }, { type: 'chevalier', n: 2 }], from: { x: 3, y: 28 } },
      { at: 430, units: [{ type: 'lancier', n: 5 }, { type: 'archer', n: 4 }, { type: 'chevalier', n: 2 }], from: { x: 52, y: 28 } },
    ],
    par: 480,
    victory: 'L’aube se lève sur des remparts intacts. Le Givre recule dans la brume.',
  },
  {
    id: 'm4', title: 'Le Gué des Corbeaux', subtitle: 'Chapitre III',
    briefing: [
      'Une rivière glacée sépare la Ligue du camp du Margrave. Seuls deux gués permettent de traverser.',
      'Tenez les gués, puis franchissez-les pour raser la citadelle ennemie.',
    ],
    hint: 'Les chevaliers traversent vite et chassent les archères ennemies.',
    map: { w: 68, h: 56, seed: 4421, biome: 'automne', bases: [{ x: 12, y: 28 }, { x: 56, y: 28 }], mines: [{ x: 30, y: 8 }, { x: 36, y: 46 }], water: 0.2, rock: 0.12, forest: 0.42, river: { x: 0.5, fords: [0.25, 0.75] } },
    player: { stock: { ambre: 300, bois: 300 }, buildings: STD_BASE, units: [{ type: 'ouvrier', n: 5 }, { type: 'lancier', n: 2 }] },
    enemy: { stock: { ambre: 300, bois: 300 }, buildings: [...STD_BASE, { type: 'caserne', dx: -4, dy: 3 }], units: [{ type: 'ouvrier', n: 6 }, { type: 'lancier', n: 3 }], ai: { level: 'normal', aggressive: true, builds: true } },
    objectives: [{ kind: 'detruire', label: 'Raser le camp du Margrave' }],
    waves: [], par: 1200,
    victory: 'Les corbeaux se dispersent : la rivière appartient à la Ligue.',
  },
  {
    id: 'm5', title: 'Les Mines Hurlantes', subtitle: 'Chapitre IV',
    briefing: [
      'Les veines d’ambre de Hurlevent alimenteront les forges de toute la Ligue… si vous tenez assez longtemps pour les exploiter.',
      'Récoltez 3 500 ambres pendant que le Givre tente de vous déloger.',
    ],
    hint: 'Un comptoir près des gisements raccourcit les trajets des ouvriers.',
    map: { w: 64, h: 64, seed: 5531, biome: 'hiver', bases: [{ x: 16, y: 48 }, { x: 50, y: 14 }], mines: [{ x: 30, y: 40 }, { x: 24, y: 28 }, { x: 40, y: 50 }], water: 0.22, rock: 0.18, forest: 0.4 },
    player: { stock: { ambre: 300, bois: 300 }, buildings: [...STD_BASE, { type: 'foyer', dx: 3, dy: 2 }], units: [{ type: 'ouvrier', n: 7 }, { type: 'lancier', n: 3 }, { type: 'archer', n: 2 }] },
    enemy: { stock: { ambre: 400, bois: 400 }, buildings: [...STD_BASE, { type: 'caserne', dx: -5, dy: 2 }, { type: 'foyer', dx: 3, dy: -3 }], units: [{ type: 'ouvrier', n: 8 }, { type: 'lancier', n: 3 }, { type: 'archer', n: 2 }], ai: { level: 'normal', aggressive: true, builds: true, firstAttack: 200 } },
    objectives: [{ kind: 'recolter', res: 'ambre', amount: 3500, label: 'Récolter 3 500 ambres' }],
    waves: [], par: 900,
    victory: 'Les forges de la Ligue rougeoient d’ambre neuf.',
  },
  {
    id: 'm6', title: 'Le Trône d’Hiver', subtitle: 'Chapitre final',
    briefing: [
      'Le Margrave Hiverne s’est retranché derrière ses tours dans le Col Blanc.',
      'Rassemblez toute la puissance de la Ligue — balistes comprises — et brisez le Trône d’Hiver.',
    ],
    hint: 'Les balistes rasent les tours de loin ; protégez-les avec lanciers et chevaliers.',
    map: { w: 72, h: 64, seed: 6661, biome: 'hiver', bases: [{ x: 14, y: 50 }, { x: 57, y: 14 }], mines: [{ x: 34, y: 30 }, { x: 20, y: 22 }, { x: 48, y: 44 }], water: 0.2, rock: 0.2, forest: 0.38 },
    player: { stock: { ambre: 400, bois: 400 }, buildings: [...STD_BASE, { type: 'caserne', dx: 3, dy: -4 }], units: [{ type: 'ouvrier', n: 7 }, { type: 'lancier', n: 4 }, { type: 'archer', n: 2 }] },
    enemy: {
      stock: { ambre: 500, bois: 500 },
      buildings: [...STD_BASE, { type: 'caserne', dx: -5, dy: 2 }, { type: 'tour', dx: -4, dy: 5 }, { type: 'tour', dx: -6, dy: -2 }, { type: 'foyer', dx: 3, dy: -3 }, { type: 'foyer', dx: 3, dy: 3 }],
      units: [{ type: 'ouvrier', n: 8 }, { type: 'lancier', n: 4 }, { type: 'archer', n: 3 }],
      ai: { level: 'difficile', aggressive: true, builds: true, firstAttack: 330 },
    },
    objectives: [{ kind: 'detruire', label: 'Briser le Trône d’Hiver' }],
    waves: [], par: 1500,
    victory: 'Le Trône d’Hiver s’effondre. Le printemps revient sur toutes les Marches d’Ambre.',
  },
];

export interface SkirmishMap {
  id: string;
  name: string;
  desc: string;
  map: MapSpec;
}

export const SKIRMISH_MAPS: SkirmishMap[] = [
  { id: 'vallee', name: 'Vallée d’Ambre', desc: 'Prairies printanières, gisements généreux.', map: { w: 64, h: 64, seed: 9101, biome: 'printemps', bases: [{ x: 14, y: 50 }, { x: 50, y: 14 }], mines: [{ x: 31, y: 31 }, { x: 14, y: 20 }, { x: 46, y: 42 }], water: 0.24, rock: 0.14, forest: 0.42 } },
  { id: 'gue', name: 'Gué des Corbeaux', desc: 'Une rivière, deux gués, des embuscades.', map: { w: 68, h: 56, seed: 9207, biome: 'automne', bases: [{ x: 12, y: 28 }, { x: 56, y: 28 }], mines: [{ x: 30, y: 8 }, { x: 36, y: 46 }], water: 0.2, rock: 0.12, forest: 0.42, river: { x: 0.5, fords: [0.25, 0.75] } } },
  { id: 'col', name: 'Col Blanc', desc: 'Neige, rochers et passages étroits.', map: { w: 64, h: 64, seed: 9311, biome: 'hiver', bases: [{ x: 50, y: 50 }, { x: 14, y: 14 }], mines: [{ x: 31, y: 31 }], water: 0.18, rock: 0.24, forest: 0.36 } },
];

export function missionById(id: string): MissionDef | undefined {
  return MISSIONS.find((m) => m.id === id);
}
