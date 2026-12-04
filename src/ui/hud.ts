import { audio } from '../audio/sfx';
import { popCap, popUsed } from '../core/world';
import { mission } from '../core/game';
import { focusFirst, trapTab } from './a11y';
import { clear, el, fmtTime } from './dom';
import type { GameView } from './gameview';
import { resIcon } from './icons';
import { SelectionPanel } from './panel';

/** Interface de jeu : ressources, objectifs, mini-carte, sélection et commandes. */
export class Hud {
  readonly root = el('div', { class: 'hud' });
  readonly minimap = el('canvas', { class: 'minimap', testid: 'minimap' });
  private ambre = el('b', { testid: 'res-ambre' });
  private bois = el('b', { testid: 'res-bois' });
  private pop = el('b', { testid: 'res-pop' });
  private clock = el('span', { class: 'clock' });
  private objectives = el('div', { class: 'objectives', testid: 'objectifs' });
  private toasts = el('div', { class: 'toasts' });
  private pause = el('div', { class: 'pause hidden', testid: 'pause', attrs: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-titre' } });
  /** Élément qui avait le focus avant l'ouverture de la pause (rendu à la fermeture). */
  private beforePause: HTMLElement | null = null;
  private boxBtn: HTMLButtonElement;
  private panel: SelectionPanel;
  private timer = 0;
  private objSig = '';

  constructor(private gv: GameView) {
    this.panel = new SelectionPanel(gv);
    this.minimap.width = 176;
    this.minimap.height = 176;
    const top = el('div', { class: 'topbar' }, [
      // État des magasins : une bande de vélin, une colonne par ressource.
      el('div', { class: 'intendance', testid: 'intendance' }, [
        el('div', { class: 'res' }, [el('img', { attrs: { src: resIcon('ambre'), alt: 'Ambre' } }), this.ambre]),
        el('div', { class: 'res' }, [el('img', { attrs: { src: resIcon('bois'), alt: 'Bois' } }), this.bois]),
        el('div', { class: 'res' }, [el('img', { attrs: { src: resIcon('pop'), alt: 'Population' } }), this.pop]),
      ]),
      el('div', { class: 'spacer' }),
      this.clock,
      el('button', { class: 'icon-btn', text: '⚑', title: 'Objectifs', testid: 'btn-objectifs', onclick: () => this.objectives.classList.toggle('hidden') }),
      el('button', { class: 'icon-btn', text: 'Ⅱ', title: 'Pause (Échap)', testid: 'btn-pause', onclick: () => gv.togglePause(true) }),
    ]);
    this.boxBtn = el('button', { class: 'quick', title: 'Mode sélection (glisser pour encadrer)', testid: 'btn-cadre', html: '<span>⬚</span>' });
    this.boxBtn.addEventListener('click', () => {
      gv.controls.boxMode = !gv.controls.boxMode;
      this.boxBtn.classList.toggle('on', gv.controls.boxMode);
      audio.play('clic');
    });
    const quick = el('div', { class: 'quickbar' }, [
      el('button', { class: 'quick', title: 'Toute l’armée (Maj+Q)', testid: 'btn-armee', html: '<span>⚔</span>', onclick: () => gv.selectArmy() }),
      el('button', { class: 'quick', title: 'Ouvrier inactif (I)', testid: 'btn-inactif', html: '<span>⚒</span>', onclick: () => gv.selectIdleWorker() }),
      this.boxBtn,
    ]);
    const bottom = el('div', { class: 'bottombar' }, [el('div', { class: 'mini-wrap' }, [this.minimap]), this.panel.panel, this.panel.card]);
    this.root.append(top, this.objectives, quick, this.toasts, bottom, this.pause);
    gv.root.append(this.root);
    this.bindMinimap();
    this.buildPause();
    this.refresh();
    const m = mission(gv.game);
    // Le premier geste guidé montre déjà quoi faire : pas de bulle d'astuce par-dessus.
    if (m && !gv.guide) window.setTimeout(() => this.toast(m.hint, 'astuce'), 900);
  }

  private bindMinimap(): void {
    const toWorld = (e: PointerEvent): { x: number; y: number } => {
      const r = this.minimap.getBoundingClientRect();
      const w = this.gv.game.world.map;
      return { x: ((e.clientX - r.left) / r.width) * w.w, y: ((e.clientY - r.top) / r.height) * w.h };
    };
    let dragging = false;
    this.minimap.addEventListener('contextmenu', (e) => e.preventDefault());
    this.minimap.addEventListener('pointerdown', (e) => {
      audio.unlock();
      const p = toWorld(e);
      if (e.button === 2) {
        const s = this.gv.cam.toScreen(p.x, p.y);
        this.gv.commandAt(s.x, s.y);
        return;
      }
      dragging = true;
      this.minimap.setPointerCapture(e.pointerId);
      this.gv.cam.centerOn(p.x, p.y);
    });
    this.minimap.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const p = toWorld(e);
      this.gv.cam.centerOn(p.x, p.y);
    });
    this.minimap.addEventListener('pointerup', () => (dragging = false));
  }

