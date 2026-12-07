import { audio } from '../audio/sfx';
import type { AiLevel } from '../core/ai';
import { elapsed, stars, type GameState } from '../core/game';
import { nextReward, performanceLine, resultTitle } from '../core/praise';
import { generateMap } from '../core/mapgen';
import { missionUnlocked, type Profile } from '../core/save';
import { Tile } from '../core/types';
import { MISSIONS, SKIRMISH_MAPS, type MissionDef } from '../data/missions';
import { BIOMES, ctx2d, makeCanvas, rgb } from '../render/palette';
import { el, fmtTime } from './dom';
import { artUrl, isArtId, preloadArt } from './art';
import { roseDesVents, sceau, signeArme, type Arme } from './habillage';
import { unitIcon } from './icons';
import { romain } from './roussi';

export interface ScreenActions {
  newCampaign: () => void;
  resume: () => void;
  campaign: () => void;
  skirmish: () => void;
  settings: () => void;
  title: () => void;
  briefing: (m: MissionDef) => void;
  startMission: (m: MissionDef) => void;
  startSkirmish: (mapId: string, level: AiLevel) => void;
  replay: (g: GameState) => void;
  saveSettings: () => void;
  resetSave: () => void;
}

/** Marque l'élément qui reçoit le focus quand l'écran s'ouvre au clavier. */
function auto<T extends HTMLElement>(e: T): T {
  e.dataset.autofocus = '';
  return e;
}

function btn(text: string, testid: string, onclick: () => void, cls = 'btn'): HTMLButtonElement {
  return el('button', { class: cls, text, testid, onclick: () => { audio.unlock(); audio.play('clic'); onclick(); } });
}

/** Frappe le sceau d'un ordre (bouton principal) d'un signe. */
function sealed(b: HTMLButtonElement, signe: string): HTMLButtonElement {
  b.dataset.sceau = signe;
  return b;
}

/** Mission à jouer : la première ouverte et pas encore gagnée (null quand la campagne est finie). */
export function nextMission(p: Profile): { index: number; mission: MissionDef } | null {
  const index = MISSIONS.findIndex((m, i) => missionUnlocked(p, i) && !p.missions[m.id]?.completed);
  const mission = MISSIONS[index];
  return mission ? { index, mission } : null;
}

let titleShown = false;

/** Annotation de carte : bouton secondaire précédé du signe conventionnel d'une arme. */
function annotation(text: string, testid: string, arme: Arme, onclick: () => void): HTMLButtonElement {
  const b = btn('', testid, onclick, 'btn discret');
  b.append(signeArme(arme), el('span', { text }));
  return b;
}

/**
 * Accueil : la carte de campagne de l'état-major, posée sur la peinture. Un seul ordre scellé,
 * sous le pouce : « Décacheter » la mission à jouer (ou « Reprendre la marche »). Le reste
 * (carte de campagne, escarmouche, réglages) est annoté à l'encre, en boutons discrets.
 */
