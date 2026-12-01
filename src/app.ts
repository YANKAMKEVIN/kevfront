import { audio } from './audio/sfx';
import { music } from './audio/music';
import type { AiLevel } from './core/ai';
import { elapsed, newGame, stars, type GameSetup, type GameState } from './core/game';
import { load, missionUnlocked, newProfile, recordMission, save, type Profile } from './core/save';
import { MISSIONS, type MissionDef } from './data/missions';
import { browserStore } from './platform/storage';
import { focusFirst } from './ui/a11y';
import { Backdrop } from './ui/backdrop';
import { clear, el } from './ui/dom';
import { GameView } from './ui/gameview';
import type { ActionRetour, EtatRetour } from './native/retour';
import { briefingScreen, campaignScreen, resultsScreen, settingsScreen, skirmishScreen, titleScreen, type ScreenActions } from './ui/screens';

/** Routeur d'écrans et propriétaire du profil sauvegardé. */
export class App {
  readonly store = browserStore();
  profile: Profile;
  game: GameView | null = null;
  private backdrop: Backdrop | null = null;
  private layer = el('div', { class: 'layer' });
  loadStatus: string;
  autoplayDefault = false;
  turboDefault = 0;
  /** Action d'Échap sur l'écran de menu affiché (retour à l'écran précédent). */
  private back: (() => void) | null = null;
  /** L'écran titre est affiché. */
  private onTitle = false;
  /** Dernière interaction au clavier (et non au pointeur) : le focus suit alors les écrans. */
  private keyboard = false;

  constructor(private root: HTMLElement) {
    const r = load(this.store);
    this.profile = r.data;
    this.loadStatus = r.status;
    audio.setVolumes(this.profile.settings.sfx, this.profile.settings.music);
    root.append(this.layer);
    if (r.status === 'restauree') this.notice('Votre sauvegarde était abîmée : la copie de secours a été restaurée.');
    this.showTitle();
    window.addEventListener('pointerdown', () => (this.keyboard = false), true);
    window.addEventListener('keydown', this.onMenuKey);
    document.addEventListener('visibilitychange', () => {
      // Onglet caché ou application en arrière-plan : on met en pause, on sauvegarde
      // et on coupe le son (le navigateur suspend déjà requestAnimationFrame).
      this.veille(document.hidden);
    });
    // Safari iOS ne déclenche pas toujours visibilitychange avant de tuer la page.
    window.addEventListener('pagehide', () => {
      if (this.game) this.persist();
    });
  }

  private actions: ScreenActions = {
    newCampaign: () => this.showBriefing(MISSIONS[0] as MissionDef),
    resume: () => this.resume(),
    campaign: () => this.showCampaign(),
    skirmish: () => this.screen(skirmishScreen(this.profile, this.actions), () => this.showTitle()),
    settings: () => this.screen(settingsScreen(this.profile, this.actions), () => this.showTitle()),
    title: () => this.showTitle(),
    briefing: (m) => this.showBriefing(m),
    startMission: (m) => this.start({ kind: 'mission', missionId: m.id }),
    startSkirmish: (mapId: string, level: AiLevel) => this.start({ kind: 'escarmouche', mapId, level }),
    replay: (g) => this.start(g.setup),
    saveSettings: () => {
      audio.setVolumes(this.profile.settings.sfx, this.profile.settings.music);
      this.persist();
    },
    resetSave: () => {
      this.profile = newProfile();
      this.persist();
      this.showTitle();
    },
  };

  persist(): boolean {
    return save(this.store, this.profile);
  }

  private notice(text: string): void {
    const n = el('div', { class: 'notice', text });
    this.root.append(n);
    window.setTimeout(() => n.remove(), 6000);
  }

  private ensureBackdrop(): void {
    if (!this.backdrop) {
      try {
        this.backdrop = new Backdrop(this.root);
      } catch {
        this.backdrop = null;
      }
    }
  }