  private buildPause(): void {
    const gv = this.gv;
    const speedBtn = el('button', { class: 'btn', testid: 'vitesse' });
    const label = (): void => {
      speedBtn.textContent = `Vitesse : ×${gv.speed}`;
    };
    label();
    speedBtn.addEventListener('click', () => {
      gv.speed = gv.speed === 1 ? 1.5 : gv.speed === 1.5 ? 2 : 1;
      gv.settings.speed = gv.speed as 1 | 1.5 | 2;
      label();
    });
    this.pause.append(
      el('div', { class: 'pause-box feuille fine' }, [
        el('h2', { text: 'Halte', attrs: { id: 'pause-titre' } }),
        el('p', { class: 'muted', text: gv.missionTitle() }),
        el('button', { class: 'btn primary', text: 'Reprendre la marche', testid: 'reprendre', onclick: () => gv.togglePause(false) }),
        speedBtn,
        el('button', { class: 'btn', text: 'Sauvegarder et quitter', testid: 'quitter', onclick: () => gv.quitToMenu() }),
        el('div', { class: 'help', html: '<b>Souris</b> : clic gauche sélectionner · glisser encadrer · clic droit ordonner · molette zoom<br><b>Clavier</b> : A attaquer · S stop · H tenir · I ouvrier inactif · Ctrl+1-9 groupes · Espace centrer<br><b>Tactile</b> : toucher sélectionner puis ordonner · glisser déplacer la vue · appui long ou ⬚ encadrer · pincer zoomer' }),
      ]),
    );
  }

  showPause(on: boolean): void {
    const wasOpen = !this.pause.classList.contains('hidden');
    this.pause.classList.toggle('hidden', !on);
    if (on && !wasOpen) {
      // Le focus entre dans la fenêtre : Entrée reprend la partie, Tab reste dedans.
      const a = document.activeElement;
      this.beforePause = a instanceof HTMLElement && a !== document.body ? a : null;
      focusFirst(this.pause);
    } else if (!on && wasOpen) {
      const back = this.beforePause;
      this.beforePause = null;
      if (back && back.isConnected) back.focus({ preventScroll: true });
      else if (this.pause.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    }
  }

  /** Piège Tab dans la fenêtre de pause ouverte. */
  trapPause(e: KeyboardEvent): boolean {
    return trapTab(this.pause, e);
  }

  refresh(): void {
    this.panel.update(true);
  }

  hotkey(k: string): void {
    this.panel.hotkey(k);
  }

  toast(text: string, kind: 'info' | 'alerte' | 'erreur' | 'astuce' = 'info', at?: { x: number; y: number }): void {
    const t = el('div', { class: `toast ${kind}`, text });
    if (at) {
      t.classList.add('clickable');
      t.addEventListener('click', () => this.gv.cam.centerOn(at.x, at.y));
    }
    this.toasts.append(t);
    while (this.toasts.children.length > 4) this.toasts.firstChild?.remove();
    window.setTimeout(() => t.classList.add('out'), kind === 'astuce' ? 7000 : 2600);
    window.setTimeout(() => t.remove(), kind === 'astuce' ? 7600 : 3200);
  }

  update(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.12;
    const w = this.gv.game.world;
    const p = w.players[0];
    this.ambre.textContent = String(Math.floor(p.stock.ambre));
    this.bois.textContent = String(Math.floor(p.stock.bois));
    const used = popUsed(w, 0);
    const cap = popCap(w, 0);
    this.pop.textContent = `${used}/${cap}`;
    this.pop.classList.toggle('full', used >= cap);
    const survive = this.gv.game.objectives.find((o) => o.kind === 'survivre');
    this.clock.textContent = survive && survive.kind === 'survivre' ? `⏳ ${fmtTime(survive.seconds - this.gv.elapsed())}` : fmtTime(this.gv.elapsed());
    const objs = this.gv.objectivesText();
    const sig = objs.map((o) => (o.done ? 1 : 0)).join('');
    if (sig !== this.objSig) {
      if (this.objSig && sig.split('1').length > this.objSig.split('1').length) {
        audio.play('construit');
        this.toast('Objectif accompli !', 'astuce');
      }
      this.objSig = sig;
      clear(this.objectives);
      this.objectives.append(el('div', { class: 'obj-title', text: this.gv.missionTitle() }));
      for (const o of objs) this.objectives.append(el('div', { class: `obj${o.done ? ' done' : ''}`, text: `${o.done ? '✔' : '○'} ${o.label}` }));
    }
    this.panel.update();
  }
}
