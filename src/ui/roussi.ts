/**
 * Bord roussi d'une feuille de carte : un polygone CSS (`clip-path`) dont le contour mord
 * dans le papier de façon irrégulière, comme un vélin passé trop près du feu. Fonction pure
 * et déterministe (même graine = même bord) : calculée une fois au démarrage, jamais par image.
 */

/** Suite pseudo-aléatoire de Lehmer, entre 0 et 1 (pas de Math.random : le bord ne change pas d'un lancement à l'autre). */
function suite(graine: number): () => number {
  let s = (Math.abs(Math.floor(graine)) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const arrondi = (v: number): number => Math.round(v * 10) / 10;

/** Morsures (en px) le long d'un côté : petites dentelures, et de loin en loin une brûlure plus profonde. */
export function morsures(graine: number, points: number, profondeur: number): number[] {
  const r = suite(graine);
  const out: number[] = [];
  let prev = r() * profondeur * 0.5;
  for (let i = 0; i < points; i++) {
    const brulure = r() < 0.14 ? profondeur * (0.6 + r() * 0.4) : r() * profondeur * 0.45;
    // lissage : pas de dent de scie, le feu ronge en courbes
    prev = prev * 0.35 + brulure * 0.65;
    out.push(arrondi(prev));
  }
  return out;
}

/**
 * Polygone `clip-path` d'une feuille aux bords roussis. Les positions le long des côtés sont en
 * pourcentage, les morsures en pixels : le bord garde la même finesse quelle que soit la taille.
 * @param graine     variante du bord
 * @param points     dentelures par côté (au moins 3)
 * @param profondeur morsure la plus profonde, en px
 */
export function bordRoussi(graine: number, points = 14, profondeur = 6): string {
  const n = Math.max(3, Math.floor(points));
  const cotes = [0, 1, 2, 3].map((k) => morsures(graine * 7 + k * 101 + 1, n, profondeur));
  const pts: string[] = [];
  const pas = 100 / n;
  for (let k = 0; k < 4; k++) {
    for (let i = 0; i < n; i++) {
      const t = arrondi(i * pas + (i === 0 ? 0 : pas * 0.3));
      const d = (cotes[k] as number[])[i] as number;
      // le coin (i = 0) recule sur ses deux côtés : il est brûlé en arrondi
      const coin = i === 0 ? arrondi(profondeur * 0.9) : 0;
      if (k === 0) pts.push(`${coin ? `${coin}px` : `${t}%`} ${d}px`);
      else if (k === 1) pts.push(`calc(100% - ${d}px) ${coin ? `${coin}px` : `${t}%`}`);
      else if (k === 2) pts.push(`${coin ? `calc(100% - ${coin}px)` : `${arrondi(100 - t)}%`} calc(100% - ${d}px)`);
      else pts.push(`${d}px ${coin ? `calc(100% - ${coin}px)` : `${arrondi(100 - t)}%`}`);
    }
  }
  return `polygon(${pts.join(', ')})`;
}

/** Chiffres romains des sceaux (ordres de mission I à VI ; au-delà, le nombre tel quel). */
export function romain(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 39) return String(n);
  const dizaines = ['', 'X', 'XX', 'XXX'][Math.floor(n / 10)] as string;
  const unites = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'][n % 10] as string;
  return dizaines + unites;
}
