import type { BuildingType, TechId, UnitType } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { buildingSprite, mineSprite, ROOF_EXTRA } from '../render/buildingArt';
import { AMBER, ctx2d, makeCanvas, TEAM } from '../render/palette';
import { unitSprite } from '../render/unitArt';

const cache = new Map<string, string>();

function toUrl(key: string, draw: (g: CanvasRenderingContext2D, s: number) => void, size = 96): string {
  let u = cache.get(key);
  if (!u) {
    const c = makeCanvas(size, size);
    const g = ctx2d(c);
    draw(g, size);
    u = c.toDataURL();
    cache.set(key, u);
  }
  return u;
}

export function unitIcon(type: UnitType, team: 0 | 1 = 0): string {
  return toUrl(`u${type}${team}`, (g, s) => {
    const spr = unitSprite(type, team, 'down', 0);
    const k = type === 'chevalier' || type === 'baliste' ? 1.05 : 1.35;
    g.drawImage(spr, s / 2 - (s * k) / 2, s * 0.9 - s * k * 0.78, s * k, s * k);
  });
}

export function buildingIcon(type: BuildingType, team: 0 | 1 = 0): string {
  return toUrl(`b${type}${team}`, (g, s) => {
    const spr = buildingSprite(type, team, 'fini');
    const size = BUILDINGS[type].size;
    const h = size + ROOF_EXTRA;
    const k = Math.min(s / (size * 1.05), s / (h * 1.0));
    g.drawImage(spr, s / 2 - (size * k) / 2, s - h * k, size * k, h * k);
  });
}

export function mineIcon(): string {
  return toUrl('mine', (g, s) => g.drawImage(mineSprite(3), 0, s - s * 1.8 * 0.9, s * 0.9, s * 1.8 * 0.9));
}

export function techIcon(t: TechId): string {
  return toUrl(`t${t}`, (g, s) => {
    g.translate(s / 2, s / 2);
    g.lineCap = 'round';
    if (t === 'lames') {
      g.rotate(-0.8);
      g.fillStyle = '#D9DEE3';
      g.fillRect(-4, -s * 0.38, 8, s * 0.56);
      g.fillStyle = AMBER.core;
      g.fillRect(-14, s * 0.16, 28, 6);
      g.fillStyle = '#7A5230';
      g.fillRect(-3, s * 0.2, 6, s * 0.18);
    } else if (t === 'cottes') {
      g.fillStyle = TEAM[0].metal;
      g.strokeStyle = '#3A2A20';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-s * 0.28, -s * 0.3);
      g.lineTo(s * 0.28, -s * 0.3);
      g.lineTo(s * 0.24, s * 0.1);
      g.quadraticCurveTo(0, s * 0.42, -s * 0.24, s * 0.1);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = AMBER.core;
      g.beginPath();
      g.arc(0, -s * 0.02, s * 0.1, 0, Math.PI * 2);
      g.fill();
    } else {
      g.rotate(-0.7);
      g.strokeStyle = '#7A5230';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(-s * 0.35, 0);
      g.lineTo(s * 0.25, 0);
      g.stroke();
      g.fillStyle = AMBER.glow;
      g.beginPath();
      g.moveTo(s * 0.25, -10);
      g.lineTo(s * 0.42, 0);
      g.lineTo(s * 0.25, 10);
      g.fill();
    }
  });
}

