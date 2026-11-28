import { expect, type Page } from '@playwright/test';

export async function freshStart(page: Page): Promise<void> {
  await page.goto('/');
  // Garde-fou : la page servie est bien ce jeu (et pas un autre serveur sur le même port).
  await expect(page).toHaveTitle(/Assaut/);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByTestId('nouvelle-partie').waitFor();
}

/** Évalue une fonction sur le crochet de test `window.__kev`. */
export async function kev<T>(page: Page, fn: string): Promise<T> {
  return page.evaluate(`(${fn})(window.__kev)`) as Promise<T>;
}
