import type { ArmorClass, Stock, TechId, UnitType } from '../core/types';

export interface UnitDef {
  name: string;
  role: string;
  hp: number;
  attack: number;
  armor: number;
  /** Portée d'attaque en cases (bord à bord). */
  range: number;
  cooldown: number;
  speed: number;
  sight: number;
  radius: number;
  cost: Stock;
  time: number;
  pop: number;
  armorClass: ArmorClass;
  projectile: 'fleche' | 'carreau' | null;
  hotkey: string;
}

export const UNITS: Record<UnitType, UnitDef> = {
  ouvrier: {
    name: 'Ouvrier', role: 'Récolte l’ambre et le bois, bâtit et répare.',
    hp: 40, attack: 3, armor: 0, range: 0.5, cooldown: 1.2, speed: 2.5, sight: 6, radius: 0.3,
    cost: { ambre: 50, bois: 0 }, time: 9, pop: 1, armorClass: 'leger', projectile: null, hotkey: 'O',
  },
  lancier: {
    name: 'Lancier', role: 'Infanterie solide, redoutable contre la cavalerie.',
    hp: 95, attack: 8, armor: 1, range: 0.55, cooldown: 1.0, speed: 2.3, sight: 6, radius: 0.34,
    cost: { ambre: 50, bois: 20 }, time: 11, pop: 1, armorClass: 'lourd', projectile: null, hotkey: 'L',
  },
  archer: {
    name: 'Archère', role: 'Tire à distance, efficace contre l’infanterie légère.',
    hp: 55, attack: 7, armor: 0, range: 5, cooldown: 1.4, speed: 2.4, sight: 7.5, radius: 0.3,
    cost: { ambre: 30, bois: 45 }, time: 12, pop: 1, armorClass: 'leger', projectile: 'fleche', hotkey: 'A',
  },
  chevalier: {
    name: 'Chevalier', role: 'Cavalerie rapide qui écrase les archères.',
    hp: 160, attack: 12, armor: 2, range: 0.6, cooldown: 1.2, speed: 3.6, sight: 7, radius: 0.42,
    cost: { ambre: 100, bois: 40 }, time: 17, pop: 2, armorClass: 'cavalerie', projectile: null, hotkey: 'C',
  },
  baliste: {
    name: 'Baliste', role: 'Engin de siège à longue portée, rase les bâtiments.',
    hp: 120, attack: 28, armor: 1, range: 7, cooldown: 3.4, speed: 1.6, sight: 8.5, radius: 0.45,
    cost: { ambre: 120, bois: 120 }, time: 22, pop: 3, armorClass: 'lourd', projectile: 'carreau', hotkey: 'B',
  },
};

export const UNIT_ORDER: UnitType[] = ['ouvrier', 'lancier', 'archer', 'chevalier', 'baliste'];

/** Multiplicateurs de dégâts : attaquant → classe d'armure de la cible. */
export const DAMAGE_MULT: Record<UnitType | 'tour', Record<ArmorClass, number>> = {
  ouvrier: { leger: 1, lourd: 1, cavalerie: 1, batiment: 1 },
  lancier: { leger: 1, lourd: 1, cavalerie: 2.2, batiment: 0.8 },
  archer: { leger: 1.5, lourd: 0.8, cavalerie: 0.8, batiment: 0.3 },
  chevalier: { leger: 1.6, lourd: 0.9, cavalerie: 1, batiment: 0.7 },
  baliste: { leger: 0.6, lourd: 0.8, cavalerie: 0.6, batiment: 3 },
  tour: { leger: 1.2, lourd: 1, cavalerie: 1, batiment: 0.5 },
};

export interface TechDef {
  name: string;
  desc: string;
  cost: Stock;
  time: number;
}

export const TECHS: Record<TechId, TechDef> = {
  lames: { name: 'Lames trempées', desc: '+3 attaque pour lanciers et chevaliers.', cost: { ambre: 150, bois: 100 }, time: 35 },
  cottes: { name: 'Cottes de bronze', desc: '+1 armure pour toutes les unités.', cost: { ambre: 150, bois: 150 }, time: 40 },
  fleches: { name: 'Flèches d’ambre', desc: '+2 attaque et +1 portée pour archères et tours.', cost: { ambre: 120, bois: 150 }, time: 35 },
};

export const CARRY_MAX = 10;
export const GATHER_TIME: Record<'ambre' | 'bois', number> = { ambre: 0.42, bois: 0.55 };
export const BUILD_RATE = 1;
