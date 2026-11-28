import { expect, test, type Page } from '@playwright/test';
import { freshStart, kev } from './helpers';

type Pt = { x: number; y: number };

/** Doigts envoyés directement au navigateur (CDP), comme sur un vrai écran tactile. */
async function finger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })) });
  return {
    send,
    tap: async (p: Pt) => {
      await send('touchStart', [p]);
      await send('touchEnd', []);
    },
    drag: async (a: Pt, b: Pt) => {
      await send('touchStart', [a]);
      for (let i = 1; i <= 8; i++) await send('touchMove', [{ x: a.x + ((b.x - a.x) * i) / 8, y: a.y + ((b.y - a.y) * i) / 8 }]);
      await send('touchEnd', []);
    },
  };
}

async function startWithWorker(page: Page): Promise<number> {
  await freshStart(page);
  await page.getByTestId('nouvelle-partie').click();
  await page.getByTestId('lancer').click();
  await page.getByTestId('jeu').waitFor();
  await page.getByTestId('btn-inactif').tap();
  await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
  return (await kev<number[]>(page, '(k) => k.selected()'))[0] as number;
}

const foyers = (page: Page) => kev<Array<{ tx: number; ty: number; built: number }>>(page, '(k) => k.world().buildings.filter((b) => b.type === "foyer").map((b) => ({ tx: b.tx, ty: b.ty, built: b.built }))');
const modeKind = (page: Page) => kev<string>(page, '(k) => k.mode().kind');

/**
 * Un emplacement de foyer (2×2) valide près de la citadelle, dont le centre est
 * à l'écran et directement sous le doigt (pas sous un panneau de l'interface).
 */
async function freeSpot(page: Page): Promise<{ tx: number; ty: number } & Pt> {
  const spot = await kev<({ tx: number; ty: number } & Pt) | null>(page, `(k) => {
    const h = k.world().buildings.find((b) => b.team === 0 && b.type === 'citadelle');
    const canvas = document.querySelector('canvas');
    for (let r = 3; r < 9; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const tx = h.tx + dx, ty = h.ty + dy;
      if (k.placeError('foyer', tx, ty) !== null) continue;
      const p = k.toScreen(tx + 1, ty + 1);
      if (p.x < 20 || p.y < 20 || p.x > innerWidth - 20 || p.y > innerHeight - 20) continue;
      if (document.elementFromPoint(p.x, p.y) !== canvas) continue;
      return { tx, ty, x: p.x, y: p.y };
    }
    return null;
  }`);
  expect(spot).not.toBeNull();
  return spot as { tx: number; ty: number } & Pt;
}

test.describe('poser un bâtiment au doigt', () => {
  test.skip(({ isMobile }) => !isMobile, 'Gestes tactiles (projet mobile)');

  test('toucher Foyer puis le sol : les fondations sont posées sous le doigt et l’ouvrier y va', async ({ page }) => {
    const worker = await startWithWorker(page);
    const bois0 = await kev<number>(page, '(k) => k.world().players[0].stock.bois');
    await page.getByTestId('cmd-b-foyer').tap();
    expect(await modeKind(page)).toBe('build');
    const spot = await freeSpot(page);
    await (await finger(page)).tap(spot);
    await expect.poll(() => foyers(page)).toContainEqual({ tx: spot.tx, ty: spot.ty, built: 0 });
    expect(await modeKind(page)).toBe('normal');
    expect(await kev<number>(page, '(k) => k.world().players[0].stock.bois')).toBe(bois0 - 80);
    expect(await kev<string>(page, `(k) => k.world().units.find((u) => u.id === ${worker}).order.kind`)).toBe('build');
  });

  test('toucher un emplacement occupé : rien n’est posé, message d’erreur, on peut réessayer', async ({ page }) => {
    await startWithWorker(page);
    const before = (await foyers(page)).length;
    await page.getByTestId('cmd-b-foyer').tap();
    const t = await finger(page);
    const hall = await kev<Pt>(page, '(k) => { const h = k.world().buildings.find((b) => b.team === 0 && b.type === "citadelle"); return k.toScreen(h.tx + 1.5, h.ty + 1.5); }');
    await t.tap(hall);
    await expect(page.locator('.toast.erreur').last()).toContainText('Emplacement occupé');
    expect((await foyers(page)).length).toBe(before);
    expect(await modeKind(page)).toBe('build');
    const spot = await freeSpot(page);
    await t.tap(spot);
    await expect.poll(async () => (await foyers(page)).length).toBe(before + 1);
  });

  test('glisser le doigt en mode construction déplace la vue sans rien poser', async ({ page }) => {
    await startWithWorker(page);
    const before = (await foyers(page)).length;
    await page.getByTestId('cmd-b-foyer').tap();
    const cam0 = await kev<Pt>(page, '(k) => k.camera()');
    const spot = await freeSpot(page);
    await (await finger(page)).drag(spot, { x: spot.x + 90, y: spot.y + 60 });
    const cam1 = await kev<Pt>(page, '(k) => k.camera()');
    expect(Math.hypot(cam1.x - cam0.x, cam1.y - cam0.y)).toBeGreaterThan(1);
    expect((await foyers(page)).length).toBe(before);
    expect(await modeKind(page)).toBe('build');
    // Une fois la vue déplacée, un toucher bref pose bien le bâtiment.
    const again = await freeSpot(page);
    await (await finger(page)).tap(again);
    await expect.poll(async () => (await foyers(page)).length).toBe(before + 1);
  });

  test('un pincement en mode construction zoome sans rien poser', async ({ page }) => {
    await startWithWorker(page);
    const before = (await foyers(page)).length;
    await page.getByTestId('cmd-b-foyer').tap();
    const spot = await freeSpot(page);
    const t = await finger(page);
    await t.send('touchStart', [{ x: spot.x - 30, y: spot.y }, { x: spot.x + 30, y: spot.y }]);
    await t.send('touchMove', [{ x: spot.x - 32, y: spot.y }, { x: spot.x + 32, y: spot.y }]);
    await t.send('touchEnd', [{ x: spot.x + 32, y: spot.y }]);
    await t.send('touchEnd', []);
    await page.waitForTimeout(150);
    expect((await foyers(page)).length).toBe(before);
    expect(await modeKind(page)).toBe('build');
  });

  test('le bouton Annuler quitte le mode construction ; un toucher redevient un ordre de déplacement', async ({ page }) => {
    const worker = await startWithWorker(page);
    const before = (await foyers(page)).length;
    await page.getByTestId('cmd-b-foyer').tap();
    await page.getByTestId('cmd-annuler').tap();
    expect(await modeKind(page)).toBe('normal');
    const spot = await freeSpot(page);
    await (await finger(page)).tap(spot);
    await expect.poll(() => kev<string>(page, `(k) => k.world().units.find((u) => u.id === ${worker}).order.kind`)).toBe('move');
    expect((await foyers(page)).length).toBe(before);
  });
});