export function titleScreen(p: Profile, a: ScreenActions): HTMLElement {
  const progress = MISSIONS.filter((m) => p.missions[m.id]?.completed).length;
  const next = nextMission(p);
  const art = next?.mission.id ?? 'm1';
  preloadArt(isArtId(art) ? ['carte', art] : ['carte']);
  const play = (): void => (next ? a.briefing(next.mission) : a.campaign());
  const hero = (label: string, sub: string, seal: string, testid: string, run: () => void): HTMLButtonElement => {
    const b = sealed(btn('', testid, run, 'btn primary hero'), seal);
    b.append(el('span', { class: 'hero-texte' }, [el('span', { class: 'hero-label', text: label }), el('span', { class: 'hero-sub', text: sub })]));
    return b;
  };
  const mission = next ? `Mission ${next.index + 1}` : 'Campagne';
  const order = next ? hero('Décacheter', `${mission} · ${next.mission.title}`, romain(next.index + 1), 'nouvelle-partie', play) : hero('Déplier la carte', 'Campagne achevée · rejouer une mission', '★', 'nouvelle-partie', play);
  // L'ordre scellé arrive à l'ouverture du jeu, pas à chaque retour à l'accueil.
  const entrance = !titleShown;
  titleShown = true;
  return el('div', { class: `screen title-screen${entrance ? ' entree' : ''}` }, [
    el('div', { class: 'art-bg', attrs: { style: `background-image:url(${artUrl('titre')})` } }),
    el('div', { class: 'feuille carte etat-major' }, [
      el('div', { class: 'cartouche logo' }, [
        el('div', { class: 'cartouche-ref', text: `État-major · feuille ${romain((next?.index ?? MISSIONS.length - 1) + 1)}` }),
        el('h1', { text: 'ASSAUT' }),
        el('div', { class: 'tagline', text: 'Les Marches d’Ambre' }),
        el('div', { class: 'echelle', text: '5 lieues' }),
      ]),
      roseDesVents(),
      el('span', { class: 'toponyme', text: 'Val de Sourcelune', attrs: { 'aria-hidden': 'true' } }),
      el('div', { class: 'menu' }, [
        p.battle ? hero('Reprendre', 'la marche · bataille en cours', '★', 'reprendre-partie', a.resume) : order,
        el('div', { class: 'menu-more' }, [
          p.battle ? annotation(mission, 'nouvelle-partie', 'cavalerie', play) : null,
          progress > 0 ? annotation(`Carte ${progress}/${MISSIONS.length}`, 'campagne', 'etat-major', a.campaign) : null,
          annotation('Escarmouche', 'escarmouche', 'infanterie', a.skirmish),
          annotation('Réglages', 'reglages', 'genie', a.settings),
        ]),
      ]),
      el('div', { class: 'credits', text: 'Stratégie en temps réel · Ordinateur et mobile' }),
    ]),
  ]);
}

const NODE_POS: Array<[number, number]> = [[14, 78], [30, 58], [47, 72], [60, 46], [44, 24], [86, 26]];

function parchment(w: number, h: number): string {
  const c = makeCanvas(w, h);
  const g = ctx2d(c);
  const grad = g.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, Math.max(w, h) * 0.7);
  grad.addColorStop(0, '#F1E2BE');
  grad.addColorStop(1, '#C9A877');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  let s = 7;
  const r = (): number => ((s = (s * 16807) % 2147483647) / 2147483647);
  // Montagnes, forêts et rivière esquissées à l'encre.
  g.strokeStyle = 'rgba(90,60,30,0.45)';
  g.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const x = r() * w;
    const y = r() * h * 0.5;
    const m = 18 + r() * 26;
    g.beginPath();
    g.moveTo(x - m, y + m * 0.6);
    g.lineTo(x, y - m * 0.4);
    g.lineTo(x + m, y + m * 0.6);
    g.stroke();
  }
  g.fillStyle = 'rgba(70,95,50,0.35)';
  for (let i = 0; i < 90; i++) {
    g.beginPath();
    g.arc(r() * w, h * 0.45 + r() * h * 0.55, 5 + r() * 6, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = 'rgba(60,110,150,0.5)';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(w * 0.52, 0);
  g.bezierCurveTo(w * 0.62, h * 0.3, w * 0.45, h * 0.6, w * 0.58, h);
  g.stroke();
  g.strokeStyle = 'rgba(90,60,30,0.7)';
  g.lineWidth = 3;
  g.setLineDash([10, 9]);
  g.beginPath();
  NODE_POS.forEach(([px, py], i) => (i ? g.lineTo((px / 100) * w, (py / 100) * h) : g.moveTo((px / 100) * w, (py / 100) * h)));
  g.stroke();
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(80,40,10,0.45)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.85);
}

let parchmentUrl = '';

