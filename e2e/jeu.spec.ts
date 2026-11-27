import { expect, test } from '@playwright/test';
import { freshStart, kev } from './helpers';

test.describe('Kevfront', () => {
  test('écran titre sans erreur et lancement de la première mission', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await freshStart(page);
    await expect(page.getByRole('heading', { name: 'KEVFRONT' })).toBeVisible();
    await page.getByTestId('nouvelle-partie').click();
    await expect(page.getByText('Le Premier Foyer')).toBeVisible();
    await page.getByTestId('lancer').click();
    await expect(page.getByTestId('jeu')).toBeVisible();
    await expect(page.getByTestId('res-ambre')).toHaveText('200');
    await expect(page.getByTestId('objectifs')).toContainText('Bâtir une caserne');
    expect(errors).toEqual([]);
  });

  test('sélectionner des ouvriers et les envoyer récolter', async ({ page }, info) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    const worker = await kev<{ id: number; x: number; y: number }>(page, '(k) => { const u = k.world().units.find((u) => u.team === 0 && u.type === "ouvrier"); return { id: u.id, ...k.toScreen(u.x, u.y - 0.4) }; }');
    if (info.project.name === 'mobile') await page.touchscreen.tap(worker.x, worker.y);
    else await page.mouse.click(worker.x, worker.y);
    await expect.poll(() => kev<number[]>(page, '(k) => k.selected()')).toEqual([worker.id]);
    await expect(page.getByTestId('selection')).toContainText('Ouvrier');
    const mine = await kev<{ x: number; y: number }>(page, '(k) => { const m = k.world().mines[0]; return k.toScreen(m.tx + 1, m.ty + 1); }');
    if (info.project.name === 'mobile') await page.touchscreen.tap(mine.x, mine.y);
    else await page.mouse.click(mine.x, mine.y, { button: 'right' });
    await expect.poll(() => kev<string>(page, `(k) => k.world().units.find((u) => u.id === ${worker.id}).order.kind`)).toMatch(/gather|return/);
  });

  test('construire une caserne depuis la grille de commandes', async ({ page }, info) => {
    test.skip(info.project.name === 'mobile', 'Placement testé au clavier/souris');
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    const box = await kev<{ x0: number; y0: number; x1: number; y1: number }>(page, '(k) => { const h = k.world().buildings[0]; const a = k.toScreen(h.tx - 6, h.ty - 6); const b = k.toScreen(h.tx + 9, h.ty + 9); return { x0: a.x, y0: a.y, x1: b.x, y1: b.y }; }');
    await page.mouse.move(Math.max(box.x0, 230), Math.max(box.y0, 70));
    await page.mouse.down();
    await page.mouse.move(Math.min(box.x1, 1000), Math.min(box.y1, 560), { steps: 6 });
    await page.mouse.up();
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBeGreaterThan(1);
    await page.getByTestId('cmd-b-caserne').click();
    const spot = await kev<{ x: number; y: number }>(page, '(k) => { const h = k.world().buildings[0]; return k.toScreen(h.tx + 1.5, h.ty - 4); }');
    await page.mouse.move(spot.x, spot.y);
    await page.mouse.click(spot.x, spot.y);
    await expect.poll(() => kev<number>(page, '(k) => k.world().buildings.filter((b) => b.type === "caserne").length')).toBe(1);
    await expect(page.getByTestId('res-bois')).toHaveText('0');
  });

  test('pause, sauvegarde et reprise de la partie', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    await kev(page, '(k) => k.setAutoplay(true, 8)');
    await expect.poll(() => kev<number>(page, '(k) => k.world().tick'), { timeout: 20_000 }).toBeGreaterThan(1200);
    await kev(page, '(k) => k.setAutoplay(false, 0)');
    const tick = await kev<number>(page, '(k) => k.world().tick');
    await page.getByTestId('btn-pause').click();
    await expect(page.getByTestId('pause')).toBeVisible();
    await page.getByTestId('quitter').click();
    await page.reload();
    await page.getByTestId('reprendre-partie').click();
    await page.getByTestId('jeu').waitFor();
    expect(await kev<number>(page, '(k) => k.world().tick')).toBeGreaterThanOrEqual(tick);
  });

  test('escarmouche et réglages persistants', async ({ page }) => {
    await freshStart(page);
    await page.getByTestId('reglages').click();
    await page.getByTestId('bords').click();
    await page.getByTestId('retour').click();
    await page.reload();
    expect(await kev<boolean>(page, '(k) => k.profile().settings.edgeScroll')).toBe(false);
    await page.getByTestId('escarmouche').click();
    await page.getByTestId('carte-gue').click();
    await page.getByTestId('niveau-facile').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    expect(await kev<string>(page, '(k) => k.world().scenario')).toBe('escarmouche');
  });

  test('mobile : déplacer la vue au doigt et utiliser les raccourcis', async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile', 'Gestes tactiles');
    await freshStart(page);
    await page.getByTestId('nouvelle-partie').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    await page.getByTestId('btn-inactif').tap();
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
    const cam = await kev<{ x: number; y: number }>(page, '(k) => k.camera()');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', 300, 200);
    for (let i = 1; i <= 8; i++) await touch('touchMove', 300 - i * 20, 200);
    await touch('touchEnd', 140, 200);
    await expect.poll(async () => (await kev<{ x: number }>(page, '(k) => k.camera()')).x).toBeGreaterThan(cam.x + 0.5);
  });
});
