import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TEAM } from '../src/render/palette';
import { contrast, deltaE, hex, simulate, type Deficiency, type Rgb } from './support/vision';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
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

const NIGHT = token('night');
const PANEL = over([28, 21, 32], 0.92, NIGHT);
const PARCH_DARK = hex('#E2CB9A'); // bas du parchemin, sa teinte la plus sombre
const STAT = over([122, 82, 48], 0.14, PARCH_DARK);
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('textes clairs sur la nuit et sur les panneaux du jeu', () => {
    for (const bg of [NIGHT, PANEL]) for (const fg of ['ink', 'muted', 'gold'] as const) expect(contrast(token(fg), bg), fg).toBeGreaterThanOrEqual(4.5);
  });
  it('brun sur parchemin crème, jamais noir sur blanc', () => {
    for (const sel of ['.subtitle', '.results-screen.win .result-title', '.results-screen.lose .result-title', '.scroll-card h2', '.scroll-card h3']) {
      expect(contrast(colorOf(sel), PARCH_DARK), sel).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(token('parch-ink'), PARCH_DARK)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorOf('.stat span'), STAT)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorOf('.big-stars'), PARCH_DARK)).toBeGreaterThanOrEqual(4.5);
    expect(css).not.toMatch(/--parch:\s*#fff(fff)?\b/i);
    expect(css).not.toMatch(/--parch-ink:\s*#000(000)?\b/i);
  });
  it('texte du bouton d’action lisible sur tout son dégradé doré', () => {
    for (const end of ['#F6C760', '#C98625']) expect(contrast(colorOf('.btn.primary'), hex(end)), end).toBeGreaterThanOrEqual(4.5);
  });
});

describe('palette : daltonisme (ΔE ≥ 10 en protanopie, deutéranopie et tritanopie)', () => {
  it('la Ligue de l’Ambre et la Cour du Givre restent distinctes', () => {
    for (const d of DEFICIENCIES) expect(deltaE(simulate(hex(TEAM[0].main), d), simulate(hex(TEAM[1].main), d)), d).toBeGreaterThanOrEqual(10);
  });
  it('emplacement permis / refusé et mission faite / ouverte restent distincts', () => {
    for (const d of DEFICIENCIES) {
      expect(deltaE(simulate(token('ok'), d), simulate(token('bad'), d)), `ok/bad ${d}`).toBeGreaterThanOrEqual(10);
      expect(deltaE(simulate(hex('#6FAE4E'), d), simulate(hex('#E9A23B'), d)), `missions ${d}`).toBeGreaterThanOrEqual(10);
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
