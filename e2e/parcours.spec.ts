import { expect, test } from '@playwright/test';
import { freshStart, kev } from './helpers';

/**
 * Parcours complet : le bot joue les 6 missions de la campagne
 * en passant par les vrais écrans (carte, briefing, résultats).
 */
test('parcours complet de la campagne par le bot', async ({ page }, info) => {
  test.skip(info.project.name !== 'bureau', 'Parcours complet joué une fois (bureau)');
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await freshStart(page);
  await kev(page, '(k) => k.setAutoplay(true, 60)');
  await page.getByTestId('nouvelle-partie').click();
  for (let i = 1; i <= 6; i++) {
    if (i > 1) await page.getByTestId(`mission-m${i}`).click();
    await page.getByTestId('lancer').click();
    await expect(page.getByTestId('resultats')).toBeVisible({ timeout: 240_000 });
    await expect(page.getByTestId('resultats')).toContainText('Victoire');
    expect(await kev<boolean>(page, `(k) => !!k.profile().missions.m${i}?.completed`)).toBe(true);
    await page.getByTestId('continuer-resultats').click();
  }
  const done = await kev<number>(page, '(k) => Object.values(k.profile().missions).filter((m) => m.completed).length');
  expect(done).toBe(6);
  expect(errors).toEqual([]);
});
