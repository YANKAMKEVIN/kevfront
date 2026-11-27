import { revealAll } from '../core/fog';
import { newGame, setAutoplay, updateGame, type GameState } from '../core/game';
import { Camera } from '../render/camera';
import { ctx2d } from '../render/palette';
import { Renderer, type ViewState } from '../render/renderer';

/** Fond animé des menus : une vraie bataille entre IA, filmée par une caméra lente. */
export class Backdrop {
  readonly canvas = document.createElement('canvas');
  private game: GameState;
  private renderer: Renderer;
  private cam: Camera;
  private raf = 0;
  private last = 0;
  private acc = 0;
  private t = 0;
  private view: ViewState = { selected: new Set(), ghost: null, box: null, hover: 0, pings: [] };

  constructor(parent: HTMLElement) {
    this.canvas.className = 'backdrop';
    parent.prepend(this.canvas);
    this.game = Backdrop.makeGame();
    this.renderer = new Renderer(this.game.world, this.game.biome, 1, true);
    this.cam = new Camera(this.game.world.map.w, this.game.world.map.h);
    this.cam.zoom = 1.1;
    this.resize();
    window.addEventListener('resize', this.resize);
    this.raf = requestAnimationFrame(this.frame);
  }

  private readonly resize = (): void => {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.cam.viewW = window.innerWidth;
    this.cam.viewH = window.innerHeight;
  };

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    this.t += dt;
    this.acc += dt;
    const w = this.game.world;
    while (this.acc >= 0.05) {
      this.acc -= 0.05;
      this.renderer.snapshot();
      updateGame(this.game);
      this.renderer.onEvents();
      revealAll(w);
      if (w.outcome !== 'en-cours' || w.tick > 20 * 900) {
        this.restart();
        return;
      }
    }
    const hall = w.buildings.find((b) => b.team === 0 && b.type === 'citadelle');
    const cx = (hall ? hall.tx + 1.5 : w.map.w / 2) + Math.sin(this.t * 0.05) * 12 + 6;
    const cy = (hall ? hall.ty + 1.5 : w.map.h / 2) - 6 + Math.cos(this.t * 0.04) * 6;
    this.cam.x += (cx - this.cam.x) * Math.min(1, dt * 0.5);
    this.cam.y += (cy - this.cam.y) * Math.min(1, dt * 0.5);
    this.cam.clamp();
    const dpr = this.canvas.width / Math.max(1, window.innerWidth);
    const g = ctx2d(this.canvas);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderer.draw(g, this.cam, this.view, Math.min(1, this.acc / 0.05), dt);
  };

  private static makeGame(): GameState {
    const g = newGame({ kind: 'escarmouche', mapId: 'vallee', level: 'normal' });
    setAutoplay(g, true);
    // Avance rapide pour démarrer sur une cité déjà animée.
    for (let i = 0; i < 20 * 150; i++) updateGame(g);
    revealAll(g.world);
    return g;
  }

  private restart(): void {
    this.game = Backdrop.makeGame();
    this.renderer = new Renderer(this.game.world, this.game.biome, 1, true);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.canvas.remove();
  }
}
