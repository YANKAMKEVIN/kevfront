import { expect, test, type Page } from '@playwright/test';
import { freshStart, kev } from './helpers';

/**
 * Grille tirée du top 10 mobile, mesurée sur le téléphone (Pixel 7, projet « mobile ») :
 * accueil à un seul gros bouton sous le pouce, deux touchers avant de jouer, main fantôme sur
 * un ouvrier puis sur l'ambre (premier geste en moins de 10 s), contrastes, cibles de 44 px,
 * écran de fin qui arrive en file et défaite qui se relance en un toucher.
 */
const lum = (c: number[]): number => {
  const f = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
};
/** Contraste WCAG d'une couleur CSS (rgb ou rgba) posée sur un fond opaque. */
function contrast(css: string, bg: number[]): number {
  const [r, g, b, a = 1] = css.match(/[\d.]+/g)!.map(Number) as [number, number, number, number?];
  const c = [r, g, b].map((v, k) => v * a + bg[k]! * (1 - a));
  const [hi, lo] = [lum(c), lum(bg)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const NIGHT = [18, 14, 26]; // --night, sous les boutons discrets (fond à 78 %)
const PARCH = [226, 203, 154]; // le bas du parchemin, sa teinte la plus sombre
const GOLD_DARK = [201, 134, 37]; // bas du dégradé doré du bouton d'action

async function readable(page: Page, selectors: string[], bg: number[]): Promise<void> {
  for (const sel of selectors) {
    const css = await page.locator(sel).first().evaluate((el) => getComputedStyle(el).color);
    expect(contrast(css, bg), `contraste de « ${sel} »`).toBeGreaterThanOrEqual(4.5);
  }
}

/** Boutons visibles de moins de 44 px. */
const small = (page: Page): Promise<string[]> =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('button:not(:disabled)')]
      .filter((e) => e.getClientRects().length > 0 && !e.closest('.hidden'))
      .filter((e) => e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 44)
      .map((e) => e.dataset.testid ?? e.className),
  );

/** Boîte d'un élément une fois son animation d'entrée finie (deux mesures identiques de suite). */
async function settledBox(page: Page, testid: string): Promise<{ x: number; y: number; width: number; height: number }> {
  const loc = page.getByTestId(testid);
  let prev = '';
  await expect
    .poll(async () => {
      await loc.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished)));
      const b = JSON.stringify(await loc.boundingBox());
      const same = b === prev;
      prev = b;
      return same;
    })
    .toBe(true);
  return (await loc.boundingBox())!;
}

