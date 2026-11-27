import type { Biome } from '../core/mapgen';
import { Rng, valueNoise } from '../core/rng';
import { Tile, type MapData } from '../core/types';
import { BIOMES, ctx2d, makeCanvas, mix, rgb, TS, type BiomePalette } from './palette';

export const CHUNK = 16;

/**
 * Terrain peint par morceaux de 16×16 cases, mis en cache.
 * La base est une image basse résolution agrandie avec lissage (fondus doux),
 * puis enrichie de grain, de détails, de rochers et d'arbres.
 */
export class TerrainLayer {
  readonly pal: BiomePalette;
  private low: HTMLCanvasElement;
  private chunks = new Map<number, HTMLCanvasElement>();
  private dirty = new Set<number>();
  private grain: HTMLCanvasElement;
  readonly cols: number;
  readonly rows: number;

  constructor(private map: MapData, biome: Biome, readonly rs: number) {
    this.pal = BIOMES[biome];
    this.cols = Math.ceil(map.w / CHUNK);
    this.rows = Math.ceil(map.h / CHUNK);
    this.low = makeCanvas(map.w, map.h);
    this.grain = makeGrain();
    this.paintLow();
  }

  /** Une case a changé (arbre abattu) : on repeint les morceaux concernés. */
  invalidateTile(tile: number): void {
    const x = tile % this.map.w;
    const y = Math.floor(tile / this.map.w);
    this.paintLowTile(ctx2d(this.low), x, y);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = Math.floor((x + dx) / CHUNK);
        const cy = Math.floor((y + dy) / CHUNK);
        if (cx >= 0 && cy >= 0 && cx < this.cols && cy < this.rows) this.dirty.add(cy * this.cols + cx);
      }
    }
  }

  chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = cy * this.cols + cx;
    let c = this.chunks.get(key);
    if (!c || this.dirty.has(key)) {
      c = this.paintChunk(cx, cy, c);
      this.chunks.set(key, c);
      this.dirty.delete(key);
    }
    return c;
  }

  /** Couleur moyenne d'une case pour la mini-carte. */
  minimapImage(): HTMLCanvasElement {
    return this.low;
  }

  private tileColor(x: number, y: number): [number, number, number] {
    const { map, pal } = this;
    const t = map.tiles[y * map.w + x];
    const n = valueNoise(map.seed, x / 5, y / 5);
    const n2 = valueNoise(map.seed + 9, x / 2.2, y / 2.2);
    switch (t) {
      case Tile.Eau: {
        const shore = this.nearLand(x, y);
        return mix(pal.deep, pal.water, shore ? 0.85 : 0.15 + n * 0.25);
      }
      case Tile.Sable:
        return mix(pal.sand, pal.dirt, n2 * 0.3);
      case Tile.Roc:
        return mix(pal.rock, pal.dirt, 0.25 + n2 * 0.2);
      case Tile.Foret:
        return mix(pal.forestFloor, pal.grass, n * 0.3);
      default: {
        const g = mix(pal.grass, pal.grass2, n);
        return n2 > 0.78 ? mix(g, pal.dirt, (n2 - 0.78) * 2.2) : g;
      }
    }
  }

  private nearLand(x: number, y: number): boolean {
    const { map } = this;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const t = map.tiles[(y + dy) * map.w + x + dx];
        if (t !== undefined && t !== Tile.Eau) return true;
      }
    }
    return false;
  }

  private paintLow(): void {
    const g = ctx2d(this.low);
    for (let y = 0; y < this.map.h; y++) for (let x = 0; x < this.map.w; x++) this.paintLowTile(g, x, y);
  }

  private paintLowTile(g: CanvasRenderingContext2D, x: number, y: number): void {
    g.fillStyle = rgb(this.tileColor(x, y));
    g.fillRect(x, y, 1, 1);
  }

  private paintChunk(cx: number, cy: number, reuse?: HTMLCanvasElement): HTMLCanvasElement {
    const px = TS * this.rs;
    const size = CHUNK * px;
    const c = reuse ?? makeCanvas(size, size);
    const g = ctx2d(c);
    const x0 = cx * CHUNK;
    const y0 = cy * CHUNK;
    g.clearRect(0, 0, size, size);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    // Base lissée (avec une case de marge pour éviter les coutures).
    g.drawImage(this.low, x0 - 1.5 + 0.5, y0 - 1.5 + 0.5, CHUNK + 2, CHUNK + 2, -px, -px, (CHUNK + 2) * px, (CHUNK + 2) * px);
    g.save();
    g.globalAlpha = 0.5;
    g.globalCompositeOperation = 'overlay';
    const pat = g.createPattern(this.grain, 'repeat');
    if (pat) {
      g.fillStyle = pat;
      g.fillRect(0, 0, size, size);
    }
    g.restore();
    g.save();
    g.scale(px, px);
    g.translate(-x0, -y0);
    this.paintDetails(g, x0, y0);
    this.paintTall(g, x0, y0);
    g.restore();
    return c;
  }

  private paintDetails(g: CanvasRenderingContext2D, x0: number, y0: number): void {
    const { map, pal } = this;
    for (let y = y0; y < Math.min(map.h, y0 + CHUNK); y++) {
      for (let x = x0; x < Math.min(map.w, x0 + CHUNK); x++) {
        const i = y * map.w + x;
        const t = map.tiles[i];
        const d = map.deco[i] ?? 0;
        const r = new Rng(i * 7919 + map.seed);
        if (t === Tile.Herbe) {
          const tufts = d % 4;
          g.lineWidth = 0.035;
          for (let k = 0; k < tufts; k++) {
            const bx = x + r.next();
            const by = y + r.next();
            g.strokeStyle = k % 2 ? rgb(pal.grass, 0.72, 0.8) : rgb(pal.grass2, 1.18, 0.7);
            g.beginPath();
            g.moveTo(bx, by);
            g.quadraticCurveTo(bx - 0.04, by - 0.1, bx - 0.08, by - 0.16);
            g.moveTo(bx, by);
            g.quadraticCurveTo(bx + 0.03, by - 0.12, bx + 0.07, by - 0.17);
            g.stroke();
          }
          if (d > 226) {
            g.fillStyle = pal.detail[d % pal.detail.length] ?? '#fff';
            for (let k = 0; k < 3; k++) {
              g.beginPath();
              g.arc(x + 0.2 + r.next() * 0.6, y + 0.2 + r.next() * 0.6, 0.045, 0, Math.PI * 2);
              g.fill();
            }
          }
        } else if (t === Tile.Sable && d > 200) {
          g.fillStyle = rgb(pal.rock, 1.1, 0.6);
          g.beginPath();
          g.ellipse(x + r.next(), y + r.next(), 0.08, 0.05, 0, 0, Math.PI * 2);
          g.fill();
        } else if (t === Tile.Eau && d > 245) {
          // Nénuphars ou glaçons.
          g.fillStyle = pal.ambient === 'neige' ? 'rgba(230,245,255,0.8)' : 'rgba(80,150,70,0.85)';
          g.beginPath();
          g.arc(x + 0.5, y + 0.5, 0.14, 0.4, Math.PI * 2);
          g.fill();
        }
      }
    }
  }

  /** Rochers et arbres, triés par profondeur, débordant un peu sur le morceau voisin. */
  private paintTall(g: CanvasRenderingContext2D, x0: number, y0: number): void {
    const { map } = this;
    for (let y = y0 - 1; y < Math.min(map.h, y0 + CHUNK + 2); y++) {
      if (y < 0) continue;
      for (let x = x0 - 1; x < Math.min(map.w, x0 + CHUNK + 1); x++) {
        if (x < 0) continue;
        const i = y * map.w + x;
        const t = map.tiles[i];
        if (t === Tile.Roc) drawBoulder(g, x, y, i * 31 + map.seed, this.pal);
        else if (t === Tile.Foret) drawTree(g, x, y, i * 17 + map.seed, this.pal);
      }
    }
  }
}

