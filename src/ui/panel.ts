import { audio } from '../audio/sfx';
import { commandCancel, commandDemolish, commandResearch, commandStop, commandTrain, techAvailable } from '../core/commands';
import type { BuildingType, Entity, Stock, TechId, Unit, UnitType } from '../core/types';
import { canAfford, popCap, popUsed, requirementMet, unitStats } from '../core/world';
import { BUILD_MENU, BUILDINGS } from '../data/buildings';
import { TECHS, UNITS } from '../data/units';
import { clear, el } from './dom';
import type { GameView } from './gameview';
import { buildingIcon, cmdIcon, mineIcon, resIcon, techIcon, unitIcon } from './icons';

interface CmdButton {
  id: string;
  icon: string;
  label: string;
  hotkey: string;
  cost?: Stock;
  disabled?: string;
  active?: boolean;
  run: () => void;
}

const ORDER_TEXT: Record<string, string> = {
  idle: 'En attente', move: 'En marche', attack: 'Au combat', gather: 'Récolte', return: 'Rapporte sa récolte', build: 'Construit', hold: 'Tient la position',
};

function costHtml(c: Stock): string {
  const parts: string[] = [];
  if (c.ambre) parts.push(`<span><img src="${resIcon('ambre')}" alt="">${c.ambre}</span>`);
  if (c.bois) parts.push(`<span><img src="${resIcon('bois')}" alt="">${c.bois}</span>`);
  return parts.join('');
}

/** Panneau de sélection et grille de commandes. */
export class SelectionPanel {
  readonly panel = el('div', { class: 'sel-panel', testid: 'selection' });
  readonly card = el('div', { class: 'cmd-card', testid: 'commandes' });
  private sig = '';
  private cardSig = '';
  private buttons: CmdButton[] = [];
  private dyn: Array<() => void> = [];

  constructor(private gv: GameView) {}

  hotkey(k: string): boolean {
    const b = this.buttons.find((x) => x.hotkey.toLowerCase() === k);
    if (!b) return false;
    if (b.disabled) {
      audio.play('erreur');
      this.gv.hud.toast(b.disabled, 'erreur');
      return true;
    }
    b.run();
    return true;
  }

  update(force = false): void {
    const ents = this.gv.selectedEntities();
    const w = this.gv.game.world;
    const sig = ents.map((e) => `${e.id}:${e.cat === 'building' ? `${e.built >= 1}${e.queue.map((q) => q.id).join('.')}` : e.cat === 'unit' ? `${e.order.kind}${e.carry?.res ?? ''}` : ''}`).join(',');
    if (force || sig !== this.sig) {
      this.sig = sig;
      this.buildPanel(ents);
    }
    for (const f of this.dyn) f();
    this.buttons = this.commands(ents);
    const p = w.players[0];
    const cardSig = this.gv.mode.kind + this.buttons.map((b) => `${b.id}${b.disabled ? 0 : 1}${b.active ? 1 : 0}`).join('|') + (p.stock.ambre > -1 ? '' : '');
    if (force || cardSig !== this.cardSig) {
      this.cardSig = cardSig;
      this.buildCard();
    }
  }

