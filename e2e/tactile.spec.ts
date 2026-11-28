import { expect, test, type Page } from '@playwright/test';
import { freshStart, kev } from './helpers';

type Pt = { x: number; y: number };

async function startFirstMission(page: Page): Promise<void> {
  await freshStart(page);
  await page.getByTestId('nouvelle-partie').click();
  await page.getByTestId('lancer').click();
  await page.getByTestId('jeu').waitFor();
}

/** Gestes multi-doigts envoyés directement au navigateur (CDP). */
async function touchApi(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ x: p.x, y: p.y, id })) });
  return { send };
}

test.describe('contrôles tactiles', () => {
  test.skip(({ isMobile }) => !isMobile, 'Gestes tactiles (projet mobile)');

  test('pincer pour zoomer puis écarter pour dézoomer', async ({ page }) => {
    await startFirstMission(page);
    const z0 = (await kev<{ zoom: number }>(page, '(k) => k.camera()')).zoom;
    const t = await touchApi(page);
    const c = { x: 206, y: 400 };
    await t.send('touchStart', [{ x: c.x - 40, y: c.y }, { x: c.x + 40, y: c.y }]);
    for (let i = 1; i <= 8; i++) await t.send('touchMove', [{ x: c.x - 40 - i * 12, y: c.y }, { x: c.x + 40 + i * 12, y: c.y }]);
    await t.send('touchEnd', []);
    const z1 = (await kev<{ zoom: number }>(page, '(k) => k.camera()')).zoom;
    expect(z1).toBeGreaterThan(z0 * 1.3);
    await t.send('touchStart', [{ x: c.x - 140, y: c.y }, { x: c.x + 140, y: c.y }]);
    for (let i = 1; i <= 8; i++) await t.send('touchMove', [{ x: c.x - 140 + i * 14, y: c.y }, { x: c.x + 140 - i * 14, y: c.y }]);
    await t.send('touchEnd', []);
    const z2 = (await kev<{ zoom: number }>(page, '(k) => k.camera()')).zoom;
    expect(z2).toBeLessThan(z1 * 0.8);
  });

  test('un pincement immobile ne déclenche ni sélection ni ordre', async ({ page }) => {
    await startFirstMission(page);
    await page.getByTestId('btn-inactif').tap();
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
    const sel = await kev<number[]>(page, '(k) => k.selected()');
    const t = await touchApi(page);
    // Deux doigts posés sur une zone vide, presque sans bouger, puis relevés l'un après l'autre.
    const a = { x: 120, y: 300 };
    const b = { x: 300, y: 300 };
    await t.send('touchStart', [a, b]);
    await t.send('touchMove', [{ x: a.x + 2, y: a.y }, { x: b.x - 2, y: b.y }]);
    await t.send('touchEnd', [{ x: b.x - 2, y: b.y }]);
    await t.send('touchEnd', []);
    await page.waitForTimeout(150);
    expect(await kev<number[]>(page, '(k) => k.selected()')).toEqual(sel);
    expect(await kev<string>(page, `(k) => k.world().units.find((u) => u.id === ${sel[0]}).order.kind`)).toBe('idle');
  });

  test('appui long puis glisser : sélection par cadre', async ({ page }) => {
    await startFirstMission(page);
    const box = await kev<{ x0: number; y0: number; x1: number; y1: number; n: number }>(page, `(k) => {
      const us = k.world().units.filter((u) => u.team === 0);
      const pts = us.map((u) => k.toScreen(u.x, u.y));
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return { x0: Math.min(...xs) - 30, y0: Math.min(...ys) - 40, x1: Math.max(...xs) + 30, y1: Math.max(...ys) + 30, n: us.length };
    }`);
    const vp = page.viewportSize() ?? { width: 412, height: 915 };
    const clamp = (v: number, max: number) => Math.max(4, Math.min(max - 4, v));
    const t = await touchApi(page);
    const s = { x: clamp(box.x0, vp.width), y: clamp(box.y0, vp.height) };
    const e = { x: clamp(box.x1, vp.width), y: clamp(box.y1, vp.height) };
    await t.send('touchStart', [s]);
    await page.waitForTimeout(550);
    for (let i = 1; i <= 6; i++) await t.send('touchMove', [{ x: s.x + ((e.x - s.x) * i) / 6, y: s.y + ((e.y - s.y) * i) / 6 }]);
    await t.send('touchEnd', []);
    await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBeGreaterThan(1);
    const cam = await kev<{ x: number; y: number }>(page, '(k) => k.camera()');
    expect(Number.isFinite(cam.x)).toBe(true);
  });

  test('toucher un ouvrier puis le sol : il se déplace', async ({ page }) => {
    await startFirstMission(page);
    const w = await kev<{ id: number } & Pt>(page, '(k) => { const u = k.world().units.find((u) => u.team === 0 && u.type === "ouvrier"); return { id: u.id, ...k.toScreen(u.x, u.y - 0.4) }; }');
    await page.touchscreen.tap(w.x, w.y);
    await expect.poll(() => kev<number[]>(page, '(k) => k.selected()')).toEqual([w.id]);
    // Une case d'herbe libre et visible près de l'ouvrier.
    const dest = await kev<Pt | null>(page, `(k) => {
      const w = k.world(); const u = w.units.find((x) => x.id === ${w.id});
      for (let r = 2; r < 6; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const x = Math.floor(u.x) + dx, y = Math.floor(u.y) + dy;
        if (w.map.tiles[y * w.map.w + x] !== 0) continue;
        if (w.units.some((o) => Math.hypot(o.x - x - 0.5, o.y - y - 0.5) < 1.2)) continue;
        if (w.buildings.some((b) => x >= b.tx - 1 && x <= b.tx + 4 && y >= b.ty - 2 && y <= b.ty + 4)) continue;
        if (w.mines.some((m) => x >= m.tx - 1 && x <= m.tx + 2 && y >= m.ty - 1 && y <= m.ty + 2)) continue;
        return k.toScreen(x + 0.5, y + 0.5);
      }
      return null;
    }`);
    expect(dest).not.toBeNull();
    if (!dest) return;
    await page.touchscreen.tap(dest.x, dest.y);
    await expect.poll(() => kev<string>(page, `(k) => k.world().units.find((u) => u.id === ${w.id}).order.kind`)).toBe('move');
  });
});

