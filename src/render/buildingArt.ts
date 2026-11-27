import type { BuildingType, Team } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { AMBER, ctx2d, makeCanvas, TEAM, type TeamColors } from './palette';
import { drawEmblem } from './unitArt';

const SCALE = 64;
/** Hauteur dessinée au-dessus de l'emprise (toits, tours), en cases. */
export const ROOF_EXTRA = 1.6;
const cache = new Map<string, HTMLCanvasElement>();
const OUT = 'rgba(28,20,26,0.9)';

export function buildingSprite(type: BuildingType, team: Team, stage: 'fini' | 'chantier'): HTMLCanvasElement {
  const key = `${type}|${team}|${stage}`;
  let c = cache.get(key);
  if (!c) {
    const s = BUILDINGS[type].size;
    c = makeCanvas(s * SCALE, (s + ROOF_EXTRA) * SCALE);
    const g = ctx2d(c);
    g.scale(SCALE, SCALE);
    g.translate(0, ROOF_EXTRA);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    if (stage === 'chantier') drawSite(g, s);
    else drawBuilding(g, type, s, TEAM[team], team);
    cache.set(key, c);
  }
  return c;
}

function plate(g: CanvasRenderingContext2D, s: number, color: string): void {
  g.fillStyle = 'rgba(15,10,20,0.3)';
  g.beginPath();
  g.ellipse(s / 2 + 0.12, s - 0.25, s * 0.55, s * 0.28, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  roundRect(g, 0.08, 0.1, s - 0.16, s - 0.16, 0.18);
  g.fill();
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Mur de face (vu de 3/4) avec grain de pierre ou colombages. */
function wall(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, kind: 'pierre' | 'bois' | 'torchis'): void {
  const base = kind === 'pierre' ? '#A79C8F' : kind === 'bois' ? '#8A6142' : '#EADBC0';
  const grad = g.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, base);
  grad.addColorStop(1, kind === 'pierre' ? '#7C7268' : kind === 'bois' ? '#664429' : '#CDB994');
  g.fillStyle = grad;
  g.strokeStyle = OUT;
  g.lineWidth = 0.04;
  g.fillRect(x, y, w, h);
  g.strokeRect(x, y, w, h);
  g.lineWidth = 0.025;
  if (kind === 'pierre') {
    g.strokeStyle = 'rgba(60,50,45,0.45)';
    for (let row = 0; row < h / 0.2; row++) {
      const yy = y + row * 0.2;
      g.beginPath();
      g.moveTo(x, yy);
      g.lineTo(x + w, yy);
      for (let xx = x + (row % 2) * 0.17; xx < x + w; xx += 0.34) {
        g.moveTo(xx, yy);
        g.lineTo(xx, Math.min(y + h, yy + 0.2));
      }
      g.stroke();
    }
  } else if (kind === 'bois') {
    g.strokeStyle = 'rgba(40,24,14,0.5)';
    for (let xx = x + 0.15; xx < x + w; xx += 0.15) {
      g.beginPath();
      g.moveTo(xx, y);
      g.lineTo(xx, y + h);
      g.stroke();
    }
  } else {
    g.strokeStyle = '#5A3B22';
    g.lineWidth = 0.06;
    g.strokeRect(x + 0.03, y + 0.03, w - 0.06, h - 0.06);
    g.beginPath();
    g.moveTo(x + w / 2, y);
    g.lineTo(x + w / 2, y + h);
    g.moveTo(x, y + h);
    g.lineTo(x + w / 2, y);
    g.lineTo(x + w, y + h);
    g.stroke();
  }
}

/** Toit à deux pans vu de 3/4. */
function roof(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, dark: string, overhang = 0.12): void {
  const grad = g.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, color);
  grad.addColorStop(1, dark);
  g.fillStyle = grad;
  g.strokeStyle = OUT;
  g.lineWidth = 0.045;
  g.beginPath();
  g.moveTo(x - overhang, y + h);
  g.lineTo(x + w * 0.12, y);
  g.lineTo(x + w * 0.88, y);
  g.lineTo(x + w + overhang, y + h);
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.18)';
  g.lineWidth = 0.025;
  for (let k = 1; k < 5; k++) {
    const yy = y + (h * k) / 5;
    const t = k / 5;
    g.beginPath();
    g.moveTo(x + w * 0.12 * (1 - t) - overhang * t, yy);
    g.lineTo(x + w - w * 0.12 * (1 - t) + overhang * t, yy);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.beginPath();
  g.moveTo(x + w * 0.13, y + 0.03);
  g.lineTo(x + w * 0.87, y + 0.03);
  g.stroke();
}

function windowGlow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#3A2418';
  g.fillRect(x - 0.02, y - 0.02, w + 0.04, h + 0.04);
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, AMBER.light);
  gr.addColorStop(1, AMBER.core);
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
}