  private buildPanel(ents: Entity[]): void {
    clear(this.panel);
    this.dyn = [];
    this.panel.classList.toggle('vide', ents.length === 0);
    if (ents.length === 0) {
      this.panel.append(el('div', { class: 'sel-empty', text: 'Touchez une unité ou glissez pour sélectionner.' }));
      return;
    }
    if (ents.length > 1) {
      const grid = el('div', { class: 'sel-grid' });
      for (const e of ents.slice(0, 24)) {
        if (e.cat !== 'unit') continue;
        const cell = el('button', { class: 'sel-cell', title: UNITS[e.type].name, onclick: () => this.gv.select([e.id]) }, [el('img', { attrs: { src: unitIcon(e.type, e.team), alt: '' } })]);
        const hp = el('i');
        cell.append(hp);
        this.dyn.push(() => {
          hp.style.width = `${(e.hp / UNITS[e.type].hp) * 100}%`;
        });
        grid.append(cell);
      }
      this.panel.append(el('div', { class: 'sel-title', text: `${ents.length} unités` }), grid);
      return;
    }
    const e = ents[0] as Entity;
    if (e.cat === 'mine') {
      const amt = el('div', { class: 'sel-sub' });
      this.dyn.push(() => (amt.textContent = `${e.amount} ambres restants`));
      this.panel.append(el('div', { class: 'sel-head' }, [el('img', { class: 'portrait', attrs: { src: mineIcon(), alt: '' } }), el('div', {}, [el('div', { class: 'sel-title', text: 'Gisement d’ambre' }), amt])]));
      return;
    }
    const isUnit = e.cat === 'unit';
    const name = isUnit ? UNITS[e.type].name : BUILDINGS[e.type].name;
    const maxHp = isUnit ? UNITS[e.type].hp : BUILDINGS[e.type].hp;
    const icon = isUnit ? unitIcon(e.type, e.team) : buildingIcon(e.type, e.team);
    const hpBar = el('div', { class: 'hpbar' }, [el('i')]);
    const hpText = el('div', { class: 'sel-sub' });
    const status = el('div', { class: 'sel-status' });
    this.dyn.push(() => {
      (hpBar.firstChild as HTMLElement).style.width = `${(e.hp / maxHp) * 100}%`;
      hpText.textContent = `${Math.ceil(e.hp)} / ${maxHp} PV`;
      if (e.cat === 'unit') status.textContent = ORDER_TEXT[e.order.kind] + (e.carry ? ` · ${e.carry.amount} ${e.carry.res}` : '');
      else if (e.built < 1) status.textContent = `Chantier : ${Math.floor(e.built * 100)} %`;
      else status.textContent = BUILDINGS[e.type].desc;
    });
    const head = el('div', { class: 'sel-head' }, [
      el('img', { class: 'portrait', attrs: { src: icon, alt: '' } }),
      el('div', { class: 'sel-info' }, [el('div', { class: 'sel-title', text: name + (e.team === 1 ? ' (Givre)' : '') }), hpBar, hpText, status]),
    ]);
    this.panel.append(head);
    if (isUnit) {
      const st = unitStats(this.gv.game.world, e);
      this.panel.append(el('div', { class: 'stats', html: `<span>⚔ ${st.attack}</span><span>🛡 ${st.armor}</span><span>➶ ${st.range < 1 ? 'mêlée' : st.range.toFixed(0)}</span><span>» ${UNITS[e.type].speed.toFixed(1)}</span>` }));
    } else if (e.team === 0 && e.queue.length > 0) {
      const q = el('div', { class: 'queue', testid: 'file' });
      e.queue.forEach((item, i) => {
        const img = item.kind === 'unit' ? unitIcon(item.id as UnitType) : techIcon(item.id as TechId);
        const prog = el('i');
        const btn = el('button', { class: 'queue-item', title: 'Annuler', onclick: () => { commandCancel(this.gv.game.world, 0, e.id, i); audio.play('clic'); } }, [el('img', { attrs: { src: img, alt: '' } }), prog]);
        if (i === 0) this.dyn.push(() => (prog.style.width = `${item.progress * 100}%`));
        q.append(btn);
      });
      this.panel.append(q);
    }
  }

