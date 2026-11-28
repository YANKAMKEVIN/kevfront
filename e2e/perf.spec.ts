import { expect, test } from '@playwright/test';
import { freshStart, kev } from './helpers';

type Stats = { frames: number; avgWork: number; p95Work: number; avgGap: number; fps: number };

/**
 * Mesure automatisée : 200 soldats qui s'affrontent à l'écran (plus les deux
 * bases). Les seuils sont volontairement larges (machines de CI lentes, rendu
 * logiciel sans carte graphique) : ils attrapent une régression grossière, pas
 * une baisse de quelques images par seconde. Un vrai téléphone reste à mesurer.
 */
test('200 unités en pleine bataille : le coût par image reste raisonnable', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await freshStart(page);
  await page.getByTestId('escarmouche').click();
  await page.getByTestId('carte-gue').click();
  await page.getByTestId('niveau-facile').click();
  await page.getByTestId('lancer').click();
  await page.getByTestId('jeu').waitFor();
  await kev(page, '(k) => k.reveal()');
  const units = await kev<number>(page, '(k) => k.spawnBattle(100)');
  expect(units).toBeGreaterThanOrEqual(200);
  // Laisse les armées se mettre en marche, puis mesure 120 images.
  await page.waitForTimeout(1000);
  await kev(page, '(k) => k.resetFrames()');
  await expect.poll(() => kev<number>(page, '(k) => k.frameStats().frames'), { timeout: 30_000 }).toBeGreaterThanOrEqual(120);
  const s = await kev<Stats>(page, '(k) => k.frameStats()');
  const alive = await kev<number>(page, '(k) => k.world().units.length');
  const line = `${info.project.name} : ${alive} unités, travail moyen ${s.avgWork.toFixed(1)} ms, 95e centile ${s.p95Work.toFixed(1)} ms, ${s.fps.toFixed(0)} images/s`;
  info.annotations.push({ type: 'performance', description: line });
  console.warn(line);
  expect(alive).toBeGreaterThan(150);
  expect(s.p95Work).toBeLessThan(80);
  expect(s.avgWork).toBeLessThan(40);
  expect(s.fps).toBeGreaterThan(12);
  expect(errors).toEqual([]);
});
