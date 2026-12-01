import { runtime } from '../core/runtime';
import type { Projectile, Unit, World } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';
import { buildingSprite, ROOF_EXTRA } from './buildingArt';
import type { Camera } from './camera';
import { AMBER, ctx2d, makeCanvas } from './palette';
import type { ViewState } from './renderer';

/** Point écran réutilisé par les fonctions de ce module (aucune allocation par image). */
const P = { x: 0, y: 0 };

/** Entrée de la liste d'affichage triée par profondeur (réutilisée d'une image à l'autre). */
export interface DrawItem {
  y: number;
  kind: 'unit' | 'building' | 'mine';
  ref: number;
  unit: Unit | null;
  x: number;
  py: number;
}

let glow: HTMLCanvasElement | null = null;

/** Halo ambré des gisements, pré-rendu une seule fois. */
export function mineGlow(): HTMLCanvasElement {
  if (glow) return glow;
  const size = 64;
  glow = makeCanvas(size, size);
  const g = ctx2d(glow);
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,190,80,0.26)');
  grad.addColorStop(1, 'rgba(255,190,80,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return glow;
}

export function drawProjectiles(g: CanvasRenderingContext2D, cam: Camera, list: readonly Projectile[]): void {
  const sc = cam.scale;
  for (const p of list) {
    const total = Math.max(0.5, p.dist);
    const done = Math.min(1, (p.t * p.speed) / total);
    const z = Math.sin(done * Math.PI) * total * 0.12 + 0.5;
    const s = cam.toScreenInto(p.x, p.y, P);
    const ang = Math.atan2(p.ty - p.y, p.tx - p.x) - Math.cos(done * Math.PI) * 0.5 * Math.sign(p.tx - p.x || 1);
    g.save();
    g.translate(s.x, s.y - z * sc);
    g.rotate(ang);
    const len = (p.kind === 'carreau' ? 0.55 : 0.36) * sc;
    g.strokeStyle = p.kind === 'carreau' ? '#5A3B22' : '#7A5230';
    g.lineWidth = p.kind === 'carreau' ? Math.max(2, sc * 0.07) : Math.max(1.2, sc * 0.04);
    g.beginPath();
    g.moveTo(-len, 0);
    g.lineTo(0, 0);
    g.stroke();
    g.fillStyle = '#E8E8E8';
    g.beginPath();
    g.moveTo(0, -sc * 0.04);
    g.lineTo(sc * 0.08, 0);
    g.lineTo(0, sc * 0.04);
    g.fill();
    g.restore();
  }
}

function bar(g: CanvasRenderingContext2D, x: number, y: number, w: number, frac: number, team: number): void {
  g.fillStyle = 'rgba(10,8,14,0.75)';
  g.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
  g.fillStyle = frac > 0.5 ? (team === 0 ? '#7FDB6A' : '#F06A4E') : frac > 0.25 ? '#F2C14E' : '#E8452F';
  g.fillRect(x - w / 2, y, w * Math.max(0, frac), 4);
}

/** Barres de vie et d'avancement des chantiers. `lerp` donne la position interpolée d'une unité. */
export function drawBars(
  g: CanvasRenderingContext2D, cam: Camera, w: World, view: ViewState, lerp: (u: Unit) => { x: number; y: number },
): void {
  const sc = cam.scale;
  const rt = runtime(w);
  for (const u of w.units) {
    const def = UNITS[u.type];
    const show = view.selected.has(u.id) || view.hover === u.id || u.hp < def.hp;
    if (!show) continue;
    if (u.team !== 0 && rt.visible[Math.floor(u.y) * w.map.w + Math.floor(u.x)] !== 1) continue;
    const pos = lerp(u);
    const s = cam.toScreenInto(pos.x, pos.y, P);
    bar(g, s.x, s.y - sc * (u.type === 'chevalier' ? 1.45 : 1.15), Math.max(18, sc * 0.7), u.hp / def.hp, u.team);
  }
  for (const b of w.buildings) {
    const def = BUILDINGS[b.type];
    const show = view.selected.has(b.id) || view.hover === b.id || b.hp < def.hp || b.built < 1;
    if (!show) continue;
    if (b.team !== 0 && w.explored[(b.ty + 1) * w.map.w + b.tx + 1] !== 1) continue;
    const s = cam.toScreenInto(b.tx + def.size / 2, b.ty - ROOF_EXTRA * 0.55, P);
    const bw = def.size * sc * 0.7;
    bar(g, s.x, s.y, bw, b.hp / def.hp, b.team);
    if (b.built < 1) {
      g.fillStyle = 'rgba(10,8,14,0.75)';
      g.fillRect(s.x - bw / 2 - 1, s.y + 6, bw + 2, 5);
      g.fillStyle = AMBER.glow;
      g.fillRect(s.x - bw / 2, s.y + 7, bw * b.built, 3);
    }
  }
}

/** Fantôme du bâtiment en cours de placement. */
export function drawGhost(g: CanvasRenderingContext2D, cam: Camera, view: ViewState): void {
  const gh = view.ghost;
  if (!gh) return;
  const s = BUILDINGS[gh.type].size;
  const sc = cam.scale;
  const p = cam.toScreen(gh.tx, gh.ty);
  g.fillStyle = gh.ok ? 'rgba(120,255,140,0.25)' : 'rgba(255,90,70,0.3)';
  g.strokeStyle = gh.ok ? 'rgba(140,255,150,0.9)' : 'rgba(255,110,90,0.9)';
  g.lineWidth = 2;
  g.fillRect(p.x, p.y, s * sc, s * sc);
  g.strokeRect(p.x, p.y, s * sc, s * sc);
  g.globalAlpha = 0.6;
  const q = cam.toScreen(gh.tx, gh.ty - ROOF_EXTRA);
  g.drawImage(buildingSprite(gh.type, 0, 'fini'), q.x, q.y, s * sc, (s + ROOF_EXTRA) * sc);
  g.globalAlpha = 1;
  if (!gh.ok) {
    // Emplacement refusé : une croix en plus du rouge (lisible aussi pour les daltoniens).
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(p.x, p.y);
    g.lineTo(p.x + s * sc, p.y + s * sc);
    g.moveTo(p.x + s * sc, p.y);
    g.lineTo(p.x, p.y + s * sc);
    g.stroke();
  }
}

/** Cadre de sélection (écran). */
export function drawSelectionBox(g: CanvasRenderingContext2D, view: ViewState): void {
  const b = view.box;
  if (!b) return;
  g.fillStyle = 'rgba(140,255,150,0.12)';
  g.strokeStyle = 'rgba(160,255,170,0.9)';
  g.lineWidth = 1.5;
  const x = Math.min(b.x0, b.x1);
  const y = Math.min(b.y0, b.y1);
  g.fillRect(x, y, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
  g.strokeRect(x, y, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
}

export function drawFlag(g: CanvasRenderingContext2D, x: number, y: number, sc: number, color: string): void {
  g.strokeStyle = '#4A3424';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - sc * 0.8);
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x, y - sc * 0.8);
  g.lineTo(x + sc * 0.4, y - sc * 0.65);
  g.lineTo(x, y - sc * 0.5);
  g.fill();
}
