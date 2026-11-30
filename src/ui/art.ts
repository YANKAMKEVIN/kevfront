/** Illustrations peintes (générées hors ligne, voir tools/art) servies depuis public/art. */
export const ART_IDS = ['titre', 'carte', 'm1', 'm2', 'm3', 'm4', 'm5', 'm6'] as const;
export type ArtId = (typeof ART_IDS)[number];

export function isArtId(id: string): id is ArtId {
  return (ART_IDS as readonly string[]).includes(id);
}

/** URL relative à la base du site (fonctionne en local comme sur GitHub Pages). */
export function artUrl(id: ArtId): string {
  return `${import.meta.env.BASE_URL}art/${id}.webp`;
}

/** Précharge une illustration pour éviter un flash à l'ouverture de l'écran. */
export function preloadArt(ids: readonly ArtId[]): void {
  if (typeof Image === 'undefined') return;
  for (const id of ids) {
    const img = new Image();
    img.decoding = 'async';
    img.src = artUrl(id);
  }
}

/** Nombre d'illustrations que le navigateur sait décoder (vérifié dans l'appli iOS : WebKit doit toutes les lire). */
export async function decodableArt(ids: readonly ArtId[] = ART_IDS): Promise<number> {
  const ok = await Promise.all(ids.map((id) => {
    const img = new Image();
    img.src = artUrl(id);
    return img.decode().then(() => true, () => false);
  }));
  return ok.filter(Boolean).length;
}