function banner(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, x: number, y: number, h: number): void {
  g.strokeStyle = '#4A3424';
  g.lineWidth = 0.05;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - h);
  g.stroke();
  g.fillStyle = tc.cloth;
  g.strokeStyle = OUT;
  g.lineWidth = 0.03;
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + 0.42, y - h + 0.04);
  g.lineTo(x + 0.36, y - h + 0.2);
  g.lineTo(x + 0.42, y - h + 0.36);
  g.lineTo(x, y - h + 0.34);
  g.closePath();
  g.fill();
  g.stroke();
  drawEmblem(g, team, x + 0.18, y - h + 0.18, 0.09, tc.light);
}

function towerShape(g: CanvasRenderingContext2D, cx: number, base: number, r: number, h: number, tc: TeamColors): void {
  const grad = g.createLinearGradient(cx - r, 0, cx + r, 0);
  grad.addColorStop(0, '#B9AE9F');
  grad.addColorStop(0.6, '#9A8F82');
  grad.addColorStop(1, '#6F665D');
  g.fillStyle = grad;
  g.strokeStyle = OUT;
  g.lineWidth = 0.04;
  g.beginPath();
  g.moveTo(cx - r, base);
  g.lineTo(cx - r, base - h);
  g.lineTo(cx + r, base - h);
  g.lineTo(cx + r, base);
  g.ellipse(cx, base, r, r * 0.35, 0, 0, Math.PI);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#2A1E1A';
  g.fillRect(cx - 0.035, base - h * 0.6, 0.07, 0.2);
  // Toit conique.
  const rg = g.createLinearGradient(cx - r, 0, cx + r, 0);
  rg.addColorStop(0, tc.main);
  rg.addColorStop(1, tc.dark);
  g.fillStyle = rg;
  g.beginPath();
  g.moveTo(cx - r - 0.1, base - h);
  g.lineTo(cx, base - h - r * 2.2);
  g.lineTo(cx + r + 0.1, base - h);
  g.ellipse(cx, base - h, r + 0.1, (r + 0.1) * 0.35, 0, 0, Math.PI);
  g.closePath();
  g.fill();
  g.stroke();
}

function crenels(g: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  g.fillStyle = '#B3A898';
  g.strokeStyle = OUT;
  g.lineWidth = 0.03;
  for (let xx = x; xx < x + w - 0.05; xx += 0.24) {
    g.fillRect(xx, y - 0.12, 0.14, 0.14);
    g.strokeRect(xx, y - 0.12, 0.14, 0.14);
  }
}