test.describe('cycle de vie et performance', () => {
  test('onglet caché : pause automatique et sauvegarde immédiate', async ({ page }) => {
    await startFirstMission(page);
    await expect.poll(() => kev<number>(page, '(k) => k.world().tick')).toBeGreaterThan(20);
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(page.getByTestId('pause')).toBeVisible();
    expect(await kev<boolean>(page, '(k) => k.paused()')).toBe(true);
    const tick = await kev<number>(page, '(k) => k.world().tick');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kevfront.save') ?? '{}').data?.battle?.world?.tick ?? -1);
    expect(saved).toBe(tick);
    await page.waitForTimeout(300);
    expect(await kev<number>(page, '(k) => k.world().tick')).toBe(tick);
  });

  test('longue bataille accélérée : pas de fuite dans le rendu', async ({ page }, info) => {
    test.skip(info.project.name !== 'bureau', 'Une fois suffit');
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await freshStart(page);
    await page.getByTestId('escarmouche').click();
    await page.getByTestId('carte-gue').click();
    await page.getByTestId('niveau-facile').click();
    await page.getByTestId('lancer').click();
    await page.getByTestId('jeu').waitFor();
    await kev(page, '(k) => { k.reveal(); k.setAutoplay(true, 30); }');
    // On attend des pertes des deux côtés : les tables du rendu doivent oublier les morts.
    await expect.poll(() => kev<number>(page, '(k) => { const w = k.world(); return w ? w.players[0].kills + w.players[1].kills : 99; }'), { timeout: 120_000 }).toBeGreaterThan(8);
    await kev(page, '(k) => k.setAutoplay(true, 1)');
    await page.waitForTimeout(300);
    const st = await kev<{ tracked: number; units: number } | null>(page, '(k) => k.renderStats()');
    if (st) expect(st.tracked).toBeLessThanOrEqual(st.units);
    expect(errors).toEqual([]);
  });
});
