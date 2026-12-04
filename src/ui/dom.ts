/** Petit utilitaire de création d'éléments DOM. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: { class?: string; text?: string; html?: string; testid?: string; title?: string; onclick?: (e: MouseEvent) => void; attrs?: Record<string, string> } = {},
  children: Array<Node | string | null | false> = [],
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.class) e.className = props.class;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.html !== undefined) e.innerHTML = props.html;
  if (props.testid) e.dataset.testid = props.testid;
  if (props.title) e.title = props.title;
  const onclick = props.onclick;
  if (onclick) e.addEventListener('click', (ev) => onclick(ev as MouseEvent));
  if (props.attrs) for (const [k, v] of Object.entries(props.attrs)) e.setAttribute(k, v);
  for (const c of children) if (c) e.append(c);
  return e;
}

export function clear(node: HTMLElement): void {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function fmtTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Texte d'un élément du HUD, écrit seulement s'il change : réécrire le même texte remplace
 * quand même le nœud et fait repeindre la zone (au-dessus du canvas de jeu, à chaque mise à jour).
 */
export function setText(node: Node, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}

/** Largeur d'une jauge en pourcentage, écrite seulement si elle change (même raison). */
export function setWidth(node: HTMLElement, pct: number): void {
  const w = `${Math.round(pct * 10) / 10}%`;
  if (node.style.width !== w) node.style.width = w;
}