function drawBuilding(g: CanvasRenderingContext2D, type: BuildingType, s: number, tc: TeamColors, team: Team): void {
  const roofTone = team === 0 ? ['#C0502F', '#7E2E1B'] : ['#4C6FA8', '#253C66'];
  switch (type) {
    case 'citadelle': {
      plate(g, s, '#8E8577');
      wall(g, 0.2, 1.3, 2.6, 1.45, 'pierre');
      crenels(g, 0.2, 1.3, 2.6);
      g.fillStyle = '#3A2A20';
      g.beginPath();
      g.moveTo(1.2, 2.75);
      g.lineTo(1.2, 2.25);
      g.arc(1.5, 2.25, 0.3, Math.PI, 0);
      g.lineTo(1.8, 2.75);
      g.fill();
      windowGlow(g, 0.55, 1.75, 0.18, 0.26);
      windowGlow(g, 2.27, 1.75, 0.18, 0.26);
      towerShape(g, 1.5, 1.45, 0.55, 1.35, tc);
      windowGlow(g, 1.42, 0.55, 0.16, 0.22);
      towerShape(g, 0.35, 1.6, 0.28, 0.75, tc);
      towerShape(g, 2.65, 1.6, 0.28, 0.75, tc);
      banner(g, tc, team, 0.75, 1.3, 0.95);
      banner(g, tc, team, 2.05, 1.3, 0.95);
      break;
    }
    case 'foyer': {
      plate(g, s, '#9C8A68');
      wall(g, 0.3, 1.0, 1.4, 0.82, 'torchis');
      windowGlow(g, 0.48, 1.25, 0.2, 0.22);
      g.fillStyle = '#5A3B22';
      g.fillRect(1.15, 1.32, 0.32, 0.5);
      g.fillStyle = '#7A6A5C';
      g.fillRect(1.32, -0.05, 0.2, 0.55);
      roof(g, 0.3, 0.12, 1.4, 0.9, roofTone[0] ?? '#C0502F', roofTone[1] ?? '#7E2E1B');
      break;
    }
    case 'comptoir': {
      plate(g, s, '#A08A62');
      wall(g, 0.2, 0.95, 1.6, 0.85, 'bois');
      g.fillStyle = '#2A1C14';
      g.fillRect(0.6, 1.2, 0.8, 0.6);
      for (const [bx, col] of [[0.25, '#8A6142'], [1.55, '#6B4A2F']] as const) {
        g.fillStyle = col;
        g.strokeStyle = OUT;
        g.lineWidth = 0.03;
        g.beginPath();
        g.ellipse(bx + 0.12, 1.72, 0.14, 0.18, 0, 0, Math.PI * 2);
        g.fill();
        g.stroke();
      }
      g.fillStyle = AMBER.core;
      g.beginPath();
      g.moveTo(0.75, 1.8);
      g.lineTo(0.88, 1.5);
      g.lineTo(1.0, 1.8);
      g.fill();
      roof(g, 0.2, 0.25, 1.6, 0.72, '#9B7A4E', '#6B5232');
      banner(g, tc, team, 1.75, 0.95, 0.7);
      break;
    }
    case 'caserne': {
      plate(g, s, '#8F7E62');
      wall(g, 0.15, 1.35, 2.7, 1.25, 'bois');
      for (let k = 0; k < 4; k++) windowGlow(g, 0.35 + k * 0.62, 1.65, 0.16, 0.2);
      g.fillStyle = '#3A2A20';
      g.fillRect(1.3, 2.05, 0.42, 0.55);
      roof(g, 0.15, 0.25, 2.7, 1.12, roofTone[0] ?? '#C0502F', roofTone[1] ?? '#7E2E1B', 0.15);
      // Râtelier de lances.
      g.strokeStyle = '#7A5230';
      g.lineWidth = 0.05;
      for (let k = 0; k < 4; k++) {
        g.beginPath();
        g.moveTo(2.35 + k * 0.1, 2.75);
        g.lineTo(2.3 + k * 0.1, 2.05);
        g.stroke();
      }
      banner(g, tc, team, 0.25, 1.35, 1.0);
      break;
    }
    case 'forge': {
      plate(g, s, '#776D63');
      wall(g, 0.25, 0.95, 1.5, 0.85, 'pierre');
      const fg = g.createRadialGradient(1.0, 1.55, 0.02, 1.0, 1.55, 0.35);
      fg.addColorStop(0, '#FFF1BF');
      fg.addColorStop(0.5, '#FF8A2B');
      fg.addColorStop(1, '#5A1E0E');
      g.fillStyle = fg;
      g.beginPath();
      g.moveTo(0.78, 1.8);
      g.lineTo(0.78, 1.5);
      g.arc(1.0, 1.5, 0.22, Math.PI, 0);
      g.lineTo(1.22, 1.8);
      g.fill();
      g.fillStyle = '#6A615A';
      g.strokeStyle = OUT;
      g.lineWidth = 0.04;
      g.fillRect(1.3, -0.35, 0.3, 0.9);
      g.strokeRect(1.3, -0.35, 0.3, 0.9);
      roof(g, 0.25, 0.3, 1.5, 0.68, '#5E5650', '#3C3632');
      g.fillStyle = '#3B3B42';
      g.fillRect(0.3, 1.62, 0.32, 0.12);
      break;
    }
    case 'ecurie': {
      plate(g, s, '#9A8556');
      wall(g, 0.15, 1.4, 2.7, 1.2, 'bois');
      for (let k = 0; k < 3; k++) {
        g.fillStyle = '#2A1C14';
        g.fillRect(0.35 + k * 0.85, 1.75, 0.55, 0.85);
        g.fillStyle = team === 0 ? '#8A5A36' : '#E8ECEF';
        g.beginPath();
        g.ellipse(0.62 + k * 0.85, 1.95, 0.12, 0.17, 0, 0, Math.PI * 2);
        g.fill();
      }
      roof(g, 0.15, 0.35, 2.7, 1.07, '#B98F4A', '#7D5E2E', 0.15);
      g.fillStyle = '#E4C66B';
      g.beginPath();
      g.ellipse(2.6, 2.6, 0.3, 0.16, 0, 0, Math.PI * 2);
      g.fill();
      banner(g, tc, team, 2.75, 1.4, 1.0);
      break;
    }
    case 'atelier': {
      plate(g, s, '#857560');
      wall(g, 0.2, 1.4, 2.4, 1.2, 'bois');
      g.fillStyle = '#2A1C14';
      g.fillRect(0.7, 1.8, 1.0, 0.8);
      roof(g, 0.2, 0.45, 2.4, 0.97, '#6E6253', '#463D33', 0.12);
      // Grue et engrenage.
      g.strokeStyle = '#5A3B22';
      g.lineWidth = 0.08;
      g.beginPath();
      g.moveTo(2.75, 2.7);
      g.lineTo(2.75, -0.2);
      g.lineTo(1.9, 0.1);
      g.stroke();
      g.strokeStyle = '#9AA3AD';
      g.lineWidth = 0.02;
      g.beginPath();
      g.moveTo(2.0, 0.08);
      g.lineTo(2.0, 0.7);
      g.stroke();
      g.fillStyle = tc.metal;
      g.strokeStyle = OUT;
      g.lineWidth = 0.03;
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const r = k % 2 ? 0.2 : 0.26;
        g.lineTo(0.42 + Math.cos(a) * r, 1.95 + Math.sin(a) * r);
      }
      g.closePath();
      g.fill();
      g.stroke();
      banner(g, tc, team, 2.1, 1.4, 0.9);
      break;
    }
    case 'tour': {
      plate(g, s, '#867C70');
      towerShape(g, 1.0, 1.75, 0.5, 1.75, tc);
      crenels(g, 0.52, 0.02, 0.98);
      windowGlow(g, 0.92, 0.75, 0.16, 0.22);
      banner(g, tc, team, 1.0, -0.75, 0.5);
      break;
    }
  }
}