/** Icônes de ressources (petit cristal d'ambre, rondin de bois, population). */
export function resIcon(kind: 'ambre' | 'bois' | 'pop'): string {
  return toUrl(`r${kind}`, (g, s) => {
    g.translate(s / 2, s / 2);
    g.lineWidth = 4;
    g.strokeStyle = 'rgba(30,18,10,0.85)';
    if (kind === 'ambre') {
      const gr = g.createLinearGradient(-s * 0.2, 0, s * 0.2, 0);
      gr.addColorStop(0, AMBER.light);
      gr.addColorStop(0.5, AMBER.core);
      gr.addColorStop(1, AMBER.deep);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, -s * 0.42);
      g.lineTo(s * 0.26, -s * 0.1);
      g.lineTo(s * 0.18, s * 0.36);
      g.lineTo(-s * 0.18, s * 0.36);
      g.lineTo(-s * 0.26, -s * 0.1);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (kind === 'bois') {
      g.fillStyle = '#9B6B43';
      g.beginPath();
      g.ellipse(-s * 0.05, 0, s * 0.36, s * 0.2, -0.4, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#E6C08A';
      g.beginPath();
      g.ellipse(s * 0.24, -s * 0.13, s * 0.11, s * 0.15, -0.4, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    } else {
      g.fillStyle = TEAM[0].main;
      g.beginPath();
      g.arc(0, -s * 0.16, s * 0.16, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(-s * 0.3, s * 0.38);
      g.quadraticCurveTo(0, -s * 0.1, s * 0.3, s * 0.38);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }, 64);
}

/** Pictogrammes d'ordres (déplacer, attaquer, stop, tenir, construire…). */
export function cmdIcon(kind: 'stop' | 'tenir' | 'attaque' | 'construire' | 'retour' | 'annuler' | 'ralliement' | 'demolir'): string {
  return toUrl(`c${kind}`, (g, s) => {
    g.translate(s / 2, s / 2);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 7;
    // Tracés à l'encre : les ordres se lisent sur des pions de vélin.
    g.strokeStyle = '#2B2622';
    g.fillStyle = '#2B2622';
    const r = s * 0.3;
    switch (kind) {
      case 'stop':
        g.fillStyle = '#D9533C';
        g.beginPath();
        for (let k = 0; k < 8; k++) g.lineTo(Math.cos((k / 8) * 6.283 + 0.39) * r, Math.sin((k / 8) * 6.283 + 0.39) * r);
        g.closePath();
        g.fill();
        g.fillStyle = '#F4E8CF';
        g.fillRect(-r * 0.55, -4, r * 1.1, 8);
        break;
      case 'tenir':
        g.strokeRect(-r * 0.7, -r * 0.8, r * 1.4, r * 1.6);
        g.beginPath();
        g.moveTo(0, -r * 0.5);
        g.lineTo(0, r * 0.5);
        g.stroke();
        break;
      case 'attaque':
        g.rotate(0.78);
        g.fillRect(-4, -r, 8, r * 1.6);
        g.rotate(-1.56);
        g.fillRect(-4, -r, 8, r * 1.6);
        break;
      case 'construire':
        g.rotate(-0.6);
        g.fillStyle = '#9B6B43';
        g.fillRect(-4, -r * 0.4, 8, r * 1.4);
        g.fillStyle = '#C9CED4';
        g.fillRect(-r * 0.6, -r * 0.7, r * 1.2, r * 0.45);
        break;
      case 'retour':
        g.beginPath();
        g.arc(0, 0, r * 0.8, -2.6, 1.6);
        g.stroke();
        g.beginPath();
        g.moveTo(-r * 0.95, -r * 0.8);
        g.lineTo(-r * 0.7, -r * 0.2);
        g.lineTo(-r * 0.1, -r * 0.45);
        g.stroke();
        break;
      case 'annuler':
      case 'demolir':
        g.strokeStyle = '#96241A';
        g.beginPath();
        g.moveTo(-r * 0.7, -r * 0.7);
        g.lineTo(r * 0.7, r * 0.7);
        g.moveTo(r * 0.7, -r * 0.7);
        g.lineTo(-r * 0.7, r * 0.7);
        g.stroke();
        break;
      case 'ralliement':
        g.beginPath();
        g.moveTo(-r * 0.5, r);
        g.lineTo(-r * 0.5, -r);
        g.stroke();
        g.fillStyle = TEAM[0].cloth;
        g.beginPath();
        g.moveTo(-r * 0.5, -r);
        g.lineTo(r * 0.8, -r * 0.5);
        g.lineTo(-r * 0.5, 0);
        g.fill();
        break;
    }
  }, 72);
}
