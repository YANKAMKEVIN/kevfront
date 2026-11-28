import { runtime } from '../core/runtime';
import { Tile, type BuildingType, type Unit, type World } from '../core/types';
import type { Biome } from '../core/mapgen';
import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';
import { buildingSprite, mineSprite, ROOF_EXTRA } from './buildingArt';
import type { Camera } from './camera';
import { Ambient, Effects } from './effects';
import { drawGround } from './ground';
import { drawBars, drawGhost, drawProjectiles, drawSelectionBox, mineGlow, type DrawItem } from './overlays';
import { AMBER, ctx2d, makeCanvas } from './palette';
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

/** Point réutilisé pour les positions interpolées (aucune allocation par image). */
const SCRATCH = { x: 0, y: 0 };
const PT = { x: 0, y: 0 };

export class Renderer {
  readonly terrain: TerrainLayer;
  readonly effects = new Effects();
  private ambient: Ambient;
  private fog: HTMLCanvasElement;
  private fogImg: ImageData;
  private fogTick = -1;
  private prev = new Map<number, { x: number; y: number; gen: number }>();
  private snapGen = 0;
  /** Liste d'affichage triée par profondeur, réutilisée d'une image à l'autre. */
  private items: DrawItem[] = [];
  private itemCount = 0;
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
    // Réutilise les positions déjà allouées : aucune allocation par unité et par pas.
    const gen = ++this.snapGen;
    for (const u of this.w.units) {
      const p = this.prev.get(u.id);
      if (p) {
        p.x = u.x;
        p.y = u.y;
        p.gen = gen;
      } else this.prev.set(u.id, { x: u.x, y: u.y, gen });
    }
    // Oublie les unités mortes (sinon les tables grossissent toute la partie).
    if (this.prev.size > this.w.units.length) {
      for (const [id, p] of this.prev) {
        if (p.gen !== gen) {
          this.prev.delete(id);
          this.walking.delete(id);
        }
      }
    }
  }

  /** Nombre d'unités suivies pour l'interpolation (tests de non-fuite). */
  trackedUnits(): number {
    return this.prev.size;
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
    drawGround(g, cam, this.w, view, this.time, (u) => this.lerpPos(u, 1));
    this.drawEntities(g, cam, view, alpha);
    drawProjectiles(g, cam, this.w.projectiles);
    this.effects.draw(g, cam);
    drawBars(g, cam, this.w, view, (u) => this.lerpPos(u, alpha));
    this.updateFog();
    const tl = cam.toScreen(0, 0);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.fog, tl.x, tl.y, this.w.map.w * cam.scale, this.w.map.h * cam.scale);
    drawGhost(g, cam, view);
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
        const s = cam.toScreenInto(cx * CHUNK, cy * CHUNK, PT);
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
        const s = cam.toScreenInto(x + 0.2 + k * 0.3, y + 0.3 + ((deco[i] ?? 0) % 5) * 0.1, PT);
        g.moveTo(s.x, s.y);
        g.quadraticCurveTo(s.x + cam.scale * 0.12, s.y - cam.scale * 0.06, s.x + cam.scale * 0.24, s.y);
      }
    }
    g.stroke();
  }

  /** Position interpolée, écrite dans `out` (pas d'allocation). */
  private lerpPos(u: Unit, alpha: number, out: { x: number; y: number } = SCRATCH): { x: number; y: number } {
    const p = this.prev.get(u.id);
    if (!p) {
      out.x = u.x;
      out.y = u.y;
    } else {
      out.x = p.x + (u.x - p.x) * alpha;
      out.y = p.y + (u.y - p.y) * alpha;
    }
    return out;
  }

  private pushItem(y: number, kind: DrawItem['kind'], ref: number, u: Unit | null): DrawItem {
    let it = this.items[this.itemCount];
    if (!it) {
      it = { y: 0, kind: 'unit', ref: 0, unit: null, x: 0, py: 0 };
      this.items.push(it);
    }
    this.itemCount++;
    it.y = y;
    it.kind = kind;
    it.ref = ref;
    it.unit = u;
    return it;
  }

  private drawEntities(g: CanvasRenderingContext2D, cam: Camera, view: ViewState, alpha: number): void {
    const rt = runtime(this.w);
    const vr = cam.visibleRect(3);
    const W = this.w.map.w;
    this.itemCount = 0;
    for (const m of this.w.mines) {
      if (m.tx > vr.x1 || m.tx + 2 < vr.x0 || m.ty > vr.y1 || m.ty + 2 < vr.y0) continue;
      if (this.w.explored[m.ty * W + m.tx] !== 1 && this.w.explored[(m.ty + 1) * W + m.tx + 1] !== 1) continue;
      this.pushItem(m.ty + 1.9, 'mine', m.id, null);
    }
    for (const b of this.w.buildings) {
      const s = BUILDINGS[b.type].size;
      if (b.tx > vr.x1 || b.tx + s < vr.x0 || b.ty > vr.y1 || b.ty + s < vr.y0) continue;
      if (b.team !== 0 && this.w.explored[(b.ty + 1) * W + b.tx + 1] !== 1) continue;
      this.pushItem(b.ty + s - 0.05, 'building', b.id, null);
    }
    for (const u of this.w.units) {
      if (u.x < vr.x0 || u.x > vr.x1 || u.y < vr.y0 || u.y > vr.y1) continue;
      if (u.team !== 0 && rt.visible[Math.floor(u.y) * W + Math.floor(u.x)] !== 1) continue;
      const pos = this.lerpPos(u, alpha);
      const it = this.pushItem(pos.y, 'unit', u.id, u);
      it.x = pos.x;
      it.py = pos.y;
    }
    // Tri en place de la partie utile seulement (les entrées au-delà restent en réserve).
    const items = this.items;
    const n = this.itemCount;
    for (let i = 1; i < n; i++) {
      const cur = items[i] as DrawItem;
      let j = i - 1;
      while (j >= 0 && (items[j] as DrawItem).y > cur.y) {
        items[j + 1] = items[j] as DrawItem;
        j--;
      }
      items[j + 1] = cur;
    }
    for (let i = 0; i < n; i++) {
      const it = items[i] as DrawItem;
      if (it.kind === 'unit' && it.unit) {
        SCRATCH.x = it.x;
        SCRATCH.y = it.py;
        this.drawUnit(g, cam, it.unit, SCRATCH, view.hover === it.ref);
      } else if (it.kind === 'building') this.drawBuilding(g, cam, it.ref);
      else this.drawMine(g, cam, it.ref);
    }
    for (let i = 0; i < n; i++) (items[i] as DrawItem).unit = null;
  }

  private drawMine(g: CanvasRenderingContext2D, cam: Camera, id: number): void {
    const m = runtime(this.w).index.get(id);
    if (!m || m.cat !== 'mine') return;
    const sc = cam.scale;
    const lvl = m.amount > 1200 ? 3 : m.amount > 400 ? 2 : 1;
    const s = cam.toScreen(m.tx, m.ty - ROOF_EXTRA);
    g.drawImage(mineSprite(lvl), s.x, s.y, 2 * sc, (2 + ROOF_EXTRA) * sc);
    const c = cam.toScreen(m.tx + 1, m.ty + 1.1);
    const pulse = 0.18 + 0.08 * Math.sin(this.time * 2 + m.id);
    // Halo pré-rendu une fois, modulé par l'opacité (au lieu d'un dégradé par image).
    g.globalAlpha = pulse / 0.26;
    g.drawImage(mineGlow(), c.x - sc * 1.4, c.y - sc * 1.4, sc * 2.8, sc * 2.8);
    g.globalAlpha = 1;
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
    const s = cam.toScreenInto(pos.x, pos.y, PT);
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
    drawSelectionBox(g, view);
  }
}
