import type { BuildingType, Stock, TechId, UnitType } from '../core/types';

export interface BuildingDef {
  name: string;
  desc: string;
  size: number;
  hp: number;
  armor: number;
  cost: Stock;
  time: number;
  pop: number;
  sight: number;
  trains: UnitType[];
  techs: TechId[];
  requires: BuildingType | null;
  dropoff: boolean;
  attack: { damage: number; range: number; cooldown: number } | null;
  hotkey: string;
}

export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  citadelle: {
    name: 'Citadelle', desc: 'Cœur de la cité. Forme les ouvriers et reçoit les récoltes.',
    size: 3, hp: 1800, armor: 3, cost: { ambre: 400, bois: 300 }, time: 70, pop: 10, sight: 9,
    trains: ['ouvrier'], techs: [], requires: null, dropoff: true,
    attack: { damage: 6, range: 6, cooldown: 1.6 }, hotkey: 'T',
  },
  foyer: {
    name: 'Foyer', desc: 'Maison chaleureuse : +8 de population.',
    size: 2, hp: 420, armor: 1, cost: { ambre: 0, bois: 80 }, time: 18, pop: 8, sight: 5,
    trains: [], techs: [], requires: null, dropoff: false, attack: null, hotkey: 'F',
  },
  comptoir: {
    name: 'Comptoir', desc: 'Entrepôt avancé où les ouvriers déposent ambre et bois.',
    size: 2, hp: 520, armor: 1, cost: { ambre: 0, bois: 100 }, time: 22, pop: 0, sight: 6,
    trains: [], techs: [], requires: null, dropoff: true, attack: null, hotkey: 'P',
  },
  caserne: {
    name: 'Caserne', desc: 'Forme lanciers et archères.',
    size: 3, hp: 950, armor: 2, cost: { ambre: 100, bois: 150 }, time: 38, pop: 0, sight: 6,
    trains: ['lancier', 'archer'], techs: [], requires: null, dropoff: false, attack: null, hotkey: 'K',
  },
  forge: {
    name: 'Forge', desc: 'Recherche les améliorations d’armes et d’armures.',
    size: 2, hp: 700, armor: 2, cost: { ambre: 120, bois: 100 }, time: 32, pop: 0, sight: 5,
    trains: [], techs: ['lames', 'cottes', 'fleches'], requires: 'caserne', dropoff: false, attack: null, hotkey: 'G',
  },
  ecurie: {
    name: 'Écurie', desc: 'Forme les chevaliers.',
    size: 3, hp: 950, armor: 2, cost: { ambre: 150, bois: 150 }, time: 42, pop: 0, sight: 6,
    trains: ['chevalier'], techs: [], requires: 'caserne', dropoff: false, attack: null, hotkey: 'E',
  },
  atelier: {
    name: 'Atelier', desc: 'Assemble les balistes de siège.',
    size: 3, hp: 950, armor: 2, cost: { ambre: 200, bois: 200 }, time: 48, pop: 0, sight: 6,
    trains: ['baliste'], techs: [], requires: 'forge', dropoff: false, attack: null, hotkey: 'W',
  },
  tour: {
    name: 'Tour de guet', desc: 'Défense qui décoche des flèches sur les ennemis proches.',
    size: 2, hp: 750, armor: 3, cost: { ambre: 100, bois: 120 }, time: 32, pop: 0, sight: 9,
    trains: [], techs: [], requires: 'caserne', dropoff: false,
    attack: { damage: 11, range: 7, cooldown: 1.5 }, hotkey: 'Y',
  },
};

export const BUILD_MENU: BuildingType[] = ['foyer', 'comptoir', 'caserne', 'tour', 'forge', 'ecurie', 'atelier', 'citadelle'];

export const MINE_SIZE = 2;
export const MINE_AMOUNT = 2400;
export const WOOD_PER_TREE = 120;
export const POP_CAP = 120;
