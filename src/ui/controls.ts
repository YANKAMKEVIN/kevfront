import { audio } from '../audio/sfx';
import { commandStop } from '../core/commands';
import { center } from '../core/world';
import { activatesFocused } from './a11y';
import type { GameView } from './gameview';

interface Touch {
  id: number;
  x: number;
  y: number;
  sx: number;
  sy: number;
  t: number;
}

/** Souris, clavier et tactile → caméra, sélection et ordres. */
export class Controls {
  private touches = new Map<number, Touch>();
  private mouseDown: { x: number; y: number; button: number } | null = null;
  private boxing = false;
  private panning = false;
  private pinch: { d: number; mx: number; my: number } | null = null;
  private keys = new Set<string>();
  private mouse = { x: -1, y: -1, inside: false };
  private lastTap = { t: 0, id: 0 };
  private longPress = 0;
  private gestureMoved = false;
  /** Mode « sélection » tactile : un glisser trace un cadre au lieu de déplacer la vue. */
  boxMode = false;

  constructor(private gv: GameView) {
    const c = gv.canvas;
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointercancel', this.onCancel);
    c.addEventListener('pointerleave', () => (this.mouse.inside = false));
    c.addEventListener('wheel', this.onWheel, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  /**
   * La fenêtre perd le focus (Alt+Tab, notification…) : le navigateur n'enverra pas
   * le keyup des touches encore enfoncées. Sans cela, une flèche restait « collée »
   * et la caméra défilait toute seule jusqu'au bord de la carte.
   */
  private readonly onBlur = (): void => {
    this.keys.clear();
    this.mouse.inside = false;
  };

  private pos(e: PointerEvent): { x: number; y: number } {
    const r = this.gv.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private readonly onDown = (e: PointerEvent): void => {
    audio.unlock();
    const p = this.pos(e);
    this.gv.canvas.setPointerCapture(e.pointerId);
    if (e.pointerType === 'mouse') {
      this.mouseDown = { x: p.x, y: p.y, button: e.button };
      this.boxing = false;
      this.panning = e.button === 1;
      return;
    }
    this.touches.set(e.pointerId, { id: e.pointerId, x: p.x, y: p.y, sx: p.x, sy: p.y, t: performance.now() });
    if (this.touches.size === 1) {
      this.gestureMoved = false;
      this.boxing = false;
      window.clearTimeout(this.longPress);
      this.longPress = window.setTimeout(() => {
        if (!this.gestureMoved && this.touches.size === 1) {
          this.boxing = true;
          navigator.vibrate?.(15);
        }
      }, 380);
    } else if (this.touches.size === 2) {
      window.clearTimeout(this.longPress);
      // Un geste à deux doigts n'est jamais un toucher bref : sans cela, relever les doigts
      // après un pincement presque immobile déclenchait une sélection ou un ordre fantôme.
      this.gestureMoved = true;
      this.boxing = false;
      this.gv.view.box = null;
      const [a, b] = [...this.touches.values()] as [Touch, Touch];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  };

  private readonly onMove = (e: PointerEvent): void => {
    const p = this.pos(e);
    if (e.pointerType === 'mouse') {
      this.mouse = { x: p.x, y: p.y, inside: true };
      const md = this.mouseDown;
      if (md) {
        if (this.panning) {
          this.gv.cam.pan(md.x - p.x, md.y - p.y);
          md.x = p.x;
          md.y = p.y;
        } else if (md.button === 0 && this.gv.mode.kind === 'normal' && (this.boxing || Math.hypot(p.x - md.x, p.y - md.y) > 6)) {
          this.boxing = true;
          this.gv.view.box = { x0: md.x, y0: md.y, x1: p.x, y1: p.y };
        }
      }
      const hover = this.gv.entityAt(p.x, p.y);
      this.gv.view.hover = hover ? hover.id : 0;
      this.gv.ghostAt(p.x, p.y);
      return;
    }
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    t.x = p.x;
    t.y = p.y;
    if (Math.hypot(t.x - t.sx, t.y - t.sy) > 10) this.gestureMoved = true;
    if (this.touches.size === 2 && this.pinch) {
      const [a, b] = [...this.touches.values()] as [Touch, Touch];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      this.gv.cam.zoomAt(d / Math.max(1, this.pinch.d), mx, my);
      this.gv.cam.pan(this.pinch.mx - mx, this.pinch.my - my);
      this.pinch = { d, mx, my };
      return;
    }
    if (this.touches.size !== 1) return;
    if (this.boxing || this.boxMode) {
      this.boxing = true;
      this.gv.view.box = { x0: t.sx, y0: t.sy, x1: t.x, y1: t.y };
    } else if (this.gestureMoved) {
      this.gv.cam.pan(-dx, -dy);
    }
  };

  private readonly onUp = (e: PointerEvent): void => {
    const p = this.pos(e);
    if (e.pointerType === 'mouse') {
      const md = this.mouseDown;
      this.mouseDown = null;
      if (!md) return;
      if (this.panning) {
        this.panning = false;
        return;
      }
      if (md.button === 2) {
        if (this.gv.mode.kind === 'build') this.gv.setMode({ kind: 'normal' });
        else this.gv.commandAt(p.x, p.y);
        return;
      }
      if (this.boxing && this.gv.view.box) {
        const b = this.gv.view.box;
        this.gv.selectBox(b.x0, b.y0, b.x1, b.y1, e.shiftKey);
        this.gv.view.box = null;
        this.boxing = false;
        return;
      }
      this.leftClick(p.x, p.y, e.shiftKey, false);
      return;
    }
    const t = this.touches.get(e.pointerId);
    this.touches.delete(e.pointerId);
    window.clearTimeout(this.longPress);
    if (this.touches.size < 2) this.pinch = null;
    if (!t || this.touches.size > 0) return;
    if (this.boxing && this.gv.view.box) {
      const b = this.gv.view.box;
      if (Math.hypot(b.x1 - b.x0, b.y1 - b.y0) > 12) this.gv.selectBox(b.x0, b.y0, b.x1, b.y1, false);
      this.gv.view.box = null;
      this.boxing = false;
      return;
    }
    this.boxing = false;
    if (!this.gestureMoved && performance.now() - t.t < 600) this.leftClick(p.x, p.y, false, true);
  };

  private readonly onCancel = (e: PointerEvent): void => {
    this.touches.delete(e.pointerId);
    this.mouseDown = null;
    this.pinch = null;
    this.boxing = false;
    this.gv.view.box = null;
  };

  /** Clic gauche (souris) ou toucher bref. */
  private leftClick(x: number, y: number, shift: boolean, touch: boolean): void {
    const gv = this.gv;
    if (gv.mode.kind !== 'normal') {
      gv.commandAt(x, y);
      return;
    }
    const e = gv.entityAt(x, y);
    const now = performance.now();
    const double = e && this.lastTap.id === e.id && now - this.lastTap.t < 350;
    this.lastTap = { t: now, id: e ? e.id : 0 };
    if (e && e.cat !== 'mine' && e.team === 0) {
      if (double && e.cat === 'unit') gv.selectSameType(e);
      else if (shift && gv.view.selected.has(e.id)) {
        gv.view.selected.delete(e.id);
        gv.hud.refresh();
      } else gv.select([e.id], shift);
      return;
    }
    // Au toucher, une sélection active reçoit l'ordre ; à la souris, le clic gauche sélectionne.
    if (touch && gv.selectedEntities().some((s) => s.cat !== 'mine' && s.team === 0)) {
      gv.commandAt(x, y);
      return;
    }
    if (e) gv.select([e.id]);
    else if (!shift) gv.select([]);
  }

  private readonly onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const p = this.gv.canvas.getBoundingClientRect();
    this.gv.cam.zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - p.left, e.clientY - p.top);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    const gv = this.gv;
    if (e.target instanceof HTMLInputElement) return;
    if (gv.paused && gv.hud.trapPause(e)) return;
    // Espace / Entrée sur un bouton atteint au clavier : on laisse le bouton s'activer
    // (sinon Espace recentrait la caméra et le bouton ne réagissait jamais).
    if (activatesFocused(e) && (e.target as HTMLElement).matches(':focus-visible')) return;
    const k = e.key.toLowerCase();
    this.keys.add(k);
    if (k === 'escape') {
      if (gv.mode.kind !== 'normal') gv.setMode({ kind: 'normal' });
      else if (gv.view.selected.size) gv.select([]);
      else gv.togglePause();
      return;
    }
    if (k === 'p' || k === 'f10') return gv.togglePause();
    if (gv.paused) return;
    if (/^[1-9]$/.test(k)) {
      const n = Number(k);
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        gv.groups.set(n, [...gv.view.selected]);
        gv.hud.toast(`Groupe ${n} assigné`);
      } else {
        const ids = (gv.groups.get(n) ?? []).filter((id) => gv.game.world.units.some((u) => u.id === id) || gv.game.world.buildings.some((b) => b.id === id));
        const again = ids.length > 0 && ids.every((id) => gv.view.selected.has(id)) && ids.length === gv.view.selected.size;
        gv.select(ids);
        if (again) this.centerSelection();
      }
      return;
    }
    if (k === ' ') {
      e.preventDefault();
      this.centerSelection();
      return;
    }
    if (k === '.' || k === 'i') return gv.selectIdleWorker();
    if (k === 'q' && e.shiftKey) return gv.selectArmy();
    const units = gv.selectedUnits();
    if (units.length && !e.ctrlKey) {
      if (k === 's') {
        commandStop(gv.game.world, 0, units.map((u) => u.id));
        return;
      }
      if (k === 'h') {
        commandStop(gv.game.world, 0, units.map((u) => u.id), true);
        return;
      }
    }
    gv.hud.hotkey(k);
  };

  centerSelection(): void {
    const ents = this.gv.selectedEntities();
    if (ents.length === 0) return;
    let x = 0;
    let y = 0;
    for (const e of ents) {
      const c = center(e);
      x += c.x;
      y += c.y;
    }
    this.gv.cam.centerOn(x / ents.length, y / ents.length);
  }

  update(dt: number): void {
    const speed = 900 * dt;
    let dx = 0;
    let dy = 0;
    if (this.keys.has('arrowleft')) dx -= speed;
    if (this.keys.has('arrowright')) dx += speed;
    if (this.keys.has('arrowup')) dy -= speed;
    if (this.keys.has('arrowdown')) dy += speed;
    if (this.gv.settings.edgeScroll && this.mouse.inside && !this.mouseDown && document.hasFocus()) {
      const m = 10;
      if (this.mouse.x < m) dx -= speed;
      if (this.mouse.x > this.gv.cam.viewW - m) dx += speed;
      if (this.mouse.y < m) dy -= speed;
      if (this.mouse.y > this.gv.cam.viewH - m) dy += speed;
    }
    if (dx || dy) this.gv.cam.pan(dx, dy);
  }
}
