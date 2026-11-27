import { audio } from '../audio/sfx';
import { music } from '../audio/music';
import { commandBuild, commandMove, commandRally, commandSmart, pickEnemyAt, placementError } from '../core/commands';
import { isVisible } from '../core/fog';
import { elapsed, isAutoplay, mission, updateGame, type GameState } from '../core/game';
import { getEntity, runtime } from '../core/runtime';
import type { Settings } from '../core/save';
import { DT, type BuildingType, type Entity, type Unit } from '../core/types';
import { BUILDINGS } from '../data/buildings';
import { UNITS } from '../data/units';
import { Camera } from '../render/camera';
import { drawMinimap, type MinimapAlert } from '../render/minimap';
import { ctx2d } from '../render/palette';
import { Renderer, type ViewState } from '../render/renderer';
import { center } from '../core/world';
import { Controls } from './controls';
import { Hud } from './hud';

export type Mode = { kind: 'normal' } | { kind: 'build'; type: BuildingType } | { kind: 'attaque' } | { kind: 'ralliement' };

export interface GameCallbacks {
  onEnd: (g: GameState) => void;
  onMenu: () => void;
  autosave: (g: GameState) => void;
}

/** Une partie à l'écran : boucle, caméra, sélection et ordres du joueur. */
export class GameView {
  readonly root: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly cam: Camera;
  readonly renderer: Renderer;
  readonly view: ViewState = { selected: new Set(), ghost: null, box: null, hover: 0, pings: [] };
  readonly hud: Hud;
  readonly controls: Controls;
  mode: Mode = { kind: 'normal' };
  paused = false;
  speed: number;
  /** Pas de simulation par image imposés (tests et bot accéléré). */
  turbo = 0;
  groups = new Map<number, number[]>();
  alerts: MinimapAlert[] = [];
  private raf = 0;
  private last = 0;
  private acc = 0;
  private miniTimer = 0;
  private saveTimer = 0;
  private ended = false;
  private dpr = 1;

  constructor(parent: HTMLElement, readonly game: GameState, readonly settings: Settings, private cb: GameCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'game';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'game-canvas';
    this.canvas.dataset.testid = 'jeu';
    this.root.append(this.canvas);
    parent.append(this.root);
    this.speed = settings.speed;
    const w = game.world;
    this.cam = new Camera(w.map.w, w.map.h);
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const rs = coarse ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
    this.renderer = new Renderer(w, game.biome, rs, settings.effects === 'reduits' || coarse);
    this.cam.zoom = coarse ? 1.15 : 1.25;
    const hall = w.buildings.find((b) => b.team === 0 && b.type === 'citadelle') ?? w.buildings.find((b) => b.team === 0);
    const start = hall ? center(hall) : w.units.find((u) => u.team === 0) ?? { x: w.map.w / 2, y: w.map.h / 2 };
    this.hud = new Hud(this);
    this.controls = new Controls(this);
    this.resize();
    this.cam.centerOn(start.x, start.y + 1);
    window.addEventListener('resize', this.resize);
    music.start('calme');
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    this.controls.destroy();
    this.root.remove();
  }

  readonly resize = (): void => {
    const r = this.root.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.canvas.style.width = `${r.width}px`;
    this.canvas.style.height = `${r.height}px`;
    this.cam.viewW = r.width;
    this.cam.viewH = r.height;
    this.cam.clamp();
  };

  private readonly frame = (now: number): void => {
    this.raf = requestAnimationFrame(this.frame);
    const dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0;
    this.last = now;
    const w = this.game.world;
    if (!this.paused && w.outcome === 'en-cours') {
      if (this.turbo > 0) {
        for (let i = 0; i < this.turbo && w.outcome === 'en-cours'; i++) this.tick();
        this.acc = 0;
      } else {
        this.acc += dt * this.speed;
        let n = 0;
        while (this.acc >= DT && n < 8) {
          this.tick();
          this.acc -= DT;
          n++;
        }
        if (n >= 8) this.acc = 0;
      }
    }
    this.controls.update(dt);
    const g = ctx2d(this.canvas);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.renderer.draw(g, this.cam, this.view, this.paused ? 1 : Math.min(1, this.acc / DT), dt);
    this.miniTimer -= dt;
    if (this.miniTimer <= 0) {
      this.miniTimer = 0.25;
      this.alerts = this.alerts.filter((a) => this.renderer.time - a.t < 4);
      drawMinimap(this.hud.minimap, w, this.renderer.terrain, this.cam, this.alerts, this.renderer.time);
    }
    this.hud.update(dt);
    if (w.outcome !== 'en-cours' && !this.ended) {
      this.ended = true;
      music.setMood('calme');
      audio.play(w.outcome === 'victoire' ? 'victoire' : 'defaite');
      window.setTimeout(() => this.cb.onEnd(this.game), this.turbo > 0 ? 50 : 1600);
    }
  };

  private tick(): void {
    this.renderer.snapshot();
    updateGame(this.game);
    this.renderer.onEvents();
    this.handleEvents();
    this.saveTimer += DT;
    if (this.saveTimer >= 30 && this.turbo === 0) {
      this.saveTimer = 0;
      this.cb.autosave(this.game);
    }
  }

