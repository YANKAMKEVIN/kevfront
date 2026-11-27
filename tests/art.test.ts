import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_IDS, artUrl, isArtId } from '../src/ui/art';
import { MISSIONS } from '../src/data/missions';

describe('illustrations', () => {
  it('chaque mission a son illustration de briefing', () => {
    for (const m of MISSIONS) expect(isArtId(m.id)).toBe(true);
  });

  it('les fichiers existent et restent légers pour le mobile', () => {
    for (const id of ART_IDS) {
      const path = `public/art/${id}.webp`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(450 * 1024);
    }
  });

  it("les URL sont relatives à la base du site", () => {
    expect(artUrl('titre').endsWith('art/titre.webp')).toBe(true);
    expect(isArtId('inconnu')).toBe(false);
  });
});
