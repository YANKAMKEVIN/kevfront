import type { Team } from '../core/types';
import { AMBER, type TeamColors } from './palette';
import { drawEmblem } from './unitArt';

/** Contour commun des bâtiments. */
export const OUT = 'rgba(28,20,26,0.9)';

/* Primitives de dessin des bâtiments (murs, toits, tours, bannières), en unités de case. */

export function plate(g: CanvasRenderingContext2D, s: number, color: string): void {
  g.fillStyle = 'rgba(15,10,20,0.3)';
  g.beginPath();
  g.ellipse(s / 2 + 0.12, s - 0.25, s * 0.55, s * 0.28, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  roundRect(g, 0.08, 0.1, s - 0.16, s - 0.16, 0.18);
  g.fill();
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** Mur de face (vu de 3/4) avec grain de pierre ou colombages. */
export function wall(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, kind: 'pierre' | 'bois' | 'torchis'): void {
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
export function roof(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, dark: string, overhang = 0.12): void {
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

export function windowGlow(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  g.fillStyle = '#3A2418';
  g.fillRect(x - 0.02, y - 0.02, w + 0.04, h + 0.04);
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, AMBER.light);
  gr.addColorStop(1, AMBER.core);
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
}

export function banner(g: CanvasRenderingContext2D, tc: TeamColors, team: Team, x: number, y: number, h: number): void {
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

export function towerShape(g: CanvasRenderingContext2D, cx: number, base: number, r: number, h: number, tc: TeamColors): void {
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

export function crenels(g: CanvasRenderingContext2D, x: number, y: number, w: number): void {
  g.fillStyle = '#B3A898';
  g.strokeStyle = OUT;
  g.lineWidth = 0.03;
  for (let xx = x; xx < x + w - 0.05; xx += 0.24) {
    g.fillRect(xx, y - 0.12, 0.14, 0.14);
    g.strokeRect(xx, y - 0.12, 0.14, 0.14);
  }
}
