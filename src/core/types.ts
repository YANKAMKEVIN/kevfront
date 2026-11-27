/** Types partagés de la simulation. Tout l'état du monde est sérialisable en JSON. */

export type Team = 0 | 1;
export type ResourceKind = 'ambre' | 'bois';
export type Stock = Record<ResourceKind, number>;

export type UnitType = 'ouvrier' | 'lancier' | 'archer' | 'chevalier' | 'baliste';
export type BuildingType = 'citadelle' | 'foyer' | 'comptoir' | 'caserne' | 'ecurie' | 'atelier' | 'forge' | 'tour';
export type TechId = 'lames' | 'cottes' | 'fleches';
export type ArmorClass = 'leger' | 'lourd' | 'cavalerie' | 'batiment';

export const Tile = { Herbe: 0, Foret: 1, Eau: 2, Roc: 3, Sable: 4 } as const;
export type TileId = (typeof Tile)[keyof typeof Tile];

export interface MapData {
  w: number;
  h: number;
  /** Type de terrain par case (index = y * w + x). */
  tiles: number[];
  /** Bois restant par case de forêt. */
  wood: number[];
  /** Variation décorative stable par case (0..255). */
  deco: number[];
  seed: number;
}

export type Order =
  | { kind: 'idle' }
  | { kind: 'move'; x: number; y: number; attackMove: boolean }
  | { kind: 'attack'; target: number; resume?: { x: number; y: number } }
  | { kind: 'gather'; res: ResourceKind; mine: number; tile: number }
  | { kind: 'return' }
  | { kind: 'build'; target: number }
  | { kind: 'hold' };

export interface Carry {
  res: ResourceKind;
  amount: number;
}

export interface Unit {
  id: number;
  cat: 'unit';
  type: UnitType;
  team: Team;
  x: number;
  y: number;
  hp: number;
  order: Order;
  /** Ordre de récolte mémorisé pour reprendre après un dépôt. */
  lastGather: { res: ResourceKind; mine: number; tile: number } | null;
  path: number[];
  pathIdx: number;
  /** Destination du chemin courant (case), pour savoir quand recalculer. */
  pathGoal: number;
  repath: number;
  cooldown: number;
  workTimer: number;
  carry: Carry | null;
  targetId: number;
  facing: number;
  anim: number;
  flash: number;
  stuck: number;
}

export interface QueueItem {
  kind: 'unit' | 'tech';
  id: UnitType | TechId;
  progress: number;
}

export interface Building {
  id: number;
  cat: 'building';
  type: BuildingType;
  team: Team;
  tx: number;
  ty: number;
  hp: number;
  /** Avancement de la construction (0..1). 1 = terminé. */
  built: number;
  queue: QueueItem[];
  rally: { x: number; y: number } | null;
  cooldown: number;
  targetId: number;
  flash: number;
}

export interface Mine {
  id: number;
  cat: 'mine';
  tx: number;
  ty: number;
  amount: number;
}

export type Entity = Unit | Building | Mine;

export interface Projectile {
  x: number;
  y: number;
  tx: number;
  ty: number;
  target: number;
  speed: number;
  damage: number;
  from: Team;
  kind: 'fleche' | 'carreau' | 'pierre';
  /** Classe de l'attaquant pour le multiplicateur. */
  attacker: UnitType | 'tour';
  t: number;
  dist: number;
}

export interface PlayerState {
  stock: Stock;
  techs: TechId[];
  /** Statistiques de la partie. */
  gathered: number;
  trained: number;
  kills: number;
  losses: number;
}

/** Événement ponctuel produit par la simulation (son, particules, messages). */
export type SimEvent =
  | { t: 'hit'; x: number; y: number; target: number; building: boolean }
  | { t: 'death'; x: number; y: number; team: Team; unitType: UnitType }
  | { t: 'destroyed'; x: number; y: number; team: Team; buildingType: BuildingType; size: number }
  | { t: 'shoot'; x: number; y: number; team: Team }
  | { t: 'gathered'; x: number; y: number; res: ResourceKind; amount: number; team: Team }
  | { t: 'trained'; x: number; y: number; team: Team; unitType: UnitType }
  | { t: 'built'; x: number; y: number; team: Team; buildingType: BuildingType }
  | { t: 'tech'; team: Team; tech: TechId }
  | { t: 'underAttack'; x: number; y: number; team: Team }
  | { t: 'terrain'; tile: number }
  | { t: 'message'; text: string };

export interface World {
  version: 1;
  tick: number;
  nextId: number;
  rng: number;
  map: MapData;
  units: Unit[];
  buildings: Building[];
  mines: Mine[];
  projectiles: Projectile[];
  players: [PlayerState, PlayerState];
  /** Cases découvertes par le joueur (0/1). */
  explored: number[];
  /** Identifiant de mission ou « escarmouche ». */
  scenario: string;
  /** Événements de la dernière mise à jour (non sauvegardés de façon significative). */
  events: SimEvent[];
  /** Compteurs libres pour les objectifs de mission. */
  flags: Record<string, number>;
  outcome: 'en-cours' | 'victoire' | 'defaite';
}

export const TICK_RATE = 20;
export const DT = 1 / TICK_RATE;
