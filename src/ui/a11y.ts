/** Aides d'accessibilité clavier : focus initial, piège de focus des fenêtres. */

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Éléments atteignables au clavier dans un conteneur (visibles uniquement). */
export function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((e) => e.getClientRects().length > 0);
}

/**
 * Place le focus sur le premier élément marqué `data-autofocus`, sinon le premier
 * élément atteignable. Le défilement est évité (écrans de menu centrés).
 */
export function focusFirst(root: HTMLElement): void {
  const preferred = root.querySelector<HTMLElement>('[data-autofocus]');
  const target = preferred && preferred.getClientRects().length > 0 ? preferred : focusables(root)[0];
  target?.focus({ preventScroll: true });
}

/** Garde Tab / Maj+Tab à l'intérieur de `root` (fenêtre modale). Renvoie true si l'appui a été traité. */
export function trapTab(root: HTMLElement, e: KeyboardEvent): boolean {
  if (e.key !== 'Tab') return false;
  const items = focusables(root);
  if (items.length === 0) return false;
  const first = items[0] as HTMLElement;
  const last = items[items.length - 1] as HTMLElement;
  const active = document.activeElement;
  const inside = active instanceof HTMLElement && root.contains(active);
  if (e.shiftKey && (active === first || !inside)) {
    e.preventDefault();
    last.focus();
    return true;
  }
  if (!e.shiftKey && (active === last || !inside)) {
    e.preventDefault();
    first.focus();
    return true;
  }
  return false;
}

/** Vrai si l'appui vise un contrôle de formulaire qui gère lui-même Espace / Entrée. */
export function activatesFocused(e: KeyboardEvent): boolean {
  if (e.key !== ' ' && e.key !== 'Enter') return false;
  const t = e.target;
  return t instanceof HTMLButtonElement || t instanceof HTMLInputElement;
}
