import type { Biome } from '../core/mapgen';
import type { Team } from '../core/types';

/** Taille d'une case en pixels « monde » (avant zoom). */
export const TS = 32;

export interface TeamColors {
  main: string;
  dark: string;
  light: string;
  cloth: string;
  metal: string;
}

/** Ligue de l'Ambre (chaude) contre Cour du Givre (froide). */
export const TEAM: Record<Team, TeamColors> = {
  0: { main: '#E9A23B', dark: '#7A3E12', light: '#FFDB8E', cloth: '#C7472E', metal: '#C9B48A' },
  1: { main: '#4FB6DE', dark: '#1B3D66', light: '#C4EEFF', cloth: '#6E58D2', metal: '#AFC6D8' },
};

export interface BiomePalette {
  grass: [number, number, number];
  grass2: [number, number, number];
  dirt: [number, number, number];
  sand: [number, number, number];
  water: [number, number, number];
  deep: [number, number, number];
  rock: [number, number, number];
  rockLight: [number, number, number];
  forestFloor: [number, number, number];
  leaf: string[];
  trunk: string;
  detail: string[];
  tint: string;
  fog: string;
  ambient: 'pollen' | 'feuilles' | 'neige';
}

export const BIOMES: Record<Biome, BiomePalette> = {
  printemps: {
    grass: [104, 160, 72], grass2: [138, 182, 84], dirt: [150, 122, 78], sand: [214, 196, 140],
    water: [64, 140, 168], deep: [34, 88, 128], rock: [118, 112, 108], rockLight: [176, 170, 160],
    forestFloor: [62, 104, 52], leaf: ['#3F7D3A', '#4E9444', '#62A84E', '#2F6630'], trunk: '#6B4A2F',
    detail: ['#F4E27A', '#F2F2EA', '#E98FB0', '#9AD07A'], tint: 'rgba(255,214,150,0.07)', fog: '#0D1220', ambient: 'pollen',
  },
  automne: {
    grass: [140, 146, 70], grass2: [170, 152, 76], dirt: [146, 108, 70], sand: [210, 186, 132],
    water: [58, 122, 140], deep: [30, 74, 104], rock: [116, 106, 100], rockLight: [172, 160, 148],
    forestFloor: [104, 82, 46], leaf: ['#C8642B', '#E09A33', '#A8442A', '#D8B04A'], trunk: '#5C3D27',
    detail: ['#E8A23B', '#C7472E', '#F2D072', '#8C5A2C'], tint: 'rgba(255,170,90,0.09)', fog: '#120F18', ambient: 'feuilles',
  },
  hiver: {
    grass: [214, 224, 232], grass2: [236, 242, 246], dirt: [168, 170, 176], sand: [196, 200, 206],
    water: [74, 126, 160], deep: [40, 80, 120], rock: [96, 104, 118], rockLight: [150, 160, 176],
    forestFloor: [184, 196, 206], leaf: ['#2E5948', '#3B6B57', '#24483B', '#4A7A64'], trunk: '#4E3A2E',
    detail: ['#FFFFFF', '#CFE3F2', '#A9C4DA', '#E7F3FF'], tint: 'rgba(150,190,255,0.08)', fog: '#0B1020', ambient: 'neige',
  },
};

export function rgb(c: [number, number, number], k = 1, a = 1): string {
  const f = (v: number): number => Math.max(0, Math.min(255, Math.round(v * k)));
  return a >= 1 ? `rgb(${f(c[0])},${f(c[1])},${f(c[2])})` : `rgba(${f(c[0])},${f(c[1])},${f(c[2])},${a})`;
}

export function mix(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export const AMBER = { core: '#FFB238', glow: '#FFD36B', deep: '#C2620F', light: '#FFF1BF' };

/** Petit canevas hors écran (navigateur uniquement). */
export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const g = c.getContext('2d');
  if (!g) throw new Error('Canvas 2D indisponible');
  return g;
}
