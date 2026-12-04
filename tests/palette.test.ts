import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TEAM } from '../src/render/palette';
import { contrast, deltaE, hex, simulate, type Deficiency, type Rgb } from './support/vision';

/** Toutes les feuilles de l'habillage (src/styles/), lues comme un seul texte. */
const css = readdirSync(new URL('../src/styles/', import.meta.url)).filter((f) => f.endsWith('.css')).sort().map((f) => readFileSync(new URL(`../src/styles/${f}`, import.meta.url), 'utf8')).join('\n');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1] as string);
};
/** Couleur du texte d'une règle CSS (première déclaration `color:` de la règle). */
const colorOf = (selector: string): Rgb => {
  const i = css.indexOf(`${selector} {`);
  if (i < 0) throw new Error(`règle introuvable : ${selector}`);
  const m = /[^-]color:\s*(#[0-9a-fA-F]{6})/.exec(css.slice(i, css.indexOf('}', i)));
  if (!m) throw new Error(`couleur introuvable : ${selector}`);
  return hex(m[1] as string);
};
/** Couleur translucide posée sur un fond opaque. */
const over = (c: Rgb, a: number, bg: Rgb): Rgb => c.map((v, k) => Math.round(v * a + bg[k]! * (1 - a))) as Rgb;

const FER_NUIT = token('fer-nuit');
const FER = token('fer');
const VELIN = token('velin');
const VELIN_OMBRE = token('velin-ombre'); // la teinte la plus sombre du papier
const CIRE = token('cire');
const STAT = over([43, 38, 34], 0.08, VELIN_OMBRE);
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('la planche : laiton, cire, vélin et fer sont bien les quatre teintes de l’habillage', () => {
    expect(css).toMatch(/--laiton:\s*#C98A2B/);
    expect(css).toMatch(/--cire:\s*#6B1F26/);
    expect(css).toMatch(/--velin:\s*#E9DCC0/);
    expect(css).toMatch(/--fer:\s*#3D4044/);
  });
  it('encre sur le vélin, jusque dans sa teinte la plus sombre', () => {
    for (const bg of [VELIN, VELIN_OMBRE]) for (const fg of ['encre', 'encre-2', 'cire', 'ok', 'bad'] as const) expect(contrast(token(fg), bg), fg).toBeGreaterThanOrEqual(4.5);
    for (const sel of ['.subtitle', '.results-screen.win .result-title', '.results-screen.lose .result-title', '.scroll-card h2', '.scroll-card h3']) {
      expect(contrast(colorOf(sel), VELIN_OMBRE), sel).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(colorOf('.stat span'), STAT)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorOf('.big-stars'), VELIN_OMBRE)).toBeGreaterThanOrEqual(4.5);
  });
  it('vélin sur le fer (dépêches, en-têtes) et sur la cire (fanion de consigne, boutons d’effacement)', () => {
    for (const bg of [FER_NUIT, FER, CIRE, token('cire-claire')]) for (const fg of ['velin', 'velin-clair'] as const) expect(contrast(token(fg), bg), fg).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('laiton-clair'), FER_NUIT)).toBeGreaterThanOrEqual(4.5);
  });
  it('jamais noir sur blanc : le papier reste crème, l’encre reste brune', () => {
    expect(css).not.toMatch(/--velin(-clair)?:\s*#fff(fff)?\b/i);
    expect(css).not.toMatch(/--encre:\s*#000(000)?\b/i);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 en protanopie, deutéranopie et tritanopie)', () => {
  it('la Ligue de l’Ambre et la Cour du Givre restent distinctes', () => {
    for (const d of DEFICIENCIES) expect(deltaE(simulate(hex(TEAM[0].main), d), simulate(hex(TEAM[1].main), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('emplacement permis / refusé et mission faite / ouverte restent distincts', () => {
    for (const d of DEFICIENCIES) {
      expect(deltaE(simulate(token('ok'), d), simulate(token('bad'), d)), `ok/bad ${d}`).toBeGreaterThanOrEqual(10);
      // mission gagnée (sceau de cire) / mission ouverte (pion de laiton)
      expect(deltaE(simulate(token('cire'), d), simulate(token('laiton'), d)), `missions ${d}`).toBeGreaterThanOrEqual(10);
    }
  });
  it('jamais la couleur seule : croix, point d’exclamation, rature, étoiles, ✗', () => {
    const overlays = readFileSync(new URL('../src/render/overlays.ts', import.meta.url), 'utf8');
    expect(overlays).toMatch(/if \(!gh\.ok\) \{[^}]*lineTo/);
    expect(css).toContain(".res b.full::after { content: ' !'; }");
    expect(css).toMatch(/\.obj\.done \{[^}]*line-through/);
    const screens = readFileSync(new URL('../src/ui/screens.ts', import.meta.url), 'utf8');
    expect(screens).toContain("'★'.repeat(rec.stars)");
    expect(screens).toContain('`✗ ${performanceLine(g)}`');
  });
});
