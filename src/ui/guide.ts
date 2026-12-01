import { emptyStep, guideFinished, guideStep, guideText, type GuideKind } from '../core/guide';
import { el } from './dom';
import type { GameView } from './gameview';

/** Main fantôme (index pointé vers le haut, bout du doigt en 29,7), dessinée dans une boîte de 64 × 64. */
const HAND_PATH =
  'M24 30V12a5 5 0 0110 0v14l12.6 3.2A6 6 0 0151 35.6L49 50a8 8 0 01-8 7H30.5a8 8 0 01-6.4-3.2L13.6 39.7a4.4 4.4 0 016.8-5.5L24 38z';
const HAND_SIZE = 64;
const TIP_X = 29;
const TIP_Y = 7;

/**
 * Premier geste guidé, posé entre la carte et l'interface : la carte s'assombrit sauf un
 * halo sur la cible, une main fantôme la désigne et une bulle dit quoi faire. Rien ne capte
 * le toucher (pointer-events: none) : toucher « à travers » la main agit sur la carte.
 */
export class GuideOverlay {
  readonly root = el('div', { class: 'guide', testid: 'guide' });
  private spot = el('div', { class: 'guide-spot' });
  private hand = el('div', { class: 'guide-main', testid: 'main-guide', html: `<svg viewBox="0 0 ${HAND_SIZE} ${HAND_SIZE}" width="${HAND_SIZE}" height="${HAND_SIZE}" aria-hidden="true"><path d="${HAND_PATH}"/></svg>` });
  private bubble = el('div', { class: 'guide-bulle', testid: 'consigne-guide', attrs: { role: 'status' } });
  private step = emptyStep();
  private pt = { x: 0, y: 0 };
  private kind: GuideKind = 'aucun';
  private lastX = NaN;
  private lastY = NaN;
  private lastR = 0;
  private done = false;
  private readonly touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  constructor(private gv: GameView, private onDone: () => void) {
    this.root.append(this.spot, this.hand, this.bubble);
    gv.root.append(this.root);
  }

  get active(): boolean {
    return !this.done;
  }

  /** À chaque image : suit la cible (la caméra et les unités bougent), sans allocation. */
  update(): void {
    if (this.done) return;
    const w = this.gv.game.world;
    // En mode construction ou attaque, le joueur fait autre chose : la main s'efface sans s'arrêter.
    const kind = this.gv.mode.kind === 'normal' ? guideStep(w, this.gv.view.selected, this.step) : 'aucun';
    if (kind === 'aucun' && guideFinished(w)) {
      this.finish();
      return;
    }
    if (kind !== this.kind) {
      this.kind = kind;
      this.root.classList.toggle('hidden', kind === 'aucun');
      this.root.dataset.etape = kind;
      this.bubble.textContent = guideText(kind, this.touch);
    }
    if (kind === 'aucun') return;
    const cam = this.gv.cam;
    const p = cam.toScreenInto(this.step.x, this.step.y, this.pt);
    const r = this.radius();
    if (Math.abs(p.x - this.lastX) < 0.5 && Math.abs(p.y - this.lastY) < 0.5 && r === this.lastR) return;
    this.lastX = p.x;
    this.lastY = p.y;
    this.lastR = r;
    this.spot.style.transform = `translate3d(${p.x - r}px, ${p.y - r}px, 0)`;
    this.spot.style.width = this.spot.style.height = `${2 * r}px`;
    // Le bout de l'index touche le centre de la cible ; la bulle se tient au-dessus du halo.
    this.hand.style.transform = `translate3d(${p.x - TIP_X}px, ${p.y - TIP_Y}px, 0)`;
    const half = Math.min(150, cam.viewW / 2 - 8);
    const bx = Math.max(8 + half, Math.min(cam.viewW - 8 - half, p.x));
    this.bubble.style.transform = `translate3d(calc(${bx}px - 50%), calc(${p.y - r - 12}px - 100%), 0)`;
  }

  /** Rayon du halo : un ouvrier, ou un gisement de 2 × 2 cases. */
  private radius(): number {
    return Math.max(34, (this.kind === 'ambre' ? 1.4 : 0.8) * this.gv.cam.scale);
  }

  /**
   * Cadrage de départ (une seule fois, avant la première image) : la caméra ne bouge plus
   * jamais d'elle-même ensuite. L'ambre le plus proche des ouvriers se tient un peu au-dessus
   * du milieu de l'écran : il reste visible quand le panneau de l'ouvrier choisi s'ouvre en bas.
   */
  frame(): void {
    const w = this.gv.game.world;
    const cam = this.gv.cam;
    const u = w.units.find((x) => x.team === 0 && x.type === 'ouvrier');
    if (!u || guideStep(w, new Set([u.id]), this.step) !== 'ambre') return;
    // Hauteur du panneau de sélection une fois l'ouvrier choisi : grande sur un téléphone debout.
    const panel = cam.viewH > cam.viewW ? cam.viewH * 0.42 : 150;
    const y = cam.toScreenInto(this.step.x, this.step.y, this.pt).y;
    if (y + 1.4 * cam.scale < cam.viewH - panel && y > 140) return;
    cam.centerOn(cam.x, this.step.y + (cam.viewH * 0.02) / cam.scale);
  }

  /** Premier geste fait : la main s'efface et ne reviendra plus. */
  finish(): void {
    if (this.done) return;
    this.done = true;
    this.root.remove();
    this.onDone();
  }
}
