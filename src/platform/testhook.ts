import type { App } from '../app';
import { setAutoplay } from '../core/game';
import { revealAll } from '../core/fog';
import { commandMove, placementError } from '../core/commands';
import type { BuildingType, UnitType } from '../core/types';
import { nearestFree } from '../core/movement';
import { spawnUnit } from '../core/world';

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
    /** Mode de commande en cours (normal, build…) et type de bâtiment à poser. */
    mode: () => (app.game ? { ...app.game.mode } : null),
    /** Erreur de placement d'un bâtiment du joueur (null : emplacement valide). */
    /** Coût des dernières images (ms) : moyenne, 95e centile, images par seconde. */
    frameStats: () => app.game?.meter.stats() ?? null,
    resetFrames: () => app.game?.meter.reset(),
    /**
     * Charge de test : `perTeam` soldats par camp, face à face autour du centre
     * de l'écran, qui marchent les uns sur les autres (mesure de performance).
     */
    spawnBattle: (perTeam: number) => {
      const gv = app.game;
      if (!gv) return 0;
      const w = gv.game.world;
      const c = gv.cam.toWorld(gv.cam.viewW / 2, gv.cam.viewH / 2);
      const types: UnitType[] = ['lancier', 'archer', 'chevalier'];
      const ids: [number[], number[]] = [[], []];
      for (let i = 0; i < perTeam * 2; i++) {
        const team = (i % 2) as 0 | 1;
        const k = i >> 1;
        const fx = Math.floor(c.x + (team === 0 ? -8 : 4) + (k % 5));
        const fy = Math.floor(c.y - 10 + Math.floor(k / 5));
        const p = nearestFree(w, fx, fy, 10) ?? { x: fx, y: fy };
        ids[team].push(spawnUnit(w, types[k % 3] as UnitType, team, p.x + 0.5, p.y + 0.5).id);
      }
      commandMove(w, 0, ids[0], c.x + 6, c.y, true);
      commandMove(w, 1, ids[1], c.x - 6, c.y, true);
      return w.units.length;
    },
    placeError: (type: BuildingType, tx: number, ty: number) => (app.game ? placementError(app.game.game.world, 0, type, tx, ty) : 'hors-carte'),
  };
  (window as unknown as { __kev: typeof hook }).__kev = hook;
}
