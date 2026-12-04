import { expect, test, type Page } from '@playwright/test';
import { freshStart } from './helpers';

/**
 * Habillage « carte de campagne et sceaux de cire », mesuré sur le téléphone de référence
 * (Galaxy A17 : 360 × 800 px CSS, debout) : le verbe du jeu, la police de titre embarquée, les
 * ordres d'au moins 48 px, rien qui déborde, l'aiguille de la boussole (seul mouvement de repos)
 * arrêtée en mouvement réduit, et le parcours au clavier jusqu'à la partie.
 */
const boxes = (page: Page, sel: string): Promise<Array<{ id: string; w: number; h: number; l: number; r: number; t: number; b: number }>> =>
  page.evaluate((s) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.getClientRects().length > 0 && !e.closest('.hidden')).map((e) => {
    const r = e.getBoundingClientRect();
    return { id: e.dataset.testid ?? e.className, w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, b: r.bottom };
  }), sel);

test.describe('habillage : carte de campagne', () => {
  test.use({ viewport: { width: 360, height: 800 }, hasTouch: true, isMobile: true });
  test.beforeEach(({ browserName: _b }, info) => {
    test.skip(info.project.name !== 'mobile', 'Habillage mesuré sur téléphone (projet mobile)');
  });

  test('titre : la carte, l’ordre scellé « Décacheter », Marcellus SC chargée hors ligne', async ({ page }) => {
    const externes: string[] = [];
    page.on('request', (r) => { if (!r.url().startsWith('http://localhost') && !r.url().startsWith('data:')) externes.push(r.url()); });
    await freshStart(page);
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('400 40px "Marcellus SC"'))).toBe(true);
    expect(await page.locator('.logo h1').evaluate((e) => getComputedStyle(e).fontFamily)).toContain('Marcellus SC');
    expect(externes, 'aucune requête hors du jeu').toEqual([]);

    const hero = page.getByTestId('nouvelle-partie');
    await expect(hero.locator('.hero-label')).toHaveText('Décacheter');
    await expect(hero).toHaveAttribute('data-sceau', 'I');
    await expect(page.getByText('Jouer', { exact: true })).toHaveCount(0);
    // Le titre est dans le cartouche de la feuille, à gauche : plus d'affiche à titre centré.
    const sheet = (await page.locator('.etat-major').boundingBox())!;
    const title = (await page.locator('.logo h1').boundingBox())!;
    expect(title.y).toBeGreaterThan(sheet.y);
    expect(title.x + title.width / 2).toBeLessThan(180);
    expect(await page.locator('.logo h1').evaluate((e) => getComputedStyle(e).textAlign)).not.toBe('center');
    // Les feuilles ont un bord roussi calculé (polygone), le bouton n'est plus arrondi.
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bord-roussi'))).toMatch(/^polygon\(/);
    expect(parseFloat(await hero.evaluate((e) => getComputedStyle(e).borderTopLeftRadius))).toBeLessThanOrEqual(3);

    // Cibles : l'ordre ≥ 48 px (ici 74), les annotations ≥ 44 px ; rien ne sort de l'écran ni de la feuille.
    for (const b of await boxes(page, '.title-screen button')) {
      expect(b.h, b.id).toBeGreaterThanOrEqual(b.id === 'nouvelle-partie' ? 48 : 44);
      expect(b.w, b.id).toBeGreaterThanOrEqual(44);
      expect(b.l, b.id).toBeGreaterThanOrEqual(sheet.x - 1);
      expect(b.r, b.id).toBeLessThanOrEqual(sheet.x + sheet.width + 1);
      expect(b.b, b.id).toBeLessThanOrEqual(800);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    // Texte d'au moins 12 px partout sur l'écran titre.
    const tiny = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.title-screen *')].filter((e) => e.childNodes.length > 0 && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => e.className));
    expect(tiny).toEqual([]);
  });

  test('mouvement de repos : l’aiguille de la boussole oscille, et s’arrête en mouvement réduit', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await freshStart(page);
    const needle = page.locator('.rose-aiguille');
    expect(await needle.evaluate((e) => getComputedStyle(e).animationName)).toBe('aiguille');
    // Seuls transform et opacity sont animés sur l'écran titre (la barre de chargement, transitoire, n'est pas une animation de repos).
    const props = await page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSAnimation).flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k))).filter((k) => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)));
    expect([...new Set(props)].sort().filter((p) => p !== 'opacity' && p !== 'transform')).toEqual([]);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await needle.evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
    expect(await page.locator('.art-bg').evaluate((e) => getComputedStyle(e).animationName)).toBe('none');
  });

  test('ordre de mission et bataille : « En marche ! », bande d’intendance, pions et coûts lisibles', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').tap();
    const go = page.getByTestId('lancer');
    await expect(go).toHaveText('En marche !');
    await expect(go).toHaveAttribute('data-sceau', 'I');
    await expect(page.locator('.ordre-entete')).toContainText('Ordre de mission n° I');
    expect((await go.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await go.tap();
    await page.getByTestId('jeu').waitFor();

    // Les ressources tiennent sur une bande de vélin à angles vifs (plus de pastilles sombres arrondies).
    const strip = page.getByTestId('intendance');
    await expect(strip.locator('.res')).toHaveCount(3);
    expect(await strip.locator('.res').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius)).toBe('0px');
    // La consigne est un fanion de cire à texte clair, pas une bulle crème.
    const flag = page.getByTestId('consigne-guide');
    await expect(flag).toHaveText('Touchez un ouvrier');
    // Bout fendu dessiné en dégradés (pas de clip-path : un masque recomposé à chaque image coûtait une image par seconde sur l'émulateur).
    expect(await flag.evaluate((e) => getComputedStyle(e).clipPath)).toBe('none');
    expect(await flag.evaluate((e) => getComputedStyle(e).backgroundImage.split('linear-gradient').length - 1)).toBe(3);
    expect(await flag.evaluate((e) => getComputedStyle(e).color)).toBe('rgb(244, 235, 214)');

    // Pions : carrés (plus de ronds), ≥ 44 px, coûts écrits à 12 px au moins, plateau dans l'écran.
    await page.getByTestId('btn-inactif').tap();
    await expect(page.getByTestId('commandes')).toBeVisible();
    for (const b of await boxes(page, '.hud button')) {
      expect(Math.min(b.w, b.h), b.id).toBeGreaterThanOrEqual(44);
      expect(b.l, b.id).toBeGreaterThanOrEqual(0);
      expect(b.r, b.id).toBeLessThanOrEqual(360);
      expect(b.b, b.id).toBeLessThanOrEqual(800);
    }
    expect(parseFloat(await page.getByTestId('btn-armee').evaluate((e) => getComputedStyle(e).borderTopLeftRadius))).toBeLessThanOrEqual(4);
    const cost = page.locator('.cmd > .cost').first();
    expect(parseFloat(await cost.evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(12);
    // Aucun coût ne dépasse de son pion.
    expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.cmd > .cost')].filter((c) => c.scrollWidth > c.clientWidth + 1).length)).toBe(0);

    // Halte : la pause est une feuille, « Reprendre la marche » reprend.
    await page.getByTestId('btn-pause').tap();
    await expect(page.locator('#pause-titre')).toHaveText('Halte');
    const resume = page.getByTestId('reprendre');
    await expect(resume).toHaveText('Reprendre la marche');
    expect((await resume.boundingBox())!.height).toBeGreaterThanOrEqual(48);
    await resume.tap();
    await expect(page.getByTestId('pause')).toBeHidden();
  });
});

test.describe('habillage : clavier', () => {
  test.beforeEach(({ browserName: _b }, info) => {
    test.skip(info.project.name === 'mobile', 'Parcours au clavier physique');
  });

  test('l’ordre scellé reçoit le focus (anneau visible), Entrée décachette puis met en marche', async ({ page }) => {
    await freshStart(page);
    await page.keyboard.press('Tab');
    const hero = page.getByTestId('nouvelle-partie');
    await expect(hero).toBeFocused();
    expect(await hero.evaluate((e) => getComputedStyle(e).outlineStyle)).toBe('solid');
    expect(parseFloat(await hero.evaluate((e) => getComputedStyle(e).outlineWidth))).toBeGreaterThanOrEqual(3);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('lancer')).toBeFocused();
    await expect(page.getByTestId('lancer')).toHaveText('En marche !');
    await page.keyboard.press('Enter');
    await page.getByTestId('jeu').waitFor();
  });
});
