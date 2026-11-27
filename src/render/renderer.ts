import { runtime } from '../core/runtime';
import { Tile, type BuildingType, type Unit, type World } from '../core/types';
import type { Biome } from '../core/mapgen';
import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';
import { buildingSprite, mineSprite, ROOF_EXTRA } from './buildingArt';
import type { Camera } from './camera';
import { Ambient, Effects } from './effects';
import { AMBER, ctx2d, makeCanvas, TEAM } from './palette';
import { CHUNK, TerrainLayer } from './terrain';
import { SPRITE_ANCHOR_Y, SPRITE_BOX, unitSprite, type Facing, type Pose } from './unitArt';

export interface Ping {
  x: number;
  y: number;
  t: number;
  color: string;
}

export interface ViewState {
  selected: Set<number>;
  ghost: { type: BuildingType; tx: number; ty: number; ok: boolean } | null;
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  hover: number;
  pings: Ping[];
}

export class Renderer {
  readonly terrain: TerrainLayer;
  readonly effects = new Effects();
  private ambient: Ambient;
  private fog: HTMLCanvasElement;
  private fogImg: ImageData;
  private fogTick = -1;
  private prev = new Map<number, { x: number; y: number }>();
  private walking = new Map<number, number>();
  private vignette: HTMLCanvasElement | null = null;
  time = 0;

  constructor(private w: World, biome: Biome, rs: number, lowFx: boolean) {
    this.terrain = new TerrainLayer(w.map, biome, rs);
    this.ambient = new Ambient(this.terrain.pal.ambient, lowFx ? 18 : 45);
    this.fog = makeCanvas(w.map.w, w.map.h);
    this.fogImg = ctx2d(this.fog).createImageData(w.map.w, w.map.h);
  }

  /** À appeler avant chaque pas de simulation pour interpoler les positions. */
  snapshot(): void {
    this.prev.clear();
    for (const u of this.w.units) this.prev.set(u.id, { x: u.x, y: u.y });
  }

  /** Traite les événements de la simulation (terrain modifié, effets). */
  onEvents(): void {
    for (const e of this.w.events) if (e.t === 'terrain') this.terrain.invalidateTile(e.tile);
    const vis = runtime(this.w).visible;
    this.effects.onEvents(this.w.events, (x, y) => vis[Math.floor(y) * this.w.map.w + Math.floor(x)] === 1);
  }

  private updateFog(): void {
    if (this.fogTick === this.w.tick) return;
    this.fogTick = this.w.tick;
    const vis = runtime(this.w).visible;
    const d = this.fogImg.data;
    const ex = this.w.explored;
    for (let i = 0; i < ex.length; i++) {
      d[i * 4] = 11;
      d[i * 4 + 1] = 15;
      d[i * 4 + 2] = 28;
      d[i * 4 + 3] = vis[i] ? 0 : ex[i] ? 120 : 255;
    }
    ctx2d(this.fog).putImageData(this.fogImg, 0, 0);
  }

  draw(g: CanvasRenderingContext2D, cam: Camera, view: ViewState, alpha: number, dt: number): void {
    this.time += dt;
    this.effects.update(dt);
    const W = cam.viewW;
    const H = cam.viewH;
    g.fillStyle = '#0B0F1C';
    g.fillRect(0, 0, W, H);
    g.save();
    if (this.effects.shake > 0) g.translate((Math.random() - 0.5) * this.effects.shake * 8, (Math.random() - 0.5) * this.effects.shake * 8);
    this.drawTerrain(g, cam);
    this.drawWater(g, cam);
    this.drawGround(g, cam, view);
    this.drawEntities(g, cam, view, alpha);
    this.drawProjectiles(g, cam);
    this.effects.draw(g, cam);
    this.drawBars(g, cam, view, alpha);
    this.updateFog();
    const tl = cam.toScreen(0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.fog, tl.x, tl.y, this.w.map.w * cam.scale, this.w.map.h * cam.scale);
    this.drawGhost(g, cam, view);
    g.restore();
    this.drawOverlay(g, W, H, dt, view);
  }