  private commands(ents: Entity[]): CmdButton[] {
    const gv = this.gv;
    const w = gv.game.world;
    const p = w.players[0];
    const out: CmdButton[] = [];
    const own = ents.filter((e): e is Unit => e.cat === 'unit' && e.team === 0);
    if (gv.mode.kind === 'build' || gv.mode.kind === 'attaque' || gv.mode.kind === 'ralliement') {
      out.push({ id: 'annuler', icon: cmdIcon('annuler'), label: 'Annuler', hotkey: 'Escape', run: () => gv.setMode({ kind: 'normal' }) });
      return out;
    }
    if (own.length > 0) {
      const workers = own.filter((u) => u.type === 'ouvrier');
      if (workers.length > 0) {
        for (const t of BUILD_MENU) {
          const def = BUILDINGS[t];
          const req = def.requires;
          const disabled = !requirementMet(w, 0, t) ? `Requiert : ${req ? BUILDINGS[req].name : ''}` : !canAfford(p, def.cost) ? 'Ressources insuffisantes' : undefined;
          out.push({ id: `b-${t}`, icon: buildingIcon(t), label: def.name, hotkey: def.hotkey, cost: def.cost, disabled, run: () => gv.setMode({ kind: 'build', type: t as BuildingType }) });
        }
      }
      if (own.some((u) => u.type !== 'ouvrier')) out.push({ id: 'attaque', icon: cmdIcon('attaque'), label: 'Attaquer', hotkey: 'A', run: () => gv.setMode({ kind: 'attaque' }) });
      out.push({ id: 'stop', icon: cmdIcon('stop'), label: 'Stop', hotkey: 'S', run: () => commandStop(w, 0, own.map((u) => u.id)) });
      if (own.some((u) => u.type !== 'ouvrier')) out.push({ id: 'tenir', icon: cmdIcon('tenir'), label: 'Tenir', hotkey: 'H', run: () => commandStop(w, 0, own.map((u) => u.id), true) });
      return out;
    }
    const b = ents.length === 1 && ents[0]?.cat === 'building' && ents[0].team === 0 ? ents[0] : null;
    if (!b) return out;
    if (b.built < 1) {
      out.push({ id: 'demolir', icon: cmdIcon('demolir'), label: 'Annuler le chantier', hotkey: 'X', run: () => { commandDemolish(w, 0, b.id); gv.select([]); } });
      return out;
    }
    const def = BUILDINGS[b.type];
    const full = popUsed(w, 0) >= popCap(w, 0);
    for (const t of def.trains) {
      const u = UNITS[t];
      const disabled = b.queue.length >= 6 ? 'File pleine' : !canAfford(p, u.cost) ? 'Ressources insuffisantes' : undefined;
      out.push({ id: `u-${t}`, icon: unitIcon(t), label: u.name + (full ? ' (population max.)' : ''), hotkey: u.hotkey, cost: u.cost, disabled, run: () => { const err = commandTrain(w, 0, b.id, t); audio.play(err ? 'erreur' : 'clic'); } });
    }
    for (const t of def.techs) {
      const tech = TECHS[t];
      const done = !techAvailable(w, 0, t);
      const disabled = done ? 'Déjà recherchée' : !canAfford(p, tech.cost) ? 'Ressources insuffisantes' : undefined;
      out.push({ id: `t-${t}`, icon: techIcon(t), label: tech.name, hotkey: tech.name[0] ?? '', cost: tech.cost, disabled, run: () => { const err = commandResearch(w, 0, b.id, t); audio.play(err ? 'erreur' : 'clic'); } });
    }
    if (def.trains.length > 0) out.push({ id: 'ralliement', icon: cmdIcon('ralliement'), label: 'Point de ralliement', hotkey: 'R', run: () => gv.setMode({ kind: 'ralliement' }) });
    return out;
  }

  private buildCard(): void {
    clear(this.card);
    for (const b of this.buttons) {
      const btn = el('button', { class: `cmd${b.disabled ? ' off' : ''}${b.active ? ' on' : ''}`, testid: `cmd-${b.id}`, attrs: { 'aria-label': b.label } }, [
        el('img', { attrs: { src: b.icon, alt: '' } }),
        b.hotkey.length === 1 ? el('kbd', { text: b.hotkey }) : null,
        b.cost ? el('div', { class: 'cost', html: costHtml(b.cost) }) : null,
        el('div', { class: 'tip', html: `<b>${b.label}</b>${b.cost ? `<div class="cost">${costHtml(b.cost)}</div>` : ''}${b.disabled ? `<em>${b.disabled}</em>` : ''}` }),
      ]);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        audio.unlock();
        if (b.disabled) {
          audio.play('erreur');
          this.gv.hud.toast(b.disabled, 'erreur');
          return;
        }
        audio.play('clic');
        b.run();
        this.update(true);
      });
      this.card.append(btn);
    }
  }
}