  private handleEvents(): void {
    const w = this.game.world;
    let combat = false;
    for (const e of w.events) {
      const vis = 'x' in e && 'y' in e ? isVisible(w, e.x, e.y) : true;
      switch (e.t) {
        case 'shoot':
          if (vis) audio.play('tir');
          combat = true;
          break;
        case 'hit':
          if (vis) audio.play('impact');
          break;
        case 'death':
          if (vis) audio.play('mort');
          break;
        case 'destroyed':
          if (vis) audio.play('effondrement');
          break;
        case 'built':
          if (e.team === 0) {
            audio.play('construit');
            this.hud.toast(`${BUILDINGS[e.buildingType].name} terminé${e.buildingType === 'tour' || e.buildingType === 'forge' || e.buildingType === 'ecurie' || e.buildingType === 'citadelle' || e.buildingType === 'caserne' ? 'e' : ''}`);
          }
          break;
        case 'trained':
          if (e.team === 0) audio.play('forme');
          break;
        case 'tech':
          if (e.team === 0) {
            audio.play('recherche');
            this.hud.toast('Recherche terminée');
          }
          break;
        case 'gathered':
          if (e.team === 0 && isVisible(w, e.x, e.y)) audio.play('recolte');
          break;
        case 'underAttack':
          if (e.team === 0) {
            audio.play('alerte');
            this.alerts.push({ x: e.x, y: e.y, t: this.renderer.time });
            this.hud.toast('Nous sommes attaqués !', 'alerte', { x: e.x, y: e.y });
          }
          break;
        case 'message':
          this.hud.toast(e.text, 'alerte');
          break;
        default:
          break;
      }
    }
    if (combat) music.setMood('bataille');
    else if (w.tick % 400 === 0) music.setMood('calme');
  }

  // ——— Sélection ———

  selectedUnits(): Unit[] {
    const out: Unit[] = [];
    for (const id of this.view.selected) {
      const e = getEntity(this.game.world, id);
      if (e && e.cat === 'unit' && e.team === 0) out.push(e);
    }
    return out;
  }

  selectedEntities(): Entity[] {
    const out: Entity[] = [];
    for (const id of [...this.view.selected]) {
      const e = getEntity(this.game.world, id);
      if (e && (e.cat === 'mine' || e.hp > 0)) out.push(e);
      else this.view.selected.delete(id);
    }
    return out;
  }

  /** Entité visible sous un point écran. */
  entityAt(sx: number, sy: number): Entity | null {
    const w = this.game.world;
    const p = this.cam.toWorld(sx, sy);
    let best: Entity | null = null;
    let bd = Infinity;
    for (const u of w.units) {
      if (u.team !== 0 && !isVisible(w, u.x, u.y)) continue;
      // Le corps du sprite est dessiné au-dessus des pieds.
      const d = Math.hypot(u.x - p.x, u.y - 0.4 - p.y);
      const r = UNITS[u.type].radius + 0.35;
      if (d < r && d < bd) {
        bd = d;
        best = u;
      }
    }
    if (best) return best;
    for (const b of w.buildings) {
      const s = BUILDINGS[b.type].size;
      if (b.team !== 0 && w.explored[b.ty * w.map.w + b.tx] !== 1) continue;
      if (p.x >= b.tx && p.x < b.tx + s && p.y >= b.ty - 0.8 && p.y < b.ty + s) return b;
    }
    for (const m of w.mines) if (p.x >= m.tx && p.x < m.tx + 2 && p.y >= m.ty - 0.5 && p.y < m.ty + 2) return m;
    return null;
  }

  select(ids: number[], additive = false): void {
    if (!additive) this.view.selected.clear();
    for (const id of ids) this.view.selected.add(id);
    if (ids.length) audio.play('selection');
    this.mode = { kind: 'normal' };
    this.view.ghost = null;
    this.hud.refresh();
  }

  selectBox(x0: number, y0: number, x1: number, y1: number, additive: boolean): void {
    const a = this.cam.toWorld(Math.min(x0, x1), Math.min(y0, y1));
    const b = this.cam.toWorld(Math.max(x0, x1), Math.max(y0, y1));
    const units = this.game.world.units.filter((u) => u.team === 0 && u.x >= a.x - 0.3 && u.x <= b.x + 0.3 && u.y >= a.y && u.y <= b.y + 0.6);
    const army = units.filter((u) => u.type !== 'ouvrier');
    // Une sélection mixte privilégie les combattants, comme dans les grands STR.
    const pick = army.length > 0 && army.length < units.length ? army : units;
    this.select(pick.map((u) => u.id), additive);
  }

  selectSameType(e: Unit): void {
    const r = this.cam.visibleRect(0);
    const ids = this.game.world.units.filter((u) => u.team === 0 && u.type === e.type && u.x >= r.x0 && u.x <= r.x1 && u.y >= r.y0 && u.y <= r.y1).map((u) => u.id);
    this.select(ids);
  }

