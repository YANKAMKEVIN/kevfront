/**
 * Parcours complet de l'appli Android d'Assaut sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, polices embarquées, pont natif, campagne
 * au doigt (briefing, retour vers la carte puis le titre), première mission, ouvrier sélectionné
 * au doigt, bouton retour en bataille (sélection, pause, reprise), arrière-plan (bataille en pause
 * et enregistrée), « Sauvegarder et quitter », paysage, cadence d'images, puis sortie de l'appli.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { back, check, diag, finish, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';

// Prédicats exécutés dans la page : ils ne dépendent que de leur argument.
const present = (sel) => !!document.querySelector(sel);
const titre = () => !!document.querySelector('[data-testid=nouvelle-partie]') && !window.__kev?.inGame();
const carte = () => !document.querySelector('[data-testid=nouvelle-partie]') && !document.querySelector('[data-testid=lancer]') && !!document.querySelector('[data-testid^=mission-]');
const bataille = ([pause, sel]) => !!window.__kev?.inGame() && window.__kev.paused() === pause && window.__kev.selected().length === sel;

/** Toucher, puis attente du résultat ; sur l'émulateur lent un toucher se perd parfois : on réessaie. */
async function toucherVers(page, sel, libelle, fn, arg = null) {
  for (let essai = 1; essai <= 3; essai++) {
    if (await page.evaluate((s) => !!document.querySelector(s), sel)) await tapOn(page, sel);
    if (await page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false)) return check(true, libelle);
    console.log(`      essai ${essai} : ${libelle} pas encore là`);
  }
  await diag(libelle);
  return check(false, libelle);
}

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, libelle, fn, arg = null) {
  await back();
  if (await until(page, libelle, fn, 8000, arg)) return check(true, libelle);
  await diag(libelle);
  return check(false, libelle);
}

/** Un ouvrier touché au doigt (position monde → écran → pixels du téléphone). */
async function toucherOuvrier(page) {
  for (let essai = 1; essai <= 3; essai++) {
    const c = await page.evaluate(() => {
      const k = window.__kev, u = k.world().units.find((v) => v.team === 0 && v.type === 'ouvrier');
      return { id: u.id, ...k.toScreen(u.x, u.y - 0.4) };
    });
    const p = await screenPoint(page, c.x, c.y);
    await sh(`input tap ${p.x} ${p.y}`);
    if (await until(page, `ouvrier ${c.id} sélectionné`, ([id]) => window.__kev.selected().includes(id), 5000, [c.id])) return true;
    console.log(`      essai ${essai} : ouvrier ${c.id} pas sélectionné (${p.x},${p.y} px)`);
  }
  return false;
}

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  await until(page, 'le jeu démarre', titre, 120000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  // Charge les polices depuis les fichiers de l'appli (elles ne sont lues qu'à leur premier usage).
  await page.evaluate(() => Promise.all(['400 20px "Marcellus SC"', '800 20px Nunito'].map((f) => document.fonts.load(f))).then(() => document.fonts.ready)).catch(() => {});
  check(
    await page.evaluate(() => ['Marcellus SC', 'Nunito'].every((n) => [...document.fonts].some((f) => f.family.replace(/"/g, '') === n && f.status === 'loaded'))),
    'polices embarquées chargées (hors ligne)',
  );
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVFRONT natif prêt v${VERSION}`), `bouton retour branché (journal : « natif prêt v${VERSION} »)`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'portrait : aucun débordement horizontal');
  await sleep(1500);
  await shot('1-titre');

  // Nouvelle campagne au doigt : le briefing ; le retour ramène à la carte de campagne, puis au titre.
  await toucherVers(page, '[data-testid=nouvelle-partie]', 'nouvelle campagne au toucher : briefing', present, '[data-testid=lancer]');
  await shot('2-briefing');
  await retourVers(page, 'retour sur le briefing : carte de campagne', carte);
  await retourVers(page, 'retour sur la carte : titre (l\'appli ne se ferme pas)', titre);

  // Première mission lancée au doigt.
  await toucherVers(page, '[data-testid=nouvelle-partie]', 'briefing de nouveau', present, '[data-testid=lancer]');
  await toucherVers(page, '[data-testid=lancer]', 'mission lancée au toucher', bataille, [false, 0]);
  await sleep(1500);

  // Un ouvrier touché au doigt ; le retour efface la sélection, puis ouvre la pause, puis la referme.
  if (!check(await toucherOuvrier(page), 'ouvrier sélectionné au doigt')) await diag('ouvrier');
  await shot('3-bataille');
  await retourVers(page, 'retour avec une sélection : sélection effacée, la bataille continue', bataille, [false, 0]);
  await retourVers(page, 'retour sans sélection : pause (l\'appli ne se ferme pas)', bataille, [true, 0]);
  await shot('4-pause');
  await retourVers(page, 'retour sur la pause : la bataille reprend', bataille, [false, 0]);
  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en bataille : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur)`);

  // Arrière-plan (bouton accueil) : la bataille attend en pause et elle est enregistrée.
  await homeAndBack();
  await sleep(1500);
  const garde = await page.evaluate(() => ({ pause: window.__kev.paused(), enregistree: !!window.__kev.profile().battle }));
  if (!check(garde.pause && garde.enregistree, `après un passage en arrière-plan : bataille en pause et enregistrée (${JSON.stringify(garde)})`)) await diag('après accueil');

  // « Sauvegarder et quitter » au doigt : le titre propose de reprendre la partie.
  await toucherVers(page, '[data-testid=quitter]', '« Sauvegarder et quitter » au toucher : titre', titre);
  check(await page.evaluate(() => !!document.querySelector('[data-testid=reprendre-partie]')), '« Reprendre la partie » proposé sur le titre');

  // Téléphone tourné à l'horizontale : l'appli suit, les boutons du titre restent entiers.
  await rotate(page, 1);
  const tenue = await page.evaluate(() => {
    const inside = (el) => { const b = el?.getBoundingClientRect(); return !!b && b.width > 0 && b.left >= -1 && b.right <= innerWidth + 1 && b.top >= -1 && b.bottom <= innerHeight + 1; };
    const btns = ['reprendre-partie', 'nouvelle-partie'].map((id) => document.querySelector(`[data-testid=${id}]`));
    return { w: innerWidth, h: innerHeight, paysage: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, boutons: btns.every(inside) };
  });
  check(tenue.paysage && !tenue.overflow && tenue.boutons, `paysage : titre entier à l'écran (${JSON.stringify(tenue)})`);
  await shot('5-paysage');
  await rotate(page, 0);

  // Retour depuis le titre : l'appli se ferme.
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
} catch (err) {
  error = err;
}
await finish(error);
