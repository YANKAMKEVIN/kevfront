import { runtime } from '../core/runtime';
import type { World } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import type { Camera } from './camera';
import { AMBER, ctx2d, TEAM } from './palette';
import type { TerrainLayer } from './terrain';

export interface MinimapAlert {
  x: number;
  y: number;
  t: number;
}

/** Mini-carte : terrain, brouillard, unités et rectangle de caméra. */
export function drawMinimap(canvas: HTMLCanvasElement, w: World, terrain: TerrainLayer, cam: Camera, alerts: MinimapAlert[], time: number): void {
  const g = ctx2d(canvas);
  const W = canvas.width;
  const H = canvas.height;
  const sx = W / w.map.w;
  const sy = H / w.map.h;
  g.imageSmoothingEnabled = true;
  g.drawImage(terrain.minimapImage(), 0, 0, W, H);
  const vis = runtime(w).visible;
  for (const m of w.mines) {
    if (w.explored[m.ty * w.map.w + m.tx] !== 1) continue;
    g.fillStyle = AMBER.glow;
    g.fillRect(m.tx * sx, m.ty * sy, 2 * sx, 2 * sy);
  }
  for (const b of w.buildings) {
    if (b.team !== 0 && w.explored[b.ty * w.map.w + b.tx] !== 1) continue;
    const s = BUILDINGS[b.type].size;
    g.fillStyle = TEAM[b.team].main;
    g.strokeStyle = 'rgba(0,0,0,0.6)';
    g.lineWidth = 1;
    g.fillRect(b.tx * sx, b.ty * sy, s * sx, s * sy);
    g.strokeRect(b.tx * sx, b.ty * sy, s * sx, s * sy);
  }
  const dot = Math.max(2, sx * 1.1);
  for (const u of w.units) {
    if (u.team !== 0 && vis[Math.floor(u.y) * w.map.w + Math.floor(u.x)] !== 1) continue;
    g.fillStyle = u.team === 0 ? TEAM[0].light : '#FF7A5C';
    g.fillRect(u.x * sx - dot / 2, u.y * sy - dot / 2, dot, dot);
  }
  // Brouillard (cases inexplorées très sombres, explorées voilées).
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let py = 0; py < H; py++) {
    const ty = Math.floor(py / sy);
    for (let px = 0; px < W; px++) {
      const tx = Math.floor(px / sx);
      const i = ty * w.map.w + tx;
      const k = (py * W + px) * 4;
      if (vis[i]) continue;
      const f = w.explored[i] ? 0.55 : 0.12;
      d[k] = (d[k] ?? 0) * f + 11 * (1 - f);
      d[k + 1] = (d[k + 1] ?? 0) * f + 15 * (1 - f);
      d[k + 2] = (d[k + 2] ?? 0) * f + 28 * (1 - f);
    }
  }
  g.putImageData(img, 0, 0);
  for (const a of alerts) {
    const k = (time - a.t) % 1;
    g.strokeStyle = `rgba(255,80,60,${1 - k})`;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(a.x * sx, a.y * sy, 4 + k * 10, 0, Math.PI * 2);
    g.stroke();
  }
  const r = cam.visibleRect(0);
  g.strokeStyle = 'rgba(255,240,200,0.95)';
  g.lineWidth = 1.5;
  g.strokeRect(r.x0 * sx, r.y0 * sy, (r.x1 - r.x0) * sx, (r.y1 - r.y0) * sy);
}
