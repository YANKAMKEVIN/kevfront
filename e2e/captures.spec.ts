import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { freshStart, kev } from './helpers';

/**
 * Captures de référence des écrans (bureau et mobile). Pour rester stables d'une
 * machine à l'autre : polices embarquées (Marcellus SC, Nunito) et attendues, animations
 * figées, souris hors champ, et tout ce qui vit (fond animé du menu, canvas du
 * jeu, mini-carte, horloge, bulles d'astuce) est masqué. Changement visuel VOULU :
 * `npx playwright test captures --update-snapshots`, puis relire e2e/captures/.
 */
const HIDE = fileURLToPath(new URL('./captures.css', import.meta.url));

async function settle(page: Page): Promise<void> {
  await page.mouse.move(1, 1);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((i) => (i.complete ? null : i.decode().catch(() => null))));
    await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  });
}

async function shot(page: Page, name: string): Promise<void> {
  await settle(page);
  await expect(page).toHaveScreenshot(`${name}.png`, { animations: 'disabled', caret: 'hide', stylePath: HIDE, maxDiffPixelRatio: 0.01 });
}

async function startMission(page: Page): Promise<void> {
  await page.getByTestId('nouvelle-partie').click();
  await page.getByTestId('lancer').click();
  await page.getByTestId('jeu').waitFor();
}

test.describe('captures de référence', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  });

  test('écrans de menu', async ({ page }) => {
    await freshStart(page);
    await shot(page, 'titre');
    await page.getByTestId('nouvelle-partie').click();
    await page.getByTestId('lancer').waitFor();
    await shot(page, 'briefing');
    await page.getByTestId('retour').click();
    await page.getByTestId('mission-m1').waitFor();
    await shot(page, 'campagne');
    await page.getByTestId('retour').click();
    await page.getByTestId('escarmouche').click();
    await page.getByTestId('lancer').waitFor();
    await shot(page, 'escarmouche');
    await page.getByTestId('retour').click();
    await page.getByTestId('reglages').click();
    await page.getByTestId('effacer').click();
    await shot(page, 'reglages');
  });

  test('pause et résultats', async ({ page }) => {
    await freshStart(page);
    await startMission(page);
    await kev(page, '(k) => k.setAutoplay(false, 0)');
    await page.getByTestId('btn-pause').click();
    await expect(page.getByTestId('pause')).toBeVisible();
    await shot(page, 'pause');
    await page.getByTestId('reprendre').click();
    // Victoire forcée à 5 min de jeu : seul l'écran de résultats est comparé (chiffres masqués ;
    // le titre et la phrase dépendent de la durée, figée ici pour rester identiques d'une machine à l'autre).
    await kev(page, '(k) => { k.setAutoplay(false, 1); k.world().tick = 6000; k.world().outcome = "victoire"; }');
    await page.getByTestId('resultats').waitFor();
    await shot(page, 'resultats');
  });
});
