import { runtime } from '../core/runtime';
import type { Unit, World } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';
import type { Camera } from './camera';
import { drawFlag } from './overlays';
import { TEAM } from './palette';
import type { ViewState } from './renderer';

const P = { x: 0, y: 0 };
const DASH = [5, 5];
const NO_DASH: number[] = [];

/** Cercles de sélection, ligne de ralliement et impulsions d'ordre, dessinés au sol. */
export function drawGround(
g: CanvasRenderingContext2D, cam: Camera, w: World, view: ViewState, time: number, lerp: (u: Unit) => { x: number; y: number },
): void {
  const sc = cam.scale;
  for (const id of view.selected) {
    const e = runtime(w).index.get(id);
    if (!e) continue;
    if (e.cat === 'building') {
      const s = BUILDINGS[e.type].size;
      const p = cam.toScreen(e.tx + s / 2, e.ty + s * 0.82);
      g.strokeStyle = e.team === 0 ? 'rgba(140,255,150,0.9)' : 'rgba(255,110,90,0.9)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(p.x, p.y, s * sc * 0.62, s * sc * 0.3, 0, 0, Math.PI * 2);
      g.stroke();
      if (e.rally && e.team === 0) {
        const c = cam.toScreen(e.tx + s / 2, e.ty + s / 2);
        const r = cam.toScreen(e.rally.x, e.rally.y);
        g.setLineDash(DASH);
        g.strokeStyle = 'rgba(255,230,160,0.7)';
        g.beginPath();
        g.moveTo(c.x, c.y);
        g.lineTo(r.x, r.y);
        g.stroke();
        g.setLineDash(NO_DASH);
        drawFlag(g, r.x, r.y, sc, TEAM[0].cloth);
      }
    } else if (e.cat === 'unit') {
      const pos = lerp(e);
      const p = cam.toScreenInto(pos.x, pos.y, P);
      const rr = UNITS[e.type].radius * sc * 1.25;
      g.strokeStyle = e.team === 0 ? 'rgba(140,255,150,0.95)' : 'rgba(255,110,90,0.95)';
      g.lineWidth = 2;
      g.beginPath();
      g.ellipse(p.x, p.y, rr, rr * 0.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  let live = 0;
  for (const p of view.pings) if (time - p.t < 0.6) view.pings[live++] = p;
  view.pings.length = live;
  for (const p of view.pings) {
    const k = (time - p.t) / 0.6;
    const s = cam.toScreenInto(p.x, p.y, P);
    g.strokeStyle = p.color;
    g.globalAlpha = 1 - k;
    g.lineWidth = 2.5;
    g.beginPath();
    g.ellipse(s.x, s.y, sc * (0.5 - k * 0.3), sc * (0.25 - k * 0.15), 0, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
  }
}