export function campaignScreen(p: Profile, a: ScreenActions): HTMLElement {
  if (!parchmentUrl) parchmentUrl = parchment(1200, 760);
  const map = el('div', { class: 'campaign-map', attrs: { style: `background-image:url(${artUrl('carte')}),url(${parchmentUrl})` } });
  MISSIONS.forEach((m, i) => {
    const [x, y] = NODE_POS[i] ?? [50, 50];
    const open = missionUnlocked(p, i);
    const rec = p.missions[m.id];
    const state = rec?.completed ? `, ${rec.stars} étoile${rec.stars > 1 ? 's' : ''} sur 3` : open ? '' : ', verrouillée';
    const node = el('button', { class: `node${open ? '' : ' locked'}${rec?.completed ? ' done' : ''}`, testid: `mission-${m.id}`, attrs: { style: `left:${x}%;top:${y}%`, 'aria-label': `Mission ${i + 1} : ${m.title}${state}` } }, [
      el('span', { class: 'node-num', text: String(i + 1) }),
      el('span', { class: 'node-label', text: m.title }),
      el('span', { class: 'node-stars', text: rec?.completed ? '★'.repeat(rec.stars) + '☆'.repeat(3 - rec.stars) : open ? '' : '🔒' }),
    ]);
    if (open) node.addEventListener('click', () => { audio.unlock(); audio.play('clic'); a.briefing(m); });
    // Une mission verrouillée n'est pas atteignable au clavier (elle ne ferait rien).
    else node.disabled = true;
    if (open && !rec?.completed) node.dataset.autofocus = '';
    map.append(node);
  });
  // Sur téléphone debout, la carte est plus large que l'écran et défile : on centre la mission à jouer.
  const scroller = el('div', { class: 'campaign-scroll' }, [map]);
  requestAnimationFrame(() => {
    const target = map.querySelector<HTMLElement>('[data-autofocus]') ?? [...map.querySelectorAll<HTMLElement>('.node.done')].pop();
    if (target && scroller.scrollWidth > scroller.clientWidth) scroller.scrollLeft = map.offsetLeft + target.offsetLeft - scroller.clientWidth / 2;
  });
  return el('div', { class: 'screen campaign-screen' }, [
    el('div', { class: 'screen-head' }, [btn('‹ Retour', 'retour', a.title, 'btn small'), el('h2', { text: 'Campagne — Les Marches d’Ambre' })]),
    scroller,
  ]);
}

export function briefingScreen(m: MissionDef, a: ScreenActions): HTMLElement {
  // L'ordre de mission, décacheté. « En marche ! » reste collé au bas de l'écran : jamais besoin de faire défiler le récit.
  const numero = romain(MISSIONS.indexOf(m) + 1);
  return el('div', { class: 'screen briefing-screen' }, [
    el('div', { class: 'screen-head' }, [btn('‹ Retour', 'retour', a.campaign, 'btn small')]),
    el('div', { class: 'scroll-card feuille' }, [
      el('div', { class: 'ordre-entete' }, [el('span', { text: `Ordre de mission n° ${numero}` }), sceau(numero)]),
      isArtId(m.id) ? el('div', { class: 'brief-art', testid: 'illustration', attrs: { style: `background-image:url(${artUrl(m.id)})` } }) : null,
      el('div', { class: 'subtitle', text: m.subtitle }),
      el('h2', { text: m.title }),
      ...m.briefing.map((t) => el('p', { text: t })),
      el('h3', { text: 'Objectifs' }),
      el('ul', {}, m.objectives.map((o) => el('li', { text: o.label }))),
      el('div', { class: 'hint', text: `Conseil : ${m.hint}` }),
      el('div', { class: 'row launch' }, [auto(sealed(btn('En marche !', 'lancer', () => a.startMission(m), 'btn primary'), numero))]),
    ]),
  ]);
}

function mapPreview(i: number): string {
  const sm = SKIRMISH_MAPS[i];
  if (!sm) return '';
  const gen = generateMap(sm.map);
  const pal = BIOMES[sm.map.biome];
  const c = makeCanvas(gen.map.w, gen.map.h);
  const g = ctx2d(c);
  gen.map.tiles.forEach((t, k) => {
    const col = t === Tile.Eau ? pal.water : t === Tile.Foret ? pal.forestFloor : t === Tile.Roc ? pal.rock : t === Tile.Sable ? pal.sand : pal.grass;
    g.fillStyle = rgb(col, t === Tile.Foret ? 0.85 : 1);
    g.fillRect(k % gen.map.w, Math.floor(k / gen.map.w), 1, 1);
  });
  g.fillStyle = '#FFB238';
  for (const m of gen.mines) g.fillRect(m.x, m.y, 2, 2);
  sm.map.bases.slice(0, 2).forEach((b, k) => {
    g.fillStyle = k === 0 ? '#E9A23B' : '#4FB6DE';
    g.fillRect(b.x - 2, b.y - 2, 4, 4);
  });
  return c.toDataURL();
}

