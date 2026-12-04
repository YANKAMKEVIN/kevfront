import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import './styles/jetons.css';
import './styles/matiere.css';
import './styles/titre.css';
import './styles/menus.css';
import './styles/hud.css';
import './styles/petits-ecrans.css';
import { App } from './app';
import { installTestHook } from './platform/testhook';
import { initNatif, isNative } from './native/natif';
import { ART_IDS, decodableArt } from './ui/art';
import { installHabillage } from './ui/habillage';

const bar = document.getElementById('load-bar');
if (bar) bar.style.width = '60%';

function boot(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('#app manquant');
  installHabillage();
  const app = new App(root);
  installTestHook(app);
  // Appli Android et iOS : bouton retour (comme Échap) et passage en arrière-plan.
  initNatif({ etatRetour: () => app.etatRetour(), retour: (a) => app.retour(a), veille: (c) => app.veille(c) });
  // dans l'appli, le journal natif dit si chaque illustration se décode (vérifié sur le simulateur iOS)
  // eslint-disable-next-line no-console -- marqueur lu par le test iOS (e2e/ios.mjs)
  if (isNative()) void decodableArt().then((n) => console.info(`KEVFRONT illustrations ${n}/${ART_IDS.length}`));
  if (bar) bar.style.width = '100%';
  const loader = document.getElementById('loader');
  if (loader) {
    loader.classList.add('done');
    window.setTimeout(() => loader.remove(), 500);
  }
}

void document.fonts.ready.then(boot, boot);
