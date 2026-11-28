import { TS } from './palette';

/** Caméra 2D : position du centre en cases, zoom et taille de l'écran en pixels CSS. */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  viewW = 800;
  viewH = 600;
  minZoom = 0.55;
  maxZoom = 2.2;

  constructor(public mapW: number, public mapH: number) {}

  get scale(): number {
    return TS * this.zoom;
  }

  /** Convertit un point écran (px CSS) en coordonnées monde (cases). */
  toWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: this.x + (sx - this.viewW / 2) / this.scale, y: this.y + (sy - this.viewH / 2) / this.scale };
  }

  toScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: (wx - this.x) * this.scale + this.viewW / 2, y: (wy - this.y) * this.scale + this.viewH / 2 };
  }

  /** Variante sans allocation de `toScreen` pour les boucles de rendu. */
  toScreenInto(wx: number, wy: number, out: { x: number; y: number }): { x: number; y: number } {
    const sc = this.scale;
    out.x = (wx - this.x) * sc + this.viewW / 2;
    out.y = (wy - this.y) * sc + this.viewH / 2;
    return out;
  }

  pan(dxPx: number, dyPx: number): void {
    this.x += dxPx / this.scale;
    this.y += dyPx / this.scale;
    this.clamp();
  }

  centerOn(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.clamp();
  }

  /** Zoom autour d'un point écran (molette, pincement). */
  zoomAt(factor: number, sx: number, sy: number): void {
    const before = this.toWorld(sx, sy);
    this.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.zoom * factor));
    const after = this.toWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  clamp(): void {
    const halfW = this.viewW / 2 / this.scale;
    const halfH = this.viewH / 2 / this.scale;
    const marginTop = 1.5;
    const marginBottom = 4;
    this.x = halfW * 2 >= this.mapW ? this.mapW / 2 : Math.max(halfW - 1, Math.min(this.mapW - halfW + 1, this.x));
    this.y = halfH * 2 >= this.mapH ? this.mapH / 2 : Math.max(halfH - marginTop, Math.min(this.mapH - halfH + marginBottom, this.y));
  }

  /** Rectangle visible en cases (avec marge). */
  visibleRect(margin = 1): { x0: number; y0: number; x1: number; y1: number } {
    const halfW = this.viewW / 2 / this.scale;
    const halfH = this.viewH / 2 / this.scale;
    return {
      x0: Math.max(0, Math.floor(this.x - halfW - margin)),
      y0: Math.max(0, Math.floor(this.y - halfH - margin)),
      x1: Math.min(this.mapW - 1, Math.ceil(this.x + halfW + margin)),
      y1: Math.min(this.mapH - 1, Math.ceil(this.y + halfH + margin + 1)),
    };
  }
}