function makeGrain(): HTMLCanvasElement {
  const c = makeCanvas(128, 128);
  const g = ctx2d(c);
  const img = g.createImageData(128, 128);
  const r = new Rng(4242);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 110 + r.next() * 36;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function drawBoulder(g: CanvasRenderingContext2D, x: number, y: number, seed: number, pal: BiomePalette): void {
  const r = new Rng(seed);
  const cx = x + 0.5 + (r.next() - 0.5) * 0.15;
  const cy = y + 0.55;
  const rad = 0.52 + r.next() * 0.12;
  g.fillStyle = 'rgba(20,16,30,0.28)';
  g.beginPath();
  g.ellipse(cx + 0.1, cy + 0.22, rad * 1.05, rad * 0.55, 0, 0, Math.PI * 2);
  g.fill();
  const pts: Array<[number, number]> = [];
  const n = 7;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + r.next() * 0.3;
    const rr = rad * (0.8 + r.next() * 0.25);
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.78 - 0.12]);
  }
  const grad = g.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
  grad.addColorStop(0, rgb(pal.rockLight));
  grad.addColorStop(1, rgb(pal.rock, 0.7));
  g.fillStyle = grad;
  g.strokeStyle = rgb(pal.rock, 0.45);
  g.lineWidth = 0.04;
  g.beginPath();
  pts.forEach(([px, py], k) => (k ? g.lineTo(px, py) : g.moveTo(px, py)));
  g.closePath();
  g.fill();
  g.stroke();
  g.strokeStyle = rgb(pal.rock, 0.55, 0.7);
  g.lineWidth = 0.03;
  g.beginPath();
  g.moveTo(cx - rad * 0.2, cy - rad * 0.4);
  g.lineTo(cx + rad * 0.05, cy - rad * 0.05);
  g.lineTo(cx - rad * 0.1, cy + rad * 0.3);
  g.stroke();
  if (pal.ambient === 'neige') {
    g.fillStyle = 'rgba(245,250,255,0.95)';
    g.beginPath();
    g.ellipse(cx - 0.05, cy - rad * 0.55, rad * 0.6, rad * 0.25, -0.15, 0, Math.PI * 2);
    g.fill();
  }
}