  private drawTerrain(g: CanvasRenderingContext2D, cam: Camera): void {
    const r = cam.visibleRect(0);
    const c0 = Math.floor(r.x0 / CHUNK);
    const c1 = Math.floor(r.x1 / CHUNK);
    const r0 = Math.floor(r.y0 / CHUNK);
    const r1 = Math.min(this.terrain.rows - 1, Math.floor(r.y1 / CHUNK));
    const size = CHUNK * cam.scale;
    g.imageSmoothingEnabled = true;
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        const s = cam.toScreen(cx * CHUNK, cy * CHUNK);
        g.drawImage(this.terrain.chunk(cx, cy), Math.floor(s.x), Math.floor(s.y), Math.ceil(size) + 1, Math.ceil(size) + 1);
      }
    }
  }

  private drawWater(g: CanvasRenderingContext2D, cam: Camera): void {
    const r = cam.visibleRect(0);
    const { tiles, w, deco } = this.w.map;
    g.strokeStyle = 'rgba(220,240,255,0.22)';
    g.lineWidth = Math.max(1, cam.zoom * 1.4);
    g.beginPath();
    for (let y = r.y0; y <= r.y1; y++) {
      for (let x = r.x0; x <= r.x1; x++) {
        const i = y * w + x;
        if (tiles[i] !== Tile.Eau || ((deco[i] ?? 0) & 3) !== 0) continue;
        const ph = this.time * 0.8 + (deco[i] ?? 0) * 0.1;
        const k = (Math.sin(ph) + 1) / 2;
        const s = cam.toScreen(x + 0.2 + k * 0.3, y + 0.3 + ((deco[i] ?? 0) % 5) * 0.1);
        g.moveTo(s.x, s.y);
        g.quadraticCurveTo(s.x + cam.scale * 0.12, s.y - cam.scale * 0.06, s.x + cam.scale * 0.24, s.y);
      }
    }
    g.stroke();
  }

  private drawGround(g: CanvasRenderingContext2D, cam: Camera, view: ViewState): void {
    const sc = cam.scale;
    for (const id of view.selected) {
      const e = runtime(this.w).index.get(id);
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
          g.setLineDash([5, 5]);
          g.strokeStyle = 'rgba(255,230,160,0.7)';
          g.beginPath();
          g.moveTo(c.x, c.y);
          g.lineTo(r.x, r.y);
          g.stroke();
          g.setLineDash([]);
          drawFlag(g, r.x, r.y, sc, TEAM[0].cloth);
        }
      } else if (e.cat === 'unit') {
        const pos = this.lerpPos(e, 1);
        const p = cam.toScreen(pos.x, pos.y);
        const rr = UNITS[e.type].radius * sc * 1.25;
        g.strokeStyle = e.team === 0 ? 'rgba(140,255,150,0.95)' : 'rgba(255,110,90,0.95)';
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(p.x, p.y, rr, rr * 0.5, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    view.pings = view.pings.filter((p) => this.time - p.t < 0.6);
    for (const p of view.pings) {
      const k = (this.time - p.t) / 0.6;
      const s = cam.toScreen(p.x, p.y);
      g.strokeStyle = p.color;
      g.globalAlpha = 1 - k;
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(s.x, s.y, sc * (0.5 - k * 0.3), sc * (0.25 - k * 0.15), 0, 0, Math.PI * 2);
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  private lerpPos(u: Unit, alpha: number): { x: number; y: number } {
    const p = this.prev.get(u.id);
    if (!p) return { x: u.x, y: u.y };
    return { x: p.x + (u.x - p.x) * alpha, y: p.y + (u.y - p.y) * alpha };
  }

  private drawEntities(g: CanvasRenderingContext2D, cam: Camera, view: ViewState, alpha: number): void {
    const rt = runtime(this.w);
    const vr = cam.visibleRect(3);
    type Item = { y: number; draw: () => void };
    const items: Item[] = [];
    const sc = cam.scale;
    const W = this.w.map.w;
    for (const m of this.w.mines) {
      if (m.tx > vr.x1 || m.tx + 2 < vr.x0 || m.ty > vr.y1 || m.ty + 2 < vr.y0) continue;
      if (this.w.explored[m.ty * W + m.tx] !== 1 && this.w.explored[(m.ty + 1) * W + m.tx + 1] !== 1) continue;
      items.push({
        y: m.ty + 1.9,
        draw: () => {
          const lvl = m.amount > 1200 ? 3 : m.amount > 400 ? 2 : 1;
          const s = cam.toScreen(m.tx, m.ty - ROOF_EXTRA);
          g.drawImage(mineSprite(lvl), s.x, s.y, 2 * sc, (2 + ROOF_EXTRA) * sc);
          const c = cam.toScreen(m.tx + 1, m.ty + 1.1);
          const pulse = 0.18 + 0.08 * Math.sin(this.time * 2 + m.id);
          const grad = g.createRadialGradient(c.x, c.y, 0, c.x, c.y, sc * 1.4);
          grad.addColorStop(0, `rgba(255,190,80,${pulse})`);
          grad.addColorStop(1, 'rgba(255,190,80,0)');
          g.fillStyle = grad;
          g.fillRect(c.x - sc * 1.4, c.y - sc * 1.4, sc * 2.8, sc * 2.8);
        },
      });
    }
    for (const b of this.w.buildings) {
      const s = BUILDINGS[b.type].size;
      if (b.tx > vr.x1 || b.tx + s < vr.x0 || b.ty > vr.y1 || b.ty + s < vr.y0) continue;
      if (b.team !== 0 && this.w.explored[(b.ty + 1) * W + b.tx + 1] !== 1) continue;
      items.push({ y: b.ty + s - 0.05, draw: () => this.drawBuilding(g, cam, b.id) });
    }
    for (const u of this.w.units) {
      if (u.x < vr.x0 || u.x > vr.x1 || u.y < vr.y0 || u.y > vr.y1) continue;
      if (u.team !== 0 && rt.visible[Math.floor(u.y) * W + Math.floor(u.x)] !== 1) continue;
      const pos = this.lerpPos(u, alpha);
      items.push({ y: pos.y, draw: () => this.drawUnit(g, cam, u, pos, view.hover === u.id) });
    }
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();
  }

  private drawBuilding(g: CanvasRenderingContext2D, cam: Camera, id: number): void {
    const b = runtime(this.w).index.get(id);
    if (!b || b.cat !== 'building') return;
    const s = BUILDINGS[b.type].size;
    const sc = cam.scale;
    const p = cam.toScreen(b.tx, b.ty - ROOF_EXTRA);
    const w = s * sc;
    const h = (s + ROOF_EXTRA) * sc;
    if (b.built < 1) {
      g.drawImage(buildingSprite(b.type, b.team, 'chantier'), p.x, p.y, w, h);
      const img = buildingSprite(b.type, b.team, 'fini');
      const frac = 0.15 + b.built * 0.85;
      const cut = img.height * (1 - frac);
      g.globalAlpha = 0.92;
      g.drawImage(img, 0, cut, img.width, img.height - cut, p.x, p.y + h * (1 - frac), w, h * frac);
      g.globalAlpha = 1;
    } else {
      g.drawImage(buildingSprite(b.type, b.team, 'fini'), p.x, p.y, w, h);
      if ((b.type === 'foyer' || b.type === 'forge' || b.type === 'citadelle') && Math.random() < 0.04) {
        const cx = b.type === 'foyer' ? b.tx + 1.42 : b.type === 'forge' ? b.tx + 1.45 : b.tx + 1.5;
        this.effects.add({ kind: 'smoke', x: cx, y: b.ty + 0.4, z: b.type === 'citadelle' ? 2.2 : 1.4, vx: 0.15, vy: -0.05, vz: 0.6, max: 2.2, size: 0.16, color: 'rgba(200,195,190,0.35)' });
      }
    }
    if (b.flash > 0) {
      g.globalAlpha = b.flash * 2;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(buildingSprite(b.type, b.team, b.built < 1 ? 'chantier' : 'fini'), p.x, p.y, w, h);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    // Feu sur les bâtiments très endommagés.
    if (b.built >= 1 && b.hp < BUILDINGS[b.type].hp * 0.4 && Math.random() < 0.25) {
      this.effects.add({ kind: 'ember', x: b.tx + 0.4 + Math.random() * (s - 0.8), y: b.ty + s * 0.6, z: 0.6 + Math.random(), vx: 0, vy: 0, vz: 1.2, max: 0.8, size: 0.05, color: '#FF8A2B' });
    }
  }

  private drawUnit(g: CanvasRenderingContext2D, cam: Camera, u: Unit, pos: { x: number; y: number }, hover: boolean): void {
    const def = UNITS[u.type];
    const prev = this.prev.get(u.id);
    const moving = !!prev && Math.hypot(prev.x - u.x, prev.y - u.y) > 0.005;
    const wk = (this.walking.get(u.id) ?? 0) + (moving ? 1 : 0);
    this.walking.set(u.id, moving ? wk : 0);
    const cos = Math.cos(u.facing);
    const sin = Math.sin(u.facing);
    const facing: Facing = Math.abs(cos) > 0.55 ? 'side' : sin > 0 ? 'down' : 'up';
    let pose: Pose = 0;
    if (moving) pose = (1 + (Math.floor(u.anim * 2.2) % 4)) as Pose;
    else if (u.cooldown > def.cooldown - 0.25 && u.order.kind !== 'gather') pose = 5;
    else if ((u.order.kind === 'gather' || u.order.kind === 'build') && u.type === 'ouvrier') pose = Math.floor(u.anim * 2) % 2 ? 6 : 0;
    const spr = unitSprite(u.type, u.team, facing, pose);
    const sc = cam.scale;
    const s = cam.toScreen(pos.x, pos.y);
    const size = SPRITE_BOX * sc;
    g.save();
    g.translate(s.x, s.y);
    if (facing === 'side' && cos < 0) g.scale(-1, 1);
    g.drawImage(spr, -size / 2, -size * SPRITE_ANCHOR_Y, size, size);
    if (u.flash > 0 || hover) {
      g.globalAlpha = hover && u.flash <= 0 ? 0.25 : u.flash * 3;
      g.globalCompositeOperation = 'lighter';
      g.drawImage(spr, -size / 2, -size * SPRITE_ANCHOR_Y, size, size);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
    }
    g.restore();
    if (u.carry && u.carry.amount > 0) {
      g.fillStyle = u.carry.res === 'ambre' ? AMBER.core : '#8A6142';
      g.strokeStyle = 'rgba(30,20,10,0.8)';
      g.lineWidth = 1;
      const bx = s.x - sc * 0.18;
      const by = s.y - sc * 0.95;
      g.beginPath();
      if (u.carry.res === 'ambre') {
        g.moveTo(bx, by - sc * 0.12);
        g.lineTo(bx + sc * 0.08, by);
        g.lineTo(bx, by + sc * 0.08);
        g.lineTo(bx - sc * 0.08, by);
      } else g.rect(bx - sc * 0.12, by - sc * 0.05, sc * 0.24, sc * 0.1);
      g.closePath();
      g.fill();
      g.stroke();
    }
  }

  private drawProjectiles(g: CanvasRenderingContext2D, cam: Camera): void {
    const sc = cam.scale;
    for (const p of this.w.projectiles) {
      const total = Math.max(0.5, p.dist);
      const done = Math.min(1, (p.t * p.speed) / total);
      const z = Math.sin(done * Math.PI) * total * 0.12 + 0.5;
      const s = cam.toScreen(p.x, p.y);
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

  private drawBars(g: CanvasRenderingContext2D, cam: Camera, view: ViewState, alpha: number): void {
    const sc = cam.scale;
    const rt = runtime(this.w);
    const bar = (x: number, y: number, w: number, frac: number, team: number): void => {
      g.fillStyle = 'rgba(10,8,14,0.75)';
      g.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
      g.fillStyle = frac > 0.5 ? (team === 0 ? '#7FDB6A' : '#F06A4E') : frac > 0.25 ? '#F2C14E' : '#E8452F';
      g.fillRect(x - w / 2, y, w * Math.max(0, frac), 4);
    };
    for (const u of this.w.units) {
      const def = UNITS[u.type];
      const show = view.selected.has(u.id) || view.hover === u.id || u.hp < def.hp;
      if (!show) continue;
      if (u.team !== 0 && rt.visible[Math.floor(u.y) * this.w.map.w + Math.floor(u.x)] !== 1) continue;
      const pos = this.lerpPos(u, alpha);
      const s = cam.toScreen(pos.x, pos.y);
      bar(s.x, s.y - sc * (u.type === 'chevalier' ? 1.45 : 1.15), Math.max(18, sc * 0.7), u.hp / def.hp, u.team);
    }
    for (const b of this.w.buildings) {
      const def = BUILDINGS[b.type];
      const show = view.selected.has(b.id) || view.hover === b.id || b.hp < def.hp || b.built < 1;
      if (!show) continue;
      if (b.team !== 0 && this.w.explored[(b.ty + 1) * this.w.map.w + b.tx + 1] !== 1) continue;
      const s = cam.toScreen(b.tx + def.size / 2, b.ty - ROOF_EXTRA * 0.55);
      bar(s.x, s.y, def.size * sc * 0.7, b.hp / def.hp, b.team);
      if (b.built < 1) {
        g.fillStyle = 'rgba(10,8,14,0.75)';
        g.fillRect(s.x - (def.size * sc * 0.7) / 2 - 1, s.y + 6, def.size * sc * 0.7 + 2, 5);
        g.fillStyle = AMBER.glow;
        g.fillRect(s.x - (def.size * sc * 0.7) / 2, s.y + 7, def.size * sc * 0.7 * b.built, 3);
      }
    }
  }

  private drawGhost(g: CanvasRenderingContext2D, cam: Camera, view: ViewState): void {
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
  }

  private drawOverlay(g: CanvasRenderingContext2D, W: number, H: number, dt: number, view: ViewState): void {
    this.ambient.draw(g, W, H, dt, this.time);
    g.fillStyle = this.terrain.pal.tint;
    g.fillRect(0, 0, W, H);
    if (!this.vignette || this.vignette.width !== Math.ceil(W) || this.vignette.height !== Math.ceil(H)) {
      this.vignette = makeCanvas(W, H);
      const v = ctx2d(this.vignette);
      const grad = v.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(8,6,16,0.55)');
      v.fillStyle = grad;
      v.fillRect(0, 0, W, H);
    }
    g.drawImage(this.vignette, 0, 0);
    const b = view.box;
    if (b) {
      g.fillStyle = 'rgba(140,255,150,0.12)';
      g.strokeStyle = 'rgba(160,255,170,0.9)';
      g.lineWidth = 1.5;
      const x = Math.min(b.x0, b.x1);
      const y = Math.min(b.y0, b.y1);
      g.fillRect(x, y, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
      g.strokeRect(x, y, Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0));
    }
  }
}

function drawFlag(g: CanvasRenderingContext2D, x: number, y: number, sc: number, color: string): void {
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