  /** Échap sur un écran de menu revient à l'écran précédent (comme le bouton Retour). */
  private readonly onMenuKey = (e: KeyboardEvent): void => {
    this.keyboard = true;
    if (e.key !== 'Escape' || this.game || !this.back || e.repeat) return;
    e.preventDefault();
    this.back();
  };

  private screen(node: HTMLElement, back: (() => void) | null = null): void {
    this.onTitle = false;
    this.ensureBackdrop();
    clear(this.layer);
    this.layer.append(node);
    this.back = back;
    // Au clavier, le focus entre dans le nouvel écran (sinon il retombait sur la page).
    if (this.keyboard) focusFirst(node);
  }

  showTitle(): void {
    music.start('calme');
    this.screen(titleScreen(this.profile, this.actions));
    this.onTitle = true;
  }

  /** Écran affiché, pour le bouton retour de l'appli (src/native/retour.ts). */
  etatRetour(): EtatRetour {
    return { ecran: this.game ? 'jeu' : this.onTitle ? 'titre' : 'menu', precedent: !!this.back };
  }

  /** Bouton retour de l'appli : Échap en bataille, écran précédent ou titre sur un menu. */
  retour(a: Exclude<ActionRetour, 'quitter'>): void {
    if (a === 'echap') this.game?.escape();
    else if (a === 'precedent') this.back?.();
    else this.showTitle();
  }

  /** Appli en arrière-plan : bataille en pause et enregistrée, son coupé (comme un onglet caché). */
  veille(cachee: boolean): void {
    if (!cachee) return audio.resume();
    audio.suspend();
    if (this.game) {
      this.game.togglePause(true);
      this.persist();
    }
  }

  showCampaign(): void {
    this.screen(campaignScreen(this.profile, this.actions), () => this.showTitle());
  }

  showBriefing(m: MissionDef): void {
    this.screen(briefingScreen(m, this.actions), () => this.showCampaign());
  }

  start(setup: GameSetup): void {
    this.launch(newGame(setup, this.autoplayDefault));
  }

  resume(): void {
    const b = this.profile.battle;
    if (!b) return this.showTitle();
    this.launch(b);
  }

  private launch(g: GameState): void {
    audio.unlock();
    this.backdrop?.destroy();
    this.backdrop = null;
    clear(this.layer);
    this.back = null;
    this.game?.destroy();
    this.profile.battle = g;
    this.persist();
    this.game = new GameView(this.layer, g, this.profile.settings, {
      onEnd: (st) => this.finish(st),
      onMenu: () => this.leaveGame(),
      autosave: (st) => {
        this.profile.battle = st;
        this.persist();
      },
      guide: this.wantsGuide(g)
        ? {
            onDone: () => {
              this.profile.guideDone = true;
              this.persist();
            },
          }
        : undefined,
    });
    this.game.turbo = this.turboDefault;
    this.profile.seenTutorial = true;
  }

  /** Main fantôme du premier geste : mission 1, tant que le joueur ne l'a jamais fait. */
  private wantsGuide(g: GameState): boolean {
    return !this.profile.guideDone && g.setup.kind === 'mission' && g.setup.missionId === MISSIONS[0]?.id;
  }

  private leaveGame(): void {
    this.game?.destroy();
    this.game = null;
    this.showTitle();
  }

  private finish(g: GameState): void {
    const p = this.profile;
    const win = g.world.outcome === 'victoire';
    p.battle = null;
    if (win) p.stats.victories++;
    else p.stats.defeats++;
    p.stats.kills += g.world.players[0].kills;
    p.stats.gathered += g.world.players[0].gathered;
    p.stats.playSeconds += Math.round(elapsed(g));
    let next = false;
    if (win && g.setup.kind === 'mission') {
      const id = g.setup.missionId;
      recordMission(p, id, stars(g), elapsed(g));
      const idx = MISSIONS.findIndex((m) => m.id === id);
      next = idx + 1 < MISSIONS.length && missionUnlocked(p, idx + 1);
    }
    this.persist();
    this.game?.destroy();
    this.game = null;
    this.screen(resultsScreen(g, this.actions, next));
  }
}
