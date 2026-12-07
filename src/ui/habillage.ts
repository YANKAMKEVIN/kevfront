import { el } from './dom';
import { bordRoussi } from './roussi';

/**
 * Habillage « carte de campagne et sceaux de cire » : ce que la feuille de style ne peut pas
 * dessiner seule. Les bords roussis sont calculés une fois et posés en variables CSS ; la rose
 * des vents et les signes d'état-major sont de petits SVG en ligne (aucune image, aucun réseau).
 */
export function installHabillage(root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--bord-roussi', bordRoussi(3, 16, 10));
  root.style.setProperty('--bord-roussi-fin', bordRoussi(11, 10, 6));
}

/** Rose des vents du cartouche : seule l'aiguille bouge (le mouvement de repos du jeu). */
export function roseDesVents(): HTMLElement {
  const rayons = [0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => `<path d="M0 ${a % 90 ? -15 : -22}L${a % 90 ? 2.2 : 3.4} 0H${a % 90 ? -2.2 : -3.4}Z" transform="rotate(${a})" class="${a % 90 ? 'rose-petit' : 'rose-grand'}"/>`)
    .join('');
  return el('div', {
    class: 'rose',
    attrs: { 'aria-hidden': 'true' },
    html: `<svg viewBox="-32 -32 64 64" width="64" height="64"><circle r="27" class="rose-cercle"/><circle r="23.5" class="rose-cercle fin"/>${rayons}<g class="rose-aiguille"><path d="M0 -25L4 0H-4Z" class="rose-nord"/><path d="M0 25L4 0H-4Z" class="rose-sud"/><circle r="2.2" class="rose-axe"/></g></svg><span>N</span>`,
  });
}

/** Sceau de cire en relief, frappé d'un signe (chiffre romain d'un ordre, étoile d'une reprise). */
export function sceau(signe: string): HTMLElement {
  return el('span', { class: 'sceau', text: signe, attrs: { 'aria-hidden': 'true' } });
}

export type Arme = 'infanterie' | 'cavalerie' | 'genie' | 'etat-major';

/** Signe conventionnel d'une unité sur une carte d'état-major (cadre barré selon l'arme). */
export function signeArme(arme: Arme): HTMLElement {
  const trait: Record<Arme, string> = {
    infanterie: '<path d="M1 1L23 15M23 1L1 15"/>',
    cavalerie: '<path d="M1 15L23 1"/>',
    genie: '<path d="M5 11V6H19V11M12 6V11"/>',
    'etat-major': '<path d="M1 6H23"/><path d="M5 9.5H19" stroke-dasharray="2 2"/>',
  };
  return el('span', { class: 'signe', attrs: { 'aria-hidden': 'true' }, html: `<svg viewBox="0 0 24 16" width="24" height="16"><rect x="1" y="1" width="22" height="14"/>${trait[arme]}</svg>` });
}
