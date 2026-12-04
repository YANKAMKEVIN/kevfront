import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { setText, setWidth } from '../src/ui/dom';
import { bordRoussi, morsures, romain } from '../src/ui/roussi';

const dir = new URL('../src/styles/', import.meta.url);
const sheets = readdirSync(dir).filter((f) => f.endsWith('.css')).sort();
const css = sheets.map((f) => readFileSync(new URL(f, dir), 'utf8')).join('\n');
const src = (path: string): string => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

describe('habillage : bord roussi des feuilles', () => {
  it('même graine, même bord ; graine différente, bord différent', () => {
    expect(bordRoussi(3)).toBe(bordRoussi(3));
    expect(bordRoussi(3)).not.toBe(bordRoussi(4));
  });
  it('un polygone fermé de quatre côtés, dont chaque morsure reste dans la profondeur demandée', () => {
    const poly = bordRoussi(5, 12, 8);
    expect(poly.startsWith('polygon(') && poly.endsWith(')')).toBe(true);
    expect(poly.split(', ')).toHaveLength(48);
    for (const d of morsures(5, 200, 8)) {
      expect(d).toBeGreaterThanOrEqual(0);
      expect(d).toBeLessThanOrEqual(8);
    }
    // le feu ronge vraiment : le bord n'est pas une ligne droite
    expect(new Set(morsures(5, 40, 8)).size).toBeGreaterThan(10);
    for (const px of poly.match(/-?[\d.]+px/g) ?? []) expect(Math.abs(parseFloat(px))).toBeLessThanOrEqual(8);
    for (const pc of poly.match(/-?[\d.]+%/g) ?? []) expect(parseFloat(pc)).toBeLessThanOrEqual(100);
  });
  it('au moins trois dentelures par côté, même si on en demande moins', () => {
    expect(bordRoussi(1, 0).split(', ')).toHaveLength(12);
  });
  it('chiffres romains des sceaux', () => {
    expect([1, 2, 3, 4, 5, 6, 9, 14, 39].map(romain)).toEqual(['I', 'II', 'III', 'IV', 'V', 'VI', 'IX', 'XIV', 'XXXIX']);
    expect(romain(0)).toBe('0');
    expect(romain(40)).toBe('40');
  });
});