export function skirmishScreen(p: Profile, a: ScreenActions): HTMLElement {
  let mapId = SKIRMISH_MAPS[0]?.id ?? 'vallee';
  let level: AiLevel = p.settings.difficulty;
  const cards = el('div', { class: 'map-cards' });
  const renderCards = (): void => {
    cards.innerHTML = '';
    SKIRMISH_MAPS.forEach((sm, i) => {
      const c = el('button', { class: `map-card${sm.id === mapId ? ' on' : ''}`, testid: `carte-${sm.id}`, attrs: { 'aria-pressed': String(sm.id === mapId) }, onclick: () => { mapId = sm.id; audio.play('clic'); renderCards(); cards.querySelector<HTMLElement>(`[data-testid="carte-${sm.id}"]`)?.focus(); } }, [
        el('img', { attrs: { src: mapPreview(i), alt: '' } }),
        el('b', { text: sm.name }),
        el('span', { text: sm.desc }),
      ]);
      if (sm.id === mapId) c.dataset.autofocus = '';
      cards.append(c);
    });
  };
  renderCards();
  const levels = el('div', { class: 'segmented', attrs: { role: 'group', 'aria-label': 'Niveau de l’adversaire' } });
  const renderLevels = (): void => {
    levels.innerHTML = '';
    for (const [id, label] of [['facile', 'Facile'], ['normal', 'Normal'], ['difficile', 'Difficile']] as Array<[AiLevel, string]>) {
      levels.append(el('button', { class: level === id ? 'on' : '', text: label, testid: `niveau-${id}`, attrs: { 'aria-pressed': String(level === id) }, onclick: () => { level = id; p.settings.difficulty = id as 'facile'; audio.play('clic'); renderLevels(); levels.querySelector<HTMLElement>(`[data-testid="niveau-${id}"]`)?.focus(); } }));
    }
  };
  renderLevels();
  return el('div', { class: 'screen skirmish-screen' }, [
    el('div', { class: 'screen-head' }, [btn('‹ Retour', 'retour', a.title, 'btn small'), el('h2', { text: 'Escarmouche' })]),
    el('div', { class: 'panel-card feuille' }, [
      el('h3', { text: 'Carte' }),
      cards,
      el('h3', { text: 'Adversaire : la Cour du Givre' }),
      levels,
      el('div', { class: 'row' }, [btn('En marche !', 'lancer', () => a.startSkirmish(mapId, level), 'btn primary')]),
    ]),
  ]);
}

export function settingsScreen(p: Profile, a: ScreenActions): HTMLElement {
  const s = p.settings;
  const slider = (label: string, value: number, set: (v: number) => void, testid: string): HTMLElement => {
    const input = el('input', { testid, attrs: { type: 'range', min: '0', max: '100', value: String(Math.round(value * 100)) } });
    input.addEventListener('input', () => {
      set(Number(input.value) / 100);
      a.saveSettings();
    });
    return el('label', { class: 'setting' }, [el('span', { text: label }), input]);
  };
  const toggle = (label: string, on: boolean, set: (v: boolean) => void, testid: string): HTMLElement => {
    const b = el('button', { class: `toggle${on ? ' on' : ''}`, testid, text: on ? 'Oui' : 'Non', attrs: { 'aria-pressed': String(on) } });
    b.addEventListener('click', () => {
      on = !on;
      set(on);
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? 'Oui' : 'Non';
      a.saveSettings();
    });
    return el('label', { class: 'setting' }, [el('span', { text: label }), b]);
  };
  const eraseBtn = btn('Effacer la sauvegarde', 'effacer', () => {
    confirmBox.classList.remove('hidden');
    cancel.focus({ preventScroll: true });
  }, 'btn danger small');
  const cancel = btn('Annuler', 'annuler-effacer', () => {
    confirmBox.classList.add('hidden');
    eraseBtn.focus({ preventScroll: true });
  }, 'btn small');
  const confirmBox = el('div', { class: 'row hidden', attrs: { role: 'group', 'aria-label': 'Confirmer l’effacement' } }, [el('span', { text: 'Tout effacer ?' }), cancel, btn('Oui, effacer', 'confirmer-effacer', a.resetSave, 'btn danger')]);
  return el('div', { class: 'screen settings-screen' }, [
    el('div', { class: 'screen-head' }, [btn('‹ Retour', 'retour', a.title, 'btn small'), el('h2', { text: 'Réglages' })]),
    el('div', { class: 'panel-card feuille' }, [
      slider('Effets sonores', s.sfx, (v) => (s.sfx = v), 'vol-sfx'),
      slider('Musique', s.music, (v) => (s.music = v), 'vol-musique'),
      toggle('Défilement par les bords', s.edgeScroll, (v) => (s.edgeScroll = v), 'bords'),
      toggle('Effets réduits (économie d’énergie)', s.effects === 'reduits', (v) => (s.effects = v ? 'reduits' : 'complets'), 'effets'),
      el('div', { class: 'stats-line', text: `Victoires ${p.stats.victories} · Défaites ${p.stats.defeats} · Ennemis vaincus ${p.stats.kills} · Temps de jeu ${fmtTime(p.stats.playSeconds)}` }),
      eraseBtn,
      confirmBox,
    ]),
  ]);
}

