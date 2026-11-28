import { audio } from '../audio/sfx';
import { music } from '../audio/music';
import { isVisible } from '../core/fog';
import { BUILDINGS } from '../data/buildings';
import type { GameView } from './gameview';

/** Sons, messages et alertes déclenchés par les événements de la simulation. */
export function handleEvents(gv: GameView): void {
  const w = gv.game.world;
  let combat = false;
  for (const e of w.events) {
    const vis = 'x' in e && 'y' in e ? isVisible(w, e.x, e.y) : true;
    switch (e.t) {
      case 'shoot':
        if (vis) audio.play('tir');
        combat = true;
        break;
      case 'hit':
        if (vis) audio.play('impact');
        break;
      case 'death':
        if (vis) audio.play('mort');
        break;
      case 'destroyed':
        if (vis) audio.play('effondrement');
        break;
      case 'built':
        if (e.team === 0) {
          audio.play('construit');
          gv.hud.toast(`${BUILDINGS[e.buildingType].name} terminé${e.buildingType === 'tour' || e.buildingType === 'forge' || e.buildingType === 'ecurie' || e.buildingType === 'citadelle' || e.buildingType === 'caserne' ? 'e' : ''}`);
        }
        break;
      case 'trained':
        if (e.team === 0) audio.play('forme');
        break;
      case 'tech':
        if (e.team === 0) {
          audio.play('recherche');
          gv.hud.toast('Recherche terminée');
        }
        break;
      case 'gathered':
        if (e.team === 0 && isVisible(w, e.x, e.y)) audio.play('recolte');
        break;
      case 'underAttack':
        if (e.team === 0) {
          audio.play('alerte');
          gv.alerts.push({ x: e.x, y: e.y, t: gv.renderer.time });
          gv.hud.toast('Nous sommes attaqués !', 'alerte', { x: e.x, y: e.y });
        }
        break;
      case 'message':
        gv.hud.toast(e.text, 'alerte');
        break;
      default:
        break;
    }
  }
  if (combat) music.setMood('bataille');
  else if (w.tick % 400 === 0) music.setMood('calme');
}
