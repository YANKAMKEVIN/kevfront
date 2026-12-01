import { expect, test, type Page } from '@playwright/test';
import { freshStart, kev } from './helpers';

/**
 * Téléphones plus petits que le Pixel 7 (iPhone SE, 360 et 320 px de large), debout et
 * couchés, et tablette : chaque bouton visible fait au moins 44 px, tient dans l'écran et
 * reçoit bien le toucher (aucun panneau posé dessus).
 */
const TAILLES = [
  { nom: 'iPhone SE debout', width: 375, height: 667 },
  { nom: 'iPhone SE couché', width: 667, height: 375 },
  { nom: '360 × 640', width: 360, height: 640 },
  { nom: '320 × 568', width: 320, height: 568 },
  { nom: 'Pixel 7 debout', width: 412, height: 839 },
  { nom: 'Pixel 7 couché', width: 915, height: 412 },
  { nom: 'tablette', width: 810, height: 1080 },
];

interface Defaut { id: string; w: number; h: number; x: number; y: number; probleme: string }

/** Boutons visibles de `racine` trop petits, hors de l'écran ou recouverts par autre chose. */
async function defauts(page: Page, racine: string): Promise<Defaut[]> {
  return page.evaluate((sel) => {
    const out: Defaut[] = [];
    for (const e of document.querySelectorAll<HTMLElement>(`${sel} button, ${sel} input`)) {
      if (e.getClientRects().length === 0 || e.closest('.hidden')) continue;
      const r = e.getBoundingClientRect();
      const id = e.dataset.testid ?? e.className;
      const base = { id, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top) };
      if (r.width < 44 || r.height < 44) out.push({ ...base, probleme: 'moins de 44 px' });
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push({ ...base, probleme: 'hors écran' });
      else {
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!hit || !(hit === e || e.contains(hit))) out.push({ ...base, probleme: `recouvert par ${hit?.className ?? 'rien'}` });
      }
    }
    return out;
  }, racine);
}

async function lancerMission(page: Page): Promise<void> {
  await freshStart(page);
  await page.getByTestId('nouvelle-partie').tap();
  await page.getByTestId('lancer').tap();
  await page.getByTestId('jeu').waitFor();
}

for (const t of TAILLES) {
  test.describe(t.nom, () => {
    test.use({ viewport: { width: t.width, height: t.height }, hasTouch: true, isMobile: true });
    test.beforeEach(({ browserName: _b }, info) => {
      test.skip(info.project.name !== 'mobile', 'Formats de téléphone (projet mobile)');
    });

    test('en jeu : boutons du HUD atteignables au doigt, ouvrier sélectionné', async ({ page }) => {
      await lancerMission(page);
      await page.getByTestId('btn-inactif').tap();
      await expect.poll(() => kev<number>(page, '(k) => k.selected().length')).toBe(1);
      await expect(page.getByTestId('commandes')).toBeVisible();
      expect(await defauts(page, '.hud')).toEqual([]);
      // Les boutons rapides répondent au doigt (ils étaient sous le panneau de sélection sur iPhone SE).
      await page.getByTestId('btn-armee').tap();
      await page.getByTestId('btn-objectifs').tap();
      await expect(page.getByTestId('objectifs')).toBeHidden();
    });

    test('pause : titre, boutons et aide atteignables (la fenêtre défile)', async ({ page }) => {
      await lancerMission(page);
      await page.getByTestId('btn-pause').tap();
      const pause = page.getByTestId('pause');
      await expect(pause).toBeVisible();
      const titre = await pause.locator('h2').boundingBox();
      expect(titre!.y).toBeGreaterThanOrEqual(0);
      for (const id of ['reprendre', 'vitesse', 'quitter']) {
        const b = await page.getByTestId(id).boundingBox();
        expect(b!.y, id).toBeGreaterThanOrEqual(0);
        expect(b!.y + b!.height, id).toBeLessThanOrEqual(t.height);
        expect(b!.height, id).toBeGreaterThanOrEqual(44);
      }
      // L'aide, en bas, s'atteint en faisant défiler la fenêtre.
      await pause.locator('.help').scrollIntoViewIfNeeded();
      const aide = await pause.locator('.help').boundingBox();
      expect(aide!.y + aide!.height).toBeLessThanOrEqual(t.height + 1);
      await page.getByTestId('reprendre').scrollIntoViewIfNeeded();
      await page.getByTestId('reprendre').tap();
      await expect(pause).toBeHidden();
    });

    test('réglages : curseurs et interrupteurs d’au moins 44 px', async ({ page }) => {
      await freshStart(page);
      await page.getByTestId('reglages').tap();
      for (const id of ['vol-sfx', 'vol-musique', 'bords', 'effets']) {
        const b = await page.getByTestId(id).boundingBox();
        expect(b!.height, id).toBeGreaterThanOrEqual(44);
      }
      await page.getByTestId('bords').tap();
      expect(await kev<boolean>(page, '(k) => k.profile().settings.edgeScroll')).toBe(false);
    });

    test('carte de campagne : aucune mission ne chevauche une autre', async ({ page }) => {
      await freshStart(page);
      // Mission 1 accomplie : la carte montre une mission faite, une ouverte et quatre verrouillées.
      await kev(page, '(k) => { k.profile().missions.m1 = { completed: true, stars: 3, bestTime: 300 }; }');
      await page.getByTestId('reglages').tap();
      await page.getByTestId('retour').tap();
      // L'accueil propose « Mission 2 » en gros bouton ; la carte passe par le bouton discret « Campagne ».
      await expect(page.getByTestId('nouvelle-partie')).toContainText('Mission 2');
      await page.getByTestId('campagne').tap();
      await expect(page.getByTestId('mission-m6')).toBeAttached();
      const boites = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.node')].map((n) =>
          [...n.querySelectorAll<HTMLElement>('.node-num, .node-label')].map((p) => {
            const r = p.getBoundingClientRect();
            return { id: n.dataset.testid ?? '', l: r.left, t: r.top, r: r.right, b: r.bottom };
          }),
        ),
      );
      const chevauchements: string[] = [];
      for (let i = 0; i < boites.length; i++)
        for (let j = i + 1; j < boites.length; j++)
          for (const a of boites[i]!)
            for (const b of boites[j]!)
              if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) chevauchements.push(`${a.id}/${b.id}`);
      expect(chevauchements).toEqual([]);
      // La mission à jouer est à l'écran (la carte défile jusqu'à elle) et s'ouvre au doigt.
      const m2 = await page.getByTestId('mission-m2').boundingBox();
      expect(m2!.x).toBeGreaterThanOrEqual(0);
      expect(m2!.x + m2!.width).toBeLessThanOrEqual(t.width);
      await page.getByTestId('mission-m2').tap();
      await expect(page.getByTestId('lancer')).toBeVisible();
    });
  });
}
