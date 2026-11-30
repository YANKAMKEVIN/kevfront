import { expect, test, type Page } from '@playwright/test';
import { freshStart, kev } from './helpers';

/** Identifiant de test de l'élément qui a le focus. */
const focused = (page: Page): Promise<string> => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.testid ?? document.activeElement?.tagName ?? '');

/** Lance la première mission uniquement au clavier. */
async function startByKeyboard(page: Page): Promise<void> {
  await freshStart(page);
  await page.keyboard.press('Tab');
  expect(await focused(page)).toBe('nouvelle-partie');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lancer')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.getByTestId('jeu').waitFor();
}

test.describe('clavier seul', () => {
  test.beforeEach(({ browserName: _browser }, info) => {
    test.skip(info.project.name === 'mobile', 'Parcours au clavier physique');
  });

  test('du titre à la partie sans souris : le focus suit chaque écran', async ({ page }) => {
    await startByKeyboard(page);
    expect(await kev<boolean>(page, '(k) => k.inGame()')).toBe(true);
  });

  test('Échap revient à l’écran précédent dans tous les menus', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await expect(page.getByTestId('lancer')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('mission-m1')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('escarmouche')).toBeVisible();
    for (const id of ['escarmouche', 'reglages']) {
      await page.getByTestId(id).click();
      await expect(page.getByTestId('retour')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId(id)).toBeVisible();
    }
  });

  test('missions verrouillées : annoncées et hors de portée du Tab', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('mission-m2')).toBeDisabled();
    await expect(page.getByTestId('mission-m2')).toHaveAttribute('aria-label', /verrouillée/);
    await expect(page.getByTestId('mission-m1')).toHaveAttribute('aria-label', 'Mission 1 : Le Premier Foyer');
    const reached = new Set<string>();
    for (let i = 0; i < 8; i++) {
      await page.keyboard.press('Tab');
      reached.add(await focused(page));
    }
    reached.delete('BODY');
    expect([...reached].sort()).toEqual(['mission-m1', 'retour']);
  });

  test('escarmouche au clavier : carte et niveau choisis, état annoncé', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('escarmouche').click();
    await page.getByTestId('carte-gue').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('carte-gue')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('carte-gue')).toBeFocused();
    await page.getByTestId('niveau-difficile').focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('niveau-difficile')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('niveau-difficile')).toBeFocused();
    await page.getByTestId('lancer').focus();
    await page.keyboard.press('Enter');
    await page.getByTestId('jeu').waitFor();
    expect(await kev<string>(page, '(k) => k.world().scenario')).toBe('escarmouche');
  });

  test('effacer la sauvegarde : confirmation annulable, focus sur « Annuler »', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('reglages').click();
    await page.getByTestId('effacer').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('annuler-effacer')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('confirmer-effacer')).toBeHidden();
    await expect(page.getByTestId('effacer')).toBeFocused();
    await expect(page.getByTestId('bords')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('bords').click();
    await expect(page.getByTestId('bords')).toHaveAttribute('aria-pressed', 'false');
  });

  test('pause : le focus entre dans la fenêtre, Tab y reste, Entrée reprend', async ({ page }) => {
    await startByKeyboard(page);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeVisible();
    await expect(page.getByTestId('pause')).toHaveAttribute('role', 'dialog');
    await expect(page.getByTestId('reprendre')).toBeFocused();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      seen.push(await focused(page));
    }
    expect(new Set(seen)).toEqual(new Set(['vitesse', 'quitter', 'reprendre']));
    await page.keyboard.press('Shift+Tab');
    expect(['vitesse', 'quitter', 'reprendre']).toContain(await focused(page));
    await page.getByTestId('reprendre').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('pause')).toBeHidden();
    expect(await kev<boolean>(page, '(k) => k.paused()')).toBe(false);
  });

  test('Espace sur un bouton atteint au clavier l’active (au lieu de recentrer)', async ({ page }) => {
    await startByKeyboard(page);
    await page.getByTestId('btn-pause').focus();
    await page.keyboard.press('Space');
    await expect(page.getByTestId('pause')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause')).toBeHidden();
    // Le focus revient au bouton d'origine.
    await expect(page.getByTestId('btn-pause')).toBeFocused();
  });

  test('Espace après un clic souris sur une commande recentre toujours la caméra', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    await page.getByTestId('btn-inactif').click();
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
    await kev(page, '(k) => k.centerOn(5, 5)');
    const before = await kev<{ x: number }>(page, '(k) => k.camera()');
    await page.keyboard.press('Space');
    await expect.poll(async () => (await kev<{ x: number }>(page, '(k) => k.camera()')).x).not.toBe(before.x);
  });

  test('flèche enfoncée puis fenêtre quittée : la caméra s’arrête', async ({ page }) => {
    await startByKeyboard(page);
    await page.keyboard.down('ArrowRight');
    await expect.poll(async () => (await kev<{ x: number }>(page, '(k) => k.camera()')).x, { timeout: 5000 }).toBeGreaterThan(16);
    // Alt+Tab : le navigateur n'envoie jamais le keyup de la flèche.
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    const x0 = (await kev<{ x: number }>(page, '(k) => k.camera()')).x;
    await page.waitForTimeout(600);
    const x1 = (await kev<{ x: number }>(page, '(k) => k.camera()')).x;
    expect(x1 - x0).toBeLessThan(0.5);
    await page.keyboard.up('ArrowRight');
  });
});

test.describe('téléphone couché', () => {
  test.use({ viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true });
  test.beforeEach(({ browserName: _browser }, info) => {
    test.skip(info.project.name !== 'mobile', 'Format téléphone');
  });

  test('écran titre : tous les boutons tiennent dans l’écran, même avec une partie en cours', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').tap();
    await page.getByTestId('lancer').tap();
    await page.getByTestId('jeu').waitFor();
    await page.getByTestId('btn-pause').tap();
    await page.getByTestId('quitter').tap();
    for (const id of ['reprendre-partie', 'nouvelle-partie', 'escarmouche', 'reglages']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.y, id).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height, id).toBeLessThanOrEqual(412);
      expect(box!.height, id).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId('reglages').tap();
    await expect(page.getByTestId('retour')).toBeVisible();
  });

  test('en jeu : toutes les cibles tactiles visibles font au moins 44 px', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').tap();
    await page.getByTestId('lancer').tap();
    await page.getByTestId('jeu').waitFor();
    await page.getByTestId('btn-inactif').tap();
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.hud button')]
        .filter((e) => e.getClientRects().length > 0)
        .map((e) => ({ id: e.dataset.testid ?? e.className, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }))
        .filter((r) => r.w < 44 || r.h < 44),
    );
    expect(small).toEqual([]);
  });
});
