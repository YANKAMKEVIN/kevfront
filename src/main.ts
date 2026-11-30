import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/800.css';
import './styles.css';
import { App } from './app';
import { installTestHook } from './platform/testhook';
import { initNatif } from './native/natif';

const bar = document.getElementById('load-bar');
if (bar) bar.style.width = '60%';

function boot(): void {
  const root = document.getElementById('app');
  if (!root) throw new Error('#app manquant');
  const app = new App(root);
  installTestHook(app);
  // Appli Android et iOS : bouton retour (comme Échap) et passage en arrière-plan.
  initNatif({ etatRetour: () => app.etatRetour(), retour: (a) => app.retour(a), veille: (c) => app.veille(c) });
  if (bar) bar.style.width = '100%';
  const loader = document.getElementById('loader');
  if (loader) {
    loader.classList.add('done');
    window.setTimeout(() => loader.remove(), 500);
  }
}

void document.fonts.ready.then(boot, boot);