test.describe('grille top 10', () => {
  test.beforeEach(({ browserName: _b }, info) => {
    test.skip(info.project.name !== 'mobile', 'Grille mesurée sur téléphone (projet mobile)');
  });

  test('un gros bouton à l’accueil, deux touchers avant de jouer, premier geste guidé en moins de 10 s', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await freshStart(page);
    const t0 = Date.now();
    const h = page.viewportSize()!.height;

    // Accueil : un seul bouton doré, centré entre 72 et 79 % de la hauteur, d'au moins 240 × 52.
    await expect(page.locator('.title-screen .btn.primary')).toHaveCount(1);
    const hero = page.getByTestId('nouvelle-partie');
    await expect(hero).toHaveClass(/primary/);
    await expect(hero).toContainText('Mission 1');
    const b = await settledBox(page, 'nouvelle-partie');
    expect((b.y + b.height / 2) / h).toBeGreaterThanOrEqual(0.72);
    expect((b.y + b.height / 2) / h).toBeLessThanOrEqual(0.79);
    expect(b.width).toBeGreaterThanOrEqual(240);
    expect(b.height).toBeGreaterThanOrEqual(52);
    expect(await small(page)).toEqual([]);
    await readable(page, ['.btn.discret'], NIGHT);
    await readable(page, ['.hero-label', '.hero-sub'], GOLD_DARK);

    // Deux touchers : le gros bouton, puis « Lancer la mission », à l'écran sans faire défiler.
    let touches = 0;
    await hero.tap();
    touches++;
    const launch = await settledBox(page, 'lancer');
    expect(launch.y + launch.height).toBeLessThanOrEqual(h);
    expect(launch.width).toBeGreaterThanOrEqual(240);
    expect(launch.height).toBeGreaterThanOrEqual(52);
    expect(await small(page)).toEqual([]);
    await readable(page, ['.subtitle', '.scroll-card h2', '.scroll-card p', '.hint'], PARCH);
    await page.getByTestId('lancer').tap();
    touches++;
    await page.getByTestId('jeu').waitFor();
    expect(touches).toBeLessThanOrEqual(2);

    // La main désigne un ouvrier ; la carte autour est assombrie, la cible éclairée.
    const hand = page.getByTestId('main-guide');
    await expect(hand).toBeVisible();
    await expect(page.getByTestId('guide')).toHaveAttribute('data-etape', 'ouvrier');
    await expect(page.getByTestId('consigne-guide')).toHaveText('Touchez un ouvrier');
    expect(await page.locator('.guide-spot').evaluate((e) => getComputedStyle(e).boxShadow)).toContain('rgba(10, 8, 16, 0.5)');
    // Toucher « à travers » la main : le bout de l'index est sur l'ouvrier.
    const tip = await page.evaluate(() => {
      const m = new DOMMatrix(getComputedStyle(document.querySelector('[data-testid=main-guide]')!).transform);
      return { x: m.m41 + 29, y: m.m42 + 7 };
    });
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-testid'), tip)).toBe('jeu');
    await page.touchscreen.tap(tip.x, tip.y);
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
    expect(Date.now() - t0, 'premier geste en moins de 10 s').toBeLessThan(10_000);

    // Deuxième temps : la main passe sur l'ambre, à l'écran et hors des panneaux ; un toucher envoie récolter.
    await expect(page.getByTestId('guide')).toHaveAttribute('data-etape', 'ambre');
    await expect(page.getByTestId('consigne-guide')).toHaveText(/Touchez l’ambre/);
    const tip2 = await page.evaluate(() => {
      const m = new DOMMatrix(getComputedStyle(document.querySelector('[data-testid=main-guide]')!).transform);
      return { x: m.m41 + 29, y: m.m42 + 7 };
    });
    expect(tip2.y).toBeGreaterThan(0);
    expect(tip2.y).toBeLessThan(h);
    expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.getAttribute('data-testid'), tip2)).toBe('jeu');
    await page.touchscreen.tap(tip2.x, tip2.y);
    await expect(hand).toHaveCount(0);
    await expect(page.getByTestId('guide')).toHaveCount(0);
    expect(await kev<boolean>(page, '(k) => k.world().units.some((u) => u.team === 0 && u.order.kind === "gather")')).toBe(true);
    expect(await kev<boolean>(page, '(k) => k.profile().guideDone')).toBe(true);
    expect(await small(page)).toEqual([]);

    // La main ne revient pas : ni à la reprise, ni sur une nouvelle mission 1.
    await page.getByTestId('btn-pause').tap();
    await page.getByTestId('quitter').tap();
    await page.reload();
    await page.getByTestId('reprendre-partie').tap();
    await page.getByTestId('jeu').waitFor();
    await page.waitForTimeout(300);
    await expect(page.getByTestId('main-guide')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('victoire : le titre, l’exploit et la suite arrivent en file, la suite en dernier', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').tap();
    await page.getByTestId('lancer').tap();
    await page.getByTestId('jeu').waitFor();
    await kev(page, '(k) => { k.setAutoplay(false, 1); k.world().outcome = "victoire"; }');
    await expect(page.getByTestId('resultats')).toBeVisible();
    await expect(page.getByTestId('exploit')).toContainText(/^Victoire en .*étoiles?/);
    await expect(page.getByTestId('suite')).toHaveText(/^Prochaine mission : Les Vergers Gelés\./);
    const ranks = await page.locator('.file > [style*="--i"]').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).style.getPropertyValue('--i'))));
    expect(ranks).toEqual(ranks.map((_, i) => i));
    expect(ranks.length).toBeGreaterThanOrEqual(6);
    const last = page.locator('.file > [style*="--i"]').last();
    await expect(last).toHaveAttribute('data-testid', 'suite');
    expect(parseFloat(await last.evaluate((e) => getComputedStyle(e).animationDelay))).toBeCloseTo((ranks.length - 1) * 0.3, 2);
    // Les boutons ne font pas la queue : la célébration ne bloque pas la main.
    await expect(page.getByTestId('continuer-resultats')).toBeVisible();
    await settledBox(page, 'suite');
    await readable(page, ['.result-title', '.feat', '.reward', '.stat span', '.big-stars'], PARCH);
    expect(await small(page)).toEqual([]);
  });

  test('mouvement réduit : la file arrive sans délai', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').tap();
    await page.getByTestId('lancer').tap();
    await page.getByTestId('jeu').waitFor();
    await kev(page, '(k) => { k.setAutoplay(false, 1); k.world().outcome = "victoire"; }');
    const last = page.getByTestId('suite');
    await expect(last).toBeVisible();
    expect(parseFloat(await last.evaluate((e) => getComputedStyle(e).animationDelay))).toBe(0);
  });

  test('défaite : courte, elle dit pourquoi et se relance en un toucher', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').tap();
    await page.getByTestId('lancer').tap();
    await page.getByTestId('jeu').waitFor();
    await kev(page, '(k) => { k.setAutoplay(false, 1); k.world().outcome = "defaite"; }');
    await expect(page.getByTestId('resultats')).toHaveClass(/lose/);
    await expect(page.getByTestId('titre-resultat')).toHaveText('Défaite…');
    await expect(page.getByTestId('exploit')).toHaveText(/^✗ .+/);
    await expect(page.getByTestId('suite')).toHaveText(/^Conseil : /);
    await expect(page.locator('.result-stats')).toHaveCount(0);
    const retry = page.getByTestId('rejouer');
    await expect(retry).toHaveText('Réessayer');
    await expect(retry).toHaveClass(/primary/);
    await settledBox(page, 'suite');
    await readable(page, ['.result-title', '.feat', '.reward'], PARCH);
    await retry.tap();
    await page.getByTestId('jeu').waitFor();
    expect(await kev<string>(page, '(k) => k.world().outcome')).toBe('en-cours');
  });
});