/** Élément d'une file d'arrivée : il apparaît `i` × 300 ms après l'ouverture de l'écran. */
function queued<T extends HTMLElement>(e: T, i: number): T {
  e.style.setProperty('--i', String(i));
  return e;
}

/**
 * Fin de bataille. Victoire : un titre qui varie, les étoiles, une phrase qui nomme la
 * performance, le récit, les chiffres, puis ce qui attend le joueur, en file toutes les
 * 300 ms. Défaite : courte, elle dit pourquoi et se relance en un toucher.
 */
export function resultsScreen(g: GameState, a: ScreenActions, nextUnlocked: boolean): HTMLElement {
  const w = g.world;
  const win = w.outcome === 'victoire';
  const st = stars(g);
  const p = w.players[0];
  const m = g.setup.kind === 'mission' ? MISSIONS.find((x) => x.id === (g.setup as { missionId: string }).missionId) : null;
  // « Mission suivante » ouvre bien le briefing de la mission suivante (et non la carte).
  const next = win && nextUnlocked && m ? MISSIONS[MISSIONS.indexOf(m) + 1] : undefined;
  const cont = g.setup.kind !== 'mission' ? a.title : next ? () => a.briefing(next) : a.campaign;
  const contLabel = g.setup.kind === 'mission' ? (next ? 'Mission suivante' : 'Carte de campagne') : 'Menu';
  let i = 0;
  const items: Array<HTMLElement | null> = win
    ? [
        el('h2', { class: 'result-title', testid: 'titre-resultat', text: resultTitle(g) }),
        g.setup.kind === 'mission' ? el('div', { class: 'big-stars', text: '★'.repeat(st) + '☆'.repeat(3 - st), attrs: { role: 'img', 'aria-label': `${st} étoile${st > 1 ? 's' : ''} sur 3` } }) : null,
        el('p', { class: 'feat', testid: 'exploit', text: performanceLine(g) }),
        el('p', { text: m?.victory ?? 'La Cour du Givre est repoussée.' }),
        el('div', { class: 'result-stats' }, [
          stat('Durée', fmtTime(elapsed(g))),
          stat('Ressources récoltées', String(p.gathered)),
          stat('Unités formées', String(p.trained)),
          stat('Ennemis vaincus', String(p.kills)),
          stat('Pertes', String(p.losses)),
        ]),
        el('div', { class: 'portraits' }, (['lancier', 'archer', 'chevalier'] as const).map((t) => el('img', { attrs: { src: unitIcon(t, 0), alt: '' } }))),
        el('p', { class: 'reward', testid: 'suite', text: nextReward(g) }),
      ]
    : [
        el('h2', { class: 'result-title', testid: 'titre-resultat', text: resultTitle(g) }),
        el('p', { class: 'feat', testid: 'exploit', text: `✗ ${performanceLine(g)}` }),
        el('p', { class: 'reward', testid: 'suite', text: nextReward(g) }),
      ];
  for (const e of items) if (e) queued(e, i++);
  const retry = btn(win ? 'Rejouer' : 'Réessayer', 'rejouer', () => a.replay(g), win ? 'btn' : 'btn primary');
  const onward = btn(contLabel, 'continuer-resultats', cont, win ? 'btn primary' : 'btn');
  return el('div', { class: `screen results-screen ${win ? 'win' : 'lose'}`, testid: 'resultats' }, [
    el('div', { class: 'scroll-card feuille file' }, [...items, el('div', { class: 'row' }, win ? [retry, auto(onward)] : [onward, auto(retry)])]),
  ]);
}

function stat(label: string, value: string): HTMLElement {
  return el('div', { class: 'stat' }, [el('span', { text: label }), el('b', { text: value })]);
}
