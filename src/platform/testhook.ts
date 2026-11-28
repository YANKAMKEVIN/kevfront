import type { App } from '../app';
import { setAutoplay } from '../core/game';
import { revealAll } from '../core/fog';

/** Accès de test (Playwright) : état, pilotage automatique et accélération. */
export function installTestHook(app: App): void {
  const hook = {
    profile: () => app.profile,
    loadStatus: () => app.loadStatus,
    inGame: () => !!app.game,
    world: () => app.game?.game.world ?? null,
    outcome: () => app.game?.game.world.outcome ?? null,
    objectives: () => app.game?.game.done ?? [],
    /** Active le bot pour l'équipe du joueur et accélère la simulation. */
    setAutoplay: (on: boolean, turbo = 0) => {
      app.autoplayDefault = on;
      app.turboDefault = turbo;
      if (app.game) {
        setAutoplay(app.game.game, on);
        app.game.turbo = turbo;
      }
    },
    reveal: () => {
      if (app.game) revealAll(app.game.game.world);
    },
    save: () => app.persist(),
    camera: () => (app.game ? { x: app.game.cam.x, y: app.game.cam.y, zoom: app.game.cam.zoom } : null),
    selected: () => (app.game ? [...app.game.view.selected] : []),
    /** Convertit une position monde en coordonnées écran (pour cliquer précisément). */
    toScreen: (x: number, y: number) => (app.game ? app.game.cam.toScreen(x, y) : null),
    centerOn: (x: number, y: number) => app.game?.cam.centerOn(x, y),
    /** Compteurs du rendu (fuites mémoire, réserve de particules). */
    renderStats: () => (app.game ? { tracked: app.game.renderer.trackedUnits(), units: app.game.game.world.units.length, pooled: app.game.renderer.effects.pooled() } : null),
    paused: () => app.game?.paused ?? false,
  };
  (window as unknown as { __kev: typeof hook }).__kev = hook;
}