describe('habillage : police, vocabulaire et composants', () => {
  it('Marcellus SC est embarquée avec sa licence, sans appel à un CDN', () => {
    const font = 'src/fonts/marcellus-sc-latin-400.woff2';
    expect(existsSync(font)).toBe(true);
    expect(statSync(font).size).toBeLessThan(40 * 1024);
    expect(src('src/fonts/OFL-MarcellusSC.txt')).toContain('SIL Open Font License');
    expect(css).toContain("url('../fonts/marcellus-sc-latin-400.woff2')");
    expect(css + src('index.html') + src('src/main.ts')).not.toMatch(/fonts\.(googleapis|gstatic)\.com|https?:\/\/[^"')\s]*\.(woff2?|ttf)/);
    expect(css + src('src/main.ts')).not.toContain('Cinzel');
  });
  it('le verbe du jeu : on décachette un ordre, on se met en marche, on fait halte', () => {
    const screens = src('src/ui/screens.ts');
    expect(screens).toContain("hero('Décacheter'");
    expect(screens).toContain("'En marche !'");
    expect(src('src/ui/hud.ts')).toContain("text: 'Halte'");
    expect(screens + src('src/ui/hud.ts')).not.toMatch(/'Jouer'|'Lancer la mission'/);
  });
  it('aucun composant du moule A : ni bouton doré arrondi, ni pastille, ni filtre coûteux', () => {
    expect(css).not.toMatch(/#F6C760|#C98625/i);
    expect(css).not.toMatch(/backdrop-filter|filter:\s*(blur|drop-shadow|brightness|saturate|grayscale)/);
    const radius = (sel: string): string => (new RegExp(`\\n${sel.replace(/[.]/g, '\\.')} \\{[^}]*`).exec(css)?.[0].match(/border-radius:\s*([^;]+)/)?.[1] ?? '0').trim();
    for (const sel of ['.btn', '.map-card', '.segmented']) expect(parseFloat(radius(sel)), sel).toBeLessThanOrEqual(3);
    for (const sel of ['.res', '.toast', '.guide-bulle', '.objectives', '.sel-panel', '.cmd-card']) expect(radius(sel), sel).toBe('0');
  });
  it('cibles tactiles : 48 px pour les ordres, 44 px au moins pour les annotations et les pions', () => {
    const min = (sel: string): number => Number(new RegExp(`\\n${sel.replace(/[.]/g, '\\.')} \\{[^}]*min-height:\\s*(\\d+)px`).exec(css)?.[1] ?? 0);
    expect(min('.btn')).toBeGreaterThanOrEqual(48);
    expect(min('.hero')).toBeGreaterThanOrEqual(60);
    for (const sel of ['.btn.small', '.btn.discret', '.toggle', '.segmented button']) expect(min(sel), sel).toBeGreaterThanOrEqual(44);
  });
  it('animations sur transform et opacity seulement, toutes coupées en mouvement réduit', () => {
    for (const [, name, body] of css.matchAll(/@keyframes ([\w-]+) \{((?:[^{}]*\{[^}]*\})+)\s*\}/g)) {
      const props = [...(body as string).matchAll(/\{([^}]*)\}/g)].flatMap((m) => (m[1] as string).split(';').map((d) => d.split(':')[0]?.trim()).filter(Boolean));
      for (const prop of props) expect(['transform', 'opacity'], `@keyframes ${name}`).toContain(prop);
    }
    const reduced = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{((?:[^{}]*\{[^}]*\})+)\s*\}/g)].map((m) => m[1]).join('\n');
    for (const sel of ['.art-bg', '.rose-aiguille', '.entree .hero', '.guide-main svg', '.file > [style*="--i"]']) expect(reduced, sel).toContain(sel);
  });
  it('feuilles de style découpées par responsabilité, chacune sous 400 lignes', () => {
    expect(sheets).toEqual(['hud.css', 'jetons.css', 'matiere.css', 'menus.css', 'petits-ecrans.css', 'titre.css']);
    for (const f of sheets) expect(readFileSync(new URL(f, dir), 'utf8').split('\n').length, f).toBeLessThan(400);
  });
});

describe('habillage : coût en bataille (émulateur Android lent)', () => {
  it('les fanions posés au-dessus du canvas ont un bout fendu dessiné, pas un clip-path (masque recomposé à chaque image)', () => {
    const regle = (sel: string): string => new RegExp(`\\n${sel.replace(/[.]/g, '\\.')} \\{[^}]*`).exec(css)?.[0] ?? '';
    for (const sel of ['.toast', '.guide-bulle']) {
      expect(regle(sel), sel).not.toBe('');
      expect(regle(sel), sel).not.toContain('clip-path');
    }
    expect(css).toMatch(/\.toast, \.guide-bulle \{[^}]*--fente[^}]*no-repeat/);
  });
  it('le cercle du premier geste est fixe : aucune animation continue en bataille hormis la main du guide', () => {
    expect(css).not.toMatch(/\.guide-spot[^{]*\{[^}]*animation/);
  });
  it('le filet de la mini-carte est une ombre incrustée, pas un contour qui passe au-dessus de son canvas', () => {
    expect(css).not.toMatch(/\.mini-wrap \{[^}]*outline/);
  });
  it('le HUD n\'écrit un texte ou une jauge que s\'ils changent', () => {
    const n = { textContent: '12', writes: 0 };
    const node = new Proxy(n, { set: (t, k, v) => { if (k === 'textContent') t.writes++; return Reflect.set(t, k, v); } }) as unknown as Node;
    setText(node, '12');
    expect(n.writes).toBe(0);
    setText(node, '13');
    expect(n.writes).toBe(1);
    expect(n.textContent).toBe('13');
    const style = { width: '', writes: 0 };
    const bar = { style: new Proxy(style, { set: (t, k, v) => { if (k === 'width') t.writes++; return Reflect.set(t, k, v); } }) } as unknown as HTMLElement;
    setWidth(bar, 50);
    setWidth(bar, 50.01);
    expect(style.width).toBe('50%');
    expect(style.writes).toBe(1);
    const hud = src('src/ui/hud.ts') + src('src/ui/panel.ts');
    expect(hud).not.toMatch(/\.textContent = |style\.width = /);
  });
});