function drawSite(g: CanvasRenderingContext2D, s: number): void {
  plate(g, s, '#9B8463');
  g.strokeStyle = '#7A5230';
  g.lineWidth = 0.07;
  const top = s * 0.25;
  for (let x = 0.25; x <= s - 0.2; x += (s - 0.5) / 2) {
    g.beginPath();
    g.moveTo(x, s - 0.15);
    g.lineTo(x, top);
    g.stroke();
  }
  for (const y of [top + 0.1, (top + s) / 2, s - 0.4]) {
    g.beginPath();
    g.moveTo(0.2, y);
    g.lineTo(s - 0.2, y);
    g.stroke();
  }
  g.lineWidth = 0.04;
  g.beginPath();
  g.moveTo(0.25, s - 0.4);
  g.lineTo(s - 0.25, top + 0.1);
  g.stroke();
  g.fillStyle = '#B5A58C';
  g.fillRect(0.3, s - 0.35, 0.4, 0.2);
  g.fillRect(s - 0.75, s - 0.32, 0.35, 0.18);
}

/** Gisement d'ambre : cristaux lumineux sur socle rocheux, moins nombreux quand il s'épuise. */
export function mineSprite(level: number): HTMLCanvasElement {
  const key = `mine|${level}`;
  let c = cache.get(key);
  if (!c) {
    c = makeCanvas(2 * SCALE, (2 + ROOF_EXTRA) * SCALE);
    const g = ctx2d(c);
    g.scale(SCALE, SCALE);
    g.translate(0, ROOF_EXTRA);
    g.fillStyle = 'rgba(15,10,20,0.3)';
    g.beginPath();
    g.ellipse(1.1, 1.65, 1.0, 0.4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#6E655E';
    g.strokeStyle = OUT;
    g.lineWidth = 0.04;
    g.beginPath();
    g.moveTo(0.1, 1.7);
    g.lineTo(0.3, 1.0);
    g.lineTo(0.9, 0.75);
    g.lineTo(1.6, 0.9);
    g.lineTo(1.9, 1.7);
    g.closePath();
    g.fill();
    g.stroke();
    const crystals = [[1.0, 1.35, 0.95, 0], [0.62, 1.45, 0.6, -0.35], [1.4, 1.5, 0.7, 0.3], [0.35, 1.6, 0.4, -0.5], [1.7, 1.62, 0.45, 0.5], [1.15, 1.6, 0.5, 0.1]];
    const n = level >= 3 ? 6 : level === 2 ? 4 : 2;
    for (const [x, y, h, tilt] of crystals.slice(0, n) as Array<[number, number, number, number]>) {
      g.save();
      g.translate(x, y);
      g.rotate(tilt);
      const gr = g.createLinearGradient(-0.15, 0, 0.15, 0);
      gr.addColorStop(0, AMBER.light);
      gr.addColorStop(0.45, AMBER.core);
      gr.addColorStop(1, AMBER.deep);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(-0.14, 0);
      g.lineTo(-0.12, -h * 0.75);
      g.lineTo(0, -h);
      g.lineTo(0.12, -h * 0.75);
      g.lineTo(0.14, 0);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(90,40,5,0.8)';
      g.lineWidth = 0.03;
      g.stroke();
      g.strokeStyle = 'rgba(255,250,220,0.7)';
      g.beginPath();
      g.moveTo(-0.05, -0.05);
      g.lineTo(-0.04, -h * 0.75);
      g.stroke();
      g.restore();
    }
    cache.set(key, c);
  }
  return c;
}

export const BUILDING_SCALE = SCALE;