export function drawTree(g: CanvasRenderingContext2D, x: number, y: number, seed: number, pal: BiomePalette): void {
  const r = new Rng(seed);
  const cx = x + 0.5 + (r.next() - 0.5) * 0.3;
  const base = y + 0.85 + (r.next() - 0.5) * 0.15;
  const s = 0.85 + r.next() * 0.3;
  g.fillStyle = 'rgba(15,22,20,0.3)';
  g.beginPath();
  g.ellipse(cx + 0.18, base + 0.02, 0.5 * s, 0.22 * s, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = pal.trunk;
  g.fillRect(cx - 0.06 * s, base - 0.35 * s, 0.12 * s, 0.37 * s);
  const leaves = pal.leaf;
  if (pal.ambient === 'neige') {
    // Sapin enneigé.
    for (let k = 0; k < 3; k++) {
      const ty = base - 0.3 * s - k * 0.3 * s;
      const w = (0.55 - k * 0.13) * s;
      g.fillStyle = leaves[k % leaves.length] ?? '#2E5948';
      g.beginPath();
      g.moveTo(cx - w, ty);
      g.lineTo(cx, ty - 0.55 * s);
      g.lineTo(cx + w, ty);
      g.closePath();
      g.fill();
      g.fillStyle = 'rgba(245,250,255,0.92)';
      g.beginPath();
      g.moveTo(cx - w * 0.75, ty - 0.08 * s);
      g.lineTo(cx, ty - 0.5 * s);
      g.lineTo(cx + w * 0.2, ty - 0.2 * s);
      g.closePath();
      g.fill();
    }
    return;
  }
  const blobs = 4 + Math.floor(r.next() * 2);
  const top = base - 0.75 * s;
  for (let k = 0; k < blobs; k++) {
    const a = (k / blobs) * Math.PI * 2 + r.next();
    const bx = cx + Math.cos(a) * 0.22 * s;
    const by = top + Math.sin(a) * 0.15 * s;
    const br = (0.26 + r.next() * 0.1) * s;
    g.fillStyle = leaves[(k + Math.floor(r.next() * 4)) % leaves.length] ?? '#3F7D3A';
    g.beginPath();
    g.arc(bx, by, br, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = 'rgba(255,255,220,0.16)';
  g.beginPath();
  g.arc(cx - 0.12 * s, top - 0.12 * s, 0.2 * s, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(10,30,10,0.18)';
  g.beginPath();
  g.arc(cx + 0.1 * s, top + 0.16 * s, 0.24 * s, 0, Math.PI);
  g.fill();
}