  selectArmy(): void {
    this.select(this.game.world.units.filter((u) => u.team === 0 && u.type !== 'ouvrier').map((u) => u.id));
  }

  private idleCursor = 0;
  selectIdleWorker(): void {
    const idle = this.game.world.units.filter((u) => u.team === 0 && u.type === 'ouvrier' && u.order.kind === 'idle');
    if (idle.length === 0) {
      this.hud.toast('Aucun ouvrier inactif');
      return;
    }
    const u = idle[this.idleCursor++ % idle.length] as Unit;
    this.select([u.id]);
    this.cam.centerOn(u.x, u.y);
  }

  // ——— Ordres ———

  /** Clic droit / toucher avec une sélection : ordre contextuel selon le mode. */
  commandAt(sx: number, sy: number): void {
    const w = this.game.world;
    const p = this.cam.toWorld(sx, sy);
    const mode = this.mode;
    if (mode.kind === 'build') {
      this.placeBuilding(p.x, p.y);
      return;
    }
    const ents = this.selectedEntities();
    if (mode.kind === 'ralliement' || (ents.length === 1 && ents[0]?.cat === 'building' && ents[0].team === 0)) {
      const b = ents[0];
      if (b && b.cat === 'building') {
        commandRally(w, 0, b.id, p.x, p.y);
        this.view.pings.push({ x: p.x, y: p.y, t: this.renderer.time, color: '#FFE08A' });
        audio.play('ordre');
      }
      this.mode = { kind: 'normal' };
      return;
    }
    const ids = this.selectedUnits().map((u) => u.id);
    if (ids.length === 0) return;
    if (mode.kind === 'attaque') {
      const target = pickEnemyAt(w, 0, p.x, p.y);
      if (target) commandSmart(w, 0, ids, p.x, p.y);
      else commandMove(w, 0, ids, p.x, p.y, true);
      this.view.pings.push({ x: p.x, y: p.y, t: this.renderer.time, color: '#FF6A50' });
      audio.play('attaque');
      this.mode = { kind: 'normal' };
      return;
    }
    const r = commandSmart(w, 0, ids, p.x, p.y);
    this.view.pings.push({ x: p.x, y: p.y, t: this.renderer.time, color: r === 'attack' ? '#FF6A50' : r === 'gather' ? '#FFD36B' : '#8CFF96' });
    audio.play(r === 'attack' ? 'attaque' : 'ordre');
  }

  ghostAt(sx: number, sy: number): void {
    if (this.mode.kind !== 'build') {
      this.view.ghost = null;
      return;
    }
    const p = this.cam.toWorld(sx, sy);
    const s = BUILDINGS[this.mode.type].size;
    const tx = Math.round(p.x - s / 2);
    const ty = Math.round(p.y - s / 2);
    this.view.ghost = { type: this.mode.type, tx, ty, ok: placementError(this.game.world, 0, this.mode.type, tx, ty) === null };
  }

  placeBuilding(x: number, y: number): void {
    if (this.mode.kind !== 'build') return;
    const type = this.mode.type;
    const s = BUILDINGS[type].size;
    const tx = Math.round(x - s / 2);
    const ty = Math.round(y - s / 2);
    const workers = this.selectedUnits().filter((u) => u.type === 'ouvrier');
    const r = commandBuild(this.game.world, 0, workers.map((u) => u.id), type, tx, ty);
    if (r.error) {
      audio.play('erreur');
      const msg: Record<string, string> = { 'hors-carte': 'Trop près du bord', occupe: 'Emplacement occupé', inexplore: 'Zone inexplorée', ressources: 'Ressources insuffisantes', prerequis: 'Bâtiment requis manquant', ouvrier: 'Sélectionnez un ouvrier' };
      this.hud.toast(msg[r.error] ?? 'Impossible', 'erreur');
      return;
    }
    audio.play('ordre');
    this.mode = { kind: 'normal' };
    this.view.ghost = null;
    this.hud.refresh();
  }

  setMode(m: Mode): void {
    this.mode = m;
    if (m.kind !== 'build') this.view.ghost = null;
    else this.ghostAt(this.cam.viewW / 2, this.cam.viewH / 2);
    this.hud.refresh();
  }

  togglePause(force?: boolean): void {
    this.paused = force ?? !this.paused;
    this.hud.showPause(this.paused);
  }

  objectivesText(): Array<{ label: string; done: boolean }> {
    return this.game.objectives.map((o, i) => ({ label: o.label, done: !!this.game.done[i] }));
  }

  missionTitle(): string {
    return mission(this.game)?.title ?? 'Escarmouche';
  }

  elapsed(): number {
    return elapsed(this.game);
  }

  autoplay(): boolean {
    return isAutoplay(this.game);
  }

  visibleTile(x: number, y: number): boolean {
    return runtime(this.game.world).visible[Math.floor(y) * this.game.world.map.w + Math.floor(x)] === 1;
  }

  quitToMenu(): void {
    this.cb.autosave(this.game);
    this.cb.onMenu();
  }
}
